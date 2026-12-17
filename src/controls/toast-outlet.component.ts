import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Overlay } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import {
    afterRenderEffect,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    TemplateRef,
    untracked,
    viewChild,
    viewChildren,
    ViewContainerRef,
} from '@angular/core';
import {
    dismissToast,
    pauseToast,
    resumeToast,
    Toast,
    toasts,
} from '../common/notifications';
import { IconComponent } from './icon.component';

/** Icon for each toast type. Other types use the info icon */
const TOAST_ICONS: Readonly<Record<string, string>> = {
    success: 'done',
    info: 'info',
    error: 'error',
    warn: 'warning',
    warning: 'warning',
    pending: 'pending',
};

/**
 * Shows the toasts made with `notify()` and its variants.
 * Put it once in the root component.
 *
 * The toasts are in a CDK overlay pane, so they show above open dialogs and
 * are not hidden from assistive tech while a modal is open. Screen readers
 * get each message from the live announcer; errors interrupt at once.
 */
@Component({
    selector: 'app-toast-outlet',
    template: `
        <ng-template #panel>
            <div
                class="toast-viewport"
                (focus)="pauseStack()"
                (blur)="resumeStack($event.relatedTarget)"
                (focusout)="revealNewest($event.relatedTarget)"
                role="region"
                aria-label="Notifications"
            >
                <div #stack class="toast-stack">
                    @for (toast of list(); track toast.id) {
                        <div
                            class="toast-slot"
                            animate.enter="toast-enter"
                            animate.leave="toast-leave"
                        >
                            <div
                                #toast_el
                                [attr.data-toast-id]="toast.id"
                                class="toast"
                                [class]="toast.type"
                                (mouseenter)="pause(toast)"
                                (focusin)="pause(toast)"
                                (mouseleave)="resume(toast, toast_el)"
                                (focusout)="
                                    resume(
                                        toast,
                                        toast_el,
                                        $event.relatedTarget
                                    )
                                "
                            >
                                <div class="toast-icon">
                                    <icon>{{ iconFor(toast.type) }}</icon>
                                </div>
                                <span class="toast-message">{{
                                    toast.message
                                }}</span>
                                @if (toast.action) {
                                    <button type="button" (click)="act(toast)">
                                        {{ toast.action }}
                                    </button>
                                }
                            </div>
                        </div>
                    }
                </div>
            </div>
        </ng-template>
    `,
    imports: [IconComponent],
})
export class ToastOutletComponent {
    private readonly _overlay = inject(Overlay);
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _messages =
        viewChildren<ElementRef<HTMLElement>>('toast_el');
    private readonly _stack = viewChild<ElementRef<HTMLElement>>('stack');
    private readonly _panel = viewChild.required('panel', {
        read: TemplateRef,
    });
    private readonly _overlay_ref = this._overlay.create({
        positionStrategy: this._overlay
            .position()
            .global()
            .centerHorizontally()
            .bottom('0'),
        panelClass: 'toast-pane',
    });

    public readonly list = toasts;

    private readonly _newest = computed(() => this.list().at(-1));

    constructor() {
        const view_container = inject(ViewContainerRef);
        effect(() => {
            const newest = this._newest();
            if (!newest) return;
            // The pane stays attached. A detach would destroy the toasts on
            // screen and stop their leave animations.
            if (!this._overlay_ref.hasAttached()) {
                this._overlay_ref.attach(
                    new TemplatePortal(this._panel(), view_container),
                );
            } else {
                this._moveToTop();
            }
            untracked(() =>
                this._announcer.announce(
                    newest.message,
                    newest.type === 'error' ? 'assertive' : 'polite',
                ),
            );
        });
        afterRenderEffect((cleanup) => {
            const stack = this._stack()?.nativeElement;
            if (!stack) return;
            const viewport = stack.parentElement;
            // Recheck a new message even when it replaces one of equal height.
            this._newest();
            if (viewport === document.activeElement)
                untracked(() => this.pauseStack());
            let last: Element | null = null;
            // A leaving slot occupies space until its exit animation ends.
            // Align the last rendered slot only when it changes. An older
            // message can expire without resetting the user's reading position.
            const observer = new ResizeObserver(() => {
                if (viewport.scrollHeight > viewport.clientHeight)
                    viewport.tabIndex = 0;
                else viewport.removeAttribute('tabindex');
                if (
                    stack.lastElementChild !== last ||
                    stack.contains(document.activeElement)
                ) {
                    last = stack.lastElementChild;
                    this.revealNewest(document.activeElement);
                }
            });
            observer.observe(stack);
            observer.observe(viewport);
            cleanup(() => observer.disconnect());
        });
        inject(DestroyRef).onDestroy(() => this._overlay_ref.dispose());
    }

    /** Leave the focused action in view. The query excludes outgoing toasts. */
    protected revealNewest(focus: EventTarget | null) {
        const messages = this._messages();
        if (
            focus instanceof HTMLElement &&
            messages.some(({ nativeElement }) => nativeElement.contains(focus))
        ) {
            focus.scrollIntoView({ block: 'nearest' });
            return;
        }
        // A message taller than the stack must start at its first line.
        messages.at(-1)?.nativeElement.scrollIntoView({ block: 'start' });
    }

    /** Move the pane above the dialogs opened after it */
    private _moveToTop() {
        const host = this._overlay_ref.hostElement;
        const parent = host.parentElement;
        if (!parent || !host.nextSibling) return;
        // moveBefore keeps the running animations. appendChild restarts them
        if (typeof parent.moveBefore === 'function') {
            parent.moveBefore(host, null);
        } else {
            parent.appendChild(host);
        }
    }

    /** Icon to show at the start of a toast of the given type */
    public iconFor(type: string) {
        return TOAST_ICONS[type] ?? TOAST_ICONS['info'];
    }

    protected pauseStack() {
        for (const toast of this.list()) pauseToast(toast.id);
    }

    protected resumeStack(next: EventTarget | null) {
        const messages = this._messages();
        // A dismissal can change the queue before its view leaves the stack.
        for (const toast of this.list()) {
            const message = messages.find(
                ({ nativeElement }) =>
                    nativeElement.dataset.toastId === String(toast.id),
            );
            if (message) this.resume(toast, message.nativeElement, next);
            else resumeToast(toast.id);
        }
    }

    public pause(toast: Toast) {
        pauseToast(toast.id);
    }

    /**
     * Start the toast timer again once neither the pointer nor the focus is
     * on the toast. `next_focus` is the element that gets focus next, if any.
     */
    public resume(
        toast: Toast,
        element: HTMLElement,
        next_focus?: EventTarget,
    ) {
        const focused =
            next_focus instanceof Node
                ? element.contains(next_focus)
                : element.contains(document.activeElement);
        if (
            focused ||
            element.matches(':hover') ||
            this._stack()?.nativeElement.parentElement ===
                (next_focus ?? document.activeElement)
        )
            return;
        resumeToast(toast.id);
    }

    public act(toast: Toast) {
        toast.on_action();
        dismissToast(toast.id);
    }
}

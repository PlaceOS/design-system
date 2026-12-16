import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
    afterNextRender,
    Component,
    ElementRef,
    inject,
    Injector,
    OnDestroy,
    signal,
    viewChild,
} from '@angular/core';
import { IconComponent } from '../controls/icon.component';

type Step = 'code' | 'review' | 'done';

@Component({
    selector: 'app-visitor-kiosk',
    imports: [IconComponent],
    templateUrl: './visitor-kiosk.component.html',
    styleUrl: './visitor-kiosk.component.css',
})
export class VisitorKioskComponent implements OnDestroy {
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly _injector = inject(Injector);
    private readonly _focus = viewChild<ElementRef<HTMLElement>>('focus');
    private _warning_timer?: ReturnType<typeof setTimeout>;
    private _reset_timer?: ReturnType<typeof setTimeout>;
    protected readonly keys = [
        '1',
        '2',
        '3',
        '4',
        '5',
        '6',
        '7',
        '8',
        '9',
        'Clear',
        '0',
        'Backspace',
    ];
    protected readonly step = signal<Step>('code');
    protected readonly code = signal('');
    protected readonly invalid = signal(false);
    protected readonly warning = signal(false);
    protected readonly timeout_message =
        'For your privacy, this session will clear in 20 seconds.';

    public ngOnDestroy() {
        this._stopTimers();
    }

    protected enter(value: string) {
        this.code.set(value.replace(/\D/g, '').slice(0, 4));
        this.invalid.set(false);
        this._trackIdle();
    }

    protected press(key: string) {
        if (key === 'Clear') this.enter('');
        else if (key === 'Backspace') this.enter(this.code().slice(0, -1));
        else this.enter(this.code() + key);
    }

    protected review() {
        if (this.code().length !== 4) return;
        const valid = this.code() === '2468';
        this.goTo(valid ? 'review' : 'code');
        this.invalid.set(!valid);
    }

    protected goTo(step: Step, focus = true) {
        this.code.set('');
        this.invalid.set(false);
        this.warning.set(false);
        this.step.set(step);
        if (focus) this._focusStep();
        this._trackIdle();
    }

    protected resume() {
        this.warning.set(false);
        this._focusStep();
        this._trackIdle();
    }

    private _hasFocus() {
        return this._host.nativeElement.contains(document.activeElement);
    }

    private _focusStep() {
        afterNextRender(() => this._focus()?.nativeElement.focus(), {
            injector: this._injector,
        });
    }

    private _stopTimers() {
        clearTimeout(this._warning_timer);
        clearTimeout(this._reset_timer);
    }

    private _trackIdle() {
        this._stopTimers();
        if (this.step() === 'done') {
            this._reset_timer = setTimeout(
                () => this.goTo('code', this._hasFocus()),
                8000,
            );
        } else if (this.step() === 'review' || this.code()) {
            this._warning_timer = setTimeout(() => {
                this.warning.set(true);
                if (this._hasFocus()) this._focusStep();
                // A dialog hides the kiosk from assistive technology.
                else
                    this._announcer.announce(
                        this.timeout_message,
                        'assertive',
                        5000,
                    );
            }, 40000);
            this._reset_timer = setTimeout(
                () => this.goTo('code', this._hasFocus()),
                60000,
            );
        }
    }
}

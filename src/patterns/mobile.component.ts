import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { IconComponent } from '../controls/icon.component';
import { AvatarComponent } from './avatar.component';
import { Room, ROOMS } from './sample-rooms';

const DESTINATIONS = [
    { label: 'Today', icon: 'today' },
    { label: 'Spaces', icon: 'meeting_room' },
    { label: 'Saved', icon: 'bookmark' },
] as const;
type Destination = (typeof DESTINATIONS)[number]['label'];
const SPACES = ROOMS.filter(
    (room) => room.building === 'North Tower' && room.status === 'Available',
).slice(0, 4);
const TIMES = [600, 660, 720, 780, 840, 930];
const CLOCK = new Intl.DateTimeFormat(document.documentElement.lang, {
    hour: 'numeric',
    minute: '2-digit',
});

const TIME_LABELS = new Map(
    TIMES.flatMap((start) => [start, start + 30]).map((minutes) => [
        minutes,
        CLOCK.format(new Date(2026, 11, 15, 0, minutes)),
    ]),
);

interface Booking {
    title: string;
    start: number;
    room: Room;
}
const INITIAL: Booking[] = [
    { title: 'Design review', start: 600, room: SPACES[0] },
    { title: 'Team lunch', start: 720, room: SPACES[1] },
    { title: 'Project update', start: 840, room: SPACES[2] },
];
type Sheet = { kind: 'new' } | { kind: 'detail' | 'cancel'; booking: Booking };
type DragTarget = number | 'sheet';
const REVEAL = 88;

@Component({
    selector: 'app-mobile',
    imports: [AvatarComponent, CdkTrapFocus, IconComponent],
    templateUrl: './mobile.component.html',
    styleUrl: './mobile.component.css',
})
export class MobileComponent {
    private readonly _injector = inject(Injector);
    private readonly _phone =
        viewChild.required<ElementRef<HTMLElement>>('phone');
    private readonly _scroll =
        viewChild.required<ElementRef<HTMLElement>>('scroll');
    private readonly _fab =
        viewChild.required<ElementRef<HTMLButtonElement>>('fab');
    private readonly _close = viewChild<ElementRef<HTMLButtonElement>>('close');
    private _restore?: HTMLElement;
    private _drag?: { id: number; target: DragTarget; x: number; y: number };
    private _swiped = false;

    protected readonly reveal = REVEAL;
    protected readonly destinations = DESTINATIONS;
    protected readonly tab = signal<Destination>('Today');
    protected readonly left = signal(false);
    protected readonly bookings = signal(INITIAL);
    protected readonly saved = signal([SPACES[1]]);
    protected readonly spaces = SPACES;
    protected readonly visible = computed(() =>
        this.tab() === 'Saved' ? this.saved() : SPACES,
    );
    protected readonly times = TIMES;
    protected readonly free = computed(() =>
        TIMES.filter(
            (time) => !this.bookings().some((item) => item.start === time),
        ),
    );
    protected readonly selected_room = signal(SPACES[0]);
    protected readonly start = signal(0);
    protected readonly sheet = signal<Sheet | null>(null);
    protected readonly message = signal('');
    protected readonly revealed = signal<number | null>(null);
    protected readonly dragging = signal<DragTarget | null>(null);
    protected readonly distance = signal(0);

    protected time(minutes: number) {
        return TIME_LABELS.get(minutes) ?? '';
    }

    private _showPhone() {
        this._phone().nativeElement.scrollIntoView({ block: 'nearest' });
    }

    protected place(left: boolean) {
        this.left.set(left);
        this._showPhone();
    }

    protected navigate(tab: Destination) {
        this._showPhone();
        this.stopDrag();
        this.revealed.set(null);
        this.message.set('');
        this.tab.set(tab);
        this._scroll().nativeElement.scrollTop = 0;
    }

    protected reset() {
        this.bookings.set(INITIAL);
        this.saved.set([SPACES[1]]);
        this.left.set(false);
        this.navigate('Today');
    }

    protected toggleSaved(room: Room) {
        const remove = this.saved().includes(room);
        this.saved.update((list) =>
            remove ? list.filter((item) => item !== room) : [...list, room],
        );
        this.message.set(
            room.name + (remove ? ' removed from saved spaces.' : ' saved.'),
        );
        if (this.tab() === 'Saved') {
            this._scroll().nativeElement.scrollTop = 0;
            this._scroll().nativeElement.focus({ preventScroll: true });
        }
    }

    protected open(sheet: Sheet, trigger: HTMLElement, room = SPACES[0]) {
        if (sheet.kind === 'new') {
            this.selected_room.set(room);
            this.start.set(this.free()[0] ?? 0);
        }
        this._showPhone();
        this._restore = trigger;
        this.revealed.set(null);
        this.sheet.set(sheet);
        afterNextRender(
            () => this._close()?.nativeElement.focus({ preventScroll: true }),
            {
                injector: this._injector,
            },
        );
    }

    protected confirm(booking: Booking) {
        this.sheet.set({ kind: 'cancel', booking });
        this._close()?.nativeElement.focus({ preventScroll: true });
    }

    protected dismiss() {
        this.stopDrag();
        this.sheet.set(null);
        const trigger = this._restore;
        afterNextRender(
            () => {
                const fallback = this._fab().nativeElement;
                (trigger?.isConnected &&
                !trigger.matches(':disabled') &&
                !trigger.closest('[inert]')
                    ? trigger
                    : fallback
                ).focus();
            },
            { injector: this._injector },
        );
    }

    protected book() {
        const start = this.start();
        if (!this.free().includes(start)) return;
        const room = this.selected_room();
        this.bookings.update((list) =>
            [...list, { room, start, title: 'Room booking' }].sort(
                (a, b) => a.start - b.start,
            ),
        );
        this.navigate('Today');
        this.message.set(room.name + ' booked for ' + this.time(start) + '.');
        this.dismiss();
    }

    protected cancel(booking: Booking) {
        this.bookings.update((list) => list.filter((item) => item !== booking));
        this.message.set(booking.title + ' cancelled.');
        this._scroll().nativeElement.scrollTop = 0;
        this.dismiss();
    }

    protected previewSwipe() {
        this.navigate('Today');
        this.revealed.set(this.bookings()[0]?.start ?? null);
    }

    protected tap(event: MouseEvent, booking: Booking, trigger: HTMLElement) {
        if (this._swiped && event.detail) return;
        if (this.revealed() === booking.start) this.revealed.set(null);
        else this.open({ kind: 'detail', booking }, trigger);
    }

    // Leave vertical motion on a booking to the scroll container. Only the
    // sheet handle captures vertical drags, so its content can still scroll.
    protected beginDrag(event: PointerEvent, target: DragTarget) {
        if (!event.isPrimary || event.button !== 0) return;
        this._swiped = false;
        this._drag = {
            target,
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
        };
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }

    protected move(event: PointerEvent) {
        const drag = this._drag;
        if (!drag || drag.id !== event.pointerId) return;
        const dx = drag.x - event.clientX;
        const dy = event.clientY - drag.y;
        const sheet = drag.target === 'sheet';
        const delta = sheet ? dy : dx;
        if (!this._swiped) {
            const cross = sheet ? dx : dy;
            if (Math.max(Math.abs(delta), Math.abs(cross)) < 8) return;
            this._swiped = true;
            if (Math.abs(cross) > Math.abs(delta)) {
                this.stopDrag();
                return;
            }
            this.dragging.set(drag.target);
        }
        const initial = this.revealed() === drag.target ? REVEAL : 0;
        this.distance.set(
            Math.max(0, Math.min(sheet ? 240 : REVEAL, initial + delta)),
        );
    }

    protected release(event: PointerEvent) {
        if (event.pointerId !== this._drag?.id) return;
        const target = this.dragging();
        if (target === 'sheet') {
            if (this.distance() >= 72) this.dismiss();
        } else if (target !== null) {
            this.revealed.set(this.distance() >= REVEAL / 2 ? target : null);
        }
        this.stopDrag();
    }

    protected stopDrag() {
        this._drag = undefined;
        this.dragging.set(null);
        this.distance.set(0);
    }

    protected offset(time: number) {
        return -(this.dragging() === time
            ? this.distance()
            : this.revealed() === time
              ? REVEAL
              : 0);
    }
}

import {
    afterNextRender,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { IconComponent } from '../controls/icon.component';
import { RoomControlsComponent } from './room-controls.component';
import { ROOMS } from './sample-rooms';
import { VisitorKioskComponent } from './visitor-kiosk.component';

const MODES = ['Room panel', 'Controls', 'Visitor kiosk', 'Signage'] as const;
const DURATIONS = [15, 30, 45] as const;
const ROOM = ROOMS.find((room) => room.name === 'Banksia')!;
const FLOORS = [3, 4, 1, 2];
const TIME = new Intl.DateTimeFormat(document.documentElement.lang, {
    hour: 'numeric',
    minute: '2-digit',
});

// The demo clock stays at 10:15. The next reservation starts at 11:00.
function timeAfter(minutes: number) {
    return TIME.format(new Date(2026, 11, 15, 10, 15 + minutes));
}

@Component({
    selector: 'app-kiosks',
    imports: [IconComponent, RoomControlsComponent, VisitorKioskComponent],
    templateUrl: './kiosks.component.html',
    styleUrl: './kiosks.component.css',
})
export class KiosksComponent {
    private readonly _injector = inject(Injector);
    private readonly _action =
        viewChild<ElementRef<HTMLButtonElement>>('action');
    protected readonly modes = MODES;
    protected readonly mode = signal<(typeof MODES)[number]>('Room panel');
    protected readonly room = ROOM;
    protected readonly now = timeAfter(0);
    protected readonly next = timeAfter(45);
    protected readonly reserved_until = timeAfter(75);
    protected readonly ticks = [-15, 15, 45, 75, 105].map(timeAfter);
    protected readonly durations = DURATIONS;
    protected readonly duration = signal<(typeof DURATIONS)[number]>(30);
    protected readonly booked = signal(0);
    protected readonly end = computed(() =>
        timeAfter(this.booked() || this.duration()),
    );
    protected readonly ending = signal(false);
    protected readonly floor_index = signal(0);
    protected readonly floor = computed(() => FLOORS[this.floor_index()]);
    protected readonly paused = signal(
        matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
    protected readonly directory = computed(() =>
        ROOMS.filter(
            (room) =>
                room.building === ROOM.building && room.floor === this.floor(),
        ).map((room) =>
            room === ROOM
                ? {
                      ...room,
                      status: this.booked() ? 'In use' : 'Available',
                      until: this.booked() ? this.end() : this.next,
                  }
                : { ...room, until: '' },
        ),
    );

    constructor() {
        effect((cleanup) => {
            if (this.mode() !== 'Signage' || this.paused()) return;
            const next = (this.floor_index() + 1) % FLOORS.length;
            const timer = setTimeout(() => this.floor_index.set(next), 12000);
            cleanup(() => clearTimeout(timer));
        });
    }

    protected show(mode: (typeof MODES)[number]) {
        if (this.mode() === mode) return;
        this.ending.set(false);
        this.floor_index.set(0);
        this.mode.set(mode);
    }

    protected nextFloor() {
        this.floor_index.update((index) => (index + 1) % FLOORS.length);
    }

    protected setBooking(minutes: number) {
        const extending = this.booked() > 0 && minutes > this.booked();
        this.booked.set(Math.min(45, Math.max(0, minutes)));
        if (!extending || this.booked() === 45) this.confirmEnd(false);
    }

    protected confirmEnd(confirm: boolean) {
        this.ending.set(confirm);
        afterNextRender(() => this._action()?.nativeElement.focus(), {
            injector: this._injector,
        });
    }
}

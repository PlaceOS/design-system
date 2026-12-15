import {
    afterNextRender,
    afterRenderEffect,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { addDays, addYears, set, startOfDay } from 'date-fns';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { ROOMS } from './sample-rooms';

// Slot zero is 9 am. End slots are exclusive, so adjacent bookings are valid.
const SLOT_COUNT = 16;
const SLOTS = Array.from({ length: SLOT_COUNT }, (_, index) => index);
const FREQUENCIES = { Never: 0, Daily: 1, Weekly: 7 };
const ROOMS_IN_TOWER = ROOMS.filter(
    (room) => room.building === 'North Tower',
).slice(0, 3);
interface Interval {
    room: string;
    start: number;
    duration: number;
}
interface Block extends Interval {
    title: string;
}
interface BookingRequest extends Interval {
    repeat: keyof typeof FREQUENCIES;
    count: number;
}
interface Booking {
    request: BookingRequest;
    days: number[];
}
const INITIAL: BookingRequest = {
    room: 'Banksia',
    start: 2,
    duration: 2,
    repeat: 'Never',
    count: 4,
};
const MEETINGS: Block[] = [
    { room: 'Acacia', start: 0, duration: 3, title: 'Review' },
    { room: 'Acacia', start: 8, duration: 3, title: 'Planning' },
    { room: 'Banksia', start: 0, duration: 2, title: 'Stand-up' },
    { room: 'Banksia', start: 6, duration: 3, title: 'Lunch' },
    { room: 'Banksia', start: 11, duration: 3, title: 'Design review' },
    { room: 'Casuarina', start: 4, duration: 3, title: 'Workshop' },
    { room: 'Casuarina', start: 10, duration: 4, title: 'Training' },
];

function overlap(blocks: Block[], start: number, duration: number) {
    return blocks.find(
        (block) =>
            block.start < start + duration &&
            start < block.start + block.duration,
    );
}

@Component({
    selector: 'app-scheduling',
    imports: [
        FormField,
        FormFieldComponent,
        SelectComponent,
        OptionComponent,
        IconComponent,
    ],
    templateUrl: './scheduling.component.html',
    styleUrl: './scheduling.component.css',
})
export class SchedulingComponent {
    private readonly _injector = inject(Injector);
    private readonly _timeline =
        viewChild.required<ElementRef<HTMLElement>>('timeline');
    private readonly _hours =
        viewChild.required<ElementRef<HTMLElement>>('hours_row');
    private readonly _action =
        viewChild<ElementRef<HTMLButtonElement>>('booking_action');
    protected readonly today = startOfDay(Date.now()).getTime();
    protected readonly limit = addYears(this.today, 1).getTime();
    private readonly _initial_day = addDays(this.today, 1).getTime();
    private readonly _review_day = addDays(this._initial_day, 7).getTime();
    private readonly _locale = document.documentElement.lang;
    protected readonly date_label = new Intl.DateTimeFormat(this._locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
    protected readonly short_date = new Intl.DateTimeFormat(this._locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
    });
    protected readonly zone = this.date_label
        .resolvedOptions()
        .timeZone.replaceAll('_', ' ');
    private readonly _clock = new Intl.DateTimeFormat(this._locale, {
        hour: 'numeric',
        minute: '2-digit',
    });
    protected readonly times = Array.from(
        { length: SLOT_COUNT + 1 },
        (_, slot) =>
            this._clock.format(
                set(this.today, {
                    hours: 9 + Math.floor(slot / 2),
                    minutes: (slot % 2) * 30,
                }),
            ),
    );
    protected readonly slots = SLOTS;
    protected readonly hours = SLOTS.filter((slot) => slot % 2 === 0);
    protected readonly rooms = ROOMS_IN_TOWER;
    protected readonly repeats = Object.keys(FREQUENCIES);
    protected readonly durations = [
        '30 min',
        '1 hour',
        '1 hr 30 min',
        '2 hours',
    ];
    protected readonly counts = [2, 3, 4, 5, 6, 7, 8];
    protected readonly day = signal(this._initial_day);
    protected readonly request = signal(INITIAL);
    protected readonly fields = form(this.request);
    private readonly _bookings = signal<Booking[]>([]);
    protected readonly last = computed(() => this._bookings().at(-1));
    protected readonly confirmed = computed(() => {
        const saved = this.last();
        const { room, start, duration, repeat } = this.request();
        return (
            saved?.days[0] === this.day() &&
            saved.request.room === room &&
            saved.request.start === start &&
            saved.request.duration === duration &&
            saved.request.repeat === repeat &&
            saved.days.length === this.dates().length
        );
    });
    protected readonly dates = computed(() => {
        const { repeat, count } = this.request();
        const step = FREQUENCIES[repeat];
        // Calendar days keep the same local start time over a clock change.
        return Array.from({ length: step ? count : 1 }, (_, i) =>
            addDays(this.day(), i * step).getTime(),
        );
    });
    protected readonly outside = computed(
        () => this.dates().at(-1) > this.limit,
    );
    protected readonly rows = computed(() => {
        const { room, start, duration } = this.request();
        return this.rooms.map((item) => {
            const blocks = this.blocks(item.name, this.day());
            return {
                ...item,
                blocks,
                selected: item.name === room,
                busy: !!overlap(blocks, start, duration),
                slots: SLOTS.map((slot) => ({
                    slot,
                    title: overlap(blocks, slot, 1)?.title ?? 'Available',
                })),
            };
        });
    });
    protected readonly occurrences = computed(() => {
        const { room, start, duration } = this.request();
        return this.dates().map((day) => {
            const blocks = this.blocks(room, day);
            return { day, blocks, conflict: overlap(blocks, start, duration) };
        });
    });
    protected readonly conflicts = computed(() =>
        this.occurrences().filter((item) => item.conflict),
    );
    protected readonly alternative = computed(() => {
        const { start, duration } = this.request();
        return [...SLOTS.slice(start + 1), ...SLOTS.slice(0, start)].find(
            (slot) =>
                slot + duration <= SLOT_COUNT &&
                this.occurrences().every(
                    (item) => !overlap(item.blocks, slot, duration),
                ),
        );
    });

    constructor() {
        // Keep the interval in view without scrolling the form off screen.
        afterRenderEffect(() => {
            const { start, duration } = this.request();
            const timeline = this._timeline().nativeElement;
            const width = this._hours().nativeElement.clientWidth;
            const visible =
                width - (timeline.scrollWidth - timeline.clientWidth);
            const left = (width * start) / SLOT_COUNT;
            const right = (width * (start + duration)) / SLOT_COUNT;
            timeline.scrollLeft = Math.min(
                left,
                Math.max(timeline.scrollLeft, right - visible),
            );
        });
    }

    private blocks(room: string, day: number): Block[] {
        const blocks = MEETINGS.filter((meeting) => meeting.room === room);
        if (room === 'Banksia' && day === this._review_day)
            blocks.push({ room, start: 2, duration: 2, title: 'Team review' });
        for (const booking of this._bookings()) {
            if (booking.request.room === room && booking.days.includes(day))
                blocks.push({ ...booking.request, title: 'Yours' });
        }
        return blocks;
    }

    protected shift(offset: number) {
        const day = addDays(this.day(), offset).getTime();
        if (day >= this.today && day <= this.limit) this.day.set(day);
    }

    protected pick(room: string, start: number) {
        this.request.update((request) => ({ ...request, room, start }));
    }

    protected onKey(event: KeyboardEvent, room: string, start: number) {
        const last = SLOT_COUNT - this.request().duration;
        const next = {
            ArrowRight: start + 1,
            ArrowLeft: start - 1,
            Home: 0,
            End: last,
        }[event.key];
        if (typeof next !== 'number') return;
        event.preventDefault();
        const target = Math.max(0, Math.min(next, last));
        this.pick(room, target);
        const button = event.target as HTMLButtonElement;
        button.parentElement.querySelectorAll('button')[target]?.focus();
    }

    private focusAction() {
        afterNextRender(() => this._action()?.nativeElement.focus(), {
            injector: this._injector,
        });
    }

    protected acceptTime(start: number) {
        this.pick(this.request().room, start);
        this.focusAction();
    }

    protected book() {
        if (this.confirmed() || this.outside() || this.conflicts().length)
            return;
        const booking = { request: this.request(), days: this.dates() };
        this._bookings.update((list) => [...list, booking]);
        this.focusAction();
    }

    protected undo() {
        this._bookings.update((list) => list.slice(0, -1));
        this.focusAction();
    }

    protected reset() {
        this.day.set(this._initial_day);
        this.fields().reset(INITIAL);
        this._bookings.set([]);
    }
}

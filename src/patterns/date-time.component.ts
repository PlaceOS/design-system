import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChildren,
} from '@angular/core';
import { form, FormField, required, validate } from '@angular/forms/signals';
import {
    addDays,
    addMonths,
    addYears,
    differenceInMinutes,
    isSameMonth,
    set,
    startOfDay,
    startOfMonth,
    startOfWeek,
} from 'date-fns';
import { formatDateTime } from '../common/dates';
import { FormFieldComponent } from '../controls/form-field.component';
import { IconComponent } from '../controls/icon.component';

type Endpoint = 'start' | 'end';
interface Selection {
    start: number;
    end?: number;
}

const TIMES = { start: '09:00', end: '17:00' };

function monday(day: number) {
    return startOfWeek(day, { weekStartsOn: 1 }).getTime();
}

function atTime(day: number, clock: string) {
    if (!clock) return;
    const [hours, minutes] = clock.split(':').map(Number);
    const date = set(day, { hours, minutes, seconds: 0, milliseconds: 0 });
    // A clock change can skip a local time. Do not silently advance the booking.
    if (date.getHours() !== hours || date.getMinutes() !== minutes) return;
    return date.getTime();
}

function duration(minutes: number) {
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const rest = minutes % 60;
    return [
        days && days + (days === 1 ? ' day' : ' days'),
        hours && hours + ' hr',
        rest && rest + ' min',
    ]
        .filter(Boolean)
        .join(' ');
}

@Component({
    selector: 'app-date-time',
    imports: [FormField, FormFieldComponent, IconComponent],
    templateUrl: './date-time.component.html',
    styleUrl: './date-time.component.css',
})
export class DateTimeComponent {
    private readonly _injector = inject(Injector);
    private readonly _buttons =
        viewChildren<ElementRef<HTMLButtonElement>>('day_button');
    private readonly _language = document.documentElement.lang;
    private readonly _month = new Intl.DateTimeFormat(this._language, {
        month: 'long',
        year: 'numeric',
    });
    private readonly _full_date = new Intl.DateTimeFormat(this._language, {
        dateStyle: 'full',
    });
    protected readonly short_date = new Intl.DateTimeFormat(this._language, {
        dateStyle: 'medium',
    });
    protected readonly zone = this.short_date
        .resolvedOptions()
        .timeZone.replaceAll('_', ' ');
    protected readonly today = startOfDay(Date.now()).getTime();
    protected readonly limit = addYears(this.today, 1).getTime();
    private readonly _initial = {
        start: addDays(this.today, 1).getTime(),
        end: addDays(this.today, 3).getTime(),
    };
    protected readonly range = signal(true);
    protected readonly dates = signal<Selection>(this._initial);
    protected readonly editing = signal<Endpoint | undefined>(undefined);
    protected readonly cursor = signal(this._initial.start);
    protected readonly hover = signal<number | undefined>(undefined);
    protected readonly applied = signal('');
    protected readonly month = computed(() =>
        this._month.format(this.cursor()),
    );
    // Editing one endpoint keeps the other fixed.
    protected readonly earliest = computed(() =>
        this.editing() === 'end' ? this.dates().start : this.today,
    );
    private readonly _latest = computed(() =>
        this.range() && this.editing() === 'start'
            ? (this.dates().end ?? this.limit)
            : this.limit,
    );
    protected readonly first_month = computed(() =>
        isSameMonth(this.earliest(), this.cursor()),
    );
    protected readonly last_month = computed(() =>
        isSameMonth(this._latest(), this.cursor()),
    );
    protected readonly weekdays = [
        'Mon',
        'Tue',
        'Wed',
        'Thu',
        'Fri',
        'Sat',
        'Sun',
    ];
    private readonly _month_start = computed(() =>
        startOfMonth(this.cursor()).getTime(),
    );
    protected readonly days = computed(() => {
        const first = monday(this._month_start());
        return Array.from({ length: 42 }, (_, i) => {
            const date = addDays(first, i);
            const day = date.getTime();
            return {
                day,
                label: this._full_date.format(day),
                number: date.getDate(),
                outside: !isSameMonth(day, this._month_start()),
                disabled: day < this.earliest() || day > this._latest(),
            };
        });
    });
    protected readonly highlight = computed(() => {
        const { start, end } = this.dates();
        const other = end ?? this.hover() ?? start;
        return { start: Math.min(start, other), end: Math.max(start, other) };
    });

    protected readonly times = signal(TIMES);
    protected readonly start_at = computed(() =>
        atTime(this.dates().start, this.times().start),
    );
    protected readonly end_at = computed(() => {
        const end = this.dates().end;
        return end === undefined ? undefined : atTime(end, this.times().end);
    });
    protected readonly invalid_order = computed(() => {
        const start = this.start_at();
        const end = this.end_at();
        return start !== undefined && end !== undefined && end <= start;
    });
    protected readonly fields = form(this.times, (schema) => {
        required(schema.start);
        required(schema.end);
        validate(schema.start, () =>
            this.start_at() === undefined ? { kind: 'time' } : null,
        );
        validate(schema.end, () => {
            if (this.invalid_order()) return { kind: 'order' };
            if (this.dates().end !== undefined && this.end_at() === undefined)
                return { kind: 'time' };
            return null;
        });
    });
    protected readonly field_error = computed(() =>
        [this.fields.start(), this.fields.end()].some(
            (field) => field.touched() && field.invalid(),
        ),
    );
    protected readonly summary = computed(() => {
        const start = this.start_at();
        const end = this.end_at();
        if (this.dates().end === undefined)
            return { message: 'Choose the end date.' };
        if (start === undefined || end === undefined)
            return { message: 'Enter valid local times.' };
        if (this.invalid_order())
            return { message: 'End time must be after start time.' };
        return {
            duration: duration(differenceInMinutes(end, start)),
            interval: formatDateTime(start) + ' – ' + formatDateTime(end),
        };
    });

    protected setMode(range: boolean) {
        if (this.range() === range) return;
        const { start } = this.dates();
        this.range.set(range);
        this.setDates(range ? { start } : { start, end: start });
        this.cursor.set(start);
    }

    protected edit(endpoint: Endpoint) {
        if (this.editing() === endpoint) {
            this.editing.set(undefined);
            return;
        }
        this.editing.set(endpoint);
        this.move(this.dates()[endpoint] ?? this.dates().start);
    }

    protected pick(day: number) {
        const { start, end } = this.dates();
        if (!this.range()) this.setDates({ start: day, end: day });
        else if (this.editing() === 'start') this.setDates({ start: day, end });
        else if (this.editing() === 'end' || end === undefined)
            this.setDates({
                start: Math.min(start, day),
                end: Math.max(start, day),
            });
        else this.setDates({ start: day });
        this.move(day);
    }

    private setDates(value: Selection) {
        this.dates.set(value);
        this.editing.set(undefined);
        this.hover.set(undefined);
        this.applied.set('');
    }

    protected changeMonth(offset: number) {
        this.hover.set(undefined);
        this.move(addMonths(this.cursor(), offset).getTime(), false);
    }

    protected move(day: number, focus = true) {
        const target = Math.min(this._latest(), Math.max(this.earliest(), day));
        this.cursor.set(target);
        if (!focus) return;
        afterNextRender(
            () => {
                this._buttons()
                    .find((button) => button.nativeElement.tabIndex === 0)
                    ?.nativeElement.focus();
            },
            { injector: this._injector },
        );
    }

    protected onKey(event: KeyboardEvent, day: number) {
        const offsets: Record<string, number> = {
            ArrowLeft: -1,
            ArrowRight: 1,
            ArrowUp: -7,
            ArrowDown: 7,
        };
        let target: number;
        if (Object.hasOwn(offsets, event.key))
            target = addDays(day, offsets[event.key]).getTime();
        else if (event.key === 'Home') target = monday(day);
        else if (event.key === 'End')
            target = addDays(monday(day), 6).getTime();
        else if (event.key === 'PageUp' || event.key === 'PageDown') {
            const step = event.shiftKey ? 12 : 1;
            target = addMonths(
                day,
                event.key === 'PageUp' ? -step : step,
            ).getTime();
        } else if (event.key === 'Escape') {
            this.editing.set(undefined);
            this.hover.set(undefined);
            return;
        } else return;
        event.preventDefault();
        this.move(target);
        this.hover.set(this.cursor());
    }

    protected reset() {
        this.range.set(true);
        this.setDates(this._initial);
        this.cursor.set(this._initial.start);
        this.fields().reset(TIMES);
    }
}

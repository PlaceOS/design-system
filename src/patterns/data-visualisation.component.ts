import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { addDays, startOfWeek } from 'date-fns';
import { IconComponent } from '../controls/icon.component';
import { DashboardComponent, WidgetDirective } from './dashboard.component';
import { ROOMS } from './sample-rooms';

// The sample hour columns use this order.
const ROOMS_IN_REPORT = ['Acacia', 'Banksia', 'Casuarina'].map(
    (name) => ROOMS.find((room) => room.name === name)!,
);
const HOURS_PER_ROOM = 8;
const DAILY_CAPACITY = HOURS_PER_ROOM * ROOMS_IN_REPORT.length;
const SERIES = [
    { key: 'booked', label: 'Booked' },
    { key: 'occupied', label: 'Occupied' },
] as const;
type Series = (typeof SERIES)[number]['key'];

// Four sample weeks from Monday to Sunday. Each room has eight available hours.
type Sample = [
    bookings: number,
    booked: number,
    acacia: number,
    banksia: number,
    casuarina: number,
];
const SAMPLES: Sample[] = [
    [9, 13, 3, 5, 2],
    [12, 19, 4, 6, 5],
    [10, 16, 3, 6, 3],
    [11, 18, 5, 7, 3],
    [8, 14, 4, 5, 2],
    [4, 6, 1, 3, 1],
    [2, 4, 1, 1, 0],
    [11, 16, 4, 6, 2],
    [14, 21, 5, 8, 4],
    [9, 15, 3, 6, 3],
    [13, 20, 5, 7, 4],
    [9, 14, 3, 5, 2],
    [5, 9, 2, 3, 1],
    [3, 5, 1, 2, 1],
    [12, 14, 3, 6, 2],
    [18, 19, 4, 7, 3],
    [10, 13, 3, 5, 2],
    [16, 22, 6, 7, 5],
    [13, 16, 4, 5, 3],
    [7, 8, 1, 3, 1],
    [4, 5, 1, 2, 0],
    [13, 16, 4, 6, 2],
    [12, 22, 6, 8, 4],
    [16, 17, 4, 6, 3],
    [14, 23, 6, 8, 5],
    [12, 18, 4, 6, 2],
    [4, 10, 2, 4, 1],
    [2, 6, 1, 2, 0],
];

function sum(values: number[]) {
    return values.reduce((total, value) => total + value, 0);
}

// A shared coordinate system keeps the plot and its focus targets aligned.
function points(values: number[], ceiling: number) {
    return values
        .map(
            (value, index) =>
                `${(100 * (index + 0.5)) / values.length},${100 - (100 * value) / ceiling}`,
        )
        .join(' ');
}

@Component({
    selector: 'app-data-visualisation',
    imports: [
        IconComponent,
        NgTemplateOutlet,
        DashboardComponent,
        WidgetDirective,
    ],
    templateUrl: './data-visualisation.component.html',
    styleUrl: './data-visualisation.component.css',
    host: { '(document:keydown.escape)': 'active.set(null)' },
})
export class DataVisualisationComponent {
    public readonly dashboard = input(false);
    protected readonly tower_rooms = ROOMS_IN_REPORT;
    protected readonly available_rooms = ROOMS_IN_REPORT.filter(
        (room) => room.status === 'Available',
    ).length;
    private readonly _locale = document.documentElement.lang;
    private readonly _weekday = new Intl.DateTimeFormat(this._locale, {
        weekday: 'short',
    });
    private readonly _date = new Intl.DateTimeFormat(this._locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
    });
    private readonly _range = new Intl.DateTimeFormat(this._locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
    private readonly _monday = startOfWeek(Date.now(), { weekStartsOn: 1 });
    private readonly _history = SAMPLES.map(
        ([bookings, booked, ...rooms], index) => {
            const date = addDays(this._monday, index - SAMPLES.length);
            const label = this._date.format(date);
            return {
                date,
                label,
                bookings,
                booked,
                rooms,
                occupied: sum(rooms),
            };
        },
    );
    protected readonly periods = [7, 14] as const;
    protected readonly period = signal<7 | 14>(7);
    protected readonly days = computed(() =>
        this._history.slice(-this.period()),
    );
    protected readonly range = computed(() => {
        const days = this.days();
        return this._range.formatRange(
            days[0].date,
            days[days.length - 1].date,
        );
    });
    protected readonly metrics = computed(() => {
        const previous = this._history.slice(
            -2 * this.period(),
            -this.period(),
        );
        const metrics = [
            { key: 'bookings', label: 'Bookings' },
            { key: 'booked', label: 'Booked hours' },
            { key: 'occupied', label: 'Occupied hours' },
        ] as const;
        return metrics.map((metric) => {
            const values = this.days().map((day) => day[metric.key]);
            const total = sum(values);
            const difference =
                total - sum(previous.map((day) => day[metric.key]));
            return {
                ...metric,
                total,
                difference,
                change: Math.abs(difference),
                points: points(values, Math.max(...values, 1)),
            };
        });
    });
    protected readonly capacity = computed(
        () => this.period() * HOURS_PER_ROOM,
    );
    protected readonly rooms = computed(() =>
        ROOMS_IN_REPORT.map(({ name }, index) => {
            const hours = sum(this.days().map((day) => day.rooms[index]));
            return {
                name,
                hours,
                percent: Math.round((100 * hours) / this.capacity()),
            };
        }).sort((a, b) => b.hours - a.hours),
    );

    protected readonly ticks = [4, 3, 2, 1, 0].map(
        (step) => (DAILY_CAPACITY * step) / 4,
    );
    protected readonly hidden = signal<Series | null>(null);
    protected readonly lines = computed(() =>
        SERIES.map((series) => ({
            ...series,
            points: points(
                this.days().map((day) => day[series.key]),
                DAILY_CAPACITY,
            ),
        })),
    );
    protected readonly visible = computed(() =>
        this.lines().filter((line) => line.key !== this.hidden()),
    );
    protected readonly columns = computed(() =>
        this.days().map((day) => {
            const values = this.visible().map(({ key, label }) => ({
                key,
                label,
                hours: day[key],
                height: (day[key] / DAILY_CAPACITY) * 100,
            }));
            const description = values
                .map((value) => value.label + ' ' + value.hours + ' h')
                .join(', ');
            return {
                label: day.label,
                weekday: this._weekday.format(day.date),
                tick: day.date.getDate(),
                values,
                // Place the tooltip in the larger gap above or below the series.
                below:
                    values[values.length - 1].height >= 100 - values[0].height,
                name: day.label + ', ' + description,
            };
        }),
    );
    protected readonly active = signal<number | null>(null);
    protected readonly cursor = signal(0);

    protected setPeriod(period: 7 | 14) {
        this.period.set(period);
        this.cursor.set(0);
        this.active.set(null);
    }

    protected toggle(key: Series) {
        if (!this.hidden()) this.hidden.set(key);
        else if (this.hidden() === key) this.hidden.set(null);
    }

    protected focus(index: number) {
        this.cursor.set(index);
        this.active.set(index);
    }

    protected onKey(event: KeyboardEvent, index: number) {
        const last = this.period() - 1;
        const next = {
            ArrowLeft: index - 1,
            ArrowRight: index + 1,
            Home: 0,
            End: last,
        }[event.key];
        if (typeof next !== 'number') return;
        event.preventDefault();
        const target = Math.min(last, Math.max(0, next));
        const button = event.currentTarget as HTMLButtonElement;
        button.parentElement.querySelectorAll('button')[target].focus();
    }
}

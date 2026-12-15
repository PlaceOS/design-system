import { Component, computed, signal } from '@angular/core';
import { startOfDay, subDays, subMinutes } from 'date-fns';
import { formatDateTime } from '../common/dates';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { AvatarComponent } from './avatar.component';
import { downloadFile } from './download';

const TYPES = {
    Rooms: 'meeting_room',
    Access: 'shield',
    Bookings: 'today',
};
interface Activity {
    id: string;
    time: Date;
    actor: string;
    source: 'Backoffice' | 'Workplace' | 'Automation';
    type: keyof typeof TYPES;
    action: string;
    target: string;
    changes: readonly { field: string; before: string; after: string }[];
}

function sampleActivity(now: Date): Activity[] {
    return [
        {
            id: 'EVT-1048',
            time: subMinutes(now, 8),
            actor: 'Avery Chen',
            source: 'Backoffice',
            type: 'Rooms',
            action: 'updated',
            target: 'Banksia',
            changes: [
                { field: 'Capacity', before: '6 seats', after: '8 seats' },
                { field: 'Video conferencing', before: 'Off', after: 'On' },
            ],
        },
        {
            id: 'EVT-1047',
            time: subMinutes(now, 42),
            actor: 'Sam Davis',
            source: 'Workplace',
            type: 'Bookings',
            action: 'rescheduled',
            target: 'Project planning',
            changes: [
                { field: 'Start time', before: '9:00 am', after: '10:00 am' },
                { field: 'End time', before: '10:00 am', after: '11:00 am' },
            ],
        },
        {
            id: 'EVT-1046',
            time: subMinutes(now, 103),
            actor: 'Room monitor',
            source: 'Automation',
            type: 'Rooms',
            action: 'changed the status of',
            target: 'Paperbark',
            changes: [
                { field: 'Room status', before: 'Available', after: 'Offline' },
            ],
        },
        {
            id: 'EVT-1045',
            time: subDays(now, 1),
            actor: 'Avery Chen',
            source: 'Backoffice',
            type: 'Access',
            action: 'changed the role of',
            target: 'Charlie Shah',
            changes: [
                {
                    field: 'North Tower role',
                    before: 'Viewer',
                    after: 'Operator',
                },
            ],
        },
        {
            id: 'EVT-1044',
            time: subMinutes(subDays(now, 1), 90),
            actor: 'Mia Nguyen',
            source: 'Workplace',
            type: 'Bookings',
            action: 'moved',
            target: 'Design review',
            changes: [{ field: 'Room', before: 'Acacia', after: 'Casuarina' }],
        },
        {
            id: 'EVT-1043',
            time: subDays(now, 3),
            actor: 'Avery Chen',
            source: 'Backoffice',
            type: 'Access',
            action: 'invited',
            target: 'Jordan Lee',
            changes: [
                {
                    field: 'Operator invitation',
                    before: 'None',
                    after: 'Pending',
                },
            ],
        },
        {
            id: 'EVT-1042',
            time: subDays(now, 4),
            actor: 'Booking policy',
            source: 'Automation',
            type: 'Bookings',
            action: 'released',
            target: 'Grevillea',
            changes: [
                {
                    field: 'Booking status',
                    before: 'Awaiting check-in',
                    after: 'Released',
                },
            ],
        },
    ];
}

@Component({
    selector: 'app-activity',
    imports: [
        AvatarComponent,
        FormFieldComponent,
        IconComponent,
        OptionComponent,
        SelectComponent,
    ],
    templateUrl: './activity.component.html',
    styleUrl: './activity.component.css',
})
export class ActivityComponent {
    private readonly _language = document.documentElement.lang;
    private readonly _day = new Intl.DateTimeFormat(this._language, {
        dateStyle: 'medium',
    });
    private readonly _clock = new Intl.DateTimeFormat(this._language, {
        timeStyle: 'short',
    });
    private readonly _now = new Date();
    private readonly _today = startOfDay(this._now).getTime();
    private readonly _yesterday = subDays(this._today, 1).getTime();
    private readonly _events = sampleActivity(this._now).map((event) => ({
        ...event,
        day: startOfDay(event.time).getTime(),
        clock: this._clock.format(event.time),
        timestamp: formatDateTime(event.time),
        iso: event.time.toISOString(),
    }));
    protected readonly zone = this._clock
        .resolvedOptions()
        .timeZone.replaceAll('_', ' ');
    protected readonly types = Object.keys(TYPES);
    protected readonly icons = TYPES;
    protected readonly actors = [
        ...new Set(this._events.map((event) => event.actor)),
    ].sort();
    protected readonly dates = [
        ...new Set(this._events.map((event) => event.day)),
    ].map((day) => ({
        day,
        date: this._day.format(day),
        label:
            day === this._today
                ? 'Today'
                : day === this._yesterday
                  ? 'Yesterday'
                  : '',
    }));
    protected readonly query = signal('');
    protected readonly type = signal('');
    protected readonly actor = signal('');
    protected readonly date = signal<number | ''>('');
    protected readonly filtered = computed(
        () =>
            !!(
                this.query() ||
                this.type() ||
                this.actor() ||
                this.date() !== ''
            ),
    );
    protected readonly expanded = signal([this._events[0].id]);
    protected readonly results = computed(() => {
        const term = this.query().trim().toLowerCase();
        return this._events.filter(
            (event) =>
                (!this.type() || event.type === this.type()) &&
                (!this.actor() || event.actor === this.actor()) &&
                (this.date() === '' || event.day === this.date()) &&
                (!term ||
                    [
                        event.id,
                        event.actor,
                        event.action,
                        event.target,
                        event.source,
                        event.type,
                        ...event.changes.flatMap((change) => [
                            change.field,
                            change.before,
                            change.after,
                        ]),
                    ]
                        .join(' ')
                        .toLowerCase()
                        .includes(term)),
        );
    });
    protected readonly groups = computed(() =>
        this.dates
            .map((date) => ({
                ...date,
                events: this.results().filter(
                    (event) => event.day === date.day,
                ),
            }))
            .filter((group) => group.events.length),
    );

    protected toggle(id: string) {
        this.expanded.update((ids) =>
            ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
        );
    }

    protected clear(search: HTMLInputElement) {
        this.query.set('');
        this.type.set('');
        this.actor.set('');
        this.date.set('');
        search.focus();
    }

    protected exportCsv() {
        const rows = this.results().flatMap((event) =>
            event.changes.map((change) =>
                [
                    event.id,
                    event.iso,
                    event.actor,
                    event.source,
                    event.type,
                    event.action,
                    event.target,
                    change.field,
                    change.before,
                    change.after,
                ]
                    .map((value) => '"' + value.replaceAll('"', '""') + '"')
                    .join(','),
            ),
        );
        downloadFile(
            'north-tower-activity.csv',
            'text/csv;charset=utf-8',
            [
                'Event ID,Time (UTC),Actor,Source,Type,Action,Target,Field,Before,After',
                ...rows,
            ].join('\r\n'),
        );
    }
}

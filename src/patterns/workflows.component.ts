import { Dialog, DialogRef } from '@angular/cdk/dialog';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    OnDestroy,
    signal,
    viewChild,
} from '@angular/core';
import {
    email,
    form,
    FormField,
    max,
    maxLength,
    min,
    pattern,
    required,
    validate,
} from '@angular/forms/signals';
import {
    addDays,
    addYears,
    formatISO,
    parseISO,
    setHours,
    startOfDay,
} from 'date-fns';
import { focusFirstInvalid } from '../common/forms';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';
import { ROOMS } from './sample-rooms';

const SERVICES = {
    catering: false,
    menu: 'Tea and coffee',
    servings: 6,
    dietary_notes: '',
    video_call: false,
    platform: 'Microsoft Teams',
    whiteboard: true,
};

@Component({
    selector: 'app-workflows',
    imports: [
        FormField,
        FormFieldComponent,
        SelectComponent,
        OptionComponent,
        IconComponent,
    ],
    templateUrl: './workflows.component.html',
    styleUrl: './workflows.component.css',
})
export class WorkflowsComponent implements OnDestroy {
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _heading =
        viewChild.required<ElementRef<HTMLElement>>('heading');
    private _discard?: DialogRef<boolean>;
    private readonly _tomorrow = startOfDay(addDays(Date.now(), 1));
    private readonly _locale = document.documentElement.lang;
    private readonly _date = new Intl.DateTimeFormat(this._locale, {
        dateStyle: 'medium',
    });
    private readonly _clock = new Intl.DateTimeFormat(this._locale, {
        hour: 'numeric',
        minute: '2-digit',
    });
    protected readonly earliest = formatISO(this._tomorrow, {
        representation: 'date',
    });
    protected readonly latest = formatISO(addYears(Date.now(), 1), {
        representation: 'date',
    });
    protected readonly rooms = ROOMS.filter(
        (room) => room.building === 'North Tower',
    ).slice(0, 3);
    protected readonly times = Array.from({ length: 8 }, (_, i) => {
        const start = this._clock.format(setHours(this._tomorrow, 9 + i));
        const end = this._clock.format(setHours(this._tomorrow, 10 + i));
        return start + ' – ' + end;
    });
    protected readonly menus = ['Tea and coffee', 'Morning tea', 'Light lunch'];
    protected readonly platforms = ['Microsoft Teams', 'Google Meet', 'Zoom'];
    protected readonly steps = ['Details', 'Services', 'Review'] as const;
    protected readonly step = signal(0);
    protected readonly editing = signal(false);
    protected readonly attempted = signal(false);

    private readonly _initial = {
        meeting_title: 'Project planning',
        organiser_email: 'alex@example.com',
        room: 'Banksia',
        attendees: 6,
        date: this.earliest,
        time: this.times[1],
    };
    protected readonly meeting = signal(this._initial);
    protected readonly room = computed(() =>
        this.rooms.find((room) => room.name === this.meeting().room),
    );
    protected readonly details = form(this.meeting, (path) => {
        required(path.meeting_title);
        pattern(path.meeting_title, /\S/);
        maxLength(path.meeting_title, 80);
        required(path.organiser_email);
        email(path.organiser_email);
        maxLength(path.organiser_email, 120);
        required(path.attendees);
        min(path.attendees, 1);
        max(path.attendees, () => this.room().seats);
        validate(path.attendees, ({ value }) =>
            Number.isInteger(value()) ? undefined : { kind: 'integer' },
        );
        required(path.date);
        validate(path.date, ({ value }) =>
            value()?.length === 10 &&
            value() >= this.earliest &&
            value() <= this.latest
                ? undefined
                : { kind: 'date' },
        );
    });
    protected readonly extras = signal(SERVICES);
    protected readonly services = form(this.extras, (path) => {
        required(path.servings, {
            when: ({ valueOf }) => valueOf(path.catering),
        });
        validate(path.servings, ({ value, valueOf }) => {
            if (!valueOf(path.catering)) return;
            if (
                !Number.isInteger(value()) ||
                value() < 1 ||
                value() > this.meeting().attendees
            )
                return { kind: 'servings' };
        });
        maxLength(path.dietary_notes, 120);
    });

    protected readonly errors = computed(() => {
        if (!this.attempted()) return [];
        const controls =
            this.step() === 0
                ? [
                      {
                          name: 'Meeting title',
                          field: this.details.meeting_title,
                      },
                      {
                          name: 'Organiser email',
                          field: this.details.organiser_email,
                      },
                      { name: 'Attendees', field: this.details.attendees },
                      { name: 'Date', field: this.details.date },
                  ]
                : [
                      { name: 'Servings', field: this.services.servings },
                      {
                          name: 'Dietary requirements',
                          field: this.services.dietary_notes,
                      },
                  ];
        return controls.filter((control) => control.field().invalid());
    });
    protected readonly date_label = computed(() =>
        this.details.date().valid()
            ? this._date.format(parseISO(this.meeting().date))
            : 'Choose a date',
    );
    // Exclude hidden answers from the review and the submitted example.
    protected readonly selections = computed(() => {
        const extras = this.extras();
        const items: string[] = [];
        if (extras.catering) {
            items.push(
                this.services.servings().valid()
                    ? extras.menu + ' for ' + extras.servings
                    : extras.menu,
            );
            if (extras.dietary_notes.trim())
                items.push('Dietary needs · ' + extras.dietary_notes.trim());
        }
        if (extras.video_call) items.push(extras.platform);
        if (extras.whiteboard) items.push('Whiteboard');
        return items;
    });
    protected readonly review = computed(() => {
        const meeting = this.meeting();
        const room = this.room();
        return {
            title: meeting.meeting_title.trim(),
            email: meeting.organiser_email,
            location: room.name + ' · Level ' + room.floor + ', North Tower',
            attendees: meeting.attendees,
            when: this.date_label() + ' · ' + meeting.time,
            services: this.selections(),
        };
    });
    protected readonly submitted = signal<
        ReturnType<typeof this.review> | undefined
    >(undefined);

    protected goTo(step: number) {
        this.editing.set(this.step() === 2 && step === 0);
        this.show(step);
    }

    private show(step: number) {
        this.step.set(step);
        this.attempted.set(false);
        afterNextRender(() => this._heading().nativeElement.focus(), {
            injector: this._injector,
        });
    }

    protected advance() {
        if (this.submitted()) return;
        if (this.step() === 0) {
            this.details().markAsTouched();
            if (this.details().invalid()) {
                this.attempted.set(true);
                focusFirstInvalid(this.details);
                return;
            }
            // Use the headcount as the default until the user chooses catering.
            if (!this.services.catering().dirty())
                this.services.servings().value.set(this.meeting().attendees);
            if (!this.editing()) {
                this.show(1);
                return;
            }
        }
        // A smaller meeting can invalidate catering selected on a previous step.
        this.services().markAsTouched();
        if (this.services().invalid()) {
            const mounted = this.step() === 1;
            if (!mounted) this.show(1);
            this.attempted.set(true);
            if (mounted) focusFirstInvalid(this.services);
            else
                afterNextRender(() => focusFirstInvalid(this.services), {
                    injector: this._injector,
                });
            return;
        }
        if (this.step() === 2) this.submitted.set(this.review());
        this.show(2);
    }

    protected reset() {
        if (this._discard) return;
        if (
            this.submitted() ||
            (!this.details().dirty() && !this.services().dirty())
        ) {
            this.restart();
            return;
        }
        this._discard = confirmAction(this._dialog, {
            title: 'Discard this request?',
            description:
                'This clears your changes and restores the sample meeting.',
            cancel: 'Keep editing',
            action: 'Discard changes',
            danger: true,
        });
        this._discard.closed.subscribe((discard) => {
            this._discard = undefined;
            if (discard) this.restart();
        });
    }

    private restart() {
        this.details().reset(this._initial);
        this.services().reset(SERVICES);
        this.editing.set(false);
        this.submitted.set(undefined);
        this.show(0);
    }

    public ngOnDestroy() {
        this._discard?.close(false);
    }
}

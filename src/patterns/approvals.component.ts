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
    TemplateRef,
    viewChild,
    viewChildren,
} from '@angular/core';
import { form, FormField, maxLength, validate } from '@angular/forms/signals';
import { formatDateTime } from '../common/dates';
import { focusFirstInvalid } from '../common/forms';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { AvatarComponent } from './avatar.component';
import {
    BookingRequest,
    closed,
    decide,
    Decision,
    eligible,
    NOTE_LIMIT,
    PEOPLE,
    permitted,
    Person,
    responsible,
    REVIEWER,
    sampleRequests,
} from './booking-approval';
import { confirmAction } from './confirmation.component';

type Editor = Exclude<Decision['type'], 'Approve' | 'Recall'>;

@Component({
    selector: 'app-approvals',
    imports: [
        AvatarComponent,
        IconComponent,
        FormField,
        FormFieldComponent,
        SelectComponent,
        OptionComponent,
    ],
    templateUrl: './approvals.component.html',
    styleUrl: './approvals.component.css',
})
export class ApprovalsComponent implements OnDestroy {
    protected readonly people = PEOPLE;
    protected readonly note_limit = NOTE_LIMIT;
    protected readonly reviewer = REVIEWER;
    protected readonly timestamp = formatDateTime;
    protected readonly responsible = responsible;
    protected readonly closed = closed;
    protected readonly actor = signal<Person>(REVIEWER);
    private readonly _requests = signal(sampleRequests());
    private readonly _id = signal(this._requests()[0].id);
    protected readonly finished = signal(false);
    protected readonly reading = signal(false);
    protected readonly open_count = computed(
        () => this._requests().filter((item) => !closed(item)).length,
    );
    protected readonly closed_count = computed(
        () => this._requests().length - this.open_count(),
    );
    protected readonly visible = computed(() =>
        this._requests().filter((item) => closed(item) === this.finished()),
    );
    protected readonly selected = computed(
        () =>
            this.visible().find((item) => item.id === this._id()) ??
            this.visible()[0],
    );
    protected readonly delegates = computed(() => eligible(this.selected()));
    protected readonly expanded = signal(false);
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _heading = viewChild<ElementRef<HTMLElement>>('heading');
    private readonly _entries =
        viewChildren<ElementRef<HTMLButtonElement>>('entry');
    private readonly _editor =
        viewChild.required<TemplateRef<unknown>>('editor');
    private _modal?: DialogRef<unknown>;

    protected readonly mode = signal<Editor>('Request changes');
    protected readonly draft = signal({
        note: '',
        count: '',
        delegate: '' as Person | '',
    });
    protected readonly revising = computed(() => this.mode() === 'Resubmit');
    protected readonly delegating = computed(() => this.mode() === 'Delegate');
    protected readonly note_label = computed(
        () =>
            ({
                'Request changes': 'What needs to change?',
                Reject: 'Reason for rejection',
                Delegate: 'Note for the delegate',
                Resubmit: 'Meeting purpose',
            })[this.mode()],
    );
    protected readonly unchanged = computed(
        () =>
            this.revising() &&
            Number(this.draft().count) === this.selected()?.people &&
            this.draft().note.trim() === this.selected()?.purpose,
    );
    protected readonly fields = form(this.draft, (schema) => {
        maxLength(schema.note, NOTE_LIMIT);
        maxLength(schema.count, 5);
        validate(schema.note, ({ value }) =>
            !this.delegating() && !value().trim()
                ? { kind: 'blank' }
                : undefined,
        );
        validate(schema.count, ({ value }) =>
            this.revising() &&
            (!/^[1-9]\d?$/.test(value()) ||
                Number(value()) > this.selected()?.room.seats)
                ? { kind: 'capacity' }
                : undefined,
        );
        validate(schema.delegate, ({ value }) =>
            this.delegating() && !value() ? { kind: 'required' } : undefined,
        );
    });

    public ngOnDestroy() {
        this._modal?.close();
    }

    protected label(request: BookingRequest) {
        if (request.status !== 'Pending') return request.status;
        if (request.people > request.room.seats) return 'Over capacity';
        return request.reviewer === REVIEWER ? 'Pending' : 'Delegated';
    }

    protected can(action: Decision['type']) {
        return permitted(this.selected(), this.actor(), action);
    }

    protected filter(finished: boolean) {
        this.finished.set(finished);
        this.expanded.set(false);
        this.reading.set(false);
    }

    protected read(item: BookingRequest) {
        this._id.set(item.id);
        this.expanded.set(false);
        this.reading.set(true);
        this.focusHeading();
    }

    protected back() {
        this.reading.set(false);
        const index = this.visible().indexOf(this.selected());
        afterNextRender(() => this._entries()[index]?.nativeElement.focus(), {
            injector: this._injector,
        });
    }

    protected preview(person: Person) {
        this.actor.set(person);
        this.focusHeading();
    }

    protected reset() {
        this._requests.set(sampleRequests());
        this._id.set(this._requests()[0].id);
        this.actor.set(REVIEWER);
        this.filter(false);
    }

    protected confirm(type: 'Approve' | 'Recall', trigger: HTMLElement) {
        const request = this.selected();
        const ref = confirmAction(
            this._dialog,
            type === 'Approve'
                ? {
                      title: 'Approve “' + request.title + '”?',
                      description:
                          'This confirms ' +
                          request.room.name +
                          ' for ' +
                          request.requester +
                          ' on ' +
                          formatDateTime(request.start) +
                          '. The decision is final.',
                      action: 'Approve booking',
                  }
                : {
                      title: 'Take back “' + request.title + '”?',
                      description:
                          request.reviewer +
                          ' will no longer be able to decide this request. You will review it again.',
                      action: 'Take back review',
                  },
            trigger,
        );
        this._modal = ref;
        ref.closed.subscribe((ok) => {
            if (ok) this.apply({ type });
        });
    }

    protected edit(action: Editor, trigger: HTMLElement) {
        this.mode.set(action);
        const request = this.selected();
        this.fields().reset({
            note: this.revising() ? request.purpose : '',
            count: String(request.people),
            delegate: '',
        });
        this._modal = this._dialog.open(this._editor(), {
            ariaLabel: action + ' · ' + request.title,
            width: '460px',
            maxWidth: '94vw',
            restoreFocus: trigger,
            autoFocus: this.delegating()
                ? '#delegate'
                : this.revising()
                  ? '#attendees'
                  : '#review-note',
        });
    }

    protected cancel() {
        this._modal?.close();
    }

    protected submit() {
        this.fields().markAsTouched();
        if (this.fields().invalid()) {
            focusFirstInvalid(this.fields, this._injector);
            return;
        }
        if (this.unchanged()) return;
        const type = this.mode();
        const { delegate, note, count } = this.draft();
        this.cancel();
        if (type === 'Delegate') {
            if (delegate) this.apply({ type, to: delegate, note });
        } else if (type === 'Resubmit')
            this.apply({ type, people: Number(count), purpose: note });
        else this.apply({ type, note });
    }

    private apply(decision: Decision) {
        const request = this.selected();
        const result = decide(request, this.actor(), decision);
        if (result === request) return;
        this._requests.update((items) =>
            items.map((item) => (item === request ? result : item)),
        );
        this._id.set(result.id);
        this.finished.set(closed(result));
        this.expanded.set(false);
        this.focusHeading();
    }

    private focusHeading() {
        afterNextRender(() => this._heading()?.nativeElement.focus(), {
            injector: this._injector,
        });
    }
}

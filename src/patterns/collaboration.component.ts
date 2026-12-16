import {
    afterNextRender,
    Component,
    computed,
    inject,
    Injector,
    OnDestroy,
    signal,
} from '@angular/core';
import {
    form,
    FormField,
    maxLength,
    pattern,
    required,
} from '@angular/forms/signals';
import { FormFieldComponent } from '../controls/form-field.component';
import { IconComponent } from '../controls/icon.component';
import { AvatarComponent } from './avatar.component';

const SAVED = 'Booking saved.';
const BOOKING = { title: 'Quarterly planning', setup: 'Boardroom for eight' };
const DRAFT = { ...BOOKING, title: 'Q3 planning workshop' };
type Field = keyof typeof BOOKING;
const FIELDS = [
    {
        key: 'title',
        label: 'Booking title',
        action: 'Change title',
        icon: 'edit',
        samples: ['Strategy workshop', 'Team planning session'],
    },
    {
        key: 'setup',
        label: 'Room setup',
        action: 'Change setup',
        icon: 'meeting_room',
        samples: ['Two tables of four', 'Chairs in a circle'],
    },
] as const;
type Edit = (typeof FIELDS)[number];

@Component({
    selector: 'app-collaboration',
    imports: [AvatarComponent, FormField, FormFieldComponent, IconComponent],
    templateUrl: './collaboration.component.html',
    styleUrls: ['./simulation.css', './collaboration.component.css'],
})
export class CollaborationComponent implements OnDestroy {
    protected readonly fields = FIELDS;
    protected readonly saved = signal(BOOKING);
    protected readonly draft = signal(DRAFT);
    protected readonly editor = form(this.draft, (schema) => {
        for (const { key } of FIELDS) {
            required(schema[key]);
            pattern(schema[key], /\S/);
            maxLength(schema[key], 80);
        }
    });
    // Keep the first value that both editors saw until the user resolves that field.
    protected readonly original = signal<Partial<typeof BOOKING>>({});
    protected readonly conflicts = computed(() =>
        FIELDS.filter(({ key }) => this.original()[key] !== undefined),
    );
    protected readonly dirty = computed(() =>
        FIELDS.some(({ key }) => this.draft()[key] !== this.saved()[key]),
    );
    protected readonly can_save = computed(
        () => this.dirty() && !this.conflicts().length && this.editor().valid(),
    );
    protected readonly revision = signal(1);
    protected readonly delayed = signal(false);
    protected readonly pending = signal<Field | null>(null);
    protected readonly notice = signal('');
    protected readonly confirmed = computed(() => this.notice() === SAVED);
    private readonly _injector = inject(Injector);
    private _timer?: ReturnType<typeof setTimeout>;

    public ngOnDestroy() {
        clearTimeout(this._timer);
    }

    protected next(field: Edit) {
        const [first, second] = field.samples;
        return this.saved()[field.key] === first ? second : first;
    }

    protected simulate(field: Edit, panel: HTMLElement) {
        if (this.pending()) return;
        const base = this.saved()[field.key];
        const incoming = this.next(field);
        if (this.delayed()) {
            this.pending.set(field.key);
            this._timer = setTimeout(() => {
                this.keepTypingPosition(panel);
                this.pending.set(null);
                // Maya started from an older version. Do not overwrite an intervening save.
                const latest = this.saved()[field.key];
                if (latest !== base) {
                    this.notice.set(
                        latest === incoming
                            ? 'Maya made the same change. The booking is up to date.'
                            : 'Your saved ' +
                                  field.label.toLowerCase() +
                                  ' has changed. Maya needs to review her edit.',
                    );
                    return;
                }
                this.receive(field, incoming);
            }, 5000);
            return;
        }
        this.receive(field, incoming);
        // Bring a manual example into view on mobile. Live events never move focus.
        afterNextRender(
            () => {
                const row = panel.querySelector<HTMLElement>(
                    '#row-' + field.key,
                );
                if (row && row.getBoundingClientRect().top < 120) {
                    row.querySelector('input')?.focus({ preventScroll: true });
                    row.scrollIntoView({ block: 'center' });
                }
            },
            { injector: this._injector },
        );
    }

    // An inline comparison can open above the field while someone is typing.
    private keepTypingPosition(panel: HTMLElement) {
        const input = panel.querySelector('input:focus');
        if (!input) return;
        const top = input.getBoundingClientRect().top;
        if (top < 0 || top > window.innerHeight) return;
        afterNextRender(
            () => {
                if (input.matches(':focus')) {
                    window.scrollBy(0, input.getBoundingClientRect().top - top);
                }
            },
            { injector: this._injector },
        );
    }

    protected cancelUpdate() {
        clearTimeout(this._timer);
        this.pending.set(null);
    }

    private receive(field: Edit, incoming: string) {
        const key = field.key;
        const current = this.saved()[key];
        const local = this.draft()[key];
        this.saved.update((saved) => ({ ...saved, [key]: incoming }));
        this.revision.update((value) => value + 1);
        if (current === local) {
            this.draft.update((draft) => ({ ...draft, [key]: incoming }));
        } else if (local === incoming || this.original()[key] === incoming) {
            this.clearConflict(key);
        } else {
            this.original.update((values) => ({
                ...values,
                [key]: values[key] ?? current,
            }));
        }
        this.notice.set('Maya updated the ' + field.label.toLowerCase() + '.');
    }

    protected edit(key: Field, value: string) {
        this.notice.set('');
        if (value === this.saved()[key]) this.clearConflict(key);
    }

    protected resolve(key: Field, use_saved: boolean, input: HTMLInputElement) {
        if (use_saved) {
            this.draft.update((draft) => ({
                ...draft,
                [key]: this.saved()[key],
            }));
        }
        this.clearConflict(key);
        this.notice.set(
            use_saved ? 'Applied Maya’s change.' : 'Kept your draft.',
        );
        input.focus();
    }

    private clearConflict(key: Field) {
        this.original.update((values) => ({ ...values, [key]: undefined }));
    }

    protected save(status: HTMLElement) {
        if (!this.can_save()) return;
        this.saved.set(this.draft());
        this.revision.update((value) => value + 1);
        this.notice.set(SAVED);
        afterNextRender(() => status.focus(), { injector: this._injector });
    }

    protected reset() {
        this.cancelUpdate();
        this.delayed.set(false);
        this.saved.set(BOOKING);
        this.editor().reset(DRAFT);
        this.original.set({});
        this.revision.set(1);
        this.notice.set('');
    }
}

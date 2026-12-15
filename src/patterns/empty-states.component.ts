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
import {
    form,
    FormField,
    maxLength,
    pattern,
    required,
} from '@angular/forms/signals';
import { focusFirstInvalid } from '../common/forms';
import { FormFieldComponent } from '../controls/form-field.component';
import { IconComponent } from '../controls/icon.component';
import { AvatarComponent } from './avatar.component';

const BLANK = {
    name: '',
    company: '',
    badge: false,
    parking: false,
    registration: '',
};
type Visitor = typeof BLANK & { arrived: boolean };
const SAMPLES: Visitor[] = [
    {
        ...BLANK,
        name: 'Asha Patel',
        company: 'Studio North',
        badge: true,
        arrived: false,
    },
    { ...BLANK, name: 'Liam Chen', company: 'Harbour Design', arrived: false },
    { ...BLANK, name: 'Zoe Martin', company: 'Harbour Design', arrived: false },
];
const EXAMPLES = [
    {
        id: 'first',
        label: 'First use',
        icon: 'person',
        hint: 'Start with a new list and add a visitor.',
    },
    {
        id: 'search',
        label: 'No matches',
        icon: 'search',
        hint: 'Clear a search without changing the list.',
    },
    {
        id: 'waiting',
        label: 'Waiting for arrivals',
        icon: 'schedule',
        hint: 'See what appears before anyone checks in.',
    },
    {
        id: 'complete',
        label: 'All checked in',
        icon: 'check',
        hint: 'Show that the last visitor has arrived.',
    },
] as const;
type Example = (typeof EXAMPLES)[number]['id'];

@Component({
    selector: 'app-empty-states',
    imports: [AvatarComponent, FormField, FormFieldComponent, IconComponent],
    templateUrl: './empty-states.component.html',
    styleUrls: ['./simulation.css', './empty-states.component.css'],
})
export class EmptyStatesComponent {
    private readonly _injector = inject(Injector);
    private readonly _target = viewChild<ElementRef<HTMLElement>>('target');
    private readonly _search =
        viewChild<ElementRef<HTMLInputElement>>('search');
    protected readonly examples = EXAMPLES;
    protected readonly limit = 8;
    protected readonly visitors = signal<Visitor[]>([]);
    protected readonly arrived = signal(false);
    protected readonly query = signal('');
    protected readonly list = computed(() =>
        this.visitors().filter((person) => person.arrived === this.arrived()),
    );
    protected readonly matches = computed(() => {
        const term = this.query().trim().toLowerCase();
        return this.list().filter(({ name, company }) =>
            (name + ' ' + company).toLowerCase().includes(term),
        );
    });
    protected readonly adding = signal(false);
    protected readonly expanded = signal(false);
    protected readonly draft = signal(BLANK);
    protected readonly fields = form(this.draft, (path) => {
        required(path.name);
        pattern(path.name, /\S/);
        maxLength(path.name, 60);
        maxLength(path.company, 60);
        required(path.registration, {
            when: ({ valueOf }) => valueOf(path.parking),
        });
        pattern(path.registration, /\S/, {
            when: ({ valueOf }) => valueOf(path.parking),
        });
        maxLength(path.registration, 16);
    });
    protected readonly summary = computed(() => {
        const { badge, parking, registration } = this.draft();
        return [
            badge && 'Visitor badge',
            parking &&
                'Parking · ' + (registration.trim() || 'Registration required'),
        ]
            .filter(Boolean)
            .join(' · ');
    });

    protected load(example: Example) {
        this.adding.set(false);
        this.visitors.set(
            example === 'first'
                ? []
                : SAMPLES.map((person) => ({
                      ...person,
                      arrived: example === 'complete',
                  })),
        );
        this.arrived.set(example === 'waiting');
        this.query.set(example === 'search' ? 'Banksia' : '');
        this.focusTarget();
    }

    protected changeView(arrived: boolean) {
        this.arrived.set(arrived);
        this.query.set('');
    }

    protected clearSearch() {
        this.query.set('');
        this._search()?.nativeElement.focus();
    }

    protected start() {
        this.fields().reset(BLANK);
        this.expanded.set(false);
        this.adding.set(true);
        this.focusTarget();
    }

    protected cancel() {
        this.adding.set(false);
        this.focusTarget();
    }

    protected save() {
        if (!this.adding() || this.visitors().length >= this.limit) return;
        this.fields().markAsTouched();
        if (this.fields().invalid()) {
            if (this.fields.registration().invalid()) this.expanded.set(true);
            afterNextRender(() => focusFirstInvalid(this.fields), {
                injector: this._injector,
            });
            return;
        }
        const { name, company, badge, parking, registration } = this.draft();
        const visitor = {
            name: name.trim(),
            company: company.trim(),
            badge,
            parking,
            registration: parking ? registration.trim() : '',
            arrived: false,
        };
        this.visitors.update((list) => [visitor, ...list]);
        this.changeView(false);
        this.adding.set(false);
        this.focusTarget();
    }

    protected checkIn(visitor: Visitor) {
        this.visitors.update((list) =>
            list.map((person) =>
                person === visitor ? { ...person, arrived: true } : person,
            ),
        );
        if (!this.list().length) this.query.set('');
        this.focusTarget();
    }

    private focusTarget() {
        afterNextRender(
            () => {
                const target = this._target()?.nativeElement;
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: 'nearest' });
            },
            { injector: this._injector },
        );
    }
}

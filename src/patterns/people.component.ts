import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { NgTemplateOutlet } from '@angular/common';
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
} from '@angular/core';
import {
    email,
    form,
    FormField,
    maxLength,
    required,
    validate,
} from '@angular/forms/signals';
import { focusFirstInvalid } from '../common/forms';
import { notify } from '../common/notifications';
import {
    AutocompleteComponent,
    AutocompleteTriggerDirective,
} from '../controls/autocomplete.component';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { AvatarComponent } from './avatar.component';
import { confirmAction } from './confirmation.component';
import { clearToasts } from './example-toasts';

const ROLES = [
    {
        name: 'Viewer',
        icon: 'visibility',
        description: 'View rooms and their availability.',
    },
    {
        name: 'Operator',
        icon: 'settings',
        description: 'View rooms and operate room equipment.',
    },
    {
        name: 'Manager',
        icon: 'shield',
        description: 'Operate equipment, invite people and manage access.',
    },
] as const;
type Role = (typeof ROLES)[number]['name'];
interface Person {
    name: string;
    email: string;
}
interface Member extends Person {
    role: Role;
    source: 'Direct' | 'Facilities' | 'Invitation';
}

function person(name: string): Person {
    return {
        name,
        email: name.toLowerCase().replaceAll(' ', '.') + '@example.com',
    };
}
const SELF = person('Avery Chen');
const MEMBERS: readonly Member[] = [
    { ...SELF, role: 'Manager', source: 'Direct' },
    { ...person('Charlie Shah'), role: 'Operator', source: 'Direct' },
    { ...person('Sam Davis'), role: 'Viewer', source: 'Facilities' },
    { ...person('Mia Nguyen'), role: 'Viewer', source: 'Direct' },
    { ...person('Jordan Lee'), role: 'Operator', source: 'Invitation' },
];
const DIRECTORY = [
    ...MEMBERS,
    person('Olivia Cruz'),
    person('Kai Wilson'),
    person('Priya Rao'),
];
const LIMIT = 20;

function matches(person: Person, query: string) {
    const term = query.trim().toLowerCase();
    return (
        person.name.toLowerCase().includes(term) || person.email.includes(term)
    );
}

@Component({
    selector: 'app-people',
    imports: [
        AvatarComponent,
        AutocompleteComponent,
        AutocompleteTriggerDirective,
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        FormField,
        FormFieldComponent,
        IconComponent,
        NgTemplateOutlet,
        OptionComponent,
        SelectComponent,
    ],
    templateUrl: './people.component.html',
    styleUrl: './people.component.css',
})
export class PeopleComponent implements OnDestroy {
    private readonly _injector = inject(Injector);
    private readonly _dialog = inject(Dialog);
    private readonly _editor =
        viewChild.required<TemplateRef<unknown>>('editor');
    private readonly _search =
        viewChild.required<ElementRef<HTMLInputElement>>('search');
    private readonly _lookup = viewChild(AutocompleteTriggerDirective);
    private _modal?: DialogRef<unknown>;
    private _confirmation?: DialogRef<boolean>;
    protected readonly self = SELF.email;
    protected readonly roles = ROLES;
    protected readonly limit = LIMIT;
    protected readonly members = signal(MEMBERS);
    protected readonly pending = computed(
        () =>
            this.members().filter((item) => item.source === 'Invitation')
                .length,
    );
    protected readonly views = ['All', 'Active', 'Pending'] as const;
    protected readonly view = signal<(typeof this.views)[number]>('All');
    protected readonly query = signal('');
    protected readonly results = computed(() =>
        this.members().filter(
            (item) =>
                matches(item, this.query()) &&
                (this.view() === 'All' ||
                    (item.source === 'Invitation' ? 'Pending' : 'Active') ===
                        this.view()),
        ),
    );

    protected readonly editing = signal<Member | undefined>(undefined);
    protected readonly draft = signal<{ email: string; role: Role }>({
        email: '',
        role: 'Viewer',
    });
    protected readonly role = computed(
        () => ROLES.find((item) => item.name === this.draft().role)!,
    );
    protected readonly duplicate = computed(() =>
        this.members().find(
            (item) =>
                item !== this.editing() &&
                item.email === this.draft().email.trim().toLowerCase(),
        ),
    );
    protected readonly fields = form(this.draft, (schema) => {
        required(schema.email);
        email(schema.email);
        maxLength(schema.email, 254);
        validate(schema.email, () =>
            this.duplicate() ? { kind: 'duplicate' } : null,
        );
    });
    protected readonly suggestions = computed(() =>
        DIRECTORY.filter(
            (person) =>
                matches(person, this.draft().email) &&
                !this.members().some((member) => member.email === person.email),
        ).slice(0, 4),
    );

    protected open(trigger: HTMLButtonElement, member?: Member) {
        this.editing.set(member);
        this.fields().reset({
            email: member?.email ?? '',
            role: member?.role ?? 'Viewer',
        });
        this._modal = this._dialog.open(this._editor(), {
            ariaLabel: member
                ? 'Change role for ' + member.name
                : 'Invite person',
            width: '480px',
            maxWidth: '94vw',
            autoFocus: member ? 'app-select' : '#invite-email',
            restoreFocus: trigger,
        });
        this._modal.closed.subscribe(() => (this._modal = undefined));
    }

    protected close() {
        this._modal?.close();
    }

    protected save() {
        this.fields().markAsTouched();
        if (this.fields().invalid()) {
            const email = this.draft().email;
            focusFirstInvalid(this.fields, this._injector);
            // Focusing the email can reopen suggestions over the error.
            afterNextRender(
                () => {
                    if (this.draft().email === email) this._lookup()?.close();
                },
                { injector: this._injector },
            );
            return;
        }
        const member = this.editing();
        const role = this.draft().role;
        if (member) {
            this.replace(member, { ...member, role });
            notify(
                'success',
                member.name + ' now has the ' + role + ' role.',
                'Dismiss',
            );
        } else {
            if (this.members().length >= LIMIT) return;
            const address = this.draft().email.trim().toLowerCase();
            const invitee = DIRECTORY.find(
                (person) => person.email === address,
            ) ?? { name: address, email: address };
            this.members.update((list) => [
                ...list,
                { ...invitee, role, source: 'Invitation' },
            ]);
            this.clearFilters();
            notify(
                'success',
                'Invitation pending for ' + address + '.',
                'Dismiss',
            );
        }
        this.close();
    }

    protected accept(member: Member) {
        this.replace(member, { ...member, source: 'Direct' });
        this.view.set('All');
        notify('success', member.name + ' accepted the invitation.', 'Dismiss');
    }

    protected remove(member: Member, trigger: HTMLButtonElement) {
        const pending = member.source === 'Invitation';
        const action = pending ? 'Cancel invitation' : 'Remove access';
        this._confirmation = confirmAction(
            this._dialog,
            {
                title: action + '?',
                description: pending
                    ? member.email +
                      ' will no longer be able to accept this invitation to North Tower.'
                    : member.name +
                      ' will lose ' +
                      member.role +
                      ' access to North Tower.',
                action,
                cancel: pending ? 'Keep invitation' : 'Keep access',
                danger: true,
            },
            trigger,
        );
        this._confirmation.closed.subscribe((confirmed) => {
            this._confirmation = undefined;
            if (!confirmed) return;
            this.members.update((list) =>
                list.filter((item) => item !== member),
            );
            this._search().nativeElement.focus();
            notify(
                'success',
                (pending
                    ? 'Invitation cancelled for '
                    : 'Access removed for ') +
                    member.name +
                    '.',
                'Dismiss',
            );
        });
    }

    private replace(member: Member, update: Member) {
        this.members.update((list) =>
            list.map((item) => (item === member ? update : item)),
        );
    }

    protected clearFilters() {
        this.query.set('');
        this.view.set('All');
    }

    protected reset() {
        this.clearFilters();
        this.members.set(MEMBERS);
        clearToasts('page');
    }

    public ngOnDestroy() {
        this.close();
        this._confirmation?.close();
        this.reset();
    }
}

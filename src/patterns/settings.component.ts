import { Dialog, DialogRef } from '@angular/cdk/dialog';
import {
    afterNextRender,
    Component,
    computed,
    inject,
    Injectable,
    Injector,
    OnDestroy,
    signal,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import {
    SelectComponent,
    SelectTriggerDirective,
} from '../controls/select.component';
import { TabsComponent } from '../controls/tabs.component';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';

const BUILDING = {
    duration: 30,
    check_in: 10,
    buffer: 0,
    title: 'Show',
    organiser: 'Hide',
};
type Key = keyof typeof BUILDING;
type Choice = (typeof RULES)[number]['options'][number];
type Overrides = Record<Key, Choice | 'inherit'>;
const INHERITED: Overrides = {
    duration: 'inherit',
    check_in: 'inherit',
    buffer: 'inherit',
    title: 'inherit',
    organiser: 'inherit',
};
const BANKSIA: Overrides = { ...INHERITED, duration: 60, organiser: 'Show' };
const BOOKING_RULES = [
    {
        key: 'duration',
        label: 'Default duration',
        hint: 'Length of a new booking.',
        options: [30, 45, 60, 90],
    },
    {
        key: 'check_in',
        label: 'Check-in deadline',
        hint: 'Time to check in before the room is released.',
        options: [5, 10, 15],
    },
    {
        key: 'buffer',
        label: 'Turnaround time',
        hint: 'Keep the room free after each booking.',
        options: [0, 5, 10, 15, 30],
    },
] as const;
const PRIVACY_RULES = [
    {
        key: 'title',
        label: 'Meeting title',
        hint: 'Show “Busy” when the title is hidden.',
        options: ['Show', 'Hide'],
    },
    {
        key: 'organiser',
        label: 'Organiser name',
        hint: 'Show who booked the room.',
        options: ['Show', 'Hide'],
    },
] as const;

const RULES = [...BOOKING_RULES, ...PRIVACY_RULES];

// Hold the sample across page changes. A reload starts a fresh example.
@Injectable({ providedIn: 'root' })
class SettingsExample {
    readonly saved = signal(BANKSIA);
    readonly draft = signal(BANKSIA);
    readonly time_24 = signal(false);
    readonly location = signal(true);
}

@Component({
    selector: 'app-settings',
    imports: [
        FormField,
        FormFieldComponent,
        OptionComponent,
        SelectComponent,
        SelectTriggerDirective,
        TabsComponent,
        IconComponent,
    ],
    templateUrl: './settings.component.html',
    styleUrl: './settings.component.css',
})
export class SettingsComponent implements OnDestroy {
    private readonly _injector = inject(Injector);
    private readonly _dialog = inject(Dialog);
    private _confirmation?: DialogRef<boolean>;
    protected readonly example = inject(SettingsExample);
    protected readonly fields = form(this.example.draft);
    protected readonly tabs = ['Bookings', 'Privacy', 'My view'];
    protected readonly tab = signal(0);
    protected readonly advanced = signal(false);
    protected readonly building = BUILDING;
    protected readonly rules = computed(() =>
        this.tab() === 0 ? BOOKING_RULES : PRIVACY_RULES,
    );
    protected readonly dirty = computed(() =>
        RULES.filter(
            ({ key }) =>
                this.example.saved()[key] !== this.example.draft()[key],
        ),
    );
    protected readonly overrides = computed(
        () =>
            RULES.filter(({ key }) => this.example.draft()[key] !== 'inherit')
                .length,
    );
    protected readonly notice = signal('');
    protected readonly preview = computed(() => {
        const clock = new Intl.DateTimeFormat(document.documentElement.lang, {
            hour: this.example.time_24() ? '2-digit' : 'numeric',
            minute: '2-digit',
            hour12: !this.example.time_24(),
            timeZone: 'UTC',
        });
        const at = (minutes: number) =>
            clock.format(Date.UTC(2026, 0, 1, 10, minutes));
        const duration = Number(this.value('duration'));
        return {
            title: this.value('title') === 'Show' ? 'Project planning' : 'Busy',
            organiser: this.value('organiser') === 'Show',
            start: at(0),
            end: at(duration),
            deadline: at(Number(this.value('check_in'))),
            available: at(duration + Number(this.value('buffer'))),
        };
    });

    protected value(key: Key) {
        const setting = this.example.draft()[key];
        return setting === 'inherit' ? BUILDING[key] : setting;
    }

    protected label(value: string | number) {
        return typeof value === 'number' ? value + ' minutes' : value;
    }

    protected save(status: HTMLElement) {
        if (!this.dirty().length) return;
        this.example.saved.set(this.example.draft());
        this.fields().reset(this.example.saved());
        this.notice.set('Room settings saved locally');
        afterNextRender(() => status.focus(), { injector: this._injector });
    }

    protected discard(status: HTMLElement) {
        this.fields().reset(this.example.saved());
        this.notice.set('Draft discarded');
        afterNextRender(() => status.focus(), { injector: this._injector });
    }

    protected restore(scope: 'example' | 'defaults') {
        const reset_example = scope === 'example';
        if (this._confirmation) return;
        this._confirmation = confirmAction(
            this._dialog,
            reset_example
                ? {
                      title: 'Reset this example?',
                      description:
                          'Restore the sample room settings and personal preferences. This clears saved changes and drafts.',
                      action: 'Reset example',
                      danger: true,
                  }
                : {
                      title: 'Use North Tower defaults?',
                      description:
                          'Remove all Banksia overrides from the draft, including privacy and advanced settings. Save changes to apply the defaults.',
                      action: 'Use defaults',
                  },
        );
        this._confirmation.closed.subscribe((confirmed) => {
            this._confirmation = undefined;
            if (!confirmed) return;
            if (reset_example) {
                this.example.saved.set(BANKSIA);
                this.example.location.set(true);
                this.example.time_24.set(false);
                this.advanced.set(false);
                this.tab.set(0);
            }
            this.fields().reset(reset_example ? BANKSIA : INHERITED);
            this.notice.set(reset_example ? 'Example reset' : '');
        });
    }

    public ngOnDestroy() {
        this._confirmation?.close();
    }
}

import { Component, computed, signal } from '@angular/core';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import {
    SelectComponent,
    SelectTriggerDirective,
} from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';

const REGIONS = [
    { code: 'en-AU', name: 'Australia' },
    { code: 'en-US', name: 'United States' },
    { code: 'fr-FR', name: 'France' },
    { code: 'es-ES', name: 'Spain' },
    { code: 'ja-JP', name: 'Japan' },
    { code: 'ar-EG', name: 'Egypt' },
] as const;
type Region = (typeof REGIONS)[number]['code'];

const ZONES = [
    { name: 'Sydney', id: 'Australia/Sydney' },
    { name: 'Los Angeles', id: 'America/Los_Angeles' },
    { name: 'Paris', id: 'Europe/Paris' },
    { name: 'Tokyo', id: 'Asia/Tokyo' },
    { name: 'Cairo', id: 'Africa/Cairo' },
] as const;

interface Language {
    name: string;
    locale: Region;
    title: string;
    price: string;
    add: string;
    remove: string;
    guests: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
    confirm: string;
    long_confirm: string;
    confirmed: string;
    edit: string;
}

const LANGUAGES = {
    english: {
        name: 'English',
        locale: 'en-AU',
        title: 'Room booking',
        price: 'Room hire',
        add: 'Add a guest',
        remove: 'Remove a guest',
        guests: { one: '# guest', other: '# guests' },
        confirm: 'Confirm booking',
        long_confirm: 'Confirm this meeting room booking',
        confirmed: 'Booking confirmed',
        edit: 'Edit booking',
    },
    french: {
        name: 'Français',
        locale: 'fr-FR',
        title: 'Réservation de salle',
        price: 'Location de salle',
        add: 'Ajouter une personne',
        remove: 'Retirer une personne',
        guests: { one: '# personne', other: '# personnes' },
        confirm: 'Confirmer la réservation',
        long_confirm: 'Confirmer la réservation de cette salle de réunion',
        confirmed: 'Réservation confirmée',
        edit: 'Modifier la réservation',
    },
    spanish: {
        name: 'Español',
        locale: 'es-ES',
        title: 'Reserva de sala',
        price: 'Alquiler de sala',
        add: 'Añadir un invitado',
        remove: 'Quitar un invitado',
        guests: { one: '# invitado', other: '# invitados' },
        confirm: 'Confirmar reserva',
        long_confirm: 'Confirmar la reserva de esta sala de reuniones',
        confirmed: 'Reserva confirmada',
        edit: 'Editar reserva',
    },
    japanese: {
        name: '日本語',
        locale: 'ja-JP',
        title: '会議室の予約',
        price: '会議室の利用料',
        add: '参加者を追加',
        remove: '参加者を削除',
        guests: { other: '参加者#名' },
        confirm: '予約を確定',
        long_confirm: 'この会議室の予約を確定する',
        confirmed: '予約が確定しました',
        edit: '予約を変更',
    },
    arabic: {
        name: 'العربية',
        locale: 'ar-EG',
        title: 'حجز غرفة اجتماعات',
        price: 'إيجار الغرفة',
        add: 'إضافة ضيف',
        remove: 'إزالة ضيف',
        guests: {
            zero: 'لا ضيوف',
            one: 'ضيف واحد',
            two: 'ضيفان',
            few: '# ضيوف',
            many: '# ضيفًا',
            other: '# ضيف',
        },
        confirm: 'تأكيد الحجز',
        long_confirm: 'تأكيد حجز غرفة الاجتماعات هذه',
        confirmed: 'تم تأكيد الحجز',
        edit: 'تعديل الحجز',
    },
} satisfies Record<string, Language>;

const START = '2027-03-18T04:30:00Z';

// Format the same instant and AUD amount in every example, independent of the host device.
function formatRegion(locale: Region, time_zone: string) {
    const date = new Date(START);
    const number = new Intl.NumberFormat(locale);
    return {
        date: new Intl.DateTimeFormat(locale, {
            timeZone: time_zone,
            dateStyle: 'long',
        }).format(date),
        time: new Intl.DateTimeFormat(locale, {
            timeZone: time_zone,
            hour: 'numeric',
            minute: '2-digit',
            timeZoneName: 'shortOffset',
        }).format(date),
        price: new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: 'AUD',
            currencyDisplay: 'code',
        }).format(1234.5),
        number,
        decimal: number.format(12345.67),
    };
}

@Component({
    selector: 'app-localisation',
    imports: [
        FormFieldComponent,
        OptionComponent,
        SelectComponent,
        SelectTriggerDirective,
        IconComponent,
    ],
    templateUrl: './localisation.component.html',
    styleUrl: './localisation.component.css',
})
export class LocalisationComponent {
    protected readonly languages = Object.values(LANGUAGES);
    protected readonly regions = REGIONS;
    protected readonly zones = ZONES;
    protected readonly start = START;
    protected readonly language = signal<Language>(LANGUAGES.arabic);
    protected readonly region = signal<Region | 'auto'>('auto');
    protected readonly zone = signal<(typeof ZONES)[number]>(ZONES[0]);
    protected readonly long = signal(false);
    protected readonly guests = signal(3);
    protected readonly confirmed = signal(false);
    protected readonly selected = computed(() => {
        const region = this.region();
        return region === 'auto' ? this.language().locale : region;
    });
    protected readonly examples = computed(() =>
        REGIONS.map((region) => ({
            ...region,
            ...formatRegion(region.code, this.zone().id),
        })),
    );
    protected readonly previews = computed(() => {
        const examples = this.examples();
        const local =
            examples.find((row) => row.code === this.selected()) ?? examples[0];
        return [
            this.preview(LANGUAGES.english, examples[0]),
            this.preview(this.language(), local),
        ];
    });

    private preview(
        copy: Language,
        format: ReturnType<typeof formatRegion> & { code: Region },
    ) {
        // Grammar follows the translation, even with a different number format.
        const rule = new Intl.PluralRules(copy.locale).select(this.guests());
        const message = copy.guests[rule] ?? copy.guests.other;
        return {
            copy,
            format,
            guests: message.replace('#', format.number.format(this.guests())),
        };
    }

    protected adjust(delta: -1 | 1) {
        this.guests.update((value) => Math.max(0, Math.min(12, value + delta)));
    }

    protected reset() {
        this.language.set(LANGUAGES.arabic);
        this.region.set('auto');
        this.zone.set(ZONES[0]);
        this.long.set(false);
        this.guests.set(3);
        this.confirmed.set(false);
    }
}

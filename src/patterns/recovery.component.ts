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
    viewChildren,
} from '@angular/core';
import { addDays } from 'date-fns';
import { notify } from '../common/notifications';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';
import { clearToasts } from './example-toasts';

interface Search {
    name: string;
    filters: string;
    icon: string;
    /** Calendar days from the start of the sample. Saved searches have no deadline. */
    expires?: number;
}

type DeletedSearch = Search & { expires: number };

const WINDOW_DAYS = 30;
const SEARCHES: Search[] = [
    {
        name: 'Team meetings',
        filters: 'North Tower · 6–10 seats',
        icon: 'groups',
    },
    { name: 'Focus rooms', filters: 'South Tower · 1–2 seats', icon: 'person' },
    {
        name: 'Training spaces',
        filters: 'Both towers · 20+ seats',
        icon: 'meeting_room',
    },
    {
        name: 'Client visits',
        filters: 'North Tower · Level 1',
        icon: 'group',
        expires: 18,
    },
    {
        name: 'Boardrooms',
        filters: 'South Tower · 12+ seats',
        icon: 'corporate_fare',
        expires: 1,
    },
];

@Component({
    selector: 'app-recovery',
    imports: [IconComponent],
    templateUrl: './recovery.component.html',
    styleUrl: './recovery.component.css',
})
export class RecoveryComponent implements OnDestroy {
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _start = new Date();
    private readonly _date = new Intl.DateTimeFormat(
        document.documentElement.lang,
        {
            dateStyle: 'medium',
        },
    );
    private readonly _searches = signal(SEARCHES);
    private readonly _saved_rows =
        viewChildren<ElementRef<HTMLElement>>('saved_row');
    private _confirmation?: DialogRef<boolean>;

    protected readonly window_days = WINDOW_DAYS;
    protected readonly day = signal(0);
    protected readonly saved = computed(() =>
        this._searches().filter((item) => item.expires === undefined),
    );
    protected readonly deleted = computed(() =>
        this._searches()
            .filter((item): item is DeletedSearch => item.expires !== undefined)
            .sort((a, b) => b.expires - a.expires),
    );
    protected readonly next = computed(() => this.deleted().at(-1)?.expires);
    protected readonly outcome = signal('');

    public ngOnDestroy() {
        this._confirmation?.close();
        clearToasts('page');
    }

    protected date(day: number) {
        return this._date.format(addDays(this._start, day));
    }

    protected remove(item: Search, heading: HTMLElement) {
        const deleted = { ...item, expires: this.day() + WINDOW_DAYS };
        this.replace(item, deleted);
        heading.focus();
        notify(
            'success',
            item.name + ' moved to Recently deleted.',
            'Undo',
            () => this.restore(deleted),
        );
    }

    protected restore(item: DeletedSearch) {
        // A toast can still receive a click during its exit animation.
        if (!this._searches().includes(item)) return;
        const restored: Search = { ...item, expires: undefined };
        this.replace(item, restored);
        notify('success', item.name + ' restored.', '');
        afterNextRender(
            () => {
                const index = this.saved().indexOf(restored);
                this._saved_rows()[index]?.nativeElement.focus();
            },
            { injector: this._injector },
        );
    }

    protected permanentlyDelete(
        item: DeletedSearch,
        trigger: HTMLElement,
        heading: HTMLElement,
    ) {
        clearToasts('page');
        this._confirmation = confirmAction(
            this._dialog,
            {
                title: 'Permanently delete “' + item.name + '”?',
                description:
                    'You cannot restore this saved search or its filters. Rooms and bookings will stay the same.',
                action: 'Delete permanently',
                cancel: 'Keep search',
                danger: true,
            },
            trigger,
        );
        this._confirmation.closed.subscribe((confirmed) => {
            if (!confirmed) return;
            this.replace(item);
            heading.focus();
            notify('success', item.name + ' permanently deleted.', '');
        });
    }

    protected advance(heading: HTMLElement) {
        const next = this.next();
        if (next === undefined) return;
        const expired = this.deleted().filter(
            (entry) => entry.expires === next,
        );
        clearToasts('page');
        this.day.set(next);
        this._searches.update((items) =>
            items.filter((item) => item.expires !== next),
        );
        this.outcome.set(
            'Recovery ended for ' +
                expired.map((item) => item.name).join(', ') +
                '.',
        );
        if (!this.deleted().length) heading.focus();
    }

    protected reset() {
        clearToasts('page');
        this._searches.set(SEARCHES);
        this.day.set(0);
        this.outcome.set('Sample searches and dates reset.');
    }

    private replace(item: Search, replacement?: Search) {
        clearToasts('page');
        this.outcome.set('');
        this._searches.update((items) =>
            replacement
                ? items.map((current) =>
                      current === item ? replacement : current,
                  )
                : items.filter((current) => current !== item),
        );
    }
}

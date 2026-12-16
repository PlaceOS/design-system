import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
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
    form,
    FormField,
    maxLength,
    required,
    validate,
} from '@angular/forms/signals';
import { focusFirstInvalid } from '../common/forms';
import { notify } from '../common/notifications';
import { FormFieldComponent } from '../controls/form-field.component';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';
import { clearToasts } from './example-toasts';
import { ROOM_COLUMNS } from './room-csv';
import { RoomTableComponent, RoomView } from './room-table.component';
import { Profile, PROFILES, SavedView, ViewLibrary } from './view-library';

type Column = (typeof ROOM_COLUMNS)[number];

@Component({
    selector: 'app-saved-views',
    imports: [
        RoomTableComponent,
        IconComponent,
        FormFieldComponent,
        FormField,
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
    ],
    templateUrl: './saved-views.component.html',
    styleUrl: './saved-views.component.css',
})
export class SavedViewsComponent implements OnDestroy {
    protected readonly library = inject(ViewLibrary);
    protected readonly profiles = PROFILES;
    protected readonly initial = this.library.home().settings;
    private readonly _active = signal(this.library.home().id);
    protected readonly active = computed(
        () =>
            this.library.views().find((item) => item.id === this._active()) ??
            this.library.home(),
    );
    protected readonly mine = computed(
        () => this.active().owner === this.library.profile(),
    );
    protected readonly groups = computed(() => [
        {
            label: 'Favourites',
            items: this.library
                .views()
                .filter((view) => this.library.favourite(view.id)),
        },
        {
            label: 'Other views',
            items: this.library
                .views()
                .filter((view) => !this.library.favourite(view.id)),
        },
    ]);
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _table = viewChild.required(RoomTableComponent);
    private readonly _picker =
        viewChild.required<ElementRef<HTMLButtonElement>>('picker');
    private _modal?: DialogRef<unknown>;

    protected readonly editor_title = signal<
        'Rename view' | 'Save as new view'
    >('Save as new view');
    protected readonly renaming = computed(
        () => this.editor_title() === 'Rename view',
    );
    protected readonly teammate_name = computed(() =>
        this.library.teammate() === 'You' ? 'Alex' : 'Mia Chen',
    );

    protected visibility(item: SavedView) {
        if (!item.owner) return 'Everyone';
        if (item.owner !== this.library.profile())
            return 'Shared by ' + this.teammate_name();
        return item.shared ? 'Shared' : 'Private';
    }

    protected readonly draft = signal({
        name: '',
        favourite: true,
        home: false,
    });
    protected readonly name_error = computed(() => {
        const name = this.draft().name.trim().toLowerCase();
        if (!name) return 'Enter a view name.';
        if (
            this.library
                .views()
                .some(
                    (item) =>
                        item.name.toLowerCase() === name &&
                        !(this.renaming() && item.id === this._active()),
                )
        )
            return 'Choose a different name. This one is in use.';
        return '';
    });
    protected readonly fields = form(this.draft, (schema) => {
        required(schema.name);
        maxLength(schema.name, 40);
        validate(schema.name, () =>
            this.name_error() ? { kind: 'invalid' } : undefined,
        );
    });

    protected readonly columns = signal<Column[]>([]);
    protected readonly visible = signal<RoomView['columns']>([]);
    protected readonly sorted = computed(() => this._table().settings().order);

    public ngOnDestroy() {
        this._modal?.close();
        clearToasts('page');
    }

    protected changed(current: RoomView) {
        const saved = this.active().settings;
        return (
            saved.search !== current.search ||
            saved.status !== current.status ||
            saved.building !== current.building ||
            saved.order !== current.order ||
            saved.descending !== current.descending ||
            saved.page_size !== current.page_size ||
            saved.columns.join() !== current.columns.join()
        );
    }

    protected switchTo(view: SavedView | Profile) {
        const open = () => {
            if (typeof view === 'string') {
                this._table().resetRooms();
                this.library.profile.set(view);
                this.open(this.library.home());
            } else this.open(view);
        };
        if (!this.changed(this._table().settings())) return open();
        this.confirm(
            {
                title: 'Discard view changes?',
                description:
                    'Your changes to “' +
                    this.active().name +
                    '” have not been saved.',
                cancel: 'Keep editing',
                action: 'Discard changes',
                danger: true,
            },
            open,
        );
    }

    private open(view: SavedView) {
        this._active.set(view.id);
        this._table().applyView(view.settings);
        this._picker().nativeElement.focus();
        clearToasts('page');
    }

    protected makeDefault() {
        this.library.setPreferences({ home: this._active() });
        this.message(this.active().name + ' will open by default.');
        this._picker().nativeElement.focus();
    }

    protected edit(template: TemplateRef<unknown>, rename = false) {
        this.editor_title.set(rename ? 'Rename view' : 'Save as new view');
        this.fields().reset({
            name: rename ? this.active().name : '',
            favourite: true,
            home: false,
        });
        this.dialog(template, this.editor_title(), '#view-name');
    }

    protected save() {
        this.fields().markAsTouched();
        if (this.fields().invalid()) {
            focusFirstInvalid(this.fields, this._injector);
            return;
        }
        const { name, favourite, home } = this.draft();
        if (this.renaming()) {
            this.library.update(this.active(), { name: name.trim() });
        } else {
            if (this.library.full()) return;
            const view = this.library.create(
                name.trim(),
                this._table().settings(),
            );
            if (favourite) this.library.toggleFavourite(view.id);
            if (home) this.library.setPreferences({ home: view.id });
            this.open(view);
        }
        this.close();
        this.message(this.active().name + ' saved.');
    }

    protected update() {
        const view = this.active();
        const save = () => {
            this.library.update(view, { settings: this._table().settings() });
            this._picker().nativeElement.focus();
            this.message(view.name + ' updated.');
        };
        if (!view.shared) return save();
        this.confirm(
            {
                title: 'Update “' + view.name + '” for both people?',
                description:
                    this.teammate_name() +
                    ' will see your new filters, sort order and columns. Save a new view to keep your changes private.',
                action: 'Update shared view',
            },
            save,
        );
    }

    protected share() {
        const view = this.active();
        const person = this.teammate_name();
        this.confirm(
            view.shared
                ? {
                      title: 'Stop sharing “' + view.name + '”?',
                      description:
                          person +
                          ' will lose access to this view. Any private copies will stay available.',
                      action: 'Stop sharing',
                      danger: true,
                  }
                : {
                      title: 'Share “' + view.name + '” with ' + person + '?',
                      description:
                          person +
                          ' can see the saved filters, sorting and columns, and save a private copy. Your favourites and default stay private.',
                      action: 'Share view',
                  },
            () => {
                this.library.update(view, { shared: !view.shared });
                this.message(
                    view.shared
                        ? 'Sharing stopped.'
                        : 'View shared with ' + person + '.',
                );
            },
        );
    }

    protected remove() {
        const view = this.active();
        this.confirm(
            {
                title: 'Delete “' + view.name + '”?',
                description:
                    'This permanently removes the saved view' +
                    (view.shared ? ' for both people' : '') +
                    '. Rooms will stay the same.',
                action: 'Delete view',
                danger: true,
            },
            () => {
                this.library.remove(view);
                this.open(this.library.home());
                this.message(view.name + ' deleted.');
            },
        );
    }

    protected reset() {
        this.confirm(
            {
                title: 'Reset saved views?',
                description:
                    'This removes your changes to both sample profiles and restores the original views.',
                action: 'Reset sample',
                danger: true,
            },
            () => {
                this._table().resetRooms();
                this.library.reset();
                this.open(this.library.home());
            },
        );
    }

    protected customise(
        template: TemplateRef<unknown>,
        trigger: HTMLButtonElement,
    ) {
        const keys = this._table().settings().columns;
        this.visible.set(keys);
        this.columns.set(
            [...ROOM_COLUMNS].sort((a, b) => {
                const rank = (key: Column['key']) =>
                    keys.includes(key)
                        ? keys.indexOf(key)
                        : ROOM_COLUMNS.length;
                return rank(a.key) - rank(b.key);
            }),
        );
        this.dialog(template, 'Customise columns', 'input:enabled', trigger);
    }

    protected toggle(key: Column['key']) {
        this.visible.update((keys) =>
            keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key],
        );
    }

    protected move(
        column: Column,
        direction: -1 | 1,
        trigger: HTMLButtonElement,
        reverse: HTMLButtonElement,
    ) {
        // Key repeats can arrive before the table renders the previous move.
        const items = [...this.columns()];
        const from = items.indexOf(column);
        const to = from + direction;
        if (from < 1 || to < 1 || to >= items.length) return;
        items.splice(from, 1);
        items.splice(to, 0, column);
        this.columns.set(items);
        afterNextRender(
            () => {
                (trigger.disabled ? reverse : trigger).focus();
                this._announcer.announce(
                    column.label +
                        ' moved to position ' +
                        (to + 1) +
                        ' of ' +
                        items.length +
                        '.',
                );
            },
            { injector: this._injector },
        );
    }

    protected applyColumns() {
        const keys = this.columns()
            .map(({ key }) => key)
            .filter((key) => this.visible().includes(key));
        this._table().showColumns(keys);
        this.close();
    }

    private dialog(
        template: TemplateRef<unknown>,
        ariaLabel: string,
        autoFocus: string,
        restoreFocus = this._picker().nativeElement,
    ) {
        this._modal = this._dialog.open(template, {
            ariaLabel,
            autoFocus,
            width: '440px',
            maxWidth: '94vw',
            restoreFocus,
        });
    }

    protected close() {
        this._modal?.close();
    }

    private confirm(
        data: Parameters<typeof confirmAction>[1],
        proceed: () => void,
    ) {
        const dialog = confirmAction(
            this._dialog,
            data,
            this._picker().nativeElement,
        );
        this._modal = dialog;
        dialog.closed.subscribe((confirmed) => {
            if (confirmed) proceed();
        });
    }

    private message(text: string) {
        clearToasts('page');
        notify('success', text, '');
    }
}

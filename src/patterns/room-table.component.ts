import { CdkScrollable } from '@angular/cdk/scrolling';
import { Dialog } from '@angular/cdk/dialog';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
    afterNextRender,
    afterRenderEffect,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    input,
    linkedSignal,
    OnChanges,
    signal,
    viewChild,
} from '@angular/core';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';
import { downloadRooms, ROOM_COLUMNS } from './room-csv';
import { BUILDINGS, Room, ROOMS, STATUSES } from './sample-rooms';

type Column = keyof Room;
export interface RoomView {
    search: string;
    building: Room['building'] | '';
    status: Room['status'] | '';
    order: Column;
    descending: boolean;
    page_size: number;
    columns: readonly Column[];
}

export const ALL_ROOMS: RoomView = {
    search: '',
    building: '',
    status: '',
    order: 'name',
    descending: false,
    page_size: 5,
    columns: ROOM_COLUMNS.map(({ key }) => key),
};

type NewStatus = Exclude<Room['status'], 'In use'>;

@Component({
    selector: 'app-room-table',
    imports: [
        IconComponent,
        FormFieldComponent,
        SelectComponent,
        OptionComponent,
        CdkScrollable,
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
    ],
    styleUrl: './room-table.component.css',
    templateUrl: './room-table.component.html',
})
export class RoomTableComponent implements OnChanges {
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _undo =
        viewChild<ElementRef<HTMLButtonElement>>('undo_action');
    private readonly _rooms = signal(ROOMS);
    protected readonly last_change = signal<{
        previous: Room[];
        message: string;
    } | null>(null);
    public readonly initial_view = input<RoomView>();
    private readonly _keys = signal(ALL_ROOMS.columns);
    protected readonly columns = computed(() =>
        this._keys().map((key) =>
            ROOM_COLUMNS.find((column) => column.key === key),
        ),
    );
    protected readonly details = computed(() =>
        this._keys().filter((key) => key !== 'name' && key !== 'status'),
    );
    protected readonly buildings = BUILDINGS;
    protected readonly statuses = STATUSES;
    public readonly room_filter = input('');
    protected readonly search = signal('');
    protected readonly building = signal<RoomView['building']>('');
    protected readonly status = signal<RoomView['status']>('');
    protected readonly filtered = computed(
        () => !!(this.search() || this.building() || this.status()),
    );
    protected readonly order = signal<Column>('name');
    protected readonly descending = signal(false);
    protected readonly sort_label = computed(
        () => ROOM_COLUMNS.find((column) => column.key === this.order()).label,
    );
    protected readonly direction = computed(() =>
        this.descending() ? 'descending' : 'ascending',
    );
    protected readonly sort_icon = computed(() =>
        this.descending() ? 'arrow_downward' : 'arrow_upward',
    );
    private readonly _filters = computed(() => ({
        query: this.search().trim().toLowerCase(),
        building: this.building(),
        status: this.status(),
    }));
    protected readonly results = computed(() => {
        const { query, building, status } = this._filters();
        const key = this.order();
        const direction = this.descending() ? -1 : 1;
        return this._rooms()
            .filter(
                (room) =>
                    (!building || room.building === building) &&
                    (!status || room.status === status) &&
                    room.name.toLowerCase().includes(query),
            )
            .sort((a, b) => {
                const left = a[key],
                    right = b[key];
                if (left === right) return a.name.localeCompare(b.name);
                return (left < right ? -1 : 1) * direction;
            });
    });

    protected readonly page_size = signal(5);
    public readonly settings = computed<RoomView>(() => ({
        search: this.search(),
        building: this.building(),
        status: this.status(),
        order: this.order(),
        descending: this.descending(),
        page_size: this.page_size(),
        columns: this._keys(),
    }));
    protected readonly pages = computed(() =>
        Array.from(
            { length: Math.ceil(this.results().length / this.page_size()) },
            (_, i) => i + 1,
        ),
    );
    private readonly _requested_page = linkedSignal({
        source: () => [
            this._filters(),
            this.order(),
            this.descending(),
            this.page_size(),
        ],
        computation: () => 1,
    });
    protected readonly page = computed(() =>
        Math.min(this._requested_page(), this.pages().length || 1),
    );
    protected readonly start = computed(
        () => (this.page() - 1) * this.page_size(),
    );
    protected readonly rows = computed(() =>
        this.results().slice(this.start(), this.start() + this.page_size()),
    );

    // Room names are unique and immutable in this sample.
    protected readonly selected = linkedSignal({
        source: this._filters,
        computation: () => new Set<string>(),
    });
    protected readonly selected_rooms = computed(() =>
        this.results().filter((room) => this.selected().has(room.name)),
    );
    private readonly _page_count = computed(
        () =>
            this.rows().filter((room) => this.selected().has(room.name)).length,
    );

    protected readonly page_checked = computed(
        () =>
            this._page_count() > 0 && this._page_count() === this.rows().length,
    );
    protected readonly page_mixed = computed(
        () => this._page_count() > 0 && !this.page_checked(),
    );

    private readonly _viewport =
        viewChild.required<ElementRef<HTMLElement>>('viewport');

    constructor() {
        // Track result navigation only. Edits and column changes keep the current row.
        afterRenderEffect(() => {
            this._filters();
            this.order();
            this.descending();
            this.page_size();
            this.page();
            this._viewport().nativeElement.scrollTop = 0;
        });
    }

    protected select(rooms: Room[], checked: boolean) {
        const next = new Set(this.selected());
        for (const room of rooms) {
            if (checked) next.add(room.name);
            else next.delete(room.name);
        }
        this.selected.set(next);
    }

    protected clearSelection(table: HTMLTableElement) {
        this.selected.set(new Set());
        table.focus({ preventScroll: true });
    }

    protected exportRooms(rooms: Room[]) {
        downloadRooms(rooms);
    }

    protected canChange(rooms: Room[], status: NewStatus) {
        return rooms.some((room) => room.status !== status);
    }

    protected changeStatus(
        status: NewStatus,
        trigger: HTMLButtonElement,
        room?: Room,
    ) {
        const targets = room ? [room] : this.selected_rooms();
        const affected = targets.filter((target) => target.status !== status);
        if (!affected.length) return;
        const subject =
            affected.length === 1
                ? affected[0].name
                : affected.length + ' rooms';
        const title =
            status === 'Offline'
                ? 'Take ' + subject + ' offline?'
                : 'Mark ' + subject + ' available?';
        const ref = confirmAction(
            this._dialog,
            {
                title,
                description:
                    status === 'Offline'
                        ? 'Offline rooms stay unavailable until you mark them available again.'
                        : 'The status of each room below will change to Available.',
                action:
                    status === 'Offline' ? 'Take offline' : 'Mark available',
                danger: status === 'Offline',
                items: affected,
            },
            trigger,
        );
        ref.closed.subscribe((confirmed) => {
            if (!confirmed) return;
            const previous = this._rooms();
            this._rooms.set(
                previous.map((item) =>
                    affected.includes(item) ? { ...item, status } : item,
                ),
            );
            this.last_change.set({
                previous,
                message: subject + ' marked ' + status.toLowerCase() + '.',
            });
            if (!room) this.selected.set(new Set());
            else if (this.status()) this.select([room], false);
            // The bulk button or the filtered row can disappear after confirmation.
            afterNextRender(() => this._undo()?.nativeElement.focus(), {
                injector: this._injector,
            });
        });
    }

    protected undo(table: HTMLTableElement) {
        this._rooms.set(this.last_change().previous);
        this.last_change.set(null);
        this.selected.set(
            new Set(this.selected_rooms().map((room) => room.name)),
        );
        table.focus({ preventScroll: true });
    }

    protected sort(column: Column) {
        this.descending.set(this.order() === column && !this.descending());
        this.order.set(column);
    }

    protected row_menu?: { trigger: HTMLButtonElement; menu: CdkMenuTrigger };

    protected checkRowMenu(header: HTMLTableSectionElement) {
        if (!this.row_menu) return;
        const { trigger, menu } = this.row_menu;
        const row = trigger.getBoundingClientRect();
        const viewport = this._viewport().nativeElement;
        if (
            row.bottom <= header.getBoundingClientRect().bottom ||
            row.top >= viewport.getBoundingClientRect().bottom
        ) {
            menu.close();
            viewport.focus({ preventScroll: true });
        }
    }

    protected revealControl(
        event: FocusEvent,
        header: HTMLTableSectionElement,
    ) {
        if (!(event.target instanceof HTMLElement)) return;
        // The selection toolbar can wrap, so use the full sticky header height.
        const overlap =
            header.getBoundingClientRect().bottom -
            event.target.getBoundingClientRect().top;
        if (overlap > 0)
            this._viewport().nativeElement.scrollTop -= overlap + 4;
    }

    protected goToPage(number: number, table: HTMLTableElement) {
        if (number < 1 || number > this.pages().length) return;
        this._requested_page.set(number);
        const viewport = this._viewport().nativeElement;
        const margin = parseFloat(getComputedStyle(viewport).scrollMarginTop);
        if (viewport.getBoundingClientRect().top < margin) {
            afterNextRender(
                () => {
                    table.focus({ preventScroll: true });
                    viewport.scrollIntoView({ block: 'start' });
                },
                { injector: this._injector },
            );
        }
    }

    public ngOnChanges() {
        const initial = this.initial_view();
        if (initial) this.applyView(initial);
        else this.filterRoom(this.room_filter());
    }

    public resetRooms() {
        this._rooms.set(ROOMS);
        this.last_change.set(null);
    }

    public applyView(view: RoomView) {
        this.search.set(view.search);
        this.building.set(view.building);
        this.status.set(view.status);
        this.order.set(view.order);
        this.descending.set(view.descending);
        this.page_size.set(view.page_size);
        this._keys.set(view.columns);
        this._requested_page.set(1);
        this.selected.set(new Set());
    }

    public showColumns(keys: readonly Column[]) {
        this._keys.set(keys);
        if (!keys.includes(this.order())) this.sort('name');
    }

    public filterRoom(name: string) {
        this.search.set(name);
        this.building.set('');
        this.status.set('');
    }

    protected clearFilters(input: HTMLInputElement) {
        this.filterRoom('');
        input.focus();
    }
}

import { Dialog, DialogRef } from '@angular/cdk/dialog';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    input,
    linkedSignal,
    OnChanges,
    OnDestroy,
    signal,
    SimpleChanges,
    viewChild,
} from '@angular/core';
import { TabsComponent } from '../controls/tabs.component';
import { TooltipDirective } from '../controls/tooltip.directive';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';
import { ROOMS } from './sample-rooms';

const SECTIONS = [
    { id: 'overview', label: 'Overview', icon: 'home' },
    { id: 'rooms', label: 'Rooms', icon: 'meeting_room' },
    { id: 'bookings', label: 'Bookings', icon: 'today' },
    { id: 'people', label: 'People', icon: 'group' },
] as const;
const SLOTS = ['13:00–13:30', '14:00–14:30', '15:00–15:30'];
const SAMPLE_ROOMS = ROOMS.filter((room) => room.building === 'North Tower')
    .slice(0, SLOTS.length)
    .map((room, index) => ({
        ...room,
        id: room.name.toLowerCase(),
        time: SLOTS[index],
    }));

@Component({
    selector: 'app-navigation',
    imports: [IconComponent, TabsComponent, TooltipDirective],
    templateUrl: './navigation.component.html',
    styleUrl: './navigation.component.css',
})
export class NavigationComponent implements OnChanges, OnDestroy {
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _heading =
        viewChild.required<ElementRef<HTMLElement>>('heading');
    private _confirmation?: DialogRef<boolean>;
    public readonly destination = input.required<string>();
    protected readonly sections = SECTIONS;
    protected readonly destinations = SECTIONS.filter(
        (item) => item.id !== 'overview',
    );
    protected readonly rooms = SAMPLE_ROOMS;
    protected readonly tabs = ['Details', 'Equipment', 'Schedule'];
    protected readonly people = ['Avery Chen', 'Charlie Shah', 'Sam Davis'];
    protected readonly collapsed = signal(false);
    protected readonly menu_open = signal(false);
    protected readonly room = computed(() =>
        this.rooms.find((room) => room.id === this.destination()),
    );
    protected readonly section = computed(() => {
        const id = this.room() ? 'rooms' : this.destination();
        return SECTIONS.find((item) => item.id === id) ?? SECTIONS[0];
    });
    protected readonly selected = linkedSignal({
        source: this.room,
        computation: () => 0,
    });
    protected readonly bookings = signal<typeof SAMPLE_ROOMS>([]);

    public ngOnChanges(changes: SimpleChanges<NavigationComponent>) {
        if (changes.destination?.firstChange) return;
        this._confirmation?.close();
        this.menu_open.set(false);
        afterNextRender(() => this._heading().nativeElement.focus(), {
            injector: this._injector,
        });
    }

    public ngOnDestroy() {
        this._confirmation?.close();
    }

    protected leaveSidebar(sidebar: HTMLElement, next: EventTarget | null) {
        if (next instanceof Node && !sidebar.contains(next))
            this.menu_open.set(false);
    }

    protected followLink(id: string) {
        this.menu_open.set(false);
        // A link to the current page does not fire a hash change.
        if (id === this.destination()) this._heading().nativeElement.focus();
    }

    protected bookRoom() {
        const room = this.room();
        if (!room) return;
        const booked = this.bookings().includes(room);
        this._confirmation = confirmAction(this._dialog, {
            title: booked ? 'Cancel booking?' : 'Book ' + room.name + '?',
            description:
                room.name +
                ' · Today, ' +
                room.time +
                '. This booking only affects the example.',
            action: booked ? 'Cancel booking' : 'Confirm booking',
            cancel: booked ? 'Keep booking' : 'Cancel',
            danger: booked,
        });
        this._confirmation.closed.subscribe((confirmed) => {
            this._confirmation = undefined;
            if (!confirmed) return;
            this.bookings.update((list) =>
                booked ? list.filter((item) => item !== room) : [...list, room],
            );
            this.selected.set(2);
        });
    }
}

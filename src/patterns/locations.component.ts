import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    linkedSignal,
    signal,
    viewChild,
    viewChildren,
} from '@angular/core';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { BUILDINGS, Room, ROOMS, STATUSES } from './sample-rooms';

interface Space {
    name: string;
    code: string;
    kind: 'Rooms' | 'Desks';
    status: Room['status'];
    seats: number;
    x: number;
    y: number;
    route: string;
    directions: string;
}

// Coordinates use the floor plan's 800 by 500 viewBox.
const ROOMS_X = [152, 404, 652];
const DESKS_X = [382, 530, 678];
const ORDER = ['first', 'second', 'third'];
const DESK_STATES: Room['status'][] = [
    'Available',
    'In use',
    'Available',
    'Available',
    'Offline',
    'In use',
];

function floorSpaces(building: Room['building'], level: number): Space[] {
    const rooms = ROOMS.filter(
        (room) => room.building === building && room.floor === level,
    );
    const spaces: Space[] = rooms.map((room, i) => ({
        ...room,
        kind: 'Rooms',
        code: 'R' + (i + 1),
        x: ROOMS_X[i],
        y: 116,
        route: 'M96 247 H' + ROOMS_X[i] + ' V192',
        directions:
            'Turn right from the lifts. Take the ' +
            ORDER[i] +
            ' door on the left.',
    }));
    const offset = level - 3 + (building === 'North Tower' ? 0 : 1);
    for (let i = 0; i < 6; i++) {
        const column = i % 3;
        const x = DESKS_X[column];
        spaces.push({
            name: 'Desk ' + level + '.0' + (i + 1),
            code: 'D0' + (i + 1),
            kind: 'Desks',
            seats: 1,
            status: DESK_STATES[
                (i + offset + DESK_STATES.length) % DESK_STATES.length
            ],
            x,
            y: i < 3 ? 318 : 426,
            route: 'M96 247 H312 V372 H' + x + (i < 3 ? ' V350' : ' V394'),
            directions:
                'Turn right from the lifts, then right past the lounge. Turn left into the desk aisle. Take the ' +
                ORDER[column] +
                ' desk on the ' +
                (i < 3 ? 'left.' : 'right.'),
        });
    }
    return spaces;
}

@Component({
    selector: 'app-locations',
    imports: [
        FormFieldComponent,
        OptionComponent,
        SelectComponent,
        IconComponent,
    ],
    templateUrl: './locations.component.html',
    styleUrl: './locations.component.css',
})
export class LocationsComponent {
    private readonly _injector = inject(Injector);
    private readonly _viewport =
        viewChild.required<ElementRef<HTMLElement>>('viewport');
    private readonly _markers =
        viewChildren<ElementRef<HTMLButtonElement>>('marker');
    protected readonly buildings = BUILDINGS;
    protected readonly levels = [1, 2, 3, 4];
    protected readonly statuses = STATUSES;
    protected readonly kinds = ['All', 'Rooms', 'Desks'] as const;
    protected readonly building = signal<Room['building']>('North Tower');
    protected readonly floor = signal(3);
    protected readonly spaces = computed(() =>
        floorSpaces(this.building(), this.floor()),
    );
    protected readonly kind = signal<(typeof this.kinds)[number]>('All');
    protected readonly available = signal(false);
    protected readonly query = linkedSignal({
        source: this.spaces,
        computation: () => '',
    });
    protected readonly visible = computed(() => {
        const term = this.query().trim().toLowerCase();
        return this.spaces().filter(
            (space) =>
                (this.kind() === 'All' || this.kind() === space.kind) &&
                (!this.available() || space.status === 'Available') &&
                (space.name.toLowerCase().includes(term) ||
                    space.code.toLowerCase().includes(term)),
        );
    });
    protected readonly selected = linkedSignal<Space[], Space | undefined>({
        source: this.visible,
        computation: (matches, previous) => {
            const current = previous?.value;
            return current && matches.includes(current)
                ? current
                : (matches.find((space) => space.status === 'Available') ??
                      matches[0]);
        },
    });
    protected readonly show_route = linkedSignal({
        source: this.selected,
        computation: () => false,
    });
    protected readonly zoom = linkedSignal({
        source: this.visible,
        computation: () => 100,
    });
    protected readonly list_view = signal(false);
    protected readonly room_centres = ROOMS_X;
    protected readonly desk_centres = DESKS_X;
    private _drag?: { x: number; y: number };

    protected clearFilters() {
        this.kind.set('All');
        this.available.set(false);
        this.query.set('');
    }

    protected selectFromList(space: Space) {
        this.selected.set(space);
        const switch_view = this.list_view();
        this.list_view.set(false);
        afterNextRender(
            () => {
                this.centre();
                if (switch_view)
                    this._markers()[
                        this.visible().indexOf(space)
                    ]?.nativeElement.focus();
            },
            { injector: this._injector },
        );
    }

    protected move(event: KeyboardEvent, origin: Space) {
        const direction = {
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
        }[event.key];
        if (!direction) return;
        event.preventDefault();
        const [horizontal, vertical] = direction;
        let closest = Infinity;
        let index = -1;
        // Only consider markers within 45 degrees of the arrow direction.
        this.visible().forEach((space, i) => {
            const x = space.x - origin.x;
            const y = space.y - origin.y;
            const forward = horizontal * x + vertical * y;
            const sideways = Math.abs(vertical * x - horizontal * y);
            const distance = Math.hypot(x, y);
            if (forward > 0 && forward >= sideways && distance < closest) {
                closest = distance;
                index = i;
            }
        });
        this._markers()[index]?.nativeElement.focus();
    }

    protected toggleRoute() {
        this.show_route.update((open) => !open);
        if (this.show_route()) {
            this.list_view.set(false);
            this.setZoom(100);
        }
    }

    protected setZoom(value: number) {
        this.zoom.set(Math.min(250, Math.max(100, value)));
        afterNextRender(() => this.centre(), { injector: this._injector });
    }

    private centre() {
        const viewport = this._viewport().nativeElement;
        const space = this.selected();
        if (!space) return;
        viewport.scrollLeft =
            (viewport.scrollWidth * space.x) / 800 - viewport.clientWidth / 2;
        viewport.scrollTop =
            (viewport.scrollHeight * space.y) / 500 - viewport.clientHeight / 2;
    }

    protected startPan(event: PointerEvent, viewport: HTMLElement) {
        if (
            event.pointerType !== 'mouse' ||
            event.button !== 0 ||
            this.zoom() === 100 ||
            (event.target as Element).closest('button')
        )
            return;
        viewport.setPointerCapture(event.pointerId);
        this._drag = {
            x: event.clientX + viewport.scrollLeft,
            y: event.clientY + viewport.scrollTop,
        };
    }

    protected pan(event: PointerEvent, viewport: HTMLElement) {
        if (!this._drag || !viewport.hasPointerCapture(event.pointerId)) return;
        viewport.scrollLeft = this._drag.x - event.clientX;
        viewport.scrollTop = this._drag.y - event.clientY;
    }
}

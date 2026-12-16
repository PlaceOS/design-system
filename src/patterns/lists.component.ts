import {
    afterNextRender,
    Component,
    computed,
    inject,
    Injector,
    signal,
} from '@angular/core';
import { IconComponent } from '../controls/icon.component';
import { AvatarComponent } from './avatar.component';
import { BUILDINGS, Room, ROOMS } from './sample-rooms';

const AVAILABLE = ROOMS.filter(
    (room) => room.status === 'Available' && room.seats >= 8,
);

@Component({
    selector: 'app-lists',
    imports: [AvatarComponent, IconComponent],
    templateUrl: './lists.component.html',
    styleUrl: './lists.component.css',
})
export class ListsComponent {
    private readonly _injector = inject(Injector);
    protected readonly narrow = signal(false);
    protected readonly query = signal('');
    protected readonly shortlist = signal(AVAILABLE.slice(0, 3));
    protected readonly announcement = signal('');
    protected readonly matches = computed(() => {
        const term = this.query().trim().toLowerCase();
        return AVAILABLE.filter((room) =>
            `${room.name} ${room.building}`.toLowerCase().includes(term),
        );
    });
    protected readonly groups = computed(() =>
        BUILDINGS.map((building) => ({
            building,
            rooms: this.matches().filter((room) => room.building === building),
        })).filter((group) => group.rooms.length),
    );

    protected toggle(room: Room) {
        this.shortlist.update((rooms) =>
            rooms.includes(room)
                ? rooms.filter((item) => item !== room)
                : [...rooms, room],
        );
        this.announcement.set('');
    }

    protected move(index: number, step: -1 | 1, button: HTMLButtonElement) {
        const rooms = [...this.shortlist()];
        const next = index + step;
        if (next < 0 || next >= rooms.length) return;

        [rooms[index], rooms[next]] = [rooms[next], rooms[index]];
        this.shortlist.set(rooms);
        this.announcement.set(
            `${rooms[next].name} moved to position ${next + 1} of ${rooms.length}.`,
        );
        afterNextRender(() => button.focus(), { injector: this._injector });
    }
}

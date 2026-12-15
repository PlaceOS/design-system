import {
    afterRenderEffect,
    Component,
    computed,
    ElementRef,
    input,
    linkedSignal,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { IconComponent } from '../controls/icon.component';
import { ROOMS } from './sample-rooms';

const SUGGESTIONS = ['navigation', 'tables', 'tables/acacia', 'tables/banksia'];

interface Item {
    label: string;
    icon: string;
    detail: string;
}

export interface Destination extends Item {
    group: 'Pages' | 'Rooms';
    path: string;
}

export type SearchItem =
    | Destination
    | (Item & { group: 'Commands'; run: () => void });

export const ROOM_LINKS = ROOMS.map((room) => ({
    group: 'Rooms' as const,
    label: room.name,
    icon: 'meeting_room',
    detail: room.building + ' · Level ' + room.floor,
    path: 'tables/' + room.name.toLowerCase().replaceAll(' ', '-'),
    room,
}));

export function matches(item: SearchItem, query: string) {
    const text = [item.group, item.label, item.detail].join(' ').toLowerCase();
    return query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) => text.includes(word));
}

@Component({
    selector: 'app-command-palette',
    imports: [IconComponent],
    templateUrl: './command-palette.component.html',
    styleUrl: './command-palette.component.css',
})
export class CommandPaletteComponent {
    public readonly items = input.required<readonly SearchItem[]>();
    public readonly recent = input<readonly Destination[]>([]);
    public readonly modal = input(false);
    public readonly choose = output<SearchItem>();
    public readonly dismiss = output<void>();
    protected readonly query = signal('');
    protected readonly list_id = computed(() =>
        this.modal() ? 'global-results' : 'example-results',
    );
    protected readonly results = computed(() => {
        const query = this.query().trim();
        const commands = query.startsWith('>');
        const term = commands ? query.slice(1) : query;
        const recent = query ? [] : this.recent();
        const visible = this.items().filter((item) => {
            if (commands && item.group !== 'Commands') return false;
            if (query) return matches(item, term);
            if (item.group === 'Commands') return true;
            return !recent.length && SUGGESTIONS.includes(item.path);
        });
        return [
            ...recent.map((item) => ({ item, group: 'Recent' })),
            ...visible.map((item) => ({ item, group: item.group })),
        ];
    });
    protected readonly active = linkedSignal({
        source: this.results,
        computation: () => 0,
    });
    private readonly _list =
        viewChild.required<ElementRef<HTMLElement>>('list');

    constructor() {
        // Scroll the results only. The inline example must not move the page.
        afterRenderEffect(() => {
            const list = this._list().nativeElement;
            const index = this.active();
            const row = list.querySelector<HTMLElement>(
                '[aria-selected="true"]',
            );
            if (!row || !index) list.scrollTop = 0;
            else if (row.offsetTop < list.scrollTop)
                list.scrollTop = row.offsetTop;
            else if (
                row.offsetTop + row.offsetHeight >
                list.scrollTop + list.clientHeight
            )
                list.scrollTop =
                    row.offsetTop + row.offsetHeight - list.clientHeight;
        });
    }

    protected select(item: SearchItem) {
        this.query.set('');
        this.choose.emit(item);
    }

    protected handleKey(event: KeyboardEvent) {
        if (event.isComposing) return;
        const options = this.results();
        if (event.key === 'Escape') {
            if (this.modal()) return;
            this.query.set('');
        } else if (options.length && event.key === 'Enter') {
            this.select(options[this.active()].item);
        } else if (
            options.length &&
            (event.key === 'ArrowDown' || event.key === 'ArrowUp')
        ) {
            const step = event.key === 'ArrowDown' ? 1 : -1;
            this.active.update(
                (index) => (index + step + options.length) % options.length,
            );
        } else return;
        event.preventDefault();
    }
}

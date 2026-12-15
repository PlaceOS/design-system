import { computed, Injectable, signal } from '@angular/core';
import { ALL_ROOMS, RoomView } from './room-table.component';

export const PROFILES = ['You', 'Mia Chen'] as const;
export type Profile = (typeof PROFILES)[number];
export interface SavedView {
    id: number;
    name: string;
    owner?: Profile;
    shared: boolean;
    settings: RoomView;
}

const BASE: SavedView = {
    id: 0,
    name: 'All rooms',
    shared: true,
    settings: ALL_ROOMS,
};
const EXAMPLES: SavedView[] = [
    BASE,
    {
        id: 1,
        name: 'Available now',
        owner: 'You',
        shared: false,
        settings: {
            ...ALL_ROOMS,
            status: 'Available',
            order: 'seats',
            descending: true,
        },
    },
    {
        id: 2,
        name: 'North Tower',
        owner: 'You',
        shared: false,
        settings: {
            ...ALL_ROOMS,
            building: 'North Tower',
            columns: ['name', 'floor', 'seats', 'status'],
        },
    },
    {
        id: 3,
        name: 'Offline rooms',
        owner: 'Mia Chen',
        shared: true,
        settings: {
            ...ALL_ROOMS,
            status: 'Offline',
            columns: ['name', 'building', 'floor', 'status'],
        },
    },
];

interface Preferences {
    home: number;
    favourites: number[];
}
const PREFERENCES: Record<Profile, Preferences> = {
    You: { home: 1, favourites: [1, 2] },
    'Mia Chen': { home: 0, favourites: [3] },
};

// Keep this example across reference pages, but never write to an account.
@Injectable({ providedIn: 'root' })
export class ViewLibrary {
    readonly limit = 8;
    readonly profile = signal<Profile>('You');
    readonly teammate = computed(() =>
        this.profile() === 'You' ? 'Mia Chen' : 'You',
    );
    private readonly _views = signal(EXAMPLES);
    private readonly _preferences = signal(PREFERENCES);
    readonly preferences = computed(() => this._preferences()[this.profile()]);
    readonly views = computed(() =>
        this._views().filter(
            (view) => view.shared || view.owner === this.profile(),
        ),
    );
    readonly home = computed(
        () =>
            this.views().find((view) => view.id === this.preferences().home) ??
            BASE,
    );
    readonly full = computed(
        () =>
            this.views().filter((view) => view.owner === this.profile())
                .length >= this.limit,
    );

    favourite(id: number) {
        return this.preferences().favourites.includes(id);
    }

    setPreferences(changes: Partial<Preferences>) {
        this._preferences.update((all) => ({
            ...all,
            [this.profile()]: { ...this.preferences(), ...changes },
        }));
    }

    toggleFavourite(id: number) {
        const current = this.preferences().favourites;
        this.setPreferences({
            favourites: this.favourite(id)
                ? current.filter((key) => key !== id)
                : [...current, id],
        });
    }

    create(name: string, settings: RoomView) {
        const view = {
            id: Math.max(...this._views().map((item) => item.id)) + 1,
            owner: this.profile(),
            shared: false,
            name,
            settings,
        };
        this._views.update((items) => [...items, view]);
        return view;
    }

    update(
        view: SavedView,
        changes: Partial<Pick<SavedView, 'settings' | 'shared' | 'name'>>,
    ) {
        if (view.owner !== this.profile()) return;
        this._views.update((items) =>
            items.map((item) =>
                item.id === view.id ? { ...item, ...changes } : item,
            ),
        );
        if (changes.shared === false) this.forget(view.id, this.teammate());
    }

    remove(view: SavedView) {
        if (view.owner !== this.profile()) return;
        this._views.update((items) =>
            items.filter((item) => item.id !== view.id),
        );
        for (const profile of PROFILES) this.forget(view.id, profile);
    }

    private forget(id: number, profile: Profile) {
        const previous = this._preferences()[profile];
        this._preferences.update((all) => ({
            ...all,
            [profile]: {
                home: previous.home === id ? BASE.id : previous.home,
                favourites: previous.favourites.filter((key) => key !== id),
            },
        }));
    }

    reset() {
        this._views.set(EXAMPLES);
        this._preferences.set(PREFERENCES);
        this.profile.set('You');
    }
}

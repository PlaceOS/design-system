import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { createGlobalPositionStrategy } from '@angular/cdk/overlay';
import { NgComponentOutlet } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    Injector,
    resource,
    signal,
    TemplateRef,
    type Type,
    viewChild,
} from '@angular/core';
import { ToastOutletComponent } from '../controls/toast-outlet.component';
import { ICON_SUBSET } from '../controls/icon-subset';
import { IconComponent } from '../controls/icon.component';
import { AccessibilityComponent } from '../patterns/accessibility.component';
import {
    CommandPaletteComponent,
    Destination,
    ROOM_LINKS,
    SearchItem,
} from '../patterns/command-palette.component';
import { DiscoveryComponent } from '../patterns/discovery.component';
import { downloadFile } from '../patterns/download';
import messages from '../controls/messages.css' with { loader: 'text' };
import { MotionPlaygroundComponent } from './motion-playground.component';
import { NavigationComponent } from '../patterns/navigation.component';
import { OverlaysComponent } from '../patterns/overlays.component';
import { Overrides, PaletteComponent } from '../foundations/palette.component';
import { RoomEditorComponent } from '../patterns/room-editor.component';
import { RoomExports } from '../patterns/room-exports.service';
import { RoomTableComponent } from '../patterns/room-table.component';
import tokens from '../../tokens/tokens.css' with { loader: 'text' };

function colourRule(selector: string, values: Overrides) {
    const declarations = Object.entries(values).map(
        ([key, value]) => '    --' + key + ': ' + value + ';',
    );
    return declarations.length
        ? ['\n' + selector + ' {', ...declarations, '}\n'].join('\n')
        : '';
}

const PAGES = [
    {
        id: 'playground',
        title: 'Playground',
        icon: 'apps',
        intro: 'Try the controls together. Changes to this room stay in the example.',
    },
    {
        id: 'colours',
        title: 'Colours',
        icon: 'colors',
        intro: 'PlaceOS pink leads the actions. Navy-tinted neutrals define the surfaces.',
        group: 'Foundations',
    },
    {
        id: 'accessibility',
        title: 'Accessibility and inclusive design',
        icon: 'accessibility_new',
        intro: 'Try a meeting form with the keyboard, adjust the text size and check the contrast of your theme.',
    },
    {
        id: 'localisation',
        load: () =>
            import('../patterns/localisation.component').then(
                (m) => m.LocalisationComponent,
            ),
        title: 'Internationalisation and localisation',
        icon: 'translate',
        intro: 'Compare a booking in two languages. Change the regional format or time zone without changing the booking.',
    },
    {
        id: 'content',
        load: () =>
            import('../patterns/content.component').then(
                (m) => m.ContentComponent,
            ),
        title: 'Content design and microcopy',
        icon: 'edit_note',
        intro: 'Use clear, calm language. Tell people what happened, what they can do and what will change.',
    },
    {
        id: 'typography',
        title: 'Typography',
        icon: 'label',
        intro: 'Use Rubik for the interface and Fira Code for technical values.',
    },
    {
        id: 'sizing',
        title: 'Spacing and sizing',
        icon: 'border_bottom',
        intro: 'Use a 4 px grid. Align adjacent fields and buttons to the same height.',
    },
    {
        id: 'elevation',
        title: 'Elevation and motion',
        icon: 'layers',
        intro: 'Use solid edges for raised controls. Add a soft shadow to menus, dialogs and drawers.',
    },
    {
        id: 'icons',
        title: 'Icons',
        icon: 'extension',
        intro: 'Search the PlaceOS subset of Material Symbols Rounded. Select an icon to inspect its name.',
    },
    {
        id: 'buttons',
        title: 'Buttons',
        icon: 'play_circle',
        intro: 'Give the main action in a group the most emphasis.',
        group: 'Components',
    },
    {
        id: 'fields',
        title: 'Form controls',
        icon: 'switch',
        intro: 'Press a raised trigger to run a command. Use a recessed field to set a value.',
    },
    {
        id: 'onboarding',
        load: () =>
            import('../patterns/onboarding.component').then(
                (m) => m.OnboardingComponent,
            ),
        title: 'Onboarding and contextual help',
        icon: 'explore',
        intro: 'Try a first visit to North Tower. Follow the setup guide or explore on your own. All bookings are simulated.',
    },
    {
        id: 'workflows',
        load: () =>
            import('../patterns/workflows.component').then(
                (m) => m.WorkflowsComponent,
            ),
        title: 'Form workflows',
        icon: 'playlist_add',
        intro: 'Build a meeting request in three steps. Try a service, edit your answers and submit the example locally.',
    },
    {
        id: 'uploads',
        load: () =>
            import('../patterns/uploads.component').then(
                (m) => m.UploadsComponent,
            ),
        title: 'File uploads',
        icon: 'cloud_upload',
        intro: 'Attach files to a sample meeting. Uploads are simulated and files stay in your browser.',
    },
    {
        id: 'imports',
        load: () =>
            import('../patterns/bulk-import.component').then(
                (m) => m.BulkImportComponent,
            ),
        title: 'Bulk imports and data validation',
        icon: 'upload',
        intro: 'Match columns, correct sample rows and import the rooms that are ready. Files and changes stay on this page.',
    },
    {
        id: 'people',
        load: () =>
            import('../patterns/people.component').then(
                (m) => m.PeopleComponent,
            ),
        title: 'People and permissions',
        icon: 'group',
        intro: 'Invite people and manage access to North Tower. This example sends no email and changes no real permissions.',
    },
    {
        id: 'approvals',
        load: () =>
            import('../patterns/approvals.component').then(
                (m) => m.ApprovalsComponent,
            ),
        title: 'Approval workflows and delegation',
        icon: 'rule',
        intro: 'Review a room booking, ask for changes or delegate the decision. Switch profiles to try each step without making a real booking.',
    },
    {
        id: 'activity',
        load: () =>
            import('../patterns/activity.component').then(
                (m) => m.ActivityComponent,
            ),
        title: 'Activity and audit history',
        icon: 'history',
        intro: 'Review sample changes to North Tower. Open an event to see which fields changed and who made the change.',
    },
    {
        id: 'notifications',
        load: () =>
            import('../patterns/notifications.component').then(
                (m) => m.NotificationsComponent,
            ),
        title: 'Notifications and inbox',
        icon: 'notifications_active',
        intro: 'Check the bell for unread alerts or open a message in the inbox. Replies and preferences stay in this example.',
    },
    {
        id: 'settings',
        load: () =>
            import('../patterns/settings.component').then(
                (m) => m.SettingsComponent,
            ),
        title: 'Settings and preferences',
        icon: 'settings',
        intro: 'Customise a room or change your own view. This example keeps your changes in the browser until you reload.',
    },
    {
        id: 'date-time',
        load: () =>
            import('../patterns/date-time.component').then(
                (m) => m.DateTimeComponent,
            ),
        title: 'Date and time',
        icon: 'today',
        intro: 'Choose a date or a range, then set the start and end times for a sample booking.',
    },
    {
        id: 'scheduling',
        load: () =>
            import('../patterns/scheduling.component').then(
                (m) => m.SchedulingComponent,
            ),
        title: 'Scheduling',
        icon: 'schedule',
        intro: 'Find a free room and check every date in a recurring booking. All bookings stay in this example.',
    },
    {
        id: 'navigation',
        title: 'Navigation',
        icon: 'route',
        intro: 'Explore North Tower. Use the sidebar and breadcrumbs to find a room, then try a sample booking.',
    },
    {
        id: 'locations',
        load: () =>
            import('../patterns/locations.component').then(
                (m) => m.LocationsComponent,
            ),
        title: 'Locations and spatial navigation',
        icon: 'travel_explore',
        intro: 'Find a room or desk on a sample floor plan. Select a space to see its availability. Select Show route for directions from the lifts.',
    },
    {
        id: 'room-controls',
        load: () =>
            import('../patterns/room-controls.component').then(
                (m) => m.RoomControlsComponent,
            ),
        title: 'Room and device controls',
        icon: 'tune',
        intro: 'Set a scene in Banksia or adjust one device at a time. All commands and device responses are simulated.',
    },
    {
        id: 'kiosks',
        load: () =>
            import('../patterns/kiosks.component').then(
                (m) => m.KiosksComponent,
            ),
        title: 'Touch panels and kiosk interfaces',
        icon: 'tablet',
        intro: 'Try four shared screens in North Tower. The sample clock stays at 10:15 am. All actions stay in this preview.',
    },
    {
        id: 'mobile',
        load: () =>
            import('../patterns/mobile.component').then(
                (m) => m.MobileComponent,
            ),
        title: 'Mobile app layouts and interactions',
        icon: 'smartphone',
        intro: 'Try a workday in North Tower. Explore spaces, book a room and manage your schedule. Changes stay in this preview.',
    },
    {
        id: 'search',
        title: 'Search and discovery',
        icon: 'search',
        intro: 'Find a page, look up a meeting room or change a setting from the command palette.',
    },
    {
        id: 'lists',
        load: () =>
            import('../patterns/lists.component').then((m) => m.ListsComponent),
        title: 'Lists',
        icon: 'checklist',
        intro: 'Compare single-line and multiline items, then try a checklist, a ranked list and a description list.',
    },
    {
        id: 'tables',
        title: 'Tables',
        icon: 'list',
        intro: 'Select rooms for a bulk action or open a row menu to change one room. Changes stay in this example.',
    },
    {
        id: 'views',
        load: () =>
            import('../patterns/saved-views.component').then(
                (m) => m.SavedViewsComponent,
            ),
        title: 'Saved views and personalisation',
        icon: 'bookmark',
        intro: 'Save a room search, choose the columns you need and share the view. Switch profiles to see what your teammate can use.',
    },
    {
        id: 'data-visualisation',
        load: () =>
            import('../patterns/data-visualisation.component').then(
                (m) => m.DataVisualisationComponent,
            ),
        title: 'Data visualisation',
        icon: 'monitoring',
        intro: 'Compare bookings with actual room use. Explore sample data in the charts or open the daily table.',
    },
    {
        id: 'dashboards',
        inputs: { dashboard: true },
        load: () =>
            import('../patterns/data-visualisation.component').then(
                (m) => m.DataVisualisationComponent,
            ),
        title: 'Dashboards',
        icon: 'display_settings',
        intro: 'Customise a North Tower dashboard with sample room data. Add, resize and arrange widgets to suit your work.',
    },
    {
        id: 'overlays',
        title: 'Dialogs and drawers',
        icon: 'open_in_browser',
        intro: 'Edit the same room in two layouts and try a delete confirmation. Your changes stay in this example.',
    },
    {
        id: 'feedback',
        load: () =>
            import('../patterns/feedback.component').then(
                (m) => m.FeedbackComponent,
            ),
        title: 'Feedback',
        icon: 'notifications_active',
        intro: 'Try a room request, then compare inline alerts, toasts and progress indicators. All requests are simulated.',
    },
    {
        id: 'recovery',
        load: () =>
            import('../patterns/recovery.component').then(
                (m) => m.RecoveryComponent,
            ),
        title: 'Undo and recovery',
        icon: 'restore_from_trash',
        intro: 'Delete a saved search, undo the change or restore it later. Only the sample searches on this page will change.',
    },
    {
        id: 'jobs',
        load: () =>
            import('../patterns/background-jobs.component').then(
                (m) => m.BackgroundJobsComponent,
            ),
        title: 'Long-running tasks and background jobs',
        icon: 'pending',
        intro: 'Export sample rooms and keep working on another page. Jobs run in this tab until you reload or close it.',
    },
    {
        id: 'empty-states',
        load: () =>
            import('../patterns/empty-states.component').then(
                (m) => m.EmptyStatesComponent,
            ),
        title: 'Empty states and progressive disclosure',
        icon: 'layers',
        intro: 'Explore why a visitor list is empty. Add a visitor to see how the form reveals extra options as you need them.',
    },
    {
        id: 'connectivity',
        load: () =>
            import('../patterns/connectivity.component').then(
                (m) => m.ConnectivityComponent,
            ),
        title: 'Offline and connectivity',
        icon: 'wifi_off',
        intro: 'Try a lost connection, stale readings or an interrupted command. The simulation runs in this page only.',
    },
    {
        id: 'collaboration',
        load: () =>
            import('../patterns/collaboration.component').then(
                (m) => m.CollaborationComponent,
            ),
        title: 'Real-time updates and concurrent editing',
        icon: 'group',
        intro: 'Edit a booking while a teammate makes changes. Try updating different fields, then change the same field.',
    },
] as const;

@Component({
    selector: 'app-reference',
    imports: [
        NgComponentOutlet,
        AccessibilityComponent,
        IconComponent,
        RoomEditorComponent,
        RoomTableComponent,
        MotionPlaygroundComponent,
        NavigationComponent,
        CommandPaletteComponent,
        DiscoveryComponent,
        OverlaysComponent,
        ToastOutletComponent,
        PaletteComponent,
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
    ],
    templateUrl: './reference.component.html',
    host: {
        '(document:keydown.control.k)': 'shortcut($event)',
        '(document:keydown.meta.k)': 'shortcut($event)',
        '(window:hashchange)': 'navigate()',
        '(document:keydown.escape)': 'closeNav()',
    },
})
export class ReferenceComponent {
    protected readonly exports = inject(RoomExports);
    protected readonly pages = PAGES;
    protected readonly path = signal(this.currentPath());
    protected readonly page = computed(
        () => PAGES.find((page) => page.id === this.path()[0]) ?? PAGES[0],
    );
    // Load only the selected example. Ignore late results after navigation.
    protected readonly example = resource({
        params: (): (() => Promise<Type<unknown>>) | undefined => {
            const page = this.page();
            return 'load' in page ? page.load : undefined;
        },
        loader: ({ params }) => params(),
    });
    protected readonly example_inputs = computed(() => {
        const page = this.page();
        return 'inputs' in page ? page.inputs : undefined;
    });
    protected readonly dark = signal(false);
    protected readonly palettes = {
        light: signal<Overrides>({}),
        dark: signal<Overrides>({}),
    };
    protected readonly open_nav = signal(false);
    protected readonly sizes = [
        { name: 'Compact', use: 'Tables and toolbars' },
        { name: 'Standard', use: 'Forms and dialogs' },
        { name: 'Touch', use: 'Panels and kiosks' },
    ];
    protected readonly density = signal(1);
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _search_button =
        viewChild.required<ElementRef<HTMLButtonElement>>('search_button');
    private readonly _nav_button =
        viewChild.required<ElementRef<HTMLButtonElement>>('nav_button');
    private readonly _content =
        viewChild.required<ElementRef<HTMLElement>>('content');
    private readonly _table = viewChild(RoomTableComponent);
    private readonly _palette =
        viewChild.required<TemplateRef<unknown>>('palette');
    private _search_dialog?: DialogRef;
    protected readonly shortcut_label = /Mac|iPhone|iPad/.test(
        navigator.platform,
    )
        ? '⌘ K'
        : 'Ctrl K';
    protected readonly recent = signal<Destination[]>([]);
    protected readonly room_filter = computed(() => {
        const path = this.path().join('/');
        return ROOM_LINKS.find((item) => item.path === path)?.label ?? '';
    });
    protected readonly search_items = computed<SearchItem[]>(() => [
        ...PAGES.map((page) => ({
            label: page.title,
            path: page.id,
            group: 'Pages' as const,
            detail: 'Design system',
            icon: page.icon,
        })),
        ...ROOM_LINKS,
        {
            group: 'Commands',
            label: this.dark() ? 'Switch to light mode' : 'Switch to dark mode',
            icon: 'dark_mode',
            detail: 'Theme',
            run: () => this.dark.update((value) => !value),
        },
        ...this.sizes
            .map((size, index) => ({
                group: 'Commands' as const,
                label: 'Use ' + size.name.toLowerCase() + ' controls',
                icon: 'display_settings',
                detail: 'Control size',
                run: () => this.density.set(index),
            }))
            .filter((_, index) => index !== this.density()),
    ]);

    protected shortcut(event: Event) {
        if (
            !(event instanceof KeyboardEvent) ||
            event.defaultPrevented ||
            event.isComposing
        )
            return;
        event.preventDefault();
        if (!event.repeat) this.openSearch();
    }

    protected openSearch() {
        if (this._dialog.openDialogs.length) return;
        this.open_nav.set(false);
        const opener = document.activeElement;
        this._search_dialog = this._dialog.open(this._palette(), {
            ariaLabel: 'Command palette',
            // Keep the input in place as the number of results changes.
            positionStrategy: createGlobalPositionStrategy(this._injector)
                .centerHorizontally()
                .top('10dvh'),
            width: '600px',
            maxWidth: '94vw',
            autoFocus: 'input',
        });
        this._search_dialog.closed.subscribe(() => {
            this._search_dialog = undefined;
            // WebKit can leave focus on body after a click. A timeout can also remove the opener.
            afterNextRender(
                () => {
                    if (
                        (opener === document.body || !opener?.isConnected) &&
                        document.activeElement === document.body
                    )
                        this._search_button().nativeElement.focus();
                },
                { injector: this._injector },
            );
        });
    }

    protected closeSearch() {
        this._search_dialog?.close();
    }

    protected choose(item: SearchItem) {
        this.closeSearch();
        if (item.group === 'Commands') {
            item.run();
            return;
        }
        this.recent.update((list) =>
            [item, ...list.filter((other) => other.path !== item.path)].slice(
                0,
                5,
            ),
        );
        // Reopening the same room must also clear any local table filters.
        if (item.group === 'Rooms' && location.hash === '#' + item.path) {
            this._table()?.filterRoom(item.label);
        } else {
            location.hash = item.path;
        }
    }

    protected readonly type_styles = [
        ['Heading', '28 px · 600', 'Banksia meeting room'],
        ['Section', '20 px · 600', 'Room settings'],
        ['Body', '14 px · 400', 'Choose the equipment available in this room.'],
        ['Label', '14 px · 500', 'Room name'],
        ['Caption', '13 px · 400', 'Level 3 · 8 seats'],
        ['Code', '13 px · 400', 'sys_banksia_03'],
    ];
    protected readonly elevations = [
        ['Inset', 'Fields and value dropdowns', '1 px inward'],
        ['Flat', 'Pages and tables', 'No shadow'],
        ['Raised', 'Buttons and action menu triggers', '2 px · 3 px on hover'],
        ['Floating', 'Menus and popovers', '2 px edge · 8 px blur'],
        ['Elevated', 'Dialogs and drawers', '2 px edge · 24 px blur'],
    ];
    protected readonly query = signal('');
    protected readonly selected_icon = signal('meeting_room');
    protected readonly icons = computed(() => {
        const query = this.query().trim().toLowerCase().replaceAll(' ', '_');
        // The font includes a spacing glyph that has no standalone icon.
        return [...ICON_SUBSET].filter(
            (name) => name !== 'space' && name.includes(query),
        );
    });
    protected readonly action = signal<{
        source: number | 'menu';
        text: string;
    } | null>(null);

    protected showResult(source: number | 'menu', text: string) {
        this.action.set({ source, text });
        afterNextRender(
            () => {
                this._content()
                    .nativeElement.querySelector('output:not(:empty)')
                    ?.scrollIntoView({ block: 'nearest' });
            },
            { injector: this._injector },
        );
    }
    protected readonly overrides = computed(() =>
        this.palettes[this.dark() ? 'dark' : 'light'](),
    );

    constructor() {
        effect(() => {
            document.title = this.page().title + ' · PlaceOS Design System';
        });
        // Apply the same tokens to the reference and CDK overlays.
        effect((cleanup) => {
            const body = document.body;
            body.classList.toggle('theme-dark', this.dark());
            body.dataset.density =
                this.sizes[this.density()].name.toLowerCase();
            const entries = Object.entries(this.overrides());
            for (const [key, value] of entries)
                body.style.setProperty('--' + key, value);
            cleanup(() => {
                for (const [key] of entries)
                    body.style.removeProperty('--' + key);
            });
        });
    }

    protected downloadStyles(kind: 'tokens' | 'messages') {
        const css =
            tokens +
            colourRule('.placeos-ui:not(.theme-dark)', this.palettes.light()) +
            colourRule('.placeos-ui.theme-dark', this.palettes.dark());
        downloadFile(
            `placeos-${kind}.css`,
            'text/css',
            kind === 'messages' ? css + '\n' + messages : css,
        );
    }

    protected changePalette(changes: Overrides | null) {
        const palette = this.palettes[this.dark() ? 'dark' : 'light'];
        palette.update((current) =>
            changes ? { ...current, ...changes } : {},
        );
    }

    private currentPath() {
        return location.hash.slice(1).split('/', 2);
    }

    protected toggleNav() {
        if (this.open_nav()) return this.closeNav();
        this.open_nav.set(true);
        afterNextRender(
            () => {
                document
                    .querySelector<HTMLElement>('#navigation a[aria-current]')
                    ?.focus();
            },
            { injector: this._injector },
        );
    }

    protected closeNav() {
        if (!this.open_nav()) return;
        this.open_nav.set(false);
        this._nav_button().nativeElement.focus();
    }

    protected focusContent() {
        this.open_nav.set(false);
        window.scrollTo(0, 0);
        this._content().nativeElement.focus({ preventScroll: true });
    }

    protected navigate() {
        this.closeSearch();
        const previous = this.page();
        this.path.set(this.currentPath());
        this.open_nav.set(false);
        this.action.set(null);
        if (previous === this.page() && previous.id === 'navigation') return;
        afterNextRender(() => this.focusContent(), {
            injector: this._injector,
        });
    }
}

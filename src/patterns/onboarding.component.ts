import { Dialog, DialogRef } from '@angular/cdk/dialog';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injectable,
    Injector,
    OnDestroy,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { ProgressBarComponent } from '../controls/progress-bar.component';
import { SelectComponent } from '../controls/select.component';
import { TooltipDirective } from '../controls/tooltip.directive';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';
import { Room, ROOMS } from './sample-rooms';

const ROOMS_HERE = ROOMS.filter(
    (room) => room.building === 'North Tower' && room.status === 'Available',
);
const STEPS = [
    {
        id: 'floor',
        title: 'Choose a floor',
        question: 'How do I find a room nearby?',
        tip: 'Choose a level to see nearby rooms. Select All floors to see the whole building.',
    },
    {
        id: 'favourite',
        title: 'Save a favourite',
        question: 'Where are my saved rooms?',
        tip: 'Select the star beside a room to save it. Open Favourites to see your saved rooms on the selected floor.',
    },
    {
        id: 'booking',
        title: 'Book a room',
        question: 'How do I book or change rooms?',
        tip: 'Select Book and confirm the room and time. To change rooms, select Move here beside another room.',
    },
] as const;
type Task = (typeof STEPS)[number]['id'];

// Remember the first visit while the reference app is open. No account data is stored.
@Injectable({ providedIn: 'root' })
class OnboardingExample {
    readonly hidden = signal(false);
    readonly completed = signal<readonly Task[]>([]);
    readonly floor = signal(0);
    readonly favourites = signal<Room[]>([]);
    readonly booking = signal<Room | null>(null);

    complete(task: Task) {
        this.completed.update((done) =>
            done.includes(task) ? done : [...done, task],
        );
    }
}

@Component({
    selector: 'app-onboarding',
    imports: [
        IconComponent,
        FormFieldComponent,
        SelectComponent,
        OptionComponent,
        ProgressBarComponent,
        TooltipDirective,
    ],
    templateUrl: './onboarding.component.html',
    styleUrl: './onboarding.component.css',
    host: { '(keydown.escape)': 'closeTip()' },
})
export class OnboardingComponent implements OnDestroy {
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _tip_heading =
        viewChild<ElementRef<HTMLElement>>('tip_heading');
    private readonly _welcome = viewChild<ElementRef<HTMLElement>>('welcome');
    private readonly _resume =
        viewChild<ElementRef<HTMLButtonElement>>('resume');
    private readonly _all =
        viewChild.required<ElementRef<HTMLButtonElement>>('all');
    private _trigger?: HTMLButtonElement;
    private _confirmation?: DialogRef<boolean>;
    protected readonly example = inject(OnboardingExample);
    protected readonly steps = STEPS;
    protected readonly floors = [
        ...new Set(ROOMS_HERE.map((room) => room.floor)),
    ].sort((a, b) => a - b);
    protected readonly count = computed(() => this.example.completed().length);
    protected readonly complete = computed(() => this.count() === STEPS.length);
    protected readonly saved_only = signal(false);
    protected readonly rooms = computed(() =>
        ROOMS_HERE.filter(
            (room) =>
                (!this.example.floor() ||
                    room.floor === this.example.floor()) &&
                (!this.saved_only() ||
                    this.example.favourites().includes(room)),
        ),
    );
    protected readonly step = signal(0);
    protected readonly tip = computed(() => {
        const task = STEPS[this.step() - 1];
        if (!task || task.id === 'floor') return task;
        const room = this.rooms()[0];
        if (!room)
            return {
                ...task,
                tip: 'Select Show all rooms to clear the filters. You can then try this task in any room.',
            };
        if (
            task.id === 'favourite' &&
            this.example.favourites().includes(room)
        ) {
            return {
                ...task,
                title: 'Manage favourites',
                tip:
                    room.name +
                    ' is in Favourites. Select its star again to remove it from your list.',
            };
        }
        const booked = this.example.booking();
        if (task.id === 'booking' && booked) {
            return {
                ...task,
                title: 'Change your booking',
                tip:
                    booked === room
                        ? 'Select Cancel to review the cancellation for ' +
                          room.name +
                          '. To switch rooms, select Move here beside another room.'
                        : 'Select Move here to switch from ' +
                          booked.name +
                          ' to ' +
                          room.name +
                          '. Your current room stays booked until you confirm.',
            };
        }
        return task;
    });
    protected readonly announcement = signal('');
    protected help_dialog?: DialogRef<number>;

    public ngOnDestroy() {
        this.help_dialog?.close();
        this._confirmation?.close();
    }

    protected chooseFloor(level: number) {
        this.example.floor.set(level);
        if (level) this.example.complete('floor');
    }

    protected toggleFavourite(room: Room) {
        const saved = this.example.favourites().includes(room);
        this.example.favourites.update((rooms) =>
            saved ? rooms.filter((r) => r !== room) : [...rooms, room],
        );
        if (!saved) this.example.complete('favourite');
        if (saved && this.saved_only()) this._all().nativeElement.focus();
        this.announcement.set(
            room.name +
                (saved ? ' removed from favourites.' : ' saved to favourites.'),
        );
    }

    protected showAll() {
        this.saved_only.set(false);
        this.chooseFloor(0);
        this._all().nativeElement.focus();
    }

    protected book(room: Room, trigger: HTMLButtonElement) {
        const current = this.example.booking();
        const cancel = current === room;
        this._confirmation = confirmAction(
            this._dialog,
            {
                title: cancel
                    ? 'Cancel booking?'
                    : (current ? 'Move booking to ' : 'Book ') +
                      room.name +
                      '?',
                description:
                    (current && !cancel
                        ? 'This releases ' + current.name + '. '
                        : '') +
                    room.name +
                    ' · Level ' +
                    room.floor +
                    ' · Today, 2 to 2:30 pm.',
                action: cancel
                    ? 'Cancel booking'
                    : current
                      ? 'Move booking'
                      : 'Confirm booking',
                cancel: current ? 'Keep booking' : 'Cancel',
                danger: cancel,
            },
            trigger,
        );
        this._confirmation.closed.subscribe((confirmed) => {
            this._confirmation = undefined;
            if (!confirmed) return;
            this.example.booking.set(cancel ? null : room);
            if (!cancel) this.example.complete('booking');
            this.announcement.set(
                room.name +
                    (cancel ? ' booking cancelled.' : ' booked for 2 pm.'),
            );
        });
    }

    protected openHelp(
        template: TemplateRef<unknown>,
        trigger: HTMLButtonElement,
    ) {
        this.help_dialog = this._dialog.open<number>(template, {
            ariaLabel: 'Room booking help',
            width: '460px',
            maxWidth: '94vw',
            restoreFocus: trigger,
        });
        this.help_dialog.closed.subscribe((step) => {
            this.help_dialog = undefined;
            if (step) this.showTip(step, trigger);
        });
    }

    protected showTip(step: number, trigger?: HTMLButtonElement) {
        if (!STEPS[step - 1]) return;
        if (trigger) this._trigger = trigger;
        this.step.set(step);
        afterNextRender(
            () => {
                const heading = this._tip_heading()?.nativeElement;
                heading?.focus();
                heading
                    ?.closest('section')
                    ?.scrollIntoView({ block: 'nearest' });
            },
            { injector: this._injector },
        );
    }

    protected focusControl(directory: HTMLElement) {
        // A filter change can replace the highlighted control in the same frame.
        afterNextRender(
            () => {
                directory
                    .querySelector<HTMLElement>(
                        '.highlight app-select, button.highlight',
                    )
                    ?.focus();
            },
            { injector: this._injector },
        );
    }

    protected closeTip() {
        if (!this.tip()) return;
        this.step.set(0);
        this._trigger?.focus();
        this._trigger = undefined;
    }

    protected toggleGuide() {
        this.step.set(0);
        this._trigger = undefined;
        this.example.hidden.update((value) => !value);
        afterNextRender(
            () =>
                (this.example.hidden()
                    ? this._resume()
                    : this._welcome()
                )?.nativeElement.focus(),
            { injector: this._injector },
        );
    }

    protected reset() {
        this.step.set(0);
        this._trigger = undefined;
        this.saved_only.set(false);
        this.example.floor.set(0);
        this.example.favourites.set([]);
        this.example.completed.set([]);
        this.example.booking.set(null);
        this.example.hidden.set(false);
        this.announcement.set('Setup reset.');
    }
}

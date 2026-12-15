import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    OnDestroy,
    signal,
    viewChild,
} from '@angular/core';
import {
    form,
    FormField,
    maxLength,
    readonly as readOnly,
} from '@angular/forms/signals';
import { formatDateTime } from '../common/dates';
import { SpinnerComponent } from '../controls/spinner.component';
import { IconComponent } from '../controls/icon.component';

const CONNECTIONS = {
    live: {
        label: 'Live',
        icon: 'wifi',
        tone: 'success',
        message: 'Room updates are live.',
        action: '',
    },
    offline: {
        label: 'Offline',
        icon: 'wifi_off',
        tone: 'warning',
        message: 'You’re offline. Room readings may be out of date.',
        action: 'Reconnect',
    },
    stale: {
        label: 'Stale data',
        icon: 'history',
        tone: 'warning',
        message:
            'Connected, but room updates have stopped. Refresh to check the room.',
        action: 'Refresh',
    },
    connecting: {
        label: 'Reconnecting',
        icon: 'sync',
        tone: 'info',
        message: 'Reconnecting and checking the room status…',
        action: '',
    },
    refreshing: {
        label: 'Refreshing',
        icon: 'sync',
        tone: 'info',
        message: 'Checking for new room readings…',
        action: '',
    },
    failed: {
        label: 'Update failed',
        icon: 'cloud_off',
        tone: 'error',
        message: 'Could not reach the room. Your note is still here.',
        action: 'Retry',
    },
} as const;

type Connection = keyof typeof CONNECTIONS;
type DisplayRequest = 'idle' | 'sending' | 'unknown';
const SAMPLE_NOTE = 'The spare HDMI cable is in the top drawer.';
const READINGS = [
    { people: 4, temperature: 22 },
    { people: 6, temperature: 23 },
];

@Component({
    selector: 'app-connectivity',
    imports: [IconComponent, SpinnerComponent, FormField],
    templateUrl: './connectivity.component.html',
    styleUrls: ['./simulation.css', './connectivity.component.css'],
})
export class ConnectivityComponent implements OnDestroy {
    protected readonly connection = signal<Connection>('live');
    protected readonly status = computed(() => CONNECTIONS[this.connection()]);
    protected readonly live = computed(() => this.connection() === 'live');
    protected readonly recovering = computed(
        () =>
            this.connection() === 'connecting' ||
            this.connection() === 'refreshing',
    );
    protected readonly fail_next = signal(false);
    protected readonly reading = signal(READINGS[0]);
    protected readonly updated = signal(formatDateTime(Date.now()));
    protected readonly display = signal(true);
    protected readonly command = signal<DisplayRequest>('idle');
    protected readonly note = signal(SAMPLE_NOTE);
    protected readonly queued = signal(false);
    protected readonly field = form(this.note, (value) => {
        maxLength(value, 200);
        readOnly(value, { when: () => this.queued() });
    });
    protected readonly saved = signal('');
    protected readonly changed = computed(
        () => this.note().trim() !== this.saved(),
    );
    protected readonly notice = signal('');
    private readonly _injector = inject(Injector);
    private readonly _banner =
        viewChild.required<ElementRef<HTMLElement>>('banner');
    private _device_on = true;
    private _timer?: ReturnType<typeof setTimeout>;

    public ngOnDestroy() {
        clearTimeout(this._timer);
    }

    protected disconnect(state: 'offline' | 'stale') {
        clearTimeout(this._timer);
        if (this.command() === 'sending') this.command.set('unknown');
        this.notice.set('');
        if (state === 'stale')
            this.updated.set(formatDateTime(Date.now() - 12 * 60_000));
        this.connection.set(state);
        afterNextRender(
            () => {
                const banner = this._banner().nativeElement;
                banner.querySelector('button')?.focus({ preventScroll: true });
                banner.scrollIntoView({ block: 'nearest' });
            },
            { injector: this._injector },
        );
    }

    protected recover() {
        if (this.live() || this.recovering()) return;
        this._banner().nativeElement.focus({ preventScroll: true });
        this.connection.set(
            this.connection() === 'stale' ? 'refreshing' : 'connecting',
        );
        const fail = this.fail_next();
        this.fail_next.set(false);
        this._timer = setTimeout(() => {
            if (fail) {
                this.connection.set('failed');
                return;
            }
            this.reading.update((value) =>
                value === READINGS[0] ? READINGS[1] : READINGS[0],
            );
            this.updated.set(formatDateTime(Date.now()));
            this.connection.set('live');
            const messages = ['Room status updated.'];
            // A lost reply leaves the outcome unknown. Read the device instead of sending the command again.
            if (this.command() === 'unknown') {
                this.display.set(this._device_on);
                this.command.set('idle');
                messages.push(
                    this._device_on
                        ? 'Display confirmed on.'
                        : 'Display confirmed off.',
                );
            }
            if (this.queued()) {
                this.commitNote();
                messages.push('Queued note synced.');
            }
            this.notice.set(messages.join(' '));
        }, 1500);
    }

    protected toggleDisplay(interrupt = false) {
        if (!this.live() || this.command() !== 'idle') return;
        this.notice.set('');
        // The simulated display changes before the acknowledgement arrives.
        this._device_on = !this._device_on;
        this.command.set('sending');
        if (interrupt) {
            this.disconnect('offline');
            return;
        }
        this._timer = setTimeout(() => {
            this.display.set(this._device_on);
            this.command.set('idle');
            this.notice.set(
                this._device_on ? 'Display turned on.' : 'Display turned off.',
            );
        }, 1200);
    }

    protected saveNote() {
        if (this.queued() && !this.live()) {
            this.queued.set(false);
            return;
        }
        if (!this.changed() || !this.note().trim()) return;
        if (!this.live()) {
            this.queued.set(true);
            return;
        }
        this.commitNote();
    }

    private commitNote() {
        this.queued.set(false);
        this.saved.set(this.note().trim());
        this.note.set(this.saved());
    }

    protected reset() {
        clearTimeout(this._timer);
        this.connection.set('live');
        this.fail_next.set(false);
        this.reading.set(READINGS[0]);
        this.updated.set(formatDateTime(Date.now()));
        this._device_on = true;
        this.display.set(true);
        this.command.set('idle');
        this.field().reset(SAMPLE_NOTE);
        this.saved.set('');
        this.queued.set(false);
        this.notice.set('');
    }
}

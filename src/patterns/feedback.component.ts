import { Component, computed, OnDestroy, signal } from '@angular/core';
import { MAX_TOASTS, notify, TOAST_DURATION_MS } from '../common/notifications';
import { ProgressBarComponent } from '../controls/progress-bar.component';
import { SpinnerComponent } from '../controls/spinner.component';
import { IconComponent } from '../controls/icon.component';
import { clearToasts } from './example-toasts';
import { ROOMS } from './sample-rooms';

const VIEWS = ['Ready', 'Loading', 'Empty', 'Error'] as const;
type View = (typeof VIEWS)[number];
type Tone = 'info' | 'success' | 'warning' | 'error';

@Component({
    imports: [IconComponent, ProgressBarComponent, SpinnerComponent],
    selector: 'app-feedback',
    styleUrl: './feedback.component.css',
    templateUrl: './feedback.component.html',
})
export class FeedbackComponent implements OnDestroy {
    protected readonly rooms = ROOMS.slice(0, 3);
    protected readonly total = ROOMS.length;
    protected readonly views = VIEWS;
    protected readonly examples = [
        {
            type: 'info',
            label: 'Info',
            icon: 'info',
            message: 'Room availability updates every minute.',
        },
        {
            type: 'success',
            label: 'Success',
            icon: 'check',
            message: 'Changes to Banksia were saved.',
        },
        {
            type: 'warning',
            label: 'Warning',
            icon: 'warning',
            message: 'One room is offline. Availability may be out of date.',
        },
        {
            type: 'error',
            label: 'Error',
            icon: 'error',
            message:
                'Could not save the room. Check your connection and try again.',
        },
    ] as const;
    protected readonly max_toasts = MAX_TOASTS;
    protected readonly seconds = TOAST_DURATION_MS / 1000;
    private readonly _preview = signal<View>('Ready');
    protected readonly refreshing = signal(false);
    protected readonly view = computed(() =>
        this.refreshing() && this._preview() !== 'Ready'
            ? 'Loading'
            : this._preview(),
    );
    protected readonly synced = signal(0);
    protected readonly syncing = signal(false);
    protected readonly progress = computed(() =>
        Math.round((100 * this.synced()) / this.total),
    );
    private _request?: ReturnType<typeof setTimeout>;
    private _sync?: ReturnType<typeof setInterval>;

    protected preview(view: View) {
        clearTimeout(this._request);
        this.refreshing.set(false);
        this._preview.set(view);
    }

    protected refresh(trigger: HTMLButtonElement) {
        if (this.refreshing()) {
            clearTimeout(this._request);
            this.refreshing.set(false);
            return;
        }
        trigger.focus({ preventScroll: true });
        this.refreshing.set(true);
        this._request = setTimeout(() => {
            this.preview('Ready');
            this.toast('success', 'Room directory refreshed.', trigger);
        }, 2000);
    }

    protected toast(type: Tone, message: string, trigger: HTMLButtonElement) {
        notify(type, message, 'Dismiss', () =>
            trigger.focus({ preventScroll: true }),
        );
    }

    protected toggleSync(trigger: HTMLButtonElement) {
        if (this.syncing()) {
            this.stopSync();
            return;
        }
        if (this.synced() === this.total) this.synced.set(0);
        this.syncing.set(true);
        this._sync = setInterval(() => {
            this.synced.update((count) => count + 1);
            if (this.synced() >= this.total) {
                this.stopSync();
                this.toast(
                    'success',
                    'All ' + this.total + ' rooms synced.',
                    trigger,
                );
            }
        }, 250);
    }

    private stopSync() {
        clearInterval(this._sync);
        this.syncing.set(false);
    }

    public ngOnDestroy() {
        clearTimeout(this._request);
        this.stopSync();
        clearToasts('page');
    }
}

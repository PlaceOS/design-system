import { computed, Injectable, OnDestroy, signal } from '@angular/core';
import { notifyJob } from './example-toasts';
import { BUILDINGS, ROOMS } from './sample-rooms';

export const SCOPES = ['All buildings', ...BUILDINGS] as const;
export type Scope = (typeof SCOPES)[number];
type State =
    | 'Queued'
    | 'Preparing'
    | 'Running'
    | 'Paused'
    | 'Cancelled'
    | 'Failed'
    | 'Ready';
export interface RoomExport {
    readonly run: symbol;
    scope: Scope;
    state: State;
    rooms: typeof ROOMS;
    done: number;
    fail: boolean;
}

export function roomsFor(scope: Scope) {
    return scope === 'All buildings'
        ? ROOMS
        : ROOMS.filter((room) => room.building === scope);
}

const PREPARE_MS = 1000;
const ROOM_MS = 500;

// The reference app owns the queue so that changing examples keeps the timer alive.
@Injectable({ providedIn: 'root' })
export class RoomExports implements OnDestroy {
    private readonly _jobs = signal<RoomExport[]>([]);
    public readonly jobs = this._jobs.asReadonly();
    public readonly active = computed(() =>
        this.jobs().find(
            (job) => job.state === 'Preparing' || job.state === 'Running',
        ),
    );
    public readonly summary = computed(() =>
        this.jobs()
            .map((job) => job.scope + ' · ' + job.state)
            .join(', '),
    );
    public readonly icon = computed(() => {
        if (this.jobs().some((job) => job.state === 'Failed')) return 'error';
        if (this.active()) return 'pending';
        return this.jobs().some((job) => job.state === 'Ready')
            ? 'download'
            : 'history';
    });
    private _timer?: ReturnType<typeof setInterval>;

    public start(scope: Scope, fail: boolean) {
        // One job per scope bounds the list and prevents duplicate exports.
        if (this.jobs().some((job) => job.scope === scope)) return;
        this.enqueue({
            scope,
            rooms: roomsFor(scope),
            done: 0,
            fail,
            state: 'Queued',
        });
    }

    public resume(job: RoomExport) {
        if (
            !this.jobs().includes(job) ||
            !['Failed', 'Paused', 'Cancelled'].includes(job.state)
        )
            return;
        this.enqueue({ ...job, state: 'Queued' });
    }

    private enqueue(job: Omit<RoomExport, 'run'>) {
        this._jobs.update((list) => [
            ...list.filter((item) => item.scope !== job.scope),
            { ...job, run: Symbol() },
        ]);
        this.runNext();
    }

    public stop(job: RoomExport, state: 'Cancelled' | 'Paused') {
        // A tick can advance the checkpoint before the view updates.
        const current = this.jobs().find((item) => item.run === job.run);
        if (!current) return;
        if (state === 'Paused' && current.state !== 'Running') return;
        if (
            !['Queued', 'Preparing', 'Running', 'Paused'].includes(
                current.state,
            )
        )
            return;
        if (current === this.active()) this.stopTimer();
        this.replace({
            ...current,
            state,
            done: state === 'Paused' ? current.done : 0,
            fail: state === 'Paused' && current.fail,
        });
        this.runNext();
    }

    public remove(job: RoomExport) {
        if (!['Ready', 'Failed', 'Cancelled'].includes(job.state)) return;
        this._jobs.update((list) => list.filter((item) => item !== job));
    }

    private replace(job: RoomExport) {
        this._jobs.update((list) =>
            list.map((item) => (item.scope === job.scope ? job : item)),
        );
    }

    private runNext() {
        if (this.active()) return;
        const job = this.jobs().find((item) => item.state === 'Queued');
        if (!job) return;
        const start = performance.now() + (job.done ? 0 : PREPARE_MS);
        this.replace({ ...job, state: job.done ? 'Running' : 'Preparing' });
        // Background tabs can throttle timers. Use elapsed time to catch up at the next tick.
        this._timer = setInterval(() => {
            const elapsed = performance.now() - start;
            if (elapsed < 0) return;
            const total = job.rooms.length;
            const limit = job.fail ? Math.ceil(total / 2) : total;
            const done = Math.min(
                limit,
                job.done + Math.floor(elapsed / ROOM_MS),
            );
            if (done < limit) {
                this.replace({ ...job, done, state: 'Running' });
                return;
            }
            this.stopTimer();
            this.replace({
                ...job,
                done,
                state: job.fail ? 'Failed' : 'Ready',
                fail: false,
            });
            notifyJob(
                job.fail,
                job.scope +
                    (job.fail
                        ? ' export failed. Retry to finish the remaining rooms.'
                        : ' export is ready.'),
            );
            this.runNext();
        }, ROOM_MS);
    }

    public reset() {
        this.stopTimer();
        this._jobs.set([]);
    }

    private stopTimer() {
        clearInterval(this._timer);
        this._timer = undefined;
    }

    public ngOnDestroy() {
        this.stopTimer();
    }
}

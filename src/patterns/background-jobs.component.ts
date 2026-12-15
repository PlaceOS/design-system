import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { ProgressBarComponent } from '../controls/progress-bar.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { clearToasts } from './example-toasts';
import { downloadRooms } from './room-csv';
import {
    RoomExport,
    RoomExports,
    roomsFor,
    Scope,
    SCOPES,
} from './room-exports.service';

@Component({
    selector: 'app-background-jobs',
    imports: [
        IconComponent,
        FormFieldComponent,
        SelectComponent,
        OptionComponent,
        ProgressBarComponent,
    ],
    templateUrl: './background-jobs.component.html',
    styleUrls: ['./simulation.css', './background-jobs.component.css'],
})
export class BackgroundJobsComponent {
    protected readonly percent = Math.round;
    protected readonly queue = inject(RoomExports);
    protected readonly scopes = SCOPES;
    protected readonly scope = signal<Scope>('All buildings');
    protected readonly total = computed(() => roomsFor(this.scope()).length);
    protected readonly exists = computed(() =>
        this.queue.jobs().some((job) => job.scope === this.scope()),
    );
    protected readonly fail = signal(false);
    private readonly _injector = inject(Injector);
    private readonly _panel =
        viewChild.required<ElementRef<HTMLElement>>('panel');

    constructor() {
        clearToasts('jobs');
    }

    protected start() {
        if (this.exists()) return;
        this.queue.start(this.scope(), this.fail());
        this.fail.set(false);
        afterNextRender(
            () => {
                const panel = this._panel().nativeElement;
                const job = panel.querySelector<HTMLElement>(
                    '[data-job]:last-child',
                );
                job?.focus({ preventScroll: true });
                job?.scrollIntoView({ block: 'nearest' });
            },
            { injector: this._injector },
        );
    }

    protected download(job: RoomExport) {
        if (job.state !== 'Ready') return;
        const filename =
            'rooms-' + job.scope.toLowerCase().replaceAll(' ', '-') + '.csv';
        downloadRooms(job.rooms, filename);
    }

    protected reset() {
        this.queue.reset();
        this.scope.set('All buildings');
        this.fail.set(false);
    }
}

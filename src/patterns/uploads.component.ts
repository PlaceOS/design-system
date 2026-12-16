import { Dialog, DialogRef } from '@angular/cdk/dialog';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    OnDestroy,
    signal,
    TemplateRef,
    viewChild,
    viewChildren,
} from '@angular/core';
import { humanReadableByteCount } from '../common/general';
import { ProgressBarComponent } from '../controls/progress-bar.component';
import { IconComponent } from '../controls/icon.component';
import { ROOMS } from './sample-rooms';

interface FileIssue {
    message: string;
    duplicate?: File;
    at_limit?: boolean;
}

const LIMIT = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const PREVIEW_BYTES = 8192;
const TYPES = new Map([
    ['jpg', 'image/jpeg'],
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['pdf', 'application/pdf'],
    ['txt', 'text/plain'],
    ['csv', 'text/csv'],
]);

interface Attachment {
    file: File;
    url: string;
    size: string;
    kind: 'image' | 'text' | 'pdf';
    state: 'uploading' | 'attached' | 'failed' | 'cancelled';
    progress: number;
    fail: boolean;
}

function sampleFiles() {
    const agenda = [
        'Project planning',
        'Banksia · Level 3, North Tower',
        '',
        '10:00   Welcome and project update',
        '10:15   Review room requirements',
        '10:35   Agree on priorities',
        '10:50   Assign actions',
    ].join('\n');
    const rooms = ROOMS.filter((room) => room.building === 'North Tower').map(
        (room) => [room.name, room.floor, room.seats].join(','),
    );
    return [
        new File([agenda], 'Meeting agenda.txt', { type: 'text/plain' }),
        new File(
            [['Room,Level,Seats', ...rooms].join('\n')],
            'North Tower rooms.csv',
            { type: 'text/csv' },
        ),
    ];
}

@Component({
    selector: 'app-uploads',
    imports: [IconComponent, ProgressBarComponent],
    templateUrl: './uploads.component.html',
    styleUrl: './uploads.component.css',
})
export class UploadsComponent implements OnDestroy {
    private readonly _injector = inject(Injector);
    private readonly _actions =
        viewChildren<ElementRef<HTMLElement>>('actions');
    private readonly _dialog = inject(Dialog);
    private readonly _preview =
        viewChild.required<TemplateRef<unknown>>('preview');
    private readonly _choose =
        viewChild.required<ElementRef<HTMLButtonElement>>('choose');
    private _modal?: DialogRef<unknown>;
    private _timer?: ReturnType<typeof setInterval>;
    protected readonly files = signal<Attachment[]>([]);
    protected readonly limit = LIMIT;
    protected readonly accept = Array.from(
        TYPES.keys(),
        (key) => '.' + key,
    ).join(',');
    protected readonly attached = computed(
        () => this.files().filter((item) => item.state === 'attached').length,
    );
    protected readonly dragging = signal(false);
    protected readonly fail_next = signal(false);
    protected readonly errors = signal<FileIssue[]>([]);
    protected readonly selected = signal<Attachment | undefined>(undefined);
    protected readonly text = signal('');
    protected readonly preview_bytes = PREVIEW_BYTES;
    protected readonly preview_error = signal(false);

    protected dragOver(event: DragEvent) {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        this.dragging.set(true);
    }

    protected drop(event: DragEvent) {
        event.preventDefault();
        this.dragging.set(false);
        if (event.dataTransfer?.files.length)
            this.add(event.dataTransfer.files);
    }

    protected chooseFiles(input: HTMLInputElement) {
        if (input.files?.length) this.add(input.files);
        input.value = '';
    }

    protected samples() {
        this.add(sampleFiles());
    }

    private add(incoming: FileList | File[]) {
        const files = this.files().slice();
        const errors: FileIssue[] = [];
        for (let i = 0; i < incoming.length; i++) {
            if (files.length === LIMIT || i === LIMIT) {
                errors.push({
                    at_limit: files.length === LIMIT,
                    message:
                        files.length === LIMIT
                            ? 'Five files are already in the list. Remove one to add another.'
                            : 'Only the first five files were checked. Add the remaining files separately.',
                });
                break;
            }
            const file = incoming[i];
            const extension = file.name
                .slice(file.name.lastIndexOf('.') + 1)
                .toLowerCase();
            const type = TYPES.get(extension);
            const csv_alias =
                extension === 'csv' &&
                ['application/vnd.ms-excel', 'text/plain'].includes(file.type);
            const duplicate = files.find(
                ({ file: existing }) =>
                    existing.name === file.name && existing.size === file.size,
            );
            if (
                !file.name.includes('.') ||
                !type ||
                (file.type && file.type !== type && !csv_alias)
            ) {
                errors.push({
                    message: file.name + ' is not a supported file type.',
                });
            } else if (!file.size) {
                errors.push({ message: file.name + ' is empty.' });
            } else if (file.size > MAX_BYTES) {
                errors.push({ message: file.name + ' exceeds 5 MB.' });
            } else if (duplicate) {
                errors.push({
                    message: file.name + ' is already in the list.',
                    duplicate: duplicate.file,
                });
            } else {
                files.push({
                    file,
                    size: humanReadableByteCount(file.size),
                    url: URL.createObjectURL(file.slice(0, file.size, type)),
                    kind: type.startsWith('image/')
                        ? 'image'
                        : extension === 'pdf'
                          ? 'pdf'
                          : 'text',
                    state: 'uploading',
                    progress: 0,
                    fail: this.fail_next(),
                });
                this.fail_next.set(false);
            }
        }
        this.errors.set(errors);
        this.files.set(files);
        this.start();
    }

    // Advance all active sample uploads with one timer. No file leaves this page.
    private start() {
        if (
            this._timer ||
            !this.files().some((item) => item.state === 'uploading')
        )
            return;
        this._timer = setInterval(() => {
            this.files.update((files) =>
                files.map((item, index) => {
                    if (item.state !== 'uploading') return item;
                    const progress = item.progress + 5;
                    if (item.fail && progress >= 55)
                        return { ...item, state: 'failed', progress };
                    if (progress >= 100) {
                        this.focusDownload(index);
                        return { ...item, state: 'attached', progress: 100 };
                    }
                    return { ...item, progress };
                }),
            );
            this.stopIfIdle();
        }, 200);
    }

    private focusDownload(index: number) {
        const actions = this._actions()[index]?.nativeElement;
        if (!actions?.querySelector('[data-upload-action]:focus')) return;
        afterNextRender(
            () => {
                // Keep focus on a new target if the user moved before the row updated.
                if (document.activeElement === document.body)
                    actions
                        .querySelector<HTMLAnchorElement>('a[download]')
                        ?.focus();
            },
            { injector: this._injector },
        );
    }

    private stopIfIdle() {
        if (this.files().some((item) => item.state === 'uploading')) return;
        clearInterval(this._timer);
        this._timer = undefined;
    }

    protected cancel(item: Attachment) {
        this.files.update((files) =>
            files.map((entry) =>
                entry.file === item.file
                    ? { ...entry, state: 'cancelled' }
                    : entry,
            ),
        );
        this.stopIfIdle();
    }

    protected retry(item: Attachment) {
        this.files.update((files) =>
            files.map((entry) =>
                entry.file === item.file
                    ? { ...entry, state: 'uploading', progress: 0, fail: false }
                    : entry,
            ),
        );
        this.start();
    }

    protected remove(item: Attachment) {
        URL.revokeObjectURL(item.url);
        this.files.update((files) =>
            files.filter((entry) => entry.file !== item.file),
        );
        this.errors.update((issues) =>
            issues.filter(
                ({ at_limit, duplicate }) =>
                    !at_limit && duplicate !== item.file,
            ),
        );
        this.stopIfIdle();
        this._choose().nativeElement.focus();
    }

    protected async open(item: Attachment) {
        if (this._modal) return;
        this.selected.set(item);
        this.preview_error.set(false);
        this.text.set('');
        const ref = this._dialog.open(this._preview(), {
            ariaLabel: 'Preview ' + item.file.name,
            width: '660px',
            maxWidth: '94vw',
        });
        this._modal = ref;
        ref.closed.subscribe(() => {
            this._modal = undefined;
            this.selected.set(undefined);
            this.text.set('');
        });
        if (item.kind === 'text') {
            try {
                const text = await item.file.slice(0, PREVIEW_BYTES).text();
                if (this._modal === ref) this.text.set(text);
            } catch {
                if (this._modal === ref) this.preview_error.set(true);
            }
        }
    }

    protected close() {
        this._modal?.close();
    }

    protected reset() {
        this.files().forEach((item) => URL.revokeObjectURL(item.url));
        this.files.set([]);
        this.stopIfIdle();
        this.fail_next.set(false);
        this.errors.set([]);
        this.dragging.set(false);
    }

    public ngOnDestroy() {
        this.close();
        this.reset();
    }
}

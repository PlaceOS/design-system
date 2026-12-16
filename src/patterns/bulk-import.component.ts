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
} from '@angular/core';
import {
    form,
    FormField,
    maxLength,
    required,
    validate,
} from '@angular/forms/signals';
import { focusFirstInvalid } from '../common/forms';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { downloadRooms, ROOM_COLUMNS } from './room-csv';
import {
    downloadRows,
    FILE_LIMIT,
    MAX_REPORT_BYTES,
    ImportRow,
    readRooms,
    SAMPLE,
    validateRoom,
    Values,
    valuesFor,
} from './room-import';
import { BUILDINGS, ROOMS, STATUSES } from './sample-rooms';

const SAMPLE_FILE = { ...readRooms(SAMPLE), name: 'sample-rooms.csv' };
const PAGE_SIZE = 10;

@Component({
    selector: 'app-bulk-import',
    imports: [
        FormField,
        FormFieldComponent,
        SelectComponent,
        OptionComponent,
        IconComponent,
    ],
    templateUrl: './bulk-import.component.html',
    styleUrl: './bulk-import.component.css',
})
export class BulkImportComponent implements OnDestroy {
    protected readonly columns = ROOM_COLUMNS;
    protected readonly choices = { building: BUILDINGS, status: STATUSES };
    protected readonly file = signal(SAMPLE_FILE);
    protected readonly loading = signal(false);
    protected readonly error = signal('');
    protected readonly mapping = signal(false);
    protected readonly matched = computed(
        () =>
            Object.values(this.file().mapping).filter((index) => index >= 0)
                .length,
    );
    protected readonly complete = computed(
        () => this.matched() === ROOM_COLUMNS.length,
    );
    protected readonly imported = signal(new Set<number>());
    protected readonly rows = computed<ImportRow[]>(() => {
        if (!this.complete()) return [];
        const { rows, mapping } = this.file();
        const names = new Set<string>();
        // Reserve imported names first, even when a skipped row precedes them.
        for (const number of this.imported())
            names.add(rows[number - 2][mapping.name].trim().toLowerCase());
        return rows.map((row, index) => {
            const number = index + 2;
            const values = valuesFor(row, mapping);
            const imported = this.imported().has(number);
            const errors = imported ? {} : validateRoom(values, names);
            if (!Object.keys(errors).length)
                names.add(values.name.toLowerCase());
            return { number, values, errors, imported };
        });
    });
    protected readonly issues = computed(() =>
        this.rows().filter((row) => Object.keys(row.errors).length),
    );
    protected readonly ready = computed(() =>
        this.rows().filter(
            (row) => !row.imported && !Object.keys(row.errors).length,
        ),
    );
    protected readonly problems_only = signal(false);
    protected readonly filtered = computed(() =>
        this.problems_only() ? this.issues() : this.rows(),
    );
    protected readonly page = signal(1);
    protected readonly pages = computed(() =>
        Math.ceil(this.filtered().length / PAGE_SIZE),
    );
    protected readonly visible = computed(() =>
        this.filtered().slice(
            (this.page() - 1) * PAGE_SIZE,
            this.page() * PAGE_SIZE,
        ),
    );
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _editor =
        viewChild.required<TemplateRef<unknown>>('editor');
    private readonly _heading = viewChild<ElementRef<HTMLElement>>('heading');
    private _modal?: DialogRef<unknown>;
    protected readonly editing = signal(0);
    protected readonly draft = signal<Values>({
        name: '',
        building: '',
        floor: '',
        seats: '',
        status: '',
    });
    protected readonly errors = computed(() => {
        const taken = this.rows().filter(
            (row) =>
                (row.imported || row.number < this.editing()) &&
                !Object.keys(row.errors).length,
        );
        return validateRoom(
            this.draft(),
            new Set(taken.map((row) => row.values.name.toLowerCase())),
        );
    });
    protected readonly fields = form(this.draft, (schema) => {
        for (const { key } of ROOM_COLUMNS) {
            required(schema[key]);
            maxLength(schema[key], 120);
            validate(schema[key], () =>
                this.errors()[key] ? { kind: 'invalid' } : undefined,
            );
        }
    });

    public ngOnDestroy() {
        this._modal?.close();
    }

    protected template() {
        downloadRooms(ROOMS.slice(0, 2), 'room-template.csv');
    }
    protected report(type: 'errors' | 'imported') {
        downloadRows(
            type === 'errors'
                ? this.issues()
                : this.rows().filter((row) => row.imported),
            type,
        );
    }

    protected sample() {
        this.load(SAMPLE_FILE);
    }

    protected async choose(picker: HTMLInputElement) {
        const file = picker.files?.[0];
        if (!file || this.loading()) return;
        picker.value = '';
        this.loading.set(true);
        try {
            if (
                !/\.(csv|tsv)$/i.test(file.name) ||
                file.size > MAX_REPORT_BYTES
            )
                throw new Error(FILE_LIMIT);
            const text = new TextDecoder('utf-8', { fatal: true }).decode(
                await file.arrayBuffer(),
            );
            this.load({
                ...readRooms(
                    text,
                    file.name.toLowerCase().endsWith('.tsv') ? '\t' : ',',
                    file.size,
                ),
                name: file.name,
            });
        } catch (error) {
            this.error.set(
                error instanceof Error &&
                    !(
                        error instanceof TypeError ||
                        error instanceof DOMException
                    )
                    ? error.message
                    : 'Could not read the file. Save it as UTF-8 and try again.',
            );
        } finally {
            this.loading.set(false);
        }
    }

    private load(file: typeof SAMPLE_FILE) {
        this.file.set(file);
        this.error.set('');
        this.imported.set(new Set());
        this.mapping.set(!this.complete());
        this.filter(false);
    }

    protected match(key: keyof Values, index: number) {
        const file = this.file();
        const mapping = { ...file.mapping };
        for (const field of ROOM_COLUMNS) {
            if (mapping[field.key] === index) mapping[field.key] = -1;
        }
        mapping[key] = index;
        this.file.set({ ...file, mapping });
        this.filter(false);
    }

    protected filter(problems: boolean) {
        this.problems_only.set(problems);
        this.page.set(1);
    }

    protected goTo(page: number) {
        this.page.set(page);
        this._heading()?.nativeElement.focus();
    }

    protected edit(row: ImportRow, trigger: HTMLButtonElement) {
        this.editing.set(row.number);
        const values = { ...row.values };
        if (row.errors.building) values.building = '';
        if (row.errors.status) values.status = '';
        this.fields().reset(values);
        const first =
            ROOM_COLUMNS.find(({ key }) => row.errors[key])?.key ?? 'name';
        this._modal = this._dialog.open(this._editor(), {
            ariaLabel: 'Edit row ' + row.number,
            width: '460px',
            maxWidth: '94vw',
            autoFocus: '#edit-' + first,
            restoreFocus: trigger,
        });
        this.fields().markAsTouched();
    }

    protected close() {
        this._modal?.close();
    }

    protected save() {
        this.fields().markAsTouched();
        if (this.fields().invalid()) {
            focusFirstInvalid(this.fields, this._injector);
            return;
        }
        const file = this.file();
        const rows = file.rows.slice();
        const index = this.editing() - 2;
        const row = rows[index].slice();
        for (const { key } of ROOM_COLUMNS)
            row[file.mapping[key]] = this.draft()[key].trim();
        rows[index] = row;
        this.file.set({ ...file, rows });
        this.close();
        if (this.problems_only()) {
            if (!this.issues().length) this.filter(false);
            else this.page.set(Math.min(this.page(), this.pages()));
            this.focusPreview();
        }
    }

    protected importReady() {
        if (!this.ready().length || this.loading() || this.error()) return;
        this.imported.set(
            new Set([
                ...this.imported(),
                ...this.ready().map((row) => row.number),
            ]),
        );
        this.mapping.set(false);
        this.filter(this.issues().length > 0);
        this.focusPreview();
    }

    private focusPreview() {
        afterNextRender(() => this._heading()?.nativeElement.focus(), {
            injector: this._injector,
        });
    }
}

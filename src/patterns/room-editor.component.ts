import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { createGlobalPositionStrategy } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
    Component,
    computed,
    inject,
    Injector,
    input,
    OnDestroy,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import {
    form,
    FormField,
    max,
    maxLength,
    min,
    pattern,
    required,
    validate,
} from '@angular/forms/signals';
import { focusFirstInvalid } from '../common/forms';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';

const ROOM = {
    name: 'Banksia',
    seats: 8,
    floor: 'Level 3',
    display: true,
    camera: true,
    whiteboard: false,
};

@Component({
    selector: 'app-room-editor',
    imports: [
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        NgTemplateOutlet,
        FormField,
        FormFieldComponent,
        OptionComponent,
        SelectComponent,
        IconComponent,
    ],
    templateUrl: './room-editor.component.html',
})
export class RoomEditorComponent implements OnDestroy {
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private _discard?: DialogRef<boolean>;
    private readonly _dialog_template =
        viewChild.required<TemplateRef<unknown>>('dialog');
    public readonly inline = input(true);
    protected readonly modal = signal<DialogRef | null>(null);
    protected readonly equipment = ['display', 'camera', 'whiteboard'] as const;
    private readonly _saved = signal(ROOM);
    public readonly saved = this._saved.asReadonly();
    public readonly saved_equipment = computed(
        () =>
            this.equipment.filter((key) => this.saved()[key]).join(', ') ||
            'no equipment',
    );
    protected readonly preview = signal(true);
    protected readonly draft = signal(ROOM);
    protected readonly changed = computed(() => {
        const draft = this.draft(),
            saved = this.saved();
        return (Object.keys(ROOM) as (keyof typeof ROOM)[]).some(
            (key) => draft[key] !== saved[key],
        );
    });
    protected readonly message = signal('');
    protected readonly fields = form(this.draft, (schema) => {
        required(schema.name);
        pattern(schema.name, /\S/);
        required(schema.seats);
        min(schema.seats, 1);
        max(schema.seats, 999);
        validate(schema.seats, ({ value }) =>
            Number.isInteger(value()) ? null : { kind: 'integer' },
        );
        maxLength(schema.name, 40);
    });

    public open(surface: 'dialog' | 'drawer' = 'dialog') {
        if (this.modal()) return;
        const drawer = surface === 'drawer';
        this.message.set('');
        const ref = this._dialog.open(this._dialog_template(), {
            ariaLabel: 'Room settings',
            ...(drawer
                ? {
                      panelClass: 'drawer',
                      width: '460px',
                      maxWidth: '100vw',
                      height: '100dvh',
                      positionStrategy: createGlobalPositionStrategy(
                          this._injector,
                      )
                          .end()
                          .top(),
                  }
                : { width: '520px', maxWidth: '92vw' }),
            closePredicate: () => this.canDismiss(),
            autoFocus: '#room-name',
        });
        this.modal.set(ref);
        ref.closed.subscribe(() => this.modal.set(null));
    }

    private canDismiss() {
        if (!this.changed()) return true;
        if (this._discard) return false;
        this._discard = confirmAction(this._dialog, {
            title: 'Discard changes?',
            description:
                'You will lose your unsaved changes to ' +
                this.saved().name +
                '.',
            cancel: 'Keep editing',
            action: 'Discard changes',
            danger: true,
        });
        this._discard.closed.subscribe((discard) => {
            this._discard = undefined;
            if (discard) {
                this.fields().reset(this.saved());
                this.modal()?.close();
            }
        });
        return false;
    }

    public ngOnDestroy() {
        this._discard?.close(false);
        if (this.modal()) {
            this.fields().reset(this.saved());
            this.modal().close();
        }
    }

    public reset() {
        this._saved.set(ROOM);
        this.preview.set(true);
        this.fields().reset(ROOM);
        this.message.set('');
    }

    protected cancel() {
        if (this.modal()) this.modal().close();
        else this.fields().reset(this.saved());
        this.message.set('');
    }

    protected save() {
        this.fields().markAsTouched();
        if (this.fields().invalid()) {
            focusFirstInvalid(this.fields, this._injector);
            return;
        }
        this._saved.set({ ...this.draft(), name: this.draft().name.trim() });
        this.fields().reset(this.saved());
        this.message.set('Saved locally');
        this.modal()?.close();
    }

    protected duplicate() {
        this.fields
            .name()
            .value.set(this.draft().name.slice(0, 33) + ' (copy)');
        this.fields.name().markAsDirty();
        this.message.set('');
    }
}

import {
    afterRenderEffect,
    Component,
    DestroyRef,
    inject,
    Injector,
    input,
    signal,
} from '@angular/core';
import {
    form,
    FormField,
    maxLength,
    pattern,
    required,
} from '@angular/forms/signals';
import { focusFirstInvalid } from '../common/forms';
import { FormFieldComponent } from '../controls/form-field.component';
import { IconComponent } from '../controls/icon.component';
import { contrast } from '../foundations/contrast';

const INITIAL = { name: 'Avery Chen', captions: true, route: false };
const PAIRS = [
    { label: 'Body text', ink: 'text', background: 'surface', minimum: 4.5 },
    {
        label: 'Secondary text',
        ink: 'muted',
        background: 'surface',
        minimum: 4.5,
    },
    {
        label: 'Primary button',
        ink: 'primary-content',
        background: 'primary',
        minimum: 4.5,
    },
    {
        label: 'Error message',
        ink: 'error',
        background: 'surface',
        minimum: 4.5,
    },
    { label: 'Field border', ink: 'outline', background: 'inset', minimum: 3 },
    { label: 'Focus ring', ink: 'focus', background: 'surface', minimum: 3 },
];

@Component({
    selector: 'app-accessibility',
    imports: [FormField, FormFieldComponent, IconComponent],
    templateUrl: './accessibility.component.html',
    styleUrl: './accessibility.component.css',
})
export class AccessibilityComponent {
    private readonly _injector = inject(Injector);
    public readonly dark = input.required<boolean>();
    protected readonly sizes = [100, 150, 200];
    protected readonly size = signal(100);
    protected readonly reduced = signal(false);
    protected readonly system_motion = signal(false);
    protected readonly focus = signal(0);
    protected readonly draft = signal(INITIAL);
    protected readonly fields = form(this.draft, (schema) => {
        required(schema.name);
        pattern(schema.name, /\S/);
        maxLength(schema.name, 40);
    });
    protected readonly saved = signal('');
    protected readonly pairs = PAIRS;
    protected readonly ratios = signal<number[]>([]);

    constructor() {
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const sync = () => this.system_motion.set(motion.matches);
        sync();
        motion.addEventListener('change', sync);
        inject(DestroyRef).onDestroy(() =>
            motion.removeEventListener('change', sync),
        );

        // Theme overrides are applied to the body by the reference shell.
        afterRenderEffect(() => {
            this.dark();
            const style = getComputedStyle(document.body);
            const colour = (key: string) =>
                style.getPropertyValue('--' + key).trim();
            this.ratios.set(
                PAIRS.map((pair) =>
                    contrast(colour(pair.ink), colour(pair.background)),
                ),
            );
        });
    }

    protected save() {
        this.fields().markAsTouched();
        if (this.fields().invalid()) {
            focusFirstInvalid(this.fields, this._injector);
            return;
        }
        const { name, captions, route } = this.draft();
        this.saved.set(
            'Preferences saved for ' +
                name.trim() +
                '. Live captions ' +
                (captions ? 'on' : 'off') +
                '. Step-free directions ' +
                (route ? 'on.' : 'off.'),
        );
    }

    protected reset() {
        this.size.set(100);
        this.reduced.set(false);
        this.fields().reset(INITIAL);
        this.saved.set('');
    }
}

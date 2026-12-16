import {
    afterEveryRender,
    Component,
    computed,
    contentChild,
    ElementRef,
    inject,
} from '@angular/core';
import { FormField } from '@angular/forms/signals';

let next_id = 0;

const CONTROL = 'input, textarea, app-select';

/**
 * Outlined box for an input, textarea or `app-select`.
 *
 * Content slots:
 * - `[prefix]` and `[suffix]` go before and after the control
 * - `[error]` shows below the box when the control is touched and invalid
 * - `[hint]` shows below the box otherwise
 *
 * Signal forms manage the invalid state. Other controls set their own
 * aria-invalid attribute.
 * The styles are in `controls.css` so that utility classes can change them.
 */
@Component({
    selector: 'app-form-field',
    template: `
        <div class="field-box">
            <ng-content select="[prefix]" />
            <ng-content />
            <ng-content select="[suffix]" />
        </div>
        <div class="field-subscript" [id]="subscript_id">
            <ng-content select="[error], [hint]" />
        </div>
    `,
    host: {
        '[class.field-invalid]': 'invalid()',
        '(click)': 'focusControl($event)',
    },
})
export class FormFieldComponent {
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef);

    public readonly subscript_id = `app-form-field-subscript-${next_id++}`;

    constructor() {
        // Bindings on the control can replace the attribute, so check after
        // each render
        afterEveryRender(() => this._describeControl());
    }
    private readonly _field = contentChild(FormField, { descendants: true });

    /** Whether the signal form control is touched and invalid */
    public readonly invalid = computed(() => {
        const state = this._field()?.state();
        return !!state && state.touched() && state.invalid();
    });

    /**
     * Add the error and hint area to the control's `aria-describedby`. Screen
     * readers skip the error or hint that is hidden, so only the one that
     * shows is read. Other ids on the control are kept. For signal forms,
     * set `aria-invalid` while the error shows.
     */
    private _describeControl() {
        const host = this._element.nativeElement;
        const control = host
            .querySelector('.field-box')
            ?.querySelector(CONTROL);
        if (!control) return;
        if (this._field()) {
            if (this.invalid()) control.setAttribute('aria-invalid', 'true');
            else control.removeAttribute('aria-invalid');
        }
        const ids = (control.getAttribute('aria-describedby') || '')
            .split(/\s+/)
            .filter(Boolean);
        if (ids.includes(this.subscript_id)) return;
        control.setAttribute(
            'aria-describedby',
            [...ids, this.subscript_id].join(' '),
        );
    }

    /** Focus the control on a click on the box outside of it */
    public focusControl(event: MouseEvent) {
        const target = event.target as HTMLElement;
        if (!target.classList.contains('field-box')) return;
        this._element.nativeElement
            .querySelector<HTMLElement>(CONTROL)
            ?.focus();
    }
}

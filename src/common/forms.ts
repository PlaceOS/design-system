import type { FieldTree } from '@angular/forms/signals';

/**
 * Focus the control of the first invalid field in `form`. Skips fields that
 * have no control on the page, e.g. in a closed section.
 */
export function focusFirstInvalid<T extends object>(form: FieldTree<T>) {
    const start = document.activeElement;
    for (const error of form().errorSummary()) {
        error.fieldTree().focusBoundControl();
        if (document.activeElement !== start) return;
    }
}

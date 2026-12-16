import { afterNextRender, Injector } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';

/** Wait for error messages and any newly revealed controls before moving focus. */
export function focusFirstInvalid<T extends object>(
    form: FieldTree<T>,
    injector: Injector,
) {
    afterNextRender(
        () => {
            for (const error of form().errorSummary()) {
                const field = error.fieldTree();
                const start = document.activeElement;
                if (
                    field
                        .formFieldBindings()
                        .some(({ element }) => element.contains(start))
                )
                    return;
                field.focusBoundControl();
                if (document.activeElement !== start) return;
            }
        },
        { injector },
    );
}

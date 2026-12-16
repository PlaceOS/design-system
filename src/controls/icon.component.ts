import {
    afterEveryRender,
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    input,
    viewChild,
} from '@angular/core';
import { ICON_SUBSET } from './icon-subset';

/** Icons are decorative. Give the parent control an accessible name. */
@Component({
    selector: 'app-icon,icon',
    host: { 'aria-hidden': 'true' },
    template: `
        <div>
            <i
                #glyph
                class="material-symbols-rounded"
                [attr.data-full]="fullFont(name()) ? '' : null"
                >{{ name() }}<ng-content
            /></i>
        </div>
    `,
    styles: 'i { font-size: 1em; }',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconComponent {
    public readonly name = input<string>();
    private readonly _glyph =
        viewChild.required<ElementRef<HTMLElement>>('glyph');

    protected fullFont(name?: string) {
        return !!name && !ICON_SUBSET.has(name);
    }

    constructor() {
        // Projected names can change independently of this component.
        const check = afterEveryRender(() => {
            if (this.name() !== undefined) return check.destroy();
            const glyph = this._glyph().nativeElement;
            glyph.toggleAttribute(
                'data-full',
                this.fullFont(glyph.textContent.trim()),
            );
        });
    }
}

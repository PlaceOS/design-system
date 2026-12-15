import {
    afterRenderEffect,
    Component,
    input,
    output,
    signal,
} from '@angular/core';
import { IconComponent } from '../controls/icon.component';
import { contrast } from './contrast';

const COLOURS = [
    'primary',
    'primary-content',
    'canvas',
    'surface',
    'inset',
    'divider',
    'outline',
    'muted',
    'text',
    'chart-1',
    'chart-2',
    'chart-3',
] as const;
type Colour = (typeof COLOURS)[number];
export type Overrides = Partial<Record<Colour, string>>;

@Component({
    selector: 'app-palette',
    imports: [IconComponent],
    templateUrl: './palette.component.html',
})
export class PaletteComponent {
    public readonly dark = input.required<boolean>();
    public readonly overrides = input.required<Overrides>();
    public readonly paletteChange = output<Overrides | null>();
    protected readonly colours = COLOURS;
    protected readonly values = signal<Overrides>({});
    protected readonly statuses = ['success', 'warning', 'error', 'info'];
    protected readonly checks = [
        ['text', 'surface'],
        ['muted', 'surface'],
        ['text', 'inset'],
        ['muted', 'canvas'],
        ['primary-content', 'primary'],
    ] as const;
    protected readonly ratios = signal<number[]>([]);

    constructor() {
        // Inspect the CSS that the controls use, including inherited defaults.
        afterRenderEffect(() => {
            this.dark();
            this.overrides();
            const style = getComputedStyle(document.body);
            const values: Overrides = {};
            for (const key of COLOURS)
                values[key] = style.getPropertyValue('--' + key).trim();
            this.values.set(values);
            this.ratios.set(
                this.checks.map(([a, b]) => contrast(values[a], values[b])),
            );
        });
    }

    protected change(key: Colour, colour: string) {
        const next: Overrides = { [key]: colour };
        if (key === 'primary') {
            next['primary-content'] = ['#ffffff', '#0e132a', '#000000'].find(
                (ink) => contrast(ink, colour) >= 4.5,
            );
        }
        this.paletteChange.emit(next);
    }
}

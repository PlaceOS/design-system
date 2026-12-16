import {
    Component,
    DestroyRef,
    ElementRef,
    inject,
    signal,
} from '@angular/core';
import { IconComponent } from '../controls/icon.component';

// Keep these plots in sync with the easing functions in tokens/tokens.css.
const EASE_OUT = { name: 'ease-out', points: '0 0 0.58 1' };
const ENTER = {
    name: 'cubic-bezier(0.21, 0.95, 0.3, 1)',
    points: '0.21 0.95 0.3 1',
};
const SPRING = {
    name: 'cubic-bezier(0.26, 1.12, 0.4, 1)',
    points: '0.26 1.12 0.4 1',
};

@Component({
    imports: [IconComponent],
    selector: 'app-motion-playground',
    styleUrl: './motion-playground.component.css',
    templateUrl: './motion-playground.component.html',
})
export class MotionPlaygroundComponent {
    private readonly _motion = matchMedia('(prefers-reduced-motion: reduce)');
    protected readonly reduced = signal(this._motion.matches);

    constructor() {
        const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        const sync = () => {
            if (this._motion.matches && host.querySelector('.play:focus')) {
                host.querySelector<HTMLButtonElement>(
                    '[aria-pressed="true"]',
                )?.focus();
            }
            this.reduced.set(this._motion.matches);
        };
        this._motion.addEventListener('change', sync);
        inject(DestroyRef).onDestroy(() =>
            this._motion.removeEventListener('change', sync),
        );
    }

    protected readonly presets = [
        {
            label: 'Press',
            token: '--press',
            ms: 80,
            curve: EASE_OUT,
            use: 'Flatten a raised button on press.',
        },
        {
            label: 'Hover',
            token: '--hover',
            ms: 120,
            curve: EASE_OUT,
            use: 'Lift a button by 1 px or fade in new results.',
        },
        {
            label: 'Menu',
            token: '--menu-enter',
            ms: 160,
            curve: ENTER,
            use: 'Fade and scale a menu into place.',
        },
        {
            label: 'Navigation',
            token: '--navigate',
            ms: 180,
            curve: ENTER,
            use: 'Bring in a page, move a tab underline or show a notification.',
        },
        {
            label: 'Layout',
            token: '--layout',
            ms: 200,
            curve: ENTER,
            use: 'Expand a section, move a widget or change a form step.',
        },
        {
            label: 'Dialog',
            token: '--dialog-enter',
            ms: 200,
            curve: ENTER,
            use: 'Fade and scale a dialog or slide a drawer in from the right.',
        },
        {
            label: 'Selection',
            token: '--spring',
            ms: 230,
            curve: SPRING,
            use: 'Give switches, segmented controls and confirmation marks a slight spring.',
        },
        {
            label: 'Chart',
            token: '--chart',
            ms: 300,
            curve: ENTER,
            use: 'Reveal a series or show a change in value.',
        },
    ];
    protected readonly selected = signal(this.presets[3]);
    protected readonly replay = signal(false);

    protected play(preset = this.selected()) {
        this.selected.set(preset);
        this.replay.update((value) => !value);
    }
}

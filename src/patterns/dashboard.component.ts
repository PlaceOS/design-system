import {
    CdkDrag,
    CdkDragHandle,
    CdkDragPreview,
    CdkDropList,
    moveItemInArray,
} from '@angular/cdk/drag-drop';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    contentChildren,
    Directive,
    ElementRef,
    inject,
    Injector,
    input,
    signal,
    TemplateRef,
    viewChild,
    viewChildren,
} from '@angular/core';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { IconComponent } from '../controls/icon.component';

type Width = 1 | 2 | 3;

@Directive({ selector: 'ng-template[appWidget]' })
export class WidgetDirective {
    public readonly name = input.required<string>({ alias: 'appWidget' });
    public readonly columns = input<Width>(1);
    public readonly optional = input(false);
    public readonly template = inject(TemplateRef<unknown>);
}

interface Tile {
    widget: WidgetDirective;
    width: Width;
}

@Component({
    selector: 'app-dashboard',
    imports: [
        CdkDrag,
        CdkDragHandle,
        CdkDragPreview,
        CdkDropList,
        CdkMenu,
        CdkMenuItem,
        CdkMenuTrigger,
        NgTemplateOutlet,
        IconComponent,
        FormFieldComponent,
        SelectComponent,
        OptionComponent,
    ],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.css',
})
export class DashboardComponent {
    private readonly _injector = inject(Injector);
    private readonly _widgets = contentChildren(WidgetDirective);
    private readonly _tiles = viewChildren<ElementRef<HTMLElement>>('tile');
    private readonly _edit =
        viewChild<ElementRef<HTMLButtonElement>>('edit_button');
    private readonly _add =
        viewChild<ElementRef<HTMLButtonElement>>('add_button');
    private readonly _saved = signal<Tile[] | null>(null);
    private readonly _draft = signal<Tile[] | null>(null);
    private readonly _defaults = computed(() =>
        this._widgets()
            .filter((widget) => !widget.optional())
            .map((widget) => ({ widget, width: widget.columns() })),
    );
    protected readonly editing = computed(() => this._draft() !== null);
    protected readonly layout = computed(
        () => this._draft() ?? this._saved() ?? this._defaults(),
    );
    protected readonly available = computed(() =>
        this._widgets().filter(
            (widget) => !this.layout().some((tile) => tile.widget === widget),
        ),
    );
    protected readonly announcement = signal('');
    protected readonly widths = [1, 2, 3] as const;

    protected edit() {
        this._draft.set(this.layout());
        this.announcement.set('Editing dashboard layout.');
        this.focusTile(0);
    }

    protected finish(save: boolean) {
        if (save) this._saved.set(this.layout());
        this.stopMotion();
        this._draft.set(null);
        this.announcement.set(
            save ? 'Layout saved.' : 'Layout changes cancelled.',
        );
        afterNextRender(() => this._edit()?.nativeElement.focus(), {
            injector: this._injector,
        });
    }

    protected reset() {
        this.arrange(this._defaults());
        this.announcement.set('Default layout restored. Save to keep it.');
    }

    protected add(widget: WidgetDirective) {
        if (!this.available().includes(widget)) return;
        this._draft.set([
            ...this.layout(),
            { widget, width: widget.columns() },
        ]);
        this.announcement.set(widget.name() + ' added.');
        this.focusTile(this.layout().length - 1);
    }

    protected remove(index: number) {
        const tiles = this.layout();
        const remaining = tiles.filter((_, i) => i !== index);
        this.focusTile(Math.min(index, remaining.length - 1));
        this.arrange(remaining);
        this.announcement.set(tiles[index].widget.name() + ' removed.');
    }

    protected resize(target: Tile, width: Width) {
        this.arrange(
            this.layout().map((tile) =>
                tile === target ? { ...tile, width } : tile,
            ),
        );
    }

    protected move(from: number, to: number, keyboard = false) {
        const tiles = this.layout().slice();
        if (from === to || to < 0 || to >= tiles.length) return;
        moveItemInArray(tiles, from, to);
        if (keyboard) {
            // Focus the final position before starting the animation.
            this.focusTile(to, to > from ? 'later' : 'earlier');
            this.arrange(tiles);
        } else {
            // CDK already moved the preview to the drop target.
            this._draft.set(tiles);
        }
        this.announcement.set(
            `${tiles[to].widget.name()} moved to position ${to + 1} of ${tiles.length}.`,
        );
    }

    protected stopMotion() {
        for (const tile of this._tiles())
            tile.nativeElement.classList.remove('moving');
    }

    // Measure only on a layout edit. Board offsets do not change when focus scrolls.
    private arrange(tiles: Tile[]) {
        this.stopMotion();
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            this._draft.set(tiles);
            return;
        }
        const before = this._tiles().map(({ nativeElement: el }) => ({
            el,
            x: el.offsetLeft,
            y: el.offsetTop,
            width: el.offsetWidth,
        }));
        this._draft.set(tiles);
        afterNextRender(
            () => {
                if (this._draft() !== tiles) return;
                const changes = before
                    // A quick Tab must scroll to the final position of the focused tile.
                    .filter(
                        ({ el }) =>
                            el.isConnected &&
                            !el.contains(document.activeElement),
                    )
                    .map(({ el, x, y, width }) => ({
                        el,
                        dx: x - el.offsetLeft,
                        dy: y - el.offsetTop,
                        scale: width / (el.offsetWidth || 1),
                    }));
                for (const { el, dx, dy, scale } of changes) {
                    if (!dx && !dy && scale === 1) continue;
                    el.style.setProperty(
                        '--from',
                        `translate(${dx}px, ${dy}px) scaleX(${scale})`,
                    );
                    el.classList.add('moving');
                }
            },
            { injector: this._injector },
        );
    }

    private focusTile(index: number, direction?: 'earlier' | 'later') {
        afterNextRender(
            () => {
                const tile = this._tiles()[index]?.nativeElement;
                const button =
                    direction &&
                    tile?.querySelector<HTMLButtonElement>(
                        `.${direction}:enabled`,
                    );
                if (!tile) return this._add()?.nativeElement.focus();
                (button || tile).focus({ preventScroll: true });
                // A tall tile can fit behind the sticky toolbar. Keep its controls visible.
                const tools = tile.querySelector('.tools');
                if (!tools) return;
                const box = tools.getBoundingClientRect();
                if (
                    box.top <
                        parseFloat(getComputedStyle(tools).scrollMarginTop) ||
                    box.bottom > window.innerHeight
                )
                    tools.scrollIntoView({ block: 'start' });
            },
            { injector: this._injector },
        );
    }
}

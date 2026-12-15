import { Dialog } from '@angular/cdk/dialog';
import {
    afterNextRender,
    Component,
    inject,
    Injector,
    signal,
} from '@angular/core';
import { IconComponent } from '../controls/icon.component';
import { confirmAction } from './confirmation.component';
import { RoomEditorComponent } from './room-editor.component';

@Component({
    selector: 'app-overlays',
    imports: [IconComponent, RoomEditorComponent],
    styleUrl: './overlays.component.css',
    templateUrl: './overlays.component.html',
})
export class OverlaysComponent {
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    protected readonly deleted = signal(false);
    protected readonly patterns = [
        {
            id: 'dialog',
            title: 'Dialog',
            text: 'Use for a short task that needs full attention.',
            action: 'Open dialog',
        },
        {
            id: 'drawer',
            title: 'Drawer',
            text: 'Use for a longer form when the page provides useful context.',
            action: 'Open drawer',
        },
        {
            id: 'confirmation',
            title: 'Confirmation',
            text: 'Name the item and explain what will change before asking for a decision.',
            action: 'Delete room',
        },
    ] as const;

    protected remove(name: string, restore: HTMLButtonElement) {
        confirmAction(this._dialog, {
            title: 'Delete ' + name + '?',
            description:
                'This removes the room from this example. You can restore it with its saved settings.',
            action: 'Delete room',
            danger: true,
        }).closed.subscribe((confirmed) => {
            if (!confirmed) return;
            this.deleted.set(true);
            afterNextRender(() => restore.focus(), {
                injector: this._injector,
            });
        });
    }
}

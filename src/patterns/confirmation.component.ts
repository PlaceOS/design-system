import { DIALOG_DATA, Dialog } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { DialogCloseDirective } from '../controls/dialog';
import { IconComponent } from '../controls/icon.component';

interface Confirmation {
    title: string;
    description: string;
    action: string;
    cancel?: string;
    danger?: boolean;
    items?: readonly { name: string; status: string }[];
}

export function confirmAction(
    dialog: Dialog,
    data: Confirmation,
    trigger?: HTMLElement,
) {
    return dialog.open<boolean, Confirmation>(ConfirmationComponent, {
        data,
        ariaLabel: data.title,
        ariaDescribedBy: 'confirmation-description',
        width: '440px',
        maxWidth: '92vw',
        autoFocus: data.items?.length > 1 ? 'first-heading' : 'first-tabbable',
        restoreFocus: trigger ?? true,
    });
}

@Component({
    selector: 'app-confirmation',
    imports: [DialogCloseDirective, IconComponent],
    styleUrl: './confirmation.component.css',
    templateUrl: './confirmation.component.html',
})
class ConfirmationComponent {
    protected readonly data = inject<Confirmation>(DIALOG_DATA);
}

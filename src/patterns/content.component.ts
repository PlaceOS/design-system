import { Component, computed, signal } from '@angular/core';
import { applyEach, form, FormField, maxLength } from '@angular/forms/signals';
import { FormFieldComponent } from '../controls/form-field.component';
import { TabsComponent } from '../controls/tabs.component';
import { IconComponent } from '../controls/icon.component';

interface Wording {
    title: string;
    message: string;
    action: string;
    secondary: string;
}

interface Example {
    kind: 'confirmation' | 'field' | 'error' | 'empty' | 'success';
    label: string;
    rule: string;
    guidance: string;
    original: Wording;
    revision: Wording;
    result: string;
}

const EXAMPLES: Example[] = [
    {
        kind: 'confirmation',
        label: 'Confirmations',
        rule: 'Name both outcomes',
        guidance:
            'Name the booking and say who will be affected. Each button should make sense on its own.',
        original: {
            title: 'Are you sure?',
            message: 'Do you want to proceed with this action?',
            secondary: 'No',
            action: 'Yes',
        },
        revision: {
            title: 'Cancel booking?',
            message:
                'Banksia will be free today from 2 to 3 pm. All 6 guests will get a cancellation email.',
            secondary: 'Keep booking',
            action: 'Cancel booking',
        },
        result: 'Booking cancelled. All 6 guests were notified.',
    },
    {
        kind: 'field',
        label: 'Labels and hints',
        rule: 'Explain how the value is used',
        guidance:
            'Keep the field label visible. Use the hint to answer a question the person might have before they enter a value.',
        original: {
            title: 'Title',
            message: 'Please enter a title in the field above.',
            action: 'Submit',
            secondary: '',
        },
        revision: {
            title: 'Meeting title',
            message: 'Guests will see this title in their calendar.',
            action: 'Save changes',
            secondary: '',
        },
        result: 'Meeting title saved.',
    },
    {
        kind: 'error',
        label: 'Errors',
        rule: 'Help people recover',
        guidance:
            'Name the task that failed. Give one useful next step. Avoid blame and technical details that do not help the person fix the problem.',
        original: {
            title: '',
            message: 'An unexpected error occurred during the operation.',
            action: 'Try again',
            secondary: '',
        },
        revision: {
            title: '',
            message:
                'Could not load rooms. Check your connection and try again.',
            action: 'Retry',
            secondary: '',
        },
        result: 'Connection restored. 12 rooms loaded.',
    },
    {
        kind: 'empty',
        label: 'Empty states',
        rule: 'Explain why the list is empty',
        guidance:
            'Say when filters hide the results. Give people a way to see the full list. For a new list, offer a first action.',
        original: {
            title: 'No data',
            message: 'There are no items to display.',
            action: 'Reset list',
            secondary: '',
        },
        revision: {
            title: 'No rooms match your filters',
            message: 'Try another floor or clear the filters to see all rooms.',
            action: 'Clear filters',
            secondary: '',
        },
        result: 'Filters cleared. All 12 rooms are visible.',
    },
    {
        kind: 'success',
        label: 'Success messages',
        rule: 'Confirm the change',
        guidance:
            'Name the item that changed. Keep the message short. Offer Undo when the app can reverse the change.',
        original: {
            title: '',
            message: 'Operation completed successfully!',
            action: 'Revert',
            secondary: '',
        },
        revision: {
            title: '',
            message: 'Banksia removed from favourites.',
            action: 'Undo',
            secondary: '',
        },
        result: 'Banksia added back to favourites.',
    },
];

@Component({
    selector: 'app-content',
    imports: [FormField, FormFieldComponent, IconComponent, TabsComponent],
    templateUrl: './content.component.html',
    styleUrl: './content.component.css',
})
export class ContentComponent {
    protected readonly labels = EXAMPLES.map((item) => item.label);
    protected readonly tab = signal(0);
    protected readonly example = computed(() => EXAMPLES[this.tab()]);
    protected readonly original = signal(false);
    protected readonly result = signal('');
    protected readonly sample_title = signal('Design review');
    private readonly drafts = signal(EXAMPLES.map((item) => item.revision));
    protected readonly fields = form(this.drafts, (entries) => {
        applyEach(entries, (entry) => {
            maxLength(entry.title, 80);
            maxLength(entry.message, 240);
            maxLength(entry.action, 44);
            maxLength(entry.secondary, 44);
        });
    });
    protected readonly wording = computed(() => {
        const example = this.example();
        if (this.original()) return example.original;
        const draft = this.drafts()[this.tab()];
        // A blank field uses the sample so that every preview control keeps a name.
        return {
            title: draft.title.trim() || example.revision.title,
            message: draft.message.trim() || example.revision.message,
            action: draft.action.trim() || example.revision.action,
            secondary: draft.secondary.trim() || example.revision.secondary,
        };
    });

    protected showOriginal(value: boolean) {
        this.original.set(value);
        this.result.set('');
    }

    protected reset() {
        this.sample_title.set('Design review');
        this.fields[this.tab()]().reset(this.example().revision);
        this.showOriginal(false);
    }
}

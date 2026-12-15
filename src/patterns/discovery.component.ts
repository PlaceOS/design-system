import { Component, computed, input, output, signal } from '@angular/core';
import {
    AutocompleteComponent,
    AutocompleteTriggerDirective,
} from '../controls/autocomplete.component';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { IconComponent } from '../controls/icon.component';
import {
    CommandPaletteComponent,
    Destination,
    matches,
    ROOM_LINKS,
    SearchItem,
} from './command-palette.component';

@Component({
    selector: 'app-discovery',
    imports: [
        AutocompleteComponent,
        AutocompleteTriggerDirective,
        FormFieldComponent,
        OptionComponent,
        IconComponent,
        CommandPaletteComponent,
    ],
    templateUrl: './discovery.component.html',
    styleUrl: './discovery.component.css',
})
export class DiscoveryComponent {
    public readonly items = input.required<readonly SearchItem[]>();
    public readonly recent = input.required<readonly Destination[]>();
    public readonly choose = output<SearchItem>();
    public readonly clear = output<void>();
    protected readonly query = signal('');
    protected readonly suggestions = computed(() =>
        ROOM_LINKS.filter((item) => matches(item, this.query())).slice(0, 6),
    );
    protected readonly selected = computed(() =>
        ROOM_LINKS.find((item) => item.label === this.query()),
    );
}

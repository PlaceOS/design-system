import { Component, computed, input } from '@angular/core';
import { IconComponent } from '../controls/icon.component';

@Component({
    selector: 'app-avatar',
    imports: [IconComponent],
    host: {
        'aria-hidden': 'true',
        '[attr.data-tone]': 'tone()',
    },
    template: `
        @if (initials()) {
            {{ initials() }}
        } @else {
            <app-icon>person</app-icon>
        }
    `,
    styleUrl: './avatar.component.css',
})
export class AvatarComponent {
    public readonly name = input.required<string>();
    protected readonly initials = computed(() => {
        const parts = this.name().trim().split(/\s+/);
        const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
        return (parts[0].slice(0, 1) + last).toUpperCase();
    });
    protected readonly tone = computed(() => {
        const key = this.name().toLowerCase();
        return key.length < 2 ? 0 : (key.charCodeAt(0) + key.charCodeAt(1)) % 4;
    });
}

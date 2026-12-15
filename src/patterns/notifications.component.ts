import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { createFlexibleConnectedPositionStrategy } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    OnDestroy,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { addDays, isSameDay, subDays, subMinutes } from 'date-fns';
import { formatDateTime } from '../common/dates';
import { IconComponent } from '../controls/icon.component';
import { AvatarComponent } from './avatar.component';

const INITIAL_UNREAD = ['offline', 'review', 'access'];
const TOPICS = ['Bookings', 'Room alerts', 'Access'] as const;
type Topic = (typeof TOPICS)[number];
interface Message {
    id: string;
    topic: Topic;
    sender: string;
    icon?: string;
    subject: string;
    body: string;
    time: Date;
    action?: 'invitation' | 'alert';
}

function sampleMessages(now: Date): Message[] {
    return [
        {
            id: 'planning',
            topic: 'Bookings',
            sender: 'Sam Davis',
            subject: 'Project planning',
            time: subMinutes(now, 5),
            body: 'Join us to review the room layouts for North Tower and agree on the changes for level 3.',
            action: 'invitation',
        },
        {
            id: 'offline',
            topic: 'Room alerts',
            sender: 'Room monitor',
            icon: 'warning',
            subject: 'Paperbark is offline',
            time: subMinutes(now, 23),
            body: 'The room controller in Paperbark on level 2 has stopped responding. Availability may be out of date. Acknowledge this alert to let the team know you have seen it.',
            action: 'alert',
        },
        {
            id: 'review',
            topic: 'Bookings',
            sender: 'Mia Nguyen',
            subject: 'Design review moved',
            time: subMinutes(now, 79),
            body: 'Design review has moved from Acacia to Casuarina on level 2. The meeting time is unchanged.',
        },
        {
            id: 'access',
            topic: 'Access',
            sender: 'Avery Chen',
            subject: 'Your role has changed',
            time: subDays(now, 1),
            body: 'Your North Tower role has changed from Viewer to Operator. You can now control equipment in the meeting rooms.',
        },
        {
            id: 'online',
            topic: 'Room alerts',
            sender: 'Room monitor',
            icon: 'check',
            subject: 'Grevillea is back online',
            time: subMinutes(subDays(now, 1), 45),
            body: 'Grevillea on level 2 is available again. The room controller has reconnected and the booking panel is up to date.',
        },
    ];
}

@Component({
    selector: 'app-notifications',
    imports: [AvatarComponent, IconComponent, NgTemplateOutlet],
    templateUrl: './notifications.component.html',
    styleUrl: './notifications.component.css',
})
export class NotificationsComponent implements OnDestroy {
    private readonly _dialog = inject(Dialog);
    private readonly _injector = inject(Injector);
    private readonly _result = viewChild<ElementRef<HTMLElement>>('result');
    private readonly _heading = viewChild<ElementRef<HTMLElement>>('heading');
    private readonly _list =
        viewChild.required<ElementRef<HTMLElement>>('list');
    private _modal?: DialogRef<unknown>;
    private readonly _now = new Date();
    protected readonly clock = new Intl.DateTimeFormat(
        document.documentElement.lang,
        { timeStyle: 'short' },
    );
    private readonly _date = new Intl.DateTimeFormat(
        document.documentElement.lang,
        { dateStyle: 'medium' },
    );
    protected readonly meeting = this._date.format(addDays(this._now, 1));
    protected readonly topics = TOPICS;
    protected readonly messages = sampleMessages(this._now);
    protected readonly unread = signal(INITIAL_UNREAD);
    protected readonly muted = signal<Topic[]>([]);
    protected readonly selected = signal<Message | undefined>(this.messages[0]);
    protected readonly reading = signal(false);
    protected readonly unread_only = signal(false);
    protected readonly response = signal<'Accepted' | 'Declined' | undefined>(
        undefined,
    );
    protected readonly acknowledged = signal(false);
    protected readonly centre_open = signal(false);
    protected readonly alerts = computed(() =>
        this.messages.filter(
            (message) =>
                this.unread().includes(message.id) &&
                !this.muted().includes(message.topic),
        ),
    );
    protected readonly topics_with_alerts = computed(() =>
        TOPICS.map((topic) => ({
            topic,
            items: this.alerts().filter((message) => message.topic === topic),
        })).filter((group) => group.items.length),
    );
    protected readonly visible = computed(() =>
        this.unread_only()
            ? this.messages.filter((message) =>
                  this.unread().includes(message.id),
              )
            : this.messages,
    );
    protected readonly timestamp = formatDateTime;

    protected day(time: Date) {
        if (isSameDay(time, this._now)) return 'Today';
        if (isSameDay(time, subDays(this._now, 1))) return 'Yesterday';
        return this._date.format(time);
    }

    protected open(template: TemplateRef<unknown>, bell?: HTMLButtonElement) {
        if (this._modal) return;
        this.centre_open.set(!!bell);
        this._modal = this._dialog.open(template, {
            ariaLabel: bell
                ? 'Notification centre'
                : 'Notification preferences',
            maxWidth: '94vw',
            width: bell ? '390px' : '460px',
            ...(bell && {
                backdropClass: 'cdk-overlay-transparent-backdrop',
                positionStrategy: createFlexibleConnectedPositionStrategy(
                    this._injector,
                    bell,
                )
                    .withPositions([
                        {
                            originX: 'end',
                            originY: 'bottom',
                            overlayX: 'end',
                            overlayY: 'top',
                            offsetY: 8,
                        },
                    ])
                    .withViewportMargin(12)
                    .withPush(true),
            }),
        });
        this._modal.closed.subscribe(() => {
            this._modal = undefined;
            this.centre_open.set(false);
        });
    }

    protected close() {
        this._modal?.close();
    }

    protected read(message: Message) {
        this.close();
        this.selected.set(message);
        this.reading.set(true);
        this.markRead(message);
        afterNextRender(() => this._heading()?.nativeElement.focus(), {
            injector: this._injector,
        });
    }

    protected back() {
        this.close();
        this.reading.set(false);
        afterNextRender(() => this._list().nativeElement.focus(), {
            injector: this._injector,
        });
    }

    protected filter(only_unread: boolean) {
        this.unread_only.set(only_unread);
        this.reading.set(false);
        const current = this.selected();
        if (only_unread && current && !this.visible().includes(current))
            this.selected.set(undefined);
    }

    protected respond(
        message: Message,
        value: 'Accepted' | 'Declined' | 'Acknowledged',
    ) {
        if (value === 'Acknowledged') this.acknowledged.set(true);
        else this.response.set(value);
        this.markRead(message);
        afterNextRender(() => this._result()?.nativeElement.focus(), {
            injector: this._injector,
        });
    }

    private markRead(message: Message) {
        this.unread.update((ids) => ids.filter((id) => id !== message.id));
    }

    protected toggleRead(message: Message) {
        if (this.unread().includes(message.id)) this.markRead(message);
        else this.unread.update((ids) => [...ids, message.id]);
    }

    protected toggleTopic(topic: Topic) {
        this.muted.update((items) =>
            items.includes(topic)
                ? items.filter((item) => item !== topic)
                : [...items, topic],
        );
    }

    protected reset() {
        this.unread.set(INITIAL_UNREAD);
        this.muted.set([]);
        this.selected.set(this.messages[0]);
        this.unread_only.set(false);
        this.reading.set(false);
        this.response.set(undefined);
        this.acknowledged.set(false);
    }

    public ngOnDestroy() {
        this.close();
    }
}

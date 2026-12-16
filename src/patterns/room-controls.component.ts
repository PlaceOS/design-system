import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    inject,
    Injector,
    signal,
} from '@angular/core';
import { FormFieldComponent } from '../controls/form-field.component';
import { OptionComponent } from '../controls/option.component';
import { SelectComponent } from '../controls/select.component';
import { SpinnerComponent } from '../controls/spinner.component';
import { IconComponent } from '../controls/icon.component';
import { ROOMS } from './sample-rooms';

type DeviceState = 'ready' | 'pending' | 'failed' | 'offline';

const SCENES = [
    {
        name: 'Meeting',
        icon: 'groups',
        source: 'Wireless',
        volume: 40,
        brightness: 80,
        opening: 75,
    },
    {
        name: 'Presentation',
        icon: 'co_present',
        source: 'HDMI 1',
        volume: 50,
        brightness: 30,
        opening: 0,
    },
    {
        name: 'Video call',
        icon: 'videocam',
        source: 'Room PC',
        volume: 65,
        brightness: 100,
        opening: 40,
    },
];

@Component({
    selector: 'app-room-controls',
    imports: [
        NgTemplateOutlet,
        IconComponent,
        FormFieldComponent,
        OptionComponent,
        SelectComponent,
        SpinnerComponent,
    ],
    templateUrl: './room-controls.component.html',
    styleUrl: './room-controls.component.css',
})
export class RoomControlsComponent {
    private readonly _injector = inject(Injector);

    protected focusDevice(panel: HTMLElement) {
        afterNextRender(
            () => {
                const control =
                    panel.querySelector<HTMLElement>('input:enabled') ??
                    panel.querySelector<HTMLButtonElement>(
                        'button[btn]:enabled',
                    );
                control?.focus();
            },
            { injector: this._injector },
        );
    }

    protected readonly room = ROOMS.find((room) => room.name === 'Banksia')!;
    protected readonly scenes = SCENES;
    protected readonly fail_next = signal(false);
    protected readonly display = this._device('Display', 'tv', {
        on: true,
        source: SCENES[0].source,
    });
    protected readonly audio = this._device('Audio', 'volume_up', {
        muted: false,
        level: SCENES[0].volume,
    });
    protected readonly lights = this._device('Lighting', 'lightbulb', {
        on: true,
        level: SCENES[0].brightness,
    });
    protected readonly blinds = this._device('Blinds', 'blinds', {
        level: SCENES[0].opening,
    });
    protected readonly climate = this._device('Climate', 'thermostat', {
        target: 22,
    });
    protected readonly columns = [
        [this.display, this.audio],
        [this.lights, this.blinds, this.climate],
    ];
    protected readonly status = computed(() => {
        const devices = this.columns.flat();
        if (devices.some((device) => device.state() === 'pending'))
            return { label: 'Updating', tone: 'pending' };
        const failed = devices.filter((device) => device.state() === 'failed');
        if (failed.length)
            return { label: failed.length + ' failed', tone: 'failed' };
        if (this.blinds.state() === 'offline')
            return { label: '1 offline', tone: 'offline' };
        return { label: devices.length + ' online', tone: 'ready' };
    });
    protected readonly active_scene = computed(() => {
        const display = this.display.value();
        const audio = this.audio.value();
        const lights = this.lights.value();
        if (
            !display.on ||
            !lights.on ||
            audio.muted ||
            this.blinds.state() === 'offline'
        )
            return;
        return SCENES.find(
            (scene) =>
                scene.source === display.source &&
                scene.volume === audio.level &&
                scene.brightness === lights.level &&
                scene.opening === this.blinds.value().level,
        );
    });

    protected applyScene(scene: (typeof SCENES)[number]) {
        this.display.change({ on: true, source: scene.source });
        this.audio.change({ muted: false, level: scene.volume });
        this.lights.change({ on: true, level: scene.brightness });
        this.blinds.change({ level: scene.opening });
    }

    protected reset() {
        this.fail_next.set(false);
        for (const device of this.columns.flat()) device.reset();
    }

    // Each device has one outstanding request. A drag or repeated taps replace
    // its target without losing the last value confirmed by that device.
    private _device<const Name extends string, T extends object>(
        name: Name,
        icon: string,
        initial: T,
    ) {
        const value = signal(initial);
        const state = signal<DeviceState>('ready');
        let confirmed = initial;
        let target = initial;
        let timer: ReturnType<typeof setTimeout>;
        let fail = false;
        inject(DestroyRef).onDestroy(() => clearTimeout(timer));

        function setOffline(disconnected: boolean) {
            clearTimeout(timer);
            state.set(disconnected ? 'offline' : 'ready');
            value.set(confirmed);
        }

        function matches(patch: Partial<T>, settings: T) {
            const keys = Object.keys(patch) as (keyof T)[];
            return keys.every((key) => patch[key] === settings[key]);
        }

        const change = (patch: Partial<T>) => {
            if (state() === 'offline' || matches(patch, value())) return;
            clearTimeout(timer);
            target = { ...value(), ...patch };
            if (matches(target, confirmed)) {
                setOffline(false);
                return;
            }
            if (state() !== 'pending' || this.fail_next()) {
                fail = this.fail_next();
                this.fail_next.set(false);
            }
            value.set(target);
            state.set('pending');
            timer = setTimeout(() => {
                state.set(fail ? 'failed' : 'ready');
                if (fail) {
                    value.set(confirmed);
                } else {
                    confirmed = target;
                }
            }, 850);
        };
        return {
            name,
            icon,
            value,
            state,
            change,
            setOffline,
            retry: () => change(target),
            reset: () => {
                confirmed = initial;
                setOffline(false);
            },
        };
    }
}

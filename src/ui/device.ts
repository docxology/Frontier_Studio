// Which device the player is using, and what to call its buttons: the first minute's hints and the interaction prompt
// speak in the terms of the keyboard, a gamepad or a touch screen, whichever was used last, in the exported player and in the Playtest. Pure: the page says what it
// saw and the tables of the input layer say what the buttons are called, so a hint can never name a key that does
// nothing.

import { keyLabel, schemeOf, type Bindings } from '../input/bindings.ts';
import { PAD, PAD_NAMES, padViewChoice } from '../input/gamepad.ts';
import { PAD_UI } from '../input/interface.ts';
import { TOUCH_UI_BUTTONS } from '../input/touch.ts';
import type { ViewMode } from '../sim/state.ts';
import { MENU_OPEN_KEYS } from './menu.ts';
import type { HintDevice, HintWords } from './notices.ts';

export interface DeviceTracker {
  /** The device seen last; the keyboard until another is seen (a touch screen from the start when the pointer is coarse). */
  readonly device: HintDevice;
  see(device: HintDevice): void;
}

export const createDeviceTracker = (first: HintDevice = 'keys'): DeviceTracker => {
  let device = first;
  return { get device() { return device; }, see(next) { device = next; } };
};

const touchLabel = (action: 'accept' | 'menu'): string => TOUCH_UI_BUTTONS.find(b => b.action === action)!.label;

/** What the interact key (or button) is called, for the prompt: a key's own letter, the pad's A, the touch screen's OK. */
export function interactLabel(device: HintDevice, bindings: Bindings, view: ViewMode): string {
  if (device === 'pad') return PAD_NAMES[PAD_UI.accept]!;
  if (device === 'touch') return touchLabel('accept');
  return keyLabel(bindings[schemeOf(view)].interact?.[0] ?? 'KeyF');
}

/** The names a hint uses for `device` in `view`: the keys that walk (the first key of each direction), the view button, the interact button and the menu button. `switchView` is what the page calls the touch screen's Switch view button. */
export function hintWords(device: HintDevice, bindings: Bindings, view: ViewMode, switchView: string): HintWords {
  const scheme = schemeOf(view);
  const first = (id: string): string => keyLabel(bindings[scheme][id]?.[0] ?? '');
  return {
    walk: (scheme === 'topdown' ? ['up', 'left', 'down', 'right'] : ['forward', 'strafeLeft', 'back', 'strafeRight']).map(first).join(' '),
    view: device === 'pad' ? PAD_NAMES[PAD.toggle]! : device === 'touch' ? switchView : 'V',
    interact: interactLabel(device, bindings, view),
    choose: Object.keys(padViewChoice()).map(i => PAD_NAMES[Number(i)]!).join(', '),
    menu: device === 'pad' ? PAD_NAMES[PAD_UI.menu]! : device === 'touch' ? touchLabel('menu') : MENU_OPEN_KEYS.map(keyLabel).join(' / '),
  };
}

// Which device the player is using, and what to call its buttons: the first minute's hints and the interaction prompt
// speak in the terms of the keyboard, a gamepad or a touch screen, whichever was used last, in the exported player and in the Playtest. Pure: the page says what it
// saw and the tables of the input layer say what the buttons are called, so a hint can never name a key that does
// nothing.

import { keyLabel, schemeOf,               } from '../input/bindings.js';
import { PAD, PAD_NAMES, padViewChoice } from '../input/gamepad.js';
import { PAD_UI } from '../input/interface.js';
import { TOUCH_UI_BUTTONS } from '../input/touch.js';
                                                
import { MENU_OPEN_KEYS } from './menu.js';
                                                          

                                
                                                                                                                             
                              
                                
 

export const createDeviceTracker = (first             = 'keys')                => {
  let device = first;
  return { get device() { return device; }, see(next) { device = next; } };
};

const touchLabel = (action                   )         => TOUCH_UI_BUTTONS.find(b => b.action === action) .label;

/** What the interact key (or button) is called, for the prompt: a key's own letter, the pad's A, the touch screen's OK. */
export function interactLabel(device            , bindings          , view          )         {
  if (device === 'pad') return PAD_NAMES[PAD_UI.accept] ;
  if (device === 'touch') return touchLabel('accept');
  return keyLabel(bindings[schemeOf(view)].interact?.[0] ?? 'KeyF');
}

/** The names a hint uses for `device` in `view`: the keys that walk (the first key of each direction), the view button, the interact button and the menu button. `switchView` is what the page calls the touch screen's Switch view button. */
export function hintWords(device            , bindings          , view          , switchView        )            {
  const scheme = schemeOf(view);
  const first = (id        )         => keyLabel(bindings[scheme][id]?.[0] ?? '');
  return {
    walk: (scheme === 'topdown' ? ['up', 'left', 'down', 'right'] : ['forward', 'strafeLeft', 'back', 'strafeRight']).map(first).join(' '),
    view: device === 'pad' ? PAD_NAMES[PAD.toggle]  : device === 'touch' ? switchView : 'V',
    interact: interactLabel(device, bindings, view),
    choose: Object.keys(padViewChoice()).map(i => PAD_NAMES[Number(i)] ).join(', '),
    menu: device === 'pad' ? PAD_NAMES[PAD_UI.menu]  : device === 'touch' ? touchLabel('menu') : MENU_OPEN_KEYS.map(keyLabel).join(' / '),
  };
}

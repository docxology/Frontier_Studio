// Key bindings as data, and the pure lookup from held keys to axes.

import { walksOnGround,               } from '../sim/state.js';

/**
 * The two ways of steering. Top-down is steered by tile steps (`topdown`); chase and first person share one
 * scheme, turn and walk (`firstperson`), so there is one set of keys for both and settings saved before the
 * chase view hold all of them.
 */
                                                      

/** The scheme that steers a view. */
export const schemeOf = (view          )                => (walksOnGround(view) ? 'firstperson' : 'topdown');

/** What a held key can ask for. Each scheme uses the actions listed for it in ACTIONS. */
                                                                                                                                                                            

                             
                        
                         
 

/** The actions each control scheme offers, in the order a panel should list them. */
export const ACTIONS                                                         = {
  topdown: [
    { id: 'up', label: 'Walk north' },
    { id: 'down', label: 'Walk south' },
    { id: 'left', label: 'Walk west' },
    { id: 'right', label: 'Walk east' },
    { id: 'interact', label: 'Interact' },
  ],
  firstperson: [
    { id: 'forward', label: 'Walk forward' },
    { id: 'back', label: 'Walk back' },
    { id: 'strafeLeft', label: 'Strafe left' },
    { id: 'strafeRight', label: 'Strafe right' },
    { id: 'turnLeft', label: 'Turn left' },
    { id: 'turnRight', label: 'Turn right' },
    { id: 'lookUp', label: 'Look up' },
    { id: 'lookDown', label: 'Look down' },
    { id: 'interact', label: 'Interact' },
  ],
};

/** The control schemes, in the order a panel lists them. */
export const VIEW_IDS                           = ['topdown', 'firstperson'];

/** Actions added after bindings were first saved: a saved table without them takes their usual keys and says nothing. */
const ACTIONS_ADDED_LATER                      = ['lookUp', 'lookDown'];

/** Key codes (KeyboardEvent.code) for each action of each control scheme. */
                                                                                                    

/** Keys that cannot be bound: V steps through the views, 1 to 3 choose one, Escape leaves the remapping panel. */
export const RESERVED_KEYS                    = ['KeyV', 'Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3', 'Escape'];

export const DEFAULT_BINDINGS           = {
  topdown: {
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    up: ['KeyW', 'ArrowUp'],
    down: ['KeyS', 'ArrowDown'],
    interact: ['KeyF'],
  },
  firstperson: {
    strafeLeft: ['KeyA'],
    strafeRight: ['KeyD'],
    forward: ['KeyW', 'ArrowUp'],
    back: ['KeyS', 'ArrowDown'],
    turnLeft: ['ArrowLeft', 'KeyQ'],
    turnRight: ['ArrowRight', 'KeyE'],
    lookUp: ['KeyR', 'PageUp'],
    lookDown: ['KeyC', 'PageDown'],
    interact: ['KeyF'],
  },
};

                       
                         
                         
                        
 

/** The axes a set of held key codes asks for in a view. Pure: the same inputs give the same axes. */
export function axesFor(held                     , view          , bindings           = DEFAULT_BINDINGS)       {
  const scheme = schemeOf(view);
  const table = bindings[scheme];
  const on = (action        ) => (table[action] ?? []).some((k) => held.has(k));
  const axis = (neg        , pos        ) => (on(pos) ? 1 : 0) - (on(neg) ? 1 : 0);
  return scheme === 'topdown'
    ? { axisX: axis('left', 'right'), axisY: axis('up', 'down'), turn: 0 }
    : { axisX: axis('strafeLeft', 'strafeRight'), axisY: axis('forward', 'back'), turn: axis('turnLeft', 'turnRight') };
}

/** Which way the held keys tilt the view: 1 for looking up, -1 for looking down, 0 for neither or both. From above (the tile steering) neither key means anything. */
export function pitchFor(held                     , view          , bindings           = DEFAULT_BINDINGS)             {
  const scheme = schemeOf(view);
  if (scheme !== 'firstperson') return 0;
  const on = (action        ) => (bindings[scheme][action] ?? []).some((k) => held.has(k));
  return ((on('lookUp') ? 1 : 0) - (on('lookDown') ? 1 : 0))              ;
}

/** True when one of the keys bound to interact is among `keys`. */
export const interactIn = (keys                     , view          , bindings           = DEFAULT_BINDINGS)          => (bindings[schemeOf(view)].interact ?? []).some((k) => keys.has(k));

/** Readable name for a key code, for the panel. */
export function keyLabel(code        )         {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code.replace(/([a-z])([A-Z])/g, '$1 $2');
}

                               
                              
                                                                               
                               
 

/**
 * Bind one key to an action, replacing that action's keys. A key already used by another action
 * of the same view is taken from it, unless that would leave the other action with no key, in
 * which case the change is refused and the bindings come back unchanged.
 */
export function rebind(bindings          , view               , action          , code        )               {
  const info = ACTIONS[view].find((a) => a.id === action);
  if (!info) return { bindings, note: `'${action}' is not an action of the ${view} view.` };
  if (RESERVED_KEYS.includes(code)) return { bindings, note: `${keyLabel(code)} is reserved and cannot be bound.` };
  const next                                    = { ...bindings[view] };
  let note                = null;
  for (const other of ACTIONS[view]) {
    if (other.id === action || !(next[other.id] ?? []).includes(code)) continue;
    const rest = (next[other.id] ?? []).filter((k) => k !== code);
    if (rest.length === 0) return { bindings, note: `${keyLabel(code)} is the only key for '${other.label}'; bind that action elsewhere first.` };
    next[other.id] = rest;
    note = `${keyLabel(code)} was taken from '${other.label}'.`;
  }
  next[action] = [code];
  return { bindings: { ...bindings, [view]: next }, note };
}

                                 
                              
                                                                                          
                                    
 

/** Validate stored bindings. Anything missing or malformed falls back to the default for that action, and says so. */
export function parseBindings(raw         )                 {
  const notes           = [];
  if (raw === undefined || raw === null) return { bindings: DEFAULT_BINDINGS, notes };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { bindings: DEFAULT_BINDINGS, notes: ['Saved key bindings were not an object; using the default keys.'] };
  const out                                                    = {};
  for (const view of VIEW_IDS) {
    const stored = (raw                           )[view];
    const table                                    = {};
    const seen = new Map                ();
    for (const { id, label } of ACTIONS[view]) {
      const keys = stored && typeof stored === 'object' ? (stored                           )[id] : undefined;
      if (keys === undefined && stored && typeof stored === 'object' && ACTIONS_ADDED_LATER.includes(id)) { // saved before this action existed: its usual keys that nothing in the saved table uses, with no note
        const taken = new Set(Object.values(stored                           ).flatMap((v) => (Array.isArray(v) ? v : [])));
        table[id] = (DEFAULT_BINDINGS[view][id] ?? []).filter((k) => !taken.has(k) && !seen.has(k));
        for (const k of table[id] ?? []) seen.set(k, id);
        continue;
      }
      const valid = Array.isArray(keys) && keys.length > 0 && keys.every((k) => typeof k === 'string' && k !== '' && !RESERVED_KEYS.includes(k));
      const clash = valid ? (keys            ).find((k) => seen.has(k)) : undefined;
      if (valid && clash === undefined) {
        table[id] = keys            ;
      } else {
        notes.push(
          clash === undefined
            ? `Saved keys for '${label}' (${view}) were missing or invalid; using the default.`
            : `Saved key ${keyLabel(clash)} was bound twice in the ${view} view; using the default for '${label}'.`,
        );
        table[id] = DEFAULT_BINDINGS[view][id] ?? [];
      }
      for (const k of table[id] ?? []) seen.set(k, id);
    }
    out[view] = table;
  }
  return { bindings: out            , notes };
}

// Interface actions: what the player asks of a menu, a battle or a dialogue box, whichever device they
// use. Seven of them (up, down, left, right, accept, back, menu), as plain levels (`UiHeld`) that every
// device can make: the keyboard from held key codes, a gamepad from its buttons and stick, touch from
// its on-screen buttons and its directional pad. The consumers (the pause menu, the battle screen, the
// dialogue box) already turn a held level into a press themselves, so the devices other than the
// keyboard hand them pulses: one step of `true` per press, repeated for the four directions while held.
// Pure and headless; the page's own code only reads the devices and routes the result (`routeUi`).

export type UiAction = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back' | 'menu';
export const UI_ACTIONS: readonly UiAction[] = ['up', 'down', 'left', 'right', 'accept', 'back', 'menu'];
export type UiHeld = Readonly<Record<UiAction, boolean>>;
export const NO_UI: UiHeld = { up: false, down: false, left: false, right: false, accept: false, back: false, menu: false };

const DIRECTIONS: readonly UiAction[] = ['up', 'down', 'left', 'right'];

/** True when any action is down. */
export const anyUi = (held: UiHeld): boolean => UI_ACTIONS.some(a => held[a]);

/** The actions down in any of `sources`. */
export function mergeUi(...sources: readonly UiHeld[]): UiHeld {
  const out: Record<UiAction, boolean> = { ...NO_UI };
  for (const s of sources) for (const a of UI_ACTIONS) if (s[a]) out[a] = true;
  return out;
}

// ---- Keyboard ----------------------------------------------------------------------

/** What each key code asks for while an interface is open. Tab and P open the pause menu and, once it is open, close a screen of it. */
export const UI_KEYS: Readonly<Record<string, readonly UiAction[]>> = {
  ArrowUp: ['up'], KeyW: ['up'],
  ArrowDown: ['down'], KeyS: ['down'],
  ArrowLeft: ['left'], KeyA: ['left'],
  ArrowRight: ['right'], KeyD: ['right'],
  Enter: ['accept'], Space: ['accept'], KeyE: ['accept'],
  Escape: ['back'], Backspace: ['back'], Tab: ['back', 'menu'], KeyP: ['back', 'menu'],
};

/** The interface actions a set of held key codes asks for. */
export function uiFromKeys(codes: Iterable<string>): UiHeld {
  const out: Record<UiAction, boolean> = { ...NO_UI };
  for (const code of codes) for (const a of UI_KEYS[code] ?? []) out[a] = true;
  return out;
}

// ---- Edges and repeats -------------------------------------------------------------

/** Seconds a direction is held before it starts to repeat, and between repeats after that. The same numbers as the menu's own (src/ui/menu.ts). */
export const UI_REPEAT_DELAY = 0.4;
export const UI_REPEAT_INTERVAL = 0.1;

export interface PulseResult {
  /** Seconds held after this step, or -1 when up. */
  readonly heldFor: number;
  /** True for the one step in which a press (or, for a direction, a repeat) happens. */
  readonly pulse: boolean;
}

/**
 * One button for one step. A press (the step it goes down) pulses once. A button that `repeats` pulses again
 * once it has been down for UI_REPEAT_DELAY seconds and then every UI_REPEAT_INTERVAL seconds, however the steps fall.
 * `heldFor` is the value this function returned last step (-1 at the start).
 */
export function pulseStep(heldFor: number, down: boolean, dt: number, repeats: boolean): PulseResult {
  if (!down) return { heldFor: -1, pulse: false };
  if (heldFor < 0) return { heldFor: 0, pulse: true };
  const now = heldFor + dt;
  const repeatsDone = (t: number): number => (t < UI_REPEAT_DELAY ? -1 : Math.floor((t - UI_REPEAT_DELAY) / UI_REPEAT_INTERVAL));
  return { heldFor: now, pulse: repeats && repeatsDone(now) > repeatsDone(heldFor) };
}

export interface UiPulses {
  /** The pulses for one step given the levels now down. */
  step(level: UiHeld, dt: number): UiHeld;
  /** Forget what was held (a device went away). */
  reset(): void;
}

/** Edge detection and repeat for all seven actions, remembering how long each has been down. */
export function createUiPulses(): UiPulses {
  const heldFor: Record<UiAction, number> = { up: -1, down: -1, left: -1, right: -1, accept: -1, back: -1, menu: -1 };
  return {
    step(level, dt) {
      const out: Record<UiAction, boolean> = { ...NO_UI };
      for (const a of UI_ACTIONS) {
        const r = pulseStep(heldFor[a], level[a], dt, DIRECTIONS.includes(a));
        heldFor[a] = r.heldFor;
        out[a] = r.pulse;
      }
      return out;
    },
    reset() {
      for (const a of UI_ACTIONS) heldFor[a] = -1;
    },
  };
}

// ---- Stick to directions -----------------------------------------------------------

/** A stick (or touch pad) must pass this far to start a direction, and fall below the lower one to end it, so a thumb on the edge does not flicker. */
export const STICK_ON = 0.6;
export const STICK_OFF = 0.4;

export type Directions = Readonly<Record<'up' | 'down' | 'left' | 'right', boolean>>;
export const NO_DIRECTIONS: Directions = { up: false, down: false, left: false, right: false };

/** The one direction a stick asks for, if any: the axis it leans on most, past STICK_ON, or past STICK_OFF when `prev` already had that direction. Screen axes: y grows downward. */
export function stickDirections(x: number, y: number, prev: Directions = NO_DIRECTIONS): Directions {
  const ax = Number.isFinite(x) ? x : 0;
  const ay = Number.isFinite(y) ? y : 0;
  const horizontal = Math.abs(ax) >= Math.abs(ay);
  const value = horizontal ? Math.abs(ax) : Math.abs(ay);
  const dir: keyof Directions = horizontal ? (ax < 0 ? 'left' : 'right') : ay < 0 ? 'up' : 'down';
  if (value < (prev[dir] ? STICK_OFF : STICK_ON)) return NO_DIRECTIONS;
  return { ...NO_DIRECTIONS, [dir]: true };
}

// ---- Gamepad -----------------------------------------------------------------------

/** Standard-mapping buttons for the interface: A accepts, B goes back, Start opens the menu, the d-pad moves. */
export const PAD_UI = { accept: 0, back: 1, menu: 9, up: 12, down: 13, left: 14, right: 15 } as const;

/** The levels a pad shows: the d-pad and the left stick as directions, A, B and Start as the three buttons. */
export function padLevels(pad: { readonly axes: readonly number[]; readonly buttons: readonly { readonly pressed: boolean }[] }, prev: Directions = NO_DIRECTIONS): UiHeld {
  const btn = (i: number): boolean => pad.buttons[i]?.pressed === true;
  const stick = stickDirections(pad.axes[0] ?? 0, pad.axes[1] ?? 0, prev);
  return {
    up: btn(PAD_UI.up) || stick.up,
    down: btn(PAD_UI.down) || stick.down,
    left: btn(PAD_UI.left) || stick.left,
    right: btn(PAD_UI.right) || stick.right,
    accept: btn(PAD_UI.accept),
    back: btn(PAD_UI.back),
    menu: btn(PAD_UI.menu),
  };
}

// ---- Routing -----------------------------------------------------------------------

/** What is on screen that takes the interface actions, in the order they take them. */
export interface UiContext {
  /** A battle is on: its screen takes everything. */
  readonly battle: boolean;
  /** The pause menu is open. */
  readonly menu: boolean;
  /** A dialogue box is open. */
  readonly dialogue: boolean;
}

/** The buttons of a menu (src/ui/menu.ts), by their names there. */
export interface MenuLevels {
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly confirm: boolean;
  readonly cancel: boolean;
}

export const NO_MENU_LEVELS: MenuLevels = { up: false, down: false, left: false, right: false, confirm: false, cancel: false };

export interface UiRoute {
  /** Buttons for the battle screen's session. */
  readonly battle: MenuLevels;
  /** Buttons for the pause menu, when it is open. */
  readonly menu: MenuLevels;
  /** Open the pause menu now. */
  readonly openMenu: boolean;
  /** Advance the dialogue box. */
  readonly advance: boolean;
  /** Interact with what is faced in the world. */
  readonly interact: boolean;
}

const levelsOf = (ui: UiHeld): MenuLevels => ({ up: ui.up, down: ui.down, left: ui.left, right: ui.right, confirm: ui.accept, cancel: ui.back || ui.menu });

/**
 * Send the pulses of one step to the one place that takes them. A battle takes everything. Otherwise an open
 * pause menu does, then an open dialogue box (accept only); with nothing open, accept interacts and `menu`
 * opens the pause menu. A step that opens the pause menu does not also close it.
 */
export function routeUi(ui: UiHeld, context: UiContext): UiRoute {
  const none: UiRoute = { battle: NO_MENU_LEVELS, menu: NO_MENU_LEVELS, openMenu: false, advance: false, interact: false };
  if (!anyUi(ui)) return none;
  if (context.battle) return { ...none, battle: levelsOf(ui) };
  if (context.menu) return { ...none, menu: levelsOf(ui) };
  if (context.dialogue) return { ...none, advance: ui.accept };
  return { ...none, openMenu: ui.menu, interact: ui.accept };
}

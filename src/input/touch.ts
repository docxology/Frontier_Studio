// Touch controls. The pure core (touchIntent, createTouchState) takes plain numbers and
// runs in Node; createTouchControls is the thin wrapper that listens to pointer events of
// type 'touch' and draws plain DOM elements over the canvas, never into the game frame.
//
// From above: the left half is a floating directional pad centred where the thumb landed.
// On the ground (chase and first person alike): the left half is the move stick (forward/back, strafe), the right half is
// look (drag to turn), and pushing the stick to its edge sprints. A button steps through the views: top-down, chase, first person, top-down.
// Three more buttons, OK, Back and Menu, make the interface actions (src/input/interface.ts) that drive
// battles, dialogue and the pause menu; the same stick gives the four directions there.

import { IDLE, walksOnGround, type Intent, type ViewMode } from '../sim/state.ts';
import { MAX_LOOK, applyStickDeadZone } from './merge.ts';
import { NO_DIRECTIONS, NO_UI, UI_ACTIONS, createUiPulses, stickDirections, type UiAction, type UiHeld } from './interface.ts';

/** The on-screen buttons that make interface actions, with their labels. */
export const TOUCH_UI_BUTTONS: readonly { readonly action: UiAction; readonly label: string }[] = [
  { action: 'accept', label: 'OK' },
  { action: 'back', label: 'Back' },
  { action: 'menu', label: 'Menu' },
];

export type TouchZone = 'move' | 'look';

/** One finger on the screen. Positions are in pixels of the touch surface. */
export interface TouchPoint {
  readonly id: number;
  /** The half of the surface where the finger landed; it keeps this zone until it lifts. */
  readonly zone: TouchZone;
  readonly startX: number;
  readonly startY: number;
  x: number;
  y: number;
  /** Where the finger was when the look turn was last read. */
  prevX: number;
}

export interface TouchOptions {
  /** Pixels of drag that mean full deflection of the move stick. */
  readonly radius: number;
  /** Fraction of full deflection ignored around the stick's centre. */
  readonly deadZone: number;
  /** Radians of turn per pixel of look drag. */
  readonly lookSensitivity: number;
  /** Raw deflection, as a fraction of the radius, at which the stick counts as pushed to its edge. */
  readonly sprintAt: number;
}

export const TOUCH_DEFAULTS: TouchOptions = { radius: 56, deadZone: 0.2, lookSensitivity: 0.006, sprintAt: 0.95 };

/** Which zone a touch beginning at x belongs to: the left half moves, the right half looks. */
export function zoneAt(x: number, width: number): TouchZone {
  return x < width / 2 ? 'move' : 'look';
}

/** The intent for the fingers now down. The one-shot view switch is added by the caller. */
export function touchIntent(touches: readonly TouchPoint[], view: ViewMode, options: TouchOptions = TOUCH_DEFAULTS): Intent {
  const mover = touches.find(t => t.zone === 'move');
  let axisX = 0;
  let axisY = 0;
  let sprint = false;
  if (mover) {
    const rawX = (mover.x - mover.startX) / options.radius;
    const rawY = (mover.y - mover.startY) / options.radius;
    const m = Math.hypot(rawX, rawY);
    // Clamp to the unit disc first, so a long drag never exceeds full deflection.
    const k = m > 1 ? 1 / m : 1;
    [axisX, axisY] = applyStickDeadZone(rawX * k, rawY * k, options.deadZone);
    sprint = walksOnGround(view) && Math.min(m, 1) >= options.sprintAt;
  }
  let look = 0;
  if (walksOnGround(view)) {
    for (const t of touches) if (t.zone === 'look') look += (t.x - t.prevX) * options.lookSensitivity;
    look = Math.max(-MAX_LOOK, Math.min(MAX_LOOK, look));
  }
  return { ...IDLE, axisX: axisX + 0, axisY: axisY + 0, look, sprint };
}

export interface TouchState {
  /** A finger landed at (x, y) on a surface `width` pixels wide. */
  down(id: number, x: number, y: number, width: number): void;
  move(id: number, x: number, y: number): void;
  up(id: number): void;
  /** The view button was tapped; the next read carries one toggleView. */
  tapToggle(): void;
  /** An interface button went down or up (a tap shorter than one read still counts once). */
  pressUi(action: UiAction): void;
  releaseUi(action: UiAction): void;
  /** The interface actions for one step of `dt` seconds, as pulses: the buttons, and the move stick as the four directions. */
  readUi(dt: number): UiHeld;
  /** The intent for this step. Consumes the look drag and the pending toggle. */
  read(view: ViewMode): Intent;
  /** Fingers currently down, for drawing. */
  readonly touches: readonly TouchPoint[];
}

export function createTouchState(options: TouchOptions = TOUCH_DEFAULTS): TouchState {
  const touches = new Map<number, TouchPoint>();
  let toggle = false;
  const down = new Set<UiAction>();
  const tapped = new Set<UiAction>();
  const pulses = createUiPulses();
  let leaning = NO_DIRECTIONS;
  return {
    get touches() { return [...touches.values()]; },
    down(id, x, y, width) {
      const zone = zoneAt(x, width);
      // One finger per zone; a second finger in a zone that is already held is ignored.
      for (const t of touches.values()) if (t.zone === zone) return;
      touches.set(id, { id, zone, startX: x, startY: y, x, y, prevX: x });
    },
    move(id, x, y) {
      const t = touches.get(id);
      if (t) { t.x = x; t.y = y; }
    },
    up(id) { touches.delete(id); },
    tapToggle() { toggle = true; },
    pressUi(action) { down.add(action); tapped.add(action); },
    releaseUi(action) { down.delete(action); },
    readUi(dt) {
      const stick = touchIntent([...touches.values()], 'topdown', options);
      leaning = stickDirections(stick.axisX, stick.axisY, leaning);
      const level: Record<UiAction, boolean> = { ...NO_UI, ...leaning };
      for (const a of UI_ACTIONS) if (down.has(a) || tapped.has(a)) level[a] = true;
      tapped.clear();
      return pulses.step(level, dt);
    },
    read(view) {
      const intent = touchIntent([...touches.values()], view, options);
      for (const t of touches.values()) t.prevX = t.x;
      const out = toggle ? { ...intent, toggleView: true } : intent;
      toggle = false;
      return out;
    },
  };
}

export interface TouchControls {
  read(view: ViewMode): Intent;
  /** The interface actions for one step; see `TouchState.readUi`. */
  readUi(dt: number): UiHeld;
  /** Show the controls now, for a page that knows it runs on a touch screen; otherwise they appear with the first touch. */
  show(): void;
  dispose(): void;
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  return e;
}

/**
 * Listen for touch pointers on `surface` and draw the controls inside `mount` (which should
 * be positioned). The controls stay hidden until a touch has been seen, so desktop users
 * never meet them.
 */
export function createTouchControls(surface: HTMLElement, mount: HTMLElement, options: TouchOptions = TOUCH_DEFAULTS): TouchControls {
  const state = createTouchState(options);
  const overlay = node('div', 'touch-controls');
  overlay.hidden = true;
  const ring = node('div', 'touch-ring');
  const knob = node('div', 'touch-knob');
  ring.hidden = true;
  knob.hidden = true;
  const button = node('button', 'touch-switch');
  button.type = 'button';
  button.textContent = 'Switch view';
  overlay.append(ring, knob, button);
  // The interface buttons are styled here, so the page's stylesheet needs no change.
  const uiButtons = TOUCH_UI_BUTTONS.map(({ action, label }, i) => {
    const b = node('button', `touch-ui touch-${action}`);
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = `position:absolute;right:24px;bottom:${96 + i * 72}px;min-width:56px;min-height:56px;padding:8px 14px;border-radius:28px;pointer-events:auto;touch-action:none;`;
    overlay.append(b);
    return { action, b };
  });
  mount.append(overlay);

  const local = (e: PointerEvent) => {
    const r = surface.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, width: r.width };
  };
  const place = (e: HTMLElement, x: number, y: number, size: number) => {
    const o = overlay.getBoundingClientRect();
    const s = surface.getBoundingClientRect();
    e.style.left = `${s.left - o.left + x - size / 2}px`;
    e.style.top = `${s.top - o.top + y - size / 2}px`;
    e.style.width = e.style.height = `${size}px`;
  };
  const redraw = () => {
    const mover = state.touches.find(t => t.zone === 'move');
    ring.hidden = knob.hidden = !mover;
    if (!mover) return;
    const dx = mover.x - mover.startX;
    const dy = mover.y - mover.startY;
    const m = Math.hypot(dx, dy);
    const k = m > options.radius ? options.radius / m : 1;
    place(ring, mover.startX, mover.startY, options.radius * 2);
    place(knob, mover.startX + dx * k, mover.startY + dy * k, options.radius * 0.8);
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    overlay.hidden = false;
    const p = local(e);
    state.down(e.pointerId, p.x, p.y, p.width);
    redraw();
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    const p = local(e);
    state.move(e.pointerId, p.x, p.y);
    redraw();
  };
  const onEnd = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    state.up(e.pointerId);
    redraw();
  };
  const onButton = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    state.tapToggle();
  };
  const uiDown = (action: UiAction) => (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    state.pressUi(action);
  };
  const uiUp = (action: UiAction) => (e: PointerEvent) => {
    if (e.pointerType === 'touch') state.releaseUi(action);
  };
  const uiHandlers = uiButtons.map(({ action, b }) => ({ b, down: uiDown(action), up: uiUp(action) }));
  for (const h of uiHandlers) {
    h.b.addEventListener('pointerdown', h.down);
    h.b.addEventListener('pointerup', h.up);
    h.b.addEventListener('pointercancel', h.up);
  }
  surface.addEventListener('pointerdown', onDown);
  surface.addEventListener('pointermove', onMove);
  surface.addEventListener('pointerup', onEnd);
  surface.addEventListener('pointercancel', onEnd);
  button.addEventListener('pointerdown', onButton);
  return {
    read: view => state.read(view),
    readUi: dt => state.readUi(dt),
    show() { overlay.hidden = false; },
    dispose() {
      surface.removeEventListener('pointerdown', onDown);
      surface.removeEventListener('pointermove', onMove);
      surface.removeEventListener('pointerup', onEnd);
      surface.removeEventListener('pointercancel', onEnd);
      button.removeEventListener('pointerdown', onButton);
      for (const h of uiHandlers) {
        h.b.removeEventListener('pointerdown', h.down);
        h.b.removeEventListener('pointerup', h.up);
        h.b.removeEventListener('pointercancel', h.up);
      }
      overlay.remove();
    },
  };
}

// What the exported player's page decides, with no browser in it: when the game runs, how big the canvas is
// drawn, and which pointers ask for the mouse look. main.ts reads the page and calls these; the tests call them
// with plain numbers, so playing from a phone is checked without one.

import { MENU_OPEN_KEYS } from '../ui/menu.ts';

/** `ready`: the page is up and waiting for a first tap or key. `running`: the loop steps the game. `paused`: the loop draws and waits. */
export type Phase = 'ready' | 'running' | 'paused';

export interface Gate {
  readonly phase: Phase;
  readonly running: boolean;
  /** Begin from `ready`. True when the phase changed. */
  start(): boolean;
  /** Freeze a running game: the page was hidden. True when the phase changed. */
  pause(): boolean;
  /** Leave a pause. True when the phase changed. */
  resume(): boolean;
  /** What the pause key does: pause a running game, resume a paused one, and nothing before the game has started. */
  toggle(): boolean;
}

export function createGate(): Gate {
  let phase: Phase = 'ready';
  const to = (from: Phase, next: Phase): boolean => {
    if (phase !== from) return false;
    phase = next;
    return true;
  };
  return {
    get phase() { return phase; },
    get running() { return phase === 'running'; },
    start: () => to('ready', 'running'),
    pause: () => to('running', 'paused'),
    resume: () => to('paused', 'running'),
    toggle: () => to('running', 'paused') || to('paused', 'running'),
  };
}

/** True for the keys that open the pause menu. */
export const isPauseKey = (code: string): boolean => MENU_OPEN_KEYS.includes(code);

/** True for a key that should begin the game from `ready`: any key but a modifier. */
export const isStartKey = (code: string): boolean => !/^(Shift|Control|Alt|Meta|OS)(Left|Right)?$|^CapsLock$/.test(code);

/**
 * Whether a click should ask the browser to lock the pointer for mouse look. A tap on a phone fires a click too,
 * and a phone has no pointer lock (iOS has none at all), so only a mouse or a pen asks. A browser that reports no
 * pointer type is treated as a mouse.
 */
export const wantsPointerLock = (pointerType: string | undefined): boolean => pointerType !== 'touch';

export interface CanvasFit {
  /** Device pixels per game pixel: always a whole number, at least one. */
  readonly scale: number;
  /** The size to give the canvas in CSS pixels, so that it covers `scale` device pixels per game pixel. */
  readonly width: number;
  readonly height: number;
}

/**
 * The widest whole-number scale that fits a frame into the room the stage has, counted in device pixels so a phone
 * with three device pixels to the CSS pixel is filled as well as its screen allows and every game pixel is still a
 * square of whole device pixels. Room smaller than the frame still gets scale 1 (the frame is cropped, never blurred).
 */
export function fitCanvas(frameWidth: number, frameHeight: number, availWidth: number, availHeight: number, pixelRatio: number): CanvasFit {
  if (!(frameWidth > 0 && frameHeight > 0)) throw new RangeError(`The frame is ${frameWidth} by ${frameHeight}; both sizes must be positive.`);
  const ratio = Number.isFinite(pixelRatio) && pixelRatio >= 1 ? pixelRatio : 1;
  const scale = Math.max(1, Math.floor(Math.min((availWidth * ratio) / frameWidth, (availHeight * ratio) / frameHeight)));
  return { scale, width: (frameWidth * scale) / ratio, height: (frameHeight * scale) / ratio };
}

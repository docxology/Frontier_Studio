// Mouse look. Movement counts only while the pointer is locked to the canvas.
// The browser objects come in as parameters, so tests can pass fakes.

import type { Intent } from '../sim/state.ts';
import { IDLE } from '../sim/state.ts';

export interface PointerTarget {
  requestPointerLock(): unknown;
}

export interface PointerDocument {
  readonly pointerLockElement: unknown;
  exitPointerLock(): void;
  addEventListener(type: string, listener: (e: any) => void): void;
  removeEventListener(type: string, listener: (e: any) => void): void;
}

export interface PointerLook {
  /** Ask the browser to lock the pointer to the canvas. Must run from a user gesture. */
  request(): void;
  /** Give the pointer back. Safe to call when it is not locked. */
  release(): void;
  readonly locked: boolean;
  /** Radians per pixel of mouse movement. */
  sensitivity: number;
  /** Turn and pitch accumulated since the last read, as an intent (`look`, and `pitch` when the mouse moved up or down). Zero when unlocked. */
  read(): Intent;
  dispose(): void;
}

export const DEFAULT_SENSITIVITY = 0.0025;

export function createPointerLook(target: PointerTarget, doc: PointerDocument, sensitivity = DEFAULT_SENSITIVITY): PointerLook {
  let pixels = 0;
  let rows = 0; // vertical movement since the last read: looking up and down
  const isLocked = () => doc.pointerLockElement === target;
  const onMove = (e: { movementX?: number; movementY?: number }) => {
    if (!isLocked()) return;
    if (Number.isFinite(e.movementX)) pixels += e.movementX!;
    if (Number.isFinite(e.movementY)) rows += e.movementY!;
  };
  const onLockChange = () => {
    if (!isLocked()) {
      pixels = 0;
      rows = 0;
    }
  };
  doc.addEventListener('mousemove', onMove);
  doc.addEventListener('pointerlockchange', onLockChange);
  const self: PointerLook = {
    sensitivity,
    get locked() {
      return isLocked();
    },
    request() {
      if (!isLocked()) target.requestPointerLock();
    },
    release() {
      if (isLocked()) doc.exitPointerLock();
      pixels = 0;
      rows = 0;
    },
    read() {
      const look = isLocked() ? pixels * self.sensitivity : 0;
      const pitch = isLocked() ? -rows * self.sensitivity : 0; // the mouse moving up looks up
      pixels = 0;
      rows = 0;
      return { ...IDLE, look, ...(pitch === 0 ? {} : { pitch }) };
    },
    dispose() {
      doc.removeEventListener('mousemove', onMove);
      doc.removeEventListener('pointerlockchange', onLockChange);
    },
  };
  return self;
}

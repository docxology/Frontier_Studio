// Keys to intent. The only place that knows which key does what.

import type { Intent, ViewMode } from '../sim/state.ts';
import { axesFor, interactIn, DEFAULT_BINDINGS, type Bindings } from './bindings.ts';

export interface Keyboard {
  /** The intent for the next simulation step. A requested view switch is reported once. */
  read(view: ViewMode): Intent;
  requestToggle(): void;
  dispose(): void;
}

export function createKeyboard(target: Window, bindings: () => Bindings = () => DEFAULT_BINDINGS): Keyboard {
  const down = new Set<string>();
  // Keys pressed since the last read, so a tap shorter than one step still counts for one.
  const tapped = new Set<string>();
  // Keys freshly pressed (not auto-repeat) since the last read, so one press interacts once.
  const pressed = new Set<string>();
  let toggle = false;
  const onDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === 'KeyV' && !e.repeat) toggle = true;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    down.add(e.code);
    tapped.add(e.code);
  };
  const onUp = (e: KeyboardEvent) => down.delete(e.code);
  const onBlur = () => {
    down.clear();
    tapped.clear();
    pressed.clear();
  };
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);

  return {
    read(view) {
      const toggleView = toggle;
      toggle = false;
      const keys = new Set([...down, ...tapped]);
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const intent: Intent = { ...axesFor(keys, view, bindings()), toggleView, sprint, interact: interactIn(pressed, view, bindings()) };
      tapped.clear();
      pressed.clear();
      return intent;
    },
    requestToggle() {
      toggle = true;
    },
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}

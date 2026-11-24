// Keys to intent. The only place that knows which key does what.

import type { Intent, ViewMode } from '../sim/state.ts';

export interface Keyboard {
  /** The intent for the next simulation step. A requested view switch is reported once. */
  read(view: ViewMode): Intent;
  requestToggle(): void;
  dispose(): void;
}

export function createKeyboard(target: Window): Keyboard {
  const down = new Set<string>();
  // Keys pressed since the last read, so a tap shorter than one step still counts for one.
  const tapped = new Set<string>();
  let toggle = false;
  const onDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === 'KeyV' && !e.repeat) toggle = true;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    down.add(e.code);
    tapped.add(e.code);
  };
  const onUp = (e: KeyboardEvent) => down.delete(e.code);
  const onBlur = () => {
    down.clear();
    tapped.clear();
  };
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);
  const held = (k: string) => down.has(k) || tapped.has(k);
  const axis = (neg: string[], pos: string[]) => (pos.some(held) ? 1 : 0) - (neg.some(held) ? 1 : 0);

  return {
    read(view) {
      const toggleView = toggle;
      toggle = false;
      const sprint = ['ShiftLeft', 'ShiftRight'].some(held);
      const intent: Intent =
        view === 'topdown'
          ? { axisX: axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']), axisY: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), turn: 0, toggleView, sprint }
          : { axisX: axis(['KeyA'], ['KeyD']), axisY: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), turn: axis(['ArrowLeft', 'KeyQ'], ['ArrowRight', 'KeyE']), toggleView, sprint };
      tapped.clear();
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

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
  let toggle = false;
  const onDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === 'KeyV' && !e.repeat) toggle = true;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    down.add(e.code);
  };
  const onUp = (e: KeyboardEvent) => down.delete(e.code);
  const onBlur = () => down.clear();
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);
  const axis = (neg: string[], pos: string[]) => (pos.some(k => down.has(k)) ? 1 : 0) - (neg.some(k => down.has(k)) ? 1 : 0);

  return {
    read(view) {
      const toggleView = toggle;
      toggle = false;
      if (view === 'topdown') {
        return { axisX: axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']), axisY: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), turn: 0, toggleView };
      }
      return { axisX: axis(['KeyA'], ['KeyD']), axisY: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), turn: axis(['ArrowLeft', 'KeyQ'], ['ArrowRight', 'KeyE']), toggleView };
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

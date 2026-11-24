// A standard-mapping gamepad as an intent. The list of pads comes in as a
// function, so tests can pass fakes and the app passes navigator.getGamepads.

import { IDLE, type Intent, type ViewMode } from '../sim/state.ts';
import { applyDeadZone, applyStickDeadZone } from './merge.ts';

export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean }[];
}

export const PAD = { sprint: [10, 4], toggle: 3, up: 12, down: 13, left: 14, right: 15 } as const;

export interface GamepadInput {
  /** The intent from the first connected pad. The view switch is reported once per press. */
  read(view: ViewMode): Intent;
  deadZone: number;
}

export function createGamepad(getPads: () => ArrayLike<PadLike | null>, deadZone = 0.2): GamepadInput {
  let toggleHeld = false;
  const self: GamepadInput = {
    deadZone,
    read(view) {
      let pad: PadLike | null = null;
      const pads = getPads();
      for (let i = 0; i < pads.length && !pad; i++) pad = pads[i] ?? null;
      if (!pad) {
        toggleHeld = false;
        return IDLE;
      }
      const btn = (i: number) => pad.buttons[i]?.pressed === true;
      const [sx, sy] = applyStickDeadZone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, self.deadZone);
      const dpadX = (btn(PAD.right) ? 1 : 0) - (btn(PAD.left) ? 1 : 0);
      const dpadY = (btn(PAD.down) ? 1 : 0) - (btn(PAD.up) ? 1 : 0);
      const pressed = btn(PAD.toggle);
      const toggleView = pressed && !toggleHeld;
      toggleHeld = pressed;
      const sprint = PAD.sprint.some(btn);
      const axisX = Math.max(-1, Math.min(1, sx + dpadX));
      const axisY = Math.max(-1, Math.min(1, sy + dpadY));
      const turn = view === 'firstperson' ? applyDeadZone(pad.axes[2] ?? 0, self.deadZone) : 0;
      return { ...IDLE, axisX, axisY, turn, toggleView, sprint };
    },
  };
  return self;
}

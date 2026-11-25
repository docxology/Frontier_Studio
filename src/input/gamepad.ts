// A standard-mapping gamepad as an intent. The list of pads comes in as a
// function, so tests can pass fakes and the app passes navigator.getGamepads.

import { IDLE, walksOnGround, type Intent, type ViewMode } from '../sim/state.ts';
import { applyDeadZone, applyStickDeadZone } from './merge.ts';
import { NO_DIRECTIONS, NO_UI, createUiPulses, padLevels, type UiHeld } from './interface.ts';

export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean }[];
}

export const PAD = { sprint: [10, 4], toggle: 3, up: 12, down: 13, left: 14, right: 15 } as const;

export interface GamepadInput {
  /** The intent from the first connected pad. The view switch is reported once per press. */
  read(view: ViewMode): Intent;
  /** The interface actions of the first connected pad for one step of `dt` seconds, as pulses (src/input/interface.ts): A accepts, B goes back, Start opens the menu, the d-pad and the left stick move. */
  readUi(dt: number): UiHeld;
  deadZone: number;
}

export function createGamepad(getPads: () => ArrayLike<PadLike | null>, deadZone = 0.2): GamepadInput {
  let toggleHeld = false;
  const pulses = createUiPulses();
  let leaning = NO_DIRECTIONS;
  const firstPad = (): PadLike | null => {
    const pads = getPads();
    for (let i = 0; i < pads.length; i++) if (pads[i]) return pads[i] ?? null;
    return null;
  };
  const self: GamepadInput = {
    deadZone,
    readUi(dt) {
      const pad = firstPad();
      if (!pad) {
        pulses.reset();
        leaning = NO_DIRECTIONS;
        return NO_UI;
      }
      const level = padLevels(pad, leaning);
      leaning = { up: level.up, down: level.down, left: level.left, right: level.right };
      return pulses.step(level, dt);
    },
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
      const turn = walksOnGround(view) ? applyDeadZone(pad.axes[2] ?? 0, self.deadZone) : 0;
      return { ...IDLE, axisX, axisY, turn, toggleView, sprint };
    },
  };
  return self;
}

// A standard-mapping gamepad as an intent. The list of pads comes in as a
// function, so tests can pass fakes and the app passes navigator.getGamepads.

import { IDLE,                            } from '../sim/state.js';
import { VIEW_ORDER, viewInfo, walksOnGround } from '../sim/view.js';
import { applyDeadZone, applyStickDeadZone } from './merge.js';
import { NO_DIRECTIONS, NO_UI, createUiPulses, padLevels,             } from './interface.js';

                          
                                   
                                                             
 

export const PAD = { sprint: [10, 4], toggle: 3, up: 12, down: 13, left: 14, right: 15 }         ;

/** What a standard-mapping pad's buttons are called, by index (LB and RB are the bumpers, LT and RT the triggers, L3 a click of the left stick). */
export const PAD_NAMES                                   = {
  0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 9: 'Start', 10: 'L3', 12: 'D-pad up', 13: 'D-pad down', 14: 'D-pad left', 15: 'D-pad right',
};

/**
 * Choosing a view directly: with the view button (`PAD.toggle`) held, a press of one of these buttons goes to that
 * view: the registry gives each view its button (the left bumper for the first shipped view, the right bumper for the
 * second, the right trigger for the third). The view button alone still steps through the views, on its release.
 */
export const padViewChoice = ()                                     =>
  Object.fromEntries(VIEW_ORDER.flatMap(v => { const pad = viewInfo(v).pad; return pad === undefined ? [] : [[pad, v]         ]; }));

/** Radians of pitch one step of a fully pushed right stick adds (the step runs at 60 a second). */
export const PAD_PITCH_STEP = 0.02;

                               
                                                                                                                                                                                                                                                                              
                               
                                                                                                                                                                                                            
                             
                   
 

export function createGamepad(getPads                                 , deadZone = 0.2)               {
  let toggleHeld = false;
  let chorded = false; // the view button was used to choose a view, so its release steps nothing
  const choiceHeld = new Set        ();
  const pulses = createUiPulses();
  let leaning = NO_DIRECTIONS;
  const firstPad = ()                 => {
    const pads = getPads();
    for (let i = 0; i < pads.length; i++) if (pads[i]) return pads[i] ?? null;
    return null;
  };
  const self               = {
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
      let pad                 = null;
      const pads = getPads();
      for (let i = 0; i < pads.length && !pad; i++) pad = pads[i] ?? null;
      if (!pad) {
        toggleHeld = false;
        chorded = false;
        choiceHeld.clear();
        return IDLE;
      }
      const btn = (i        ) => pad.buttons[i]?.pressed === true;
      const [sx, sy] = applyStickDeadZone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, self.deadZone);
      const dpadX = (btn(PAD.right) ? 1 : 0) - (btn(PAD.left) ? 1 : 0);
      const dpadY = (btn(PAD.down) ? 1 : 0) - (btn(PAD.up) ? 1 : 0);
      const pressed = btn(PAD.toggle);
      let chosen                      ;
      for (const [index, view] of Object.entries(padViewChoice())) {
        const down = btn(Number(index));
        if (down && !choiceHeld.has(Number(index)) && pressed) {
          chosen = view;
          chorded = true;
        }
        if (down) choiceHeld.add(Number(index));
        else choiceHeld.delete(Number(index));
      }
      const toggleView = toggleHeld && !pressed && !chorded; // the button was let go with no view chosen while it was held
      if (!pressed) chorded = false;
      toggleHeld = pressed;
      const sprint = !pressed && PAD.sprint.some(btn);
      const axisX = Math.max(-1, Math.min(1, sx + dpadX));
      const axisY = Math.max(-1, Math.min(1, sy + dpadY));
      const turn = walksOnGround(view) ? applyDeadZone(pad.axes[2] ?? 0, self.deadZone) : 0;
      const pitch = walksOnGround(view) ? -applyDeadZone(pad.axes[3] ?? 0, self.deadZone) * PAD_PITCH_STEP : 0; // the right stick pushed up looks up
      return { ...IDLE, axisX, axisY, turn, ...(pitch === 0 ? {} : { pitch }), toggleView, ...(chosen === undefined ? {} : { setView: chosen }), sprint };
    },
  };
  return self;
}

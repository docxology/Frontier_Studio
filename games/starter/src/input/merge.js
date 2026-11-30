// Pure helpers that turn several devices into the one intent the simulation takes.
// No browser globals here, so they run in Node.

import { IDLE,                            } from '../sim/state.js';

const clamp = (v        , lo        , hi        )         => (v < lo ? lo : v > hi ? hi : v);

/** The largest look turn, in radians, one step may carry. */
export const MAX_LOOK = Math.PI / 2;

/**
 * One stick axis with a dead zone: zero inside it, then rescaled so the output
 * still reaches 1 at full deflection, with no jump at the edge.
 */
export function applyDeadZone(value        , zone        )         {
  if (!Number.isFinite(value)) return 0;
  const z = clamp(zone, 0, 0.99);
  const a = Math.abs(value);
  if (a <= z) return 0;
  return Math.sign(value) * Math.min(1, (a - z) / (1 - z));
}

/** A two-axis stick with a radial dead zone, so diagonals are not cut by a square. */
export function applyStickDeadZone(x        , y        , zone        )                            {
  const m = Math.hypot(x, y);
  if (!Number.isFinite(m) || m === 0) return [0, 0];
  const out = applyDeadZone(m, zone);
  return [(x / m) * out, (y / m) * out];
}

/** Sum the axes, clamp them to range, and OR the buttons. An empty list is IDLE. */
export function mergeIntents(...intents                   )         {
  let axisX = 0;
  let axisY = 0;
  let turn = 0;
  let look = 0;
  let pitch = 0;
  let toggleView = false;
  let setView                      ;
  let sprint = false;
  let interact = false;
  for (const i of intents) {
    axisX += i.axisX;
    axisY += i.axisY;
    turn += i.turn;
    look += i.look ?? 0;
    pitch += i.pitch ?? 0;
    toggleView ||= i.toggleView;
    setView ??= i.setView;
    sprint ||= i.sprint ?? false;
    interact ||= i.interact ?? false;
  }
  return { ...IDLE, axisX: clamp(axisX, -1, 1), axisY: clamp(axisY, -1, 1), turn: clamp(turn, -1, 1), look: clamp(look, -MAX_LOOK, MAX_LOOK), ...(pitch === 0 ? {} : { pitch: clamp(pitch, -MAX_LOOK, MAX_LOOK) }), toggleView, ...(setView === undefined ? {} : { setView }), sprint, interact };
}

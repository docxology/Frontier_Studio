// The handbook's chapter pictures: the real game as paint. A game is booted from disk, the player is put where a picture
// needs them, the exploration field is written (a level everywhere, or a pattern such as a lantern's glow), and the
// game's own views and screens draw it. Nothing here is a screenshot: every call boots a fresh game and draws it.

import { bootFromDisk } from '../../tests/support/project.ts';
import { createFrame } from '../../src/render/frame.ts';
import { drawChase } from '../../src/render/chase.ts';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import { drawChaseHud, drawHud } from '../../src/render/hud.ts';
import { switchMap } from '../../src/sim/maps.ts';

export const CLOCK = 12.5;

/**
 * A game's state set up for a picture. `map` switches to another map of the game (the player arrives where a warp into it
 * lands, else on its spawn tile); `at` places the player on a tile ({x, y}, tile centres at +0.5); `angle` is radians (0
 * east, a quarter turn south); `field` is a number (every tile at that level) or a function (x, y) -> level.
 */
export function setUp({ game = 'starter', map, at, angle, field = 0, view = 'topdown', time = CLOCK } = {}) {
  const { state } = bootFromDisk(game);
  if (map !== undefined && map !== state.world.current) {
    const target = state.world.maps[map].map;
    const arrival = Object.values(state.world.maps).flatMap(slot => slot.map.warps ?? []).find(w => w.to.map === map);
    const [sx, sy] = arrival ? [arrival.to.x, arrival.to.y] : [Math.floor(target.spawn.x), Math.floor(target.spawn.y)];
    switchMap(state, map, sx, sy);
  }
  if (at) Object.assign(state.player, { x: at.x + 0.5, y: at.y + 0.5 });
  if (angle !== undefined) state.player.angle = angle;
  const f = state.field;
  for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) f.values[y * f.width + x] = typeof field === 'function' ? field(x, y) : field;
  state.time = time;
  state.view = view;
  return state;
}

/** A frame of a view of a prepared state; with `hud` the heads-up display the Playtest draws is laid over the two ground views. */
export function shoot(state, view, width, height, { hud = false, regionName = () => 'The Sedge' } = {}) {
  state.view = view;
  const frame = createFrame(width, height);
  ({ topdown: drawTopDown, chase: drawChase, firstperson: drawFirstPerson })[view](state, frame);
  if (hud && view === 'firstperson') drawHud(frame, state, { regionName });
  if (hud && view === 'chase') drawChaseHud(frame, state, { regionName });
  return frame;
}

/** Copy a frame's pixels into a draw.mjs frame at integer scale (alpha forced opaque). */
export function frameBlit(dst, src, x, y, scale = 1) {
  for (let sy = 0; sy < src.height; sy++) for (let sx = 0; sx < src.width; sx++) {
    const i = (sy * src.width + sx) * 4;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const tx = x + sx * scale + dx;
      const ty = y + sy * scale + dy;
      if (tx < 0 || ty < 0 || tx >= dst.width || ty >= dst.height) continue;
      const o = (ty * dst.width + tx) * 4;
      dst.data[o] = src.data[i];
      dst.data[o + 1] = src.data[i + 1];
      dst.data[o + 2] = src.data[i + 2];
      dst.data[o + 3] = 255;
    }
  }
}

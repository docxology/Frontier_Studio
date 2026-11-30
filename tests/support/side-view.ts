// A fourth view, for tests only: a side-on strip. The player's row of the map is drawn as ground, one tile eight pixels
// wide, with the player's own tile in the middle; above it is sky. Every colour goes through the reveal like any
// other picture of the world. It is registered with `registerView` and touches no shipped file (X-07).

import { reveal, applyReveal } from '../../src/reveal/reveal.ts';
import { type View, put } from '../../src/render/frame.ts';
import { tileColor } from '../../src/render/textures.ts';
import { registerView, unregisterView } from '../../src/render/views.ts';
import { valueAt } from '../../src/world/exploration.ts';
import { kindAt, regionAt } from '../../src/world/map.ts';

export const SIDE = 'side';
const TILE_WIDTH = 8;

export const drawSide: View = (state, frame) => {
  const row = Math.floor(state.player.y);
  const horizon = Math.floor(frame.height * 0.6);
  for (let x = 0; x < frame.width; x++) {
    const wx = state.player.x + (x - frame.width / 2) / TILE_WIDTH;
    const tx = Math.floor(wx);
    const e = valueAt(state.field, tx, row);
    const p = reveal(e, state.tuning);
    const hue = regionAt(state.map, tx, row).hue;
    const ground = applyReveal(tileColor(kindAt(state.map, tx, row), wx - tx, 0.5, tx, row), p, hue);
    const sky = applyReveal([0.4, 0.55, 0.8], p, hue);
    for (let y = 0; y < frame.height; y++) put(frame, x, y, y < horizon ? sky : ground);
  }
};

/** Add the side-on view to the registry. Call `removeSide` when the test is done. */
export function addSide(): void {
  registerView(
    { name: SIDE, label: 'Side-on', keys: 'A D or arrows to walk along the strip', size: { width: 200, height: 120 }, steer: 'tile', family: 'other', nearness: 0.5, code: 4, bit: 3 },
    { draw: drawSide },
  );
}

export const removeSide = (): void => unregisterView(SIDE);

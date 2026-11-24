// The top-down view: the world from above, sixteen pixels to a tile.

import type { Rgb } from '../core/color.ts';
import { mistExtra } from '../reveal/mist.ts';
import { applyReveal, quantize, reveal } from '../reveal/reveal.ts';
import { valueAt } from '../world/exploration.ts';
import { kindAt } from '../world/map.ts';
import { hueAt } from '../world/regions.ts';
import { drawFiguresTopDown } from './figures.ts';
import { type View, put } from './frame.ts';
import { tileColor } from './textures.ts';

export const TILE_PX = 16;
const INK: Rgb = [0.08, 0.08, 0.08];
const PAPER: Rgb = [1, 1, 1];

export const drawTopDown: View = (state, frame, options = {}) => {
  const { map, field, player, time, tuning } = state;
  const left = player.x - frame.width / (2 * TILE_PX);
  const top = player.y - frame.height / (2 * TILE_PX);
  for (let py = 0; py < frame.height; py++) {
    const wy = top + (py + 0.5) / TILE_PX;
    const ty = Math.floor(wy);
    for (let px = 0; px < frame.width; px++) {
      const wx = left + (px + 0.5) / TILE_PX;
      const tx = Math.floor(wx);
      const p = reveal(valueAt(field, tx, ty), tuning);
      const u = quantize(wx - tx, p.texels);
      const v = quantize(wy - ty, p.texels);
      const spec = p.metallic > 0 ? 0.5 + 0.5 * Math.sin((tx + u + ty + v) * 1.7 - time * 2.2) : 0;
      put(frame, px, py, applyReveal(tileColor(kindAt(map, tx, ty), u, v, tx, ty), p, hueAt(map, wx, wy), spec, mistExtra(p, wx, wy, time, options)));
    }
  }
  // Entities and, when art is bound, the player as figures; otherwise the markers and the dot below.
  if (drawFiguresTopDown(state, frame, TILE_PX)) return;
  // The player is always drawn sharp, in ink and paper.
  const cx = Math.floor(frame.width / 2);
  const cy = Math.floor(frame.height / 2);
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= 5) put(frame, cx + dx, cy + dy, d > 3.6 ? INK : PAPER);
    }
  }
  const fx = Math.round(cx + Math.cos(player.angle) * 3);
  const fy = Math.round(cy + Math.sin(player.angle) * 3);
  for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) put(frame, fx + dx, fy + dy, INK);
};

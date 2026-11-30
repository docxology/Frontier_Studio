// The top-down view: the world from above, sixteen pixels to a tile.

                                            
import { accessInto, accessReveal } from '../reveal/access.js';
import { blendDetail, createDetail, detailInto } from '../reveal/detail.js';
import { metalTop } from '../reveal/metal.js';
import { mistExtra } from '../reveal/mist.js';
import { withPalette } from '../reveal/order.js';
import { flatAround, sampleField, smoothReveal } from './sample.js';
import { applyRevealInto, quantize, revealCache } from '../reveal/reveal.js';
import { valueAt } from '../world/exploration.js';
import { kindAt, regionAt } from '../world/map.js';
import { hueAt, steadyHue } from '../world/regions.js';
import { cameraOrigin } from './camera.js';
import { fadeFrame } from './staging.js';
import { hasHeights } from '../world/heights.js';
                                                 
import { drawFiguresTopDown } from './figures.js';
import {                        put } from './frame.js';
import { drawRelief } from './relief.js';
import { tileColorInto } from './textures.js';

export const TILE_PX = 16;
const INK      = [0.08, 0.08, 0.08];
const PAPER      = [1, 1, 1];

/** Scratch colour for the pixel being drawn; written, then copied into the frame. */
const PIXEL = new Float64Array(3);

/**
 * The reference renderer for the top-down view. Per pixel it does exactly this: find the tile,
 * reveal it, quantize into its texels, take the tile colour, pass it through `applyReveal`
 * (with the region hue, the sheen term and the drifting mist) and store it. Work that depends
 * only on the tile (its kind, exploration and reveal) is done once per tile along a row; the
 * rest is the same arithmetic as `applyReveal(tileColor(...), ...)`, written into scratch.
 * tests/reveal-fast.test.ts holds the allocating form and compares it with this one.
 */
const drawScene       = (state, frame, options = {}) => {
  const { map, field, time, tuning } = state;
  const revealAt = accessReveal(revealCache(tuning), options.access); // R-09: the lookup itself unless mist is thinned
  const cues = options.access?.cues === true;
  const detail = createDetail();
  const smooth = smoothReveal(tuning, revealAt); // W-05: sampled between tile centres, through the same lookup
  const data = frame.data;
  const { left, top } = cameraOrigin(state, frame.width, frame.height, TILE_PX);
  for (let py = 0; py < frame.height; py++) {
    const wy = top + (py + 0.5) / TILE_PX;
    const ty = Math.floor(wy);
    let tileX = Number.NaN;
    let kind = kindAt(map, 0, 0);
    let p = revealAt(0);
    let steady = Number.NaN;
    let flat = true;
    let tp = p;
    let region = regionAt(map, 0, 0);
    let o = py * frame.width * 4;
    for (let px = 0; px < frame.width; px++, o += 4) {
      const wx = left + (px + 0.5) / TILE_PX;
      const tx = Math.floor(wx);
      if (tx !== tileX) {
        tileX = tx;
        kind = kindAt(map, tx, ty);
        region = regionAt(map, tx, ty);
        p = tp = withPalette(revealAt(valueAt(field, tx, ty)), region);
        detailInto(detail, valueAt(field, tx, ty), tuning);
        flat = flatAround(field, tx, ty);
        steady = steadyHue(map, tx, ty);
      }
      if (!flat) p = withPalette(smooth(sampleField(field, wx, wy), tp), region);
      const u = quantize(wx - tx, p.texels);
      const v = quantize(wy - ty, p.texels);
      const spec = p.metallic > 0 ? metalTop(kind, tx, ty, time, options) : 0;
      tileColorInto(PIXEL, kind, u, v, tx, ty);
      if (detail.w > 0) blendDetail(PIXEL, detail, wx - tx, wy - ty, (c, bu, bv) => tileColorInto(c, kind, bu, bv, tx, ty));
      applyRevealInto(PIXEL, PIXEL[0] , PIXEL[1] , PIXEL[2] , p, steady === steady ? steady : hueAt(map, wx, wy), spec, mistExtra(p, wx, wy, time, options));
      if (cues) accessInto(PIXEL, p, wx - tx, wy - ty);
      data[o] = PIXEL[0]  * 255;
      data[o + 1] = PIXEL[1]  * 255;
      data[o + 2] = PIXEL[2]  * 255;
      data[o + 3] = 255;
    }
  }
  drawTopDownOverlay(state, frame);
};

/**
 * What the top-down view draws over the ground: the lip and shadow of heights, the figures (or markers) and the player. It reads the
 * ground already in `frame` only to cover it, so a renderer that draws the ground another way (src/gl) calls it for the rest.
 */
export function drawTopDownOverlay(state           , frame       )       {
  const { map, player } = state;
  const { left, top } = cameraOrigin(state, frame.width, frame.height, TILE_PX);
  if (hasHeights(map)) drawRelief(state, frame, TILE_PX);
  // Entities and, when art is bound, the player as figures; otherwise the markers and the dot below.
  if (drawFiguresTopDown(state, frame, TILE_PX)) return;
  // The player is always drawn sharp, in ink and paper.
  const cx = Math.floor((player.x - left) * TILE_PX);
  const cy = Math.floor((player.y - top) * TILE_PX);
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= 5) put(frame, cx + dx, cy + dy, d > 3.6 ? INK : PAPER);
    }
  }
  const fx = Math.round(cx + Math.cos(player.angle) * 3);
  const fy = Math.round(cy + Math.sin(player.angle) * 3);
  for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) put(frame, fx + dx, fy + dy, INK);
}

/** The top-down view: the scene, then the fade a script may have set. */
export const drawTopDown       = (state, frame, options = {}) => {
  drawScene(state, frame, options);
  fadeFrame(frame, state);
};

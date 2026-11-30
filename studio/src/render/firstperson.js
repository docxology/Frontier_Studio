// The first-person view: the same tiles, stood up around the player.
// A grid raycaster on the CPU. It is the reference any faster renderer must match.

import { lerp } from '../core/math.js';
import { accessInto, accessReveal } from '../reveal/access.js';
import { blendDetail, createDetail, detailInto } from '../reveal/detail.js';
import { metalGround } from '../reveal/metal.js';
import { mistBody, mistExtra, mistExtraWith } from '../reveal/mist.js';
import { withPalette } from '../reveal/order.js';
import { applyRevealInto, quantize, revealCache } from '../reveal/reveal.js';
import { flatAround, sampleField, smoothReveal } from './sample.js';
import { valueAt } from '../world/exploration.js';
import { createRayHeights, hasHeights } from '../world/heights.js';
import { kindAt, regionAt } from '../world/map.js';
import { hueAt, steadyHue } from '../world/regions.js';
import { ceilingPixel, haze, hazeRampAt, hasRoofs, skyAt, skyColor } from './atmosphere.js';
import {                   drawBoards } from './billboard.js';
import { drawLowStrips } from './lowwall.js';
import { fadeFrame, lookedFrom } from './staging.js';
import {           eyeAt, isOwnHeight } from './eye.js';
                                                           
import { tileColorInto } from './textures.js';
                                                 

/** Half the horizontal field of view, as the length of the camera plane (0.66 is about 66 degrees). */
export const PLANE = 0.66;
const MAX_STEPS = 64;

/** Scratch colours: the pixel being drawn, and the source colour before the reveal. */
const PIXEL = new Float64Array(3);
const SRC = new Float64Array(3);

/**
 * The reference renderer for the first-person view. Per pixel the result is exactly
 * `applyReveal(source, reveal(e), hue, spec, veil)` for the wall, ground or sky pixel the ray
 * meets (see the allocating forms in textures.ts, reveal.ts and atmosphere.ts). Speed comes
 * from doing, once, what does not change: the row tables (ground distance, haze ramp, mist body,
 * the whole sky row when no roofs hide it), the reveal of the tile a ray column last visited, and
 * every colour function writing into scratch instead of allocating. No arithmetic is reordered.
 */
export const drawFirstPerson       = (state, frame, options = {}) => {
  const looked = lookedFrom(state); // a script may have turned the camera toward a place
  drawFromEye(looked, frame, options, eyeAt(looked.player.x, looked.player.y, looked.player.angle));
};

/**
 * The column raycaster, drawn from any eye (`eye`): the player's own eyes for first person, a point behind and above
 * them for the chase view. At the player's own eye every operand is what it was before the eye was a parameter, so
 * first person is byte for byte the picture it always drew. What is read from the player and not the eye, because it
 * is a fact about where the player stands and not about the camera: the sky and the reveal of the sky, and the sight
 * cap that decides what is explored. `figures` are extra boards drawn with the entities (the chase view's player).
 */
export function drawFromEye(state           , frame       , options             , eye     , figures                         )       {
  const { map, field, player, time, tuning } = state;
  const own = isOwnHeight(eye);
  const eyeHeight = eye.height;
  const { width: w, height: h } = frame;
  const data = frame.data;
  const revealAt = accessReveal(revealCache(tuning), options.access); // R-09: the lookup itself unless mist is thinned
  const cues = options.access?.cues === true;
  const wallDetail = createDetail();
  const groundDetail = createDetail();
  const smooth = smoothReveal(tuning, revealAt); // W-05: sampled between tile centres, through the same lookup
  const dirX = Math.cos(eye.angle);
  const dirY = Math.sin(eye.angle);
  const plane = options.plane ?? PLANE;
  const planeX = -dirY * plane;
  const planeY = dirX * plane;
  const camHeight = eyeHeight * h; // the ground's scale: a row a below the horizon lies camHeight / a tiles away (h / 2 at the player's own eye)
  const ceilScale = own ? camHeight : (1 - eyeHeight) * h; // the same for the ceiling, which is as high as a wall
  const horizon = h / 2 + (options.horizonShift ?? 0);
  const wallDepth = options.wallDepth ?? new Float32Array(w);
  const here = withPalette(revealAt(valueAt(field, Math.floor(player.x), Math.floor(player.y))), regionAt(map, Math.floor(player.x), Math.floor(player.y)));
  const hereHue = hueAt(map, player.x, player.y);
  const sky = skyAt(map, Math.floor(player.x), Math.floor(player.y));
  const roofs = hasRoofs(map);
  const heights = hasHeights(map) ? createRayHeights(map, eye.x, eye.y, own ? undefined : eyeHeight) : null;
  // Where a low strip (a fence) is drawn, its depth, per pixel, for the boards to be hidden by (P-09).
  const lowDepth = heights ? new Float32Array(w * h).fill(Infinity) : undefined;

  // Per screen row, the same for every column: the sky colour (as frame floats) above the horizon, and below it the ground distance, its haze ramp and its mist body.
  const skyRow = new Float64Array(h * 3);
  const rowDists = new Float64Array(h);
  const hazeRamp = new Float64Array(h);
  const bodies = new Float64Array(h);
  for (let y = 0; y < h; y++) {
    if (y < horizon) {
      const t = y / horizon;
      const c = skyColor(sky, t);
      applyRevealInto(PIXEL, c[0], c[1], c[2], here, hereHue, 0, 0.35 * t);
      skyRow[y * 3] = PIXEL[0] ;
      skyRow[y * 3 + 1] = PIXEL[1] ;
      skyRow[y * 3 + 2] = PIXEL[2] ;
    } else {
      const rowDist = camHeight / (y + 0.5 - horizon);
      rowDists[y] = rowDist;
      hazeRamp[y] = hazeRampAt(rowDist);
      bodies[y] = mistBody(rowDist, 1);
    }
  }

  for (let x = 0; x < w; x++) {
    const cam = (2 * (x + 0.5)) / w - 1;
    const rayX = dirX + planeX * cam;
    const rayY = dirY + planeY * cam;

    // Walk the grid until the ray meets a wall.
    let mapX = Math.floor(eye.x);
    let mapY = Math.floor(eye.y);
    const deltaX = Math.abs(1 / rayX);
    const deltaY = Math.abs(1 / rayY);
    const stepX = rayX < 0 ? -1 : 1;
    const stepY = rayY < 0 ? -1 : 1;
    let sideX = (rayX < 0 ? eye.x - mapX : mapX + 1 - eye.x) * deltaX;
    let sideY = (rayY < 0 ? eye.y - mapY : mapY + 1 - eye.y) * deltaY;
    let side = 0;
    let hit = false;
    if (heights) heights.reset();
    for (let i = 0; i < MAX_STEPS && !hit; i++) {
      if (sideX < sideY) {
        sideX += deltaX;
        mapX += stepX;
        side = 0;
      } else {
        sideY += deltaY;
        mapY += stepY;
        side = 1;
      }
      hit = heights ? heights.enter(mapX, mapY, side === 0 ? sideX - deltaX : sideY - deltaY, side) : kindAt(map, mapX, mapY).wall;
    }
    const wallDist = hit ? Math.max(0.05, side === 0 ? sideX - deltaX : sideY - deltaY) : Infinity;
    wallDepth[x] = wallDist;
    const wallHalf = hit ? h / (2 * wallDist) : 0;
    const span = heights && hit ? heights.span(mapX, mapY) : null;
    const wallTop = span ? horizon - (span.top * h) / wallDist : own || !hit ? horizon - wallHalf : horizon - ((1 - eyeHeight) * h) / wallDist;
    const wallBottom = span ? horizon - (span.bottom * h) / wallDist : own || !hit ? horizon + wallHalf : horizon + (eyeHeight * h) / wallDist;

    // The wall's own numbers are only needed when some pixel of this column is a wall pixel.
    const wallKind = kindAt(map, mapX, mapY);
    const wallE = valueAt(field, mapX, mapY);
    const wallRegion = regionAt(map, mapX, mapY);
    const wallP = hit && !flatAround(field, mapX, mapY) ? withPalette(smooth(sampleField(field, Math.min(map.width - 1e-6, eye.x + wallDist * rayX), Math.min(map.height - 1e-6, eye.y + wallDist * rayY)), revealAt(wallE)), wallRegion) : withPalette(revealAt(wallE), wallRegion);
    detailInto(wallDetail, wallE, tuning);
    const wallHue = hueAt(map, eye.x + wallDist * rayX, eye.y + wallDist * rayY);
    const along = side === 0 ? eye.y + wallDist * rayY : eye.x + wallDist * rayX;
    const wallU = quantize(along - Math.floor(along), wallP.texels);
    const shade = side === 0 ? 1 : 0.8;
    const wallHaze = hit ? haze(wallDist, wallE) : 0;
    const wallHx = eye.x + wallDist * rayX;
    const wallHy = eye.y + wallDist * rayY;

    // The ground tile last visited down this column: the rays of neighbouring rows mostly stay in one tile.
    let gx = Number.NaN;
    let gy = Number.NaN;
    let gKind = wallKind;
    let gE = 0;
    let gP = wallP;
    let gHazeLerp = 0;
    let gSteady = Number.NaN;
    let gFlat = true;
    let gTile = gP;
    let gRegion = regionAt(map, 0, 0);

    let o = x * 4;
    for (let y = 0; y < h; y++, o += w * 4) {
      if (hit && y >= wallTop && y < wallBottom) {
        const v = quantize((y - wallTop) / (wallBottom - wallTop), wallP.texels);
        tileColorInto(SRC, wallKind, wallU, v, mapX, mapY, true);
        if (wallDetail.w > 0) blendDetail(SRC, wallDetail, along - Math.floor(along), (y - wallTop) / (wallBottom - wallTop), (c, bu, bv) => tileColorInto(c, wallKind, bu, bv, mapX, mapY, true));
        const spec = wallP.metallic > 0 ? 0.5 + 0.5 * Math.sin((along + v) * 5 - time * 2.2) : 0;
        applyRevealInto(PIXEL, SRC[0]  * shade, SRC[1]  * shade, SRC[2]  * shade, wallP, wallHue, spec, wallHaze + mistExtra(wallP, wallHx, wallHy, time, options, wallDist, 0));
        if (cues) accessInto(PIXEL, wallP, along - Math.floor(along), (y - wallTop) / (wallBottom - wallTop));
        data[o] = PIXEL[0]  * 255;
        data[o + 1] = PIXEL[1]  * 255;
        data[o + 2] = PIXEL[2]  * 255;
        data[o + 3] = 255;
      } else if (y < horizon) {
        const roof = roofs ? ceilingPixel(state, rayX, rayY, ceilScale / (horizon - y - 0.5), options, eye) : null;
        if (roof) {
          data[o] = roof[0] * 255;
          data[o + 1] = roof[1] * 255;
          data[o + 2] = roof[2] * 255;
        } else {
          data[o] = skyRow[y * 3]  * 255;
          data[o + 1] = skyRow[y * 3 + 1]  * 255;
          data[o + 2] = skyRow[y * 3 + 2]  * 255;
        }
        data[o + 3] = 255;
      } else {
        // Ground: where this pixel's ray meets the floor plane.
        const rowDist = rowDists[y] ;
        const fx = eye.x + rowDist * rayX;
        const fy = eye.y + rowDist * rayY;
        const tx = Math.floor(fx);
        const ty = Math.floor(fy);
        if (tx !== gx || ty !== gy) {
          gx = tx;
          gy = ty;
          gKind = kindAt(map, tx, ty);
          gE = valueAt(field, tx, ty);
          gRegion = regionAt(map, tx, ty);
          gP = gTile = withPalette(revealAt(gE), gRegion);
          detailInto(groundDetail, gE, tuning);
          gFlat = flatAround(field, tx, ty);
          gHazeLerp = lerp(0.9, 0.3, gE);
          gSteady = steadyHue(map, tx, ty);
        }
        if (!gFlat) {
          const se = sampleField(field, fx, fy);
          gP = withPalette(smooth(se, gTile), gRegion);
          gHazeLerp = lerp(0.9, 0.3, se);
        }
        const u = quantize(fx - tx, gP.texels);
        const v = quantize(fy - ty, gP.texels);
        const spec = gP.metallic > 0 ? metalGround(gKind, fx - eye.x, fy - eye.y) : 0;
        tileColorInto(SRC, gKind, u, v, tx, ty);
        if (groundDetail.w > 0) blendDetail(SRC, groundDetail, fx - tx, fy - ty, (c, bu, bv) => tileColorInto(c, gKind, bu, bv, tx, ty));
        applyRevealInto(PIXEL, SRC[0] , SRC[1] , SRC[2] , gP, gSteady === gSteady ? gSteady : hueAt(map, fx, fy), spec, hazeRamp[y]  * gHazeLerp + mistExtraWith(gP, fx, fy, time, options, bodies[y] ));
        if (cues) accessInto(PIXEL, gP, fx - tx, fy - ty);
        data[o] = PIXEL[0]  * 255;
        data[o + 1] = PIXEL[1]  * 255;
        data[o + 2] = PIXEL[2]  * 255;
        data[o + 3] = 255;
      }
    }
    if (heights && heights.lowCount > 0) drawLowStrips(state, frame, x, rayX, rayY, heights, revealAt, options, eye, horizon, lowDepth); // the horizon is where bob, pitch or the chase tilt put it
  }
  drawBoards(state, frame, wallDepth, { ...options, eye, figures, lowDepth });
  fadeFrame(frame, state); // a script's fade darkens the finished picture
}

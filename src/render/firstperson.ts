// The first-person view: the same tiles, stood up around the player.
// A grid raycaster on the CPU. It is the reference any faster renderer must match.

import type { Rgb } from '../core/color.ts';
import { lerp, smoothstep } from '../core/math.ts';
import { mistExtra } from '../reveal/mist.ts';
import { applyReveal, quantize, reveal } from '../reveal/reveal.ts';
import { valueAt } from '../world/exploration.ts';
import { kindAt, regionAt } from '../world/map.ts';
import { drawEntitiesFirstPerson } from './entities.ts';
import { type View, put } from './frame.ts';
import { tileColor } from './textures.ts';

/** Half the horizontal field of view, as the length of the camera plane (0.66 is about 66 degrees). */
export const PLANE = 0.66;
const MAX_STEPS = 64;
const SKY_TOP: Rgb = [0.3, 0.55, 0.92];
const SKY_LOW: Rgb = [0.72, 0.86, 0.98];

/** Distance veil. Known ground stays clearer at range than unknown ground. */
const haze = (distance: number, e: number): number => smoothstep(3, 16, distance) * lerp(0.9, 0.3, e);

export const drawFirstPerson: View = (state, frame, options = {}) => {
  const { map, field, player, time, tuning } = state;
  const { width: w, height: h } = frame;
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const planeX = -dirY * PLANE;
  const planeY = dirX * PLANE;
  const horizon = h / 2;
  const wallDepth = options.wallDepth ?? new Float32Array(w);
  const here = reveal(valueAt(field, Math.floor(player.x), Math.floor(player.y)), tuning);
  const hereHue = regionAt(map, Math.floor(player.x), Math.floor(player.y)).hue;

  for (let x = 0; x < w; x++) {
    const cam = (2 * (x + 0.5)) / w - 1;
    const rayX = dirX + planeX * cam;
    const rayY = dirY + planeY * cam;

    // Walk the grid until the ray meets a wall.
    let mapX = Math.floor(player.x);
    let mapY = Math.floor(player.y);
    const deltaX = Math.abs(1 / rayX);
    const deltaY = Math.abs(1 / rayY);
    const stepX = rayX < 0 ? -1 : 1;
    const stepY = rayY < 0 ? -1 : 1;
    let sideX = (rayX < 0 ? player.x - mapX : mapX + 1 - player.x) * deltaX;
    let sideY = (rayY < 0 ? player.y - mapY : mapY + 1 - player.y) * deltaY;
    let side = 0;
    let hit = false;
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
      hit = kindAt(map, mapX, mapY).wall;
    }
    const wallDist = hit ? Math.max(0.05, side === 0 ? sideX - deltaX : sideY - deltaY) : Infinity;
    wallDepth[x] = wallDist;
    const wallHalf = hit ? h / (2 * wallDist) : 0;
    const wallTop = horizon - wallHalf;
    const wallBottom = horizon + wallHalf;

    const wallKind = kindAt(map, mapX, mapY);
    const wallE = valueAt(field, mapX, mapY);
    const wallP = reveal(wallE, tuning);
    const wallHue = regionAt(map, mapX, mapY).hue;
    const along = side === 0 ? player.y + wallDist * rayY : player.x + wallDist * rayX;
    const wallU = quantize(along - Math.floor(along), wallP.texels);
    const shade = side === 0 ? 1 : 0.8;

    for (let y = 0; y < h; y++) {
      if (hit && y >= wallTop && y < wallBottom) {
        const v = quantize((y - wallTop) / (wallBottom - wallTop), wallP.texels);
        const src = tileColor(wallKind, wallU, v, mapX, mapY, true);
        const spec = wallP.metallic > 0 ? 0.5 + 0.5 * Math.sin((along + v) * 5 - time * 2.2) : 0;
        put(frame, x, y, applyReveal([src[0] * shade, src[1] * shade, src[2] * shade], wallP, wallHue, spec, haze(wallDist, wallE) + mistExtra(wallP, player.x + wallDist * rayX, player.y + wallDist * rayY, time, options, wallDist, 0)));
      } else if (y < horizon) {
        const t = y / horizon;
        const sky: Rgb = [lerp(SKY_TOP[0], SKY_LOW[0], t), lerp(SKY_TOP[1], SKY_LOW[1], t), lerp(SKY_TOP[2], SKY_LOW[2], t)];
        put(frame, x, y, applyReveal(sky, here, hereHue, 0, 0.35 * t));
      } else {
        // Ground: where this pixel's ray meets the floor plane.
        const rowDist = horizon / (y + 0.5 - horizon);
        const fx = player.x + rowDist * rayX;
        const fy = player.y + rowDist * rayY;
        const tx = Math.floor(fx);
        const ty = Math.floor(fy);
        const e = valueAt(field, tx, ty);
        const p = reveal(e, tuning);
        const u = quantize(fx - tx, p.texels);
        const v = quantize(fy - ty, p.texels);
        const spec = p.metallic > 0 ? 0.5 + 0.5 * Math.sin((tx + u + ty + v) * 1.7 - time * 2.2) : 0;
        put(frame, x, y, applyReveal(tileColor(kindAt(map, tx, ty), u, v, tx, ty), p, regionAt(map, tx, ty).hue, spec, haze(rowDist, e) + mistExtra(p, fx, fy, time, options, rowDist, 1)));
      }
    }
  }
  drawEntitiesFirstPerson(state, frame, wallDepth);
};

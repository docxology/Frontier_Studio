// Soft region borders. A region's signature hue is a plain number per tile; here a
// continuous position gets a hue that equals its region's away from borders and
// slides toward the neighbouring regions' hues across a few tiles at a border,
// always the short way round the hue wheel.

import type { WorldMap } from './map.ts';

/** Tiles across which a neighbour's hue begins to show: the blend ends this far from the other region. */
export const BLEND_TILES = 2;

const REACH = BLEND_TILES;

/** The signed short-way difference a to b on the hue wheel, in (-180, 180]. */
export function hueDelta(a: number, b: number): number {
  const d = (((b - a) % 360) + 540) % 360 - 180;
  return d === -180 ? 180 : d;
}

/** Moves `a` toward `b` by fraction `t` along the short arc; the result is in [0, 360). */
export function mixHue(a: number, b: number, t: number): number {
  const h = (a + hueDelta(a, b) * t) % 360;
  return h < 0 ? h + 360 : h;
}

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Per tile: 1 when some tile within REACH tiles belongs to another region, so the hue may be blended there. */
const NEAR = new WeakMap<WorldMap, Uint8Array>();

function nearBorder(map: WorldMap): Uint8Array {
  let near = NEAR.get(map);
  if (near) return near;
  const { width, height, regions } = map;
  near = new Uint8Array(width * height);
  // Mark the tiles that touch another region, then spread the mark REACH tiles each way (a square window, in two passes).
  const edge = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const r = regions[i];
      if (x + 1 < width && regions[i + 1] !== r) edge[i] = edge[i + 1] = 1;
      if (y + 1 < height && regions[i + width] !== r) edge[i] = edge[i + width] = 1;
    }
  }
  const across = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!edge[y * width + x]) continue;
      for (let k = Math.max(0, x - REACH); k <= Math.min(width - 1, x + REACH); k++) across[y * width + k] = 1;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!across[y * width + x]) continue;
      for (let k = Math.max(0, y - REACH); k <= Math.min(height - 1, y + REACH); k++) near[k * width + x] = 1;
    }
  }
  NEAR.set(map, near);
  return near;
}

/**
 * The signature hue at a continuous world position (tile units). Away from borders it is
 * the region's own hue, exactly; near one it moves toward each other region within
 * BLEND_TILES, to the halfway point on the border itself, so the hue is continuous.
 * Several regions meeting at a corner blend as a running average. Deterministic.
 */
export function hueAt(map: WorldMap, wx: number, wy: number): number {
  // A ray that never hit anything can hand in a non-finite position; it sits at the map's edge.
  if (!Number.isFinite(wx)) wx = Number.isNaN(wx) || wx < 0 ? 0 : map.width;
  if (!Number.isFinite(wy)) wy = Number.isNaN(wy) || wy < 0 ? 0 : map.height;
  const tx = Math.min(map.width - 1, Math.max(0, Math.floor(wx)));
  const ty = Math.min(map.height - 1, Math.max(0, Math.floor(wy)));
  const own = map.regions[ty * map.width + tx]!;
  const base = map.regionTable[own]!.hue;
  if (!nearBorder(map)[ty * map.width + tx]) return base;

  // The distance from the point to the nearest cell of each other region within reach.
  const closest = new Map<number, number>();
  for (let y = Math.max(0, ty - REACH); y <= Math.min(map.height - 1, ty + REACH); y++) {
    const dy = wy < y ? y - wy : wy > y + 1 ? wy - (y + 1) : 0;
    for (let x = Math.max(0, tx - REACH); x <= Math.min(map.width - 1, tx + REACH); x++) {
      const r = map.regions[y * map.width + x]!;
      if (r === own) continue;
      const dx = wx < x ? x - wx : wx > x + 1 ? wx - (x + 1) : 0;
      const d = Math.hypot(dx, dy);
      const seen = closest.get(r);
      if (d < BLEND_TILES && (seen === undefined || d < seen)) closest.set(r, d);
    }
  }
  if (closest.size === 0) return base;
  // Running weighted mean: the own region weighs 1, each neighbour up to 1 on the border.
  let hue = base;
  let total = 1;
  for (const r of [...closest.keys()].sort((a, b) => a - b)) {
    const w = smooth(1 - closest.get(r)! / BLEND_TILES);
    if (w <= 0) continue;
    total += w;
    hue = mixHue(hue, map.regionTable[r]!.hue, w / total);
  }
  return hue;
}


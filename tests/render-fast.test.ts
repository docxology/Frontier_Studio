// The renderers are written to be fast (no allocation per pixel, work hoisted out of loops), and
// the pictures must not change by one byte. These tests keep the slow, obvious versions alive
// as references (copies of the code the fast paths replaced) and compare on random inputs, exactly.

import { cameraOrigin } from '../src/render/camera.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Rgb, type Hsl, hueDelta, hslToRgb, rgbToHsl, wrap360 } from '../src/core/color.ts';
import { clamp, smoothstep } from '../src/core/math.ts';
import * as trig from '../src/core/trig.ts';
import { hash, createRng } from '../src/core/rng.ts';
import { metalGround, metalTop } from '../src/reveal/metal.ts';
import { mistExtra } from '../src/reveal/mist.ts';
import { DEFAULT_TUNING, MIST_COLOR, type RevealParams, type RevealTuning, applyReveal, quantize, reveal, revealCache } from '../src/reveal/reveal.ts';
import { ceilingPixel, haze, hasRoofs, skyAt, skyColor } from '../src/render/atmosphere.ts';
import { drawBoards } from '../src/render/billboard.ts';
import { PLANE, drawFirstPerson } from '../src/render/firstperson.ts';
import { type Frame, createFrame, put } from '../src/render/frame.ts';
import { drawFiguresTopDown } from '../src/render/figures.ts';
import { TILE_PX, drawTopDown } from '../src/render/topdown.ts';
import { tileColor } from '../src/render/textures.ts';
import { valueAt } from '../src/world/exploration.ts';
import { flatAround, sampleField } from '../src/render/sample.ts';
import { kindAt } from '../src/world/map.ts';
import { hueAt as hueAtFast, steadyHue, mixHue, BLEND_TILES } from '../src/world/regions.ts';
import type { WorldMap } from '../src/world/map.ts';
import { TILES, type TileKind } from '../src/world/tiles.ts';
import { bootFromDisk } from './support/project.ts';

// ---- Reference copies of the colour code (the allocating originals) ----

function refRgbToHsl([r, g, b]: Rgb): Hsl {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-9) return [0, 0, l];
  const s = clamp(d / (1 - Math.abs(2 * l - 1)), 0, 1);
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, s, l];
}

function refHslToRgb([h, s, l]: Hsl): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  return [r! + m, g! + m, b! + m];
}

const refHueDelta = (h: number, ref: number): number => ((((h - ref + 180) % 360) + 360) % 360) - 180;
const refMix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function refApplyReveal(source: Rgb, p: RevealParams, signatureHue: number, spec = 0, extraMist = 0): Rgb {
  const [h, s, l] = refRgbToHsl(source);
  const half = p.hueSpan / 2;
  const hue = signatureHue + clamp(refHueDelta(h, signatureHue), -half, half);
  const tintFloor = 0.3 * (1 - p.hueSpan / 360);
  const sat = Math.max(s, tintFloor) * p.saturation;
  const contrast = 0.5 + (l - 0.5) * (1 + 0.35 * p.metallic);
  const light = clamp(contrast + 0.22 * p.metallic * spec * spec, 0, 1);
  const lit = refHslToRgb([hue, clamp(sat, 0, 1), light]);
  return refMix(lit, MIST_COLOR, clamp(0.82 * p.mist + extraMist, 0, 1));
}

/** The procedural half of the original `tileColor` (kinds without drawn art). */
function refTileColor(kind: TileKind, u: number, v: number, tx: number, ty: number): Rgb {
  const n = hash(Math.floor(u * 16), Math.floor(v * 16), tx, ty);
  const r = Math.hypot(u - 0.5, v - 0.5);
  switch (kind.key) {
    case 'tree':
      return r < 0.18 ? kind.accent : refMix(kind.color, [0.06, 0.2, 0.1], r < 0.46 ? n * 0.5 : 0.85);
    case 'water':
      return refMix(kind.color, kind.accent, 0.5 + 0.5 * Math.sin((v * 3 + u + tx * 0.7) * 6.283) > 0.82 ? 0.8 : n * 0.15);
    case 'beacon':
      return r < 0.2 ? kind.accent : r < 0.4 ? kind.color : refMix([0.78, 0.66, 0.44], kind.color, n * 0.2);
    case 'tallgrass':
      return refMix(kind.color, kind.accent, Math.floor(u * 8) % 2 === 0 ? n : n * 0.3);
    default:
      return refMix(kind.color, kind.accent, n * n);
  }
}

const same = (a: readonly number[], b: readonly number[], what: string): void => {
  assert.equal(a.length, b.length, what);
  for (let i = 0; i < a.length; i++) assert.ok(Object.is(a[i], b[i]) || (a[i] === b[i]), `${what}: component ${i}: ${a[i]} vs ${b[i]}`);
};

test('rgbToHsl, hslToRgb and hueDelta equal the originals on random inputs', () => {
  const rnd = createRng(7);
  for (let i = 0; i < 20000; i++) {
    const c: [number, number, number] = [rnd(), rnd(), rnd()];
    // Grays, primaries and two-channel ties exercise the branches.
    if (i % 7 === 0) c[1] = c[0];
    if (i % 11 === 0) c[2] = c[0];
    if (i % 13 === 0) c[0] = c[1] = c[2];
    same(rgbToHsl(c), refRgbToHsl(c), 'rgbToHsl');
    const hsl: Hsl = [rnd() * 900 - 270, rnd() * 1.2 - 0.1, rnd() * 1.2 - 0.1];
    same(hslToRgb(hsl), refHslToRgb(hsl), 'hslToRgb');
    const a = rnd() * 360;
    const b = rnd() * 720 - 360;
    assert.ok(Object.is(hueDelta(a, b), refHueDelta(a, b)) || hueDelta(a, b) === refHueDelta(a, b), `hueDelta ${a} ${b}`);
  }
  // The edges of the fast path in `wrap360`.
  for (const v of [0, -0, 1e-300, -1e-300, 359.99999999999994, 360, -360, 720, -719.5, 1e-15, -1e-15, 719.9999999999999, 360 - 1e-13, Number.NaN, Infinity]) {
    assert.ok(Object.is(wrap360(v), ((v % 360) + 360) % 360) || wrap360(v) === ((v % 360) + 360) % 360, `wrap360(${v})`);
  }
  for (const hp of [5.999999999999999, 359.99999999999994]) same(hslToRgb([hp, 0.5, 0.5]), refHslToRgb([hp, 0.5, 0.5]), 'hue near the wrap');
});

test('applyReveal equals the original on random colours, tunings, hues, sheen and mist', () => {
  const rnd = createRng(11);
  const tunings: RevealTuning[] = [DEFAULT_TUNING, { ...DEFAULT_TUNING, stages: { sketch: 0.2, mono: 0.3, spectrum: 0.5, metallic: 0.7 }, hue: { from: 0.5, to: 0.7 }, metallic: { from: 0.7, to: 0.9 } }];
  for (let i = 0; i < 20000; i++) {
    const t = tunings[i % 2]!;
    const p = reveal(i % 5 === 0 ? [0, 0.15, 0.4, 0.6, 0.85, 1][i % 6]! : rnd(), t);
    const c: [number, number, number] = [rnd(), rnd(), rnd()];
    if (i % 9 === 0) c[1] = c[2] = c[0];
    const hue = rnd() * 360;
    const spec = rnd();
    const extra = rnd() * 0.6 - 0.3;
    same(applyReveal(c, p, hue, spec, extra), refApplyReveal(c, p, hue, spec, extra), 'applyReveal');
    same(applyReveal(c, p, hue), refApplyReveal(c, p, hue), 'applyReveal defaults');
  }
});

test('revealCache returns what reveal returns', () => {
  const rnd = createRng(3);
  const cached = revealCache(DEFAULT_TUNING);
  for (let i = 0; i < 5000; i++) {
    const e = i % 3 === 0 ? [0, 0.5, 1, -1, 2][i % 5]! : rnd() * 1.4 - 0.2;
    assert.deepEqual(cached(e), reveal(e));
    assert.deepEqual(cached(e), reveal(e));
  }
});

test('tileColor equals the original procedural textures', () => {
  const rnd = createRng(5);
  for (const kind of TILES) {
    for (let i = 0; i < 2000; i++) {
      const tx = Math.floor(rnd() * 90);
      const ty = Math.floor(rnd() * 90);
      const u = quantize(rnd(), 2 ** (1 + (i % 4)));
      const v = quantize(rnd(), 2 ** (1 + (i % 4)));
      same(tileColor(kind, u, v, tx, ty), refTileColor(kind, u, v, tx, ty), `tileColor ${kind.key}`);
    }
  }
});

// ---- A real map: hues, and whole frames ----

/** The original `hueAt`, with its Map and sort. */
function refHueAt(map: WorldMap, wx: number, wy: number): number {
  if (!Number.isFinite(wx)) wx = Number.isNaN(wx) || wx < 0 ? 0 : map.width;
  if (!Number.isFinite(wy)) wy = Number.isNaN(wy) || wy < 0 ? 0 : map.height;
  const tx = Math.min(map.width - 1, Math.max(0, Math.floor(wx)));
  const ty = Math.min(map.height - 1, Math.max(0, Math.floor(wy)));
  const own = map.regions[ty * map.width + tx]!;
  const base = map.regionTable[own]!.hue;
  const closest = new Map<number, number>();
  for (let y = Math.max(0, ty - BLEND_TILES); y <= Math.min(map.height - 1, ty + BLEND_TILES); y++) {
    const dy = wy < y ? y - wy : wy > y + 1 ? wy - (y + 1) : 0;
    for (let x = Math.max(0, tx - BLEND_TILES); x <= Math.min(map.width - 1, tx + BLEND_TILES); x++) {
      const r = map.regions[y * map.width + x]!;
      if (r === own) continue;
      const dx = wx < x ? x - wx : wx > x + 1 ? wx - (x + 1) : 0;
      const d = trig.length(dx, dy); // the same length the simulation's hueAt uses (src/core/trig.ts)
      const seen = closest.get(r);
      if (d < BLEND_TILES && (seen === undefined || d < seen)) closest.set(r, d);
    }
  }
  if (closest.size === 0) return base;
  const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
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

test('hueAt and steadyHue equal the original on the starter map, border or not', () => {
  const { state } = bootFromDisk('starter');
  const map = state.map;
  const rnd = createRng(9);
  let steady = 0;
  for (let i = 0; i < 30000; i++) {
    const wx = rnd() * (map.width + 4) - 2;
    const wy = rnd() * (map.height + 4) - 2;
    assert.equal(hueAtFast(map, wx, wy), refHueAt(map, wx, wy), `hueAt ${wx}, ${wy}`);
    const s = steadyHue(map, Math.floor(wx), Math.floor(wy));
    if (s === s) {
      steady++;
      assert.equal(s, refHueAt(map, wx, wy), 'a steady tile has one hue everywhere');
    }
  }
  assert.ok(steady > 1000, 'the sample reaches tiles away from borders');
  for (const [x, y] of [[Number.NaN, 3], [Infinity, -Infinity], [-Infinity, 2]] as const) assert.equal(hueAtFast(map, x, y), refHueAt(map, x, y));
});

/** A state of the starter with a field of mixed exploration, and a clock that is not zero. */
function variedState(seed: number, angle: number) {
  const { state } = bootFromDisk('starter');
  const rnd = createRng(seed);
  const v = state.field.values;
  for (let i = 0; i < v.length; i++) v[i] = rnd() < 0.15 ? 0 : rnd() < 0.15 ? 1 : rnd();
  state.time = 12.345;
  state.player.angle = angle;
  return state;
}

const bytes = (f: Frame): Buffer => Buffer.from(f.data.buffer, f.data.byteOffset, f.data.byteLength);


/** The tile colour under R-03: the two neighbouring levels of detail mixed by the fraction of the level (the allocating form of `blendDetail`). */
function refDetailColor(kind: TileKind, tx: number, ty: number, u: number, v: number, e: number, tuning: RevealTuning, p: RevealParams, face = false): Rgb {
  const level = 1 + 3 * smoothstep(tuning.texels.from, tuning.texels.to, e);
  const lo = Math.min(4, Math.floor(level));
  const frac = level - lo;
  if (!(frac > 0 && lo < 4)) return tileColor(kind, quantize(u, p.texels), quantize(v, p.texels), tx, ty, face);
  const a = tileColor(kind, quantize(u, 2 ** lo), quantize(v, 2 ** lo), tx, ty, face);
  const b = tileColor(kind, quantize(u, 2 ** (lo + 1)), quantize(v, 2 ** (lo + 1)), tx, ty, face);
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac];
}

/**
 * The reveal of a pixel: the exploration sampled between tile centres (rounded to 1/1024), with the texel count of the tile the pixel is in;
 * where the tile and its neighbours hold one value, simply the tile's own reveal.
 */
function refParams(field: ReturnType<typeof variedState>['field'], tuning: ReturnType<typeof variedState>['tuning'], tx: number, ty: number, wx: number, wy: number): { p: ReturnType<typeof reveal>; e: number } {
  const tileE = valueAt(field, tx, ty);
  const tile = reveal(tileE, tuning);
  if (flatAround(field, tx, ty)) return { p: tile, e: tileE };
  const e = sampleField(field, wx, wy);
  return { p: { ...reveal(Math.round(Math.min(1, Math.max(0, e)) * 1024) / 1024, tuning), texels: tile.texels }, e };
}

/** The original top-down per-pixel loop, over the reference colour code. */
function refTopDown(state: ReturnType<typeof variedState>, frame: Frame): void {
  const { map, field, time, tuning } = state;
  const { left, top } = cameraOrigin(state, frame.width, frame.height, TILE_PX);
  for (let py = 0; py < frame.height; py++) {
    const wy = top + (py + 0.5) / TILE_PX;
    const ty = Math.floor(wy);
    for (let px = 0; px < frame.width; px++) {
      const wx = left + (px + 0.5) / TILE_PX;
      const tx = Math.floor(wx);
      const e = valueAt(field, tx, ty);
      const { p } = refParams(field, tuning, tx, ty, wx, wy);
      const u = quantize(wx - tx, p.texels);
      const v = quantize(wy - ty, p.texels);
      const spec = p.metallic > 0 ? metalTop(kindAt(map, tx, ty), tx, ty, time, {}) : 0;
      put(frame, px, py, refApplyReveal(refDetailColor(kindAt(map, tx, ty), tx, ty, wx - tx, wy - ty, e, tuning, p), p, refHueAt(map, wx, wy), spec, mistExtra(p, wx, wy, time, {})));
    }
  }
}

test('top-down: the fast view draws the same bytes as the per-pixel reference', () => {
  for (const [seed, size] of [[1, [240, 160]], [2, [97, 61]], [3, [480, 320]]] as const) {
    const state = variedState(seed, 0);
    state.player.x += seed * 0.37;
    const fast = createFrame(size[0], size[1]);
    const slow = createFrame(size[0], size[1]);
    drawTopDown(state, fast);
    refTopDown(state, slow);
    // The view draws figures over the ground; give the reference the same pass.
    const figuresOnly = variedState(seed, 0);
    figuresOnly.player.x += seed * 0.37;
    drawTopDownFiguresOver(figuresOnly, slow);
    assert.ok(bytes(fast).equals(bytes(slow)), `top-down ${size[0]}x${size[1]} differs from the reference`);
  }
});

/** What `drawTopDown` does after the ground: the figures, else the player's dot (the same pass, called directly). */
function drawTopDownFiguresOver(state: ReturnType<typeof variedState>, frame: Frame): void {
  if (drawFiguresTopDown(state, frame, TILE_PX)) return;
  const INK: Rgb = [0.08, 0.08, 0.08];
  const PAPER: Rgb = [1, 1, 1];
  const cx = Math.floor(frame.width / 2);
  const cy = Math.floor(frame.height / 2);
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
    const d = Math.hypot(dx, dy);
    if (d <= 5) put(frame, cx + dx, cy + dy, d > 3.6 ? INK : PAPER);
  }
  const fx = Math.round(cx + Math.cos(state.player.angle) * 3);
  const fy = Math.round(cy + Math.sin(state.player.angle) * 3);
  for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) put(frame, fx + dx, fy + dy, INK);
}

/** The original first-person per-pixel loop, over the reference colour code. */
function refFirstPerson(state: ReturnType<typeof variedState>, frame: Frame): void {
  const { map, field, player, time, tuning } = state;
  const { width: w, height: h } = frame;
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const planeX = -dirY * PLANE;
  const planeY = dirX * PLANE;
  const horizon = h / 2;
  const wallDepth = new Float32Array(w);
  const options = {};
  const here = reveal(valueAt(field, Math.floor(player.x), Math.floor(player.y)), tuning);
  const hereHue = refHueAt(map, player.x, player.y);
  const sky = skyAt(map, Math.floor(player.x), Math.floor(player.y));
  const roofs = hasRoofs(map);
  for (let x = 0; x < w; x++) {
    const cam = (2 * (x + 0.5)) / w - 1;
    const rayX = dirX + planeX * cam;
    const rayY = dirY + planeY * cam;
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
    for (let i = 0; i < 64 && !hit; i++) {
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
    const wallP = hit && !flatAround(field, mapX, mapY) ? refParams(field, tuning, mapX, mapY, Math.min(map.width - 1e-6, player.x + wallDist * rayX), Math.min(map.height - 1e-6, player.y + wallDist * rayY)).p : reveal(wallE, tuning);
    const wallHue = refHueAt(map, player.x + wallDist * rayX, player.y + wallDist * rayY);
    const along = side === 0 ? player.y + wallDist * rayY : player.x + wallDist * rayX;
    const wallU = quantize(along - Math.floor(along), wallP.texels);
    const shade = side === 0 ? 1 : 0.8;
    for (let y = 0; y < h; y++) {
      if (hit && y >= wallTop && y < wallBottom) {
        const v = quantize((y - wallTop) / (wallBottom - wallTop), wallP.texels);
        const src = refDetailColor(wallKind, mapX, mapY, along - Math.floor(along), (y - wallTop) / (wallBottom - wallTop), wallE, tuning, wallP, true);
        const spec = wallP.metallic > 0 ? 0.5 + 0.5 * Math.sin((along + v) * 5 - time * 2.2) : 0;
        put(frame, x, y, refApplyReveal([src[0] * shade, src[1] * shade, src[2] * shade], wallP, wallHue, spec, haze(wallDist, wallE) + mistExtra(wallP, player.x + wallDist * rayX, player.y + wallDist * rayY, time, options, wallDist, 0)));
      } else if (y < horizon) {
        const t = y / horizon;
        const roof = roofs ? ceilingPixel(state, rayX, rayY, horizon / (horizon - y - 0.5), options) : null;
        put(frame, x, y, roof ?? refApplyReveal(skyColor(sky, t), here, hereHue, 0, 0.35 * t));
      } else {
        const rowDist = horizon / (y + 0.5 - horizon);
        const fx = player.x + rowDist * rayX;
        const fy = player.y + rowDist * rayY;
        const tx = Math.floor(fx);
        const ty = Math.floor(fy);
        const { p, e } = refParams(field, tuning, tx, ty, fx, fy);
        const tileE = valueAt(field, tx, ty);
        const u = quantize(fx - tx, p.texels);
        const v = quantize(fy - ty, p.texels);
        const spec = p.metallic > 0 ? metalGround(kindAt(map, tx, ty), fx - player.x, fy - player.y) : 0;
        put(frame, x, y, refApplyReveal(refDetailColor(kindAt(map, tx, ty), tx, ty, fx - tx, fy - ty, tileE, tuning, p), p, refHueAt(map, fx, fy), spec, haze(rowDist, e) + mistExtra(p, fx, fy, time, options, rowDist, 1)));
      }
    }
  }
  drawBoards(state, frame, wallDepth, options);
}

test('first person: the fast view draws the same bytes as the per-pixel reference', () => {
  for (const [seed, angle, size] of [[1, 0, [320, 200]], [2, 1.9, [101, 67]], [3, 4.2, [640, 400]], [4, 3.1, [64, 40]]] as const) {
    const state = variedState(seed, angle);
    const fast = createFrame(size[0], size[1]);
    const slow = createFrame(size[0], size[1]);
    drawFirstPerson(state, fast);
    refFirstPerson(state, slow);
    assert.ok(bytes(fast).equals(bytes(slow)), `first person ${size[0]}x${size[1]} at angle ${angle} differs from the reference`);
  }
});

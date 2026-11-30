// Changes of detail without popping (R-03).
//
// `reveal(e).texels` is a power of two from 2 to 16 and steps when the continuous detail level
// 1 + 3 * smoothstep(texels ramp) crosses a half. Drawn straight, a tile snaps from a coarse
// picture to a finer one in a single frame. This module keeps the level continuous: a tile is
// drawn from the two neighbouring powers of two, mixed by the fractional part of the level
// ("blend"), or, for a hard-pixel look, by an ordered dither that picks one of the two per
// pixel with the same fraction ("dither"). Every view calls `blendDetail`, so they cannot differ.
// At a whole level the fraction is 0 and the result is the plain quantized sample, as before.
// Pure: no browser globals, no allocation per pixel.

import { smoothstep } from '../core/math.ts';
import { type RevealTuning, quantize } from './reveal.ts';

export type DetailMode = 'blend' | 'dither';
export const DETAIL_MODES: readonly DetailMode[] = ['blend', 'dither'];

/** The two neighbouring levels of detail around a tile's exploration, and how far toward the finer one it sits. */
export interface Detail {
  /** Texels along a tile edge of the coarser level (2, 4 or 8; 16 when `w` is 0 at full detail). */
  a: number;
  /** Texels of the finer level (twice `a`, or `a` itself when `w` is 0). */
  b: number;
  /** Weight of the finer level, 0 to 1 (exclusive of 1: a whole level is stored as `a` with `w` 0). */
  w: number;
  dither: boolean;
}

export const createDetail = (): Detail => ({ a: 16, b: 16, w: 0, dither: false });

/** The continuous detail level, 1 (2 texels) to 4 (16 texels); `reveal().texels` is 2 ** round of this. */
export const detailLevel = (e: number, tuning: RevealTuning): number => 1 + 3 * smoothstep(tuning.texels.from, tuning.texels.to, e);

/** Fills `out` for exploration `e`. Writes no new object. */
export function detailInto(out: Detail, e: number, tuning: RevealTuning): Detail {
  const level = detailLevel(e, tuning);
  const lo = Math.min(4, Math.floor(level));
  const frac = level - lo;
  out.a = 2 ** lo;
  out.b = frac > 0 && lo < 4 ? 2 ** (lo + 1) : out.a;
  out.w = out.b === out.a ? 0 : frac;
  out.dither = tuning.detail === 'dither';
  return out;
}

export const detailAt = (e: number, tuning: RevealTuning): Detail => detailInto(createDetail(), e, tuning);

/** Colour of a tile at a quantized (u, v), written into `out`. */
export type Sampler = (out: Float64Array, u: number, v: number) => void;

/** 4 by 4 ordered-dither thresholds, (k + 0.5) / 16, so a weight of 0 never picks the finer level and a weight near 1 nearly always does. */
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((k) => (k + 0.5) / 16);

const OTHER = new Float64Array(3);

/**
 * The colour of a tile at the continuous position (u, v) in [0, 1) under `d`. Only for a tile with
 * `d.w` above 0 (otherwise the caller's own quantized sample is already right). Blend mixes the
 * samples of both levels by `d.w`; dither takes one of them, the finer when `d.w` beats the
 * threshold at the pixel's place on a 16-by-16 lattice over the tile.
 */
export function blendDetail(out: Float64Array, d: Detail, u: number, v: number, sample: Sampler): void {
  if (d.dither) {
    const finer = d.w > BAYER[((Math.floor(v * 16) & 3) << 2) | (Math.floor(u * 16) & 3)]!;
    const t = finer ? d.b : d.a;
    sample(out, quantize(u, t), quantize(v, t));
    return;
  }
  sample(out, quantize(u, d.a), quantize(v, d.a));
  sample(OTHER, quantize(u, d.b), quantize(v, d.b));
  out[0] = out[0]! + (OTHER[0]! - out[0]!) * d.w;
  out[1] = out[1]! + (OTHER[1]! - out[1]!) * d.w;
  out[2] = out[2]! + (OTHER[2]! - out[2]!) * d.w;
}

/** The coverage of a thing at a quantized (u, v), 0 where it is see-through and 1 where it is solid, with its colour written into `out` wherever the coverage is above 0. */
export type CoverageSampler = (out: Float64Array, u: number, v: number) => number;

const OTHER_COVER = new Float64Array(3);

/**
 * `blendDetail` for a thing with see-through parts (a sprite on a board): the same two levels and the same weight, so a
 * thing changes detail as smoothly as the ground under it. Returns how much of the pixel the thing covers, from 0 to 1.
 * A pixel solid at both levels takes `blendDetail`'s colour exactly; where only one level is solid the coverage is the
 * weighted share (so the outline grows in or out with the weight instead of snapping) and the colour is that level's.
 * In dither mode one level is picked per pixel, as `blendDetail` does, and its own coverage is returned.
 */
export function blendCoverage(out: Float64Array, d: Detail, u: number, v: number, sample: CoverageSampler): number {
  if (d.dither) {
    const finer = d.w > BAYER[((Math.floor(v * 16) & 3) << 2) | (Math.floor(u * 16) & 3)]!;
    const t = finer ? d.b : d.a;
    return sample(out, quantize(u, t), quantize(v, t));
  }
  const ca = sample(out, quantize(u, d.a), quantize(v, d.a));
  const cb = sample(OTHER_COVER, quantize(u, d.b), quantize(v, d.b));
  if (ca === 1 && cb === 1) {
    out[0] = out[0]! + (OTHER_COVER[0]! - out[0]!) * d.w;
    out[1] = out[1]! + (OTHER_COVER[1]! - out[1]!) * d.w;
    out[2] = out[2]! + (OTHER_COVER[2]! - out[2]!) * d.w;
    return 1;
  }
  const wa = (1 - d.w) * ca;
  const wb = d.w * cb;
  const total = wa + wb;
  if (total <= 0) return 0;
  out[0] = (out[0]! * wa + OTHER_COVER[0]! * wb) / total;
  out[1] = (out[1]! * wa + OTHER_COVER[1]! * wb) / total;
  out[2] = (out[2]! * wa + OTHER_COVER[2]! * wb) / total;
  return total;
}

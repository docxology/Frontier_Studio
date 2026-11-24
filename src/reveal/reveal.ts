// The reveal contract: how much a place has been explored decides how it looks.
//
// Every view (top-down, first-person, menus, and later audio) reads the same
// exploration value e in [0, 1] and passes its colours through the same two
// functions. A view may not invent its own ramp. docs/REVEAL.md is the prose
// version; tests/reveal.test.ts holds the invariants.

import { clamp, smoothstep } from '../core/math.ts';
import { type Rgb, hslToRgb, hueDelta, mix, rgbToHsl } from '../core/color.ts';

/** Stage names and the exploration value each one starts at, in order. */
export const REVEAL_STAGES = [
  { name: 'unseen', from: 0 },
  { name: 'sketch', from: 0.15 },
  { name: 'mono', from: 0.4 },
  { name: 'spectrum', from: 0.6 },
  { name: 'metallic', from: 0.85 },
] as const;

export type RevealStage = (typeof REVEAL_STAGES)[number]['name'];

/**
 * Walking and looking alone lift a tile no higher than this: sharp, clear, one colour.
 * It sits just short of the Spectrum stage, so a tile known only by sight is named Mono.
 */
export const SIGHT_CAP = REVEAL_STAGES[3].from - 1 / 512;

export interface RevealParams {
  readonly stage: RevealStage;
  /** Texels along one tile edge: a power of two from 2 (coarse) to 16 (full). */
  readonly texels: number;
  /** 1 is fully veiled, 0 is clear. */
  readonly mist: number;
  /** 0 is gray, 1 is the source saturation. */
  readonly saturation: number;
  /** Degrees of the hue wheel open around the region's signature hue: 0 is one colour, 360 is all of them. */
  readonly hueSpan: number;
  /** 0 is matte, 1 is full sheen. */
  readonly metallic: number;
}

export const MIST_COLOR: Rgb = [0.79, 0.79, 0.79];

export function stageOf(e: number): RevealStage {
  let name: RevealStage = REVEAL_STAGES[0].name;
  for (const s of REVEAL_STAGES) if (e >= s.from) name = s.name;
  return name;
}

export function reveal(exploration: number): RevealParams {
  const e = clamp(exploration, 0, 1);
  return {
    stage: stageOf(e),
    texels: 2 ** Math.round(1 + 3 * smoothstep(0, 0.4, e)),
    mist: 1 - smoothstep(0, 0.45, e),
    saturation: smoothstep(0.3, 0.55, e),
    hueSpan: 360 * smoothstep(0.6, 0.85, e),
    metallic: smoothstep(0.85, 1, e),
  };
}

/** Snap a coordinate in [0, 1) to the centre of its texel, so coarse stages draw in blocks. */
export const quantize = (u: number, texels: number): number => (Math.floor(u * texels) + 0.5) / texels;

/**
 * Pass a full-colour source through the reveal.
 * `signatureHue` is the hue of the region the tile belongs to.
 * `spec` in [0, 1] is the view's highlight term, used only by the metallic stage.
 * `extraMist` in [0, 1] is the view's own veil, such as distance in first person.
 */
export function applyReveal(source: Rgb, p: RevealParams, signatureHue: number, spec = 0, extraMist = 0): Rgb {
  const [h, s, l] = rgbToHsl(source);
  const half = p.hueSpan / 2;
  const hue = signatureHue + clamp(hueDelta(h, signatureHue), -half, half);
  // While only one hue is open, grays are tinted with it so the single colour reads everywhere.
  const tintFloor = 0.3 * (1 - p.hueSpan / 360);
  const sat = Math.max(s, tintFloor) * p.saturation;
  const contrast = 0.5 + (l - 0.5) * (1 + 0.35 * p.metallic);
  const light = clamp(contrast + 0.22 * p.metallic * spec * spec, 0, 1);
  const lit = hslToRgb([hue, clamp(sat, 0, 1), light]);
  return mix(lit, MIST_COLOR, clamp(0.82 * p.mist + extraMist, 0, 1));
}

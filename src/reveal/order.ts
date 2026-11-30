// The order in which a region's colours arrive, and the tint of its mist (R-04).
//
// `reveal()` says how wide the hue window is (`hueSpan`, 0 to 360 degrees). This file says
// which hues that window holds. A region's `order` is turned once into a `PalettePlan`: a
// list of pieces of the wheel, opened one after another, each growing from its start in
// its own direction. At span s the plan has opened s degrees in total, so
//   - the open set always holds the signature hue (a point at the origin is always open),
//   - the open set only grows as s grows (earlier pieces are whole before later ones start),
//   - at 360 degrees every piece is whole and the pieces tile the wheel: all hues are open.
// `snapHue` moves a source hue to the nearest open hue, as the old window did. Mode `both`
// is the old symmetric window and takes no plan at all, so a region with default order and
// no mist draws exactly as it always did. docs/REVEAL.md, section "Region palettes".

import { type Rgb, hslToRgbInto, wrap360 } from '../core/color.ts';
import type { HueBand, RegionMist, RegionOrder } from '../core/palette.ts';
import type { RevealParams } from './reveal.ts';

/** A piece of the wheel: `len` degrees opened from `start` (degrees from the origin) upward (`dir` 1) or downward (`dir` -1). */
export interface Piece {
  readonly start: number;
  readonly len: number;
  readonly dir: 1 | -1;
}

/** What a region's order and mist add to a tile's reveal. Built once per region by `planFor`. */
export interface PalettePlan {
  /** Pieces in opening order; absent means the symmetric window (mode both). */
  readonly pieces?: readonly Piece[];
  /** True when pieces are measured from the signature hue (clockwise, counter); false when they are absolute hues (bands). */
  readonly fromSignature: boolean;
  /** The colour the mist leans toward, and how far at full saturation. */
  readonly tint?: Rgb;
  readonly tintStrength: number;
}

/** Lightness of the tint colour: that of the shared mist gray, so a tint changes hue and nothing else. */
export const TINT_LIGHTNESS = 0.79;
const TINT_SATURATION = 0.55;

type Interval = readonly [number, number];

/** The linear pieces of an arc from `from` upward to `to`, wrapping past 360. */
function arcIntervals(band: HueBand): Interval[] {
  return band.from < band.to ? [[band.from, band.to]] : [[band.from, 360], [0, band.to]];
}

/** What is left of [a, b) once every taken interval is removed, in order. */
function subtract(a: number, b: number, taken: readonly Interval[]): Interval[] {
  let rest: Interval[] = [[a, b]];
  for (const [ta, tb] of taken) {
    const next: Interval[] = [];
    for (const [ra, rb] of rest) {
      if (tb <= ra || ta >= rb) next.push([ra, rb]);
      else {
        if (ta > ra) next.push([ra, ta]);
        if (tb < rb) next.push([tb, rb]);
      }
    }
    rest = next;
  }
  return rest;
}

/** The pieces of a list of bands: each band in turn (whatever an earlier one holds is skipped), then what no band names, clockwise from the last band's end. */
export function bandPieces(bands: readonly HueBand[]): Piece[] {
  const taken: Interval[] = [];
  const pieces: Piece[] = [];
  for (const band of bands) {
    for (const [a, b] of arcIntervals(band)) {
      for (const [ra, rb] of subtract(a, b, taken)) pieces.push({ start: ra, len: rb - ra, dir: 1 });
      taken.push([a, b]);
    }
  }
  const lastEnd = bands.length > 0 ? bands[bands.length - 1]!.to : 0;
  const gaps = subtract(0, 360, taken);
  gaps.sort((p, q) => wrap360(p[0] - lastEnd) - wrap360(q[0] - lastEnd));
  for (const [a, b] of gaps) pieces.push({ start: a, len: b - a, dir: 1 });
  return pieces;
}

const PLANS = new WeakMap<object, PalettePlan | null>();

/** The plan for a region's order and mist, or null when both are default (nothing to change). Memoized per region object. */
export function planFor(region: { readonly order?: RegionOrder; readonly mist?: RegionMist }): PalettePlan | null {
  const known = PLANS.get(region);
  if (known !== undefined) return known;
  const plan = buildPlan(region.order, region.mist);
  PLANS.set(region, plan);
  return plan;
}

export function buildPlan(order: RegionOrder | undefined, mist: RegionMist | undefined): PalettePlan | null {
  const mode = order?.mode ?? 'both';
  const tinted = mist !== undefined && mist.strength > 0;
  if (mode === 'both' && !tinted) return null;
  let pieces: Piece[] | undefined;
  if (mode === 'clockwise') pieces = [{ start: 0, len: 360, dir: 1 }];
  else if (mode === 'counter') pieces = [{ start: 0, len: 360, dir: -1 }];
  else if (mode === 'bands' && order?.bands !== undefined) pieces = bandPieces(order.bands);
  let tint: Rgb | undefined;
  if (tinted) {
    const out: [number, number, number] = [0, 0, 0];
    hslToRgbInto(out, mist.hue, TINT_SATURATION, TINT_LIGHTNESS);
    tint = out;
  }
  return { ...(pieces ? { pieces } : {}), fromSignature: mode === 'clockwise' || mode === 'counter', ...(tint ? { tint } : {}), tintStrength: tinted ? mist.strength : 0 };
}

/**
 * The open set of a plan at `span` degrees, as arcs `[from, length]` of absolute hues, for a
 * signature hue `sig`. Always begins with the signature as a zero-length arc. Allocates:
 * for tests and tools; `snapHue` is the per-pixel form.
 */
export function openArcs(plan: PalettePlan, sig: number, span: number): Array<[number, number]> {
  const arcs: Array<[number, number]> = [[wrap360(sig), 0]];
  let left = Math.max(0, Math.min(360, span));
  const origin = plan.fromSignature ? sig : 0;
  for (const piece of plan.pieces ?? []) {
    if (left <= 0) break;
    const g = Math.min(piece.len, left);
    left -= g;
    arcs.push(piece.dir === 1 ? [wrap360(origin + piece.start), g] : [wrap360(origin + piece.start - g), g]);
  }
  return arcs;
}

/**
 * The hue to draw for source hue `h`: itself when it lies in the open set, else the nearest
 * hue of the open set (the nearer edge of the arc it fell beside). No allocation. A plan
 * without pieces is not handled here; the caller keeps the symmetric window for it.
 */
export function snapHue(plan: PalettePlan, h: number, sig: number, span: number): number {
  if (span >= 360) return h;
  const origin = plan.fromSignature ? sig : 0;
  const d = wrap360(h - origin);
  const sd = wrap360(sig - origin);
  // The signature is always open: the nearest point so far is the signature itself.
  const ds = wrap360(d - sd);
  let best = ds < 360 - ds ? ds : 360 - ds;
  let target = sig;
  if (best === 0) return h;
  let left = span;
  const pieces = plan.pieces!;
  for (let i = 0; i < pieces.length && left > 0; i++) {
    const piece = pieces[i]!;
    const g = piece.len < left ? piece.len : left;
    left -= g;
    const a = piece.dir === 1 ? piece.start : piece.start - g;
    const rel = wrap360(d - a);
    if (rel <= g) return h;
    const toEnd = rel - g;
    const toStart = 360 - rel;
    if (toEnd < best) {
      best = toEnd;
      target = origin + a + g;
    }
    if (toStart < best) {
      best = toStart;
      target = origin + a;
    }
  }
  return wrap360(target);
}

/** What a thing needs of its region to take the region's palette: the optional `order` and `mist` of a region record. */
export interface PaletteRegion {
  readonly order?: RegionOrder;
  readonly mist?: RegionMist;
}

const DERIVED = new WeakMap<RevealParams, WeakMap<PalettePlan, RevealParams>>();

/**
 * The reveal of a tile with its region's palette attached. A region with the default order
 * and no mist tint gets `p` back untouched (the same object), so it draws as it always did;
 * otherwise a copy carrying the plan, memoized so a view asking per tile allocates nothing
 * after the first time.
 */
export function withPalette(p: RevealParams, region: PaletteRegion): RevealParams {
  if (region.order === undefined && region.mist === undefined) return p;
  const plan = planFor(region);
  if (plan === null) return p;
  let byPlan = DERIVED.get(p);
  if (byPlan === undefined) {
    byPlan = new WeakMap();
    DERIVED.set(p, byPlan);
  }
  let derived = byPlan.get(plan);
  if (derived === undefined) {
    derived = { ...p, palette: plan };
    byPlan.set(plan, derived);
  }
  return derived;
}

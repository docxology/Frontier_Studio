// The golden table of the reveal contract: reveal(e) at 101 points, applyReveal on a fixed colour set,
// and the sight cap. tests/reveal.golden.json holds the stored copy; tools/reveal-golden.mjs rewrites it.

import type { Rgb } from '../../src/core/color.ts';
import { DEFAULT_TUNING, type RevealParams, type RevealTuning, applyReveal, reveal, sightCap } from '../../src/reveal/reveal.ts';

export const REVEAL_GOLDEN = new URL('../reveal.golden.json', import.meta.url);

export interface ApplyRow {
  readonly source: Rgb;
  readonly e: number;
  readonly hue: number;
  readonly spec: number;
  readonly extraMist: number;
  readonly out: Rgb;
}

export interface RevealTable {
  readonly sightCap: number;
  readonly reveal: readonly ({ readonly e: number } & RevealParams)[];
  readonly apply: readonly ApplyRow[];
}

const COLOURS: readonly Rgb[] = [[0.9, 0.2, 0.1], [0.2, 0.7, 0.3], [0.1, 0.3, 0.9], [0.9, 0.8, 0.2], [0.5, 0.5, 0.5], [0.05, 0.05, 0.05], [0.95, 0.95, 0.95], [0.6, 0.3, 0.7]];
const LEVELS: readonly number[] = [0, 0.2, 0.35, 0.5, 0.58, 0.7, 0.9, 1];
const HUES: readonly number[] = [30, 200];
const LIGHTS: readonly (readonly [number, number])[] = [[0, 0], [0.7, 0.25]];

/** The table for a tuning; the stored file holds it for DEFAULT_TUNING. */
export function revealTable(tuning: RevealTuning = DEFAULT_TUNING): RevealTable {
  const rows = Array.from({ length: 101 }, (_, i) => ({ e: i / 100, ...reveal(i / 100, tuning) }));
  const apply: ApplyRow[] = [];
  for (const source of COLOURS) {
    for (const e of LEVELS) {
      for (const hue of HUES) {
        for (const [spec, extraMist] of LIGHTS) apply.push({ source, e, hue, spec, extraMist, out: applyReveal(source, reveal(e, tuning), hue, spec, extraMist) });
      }
    }
  }
  return { sightCap: sightCap(tuning), reveal: rows, apply };
}

const TOLERANCE = 1e-9;

/** Every place `table` differs from `stored`, as sentences; an empty list means they agree. */
export function diffTables(table: RevealTable, stored: RevealTable): string[] {
  const out: string[] = [];
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= TOLERANCE;
  if (!near(table.sightCap, stored.sightCap)) out.push(`the sight cap is ${table.sightCap}, the table says ${stored.sightCap}`);
  if (table.reveal.length !== stored.reveal.length) out.push(`reveal has ${table.reveal.length} rows, the table has ${stored.reveal.length}`);
  stored.reveal.forEach((want, i) => {
    const got = table.reveal[i];
    if (!got) return;
    for (const key of ['texels', 'mist', 'saturation', 'hueSpan', 'metallic'] as const) {
      if (!near(got[key], want[key])) out.push(`reveal(${want.e}).${key} is ${got[key]}, the table says ${want[key]}`);
    }
    if (got.stage !== want.stage) out.push(`reveal(${want.e}).stage is ${got.stage}, the table says ${want.stage}`);
  });
  if (table.apply.length !== stored.apply.length) out.push(`applyReveal has ${table.apply.length} rows, the table has ${stored.apply.length}`);
  stored.apply.forEach((want, i) => {
    const got = table.apply[i];
    if (got && !got.out.every((c, k) => near(c, want.out[k]!))) {
      out.push(`applyReveal([${want.source}], e ${want.e}, hue ${want.hue}, spec ${want.spec}, mist ${want.extraMist}) gives [${got.out}], the table says [${want.out}]`);
    }
  });
  return out;
}

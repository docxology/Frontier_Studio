import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hslToRgb, rgbToHsl, wrap360 } from '../src/core/color.ts';
import type { RegionOrder } from '../src/core/palette.ts';
import { TINT_LIGHTNESS, bandPieces, buildPlan, openArcs, snapHue, withPalette } from '../src/reveal/order.ts';
import { MIST_COLOR, applyReveal, reveal } from '../src/reveal/reveal.ts';

const SIG = 100;
const ORDERS: Record<string, RegionOrder> = {
  clockwise: { mode: 'clockwise' },
  counter: { mode: 'counter' },
  bands: { mode: 'bands', bands: [{ from: 300, to: 340 }, { from: 20, to: 80 }, { from: 330, to: 30 }] },
  'bands across zero': { mode: 'bands', bands: [{ from: 350, to: 20 }] },
  'band holding the signature': { mode: 'bands', bands: [{ from: 90, to: 200 }] },
};
const spans = Array.from({ length: 73 }, (_, i) => i * 5);
const hues = Array.from({ length: 360 }, (_, i) => i + 0.25);

const lengthOf = (arcs: Array<[number, number]>): number => arcs.reduce((n, a) => n + a[1], 0);
function holds(arcs: Array<[number, number]>, h: number): boolean {
  return arcs.some(([from, len]) => wrap360(h - from) <= len + 1e-9);
}

for (const [name, order] of Object.entries(ORDERS)) {
  test(`order ${name}: the open set holds the signature, only grows, and ends at the full wheel`, () => {
    const plan = buildPlan(order, undefined)!;
    let before: Array<[number, number]> = [];
    for (const span of spans) {
      const arcs = openArcs(plan, SIG, span);
      assert.ok(holds(arcs, SIG), `signature open at ${span}`);
      for (const h of hues) if (holds(before, h)) assert.ok(holds(arcs, h), `hue ${h} stays open at ${span}`);
      assert.ok(lengthOf(arcs) <= span + 1e-9 && lengthOf(arcs) >= Math.min(span, 360) - 1e-9, `${span} degrees opened at span ${span}`);
      before = arcs;
    }
    for (const h of hues) assert.ok(holds(before, h), `hue ${h} open at 360`);
  });

  test(`order ${name}: a hue is drawn as itself when open and otherwise as an open hue; at span 0 only the signature shows`, () => {
    const plan = buildPlan(order, undefined)!;
    for (const span of spans) {
      const arcs = openArcs(plan, SIG, span);
      for (const h of hues) {
        const out = snapHue(plan, h, SIG, span);
        assert.ok(holds(arcs, out), `output ${out} open for ${h} at ${span}`);
        if (holds(arcs, h)) assert.ok(Math.abs(wrap360(out - h + 180) - 180) < 1e-9, `${h} open at ${span} is kept`);
      }
    }
    for (const h of hues) assert.equal(snapHue(plan, h, SIG, 0), SIG);
  });
}

test('clockwise opens hues above the signature first and counter those below', () => {
  const cw = buildPlan({ mode: 'clockwise' }, undefined)!;
  const ccw = buildPlan({ mode: 'counter' }, undefined)!;
  assert.deepEqual(openArcs(cw, 100, 60), [[100, 0], [100, 60]]);
  assert.deepEqual(openArcs(ccw, 100, 60), [[100, 0], [40, 60]]);
  assert.equal(snapHue(cw, 150, 100, 60), 150);
  assert.equal(snapHue(cw, 90, 100, 60), 100);
  assert.equal(snapHue(ccw, 70, 100, 60), 70);
  assert.equal(snapHue(ccw, 110, 100, 60), 100);
});

test('bands open one after another in the listed order, then what no band names', () => {
  const pieces = bandPieces([{ from: 300, to: 340 }, { from: 20, to: 80 }]);
  assert.deepEqual(pieces.slice(0, 2), [{ start: 300, len: 40, dir: 1 }, { start: 20, len: 60, dir: 1 }]);
  assert.equal(pieces.reduce((n, p) => n + p.len, 0), 360);
  const plan = buildPlan({ mode: 'bands', bands: [{ from: 300, to: 340 }, { from: 20, to: 80 }] }, undefined)!;
  assert.equal(snapHue(plan, 320, 100, 30), 320);
  assert.ok(holds(openArcs(plan, 100, 40), 330), 'the first band is whole after its own length');
  assert.ok(!holds(openArcs(plan, 100, 40), 50), 'the second band waits');
  assert.ok(holds(openArcs(plan, 100, 100), 50), 'then the second opens');
});

test('a band that wraps past 360 and bands that overlap leave no gap and no double count', () => {
  const pieces = bandPieces([{ from: 350, to: 20 }, { from: 10, to: 30 }]);
  assert.equal(pieces.reduce((n, p) => n + p.len, 0), 360);
  assert.deepEqual(pieces.slice(0, 3), [{ start: 350, len: 10, dir: 1 }, { start: 0, len: 20, dir: 1 }, { start: 20, len: 10, dir: 1 }]);
});

test('mode both and no tint add nothing: the reveal comes back as the same object', () => {
  const p = reveal(0.9);
  assert.equal(buildPlan({ mode: 'both' }, undefined), null);
  assert.equal(buildPlan(undefined, { hue: 10, strength: 0 }), null);
  assert.equal(withPalette(p, {}), p);
  assert.equal(withPalette(p, { order: { mode: 'both' } }), p);
  assert.notEqual(withPalette(p, { order: { mode: 'clockwise' } }), p);
});

test('withPalette is memoized per region and leaves the reveal numbers alone', () => {
  const region = { order: { mode: 'clockwise' } as RegionOrder };
  const p = reveal(0.7);
  const a = withPalette(p, region);
  assert.equal(withPalette(p, region), a);
  const { palette: _palette, ...rest } = a;
  assert.deepEqual(rest, p);
});

test('applyReveal: a symmetric region and a one-way region differ only past Mono', () => {
  const red = [0.9, 0.1, 0.1] as const;
  const both = (e: number) => applyReveal([...red], reveal(e), SIG);
  const cw = (e: number) => applyReveal([...red], withPalette(reveal(e), { order: { mode: 'clockwise' } }), SIG);
  for (const e of [0, 0.3, 0.5, 0.59]) assert.deepEqual(cw(e), both(e), `e ${e}`);
  // Red is 0 degrees: below the signature (100). Clockwise holds it back until the span has run almost round.
  const mid = reveal(0.72);
  const hueOf = (rgb: readonly number[]) => rgbToHsl([rgb[0]!, rgb[1]!, rgb[2]!])[0];
  const symmetric = hueOf(applyReveal([...red], mid, SIG));
  const oneWay = hueOf(applyReveal([...red], withPalette(mid, { order: { mode: 'clockwise' } }), SIG));
  const offset = (h: number) => wrap360(h - SIG);
  assert.ok(offset(symmetric) > 180, 'symmetric: red lands on the nearer, lower edge of the window');
  assert.ok(offset(oneWay) <= 190, 'clockwise: red lands inside the arc that runs upward from the signature');
});

test('mist tint: none where saturation is zero, growing with saturation, bounded by its strength', () => {
  const tinted = { mist: { hue: 200, strength: 0.3 } };
  const gray = withPalette(reveal(0.1), tinted);
  assert.deepEqual(applyReveal([0.4, 0.5, 0.3], gray, SIG), applyReveal([0.4, 0.5, 0.3], reveal(0.1), SIG));
  const tintAt = (e: number): number => {
    const p = withPalette(reveal(e), tinted);
    // A fully veiled stand-in: take the mist share alone by hand-making a params object with mist 1.
    const veiled = { ...p, mist: 1 };
    const out = applyReveal([0.5, 0.5, 0.5], veiled, SIG, 0, 1);
    return Math.hypot(out[0] - MIST_COLOR[0], out[1] - MIST_COLOR[1], out[2] - MIST_COLOR[2]);
  };
  assert.equal(tintAt(0.2), 0);
  assert.ok(tintAt(0.4) > 0);
  assert.ok(tintAt(0.55) >= tintAt(0.4));
  const target = hslToRgb([200, 0.55, TINT_LIGHTNESS]);
  assert.ok(tintAt(1) <= Math.hypot(target[0] - MIST_COLOR[0], target[1] - MIST_COLOR[1], target[2] - MIST_COLOR[2]) * 0.3 + 1e-9);
  assert.ok(Math.abs(TINT_LIGHTNESS - rgbToHsl(MIST_COLOR)[2]) < 0.01);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Rgb, chroma, hueDelta, rgbToHsl } from '../src/core/color.ts';
import { REVEAL_STAGES, SIGHT_CAP, applyReveal, reveal, stageOf } from '../src/reveal/reveal.ts';

const SAMPLES: Rgb[] = [[0.9, 0.2, 0.1], [0.2, 0.7, 0.3], [0.1, 0.3, 0.9], [0.9, 0.8, 0.2], [0.5, 0.5, 0.5], [0.05, 0.05, 0.05]];
const steps = Array.from({ length: 101 }, (_, i) => i / 100);

test('the ramp only ever moves one way as exploration grows', () => {
  for (let i = 1; i < steps.length; i++) {
    const a = reveal(steps[i - 1]!);
    const b = reveal(steps[i]!);
    assert.ok(b.texels >= a.texels, `texels at ${steps[i]}`);
    assert.ok(b.mist <= a.mist, `mist at ${steps[i]}`);
    assert.ok(b.saturation >= a.saturation, `saturation at ${steps[i]}`);
    assert.ok(b.hueSpan >= a.hueSpan, `hueSpan at ${steps[i]}`);
    assert.ok(b.metallic >= a.metallic, `metallic at ${steps[i]}`);
  }
});

test('the two ends of the ramp are fixed', () => {
  assert.deepEqual(reveal(0), { stage: 'unseen', texels: 2, mist: 1, saturation: 0, hueSpan: 0, metallic: 0 });
  assert.deepEqual(reveal(1), { stage: 'metallic', texels: 16, mist: 0, saturation: 1, hueSpan: 360, metallic: 1 });
  assert.deepEqual(reveal(-3), reveal(0));
  assert.deepEqual(reveal(7), reveal(1));
});

test('the order is resolution and clearing, then one colour, then all colours, then metal', () => {
  for (const e of steps) {
    const p = reveal(e);
    if (p.saturation > 0) assert.equal(p.texels >= 8, true, `colour before sharpness at ${e}`);
    if (p.hueSpan > 0) assert.equal(p.saturation, 1, `a second hue before the first is full at ${e}`);
    if (p.hueSpan > 0) assert.equal(p.mist, 0, `a second hue inside the mist at ${e}`);
    if (p.metallic > 0) assert.equal(p.hueSpan, 360, `metal before the full wheel at ${e}`);
  }
});

test('stages start where the table says and come in order', () => {
  for (let i = 0; i < REVEAL_STAGES.length; i++) {
    const s = REVEAL_STAGES[i]!;
    assert.equal(stageOf(s.from), s.name);
    if (i > 0) assert.equal(stageOf(s.from - 1e-6), REVEAL_STAGES[i - 1]!.name);
  }
});

test('sight alone ends at one full colour', () => {
  const p = reveal(SIGHT_CAP);
  assert.equal(p.stage, 'mono');
  assert.equal(stageOf(Math.fround(SIGHT_CAP)), 'mono', 'as stored in the field');
  assert.equal(p.hueSpan, 0);
  assert.equal(p.saturation, 1);
  assert.equal(p.metallic, 0);
});

test('unexplored ground is exactly gray, whatever the source colour', () => {
  for (const e of [0, 0.1, 0.2, 0.3]) for (const c of SAMPLES) assert.ok(chroma(applyReveal(c, reveal(e), 200)) < 1e-9, `chroma at ${e}`);
});

test('in the one-colour stages every coloured pixel carries the signature hue', () => {
  for (const hue of [24, 128, 208, 300]) {
    for (const e of [0.45, 0.5, 0.6]) {
      for (const c of SAMPLES) {
        const out = applyReveal(c, reveal(e), hue);
        if (chroma(out) < 0.01) continue;
        assert.ok(Math.abs(hueDelta(rgbToHsl(out)[0], hue)) < 1, `hue ${hue} at ${e}`);
      }
    }
  }
});

test('fully explored and matte, a colour comes through unchanged', () => {
  const p = { ...reveal(1), metallic: 0 };
  for (const c of SAMPLES) applyReveal(c, p, 128).forEach((v, i) => assert.ok(Math.abs(v - c[i]!) < 1e-6));
});

test('metal only ever adds light where the view reports a highlight', () => {
  const p = reveal(1);
  for (const c of SAMPLES) {
    const dull = rgbToHsl(applyReveal(c, p, 128, 0))[2];
    const lit = rgbToHsl(applyReveal(c, p, 128, 1))[2];
    assert.ok(lit >= dull);
  }
});

// ---- The golden table and the tuning ----------------------------------------

import { readFileSync } from 'node:fs';
import { REVEAL_GOLDEN, diffTables, revealTable } from './golden/reveal-table.ts';
import { DEFAULT_TUNING, type RevealTuning, checkTuning, sightCap } from '../src/reveal/reveal.ts';

const stored = JSON.parse(readFileSync(REVEAL_GOLDEN, 'utf8'));

test('golden: the reveal curves and applyReveal match the stored table (regenerate on purpose with node tools/reveal-golden.mjs --record)', () => {
  assert.equal(stored.reveal.length, 101);
  assert.deepEqual(diffTables(revealTable(), stored), []);
  assert.equal(sightCap(), SIGHT_CAP);
});

/** Every number in a tuning, as a path and a way to build a copy with that number nudged. */
function leaves(t: RevealTuning): { path: string; nudge: (d: number) => RevealTuning }[] {
  const out: { path: string; nudge: (d: number) => RevealTuning }[] = [];
  for (const [k, v] of Object.entries(t)) {
    if (typeof v === 'number') out.push({ path: k, nudge: d => ({ ...t, [k]: v + d }) });
    else for (const [k2, v2] of Object.entries(v) as [string, number][]) out.push({ path: `${k}.${k2}`, nudge: d => ({ ...t, [k]: { ...v, [k2]: v2 + d } }) });
  }
  return out;
}

test('golden: changing any one curve constant makes the table disagree', () => {
  const all = leaves(DEFAULT_TUNING);
  assert.equal(all.length, 15);
  for (const { path, nudge } of all) {
    const differs = [0.03, -0.03].some(d => diffTables(revealTable(nudge(d)), stored).length > 0);
    assert.ok(differs, `nudging ${path} went unnoticed by the golden table`);
  }
});

test('the default tuning keeps every invariant', () => {
  assert.deepEqual(checkTuning(DEFAULT_TUNING), []);
});

const withTuning = (patch: Partial<Record<keyof RevealTuning, unknown>>): RevealTuning => ({ ...DEFAULT_TUNING, ...patch }) as RevealTuning;

test('a tuning that opens hues before saturation is full is rejected, naming the invariant', () => {
  const problems = checkTuning(withTuning({ hue: { from: 0.5, to: 0.8 } }));
  assert.ok(problems.some(p => p.includes('no hue opens before saturation is full')), problems.join('\n'));
});

test('a thin overlap between saturation and hue is found by sampling, not only by comparing edges', () => {
  const problems = checkTuning(withTuning({ hue: { from: 0.5499, to: 0.85 } }));
  assert.ok(problems.some(p => p.includes('no hue opens before saturation is full')), problems.join('\n'));
});

test('each other invariant has a tuning that breaks it, and the sentence names it', () => {
  const cases: [string, RevealTuning, string][] = [
    ['metal before the wheel', withTuning({ metallic: { from: 0.7, to: 1 } }), 'no metal before the full wheel'],
    ['colour before detail', withTuning({ saturation: { from: 0.05, to: 0.3 } }), 'detail comes before colour'],
    ['hue inside the mist', withTuning({ mist: { from: 0, to: 0.9 } }), 'clear air comes before more hues'],
    ['sight cap past the spectrum start', withTuning({ sightCapOffset: -0.05 }), 'sight stops at or below the Spectrum start'],
    ['sight cap before saturation is full', withTuning({ saturation: { from: 0.3, to: 0.7 }, hue: { from: 0.7, to: 0.9 } }), 'sight alone ends at one full colour'],
    ['hue span open at the sight cap', withTuning({ hue: { from: 0.55, to: 0.85 }, saturation: { from: 0.3, to: 0.5 } }), 'sight alone ends at one full colour'],
    ['colour in the sketch stage', withTuning({ saturation: { from: 0.05, to: 0.3 }, texels: { from: 0, to: 0.05 }, mist: { from: 0, to: 0.04 } }), 'a tile at or below Sketch is gray'],
    ['a second hue in Mono', withTuning({ stages: { ...DEFAULT_TUNING.stages, spectrum: 0.7, metallic: 0.9 } }), 'Mono shows only the signature hue'],
    ['an end that is not fixed', withTuning({ metallic: { from: 0.85, to: 1.2 } }), 'ends'],
    ['a ramp that runs backwards', withTuning({ mist: { from: 0.45, to: 0 } }), 'ends are fixed'],
    ['stages out of order', withTuning({ stages: { ...DEFAULT_TUNING.stages, mono: 0.1 } }), 'stages come in order'],
  ];
  for (const [label, tuning, invariant] of cases) {
    const problems = checkTuning(tuning);
    assert.ok(problems.some(p => p.includes(invariant)), `${label}: expected "${invariant}", got ${JSON.stringify(problems)}`);
  }
});

test('a tuning that keeps the invariants changes the picture but still passes', () => {
  const slow: RevealTuning = { ...DEFAULT_TUNING, mist: { from: 0, to: 0.3 }, texels: { from: 0, to: 0.3 } };
  assert.deepEqual(checkTuning(slow), []);
  assert.notDeepEqual(reveal(0.2, slow), reveal(0.2));
  assert.deepEqual(reveal(0.2, DEFAULT_TUNING), reveal(0.2));
});

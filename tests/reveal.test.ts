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

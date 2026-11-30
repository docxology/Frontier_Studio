// The exploration sampler: continuous between tile centres, exact at them, and the views use it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/core/rng.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { flatAround, sampleField, smoothReveal } from '../src/render/sample.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { DEFAULT_TUNING, reveal } from '../src/reveal/reveal.ts';
import { createField, valueAt } from '../src/world/exploration.ts';
import { bootFromDisk } from './support/project.ts';

const randomField = (w: number, h: number, seed: number) => {
  const f = createField(w, h);
  const rng = createRng(seed);
  for (let i = 0; i < f.values.length; i++) f.values[i] = rng();
  return f;
};

test('the sampled value equals the stored value at every tile centre', () => {
  const f = randomField(9, 7, 1);
  for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) assert.equal(sampleField(f, x + 0.5, y + 0.5), valueAt(f, x, y));
});

test('the sampled value is continuous across tile edges', () => {
  const f = randomField(9, 7, 2);
  const eps = 1e-7;
  // Every tile edge, at several points along it: the two sides agree.
  for (let e = 1; e < f.width; e++) for (let k = 0; k < 20; k++) {
    const y = 0.05 + k * 0.33;
    if (y < f.height) assert.ok(Math.abs(sampleField(f, e + eps, y) - sampleField(f, e - eps, y)) < 1e-5, `jump at x edge ${e}, y ${y}`);
  }
  for (let e = 1; e < f.height; e++) for (let k = 0; k < 20; k++) {
    const x = 0.05 + k * 0.43;
    if (x < f.width) assert.ok(Math.abs(sampleField(f, x, e + eps) - sampleField(f, x, e - eps)) < 1e-5, `jump at y edge ${e}, x ${x}`);
  }
  // On an edge the value is the mean of the two tile centres beside it.
  const g = createField(4, 1);
  g.values.set([0, 1, 0.5, 0.5]);
  assert.ok(Math.abs(sampleField(g, 1, 0.5) - 0.5) < 1e-6);
  assert.ok(Math.abs(sampleField(g, 2, 0.5) - 0.75) < 1e-6);
});

test('the sampled value stays within the stored range, does not fade at the map border, and is unknown off the map', () => {
  const f = randomField(6, 6, 3);
  const lo = Math.min(...f.values);
  const hi = Math.max(...f.values);
  for (let i = 0; i < 500; i++) {
    const v = sampleField(f, (i * 0.0137) % 6, (i * 0.0291) % 6);
    assert.ok(v >= lo - 1e-9 && v <= hi + 1e-9);
  }
  const full = createField(5, 5);
  full.values.fill(1);
  assert.equal(sampleField(full, 0.01, 0.01), 1);
  assert.equal(sampleField(full, 4.99, 4.99), 1);
  assert.equal(sampleField(full, -0.5, 2), 0);
  assert.ok(flatAround(full, 0, 0));
});

test('flatAround is true only where sampling cannot differ from the tile value', () => {
  const f = createField(5, 5);
  f.values[2 * 5 + 2] = 1;
  assert.ok(!flatAround(f, 2, 2));
  assert.ok(!flatAround(f, 1, 1));
  assert.ok(flatAround(f, 0, 0));
  for (let t = 0; t < 200; t++) {
    const x = (t * 0.0371) % 5;
    const y = (t * 0.0613) % 5;
    if (flatAround(f, Math.floor(x), Math.floor(y))) assert.equal(sampleField(f, x, y), valueAt(f, Math.floor(x), Math.floor(y)));
  }
});

test('smoothReveal keeps the tile texels and follows the sampled value', () => {
  const smooth = smoothReveal(DEFAULT_TUNING);
  const tile = reveal(0.2, DEFAULT_TUNING);
  const p = smooth(0.5, tile);
  assert.equal(p.texels, tile.texels);
  assert.ok(Math.abs(p.saturation - reveal(0.5).saturation) < 1e-3);
  assert.ok(Math.abs(p.mist - reveal(0.5).mist) < 1e-2);
  assert.equal(smooth(0.5, tile), p);
});

test('both views fade across the edge of the known world instead of stepping at the tile edge', () => {
  const { state } = bootFromDisk();
  const f = state.field;
  f.values.fill(0);
  const edgeX = Math.floor(state.player.x);
  for (let y = 0; y < f.height; y++) for (let x = 0; x <= edgeX; x++) f.values[y * f.width + x] = 0.5;
  const td = createFrame(240, 160);
  drawTopDown(state, td);
  // Along a row, a step field would give two mist levels (one per side); the fade gives many.
  const seen = new Set<number>();
  for (let x = 0; x < td.width; x++) seen.add(td.data[(40 * td.width + x) * 4 + 1]! >> 1);
  assert.ok(seen.size > 8, `top-down shows ${seen.size} brightness bands along a row`);
  const fp = createFrame(160, 100);
  drawFirstPerson(state, fp);
  assert.ok(fp.data.some(v => v !== 0));
});

test('smoothReveal builds one parameter object per level and texel count, for any texel count, and agrees with the lookup', () => {
  const smooth = smoothReveal(DEFAULT_TUNING);
  for (const texels of [2, 4, 8, 16]) {
    const tile = { ...reveal(0.2, DEFAULT_TUNING), texels };
    for (let i = 0; i <= 200; i++) {
      const e = i / 200;
      const p = smooth(e, tile);
      assert.equal(smooth(e, tile), p, 'the same object again');
      assert.equal(p.texels, texels);
      assert.deepEqual({ ...p, texels: 0 }, { ...reveal(Math.round(e * 1024) / 1024, DEFAULT_TUNING), texels: 0 });
    }
  }
  const odd = { ...reveal(0.2, DEFAULT_TUNING), texels: 6 };
  assert.equal(smooth(0.5, odd).texels, 6);
  assert.equal(smooth(0.5, odd), smooth(0.5, odd));
  assert.notEqual(smooth(0.5, odd), smooth(0.5, { ...odd, texels: 4 }));
});

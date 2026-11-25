import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { smoothstep } from '../src/core/math.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { tileColorInto } from '../src/render/textures.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { blendDetail, createDetail, detailAt, detailInto, detailLevel } from '../src/reveal/detail.ts';
import { DEFAULT_TUNING, quantize, reveal } from '../src/reveal/reveal.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { TILES } from '../src/world/tiles.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { bootFromDisk, generatedStarter } from './support/project.ts';

/** The exploration values at which `reveal().texels` steps (the level crosses 1.5, 2.5 and 3.5), found by bisection. */
const boundaries = (): number[] => [1.5, 2.5, 3.5].map((level) => {
  let lo = 0;
  let hi = DEFAULT_TUNING.texels.to;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (detailLevel(mid, DEFAULT_TUNING) < level) lo = mid;
    else hi = mid;
  }
  return hi;
});

test('the two levels bracket the level, and whole levels are drawn plain', () => {
  for (let i = 0; i <= 1000; i++) {
    const e = i / 1000;
    const d = detailAt(e, DEFAULT_TUNING);
    const level = detailLevel(e, DEFAULT_TUNING);
    assert.ok(d.w >= 0 && d.w < 1);
    assert.equal(d.b, d.w > 0 ? d.a * 2 : d.a);
    assert.equal(Math.log2(d.a) + d.w, level, `level at ${e}`);
    // The plain reveal is the nearest of the two levels.
    assert.equal(reveal(e).texels, d.w < 0.5 ? d.a : d.b);
  }
  assert.deepEqual({ ...detailAt(0, DEFAULT_TUNING) }, { a: 2, b: 2, w: 0, dither: false });
  assert.deepEqual({ ...detailAt(1, DEFAULT_TUNING) }, { a: 16, b: 16, w: 0, dither: false });
  assert.equal(detailAt(0.5, { ...DEFAULT_TUNING, detail: 'dither' }).dither, true);
  assert.equal(detailAt(0.5, { ...DEFAULT_TUNING, detail: 'blend' }).dither, false);
});

test('detailInto writes into the given object and returns it', () => {
  const d = createDetail();
  assert.equal(detailInto(d, 0.1, DEFAULT_TUNING), d);
});

/** The colour of a tile at (u, v) through the blend, as the views take it. */
function blended(e: number, kindIndex: number, u: number, v: number): number[] {
  const d = detailAt(e, DEFAULT_TUNING);
  const kind = TILES[kindIndex]!;
  const out = new Float64Array(3);
  tileColorInto(out, kind, quantize(u, reveal(e).texels), quantize(v, reveal(e).texels), 3, 4);
  if (d.w > 0) blendDetail(out, d, u, v, (c, bu, bv) => tileColorInto(c, kind, bu, bv, 3, 4));
  return [...out];
}
const plain = (e: number, kindIndex: number, u: number, v: number): number[] => {
  const t = reveal(e).texels;
  const out = new Float64Array(3);
  tileColorInto(out, TILES[kindIndex]!, quantize(u, t), quantize(v, t), 3, 4);
  return [...out];
};

test('the drawn colour of a tile is continuous in e across every level boundary, where the plain one jumps', () => {
  const maxStep = (f: (e: number, k: number, u: number, v: number) => number[]): number => {
    let worst = 0;
    for (let k = 0; k < TILES.length; k++) {
      for (let j = 0; j < 40; j++) {
        const u = (j * 0.618) % 1;
        const v = (j * 0.382 + 0.1) % 1;
        for (const b of boundaries()) {
          for (const delta of [1e-5, 1e-8]) {
            const lo = f(b - delta, k, u, v);
            const hi = f(b + delta, k, u, v);
            for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(lo[c]! - hi[c]!));
          }
        }
      }
    }
    return worst;
  };
  assert.ok(maxStep(plain) > 0.05, 'the plain picture pops at a boundary (so this test can tell)');
  assert.ok(maxStep(blended) < 0.01, `the blended picture is continuous at a boundary (${maxStep(blended)})`);
  // And along the whole ramp, no step between nearby values is large.
  let worst = 0;
  for (let i = 0; i < 4000; i++) {
    const e = (i / 4000) * 0.4;
    const a = blended(e, 0, 0.37, 0.61);
    const b = blended(e + 1e-4, 0, 0.37, 0.61);
    for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(a[c]! - b[c]!));
  }
  assert.ok(worst < 0.03, `no pop along the ramp (${worst})`);
});

test('both views draw continuously across a level boundary, with one blend', () => {
  const { state } = bootFromDisk('starter');
  state.entities.length = 0; // creatures and signs are sprites with their own quantize; this test is about the ground and walls
  for (const [name, draw] of [['top-down', drawTopDown], ['first person', drawFirstPerson]] as const) {
    for (const b of boundaries()) {
      const lo = createFrame(120, 80);
      const hi = createFrame(120, 80);
      state.field.values.fill(b - 1e-7);
      draw(state, lo);
      state.field.values.fill(b + 1e-7);
      draw(state, hi);
      let worst = 0;
      for (let i = 0; i < lo.data.length; i++) {
        // The ground only: the player's own figure in the middle of the frame is a sprite, drawn through its own quantize (see docs/REVEAL.md, Things).
        const px = (i >> 2) % 120;
        const py = Math.floor(i / 4 / 120);
        if (Math.abs(px - 60) < 14 && Math.abs(py - 40) < 14) continue;
        worst = Math.max(worst, Math.abs(lo.data[i]! - hi.data[i]!));
      }
      assert.ok(worst <= 1, `${name} pops at e = ${b}: ${worst} of 255`);
    }
  }
});

test('dither: each pixel takes one level, the finer share follows the fraction, and the same pixel always agrees', () => {
  const tuning = { ...DEFAULT_TUNING, detail: 'dither' as const };
  const kind = TILES[1]!;
  const out = new Float64Array(3);
  const seen = new Set<number>();
  for (const e of [0.02, 0.05, 0.08, 0.11, 0.14, 0.17]) {
    const d = detailAt(e, tuning);
    assert.ok(d.w > 0 && d.dither);
    let finer = 0;
    const total = 16 * 16;
    for (let j = 0; j < 16; j++) {
      for (let i = 0; i < 16; i++) {
        const u = (i + 0.5) / 16;
        const v = (j + 0.5) / 16;
        const sampled: number[] = [];
        blendDetail(out, d, u, v, (c, bu, bv) => {
          sampled.push(bu, bv);
          tileColorInto(c, kind, bu, bv, 0, 0);
        });
        assert.equal(sampled.length, 2, 'one sample per pixel');
        assert.ok(sampled[0] === quantize(u, d.a) || sampled[0] === quantize(u, d.b));
        if (sampled[0] === quantize(u, d.b) && sampled[1] === quantize(v, d.b) && (d.a !== d.b)) finer++;
        const again = new Float64Array(3);
        blendDetail(again, d, u, v, (c, bu, bv) => tileColorInto(c, kind, bu, bv, 0, 0));
        assert.deepEqual([...again], [...out]);
      }
    }
    seen.add(finer);
    assert.ok(Math.abs(finer / total - d.w) < 0.15, `about ${d.w} of the pixels are finer, got ${finer / total}`);
  }
  assert.ok(seen.size > 3);
  // A tile at a whole level, and a weight just above 0 or below 1, are limits of the same rule.
  const near0 = { a: 4, b: 8, w: 0.001, dither: true };
  const near1 = { a: 4, b: 8, w: 0.999, dither: true };
  let fine0 = 0;
  let fine1 = 0;
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const u = (i + 0.5) / 16;
    const v = (j + 0.5) / 16;
    blendDetail(out, near0, u, v, (_c, bu) => { if (bu === quantize(u, 8)) fine0++; });
    blendDetail(out, near1, u, v, (_c, bu) => { if (bu === quantize(u, 8)) fine1++; });
  }
  assert.ok(fine0 <= 256 * 0.1 + 128 && fine1 >= 256 * 0.9, 'weights near 0 and 1 pick the coarse and finer level');
});

test('dither is an ordered pattern that holds still, so a frame is the same twice and differs from the blend', () => {
  const dithered = bootFromDisk('starter').state;
  const mixed = bootFromDisk('starter').state;
  (dithered as { tuning: unknown }).tuning = { ...DEFAULT_TUNING, detail: 'dither' };
  for (const s of [dithered, mixed]) s.field.values.fill(0.07);
  for (const draw of [drawTopDown, drawFirstPerson]) {
    const a = createFrame(96, 64);
    const b = createFrame(96, 64);
    const c = createFrame(96, 64);
    draw(dithered, a);
    draw(dithered, b);
    draw(mixed, c);
    assert.deepEqual(a.data, b.data);
    assert.notDeepEqual(a.data, c.data);
  }
});

test('the project chooses the mode: blend by default, dither when asked, anything else is refused', () => {
  const project = (reveal: unknown): Record<string, any> => ({ ...generatedStarter(), reveal });
  assert.equal(bootProject(generatedStarter()).state.tuning.detail, undefined);
  assert.deepEqual(validateProject(project({ ...DEFAULT_TUNING, detail: 'dither' }), generatorNames()), []);
  assert.equal(bootProject(project({ ...DEFAULT_TUNING, detail: 'dither' })).state.tuning.detail, 'dither');
  assert.deepEqual(validateProject(project({ ...DEFAULT_TUNING, detail: 'blend' }), generatorNames()), []);
  const bad = validateProject(project({ ...DEFAULT_TUNING, detail: 'sharp' }), generatorNames());
  assert.deepEqual(bad.map((p) => p.path), ['reveal.detail']);
});

test('the level is the same smoothstep reveal() rounds', () => {
  for (let i = 0; i <= 100; i++) {
    const e = i / 100;
    assert.equal(detailLevel(e, DEFAULT_TUNING), 1 + 3 * smoothstep(DEFAULT_TUNING.texels.from, DEFAULT_TUNING.texels.to, e));
    assert.equal(reveal(e).texels, 2 ** Math.round(detailLevel(e, DEFAULT_TUNING)));
  }
});

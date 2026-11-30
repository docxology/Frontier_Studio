import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng, hash } from '../src/core/rng.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { type Frame, type View, createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { mistExtra, mistNoise } from '../src/reveal/mist.ts';
import { reveal } from '../src/reveal/reveal.ts';
import { bootFromDisk } from './support/project.ts';
import type { GameState } from '../src/sim/state.ts';

const newGame = (): GameState => bootFromDisk().state;
const VIEWS: [string, View, number, number][] = [
  ['top-down', drawTopDown, 120, 80],
  ['first-person', drawFirstPerson, 80, 50],
];

test('a clear tile gets no extra mist, whatever the noise says', () => {
  const clear = reveal(1);
  for (let i = 0; i < 200; i++) assert.equal(mistExtra(clear, i * 0.37, i * 0.91, i * 0.5, {}, i % 20, 1), 0);
});

test('the noise is deterministic, bounded and drifts with the clock', () => {
  const a = mistNoise(3.2, 4.1, 0);
  assert.equal(a, mistNoise(3.2, 4.1, 0));
  for (let i = 0; i < 200; i++) {
    const n = mistNoise(i * 0.31, i * 0.17, i);
    assert.ok(n >= 0 && n <= 1);
  }
  assert.notEqual(mistNoise(3.2, 4.1, 0), mistNoise(3.2, 4.1, 10));
});

test('reduced motion keeps the noise but stops it drifting', () => {
  const still = { reducedMotion: true };
  assert.equal(mistNoise(3.2, 4.1, 0, still), mistNoise(3.2, 4.1, 99, still));
  assert.equal(mistNoise(3.2, 4.1, 0, still), mistNoise(3.2, 4.1, 0));
  const spread = new Set<number>();
  for (let i = 0; i < 50; i++) spread.add(Math.round(mistNoise(i * 0.8, i * 0.3, 0, still) * 20));
  assert.ok(spread.size > 3, 'the still noise still varies across space');
});

test('mist is thicker with distance and near the floor', () => {
  const p = reveal(0.2);
  let near = 0;
  let far = 0;
  let air = 0;
  for (let i = 0; i < 300; i++) {
    near += Math.abs(mistExtra(p, i * 0.7, i * 0.3, 0, {}, 1, 1));
    far += Math.abs(mistExtra(p, i * 0.7, i * 0.3, 0, {}, 15, 1));
    air += Math.abs(mistExtra(p, i * 0.7, i * 0.3, 0, {}, 1, 0));
  }
  assert.ok(far > near, 'far swings more than near');
  assert.ok(near > air, 'floor swings more than air');
});

for (const [name, draw, w, h] of VIEWS) {
  const frames = (setup: (s: GameState) => void, t0: number, t1: number, options?: { reducedMotion: boolean }): [Frame, Frame] => {
    const out: Frame[] = [];
    for (const t of [t0, t1]) {
      const state = newGame();
      setup(state);
      state.time = t;
      const f = createFrame(w, h);
      draw(state, f, options);
      out.push(f);
    }
    return [out[0]!, out[1]!];
  };
  const veiled = (s: GameState) => s.field.values.fill(0.2);

  test(`${name}: with reduced motion, frames at different times are identical`, () => {
    const [a, b] = frames(veiled, 0, 37.5, { reducedMotion: true });
    assert.deepEqual(a.data, b.data);
  });

  test(`${name}: without reduced motion the mist drifts`, () => {
    const [a, b] = frames(veiled, 0, 37.5);
    assert.notDeepEqual(a.data, b.data);
  });

  test(`${name}: unexplored ground stays exactly gray while the mist drifts`, () => {
    const [a, b] = frames(s => s.field.values.fill(0), 0, 12);
    for (const f of [a, b]) for (let i = 0; i < f.data.length; i += 4) assert.ok(f.data[i] === f.data[i + 1] && f.data[i + 1] === f.data[i + 2]);
  });

  test(`${name}: a fully clear world does not drift`, () => {
    // Clear air (mist 0) but short of the Metallic stage: the glint of metal moves with time and honours reduced motion itself (tests/metal.test.ts).
    const [a, b] = frames(s => s.field.values.fill(0.8), 0, 37.5, { reducedMotion: false });
    const [c, d] = frames(s => s.field.values.fill(0.8), 0, 37.5, { reducedMotion: true });
    assert.deepEqual(a.data, c.data);
    assert.deepEqual(b.data, d.data);
  });
}

test('the noise is the plain layered value noise, whatever was read just before (the lattice cell is remembered)', () => {
  // A reference with no memory: every corner hashed afresh.
  const layers = [[0.35, 0.18, 0.07, 0.55, 11], [0.9, -0.12, 0.2, 0.3, 29], [2.3, 0.3, -0.16, 0.15, 47]] as const;
  const plain = (wx: number, wy: number, t: number): number => {
    let n = 0;
    for (const [scale, vx, vy, weight, seed] of layers) {
      const x = (wx + vx * t) * scale;
      const y = (wy + vy * t) * scale;
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const top = hash(ix, iy, seed) + (hash(ix + 1, iy, seed) - hash(ix, iy, seed)) * sx;
      const bottom = hash(ix, iy + 1, seed) + (hash(ix + 1, iy + 1, seed) - hash(ix, iy + 1, seed)) * sx;
      n += weight * (top + (bottom - top) * sy);
    }
    return Math.min(1, Math.max(0, n));
  };
  const rng = createRng(5);
  for (let i = 0; i < 3000; i++) {
    // Neighbouring reads (the same cell) mixed with far jumps (another cell).
    const wx = i % 3 === 0 ? rng() * 60 : 12.3 + (i % 7) * 0.01;
    const wy = i % 5 === 0 ? rng() * 40 : 7.7 + (i % 11) * 0.01;
    const t = i % 13 === 0 ? rng() * 50 : 3;
    assert.ok(Math.abs(mistNoise(wx, wy, t) - plain(wx, wy, t)) < 1e-12, `read ${i}`);
  }
});

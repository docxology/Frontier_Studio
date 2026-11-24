import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { type Frame, type View, createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { mistExtra, mistNoise } from '../src/reveal/mist.ts';
import { reveal } from '../src/reveal/reveal.ts';
import { bootProject } from '../src/runtime/boot.ts';
import type { GameState } from '../src/sim/state.ts';

const newGame = (): GameState => bootProject(JSON.parse(readFileSync(new URL('../projects/starter/project.json', import.meta.url), 'utf8'))).state;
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
    const [a, b] = frames(s => s.field.values.fill(1), 0, 37.5, { reducedMotion: false });
    // Metallic highlights move with time; compare against the same world with the noise held still.
    const [c, d] = frames(s => s.field.values.fill(1), 0, 37.5, { reducedMotion: true });
    assert.deepEqual(a.data, c.data);
    assert.deepEqual(b.data, d.data);
  });
}

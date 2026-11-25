import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { SWEEP_SECONDS, materialGain, metalGround, metalTop } from '../src/reveal/metal.ts';
import { TILES } from '../src/world/tiles.ts';
import { bootFromDisk } from './support/project.ts';

const kindOf = (key: string) => TILES.find(k => k.key === key)!;

test('water and stone take more sheen than grass', () => {
  assert.ok(materialGain(kindOf('water')) > materialGain(kindOf('grass')));
  assert.ok(materialGain(kindOf('rock')) > materialGain(kindOf('grass')));
  for (const k of TILES) assert.ok(materialGain(k) > 0 && materialGain(k) <= 1);
});

test('a highlight is in [0, 1], so metal never darkens one', () => {
  for (const k of TILES) {
    for (let i = 0; i < 300; i++) {
      const top = metalTop(k, i % 17, (i * 7) % 13, i * 0.37);
      const ground = metalGround(k, Math.cos(i) * (i % 9), Math.sin(i) * (i % 9));
      assert.ok(top >= 0 && top <= 1 && ground >= 0 && ground <= 1);
    }
  }
});

test('the highlight is deterministic', () => {
  const k = kindOf('water');
  assert.equal(metalTop(k, 3, 4, 2.5), metalTop(k, 3, 4, 2.5));
  assert.equal(metalGround(k, 1.5, -2), metalGround(k, 1.5, -2));
});

test('from above the glint sweeps over time and reaches different tiles at different moments', () => {
  const k = kindOf('rock');
  const peak = (tx: number): [number, number, number] => {
    let best = 0;
    let at = 0;
    let low = 1;
    for (let s = 0; s < SWEEP_SECONDS; s += 0.05) {
      const v = metalTop(k, tx, 0, s);
      if (v > best) [best, at] = [v, s];
      low = Math.min(low, v);
    }
    return [best, at, low];
  };
  const [hi, at0, low] = peak(0);
  assert.ok(hi - low > 0.5, 'the glint comes and goes');
  assert.notEqual(at0, peak(4)[1]);
});

test('reduced motion holds the glint still', () => {
  const k = kindOf('water');
  const still = { reducedMotion: true };
  assert.equal(metalTop(k, 4, 2, 0, still), metalTop(k, 4, 2, 37.3, still));
  const free = new Set<number>();
  for (let s = 0; s < SWEEP_SECONDS; s += 0.5) free.add(metalTop(k, 4, 2, s));
  assert.ok(free.size > 3);
});

test('on the ground the highlight depends on the view direction', () => {
  const k = kindOf('water');
  const values: number[] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    values.push(metalGround(k, Math.cos(a) * 2.3, Math.sin(a) * 2.3));
  }
  assert.ok(Math.max(...values) - Math.min(...values) > 0.5, 'a glint in some directions, not in others');
});

test('turning in first person moves the highlight across the floor', () => {
  const { state } = bootFromDisk('starter');
  state.field.values.fill(1);
  const floor = (angle: number): number[] => {
    state.player.angle = angle;
    const f = createFrame(64, 40);
    drawFirstPerson(state, f);
    const out: number[] = [];
    for (let y = 22; y < 40; y++) for (let x = 0; x < 64; x++) out.push(f.data[(y * 64 + x) * 4]! + f.data[(y * 64 + x) * 4 + 1]! + f.data[(y * 64 + x) * 4 + 2]!);
    return out;
  };
  assert.notDeepEqual(floor(0.3), floor(0.3 + Math.PI / 2));
});

test('the glint exists only in the Metallic stage', () => {
  const { state } = bootFromDisk('starter');
  const draw = (e: number, time: number) => {
    state.field.values.fill(e);
    state.time = time;
    const t = createFrame(48, 32);
    drawTopDown(state, t);
    return t.data.slice();
  };
  assert.deepEqual(draw(0.8, 0), draw(0.8, SWEEP_SECONDS / 3), 'below the stage, the clock changes nothing');
  assert.notDeepEqual(draw(1, 0), draw(1, SWEEP_SECONDS / 3), 'in the stage, the glint moves');
});

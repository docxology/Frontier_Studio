import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGamepad, type PadLike } from '../src/input/gamepad.ts';
import { MAX_LOOK, applyDeadZone, applyStickDeadZone, mergeIntents } from '../src/input/merge.ts';
import { createPointerLook, type PointerDocument } from '../src/input/pointer.ts';
import { IDLE } from '../src/sim/state.ts';
import { step, TUNING } from '../src/sim/step.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { readFileSync } from 'node:fs';

test('dead zone: zero inside, continuous at the edge, full at the end', () => {
  assert.equal(applyDeadZone(0.1, 0.2), 0);
  assert.equal(applyDeadZone(-0.2, 0.2), 0);
  assert.ok(applyDeadZone(0.21, 0.2) < 0.02);
  assert.equal(applyDeadZone(1, 0.2), 1);
  assert.equal(applyDeadZone(-1, 0.2), -1);
  assert.equal(applyDeadZone(NaN, 0.2), 0);
  assert.deepEqual(applyStickDeadZone(0.1, 0.1, 0.3), [0, 0]);
  const [x, y] = applyStickDeadZone(1, 1, 0.2);
  assert.ok(Math.hypot(x, y) <= 1 + 1e-9);
});

test('merging sums and clamps axes, ORs buttons, and none is IDLE', () => {
  assert.deepEqual(mergeIntents(), IDLE);
  const m = mergeIntents({ ...IDLE, axisX: 1, sprint: true }, { ...IDLE, axisX: 1, turn: -2, toggleView: true }, { ...IDLE, look: 100 });
  assert.equal(m.axisX, 1);
  assert.equal(m.turn, -1);
  assert.equal(m.look, MAX_LOOK);
  assert.equal(m.sprint, true);
  assert.equal(m.toggleView, true);
});

function fakeDoc() {
  const listeners = new Map<string, Array<(e: any) => void>>();
  const doc = {
    pointerLockElement: null as unknown,
    exitPointerLock() {
      doc.pointerLockElement = null;
      fire('pointerlockchange', {});
    },
    addEventListener: (t: string, l: (e: any) => void) => listeners.set(t, [...(listeners.get(t) ?? []), l]),
    removeEventListener: (t: string, l: (e: any) => void) => listeners.set(t, (listeners.get(t) ?? []).filter((x) => x !== l)),
  } satisfies PointerDocument;
  const fire = (t: string, e: object) => (listeners.get(t) ?? []).forEach((l) => l(e));
  return { doc, fire };
}

test('mouse movement turns the player only while the pointer is locked', () => {
  const { doc, fire } = fakeDoc();
  const canvas = { requestPointerLock: () => (doc.pointerLockElement = canvas) };
  const p = createPointerLook(canvas, doc, 0.01);
  fire('mousemove', { movementX: 50 });
  assert.equal(p.read().look, 0, 'unlocked movement is ignored');
  p.request();
  assert.ok(p.locked);
  fire('mousemove', { movementX: 50 });
  fire('mousemove', { movementX: -20 });
  assert.ok(Math.abs(p.read().look! - 0.3) < 1e-9);
  assert.equal(p.read().look, 0, 'consumed once');
  fire('mousemove', { movementX: 10 });
  p.release();
  assert.ok(!p.locked);
  assert.equal(p.read().look, 0, 'release drops pending movement');
  fire('mousemove', { movementX: 10 });
  assert.equal(p.read().look, 0);
  p.dispose();
});

const pad = (axes: number[], pressed: number[] = []): PadLike => ({ axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) });

test('a pad drives both views, with dead zone, sprint and one toggle per press', () => {
  let current: PadLike | null = pad([0.1, -0.1, 0.05, 0]);
  const g = createGamepad(() => [null, current]);
  assert.deepEqual(g.read('topdown'), IDLE, 'drift inside the dead zone is nothing');
  current = pad([1, 0, 1, 0], [10, 3]);
  const td = g.read('topdown');
  assert.equal(td.axisX, 1);
  assert.equal(td.turn, 0);
  assert.equal(td.sprint, true);
  assert.equal(td.toggleView, true);
  assert.equal(g.read('topdown').toggleView, false, 'held button toggles once');
  const fp = g.read('firstperson');
  assert.equal(fp.turn, 1);
  current = null;
  assert.deepEqual(g.read('firstperson'), IDLE);
});

test('look turns the player and sprint is faster, in the simulation', () => {
  const start = () => bootProject(JSON.parse(readFileSync(new URL('../projects/starter/project.json', import.meta.url), 'utf8'))).state;
  const a = start();
  a.view = 'firstperson';
  const before = a.player.angle;
  step(a, { ...IDLE, look: 0.25 }, 1 / 60);
  assert.ok(Math.abs(a.player.angle - before - 0.25) < 1e-9);
  const walk = start();
  const run = start();
  for (const s of [walk, run]) s.view = 'firstperson';
  const origin = { x: walk.player.x, y: walk.player.y };
  step(walk, { ...IDLE, axisX: 1 }, 1 / 60);
  step(run, { ...IDLE, axisX: 1, sprint: true }, 1 / 60);
  const d = (s: typeof walk) => Math.hypot(s.player.x - origin.x, s.player.y - origin.y);
  assert.ok(d(walk) > 0, 'the player moved');
  assert.ok(Math.abs(d(run) / d(walk) - TUNING.sprintFactor) < 1e-6);
});

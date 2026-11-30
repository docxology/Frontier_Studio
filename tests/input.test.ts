import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAD, PAD_VIEW_CHOICE, createGamepad, type PadLike } from '../src/input/gamepad.ts';
import { MAX_LOOK, applyDeadZone, applyStickDeadZone, mergeIntents } from '../src/input/merge.ts';
import { createPointerLook, type PointerDocument } from '../src/input/pointer.ts';
import { IDLE, VIEW_ORDER, type ViewMode } from '../src/sim/state.ts';
import { step, TUNING } from '../src/sim/step.ts';
import { bootFromDisk } from './support/project.ts';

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
  assert.equal(td.sprint, false, 'sprint waits while the view button is held, so a bumper can choose a view');
  assert.equal(td.toggleView, false, 'a tap steps the view when it is let go, so a choice can be made while it is held');
  assert.equal(g.read('topdown').toggleView, false, 'a held button toggles nothing');
  current = pad([1, 0, 1, 0], [10]);
  const released = g.read('topdown');
  assert.equal(released.toggleView, true);
  assert.equal(released.sprint, true);
  assert.equal(g.read('topdown').toggleView, false, 'one step per press');
  const fp = g.read('firstperson');
  assert.equal(fp.turn, 1);
  current = null;
  assert.deepEqual(g.read('firstperson'), IDLE);
});

test('with the view button held, a bumper or the right trigger chooses a view in one gesture, and the release then steps nothing', () => {
  let current: PadLike | null = pad([0, 0, 0, 0]);
  const g = createGamepad(() => [current]);
  const want: Array<[number, ViewMode]> = [[4, 'topdown'], [5, 'chase'], [7, 'firstperson']];
  assert.deepEqual(Object.fromEntries(Object.entries(PAD_VIEW_CHOICE)), { 4: 'topdown', 5: 'chase', 7: 'firstperson' });
  for (const [button, view] of want) {
    current = pad([0, 0, 0, 0], [PAD.toggle]);
    assert.equal(g.read('chase').setView, undefined, 'holding the view button alone chooses nothing');
    current = pad([0, 0, 0, 0], [PAD.toggle, button]);
    const chosen = g.read('chase');
    assert.equal(chosen.setView, view);
    assert.equal(chosen.toggleView, false);
    assert.equal(chosen.sprint, false);
    assert.equal(g.read('chase').setView, undefined, 'one choice per press, however long the button is held');
    current = pad([0, 0, 0, 0], [button]);
    assert.equal(g.read('chase').toggleView, false, 'letting go of the view button after a choice steps nothing');
    current = pad([0, 0, 0, 0]);
    g.read('chase');
  }
  // A bumper already held (running) when the view button goes down is not a choice.
  current = pad([0, 0, 0, 0], [4]);
  g.read('chase');
  current = pad([0, 0, 0, 0], [4, PAD.toggle]);
  assert.equal(g.read('chase').setView, undefined);
  // Every view is reachable: the three buttons name the three views, once each.
  assert.deepEqual(Object.values(PAD_VIEW_CHOICE).sort(), [...VIEW_ORDER].sort());
});

test('look turns the player and sprint is faster, in the simulation', () => {
  const start = () => bootFromDisk().state;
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

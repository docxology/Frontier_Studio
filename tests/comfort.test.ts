// First-person comfort settings (P-07): pure functions, the view options, the store, and that the defaults change nothing.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSettingsStore, STORAGE_KEY, type KeyValueStorage } from '../src/settings/store.ts';
import { clampFov, clampTurnSpeed, comfortViewOptions, DEFAULT_FOV, DEFAULT_PLANE, FOV_MAX, FOV_MIN, headBobShift, planeForFov, scaleTurn, TURN_MAX, TURN_MIN } from '../src/render/comfort.ts';
import { drawFirstPerson, PLANE } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { IDLE } from '../src/sim/state.ts';
import { bootFromDisk } from './support/project.ts';

const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const defaults = { fov: DEFAULT_FOV, turnSpeed: 1, headBob: false, fixedHorizon: false, reducedMotion: false };

test('the default plane is the view\'s plane, and widening the field widens it', () => {
  assert.equal(DEFAULT_PLANE, PLANE);
  assert.equal(planeForFov(DEFAULT_FOV), PLANE);
  assert.ok(planeForFov(90) > planeForFov(70));
  assert.ok(Math.abs(planeForFov(90) - 1) < 1e-9);
  assert.equal(planeForFov(500), planeForFov(FOV_MAX));
  assert.equal(clampFov(Number.NaN), DEFAULT_FOV);
  assert.equal(clampFov(10), FOV_MIN);
  assert.equal(clampTurnSpeed(9), TURN_MAX);
  assert.equal(clampTurnSpeed(0), TURN_MIN);
  assert.equal(clampTurnSpeed(Number.NaN), 1);
});

test('turn speed scales keys and mouse look, and leaves the intent alone at 1', () => {
  const intent = { ...IDLE, turn: 1, look: 0.2, axisY: -1 };
  assert.equal(scaleTurn(intent, { turnSpeed: 1 }), intent);
  const slow = scaleTurn(intent, { turnSpeed: 0.5 });
  assert.equal(slow.turn, 0.5);
  assert.ok(Math.abs((slow.look ?? 0) - 0.1) < 1e-12);
  assert.equal(slow.axisY, -1);
  assert.equal(intent.turn, 1, 'the original is not changed');
});

test('head bob follows the walk, is off by default and is overridden by a fixed horizon', () => {
  assert.equal(headBobShift(0, 100), 0);
  assert.ok(Math.abs(headBobShift(0.7, 100)) > 0);
  assert.ok(Math.abs(headBobShift(3, 100)) <= 1.2 + 1e-9, 'a small fraction of the frame height');
  const state = { view: 'firstperson', player: { walk: 0.7 } };
  const frame = { height: 100 };
  assert.deepEqual(comfortViewOptions(defaults, state, frame), { reducedMotion: false });
  assert.ok((comfortViewOptions({ ...defaults, headBob: true }, state, frame).horizonShift ?? 0) !== 0);
  assert.equal(comfortViewOptions({ ...defaults, headBob: true, fixedHorizon: true }, state, frame).horizonShift, undefined);
  assert.equal(comfortViewOptions({ ...defaults, fov: 90 }, state, frame).plane, planeForFov(90));
  assert.deepEqual(comfortViewOptions({ ...defaults, fov: 90, headBob: true }, { view: 'topdown', player: { walk: 0.7 } }, frame), { reducedMotion: false });
});

test('default comfort draws exactly the picture the view always drew; other settings change it at once', () => {
  const state = bootFromDisk().state;
  state.view = 'firstperson';
  const plain = createFrame(160, 100);
  const same = createFrame(160, 100);
  const wide = createFrame(160, 100);
  const bobbed = createFrame(160, 100);
  drawFirstPerson(state, plain);
  drawFirstPerson(state, same, comfortViewOptions(defaults, state, same));
  assert.deepEqual(same.data, plain.data);
  drawFirstPerson(state, wide, comfortViewOptions({ ...defaults, fov: 95 }, state, wide));
  assert.notDeepEqual(wide.data, plain.data);
  drawFirstPerson(state, bobbed, { horizonShift: 2 });
  assert.notDeepEqual(bobbed.data, plain.data);
  const before = JSON.stringify(state);
  drawFirstPerson(state, wide, { plane: 1, horizonShift: 2 });
  assert.equal(JSON.stringify(state), before, 'drawing never changes the state');
});

test('comfort settings default sensibly, persist across a reload and survive bad saved data', () => {
  const storage = memory();
  const first = createSettingsStore(() => storage, () => false);
  const s = first.get();
  assert.deepEqual([s.fov, s.turnSpeed, s.headBob, s.fixedHorizon], [DEFAULT_FOV, 1, false, false]);
  first.update({ fov: 80, turnSpeed: 0.5, headBob: true, fixedHorizon: true });
  const again = createSettingsStore(() => storage, () => false).get();
  assert.deepEqual([again.fov, again.turnSpeed, again.headBob, again.fixedHorizon], [80, 0.5, true, true]);
  first.update({ fov: 500, turnSpeed: -3 });
  assert.deepEqual([first.get().fov, first.get().turnSpeed], [FOV_MAX, TURN_MIN]);
  storage.data.set(STORAGE_KEY, JSON.stringify({ fov: 'wide', turnSpeed: 99, headBob: 1 }));
  const bad = createSettingsStore(() => storage, () => false);
  assert.equal(bad.get().fov, DEFAULT_FOV);
  assert.equal(bad.get().turnSpeed, 1);
  assert.equal(bad.get().headBob, false);
  assert.equal(bad.notes().length, 3);
});

test('the system\'s reduced-motion preference fixes the horizon until the player says otherwise', () => {
  const storage = memory();
  const reduced = createSettingsStore(() => storage, (q) => q.includes('reduced-motion'));
  assert.equal(reduced.get().fixedHorizon, true);
  assert.equal(reduced.get().headBob, false);
  reduced.update({ fixedHorizon: false });
  assert.equal(createSettingsStore(() => storage, (q) => q.includes('reduced-motion')).get().fixedHorizon, false);
});

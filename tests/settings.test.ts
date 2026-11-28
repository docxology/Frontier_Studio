// Bindings and the settings store, run in Node with a fake storage.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSettingsStore, STORAGE_KEY, type KeyValueStorage } from '../src/settings/store.ts';
import { ACTIONS, axesFor, DEFAULT_BINDINGS, parseBindings, rebind, VIEW_IDS } from '../src/input/bindings.ts';

const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const none = () => false;
const keys = (...k: string[]) => new Set(k);

test('default bindings give the same axes the hard-coded keys did', () => {
  assert.deepEqual(axesFor(keys('KeyD', 'KeyW'), 'topdown'), { axisX: 1, axisY: -1, turn: 0 });
  assert.deepEqual(axesFor(keys('ArrowLeft'), 'topdown'), { axisX: -1, axisY: 0, turn: 0 });
  assert.deepEqual(axesFor(keys('ArrowLeft'), 'firstperson'), { axisX: 0, axisY: 0, turn: -1 });
  assert.deepEqual(axesFor(keys('KeyA', 'KeyE', 'KeyS'), 'firstperson'), { axisX: -1, axisY: 1, turn: 1 });
  assert.deepEqual(axesFor(keys('KeyA', 'KeyD'), 'firstperson'), { axisX: 0, axisY: 0, turn: 0 });
  assert.deepEqual(axesFor(keys(), 'topdown'), { axisX: 0, axisY: 0, turn: 0 });
});

test('every action of every view has a default key', () => {
  for (const view of VIEW_IDS) for (const a of ACTIONS[view]) assert.ok(DEFAULT_BINDINGS[view][a.id]?.length, `${view}/${a.id}`);
});

test('a remapped key works in both views and the old key stops', () => {
  let b = rebind(DEFAULT_BINDINGS, 'topdown', 'up', 'KeyI').bindings;
  b = rebind(b, 'firstperson', 'forward', 'KeyI').bindings;
  assert.equal(axesFor(keys('KeyI'), 'topdown', b).axisY, -1);
  assert.equal(axesFor(keys('KeyI'), 'firstperson', b).axisY, -1);
  assert.equal(axesFor(keys('KeyW'), 'topdown', b).axisY, 0);
  assert.equal(axesFor(keys('KeyW'), 'firstperson', b).axisY, 0);
});

test('rebinding takes a key from another action, but never leaves one with none', () => {
  const taken = rebind(DEFAULT_BINDINGS, 'topdown', 'up', 'ArrowLeft');
  assert.deepEqual(taken.bindings.topdown.left, ['KeyA']);
  assert.match(taken.note ?? '', /taken/);
  const refused = rebind(DEFAULT_BINDINGS, 'firstperson', 'forward', 'KeyA');
  assert.equal(refused.bindings, DEFAULT_BINDINGS);
  assert.match(refused.note ?? '', /only key/);
  assert.match(rebind(DEFAULT_BINDINGS, 'topdown', 'up', 'KeyV').note ?? '', /reserved/);
});

test('bad saved bindings fall back per action and say so', () => {
  const { bindings, notes } = parseBindings({ topdown: { up: ['KeyI'], down: 'KeyK', left: [] }, firstperson: 5 });
  assert.deepEqual(bindings.topdown.up, ['KeyI']);
  assert.deepEqual(bindings.topdown.down, DEFAULT_BINDINGS.topdown.down);
  assert.ok(notes.length >= 3);
  assert.deepEqual(parseBindings(undefined), { bindings: DEFAULT_BINDINGS, notes: [] });
  assert.equal(parseBindings('x').notes.length, 1);
});

test('settings default from the operating system and survive a reload', () => {
  const storage = memory();
  const prefers = (q: string) => q.includes('reduced-motion') || q.includes('contrast');
  const first = createSettingsStore(() => storage, prefers);
  assert.equal(first.get().reducedMotion, true);
  assert.equal(first.get().highContrast, true);
  assert.deepEqual(first.notes(), []);
  first.update({ reducedMotion: false, volume: 0.4, muted: true });
  first.rebind('firstperson', 'turnLeft', 'KeyJ');
  const second = createSettingsStore(() => storage, prefers);
  assert.equal(second.get().reducedMotion, false, 'a saved choice beats the system default');
  assert.equal(second.get().highContrast, true);
  assert.equal(second.get().volume, 0.4);
  assert.equal(second.get().muted, true);
  assert.deepEqual(second.get().bindings.firstperson.turnLeft, ['KeyJ']);
  assert.equal(axesFor(keys('KeyJ'), 'firstperson', second.get().bindings).turn, -1);
});

test('volume is clamped and listeners hear changes', () => {
  const store = createSettingsStore(memory, none);
  let heard = 0;
  store.onChange(() => heard++);
  store.update({ volume: 7 });
  assert.equal(store.get().volume, 1);
  assert.equal(heard, 1);
});

test('unavailable storage falls back to defaults with a note', () => {
  const store = createSettingsStore(() => {
    throw new Error('blocked');
  }, none);
  assert.equal(store.get().bindings, DEFAULT_BINDINGS);
  assert.match(store.notes().join(' '), /blocked/);
  store.update({ muted: true });
  assert.equal(store.get().muted, true, 'it still works for this session');
});

test('failing reads and writes are reported, not swallowed', () => {
  const reads = createSettingsStore(() => ({ getItem: () => { throw new Error('no read'); }, setItem: () => {} }), none);
  assert.match(reads.notes().join(' '), /no read/);
  const writes = createSettingsStore(() => ({ getItem: () => null, setItem: () => { throw new Error('quota'); } }), none);
  writes.update({ muted: true });
  writes.update({ muted: false });
  assert.equal(writes.notes().filter((n) => n.includes('quota')).length, 1);
});

test('corrupt saved data gives defaults and a note, never a throw', () => {
  for (const text of ['{nope', '[]', '{"volume":9,"muted":"yes","bindings":3}']) {
    const storage = memory();
    storage.data.set(STORAGE_KEY, text);
    const store = createSettingsStore(() => storage, none);
    assert.ok(store.notes().length >= 1, text);
    assert.equal(store.get().volume, 1);
    assert.equal(store.get().muted, false);
    assert.equal(store.get().bindings, DEFAULT_BINDINGS);
  }
});

test('a throwing media query reader is reported', () => {
  const store = createSettingsStore(memory, () => {
    throw new Error('no matchMedia');
  });
  assert.equal(store.get().reducedMotion, false);
  assert.match(store.notes().join(' '), /no matchMedia/);
});

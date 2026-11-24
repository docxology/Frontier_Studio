// Undo and redo: the command stack, its builders and the keys, all headless.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readProject } from './support/project.ts';
import { createRng } from '../src/core/rng.ts';
import {
  type Command, type Path, commandsFor, createCommandStack, getAt, historyKey, insertItemCommand, removeItemCommand, setValueCommand,
} from '../src/studio/commands.ts';
import { createProjectStore, serialiseProject } from '../src/studio/store.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const open = () => {
  const { stored, maps } = readProject();
  return createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
};
const snapshot = (store: ReturnType<typeof open>) => serialiseProject(store.value) + JSON.stringify(store.maps);
const plain = (initial: unknown, maps: Record<string, unknown> = {}) => createProjectStore(initial, [], maps);

test('run, undo and redo move the project and report what they would do', () => {
  const store = plain({ name: 'a' });
  const stack = createCommandStack(store);
  assert.equal(stack.canUndo, false);
  assert.equal(stack.undo(), false);
  stack.run(setValueCommand('Rename to b', ['name'], 'b'));
  stack.run(setValueCommand('Rename to c', ['name'], 'c'));
  assert.equal((store.value as any).name, 'c');
  assert.equal(stack.undoLabel, 'Rename to c');
  stack.undo();
  assert.equal((store.value as any).name, 'b');
  assert.equal(stack.redoLabel, 'Rename to c');
  assert.equal(stack.canRedo, true);
  stack.redo();
  assert.equal((store.value as any).name, 'c');
  assert.equal(stack.canRedo, false);
});

test('a new command clears the redo history', () => {
  const store = plain({ name: 'a' });
  const stack = createCommandStack(store);
  stack.run(setValueCommand('b', ['name'], 'b'));
  stack.undo();
  assert.equal(stack.canRedo, true);
  stack.run(setValueCommand('z', ['name'], 'z'));
  assert.equal(stack.canRedo, false);
  assert.equal(stack.redo(), false);
});

test('a group is one undo step, labelled once, and an empty group leaves no step', () => {
  const store = plain({ cells: [0, 0, 0] });
  const stack = createCommandStack(store);
  stack.begin('Brush stroke');
  for (let i = 0; i < 3; i++) stack.run(setValueCommand('cell', ['cells', i], 7));
  assert.equal(stack.canUndo, false, 'nothing is a step until the group ends');
  stack.end();
  assert.equal(stack.undoLabel, 'Brush stroke');
  stack.begin('Nothing');
  stack.end();
  assert.equal(stack.undoLabel, 'Brush stroke');
  stack.undo();
  assert.deepEqual((store.value as any).cells, [0, 0, 0]);
  assert.equal(stack.canUndo, false);
  stack.redo();
  assert.deepEqual((store.value as any).cells, [7, 7, 7]);
  assert.throws(() => stack.end(), /no open group/);
});

test('nested groups merge into the outer one and group() closes on a throw', () => {
  const store = plain({ n: 0 });
  const stack = createCommandStack(store);
  stack.group('outer', () => {
    stack.run(setValueCommand('a', ['n'], 1));
    stack.group('inner', () => stack.run(setValueCommand('b', ['n'], 2)));
  });
  assert.equal(stack.undoLabel, 'outer');
  stack.undo();
  assert.equal((store.value as any).n, 0);
  assert.throws(() => stack.group('bad', () => { throw new Error('nope'); }), /nope/);
  assert.equal(stack.canUndo, false, 'the failed group left no step and no open group');
  assert.equal(stack.undo(), false);
});

test('the history is bounded: the oldest step is dropped first', () => {
  const store = plain({ n: 0 });
  const stack = createCommandStack(store, { limit: 3 });
  for (let i = 1; i <= 5; i++) stack.run(setValueCommand(`n${i}`, ['n'], i));
  let steps = 0;
  while (stack.undo()) steps++;
  assert.equal(steps, 3);
  assert.equal((store.value as any).n, 2);
  assert.throws(() => createCommandStack(store, { limit: 0 }), /at least 1/);
});

test('opening another project clears the history; saving does not', () => {
  const store = plain({ name: 'a' });
  const stack = createCommandStack(store);
  let told = 0;
  stack.subscribe(() => told++);
  stack.run(setValueCommand('b', ['name'], 'b'));
  store.markSaved();
  assert.equal(stack.canUndo, true);
  stack.undo();
  assert.equal(stack.canRedo, true);
  assert.equal(store.dirty, true, 'undoing past the saved state is a change');
  stack.redo();
  assert.equal(store.dirty, false);
  const before = told;
  store.replace({ name: 'other' });
  assert.equal(stack.canUndo, false);
  assert.equal(stack.canRedo, false);
  assert.ok(told > before, 'listeners hear about the clear');
  stack.begin('open when replaced');
  store.replace({ name: 'again' });
  assert.throws(() => stack.end(), /no open group/);
});

test('commands can target one named map file, and a missing map is a sentence', () => {
  const store = plain({ name: 'p' }, { meadow: { w: 2, tiles: [1, 2] } });
  const stack = createCommandStack(store);
  stack.run(setValueCommand('Paint', ['tiles', 0], 9, { map: 'meadow' }));
  assert.deepEqual(store.maps.meadow, { w: 2, tiles: [9, 2] });
  stack.undo();
  assert.deepEqual(store.maps.meadow, { w: 2, tiles: [1, 2] });
  assert.throws(() => stack.run(setValueCommand('Paint', ['tiles', 0], 9, { map: 'gone' })), /map file 'gone'/);
  assert.equal(stack.canUndo, false);
});

test('builders: set adds and removes keys, insert and remove restore positions, nothing is mutated', () => {
  const root = { a: { b: [1, 2, 3] }, keep: { x: 1 } };
  const frozen = structuredClone(root);
  const store = plain(root);
  const stack = createCommandStack(store);
  const b: Path = ['a', 'b'];
  stack.run(setValueCommand('add key', ['a', 'c'], true));
  assert.equal((store.value as any).a.c, true);
  stack.undo();
  assert.equal(Object.hasOwn((store.value as any).a, 'c'), false);
  stack.run(insertItemCommand('insert', b, 9, 1));
  assert.deepEqual(getAt(store.value, b), [1, 9, 2, 3]);
  stack.run(removeItemCommand('remove', b, 0));
  assert.deepEqual(getAt(store.value, b), [9, 2, 3]);
  stack.undo();
  stack.undo();
  assert.deepEqual(getAt(store.value, b), [1, 2, 3]);
  stack.redo();
  stack.redo();
  assert.deepEqual(getAt(store.value, b), [9, 2, 3]);
  assert.deepEqual(root, frozen, 'the original value was never edited');
  const keep = (store.value as any).keep;
  stack.run(setValueCommand('again', ['a', 'c'], 1));
  assert.equal((store.value as any).keep, keep, 'untouched branches are shared');
  stack.undo();
  assert.throws(() => stack.run(insertItemCommand('x', b, 1, 99)), /Cannot insert/);
  assert.throws(() => stack.run(removeItemCommand('x', b, 99)), /Cannot remove/);
  assert.throws(() => stack.run(insertItemCommand('x', ['keep'], 1)), /not a list/);
  assert.throws(() => stack.run(setValueCommand('x', ['no', 'where'], 1)), /nothing at/i);
});

test('commandsFor gives one shared stack per store', () => {
  const store = plain({});
  assert.equal(commandsFor(store), commandsFor(store));
  assert.notEqual(commandsFor(store), commandsFor(plain({})));
});

test('keys: Ctrl or Cmd Z undoes, Shift with it or Ctrl Y redoes, other keys do nothing', () => {
  const key = (code: string, o: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {}) =>
    historyKey({ code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...o });
  assert.equal(key('KeyZ', { ctrlKey: true }), 'undo');
  assert.equal(key('KeyZ', { metaKey: true }), 'undo');
  assert.equal(key('KeyZ', { metaKey: true, shiftKey: true }), 'redo');
  assert.equal(key('KeyZ', { ctrlKey: true, shiftKey: true }), 'redo');
  assert.equal(key('KeyY', { ctrlKey: true }), 'redo');
  assert.equal(key('KeyY', { metaKey: true }), null);
  assert.equal(key('KeyZ'), null);
  assert.equal(key('KeyZ', { ctrlKey: true, altKey: true }), null);
  assert.equal(key('KeyS', { ctrlKey: true }), null);
});

// Random commands against the real starter project and its map file.
function randomCommand(store: ReturnType<typeof open>, rng: () => number, n: number): Command {
  const pick = (k: number) => Math.floor(rng() * k);
  const mapName = Object.keys(store.maps)[0]!;
  const mapDoc = store.maps[mapName] as Record<string, any>;
  const arrayKeys = Object.keys(mapDoc).filter(k => Array.isArray(mapDoc[k]));
  switch (pick(5)) {
    case 0: return setValueCommand(`name ${n}`, ['name'], `Project ${pick(1000)}`);
    case 1: return setValueCommand(`note ${n}`, ['note'], { text: `n${pick(100)}`, n });
    case 2: return setValueCommand(`map note ${n}`, ['note'], pick(1000), { map: mapName });
    case 3: {
      const key = arrayKeys[pick(arrayKeys.length)]!;
      return insertItemCommand(`insert ${n}`, [key], { n, v: rng() }, pick(mapDoc[key].length + 1), { map: mapName });
    }
    default: {
      const key = arrayKeys[pick(arrayKeys.length)]!;
      // Removal needs a non-empty list; fall back to an insert when the list ran dry.
      const length = (store.maps[mapName] as Record<string, any>)[key].length;
      return length > 0 ? removeItemCommand(`remove ${n}`, [key], pick(length), { map: mapName }) : insertItemCommand(`insert ${n}`, [key], n, 0, { map: mapName });
    }
  }
}

test('random commands, grouped or not: N undos restore the start exactly and N redos the end', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const store = open();
    const stack = createCommandStack(store, { limit: 1000 });
    const rng = createRng(seed);
    const start = snapshot(store);
    const steps = 5 + Math.floor(rng() * 40);
    for (let i = 0; i < steps; i++) {
      if (rng() < 0.3) {
        stack.begin(`group ${i}`);
        const inside = 1 + Math.floor(rng() * 4);
        for (let j = 0; j < inside; j++) stack.run(randomCommand(store, rng, i * 10 + j));
        stack.end();
      } else {
        stack.run(randomCommand(store, rng, i));
      }
    }
    const end = snapshot(store);
    assert.notEqual(end, start);
    let undone = 0;
    while (stack.undo()) undone++;
    assert.equal(undone, steps, `seed ${seed}: one undo per step`);
    assert.equal(snapshot(store), start, `seed ${seed}: undo restores the project and maps`);
    assert.equal(store.dirty, false);
    let redone = 0;
    while (stack.redo()) redone++;
    assert.equal(redone, steps);
    assert.equal(snapshot(store), end, `seed ${seed}: redo restores the applied state`);
  }
});

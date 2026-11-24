// Saved games in storage: slots, autosave, export and import, migration, and every way storage can fail.
// Run in Node against an in-memory storage.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUTOSAVE_SECONDS, SAVE_STEPS, SaveStorageError, createAutosave, createSaveStore, migrateSave, type SaveStep, type SaveStorage,
} from '../src/runtime/storage.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { bloom } from '../src/world/exploration.ts';
import { bootFromDisk } from './support/project.ts';

const memory = (limit = Infinity): SaveStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem(k, v) {
      const used = [...data].reduce((n, [key, value]) => n + (key === k ? 0 : value.length), 0);
      if (used + v.length > limit) throw Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
      data.set(k, v);
    },
    removeItem: (k) => void data.delete(k),
  };
};

function played() {
  const game = bootFromDisk();
  for (let i = 0; i < 120; i++) step(game.state, { ...IDLE, axisX: 1 }, 1 / 60);
  bloom(game.state.field, 20.5, 20.5, 6, 0.8);
  return game;
}
const problemOf = (fn: () => unknown): SaveStorageError => {
  try {
    fn();
  } catch (e) {
    assert.ok(e instanceof SaveStorageError, `expected a SaveStorageError, got ${String(e)}`);
    return e;
  }
  throw new assert.AssertionError({ message: 'expected a SaveStorageError, nothing was thrown' });
};

test('a slot round-trips through storage and the list summarises it', () => {
  const { project, state } = played();
  const mem = memory();
  const saves = createSaveStore(() => mem, { now: () => 1234 });
  assert.deepEqual(saves.list(project.id).map((s) => s.state), ['empty', 'empty', 'empty', 'empty']);
  saves.write('2', state, project);
  const list = saves.list(project.id);
  const two = list.find((s) => s.slot === '2')!;
  assert.equal(two.state, 'saved');
  if (two.state === 'saved') {
    assert.equal(two.savedAt, 1234);
    assert.equal(two.time, state.time);
    assert.ok(two.coverage > 0 && two.coverage <= 1);
  }
  assert.equal(list.filter((s) => s.state === 'empty').length, 3);
  const data = saves.read(project.id, '2')!;
  const back = loadGame(JSON.parse(JSON.stringify(data)), project, state.map);
  assert.deepEqual(back.player, state.player);
  assert.equal(back.time, state.time);
  saves.remove(project.id, '2');
  assert.equal(saves.read(project.id, '2'), null);
});

test('slots are kept per project and a bad slot name is refused', () => {
  const { project, state } = played();
  const mem = memory();
  const saves = createSaveStore(() => mem);
  saves.write('1', state, project);
  assert.equal(saves.read('other-project', '1'), null);
  assert.equal(problemOf(() => saves.write('9' as never, state, project)).problem, 'bad-slot');
});

test('export then import moves a save between slots, and refuses another project', () => {
  const { project, state } = played();
  const mem = memory();
  const saves = createSaveStore(() => mem);
  saves.write('1', state, project);
  const text = saves.exportSlot(project.id, '1');
  saves.importSlot(project.id, '3', text);
  assert.deepEqual(saves.read(project.id, '3'), saves.read(project.id, '1'));
  assert.equal(problemOf(() => saves.importSlot('somewhere-else', '3', text)).problem, 'refused');
  const before = mem.data.get(`frontier-studio.saves.v1.${project.id}.3`);
  assert.equal(problemOf(() => saves.importSlot(project.id, '3', 'not json at all')).problem, 'corrupt');
  assert.equal(mem.data.get(`frontier-studio.saves.v1.${project.id}.3`), before, 'a failed import writes nothing');
  assert.equal(problemOf(() => saves.exportSlot(project.id, '2')).problem, 'corrupt');
});

test('a corrupt save is reported and left in place', () => {
  const { project } = played();
  const mem = memory();
  const saves = createSaveStore(() => mem);
  const key = `frontier-studio.saves.v1.${project.id}.1`;
  for (const junk of ['{"half":', '"a string"', '{"kind":"frontier-studio-save","envelope":1}', JSON.stringify({ kind: 'other' })]) {
    mem.data.set(key, junk);
    const e = problemOf(() => saves.read(project.id, '1'));
    assert.equal(e.problem, 'corrupt');
    assert.match(e.message, /Slot 1/);
    const row = saves.list(project.id).find((s) => s.slot === '1')!;
    assert.equal(row.state, 'unreadable');
    assert.equal(mem.data.get(key), junk, 'the corrupt text is untouched');
  }
});

test('migration walks an injected chain, refuses what it cannot, and keeps the original', () => {
  const { project, state } = played();
  // A test-only step: pretend format 2 renames `time` to `seconds`.
  const toTwo: SaveStep = (save) => {
    const { time, ...rest } = save;
    return { ...rest, seconds: time };
  };
  const old = JSON.parse(JSON.stringify(saveGame(state, project)));
  const frozen = JSON.stringify(old);
  const up = migrateSave(old, [toTwo], 2);
  assert.equal(up.format, 2);
  assert.equal(up.seconds, state.time);
  assert.equal('time' in up, false);
  assert.equal(JSON.stringify(old), frozen, 'the original value is unchanged');

  assert.equal(problemOf(() => migrateSave({ ...old, format: 3 }, [toTwo], 2)).problem, 'refused');
  assert.equal(problemOf(() => migrateSave(old, [], 2)).problem, 'refused');
  assert.equal(problemOf(() => migrateSave({ ...old, format: 0 }, [toTwo], 2)).problem, 'corrupt');
  assert.equal(problemOf(() => migrateSave(old, [() => { throw new Error('boom'); }], 2)).problem, 'refused');
  assert.equal(SAVE_STEPS.length, 0, 'the shipped chain is empty until the save format changes');

  // Through the store: an old save in storage is upgraded on read and the stored text is not rewritten.
  const mem = memory();
  const saves = createSaveStore(() => mem, { steps: [toTwo], target: 2 });
  const plain = createSaveStore(() => mem);
  plain.write('1', state, project);
  const key = `frontier-studio.saves.v1.${project.id}.1`;
  const stored = mem.data.get(key);
  const read = saves.read(project.id, '1') as unknown as Record<string, unknown>;
  assert.equal(read.format, 2);
  assert.equal(read.seconds, state.time);
  assert.equal(mem.data.get(key), stored, 'reading never rewrites the stored save');

  // A newer save than this build knows is refused and kept.
  const newer = createSaveStore(() => mem, { target: 1 });
  mem.data.set(key, JSON.stringify({ ...JSON.parse(stored!), save: { ...JSON.parse(stored!).save, format: 5 } }));
  const kept = mem.data.get(key);
  const e = problemOf(() => newer.read(project.id, '1'));
  assert.equal(e.problem, 'refused');
  assert.match(e.message, /newer Frontier Studio/);
  assert.equal(mem.data.get(key), kept);
});

test('storage that is blocked, full or throwing is reported, never swallowed', () => {
  const { project, state } = played();
  const blocked = createSaveStore(() => { throw new Error('access denied'); });
  assert.match(blocked.unavailable() ?? '', /access denied/);
  assert.equal(problemOf(() => blocked.write('1', state, project)).problem, 'unavailable');
  assert.equal(problemOf(() => blocked.list(project.id)).problem, 'unavailable');
  assert.equal(problemOf(() => blocked.read(project.id, '1')).problem, 'unavailable');

  const mem = memory();
  const roomy = createSaveStore(() => mem);
  roomy.write('1', state, project);
  const size = [...mem.data.values()][0]!.length;
  const small = memory(size + 10);
  const tight = createSaveStore(() => small);
  tight.write('1', state, project);
  const first = [...small.data.values()][0];
  const e = problemOf(() => tight.write('2', state, project));
  assert.equal(e.problem, 'full');
  assert.match(e.message, /full/);
  assert.equal([...small.data.values()][0], first, 'the earlier save is untouched');
  assert.equal(small.data.size, 1);

  const flaky: SaveStorage = { getItem: () => { throw new Error('read failed'); }, setItem: () => { throw new Error('write failed'); }, removeItem: () => { throw new Error('remove failed'); } };
  const bad = createSaveStore(() => flaky);
  assert.equal(problemOf(() => bad.read(project.id, '1')).problem, 'unavailable');
  assert.equal(problemOf(() => bad.write('1', state, project)).problem, 'unavailable');
  assert.equal(problemOf(() => bad.remove(project.id, '1')).problem, 'unavailable');
});

test('autosave writes every thirty seconds of play and on flush, and resume restores it', () => {
  const game = played();
  const mem = memory();
  const saves = createSaveStore(() => mem);
  const notes: string[] = [];
  const auto = createAutosave(saves, (m) => notes.push(m));
  const key = `frontier-studio.saves.v1.${game.project.id}.auto`;

  for (let t = 0; t < AUTOSAVE_SECONDS - 1; t++) auto.tick(game, 1);
  assert.equal(mem.data.has(key), false, 'nothing is written before the interval');
  auto.tick(game, 1);
  assert.equal(mem.data.has(key), true);

  const written = mem.data.get(key);
  auto.flush(game);
  assert.equal(mem.data.get(key), written, 'flush with nothing new does not rewrite');
  step(game.state, { ...IDLE, axisX: 1 }, 1 / 60);
  auto.flush(game);
  assert.notEqual(mem.data.get(key), written);

  const fresh = bootFromDisk();
  const resumed = auto.resume(fresh);
  assert.notEqual(resumed, fresh.state);
  assert.equal(resumed.time, game.state.time);
  assert.deepEqual(resumed.player, game.state.player);
  assert.deepEqual(notes, []);
});

test('autosave from another world is refused once with a message and does not block booting', () => {
  const game = played();
  const mem = memory();
  const saves = createSaveStore(() => mem);
  const notes: string[] = [];
  const auto = createAutosave(saves, (m) => notes.push(m));
  auto.flush(game);
  const key = `frontier-studio.saves.v1.${game.project.id}.auto`;
  const doc = JSON.parse(mem.data.get(key)!);
  doc.save.width += 1;
  mem.data.set(key, JSON.stringify(doc));
  const fresh = bootFromDisk();
  assert.equal(auto.resume(fresh), fresh.state);
  assert.equal(auto.resume(fresh), fresh.state);
  assert.equal(notes.length, 1, 'the message is shown once');
  assert.match(notes[0]!, /world of/);
  assert.match(notes[0]!, /autosave was not used/);
});

test('a corrupt autosave is reported and kept; autosaving pauses until it is gone', () => {
  const game = played();
  const mem = memory();
  const saves = createSaveStore(() => mem);
  const notes: string[] = [];
  const auto = createAutosave(saves, (m) => notes.push(m));
  const key = `frontier-studio.saves.v1.${game.project.id}.auto`;
  mem.data.set(key, '{broken');
  assert.equal(auto.resume(game), game.state);
  assert.equal(notes.length, 1);
  auto.tick(game, AUTOSAVE_SECONDS);
  auto.flush(game);
  assert.equal(mem.data.get(key), '{broken', 'the corrupt autosave was not overwritten');
  saves.remove(game.project.id, 'auto');
  auto.tick(game, AUTOSAVE_SECONDS);
  assert.ok(mem.data.get(key)?.includes('"kind"'), 'autosaving resumes once the slot is clear');
});

test('a full store while autosaving is reported once, not thrown into the game loop', () => {
  const game = played();
  const mem = memory(10);
  const saves = createSaveStore(() => mem);
  const notes: string[] = [];
  const auto = createAutosave(saves, (m) => notes.push(m));
  auto.tick(game, AUTOSAVE_SECONDS);
  step(game.state, { ...IDLE, axisX: 1 }, 1 / 60);
  auto.tick(game, AUTOSAVE_SECONDS);
  assert.equal(notes.length, 1);
  assert.match(notes[0]!, /full/);
});

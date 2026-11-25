// The moves workshop's model: create, duplicate, rename, delete, field and effect edits as
// undoable commands, the hue chart, and that an edit reaches bootProject. Headless.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coreStarter, readProject } from './support/project.ts';
import { effectiveness } from '../src/rules/elements.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { commandsFor } from '../src/studio/commands.ts';
import {
  addEffect, createMove, deleteMove, duplicateMove, hueAtPoint, hueChart, parseFocus, pointOnWheel, readMoves, removeEffect,
  renameMove, setEffectField, setMoveField, speciesMarks, uniqueId, usersOf,
} from '../src/studio/moves/model.ts';
import { moves as workshop } from '../src/studio/moves/index.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const open = () => {
  const { stored, maps } = coreStarter();
  return createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
};
const move = (store: ReturnType<typeof open>, id: string) => readMoves(store.value).find((m) => m.id === id)!;

test('the workshop is live in the registry', () => {
  assert.equal(workshop.status, 'live');
  assert.ok(WORKSHOPS.includes(workshop));
  assert.equal(WORKSHOPS.filter((w) => w.id === 'moves').length, 1);
  const ids = WORKSHOPS.map((w) => w.id);
  assert.deepEqual(ids, [...new Set(ids)]);
});

test('ids come from the name, fit the format and stay unique', () => {
  assert.equal(uniqueId('Frond Lash!', []), 'frond-lash');
  assert.equal(uniqueId('Frond Lash', ['frond-lash']), 'frond-lash-2');
  assert.equal(uniqueId('Frond Lash', ['frond-lash', 'frond-lash-2']), 'frond-lash-3');
  assert.equal(uniqueId('9 lives', []), 'move-9-lives');
  assert.equal(uniqueId('???', []), 'move');
  assert.match(uniqueId('Éclair', []), /^[a-z][a-z0-9-]*$/);
});

test('create, duplicate and rename keep the project valid and undo', () => {
  const store = open();
  const before = readMoves(store.value).length;
  const id = createMove(store, 'Gust Spiral');
  assert.equal(id, 'gust-spiral');
  assert.equal(readMoves(store.value).length, before + 1);
  assert.equal(createMove(store, 'Gust Spiral'), 'gust-spiral-2');
  const copy = duplicateMove(store, 'frond-lash');
  assert.equal(copy, 'frond-lash-copy');
  assert.equal(move(store, copy).name, 'Frond Lash copy');
  assert.deepEqual(move(store, copy).effects, move(store, 'frond-lash').effects);
  const order = readMoves(store.value).map((m) => m.id);
  assert.equal(order[order.indexOf('frond-lash') + 1], copy);
  renameMove(store, 'gust-spiral', 'Gust Spiral II');
  assert.equal(move(store, 'gust-spiral').name, 'Gust Spiral II');
  assert.equal(move(store, 'gust-spiral').id, 'gust-spiral');
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.throws(() => renameMove(store, 'gust-spiral', '  '), /needs a name/);
  assert.throws(() => createMove(store, ''), /needs a name/);
  const stack = commandsFor(store);
  while (stack.undo());
  assert.equal(readMoves(store.value).length, before);
  assert.equal(store.dirty, false);
});

test('a duplicate does not share its effects with the original', () => {
  const store = open();
  const copy = duplicateMove(store, 'frond-lash');
  setEffectField(store, copy, 0, 'amount', 3);
  assert.equal(move(store, copy).effects[0]!.amount, 3);
  assert.equal(move(store, 'frond-lash').effects[0]!.amount, 1);
});

test('delete is refused while species know or learn the move, naming them', () => {
  const store = open();
  const known = usersOf(store.value, 'frond-lash');
  assert.deepEqual(known.map((u) => [u.id, u.how]).sort(), [['brookit', 'learns'], ['canopant', 'knows'], ['fernwick', 'knows'], ['mistling', 'learns']]);
  const before = store.serialise();
  const result = deleteMove(store, 'frond-lash');
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.message, /Fernwick \(knows\)/);
    assert.match(result.message, /Mistling \(learns\)/);
    assert.equal(result.users.length, 4);
  }
  assert.equal(store.serialise(), before);
  assert.equal(commandsFor(store).canUndo, false);
  // A move nobody uses can go, and comes back on undo.
  const id = createMove(store, 'Spare');
  assert.deepEqual(deleteMove(store, id), { ok: true });
  assert.equal(readMoves(store.value).some((m) => m.id === id), false);
  commandsFor(store).undo();
  assert.equal(readMoves(store.value).some((m) => m.id === id), true);
  assert.throws(() => deleteMove(store, 'no-such'), /no move/);
});

test('every field can be edited, optional ones reset, and bad values are refused', () => {
  const store = open();
  setMoveField(store, 'nudge', 'power', 77);
  setMoveField(store, 'nudge', 'hue', 200);
  setMoveField(store, 'nudge', 'accuracy', 80);
  setMoveField(store, 'nudge', 'category', 'surge');
  setMoveField(store, 'nudge', 'uses', 12);
  setMoveField(store, 'nudge', 'name', 'Shove');
  let m = move(store, 'nudge');
  assert.deepEqual([m.power, m.hue, m.accuracy, m.category, m.uses, m.name], [77, 200, 80, 'surge', 12, 'Shove']);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  setMoveField(store, 'nudge', 'hue', null);
  assert.equal(move(store, 'nudge').hue, null);
  setMoveField(store, 'nudge', 'accuracy', undefined);
  setMoveField(store, 'nudge', 'category', undefined);
  m = move(store, 'nudge');
  assert.equal('accuracy' in m, false);
  assert.equal('category' in m, false);
  assert.equal(Object.hasOwn((store.value as any).moves[0], 'accuracy'), false);
  assert.throws(() => setMoveField(store, 'nudge', 'power', Number.NaN), /must be a number/);
  assert.throws(() => setMoveField(store, 'nudge', 'category', 'bash'), /one of strike, surge, support/);
  assert.throws(() => setMoveField(store, 'nudge', 'power', undefined), /cannot be left out/);
  // An out-of-range value is allowed in and reported by validation, not clamped.
  setMoveField(store, 'nudge', 'power', 999);
  assert.equal(store.valid, false);
  assert.ok(store.problems.some((p) => p.path === 'moves[0].power'));
  const stack = commandsFor(store);
  while (stack.undo());
  assert.equal(store.dirty, false);
});

test('effects can be added, edited and removed, at most four', () => {
  const store = open();
  addEffect(store, 'nudge');
  assert.deepEqual(move(store, 'nudge').effects, [{ kind: 'lower', stat: 'guard', amount: 1 }]);
  addEffect(store, 'nudge', { kind: 'mend', amount: 25 });
  addEffect(store, 'nudge', { kind: 'recoil', amount: 10 });
  addEffect(store, 'nudge', { kind: 'raise', stat: 'pace', amount: 2, target: 'self' });
  assert.throws(() => addEffect(store, 'nudge'), /at most 4/);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  setEffectField(store, 'nudge', 0, 'amount', 4);
  setEffectField(store, 'nudge', 0, 'target', 'self');
  assert.equal(move(store, 'nudge').effects[0]!.amount, 4);
  assert.equal(move(store, 'nudge').effects[0]!.target, 'self');
  setEffectField(store, 'nudge', 0, 'target', undefined);
  assert.equal('target' in move(store, 'nudge').effects[0]!, false);
  assert.throws(() => setEffectField(store, 'nudge', 0, 'kind', 'smite'), /one of raise/);
  assert.throws(() => setEffectField(store, 'nudge', 0, 'amount', undefined), /cannot be left out/);
  assert.throws(() => setEffectField(store, 'nudge', 9, 'amount', 1), /no effect 10/);
  removeEffect(store, 'nudge', 1);
  assert.deepEqual(move(store, 'nudge').effects.map((e) => e.kind), ['lower', 'recoil', 'raise']);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
});

test('changing an effect kind keeps its stat coherent in one undo step', () => {
  const store = open();
  const stack = commandsFor(store);
  setEffectField(store, 'frond-lash', 0, 'kind', 'mend');
  assert.equal('stat' in move(store, 'frond-lash').effects[0]!, false);
  assert.equal(stack.undoLabel, 'Edit effect 1 of frond-lash');
  stack.undo();
  assert.equal(move(store, 'frond-lash').effects[0]!.stat, 'guard');
  assert.equal(move(store, 'frond-lash').effects[0]!.kind, 'lower');
  setEffectField(store, 'frond-lash', 0, 'kind', 'mend');
  setEffectField(store, 'frond-lash', 0, 'kind', 'raise');
  assert.equal(move(store, 'frond-lash').effects[0]!.stat, 'force');
  assert.equal(store.valid, true, JSON.stringify(store.problems));
});

test('the hue chart is effectiveness at every defender hue, and its two directions sum to 2', () => {
  const cells = hueChart(128);
  assert.equal(cells.length, 36);
  for (const c of cells) {
    assert.equal(c.multiplier, effectiveness(128, c.hue));
    assert.ok(c.multiplier >= 0.5 && c.multiplier <= 1.5);
    assert.equal(c.verdict, c.multiplier > 1.001 ? 'advantage' : c.multiplier < 0.999 ? 'disadvantage' : 'even');
  }
  assert.ok(cells.some((c) => c.verdict === 'advantage') && cells.some((c) => c.verdict === 'disadvantage'));
  for (const c of cells) assert.ok(Math.abs(c.multiplier + effectiveness(c.hue, 128) - 2) < 1e-9);
  assert.ok(hueChart(null).every((c) => c.multiplier === 1 && c.verdict === 'even'));
  assert.deepEqual(hueChart(0, 90).map((c) => c.hue), [0, 90, 180, 270]);
  assert.throws(() => hueChart(0, 7), /divide 360/);
  assert.ok(Math.abs(cells[0]!.to - cells[0]!.from - (10 * Math.PI) / 180) < 1e-12);
});

test('the roster is marked with the multiplier against each species', () => {
  const store = open();
  const marks = speciesMarks(store.value, 128);
  assert.equal(marks.length, 5);
  const fern = marks.find((m) => m.id === 'fernwick')!;
  assert.equal(fern.hue, 128);
  assert.equal(fern.multiplier, 1);
  const mist = marks.find((m) => m.id === 'mistling')!;
  assert.equal(mist.hue, null);
  assert.equal(mist.multiplier, 1);
  const cind = marks.find((m) => m.id === 'cindrel')!;
  assert.equal(cind.multiplier, effectiveness(128, cind.hue));
});

test('wheel geometry round-trips and focus paths parse', () => {
  for (const h of [0, 45, 128, 270, 359]) {
    const p = pointOnWheel(h, 100, 170, 170);
    assert.ok(Math.abs((hueAtPoint(p.x, p.y, 170, 170)! - h + 540) % 360 - 180) < 1e-9);
  }
  assert.equal(hueAtPoint(170, 170, 170, 170, 5), null);
  assert.equal(hueAtPoint(170, 100, 170, 170), 0);
  assert.equal(hueAtPoint(240, 170, 170, 170), 90);
  assert.deepEqual(parseFocus('moves[1].power'), { index: 1, rest: 'power' });
  assert.deepEqual(parseFocus('moves[0].effects[2].amount'), { index: 0, rest: 'effects[2].amount' });
  assert.deepEqual(parseFocus('moves[3]'), { index: 3, rest: '' });
  assert.equal(parseFocus('species[1].moves'), null);
  assert.equal(parseFocus(undefined), null);
});

test('an edited move is what bootProject returns, so the playtest boots the edited project', () => {
  const store = open();
  const { maps } = readProject();
  let boots = 0;
  store.subscribe(() => {
    // The Playtest's own reaction: boot whatever the store now holds.
    if (store.valid) { boots++; bootProject(store.value, { maps: store.maps }); }
  });
  setMoveField(store, 'frond-lash', 'power', 99);
  addEffect(store, 'frond-lash', { kind: 'recoil', amount: 12 });
  assert.equal(boots, 2);
  const { project } = bootProject(store.value, { maps: store.maps });
  const edited = project.moves.find((m) => m.id === 'frond-lash')!;
  assert.equal(edited.power, 99);
  assert.deepEqual(edited.effects?.at(-1), { kind: 'recoil', amount: 12 });
  assert.equal(project.moves.find((m) => m.id === 'nudge')!.power, 35);
  assert.ok(maps);
  // The battle half (a fight using the edited power) is C-02 and C-03; no battle exists here yet.
});

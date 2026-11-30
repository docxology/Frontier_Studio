// Q-20: the guide that follows the tutorial (steps 1 to 15). Each step's check is a function of the open project (and, for the walk,
// of what the Playtest has seen), so the tests build the project the way the tutorial does, with the studio's own commands, and
// watch each step turn from missing to done. The guide's words are the handbook's, word for word. The page is driven through the
// stand-in page.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { generatorNames } from '../src/world/generators/index.ts';
import { commandsFor } from '../src/studio/commands.ts';
import { addEntry, createTable } from '../src/studio/encounters/model.ts';
import { FIRST_ROUTE_STEPS, contextOf, progress, routeTurns, type GuideContext, type Played } from '../src/studio/guide/steps.ts';
import { GUIDE_STEPS } from '../src/studio/guide/all.ts';
import { startMap, tiles } from '../src/studio/guide/read.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { staleStrings } from '../src/content/strings.ts';
import { record, restart } from '../src/sim/replay.ts';
import { IDLE } from '../src/sim/state.ts';
import { createMap } from '../src/studio/map/model.ts';
import { checkRecordingText } from '../src/studio/playtest/tools.ts';
import { planSave, snapshotOf } from '../src/studio/projectFolder.ts';
import { readRegions, setRegionOrder, setRegionSky, setTuningNumber } from '../src/studio/reveal/model.ts';
import { seenFor } from '../src/studio/seen.ts';
import { addStep, createEvent, createFlag, createTask, setCondition, setStepField, taskLoc } from '../src/studio/story/model.ts';
import { mountGuide } from '../src/studio/guide/index.ts';
import { createSpecies } from '../src/studio/creatures/model.ts';
import { paintCells } from '../src/studio/map/model.ts';
import { createMove } from '../src/studio/moves/model.ts';
import { createProjectStore, type ProjectStore } from '../src/studio/store.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import type { MapFile } from '../src/content/map.ts';
import { readProjectDir } from '../tools/project.mjs';
import { type FakeElement, installFakeDom } from './support/fakedom.ts';
import { skeletonDir } from './support/project.ts';

const DOCS = new URL('../docs/', import.meta.url).pathname;

const open = (skeleton: string): ProjectStore => {
  const { stored, maps } = readProjectDir(skeletonDir(skeleton));
  return createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
};
const field = (store: ProjectStore): MapFile => store.maps.field as MapFile;
const cells = (file: MapFile, x0: number, y0: number, x1: number, y1: number): number[] => {
  const out: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(y * file.width + x);
  return out;
};
const ctx = (store: ProjectStore, played: Played | null = null): GuideContext => contextOf(store, played);
const status = (store: ProjectStore, played: Played | null = null): { done: boolean[]; current: number | null } => {
  const p = progress(FIRST_ROUTE_STEPS, ctx(store, played));
  return { done: p.results.map(r => r.done), current: p.current };
};
const missing = (store: ProjectStore, step: number, played: Played | null = null): string[] => [...FIRST_ROUTE_STEPS[step - 1]!.check(ctx(store, played)).missing];

test('the guide has the fifteen steps of the tutorial, each naming a workshop that exists, and a button only where it says so', () => {
  assert.deepEqual(GUIDE_STEPS.map(s => s.number), Array.from({ length: 15 }, (_, i) => i + 1));
  assert.equal(new Set(GUIDE_STEPS.map(s => s.id)).size, 15);
  const workshops = new Set(WORKSHOPS.map(w => w.id));
  for (const s of GUIDE_STEPS) {
    assert.ok(workshops.has(s.workshop), `${s.id}: workshop ${s.workshop}`);
    assert.equal(/button/.test(s.text), s.action !== undefined, `${s.id}: its text says so exactly when it has a button`);
  }
  assert.deepEqual(GUIDE_STEPS.filter(s => s.action).map(s => s.number), [5, 8, 9, 11, 12, 13]);
});

test('the guide has the seven steps of part one, in the tutorial\'s order, each naming a workshop that exists', () => {
  assert.deepEqual(FIRST_ROUTE_STEPS.map(s => s.number), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(new Set(FIRST_ROUTE_STEPS.map(s => s.id)).size, 7);
  const workshops = new Set(WORKSHOPS.map(w => w.id));
  for (const s of FIRST_ROUTE_STEPS) {
    assert.ok(workshops.has(s.workshop), `${s.id}: workshop ${s.workshop}`);
    assert.ok(s.control.length > 10 && s.text.length > 40);
  }
});

test('the handbook page is the same text: each step\'s heading and its guide paragraph appear in tutorial.md', () => {
  const page = readFileSync(join(DOCS, 'handbook', 'tutorial.md'), 'utf8');
  for (const s of GUIDE_STEPS) {
    assert.ok(page.includes(`### Step ${s.number}: ${s.title}\n\n**In the guide.** ${s.text}\n`), `step ${s.number} has its text under its heading, word for word`);
  }
  assert.equal([...page.matchAll(/\*\*In the guide\.\*\*/g)].length, GUIDE_STEPS.length + 1, 'one paragraph for each step, and the one that introduces the guide');
  assert.deepEqual([...page.matchAll(/^### Step (\d+): /gm)].map(m => Number(m[1])), GUIDE_STEPS.map(s => s.number), 'the guide has every step of the page, in its order');
});

test('the tutorial walked in the studio: each step is missing something until the person does it with the studio\'s own commands', () => {
  const store = open('blank');
  const stack = commandsFor(store);
  assert.deepEqual(status(store), { done: [false, false, false, false, false, false, false], current: 0 }, 'the blank skeleton itself is not a game of your own');
  assert.match(missing(store, 1)[0]!, /blank skeleton itself/);

  // Step 1: the new game the wizard makes has its own id and name.
  store.update(v => ({ ...(v as object), id: 'first-route', name: 'First Route' }));
  assert.deepEqual(status(store).done.slice(0, 1), [true]);
  assert.equal(status(store).current, 1);
  assert.match(missing(store, 2)[0]!, /runs straight along one row/);
  assert.equal(routeTurns(ctx(store)), false);

  // Step 2: take the path off row 8 beyond column 14, climb column 14 to row 4, run east along row 4 to column 21.
  const f = field(store);
  paintCells(stack, f, 'ground', cells(f, 15, 8, 22, 8), 0);
  paintCells(stack, field(store), 'ground', cells(f, 14, 4, 14, 7), 1);
  paintCells(stack, field(store), 'ground', cells(f, 15, 4, 21, 4), 1);
  assert.equal(routeTurns(ctx(store)), true);
  assert.equal(status(store).current, 2);

  // Step 3: the beacon is still where the skeleton put it, on the first straight, now beside nothing.
  assert.match(missing(store, 3)[0]!, /No beacon stands on or beside the path/);
  paintCells(stack, field(store), 'objects', cells(f, 20, 8, 20, 8), 255); // None, where it stood
  assert.match(missing(store, 3)[0]!, /no beacon/i);
  paintCells(stack, field(store), 'objects', cells(f, 21, 4, 21, 4), 7);
  assert.deepEqual(missing(store, 3), []);
  assert.equal(status(store).current, 3);

  // Step 4: three moves and three creatures.
  assert.match(missing(store, 4).join(' '), /1 move; it needs three/);
  for (const name of ['Rootlash', 'Tidepull']) createMove(store, name);
  for (const name of ['Fernkin', 'Tidepip']) {
    const edit = createSpecies(store.value, name);
    assert.ok(edit.ok);
    stack.run(edit.command);
  }
  assert.deepEqual(missing(store, 4), []);
  assert.equal(status(store).current, 4);

  // Step 5: tall grass, a zone over it, a table for the zone, and a first creature (the guide's own button).
  assert.equal(missing(store, 5).length, 2, 'no grass yet (so no zone or table to ask for), and no creature');
  paintCells(stack, field(store), 'ground', cells(f, 6, 9, 12, 11), 2);
  assert.match(missing(store, 5)[0]!, /no encounter zone/);
  paintCells(stack, field(store), 'encounters', cells(f, 6, 9, 12, 11), 1);
  assert.match(missing(store, 5)[0]!, /Zone 1 has no encounter table/);
  createTable(store, 1);
  addEntry(store, 1, 'fernkin');
  assert.deepEqual(missing(store, 5), ["The player begins with no creature. Press the guide's button to give them one."]);
  const step5 = FIRST_ROUTE_STEPS[4]!;
  assert.equal(step5.action!.available(ctx(store)), true);
  step5.action!.run(store);
  assert.deepEqual(missing(store, 5), []);
  assert.equal(step5.action!.available(ctx(store)), false, 'the button goes once the player has a creature');
  assert.deepEqual((store.value as { start: unknown }).start, { party: [{ species: 'wisp', level: 5 }] });
  assert.ok(stack.undo(), 'the button is one undo step');
  assert.equal(missing(store, 5).length, 1);
  assert.ok(stack.redo());
  assert.equal(status(store).current, 5);

  // Step 6: the Playtest says no beacon is lit until the player stands on one.
  assert.match(missing(store, 6)[0]!, /Playtest is not running/);
  assert.match(missing(store, 6, { lit: 0, tasks: [] })[0]!, /No beacon is lit yet/);
  assert.deepEqual(missing(store, 6, { lit: 1, tasks: [] }), []);

  // Step 7: unsaved changes are named; saved, the project passes and every step is done.
  assert.equal(store.dirty, true);
  assert.match(missing(store, 7)[0]!, /unsaved changes/);
  store.markSaved();
  assert.deepEqual(missing(store, 7), []);
  const all = progress(FIRST_ROUTE_STEPS, ctx(store, { lit: 1, tasks: [] }));
  assert.equal(all.current, null);
  assert.ok(all.results.every(r => r.done));
});

test('the finished first route (templates/first-route) passes every check but the walk', () => {
  const store = open('first-route');
  assert.deepEqual(status(store), { done: [true, true, true, true, true, false, true], current: 5 }, 'only the walk waits for the Playtest');
  assert.deepEqual(progress(FIRST_ROUTE_STEPS, ctx(store, { lit: 1, tasks: [] })).current, null);
});

test('step 3 uses the story doctor: a beacon walled off by a rock the route does not pass is not done', () => {
  const store = open('first-route');
  const f = field(store);
  assert.deepEqual(missing(store, 3), [], 'as the tutorial leaves it');
  paintCells(commandsFor(store), f, 'ground', cells(f, 15, 0, 15, 15), 5); // a rock wall across the whole map, path and all
  const found = missing(store, 3);
  assert.ok(found.some(m => /story doctor/.test(m)), found.join(' | '));
});

test('a project with problems says so instead of guessing', () => {
  const store = open('first-route');
  store.update(v => ({ ...(v as object), moves: 'not a list' }));
  assert.equal(store.valid, false);
  assert.match(missing(store, 1)[0]!, /has problems/);
  assert.match(missing(store, 7)[0]!, /has problems/);
});

test('the page: the step you are on, a button to its workshop, what is missing, the first-creature button, and a change of project moves it on', () => {
  const dom = installFakeDom();
  try {
    const store = open('blank');
    store.update(v => ({ ...(v as object), id: 'first-route' }));
    const host = document.createElement('div') as unknown as FakeElement;
    const opened: string[] = [];
    const ticks: (() => void)[] = [];
    let played: Played | null = null;
    mountGuide(host as unknown as HTMLElement, { store, select: id => opened.push(id), played: () => played, every: fn => void ticks.push(fn), title: id => WORKSHOPS.find(w => w.id === id)?.title ?? id });
    const text = (): string => host.textContent;
    assert.match(text(), /Step 2: lay out a route/);
    assert.match(text(), /1 of 15 steps done/);
    host.byText('Open Maps').click();
    assert.deepEqual(opened, ['map']);
    assert.match(text(), /runs straight along one row/);

    // Reading another step does not move the person's place.
    host.byText('4. three creatures').click();
    assert.match(text(), /Step 4: three creatures/);
    assert.match(text(), /Back to step 2/);
    host.byText('Back to step 2').click();
    assert.match(text(), /Step 2: lay out a route/);

    // The project changes (the person paints); the guide moves on by itself.
    const f = field(store);
    const stack = commandsFor(store);
    paintCells(stack, f, 'ground', cells(f, 15, 8, 22, 8), 0);
    paintCells(stack, field(store), 'ground', cells(f, 14, 4, 14, 7), 1);
    paintCells(stack, field(store), 'ground', cells(f, 15, 4, 21, 4), 1);
    assert.match(text(), /Step 3: put the beacon at the end of it/);
    assert.match(text(), /2 of 15 steps done/);

    // The button of step 5 appears only there, and does its one thing.
    host.byText('5. let the player meet them').click();
    assert.equal(host.find(e => e.tag === 'button' && e.textContent === 'Give the player a first creature').length, 1, 'the button is on step 5');
    assert.match(text(), /No tile of the map is tall grass/);
    host.byText('Give the player a first creature').click();
    assert.deepEqual((store.value as { start: unknown }).start, { party: [{ species: 'wisp', level: 5 }] });
    assert.equal(host.find(e => e.tag === 'button' && e.textContent === 'Give the player a first creature').length, 0, 'and goes once it has done its one thing');
    host.byText('3. put the beacon at the end of it').click();
    assert.equal(host.find(e => e.tag === 'button' && e.textContent === 'Give the player a first creature').length, 0, 'it is on no other step');

    // What the Playtest says is read on the page's clock.
    host.byText('6. walk it').click();
    assert.match(text(), /Playtest is not running/);
    played = { lit: 1, tasks: [] };
    for (const tick of ticks) tick();
    assert.match(text(), /This step is done/);
  } finally {
    dom.restore();
  }
});

/** Part one of the tutorial done with the studio's own commands: a game of your own, a bent route, the beacon at its end, three creatures, grass with a table and a first creature. */
function partOne(store: ProjectStore): void {
  const stack = commandsFor(store);
  store.update(v => ({ ...(v as object), id: 'first-route', name: 'First Route' }));
  const f = field(store);
  paintCells(stack, f, 'ground', cells(f, 15, 8, 22, 8), 0);
  paintCells(stack, field(store), 'ground', cells(f, 14, 4, 14, 7), 1);
  paintCells(stack, field(store), 'ground', cells(f, 15, 4, 21, 4), 1);
  paintCells(stack, field(store), 'objects', cells(f, 20, 8, 20, 8), 255);
  paintCells(stack, field(store), 'objects', cells(f, 21, 4, 21, 4), 7);
  for (const name of ['Rootlash', 'Tidepull']) createMove(store, name);
  for (const name of ['Fernkin', 'Tidepip']) {
    const edit = createSpecies(store.value, name);
    assert.ok(edit.ok);
    stack.run(edit.command);
  }
  paintCells(stack, field(store), 'ground', cells(f, 6, 9, 12, 11), 2);
  paintCells(stack, field(store), 'encounters', cells(f, 6, 9, 12, 11), 1);
  createTable(store, 1);
  addEntry(store, 1, 'fernkin');
  FIRST_ROUTE_STEPS[4]!.action!.run(store);
}

const allStatus = (store: ProjectStore, played: Played | null = null): { done: boolean[]; current: number | null } => {
  const p = progress(GUIDE_STEPS, ctx(store, played));
  return { done: p.results.map(r => r.done), current: p.current };
};
const gap = (store: ProjectStore, step: number, played: Played | null = null): string[] => [...GUIDE_STEPS[step - 1]!.check(ctx(store, played)).missing];

test('parts two and three walked in the studio: each step is missing something until the person, or the guide\'s undoable button, does it', () => {
  const store = open('blank');
  const stack = commandsFor(store);
  partOne(store);
  const lit: Played = { lit: 1, tasks: [] };
  assert.deepEqual(allStatus(store, lit).done.slice(0, 6), [true, true, true, true, true, true]);
  store.markSaved();
  assert.equal(allStatus(store, lit).current, 7, 'the next step after part one is the first of part two... after the export check, which is part one\'s last step');
  assert.deepEqual(allStatus(store, lit).done.slice(6), Array(9).fill(false).map((_, i) => i === 0), 'part one is done and saved; nothing of parts two and three is');

  // Step 8: a second map (a workshop's job), then the button for the warps and the sign.
  assert.match(gap(store, 8)[0]!, /game has one map/);
  assert.equal(GUIDE_STEPS[7]!.action!.available(ctx(store)), false, 'no button until there is a second map');
  createMap(store, stack, { name: 'hut', width: 16, height: 16, ground: 0 });
  assert.equal(gap(store, 8).length, 3, 'a way in, a way out and a place to rest are all missing');
  const eight = GUIDE_STEPS[7]!.action!;
  assert.equal(eight.available(ctx(store)), true);
  eight.run(store);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.deepEqual(gap(store, 8), []);
  assert.equal(eight.available(ctx(store)), false, 'the button goes once the maps are joined');
  assert.ok(stack.undo(), 'the button is one undo step');
  assert.equal(gap(store, 8).length, 3);
  assert.ok(stack.redo());
  assert.deepEqual(gap(store, 8), []);

  // Step 9: no item, no flag, no one who gives one; the button adds all three.
  assert.equal(gap(store, 9).length, 3);
  const nine = GUIDE_STEPS[8]!.action!;
  nine.run(store);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.deepEqual(gap(store, 9), []);
  const caretaker = (store.maps.field as unknown as { entities: { id: string; x: number; y: number }[] }).entities.find(e => e.id === 'caretaker')!;
  const at = startMap(ctx(store))!;
  const path = new Set(tiles(at.map, at.kind('path')).map(p => `${p.x},${p.y}`));
  assert.equal(path.has(`${caretaker.x},${caretaker.y}`), false, 'the caretaker is off the route');
  assert.equal([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => path.has(`${caretaker.x + dx!},${caretaker.y + dy!}`)), true, 'and beside it');
  assert.ok(stack.undo());
  assert.equal(gap(store, 9).length, 3, 'undo takes the item, the flags and the person away together');
  assert.ok(stack.redo());

  // Step 10: a task with a deed, a flag it sets and an event that waits for it, made with the story workshop's own commands; then the Playtest does it.
  assert.match(gap(store, 10)[0]!, /No task has a Deed/);
  createFlag(store, 'field-awake', 'flag');
  const region = readRegions(store.value, store.maps)[0]!.name;
  const task = createTask(store, 'Light the field', { region });
  const done = { path: [...taskLoc(store, task).path, 'done'] };
  setCondition(store, { path: [...taskLoc(store, task).path, 'when'] }, { flag: 'beacon:21,4' });
  addStep(store, done, 'set');
  setStepField(store, done, 0, 'flag', 'field-awake');
  addStep(store, done, 'deed');
  assert.match(gap(store, 10)[0]!, /No event starts when the task sets its flag/);
  createEvent(store, 'Field lit', { trigger: { kind: 'flag', flag: 'field-awake' } });
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.match(gap(store, 10)[0]!, /Playtest is not running/);
  assert.match(gap(store, 10, lit)[0]!, /not done in the Playtest/);
  assert.deepEqual(gap(store, 10, { lit: 1, tasks: [task] }), []);

  // Step 11: the trainer.
  assert.equal(gap(store, 11).length, 1);
  const eleven = GUIDE_STEPS[10]!.action!;
  eleven.run(store);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.deepEqual(gap(store, 11), []);
  assert.equal(eleven.available(ctx(store)), false);
  assert.ok(stack.undo());
  assert.equal(gap(store, 11).length, 1, 'the trainer and its flag go together');
  assert.ok(stack.redo());

  // Step 12: a second language, and its table, which Save writes.
  const before = snapshotOf(store.value, store.maps, store.strings);
  store.markSaved();
  assert.equal(gap(store, 12).length, 1);
  const twelve = GUIDE_STEPS[11]!.action!;
  twelve.run(store);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.deepEqual(gap(store, 12), []);
  assert.equal(store.dirty, true, 'a table that is not saved is unsaved work');
  assert.deepEqual(staleStrings(store.project()!, store.maps, store.strings as never), [], 'the line the button writes names text the project has');
  assert.ok(planSave(before, store.value, store.maps, store.strings).writes.some(w => w.path === 'strings/es.json'), 'Save would write strings/es.json');
  assert.ok(stack.undo());
  assert.equal(gap(store, 12).length, 1);
  assert.deepEqual(store.strings, {}, 'undo takes the table out again');
  assert.ok(stack.redo());
  assert.deepEqual(gap(store, 12), []);

  // Step 13: a look for a region and curves of the project's own (the Regions workshop's commands), then the button for the detail.
  assert.equal(gap(store, 13).length, 2);
  const ref = { kind: 'map', map: 'field', index: 0 } as const;
  setRegionSky(store, ref, { top: [0.28, 0.48, 0.82], horizon: [0.86, 0.9, 0.94] });
  setRegionOrder(store, ref, { mode: 'clockwise' });
  assert.equal(gap(store, 13).length, 1, 'the curves are still the defaults');
  setTuningNumber(store, 'texels.to', 0.35);
  assert.match(gap(store, 13)[0]!, /detail/);
  const thirteen = GUIDE_STEPS[12]!.action!;
  assert.equal(thirteen.available(ctx(store)), true);
  thirteen.run(store);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.deepEqual(gap(store, 13), []);
  assert.equal((store.value as { reveal: { detail: string } }).reveal.detail, 'dither');

  // Step 14: a walk recorded in the real simulation and replayed the way the Playtest's Stop does.
  assert.match(gap(store, 14)[0]!, /No walk has been recorded/);
  const { project, state } = bootProject(store.value, { maps: store.maps });
  restart(state, project);
  const rec = record(project, state);
  for (let i = 0; i < 40; i++) rec.step({ ...IDLE, axisX: 1 });
  const recording = rec.stop();
  const bad = checkRecordingText(project, store.maps, JSON.stringify({ ...recording, digest: '0000000000000000' }));
  seenFor(store).recorded({ steps: bad.steps, matched: bad.matched });
  assert.match(gap(store, 14)[0]!, /did not end in its digest/);
  const good = checkRecordingText(project, store.maps, JSON.stringify(recording));
  assert.equal(good.matched, true, good.message);
  seenFor(store).recorded({ steps: good.steps, matched: good.matched });
  assert.deepEqual(gap(store, 14), []);

  // Step 15: the desktop folder, from the saved project; a change afterwards takes the export back.
  assert.match(gap(store, 15)[0]!, /unsaved changes/);
  store.markSaved();
  assert.match(gap(store, 15)[0]!, /No desktop folder/);
  seenFor(store).exportWritten('standalone');
  assert.match(gap(store, 15)[0]!, /No desktop folder/, 'another kind of export is not it');
  seenFor(store).exportWritten('desktop');
  assert.deepEqual(gap(store, 15), []);
  const finished = progress(GUIDE_STEPS, ctx(store, { lit: 1, tasks: [task] }));
  assert.deepEqual(finished.results.filter(r => !r.done).map(r => r.missing), [], 'every one of the fifteen steps is done');
  assert.equal(finished.current, null);
  store.update(v => ({ ...(v as object), name: 'First Route, changed' }));
  assert.match(gap(store, 15)[0]!, /unsaved changes/);
  store.markSaved();
  assert.match(gap(store, 15)[0]!, /No desktop folder/, 'the export no longer matches the project');
});

test('the finished first route has none of parts two and three, and a project with problems says so in each step', () => {
  const store = open('first-route');
  const done = allStatus(store, { lit: 1, tasks: [] });
  assert.deepEqual(done.done.slice(0, 7), [true, true, true, true, true, true, true]);
  assert.equal(done.current, 7);
  store.update(v => ({ ...(v as object), moves: 'not a list' }));
  for (const n of [8, 9, 11, 12, 13, 15]) assert.match(gap(store, n)[0]!, /has problems|have problems/, `step ${n}`);
});

test('the page: the button of step 8 shows once there is a second map, and does its one thing', () => {
  const dom = installFakeDom();
  try {
    const store = open('first-route');
    const host = document.createElement('div') as unknown as FakeElement;
    mountGuide(host as unknown as HTMLElement, { store, select: () => undefined, played: () => ({ lit: 1, tasks: [] }), every: () => undefined, title: id => WORKSHOPS.find(w => w.id === id)?.title ?? id });
    assert.match(host.textContent, /The tutorial: 7 of 15 steps done/);
    assert.match(host.textContent, /Step 8: a second map, a warp and a rest point/);
    assert.match(host.textContent, /game has one map/);
    assert.equal(host.find(e => e.tag === 'button' && e.textContent === 'Join the maps and make a place to rest').length, 0, 'no button without a second map');
    createMap(store, commandsFor(store), { name: 'hut', width: 16, height: 16, ground: 0 });
    assert.match(host.textContent, /Step 7: export the game/, 'the new map is unsaved, so the guide asks for a save first');
    host.byText('8. a second map, a warp and a rest point').click();
    assert.equal(host.find(e => e.tag === 'button' && e.textContent === 'Join the maps and make a place to rest').length, 1);
    host.byText('Join the maps and make a place to rest').click();
    assert.match(host.textContent, /This step is done/, 'the button did its one thing');
    assert.match(host.textContent, /Back to step 9/, 'and the guide has moved on to the next step');
    assert.equal(host.find(e => e.tag === 'button' && e.textContent === 'Join the maps and make a place to rest').length, 0, 'the button goes once it is done');
  } finally {
    dom.restore();
  }
});

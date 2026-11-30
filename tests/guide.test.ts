// Q-20: the guide that follows the first-route tutorial. Each step's check is a function of the open project (and, for the walk,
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
  for (const s of FIRST_ROUTE_STEPS) {
    assert.ok(page.includes(`### Step ${s.number}: ${s.title}\n\n**In the guide.** ${s.text}\n`), `step ${s.number} has its text under its heading, word for word`);
  }
  assert.equal([...page.matchAll(/\*\*In the guide\.\*\*/g)].length, FIRST_ROUTE_STEPS.length + 1, 'one paragraph for each step, and the one that introduces the guide');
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
    assert.match(text(), /1 of 7 steps done/);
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
    assert.match(text(), /2 of 7 steps done/);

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

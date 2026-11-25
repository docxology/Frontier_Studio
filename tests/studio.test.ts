// The studio's headless parts: the project store, its file round trip, and the workshop registry.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { generatedStarter, readProject } from './support/project.ts';
import { PROJECT_FORMAT } from '../src/content/project.ts';
import { identityFor, regionHues } from '../src/studio/identity.ts';
import { createProjectStore, parseProject, projectName, serialiseProject } from '../src/studio/store.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { generatorNames } from '../src/world/generators/index.ts';

// A generated world needs no map files, so the store can be exercised on its own.
const starterText = JSON.stringify(generatedStarter(), null, 2) + '\n';
const starter = () => parseProject(starterText);
const open = (value: unknown = starter()) => createProjectStore(value, generatorNames());
const rename = (name: string) => (p: unknown) => ({ ...(p as object), name });

test('the starter project opens valid and clean', () => {
  const store = open();
  assert.deepEqual(store.problems, []);
  assert.equal(store.valid, true);
  assert.equal(store.dirty, false);
  assert.equal(store.name, 'Starter Frontier');
  assert.ok(store.project());
});

test('update revalidates, marks dirty and notifies; replace opens clean', () => {
  const store = open();
  let calls = 0;
  const stop = store.subscribe(() => calls++);
  store.update(rename('Renamed'));
  assert.equal(store.name, 'Renamed');
  assert.equal(store.dirty, true);
  assert.equal(calls, 1);
  store.update(p => ({ ...(p as object), name: '' }));
  assert.deepEqual(store.problems.map(p => p.path), ['name']);
  assert.equal(store.valid, false);
  assert.equal(store.project(), null);
  store.replace(starter());
  assert.equal(store.dirty, false);
  assert.equal(store.valid, true);
  assert.equal(calls, 3);
  stop();
  store.update(rename('After'));
  assert.equal(calls, 3);
});

test('an edit that restores the saved value is clean again; markSaved clears dirty', () => {
  const store = open();
  store.update(rename('Other'));
  assert.equal(store.dirty, true);
  store.update(rename('Starter Frontier'));
  assert.equal(store.dirty, false);
  store.update(rename('Other'));
  store.markSaved();
  assert.equal(store.dirty, false);
});

test('an invalid project still opens, with every problem and its path', () => {
  const store = open({ format: 2, id: 'x', name: 'Broken', world: { generator: 'nope', seed: 1.5 }, moves: [], species: [{}] });
  assert.equal(store.valid, false);
  assert.ok(store.problems.length > 3);
  assert.ok(store.problems.some(p => p.path === 'world.generator'));
  assert.equal(store.name, 'Broken');
  assert.equal(store.dirty, false);
  assert.equal(open('not an object').problems[0]?.path, '');
});

test('a listener that throws does not stop the others, and the error surfaces', () => {
  const store = open();
  let reached = false;
  store.subscribe(() => { throw new Error('listener failed'); });
  store.subscribe(() => { reached = true; });
  assert.throws(() => store.update(rename('X')), /listener failed/);
  assert.equal(reached, true);
});

test('open, change through the store, save, reopen: the value is unchanged', () => {
  const store = open();
  store.update(p => {
    const project = p as { world: { regions: Array<{ name: string; hue: number }> } };
    return { ...project, name: 'Round Trip', world: { ...project.world, regions: [...project.world.regions, { name: 'Added', hue: 300 }] } };
  });
  const text = store.serialise();
  assert.equal(text.endsWith('\n'), true);
  const reopened = open(parseProject(text));
  assert.deepEqual(reopened.value, store.value);
  assert.deepEqual(reopened.problems, store.problems);
  assert.equal(reopened.serialise(), text);
  assert.equal(reopened.dirty, false);
});

test('saving the starter unchanged and reopening gives the same value', () => {
  assert.deepEqual(parseProject(serialiseProject(starter())), starter());
});

test('a file that is not JSON is refused with a sentence', () => {
  assert.throws(() => parseProject('{ nope'), /not valid JSON/);
  assert.throws(() => serialiseProject(undefined), /no JSON form/);
});

test('projectName falls back for anything without a name', () => {
  assert.equal(projectName(null), '(unnamed project)');
  assert.equal(projectName({ name: 3 }), '(unnamed project)');
  assert.equal(projectName({ name: 'A' }), 'A');
});

test('identity starts gray and takes its hues from the regions', () => {
  assert.deepEqual(regionHues(null), []);
  assert.deepEqual(regionHues({ world: { regions: [{ hue: 10 }, { hue: 400 }, { hue: 'x' }, null, { hue: 200 }] } }), [10, 200]);
  const gray = identityFor({});
  assert.equal(gray.hues.length, 0);
  assert.match(gray.accent, /^#/);
  const tinted = identityFor(starter());
  assert.deepEqual(tinted.hues, [128, 208, 24]);
  assert.match(tinted.accent, /^hsl\(128 /);
  assert.match(tinted.rule, /linear-gradient/);
});

test('workshops: unique ids, planned ones name a backlog entry that exists, live ones mount', () => {
  const backlog = readFileSync(new URL('../docs/BACKLOG.md', import.meta.url), 'utf8');
  assert.equal(new Set(WORKSHOPS.map(w => w.id)).size, WORKSHOPS.length);
  for (const w of WORKSHOPS) {
    assert.equal(typeof w.mount, 'function', w.id);
    assert.ok(w.title && w.blurb, w.id);
    if (w.status === 'planned') {
      assert.ok(w.backlog, `${w.id} names no backlog key`);
      assert.ok(backlog.includes(`### ${w.backlog}:`), `${w.id}: ${w.backlog} is not in docs/BACKLOG.md`);
    }
  }
  // Whichever workshops are live, the playtest is one of them and each can be mounted.
  const live = WORKSHOPS.filter(w => w.status === 'live');
  assert.ok(live.some(w => w.id === 'playtest'));
  for (const w of live) assert.equal(typeof w.mount, 'function', w.id);
});

test('the starter opens valid with its map files, and with problems without them', () => {
  const disk = readProject();
  assert.deepEqual(createProjectStore(disk.stored, generatorNames(), disk.maps).problems, []);
  assert.ok(createProjectStore(disk.stored, generatorNames()).problems.length > 0, 'an authored world needs its maps');
});

test('a project stored in the previous format is migrated as it opens', () => {
  const old: unknown = JSON.parse(readFileSync(new URL('./support/starter-v1.json', import.meta.url), 'utf8'));
  const store = createProjectStore(old, generatorNames());
  assert.deepEqual(store.problems, []);
  assert.equal((store.value as { format: number }).format, PROJECT_FORMAT);
  assert.equal(store.dirty, false);
});

test('an authored project takes its hues from its map files', () => {
  const disk = readProject();
  assert.deepEqual(identityFor(disk.stored).hues, []);
  assert.deepEqual(identityFor(disk.stored, disk.maps).hues, [128, 208, 24, 36, 168, 300, 52, 350, 262]);
});

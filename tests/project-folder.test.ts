// Opening a project folder: which files a project needs, assembling it from their texts, and
// which files a Save writes. Headless; the browser parts (src/studio/folder.ts) only read and write.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { projectDir, readProject } from './support/project.ts';
import { assembleProject, neededPaths, planSave, snapshotOf, stripRoot, type FileText } from '../src/studio/projectFolder.ts';
import { createProjectStore, serialiseProject } from '../src/studio/store.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const diskFiles = (): FileText[] => [
  { path: 'project.json', text: readFileSync(`${projectDir()}/project.json`, 'utf8') },
  ...readdirSync(`${projectDir()}/maps`).map(f => ({ path: `maps/${f}`, text: readFileSync(`${projectDir()}/maps/${f}`, 'utf8') })),
];

test('a directory input names every file after its folder; that part is dropped', () => {
  assert.equal(stripRoot('starter/project.json'), 'project.json');
  assert.equal(stripRoot('starter/maps/meadow.json'), 'maps/meadow.json');
  assert.equal(stripRoot('project.json'), 'project.json');
});

test('the files a project needs are its maps and the art its tilesets name', () => {
  const { stored } = readProject();
  assert.deepEqual(neededPaths(stored), { maps: ['meadow', 'hut', 'reedway', 'lanternford', 'cinderstair', 'glasswell'].map(n => `maps/${n}.json`), art: ['art/frontier-tiles.png'] });
  assert.deepEqual(neededPaths({ world: { generator: 'sample' } }), { maps: [], art: [] });
  assert.deepEqual(neededPaths(null), { maps: [], art: [] });
});

test('the starter folder assembles into a valid project, clean, whose Save has nothing to write', () => {
  const assembled = assembleProject(diskFiles());
  assert.deepEqual(assembled.missing, []);
  const store = createProjectStore(assembled.stored, generatorNames(), assembled.maps);
  assert.deepEqual(store.problems, []);
  assert.equal(store.dirty, false);
  // Hand-formatted files on disk are not "changed" just because Save would format them differently.
  const plan = planSave(snapshotOf(store.value, store.maps), store.value, store.maps);
  assert.deepEqual(plan, { writes: [], left: [] });
});

test('a folder without project.json, or with a file that is not JSON, says so', () => {
  assert.throws(() => assembleProject([]), /no project\.json at its top level/);
  assert.throws(() => assembleProject([{ path: 'project.json', text: '{ nope' }]), /^Error: project\.json: The file is not valid JSON/);
  const files = diskFiles().map(f => (f.path === 'maps/meadow.json' ? { ...f, text: '[1,' } : f));
  assert.throws(() => assembleProject(files), /maps\/meadow\.json is not valid JSON/);
});

test('a listed map the folder lacks is reported by validation, not hidden', () => {
  const assembled = assembleProject(diskFiles().filter(f => f.path !== 'maps/meadow.json'));
  assert.deepEqual(assembled.missing, ['maps/meadow.json']);
  const store = createProjectStore(assembled.stored, generatorNames(), assembled.maps);
  assert.ok(store.problems.some(p => p.path === 'world.maps[0]' && /maps\/meadow\.json/.test(p.message)));
});

test('only the files that changed are written, maps first, and an unlisted map is left alone', () => {
  const assembled = assembleProject(diskFiles());
  const store = createProjectStore(assembled.stored, generatorNames(), assembled.maps);
  const base = snapshotOf(store.value, store.maps);
  store.update(p => ({ ...(p as object), name: 'Renamed' }));
  assert.deepEqual(planSave(base, store.value, store.maps).writes.map(f => f.path), ['project.json']);
  const meadow = store.maps.meadow as { name: string };
  store.updateMaps(maps => ({ ...maps, meadow: { ...meadow, regions: [{ name: 'Only', hue: 10 }, ...(maps.meadow as any).regions.slice(1)] } }));
  const plan = planSave(base, store.value, store.maps);
  assert.deepEqual(plan.writes.map(f => f.path), ['maps/meadow.json', 'project.json']);
  assert.equal(plan.writes[1]!.text, serialiseProject(store.value));
  // A map the project stops listing is not rewritten and not deleted; the plan names it.
  store.update(p => ({ ...(p as { world: object }), world: { ...(p as { world: object }).world, maps: [] } }));
  assert.deepEqual(planSave(base, store.value, store.maps).left, ['meadow', 'hut', 'reedway', 'lanternford', 'cinderstair', 'glasswell'].map(n => `maps/${n}.json`));
});

test('map edits make the store dirty and saving makes it clean', () => {
  const assembled = assembleProject(diskFiles());
  const store = createProjectStore(assembled.stored, generatorNames(), assembled.maps);
  assert.equal(store.dirty, false);
  const meadow = store.maps.meadow as { regions: { name: string }[] };
  store.updateMaps(maps => ({ ...maps, meadow: { ...meadow, regions: [{ ...meadow.regions[0]!, name: 'Else' }, ...meadow.regions.slice(1)] } }));
  assert.equal(store.dirty, true);
  store.markSaved();
  assert.equal(store.dirty, false);
  store.replace(assembled.stored, assembled.maps);
  assert.equal(store.dirty, false);
});

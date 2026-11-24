// Art in a project folder: the paths a project needs, opening them with a decoder passed in,
// what Save writes (and refuses), and a round trip through those files. Headless: PNG bytes are
// read and written with tests/support/png.ts instead of the browser's canvas.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { projectDir, readProject } from './support/project.ts';
import { decodePng, encodePng } from './support/png.ts';
import { commandsFor } from '../src/studio/commands.ts';
import { strokeCommand } from '../src/studio/art/model.ts';
import { PROVENANCE_PATH, type FolderFile, assembleArt, assembleProject, neededArtPaths, parseProvenance, partialAlpha, planArtSave, planSave, snapshotOf } from '../src/studio/projectFolder.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import type { AtlasImage } from '../src/world/art.ts';

const FILE = 'frontier-tiles.png';
const decode = async (bytes: Uint8Array): Promise<AtlasImage> => decodePng(Buffer.from(bytes));
const encode = async (image: AtlasImage): Promise<Uint8Array> => encodePng({ width: image.width, height: image.height, data: Uint8ClampedArray.from(image.data) });

const starterFiles = (): FolderFile[] => [
  { path: 'project.json', text: readFileSync(`${projectDir()}/project.json`, 'utf8') },
  ...readdirSync(`${projectDir()}/maps`).map(f => ({ path: `maps/${f}`, text: readFileSync(`${projectDir()}/maps/${f}`, 'utf8') })),
  { path: `art/${FILE}`, bytes: new Uint8Array(readFileSync(`${projectDir()}/art/${FILE}`)) },
  { path: PROVENANCE_PATH, text: readFileSync(`${projectDir()}/art/PROVENANCE.json`, 'utf8') },
];

/** Open a folder's files the way the shell does: project, maps, then art through setArt. */
async function openFiles(files: readonly FolderFile[]) {
  const assembled = assembleProject(files.filter((f): f is FolderFile & { text: string } => f.text !== undefined));
  const art = await assembleArt(assembled.stored, files, decode);
  const store = createProjectStore(assembled.stored, generatorNames(), assembled.maps);
  store.setArt(art.images, art.provenance);
  return { store, art };
}

test('a project needs art/<file> for each tileset atlas, then art/PROVENANCE.json', () => {
  const { stored } = readProject();
  assert.deepEqual(neededArtPaths(stored), [`art/${FILE}`, 'art/PROVENANCE.json']);
  assert.deepEqual(neededArtPaths({ world: { generator: 'sample' } }), ['art/PROVENANCE.json']);
  assert.deepEqual(neededArtPaths(null), ['art/PROVENANCE.json']);
});

test('opening the starter folder gives its image and its record, clean, with nothing to say', async () => {
  const { store, art } = await openFiles(starterFiles());
  assert.deepEqual(art.notes, []);
  assert.deepEqual(Object.keys(store.art), [FILE]);
  assert.equal(store.provenance[FILE]!.author, 'The Frontier Studio project');
  assert.equal(store.dirty, false);
  assert.equal((await planArtSave(store, encode)).writes.length, 0);
});

test('a missing image, a missing or broken record and a record without an entry are each named, and the project still opens', async () => {
  const noImage = await openFiles(starterFiles().filter(f => f.path !== `art/${FILE}`));
  assert.deepEqual(noImage.art.notes, [`art/${FILE} is not in the folder`]);
  assert.deepEqual(noImage.store.art, {});
  assert.deepEqual(noImage.store.problems, []);

  const noRecord = await openFiles(starterFiles().filter(f => f.path !== PROVENANCE_PATH));
  assert.deepEqual(noRecord.art.notes, [`${PROVENANCE_PATH} is not in the folder`]);
  assert.deepEqual(Object.keys(noRecord.store.art), [FILE]);

  const broken = await openFiles(starterFiles().map(f => (f.path === PROVENANCE_PATH ? { ...f, text: '{ nope' } : f)));
  assert.match(broken.art.notes[0]!, /art\/PROVENANCE\.json is not valid JSON/);

  const empty = await openFiles(starterFiles().map(f => (f.path === PROVENANCE_PATH ? { ...f, text: '{"files":{}}' } : f)));
  assert.deepEqual(empty.art.notes, [`${PROVENANCE_PATH} has no record for ${FILE}`]);

  const undecodable = await assembleArt(readProject().stored, starterFiles(), async () => { throw new Error('not a PNG'); });
  assert.deepEqual(undecodable.notes, [`art/${FILE} could not be decoded (not a PNG)`]);
  assert.deepEqual(undecodable.images, {});
});

test('provenance text without a files object is refused with a sentence; fields that are not text read as empty', () => {
  assert.throws(() => parseProvenance('[]'), /has no "files" object/);
  assert.deepEqual(parseProvenance('{"files":{"a.png":{"origin":3,"author":"me"}}}'), { 'a.png': { origin: '', author: 'me', terms: '' } });
});

test('partly transparent pixels are counted and located; opaque and clear ones are not', () => {
  const data = new Uint8ClampedArray(2 * 2 * 4);
  data.set([10, 20, 30, 255], 0);
  data.set([40, 50, 60, 128], 12); // pixel (1,1)
  data.set([40, 50, 60, 1], 8); // pixel (0,1)
  assert.deepEqual(partialAlpha({ width: 2, height: 2, data }), { count: 2, first: { x: 0, y: 1 } });
  assert.deepEqual(partialAlpha({ width: 1, height: 1, data: new Uint8ClampedArray([1, 2, 3, 0]) }), { count: 0, first: null });
});

test('Save writes a changed image as PNG and the records, and a round trip gives back the edit and an unchanged project', async () => {
  const files = starterFiles();
  const { store } = await openFiles(files);
  const before = store.art[FILE]!;
  const base = snapshotOf(store.value, store.maps);
  commandsFor(store).run(strokeCommand(FILE, { col: 0, row: 4 }, 'pencil', [{ x: 3, y: 3 }], [12, 34, 56, 255]));
  assert.equal(store.dirty, true);

  const plan = await planArtSave(store, encode);
  assert.equal(plan.refused, null);
  assert.deepEqual(plan.writes.map(f => f.path), [`art/${FILE}`, PROVENANCE_PATH]);
  assert.deepEqual(planSave(base, store.value, store.maps).writes, [], 'the project and maps are unchanged');

  // Reopen from the files Save wrote laid over the old folder.
  const written = new Map(plan.writes.map(f => [f.path, f]));
  const reopened = await openFiles(files.map(f => written.get(f.path) ?? f));
  assert.deepEqual(reopened.art.notes, []);
  assert.deepEqual(reopened.store.art[FILE]!.data, store.art[FILE]!.data);
  assert.notDeepEqual(reopened.store.art[FILE]!.data, before.data);
  assert.deepEqual(reopened.store.provenance, store.provenance);
  assert.deepEqual(reopened.store.value, store.value);
  assert.equal(reopened.store.dirty, false);
});

test('a changed image whose record lacks a field refuses the art with a sentence naming file and field', async () => {
  const { store } = await openFiles(starterFiles());
  commandsFor(store).run(strokeCommand(FILE, { col: 0, row: 4 }, 'pencil', [{ x: 3, y: 3 }], [12, 34, 56, 255]));
  store.updateProvenance(p => ({ ...p, [FILE]: { ...p[FILE]!, terms: ' ' } }));
  const plan = await planArtSave(store, encode);
  assert.deepEqual(plan.writes, []);
  assert.equal(plan.refused, `The art was not saved: ${FILE} lacks terms.`);
});

test('an image holding partial alpha refuses the art with a sentence', async () => {
  const { store } = await openFiles(starterFiles());
  store.updateArt(art => {
    const image = art[FILE]!;
    const data = Uint8ClampedArray.from(image.data);
    data.set([10, 20, 30, 100], 0);
    return { ...art, [FILE]: { ...image, data } };
  });
  const plan = await planArtSave(store, encode);
  assert.deepEqual(plan.writes, []);
  assert.match(plan.refused!, new RegExp(`${FILE} has 1 partly transparent pixel \\(the first at 0,0\\)`));
});

test('a record-only change writes just art/PROVENANCE.json', async () => {
  const { store } = await openFiles(starterFiles());
  store.updateProvenance(p => ({ ...p, [FILE]: { ...p[FILE]!, author: 'Someone else' } }));
  const plan = await planArtSave(store, encode);
  assert.deepEqual(plan.writes.map(f => f.path), [PROVENANCE_PATH]);
  assert.match(plan.writes[0]!.text!, /Someone else/);
});

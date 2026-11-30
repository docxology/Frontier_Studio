// The art workshop's model: cell-limited pixel operations, strokes as one undo step, palettes,
// cells and kind assignments, atlases that cannot be saved without a record, the reveal preview,
// and that a tile drawn in the studio reaches both views through the store.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createFrame } from '../src/render/frame.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { tileColor } from '../src/render/textures.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { artFilesToSave, canSave, changedArtFiles } from '../src/studio/art/files.ts';
import {
  CELL, CLEAR, type Rgba, addCellCommand, assignCommand, blankImage, cellProblem, clearCell, clearCommand, copyCell, extractPalette, fillCell, fromHex,
  importProblems, isGray, isOneHue, kindsUsing, mirrorCell, newAtlasCommands, paintPixels, parseFocus, pixelAt, previewFrames, regionPalette, provenanceFieldCommand, shiftCell,
  strokeCommand, strokePoints, toHex, type AtlasShape,
} from '../src/studio/art/model.ts';
import { commandsFor } from '../src/studio/commands.ts';
import { createProjectStore } from '../src/studio/store.ts';
import type { AtlasImage } from '../src/world/art.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { projectDir, readProject } from './support/project.ts';

const RED: Rgba = [255, 0, 0, 255];
const BLUE: Rgba = [0, 0, 255, 255];
const FILE = 'frontier-tiles.png';

/** A 2 by 2 cell image, all clear. */
const sheet = () => blankImage(2, 2);
const px = (img: AtlasImage, col: number, row: number, x: number, y: number) => pixelAt(img, { col, row }, x, y);

function openStarter() {
  const { stored, maps, atlases } = readProject();
  const store = createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
  const provenance = JSON.parse(readFileSync(`${projectDir()}/art/PROVENANCE.json`, 'utf8')).files;
  store.setArt(structuredClone(atlases) as never, provenance);
  return { store, stored, maps, atlases };
}

test('pencil and erase change only the chosen pixels of the chosen cell, and refuse a pixel outside it', () => {
  const a = sheet();
  const b = paintPixels(a, { col: 1, row: 0 }, [{ x: 0, y: 0 }, { x: 15, y: 15 }], RED);
  assert.deepEqual(px(b, 1, 0, 0, 0), RED);
  assert.deepEqual(px(b, 1, 0, 15, 15), RED);
  assert.deepEqual(px(b, 0, 0, 15, 15), CLEAR);
  assert.deepEqual(px(a, 1, 0, 0, 0), CLEAR, 'the original is not edited');
  assert.deepEqual(px(paintPixels(b, { col: 1, row: 0 }, [{ x: 0, y: 0 }], CLEAR), 1, 0, 0, 0), CLEAR);
  assert.throws(() => paintPixels(a, { col: 0, row: 0 }, [{ x: 16, y: 0 }], RED), /outside the 16 by 16 cell/);
  assert.throws(() => paintPixels(a, { col: 2, row: 0 }, [{ x: 0, y: 0 }], RED), /outside the 32 by 32 image/);
});

test('fill stays inside the cell and inside the connected colour', () => {
  let img = paintPixels(sheet(), { col: 0, row: 0 }, Array.from({ length: 16 }, (_, y) => ({ x: 8, y })), BLUE); // a wall down the middle
  img = fillCell(img, { col: 0, row: 0 }, { x: 0, y: 0 }, RED);
  assert.deepEqual(px(img, 0, 0, 7, 15), RED);
  assert.deepEqual(px(img, 0, 0, 9, 0), CLEAR, 'the wall holds the fill back');
  assert.deepEqual(px(img, 0, 0, 8, 3), BLUE);
  assert.deepEqual(px(img, 1, 0, 0, 0), CLEAR, 'the next cell is untouched although it is also clear');
  assert.deepEqual(px(img, 0, 1, 0, 0), CLEAR);
  assert.deepEqual(fillCell(img, { col: 0, row: 0 }, { x: 0, y: 0 }, RED).data, img.data, 'filling with the colour already there changes nothing');
});

test('mirror, shift, copy and clear work on one cell', () => {
  const dot = paintPixels(sheet(), { col: 0, row: 0 }, [{ x: 1, y: 2 }], RED);
  const h = mirrorCell(dot, { col: 0, row: 0 }, 'horizontal');
  assert.deepEqual(px(h, 0, 0, 14, 2), RED);
  assert.deepEqual(px(h, 0, 0, 1, 2), CLEAR);
  const v = mirrorCell(dot, { col: 0, row: 0 }, 'vertical');
  assert.deepEqual(px(v, 0, 0, 1, 13), RED);
  assert.deepEqual(mirrorCell(h, { col: 0, row: 0 }, 'horizontal').data, dot.data, 'mirroring twice is the identity');
  const s = shiftCell(dot, { col: 0, row: 0 }, 15, -3);
  assert.deepEqual(px(s, 0, 0, 0, 15), RED, 'what leaves one side comes back on the other, inside the cell');
  assert.deepEqual(px(s, 1, 0, 0, 15), CLEAR);
  const c = copyCell(dot, { col: 0, row: 0 }, { col: 1, row: 1 });
  assert.deepEqual(px(c, 1, 1, 1, 2), RED);
  assert.deepEqual(px(c, 0, 0, 1, 2), RED);
  assert.deepEqual(px(clearCell(c, { col: 0, row: 0 }), 0, 0, 1, 2), CLEAR);
  assert.deepEqual(px(clearCell(c, { col: 0, row: 0 }), 1, 1, 1, 2), RED);
  assert.throws(() => shiftCell(dot, { col: 0, row: 0 }, 0.5, 0), /whole number/);
});

test('a stroke is joined without gaps and counted once', () => {
  const points = strokePoints([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 3 }]);
  assert.deepEqual(points.map(p => `${p.x},${p.y}`), ['0,0', '1,0', '2,0', '3,0', '4,0', '5,0', '5,1', '5,2', '5,3']);
});

test('a stroke is one undo step, a fill another, and undo puts the pixels back', () => {
  const { store } = openStarter();
  const stack = commandsFor(store);
  const before = store.art[FILE]!;
  stack.run(strokeCommand(FILE, { col: 0, row: 4 }, 'pencil', [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }], RED));
  assert.equal(stack.undoLabel, 'Draw 19 pixels');
  assert.deepEqual(pixelAt(store.art[FILE]!, { col: 0, row: 4 }, 9, 5), RED);
  assert.equal(store.dirty, true);
  stack.undo();
  assert.deepEqual(store.art[FILE]!.data, before.data);
  assert.equal(store.dirty, false);
  assert.equal(stack.canUndo, false, 'one stroke was one step');
  stack.redo();
  assert.deepEqual(pixelAt(store.art[FILE]!, { col: 0, row: 4 }, 9, 5), RED);
  stack.run(clearCommand(FILE, { col: 0, row: 4 }));
  assert.equal(stack.undoLabel, 'Clear cell');
  stack.undo();
  assert.deepEqual(pixelAt(store.art[FILE]!, { col: 0, row: 4 }, 9, 5), RED);
});

test('a command on an image that is not open is refused with a sentence', () => {
  const { store } = openStarter();
  assert.throws(() => commandsFor(store).run(clearCommand('missing.png', { col: 0, row: 0 })), /art\/missing\.png, which is not open/);
});

test('palette: the colours of a cell, most used first, without see-through pixels', () => {
  let img = paintPixels(sheet(), { col: 0, row: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], RED);
  img = paintPixels(img, { col: 0, row: 0 }, [{ x: 3, y: 0 }], BLUE);
  assert.deepEqual(extractPalette(img, { col: 0, row: 0 }), [{ color: RED, count: 3 }, { color: BLUE, count: 1 }]);
  assert.deepEqual(extractPalette(img, { col: 1, row: 1 }), []);
  assert.equal(extractPalette(img).length, 2);
  assert.equal(toHex([255, 128, 0, 255]), '#ff8000');
  assert.deepEqual(fromHex('#00ff10'), [0, 255, 16, 255]);
  assert.throws(() => fromHex('red'), /not a colour/);
  const { atlases } = readProject();
  assert.ok(extractPalette(atlases[FILE]!, { col: 0, row: 4 }).length > 1, 'the starter grass uses several colours');
});

test('cells: adding checks the name and the place; assigning changes the kind and not the rest; both undo', () => {
  const { store } = openStarter();
  const stack = commandsFor(store);
  const atlas = (store.value as { tilesets: { atlas: AtlasShape }[] }).tilesets[0]!.atlas;
  const image = store.art[FILE]!;
  assert.match(cellProblem(atlas, image, 'Bad Name', 9, 9)!, /lowercase/);
  assert.match(cellProblem(atlas, image, 'grass', 9, 9)!, /already has a cell named 'grass'/);
  assert.match(cellProblem(atlas, image, 'fresh', 0, 4)!, /already holds the cell 'grass'/);
  assert.match(cellProblem(atlas, image, 'fresh', 99, 0)!, /outside/);
  assert.equal(cellProblem(atlas, image, 'fresh', 6, 4), null);
  assert.throws(() => addCellCommand(store.value, 0, image, 'grass', 6, 4), /already has a cell/);
  stack.run(addCellCommand(store.value, 0, image, 'fresh', 6, 4));
  assert.deepEqual(store.problems, []);
  const cells = () => (store.value as { tilesets: { atlas: AtlasShape }[] }).tilesets[0]!.atlas.cells;
  assert.equal(cells().at(-1)!.name, 'fresh');
  stack.run(assignCommand(store.value, 0, 'sand', 'cell', 'fresh'));
  stack.run(assignCommand(store.value, 0, 'sand', 'face', 'fresh'));
  const sand = () => (store.value as { tilesets: { atlas: AtlasShape }[] }).tilesets[0]!.atlas.kinds.find(k => k.key === 'sand')!;
  assert.deepEqual(sand(), { key: 'sand', cell: 'fresh', edges: true, face: 'fresh' });
  assert.deepEqual(kindsUsing((store.value as { tilesets: { atlas: AtlasShape }[] }).tilesets[0]!.atlas, 'fresh').map(k => `${k.key}:${k.slot}`), ['sand:cell', 'sand:face']);
  stack.run(assignCommand(store.value, 0, 'sand', 'face', null));
  assert.equal('face' in sand(), false);
  assert.deepEqual(store.problems, []);
  stack.undo();
  stack.undo();
  stack.undo();
  assert.equal(sand().cell, 'sand');
  assert.throws(() => assignCommand(store.value, 0, 'lava', 'cell', 'fresh'), /no tile kind 'lava'/);
  assert.throws(() => assignCommand(store.value, 0, 'sand', 'cell', 'nowhere'), /no cell named 'nowhere'/);
  assert.throws(() => assignCommand(store.value, 0, 'sand', 'cell', null), /needs a top cell/);
});

test('an import cannot be saved until it has an origin, an author and terms', () => {
  assert.deepEqual(canSave(undefined), ['origin', 'author', 'terms']);
  assert.deepEqual(canSave({ origin: 'drawn by me', author: '  ', terms: 'CC0' }), ['author']);
  assert.deepEqual(canSave({ origin: 'a', author: 'b', terms: 'c' }), []);

  const { store } = openStarter();
  const stack = commandsFor(store);
  assert.equal(artFilesToSave(store).files.length, 0);
  const imported = { ...blankImage(2, 1), data: Uint8ClampedArray.from({ length: 32 * 16 * 4 }, (_, i) => (i % 4 === 3 ? 255 : i % 251)) };
  assert.deepEqual(importProblems('Bad.PNG', imported), ["The file name 'Bad.PNG' must be lowercase letters, digits, dots, hyphens or underscores, ending in .png."]);
  assert.match(importProblems('odd.png', { width: 20, height: 16, data: new Uint8ClampedArray(20 * 16 * 4) })[0]!, /whole multiples/);
  assert.throws(() => newAtlasCommands(store.value, 0, FILE, imported, CELL, new Set(Object.keys(store.art))), /already exists/);
  stack.group('Import extra.png', () => { for (const c of newAtlasCommands(store.value, 0, 'extra.png', imported)) stack.run(c); });
  assert.deepEqual(store.problems, [], 'the project stays valid with the new atlas');
  assert.equal(stack.undoLabel, 'Import extra.png', 'the whole import is one step');
  let plan = artFilesToSave(store);
  assert.deepEqual(plan.files.map(f => [f.file, f.missing.join('+')]), [['extra.png', 'origin+author+terms']]);
  assert.equal(plan.ready, false);
  stack.run(provenanceFieldCommand('extra.png', 'origin', 'Drawn by the creator'));
  stack.run(provenanceFieldCommand('extra.png', 'author', 'A creator'));
  assert.equal(artFilesToSave(store).ready, false, 'terms are still missing');
  stack.run(provenanceFieldCommand('extra.png', 'terms', 'CC0'));
  plan = artFilesToSave(store);
  assert.equal(plan.ready, true);
  assert.ok(plan.files[0]!.image);
  const text = JSON.parse(plan.provenanceText);
  assert.deepEqual(Object.keys(text.files), ['extra.png', FILE]);
  assert.equal(text.files['extra.png'].terms, 'CC0');
  store.markSaved();
  assert.equal(store.dirty, false);
  assert.equal(artFilesToSave(store).files.length, 0);
  stack.undo();
  assert.equal(artFilesToSave(store).files[0]!.file, 'extra.png', 'an undone record shows as changed again');
});

test('a new blank atlas is a grid of see-through cells, and a drawn change of one starter file lists only that file', () => {
  const img = blankImage(3, 2);
  assert.equal(img.width, 48);
  assert.ok(img.data.every(v => v === 0));
  assert.throws(() => blankImage(0, 1), /from 1 to 64/);
  const { store, atlases } = openStarter();
  assert.deepEqual(changedArtFiles(store.art, store.provenance, store.artBaseline.art, store.artBaseline.provenance), []);
  commandsFor(store).run(clearCommand(FILE, { col: 0, row: 4 }));
  const plan = artFilesToSave(store);
  assert.deepEqual(plan.files.map(f => f.file), [FILE]);
  assert.deepEqual(plan.files[0]!.missing, [], 'the starter file already has a record');
  assert.ok(atlases[FILE], 'the disk image was not edited');
});

test('reveal preview: gray at 0, one hue at 0.5, and every frame is the cell tiled 3 by 3', () => {
  const { atlases } = readProject();
  const frames = previewFrames(atlases[FILE]!, { col: 0, row: 4 }, 200);
  assert.deepEqual(frames.map(f => f.exploration), [0, 0.3, 0.5, 0.7, 1]);
  assert.ok(frames.every(f => f.width === 48 && f.height === 48 && f.data.length === 48 * 48 * 4));
  assert.equal(isGray(frames[0]!), true, 'unexplored art reads in gray');
  assert.equal(isGray(frames[4]!), false, 'open art has colour');
  assert.equal(isOneHue(frames[2]!, 200), true, 'half explored art shows only the signature hue');
  assert.equal(isGray(frames[2]!), false);
  assert.equal(isOneHue(frames[4]!, 200), false, 'fully open art shows its own colours');
  // The same cell tiled: the second tile repeats the first.
  const f = frames[4]!;
  assert.deepEqual(f.data.slice(0, 16 * 4), f.data.slice(16 * 4, 32 * 4));
  assert.notDeepEqual(previewFrames(atlases[FILE]!, { col: 0, row: 4 }, 20)[2]!.data, frames[2]!.data, 'another signature hue gives another picture');
});

test('reveal preview with a region: its colour order and tinted mist are the ones the views use, and a region without either changes nothing', () => {
  const { atlases, stored, maps } = readProject();
  const cell = { col: 0, row: 4 };
  const plain = previewFrames(atlases[FILE]!, cell, 200);
  assert.deepEqual(previewFrames(atlases[FILE]!, cell, 200, undefined, undefined, undefined, undefined, {}).map(f => f.data), plain.map(f => f.data));
  const region = { order: { mode: 'clockwise' as const }, mist: { hue: 30, strength: 0.3 } };
  const marked = previewFrames(atlases[FILE]!, cell, 200, undefined, undefined, undefined, undefined, region);
  assert.equal(isGray(marked[0]!), true, 'gray stays gray whatever the region says');
  assert.notDeepEqual(marked[3]!.data, plain[3]!.data, 'where hues are opening the order changes the picture');
  assert.equal(isOneHue(marked[2]!, 200), true, 'one hue at the Mono stage, order or not');
  // The first region of the starter's maps that has an order or a mist is found by its signature hue.
  const found = regionPalette(stored, maps, 300);
  assert.deepEqual(found, { order: { mode: 'clockwise' } });
  assert.deepEqual(regionPalette(stored, maps, 168), { mist: { hue: 168, strength: 0.18 } });
  assert.equal(regionPalette(stored, maps, 1), undefined);
});

test('focus: a validation path selects its tileset and kind', () => {
  assert.deepEqual(parseFocus('tilesets[0].kinds[1].color'), { tileset: 0, kind: 1 });
  assert.deepEqual(parseFocus('tilesets[2].atlas.file'), { tileset: 2, kind: null });
  assert.equal(parseFocus('species[1].name'), null);
  assert.equal(parseFocus(undefined), null);
});

test('a tile drawn in the studio reaches the playtest boot and both views', () => {
  const { store, maps } = openStarter();
  const cell = { col: 0, row: 4 }; // grass
  const all = Array.from({ length: 256 }, (_, i) => ({ x: i % 16, y: Math.floor(i / 16) }));
  const MAGENTA: Rgba = [255, 0, 255, 255];
  const grassOf = (state: { map: { kinds?: readonly { key: string }[] } }) => state.map.kinds!.find(k => k.key === 'grass')! as never;
  const frames = (stored: unknown, atlases?: Record<string, never>) => {
    const { state } = bootProject(stored, atlases ? { maps, atlases } : { maps });
    state.field.values.fill(1);
    const out = [drawTopDown, drawFirstPerson].map(draw => {
      const frame = createFrame(240, 160);
      draw(state, frame);
      return frame.data;
    });
    return { state, out };
  };
  const stack = commandsFor(store);
  const seen: unknown[] = [];
  store.subscribe(() => seen.push(store.value));
  const valueBefore = store.value;
  const before = frames(store.value, store.art as never);
  stack.run(strokeCommand(FILE, cell, 'pencil', all, MAGENTA));
  assert.notEqual(store.value, valueBefore, 'the playtest sees a new project value and reboots');
  assert.equal(seen.length, 1);
  // The page path: the playtest boots without images, and gets the ones the store handed to the page.
  const after = frames(store.value);
  assert.deepEqual(tileColor(grassOf(after.state), 0.4, 0.6, 3, 3), [1, 0, 1]);
  assert.notDeepEqual(after.out[0], before.out[0], 'top-down changed');
  assert.notDeepEqual(after.out[1], before.out[1], 'first person changed');
  stack.undo();
  const undone = frames(store.value);
  assert.deepEqual(undone.out[0], before.out[0]);
  assert.deepEqual(undone.out[1], before.out[1]);
});

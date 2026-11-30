// The map workshop's model: every action is a command, and every command undoes exactly.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coreStarter, readProject } from './support/project.ts';
import { type MapFile, NO_OBJECT, decodeMap } from '../src/content/map.ts';
import { createRng } from '../src/core/rng.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { step } from '../src/sim/step.ts';
import { IDLE } from '../src/sim/state.ts';
import { createCommandStack } from '../src/studio/commands.ts';
import {
  HEIGHT_MAX, HEIGHT_MODES, isHeightMode, readHeights, readPaintLayer,
  authoredWorld, blockedAt, brushCells, cellValue, createMap, deleteMap, fillCells, paintCells, parseFocus, readLayer, rectCells, resizeCommand, resizeFile, resizeProblem, setStart,
  tilesetOf, valueProblem,
} from '../src/studio/map/model.ts';
import { assembleProject, snapshotOf, planSave } from '../src/studio/projectFolder.ts';
import { createProjectStore, serialiseProject } from '../src/studio/store.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const open = () => {
  const { stored, maps } = coreStarter();
  const store = createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
  return { store, stack: createCommandStack(store) };
};
type Open = ReturnType<typeof open>;
const snapshot = ({ store }: Open) => serialiseProject(store.value) + JSON.stringify(store.maps);
const meadow = ({ store }: Open) => store.maps.meadow as MapFile;
const GRASS = 0;
const PATH = 1;
const WATER = 3;
const SAND = 6;

test('a brush stroke is one undo step and changes exactly the cells it covers', () => {
  const o = open();
  const before = snapshot(o);
  const file = meadow(o);
  const cells = brushCells(file, [{ x: 12, y: 12 }, { x: 18, y: 12 }, { x: 18, y: 15 }], 1);
  assert.equal(cells.length, 7 + 3, 'a line of seven cells, then three more down, sharing the corner');
  const result = paintCells(o.stack, file, 'ground', cells, SAND);
  assert.ok(result.changed > 0);
  assert.equal(o.stack.undoLabel, `Paint ${result.changed} ground cells`);
  const ground = readLayer(meadow(o), 'ground');
  for (const i of cells) assert.equal(ground[i], SAND);
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  assert.ok(o.store.dirty, 'a painted map is an unsaved project');
  o.stack.undo();
  assert.equal(o.stack.canUndo, false, 'one stroke, one step');
  assert.equal(snapshot(o), before);
  assert.equal(o.store.dirty, false);
  o.stack.redo();
  assert.equal(readLayer(meadow(o), 'ground')[cells[0]!], SAND);
});

test('painting what is already there makes no step', () => {
  const o = open();
  const file = meadow(o);
  const ground = readLayer(file, 'ground');
  const same = [5 * file.width + 5];
  assert.equal(paintCells(o.stack, file, 'ground', same, ground[same[0]!]!).changed, 0);
  assert.equal(o.stack.canUndo, false);
});

test('a brush of several cells is a square, clipped to the map', () => {
  const file = meadow(open());
  assert.equal(brushCells(file, [{ x: 10, y: 10 }], 3).length, 9);
  assert.equal(brushCells(file, [{ x: 0, y: 0 }], 3).length, 4, 'the corner clips');
  assert.throws(() => brushCells(file, [{ x: 1, y: 1 }], 0), /1 to 16/);
});

test('fill covers the connected cells of one value and no others', () => {
  const o = open();
  const file = meadow(o);
  const ground = readLayer(file, 'ground');
  const at = { x: 2, y: 2 };
  const area = fillCells(file, ground, at.x, at.y);
  const target = ground[at.y * file.width + at.x]!;
  for (const i of area) assert.equal(ground[i], target);
  // Every neighbour of the area that is not in it holds a different value.
  const inArea = new Set(area);
  for (const i of area) {
    const x = i % file.width;
    const y = (i - x) / file.width;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as [number, number][]) {
      if (nx < 0 || ny < 0 || nx >= file.width || ny >= file.height) continue;
      const n = ny * file.width + nx;
      if (!inArea.has(n)) assert.notEqual(ground[n], target);
    }
  }
  const before = snapshot(o);
  paintCells(o.stack, file, 'ground', area, target === SAND ? GRASS : SAND, 'Fill');
  assert.match(o.stack.undoLabel!, /^Fill \d+ ground cells$/);
  o.stack.undo();
  assert.equal(snapshot(o), before);
});

test('rectangles are clipped and include both corners', () => {
  const file = meadow(open());
  assert.equal(rectCells(file, { x: 3, y: 3 }, { x: 5, y: 4 }).length, 6);
  assert.equal(rectCells(file, { x: 5, y: 4 }, { x: 3, y: 3 }).length, 6, 'in either direction');
  assert.equal(rectCells(file, { x: -5, y: -5 }, { x: 1, y: 1 }).length, 4);
});

test('every layer paints, stays valid, and undoes', () => {
  const o = open();
  const before = snapshot(o);
  const file0 = meadow(o);
  const area = rectCells(file0, { x: 20, y: 20 }, { x: 23, y: 22 });
  const values = { ground: PATH, objects: NO_OBJECT - 251 /* 4, a tree */, collision: 1, regions: 2, encounters: 7 } as const;
  for (const [layer, value] of Object.entries(values) as [keyof typeof values, number][]) {
    paintCells(o.stack, meadow(o), layer, area, value);
    assert.ok(o.store.valid, `${layer}: ${JSON.stringify(o.store.problems)}`);
    const cells = readLayer(meadow(o), layer);
    for (const i of area) assert.equal(cells[i], value, layer);
  }
  assert.ok(o.store.valid);
  for (let i = 0; i < 5; i++) assert.ok(o.stack.undo());
  assert.equal(snapshot(o), before);
});

test('the picker reads a cell, and values are checked against the tileset', () => {
  const { store } = open();
  const file = store.maps.meadow as MapFile;
  assert.equal(cellValue(file, 'ground', 0, 0), readLayer(file, 'ground')[0]);
  assert.throws(() => cellValue(file, 'ground', 999, 0), /outside/);
  const kinds = tilesetOf(store.value, file)!.kinds.length;
  assert.equal(valueProblem('ground', kinds, { kinds, regions: 3 })?.includes(`no ${kinds}`), true);
  assert.equal(valueProblem('objects', NO_OBJECT, { kinds, regions: 3 }), null);
  assert.ok(valueProblem('collision', 3, { kinds, regions: 3 }));
  assert.ok(valueProblem('regions', 3, { kinds, regions: 3 }));
  assert.equal(valueProblem('encounters', 200, { kinds, regions: 3 }), null);
});

test('resizing keeps content from the top left and pads with the chosen tile', () => {
  const o = open();
  const before = snapshot(o);
  const file = meadow(o);
  const grown = resizeFile(file, file.width + 5, file.height + 4, SAND);
  assert.equal(grown.width, file.width + 5);
  const old = readLayer(file, 'ground');
  const now = readLayer(grown, 'ground');
  assert.equal(now[3 * grown.width + 7], old[3 * file.width + 7]);
  assert.equal(now[0 * grown.width + file.width + 2], SAND, 'new columns are padding');
  assert.equal(now[(file.height + 1) * grown.width + 2], SAND, 'new rows are padding');
  assert.equal(readLayer(grown, 'objects')[2 * grown.width + file.width + 1], NO_OBJECT, 'no objects in the padding');
  assert.equal(readLayer(grown, 'collision')[grown.width * 2 + file.width + 1], 0);
  o.stack.group('Resize', () => o.stack.run(resizeCommand('meadow', file.width + 5, file.height + 4, SAND)));
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  assert.equal(resizeProblem(o.store.value, meadow(o), 40, 18), 'The start position (10, 18) would fall outside 40 by 18. Set the start first.', 'a shrink that strands the start is refused');
  o.stack.undo();
  assert.equal(snapshot(o), before);
  assert.ok(resizeProblem(o.store.value, meadow(o), 15, 30)?.includes('16 to 255'));
  assert.equal(resizeProblem(o.store.value, meadow(o), 70, 40), null);
  assert.throws(() => resizeFile(file, 300, 20, 0), /16 to 255/);
});

test('a shrink that would strand an entity is refused', () => {
  const { store } = open();
  const file = { ...(store.maps.meadow as MapFile), entities: [{ id: 'sign-1', kind: 'sign', x: 50, y: 30 }] };
  assert.match(resizeProblem(store.value, file, 40, 40)!, /sign-1/);
});

test('creating a map adds its file and its name together, and one undo takes both away', () => {
  const o = open();
  const before = snapshot(o);
  createMap(o.store, o.stack, { name: 'cave-mouth', width: 20, height: 18, ground: SAND });
  assert.deepEqual(authoredWorld(o.store.value)!.maps, ['meadow', 'hut', 'cave-mouth']);
  assert.ok(Object.hasOwn(o.store.maps, 'cave-mouth'));
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  assert.equal(o.stack.undoLabel, 'Create map cave-mouth');
  const made = o.store.maps['cave-mouth'] as MapFile;
  assert.equal(readLayer(made, 'ground').every(v => v === SAND), true);
  assert.equal(readLayer(made, 'objects').every(v => v === NO_OBJECT), true);
  decodeMap(made, { kinds: 8 });
  o.stack.undo();
  assert.equal(snapshot(o), before);
  assert.equal(o.stack.canUndo, false);
  o.stack.redo();
  assert.ok(o.store.valid);
});

test('creating a map refuses a bad or repeated name, a bad size, and a generated world', () => {
  const o = open();
  assert.throws(() => createMap(o.store, o.stack, { name: 'Bad Name', width: 20, height: 20, ground: 0 }), /lowercase/);
  assert.throws(() => createMap(o.store, o.stack, { name: 'meadow', width: 20, height: 20, ground: 0 }), /already a map named 'meadow'/);
  assert.throws(() => createMap(o.store, o.stack, { name: 'tiny', width: 8, height: 20, ground: 0 }), /16 to 255/);
  assert.throws(() => createMap(o.store, o.stack, { name: 'odd', width: 20, height: 20, ground: 99 }), /no 99/);
  assert.equal(o.stack.canUndo, false, 'a refusal leaves nothing to undo');
  const generated = createProjectStore({ ...(readProject().stored as object), world: { generator: 'sample', seed: 1, width: 32, height: 32, regions: [{ name: 'A', hue: 10 }] } }, generatorNames());
  assert.throws(() => createMap(generated, createCommandStack(generated), { name: 'x', width: 20, height: 20, ground: 0 }), /generated world/);
});

test('deleting a map removes both parts, refuses the start map, and undoes', () => {
  const o = open();
  createMap(o.store, o.stack, { name: 'cave', width: 20, height: 20, ground: GRASS });
  createMap(o.store, o.stack, { name: 'shore', width: 22, height: 20, ground: SAND });
  const full = snapshot(o);
  assert.throws(() => deleteMap(o.store, o.stack, 'meadow'), /start map/);
  assert.throws(() => deleteMap(o.store, o.stack, 'nowhere'), /no map named/);
  deleteMap(o.store, o.stack, 'cave');
  assert.deepEqual(authoredWorld(o.store.value)!.maps, ['meadow', 'hut', 'shore']);
  assert.equal(Object.hasOwn(o.store.maps, 'cave'), false);
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  o.stack.undo();
  assert.equal(snapshot(o), full, 'the file comes back where it was in the record, and the name where it was in the list');
});

test('setting the start moves it, may name another map, and refuses blocked cells', () => {
  const o = open();
  const before = snapshot(o);
  const file = meadow(o);
  const kinds = tilesetOf(o.store.value, file)!.kinds;
  const ground = readLayer(file, 'ground');
  const objects = readLayer(file, 'objects');
  let open1 = -1;
  let wet = -1;
  for (let i = 0; i < ground.length; i++) {
    const x = i % file.width;
    const y = (i - x) / file.width;
    if (open1 < 0 && !blockedAt(file, kinds, x, y) && x !== 10) open1 = i;
    if (wet < 0 && objects[i] === NO_OBJECT && ground[i] === WATER) wet = i;
  }
  assert.ok(open1 >= 0);
  const [x, y] = [open1 % file.width, Math.floor(open1 / file.width)];
  setStart(o.store, o.stack, 'meadow', x, y);
  assert.deepEqual(authoredWorld(o.store.value)!.start, { map: 'meadow', x, y });
  assert.ok(o.store.valid);
  if (wet >= 0) assert.throws(() => setStart(o.store, o.stack, 'meadow', wet % file.width, Math.floor(wet / file.width)), /blocked/);
  assert.throws(() => setStart(o.store, o.stack, 'meadow', 400, 3), /outside/);
  createMap(o.store, o.stack, { name: 'cave', width: 20, height: 20, ground: GRASS });
  setStart(o.store, o.stack, 'cave', 4, 4);
  assert.deepEqual(authoredWorld(o.store.value)!.start, { map: 'cave', x: 4, y: 4 });
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  assert.throws(() => deleteMap(o.store, o.stack, 'cave'), /start map/);
  while (o.stack.undo());
  assert.equal(snapshot(o), before);
});

test('a forced-open or forced-blocked collision value overrides the tile', () => {
  const o = open();
  const file = meadow(o);
  const kinds = tilesetOf(o.store.value, file)!.kinds;
  const at = 4 * file.width + 4;
  paintCells(o.stack, file, 'ground', [at], WATER);
  assert.equal(blockedAt(meadow(o), kinds, 4, 4), true);
  paintCells(o.stack, meadow(o), 'collision', [at], 2);
  assert.equal(blockedAt(meadow(o), kinds, 4, 4), false);
  paintCells(o.stack, meadow(o), 'ground', [at], GRASS);
  paintCells(o.stack, meadow(o), 'collision', [at], 1);
  assert.equal(blockedAt(meadow(o), kinds, 4, 4), true);
});

test('a random mix of every action undoes back to the opened project, and redoes forward again', () => {
  const o = open();
  const rng = createRng(5);
  const pick = (n: number) => Math.floor(rng() * n);
  const opened = snapshot(o);
  const layers = ['ground', 'objects', 'collision', 'regions', 'encounters'] as const;
  const trail: string[] = [opened];
  let made = 0;
  let steps = 0;
  const ran = new Set<number>();
  let current = -1;
  const record = () => {
    ran.add(current);
    steps++;
    trail.push(snapshot(o));
  };
  while (steps < 60) {
    // The starter's hut (W-06) is left as it is: its door and the warps to and from it are what random paint would break.
    const names = authoredWorld(o.store.value)!.maps.filter(n => n !== 'hut');
    const name = names[pick(names.length)]!;
    const file = o.store.maps[name] as MapFile;
    const kinds = tilesetOf(o.store.value, file)!.kinds.length;
    const action = pick(9);
    current = action <= 3 ? 0 : action;
    try {
      if (action <= 3) {
        const layer = layers[pick(5)]!;
        const value = layer === 'ground' ? pick(kinds) : layer === 'objects' ? (rng() < 0.3 ? NO_OBJECT : pick(kinds)) : layer === 'collision' ? pick(3) : layer === 'regions' ? pick(file.regions.length) : pick(12);
        const a = { x: pick(file.width), y: pick(file.height) };
        const b = { x: pick(file.width), y: pick(file.height) };
        const cells = action === 0 ? brushCells(file, [a, b, { x: pick(file.width), y: pick(file.height) }], 1 + pick(3)) : action === 1 ? rectCells(file, a, b) : action === 2 ? fillCells(file, readLayer(file, layer), a.x, a.y) : brushCells(file, [a], 2);
        if (paintCells(o.stack, file, layer, cells, value).changed > 0) record();
      } else if (action === 4 && names.length < 5) {
        createMap(o.store, o.stack, { name: `gen-${made++}`, width: 16 + pick(10), height: 16 + pick(10), ground: pick(kinds) });
        record();
      } else if (action === 5 && names.length > 1) {
        deleteMap(o.store, o.stack, names[1 + pick(names.length - 1)]!);
        record();
      } else if (action === 6) {
        const w = 16 + pick(60);
        const h = 16 + pick(40);
        if (resizeProblem(o.store.value, file, w, h) === null) {
          o.stack.group('Resize', () => o.stack.run(resizeCommand(name, w, h, pick(kinds))));
          record();
        }
      } else if (action === 7) {
        setStart(o.store, o.stack, name, pick(file.width), pick(file.height));
        record();
      }
    } catch (error) {
      // A refused action (a blocked start, a start that is not on the start map's neighbour) must leave nothing behind.
      assert.match(String((error as Error).message), /blocked|outside|start map|already|16 to 255/);
      assert.equal(snapshot(o), trail[trail.length - 1], 'a refused action changes nothing');
    }
    assert.ok(o.store.valid, `after step ${steps}: ${JSON.stringify(o.store.problems.slice(0, 3))}`);
  }
  assert.ok(steps >= 40, `only ${steps} actions ran`);
  assert.deepEqual([...ran].sort(), [0, 4, 5, 6, 7], 'painting, create, delete, resize and set-start all ran');
  for (let i = steps; i > 0; i--) {
    assert.ok(o.stack.undo(), `undo ${steps - i + 1}`);
    assert.equal(snapshot(o), trail[i - 1], `after undoing step ${i}`);
  }
  assert.equal(snapshot(o), opened);
  assert.equal(o.stack.undo(), false);
  for (let i = 0; i < steps; i++) {
    assert.ok(o.stack.redo());
    assert.equal(snapshot(o), trail[i + 1], `after redoing step ${i + 1}`);
  }
});

test('focus paths name a map, a layer row, an entity, the start, or a position in the list', () => {
  assert.deepEqual(parseFocus('maps/meadow.json#layers.ground[3]'), { map: 'meadow', layer: 'ground', row: 3 });
  assert.deepEqual(parseFocus('maps/meadow.json#layers.collision'), { map: 'meadow', layer: 'collision' });
  assert.deepEqual(parseFocus('maps/cave-2.json#entities[4].x'), { map: 'cave-2', entity: 4 });
  assert.deepEqual(parseFocus('maps/meadow.json#tileset'), { map: 'meadow' });
  assert.deepEqual(parseFocus('world.start.x'), { start: true });
  assert.deepEqual(parseFocus('world.start'), { start: true });
  assert.deepEqual(parseFocus('world.maps[1]'), { mapIndex: 1 });
  assert.deepEqual(parseFocus('species[2].stats.pace'), {});
  assert.deepEqual(parseFocus(undefined), {});
  assert.deepEqual(parseFocus('maps/meadow.json#layers.sky[1]'), { map: 'meadow' });
});

test('paint, save as texts, reopen, boot, draw both views and walk', () => {
  const o = open();
  // A new map with a path, made the start, painted, then saved as files.
  createMap(o.store, o.stack, { name: 'yard', width: 24, height: 20, ground: GRASS });
  paintCells(o.stack, o.store.maps.yard as MapFile, 'ground', rectCells(o.store.maps.yard as MapFile, { x: 2, y: 10 }, { x: 20, y: 10 }), PATH);
  paintCells(o.stack, o.store.maps.yard as MapFile, 'objects', brushCells(o.store.maps.yard as MapFile, [{ x: 0, y: 0 }, { x: 23, y: 0 }], 1), 4);
  setStart(o.store, o.stack, 'yard', 3, 10);
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  const plan = planSave(snapshotOf(coreStarter().stored, coreStarter().maps), o.store.value, o.store.maps);
  assert.deepEqual(plan.writes.map(f => f.path), ['maps/yard.json', 'project.json'], 'map files first, project.json last');
  assert.equal(plan.writes.some(f => f.path === 'maps/meadow.json'), false, 'the unchanged map is not rewritten');
  const texts = [...plan.writes, ...Object.entries(coreStarter().maps).filter(([n]) => n === 'meadow' || n === 'hut').map(([n, f]) => ({ path: `maps/${n}.json`, text: serialiseProject(f) }))];
  const back = assembleProject(texts);
  assert.deepEqual(back.missing, []);
  const reopened = createProjectStore(back.stored, generatorNames(), back.maps);
  assert.ok(reopened.valid, JSON.stringify(reopened.problems));
  assert.equal(serialiseProject(reopened.value), serialiseProject(o.store.value));
  assert.equal(reopened.dirty, false);
  const { atlases } = readProject();
  const { state } = bootProject(reopened.value, { maps: reopened.maps, atlases });
  assert.equal(state.map.width, 24);
  assert.deepEqual([Math.floor(state.player.x), Math.floor(state.player.y)], [3, 10]);
  drawTopDown(state, createFrame(240, 160));
  drawFirstPerson(state, createFrame(160, 100));
  const x0 = state.player.x;
  step(state, { ...IDLE, axisX: 1 }, 1 / 60);
  for (let i = 0; i < 60; i++) step(state, { ...IDLE, axisY: -1 }, 1 / 60);
  assert.ok(state.player.x !== x0 || state.player.y !== 10.5, 'the player walks on the new map');
});

// ---- Heights: wall height and ground level, painted like a layer -----------------------------

test('wall height and ground level paint as one undo step, keep the file valid, and undo to no heights at all', () => {
  const o = open();
  const file = meadow(o);
  assert.equal(file.heights, undefined, 'the starter\'s meadow has no heights');
  assert.deepEqual(HEIGHT_MODES, ['walls', 'levels']);
  assert.deepEqual([isHeightMode('walls'), isHeightMode('ground')], [true, false]);
  assert.deepEqual(readHeights(file, 'walls'), new Uint8Array(file.width * file.height), 'no part reads as all 0');
  const before = snapshot(o);
  const cells = rectCells(file, { x: 4, y: 4 }, { x: 6, y: 5 });
  const wall = paintCells(o.stack, file, 'walls', cells, 8);
  assert.equal(wall.changed, 6);
  assert.equal(o.stack.undoLabel, 'Paint 6 wall height cells');
  const painted = meadow(o);
  assert.equal(painted.heights!.walls!.length, painted.height, 'a whole part is made, one row for each row of the map');
  assert.equal(painted.heights!.ground, undefined, 'the other part is not made');
  for (const i of cells) assert.equal(readHeights(painted, 'walls')[i], 8);
  assert.equal(readHeights(painted, 'walls').reduce((a, b) => a + b, 0), 6 * 8, 'and only those cells');
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  paintCells(o.stack, meadow(o), 'levels', cells, 2, 'Rectangle of');
  assert.equal(o.stack.undoLabel, 'Rectangle of 6 ground level cells');
  assert.deepEqual(Object.keys(meadow(o).heights!).sort(), ['ground', 'walls']);
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  o.stack.undo();
  assert.equal(meadow(o).heights!.ground, undefined, 'undo takes the part away again');
  o.stack.undo();
  assert.equal(meadow(o).heights, undefined, 'and then the whole heights');
  assert.equal(snapshot(o), before);
  o.stack.redo();
  o.stack.redo();
  assert.equal(readPaintLayer(meadow(o), 'levels')[cells[0]!], 2);
  // Painting what is there is no step.
  assert.equal(paintCells(o.stack, meadow(o), 'walls', cells, 8).changed, 0);
});

test('height values are checked against their ranges, fill and picker read the heights, and resize keeps them', () => {
  const o = open();
  const file = meadow(o);
  const limits = { kinds: 10, regions: 3 };
  assert.equal(valueProblem('walls', HEIGHT_MAX.walls, limits), null);
  assert.match(valueProblem('walls', HEIGHT_MAX.walls + 1, limits)!, /quarter tiles/);
  assert.equal(valueProblem('levels', HEIGHT_MAX.levels, limits), null);
  assert.match(valueProblem('levels', HEIGHT_MAX.levels + 1, limits)!, /ground level/);
  assert.equal(HEIGHT_MAX.walls, 40);
  assert.equal(HEIGHT_MAX.levels, 8);
  // Fill: the joined cells of one value, on a height as on a layer.
  paintCells(o.stack, file, 'walls', rectCells(file, { x: 10, y: 10 }, { x: 12, y: 12 }), 4);
  const now = meadow(o);
  assert.equal(fillCells(now, readPaintLayer(now, 'walls'), 11, 11).length, 9);
  assert.equal(fillCells(now, readPaintLayer(now, 'walls'), 0, 0).length, now.width * now.height - 9, 'the 0 round it is one region');
  // Resizing keeps what is there from the top left and stands new cells at 0.
  const grown = resizeFile(now, now.width + 3, now.height + 2, SAND);
  assert.equal(grown.heights!.walls!.length, grown.height);
  assert.equal(readHeights(grown, 'walls')[11 * grown.width + 11], 4);
  assert.equal(readHeights(grown, 'walls')[11 * grown.width + now.width + 1], 0);
  assert.equal(grown.heights!.ground, undefined, 'a part that was absent stays absent');
  const shrunk = resizeFile(now, 20, 20, SAND);
  assert.equal(readHeights(shrunk, 'walls')[11 * 20 + 11], 4);
  const noHeights = resizeFile(meadow(open()), 40, 30, SAND);
  assert.equal(noHeights.heights, undefined);
  o.stack.group('Resize', () => o.stack.run(resizeCommand('meadow', now.width + 3, now.height + 2, SAND)));
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
});

test('a painted height is saved, reopened and drawn by the views: it is in the world, stops the view and shows in first person', () => {
  const o = open();
  const file = meadow(o);
  // A row of tall wall in front of the start (10, 18), looking north, on open ground.
  const cells = rectCells(file, { x: 9, y: 16 }, { x: 11, y: 16 });
  paintCells(o.stack, file, 'walls', cells, 20);
  paintCells(o.stack, meadow(o), 'levels', rectCells(file, { x: 9, y: 14 }, { x: 11, y: 14 }), 3);
  assert.ok(o.store.valid, JSON.stringify(o.store.problems));
  const plan = planSave(snapshotOf(coreStarter().stored, coreStarter().maps), o.store.value, o.store.maps);
  assert.ok(plan.writes.some(f => f.path === 'maps/meadow.json'), 'the map file is written');
  const text = plan.writes.find(f => f.path === 'maps/meadow.json')!.text;
  assert.match(text, /"heights"/);
  const maps = { ...coreStarter().maps, meadow: JSON.parse(text) };
  const reopened = createProjectStore(structuredClone(coreStarter().stored), generatorNames(), maps);
  assert.ok(reopened.valid, JSON.stringify(reopened.problems));
  const { atlases } = readProject();
  const { state } = bootProject(reopened.value, { maps: reopened.maps, atlases });
  const at = (x: number, y: number) => y * state.map.width + x;
  assert.equal(state.map.heights![at(10, 16)], 20, 'the wall height reaches the world the views draw');
  assert.equal(state.map.levels![at(10, 14)], 3, 'and so does the ground level');
  const baseline = bootProject(coreStarter().stored, { maps: coreStarter().maps, atlases }).state;
  assert.equal(baseline.map.heights, undefined);
  const withHeights = createFrame(160, 100);
  const without = createFrame(160, 100);
  state.player.angle = -Math.PI / 2;
  baseline.player.angle = -Math.PI / 2;
  drawFirstPerson(state, withHeights);
  drawFirstPerson(baseline, without);
  assert.notDeepEqual([...withHeights.data], [...without.data], 'first person draws the painted wall');
});

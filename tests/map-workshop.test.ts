// The map workshop's own page code, driven through a stand-in page (tests/support/fakedom.ts):
// real handlers, real store and command stack, canvas pixels not looked at.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type FakeElement, installFakeDom } from './support/fakedom.ts';
import { coreStarter, readProject } from './support/project.ts';
import { type MapFile, validateMap } from '../src/content/map.ts';
import { commandsFor } from '../src/studio/commands.ts';
import { mapWorkshop } from '../src/studio/map/index.ts';
import { authoredWorld, createMap, generateTerrain, readHeights, readLayer, tilesetOf } from '../src/studio/map/model.ts';
import { fitView } from '../src/studio/map/view.ts';
import { createProjectStore, serialiseProject } from '../src/studio/store.ts';
import type { WorkshopContext } from '../src/studio/workshop.ts';
import { generatorNames } from '../src/world/generators/index.ts';

function setup(focus?: string) {
  const dom = installFakeDom();
  const { stored, maps } = coreStarter();
  const store = createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
  const kept = new Map<string, unknown>();
  const failures: unknown[] = [];
  const opened: string[] = [];
  const teleports: [number, number][] = [];
  dom.window.__frontier = { teleport: (x: number, y: number) => void teleports.push([x, y]) };
  const context: WorkshopContext = {
    store,
    settings: undefined as never,
    fail: e => void failures.push(e),
    keep: <T,>(key: string, create: () => T): T => {
      if (!kept.has(key)) kept.set(key, create());
      return kept.get(key) as T;
    },
    open: id => void opened.push(id),
    ...(focus === undefined ? {} : { focus }),
  };
  const host = (document.createElement('div') as unknown) as FakeElement;
  const unmount = mapWorkshop.mount(host as unknown as HTMLElement, context);
  const canvas = host.find(e => e.className === 'map-over')[0]!;
  const side = host.find(e => e.className === 'map-side')[0]!;
  const message = () => host.find(e => e.className === 'map-message')[0]!.textContent;
  // The starter map is 60 by 36 on a 640 by 448 canvas: zoom 10, origin (20, 44).
  const at = (x: number, y: number) => ({ clientX: 20 + x * 10 + 5, clientY: 44 + y * 10 + 5, button: 0, shiftKey: false, pointerId: 1 });
  const done = () => {
    unmount();
    dom.restore();
  };
  return { store, history: commandsFor(store), host, canvas, side, message, at, opened, teleports, failures, kept, unmount, done, context };
}

test('the workshop is live and loads without a page', () => {
  assert.equal(mapWorkshop.status, 'live');
  assert.equal(mapWorkshop.id, 'map');
});

test('painting with the brush through the pointer handlers is one undo step', () => {
  const t = setup();
  try {
    const before = serialiseProject(t.store.value) + JSON.stringify(t.store.maps);
    t.side.byText('6 sand').click();
    t.canvas.dispatch('pointerdown', t.at(12, 12));
    t.canvas.dispatch('pointermove', t.at(15, 12));
    t.canvas.dispatch('pointermove', t.at(15, 14));
    assert.equal(t.history.canUndo, false, 'nothing is a command until the stroke ends');
    t.canvas.dispatch('pointerup', t.at(15, 14));
    assert.match(t.history.undoLabel!, /^Paint \d+ ground cells$/);
    const file = t.store.maps.meadow as MapFile;
    const ground = readLayer(file, 'ground');
    for (const [x, y] of [[12, 12], [14, 12], [15, 12], [15, 13], [15, 14]] as const) assert.equal(ground[y * file.width + x], 6);
    assert.ok(t.store.valid && t.store.dirty);
    t.history.undo();
    assert.equal(t.history.canUndo, false, 'one stroke, one step');
    assert.equal(serialiseProject(t.store.value) + JSON.stringify(t.store.maps), before);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('a rectangle, a fill and the picker each act once; the picker takes a value and returns to the brush', () => {
  const t = setup();
  try {
    t.side.byText('Rectangle').click();
    t.side.byText('6 sand').click();
    t.canvas.dispatch('pointerdown', t.at(20, 20));
    t.canvas.dispatch('pointermove', t.at(23, 22));
    t.canvas.dispatch('pointerup', t.at(23, 22));
    assert.match(t.history.undoLabel!, /^Rectangle of \d+ ground cells$/);
    t.side.byText('Fill').click();
    t.side.byText('0 grass').click();
    t.canvas.dispatch('pointerdown', t.at(21, 21));
    t.canvas.dispatch('pointerup', t.at(21, 21));
    assert.match(t.history.undoLabel!, /^Fill \d+ ground cells$/);
    t.side.byText('Picker').click();
    t.canvas.dispatch('pointerdown', t.at(10, 18));
    t.canvas.dispatch('pointerup', t.at(10, 18));
    assert.match(t.message(), /Took ground value/);
    assert.ok(t.side.find(e => e.tag === 'button' && e.attributes.get('aria-pressed') === 'true' && e.textContent === 'Brush').length === 1);
  } finally {
    t.done();
  }
});

test('Playtest here switches workshops and teleports to the tile centre, and refuses blocked tiles and other maps', () => {
  const t = setup();
  try {
    t.side.byText('Playtest here').click();
    // (10, 18) is the start; find a blocked tile (water) and a walkable one.
    const file = t.store.maps.meadow as MapFile;
    const ground = readLayer(file, 'ground');
    const objects = readLayer(file, 'objects');
    const wet = ground.findIndex((g, i) => g === 3 && objects[i] === 255);
    t.canvas.dispatch('pointerdown', t.at(wet % file.width, Math.floor(wet / file.width)));
    assert.match(t.message(), /blocked/);
    assert.deepEqual(t.opened, []);
    t.canvas.dispatch('pointerdown', t.at(10, 18));
    assert.deepEqual(t.opened, ['playtest']);
    assert.deepEqual(t.teleports, [[10.5, 18.5]]);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('creating a map and setting the start there makes it the one the game plays', () => {
  const t = setup();
  try {
    t.side.byText('Create').dispatch('click');
    assert.match(t.message(), /name/i, 'an empty name is refused with a sentence');
    const form = t.side.find(e => e.className === 'map-form')[0]!;
    const nameIn = form.find(e => e.tag === 'input' && e.type === 'text')[0]!;
    nameIn.value = 'cave';
    t.side.byText('Create').click();
    assert.deepEqual(authoredWorld(t.store.value)!.maps, ['meadow', 'hut', 'cave']);
    assert.equal(t.history.undoLabel, 'Create map cave');
    t.side.byText('cave').click();
    t.side.byText('Set start').click();
    t.canvas.dispatch('pointerdown', { clientX: 0, clientY: 0, button: 0, shiftKey: false, pointerId: 1 });
    // The new map is 32 by 24, fitted to the canvas.
    const { zoom, ox, oy } = fitView({ width: 32, height: 24 }, { width: 640, height: 448 });
    t.canvas.dispatch('pointerdown', { clientX: ox + 4 * zoom + 3, clientY: oy + 5 * zoom + 3, button: 0, shiftKey: false, pointerId: 1 });
    assert.deepEqual(authoredWorld(t.store.value)!.start, { map: 'cave', x: 4, y: 5 });
    assert.ok(t.store.valid, JSON.stringify(t.store.problems));
    // Delete is refused for the start map: the button is disabled with a reason.
    assert.equal(t.side.byText('Delete map').disabled, true);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('a validation path opens the right map and layer', () => {
  const t = setup('maps/meadow.json#layers.collision[7]');
  try {
    assert.equal((t.kept.get('map-workshop') as { layer: string }).layer, 'collision');
    assert.equal((t.kept.get('map-workshop') as { map: string }).map, 'meadow');
    assert.ok(t.side.find(e => e.attributes.get('aria-pressed') === 'true' && e.textContent === 'Collision').length === 1);
  } finally {
    t.done();
  }
});

test('leaving mid-stroke commits what was painted, and the next undo works', () => {
  const t = setup();
  try {
    t.side.byText('6 sand').click();
    t.canvas.dispatch('pointerdown', t.at(30, 10));
    t.canvas.dispatch('pointermove', t.at(33, 10));
    t.unmount();
    assert.match(t.history.undoLabel ?? '', /^Paint \d+ ground cells$/);
    assert.equal(t.history.undo(), true);
  } finally {
    t.done();
  }
});

test('a generated world has no map files and the workshop says so', () => {
  const dom = installFakeDom();
  try {
    const store = createProjectStore({ ...(readProject().stored as object), world: { generator: 'sample', seed: 1, width: 32, height: 32, regions: [{ name: 'A', hue: 10 }] } }, generatorNames());
    const host = document.createElement('div') as unknown as FakeElement;
    const unmount = mapWorkshop.mount(host as unknown as HTMLElement, { store, settings: undefined as never, fail: () => {}, keep: (_k, c) => c() });
    assert.match(host.find(e => e.className === 'map-side')[0]!.textContent, /generated from a seed/);
    unmount();
  } finally {
    dom.restore();
  }
});

// ---- W-11: generated terrain in the workshop -------------------------------------------------

test('Generate terrain: each generator fills the map, keeps it valid and moves the start onto it, and undo gives the old map back exactly', () => {
  for (const generator of ['cave', 'islands', 'town']) {
    const t = setup();
    try {
      const before = JSON.stringify(t.store.maps) + serialiseProject(t.store.value);
      const name = authoredWorld(t.store.value)!.start.map;
      const result = generateTerrain(t.store, t.history, name, generator, 7);
      assert.equal(result.movedStart, true, 'the game starts on this map, so the start follows the new terrain');
      // What the map already holds stays where it is, so a warp the new terrain blocks is the validation's to name; nothing else may be wrong.
      for (const p of t.store.problems) assert.match(p.path, /warps\[\d+\]/, `${generator}: ${p.path}: ${p.message}`);
      const file = t.store.maps[name] as MapFile;
      assert.deepEqual(validateMap(file), []);
      const ground = readLayer(file, 'ground');
      const objects = readLayer(file, 'objects');
      const kinds = tilesetOf(t.store.value, file)!.kinds;
      const beacons = [...objects].flatMap((o, i) => (o === kinds.findIndex(k => k.key === 'beacon') ? [i] : []));
      assert.equal(beacons.length, file.regions.length, 'a beacon in each region of the map');
      const start = authoredWorld(t.store.value)!.start;
      assert.equal(kinds[ground[start.y * file.width + start.x]!]!.solid, false, 'the start is on open ground');
      assert.equal(t.history.undoLabel, `Generate ${generator} terrain on ${name} (seed 7)`);
      // The same seed again gives the same map, byte for byte.
      const once = JSON.stringify(t.store.maps);
      t.history.undo();
      assert.equal(JSON.stringify(t.store.maps) + serialiseProject(t.store.value), before, 'one undo restores the map and the start');
      generateTerrain(t.store, t.history, name, generator, 7);
      assert.equal(JSON.stringify(t.store.maps), once, `${generator}: the same seed gives the same map`);
    } finally {
      t.done();
    }
  }
});

test('Generate terrain: on a new map with nothing placed on it the project stays valid, each generator and a few seeds', () => {
  const t = setup();
  try {
    createMap(t.store, t.history, { name: 'fresh', width: 48, height: 32, ground: 0, regions: (t.store.maps.meadow as MapFile).regions });
    for (const generator of generatorNames()) for (const seed of [0, 1, 99, 4294967295]) {
      const result = generateTerrain(t.store, t.history, 'fresh', generator, seed);
      assert.equal(result.movedStart, false, 'the game does not start on this map');
      assert.deepEqual(t.store.problems, [], `${generator} ${seed}`);
    }
  } finally {
    t.done();
  }
});

test('Generate terrain: refusals are sentences and change nothing', () => {
  const t = setup();
  try {
    const before = JSON.stringify(t.store.maps) + serialiseProject(t.store.value);
    const name = authoredWorld(t.store.value)!.start.map;
    assert.throws(() => generateTerrain(t.store, t.history, name, 'maze', 1), /no generator 'maze'.*sample, cave, islands, town/);
    assert.throws(() => generateTerrain(t.store, t.history, name, 'cave', -1), /seed is a whole number/);
    assert.throws(() => generateTerrain(t.store, t.history, name, 'cave', 1.5), /seed is a whole number/);
    assert.throws(() => generateTerrain(t.store, t.history, 'nowhere', 'cave', 1), /no map named 'nowhere'/);
    assert.equal(JSON.stringify(t.store.maps) + serialiseProject(t.store.value), before);
    // A tileset whose kinds are not the built-in ones in the built-in order cannot take generated terrain.
    const odd = structuredClone(t.store.value) as { tilesets: { kinds: { key: string }[] }[] };
    odd.tilesets[0]!.kinds[3]!.key = 'lava';
    const other = createProjectStore(odd, generatorNames(), structuredClone(t.store.maps));
    assert.throws(() => generateTerrain(other, commandsFor(other), name, 'cave', 1), /'lava' where the built-in set has 'water'/);
    // A map too small for its regions says so.
    const small = structuredClone(t.store.maps[name]) as MapFile;
    const crowded = { ...small, regions: Array.from({ length: 120 }, (_, i) => ({ name: `R${i}`, hue: i * 3 })) };
    const store = createProjectStore(structuredClone(t.store.value), generatorNames(), { ...structuredClone(t.store.maps), [name]: crowded });
    assert.throws(() => generateTerrain(store, commandsFor(store), name, 'islands', 1), /needs a larger map|no ground/);
  } finally {
    t.done();
  }
});

test('Generate terrain: the form offers every generator with a seed field, Generate uses the seed and Redo the next one', () => {
  const t = setup();
  try {
    t.side.byText(authoredWorld(t.store.value)!.start.map).click();
    const form = t.side.find(e => e.className === 'map-form' && e.textContent.startsWith('Generate terrain'))[0]!;
    const select = form.find(e => e.tag === 'select')[0]!;
    assert.deepEqual(select.children.map(c => (c as FakeElement).textContent), ['Meadows and roads', 'Cave', 'Islands', 'Walled town']);
    const seed = form.find(e => e.tag === 'input')[0]!;
    assert.equal(seed.value, '1', 'a first seed is there to press Generate on');
    select.value = 'town';
    select.dispatch('change');
    seed.value = '40';
    seed.dispatch('change');
    const name = authoredWorld(t.store.value)!.start.map;
    const original = JSON.stringify(t.store.maps[name]);
    t.side.byText('Generate').click();
    assert.match(t.message(), /Generated town terrain on '.*' from seed 40/);
    assert.equal(t.history.undoLabel, `Generate town terrain on ${name} (seed 40)`);
    const first = JSON.stringify(t.store.maps[name]);
    assert.notEqual(first, original);
    t.side.byText('Redo').click();
    assert.match(t.message(), /from seed 41/);
    assert.equal(t.history.undoLabel, `Generate town terrain on ${name} (seed 41)`);
    const second = JSON.stringify(t.store.maps[name]);
    assert.notEqual(second, first, 'the next seed is another town');
    const seedAgain = t.side.find(e => e.className === 'map-form' && e.textContent.startsWith('Generate terrain'))[0]!.find(e => e.tag === 'input')[0]!;
    assert.equal(seedAgain.value, '41', 'the field shows the seed in use');
    t.history.undo();
    assert.equal(JSON.stringify(t.store.maps[name]), first, 'Redo is one undo step');
    t.history.undo();
    assert.equal(JSON.stringify(t.store.maps[name]), original);
  } finally {
    t.done();
  }
});

test('wall height and ground level are paint modes: the workshop paints them, shows them, saves them and undoes them', () => {
  const t = setup();
  try {
    assert.ok(t.side.find(e => e.tag === 'button' && e.textContent === 'Wall height').length === 1);
    assert.ok(t.side.find(e => e.tag === 'button' && e.textContent === 'Ground level').length === 1);
    t.side.byText('Wall height').click();
    t.side.byText('8').click();
    t.canvas.dispatch('pointerdown', t.at(12, 12));
    t.canvas.dispatch('pointermove', t.at(14, 12));
    t.canvas.dispatch('pointerup', t.at(14, 12));
    assert.match(t.history.undoLabel!, /^Paint \d+ wall height cells$/);
    const file = t.store.maps.meadow as MapFile;
    const walls = readHeights(file, 'walls');
    for (const x of [12, 13, 14]) assert.equal(walls[12 * file.width + x], 8);
    assert.equal(file.heights!.ground, undefined);
    assert.ok(t.store.valid && t.store.dirty, JSON.stringify(t.store.problems));
    // Choosing a height mode turns its view on: the overlay the workshop keeps is that mode's.
    const overlays = () => (t.kept.get('map-workshop') as { overlays: { heights: string | null } }).overlays.heights;
    assert.equal(overlays(), 'walls');
    // The view of heights is a choice beside the other overlays, and choosing it redraws without a failure.
    const shown = () => t.side.find(e => e.tag === 'select' && e.attributes.get('aria-label') === 'Heights shown over the map')[0]!;
    assert.deepEqual(shown().children.map(c => (typeof c === 'string' ? c : c.textContent)), ['No heights', 'Wall heights', 'Ground levels']);
    shown().value = 'levels';
    shown().dispatch('change');
    assert.equal(overlays(), 'levels');
    shown().value = '';
    shown().dispatch('change');
    assert.equal(overlays(), null);
    // Ground level: painting it makes the other part of the heights; the picker takes a value back.
    t.side.byText('Ground level').click();
    assert.equal(overlays(), 'levels', 'choosing Ground level shows the ground levels');
    t.side.byText('3').click();
    t.canvas.dispatch('pointerdown', t.at(20, 20));
    t.canvas.dispatch('pointerup', t.at(20, 20));
    assert.deepEqual(Object.keys((t.store.maps.meadow as MapFile).heights!).sort(), ['ground', 'walls']);
    t.side.byText('Picker').click();
    t.canvas.dispatch('pointerdown', t.at(20, 20));
    t.canvas.dispatch('pointerup', t.at(20, 20));
    assert.match(t.message(), /Took ground level value 3/);
    t.history.undo();
    t.history.undo();
    assert.equal((t.store.maps.meadow as MapFile).heights, undefined, 'undo leaves the map as it was');
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeMap, encodeMap, validateMap } from '../src/content/map.ts';
import { DEFAULT_BINDINGS, axesFor, interactIn } from '../src/input/bindings.ts';
import { mergeIntents } from '../src/input/merge.ts';
import { drawEntitiesFirstPerson } from '../src/render/entities.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { type Frame, createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { describeEvent, createEventBus } from '../src/sim/events.ts';
import { restart } from '../src/sim/replay.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { createGame, step } from '../src/sim/step.ts';
import { INTERACT_REACH, blockedByEntity, createEntity, entityBlocks, interactionTarget, type Entity, type EntityDef } from '../src/world/entities.ts';
import type { WorldMap } from '../src/world/map.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { bake, handPlaced } from '../tools/bake-map.mjs';
import { STARTER_GENERATOR, bootFromDisk, readProject } from './support/project.ts';

const DT = 1 / 60;
const SIGN = { x: 11, y: 17 };
/** In front of the starter sign, one tile south of it, looking north. */
const FACE_SIGN = { x: 11.5, y: 18.5, angle: -Math.PI / 2 };

const starter = () => bootFromDisk();
const starterMap = (): Record<string, any> => structuredClone(readProject().maps.meadow as Record<string, any>);
const standAt = (state: GameState, at: { x: number; y: number; angle: number }) => Object.assign(state.player, at);
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);

test('the starter map has a sign, and a map file without entities is still valid', () => {
  const { state } = starter();
  const sign = state.entities.find(e => e.kind === 'sign');
  assert.ok(sign, 'the starter map holds a sign');
  assert.equal(Math.floor(sign.x), SIGN.x);
  assert.equal(Math.floor(sign.y), SIGN.y);
  assert.ok(sign.blocks && sign.interact, 'a sign blocks and can be read');
  const old = starterMap();
  delete old.entities;
  assert.deepEqual(validateMap(old, { kinds: 10 }), []);
  assert.equal(decodeMap(old, { kinds: 10 }).entities, undefined);
  assert.deepEqual(createGame(bootFromDisk().state.map).entities.length, 3, 'the sign, the keeper and the angler');
});

test('entities in a map file are validated with paths into the file', () => {
  const at = (entities: unknown) => validateMap({ ...starterMap(), entities }, { kinds: 10 }).map(p => `${p.path}: ${p.message}`);
  assert.deepEqual(at([]), []);
  assert.match(at('nope')[0]!, /^entities: /);
  const bad = at([
    { id: 'Bad Id', kind: 'sign', x: 1, y: 1 },
    { id: 'a', kind: '', x: 1.5, y: 99 },
    { id: 'a', kind: 'sign', x: 0, y: 0, facing: 'up', blocks: 'yes', sprite: '', interact: { text: '' }, extra: 1 },
  ]);
  for (const path of ['entities[0].id', 'entities[1].kind', 'entities[1].x', 'entities[1].y', 'entities[2].id', 'entities[2].facing', 'entities[2].blocks', 'entities[2].sprite', 'entities[2].interact', 'entities[2].extra']) {
    assert.ok(bad.some(line => line.startsWith(`${path}: `)), `${path} is reported in ${bad.join(' | ')}`);
  }
});

test('entities survive decoding and encoding a map file', () => {
  const file = starterMap();
  const again = encodeMap(decodeMap(JSON.parse(JSON.stringify(file)), { kinds: 10 }));
  assert.deepEqual(again.entities, file.entities);
  assert.deepEqual(again, file);
});

test('re-baking keeps the hand-added entities and the generated layers equal', () => {
  const file = starterMap();
  const baked = bake({ ...STARTER_GENERATOR, regions: [...STARTER_GENERATOR.regions], name: 'meadow', entities: file.entities, encounters: decodeMap(file, { kinds: 10 }).encounters, warps: file.warps, stamps: handPlaced(file) });
  assert.deepEqual(baked.file, file);
  const bare = bake({ ...STARTER_GENERATOR, regions: [...STARTER_GENERATOR.regions], name: 'meadow' });
  assert.equal('entities' in bare.file, false);
});

test('a blocking entity stops the player; a walk-through one does not', () => {
  const { state } = starter();
  standAt(state, FACE_SIGN);
  for (let i = 0; i < 60; i++) step(state, { ...IDLE, axisY: -1 }, DT);
  assert.ok(state.player.y >= SIGN.y + 1 + 0.3 - 1e-9, `the player stopped at the sign (y = ${state.player.y})`);
  assert.equal(blockedByEntity(state.entities, SIGN.x, SIGN.y), true);
  assert.equal(entityBlocks(state.entities, 11.5, 17.9, 0.3), true);
  assert.equal(entityBlocks(state.entities, 11.5, 18.4, 0.3), false);

  const item = createEntity({ id: 'coin', kind: 'item', x: 11, y: 17 });
  assert.equal(item.blocks, false, 'items do not block by default');
  const open = starter().state;
  open.entities.splice(0, open.entities.length, item);
  standAt(open, FACE_SIGN);
  for (let i = 0; i < 30; i++) step(open, { ...IDLE, axisY: -1 }, DT);
  assert.ok(open.player.y < SIGN.y + 1, 'the player walked onto the item');
});

test('interact reads the faced sign from either view, and the event says what it said', () => {
  for (const view of ['topdown', 'firstperson'] as const) {
    const { state } = starter();
    state.view = view;
    standAt(state, FACE_SIGN);
    step(state, { ...IDLE, interact: true }, DT);
    const events = drain(state).filter(e => e.type === 'entity-interacted');
    assert.equal(events.length, 1, view);
    const e = events[0]!;
    assert.ok(e.type === 'entity-interacted' && e.id === 'road-sign' && e.kind === 'sign' && e.x === SIGN.x && e.y === SIGN.y && e.text.startsWith('Fernreach'), view);
    assert.match(describeEvent(e), /sign 'road-sign'/);
  }
});

test('with no interact intent, or nothing faced, nothing is raised', () => {
  const { state } = starter();
  standAt(state, FACE_SIGN);
  step(state, IDLE, DT);
  assert.equal(drain(state).filter(e => e.type === 'entity-interacted').length, 0);
  standAt(state, { ...FACE_SIGN, angle: Math.PI / 2 });
  step(state, { ...IDLE, interact: true }, DT);
  assert.equal(drain(state).filter(e => e.type === 'entity-interacted').length, 0, 'facing away');
  standAt(state, { x: 11.5, y: 18.5 + INTERACT_REACH, angle: -Math.PI / 2 });
  step(state, { ...IDLE, interact: true }, DT);
  assert.equal(drain(state).filter(e => e.type === 'entity-interacted').length, 0, 'out of reach');
});

test('the target is the nearest interactable entity along the facing', () => {
  const say = (id: string, x: number, y: number, text = id): Entity => createEntity({ id, kind: 'sign', x, y, interact: { text } });
  const near = say('near', 5, 4);
  const far = say('far', 5, 3);
  const aside = say('aside', 7, 5);
  const mute = createEntity({ id: 'mute', kind: 'person', x: 5, y: 5 });
  const player = { x: 5.5, y: 6.5, angle: -Math.PI / 2 };
  assert.equal(interactionTarget([far, near, aside], player, 3)?.id, 'near');
  assert.equal(interactionTarget([mute, far], player, 3)?.id, 'far', 'an entity with no interaction is skipped');
  assert.equal(interactionTarget([far], player, 2.5), null, 'beyond reach');
  assert.equal(interactionTarget([far, near], player, 2.5)?.id, 'near');
  assert.equal(interactionTarget([aside], player, 3), null, 'to the side is not faced');
});

test('the event bus delivers the interaction like any other event', () => {
  const { state } = starter();
  standAt(state, FACE_SIGN);
  const bus = createEventBus();
  const heard: string[] = [];
  bus.on('entity-interacted', e => heard.push(e.text));
  step(state, { ...IDLE, interact: true }, DT);
  bus.drain(state.events);
  assert.equal(heard.length, 1);
});

/** The number of pixels that differ between two frames. */
const changed = (a: Frame, b: Frame): number => {
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) n++;
  return n;
};
const chromaAt = (f: Frame, x: number, y: number): number => {
  const i = (y * f.width + x) * 4;
  return Math.max(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!) - Math.min(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!);
};

for (const [name, draw, width, height] of [['top-down', drawTopDown, 240, 160], ['first-person', drawFirstPerson, 160, 100]] as const) {
  test(`${name}: the sign is drawn, and only through the reveal`, () => {
    const withSign = starter().state;
    const without = starter().state;
    without.entities.length = 0;
    for (const s of [withSign, without]) {
      standAt(s, { x: 11.5, y: 19.5, angle: -Math.PI / 2 });
      s.field.values.fill(1);
    }
    const a = createFrame(width, height);
    const b = createFrame(width, height);
    draw(withSign, a);
    draw(without, b);
    assert.ok(changed(a, b) > 20, `the sign changes ${changed(a, b)} pixels`);

    // Nothing explored: the marker carries no colour, like the ground around it.
    withSign.field.values.fill(0);
    const veiled = createFrame(width, height);
    draw(withSign, veiled);
    let colour = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) colour = Math.max(colour, chromaAt(veiled, x, y));
    assert.ok(colour <= 1, `an unexplored sign has no colour (chroma ${colour})`);
  });
}

test('first person: a board is hidden exactly where a wall is nearer', () => {
  const state = starter().state;
  standAt(state, { ...FACE_SIGN, y: 19.5 });
  state.field.values.fill(1);
  const w = 160;
  const draws = (depth: Float32Array): Frame => {
    const frame = createFrame(w, 100);
    drawEntitiesFirstPerson(state, frame, depth);
    return frame;
  };
  const open = draws(new Float32Array(w).fill(Infinity));
  assert.ok(changed(open, createFrame(w, 100)) > 20, 'an open view shows the board');
  assert.equal(changed(draws(new Float32Array(w).fill(0.5)), createFrame(w, 100)), 0, 'a wall nearer than the sign hides it');
  const half = new Float32Array(w).fill(Infinity);
  half.fill(0.5, 0, w / 2);
  const partly = draws(half);
  let left = 0;
  let right = 0;
  for (let y = 0; y < 100; y++) for (let x = 0; x < w; x++) if (partly.data[(y * w + x) * 4 + 3] !== 0) (x < w / 2 ? left++ : right++);
  assert.equal(left, 0, 'the walled half stays clear');
  assert.ok(right > 0, 'the open half shows the board');
});

test('the first-person view fills the wall distances it is given', () => {
  const state = starter().state;
  const depth = new Float32Array(160).fill(-1);
  drawFirstPerson(state, createFrame(160, 100), { wallDepth: depth });
  assert.ok(depth.every(d => d > 0), 'every column has a distance');
});

test('entities are part of the save, and old saves without them still load', () => {
  const { project, state } = starter();
  const sign = state.entities[0]!;
  sign.x += 1;
  const wire = JSON.parse(JSON.stringify(saveGame(state, project)));
  assert.deepEqual(wire.entities[0], { id: 'road-sign', x: sign.x, y: sign.y, facing: sign.facing });
  assert.equal(wire.entities.length, 3, 'the keeper and the angler are saved too');
  assert.equal(loadGame(wire, project, state.map).entities[0]!.x, sign.x);
  const { entities: _gone, ...old } = wire;
  assert.equal(loadGame(old, project, state.map).entities[0]!.x, 11.5, 'an old save gets the map\'s own entities');
  assert.throws(() => loadGame({ ...wire, entities: [{ id: 'ghost', x: 1, y: 1, facing: 0 }] }, project, state.map), /'ghost'/);
  assert.throws(() => loadGame({ ...wire, entities: [{ id: 'road-sign', x: -1, y: 1, facing: 0 }] }, project, state.map), /outside the world/);
});

test('restarting puts entities back where the map has them', () => {
  const { project, state } = starter();
  state.entities[0]!.x += 2;
  restart(state, project);
  assert.equal(state.entities[0]!.x, 11.5);
});

test('interact has a default key in both views and merges like a button', () => {
  for (const view of ['topdown', 'firstperson'] as const) {
    assert.deepEqual(DEFAULT_BINDINGS[view].interact, ['KeyF']);
    assert.equal(interactIn(new Set(['KeyF']), view), true);
    assert.equal(interactIn(new Set(['KeyE', 'Space', 'Enter']), view), false, 'E turns, Space and Enter advance the dialogue');
    assert.deepEqual(axesFor(new Set(['KeyF']), view), { axisX: 0, axisY: 0, turn: 0 });
  }
  assert.equal(mergeIntents({ ...IDLE, interact: true }, IDLE).interact, true);
  assert.equal(mergeIntents().interact, false);
});

test('a world with no entities plays as before', () => {
  const map: WorldMap = { ...starter().state.map };
  delete (map as { entities?: readonly EntityDef[] }).entities;
  const state = createGame(map);
  assert.deepEqual(state.entities, []);
  step(state, { ...IDLE, interact: true }, DT);
  assert.deepEqual(state.events.filter(e => e.type === 'entity-interacted'), []);
});

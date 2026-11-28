import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REVEAL_STAGES } from '../src/reveal/reveal.ts';
import { kindAt } from '../src/world/map.ts';
import { bootFromDisk } from './support/project.ts';
import { createEventBus, describeEvent, type EventHandlers } from '../src/sim/events.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';

const newGame = (): GameState =>
  bootFromDisk().state;
const run = (state: GameState, seconds: number, intent = IDLE) => {
  for (let t = 0; t < seconds; t += 1 / 60) step(state, intent, 1 / 60);
};

test('events are delivered in order, only to subscribers of their type', () => {
  const bus = createEventBus();
  const seen: string[] = [];
  bus.on('view-changed', e => seen.push(`view:${e.view}`));
  bus.on('tile-entered', e => seen.push(`tile:${e.x},${e.y}`));
  bus.on('view-changed', e => seen.push(`second:${e.view}`));
  const queue: SimEvent[] = [
    { type: 'view-changed', view: 'firstperson' },
    { type: 'tile-entered', x: 1, y: 2 },
    { type: 'beacon-lit', x: 0, y: 0, region: 0 },
    { type: 'view-changed', view: 'topdown' },
  ];
  bus.drain(queue);
  assert.deepEqual(seen, ['view:firstperson', 'second:firstperson', 'tile:1,2', 'view:topdown', 'second:topdown']);
  assert.equal(queue.length, 0, 'draining empties the queue');
  bus.drain(queue);
  assert.equal(seen.length, 5, 'nothing is delivered twice');
});

test('unsubscribing stops delivery, including mid-drain', () => {
  const bus = createEventBus();
  const seen: string[] = [];
  const stopB = bus.on('tile-entered', () => seen.push('b'));
  bus.on('tile-entered', () => {
    seen.push('a');
    stopB();
  });
  // a was added after b, so b runs first on the first event and is gone for the second.
  const tiles: SimEvent[] = [{ type: 'tile-entered', x: 0, y: 0 }, { type: 'tile-entered', x: 1, y: 0 }];
  bus.drain(tiles);
  assert.deepEqual(seen, ['b', 'a', 'a']);

  const stop = bus.on('view-changed', () => seen.push('v'));
  stop();
  stop();
  bus.drain([{ type: 'view-changed', view: 'topdown' }]);
  assert.ok(!seen.includes('v'));
});

test('a handler that throws surfaces the error and the queue is already empty', () => {
  const bus = createEventBus();
  bus.on('tile-entered', () => {
    throw new Error('boom');
  });
  const queue: SimEvent[] = [{ type: 'tile-entered', x: 0, y: 0 }];
  assert.throws(() => bus.drain(queue), /boom/);
  assert.equal(queue.length, 0);
});

test('onAll needs a handler per type and one call stops them all', () => {
  const bus = createEventBus();
  const seen: string[] = [];
  const handlers: EventHandlers = {
    'view-changed': e => seen.push(e.type),
    'beacon-lit': e => seen.push(e.type),
    'tile-entered': e => seen.push(e.type),
    'region-entered': e => seen.push(e.type),
    'stage-reached': e => seen.push(e.type),
    'encounter': e => seen.push(e.type),
    'entity-interacted': e => seen.push(e.type),
    'dialogue-requested': e => seen.push(e.type),
    'battle-requested': e => seen.push(e.type),
    'battle-started': e => seen.push(e.type),
    'battle-turn': e => seen.push(e.type),
    'battle-ended': e => seen.push(e.type),
    'deed-requested': e => seen.push(e.type),
    'task-completed': e => seen.push(e.type),
    'map-left': e => seen.push(e.type),
    'map-entered': e => seen.push(e.type),
    'party-recovered': e => seen.push(e.type),
    'creature-changed': e => seen.push(e.type),
  };
  const stop = bus.onAll(handlers);
  bus.drain([{ type: 'stage-reached', x: 0, y: 0, stage: 'sketch' }]);
  stop();
  bus.drain([{ type: 'stage-reached', x: 0, y: 0, stage: 'mono' }]);
  assert.deepEqual(seen, ['stage-reached']);
  assert.match(describeEvent({ type: 'region-entered', region: 1, from: 0 }), /region 1/);
  assert.match(describeEvent({ type: 'map-left', map: 'meadow', to: 'hut' }), /left map 'meadow' for 'hut'/);
  assert.match(describeEvent({ type: 'map-entered', map: 'hut', from: 'meadow', x: 7, y: 9, region: 0 }), /entered map 'hut' from 'meadow' at 7,9/);
});

test('tile-entered fires once per tile crossed, never for the start tile', () => {
  const s = newGame();
  const bus = createEventBus();
  const entered: string[] = [];
  bus.on('tile-entered', e => entered.push(`${e.x},${e.y}`));
  const start = `${Math.floor(s.player.x)},${Math.floor(s.player.y)}`;
  run(s, 0.5);
  bus.drain(s.events);
  assert.deepEqual(entered, [], 'standing still enters nothing');
  const path: string[] = [];
  let last = start;
  for (let i = 0; i < 60; i++) {
    step(s, { ...IDLE, axisX: 1 }, 1 / 60);
    const here = `${Math.floor(s.player.x)},${Math.floor(s.player.y)}`;
    if (here !== last) path.push((last = here));
    bus.drain(s.events);
  }
  assert.ok(path.length >= 2, 'the player walked across several tiles');
  assert.deepEqual(entered, path);
  assert.equal(new Set(entered).size, entered.length);
});

test('region-entered fires once per crossing, with the region left', () => {
  const s = newGame();
  const w = s.map.width;
  const at = (x: number, y: number) => s.map.regions[y * w + x]!;
  // Find a walkable pair of horizontally adjacent open tiles in different regions.
  let pair: { x: number; y: number } | undefined;
  for (let y = 0; y < s.map.height && !pair; y++) {
    for (let x = 0; x + 1 < w; x++) {
      if (at(x, y) !== at(x + 1, y) && !kindAt(s.map, x, y).solid && !kindAt(s.map, x + 1, y).solid) {
        pair = { x, y };
        break;
      }
    }
  }
  assert.ok(pair, 'the sample world has two open tiles in different regions side by side');
  const { x, y } = pair;
  s.player.x = x + 0.5;
  s.player.y = y + 0.5;
  s.watch.tile = y * w + x;
  s.watch.region = at(x, y);
  const regionEvents: Extract<SimEvent, { type: 'region-entered' }>[] = [];
  const bus = createEventBus();
  bus.on('region-entered', e => regionEvents.push(e));
  for (let i = 0; i < 30; i++) {
    step(s, { ...IDLE, axisX: 1 }, 1 / 60);
    bus.drain(s.events);
  }
  assert.equal(regionEvents.length, 1);
  assert.deepEqual(regionEvents[0], { type: 'region-entered', region: at(x + 1, y), from: at(x, y) });
  // Stepping back and forth inside the new region fires nothing more.
  regionEvents.length = 0;
  run(s, 0.1);
  bus.drain(s.events);
  assert.equal(regionEvents.length, 0);
});

test('stage-reached fires exactly once per tile per stage and follows the field', () => {
  const s = newGame();
  const counts = new Map<string, number>();
  const bus = createEventBus();
  bus.on('stage-reached', e => {
    const key = `${e.x},${e.y},${e.stage}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  for (let i = 0; i < 60 * 12; i++) {
    step(s, { ...IDLE, axisX: Math.sin(i / 90), axisY: Math.cos(i / 130) }, 1 / 60);
    bus.drain(s.events);
  }
  assert.ok(counts.size > 0, 'looking around crossed stages');
  for (const [key, n] of counts) assert.equal(n, 1, `${key} announced once`);
  // Every announced stage was actually reached, and the highest announced matches the field.
  const best = new Map<string, number>();
  for (const key of counts.keys()) {
    const [x, y, stage] = key.split(',');
    const cell = `${x},${y}`;
    best.set(cell, Math.max(best.get(cell) ?? 0, REVEAL_STAGES.findIndex(st => st.name === stage)));
  }
  for (const [cell, index] of best) {
    const [x, y] = cell.split(',').map(Number) as [number, number];
    const value = s.field.values[y! * s.map.width + x!]!;
    assert.ok(value >= REVEAL_STAGES[index]!.from - 1e-6);
    if (index + 1 < REVEAL_STAGES.length) assert.ok(value < REVEAL_STAGES[index + 1]!.from + 1e-6, `${cell} is not past a stage that was never announced`);
  }
});

test('a beacon carries tiles through the later stages, once each', () => {
  const s = newGame();
  const w = s.map.width;
  const cell = s.map.tiles.findIndex((_, i) => kindAt(s.map, i % w, Math.floor(i / w)).key === 'beacon');
  assert.ok(cell >= 0, 'the sample world has a beacon');
  s.player.x = (cell % w) + 0.5;
  s.player.y = Math.floor(cell / w) + 0.5;
  s.watch.tile = cell;
  s.watch.region = s.map.regions[cell]!;
  const metallic: string[] = [];
  const all: string[] = [];
  const bus = createEventBus();
  bus.on('stage-reached', e => {
    all.push(`${e.x},${e.y},${e.stage}`);
    if (e.stage === 'metallic') metallic.push(`${e.x},${e.y}`);
  });
  for (let i = 0; i < 60 * 8; i++) {
    step(s, IDLE, 1 / 60);
    bus.drain(s.events);
  }
  assert.ok(metallic.includes(`${cell % w},${Math.floor(cell / w)}`), 'the beacon tile reached the last stage');
  assert.equal(new Set(all).size, all.length, 'no stage announced twice for a tile');
  assert.equal(new Set(metallic).size, metallic.length);
});

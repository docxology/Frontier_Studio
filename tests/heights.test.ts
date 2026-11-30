import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEIGHT_LIMITS, MapError, decodeMap, encodeMap, validateMap, type MapFile } from '../src/content/map.ts';
import { chaseCamera, chaseEntities, drawChase } from '../src/render/chase.ts';
import { eyeAt } from '../src/render/eye.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { stripRows } from '../src/render/lowwall.ts';
import { ledgeShadowPx, wallShadowPx } from '../src/render/relief.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { createGame, step } from '../src/sim/step.ts';
import { worldFromMap, type MapSource } from '../src/world/authored.ts';
import { type EntityDef, createEntity } from '../src/world/entities.ts';
import { createField, observeSight, valueAt } from '../src/world/exploration.ts';
import { HEIGHTS, canStepTo, createRayHeights, eyeZ, hasHeights, levelAt, stopsSight, topZ, wallHeightAt } from '../src/world/heights.ts';
import { kindAt, solidAt, type WorldMap } from '../src/world/map.ts';
import { visibleTiles } from '../src/world/sight.ts';
import { TILE, TILES } from '../src/world/tiles.ts';

const DT = 1 / 60;
const W = 16;
const H = 16;

/** A 16 by 16 world of grass. `edit` paints cells; `walls` and `levels` are the optional layers. */
function build(edit: (set: (x: number, y: number, kind: number) => void, block: (x: number, y: number) => void, wall: (x: number, y: number, quarters: number) => void, level: (x: number, y: number, n: number) => void) => void, withLayers = true): WorldMap {
  const n = W * H;
  const ground = new Uint8Array(n).fill(TILE.grass!);
  const collision = new Uint8Array(n);
  const wallHeights = new Uint8Array(n);
  const groundLevels = new Uint8Array(n);
  const at = (x: number, y: number): number => y * W + x;
  edit((x, y, kind) => (ground[at(x, y)] = kind), (x, y) => (collision[at(x, y)] = 1), (x, y, q) => (wallHeights[at(x, y)] = q), (x, y, l) => (groundLevels[at(x, y)] = l));
  const source: MapSource = {
    width: W,
    height: H,
    ground,
    objects: new Uint8Array(n).fill(255),
    collision,
    regionIds: new Uint8Array(n),
    encounters: new Uint8Array(n),
    regions: [{ name: 'r', hue: 100 }],
    ...(withLayers ? { wallHeights, groundLevels } : {}),
  };
  return worldFromMap(source, TILES, { x: 1, y: 8 });
}

const gameOn = (map: WorldMap): GameState => createGame(map);
const place = (state: GameState, x: number, y: number, angle = 0): void => {
  state.player.x = x + 0.5;
  state.player.y = y + 0.5;
  state.player.angle = angle;
};
const hold = (state: GameState, intent: Partial<typeof IDLE>, steps: number): void => {
  for (let i = 0; i < steps; i++) step(state, { ...IDLE, ...intent }, DT);
};
const tileOf = (state: GameState): { x: number; y: number } => ({ x: Math.floor(state.player.x), y: Math.floor(state.player.y) });
const seen = (map: WorldMap, set: Int32Array, x: number, y: number): boolean => set.includes(y * map.width + x);

test('a map without heights answers as before: wall kinds stop the view, nothing is a ledge', () => {
  const map = build(set => set(4, 8, TILE.tree!), false);
  assert.equal(map.heights, undefined);
  assert.equal(map.levels, undefined);
  assert.equal(hasHeights(map), false);
  for (const [x, y] of [[4, 8], [3, 8], [-1, 3], [W, 2]] as const) assert.equal(stopsSight(map, x, y, 0.5), kindAt(map, x, y).wall, `(${x}, ${y})`);
  assert.equal(canStepTo(map, 3.5, 8.5, 4.5, 8.5), true);
  assert.equal(wallHeightAt(map, 4, 8), 1);
  assert.equal(wallHeightAt(map, 3, 8), 0);
});

test('a low fence blocks walking but not sight in the sight pass', () => {
  const map = build((set, block, wall) => {
    block(5, 8); // a fence: grass, blocked, half a tile tall
    wall(5, 8, 2);
    set(9, 4, TILE.tree!); // an ordinary wall at the same distance, for contrast
    block(5, 4);
    wall(5, 4, 4);
  });
  assert.equal(solidAt(map, 5, 8), true, 'the fence blocks walking');
  assert.equal(wallHeightAt(map, 5, 8), 0.5);
  const eye = eyeZ(map, 1, 8);
  assert.equal(stopsSight(map, 5, 8, eye), false, 'a half-tile fence is seen over');
  assert.equal(stopsSight(map, 5, 4, eye), true, 'a one-tile wall is not');
  const view = visibleTiles(map, 1, 8, 10);
  assert.ok(seen(map, view, 5, 8), 'the fence itself is seen');
  assert.ok(seen(map, view, 8, 8), 'what lies behind the fence is seen');
  const wallView = visibleTiles(map, 1, 4, 10);
  assert.ok(seen(map, wallView, 5, 4), 'the wall is seen');
  assert.ok(!seen(map, wallView, 8, 4), 'what lies behind the wall is not');

  const field = createField(W, H);
  for (let i = 0; i < 200; i++) observeSight(field, map, 1.5, 8.5, 8, 0.1);
  assert.ok(valueAt(field, 8, 8) > 0, 'the field behind the fence is explored');
  const blockedField = createField(W, H);
  for (let i = 0; i < 200; i++) observeSight(blockedField, map, 1.5, 4.5, 8, 0.1);
  assert.equal(valueAt(blockedField, 8, 4), 0, 'the field behind the wall stays unseen');
});

test('a tall wall blocks the view, and standing a step higher lets the eye over a one-tile wall', () => {
  const map = build((_set, block, wall, level) => {
    block(5, 8);
    wall(5, 8, 8); // two tiles tall
    block(5, 5);
    wall(5, 5, 4); // one tile tall
    level(1, 5, 1); // the observer's tile in row 5 stands a step up
    level(1, 8, 1);
  });
  assert.equal(topZ(map, 5, 8), 2);
  assert.ok(!seen(map, visibleTiles(map, 1, 8, 10), 8, 8), 'two tiles tall blocks even from a step up');
  assert.ok(seen(map, visibleTiles(map, 1, 5, 10), 8, 5), 'a one-tile wall is seen over from a step up (eye at one tile, top at one tile and a step)');
  const flat = build((_set, block, wall) => {
    block(5, 5);
    wall(5, 5, 4);
  });
  assert.ok(!seen(flat, visibleTiles(flat, 1, 5, 10), 8, 5), 'and from the flat it blocks');
});

test('a rise of two steps is a cliff that stops the view, one step is not', () => {
  const map = build((_set, _block, _wall, level) => {
    level(5, 8, 1);
    level(5, 4, 2);
  });
  assert.ok(seen(map, visibleTiles(map, 1, 8, 10), 8, 8), 'one step up does not hide what is behind');
  assert.ok(!seen(map, visibleTiles(map, 1, 4, 10), 8, 4), 'two steps up does');
});

test('ledges: a step down is allowed up to the limit, a step up by one level only, and top-down walking follows', () => {
  const map = build((_set, _block, _wall, level) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < 8; x++) level(x, y, 2); // the west half is two steps up
    for (let x = 0; x < 3; x++) level(x, 12, 5); // a high shelf at the west edge of row 12, next to the lower ground at x = 3.. which is level 2
    level(10, 3, 1); // a one-level ledge on the lower ground
  });
  assert.equal(levelAt(map, 3, 3), 2);
  assert.equal(canStepTo(map, 7.5, 3.5, 8.5, 3.5), true, 'down two levels');
  assert.equal(canStepTo(map, 8.5, 3.5, 7.5, 3.5), false, 'a climb of two levels is a cliff');
  assert.equal(canStepTo(map, 7.5, 3.5, 6.5, 3.5), true, 'the same level');
  assert.equal(canStepTo(map, 2.5, 12.5, 3.5, 12.5), false, 'three levels is a cliff: 5 down to 2');
  assert.equal(canStepTo(map, 9.5, 3.5, 10.5, 3.5), true, 'one level up is a step');
  assert.equal(canStepTo(map, 10.5, 3.5, 9.5, 3.5), true, 'and one level down');
  assert.equal(HEIGHTS.maxDrop, 2);
  assert.equal(HEIGHTS.maxRise, 1);

  const state = gameOn(map);
  place(state, 7, 3);
  hold(state, { axisX: 1 }, 30);
  assert.ok(tileOf(state).x >= 8, 'walking east off the ledge drops to the lower ground');
  place(state, 8, 3, Math.PI);
  state.player.walkCtl = undefined;
  hold(state, { axisX: -1 }, 60);
  assert.equal(tileOf(state).x, 8, 'walking back west toward the two-level ledge does not climb it');
  assert.ok(Math.abs(state.player.x - 8.5) < 1e-6, 'the player stays on the tile centre');
});

test('top-down walking climbs a one-level ledge and is refused at a two-level one', () => {
  const map = build((_set, _block, _wall, level) => {
    for (let x = 6; x < W; x++) {
      level(x, 8, 1); // a plateau one level up
      level(x, 9, 2); // a cliff face two levels up
    }
  });
  const state = gameOn(map);
  place(state, 5, 8);
  hold(state, { axisX: 1 }, 40);
  assert.ok(tileOf(state).x >= 6, 'stepped up onto the one-level plateau');
  place(state, 5, 9);
  state.player.walkCtl = undefined;
  hold(state, { axisX: 1 }, 60);
  assert.equal(tileOf(state).x, 5, 'a rise of two levels is refused');
});

test('first-person walking drops off a ledge, climbs a step and does not climb a cliff, and a fence is a wall for walking', () => {
  const map = build((_set, block, wall, level) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < 8; x++) level(x, y, 2);
    for (let y = 0; y < H; y++) level(15, y, 1);
    block(12, 8);
    wall(12, 8, 2);
  });
  const state = gameOn(map);
  state.view = 'firstperson';
  place(state, 6, 3);
  hold(state, { axisY: -1 }, 120);
  assert.ok(state.player.x > 8, 'walked east, down off the ledge');
  state.player.angle = Math.PI;
  hold(state, { axisY: -1 }, 200);
  assert.ok(state.player.x >= 8 - 1e-9, 'did not climb back onto the ledge');
  place(state, 13, 3);
  state.player.angle = 0;
  hold(state, { axisY: -1 }, 120);
  assert.ok(state.player.x > 15, 'climbed the one-level step');
  place(state, 10, 8);
  state.player.angle = 0;
  hold(state, { axisY: -1 }, 200);
  assert.ok(state.player.x < 12, 'the fence stops the walker');
});

test('a fence stops tile walking from above', () => {
  const map = build((_set, block, wall) => {
    block(5, 8);
    wall(5, 8, 2);
  });
  const state = gameOn(map);
  place(state, 3, 8);
  hold(state, { axisX: 1 }, 120);
  assert.equal(tileOf(state).x, 4, 'stops in front of the fence');
});

test('first person: a fence is a strip the eye sees over, a tall wall rises past the top of the frame', () => {
  const baseline = build((set) => set(9, 8, TILE.tree!));
  const fenced = build((set, block, wall) => {
    set(9, 8, TILE.tree!);
    block(5, 8);
    wall(5, 8, 2);
  });
  const render = (map: WorldMap): Frame => {
    const state = gameOn(map);
    state.field.values.fill(1);
    place(state, 2, 8);
    const frame = createFrame(100, 80);
    drawFirstPerson(state, frame);
    return frame;
  };
  const px = (f: Frame, x: number, y: number): string => [...f.data.slice((y * f.width + x) * 4, (y * f.width + x) * 4 + 3)].join(',');
  const a = render(baseline);
  const b = render(fenced);
  const mid = 50;
  // The fence stands 3 tiles away and half a tile tall: its strip runs from the horizon (row 40) to its foot below.
  assert.equal(px(b, mid, 38), px(a, mid, 38), 'above the fence the view beyond is unchanged');
  assert.notEqual(px(b, mid, 45), px(a, mid, 45), 'a row inside the strip is the fence');
  assert.equal(px(b, mid, 79), px(a, mid, 79), 'near ground below the fence is unchanged');
  // Rows from the horizon to the fence foot: all differ from the baseline, none from the horizon up.
  let changed = 0;
  for (let y = 0; y < 80; y++) if (px(a, mid, y) !== px(b, mid, y)) changed++;
  assert.ok(changed >= 3 && changed < 30, `the strip is a few rows (${changed})`);
  for (let y = 0; y < 39; y++) assert.equal(px(a, mid, y), px(b, mid, y), `row ${y} above the strip`);

  const tall = build((set, block, wall) => {
    set(5, 8, TILE.tree!);
    block(5, 8);
    wall(5, 8, 8);
  });
  const plainTree = build(set => set(5, 8, TILE.tree!));
  const t = render(tall);
  const p = render(plainTree);
  assert.equal(px(p, mid, 2), px(render(build(() => undefined)), mid, 2), 'a one-tile tree leaves the top row to the sky');
  assert.notEqual(px(t, mid, 2), px(p, mid, 2), 'a two-tile tree fills it');
});

test('layers that say nothing draw exactly the picture of a map without them', () => {
  const none = build(set => set(6, 8, TILE.tree!), false);
  const zeros = build(set => set(6, 8, TILE.tree!), true);
  assert.ok(hasHeights(zeros));
  const draw = (map: WorldMap, view: 'topdown' | 'firstperson'): Uint8ClampedArray => {
    const state = gameOn(map);
    state.field.values.fill(0.6);
    place(state, 2, 8);
    const frame = createFrame(120, 90);
    (view === 'topdown' ? drawTopDown : drawFirstPerson)(state, frame);
    return frame.data;
  };
  for (const view of ['topdown', 'firstperson'] as const) assert.deepEqual(draw(zeros, view), draw(none, view), view);
});

test('top-down: a ledge gets a lip and a shadow near the step, only on tiles that have been seen', () => {
  const stepped = build((_set, _block, _wall, level) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < 8; x++) level(x, y, 1);
  });
  const flat = build(() => undefined);
  const draw = (map: WorldMap, explored: boolean): Uint8ClampedArray => {
    const state = gameOn(map);
    if (explored) state.field.values.fill(0.7);
    place(state, 7, 8);
    const frame = createFrame(160, 96);
    drawTopDown(state, frame);
    return frame.data;
  };
  const a = draw(flat, true);
  const b = draw(stepped, true);
  // The player stands on tile 7, frame centre x = 80: the step is the tile edge at world x = 8, screen x = 80 + (8 - 7.5) * 16 = 88.
  let lipChanged = 0;
  let farChanged = 0;
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 160; x++) {
      const i = (y * 160 + x) * 4;
      if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) continue;
      if (x >= 80 && x < 88 + 8) lipChanged++;
      else farChanged++;
    }
  }
  assert.ok(lipChanged > 0, 'pixels along the step change');
  assert.equal(farChanged, 0, 'nothing else changes (the player figure is drawn the same either way)');
  assert.deepEqual(draw(stepped, false), draw(flat, false), 'an unexplored world gets no relief');
  assert.equal(ledgeShadowPx(1, 16), 4);
  assert.equal(ledgeShadowPx(9, 16), 8);
  assert.equal(wallShadowPx(1, 16), 0);
  assert.equal(wallShadowPx(2, 16), 8);
});

test('the ray helper reports the nearest low obstacle and stops at a tall one', () => {
  const map = build((_set, block, wall) => {
    block(4, 8);
    wall(4, 8, 2);
    block(6, 8);
    wall(6, 8, 2);
    block(8, 8);
    wall(8, 8, 6);
  });
  const ray = createRayHeights(map, 2.5, 8.5);
  ray.reset();
  assert.equal(ray.enter(3, 8, 0.5, 0), false);
  assert.equal(ray.enter(4, 8, 1.5, 0), false);
  assert.equal(ray.enter(6, 8, 3.5, 0), false);
  assert.equal(ray.lowDist, 1.5, 'the nearest low obstacle is the first');
  assert.equal(ray.lowX, 4);
  assert.equal(ray.enter(8, 8, 5.5, 0), true, 'a wall one and a half tiles tall stops it');
  assert.deepEqual(ray.span(8, 8), { top: 1, bottom: -0.5 });
  ray.reset();
  assert.equal(ray.lowDist, Infinity);
});

test('the ray helper remembers every low obstacle, nearest first, and the first is the one it always reported', () => {
  const map = build((_set, block, wall) => {
    block(4, 8);
    wall(4, 8, 1);
    block(6, 8);
    wall(6, 8, 2);
    block(9, 8);
    wall(9, 8, 2);
    block(11, 8);
    wall(11, 8, 8);
  });
  const ray = createRayHeights(map, 2.5, 8.5);
  ray.reset();
  assert.equal(ray.lowCount, 0);
  for (const [x, dist] of [[3, 0.5], [4, 1.5], [5, 2.5], [6, 3.5], [9, 6.5]] as const) assert.equal(ray.enter(x, 8, dist, 0), false);
  assert.equal(ray.lowCount, 3);
  assert.deepEqual([...ray.lowDists.slice(0, 3)], [1.5, 3.5, 6.5]);
  assert.deepEqual([...ray.lowXs.slice(0, 3)], [4, 6, 9]);
  assert.deepEqual([ray.lowDist, ray.lowX, ray.lowY], [1.5, 4, 8], 'the nearest is still reported on its own');
  assert.equal(ray.enter(11, 8, 8.5, 0), true);
  ray.reset();
  assert.equal(ray.lowCount, 0);
  assert.equal(ray.lowDist, Infinity);
});

for (const [name, draw] of [['first person', drawFirstPerson], ['chase', drawChase]] as const) {
  test(`${name}: a low wall behind a lower one shows above it, and every strip is drawn in depth order`, () => {
    // Quarters 1 and 2 are half-tile-or-less walls, seen over by either eye (the chase eye is higher than the player's).
    const render = (near: number, far: number, tall = false): Frame => {
      const map = build((set, block, wall) => {
        if (tall) set(13, 8, TILE.tree!);
        for (let y = 0; y < H; y++) {
          if (near > 0) { block(7, y); wall(7, y, near); }
          if (far > 0) { block(10, y); wall(10, y, far); }
        }
      });
      const state = gameOn(map);
      state.field.values.fill(1);
      place(state, 4, 8);
      const frame = createFrame(100, 80);
      draw(state, frame);
      return frame;
    };
    const px = (f: Frame, x: number, y: number): string => [...f.data.slice((y * f.width + x) * 4, (y * f.width + x) * 4 + 3)].join(',');
    const mid = 22; // away from the middle, where the chase view draws the player
    const none = render(0, 0, true);
    const nearOnly = render(1, 0, true);
    const farOnly = render(0, 2, true);
    const both = render(1, 2, true);
    let nearRows = 0;
    let farAbove = 0;
    for (let y = 0; y < 80; y++) {
      const hidesFar = px(nearOnly, mid, y) !== px(none, mid, y);
      if (hidesFar) {
        nearRows++;
        assert.equal(px(both, mid, y), px(nearOnly, mid, y), `row ${y}: the nearer wall covers what is behind it`);
      } else {
        assert.equal(px(both, mid, y), px(farOnly, mid, y), `row ${y}: outside the nearer wall the taller one behind shows`);
        if (px(farOnly, mid, y) !== px(none, mid, y)) farAbove++;
      }
    }
    assert.ok(nearRows > 0, 'the nearer wall is drawn');
    assert.ok(farAbove > 0, 'the wall behind shows above the nearer one, which the view used to leave out');
  });
}

test('a wall seen over in front of a tall wall is drawn over it, in every column that has one', () => {
  const base = build((set) => set(9, 8, TILE.tree!));
  const fenced = build((set, block, wall) => {
    set(9, 8, TILE.tree!);
    block(5, 8);
    wall(5, 8, 2);
    block(7, 8);
    wall(7, 8, 1);
  });
  const draw = (map: WorldMap): Frame => {
    const state = gameOn(map);
    state.field.values.fill(1);
    place(state, 2, 8);
    const frame = createFrame(100, 80);
    drawFirstPerson(state, frame);
    return frame;
  };
  const a = draw(base);
  const b = draw(fenced);
  // Both fences are inside the frame's middle columns; the picture differs there and the sky above the fences does not.
  let differs = 0;
  for (let y = 0; y < 80; y++) if (a.data[(y * 100 + 50) * 4] !== b.data[(y * 100 + 50) * 4]) differs++;
  assert.ok(differs > 3);
  for (let y = 0; y < 30; y++) assert.deepEqual([...b.data.slice((y * 100 + 50) * 4, (y * 100 + 50) * 4 + 3)], [...a.data.slice((y * 100 + 50) * 4, (y * 100 + 50) * 4 + 3)], `sky row ${y}`);
});

test('a map file may carry heights: validated, decoded, encoded, and absent in old files', () => {
  const rows = (v: number): string[] => Array.from({ length: H }, () => `${v}x${W}`);
  const file = (heights?: unknown): MapFile =>
    ({
      format: 1,
      name: 'tiny',
      width: W,
      height: H,
      tileset: 'frontier',
      regions: [{ name: 'r', hue: 100 }],
      layers: { ground: rows(0), objects: rows(255), collision: rows(0), regions: rows(0), encounters: rows(0) },
      ...(heights !== undefined ? { heights } : {}),
    }) as MapFile;
  assert.deepEqual(validateMap(file()), []);
  assert.equal(decodeMap(file()).wallHeights, undefined);
  assert.equal(decodeMap(file()).groundLevels, undefined);
  assert.equal(encodeMap(decodeMap(file())).heights, undefined, 'a map without heights encodes without them');

  const walls = rows(0);
  walls[3] = '0x4 2 0x11';
  const ground = rows(0);
  ground[5] = '0x2 1x6 0x8';
  const both = file({ walls, ground });
  assert.deepEqual(validateMap(both), []);
  const decoded = decodeMap(both);
  assert.equal(decoded.wallHeights![3 * W + 4], 2);
  assert.equal(decoded.groundLevels![5 * W + 2], 1);
  assert.deepEqual(encodeMap(decodeMap(JSON.parse(JSON.stringify(encodeMap(decoded))))), encodeMap(decoded), 'round trip');
  const world = worldFromMap(decoded, TILES, { x: 1, y: 1 });
  assert.equal(wallHeightAt(world, 4, 3), 0.5);
  assert.equal(levelAt(world, 2, 5), 1);
  const only = decodeMap(file({ ground }));
  assert.equal(only.wallHeights, undefined);
  assert.ok(only.groundLevels);

  const problems = (h: unknown) => validateMap(file(h)).map(p => p.path);
  assert.deepEqual(problems('x'), ['heights']);
  assert.deepEqual(problems({ roof: [] }), ['heights.roof']);
  assert.deepEqual(problems({ walls: rows(0).slice(1) }), ['heights.walls']);
  assert.deepEqual(problems({ walls: rows(HEIGHTS.maxWall + 1) }).length, H);
  assert.deepEqual(problems({ ground: rows(HEIGHTS.maxLevel + 1) }).length, H);
  assert.deepEqual(problems({ ground: Array.from({ length: H }, () => '0x3') }).length, H, 'a short row is a problem');
  assert.throws(() => decodeMap(file({ walls: 5 })), MapError);
});

test('the limits a map file enforces are the ones the world layer holds', () => {
  assert.equal(HEIGHT_LIMITS.maxWall, HEIGHTS.maxWall);
  assert.equal(HEIGHT_LIMITS.maxLevel, HEIGHTS.maxLevel);
});

// ---- Boards and low fences (P-09) ----

/** Rows of column `x` that differ between two frames. */
const changedRows = (a: Frame, b: Frame, x: number): number[] => {
  const rows: number[] = [];
  for (let y = 0; y < a.height; y++) {
    const i = (y * a.width + x) * 4;
    if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) rows.push(y);
  }
  return rows;
};
/** The middle of the columns where two frames differ, or -1 where they do not. */
const middleColumn = (a: Frame, b: Frame): number => {
  const cols: number[] = [];
  for (let x = 0; x < a.width; x++) if (changedRows(a, b, x).length > 0) cols.push(x);
  return cols.length === 0 ? -1 : cols[Math.floor(cols.length / 2)]!;
};

test('a half-tile fence covers the lower rows of a person behind it and not their head, in first person and in chase', () => {
  // A fence at (5, 9), half a tile tall. The player stands at (2.5, 8.5) looking east; a person stands at (7.5, 10.5), off to the
  // side a little so the chase view's own figure does not cover them, on the line from the player and from the chase camera
  // through the fence's tile.
  const fenced = build((_set, block, wall) => {
    block(5, 9);
    wall(5, 9, 2);
  });
  const open = build(() => {});
  const person = { ...createEntity({ id: 'walker', kind: 'person', x: 0, y: 0 } satisfies EntityDef), x: 7.5, y: 10.5 };
  const scene = (map: WorldMap, entities: readonly typeof person[]): GameState => {
    const state = gameOn(map);
    place(state, 2, 8, 0);
    state.field.values.fill(1);
    state.entities.push(...entities);
    return state;
  };
  for (const [name, view] of [['first person', drawFirstPerson], ['chase', drawChase]] as const) {
    const [w, h] = [160, 100];
    const draw = (map: WorldMap, entities: readonly typeof person[]): Frame => {
      const f = createFrame(w, h);
      view(scene(map, entities), f);
      return f;
    };
    const withFence = draw(fenced, [person]);
    const x = middleColumn(withFence, draw(fenced, []));
    assert.ok(x >= 0, `${name}: the person is drawn above the fence`);
    const rows = changedRows(withFence, draw(fenced, []), x);
    // Where the fence's strip is in that column, from the camera's own numbers.
    const state = scene(fenced, [person]);
    const camera = name === 'chase' ? chaseCamera(state, {}, h) : undefined;
    const eye = camera?.eye ?? eyeAt(state.player.x, state.player.y, state.player.angle);
    const horizon = h / 2 + (camera?.shift ?? 0);
    const span = createRayHeights(fenced, eye.x, eye.y, camera === undefined ? undefined : eye.height).span(5, 9);
    const fence = stripRows(span.top, span.bottom, 5 - eye.x, h, horizon);
    const first = Math.ceil(fence.from);
    const last = Math.ceil(fence.to);
    assert.ok(rows.length > 0 && rows.every(y => y < first), `${name}: only rows above the fence's top (${first}) show the person; got ${rows[0]} to ${rows[rows.length - 1]}`);
    // The same person with no fence is drawn on through the fence's rows: it is the fence that covers them.
    const bare = draw(open, [person]);
    assert.ok(changedRows(bare, draw(open, []), x).some(y => y >= first && y < last), `${name}: without the fence the person is drawn in those rows`);
  }
});

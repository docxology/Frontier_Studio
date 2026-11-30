// First person, the parts that stand up: boards for entities, a ceiling over roofed tiles, a sky per region.
// Everything is drawn into real frames and compared pixel by pixel.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeMap, encodeMap, validateMap } from '../src/content/map.ts';
import { validateProject } from '../src/content/project.ts';
import { rgbToHsl, type Rgb } from '../src/core/color.ts';
import { hash } from '../src/core/rng.ts';
import { type BoardTexel, drawBoards } from '../src/render/billboard.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { haze } from '../src/render/atmosphere.ts';
import { type Frame, createFrame } from '../src/render/frame.ts';
import { mistExtra } from '../src/reveal/mist.ts';
import { withPalette } from '../src/reveal/order.ts';
import { applyReveal, reveal } from '../src/reveal/reveal.ts';
import { hueAt } from '../src/world/regions.ts';
import { bootProject } from '../src/runtime/boot.ts';
import type { GameState } from '../src/sim/state.ts';
import { createGame } from '../src/sim/step.ts';
import { type EntityDef, createEntity } from '../src/world/entities.ts';
import type { Region, WorldMap } from '../src/world/map.ts';
import { visibleTiles } from '../src/world/sight.ts';
import { TILE, TILES, type TileKind } from '../src/world/tiles.ts';
import { readProject } from './support/project.ts';

const W = 160;
const H = 100;
const PLANK: TileKind = { id: TILES.length, key: 'plank', solid: false, wall: false, color: [0.6, 0.4, 0.2], accent: [0.5, 0.3, 0.15], roofed: true };

/** A world from rows: '#' tree, '.' grass, 'p' roofed plank. */
function world(rows: readonly string[], regionTable?: readonly Region[]): WorldMap {
  const height = rows.length;
  const width = rows[0]!.length;
  const tiles = new Uint8Array(width * height);
  rows.forEach((r, y) => [...r].forEach((c, x) => (tiles[y * width + x] = c === '#' ? TILE.tree! : c === 'p' ? PLANK.id : TILE.grass!)));
  return { width, height, tiles, regions: new Uint8Array(width * height), regionTable: regionTable ?? [{ id: 0, name: 'r', hue: 100 }], spawn: { x: 2.5, y: 2.5 }, kinds: [...TILES, PLANK] };
}

const game = (map: WorldMap, at: { x: number; y: number; angle: number }, defs: readonly { id: string; x: number; y: number }[] = []): GameState => {
  const state = createGame(map);
  Object.assign(state.player, at);
  state.field.values.fill(1);
  state.entities.push(...defs.map(d => ({ ...createEntity({ id: d.id, kind: 'person', x: 0, y: 0 } satisfies EntityDef), x: d.x, y: d.y })));
  return state;
};

const solid = (c: Rgb): BoardTexel => () => c;
const draw = (state: GameState, texel?: BoardTexel): { frame: Frame; depth: Float32Array } => {
  const depth = new Float32Array(W);
  const frame = createFrame(W, H);
  // The walls and ground, then boards with the picture under test (the view's own call draws the default marker, so draw the scene without entities first).
  const entities = state.entities.splice(0, state.entities.length);
  drawFirstPerson(state, frame, { wallDepth: depth });
  state.entities.push(...entities);
  drawBoards(state, frame, depth, texel ? { texel } : {});
  return { frame, depth };
};
const background = (state: GameState): Frame => {
  const entities = state.entities.splice(0, state.entities.length);
  const frame = createFrame(W, H);
  drawFirstPerson(state, frame);
  state.entities.push(...entities);
  return frame;
};
const px = (f: Frame, x: number, y: number): Rgb => {
  const i = (y * f.width + x) * 4;
  return [f.data[i]!, f.data[i + 1]!, f.data[i + 2]!];
};
const same = (a: Rgb, b: Rgb): boolean => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** Columns where any pixel of `a` differs from `b`. */
const changedColumns = (a: Frame, b: Frame): number[] => {
  const out: number[] = [];
  for (let x = 0; x < a.width; x++) for (let y = 0; y < a.height; y++) if (!same(px(a, x, y), px(b, x, y))) { out.push(x); break; }
  return out;
};
const chroma = (c: Rgb): number => Math.max(...c) - Math.min(...c);

const OPEN = Array.from({ length: 14 }, (_, y) => (y === 0 || y === 13 ? '#'.repeat(30) : `#${'.'.repeat(28)}#`));
const withRow = (rows: readonly string[], y: number, row: string): string[] => rows.map((r, i) => (i === y ? row : r));

test('a board half behind a wall is clipped at the wall\'s edge', () => {
  // One tree tile at (5, 6); the player looks east at it. A board stands behind it, off to the right.
  const map = world(withRow(OPEN, 6, `#....#${'.'.repeat(23)}#`));
  const state = game(map, { x: 2.5, y: 6.5, angle: 0 }, [{ id: 'b', x: 6.5, y: 7.3 }]);
  const { frame, depth } = draw(state, solid([1, 0, 1]));
  const wall = depth.map(d => (d < 3 ? 1 : 0));
  const lastWall = wall.lastIndexOf(1);
  assert.ok(lastWall > 0 && lastWall < W - 1, 'the tree is in view with open ground to its right');
  const cols = changedColumns(frame, background(state));
  assert.ok(cols.length > 3, 'part of the board shows');
  assert.equal(Math.min(...cols), lastWall + 1, 'the board starts at the first column past the wall');
  assert.ok(cols.every(x => !wall[x]), 'no board pixel is drawn in a wall column');
  // The same board, no wall in the way, reaches into the columns the wall had hidden.
  const clear = game(world(OPEN), { x: 2.5, y: 6.5, angle: 0 }, [{ id: 'b', x: 6.5, y: 7.3 }]);
  const free = changedColumns(draw(clear, solid([1, 0, 1])).frame, background(clear));
  assert.ok(Math.min(...free) <= lastWall, 'it is the wall that cuts the board');
});

test('two boards at different distances overlap correctly, in any list order', () => {
  const map = world(OPEN);
  const at = { x: 2.5, y: 6.5, angle: 0 };
  const near = { id: 'near', x: 5.5, y: 6.5 };
  const far = { id: 'far', x: 8.5, y: 6.5 };
  const texel: BoardTexel = (_s, e) => (e.id === 'near' ? [1, 0, 0] : [0, 0, 1]);
  const a = draw(game(map, at, [near, far]), texel).frame;
  const b = draw(game(map, at, [far, near]), texel).frame;
  assert.deepEqual(a.data, b.data, 'the order of the list does not matter');
  const bg = background(game(map, at));
  const cx = W / 2;
  const mid = (f: Frame): Rgb => px(f, cx, H / 2 + 6);
  const centre = mid(a);
  assert.ok(centre[0] > centre[2] && !same(centre, mid(bg)), 'the nearer board covers the farther one where they overlap');
  // The far board shows around the near one.
  let bluish = 0;
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { const c = px(a, x, y); if (c[2] > c[0] + 40 && c[2] > 100) bluish++; }
  assert.ok(bluish > 0, 'the farther board is still seen around the nearer one');
});

test('a transparent texel shows the wall behind it', () => {
  const map = world(Array.from({ length: 14 }, (_, y) => (y === 0 || y === 13 ? '#'.repeat(30) : `#${'.'.repeat(8)}${'#'.repeat(21)}`)));
  const state = game(map, { x: 2.5, y: 6.5, angle: 0 }, [{ id: 'b', x: 5.5, y: 6.5 }]);
  const bg = background(state);
  const whole = changedColumns(draw(state, solid([1, 0, 1])).frame, bg);
  const first = Math.min(...whole);
  const last = Math.max(...whole);
  assert.ok(last - first > 10, 'the board is wide enough to test');
  const half = draw(state, (_s, _e, u) => (u < 0.5 ? null : [1, 0, 1])).frame;
  const centre = (first + last + 1) / 2;
  for (let x = first; x < centre - 1; x++) for (let y = 0; y < H; y++) assert.deepEqual(px(half, x, y), px(bg, x, y), `column ${x}: the see-through half is the ground and wall behind`);
  assert.ok(changedColumns(half, bg).some(x => x > centre + 1), 'the opaque half draws');
});

test('unexplored ground: a board carries no colour', () => {
  const state = game(world(OPEN), { x: 2.5, y: 6.5, angle: 0 }, [{ id: 'b', x: 4.5, y: 6.5 }]);
  state.field.values.fill(0);
  for (const frame of [draw(state, solid([1, 0, 1])).frame, (() => { const f = createFrame(W, H); drawFirstPerson(state, f); return f; })()]) {
    let max = 0;
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) max = Math.max(max, chroma(px(frame, x, y)));
    assert.ok(max <= 1, `chroma ${max}`);
  }
  state.field.values.fill(1);
  const known = draw(state, solid([1, 0, 1])).frame;
  assert.ok(chroma(px(known, W / 2, H / 2 + 4)) > 60, 'explored, the board has its colour');
});

test('every entity seen from above within sight is drawn when it is ahead and unobstructed', () => {
  const rows = Array.from({ length: 41 }, (_, y) => [...Array(41)].map((_, x) => (x === 0 || y === 0 || x === 40 || y === 40 || (hash(x, y, 7, 3) < 0.2 && Math.hypot(x - 20, y - 20) > 1.5) ? '#' : '.')).join(''));
  const map = world(rows);
  const spots: { id: string; x: number; y: number }[] = [];
  for (let i = 0; spots.length < 40 && i < 400; i++) {
    const x = 12 + Math.floor(hash(i, 1, 2, 3) * 17);
    const y = 12 + Math.floor(hash(i, 4, 5, 6) * 17);
    if (rows[y]![x] === '.' && !spots.some(s => Math.floor(s.x) === x && Math.floor(s.y) === y) && (x !== 20 || y !== 20)) spots.push({ id: `e${spots.length}`, x: x + 0.5, y: y + 0.5 });
  }
  assert.equal(spots.length, 40);
  const seen = visibleTiles(map, 20, 20, 12);
  let checked = 0;
  let culled = 0;
  for (let a = 0; a < 32; a++) {
    const angle = (a / 32) * Math.PI * 2;
    const state = game(map, { x: 20.5, y: 20.5, angle }, spots);
    const { frame, depth } = draw(state);
    const bg = background(state);
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const PLANE = 0.66;
    for (const e of state.entities) {
      if (!seen.includes(Math.floor(e.y) * map.width + Math.floor(e.x))) continue;
      const rx = e.x - 20.5;
      const ry = e.y - 20.5;
      const ahead = rx * dirX + ry * dirY;
      const lateral = (-rx * dirY + ry * dirX) / PLANE;
      if (ahead <= 0.2 || Math.abs(lateral) >= ahead * 0.95) { culled++; continue; }
      const col = Math.floor((W / 2) * (1 + lateral / ahead));
      if (depth[col]! <= ahead) { culled++; continue; }
      const y = Math.floor(H / 2 + H / (2 * ahead) - H / (2 * ahead) * 0.35);
      assert.ok(!same(px(frame, col, y), px(bg, col, y)), `${e.id} at (${e.x}, ${e.y}) seen at angle ${a} is drawn`);
      checked++;
    }
  }
  assert.ok(checked > 40, `${checked} entity sightings were checked (${culled} were behind, to the side or hidden)`);
});

// ---- Ceiling and sky ----

const HALL = ['#'.repeat(100), ...Array.from({ length: 14 }, () => `#${'p'.repeat(9)}${'.'.repeat(89)}#`), '#'.repeat(100)];

test('a roofed tile has a ceiling over it where open ground has sky, and the ceiling is veiled like the rest', () => {
  const state = game(world(HALL), { x: 4.5, y: 8.5, angle: 0 });
  const roofed = draw(state).frame;
  const top = px(roofed, W / 2, 2);
  assert.ok(top[0] > top[2], `a brown ceiling at the top of the view, got ${top}`);
  const near = px(roofed, W / 2, H / 2 - 1);
  assert.ok(near[2] > near[0], `sky again near the horizon where the roof ends, got ${near}`);
  // The same hall without roofs shows sky everywhere above the horizon.
  const open = world(HALL);
  const bare = createGame({ ...open, kinds: [...TILES, { ...PLANK, roofed: false }] });
  Object.assign(bare.player, state.player);
  bare.field.values.fill(1);
  const skyOnly = createFrame(W, H);
  drawFirstPerson(bare, skyOnly);
  const sky = px(skyOnly, W / 2, 2);
  assert.ok(sky[2] > sky[0], 'without a roof the top of the view is sky');
  // Unexplored: gray.
  state.field.values.fill(0);
  const veiled = draw(state).frame;
  let max = 0;
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) max = Math.max(max, chroma(px(veiled, x, y)));
  assert.ok(max <= 1, `unexplored ceiling carries chroma ${max}`);
});

test('a region\'s sky replaces the default, and unexplored sky stays gray', () => {
  const regionTable: Region[] = [{ id: 0, name: 'ember', hue: 24, sky: { top: [0.9, 0.2, 0.1], horizon: [0.95, 0.6, 0.3] } }];
  const state = game(world(OPEN, regionTable), { x: 2.5, y: 6.5, angle: Math.PI });
  const warm = px(draw(state).frame, W / 2, 1);
  assert.ok(warm[0] > warm[2] + 60, `a warm sky, got ${warm}`);
  const plain = game(world(OPEN), { x: 2.5, y: 6.5, angle: Math.PI });
  const cool = px(draw(plain).frame, W / 2, 1);
  assert.ok(cool[2] > cool[0], `the default sky is still blue, got ${cool}`);
  state.field.values.fill(0);
  const gray = px(draw(state).frame, W / 2, 1);
  assert.ok(chroma(gray) <= 1, 'unexplored sky is gray');
});

test('the sky follows the reveal: the signature hue first, then the sky\'s own colours', () => {
  const regionTable: Region[] = [{ id: 0, name: 'ember', hue: 24, sky: { top: [0.2, 0.2, 0.95], horizon: [0.2, 0.3, 0.95] } }];
  const state = game(world(OPEN, regionTable), { x: 2.5, y: 6.5, angle: Math.PI });
  state.field.values.fill(0.12);
  const sighted = px(draw(state).frame, W / 2, 1);
  if (chroma(sighted) > 8) assert.ok(Math.abs(rgbToHsl([sighted[0] / 255, sighted[1] / 255, sighted[2] / 255])[0] - 24) < 20, `early reveal shows the region's hue, got ${sighted}`);
  state.field.values.fill(1);
  const full = px(draw(state).frame, W / 2, 1);
  assert.ok(full[2] > full[0] + 100, `fully known, the sky is its own blue, got ${full}`);
});

// ---- Authoring ----

test('a roofed kind and a region sky are read from the project and its map, and bad ones are named', () => {
  const { stored, maps, atlases } = readProject();
  const project = structuredClone(stored);
  project.tilesets[0].kinds.find((k: { key: string }) => k.key === 'path').roofed = true;
  const map = structuredClone(maps.meadow) as Record<string, any>;
  map.regions[0].sky = { top: [0.1, 0.2, 0.3], horizon: [0.4, 0.5, 0.6] };
  assert.deepEqual(validateProject(project), []);
  const { state } = bootProject(project, { maps: { ...maps, meadow: map }, atlases });
  assert.equal(state.map.kinds!.find(k => k.key === 'path')!.roofed, true);
  assert.equal(state.map.kinds!.find(k => k.key === 'grass')!.roofed, undefined);
  assert.deepEqual(state.map.regionTable[0]!.sky, { top: [0.1, 0.2, 0.3], horizon: [0.4, 0.5, 0.6] });
  assert.equal(state.map.regionTable[1]!.sky, undefined);
  assert.deepEqual(encodeMap(decodeMap(map)).regions[0]!.sky, map.regions[0].sky, 'a sky survives decoding and encoding');
  assert.deepEqual(validateMap(map), []);
  const broken = structuredClone(map);
  broken.regions[1].sky = { top: [0, 0, 2], horizon: [0, 0, 0], dusk: [0, 0, 0] };
  assert.deepEqual(validateMap(broken).map(p => p.path), ['regions[1].sky.dusk', 'regions[1].sky.top']);
  project.tilesets[0].kinds[0].roofed = 'yes';
  assert.ok(validateProject(project).some(p => p.path === 'tilesets[0].kinds[0].roofed'));
});

// ---- Boards are revealed as the ground under them is (R-11, R-12) ----

const PERSON = { id: 'p', x: 7.5, y: 6.5 };
const CENTRE = { x: W / 2, y: H / 2 + 8 };

/** What a board of one colour shows at its centre pixel, from the reveal's own functions and nothing the view computed. */
const expectedCentre = (state: GameState, colour: Rgb, e: number): Rgb => {
  const region = state.map.regionTable[0]!;
  const p = withPalette(reveal(e, state.tuning), region);
  const depth = PERSON.x - state.player.x;
  const c = applyReveal(colour, p, hueAt(state.map, PERSON.x, PERSON.y), 0, haze(depth, e) + mistExtra(p, PERSON.x, PERSON.y, state.time, {}, depth, 1));
  return [c[0] * 255, c[1] * 255, c[2] * 255];
};

test('a board in a region with a colour order and a tinted mist is drawn with that order and tint', () => {
  const region: Region = { id: 0, name: 'r', hue: 100, order: { mode: 'clockwise' }, mist: { hue: 220, strength: 0.3 } };
  let differed = 0;
  for (const e of [0.35, 0.45, 0.7, 0.8]) {
    const marked = game(world(OPEN, [region]), { x: 2.5, y: 6.5, angle: 0 }, [PERSON]);
    marked.field.values.fill(e);
    const plain = game(world(OPEN), { x: 2.5, y: 6.5, angle: 0 }, [PERSON]);
    plain.field.values.fill(e);
    const colour: Rgb = [0.9, 0.2, 0.7];
    const a = draw(marked, solid(colour)).frame;
    const b = draw(plain, solid(colour)).frame;
    const got = px(a, CENTRE.x, CENTRE.y);
    const want = expectedCentre(marked, colour, e);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(got[k]! - want[k]!) < 1.01, `e ${e}, channel ${k}: ${got[k]} against ${want[k]}`);
    if (!same(got, px(b, CENTRE.x, CENTRE.y))) differed++;
  }
  assert.ok(differed >= 2, 'the order changes the board where hues are opening, and the tint where the veil is thin');
});

test('a board changes detail as smoothly as the ground: a step of its tile\'s exploration moves no pixel much more than the ground', () => {
  // A board whose picture is a smooth ramp, solid all over: a coarser level is a staircase of it, so the two levels differ nearly everywhere.
  const checker: BoardTexel = (_s, _e, u, v) => [0.15 + 0.7 * u, 0.15 + 0.7 * v, 0.5];
  const map = world(OPEN);
  const jump = (draw1: (e: number) => Frame): number => {
    let before = draw1(0);
    let worst = 0;
    for (let i = 1; i <= 120; i++) {
      const now = draw1((0.29 * i) / 120);
      for (let k = 0; k < now.data.length; k++) if (k % 4 !== 3) worst = Math.max(worst, Math.abs(now.data[k]! - before.data[k]!));
      before = now;
    }
    return worst;
  };
  const board = (e: number): Frame => {
    const state = game(map, { x: 2.5, y: 6.5, angle: 0 }, [PERSON]);
    state.field.values.fill(e);
    return draw(state, checker).frame;
  };
  const ground = (e: number): Frame => {
    const state = game(map, { x: 2.5, y: 6.5, angle: 0 });
    state.field.values.fill(e);
    return draw(state).frame;
  };
  // Judged against twice the ground's own step (a floor of 2 bytes for rounding); drawn at the hard stage steps the board jumps about ten times more.
  assert.ok(jump(board) <= 2 * Math.max(2, jump(ground)), `a board steps ${jump(board)} bytes at most, the ground ${jump(ground)}`);
});

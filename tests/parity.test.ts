// The three views show one world. This is the project's first principle, tested here from four sides over
// a thousand seeded random states: what first person shows lies in the sight set; what the views list has
// one reveal stage, and the real pixels of all of them agree with it; first person and the chase view show
// nothing the top-down frame (made large enough) leaves out; and movement, targeting and the digest do not
// depend on the view. The chase view looks from behind the player, so the tiles it draws may lie outside the
// player's sight set (they draw as their exploration says), but an entity is drawn there only inside it.
//
// `src/render/visible.ts` describes what each view should show, independently of the drawing code.

import { cameraOrigin } from '../src/render/camera.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRng } from '../src/core/rng.ts';
import { CHASE, chaseCamera, drawChase } from '../src/render/chase.ts';
import { PLANE, drawFirstPerson } from '../src/render/firstperson.ts';
import { type Frame, createFrame } from '../src/render/frame.ts';
import { TILE_PX, drawTopDown } from '../src/render/topdown.ts';
import { NEAR_BOARD, RAY_STEPS, type SeenTile, visibleChase, visibleFirstPerson, visibleTopDown } from '../src/render/visible.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { DEFAULT_TUNING } from '../src/reveal/reveal.ts';
import { target } from '../src/sim/interact.ts';
import { digest } from '../src/sim/replay.ts';
import type { GameState, Intent, SimEvent } from '../src/sim/state.ts';
import { IDLE } from '../src/sim/state.ts';
import { TUNING, step } from '../src/sim/step.ts';
import { type Entity, type EntityDef, createEntities } from '../src/world/entities.ts';
import { valueAt } from '../src/world/exploration.ts';
import { inBounds, kindAt, solidAt } from '../src/world/map.ts';
import { eyeVisibleTiles, visibleTiles } from '../src/world/sight.ts';
import { bootFromDisk, generatedStarter } from './support/project.ts';

const TD_W = 64;
const TD_H = 48;
const FP_W = 48;
const FP_H = 32;
const STATES_PER_WORLD = 150;
const SATURATION_STARTS = DEFAULT_TUNING.saturation.from;
const SPECTRUM_STARTS = DEFAULT_TUNING.stages.spectrum;
/** Exploration values a blob may take: every stage, away from the edges where a ramp is too faint to see in bytes. */
const LEVELS = [0, 0.08, 0.2, 0.27, 0.45, 0.7, 0.9, 1];

interface World {
  readonly name: string;
  readonly state: GameState;
}

/** A generated world of a seed. It drops what refers to the starter's own regions (tasks, events, encounters, start). */
function generated(seed: number): GameState {
  const { tasks: _t, events: _e, encounters: _n, start: _s, ...base } = generatedStarter();
  const regions = [{ name: 'Fernreach', hue: 128 }, { name: 'Tarnwater', hue: 208 }, { name: 'Emberlow', hue: 24 }];
  return bootProject({ ...base, world: { generator: 'sample', seed, width: 44, height: 30, regions } }).state;
}

/** The starter and generated worlds of different seeds. */
function worlds(): World[] {
  return [{ name: 'starter', state: bootFromDisk().state }, ...[3, 17, 101, 2026, 8, 55].map(seed => ({ name: `generated ${seed}`, state: generated(seed) }))];
}

const open = (state: GameState, x: number, y: number): boolean => inBounds(state.map, x, y) && !solidAt(state.map, x, y) && !kindAt(state.map, x, y).wall;

/** Puts a world into a random state, in place: the player somewhere open, a facing, an exploration field of blobs at mixed stages, a few entities. */
function randomise(state: GameState, rng: () => number): void {
  const { map, field } = state;
  const pick = (n: number): number => Math.floor(rng() * n);
  let x = 0;
  let y = 0;
  do {
    x = pick(map.width);
    y = pick(map.height);
  } while (!open(state, x, y));
  state.player.x = x + 0.1 + 0.8 * rng();
  state.player.y = y + 0.1 + 0.8 * rng();
  state.player.angle = rng() * 2 * Math.PI;
  state.time = rng() * 20;
  field.values.fill(0);
  field.sightCache = null;
  const blobs = 4 + pick(6);
  for (let b = 0; b < blobs; b++) {
    // Some blobs sit on the player so the picture always has several stages near.
    const near = b < 3;
    const cx = near ? state.player.x + (rng() - 0.5) * 8 : rng() * map.width;
    const cy = near ? state.player.y + (rng() - 0.5) * 8 : rng() * map.height;
    const r = 1.5 + rng() * 5;
    const level = LEVELS[pick(LEVELS.length)]!;
    for (let ty = Math.max(0, Math.floor(cy - r)); ty <= Math.min(map.height - 1, Math.ceil(cy + r)); ty++) {
      for (let tx = Math.max(0, Math.floor(cx - r)); tx <= Math.min(map.width - 1, Math.ceil(cx + r)); tx++) {
        if (Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy) <= r) field.values[ty * map.width + tx] = level;
      }
    }
  }
  const defs: EntityDef[] = [];
  const count = pick(5);
  for (let i = 0; i < count; i++) {
    // Nearby most of the time, so the views have something to agree about.
    let ex = 0;
    let ey = 0;
    let tries = 0;
    do {
      const near = i < 3 && tries < 30;
      ex = near ? Math.floor(state.player.x + (rng() - 0.5) * 10) : pick(map.width);
      ey = near ? Math.floor(state.player.y + (rng() - 0.5) * 10) : pick(map.height);
      tries++;
    } while (!open(state, ex, ey) || (ex === x && ey === y) || defs.some(d => d.x === ex && d.y === ey));
    const kind = ['sign', 'person', 'item', 'creature'][pick(4)]!;
    defs.push({ id: `e${i}`, kind, x: ex, y: ey, facing: (['north', 'east', 'south', 'west'] as const)[pick(4)]!, ...(rng() < 0.6 ? { interact: { text: `hello ${i}` } } : {}) });
  }
  state.entities.splice(0, state.entities.length, ...createEntities(defs));
  state.view = 'topdown';
}

/** A state with its own copies of everything the step changes; the map and its art are shared. */
function cloneState(state: GameState): GameState {
  const { map, ...rest } = state;
  return { ...structuredClone(rest), map } as GameState;
}

const chroma = (frame: Frame, px: number, py: number): number => {
  const i = (py * frame.width + px) * 4;
  const r = frame.data[i]!;
  const g = frame.data[i + 1]!;
  const b = frame.data[i + 2]!;
  return Math.max(r, g, b) - Math.min(r, g, b);
};

const sameFrame = (a: Frame, b: Frame): boolean => a.data.every((v, i) => v === b.data[i]);
const key = (t: { x: number; y: number }, width: number): number => t.y * width + t.x;
const withoutEntities = (state: GameState, keep: readonly Entity[]): GameState => ({ ...state, entities: [...keep] });

/** Counts of what the random states were made of, so a pass cannot hide an empty run. */
const seen = { states: 0, floors: 0, walls: 0, fpEntities: 0, tdEntities: 0, pixelTiles: 0, grayTiles: 0, colourTiles: 0, chEntities: 0, chKept: 0, chPulled: 0, chBeyondSight: 0, chPixelTiles: 0, chFigures: 0 };

test('the mirrored constants are what the views use', () => {
  const planeOf = (file: string): number => Number(/const PLANE = ([0-9.]+);/.exec(readFileSync(new URL(`../src/render/${file}`, import.meta.url), 'utf8'))![1]);
  assert.equal(PLANE, 0.66);
  assert.equal(planeOf('billboard.ts'), PLANE);
  assert.equal(planeOf('entities.ts'), PLANE);
  const text = readFileSync(new URL('../src/render/firstperson.ts', import.meta.url), 'utf8');
  assert.equal(Number(/const MAX_STEPS = (\d+);/.exec(text)![1]), RAY_STEPS);
  // The chase view draws with the same raycaster, so it shares these; what it adds is stated once, in CHASE.
  assert.match(readFileSync(new URL('../src/render/chase.ts', import.meta.url), 'utf8'), /drawFromEye\(/);
  assert.ok(CHASE.height < 1 && CHASE.height > 0.5, 'above the player\'s eye, below the top of a one-tile wall');
  assert.match(readFileSync(new URL('../src/render/billboard.ts', import.meta.url), 'utf8'), new RegExp(`const NEAREST = ${NEAR_BOARD};`));
  assert.equal(TILE_PX, 16);
});

test('the lists describe the frames: shapes, and a small hand-made case', () => {
  const state = bootFromDisk().state;
  const td = visibleTopDown(state, TD_W, TD_H);
  // 64 x 48 pixels at 16 per tile is 4 x 3 tiles when the player stands on a tile corner, 5 x 4 otherwise.
  assert.ok(td.tiles.length >= 12 && td.tiles.length <= 20);
  const fp = visibleFirstPerson(state, FP_W, FP_H);
  assert.equal(fp.columns.length, FP_W);
  assert.equal(fp.wallDepth.length, FP_W);
  // Standing at the middle of a tile, a pixel in the middle of the top-down frame is on the player's tile.
  state.player.x = Math.floor(state.player.x) + 0.5;
  state.player.y = Math.floor(state.player.y) + 0.5;
  const here = visibleTopDown(state, 96, 64, 16, 1);
  const home = Math.floor(state.player.y) * state.map.width + Math.floor(state.player.x);
  assert.deepEqual(here.pixels.get(home)![0], { px: 48 - 8, py: 32 - 8 });
});

test('over a thousand random states the views show one world', () => {
  const rng = createRng(20261124);
  const tdFrame = createFrame(TD_W, TD_H);
  const fpFrame = createFrame(FP_W, FP_H);
  const tdRef = createFrame(TD_W, TD_H);
  const fpRef = createFrame(FP_W, FP_H);
  const chFrame = createFrame(FP_W, FP_H);
  const chRef = createFrame(FP_W, FP_H);
  const failures: string[] = [];
  const fail = (world: string, n: number, what: string): void => {
    failures.push(`${world} state ${n}: ${what}`);
  };

  for (const { name, state } of worlds()) {
    const { map, field } = state;
    const depth = Math.max(map.width, map.height);
    for (let n = 0; n < STATES_PER_WORLD; n++) {
      randomise(state, rng);
      seen.states++;
      const td = visibleTopDown(state, TD_W, TD_H);
      const fp = visibleFirstPerson(state, FP_W, FP_H);
      const ch = visibleChase(state, FP_W, FP_H);
      const tdTiles = new Map(td.tiles.map(t => [key(t, map.width), t]));
      seen.floors += fp.floors.length;
      seen.walls += fp.walls.length;
      seen.fpEntities += fp.entities.length;
      seen.tdEntities += td.entities.length;

      // (1) Everything first person shows lies in the sight set of the player's tile (what an eye anywhere in
      // the tile could see), or is the wall that ends a ray. No margin.
      const sight = new Set(eyeVisibleTiles(map, Math.floor(state.player.x), Math.floor(state.player.y), depth));
      const ends = new Set(fp.walls.map(t => key(t, map.width)));
      for (const t of fp.floors) if (!ends.has(key(t, map.width)) && !sight.has(key(t, map.width))) fail(name, n, `floor tile ${t.x},${t.y} is outside the sight set (player ${state.player.x},${state.player.y} angle ${state.player.angle})`);
      for (const e of fp.entities) if (!sight.has(key(e, map.width))) fail(name, n, `entity ${e.id} on ${e.x},${e.y} is outside the sight set (player ${state.player.x},${state.player.y} angle ${state.player.angle})`);

      // (1c) The chase view takes sight from the player's tile, not from the camera: every entity it shows is in the same sight set.
      // Tiles it draws may be outside it (the camera looks at ground the player has not seen); they are drawn as their exploration says, judged below.
      for (const e of ch.entities) if (!sight.has(key(e, map.width))) fail(name, n, `chase: entity ${e.id} on ${e.x},${e.y} is outside the sight set (player ${state.player.x},${state.player.y} angle ${state.player.angle})`);
      seen.chEntities += ch.entities.length;
      const chFirst = visibleFirstPerson(state, FP_W, FP_H, 4, ch.camera);
      seen.chKept += chFirst.entities.length - ch.entities.length;
      seen.chBeyondSight += [...ch.walls, ...ch.floors].filter(t => !sight.has(key(t, map.width)) && !ends.has(key(t, map.width))).length;
      if (ch.camera.back < CHASE.back) seen.chPulled++;
      if (ch.figure !== null) seen.chFigures++;

      // (2) The stage of anything in both lists is the same, and the real pixels agree with it in both views.
      const fpTiles = new Map([...fp.walls, ...fp.floors].map(t => [key(t, map.width), t]));
      for (const [k, t] of fpTiles) {
        const other = tdTiles.get(k);
        if (other !== undefined && (other.stage !== t.stage || other.exploration !== t.exploration)) fail(name, n, `tile ${t.x},${t.y} is ${t.stage} in first person and ${other.stage} from above`);
      }
      const chTiles = new Map([...ch.walls, ...ch.floors].map(t => [key(t, map.width), t]));
      for (const [k, t] of chTiles) {
        const other = tdTiles.get(k);
        if (other !== undefined && (other.stage !== t.stage || other.exploration !== t.exploration)) fail(name, n, `tile ${t.x},${t.y} is ${t.stage} in the chase view and ${other.stage} from above`);
        const ground = fpTiles.get(k);
        if (ground !== undefined && (ground.stage !== t.stage || ground.exploration !== t.exploration)) fail(name, n, `tile ${t.x},${t.y} is ${t.stage} in the chase view and ${ground.stage} in first person`);
      }
      const tdEntities = new Map(td.entities.map(e => [e.id, e]));
      for (const e of ch.entities) {
        const other = tdEntities.get(e.id);
        if (other !== undefined && other.stage !== e.stage) fail(name, n, `entity ${e.id} is ${e.stage} in the chase view and ${other.stage} from above`);
      }
      for (const e of fp.entities) {
        const other = tdEntities.get(e.id);
        if (other !== undefined && other.stage !== e.stage) fail(name, n, `entity ${e.id} is ${e.stage} in first person and ${other.stage} from above`);
      }

      tdFrame.data.fill(0);
      fpFrame.data.fill(0);
      chFrame.data.fill(0);
      drawTopDown(state, tdFrame);
      drawFirstPerson(state, fpFrame);
      drawChase(state, chFrame);
      // The same state with every tile fully known: where the source is chromatic, this frame is too.
      const saved = field.values.slice();
      field.values.fill(1);
      drawTopDown(state, tdRef);
      drawFirstPerson(state, fpRef);
      drawChase(state, chRef);
      field.values.set(saved);
      // Pixels a figure, a marker, the player or a board may have covered are not evidence about the ground.
      const tdCovered = (px: number, py: number): boolean => {
        const { left, top } = cameraOrigin(state, TD_W, TD_H, TILE_PX);
        const cx = (state.player.x - left) * TILE_PX;
        const cy = (state.player.y - top) * TILE_PX;
        if (Math.abs(px - cx) <= 12 && Math.abs(py - cy) <= 12) return true;
        return state.entities.some(e => Math.abs((e.x - left) * TILE_PX - px) <= 12 && Math.abs((e.y - top) * TILE_PX - py) <= 12);
      };
      const fpCovered = (px: number, py: number): boolean => [...fp.boardBoxes.values()].some(b => px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1);
      const judge = (view: string, frame: Frame, ref: Frame, t: SeenTile, pixels: readonly { px: number; py: number }[] | undefined, covered: (px: number, py: number) => boolean): void => {
        const free = (pixels ?? []).filter(p => !covered(p.px, p.py));
        if (free.length === 0) return;
        seen.pixelTiles++;
        if (t.exploration <= SATURATION_STARTS) {
          seen.grayTiles++;
          // The field is smoothed between tile centres, so colour fades into a gray tile from a better-known neighbour: only a tile whose neighbours are gray too must be gray all over.
          let quiet = true;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (valueAt(field, t.x + dx, t.y + dy) > SATURATION_STARTS) quiet = false;
          if (quiet) for (const p of free) if (chroma(frame, p.px, p.py) !== 0) fail(name, n, `${view}: tile ${t.x},${t.y} (${t.stage}, ${t.exploration}) has colour at pixel ${p.px},${p.py}`);
        } else if (t.exploration >= SPECTRUM_STARTS) {
          seen.colourTiles++;
          // A tile whose own colours are gray stays gray at every stage; the full-knowledge frame says which tiles those are.
          // Likewise a coloured tile fades towards a grayer neighbour, so it is judged only when its neighbours are coloured too.
          let bright = true;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (valueAt(field, t.x + dx, t.y + dy) < SPECTRUM_STARTS) bright = false;
          const chromatic = bright && free.some(p => chroma(ref, p.px, p.py) >= 12);
          if (chromatic && free.every(p => chroma(frame, p.px, p.py) === 0)) fail(name, n, `${view}: tile ${t.x},${t.y} (${t.stage}, ${t.exploration}) is gray at pixels ${free.map(p => `${p.px},${p.py}`).join(' ')}`);
        }
      };
      for (const t of td.tiles) judge('top-down', tdFrame, tdRef, t, td.pixels.get(key(t, map.width)), tdCovered);
      for (const t of [...fp.walls, ...fp.floors]) judge('first-person', fpFrame, fpRef, t, fp.pixels.get(key(t, map.width)), fpCovered);
      // The chase frame: the same judgement for every tile it shows, wherever the camera is. The figure and the boards may have covered a pixel.
      const chCovered = (px: number, py: number): boolean => fpCovered(px, py) || [...ch.boardBoxes.values()].some(b => px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1) || (ch.figure !== null && px >= ch.figure.x0 && px <= ch.figure.x1 && py >= ch.figure.y0 && py <= ch.figure.y1);
      const before = seen.pixelTiles;
      for (const t of [...ch.walls, ...ch.floors]) judge('chase', chFrame, chRef, t, ch.pixels.get(key(t, map.width)), chCovered);
      seen.chPixelTiles += seen.pixelTiles - before;

      // (3) Every entity first person shows is in a top-down frame that holds the first-person view distance, and an entity that is not is beyond it.
      let reach = 1;
      for (const e of fp.entities) reach = Math.max(reach, Math.abs(e.x + 0.5 - state.player.x) + 1, Math.abs(e.y + 0.5 - state.player.y) + 1);
      const half = Math.ceil(reach);
      const big = visibleTopDown(state, 2 * half * 4, 2 * half * 4, 4);
      const inBig = new Set(big.entities.map(e => e.id));
      for (const e of fp.entities) if (!inBig.has(e.id)) fail(name, n, `entity ${e.id} on ${e.x},${e.y} is shown in first person and missing from a top-down frame ${half} tiles each way`);
      const small = visibleTopDown(state, 48, 32, 16);
      const inSmall = new Set(small.entities.map(e => e.id));
      for (const e of state.entities) {
        const tx = Math.floor(e.x);
        const ty = Math.floor(e.y);
        const camW = cameraOrigin(state, 48, 32, 16);
        const within = e.x > camW.left - 0.5 && e.x < camW.left + 3.5 && e.y > camW.top - 0.5 && e.y < camW.top + 2.5;
        const listed = inSmall.has(e.id);
        // A 3 x 2 tile frame holds a tile when the tile's area meets it: the middle of the tile is inside, or its edge is.
        const { left, top } = cameraOrigin(state, 48, 32, 16);
        const meets = tx + 1 > left && tx < left + 3 && ty + 1 > top && ty < top + 2;
        if (listed !== meets) fail(name, n, `top-down frame lists ${e.id} on ${tx},${ty}: ${listed}, but the tile ${meets ? 'meets' : 'misses'} the frame`);
        if (within && !listed) fail(name, n, `entity ${e.id} well inside the frame is not listed`);
      }

      // (3c) Every entity the chase view shows is in a top-down frame that holds the chase view's reach.
      let chReach = 1;
      for (const e of ch.entities) chReach = Math.max(chReach, Math.abs(e.x + 0.5 - state.player.x) + 1, Math.abs(e.y + 0.5 - state.player.y) + 1);
      const chBig = visibleTopDown(state, 2 * Math.ceil(chReach) * 4, 2 * Math.ceil(chReach) * 4, 4);
      const inChBig = new Set(chBig.entities.map(e => e.id));
      for (const e of ch.entities) if (!inChBig.has(e.id)) fail(name, n, `entity ${e.id} on ${e.x},${e.y} is shown in the chase view and missing from a top-down frame ${Math.ceil(chReach)} tiles each way`);

      // The frames themselves: an entity is in a frame exactly when it is on the list.
      if (n % 6 === 0) {
        for (const e of state.entities) {
          const alone = withoutEntities(state, [e]);
          const bare = withoutEntities(state, []);
          const tdWith = createFrame(TD_W, TD_H);
          const tdWithout = createFrame(TD_W, TD_H);
          drawTopDown(alone, tdWith);
          drawTopDown(bare, tdWithout);
          const listed = td.entities.some(x => x.id === e.id);
          // A marker is drawn about the entity's middle; an entity on a sliver of tile at the edge of the frame has its middle outside.
          const cam = cameraOrigin(state, TD_W, TD_H, TILE_PX);
          const cx = (e.x - cam.left) * TILE_PX;
          const cy = (e.y - cam.top) * TILE_PX;
          const middleIn = cx >= 10 && cy >= 10 && cx < TD_W - 10 && cy < TD_H - 10;
          const drawn = !sameFrame(tdWith, tdWithout);
          if (drawn && !listed) fail(name, n, `top-down: entity ${e.id} changed the frame but is not listed`);
          if (listed && middleIn && !drawn) fail(name, n, `top-down: entity ${e.id} is listed with its middle in the frame but nothing was drawn`);
          const fpWith = createFrame(FP_W, FP_H);
          const fpWithout = createFrame(FP_W, FP_H);
          drawFirstPerson(alone, fpWith);
          drawFirstPerson(bare, fpWithout);
          const shown = fp.entities.some(x => x.id === e.id);
          const changed = !sameFrame(fpWith, fpWithout);
          // The board's marker is narrower than the board, so a listed entity may leave no mark (when only its edge shows); an unlisted one never does, and a whole board in view always does.
          if (changed && !shown) fail(name, n, `first person: entity ${e.id} changed the frame but is not listed`);
          const box = fp.boardBoxes.get(e.id);
          const whole = box !== undefined && box.x0 > 0 && box.x1 < FP_W - 1 && (fp.boardColumns.get(e.id)?.length ?? 0) >= 12;
          if (shown && !changed && whole) fail(name, n, `first person: entity ${e.id} is listed over ${fp.boardColumns.get(e.id)!.length} columns but nothing was drawn`);
          // The chase view: the same rule, with the sight set deciding and the player's figure (a board of its own) allowed to cover a whole board.
          // The camera answers to the entities that block, so it is the camera of the state with this entity alone that is judged.
          const chA = visibleChase(alone, FP_W, FP_H);
          const chWith = createFrame(FP_W, FP_H);
          const chWithout = createFrame(FP_W, FP_H);
          drawChase(alone, chWith);
          drawChase(bare, chWithout);
          const chShown = chA.entities.some(x => x.id === e.id);
          const chChanged = !sameFrame(chWith, chWithout);
          // An entity that blocks may change the frame without being on screen: it holds the boom short, as a wall beside the boom does.
          const movedCamera = chaseCamera(alone, {}, FP_H).back !== chaseCamera(bare, {}, FP_H).back;
          if (chChanged && !chShown && !(e.blocks && movedCamera)) fail(name, n, `chase: entity ${e.id} changed the frame but is not listed`);
          const chBox = chA.boardBoxes.get(e.id);
          const f = chA.figure;
          const covered = chBox !== undefined && f !== null && chBox.x0 >= f.x0 && chBox.x1 <= f.x1 && chBox.y0 >= f.y0 && chBox.y1 <= f.y1;
          const chWhole = chBox !== undefined && chBox.x0 > 0 && chBox.x1 < FP_W - 1 && (chA.boardColumns.get(e.id)?.length ?? 0) >= 12 && !covered;
          if (chShown && !chChanged && chWhole) fail(name, n, `chase: entity ${e.id} is listed over ${chA.boardColumns.get(e.id)!.length} columns but nothing was drawn`);
          // An entity the first-person description from the chase eye lists but the sight set does not hold is never drawn.
          if (visibleFirstPerson(alone, FP_W, FP_H, 4, chA.camera).entities.some(x => x.id === e.id) && !chShown && chChanged) fail(name, n, `chase: entity ${e.id} is outside the sight set and was drawn`);
        }
      }
    }
  }
  assert.ok(seen.states >= 1000, `${seen.states} states`);
  assert.ok(seen.floors > 5000 && seen.walls > 1000 && seen.fpEntities > 200 && seen.tdEntities > 400, JSON.stringify(seen));
  assert.ok(seen.grayTiles > 1000 && seen.colourTiles > 1000, JSON.stringify(seen));
  // The chase checks were not empty: entities listed, tiles judged by their pixels, pulled-in and full-length booms, figures drawn, and the camera looking at ground the player's sight set does not hold.
  assert.ok(seen.chEntities > 200 && seen.chPixelTiles > 5000 && seen.chPulled > 100 && seen.chFigures > 500 && seen.chBeyondSight > 100, JSON.stringify(seen));
  // The sight rule needs cases where it is the only thing keeping an entity out; the targeted test below makes them on purpose, and the random states meet some too.
  assert.ok(seen.chKept > 0, `no random state had an entity the chase eye sees but the player's tile does not: ${JSON.stringify(seen)}`);
  assert.deepEqual(failures.slice(0, 12), [], `${failures.length} failures`);
});

/** Intent that moves the world-space vector (dx, dy) in first person at an angle: forward is -axisY, strafe is axisX. */
function firstPersonIntent(dx: number, dy: number, angle: number, rest: Partial<Intent>): Intent {
  const forward = dx * Math.cos(angle) + dy * Math.sin(angle);
  const strafe = -dx * Math.sin(angle) + dy * Math.cos(angle);
  return { ...IDLE, ...rest, axisX: strafe, axisY: -forward };
}

/** Put the player at rest on the middle of their tile, as the top-down view leaves them (D-03). */
function settle(state: GameState): void {
  state.player.x = Math.floor(state.player.x) + 0.5;
  state.player.y = Math.floor(state.player.y) + 0.5;
  delete state.player.stepTo;
  delete state.player.walkCtl;
}

// From above the player walks tile to tile and on the ground they move freely (docs/DECISIONS.md, D-03),
// so the two views do not move the player identically step by step. What must not depend on the view is
// the world: a way that is shut from above is shut on the ground, and a way that is open is open.
test('collision does not depend on the view: a neighbouring tile can be walked onto from above exactly when it can on the ground', () => {
  const rng = createRng(77);
  let blocked = 0;
  let moved = 0;
  const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const { name, state } of worlds()) {
    for (let n = 0; n < 80; n++) {
      randomise(state, rng);
      settle(state);
      const [dx, dy] = DIRS[Math.floor(rng() * 4)]!;
      const a = cloneState(state);
      const b = cloneState(state);
      a.view = 'topdown';
      b.view = 'firstperson';
      a.player.angle = b.player.angle = Math.atan2(dy, dx);
      const fromX = Math.floor(a.player.x);
      const fromY = Math.floor(a.player.y);
      // Long enough to cross one tile in either view, with the turn already made.
      for (let i = 0; i < 30; i++) {
        step(a, { ...IDLE, axisX: dx, axisY: dy }, 1 / 60);
        step(b, { ...IDLE, axisY: -1 }, 1 / 60);
      }
      const left = (s: GameState): boolean => Math.floor(s.player.x) !== fromX || Math.floor(s.player.y) !== fromY;
      assert.equal(left(a), left(b), `${name} state ${n}: from tile ${fromX},${fromY} toward ${dx},${dy}: top-down ${left(a) ? 'left' : 'stayed'}, first person ${left(b) ? 'left' : 'stayed'}`);
      if (left(a)) moved++;
      else blocked++;
    }
  }
  assert.ok(blocked > 20 && moved > 100, `blocked ${blocked}, moved ${moved}`);
  assert.equal(TUNING.bodyRadius, 0.3);
});

test('interaction does not depend on the view: the target is the same whichever view is set', () => {
  const rng = createRng(31);
  let found = 0;
  for (const { name, state } of worlds()) {
    for (let n = 0; n < 300; n++) {
      randomise(state, rng);
      // Face an entity half the time, so there is often something to point at.
      if (state.entities.length > 0 && rng() < 0.5) {
        const e = state.entities[Math.floor(rng() * state.entities.length)]!;
        state.player.angle = Math.atan2(e.y - state.player.y, e.x - state.player.x) + (rng() - 0.5) * 0.3;
      }
      settle(state);
      state.view = 'topdown';
      const above = target(state);
      state.view = 'firstperson';
      const ahead = target(state);
      assert.deepEqual(above, ahead, `${name} state ${n}`);
      if (above !== null) found++;
      // Pressing interact without moving raises the same events whichever view the step is in.
      const a = cloneState(state);
      const b = cloneState(state);
      a.view = 'topdown';
      b.view = 'firstperson';
      step(a, { ...IDLE, interact: true }, 1 / 60);
      step(b, { ...IDLE, interact: true }, 1 / 60);
      assert.deepEqual(a.events.filter(e => e.type !== 'view-changed'), b.events.filter(e => e.type !== 'view-changed'), `${name} state ${n}`);
      assert.equal(a.player.angle, b.player.angle);
    }
  }
  assert.ok(found > 50, `only ${found} targets found`);
});

test('switching through all three views and back leaves the digest unchanged, apart from the three view-changed events', () => {
  const rng = createRng(9);
  for (const { name, state } of worlds()) {
    for (let n = 0; n < 40; n++) {
      randomise(state, rng);
      // Some walking first, so the exploration, the facing and the clock are not at their start.
      for (let i = 0; i < 12; i++) step(state, { ...IDLE, axisX: rng() * 2 - 1, axisY: rng() * 2 - 1, sprint: rng() < 0.5 }, 1 / 30);
      // Let a tile step under way finish, so the player is at rest on a tile as the view from above leaves them.
      for (let i = 0; i < 40; i++) step(state, IDLE, 1 / 60);
      state.events.length = 0;
      const plain = cloneState(state);
      const flipped = cloneState(state);
      for (let i = 0; i < 3; i++) step(plain, IDLE, 1 / 60);
      // Three presses of the switch go all the way round: top-down, chase, first person, top-down.
      step(flipped, { ...IDLE, toggleView: true }, 1 / 60);
      step(flipped, { ...IDLE, toggleView: true }, 1 / 60);
      step(flipped, { ...IDLE, toggleView: true }, 1 / 60);
      assert.equal(flipped.view, 'topdown');
      assert.equal(digest(flipped), digest(plain), `${name} state ${n}`);
      assert.equal(JSON.stringify(flipped.player), JSON.stringify(plain.player), 'the player is where an idle game leaves them');
      const kinds = flipped.events.map(e => e.type);
      assert.equal(kinds.filter(k => k === 'view-changed').length, 3);
      assert.deepEqual(
        flipped.events.filter(e => e.type !== 'view-changed'),
        plain.events,
        'nothing else differs',
      );
    }
  }
});

// The sight set (src/world/sight.ts, `eyeVisibleTiles`) is what an eye anywhere in the player's tile could see, so it
// covers everything first person draws from any position in the tile. Two smallest states that once fell outside the
// set taken from the tile's middle:

test('a floor tile first person draws is within the sight set of the player tile', () => {
  const state = bootFromDisk().state;
  // Standing near the east side of tile 23,8, looking east: the ground at 26,9 shows, its middle does not.
  state.player.x = 23.9;
  state.player.y = 8.5;
  state.player.angle = 0.1;
  const fp = visibleFirstPerson(state, FP_W, FP_H);
  const sight = new Set(eyeVisibleTiles(state.map, 23, 8, Math.max(state.map.width, state.map.height)));
  const ends = new Set(fp.walls.map(t => key(t, state.map.width)));
  const outside = fp.floors.filter(t => !sight.has(key(t, state.map.width)) && !ends.has(key(t, state.map.width)));
  assert.deepEqual(outside.map(t => `${t.x},${t.y}`), []);
});

test('an entity first person shows stands on a tile in the sight set of the player tile', () => {
  const state = generated(101);
  state.player.x = 2.414051534049213;
  state.player.y = 11.256941093876957;
  state.player.angle = 4.3393349252544615;
  state.entities.splice(0, state.entities.length, ...createEntities([{ id: 'e3', kind: 'person', x: 1, y: 2, facing: 'south', interact: { text: 'hello' } }]));
  const fp = visibleFirstPerson(state, FP_W, FP_H);
  assert.deepEqual(fp.entities.map(e => e.id), ['e3'], 'the board is drawn');
  const sight = new Set(eyeVisibleTiles(state.map, 2, 11, Math.max(state.map.width, state.map.height)));
  assert.equal(sight.has(2 * state.map.width + 1), true, 'its tile is in the sight set of the tile the player stands on');
});

test('an entity the chase eye could see but the player\'s tile cannot is never drawn, placed on every such tile from many positions', () => {
  // Built on purpose: from each random state, a person is put on every open tile within nine of the player that is outside the
  // sight set, one at a time, and the chase frame must not change. Cases where the chase eye itself lists the person are counted
  // and required, so the rule is tested where it is what decides, not only where occlusion already does.
  const rng = createRng(20261125);
  const counts = { positions: 0, placements: 0, seenFromEye: 0, changed: 0 };
  for (const world of worlds().slice(0, 4)) {
    for (let n = 0; n < 100; n++) {
      const state = cloneState(world.state);
      randomise(state, rng);
      state.entities.splice(0, state.entities.length);
      const { map } = state;
      const px = Math.floor(state.player.x);
      const py = Math.floor(state.player.y);
      const sight = new Set(eyeVisibleTiles(map, px, py, CHASE.sightDepth));
      const bare = createFrame(FP_W, FP_H);
      drawChase(state, bare);
      const camera = chaseCamera(state, {}, FP_H);
      counts.positions++;
      for (let ty = py - 9; ty <= py + 9; ty++) {
        for (let tx = px - 9; tx <= px + 9; tx++) {
          if (!open(state, tx, ty) || sight.has(ty * map.width + tx) || (tx === px && ty === py)) continue;
          const person = createEntities([{ id: 'out', kind: 'person', x: tx, y: ty, facing: 'south', blocks: false }]);
          const withOne: GameState = { ...state, entities: person };
          counts.placements++;
          const fromEye = visibleFirstPerson(withOne, FP_W, FP_H, 4, camera).entities.some(e => e.id === 'out');
          if (fromEye) counts.seenFromEye++;
          // Every placement the eye lists is drawn and compared; of the rest, every eighth.
          if (!fromEye && counts.placements % 8 !== 0) continue;
          const frame = createFrame(FP_W, FP_H);
          drawChase(withOne, frame);
          if (!sameFrame(frame, bare)) counts.changed++;
        }
      }
    }
  }
  assert.ok(counts.placements > 500, JSON.stringify(counts));
  assert.ok(counts.seenFromEye >= 20, `no placement was visible from the chase eye, so the rule was never what decided: ${JSON.stringify(counts)}`);
  assert.equal(counts.changed, 0, JSON.stringify(counts));
});

// The chase view (Triple View, docs/TRIPLE_VIEW.md): a camera behind and above the player, drawn by the first-person
// raycaster from an eye that is not the player's. Tested here: the camera's geometry and that it never enters a wall or
// leaves the map, that the picture is deterministic and where the figure, the ground and the sky are in it, that
// unexplored ground stays unexplored from here, occlusion, and that first person is still the picture it was.
// Parity with the other views over random states is in parity.test.ts; the stored frames are in golden.test.ts.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/core/rng.ts';
import { createGame } from '../src/sim/step.ts';
import { CHASE, EASE_GAIN, FAN, boomClearance, chaseCamera, chaseEntities, chaseOptions, chaseSight, drawChase, playerFigure as playerFigureOf, playerMarker } from '../src/render/chase.ts';
import { eyeAt } from '../src/render/eye.ts';
import { PLANE, drawFirstPerson, drawFromEye } from '../src/render/firstperson.ts';
import { type Frame, createFrame } from '../src/render/frame.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { worldFromMap, type MapSource } from '../src/world/authored.ts';
import { type Entity, createEntities } from '../src/world/entities.ts';
import { HEIGHTS, levelAt, wallHeightAt } from '../src/world/heights.ts';
import { inBounds, kindAt, solidAt, type WorldMap } from '../src/world/map.ts';
import { eyeVisibleTiles } from '../src/world/sight.ts';
import { TILE, TILES } from '../src/world/tiles.ts';
import { bootFromDisk, generatedStarter } from './support/project.ts';

const W = 160;
const H = 100;

const game = (): GameState => bootFromDisk().state;
const draw = (state: GameState, options = {}): Frame => {
  const frame = createFrame(W, H);
  drawChase(state, frame, options);
  return frame;
};
const same = (a: Frame, b: Frame): boolean => a.width === b.width && a.height === b.height && a.data.every((v, i) => v === b.data[i]);
const chroma = (f: Frame, x: number, y: number): number => {
  const i = (y * f.width + x) * 4;
  return Math.max(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!) - Math.min(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!);
};
const place = (state: GameState, x: number, y: number, angle: number): void => {
  state.player.x = x;
  state.player.y = y;
  state.player.angle = angle;
};
/** The open road of the starter map: nothing within several tiles of it blocks the boom. */
const OPEN = { x: 30.5, y: 18.5, angle: Math.PI / 2 };

// ---- The camera ----

test('in the open the camera is exactly the stated distance behind the player, at the stated height and tilt', () => {
  const state = game();
  place(state, OPEN.x, OPEN.y, OPEN.angle);
  const cam = chaseCamera(state, {}, H);
  assert.equal(cam.back, CHASE.back);
  assert.ok(Math.abs(cam.eye.x - OPEN.x) < 1e-9, 'straight behind a player facing south');
  assert.ok(Math.abs(cam.eye.y - (OPEN.y - CHASE.back)) < 1e-9);
  assert.equal(cam.eye.angle, OPEN.angle, 'it looks the way the player faces');
  assert.ok(Math.abs(cam.eye.height - CHASE.height) < 1e-12, 'smoothstep reaches 1 at full boom');
  assert.ok(Math.abs(cam.shift + CHASE.pitch * H) < 1e-9, 'the horizon is raised by the stated share of the frame');
  assert.equal(cam.figure, true);
  // Higher than the player's own eye, and below the top of a one-tile wall so walls still hide what is behind them.
  assert.ok(cam.eye.height > HEIGHTS.eye && cam.eye.height < 1);
  // Behind, along the facing, for every facing.
  for (let a = 0; a < 16; a++) {
    const angle = (a * Math.PI) / 8;
    place(state, OPEN.x, OPEN.y, angle);
    const c = chaseCamera(state, {}, H);
    if (c.back !== CHASE.back) continue;
    assert.ok(Math.abs(c.eye.x - (OPEN.x - Math.cos(angle) * CHASE.back)) < 1e-9 && Math.abs(c.eye.y - (OPEN.y - Math.sin(angle) * CHASE.back)) < 1e-9, `facing ${a}`);
  }
});

test('a wall behind pulls the boom in, to the margin short of it, and the height and tilt fade to first person as it does', () => {
  const state = game();
  // The map's west wall: tile column 0. Facing east at x = 3, the wall is entered 2 tiles behind.
  place(state, 3, 18.5, 0);
  assert.ok(Math.abs(boomClearance(state.map, 3, 18.5, 0, 10) - 2) < 1e-9);
  const cam = chaseCamera(state, {}, H);
  assert.ok(Math.abs(cam.back - (2 - CHASE.margin)) < 1e-9);
  assert.ok(cam.eye.height < CHASE.height && cam.eye.height > HEIGHTS.eye, 'part way to the first-person height');
  assert.ok(cam.shift > -CHASE.pitch * H && cam.shift < 0, 'part way to the level horizon');
  // Up against the wall the camera is where the player is, at their eye, with a level horizon, and the figure is not drawn.
  place(state, 1.2, 18.5, 0);
  const flat = chaseCamera(state, {}, H);
  assert.equal(flat.back, 0);
  assert.equal(flat.eye.x, 1.2);
  assert.equal(flat.eye.height, HEIGHTS.eye);
  assert.equal(flat.shift, 0);
  assert.equal(flat.figure, false);
  // The figure goes at the stated distance.
  place(state, 1 + CHASE.margin + CHASE.hideFigure + 0.01, 18.5, 0);
  assert.equal(chaseCamera(state, {}, H).figure, true);
  place(state, 1 + CHASE.margin + CHASE.hideFigure - 0.01, 18.5, 0);
  assert.equal(chaseCamera(state, {}, H).figure, false);
});

test('a camera at the player is the first-person view: same picture, byte for byte, bar the figure that is not drawn', () => {
  const state = game();
  place(state, 1.3, 18.5, 0);
  state.field.values.fill(0.8);
  const chase = draw(state);
  const fp = createFrame(W, H);
  drawFirstPerson(state, fp);
  // Entities are cut to the player's sight set in chase; the ones in the starter's neighbourhood are far, so the pictures are the same.
  assert.ok(same(chase, fp));
});

test('reduced motion and a fixed horizon keep the height and the tilt where they are as the boom shortens', () => {
  const state = game();
  place(state, 3, 18.5, 0);
  for (const options of [{ reducedMotion: true }, { fixedHorizon: true }]) {
    const c = chaseCamera(state, options, H);
    assert.ok(c.back < CHASE.back, 'the boom still has to stop short of the wall');
    assert.equal(c.eye.height, CHASE.height);
    assert.equal(c.shift, -CHASE.pitch * H);
  }
  // And the view draws with them.
  assert.ok(!same(draw(state, { fixedHorizon: true }), draw(state)));
});

test('the camera is a function of the player alone: the same position and facing give the same camera whatever came before', () => {
  const a = game();
  const b = game();
  for (let i = 0; i < 90; i++) step(a, { ...IDLE, axisY: -1, turn: i % 30 < 10 ? 1 : 0 }, 1 / 60);
  a.view = 'chase';
  place(b, a.player.x, a.player.y, a.player.angle);
  b.player.walk = a.player.walk;
  b.field.values.set(a.field.values);
  b.time = a.time;
  b.view = 'chase';
  for (const options of [{}, { reducedMotion: true }, { fixedHorizon: true }]) assert.deepEqual(chaseCamera(a, options, H), chaseCamera(b, options, H));
  assert.ok(same(draw(a), draw(b)), 'and the same picture');
});

// ---- Never in a wall, never off the map ----

/** A 16 by 16 world with random blocked cells, wall heights and ground levels, so the boom meets every kind of stop. */
function randomWorld(rng: () => number): WorldMap {
  const n = 16 * 16;
  const ground = new Uint8Array(n).fill(TILE.grass!);
  const collision = new Uint8Array(n);
  const wallHeights = new Uint8Array(n);
  const groundLevels = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rng();
    if (r < 0.12) ground[i] = TILE.tree!;
    else if (r < 0.2) {
      collision[i] = 1;
      wallHeights[i] = 2; // a low fence
    } else if (r < 0.26) wallHeights[i] = 3 + Math.floor(rng() * 8);
    if (rng() < 0.2) groundLevels[i] = 1 + Math.floor(rng() * 2);
  }
  const source: MapSource = { width: 16, height: 16, ground, objects: new Uint8Array(n).fill(255), collision, regionIds: new Uint8Array(n), encounters: new Uint8Array(n), regions: [{ name: 'r', hue: 100 }], wallHeights, groundLevels };
  return worldFromMap(source, TILES, { x: 8, y: 8 });
}

const stops = (map: WorldMap, x: number, y: number, level: number): boolean => !inBounds(map, x, y) || solidAt(map, x, y) || kindAt(map, x, y).wall || wallHeightAt(map, x, y) > 0 || levelAt(map, x, y) !== level;

test('over random states the camera never enters a wall, never leaves the map and is only pulled in by something', () => {
  const rng = createRng(20261125);
  const worlds: { name: string; map: WorldMap }[] = [{ name: 'starter', map: game().map }];
  for (const seed of [3, 17, 101]) {
    const { tasks: _t, events: _e, encounters: _n, start: _s, ...base } = generatedStarter();
    worlds.push({ name: `generated ${seed}`, map: bootProject({ ...base, world: { generator: 'sample', seed, width: 44, height: 30, regions: [{ name: 'A', hue: 128 }, { name: 'B', hue: 208 }] } }).state.map });
  }
  for (let i = 0; i < 4; i++) worlds.push({ name: `heights ${i}`, map: randomWorld(rng) });
  let checked = 0;
  let pulled = 0;
  let full = 0;
  for (const { name, map } of worlds) {
    for (let n = 0; n < 900; n++) {
      // An open place anywhere in a tile, not only the middle, and any facing.
      let x = 0;
      let y = 0;
      do {
        x = rng() * map.width;
        y = rng() * map.height;
      } while (stops(map, Math.floor(x), Math.floor(y), levelAt(map, Math.floor(x), Math.floor(y))));
      const angle = rng() * 2 * Math.PI;
      const level = levelAt(map, Math.floor(x), Math.floor(y));
      const state = { map, player: { x, y, angle } };
      const cam = chaseCamera(state, {}, H);
      const where = `${name} (${x.toFixed(3)}, ${y.toFixed(3)}) angle ${angle.toFixed(3)}`;
      checked++;
      assert.ok(cam.back >= 0 && cam.back <= CHASE.back, `${where}: boom ${cam.back}`);
      assert.ok(cam.eye.x >= 0 && cam.eye.x < map.width && cam.eye.y >= 0 && cam.eye.y < map.height, `${where}: the camera is off the map`);
      assert.ok(!stops(map, Math.floor(cam.eye.x), Math.floor(cam.eye.y), level), `${where}: the camera is in a tile that stops it`);
      // Nothing between the player and the camera stops the boom: walk the segment finely.
      for (let d = 0; d <= cam.back; d += 0.01) {
        const sx = x - Math.cos(angle) * d;
        const sy = y - Math.sin(angle) * d;
        assert.ok(!stops(map, Math.floor(sx), Math.floor(sy), level), `${where}: ${d.toFixed(2)} behind the player is inside a wall`);
      }
      // The camera clears the first thing that stops it on the line behind the player by the margin, and is pulled in only when something stops a line of the fan around it that soon.
      if (cam.back < CHASE.back && cam.back > 0) {
        pulled++;
        const beyond = cam.back + CHASE.margin + 1e-6;
        const nearest = Math.min(...FAN.map(o => boomClearance(map, x, y, angle + o, CHASE.back + CHASE.margin) + EASE_GAIN * Math.abs(o)));
        assert.ok(nearest <= beyond, `${where}: pulled in to ${cam.back} with nothing behind it (nearest stop ${nearest})`);
      }
      assert.ok(cam.back <= Math.max(0, boomClearance(map, x, y, angle, CHASE.back + CHASE.margin) - CHASE.margin) + 1e-12, `${where}: past the margin on the straight line`);
      if (cam.back === CHASE.back) full++;
      // Pure: the same state, the same camera.
      assert.deepEqual(chaseCamera({ map, player: { x, y, angle } }, {}, H), cam);
      // The eye height stays between the player's and the chase height, so a one-tile wall still stands above it.
      assert.ok(cam.eye.height >= HEIGHTS.eye - 1e-12 && cam.eye.height <= CHASE.height + 1e-12 && cam.eye.height < 1);
    }
  }
  assert.ok(checked >= 6000 && pulled > 500 && full > 500, `checked ${checked}, pulled in ${pulled}, full ${full}`);
});

test('the camera eases as the player turns: a wall swinging across the boom is met in smaller steps than the straight line alone gives', () => {
  const state = game();
  // Places beside walls and a building's corner: a full turn of the facing sweeps wall across the line behind the player.
  const places: [number, number][] = [[3, 18.5], [1.8, 11.5], [37.5, 17.5], [44.5, 13.5], [20.5, 11.5], [22.3, 18.2], [34.5, 12.5]];
  let worstStraight = 0;
  let worstEased = 0;
  let wallSeen = 0;
  for (const [x, y] of places) {
    state.player.x = x;
    state.player.y = y;
    let lastStraight = NaN;
    let lastEased = NaN;
    for (let a = 0; a <= 4000; a++) {
      const angle = (a / 4000) * 2 * Math.PI;
      state.player.angle = angle;
      const straight = Math.min(CHASE.back, Math.max(0, boomClearance(state.map, x, y, angle, CHASE.back + CHASE.margin) - CHASE.margin));
      const cam = chaseCamera(state, {}, H);
      if (cam.back < CHASE.back) wallSeen++;
      if (a > 0) {
        worstStraight = Math.max(worstStraight, Math.abs(straight - lastStraight));
        worstEased = Math.max(worstEased, Math.abs(cam.back - lastEased));
      }
      lastStraight = straight;
      lastEased = cam.back;
    }
  }
  assert.ok(wallSeen > 2000, `the turns met walls (${wallSeen} facings with the boom pulled in)`);
  assert.ok(worstStraight > 0.2, `the straight line alone jumps (${worstStraight.toFixed(3)} tiles between neighbouring facings)`);
  assert.ok(worstEased < worstStraight * 0.2, `the eased boom jumps less (${worstEased.toFixed(3)} against ${worstStraight.toFixed(3)})`);
  assert.ok(worstEased < 0.35, `the largest step of the eased boom between facings 0.0016 radian apart is ${worstEased.toFixed(3)} tiles`);
  // On open ground, with nothing behind, the fan changes nothing: the camera is the full boom at every facing.
  state.player.x = 30.5;
  state.player.y = 18.5;
  for (let a = 0; a < 64; a++) {
    state.player.angle = (a / 64) * 2 * Math.PI;
    assert.equal(chaseCamera(state, {}, H).back, CHASE.back);
  }
});

// ---- The picture ----

test('chase renders deterministically: the same state gives the same bytes, and drawing leaves the state as it was', () => {
  const state = game();
  state.field.values.fill(0.6);
  place(state, OPEN.x, OPEN.y, OPEN.angle);
  state.time = 7.25;
  const before = JSON.stringify({ player: state.player, time: state.time, field: Array.from(state.field.values.slice(0, 400)), events: state.events });
  const a = draw(state);
  const b = draw(state);
  const c = draw(state, { reducedMotion: true });
  const d = draw(state, { reducedMotion: true });
  assert.ok(same(a, b));
  assert.ok(same(c, d));
  assert.equal(JSON.stringify({ player: state.player, time: state.time, field: Array.from(state.field.values.slice(0, 400)), events: state.events }), before);
  assert.equal(state.field.sightCache, null, 'the exploration field is only read');
  // A fresh state put in the same place draws the same.
  const other = game();
  other.field.values.fill(0.6);
  place(other, OPEN.x, OPEN.y, OPEN.angle);
  other.time = 7.25;
  assert.ok(same(draw(other), a));
  // Every pixel is drawn.
  for (let i = 3; i < a.data.length; i += 4) assert.equal(a.data[i], 255);
});

test('the player figure stands in the lower middle of the frame, with sky above the horizon and ground below', () => {
  const state = game();
  state.field.values.fill(1);
  place(state, OPEN.x, OPEN.y, OPEN.angle);
  const cam = chaseCamera(state, {}, H);
  const withFigure = draw(state);
  // The same camera and the same entities without the figure: what differs is the figure.
  const without = createFrame(W, H);
  drawFromEye({ ...state, entities: chaseEntities(state) }, without, { horizonShift: cam.shift }, cam.eye);
  let n = 0;
  let sx = 0;
  let sy = 0;
  let minX = W;
  let maxX = 0;
  let minY = H;
  let maxY = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (withFigure.data[i] === without.data[i] && withFigure.data[i + 1] === without.data[i + 1] && withFigure.data[i + 2] === without.data[i + 2]) continue;
      n++;
      sx += x;
      sy += y;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  assert.ok(n > 400, `${n} pixels belong to the figure`);
  assert.ok(Math.abs(sx / n - W / 2) < 0.04 * W, `centred across (${(sx / n).toFixed(1)} of ${W})`);
  assert.ok(sy / n > 0.5 * H && sy / n < 0.72 * H, `in the lower middle (centroid row ${(sy / n).toFixed(1)} of ${H})`);
  assert.ok(minY > 0.25 * H && maxY < 0.9 * H, `rows ${minY} to ${maxY}`);
  // Its size follows from the geometry: a one-tile board at the boom's distance.
  const tall = H / CHASE.back;
  assert.ok(maxY - minY + 1 <= tall + 2 && maxY - minY + 1 >= 0.7 * tall, `${maxY - minY + 1} rows tall, a board is ${tall.toFixed(1)}`);
  // Sky: the top rows of an open world are blue; the bottom rows are ground.
  const blue = (y: number): number => {
    let count = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (withFigure.data[i + 2]! > withFigure.data[i]! + 20 && withFigure.data[i + 2]! >= withFigure.data[i + 1]!) count++;
    }
    return count / W;
  };
  for (const y of [0, 5, 10, 20]) assert.ok(blue(y) > 0.95, `row ${y} is sky (${blue(y).toFixed(2)} blue)`);
  for (const y of [92, 96, 99]) assert.ok(blue(y) < 0.2, `row ${y} is ground (${blue(y).toFixed(2)} blue)`);
  // The horizon is raised from the middle by the tilt: the sky takes more than half of the frame.
  let skyRows = 0;
  for (let y = 0; y < H; y++) if (blue(y) > 0.7) skyRows++;
  const level = createFrame(W, H);
  drawFirstPerson(state, level);
  let levelSky = 0;
  for (let y = 0; y < H; y++) {
    let count = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (level.data[i + 2]! > level.data[i]! + 20 && level.data[i + 2]! >= level.data[i + 1]!) count++;
    }
    if (count / W > 0.7) levelSky++;
  }
  assert.ok(skyRows >= 25 && skyRows < levelSky, `${skyRows} rows of sky from the chase camera, ${levelSky} from the player's eyes`);
});

test('first person is untouched: drawing it through the eye with the player\'s own eye is the same picture, and it ignores the chase', () => {
  const state = game();
  state.field.values.fill(0.9);
  place(state, OPEN.x, OPEN.y, 1.1);
  const a = createFrame(320, 200);
  const b = createFrame(320, 200);
  drawFirstPerson(state, a);
  drawFromEye(state, b, {}, eyeAt(state.player.x, state.player.y, state.player.angle));
  assert.ok(same(a, b));
  assert.equal(PLANE, 0.66);
});

test('unexplored ground is unexplored from the chase camera too: gray, coarse and misty, figure and all', () => {
  const state = game();
  place(state, OPEN.x, OPEN.y, OPEN.angle);
  state.time = 3;
  const frame = draw(state);
  let most = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) most = Math.max(most, chroma(frame, x, y));
  assert.equal(most, 0, 'an unexplored world drawn from the chase camera has no coloured pixel');
  // Known ground only where the player stands: the rest, which the camera looks at, stays gray, and the ground the player knows is not.
  const near = game();
  place(near, OPEN.x, OPEN.y, OPEN.angle);
  for (let y = 16; y <= 20; y++) for (let x = 28; x <= 32; x++) near.field.values[y * near.map.width + x] = 1;
  const seen = draw(near);
  let known = 0;
  for (let y = 60; y < H; y++) for (let x = 0; x < W; x++) known = Math.max(known, chroma(seen, x, y));
  assert.ok(known > 10, 'the explored ground near the player has colour');
  // The ground and walls well beyond the known patch (the rows just below the horizon, 13 to 40 tiles from the camera), outside the figure's columns: gray.
  let far = 0;
  for (let y = 44; y < 49; y++) for (let x = 0; x < 140; x++) if (x < 50 || x >= 110) far = Math.max(far, chroma(seen, x, y));
  assert.equal(far, 0, 'the unexplored ground the camera looks across is gray');
});

test('the camera may look at ground the player has not seen, and it draws as its exploration says', () => {
  const state = game();
  // Nothing is known but the two tiles just behind the player, which the camera looks across and the player, facing the other way, does not.
  place(state, 30.5, 18.5, 0);
  state.field.values.fill(0);
  for (let y = 16; y <= 20; y++) for (let x = 28; x <= 29; x++) state.field.values[y * state.map.width + x] = 1;
  const cam = chaseCamera(state, {}, H);
  assert.ok(cam.eye.x < state.player.x - 2);
  const frame = draw(state);
  let colour = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (chroma(frame, x, y) > 10) colour++;
  assert.ok(colour > 100, `known ground behind the player, seen from the camera, has colour (${colour} pixels)`);
  // The player's own tile is unknown: the figure and the sky, which follow it, are gray.
  assert.equal(chroma(frame, W / 2, 5), 0, 'the sky follows the player\'s tile');
  // The player's sight set does not include a tile behind a wall: the camera never lets that change what is drawn about entities (below).
  const sight = chaseSight(state);
  assert.ok(sight.has(18 * state.map.width + 30));
});

// ---- Entities ----

const person = (id: string, x: number, y: number): Entity => createEntities([{ id, kind: 'person', x, y, facing: 'south' }])[0]!;

test('an entity is drawn in the chase view when it is in front of the camera and the player\'s sight set holds it, and not otherwise', () => {
  const state = game();
  state.field.values.fill(1);
  // Down the open road, facing east.
  place(state, 10.5, 18.5, 0);
  state.entities.splice(0, state.entities.length);
  const sight = chaseSight(state);
  const base = createFrame(W, H);
  drawChase(state, base);
  const withOne = (x: number, y: number): { listed: boolean; changed: boolean } => {
    const s = { ...state, entities: [person('p', x, y)] };
    const f = createFrame(W, H);
    drawChase(s, f);
    return { listed: chaseEntities(s).length === 1, changed: !same(f, base) };
  };
  // Down the road and off to one side (straight ahead the player's own figure covers it): in the sight set, drawn.
  assert.deepEqual(withOne(18.5, 16.5), { listed: true, changed: true });
  assert.ok(sight.has(16 * state.map.width + 18));
  // The same road, past the reach of the sight set (the player's tile sees 24 tiles each way): nothing of it is drawn, though nothing stands in the way.
  const far = 10 + CHASE.sightDepth + 2;
  assert.equal(sight.has(18 * state.map.width + far), false);
  assert.deepEqual(withOne(far + 0.5, 17.5), { listed: false, changed: false });
  const drawnFromHere = createFrame(W, H);
  const cam = chaseCamera(state, {}, H);
  drawFromEye({ ...state, entities: [person('far', far + 0.5, 17.5)] }, drawnFromHere, { horizonShift: cam.shift }, cam.eye);
  const without = createFrame(W, H);
  drawFromEye({ ...state, entities: [] }, without, { horizonShift: cam.shift }, cam.eye);
  assert.ok(!same(drawnFromHere, without), 'the board is in front of the camera and unhidden: the sight set alone keeps it out');
  // Behind the camera: not drawn.
  assert.deepEqual(withOne(2.5, 18.5), { listed: true, changed: false });
  // Behind a wall: not in the sight set, not drawn.
  const behindWall = withOne(40.5, 10.5);
  assert.equal(behindWall.changed, false);
});

/** A wall three tiles wide with open ground for eight tiles in front of it and one tile behind it, in some direction `d` (the way a player facing it looks): the setting for the occlusion tests. */
function wallAhead(state: GameState): { wx: number; wy: number; dx: number; dy: number } {
  const map = state.map;
  const open = (x: number, y: number): boolean => inBounds(map, x, y) && !kindAt(map, x, y).wall && !solidAt(map, x, y);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    for (let wy = 0; wy < map.height; wy++) {
      for (let wx = 0; wx < map.width; wx++) {
        const across = (k: number): [number, number] => [wx - dy * k, wy + dx * k];
        if (![-1, 0, 1].every(k => kindAt(map, ...across(k)).wall) || !open(wx + dx, wy + dy)) continue;
        let clear = true;
        for (let d = 1; d <= 8; d++) for (const k of [-1, 0, 1]) clear &&= open(wx - dx * d - dy * k, wy - dy * d + dx * k);
        if (clear) return { wx, wy, dx, dy };
      }
    }
  }
  throw new Error('the starter map has no wall with open ground in front of it');
}

test('a wall hides an entity behind it, and an entity in front of the wall is drawn over it', () => {
  const state = game();
  state.field.values.fill(1);
  const { wx, wy, dx, dy } = wallAhead(state);
  // Three tiles in front of the wall, facing it.
  place(state, wx + 0.5 - dx * 3, wy + 0.5 - dy * 3, Math.atan2(dy, dx));
  state.entities.splice(0, state.entities.length);
  const cam = chaseCamera(state, {}, H);
  assert.equal(cam.back, CHASE.back, 'the boom is clear');
  const options = { horizonShift: cam.shift };
  const render = (entities: Entity[]): Frame => {
    const f = createFrame(W, H);
    drawFromEye({ ...state, entities }, f, options, cam.eye, [playerFigureOf(state)]);
    return f;
  };
  const behindEntity = person('behind', wx + 0.5 + dx, wy + 0.5 + dy);
  const frontEntity = person('front', wx + 0.5 - dx * 1.5, wy + 0.5 - dy * 1.5);
  const bare = render([]);
  // The depth test alone, with no sight filter in the way: an entity directly behind the wall changes nothing; one in front of it does.
  assert.ok(same(render([behindEntity]), bare), 'an entity behind a wall is hidden by it');
  assert.ok(!same(render([frontEntity]), bare), 'an entity in front of the wall is drawn');
  // The view as a whole agrees: the sight set does not hold the tile behind the wall either.
  const viewBare = draw({ ...state, entities: [] });
  assert.ok(same(draw({ ...state, entities: [behindEntity] }), viewBare));
  assert.ok(!same(draw({ ...state, entities: [frontEntity] }), viewBare));
});

test('the player is one more board: an entity between the camera and the player is drawn over the player, one beyond is covered by them', () => {
  const state = game();
  state.field.values.fill(1);
  place(state, OPEN.x, OPEN.y, OPEN.angle);
  const cam = chaseCamera(state, {}, H);
  const quiet = createFrame(W, H);
  state.entities.splice(0, state.entities.length);
  drawChase(state, quiet);
  // Between the camera and the player, on the boom: 0.9 tiles from the camera, which is 1.3 tiles from the player.
  const near = { ...state, entities: [person('near', cam.eye.x, cam.eye.y + 0.9)] };
  const farther = { ...state, entities: [person('far', OPEN.x, OPEN.y + 1.5)] };
  const a = createFrame(W, H);
  const b = createFrame(W, H);
  drawChase(near, a);
  drawChase(farther, b);
  assert.ok(!same(a, quiet), 'the near entity covers part of the player');
  // The far one stands directly behind the player in the picture; they cover most of it, and at most the margins around the figure change.
  let changedBehind = 0;
  for (let i = 0; i < b.data.length; i += 4) if (b.data[i] !== quiet.data[i] || b.data[i + 1] !== quiet.data[i + 1] || b.data[i + 2] !== quiet.data[i + 2]) changedBehind++;
  let changedNear = 0;
  for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== quiet.data[i] || a.data[i + 1] !== quiet.data[i + 1] || a.data[i + 2] !== quiet.data[i + 2]) changedNear++;
  assert.ok(changedNear > changedBehind, `the board in front shows more (${changedNear}) than the one the player covers (${changedBehind})`);
});

test('the marker for a player with no art is a figure from behind, in shapes of its own, and it goes through the reveal', () => {
  let ink = 0;
  let filled = 0;
  let chevron = 0;
  for (let v = 0; v < 16; v++) {
    for (let u = 0; u < 16; u++) {
      const c = playerMarker((u + 0.5) / 16, (v + 0.5) / 16);
      if (c === null) continue;
      if (c[0] === 0.08) ink++;
      else filled++;
      if (c[0] === 1 && c[1] === 1) chevron++;
    }
  }
  assert.ok(ink > 20 && filled > 60 && chevron > 3, `ink ${ink}, filled ${filled}, chevron ${chevron}`);
  assert.equal(playerMarker(0.02, 0.02), null, 'the corners are see-through');
  // The head is above the cloak; the figure is symmetric about the middle.
  for (let v = 0; v < 16; v++) for (let u = 0; u < 8; u++) assert.deepEqual(playerMarker((u + 0.5) / 16, (v + 0.5) / 16), playerMarker((15 - u + 0.5) / 16, (v + 0.5) / 16));
  // With no art bound on a project, the chase view draws it, in gray when nothing is known.
  const { tasks: _t, events: _e, encounters: _n, start: _s, ...base } = generatedStarter();
  const bare = bootProject({ ...base, world: { generator: 'sample', seed: 5, width: 44, height: 30, regions: [{ name: 'A', hue: 128 }, { name: 'B', hue: 208 }] } }).state;
  place(bare, 22.5, 15.5, 0);
  bare.field.values.fill(0);
  const f = createFrame(W, H);
  drawChase(bare, f);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) assert.equal(chroma(f, x, y), 0);
  bare.field.values.fill(1);
  const g = createFrame(W, H);
  drawChase(bare, g);
  let tealish = 0;
  for (let y = 0; y < H; y++) for (let x = 60; x < 100; x++) {
    const i = (y * W + x) * 4;
    if (g.data[i + 2]! > g.data[i]! + 40 && g.data[i + 1]! > g.data[i]! + 30) tealish++;
  }
  assert.ok(tealish > 20, `the cloak shows in the middle of a known frame (${tealish} pixels)`);
});

// ---- The sight set is memoised on the view's side ----

test('the sight set the chase view uses is not stored in the game state', () => {
  const state = game();
  place(state, 20.5, 18.5, 0);
  state.field.sightCache = null;
  draw(state);
  assert.equal(state.field.sightCache, null, 'drawing does not write the exploration field\'s cache');
  const a = chaseSight(state);
  assert.equal(chaseSight(state), a, 'the same tile gives the same set object');
  place(state, 21.5, 18.5, 0);
  assert.notEqual(chaseSight(state), a);
});

// ---- Heights and levels ----

test('on maps with wall heights and ground levels the chase view draws, deterministically, and a camera at the player is the first-person picture', () => {
  const rng = createRng(77);
  let pulled = 0;
  for (let w = 0; w < 4; w++) {
    const map = randomWorld(rng);
    const state = createGame(map);
    state.field.values.fill(0.8);
    state.view = 'chase';
    for (let n = 0; n < 60; n++) {
      let x = 0;
      let y = 0;
      do {
        x = rng() * map.width;
        y = rng() * map.height;
      } while (stops(map, Math.floor(x), Math.floor(y), levelAt(map, Math.floor(x), Math.floor(y))));
      place(state, x, y, rng() * 2 * Math.PI);
      state.time = rng() * 10;
      const a = draw(state);
      assert.ok(same(a, draw(state)), `world ${w} state ${n}: not deterministic`);
      for (let i = 0; i < a.data.length; i += 4) assert.equal(a.data[i + 3], 255);
      if (chaseCamera(state, {}, H).back === 0) {
        const fp = createFrame(W, H);
        drawFirstPerson(state, fp);
        assert.ok(same(a, fp), `world ${w} state ${n}: at the player the chase view is first person`);
        pulled++;
      }
    }
  }
  assert.ok(pulled > 0, 'some state had the camera right at the player');
});

// ---- Entities and the camera, and the figure coming into view ----

/** The share of the frame's pixels that differ between two frames of the same size. */
const sharedChange = (a: Frame, b: Frame): number => {
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) n++;
  return n / (a.width * a.height);
};

/** The starter's open road facing south, an entity on tile (30, 12) behind the player, the player `d` tiles from its middle. */
let behindBase: GameState | undefined;
const behindEntity = (kind: string, blocks: boolean, d: number): { with: GameState; without: GameState } => {
  // The game is booted from disk once and each call takes its own player: booting it for each of the thousands of steps below was a third of this file's time.
  const state = (behindBase ??= game());
  const entity = createEntities([{ id: 'behind', kind, ...(kind === 'sign' ? { sprite: 'signpost' } : {}), x: 30, y: 12, facing: 'south', blocks }]);
  const player = { ...state.player, x: 30.5, y: 12.5 + d, angle: Math.PI / 2 };
  return { with: { ...state, player, entities: entity }, without: { ...state, player, entities: [] } };
};

test('an entity that blocks holds the boom short like a solid tile, so the camera never reaches it', () => {
  // Reachable distances: the player stands on a tile next to it or further, so its middle is at least half a tile away.
  for (let d = 0.5; d <= 3.2; d += 0.02) {
    const { with: state } = behindEntity('sign', true, d);
    const cam = chaseCamera(state, {}, H);
    // The tile's near edge is d - 0.5 behind the player; the camera stops the margin short of it, and never passes it.
    assert.ok(cam.back <= Math.max(0, d - 0.5 - CHASE.margin) + 1e-9, `d ${d}: back ${cam.back}`);
    assert.ok(cam.eye.y >= 13 - 1e-9, `d ${d}: the camera is inside the entity's tile at y ${cam.eye.y}`);
  }
  // One that does not block is no obstacle: the camera runs through to the full boom.
  assert.equal(chaseCamera(behindEntity('sign', false, 1.5).with, {}, H).back, CHASE.back);
  // With it in the way the board the camera would have flown through is not drawn over the view: the camera is in front of it.
  for (let d = 0.5; d <= 3.2; d += 0.1) {
    const { with: a, without: b } = behindEntity('person', true, d);
    const cam = chaseCamera(a, {}, H);
    const withIt = createFrame(W, H);
    const withoutIt = createFrame(W, H);
    drawFromEye(a, withIt, chaseOptions({}, cam), cam.eye, cam.figure ? [playerFigureOf(a, cam.figureShare)] : undefined);
    drawFromEye(b, withoutIt, chaseOptions({}, cam), cam.eye, cam.figure ? [playerFigureOf(b, cam.figureShare)] : undefined);
    assert.equal(sharedChange(withIt, withoutIt), 0, `d ${d}: a blocking entity the camera stopped short of is behind it`);
  }
});

test('walking away from an entity the camera can pass, it neither fills the frame nor vanishes in one step', () => {
  for (const options of [{}, { fixedHorizon: true }, { reducedMotion: true }]) {
    // The picture without the entity does not depend on its kind: drawn once for the four kinds.
    const empty: Frame[] = [];
    for (let d = 0.5; d <= 3.0; d += 0.01) empty.push(draw(behindEntity('sign', false, d).without, options));
    for (const kind of ['sign', 'person', 'item', 'creature']) {
      let peak = 0;
      let biggestStep = 0;
      let before = 0;
      let last = 0;
      let k = 0;
      for (let d = 0.5; d <= 3.0; d += 0.01) {
        const { with: a } = behindEntity(kind, false, d);
        const share = sharedChange(draw(a, options), empty[k++]!);
        peak = Math.max(peak, share);
        // A texel of the art is a block of the frame this close, so a step of a few percent is the sprite's own shape moving across it (the old cull took 32% in one step). Closer than 0.6 tiles a texel of the art is a block of the frame and the sprite's own shape moves in and out of it; the steps judged are the ones the board's own growth makes.
        if (d > 0.5 && CHASE.back - d >= 0.6) biggestStep = Math.max(biggestStep, Math.abs(share - before));
        before = share;
        last = share;
      }
      // Before: the signpost covered 51% of the frame at 1.6 tiles and 32% one step before it was culled at 2.2 tiles.
      assert.ok(peak < 0.2, `${kind} ${JSON.stringify(options)}: covers ${peak} of the frame`);
      assert.ok(biggestStep < 0.06, `${kind} ${JSON.stringify(options)}: changes ${biggestStep} of the frame in a hundredth of a tile`);
      assert.ok(last < 0.001, `${kind}: still ${last} of the frame at the far end`);
    }
  }
  // Its board thins as it nears the camera, to nothing at the nearest it is drawn: a pixel pattern, not a cut.
  const near = (depthFromCamera: number): number => {
    const { with: a, without: b } = behindEntity('sign', false, CHASE.back - depthFromCamera);
    return sharedChange(draw(a), draw(b));
  };
  assert.ok(near(0.12) < 0.005, 'at the nearest depth it is all but gone');
  assert.ok(near(0.5) < 0.1, 'and half a tile from the camera it covers little of the frame');
});

test('the player\'s figure grows into the picture between the hide and the show distance, never appearing in one step, and its feet are in the frame once it is whole', () => {
  const state = game();
  // The west wall is entered `back + margin` behind a player facing east at x = 1 + margin + back.
  const figureShare = (back: number, options: { fixedHorizon?: boolean; reducedMotion?: boolean }): { change: number; bottom: number; camera: ReturnType<typeof chaseCamera> } => {
    place(state, 1 + CHASE.margin + back, 18.5, 0);
    const camera = chaseCamera(state, options, H);
    const withIt = draw(state, options);
    const withoutIt = createFrame(W, H);
    drawFromEye({ ...state, entities: chaseEntities(state) }, withoutIt, { ...chaseOptions(options, camera), horizonShift: camera.shift }, camera.eye);
    // The lowest row the figure changed.
    let bottom = -1;
    for (let y = H - 1; y >= 0 && bottom < 0; y--) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (withIt.data[i] !== withoutIt.data[i] || withIt.data[i + 1] !== withoutIt.data[i + 1] || withIt.data[i + 2] !== withoutIt.data[i + 2]) { bottom = y; break; }
    }
    return { change: sharedChange(withIt, withoutIt), bottom, camera };
  };
  for (const options of [{}, { fixedHorizon: true }, { reducedMotion: true }]) {
    let before = 0;
    let biggest = 0;
    for (let back = CHASE.hideFigure - 0.05; back <= CHASE.back; back += 0.02) {
      const { change, bottom, camera } = figureShare(back, options);
      if (back <= CHASE.hideFigure) assert.equal(change, 0, `${JSON.stringify(options)} back ${back}: hidden`);
      if (back > CHASE.hideFigure + 0.05) biggest = Math.max(biggest, Math.abs(change - before));
      // Once the share is whole, the feet are inside the frame.
      if (camera.figureShare === 1) assert.ok(bottom >= 0 && bottom < H - 1, `${JSON.stringify(options)} back ${back}: the feet are at row ${bottom} of ${H}`);
      if (back > CHASE.hideFigure && back < CHASE.showFigure) assert.ok(camera.figureShare > 0 && camera.figureShare < 1);
      before = change;
    }
    // Before: 0.44 of the frame appeared between back 0.99 and 1.01, and 0.115 moved for 0.02 at back 1.2.
    assert.ok(biggest < 0.03, `${JSON.stringify(options)}: ${biggest} of the frame changes for 0.02 tile of walking`);
  }
  const first = figureShare(CHASE.hideFigure + 0.02, {});
  assert.ok(first.change > 0 && first.change < 0.03, `the figure starts as a sprinkle: ${first.change}`);
  place(state, OPEN.x, OPEN.y, OPEN.angle);
  assert.equal(chaseCamera(state, {}, H).figureShare, 1, 'at the full boom the figure is whole');
});

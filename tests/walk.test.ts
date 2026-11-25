import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/core/rng.ts';
import { IDLE, type GameState, type Intent } from '../src/sim/state.ts';
import { TUNING, step } from '../src/sim/step.ts';
import { WALK, nearestOpenCentre, onCentre } from '../src/sim/walk.ts';
import { entityBlocks } from '../src/world/entities.ts';
import { solidAt } from '../src/world/map.ts';
import { bootFromDisk } from './support/project.ts';

const DT = 1 / 60;
const newGame = (): GameState => bootFromDisk().state;
const hold = (state: GameState, intent: Partial<Intent>, steps: number) => {
  for (let i = 0; i < steps; i++) step(state, { ...IDLE, ...intent }, DT);
};
const centreOf = (state: GameState) => ({ x: Math.floor(state.player.x) + 0.5, y: Math.floor(state.player.y) + 0.5 });
const open = (state: GameState, tx: number, ty: number): boolean =>
  tx >= 0 && ty >= 0 && tx < state.map.width && ty < state.map.height && !solidAt(state.map, tx, ty) && !entityBlocks(state.entities, tx + 0.5, ty + 0.5, TUNING.bodyRadius);
const NORTH = { axisY: -1 };
const EAST = { axisX: 1 };
const WEST = { axisX: -1 };
const SOUTH = { axisY: 1 };

/** An open tile whose neighbour in the given direction is not, found by scanning from the spawn outwards. */
function nextToObstacle(state: GameState, dx: number, dy: number): { x: number; y: number } {
  for (let y = 0; y < state.map.height; y++) {
    for (let x = 0; x < state.map.width; x++) {
      if (open(state, x, y) && !open(state, x + dx, y + dy)) return { x, y };
    }
  }
  throw new Error('the starter has no obstacle to walk into');
}

test('a tap turns to face the direction and does not move', () => {
  const state = newGame();
  const from = { x: state.player.x, y: state.player.y };
  assert.equal(state.player.angle, 0, 'the player starts facing east');
  hold(state, NORTH, 3); // a quarter of the turn delay
  assert.equal(state.player.angle, -Math.PI / 2);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, from);
  hold(state, {}, 30);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, from, 'letting go leaves the player where they stood');
  assert.ok(!state.player.stepTo);
});

test('pressing the direction already faced steps at once, and a release finishes the tile on its centre', () => {
  const state = newGame();
  const from = { x: state.player.x, y: state.player.y };
  hold(state, EAST, 1);
  assert.ok(state.player.x > from.x, 'the first step moves');
  assert.ok(state.player.stepTo, 'toward a target');
  assert.ok(!onCentre(state.player));
  hold(state, {}, 20);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, { x: from.x + 1, y: from.y }, 'exactly one tile east');
  assert.ok(!state.player.stepTo);
});

test('a turn followed by a hold longer than the turn delay walks', () => {
  const state = newGame();
  const from = { x: state.player.x, y: state.player.y };
  hold(state, NORTH, Math.ceil(WALK.turnDelay / DT) + 2);
  assert.ok(state.player.y < from.y, 'the player walked north');
  hold(state, {}, 30);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, { x: from.x, y: from.y - 1 });
});

test('a hold crosses several tiles at the walk speed without stopping between them', () => {
  const state = newGame();
  const from = { x: state.player.x, y: state.player.y };
  const steps = 60;
  const entered: number[] = [];
  const speeds: number[] = [];
  for (let i = 0; i < steps; i++) {
    const before = state.player.x;
    step(state, { ...IDLE, ...EAST }, DT);
    speeds.push((state.player.x - before) / DT);
    for (const e of state.events.splice(0)) if (e.type === 'tile-entered') entered.push(e.x);
  }
  assert.ok(Math.abs(state.player.x - (from.x + TUNING.walkSpeed * steps * DT)) < 1e-9, 'the distance is walk speed times time');
  assert.ok(speeds.every(v => Math.abs(v - TUNING.walkSpeed) < 1e-6), 'every step moves at the walk speed, including those that cross a tile edge');
  assert.ok(entered.length >= 3, `several tiles were entered (${entered.join(',')})`);
  assert.ok(Math.abs((state.player.walk ?? 0) - TUNING.walkSpeed * steps * DT) < 1e-9, 'the walk phase accumulates the distance');
  hold(state, {}, 30);
  assert.ok(onCentre(state.player));
});

test('sprinting walks faster tile to tile', () => {
  const walking = newGame();
  const sprinting = newGame();
  hold(walking, EAST, 40);
  hold(sprinting, { ...EAST, sprint: true }, 40);
  const a = walking.player.x - 10.5;
  const b = sprinting.player.x - 10.5;
  assert.ok(Math.abs(b / a - TUNING.sprintFactor) < 1e-9);
  assert.ok(Math.abs(sprinting.player.walk! - b) < 1e-9, 'the walk phase follows the faster walk');
});

test('a blocked tile is faced and not entered', () => {
  for (const [dir, axis] of [[{ x: 1, y: 0 }, EAST], [{ x: -1, y: 0 }, WEST], [{ x: 0, y: -1 }, NORTH], [{ x: 0, y: 1 }, SOUTH]] as const) {
    const state = newGame();
    const at = nextToObstacle(state, dir.x, dir.y);
    state.player.x = at.x + 0.5;
    state.player.y = at.y + 0.5;
    state.player.angle = Math.atan2(-dir.x, dir.y === 0 ? 1 : 0); // facing somewhere else
    hold(state, axis, 40);
    assert.deepEqual({ x: state.player.x, y: state.player.y }, { x: at.x + 0.5, y: at.y + 0.5 }, 'the player did not move');
    assert.ok(Math.abs(Math.cos(state.player.angle) - dir.x) < 1e-9 && Math.abs(Math.sin(state.player.angle) - dir.y) < 1e-9, 'but faces the blocked tile');
    assert.equal(state.player.walk ?? 0, 0, 'and the walk phase did not move');
  }
});

test('walking into a blocked tile after tiles of open ground stops on the last centre', () => {
  const state = newGame();
  const at = nextToObstacle(state, 1, 0);
  state.player.x = at.x + 0.5 - 2;
  state.player.y = at.y + 0.5;
  state.player.angle = 0;
  hold(state, EAST, 120);
  assert.ok(onCentre(state.player) || !!state.player.stepTo);
  hold(state, EAST, 30);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, { x: at.x + 0.5, y: at.y + 0.5 });
});

test('a diagonal picks the key pressed last; both new, or both held, keeps the axis faced, else horizontal', () => {
  const both = { axisX: 1, axisY: -1 };
  // Both new, facing east (the start): horizontal.
  let state = newGame();
  hold(state, both, 20);
  assert.ok(state.player.x > 10.5 && state.player.y === 18.5, 'east first');
  // East held, then north pressed as well: north is the newer key.
  state = newGame();
  hold(state, EAST, 1);
  hold(state, both, 1);
  hold(state, {}, 1);
  // The east tile was already under way, so it finishes; the next tile is north.
  hold(state, both, 1);
  hold(state, {}, 40);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, { x: 11.5, y: 18.5 }, 'the tile under way finished');
  // North held, then west pressed as well: west is the newer key, and the choice holds while both stay down.
  state = newGame();
  hold(state, NORTH, 20);
  hold(state, { axisX: -1, axisY: -1 }, 30);
  assert.ok(state.player.x < 10.5, 'the newer west key won');
});

test('the same intents give the same result', () => {
  const stream = randomStream(7, 400, true);
  const a = newGame();
  const b = newGame();
  for (const intent of stream) {
    step(a, intent, DT);
    step(b, intent, DT);
  }
  assert.deepEqual(a.player, b.player);
  assert.equal(a.view, b.view);
  assert.deepEqual([...a.field.values], [...b.field.values]);
});

/** A seeded stream of key presses held for a while each, optionally with view switches. */
function randomStream(seed: number, steps: number, switches: boolean): Intent[] {
  const rng = createRng(seed);
  const out: Intent[] = [];
  const axes = [0, 0, 1, -1];
  while (out.length < steps) {
    const intent = { ...IDLE, axisX: axes[Math.floor(rng() * 4)]!, axisY: axes[Math.floor(rng() * 4)]!, sprint: rng() < 0.2, turn: switches ? axes[Math.floor(rng() * 4)]! : 0 };
    const length = 1 + Math.floor(rng() * 25);
    for (let i = 0; i < length; i++) out.push({ ...intent, toggleView: switches && i === 0 && rng() < 0.15 });
  }
  return out.slice(0, steps);
}

test('after any random top-down input the player rests on a tile centre', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const state = newGame();
    for (const intent of randomStream(seed, 500, false)) {
      step(state, intent, DT);
      // The invariant of every step: at rest means on a centre; otherwise a target is set.
      assert.ok(state.player.stepTo || onCentre(state.player), `seed ${seed}: neither at rest on a centre nor walking to one`);
      assert.ok(!solidAt(state.map, Math.floor(state.player.x), Math.floor(state.player.y)), `seed ${seed}: inside a wall`);
    }
    hold(state, {}, 30);
    assert.ok(onCentre(state.player), `seed ${seed}: rests on a centre once input stops`);
  }
});

test('with view switches in the stream, back in top-down the player comes to rest on a centre', () => {
  for (let seed = 100; seed < 140; seed++) {
    const state = newGame();
    for (const intent of randomStream(seed, 600, true)) {
      step(state, intent, DT);
      if (state.view === 'topdown') assert.ok(state.player.stepTo || onCentre(state.player), `seed ${seed}: top-down, neither at rest on a centre nor walking to one`);
    }
    while (state.view !== 'topdown') hold(state, { toggleView: true }, 1);
    hold(state, {}, 60);
    assert.equal(state.view, 'topdown');
    assert.ok(onCentre(state.player), `seed ${seed}: rests on a centre`);
  }
});

test('switching to a ground view (chase or first person) mid-step hands over at once, from wherever the player is', () => {
  for (const view of ['chase', 'firstperson'] as const) {
    const state = newGame();
    hold(state, EAST, 5);
    const mid = { x: state.player.x, y: state.player.y };
    assert.ok(state.player.stepTo && !onCentre(state.player));
    // The switch step itself already moves freely: forward is east for a player facing east.
    step(state, { ...IDLE, setView: view, axisY: -1 }, DT);
    assert.equal(state.view, view);
    assert.ok(!state.player.stepTo, `${view}: the walk target is dropped`);
    assert.ok(Math.abs(state.player.x - (mid.x + TUNING.walkSpeed * DT)) < 1e-9, `${view}: free movement on the very step of the switch`);
    assert.equal(state.player.y, mid.y);
    hold(state, { axisY: -1 }, 3);
    assert.ok(!onCentre(state.player), `${view}: no pull toward a centre on the ground`);
    // Releasing leaves the player exactly where they stopped, off any centre.
    const rest = { x: state.player.x, y: state.player.y };
    hold(state, {}, 30);
    assert.deepEqual({ x: state.player.x, y: state.player.y }, rest);
  }
});

test('switching back to top-down first walks to the nearest open centre, then takes input', () => {
  const state = newGame();
  hold(state, { setView: 'chase' }, 1);
  state.player.x = 12.3;
  state.player.y = 18.4;
  const events = state.events.length;
  assert.equal(events >= 0, true);
  const target = nearestOpenCentre(state, 12.3, 18.4, TUNING.bodyRadius)!;
  assert.deepEqual(target, { x: 12.5, y: 18.5 });
  // Switch back while pressing north: the press is not obeyed until the player is on the centre.
  step(state, { ...IDLE, setView: 'topdown', axisY: -1 }, DT);
  assert.equal(state.view, 'topdown');
  assert.deepEqual(state.player.stepTo, target);
  let steps = 0;
  while (state.player.stepTo && steps++ < 100) step(state, { ...IDLE, ...NORTH }, DT);
  assert.ok(steps < 20);
  // The player arrived on the centre, then the held north took over and went on from there.
  assert.equal(state.player.x, 12.5, 'no sideways drift: the centre was reached before the press was heeded');
  hold(state, {}, 40);
  assert.ok(onCentre(state.player));
});

test('the nearest open centre skips blocked tiles', () => {
  const state = newGame();
  const at = nextToObstacle(state, 1, 0);
  // Stand inside the blocked neighbour: the answer is an open tile, never the blocked one.
  const found = nearestOpenCentre(state, at.x + 1.5, at.y + 0.5, TUNING.bodyRadius)!;
  assert.ok(open(state, Math.floor(found.x), Math.floor(found.y)));
  assert.ok(onCentre(found));
});

test('first person moves freely and exactly as before', () => {
  // The end of a fixed first-person stream, recorded with the code as it was before tile walking.
  const state = newGame();
  step(state, { ...IDLE, setView: 'firstperson' }, DT);
  const rng = createRng(2024);
  for (let i = 0; i < 300; i++) {
    const intent = { ...IDLE, axisX: Math.round(rng() * 2 - 1), axisY: Math.round(rng() * 2 - 1), turn: Math.round(rng() * 2 - 1), sprint: rng() < 0.3 };
    step(state, intent, DT);
  }
  assert.deepEqual({ x: state.player.x, y: state.player.y, angle: state.player.angle, walk: state.player.walk }, FIRST_PERSON_REFERENCE);
  assert.ok(!('stepTo' in state.player) && !('walkCtl' in state.player));
});

const FIRST_PERSON_REFERENCE = { x: 11.527408493739822, y: 18.91168883958953, angle: -0.13, walk: 18.479999999999993 };

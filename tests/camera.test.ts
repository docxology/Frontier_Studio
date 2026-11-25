// T-03: the top-down camera. Whole-pixel origin, clamped at map edges, centred on a small map,
// smooth through a tile step, agreeing with the figures, and a whole-number window scale.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameraAxis, cameraOrigin, fitFrame } from '../src/render/camera.ts';
import { createFrame } from '../src/render/frame.ts';
import { TILE_PX, drawTopDown } from '../src/render/topdown.ts';
import { visibleTopDown } from '../src/render/visible.ts';
import { switchMap } from '../src/sim/maps.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { bootFromDisk } from './support/project.ts';

const W = 240;
const H = 160;
const DT = 1 / 60;
const newGame = (): GameState => bootFromDisk().state;
const put = (state: GameState, x: number, y: number): void => void Object.assign(state.player, { x, y });

test('the camera follows the player in the middle of a map, on a whole frame pixel', () => {
  const state = newGame();
  put(state, 30.5, 18.5);
  const { left, top } = cameraOrigin(state, W, H, TILE_PX);
  assert.equal(left, 30.5 - W / 2 / TILE_PX);
  assert.equal(top, 18.5 - H / 2 / TILE_PX);
  put(state, 30.53, 18.51);
  const c = cameraOrigin(state, W, H, TILE_PX);
  assert.equal(c.left * TILE_PX, Math.round(c.left * TILE_PX));
  assert.equal(c.top * TILE_PX, Math.round(c.top * TILE_PX));
});

test('at every spot of a large map the view stays inside the map', () => {
  const state = newGame();
  const { width, height } = state.map;
  assert.ok(width * TILE_PX > W && height * TILE_PX > H, 'the meadow is larger than the view');
  for (let y = 0.5; y < height; y += 0.37) {
    for (let x = 0.5; x < width; x += 0.41) {
      put(state, x, y);
      const { left, top } = cameraOrigin(state, W, H, TILE_PX);
      assert.ok(left >= 0 && left + W / TILE_PX <= width, `x ${x}: left ${left}`);
      assert.ok(top >= 0 && top + H / TILE_PX <= height, `y ${y}: top ${top}`);
    }
  }
  put(state, 0.5, 0.5);
  assert.deepEqual(cameraOrigin(state, W, H, TILE_PX), { left: 0, top: 0 });
  put(state, width - 0.5, height - 0.5);
  assert.deepEqual(cameraOrigin(state, W, H, TILE_PX), { left: width - W / TILE_PX, top: height - H / TILE_PX });
});

test('a map smaller than the view is centred on that axis', () => {
  assert.equal(cameraAxis(2.5, 240, 10, 16), -40, 'a 160 px map in 240 px is centred, ignoring the player');
  assert.equal(cameraAxis(7.5, 240, 10, 16), -40);
  assert.equal(cameraAxis(5, 240, 15, 16), 0, 'a map exactly the view size sits flush');
  // The hut (16 tiles) in a frame 20 tiles wide: centred on x, clamped on y (16 tall in 10).
  const state = newGame();
  switchMap(state, 'hut', 8, 8);
  const c = cameraOrigin(state, 320, 160, TILE_PX);
  assert.equal(c.left, -2);
  assert.equal(c.top, 3.5);
});

test('on a small map the figures and the markers stay where the world is', () => {
  const state = newGame();
  switchMap(state, 'hut', 8, 8);
  const frame = createFrame(320, 256);
  drawTopDown(state, frame); // must not throw, and draws the player's dot at its own place
  const { left, top } = cameraOrigin(state, 320, 256, TILE_PX);
  assert.equal(left, -2);
  const cx = Math.floor((state.player.x - left) * TILE_PX);
  const cy = Math.floor((state.player.y - top) * TILE_PX);
  const at = (x: number, y: number) => frame.data[(y * frame.width + x) * 4]!;
  assert.ok(at(cx, cy) > 200, 'the player dot (paper) is drawn on the player tile');
  const seen = visibleTopDown(state, 320, 256);
  assert.ok(seen.tiles.length > 0);
});

test('walking a tile moves the camera smoothly, by at most a pixel more than the walk', () => {
  const state = newGame();
  put(state, 30.5, 18.5);
  state.player.angle = 0;
  let last = cameraOrigin(state, W, H, TILE_PX).left * TILE_PX;
  let moved = 0;
  for (let i = 0; i < 90; i++) {
    step(state, { ...IDLE, axisX: 1 }, DT);
    const now = cameraOrigin(state, W, H, TILE_PX).left * TILE_PX;
    const d = now - last;
    assert.ok(d >= 0, 'never moves backwards');
    assert.ok(d <= Math.ceil(3 * TILE_PX * DT * 4) + 1, `no jump: ${d}`);
    if (d > 0) moved++;
    last = now;
  }
  assert.ok(moved > 20, 'it moves on most steps while walking');
  // The player's offset in the frame is steady: the sprite never jitters against the world.
  const offset = (state.player.x - cameraOrigin(state, W, H, TILE_PX).left) * TILE_PX;
  assert.ok(Math.abs(offset - W / 2) <= 0.5 + 1e-9, 'the player stays within half a pixel of the middle');
});

test('the camera is view state: it leaves the player and the simulation alone', () => {
  const state = newGame();
  const before = JSON.stringify({ p: state.player, t: state.time });
  cameraOrigin(state, W, H, TILE_PX);
  drawTopDown(state, createFrame(W, H));
  assert.equal(JSON.stringify({ p: state.player, t: state.time }), before);
});

test('a frame is scaled by whole numbers and letterboxed', () => {
  for (const [aw, ah] of [[1920, 1080], [1000, 700], [961, 641], [241, 161], [300, 900], [2560, 1440]] as const) {
    const f = fitFrame(240, 160, aw, ah);
    assert.ok(Number.isInteger(f.scale) && f.scale >= 1);
    assert.equal(f.width, 240 * f.scale);
    assert.equal(f.height, 160 * f.scale);
    assert.ok(f.width <= aw && f.height <= ah, `${aw}x${ah} fits`);
    assert.ok(f.width + 240 > aw || f.height + 160 > ah, `${aw}x${ah}: one more step would not fit`);
    assert.ok(f.offsetX >= 0 && f.offsetY >= 0);
    assert.ok(Math.abs(aw - f.width - 2 * f.offsetX) <= 1 && Math.abs(ah - f.height - 2 * f.offsetY) <= 1, 'centred');
  }
  assert.equal(fitFrame(240, 160, 100, 100).scale, 1, 'a tiny window still draws at 1');
  assert.equal(fitFrame(240, 160, 1920, 1080).scale, 6);
});

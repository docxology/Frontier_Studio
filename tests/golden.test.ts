// Stored frames catch what property tests cannot: a wall in the wrong place, a changed texture, a moved reveal curve.
// Re-record on purpose with `node tools/golden.mjs --record`.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHASE, chaseCamera, drawChase } from '../src/render/chase.ts';
import { createFrame } from '../src/render/frame.ts';
import { visibleChase } from '../src/render/visible.ts';
import { bootFromDisk } from './support/project.ts';
import { EXTRA_CHASE, FIXTURE_SCENES, GOLDEN_DIR, LEVELS, PLACES, VIEWS, decodePng, digest, readDigests, sceneCount, scenes } from './golden/scenes.ts';

const stored = readDigests();

for (const scene of scenes()) {
  test(`golden frame ${scene.name}`, () => {
    const want = stored[scene.name];
    assert.ok(want, `${scene.name}: no stored digest; record with: node tools/golden.mjs --record`);
    const got = digest(scene.render());
    assert.equal(got, want, `${scene.name}: the frame changed. If intended, re-record with: node tools/golden.mjs --record`);
    const png = decodePng(readFileSync(new URL(`${scene.name}.png`, GOLDEN_DIR)));
    assert.equal(digest(png), want, `${scene.name}.png does not match its digest; re-record`);
  });
}

test('golden frames: every stored digest belongs to a scene', () => {
  const names = new Set(scenes().map(s => s.name));
  assert.deepEqual(Object.keys(stored).filter(n => !names.has(n)), []);
  // The count follows from what the scenes are made of, not from a number typed here: every view at every level from every place, the chase view's extras, and each fixed-world scene in every view.
  assert.equal(names.size, VIEWS.length * LEVELS.length * PLACES.length + EXTRA_CHASE.length + FIXTURE_SCENES.length * VIEWS.length);
  assert.equal(names.size, sceneCount());
  assert.equal(names.size, scenes().length, 'no two scenes share a name');
  assert.equal(Object.keys(stored).length, names.size, 'every scene has a stored digest');
});

test('the thirty frames recorded before the chase view was added are still scenes, in the views they were', () => {
  const before = scenes().filter(s => /^(topdown|firstperson)-e\d{3}-(west|middle|east)$/.test(s.name));
  assert.equal(before.length, 2 * LEVELS.length * PLACES.length);
  assert.equal(before.length, 30);
});

// The chase frames cannot be looked at by a test, so they are read back from the stored PNGs and measured: where the
// player's figure, the sky and the ground are. The figure is found by its ink outline (nearly black at every stage, as
// the reveal leaves a dark colour dark); the sky is the blue-dominant top of the frame in a coloured world.
function read(name: string) {
  return decodePng(readFileSync(new URL(`${name}.png`, GOLDEN_DIR)));
}

const px = (f: { width: number; data: Uint8ClampedArray | Uint8Array }, x: number, y: number): [number, number, number] => {
  const i = (y * f.width + x) * 4;
  return [f.data[i]!, f.data[i + 1]!, f.data[i + 2]!];
};
const blueRow = (f: { width: number; data: Uint8ClampedArray | Uint8Array }, y: number): number => {
  let n = 0;
  for (let x = 0; x < f.width; x++) {
    const [r, g, b] = px(f, x, y);
    if (b > r + 15 && b >= g) n++;
  }
  return n / f.width;
};
/** The share of a row's pixels within a few levels of the row's middle pixel: near 1 for plain sky, low for textured ground. */
const uniformRow = (f: { width: number; data: Uint8ClampedArray | Uint8Array }, y: number): number => {
  const mid = px(f, f.width >> 1, y);
  let n = 0;
  for (let x = 0; x < f.width; x++) if (px(f, x, y).every((v, c) => Math.abs(v - mid[c]!) <= 14)) n++;
  return n / f.width;
};
const meanOf = (f: { width: number; data: Uint8ClampedArray | Uint8Array }, y: number): [number, number, number] => {
  const sum = [0, 0, 0];
  for (let x = 0; x < f.width; x++) px(f, x, y).forEach((v, c) => (sum[c]! += v));
  return [sum[0]! / f.width, sum[1]! / f.width, sum[2]! / f.width];
};
const darkIn = (f: { width: number; data: Uint8ClampedArray | Uint8Array }, x0: number, x1: number, y0: number, y1: number): number => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (Math.max(...px(f, x, y)) < 45) n++;
  return n;
};

test('the stored chase frames have the figure in the lower middle, sky above and ground below', () => {
  for (const place of ['west', 'middle', 'east']) {
    for (const level of ['e050', 'e070', 'e100']) {
      const name = `chase-${level}-${place}`;
      const f = read(name);
      assert.equal(f.width, 160);
      assert.equal(f.height, 100);
      // The figure's outline: plenty of near-black pixels in the lower middle, where a one-tile board 2.2 tiles away stands, and almost none in the top quarter.
      assert.ok(darkIn(f, 52, 108, 30, 90) >= 30, `${name}: the figure's outline is in the lower middle`);
      assert.ok(darkIn(f, 0, 160, 0, 22) <= 4, `${name}: nothing dark in the sky`);
      // Sky above the horizon (raised to row 42), ground at the bottom.
      // At a stage that has opened the wheel the sky is blue; in every stage it is plain (it follows the player's tile) and the ground is not.
      if (level === 'e100') assert.ok(blueRow(f, 3) > 0.9 && blueRow(f, 12) > 0.9 && blueRow(f, 97) < 0.15, `${name}: blue sky above, no blue on the ground`);
      assert.ok(uniformRow(f, 3) > 0.9 && uniformRow(f, 12) > 0.9, `${name}: the top rows are plain sky`);
      // The sky brightens toward the horizon, and the ground at the bottom is another colour altogether.
      const top = meanOf(f, 3);
      const near = meanOf(f, 30);
      const bottom = meanOf(f, 97);
      assert.ok(near[0] + near[1] + near[2] > top[0] + top[1] + top[2] + 30, `${name}: the sky is lighter toward the horizon`);
      assert.ok(Math.abs(bottom[0] - top[0]) + Math.abs(bottom[1] - top[1]) + Math.abs(bottom[2] - top[2]) >= 40, `${name}: the ground at the bottom is not the colour of the sky at the top`);
      // The same place seen from first person has more sky than the chase frame (the horizon is higher here), and the two frames differ most where the figure stands.
      const fp = read(`firstperson-${level}-${place}`);
      let skyRows = 0;
      let fpSkyRows = 0;
      for (let y = 0; y < 100; y++) {
        if (uniformRow(f, y) > 0.7) skyRows++;
        if (uniformRow(fp, y) > 0.7) fpSkyRows++;
      }
      assert.ok(skyRows <= fpSkyRows, `${name}: ${skyRows} rows of sky against first person's ${fpSkyRows}`);
    }
  }
  // Unexplored, the same frame is gray from top to bottom, the figure included.
  for (const place of ['west', 'middle', 'east']) {
    const f = read(`chase-e000-${place}`);
    for (let y = 0; y < 100; y++) for (let x = 0; x < 160; x++) {
      const [r, g, b] = px(f, x, y);
      assert.ok(r === g && g === b, `chase-e000-${place} has colour at ${x},${y}`);
    }
  }
});

test('the chase extras show what they are named for', () => {
  const pulled = read('chase-pulled-e100');
  const open = read('chase-e100-middle');
  // Pulled in to 1.7 tiles the figure is larger than at the full 2.2: more dark outline pixels in the same box.
  assert.ok(darkIn(pulled, 40, 120, 25, 100) > darkIn(open, 40, 120, 25, 100), 'the pulled-in boom draws a larger figure');
  // The fixed horizon: with the boom in to 0.7 tile the camera is at the player's shoulder, and held at full height and tilt it differs from the same place with the setting off, which fades them toward first person's.
  const place = EXTRA_CHASE.find(e => e.name === 'chase-fixed-e100')!;
  const state = bootFromDisk().state;
  state.field.values.fill(place.level);
  state.time = 12.5;
  Object.assign(state.player, { x: place.x, y: place.y, angle: place.angle });
  assert.ok(chaseCamera(state, {}, 100).back < CHASE.hideFigure, 'the boom is in so far that the figure is not drawn');
  const plain = createFrame(160, 100);
  drawChase(state, plain);
  assert.notDeepEqual(Array.from(plain.data), Array.from(read('chase-fixed-e100').data), 'the held horizon changes the picture');
  let heldRows = 0;
  let plainRows = 0;
  const fixed = read('chase-fixed-e100');
  for (let y = 0; y < 100; y++) {
    if (uniformRow(fixed, y) > 0.7) heldRows++;
    if (uniformRow(plain, y) > 0.7) plainRows++;
  }
  assert.ok(heldRows < plainRows, `the held tilt raises the horizon, so the sky takes fewer rows (${heldRows} against ${plainRows} with the tilt faded)`);
});

test('the keeper scene has the keeper in the picture, to the side of the player\'s figure', () => {
  const place = EXTRA_CHASE.find(e => e.name === 'chase-keeper-e070')!;
  const state = bootFromDisk().state;
  state.field.values.fill(place.level);
  Object.assign(state.player, { x: place.x, y: place.y, angle: place.angle });
  const seen = visibleChase(state, 160, 100);
  assert.ok(seen.entities.some(e => e.id === 'keeper'), 'the keeper is in the sight set and on the list');
  const box = seen.boardBoxes.get('keeper')!;
  const figure = seen.figure!;
  assert.ok(box.x1 < figure.x0 || box.x0 > figure.x1, `the keeper's board (${box.x0} to ${box.x1}) is clear of the figure's (${figure.x0} to ${figure.x1})`);
  assert.ok((seen.boardColumns.get('keeper')?.length ?? 0) >= 4, 'and shows over several columns');
  // The stored frame has a board's worth of colour there that the same scene without the keeper lacks.
  const fresh = createFrame(160, 100);
  drawChase(state, fresh);
  const without = createFrame(160, 100);
  drawChase({ ...state, entities: [] }, without);
  assert.notDeepEqual(Array.from(fresh.data), Array.from(without.data));
  assert.deepEqual(Array.from(fresh.data), Array.from(read('chase-keeper-e070').data));
});

// The world map is drawn here without a browser and held to the reveal's promises.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hueDelta, rgbToHsl } from '../src/core/color.ts';
import { type Frame, createFrame } from '../src/render/frame.ts';
import { drawWorldMap, drawWorldMapScreen, layoutMap } from '../src/render/worldmap.ts';
import type { GameState } from '../src/sim/state.ts';
import { regionAt } from '../src/world/map.ts';
import { bootFromDisk } from './support/project.ts';

const newGame = (): GameState => bootFromDisk().state;
const pixel = (f: Frame, x: number, y: number) => [...f.data.slice((y * f.width + x) * 4, (y * f.width + x) * 4 + 3)];
const chromaOf = (f: Frame, i: number) => Math.max(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!) - Math.min(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!);

test('an unexplored map draws entirely gray, markers included', () => {
  const state = newGame();
  state.litBeacons.add(5 * state.map.width + 7);
  const frame = createFrame(state.map.width * 2, state.map.height * 2);
  drawWorldMap(frame, state);
  for (let i = 0; i < frame.data.length; i += 4) {
    assert.equal(frame.data[i + 3], 255, 'every pixel is drawn');
    assert.ok(chromaOf(frame, i) <= 1, `pixel ${i / 4} has colour`);
  }
});

test('a region known to the Mono stage shows only its signature hue, and the rest stays gray', () => {
  const state = newGame();
  const home = regionAt(state.map, Math.floor(state.player.x), Math.floor(state.player.y));
  const { map, field } = state;
  for (let i = 0; i < map.width * map.height; i++) if (map.regionTable[map.regions[i]!] === home) field.values[i] = 0.58;
  const frame = createFrame(map.width * 2, map.height * 2);
  drawWorldMap(frame, state);
  let coloured = 0;
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const i = (ty * 2 * frame.width + tx * 2) * 4;
      const inHome = regionAt(map, tx, ty) === home;
      if (!inHome) assert.ok(chromaOf(frame, i) <= 1, `tile ${tx},${ty} outside the region has colour`);
      else if (chromaOf(frame, i) > 24) {
        coloured++;
        const h = rgbToHsl([frame.data[i]! / 255, frame.data[i + 1]! / 255, frame.data[i + 2]! / 255])[0];
        assert.ok(Math.abs(hueDelta(h, home.hue)) <= 6, `tile ${tx},${ty} has hue ${h}, not ${home.hue}`);
      }
    }
  }
  assert.ok(coloured > 100, 'the region shows colour');
});

test('the player and lit beacons are marked at the right pixels', () => {
  const state = newGame();
  const { map } = state;
  const area = { x: 0, y: 0, width: map.width * 2 + 10, height: map.height * 2 + 6 };
  const frame = createFrame(area.width, area.height);
  const layout = layoutMap(state, area);
  assert.equal(layout.scale, 2);
  Object.assign(state.player, { x: 10.5, y: 12.5 });
  state.litBeacons.add(30 * map.width + 40);
  drawWorldMap(frame, state);
  const px = layout.left + 20;
  const py = layout.top + 24;
  assert.deepEqual(pixel(frame, px, py), [255, 255, 255], 'the player is a paper pixel');
  assert.deepEqual(pixel(frame, px + 2, py), [20, 20, 20], 'ringed in ink');
  assert.deepEqual(pixel(frame, layout.left + 80, layout.top + 60), [255, 255, 255], 'the beacon has a paper spot');
  assert.deepEqual(pixel(frame, layout.left + 81, layout.top + 61), [20, 20, 20], 'and ink beside it');
  assert.deepEqual(pixel(frame, 0, 0), pixel(frame, 1, 1), 'the margin is plain backdrop');
});

test('a frame too small for two pixels a tile gets one, centred', () => {
  const state = newGame();
  const { map } = state;
  const frame = createFrame(map.width + 4, map.height + 2);
  assert.deepEqual(layoutMap(state, { x: 0, y: 0, width: frame.width, height: frame.height }), { scale: 1, left: 2, top: 1 });
  drawWorldMap(frame, state);
});

test('it updates as the game is played', () => {
  const state = newGame();
  const frame = createFrame(state.map.width * 2, state.map.height * 2);
  drawWorldMap(frame, state);
  const before = Uint8ClampedArray.from(frame.data);
  state.field.values.fill(1);
  drawWorldMap(frame, state);
  assert.notDeepEqual(frame.data, before);
});

test('drawing does not change the game', () => {
  const state = newGame();
  state.field.values.fill(0.5);
  state.litBeacons.add(3);
  const snap = () => JSON.stringify([state.player, state.view, state.time, [...state.field.values], [...state.litBeacons], state.events]);
  const before = snap();
  drawWorldMap(createFrame(120, 120), state);
  drawWorldMapScreen(createFrame(240, 160), state);
  assert.equal(snap(), before);
});

test('the whole-screen version fills the frame and carries a legend of the five stages', () => {
  const state = newGame();
  const frame = createFrame(240, 160);
  drawWorldMapScreen(frame, state);
  for (let i = 3; i < frame.data.length; i += 4) assert.equal(frame.data[i], 255);
  // The legend's last swatch is the metallic stage: it must carry colour even on an unexplored map.
  let coloured = 0;
  for (let i = 0; i < frame.data.length; i += 4) if (chromaOf(frame, i) > 24) coloured++;
  assert.ok(coloured > 0, 'the legend swatches show the stages');
  drawWorldMapScreen(createFrame(320, 200), state);
});

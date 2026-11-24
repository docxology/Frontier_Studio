// Both views are drawn here without a browser and held to the same promises.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hueDelta, rgbToHsl } from '../src/core/color.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { type Frame, type View, createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { SIGHT_CAP } from '../src/reveal/reveal.ts';
import { bootProject } from '../src/runtime/boot.ts';
import type { GameState } from '../src/sim/state.ts';
import { regionAt } from '../src/world/map.ts';

const VIEWS: [string, View, Frame][] = [
  ['top-down', drawTopDown, createFrame(240, 160)],
  ['first-person', drawFirstPerson, createFrame(160, 100)],
];
const newGame = (): GameState => bootProject(JSON.parse(readFileSync(new URL('../projects/starter/project.json', import.meta.url), 'utf8'))).state;

/** Per-pixel chroma in bytes, and the hue of every clearly coloured pixel. */
function measure(frame: Frame): { maxChroma: number; hues: number[]; opaque: boolean } {
  let maxChroma = 0;
  let opaque = true;
  const hues: number[] = [];
  for (let i = 0; i < frame.data.length; i += 4) {
    const r = frame.data[i]!;
    const g = frame.data[i + 1]!;
    const b = frame.data[i + 2]!;
    const c = Math.max(r, g, b) - Math.min(r, g, b);
    maxChroma = Math.max(maxChroma, c);
    if (c > 24) hues.push(rgbToHsl([r / 255, g / 255, b / 255])[0]);
    if (frame.data[i + 3] !== 255) opaque = false;
  }
  return { maxChroma, hues, opaque };
}

for (const [name, draw, frame] of VIEWS) {
  test(`${name}: an unexplored world is drawn without any colour`, () => {
    const state = newGame();
    draw(state, frame);
    const m = measure(frame);
    assert.ok(m.opaque, 'every pixel is drawn');
    assert.ok(m.maxChroma <= 1, `found chroma ${m.maxChroma}`);
  });

  test(`${name}: a world known by sight alone shows only its region's colour`, () => {
    const state = newGame();
    state.field.values.fill(SIGHT_CAP);
    // Look west from the spawn, away from the neighbouring region.
    state.player.angle = Math.PI;
    draw(state, frame);
    const hue = regionAt(state.map, Math.floor(state.player.x), Math.floor(state.player.y)).hue;
    const m = measure(frame);
    assert.ok(m.hues.length > 500, 'the frame has colour');
    const off = m.hues.filter(h => Math.abs(hueDelta(h, hue)) > 6).length;
    assert.ok(off / m.hues.length < 0.02, `${off} of ${m.hues.length} coloured pixels are off the signature hue`);
  });

  test(`${name}: a fully known world shows many colours`, () => {
    const state = newGame();
    state.field.values.fill(1);
    draw(state, frame);
    const hues = measure(frame).hues;
    const wedges = new Set(hues.map(h => Math.floor(h / 30)));
    assert.ok(wedges.size >= 3, `only ${wedges.size} hue families`);
  });

  test(`${name}: drawing does not change the game`, () => {
    const state = newGame();
    state.field.values.fill(0.5);
    const before = JSON.stringify([state.player, state.view, state.time, Array.from(state.field.values.slice(0, 200))]);
    draw(state, frame);
    assert.equal(JSON.stringify([state.player, state.view, state.time, Array.from(state.field.values.slice(0, 200))]), before);
  });
}

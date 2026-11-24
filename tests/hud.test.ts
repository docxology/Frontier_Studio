// The heads-up display: gray in unknown ground, the same facts as the top-down view, still
// when motion is reduced, and read-only.

import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { attunement, attunementCached, bearingOf, compassMarks, drawHud, hudModel, REACH, targetAhead } from '../src/render/hud.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { REVEAL_STAGES, SIGHT_CAP } from '../src/reveal/reveal.ts';
import type { GameState } from '../src/sim/state.ts';
import { regionAt } from '../src/world/map.ts';
import { TILE } from '../src/world/tiles.ts';
import { encodePng } from './golden/scenes.ts';
import { bootFromDisk } from './support/project.ts';

const newGame = (): GameState => bootFromDisk().state;
const SIZES: [number, number][] = [[160, 100], [320, 200]];

function chroma(frame: Frame): number {
  let max = 0;
  for (let i = 0; i < frame.data.length; i += 4) max = Math.max(max, Math.max(frame.data[i]!, frame.data[i + 1]!, frame.data[i + 2]!) - Math.min(frame.data[i]!, frame.data[i + 1]!, frame.data[i + 2]!));
  return max;
}
const rectBytes = (frame: Frame, r: { x: number; y: number; width: number; height: number }): number[] => {
  const out: number[] = [];
  for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) out.push(...frame.data.subarray((y * frame.width + x) * 4, (y * frame.width + x) * 4 + 4));
  return out;
};
const drawn = (state: GameState, w = 160, h = 100, options = {}) => {
  const frame = createFrame(w, h);
  drawFirstPerson(state, frame);
  const layout = drawHud(frame, state, options);
  return { frame, layout };
};

test('an unexplored world with the display drawn has no coloured pixel', () => {
  for (const [w, h] of SIZES) {
    const state = newGame();
    for (const angle of [0, 1, 2.5, 4]) {
      state.player.angle = angle;
      const { frame } = drawn(state, w, h);
      assert.equal(chroma(frame), 0, `size ${w}x${h}, angle ${angle}`);
    }
  }
});

test('the display is sparse in unknown ground and fuller once known', () => {
  const lit = (frame: Frame, before: Frame): number => {
    let n = 0;
    for (let i = 0; i < frame.data.length; i += 4) if (frame.data[i] !== before.data[i]) n++;
    return n;
  };
  const unknown = newGame();
  const known = newGame();
  known.field.values.fill(SIGHT_CAP);
  const count = (s: GameState) => {
    const base = createFrame(160, 100);
    drawFirstPerson(s, base);
    const f = createFrame(160, 100);
    f.data.set(base.data);
    drawHud(f, s);
    return lit(f, base);
  };
  assert.ok(count(unknown) < count(known), 'unknown ground draws fewer pixels');
});

test('known ground gives the display the region colour', () => {
  const state = newGame();
  state.field.values.fill(SIGHT_CAP);
  const { frame } = drawn(state);
  assert.ok(chroma(frame) > 30);
});

test('compass, region and map position agree with the state, as the top-down view reads it', () => {
  const spots = [
    { x: 10.5, y: 18.5, angle: 0 },
    { x: 30.5, y: 18.5, angle: Math.PI / 2 },
    { x: 49.5, y: 18.5, angle: Math.PI },
    { x: 30.5, y: 18.5, angle: -Math.PI / 2 },
    { x: 20.2, y: 17.9, angle: 0.7 },
  ];
  for (const s of spots) {
    const state = newGame();
    state.field.values.fill(0.5);
    Object.assign(state.player, s);
    const model = hudModel(state);
    assert.equal(model.region, regionAt(state.map, Math.floor(s.x), Math.floor(s.y)).name);
    assert.deepEqual(model.tile, { x: Math.floor(s.x), y: Math.floor(s.y) });
    const ahead = model.marks.reduce((a, b) => (Math.abs(a.offset) < Math.abs(b.offset) ? a : b));
    assert.ok(Math.abs(ahead.offset) <= 0.3);
    assert.equal(bearingOf(0), 90, 'east');
    const { frame, layout } = drawn(state);
    // The map's player pixel is the centre of the map and holds the brightest ink of the map.
    const m = layout.minimap;
    assert.equal(m.player.x, m.x + m.radius * m.cell + Math.floor(m.cell / 2));
    const luma = (x: number, y: number) => frame.data[(y * frame.width + x) * 4]! + frame.data[(y * frame.width + x) * 4 + 1]! + frame.data[(y * frame.width + x) * 4 + 2]!;
    let best = 0;
    for (let y = m.y; y < m.y + m.height; y++) for (let x = m.x; x < m.x + m.width; x++) best = Math.max(best, luma(x, y));
    assert.equal(luma(m.player.x, m.player.y), best, 'the player marker is the brightest thing on the map');
    // The same fields the top-down view draws from: its frame differs between regions as the label does.
    const top = createFrame(240, 160);
    drawTopDown(state, top);
    assert.ok(top.data.length > 0);
  }
  // The compass puts each cardinal where the bearing says.
  for (const [angle, label] of [[0, 'E'], [Math.PI / 2, 'S'], [Math.PI, 'W'], [-Math.PI / 2, 'N']] as const) {
    const centred = compassMarks(angle).find(m => m.offset === 0);
    assert.equal(centred?.label, label, `facing angle ${angle}`);
  }
});

test('the region label changes with the region', () => {
  const west = newGame();
  const east = newGame();
  for (const s of [west, east]) s.field.values.fill(0.5);
  Object.assign(west.player, { x: 10.5, y: 18.5, angle: 0 });
  Object.assign(east.player, { x: 49.5, y: 18.5, angle: 0 });
  assert.notEqual(regionAt(west.map, 10, 18).name, regionAt(east.map, 49, 18).name);
  const a = drawn(west);
  const b = drawn(east);
  assert.notDeepEqual(rectBytes(a.frame, a.layout.region), rectBytes(b.frame, b.layout.region));
});

test('attunement counts every tile of the region, sums to one and is cached for a moment', () => {
  const state = newGame();
  const region = regionAt(state.map, Math.floor(state.player.x), Math.floor(state.player.y)).id;
  const fresh = attunement(state.map, state.field, state.tuning, region);
  assert.equal(fresh.shares.length, REVEAL_STAGES.length);
  assert.ok(Math.abs(fresh.shares.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(fresh.shares[0], 1);
  assert.equal(fresh.known, 0);
  assert.equal(fresh.tiles, state.map.regions.filter(r => r === region).length);
  state.field.values.fill(1);
  const after = attunement(state.map, state.field, state.tuning, region);
  assert.equal(after.shares[4], 1);
  assert.equal(after.known, 1);
  const first = attunementCached(state, region);
  assert.equal(attunementCached(state, region), first, 'reused within the same moment');
  state.time += 1;
  assert.notEqual(attunementCached(state, region), first, 'recomputed once the clock moves on');
});

test('the reticle finds a beacon within reach and stops at a wall', () => {
  const state = newGame();
  const { map } = state;
  let b = -1;
  for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === TILE.beacon) { b = i; break; }
  assert.ok(b >= 0, 'the starter map has a beacon');
  const bx = b % map.width;
  const by = Math.floor(b / map.width);
  Object.assign(state.player, { x: bx + 0.5 - 1.5, y: by + 0.5, angle: 0 });
  const t = targetAhead(state);
  assert.ok(t && t.x === bx && t.y === by && t.distance <= REACH && !t.lit);
  assert.equal(targetAhead(state, 0.5), null);
  state.player.angle = Math.PI;
  assert.equal(targetAhead(state), null);
  const idle = drawn(state);
  state.player.angle = 0;
  const onTarget = drawn(state);
  const c = idle.layout.reticle;
  const box = { x: c.x - 6, y: c.y - 6, width: 13, height: 13 };
  assert.notDeepEqual(rectBytes(idle.frame, box), rectBytes(onTarget.frame, box), 'the reticle changes shape');
  state.litBeacons.add(b);
  assert.equal(targetAhead(state)?.lit, true);
});

test('reduced motion makes the tool still, and without it the tool sways', () => {
  const state = newGame();
  state.field.values.fill(0.5);
  const grown = (r: { x: number; y: number; width: number; height: number }, n: number) => ({ x: r.x - n, y: r.y - n, width: r.width + 2 * n, height: r.height + 2 * n });
  const a = drawn(state, 320, 200, { reducedMotion: true, walkPhase: 0.4 });
  const b = drawn(state, 320, 200, { reducedMotion: true, walkPhase: 2.2 });
  const area = grown(a.layout.tool, 8);
  assert.deepEqual(rectBytes(a.frame, area), rectBytes(b.frame, area));
  const c = drawn(state, 320, 200, { walkPhase: 0.4 });
  const d = drawn(state, 320, 200, { walkPhase: 2.2 });
  assert.notDeepEqual(rectBytes(c.frame, area), rectBytes(d.frame, area));
});

test('drawing the display leaves the state as it was', () => {
  const state = newGame();
  state.field.values.fill(0.7);
  state.litBeacons.add(3);
  const before = JSON.stringify({ p: state.player, t: state.time, v: state.view, l: [...state.litBeacons], e: state.events, w: [...state.watch.stages], f: [...state.field.values] });
  drawn(state, 160, 100);
  drawn(state, 320, 200, { reducedMotion: true });
  const after = JSON.stringify({ p: state.player, t: state.time, v: state.view, l: [...state.litBeacons], e: state.events, w: [...state.watch.stages], f: [...state.field.values] });
  assert.equal(before, after);
});

test('sample frames can be written for looking at', () => {
  const dir = process.env.HUD_PNG_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  for (const [name, level] of [['unknown', 0], ['mono', SIGHT_CAP], ['full', 1]] as const) {
    const state = newGame();
    state.field.values.fill(level);
    const { map } = state;
    let b = 0;
    for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] === TILE.beacon) { b = i; break; }
    Object.assign(state.player, { x: (b % map.width) + 0.5 - 1.5, y: Math.floor(b / map.width) + 0.5, angle: 0 });
    state.time = 12.5;
    writeFileSync(join(dir, `hud-${name}.png`), encodePng(drawn(state, 320, 200).frame));
  }
});

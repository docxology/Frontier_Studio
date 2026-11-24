// The moment a place changes stage: pulses are earned by crossings (coalesced, rate-limited), drawn
// as a ring that touches only its own pixels, never colour unexplored ground, and never touch the game.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMomentsOverlay, drawMoments } from '../src/render/moments.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { drawTopDown, TILE_PX } from '../src/render/topdown.ts';
import { advanceMoments, activePulses, createMoments, noteCrossing, noteStrong, PULSE_SECONDS, settleMoments, STRONG_RADIUS, WALK_RADIUS, ringRadius } from '../src/reveal/moments.ts';
import { SIGHT_CAP } from '../src/reveal/reveal.ts';
import { createEventBus } from '../src/sim/events.ts';
import { step } from '../src/sim/step.ts';
import type { GameState, Intent } from '../src/sim/state.ts';
import { kindAt } from '../src/world/map.ts';
import { bootFromDisk } from './support/project.ts';

const hue = () => 200;
const newGame = (): GameState => bootFromDisk().state;
const copy = (f: Frame): Frame => ({ ...f, data: new Uint8ClampedArray(f.data) });
const maxChroma = (f: Frame): number => {
  let m = 0;
  for (let i = 0; i < f.data.length; i += 4) m = Math.max(m, Math.max(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!) - Math.min(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!));
  return m;
};
const changed = (a: Frame, b: Frame): Set<number> => {
  const out = new Set<number>();
  for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) out.add(i / 4);
  return out;
};

test('crossings in one settling make one pulse, at the centroid of the highest stage', () => {
  const m = createMoments();
  noteCrossing(m, { x: 10, y: 10, stage: 'sketch' });
  noteCrossing(m, { x: 12, y: 10, stage: 'mono' });
  noteCrossing(m, { x: 14, y: 12, stage: 'mono' });
  const p = settleMoments(m, hue);
  assert.ok(p);
  assert.equal(p.stage, 'mono');
  assert.equal(p.x, 13.5);
  assert.equal(p.y, 11.5);
  assert.equal(p.cue, 'stage-mono');
  assert.equal(p.radius, WALK_RADIUS);
  assert.equal(activePulses(m).length, 1);
  assert.equal(settleMoments(m, hue), null, 'nothing pending, nothing earned');
});

test('walking earns at most one pulse a second, over a simulated walk', () => {
  const m = createMoments();
  const starts: number[] = [];
  // 20 seconds, a crossing every 0.1 s, settled every frame (1/30 s).
  for (let frame = 0; frame < 600; frame++) {
    advanceMoments(m, 1 / 30);
    if (frame % 3 === 0) noteCrossing(m, { x: frame / 3, y: 5, stage: 'sketch' });
    const p = settleMoments(m, hue);
    if (p) starts.push(p.start);
  }
  assert.ok(starts.length >= 15, `a long walk still shows pulses (${starts.length})`);
  assert.ok(starts.length <= 20, `no more than one a second (${starts.length})`);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i]! - starts[i - 1]! >= 1 - 1e-9);
});

test('a lit beacon pulses at once, larger, and its bloom is absorbed into that one pulse', () => {
  const m = createMoments();
  advanceMoments(m, 5);
  const strong = noteStrong(m, { x: 20.5, y: 8.5, hue: 120, kind: 'beacon' });
  assert.equal(strong.radius, STRONG_RADIUS);
  assert.equal(strong.cue, 'beacon-lit');
  assert.ok(strong.radius > WALK_RADIUS);
  assert.equal(activePulses(m).length, 1);
  // The bloom raises many tiles through stages over the next second or two.
  for (let f = 0; f < 60; f++) {
    advanceMoments(m, 1 / 30);
    noteCrossing(m, { x: 15 + (f % 10), y: 8, stage: f < 30 ? 'mono' : 'spectrum' });
    assert.equal(settleMoments(m, hue), null);
  }
  assert.equal(m.pulses.length <= 1, true);
  // A second beacon still gets its own, immediately, even inside the walking interval.
  noteStrong(m, { x: 30.5, y: 8.5, hue: 10, kind: 'task' });
  assert.equal(m.pulses.filter(p => p.start >= 6.9).length, 1);
});

test('pulses end after about a second and a quarter, and the ring grows outward', () => {
  const m = createMoments();
  const p = noteStrong(m, { x: 5, y: 5, hue: 0, kind: 'beacon' });
  let last = -1;
  for (let t = 0; t <= PULSE_SECONDS; t += 0.1) {
    const r = ringRadius(p, p.start + t);
    assert.ok(r >= last);
    last = r;
  }
  advanceMoments(m, PULSE_SECONDS + 0.01);
  assert.equal(activePulses(m).length, 0);
});

test('a real walk and a real beacon in the starter: crossings coalesce, one pulse spreads with the bloom', () => {
  const state = newGame();
  const bus = createEventBus();
  const overlay = createMomentsOverlay();
  overlay.attach(bus, () => state);
  const frame = createFrame(96, 64);
  const seen = new Map<number, { start: number; kind: string }>();
  let stages = 0;
  bus.on('stage-reached', () => stages++);
  const run = (seconds: number, intent: Partial<Intent>): void => {
    for (let s = 0; s < seconds * 60; s++) {
      step(state, { axisX: 0, axisY: 0, turn: 0, toggleView: false, look: 0, sprint: false, interact: false, confirm: false, ...intent } as Intent, 1 / 60);
      if (s % 4 === 3) {
        overlay.advance(1 / 15);
        drawTopDown(state, frame);
        overlay.draw(state, frame);
        for (const p of overlay.active()) seen.set(p.id, { start: p.start, kind: p.kind });
        bus.drain(state.events);
      }
    }
  };
  run(8, { axisY: 1 });
  assert.ok(stages > 0, 'walking crossed stages');
  const walks = [...seen.values()].filter(p => p.kind === 'walk').map(p => p.start).sort((a, b) => a - b);
  for (let i = 1; i < walks.length; i++) assert.ok(walks[i]! - walks[i - 1]! >= 1 - 1e-9);
  assert.ok(walks.length <= 9);

  // Stand on a beacon tile.
  let spot: { x: number; y: number } | null = null;
  for (let y = 0; y < state.map.height && !spot; y++) for (let x = 0; x < state.map.width; x++) if (kindAt(state.map, x, y).key === 'beacon') { spot = { x, y }; break; }
  assert.ok(spot, 'the starter has a beacon');
  state.player.x = spot.x + 0.5;
  state.player.y = spot.y + 0.5;
  seen.clear();
  overlay.draw(state, frame); // settle what the walk left pending
  const t0 = overlay.moments.now + 1e-6;
  run(4, {});
  const kinds = [...seen.values()].filter(p => p.start >= t0).map(p => p.kind);
  assert.equal(kinds.filter(k => k !== 'walk').length, 1, 'one pulse for the beacon, though its task completes in the same step');
  assert.equal(kinds.filter(k => k === 'walk').length, 0, 'the bloom adds no walking pulses');
});

test('an overlay with no pulse changes no pixel, in either view and either motion setting', () => {
  const state = newGame();
  const overlay = createMomentsOverlay();
  for (const view of ['topdown', 'firstperson'] as const) {
    state.view = view;
    const frame = createFrame(160, 100);
    (view === 'topdown' ? drawTopDown : drawFirstPerson)(state, frame);
    const before = copy(frame);
    for (const reducedMotion of [false, true]) overlay.draw(state, frame, { reducedMotion });
    drawMoments(state, frame, overlay.moments, {});
    assert.deepEqual(frame.data, before.data);
  }
});

test('top-down: a pulse changes only pixels within its ring, and the ring moves outward', () => {
  const state = newGame();
  state.field.values.fill(0.5);
  const frame = createFrame(240, 160);
  drawTopDown(state, frame);
  const base = copy(frame);
  const m = createMoments();
  const origin = { x: state.player.x + 2, y: state.player.y };
  const p = noteStrong(m, { x: origin.x, y: origin.y, hue: 90, kind: 'beacon' });
  advanceMoments(m, 0.5);
  drawMoments(state, frame, m, {});
  const diff = changed(base, frame);
  assert.ok(diff.size > 50);
  const r = ringRadius(p, m.now);
  const left = state.player.x - frame.width / (2 * TILE_PX);
  const top = state.player.y - frame.height / (2 * TILE_PX);
  const radii: number[] = [];
  for (const i of diff) {
    const d = Math.hypot(left + ((i % frame.width) + 0.5) / TILE_PX - origin.x, top + (Math.floor(i / frame.width) + 0.5) / TILE_PX - origin.y);
    assert.ok(Math.abs(d - r) <= 1.0, `pixel at ${d.toFixed(2)} tiles is within the band of the ring at ${r.toFixed(2)}`);
    radii.push(d);
  }
  const mean1 = radii.reduce((a, b) => a + b, 0) / radii.length;
  const later = copy(base);
  advanceMoments(m, 0.4);
  drawMoments(state, later, m, {});
  let sum = 0;
  let n = 0;
  for (const i of changed(base, later)) {
    sum += Math.hypot(left + ((i % frame.width) + 0.5) / TILE_PX - origin.x, top + (Math.floor(i / frame.width) + 0.5) / TILE_PX - origin.y);
    n++;
  }
  assert.ok(sum / n > mean1, 'the ring has spread');
});

test('unexplored ground stays exactly gray while a pulse of any stage passes, in both views and motion settings', () => {
  const state = newGame();
  state.field.values.fill(0);
  for (const view of ['topdown', 'firstperson'] as const) {
    state.view = view;
    for (const reducedMotion of [false, true]) {
      for (const stage of ['sketch', 'mono', 'metallic'] as const) {
        const frame = createFrame(240, 160);
        (view === 'topdown' ? drawTopDown : drawFirstPerson)(state, frame);
        const before = copy(frame);
        assert.equal(maxChroma(frame), 0, 'the base frame is gray');
        const m = createMoments();
        noteStrong(m, { x: state.player.x + Math.cos(state.player.angle) * 2, y: state.player.y + Math.sin(state.player.angle) * 2, hue: 150, kind: 'beacon', stage });
        advanceMoments(m, 0.4);
        drawMoments(state, frame, m, { reducedMotion });
        assert.equal(maxChroma(frame), 0, `${view} ${stage} reducedMotion=${reducedMotion} stays gray`);
        assert.ok(changed(before, frame).size > 0, 'but it did brighten something');
      }
    }
  }
});

test('on explored ground a Mono-or-later pulse carries the region hue', () => {
  const state = newGame();
  state.field.values.fill(SIGHT_CAP);
  const frame = createFrame(240, 160);
  drawTopDown(state, frame);
  const before = copy(frame);
  const m = createMoments();
  noteStrong(m, { x: state.player.x + 1.5, y: state.player.y, hue: 10, kind: 'beacon', stage: 'spectrum' });
  advanceMoments(m, 0.3);
  drawMoments(state, frame, m, {});
  assert.ok(changed(before, frame).size > 0);
  assert.ok(maxChroma(frame) > 0);
});

test('reduced motion: the same pixels change at two times, only brighter and only within the area', () => {
  const state = newGame();
  state.field.values.fill(0.5);
  for (const view of ['topdown', 'firstperson'] as const) {
    state.view = view;
    const base = createFrame(240, 160);
    (view === 'topdown' ? drawTopDown : drawFirstPerson)(state, base);
    const origin = { x: state.player.x + Math.cos(state.player.angle) * 2, y: state.player.y + Math.sin(state.player.angle) * 2 };
    const m = createMoments();
    noteStrong(m, { ...origin, hue: 40, kind: 'beacon' });
    const at = (t: number): Frame => {
      const f = copy(base);
      m.now = t;
      drawMoments(state, f, m, { reducedMotion: true });
      return f;
    };
    const a = at(0.3);
    const b = at(0.6);
    // Same area at both times: no ring has moved.
    const da = changed(base, a);
    const db = changed(base, b);
    assert.ok(da.size > 0);
    // Top-down changes only inside the disc around the origin, at either time (first person also lifts the whole frame a little).
    if (view === 'topdown') {
      const left = state.player.x - base.width / (2 * TILE_PX);
      const top = state.player.y - base.height / (2 * TILE_PX);
      for (const i of [...da, ...db]) assert.ok(Math.hypot(left + ((i % base.width) + 0.5) / TILE_PX - origin.x, top + (Math.floor(i / base.width) + 0.5) / TILE_PX - origin.y) <= STRONG_RADIUS + 0.1);
    }
    // Two moments of equal amount (a third and two thirds through the pulse) give the very same frame: nothing moved.
    const x = at(PULSE_SECONDS / 3).data;
    const y = at((2 * PULSE_SECONDS) / 3).data;
    for (let i = 0; i < x.length; i++) assert.ok(Math.abs(x[i]! - y[i]!) <= 1, 'equal amount, same pixels (to a rounding step)');
    // And only brightness: no channel gets darker.
    for (const f of [a, b]) for (let i = 0; i < f.data.length; i++) if (i % 4 !== 3) assert.ok(f.data[i]! >= base.data[i]!);
  }
});

test('drawing does not change the game state', () => {
  const state = newGame();
  state.field.values.fill(0.5);
  const before = JSON.stringify({ player: state.player, time: state.time, lit: [...state.litBeacons], events: state.events, field: Array.from(state.field.values) });
  const fieldBefore = new Float32Array(state.field.values);
  for (const view of ['topdown', 'firstperson'] as const) {
    state.view = view;
    const frame = createFrame(240, 160);
    const overlay = createMomentsOverlay();
    noteStrong(overlay.moments, { x: state.player.x + 1, y: state.player.y, hue: 1, kind: 'beacon' });
    noteCrossing(overlay.moments, { x: 3, y: 3, stage: 'mono' });
    overlay.advance(0.4);
    overlay.draw(state, frame, {});
    overlay.draw(state, frame, { reducedMotion: true });
  }
  state.view = 'topdown';
  assert.equal(JSON.stringify({ player: state.player, time: state.time, lit: [...state.litBeacons], events: state.events, field: Array.from(state.field.values) }), before);
  assert.deepEqual(state.field.values, fieldBefore);
});

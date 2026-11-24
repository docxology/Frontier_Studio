// The switch between views (P-05): the move is presentation only, deterministic, and never invents a pixel.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import {
  REDUCED_SECONDS, TRANSITION_SECONDS, VIEW_SIZE, type Transition, advanceTransition, blendOf, createTransitionController, drawTransition,
  facingRotation, resample, retarget,
} from '../src/render/transition.ts';
import { SIGHT_CAP } from '../src/reveal/reveal.ts';
import { digest } from '../src/sim/replay.ts';
import { IDLE, type GameState, type Intent, type ViewMode } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { bootFromDisk } from './support/project.ts';

const sizeOf = (mode: ViewMode): Frame => createFrame(VIEW_SIZE[mode].width, VIEW_SIZE[mode].height);
const game = (): GameState => bootFromDisk().state;
const move = (from: ViewMode, to: ViewMode, t: number, reduced = false): Transition => ({ from, to, t, reduced });
const plain = (state: GameState, mode: ViewMode): Frame => {
  const f = sizeOf(mode);
  (mode === 'topdown' ? drawTopDown : drawFirstPerson)(state, f);
  return f;
};
const same = (a: Frame, b: Frame): boolean => a.width === b.width && a.height === b.height && a.data.every((v, i) => v === b.data[i]);
/** A known, coloured world, so a mismatch shows. */
const lively = (): GameState => {
  const state = game();
  state.field.values.fill(SIGHT_CAP + 0.5);
  state.player.angle = 0.7;
  return state;
};
const meanAbsDiff = (a: Frame, b: Frame): number => {
  assert.equal(a.width, b.width);
  let sum = 0;
  for (let i = 0; i < a.data.length; i++) if (i % 4 !== 3) sum += Math.abs(a.data[i]! - b.data[i]!);
  return sum / ((a.data.length / 4) * 3);
};

test('t = 0 is the source view resampled and t = 1 is the destination exactly', () => {
  const state = lively();
  for (const [from, to] of [['topdown', 'firstperson'], ['firstperson', 'topdown']] as const) {
    const out = sizeOf(to);
    drawTransition(state, out, move(from, to, 0));
    const want = sizeOf(to);
    resample(plain(state, from), want);
    assert.ok(same(out, want), `${from} to ${to} at t=0`);
    const end = sizeOf(to);
    drawTransition(state, end, move(from, to, 1));
    assert.ok(same(end, plain(state, to)), `${from} to ${to} at t=1 is the destination view`);
  }
});

test('t runs monotonically and the move completes in the stated time', () => {
  for (const [reduced, seconds] of [[false, TRANSITION_SECONDS], [true, REDUCED_SECONDS]] as const) {
    const bus = createTransitionController();
    bus.observe([{ type: 'view-changed', view: 'firstperson' }], reduced);
    assert.deepEqual({ ...bus.active() }, { from: 'topdown', to: 'firstperson', t: 0, reduced });
    const dt = 1 / 60;
    let last = 0;
    let frames = 0;
    while (bus.active()) {
      const t = bus.active()!.t;
      assert.ok(t >= last, 'monotonic');
      last = t;
      bus.advance(dt);
      frames++;
      assert.ok(frames < 1000);
    }
    assert.equal(frames, Math.round(seconds * 60), `${seconds} s at 60 steps a second`);
  }
  // Uneven frame times finish in the same total.
  const c = createTransitionController();
  c.observe([{ type: 'view-changed', view: 'firstperson' }], false);
  for (const dt of [0.1, 0.25, 0.1, 0.1, 0.04]) c.advance(dt);
  assert.ok(c.active(), 'at 0.59 s it is still moving');
  c.advance(0.02);
  assert.equal(c.active(), null);
});

test('an event is acted on once, and observing never changes the event list', () => {
  const c = createTransitionController();
  const events = [{ type: 'view-changed', view: 'firstperson' } as const];
  c.observe(events, false);
  c.observe(events, false);
  assert.equal(events.length, 1);
  assert.equal(c.active()?.to, 'firstperson');
  assert.equal(c.active()?.t, 0);
});

test('switching mid-walk loses no steps: the digest is the same with and without the presentation', () => {
  const walk = (withTransition: boolean): string => {
    const state = game();
    const c = createTransitionController();
    const out = sizeOf('firstperson');
    const top = sizeOf('topdown');
    for (let i = 0; i < 150; i++) {
      const intent: Intent = { ...IDLE, axisX: i < 60 ? 1 : 0, axisY: i < 60 ? 0 : -1, turn: i % 40 < 8 ? 1 : 0, toggleView: i === 30 || i === 70 || i === 80 };
      step(state, intent, 1 / 60);
      if (withTransition) {
        c.observe(state.events, false);
        c.advance(1 / 60);
        const tr = c.active();
        if (tr && i % 5 === 0) drawTransition(state, tr.to === 'firstperson' ? out : top, tr, {});
      }
      state.events.length = 0;
    }
    return digest(state);
  };
  assert.equal(walk(true), walk(false));
});

test('a second switch reverses from the current blend without a jump', () => {
  const state = lively();
  const c = createTransitionController();
  c.observe([{ type: 'view-changed', view: 'firstperson' }], false);
  for (let i = 0; i < 14; i++) c.advance(1 / 60);
  const before = c.active()!;
  const beforeFrame = sizeOf(before.to);
  drawTransition(state, beforeFrame, before);
  c.observe([{ type: 'view-changed', view: 'topdown' }], false);
  const after = c.active()!;
  assert.equal(after.from, 'firstperson');
  assert.equal(after.to, 'topdown');
  assert.ok(Math.abs(blendOf(after) - blendOf(before)) < 1e-12, 'the blend position is unchanged');
  // Same output size: the two pictures are the same picture.
  const sameSize = sizeOf(before.to);
  drawTransition(state, sameSize, after);
  assert.ok(meanAbsDiff(beforeFrame, sameSize) < 0.01, `differ by ${meanAbsDiff(beforeFrame, sameSize)}`);
  // Different output size (each is the destination view's frame): resampled to a common size, they differ by little.
  const afterFrame = sizeOf(after.to);
  drawTransition(state, afterFrame, after);
  const a = createFrame(320, 200);
  const b = createFrame(320, 200);
  resample(beforeFrame, a);
  resample(afterFrame, b);
  const diff = meanAbsDiff(a, b);
  assert.ok(diff < 12, `mean difference ${diff.toFixed(2)} of 255 per channel`);
  // The jump the other way is not small: a hard cut would differ far more.
  assert.ok(meanAbsDiff(a, resample(plain(state, 'topdown'), createFrame(320, 200))) > diff, 'a cut would be a bigger jump');
});

test('a switch back at the very start returns at once and one at the very end is a fresh move', () => {
  assert.equal(retarget(move('topdown', 'firstperson', 0, false), 'topdown', false), null);
  const turned = retarget(move('topdown', 'firstperson', 0.75, false), 'topdown', false)!;
  assert.equal(turned.t, 0.25);
  assert.equal(retarget(null, 'topdown', true)?.from, 'firstperson');
  assert.equal(advanceTransition(move('topdown', 'firstperson', 0.9, false), 1), null);
});

test('reduced motion is a pure cross-fade of the two views', () => {
  const state = lively();
  const td = plain(state, 'topdown');
  const fp = plain(state, 'firstperson');
  const out = sizeOf('firstperson');
  const tdBig = sizeOf('firstperson');
  resample(td, tdBig);
  for (const t of [0.25, 0.5, 0.8]) {
    drawTransition(state, out, move('topdown', 'firstperson', t, true));
    for (let i = 0; i < out.data.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const want = Math.round(tdBig.data[i + c]! + (fp.data[i + c]! - tdBig.data[i + c]!) * t);
        assert.ok(Math.abs(out.data[i + c]! - want) <= 1, `pixel ${i / 4} at t=${t}`);
      }
      assert.equal(out.data[i + 3], 255);
    }
  }
});

test('the move turns the picture so the facing points up the screen', () => {
  for (const angle of [0, 0.7, Math.PI / 2, 3, -2.5, -Math.PI / 2, 6.1]) {
    const phi = facingRotation(angle);
    assert.ok(phi > -Math.PI - 1e-9 && phi <= Math.PI + 1e-9);
    const x = Math.cos(angle) * Math.cos(phi) - Math.sin(angle) * Math.sin(phi);
    const y = Math.cos(angle) * Math.sin(phi) + Math.sin(angle) * Math.cos(phi);
    assert.ok(Math.abs(x) < 1e-9 && Math.abs(y + 1) < 1e-9, `facing ${angle} ends at (${x.toFixed(3)}, ${y.toFixed(3)})`);
  }
});

test('an unexplored world shows no colour at any point of either move', () => {
  const state = game();
  for (const reduced of [false, true]) {
    for (const [from, to] of [['topdown', 'firstperson'], ['firstperson', 'topdown']] as const) {
      const out = sizeOf(to);
      for (let n = 0; n <= 20; n++) {
        drawTransition(state, out, move(from, to, n / 20, reduced));
        let chroma = 0;
        for (let i = 0; i < out.data.length; i += 4) {
          assert.equal(out.data[i + 3], 255, 'every pixel is drawn');
          chroma = Math.max(chroma, Math.max(out.data[i]!, out.data[i + 1]!, out.data[i + 2]!) - Math.min(out.data[i]!, out.data[i + 1]!, out.data[i + 2]!));
        }
        assert.ok(chroma <= 1, `${from} to ${to} reduced=${reduced} t=${n / 20}: chroma ${chroma}`);
      }
    }
  }
});

test('the move draws, moves and stays inside the frame in a coloured world', () => {
  const state = lively();
  const out = sizeOf('firstperson');
  const seen = new Set<string>();
  for (let n = 1; n < 20; n++) {
    drawTransition(state, out, move('topdown', 'firstperson', n / 20));
    seen.add(out.data.reduce((h, v, i) => (h * 31 + v + i) % 1000003, 7).toString());
  }
  assert.ok(seen.size > 15, 'the picture changes from step to step');
});

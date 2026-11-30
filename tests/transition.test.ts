// The switch between views (P-05): the move is presentation only, deterministic, and never invents a pixel.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawChase } from '../src/render/chase.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import {
  REDUCED_SECONDS, TRANSITION_SECONDS, type Transition, advanceTransition, blendOf, createTransitionController, drawTransition,
  facingRotation, resample, retarget,
} from '../src/render/transition.ts';
import { SIGHT_CAP } from '../src/reveal/reveal.ts';
import { digest } from '../src/sim/replay.ts';
import { IDLE, VIEW_ORDER, type GameState, type Intent, type ViewMode } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { viewInfo } from '../src/sim/view.ts';
import { bootFromDisk } from './support/project.ts';

const sizeOf = (mode: ViewMode): Frame => createFrame(viewInfo(mode).size.width, viewInfo(mode).size.height);
const game = (): GameState => bootFromDisk().state;
const move = (from: ViewMode, to: ViewMode, t: number, reduced = false): Transition => ({ from, to, t, reduced });
const plain = (state: GameState, mode: ViewMode): Frame => {
  const f = sizeOf(mode);
  (mode === 'topdown' ? drawTopDown : mode === 'chase' ? drawChase : drawFirstPerson)(state, f);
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

// ---- Any pair of the three views, in either direction ----

const PAIRS: readonly (readonly [ViewMode, ViewMode])[] = VIEW_ORDER.flatMap(a => VIEW_ORDER.filter(b => b !== a).map(b => [a, b] as const));

test('every pair of views has a move: t = 0 is the source resampled, t = 1 the destination exactly, in either direction', () => {
  assert.equal(PAIRS.length, 6);
  const state = lively();
  for (const [from, to] of PAIRS) {
    for (const reduced of [false, true]) {
      const out = sizeOf(to);
      drawTransition(state, out, move(from, to, 0, reduced));
      const want = sizeOf(to);
      resample(plain(state, from), want);
      assert.ok(same(out, want), `${from} to ${to} at t=0 (reduced ${reduced})`);
      const end = sizeOf(to);
      drawTransition(state, end, move(from, to, 1, reduced));
      assert.ok(same(end, plain(state, to)), `${from} to ${to} at t=1 (reduced ${reduced}) is the destination view`);
    }
  }
});

test('the blend runs from the farther view to the nearer: far to near is 0 to 1, and the reverse is its mirror', () => {
  for (const [from, to] of PAIRS) {
    const toward = VIEW_ORDER.indexOf(to) > VIEW_ORDER.indexOf(from);
    assert.equal(blendOf(move(from, to, 0)), toward ? 0 : 1, `${from} to ${to}`);
    assert.equal(blendOf(move(from, to, 1)), toward ? 1 : 0);
    let last = toward ? 0 : 1;
    for (let n = 1; n <= 10; n++) {
      const b = blendOf(move(from, to, n / 10));
      assert.ok(toward ? b >= last : b <= last, `${from} to ${to} is monotonic`);
      last = b;
    }
    assert.ok(Math.abs(blendOf(move(from, to, 0.5)) - 0.5) < 1e-12, 'half way is the middle');
    // The two directions meet: the same blend position is the same picture.
    assert.ok(Math.abs(blendOf(move(from, to, 0.3)) - blendOf(move(to, from, 0.7))) < 1e-12);
  }
});

test('an unexplored world shows no colour at any point of any move, with and without reduced motion', () => {
  const state = game();
  for (const reduced of [false, true]) {
    for (const [from, to] of PAIRS) {
      const out = sizeOf(to);
      for (let n = 0; n <= 10; n++) {
        drawTransition(state, out, move(from, to, n / 10, reduced));
        let most = 0;
        for (let i = 0; i < out.data.length; i += 4) {
          assert.equal(out.data[i + 3], 255);
          most = Math.max(most, Math.max(out.data[i]!, out.data[i + 1]!, out.data[i + 2]!) - Math.min(out.data[i]!, out.data[i + 1]!, out.data[i + 2]!));
        }
        assert.ok(most <= 1, `${from} to ${to} reduced=${reduced} t=${n / 10}: chroma ${most}`);
      }
    }
  }
});

test('the move between the chase and first-person pictures zooms in about the horizon and fades, and moves between the ends', () => {
  const state = lively();
  const chase = plain(state, 'chase');
  const fp = plain(state, 'firstperson');
  const out = sizeOf('firstperson');
  const quarter = sizeOf('firstperson');
  drawTransition(state, quarter, move('chase', 'firstperson', 0.5));
  assert.ok(!same(quarter, chase) && !same(quarter, fp));
  // It lies between the two pictures: nearer the chase frame early, nearer the first-person frame late.
  drawTransition(state, out, move('chase', 'firstperson', 0.1));
  const early = out.data.slice();
  drawTransition(state, out, move('chase', 'firstperson', 0.9));
  const late = out.data.slice();
  const distance = (a: ArrayLike<number>, b: Frame): number => {
    let sum = 0;
    for (let i = 0; i < b.data.length; i++) if (i % 4 !== 3) sum += Math.abs(a[i]! - b.data[i]!);
    return sum / b.data.length;
  };
  assert.ok(distance(early, chase) < distance(early, fp), 'early is nearer the chase picture');
  assert.ok(distance(late, fp) < distance(late, chase), 'late is nearer the first-person picture');
  // Deterministic.
  const again = sizeOf('firstperson');
  drawTransition(state, again, move('chase', 'firstperson', 0.9));
  assert.deepEqual(Array.from(again.data), Array.from(late));
});

test('the move from above to the chase view turns, tilts and lands on the chase picture, whose horizon is where the tilt ends', () => {
  const state = lively();
  const chase = plain(state, 'chase');
  const mid = sizeOf('chase');
  drawTransition(state, mid, move('topdown', 'chase', 0.8));
  assert.ok(!same(mid, chase));
  const near = sizeOf('chase');
  drawTransition(state, near, move('topdown', 'chase', 0.999));
  assert.ok(meanAbsDiff(near, chase) < 6, `just before the end it is close to the chase picture (${meanAbsDiff(near, chase).toFixed(2)})`);
  // Its sky rows are the chase frame's own.
  const top = sizeOf('chase');
  drawTransition(state, top, move('topdown', 'chase', 0.9));
  for (let x = 0; x < 320; x += 20) for (let y = 0; y < 8; y++) assert.deepEqual(Array.from(top.data.slice((y * 320 + x) * 4, (y * 320 + x) * 4 + 3)), Array.from(chase.data.slice((y * 320 + x) * 4, (y * 320 + x) * 4 + 3)));
});

test('the controller moves between the pair the event names, and a move toward a third view starts from where the last one was heading', () => {
  const c = createTransitionController();
  c.observe([{ type: 'view-changed', view: 'firstperson', from: 'chase' }], false);
  assert.deepEqual({ ...c.active() }, { from: 'chase', to: 'firstperson', t: 0, reduced: false });
  const d = createTransitionController();
  d.observe([{ type: 'view-changed', view: 'chase', from: 'topdown' }], true);
  assert.deepEqual({ ...d.active() }, { from: 'topdown', to: 'chase', t: 0, reduced: true });
  // An event with no `from`, as made before there were three views, means the pair there were then.
  const e = createTransitionController();
  e.observe([{ type: 'view-changed', view: 'topdown' }], false);
  assert.equal(e.active()?.from, 'firstperson');
  // Turning back from a move reverses it from where it stands.
  const back = retarget(move('topdown', 'chase', 0.25, false), 'topdown', false)!;
  assert.deepEqual({ ...back }, { from: 'chase', to: 'topdown', t: 0.75, reduced: false });
  assert.ok(Math.abs(blendOf(back) - blendOf(move('topdown', 'chase', 0.25))) < 1e-12);
  // A move toward the third view starts a new move from the view the old one was heading for.
  const third = retarget(move('topdown', 'chase', 0.25, false), 'firstperson', false, 'chase')!;
  assert.deepEqual({ ...third }, { from: 'chase', to: 'firstperson', t: 0, reduced: false });
  // The same view again leaves a move alone.
  const going = move('chase', 'firstperson', 0.4, false);
  assert.equal(retarget(going, 'firstperson', false), going);
  // The move takes its time whatever the pair.
  for (const [from, to] of PAIRS) {
    let tr: Transition | null = { from, to, t: 0, reduced: false };
    let frames = 0;
    while (tr) {
      tr = advanceTransition(tr, 1 / 60);
      frames++;
    }
    assert.equal(frames, Math.round(TRANSITION_SECONDS * 60), `${from} to ${to}`);
  }
});

test('switching through all three views mid-walk loses no steps: the digest is the same with and without the presentation', () => {
  const walk = (withTransition: boolean): string => {
    const state = game();
    const c = createTransitionController();
    const out = sizeOf('firstperson');
    for (let i = 0; i < 150; i++) {
      const intent: Intent = { ...IDLE, axisX: i < 60 ? 1 : 0, axisY: i < 60 ? 0 : -1, turn: i % 40 < 8 ? 1 : 0, toggleView: i === 30 || i === 70 || i === 80 || i === 90 };
      step(state, intent, 1 / 60);
      if (withTransition) {
        c.observe(state.events, false);
        c.advance(1 / 60);
        const tr = c.active();
        if (tr && i % 5 === 0) drawTransition(state, out, tr, {});
      }
      state.events.length = 0;
    }
    return digest(state);
  };
  assert.equal(walk(true), walk(false));
});

// X-07: a view is one entry in a registry. A fourth view registered from a test file joins the cycle, the number keys,
// the recorder and the transition without a change to any shipped file, and the shipped three are unchanged.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { padViewChoice } from '../src/input/gamepad.ts';
import { viewKeys } from '../src/input/keyboard.ts';
import { touchViewChoices } from '../src/input/touch.ts';
import { drawingOf, createViewSet } from '../src/render/views.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawTransition } from '../src/render/transition.ts';
import { checkRecording, digest, newGame as makeGame, record, replay as playBack, viewBit, viewCode } from '../src/sim/replay.ts';
import { IDLE, VIEW_ORDER, nextView, viewNamed, walksOnGround, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { defineView, legacyMate, tileView, viewInfo, viewOfCode } from '../src/sim/view.ts';
import { SIGHT_CAP } from '../src/reveal/reveal.ts';
import { viewLabel } from '../src/ui/strings.ts';
import type { Project } from '../src/content/project.ts';
import { readProject } from './support/project.ts';
import { SIDE, addSide, removeSide } from './support/side-view.ts';

const DT = 1 / 60;
const project = (): Project => readProject().stored as Project;
const newGame = (): GameState => makeGame(project(), readProject().maps);

const SHIPPED = ['topdown', 'chase', 'firstperson'];

test('the words of the shipped views are written in the registry and in tests, not in the player or the playtest', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const words = /['"`](topdown|chase|firstperson)['"`]/;
  for (const file of ['src/player/main.ts', 'src/studio/playtest/index.ts', 'src/studio/playtest/panel.ts', 'src/studio/playtest/overlays.ts', 'src/render/transition.ts', 'src/render/moments.ts', 'src/render/comfort.ts', 'src/sim/replay.ts', 'src/sim/step.ts', 'src/input/keyboard.ts', 'src/input/gamepad.ts', 'src/input/touch.ts']) {
    const code = readFileSync(root + file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    assert.doesNotMatch(code, words, `${file} names a view; ask the registry (src/sim/view.ts) instead`);
  }
  const registry = readFileSync(root + 'src/sim/view.ts', 'utf8');
  for (const name of SHIPPED) assert.match(registry, new RegExp(name));
});

test('the shipped three keep their order, keys, codes and digest numbers', () => {
  assert.deepEqual([...VIEW_ORDER], SHIPPED);
  assert.deepEqual(VIEW_ORDER.map(viewCode), [1, 2, 3]);
  assert.deepEqual(VIEW_ORDER.map(viewBit), [0, 2, 1]);
  assert.deepEqual(VIEW_ORDER.map(walksOnGround), [false, true, true]);
  assert.deepEqual(VIEW_ORDER.map(v => viewInfo(v).size), [{ width: 240, height: 160 }, { width: 320, height: 200 }, { width: 320, height: 200 }]);
  assert.equal(legacyMate('topdown'), 'firstperson');
  assert.equal(legacyMate('firstperson'), 'topdown');
  assert.equal(legacyMate('chase'), 'topdown');
  assert.equal(tileView(), 'topdown');
  assert.equal(viewOfCode(2), 'chase');
  assert.equal(viewOfCode(4), undefined);
  assert.throws(() => viewInfo('nope'), /not a registered view/);
});

test('a view cannot be registered twice, with a taken code or digest number, or removed when shipped', () => {
  addSide();
  try {
    assert.throws(() => addSide(), /already registered/);
    assert.throws(() => defineView({ ...viewInfo(SIDE), name: 'twin' }), /reuses the recording code 4/);
  } finally {
    removeSide();
  }
  assert.throws(() => removeSide(), /cannot be removed|not a registered/);
  assert.deepEqual([...VIEW_ORDER], SHIPPED, 'removing the fixture puts the registry back');
});

test('a fourth view registered from a test joins the cycle, the keys, the pad and the touch choices', () => {
  addSide();
  try {
    assert.deepEqual([...VIEW_ORDER], [...SHIPPED, SIDE]);
    assert.equal(nextView('firstperson'), SIDE);
    assert.equal(nextView(SIDE), 'topdown');
    assert.equal(viewNamed(SIDE), SIDE);
    assert.equal(walksOnGround(SIDE), false);
    assert.equal(viewKeys().Digit4, SIDE);
    assert.equal(viewKeys().Numpad4, SIDE);
    assert.deepEqual(touchViewChoices().map(c => c.view), [...SHIPPED, SIDE]);
    assert.deepEqual(touchViewChoices().at(-1), { view: SIDE, label: 'Side-on' });
    assert.equal(padViewChoice()[4], 'topdown', 'a view with no pad button adds none');
    assert.equal(Object.keys(padViewChoice()).length, 3);
    assert.equal(viewLabel(SIDE), 'Side-on', 'a view with no line in the interface table says its own label');
    assert.equal(viewLabel('chase'), 'Chase');
    assert.throws(() => defineView({ ...viewInfo(SIDE), name: 'again', code: 4 }), /reuses the recording code/);
    assert.throws(() => defineView({ ...viewInfo(SIDE), name: 'again', code: 5 }), /reuses the digest number/);
    assert.throws(() => defineView({ ...viewInfo(SIDE), name: 'Bad Name', code: 5, bit: 9 }), /lowercase/);
  } finally {
    removeSide();
  }
});

test('the fixture view draws through the reveal: gray when unexplored, coloured when known', () => {
  addSide();
  try {
    const set = createViewSet();
    const slot = set.slot(SIDE);
    assert.equal(slot.frame.width, 200);
    assert.equal(slot.frame.height, 120);
    assert.equal(slot.facts.family, 'other');
    const state = newGame();
    state.view = SIDE;
    slot.draw(state, slot.frame);
    const chroma = (): number => {
      let top = 0;
      for (let i = 0; i < slot.frame.data.length; i += 4) top = Math.max(top, Math.max(slot.frame.data[i]!, slot.frame.data[i + 1]!, slot.frame.data[i + 2]!) - Math.min(slot.frame.data[i]!, slot.frame.data[i + 1]!, slot.frame.data[i + 2]!));
      return top;
    };
    assert.ok(chroma() <= 1, 'unexplored ground is gray');
    state.field.values.fill(1);
    slot.draw(state, slot.frame);
    assert.ok(chroma() > 24, 'explored ground has colour');
    assert.equal(slot.frame.data.filter((_, i) => i % 4 === 3).every(a => a === 255), true);
    assert.ok(drawingOf(SIDE).hud === undefined);
    // A game's own frame size replaces the registered one.
    assert.equal(createViewSet({ [SIDE]: { width: 300, height: 150 } }).slot(SIDE).frame.width, 300);
    assert.equal(createViewSet({ [SIDE]: { width: 300, height: 150 } }).slot('chase').frame.width, 320, 'a view the game does not name keeps its own');
  } finally {
    removeSide();
  }
});

test('the fixture view is switched to by the simulation, and the transition cross-fades into it from any view', () => {
  addSide();
  try {
    const state = newGame();
    step(state, { ...IDLE, setView: SIDE }, DT);
    assert.equal(state.view, SIDE);
    assert.deepEqual(state.events.filter(e => e.type === 'view-changed').map(e => (e.type === 'view-changed' ? [e.from, e.view] : null)), [['topdown', SIDE]]);
    step(state, { ...IDLE, toggleView: true }, DT);
    assert.equal(state.view, 'topdown', 'the cycle wraps after the fixture');
    for (const other of VIEW_ORDER) {
      if (other === SIDE) continue;
      state.view = other;
      const out = createFrame(viewInfo(other).size.width, viewInfo(other).size.height);
      drawTransition(state, out, { from: other, to: SIDE, t: 0.5, reduced: false });
      assert.ok(out.data.some(b => b !== 0), `a move from ${other} to the fixture drew something`);
    }
  } finally {
    removeSide();
  }
});

test('the fixture view records and replays, and it moves no digest the shipped views hold', () => {
  const before = VIEW_ORDER.map(view => {
    const state = newGame();
    state.view = view;
    return digest(state);
  });
  addSide();
  try {
    assert.equal(viewBit(SIDE), 3);
    const recorder = record(project(), newGame());
    for (let i = 0; i < 30; i++) recorder.step({ ...IDLE, axisX: 1 });
    recorder.step({ ...IDLE, setView: SIDE });
    for (let i = 0; i < 30; i++) recorder.step({ ...IDLE });
    const recording = recorder.stop();
    assert.ok(recording.runs.some(r => r.length === 11 && r[10] === 4), 'the choice is a run with the fixture view code');
    assert.deepEqual(checkRecording(JSON.parse(JSON.stringify(recording))), []);
    const result = playBack(project(), JSON.parse(JSON.stringify(recording)), readProject().maps);
    assert.equal(result.digest, recording.digest);
    assert.equal(result.state.view, SIDE);
    const after = VIEW_ORDER.filter(v => v !== SIDE).map(view => {
      const state = newGame();
      state.view = view;
      return digest(state);
    });
    assert.deepEqual(after, before, 'the shipped views digest as they did');
  } finally {
    removeSide();
  }
  // Without the fixture the same recording is refused with a sentence, not replayed as another view.
  const stray = { format: 3, project: 'starter', seed: 20261124, runs: [[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4]], digest: '' };
  assert.match(checkRecording(stray as never)[0]!, /view choice 4/);
  assert.ok(SIGHT_CAP > 0);
});

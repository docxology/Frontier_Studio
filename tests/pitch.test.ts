// P-03: looking up and down in first person, and tall walls seen at their height. Pitch is view state: it moves the
// horizon, it is never recorded, saved or digested, and the simulation never reads it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comfortViewOptions, pitchShift, scaleTurn } from '../src/render/comfort.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { MAX_LOOK, mergeIntents } from '../src/input/merge.ts';
import { PAD_PITCH_STEP, createGamepad } from '../src/input/gamepad.ts';
import { ACTIONS, DEFAULT_BINDINGS, parseBindings, pitchFor, rebind } from '../src/input/bindings.ts';
import { createKeysScreen, createKeyCapture } from '../src/player/keys-screen.ts';
import { t } from '../src/ui/strings.ts';
import { KEY_PITCH_STEP, createKeyboard } from '../src/input/keyboard.ts';
import { TOUCH_DEFAULTS, createTouchState } from '../src/input/touch.ts';
import { createPointerLook } from '../src/input/pointer.ts';
import { digest, record, replay } from '../src/sim/replay.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, PITCH_LIMIT, type GameState, type Intent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { fixtureState } from './support/project.ts';
import { bootFromDisk, readProject } from './support/project.ts';
import type { Project } from '../src/content/project.ts';

const DT = 1 / 60;

/** How many of the first `rows` rows of column `x` are sky (blue clearly above red). */
function skyRows(frame: Frame, x: number, rows: number): number {
  let n = 0;
  for (let y = 0; y < rows; y++) {
    const o = (y * frame.width + x) * 4;
    if (frame.data[o + 2]! > frame.data[o]! + 25) n++;
  }
  return n;
}

/** The relief fixture, fully explored, the player a little west of its two-tile tree, looking east at it. */
function lookingAtTree(): GameState {
  const state = fixtureState('relief');
  state.field.values.fill(1);
  Object.assign(state.player, { x: 6.5, y: 8.5, angle: 0 });
  state.view = 'firstperson';
  return state;
}

const draw = (state: GameState): Frame => {
  const frame = createFrame(160, 100);
  drawFirstPerson(state, frame, comfortViewOptions({ reducedMotion: false }, state, frame));
  return frame;
};

test('pitch moves the horizon by the tangent of the angle, within limits, and not at all when level', () => {
  assert.equal(pitchShift(undefined, 100), 0);
  assert.equal(pitchShift(0, 100), 0);
  assert.ok(Math.abs(pitchShift(0.4, 100) - Math.tan(0.4) * 100) < 1e-12);
  assert.ok(pitchShift(0.4, 100) > 0 && pitchShift(-0.4, 100) < 0, 'looking up moves the horizon down the picture');
  const state = lookingAtTree();
  state.player.pitch = PITCH_LIMIT;
  assert.ok((comfortViewOptions({ reducedMotion: false }, state, { height: 100 }).horizonShift ?? 0) > 40);
  state.player.pitch = undefined;
  assert.equal(comfortViewOptions({ reducedMotion: false }, state, { height: 100 }).horizonShift, undefined, 'level: the options are what they were');
  // The fixed-horizon setting holds the horizon, and the chase view never takes pitch (it has its own tilt).
  state.player.pitch = 0.3;
  assert.equal(comfortViewOptions({ reducedMotion: false, fixedHorizon: true }, state, { height: 100 }).horizonShift, undefined);
  assert.equal(comfortViewOptions({ reducedMotion: false }, { ...state, view: 'chase' }, { height: 100 }).horizonShift, undefined);
  assert.equal(comfortViewOptions({ reducedMotion: false }, { ...state, view: 'topdown' }, { height: 100 }).horizonShift, undefined);
});

test('looking up at a tall tree shows more of it: sky appears above its top, and looking down shows more ground', () => {
  const state = lookingAtTree();
  const level = draw(state);
  assert.equal(skyRows(level, 80, 12), 0, 'level, the two-tile tree fills the top of the picture');
  state.player.pitch = 0.4;
  const up = draw(state);
  assert.ok(skyRows(up, 80, 40) > 10, 'looking up, the top of the tree is in view with sky above it');
  state.player.pitch = -0.4;
  const down = draw(state);
  assert.equal(skyRows(down, 80, 40), 0, 'looking down, no sky at all in the upper rows');
  assert.notDeepEqual([...level.data], [...down.data]);
  // The same state level again is the picture it was: pitch left nothing behind.
  state.player.pitch = undefined;
  assert.deepEqual([...draw(state).data], [...level.data]);
});

test('a low fence is seen over and a tall wall is not, whatever the pitch: pitch changes what is drawn, never what blocks', () => {
  const state = fixtureState('relief');
  state.field.values.fill(1);
  state.view = 'firstperson';
  const centreDepth = (x: number, angle: number, pitch: number): number => {
    Object.assign(state.player, { x, y: 8.5, angle, pitch });
    const frame = createFrame(160, 100);
    const wallDepth = new Float32Array(160);
    drawFirstPerson(state, frame, { ...comfortViewOptions({ reducedMotion: false }, state, frame), wallDepth });
    return wallDepth[80]!;
  };
  for (const pitch of [-0.4, 0, 0.4]) {
    assert.ok(centreDepth(12.5, 0, pitch) > 8, 'facing the half-tile fence at x = 14 the view runs past it to the far wall');
    assert.ok(Math.abs(centreDepth(12.5, Math.PI, pitch) - 2.5) < 0.2, 'facing west the two-tile tree at x = 9 stops the view');
  }
});

test('the fence strip moves with the horizon: pitch carries the low walls as it carries everything else', () => {
  const rockTop = (shift: number): number => {
    const state = fixtureState('relief');
    state.field.values.fill(1);
    Object.assign(state.player, { x: 12.5, y: 8.5, angle: 0 });
    state.view = 'firstperson';
    const frame = createFrame(160, 100);
    drawFirstPerson(state, frame, shift === 0 ? {} : { horizonShift: shift });
    for (let y = 44; y < 100; y++) {
      const o = (y * 160 + 80) * 4;
      const [r, g, b] = [frame.data[o]!, frame.data[o + 1]!, frame.data[o + 2]!];
      if (Math.max(r, g, b) - Math.min(r, g, b) < 10 && g > 100) return y; // the rock is light gray; sky, grass and the far dark wall are not
    }
    return -1;
  };
  const level = rockTop(0);
  assert.ok(level > 44 && level < 60, `the fence begins at the horizon level (${level})`);
  const lowered = rockTop(20);
  assert.ok(Math.abs(lowered - level - 20) <= 3, `with (${level} then ${lowered}) the horizon 20 rows down the fence starts 20 rows lower`);
});

test('the step adds pitch within the limit in first person only, and the simulation never reads it', () => {
  const state = lookingAtTree();
  step(state, { ...IDLE, pitch: 0.2 }, DT);
  assert.equal(state.player.pitch, 0.2);
  for (let i = 0; i < 10; i++) step(state, { ...IDLE, pitch: 0.2 }, DT);
  assert.equal(state.player.pitch, PITCH_LIMIT, 'up to the limit and no further');
  for (let i = 0; i < 20; i++) step(state, { ...IDLE, pitch: -0.2 }, DT);
  assert.equal(state.player.pitch, -PITCH_LIMIT);
  // From above, pitch means nothing and is not stored.
  const above = fixtureState('relief');
  step(above, { ...IDLE, pitch: 0.3 }, DT);
  assert.equal(above.player.pitch, undefined);
  // The same walk with and without looking about reaches one digest: pitch is not part of it.
  const a = lookingAtTree();
  const b = lookingAtTree();
  for (let i = 0; i < 60; i++) {
    step(a, { ...IDLE, axisY: -1 }, DT);
    step(b, { ...IDLE, axisY: -1, pitch: i % 2 === 0 ? 0.05 : -0.04 }, DT);
  }
  assert.notEqual(b.player.pitch, undefined);
  assert.equal(digest(b), digest(a));
});

test('pitch is not recorded and not saved', () => {
  const booted = bootFromDisk();
  const project = readProject().stored as Project;
  const recorder = record(project, booted.state);
  for (let i = 0; i < 30; i++) recorder.step({ ...IDLE, setView: i === 0 ? 'firstperson' : undefined, pitch: 0.1 });
  const recording = recorder.stop();
  assert.ok(recording.runs.every(r => r.length <= 11), 'no run holds a pitch');
  assert.ok(JSON.stringify(recording).indexOf('pitch') < 0);
  assert.ok((booted.state.player.pitch ?? 0) > 0, 'the live game still tilts while it is recorded');
  const plain = record(project, bootFromDisk().state);
  for (let i = 0; i < 30; i++) plain.step({ ...IDLE, setView: i === 0 ? 'firstperson' : undefined });
  assert.deepEqual(plain.stop(), recording, 'the recording is the one made without looking');
  const state = lookingAtTree();
  state.player.pitch = 0.3;
  assert.equal(JSON.stringify(saveGame(state, { id: 'x' })).includes('pitch'), false);
  assert.ok(loadGame);
});

test('the mouse moving up, the right stick pushed up and the turn speed scale pitch; a level mouse adds none', () => {
  const doc = { pointerLockElement: {} as unknown, exitPointerLock() {}, addEventListener(type: string, fn: (e: any) => void) { (listeners[type] ??= []).push(fn); }, removeEventListener() {} };
  const listeners: Record<string, ((e: any) => void)[]> = {};
  const target = { requestPointerLock() {} };
  doc.pointerLockElement = target;
  const pointer = createPointerLook(target, doc, 0.01);
  listeners.mousemove!.forEach(f => f({ movementX: 10, movementY: -20 }));
  const read = pointer.read();
  assert.ok(Math.abs(read.look! - 0.1) < 1e-12);
  assert.ok(Math.abs(read.pitch! - 0.2) < 1e-12, 'moving the mouse up looks up');
  assert.equal(pointer.read().pitch, undefined, 'nothing moved, nothing to add');
  const pad = (axis3: number) => createGamepad(() => [{ axes: [0, 0, 0, axis3], buttons: [] }]);
  assert.ok(Math.abs(pad(-1).read('firstperson').pitch! - PAD_PITCH_STEP) < 1e-12);
  assert.equal(pad(1).read('firstperson').pitch! < 0, true);
  assert.equal(pad(0.05).read('firstperson').pitch, undefined, 'inside the dead zone');
  assert.equal(pad(-1).read('topdown').pitch, undefined, 'from above there is no looking up');
  assert.equal(mergeIntents({ ...IDLE, pitch: 0.01 }, { ...IDLE, pitch: 0.02 }).pitch, 0.03);
  assert.equal('pitch' in mergeIntents(IDLE, IDLE), false);
  assert.equal(scaleTurn({ ...IDLE, pitch: 0.1 }, { turnSpeed: 2 }).pitch, 0.2);
});

// P-12: looking up and down from a touch drag and from two keys.

/** A finger dragged on the right half of a 400-wide surface: down, then each move read as its own step. */
function dragLook(view: 'firstperson' | 'topdown', ys: readonly number[]): number[] {
  const s = createTouchState();
  s.down(1, 300, 200, 400);
  const out: number[] = [];
  for (const y of ys) {
    s.move(1, 300, y);
    out.push(s.read(view).pitch ?? 0);
  }
  return out;
}

test('a touch drag up and down on the look half of the screen looks up and down, and from above does nothing', () => {
  const [up] = dragLook('firstperson', [150]);
  assert.ok(Math.abs(up! - 50 * TOUCH_DEFAULTS.lookSensitivity) < 1e-12, 'dragged up by 50 pixels looks up by that many look units');
  const [down] = dragLook('firstperson', [260]);
  assert.ok(down! < 0, 'dragged down looks down');
  assert.deepEqual(dragLook('firstperson', [150, 150]), [up, 0], 'a drag is consumed as it is read: holding still adds nothing');
  assert.deepEqual(dragLook('topdown', [150]), [0], 'from above there is no looking up');
  const huge = dragLook('firstperson', [-1e9]);
  assert.equal(huge[0], MAX_LOOK, 'one read never exceeds the largest look');
  // The move half of the screen never looks.
  const s = createTouchState();
  s.down(1, 100, 200, 400);
  s.move(1, 100, 100);
  assert.equal(s.read('firstperson').pitch, undefined);
  // A drag steps the stored pitch up to the limit and no further, as the other devices do.
  const state = lookingAtTree();
  const t = createTouchState();
  t.down(1, 300, 400, 400);
  for (let y = 380; y > 0; y -= 20) {
    t.move(1, 300, y);
    step(state, mergeIntents(IDLE, t.read('firstperson')), DT);
  }
  assert.equal(state.player.pitch, PITCH_LIMIT);
});

test('two bindable keys tilt the view, and a held key keeps tilting one step at a time', () => {
  assert.deepEqual(ACTIONS.firstperson.map(a => a.id).slice(-3), ['lookUp', 'lookDown', 'interact'], 'the key list names them');
  assert.ok((DEFAULT_BINDINGS.firstperson.lookUp ?? []).length > 0 && (DEFAULT_BINDINGS.firstperson.lookDown ?? []).length > 0);
  const [upKey] = DEFAULT_BINDINGS.firstperson.lookUp!;
  const [downKey] = DEFAULT_BINDINGS.firstperson.lookDown!;
  assert.ok(pitchFor(new Set([upKey!]), 'firstperson') > 0);
  assert.ok(pitchFor(new Set([downKey!]), 'firstperson') < 0);
  assert.equal(pitchFor(new Set([upKey!, downKey!]), 'firstperson'), 0, 'both at once cancel');
  assert.equal(pitchFor(new Set([upKey!]), 'topdown'), 0, 'from above neither key means anything');
  assert.equal(pitchFor(new Set(), 'chase'), 0);
  const moved = rebind(DEFAULT_BINDINGS, 'firstperson', 'lookUp', 'KeyU').bindings;
  assert.ok(pitchFor(new Set(['KeyU']), 'firstperson', moved) > 0, 'rebinding moves the key');
  assert.equal(pitchFor(new Set([upKey!]), 'firstperson', moved), 0);
  // Bindings saved before these keys existed parse without a note and take the usual keys.
  const old = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
  delete old.firstperson.lookUp;
  delete old.firstperson.lookDown;
  const parsed = parseBindings(old);
  assert.deepEqual(parsed.notes, []);
  assert.deepEqual(parsed.bindings, DEFAULT_BINDINGS);
  // Through the keyboard reader: a tap shorter than one step counts once, a held key every step, and the limits hold.
  const { keyboard, down, up } = standInKeyboard();
  assert.equal(keyboard.read('firstperson').pitch, undefined, 'nothing held, nothing added');
  down(upKey!);
  up(upKey!);
  assert.equal(keyboard.read('firstperson').pitch, KEY_PITCH_STEP, 'a tap counts for one step');
  assert.equal(keyboard.read('firstperson').pitch, undefined);
  const state = lookingAtTree();
  down(upKey!);
  for (let i = 0; i < 60; i++) step(state, keyboard.read('firstperson'), DT);
  assert.equal(state.player.pitch, PITCH_LIMIT, 'held, it stops at the limit');
  up(upKey!);
  down(downKey!);
  for (let i = 0; i < 120; i++) step(state, keyboard.read('firstperson'), DT);
  assert.equal(state.player.pitch, -PITCH_LIMIT);
  up(downKey!);
  assert.equal(keyboard.read('topdown').pitch, undefined);
});

/** A keyboard over a stand-in window, as tests/triple-view.test.ts builds one. */
function standInKeyboard() {
  const listeners = new Map<string, (e: unknown) => void>();
  (globalThis as unknown as { HTMLInputElement?: unknown }).HTMLInputElement ??= class {};
  (globalThis as unknown as { HTMLTextAreaElement?: unknown }).HTMLTextAreaElement ??= class {};
  const prevented: string[] = [];
  const window = { addEventListener: (t: string, l: (e: unknown) => void) => void listeners.set(t, l), removeEventListener: () => undefined };
  return {
    keyboard: createKeyboard(window as unknown as Window),
    prevented,
    down: (code: string) => listeners.get('keydown')!({ code, repeat: false, target: null, preventDefault: () => prevented.push(code) }),
    up: (code: string) => listeners.get('keyup')!({ code }),
  };
}

test('a recording made while looking with the keys and a drag is the recording made without, and replays to the same digest', () => {
  const disk = readProject();
  const project = disk.stored as Project;
  const { keyboard, down, up } = standInKeyboard();
  const touch = createTouchState();
  touch.down(1, 300, 400, 400);
  const live = bootFromDisk().state; // stepped with the looking intents directly, to see that they really tilt the view
  const run = (look: boolean) => {
    const booted = bootFromDisk();
    const recorder = record(project, booted.state);
    let pitched = 0;
    for (let i = 0; i < 90; i++) {
      let intent: Intent = { ...IDLE, setView: i === 0 ? 'firstperson' : undefined, axisY: i < 60 ? -1 : 0 };
      if (look) {
        if (i % 30 === 0) down('KeyR'); // R tilts up, then C tilts down
        if (i % 30 === 10) { up('KeyR'); down('KeyC'); }
        if (i % 30 === 20) up('KeyC');
        touch.move(1, 300, 400 - (i % 30) * 6);
        intent = mergeIntents(intent, keyboard.read('firstperson'), touch.read('firstperson'));
        if (intent.pitch !== undefined) pitched++;
        step(live, intent, DT);
      }
      recorder.step(intent);
    }
    return { recording: recorder.stop(), state: booted.state, pitched };
  };
  const without = run(false);
  const withLook = run(true);
  assert.ok(withLook.pitched > 60, 'the keys and the drag asked for pitch on most steps');
  assert.notEqual(live.player.pitch, undefined, 'stepped directly, the same intents tilted the view');
  assert.ok(withLook.state.player.y !== bootFromDisk().state.player.y || withLook.state.player.x !== bootFromDisk().state.player.x, 'and the player walked while it looked');
  assert.equal(JSON.stringify(withLook.recording.runs), JSON.stringify(without.recording.runs), 'the recording holds no look');
  assert.equal(withLook.recording.digest, without.recording.digest);
  assert.equal(digest(live), withLook.recording.digest, 'live stepping with pitch reaches the digest of the recording');
  assert.equal(replay(project, withLook.recording, disk.maps).digest, withLook.recording.digest, 'it replays to its own digest');
});

test('the look keys can be bound in the exported player and in the studio, and are not taken from a key a saved table already uses', () => {
  let bindings = DEFAULT_BINDINGS;
  const capture = createKeyCapture();
  const screen = createKeysScreen({ bindings: () => bindings, rebind: (scheme, action, code) => { bindings = rebind(bindings, scheme, action, code).bindings; }, reset: () => { bindings = DEFAULT_BINDINGS; }, capture });
  const row = (id: string) => screen.items.find(i => i.label.startsWith(`${t(`action.${id}`)}:`) && i.label !== `${t('action.up')}:`)!;
  for (const id of ['lookUp', 'lookDown']) assert.ok(row(id), `the key list has a row for ${id}`);
  assert.match(row('lookUp').label, /^Look up: R \/ Page Up$/);
  row('lookUp').onConfirm();
  assert.equal(capture.take('KeyU', screen), true, 'the next key is taken for the binding');
  assert.deepEqual(bindings.firstperson.lookUp, ['KeyU']);
  assert.match(row('lookUp').label, /^Look up: U$/);
  assert.ok(pitchFor(new Set(['KeyU']), 'firstperson', bindings) > 0);
  assert.ok(ACTIONS.firstperson.some(a => a.id === 'lookDown'), 'the studio drawer lists ACTIONS, so it lists both');
  for (const id of ['lookUp', 'lookDown']) assert.ok(t(`action.${id}`) !== `action.${id}`, 'a word for it');
  // A table saved before the keys existed, in which the player had bound R to something else, keeps what it has.
  const saved = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
  delete saved.firstperson.lookUp;
  delete saved.firstperson.lookDown;
  saved.firstperson.forward = ['KeyR', 'KeyW'];
  saved.firstperson.interact = ['PageDown'];
  const parsed = parseBindings(saved);
  assert.deepEqual(parsed.notes, []);
  assert.deepEqual(parsed.bindings.firstperson.forward, ['KeyR', 'KeyW']);
  assert.deepEqual(parsed.bindings.firstperson.interact, ['PageDown']);
  assert.deepEqual(parsed.bindings.firstperson.lookUp, ['PageUp']);
  assert.deepEqual(parsed.bindings.firstperson.lookDown, ['KeyC']);
});

test('the page keys do not scroll the page while they look', () => {
  const { down, prevented } = standInKeyboard();
  down('PageUp');
  down('KeyR');
  assert.deepEqual(prevented, ['PageUp']);
});

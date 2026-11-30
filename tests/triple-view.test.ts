// Triple View (docs/TRIPLE_VIEW.md): everything around the chase view that is not its picture. The switch steps top-down,
// chase, first person, top-down; number keys choose a view directly; recordings, saves and digests carry the third view;
// the staged battle is the same battle from the chase camera; input, settings, comfort, the heads-up display, the
// stage pulse and the switch between any two views know it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSettingsStore } from '../src/settings/store.ts';
import { accessOptions, grayscale, isMarkLuma } from '../src/reveal/access.ts';
import { ACTIONS, DEFAULT_BINDINGS, RESERVED_KEYS, VIEW_IDS, axesFor, parseBindings, rebind, schemeOf } from '../src/input/bindings.ts';
import { createGamepad, type PadLike } from '../src/input/gamepad.ts';
import { viewKeys, createKeyboard } from '../src/input/keyboard.ts';
import { mergeIntents } from '../src/input/merge.ts';
import { createTouchState } from '../src/input/touch.ts';
import { viewFromSettings } from '../src/player/language.ts';
import { drawStagedBattle, stageOf } from '../src/render/battle3d.ts';
import { battleLayout } from '../src/render/battle.ts';
import { CHASE, chaseCamera, drawChase } from '../src/render/chase.ts';
import { DEFAULT_COMFORT, comfortViewOptions } from '../src/render/comfort.ts';
import { type Frame, createFrame } from '../src/render/frame.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { drawChaseHud, drawHud, hudLayout } from '../src/render/hud.ts';
import { advanceMoments, createMoments, noteStrong } from '../src/reveal/moments.ts';
import { drawMoments } from '../src/render/moments.ts';
import { createCreature } from '../src/rules/creature.ts';
import { legalActions } from '../src/rules/battle.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { CHECKPOINT_EVERY, OLDEST_FORMAT, RECORDING_FORMAT, ReplayError, viewCode, checkRecording, digest, newGame as makeGame, record, replay as playBack, stepCount, viewBit, type Recording, type Run } from '../src/sim/replay.ts';
import { SaveError, loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, VIEW_ORDER, nextView, viewNamed, walksOnGround, type GameState, type Intent, type SimEvent, type ViewMode } from '../src/sim/state.ts';
import { requestedView } from '../src/sim/view.ts';
import { step } from '../src/sim/step.ts';
import { battleScene, openBattleScreen } from '../src/ui/battle.ts';
import { createBattleSession } from '../src/ui/battle-session.ts';
import { INTERFACE_TABLES, interfaceKeys, switchViewLabel, viewLabel, setLanguage } from '../src/ui/strings.ts';
import type { Project } from '../src/content/project.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const DT = 1 / 60;
const game = (): GameState => bootFromDisk().state;
const project = (): Project => readProject().stored as Project;
const newGame = (): GameState => makeGame(project(), readProject().maps);
const replay = (r: Recording) => playBack(project(), r, readProject().maps);
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);

/** The digest with the view taken out: what the simulation holds apart from which view is showing. */
const viewless = (state: GameState): string => digest({ ...state, view: 'topdown' } as GameState);

// ---- The switch ----

test('the switch steps one view closer in and wraps: top-down, chase, first person, top-down', () => {
  assert.deepEqual(VIEW_ORDER, ['topdown', 'chase', 'firstperson']);
  assert.equal(nextView('topdown'), 'chase');
  assert.equal(nextView('chase'), 'firstperson');
  assert.equal(nextView('firstperson'), 'topdown');
  const state = game();
  const seen: ViewMode[] = [state.view];
  for (let i = 0; i < 7; i++) {
    step(state, { ...IDLE, toggleView: true }, DT);
    seen.push(state.view);
  }
  assert.deepEqual(seen, ['topdown', 'chase', 'firstperson', 'topdown', 'chase', 'firstperson', 'topdown', 'chase']);
  // Each switch says where it came from, so a presentation can move between the right pair.
  const events = drain(state).filter(e => e.type === 'view-changed');
  assert.deepEqual(events.slice(0, 3), [{ type: 'view-changed', view: 'chase', from: 'topdown' }, { type: 'view-changed', view: 'firstperson', from: 'chase' }, { type: 'view-changed', view: 'topdown', from: 'firstperson' }]);
});

test('a direct choice goes straight to the view, from any view, and choosing the view already showing does nothing', () => {
  for (const from of VIEW_ORDER) {
    for (const to of VIEW_ORDER) {
      const state = game();
      state.view = from;
      state.events.length = 0;
      step(state, { ...IDLE, setView: to }, DT);
      assert.equal(state.view, to, `${from} to ${to}`);
      assert.deepEqual(drain(state), from === to ? [] : [{ type: 'view-changed', view: to, from }], `${from} to ${to}: events`);
    }
  }
  // A choice wins over the cycle when both are asked for.
  assert.equal(requestedView({ ...IDLE, toggleView: true, setView: 'topdown' }, 'topdown'), null);
  assert.equal(requestedView({ ...IDLE, toggleView: true, setView: 'firstperson' }, 'topdown'), 'firstperson');
  assert.equal(requestedView(IDLE, 'chase'), null);
  assert.equal(viewNamed('chase'), 'chase');
  assert.equal(viewNamed('first person'), null);
  assert.equal(viewNamed(undefined), null);
});

test('chase and first person are steered alike, and top-down by tile steps', () => {
  assert.deepEqual(VIEW_ORDER.map(walksOnGround), [false, true, true]);
  const walk = (view: ViewMode): { x: number; y: number; angle: number; walk: number | undefined } => {
    const state = game();
    state.view = view;
    for (let i = 0; i < 120; i++) step(state, { ...IDLE, axisX: i % 40 < 10 ? 1 : 0, axisY: -1, turn: i % 60 < 12 ? 1 : 0, sprint: i % 50 < 10 }, DT);
    return { x: state.player.x, y: state.player.y, angle: state.player.angle, walk: state.player.walk };
  };
  assert.deepEqual(walk('chase'), walk('firstperson'));
  assert.notDeepEqual(walk('topdown'), walk('firstperson'));
  // From above a turn input does nothing (the facing follows the walk).
  const above = game();
  for (let i = 0; i < 60; i++) step(above, { ...IDLE, turn: 1 }, DT);
  assert.equal(above.player.angle, 0, 'from above the player does not turn');
});

// ---- Digests, recordings and saves ----

test('the digest tells the three views apart, with top-down and first person as they always were', () => {
  assert.deepEqual(VIEW_ORDER.map(viewBit), [0, 2, 1]);
  const digests = VIEW_ORDER.map(view => {
    const state = newGame();
    state.view = view;
    return digest(state);
  });
  assert.equal(new Set(digests).size, 3);
});

/** A walk with turns, strafing and sprinting: movement only, in whatever view is chosen first. */
const WALK: Run[] = [[90, 0, -1, 0, 0], [30, 1, -1, 0.5, 0, 0, 1], [60, 0, 0, 1, 0], [40, -1, -1, -1, 0], [50, 0, -1, 0, 0, 0, 1], [20, 0, 0, 0, 0]];
const recordingOf = (runs: Run[], format = RECORDING_FORMAT): Recording => ({ format, project: 'starter', seed: 20261124, runs, digest: '' });
const inView = (view: ViewMode, runs: Run[]): Recording => recordingOf([[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, viewCode(view)], ...runs]);

test('a recorded walk replays to the same simulation digest in chase and first person, apart from the view bits', () => {
  const chase = replay(inView('chase', WALK));
  const ground = replay(inView('firstperson', WALK));
  assert.equal(chase.state.view, 'chase');
  assert.equal(ground.state.view, 'firstperson');
  assert.equal(viewless(chase.state), viewless(ground.state));
  assert.notEqual(chase.digest, ground.digest, 'the digests differ in the view bits alone');
  assert.deepEqual(chase.checkpoints.map(d => d.length), ground.checkpoints.map(d => d.length));
  assert.ok(chase.state.player.x !== newGame().player.x, 'the walk went somewhere');
});

test('a recording that only waits replays to the same simulation digest in all three views, apart from the view bits', () => {
  // From above the player is steered by tile steps, so a walk is not the same walk in every view (D-03); standing still is.
  const wait: Run[] = [[240, 0, 0, 0, 0]];
  const digests = VIEW_ORDER.map(view => viewless(replay(inView(view, wait)).state));
  assert.equal(new Set(digests).size, 1);
  assert.ok(stepCount(inView('chase', wait)) === 241);
});

test('direct choice of view is recorded only when used, and a recording that uses it replays', () => {
  const p = project();
  const recorder = record(p, newGame());
  for (let i = 0; i < 40; i++) recorder.step({ ...IDLE, axisY: -1 });
  recorder.step({ ...IDLE, setView: 'chase' });
  for (let i = 0; i < 40; i++) recorder.step({ ...IDLE, axisY: -1, turn: 0.5 });
  recorder.step({ ...IDLE, toggleView: true });
  for (let i = 0; i < 20; i++) recorder.step({ ...IDLE, setView: 'firstperson' });
  recorder.step({ ...IDLE, setView: 'topdown' });
  const recording = recorder.stop();
  const wide = recording.runs.filter(r => r.length === 11);
  assert.equal(wide.length, 3, 'one run for each direct choice, and equal choices in a row are one run');
  assert.deepEqual(wide.map(r => r[10]), [viewCode('chase'), viewCode('firstperson'), viewCode('topdown')]);
  assert.ok(recording.runs.filter(r => r.length !== 11).every(r => r.length <= 5), 'every other run is as short as it ever was');
  assert.deepEqual(checkRecording(JSON.parse(JSON.stringify(recording))), []);
  const result = replay(JSON.parse(JSON.stringify(recording)));
  assert.equal(result.digest, recording.digest);
  assert.equal(result.state.view, 'topdown');
  // A recording that never uses it has no run longer than before: nothing is written when nothing is chosen.
  const quiet = record(p, newGame());
  for (let i = 0; i < 10; i++) quiet.step({ ...IDLE, axisY: -1, toggleView: i === 5 });
  assert.ok(quiet.stop().runs.every(r => r.length === 5));
});

test('recordings made before the chase view still load, and a bad view choice is refused with a sentence', () => {
  // Runs of five, seven, nine and ten entries are as they always were.
  const old: Run[] = [[10, 0, -1, 0, 0], [5, 0, -1, 0, 0, 0.1, 1], [3, 0, 0, 0, 0, 0, 0, 1, 0], [2, 0, 0, 0, 0, 0, 0, 0, 1, 0]];
  assert.deepEqual(checkRecording(recordingOf(old)), []);
  assert.equal(replay(inView('firstperson', old)).state.view, 'firstperson');
  const bad = checkRecording(recordingOf([[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9]]));
  assert.equal(bad.length, 1);
  assert.match(bad[0]!, /view choice 9/);
  assert.match(checkRecording(recordingOf([[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.5]]))[0]!, /view choice/);
  assert.match(checkRecording(recordingOf([[1, 0, 0, 0, 2]]))[0]!, /toggleView must be 0 or 1/);
  assert.throws(() => replay(recordingOf([[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9]])), ReplayError);
  // The toggle in a recording is the cycle: one toggle from the start is chase, two is first person.
  assert.equal(replay(recordingOf([[1, 0, 0, 0, 1]])).state.view, 'chase');
  assert.equal(replay(recordingOf([[1, 0, 0, 0, 1], [1, 0, 0, 0, 1]])).state.view, 'firstperson');
  assert.ok(CHECKPOINT_EVERY > 0);
});

test('a format-1 recording keeps the old two-view flip, so its stored digest still holds; a new recording is format 4', () => {
  const p = project();
  assert.equal(OLDEST_FORMAT, 1);
  assert.equal(RECORDING_FORMAT, 4);
  assert.equal(record(p, newGame()).stop().format, RECORDING_FORMAT);
  // One toggle went top-down to first person, a second came back; chase is never reached, and any step of a held toggle flips again.
  const flip = (runs: Run[]) => replay(recordingOf(runs, 1)).state.view;
  assert.equal(flip([[1, 0, 0, 0, 1]]), 'firstperson');
  assert.equal(flip([[1, 0, 0, 0, 1], [1, 0, 0, 0, 1]]), 'topdown');
  assert.equal(flip([[3, 0, 0, 0, 1]]), 'firstperson');
  // The same inputs in format 2 are the cycle, a different game: that is why the format number moved.
  assert.equal(replay(recordingOf([[1, 0, 0, 0, 1], [1, 0, 0, 0, 1]])).state.view, 'firstperson');
  // A recording as the two-view code made it, walking after each toggle, replays to the digest it stored (the committed starter walk is one).
  const old: Run[] = [[30, 0, -1, 0, 0], [1, 0, 0, 0, 1], [40, 0, -1, 0.5, 0], [1, 0, 0, 0, 1], [30, 1, 0, 0, 0]];
  const legacy = replay(recordingOf(old, 1));
  assert.equal(legacy.state.view, 'topdown');
  assert.notEqual(legacy.digest, replay(recordingOf(old)).digest, 'format 2 reads the toggles as the cycle and ends elsewhere');
  assert.deepEqual(checkRecording(recordingOf(old, 1)), []);
  assert.match(checkRecording(recordingOf(old, RECORDING_FORMAT + 1))[0]!, /format/);
});

test('saves carry any of the three views, and a save made before the chase view loads', () => {
  const { project: p, state } = bootFromDisk();
  for (const view of VIEW_ORDER) {
    state.view = view;
    const wire = JSON.parse(JSON.stringify(saveGame(state, p)));
    assert.equal(wire.view, view);
    assert.equal(loadGame(wire, p, state.map).view, view);
  }
  // A save as an earlier version wrote it: the view is one of the two names it knew.
  for (const view of ['topdown', 'firstperson'] as const) {
    state.view = view;
    const wire = JSON.parse(JSON.stringify(saveGame(state, p)));
    wire.view = view;
    assert.equal(loadGame(wire, p, state.map).view, view);
  }
  const wire = JSON.parse(JSON.stringify(saveGame(state, p)));
  wire.view = 'overhead';
  assert.throws(() => loadGame(wire, p, state.map), (e: unknown) => e instanceof SaveError && e.reasons.some(m => /view 'overhead'/.test(m)));
});

// ---- A battle in all three presentations ----

const W = 240;
const H = 160;
function startBattle(view: ViewMode): GameState {
  const state = game();
  const kit = state.battleData!;
  state.party = [createCreature(kit.species['mistling']!, 6, 3, kit.moves)];
  state.view = view;
  state.field.values.fill(0.7);
  assert.ok(beginBattle(state, { species: 'cindrel', level: 7 }, 'wild'));
  state.events.length = 0;
  return state;
}

function playBattle(view: ViewMode, switches: readonly (readonly [number, Partial<Intent>])[] = []): { events: string; end: string } {
  const state = startBattle(view);
  const session = createBattleSession(() => state);
  const frame = createFrame(W, H);
  const told: SimEvent[] = [];
  for (let i = 0; i < 400 && state.battle !== null && state.battle.phase !== 'ended'; i++) {
    const legal = legalActions(state.battle, 0);
    const action = legal.find(a => a.kind === 'move' || a.kind === 'scramble') ?? legal.find(a => a.kind === 'switch') ?? legal[0]!;
    const before = JSON.stringify(state.battle);
    session.draw(frame);
    assert.equal(JSON.stringify(state.battle), before, 'drawing leaves the battle as it was');
    const change = switches.find(([at]) => at === i)?.[1] ?? {};
    step(state, { ...IDLE, ...change, battle: action }, DT);
    told.push(...state.events.splice(0, state.events.length).filter(e => e.type === 'battle-turn'));
  }
  assert.equal(state.battle?.phase, 'ended');
  return { events: JSON.stringify(told), end: viewless(state) };
}

test('a staged battle in chase gives the same event list and the same end as from above and from the player\'s eyes', () => {
  const flat = playBattle('topdown');
  const chase = playBattle('chase');
  const ground = playBattle('firstperson');
  assert.ok(flat.events.length > 200);
  assert.equal(chase.events, flat.events);
  assert.equal(ground.events, flat.events);
  assert.equal(chase.end, flat.end);
  // Switching through every view during the battle changes the staging and nothing else.
  const cycled = playBattle('topdown', [[1, { toggleView: true }], [3, { toggleView: true }], [5, { toggleView: true }], [7, { setView: 'chase' }], [9, { setView: 'firstperson' }]]);
  assert.equal(cycled.events, flat.events);
  assert.equal(cycled.end, flat.end);
});

test('the chase staging shows both creatures, differs from the first-person staging, and the plates and box sit over it', () => {
  const state = startBattle('chase');
  const scene = battleScene(openBattleScreen(state), state, W, H);
  const chase = createFrame(W, H);
  drawStagedBattle(chase, scene, state);
  const ground = createFrame(W, H);
  drawStagedBattle(ground, scene, { ...state, view: 'firstperson' });
  assert.notDeepEqual(chase.data, ground.data, 'a different camera');
  const without = (side: 'foe' | 'own'): Frame => {
    const f = createFrame(W, H);
    drawStagedBattle(f, { ...scene, [side]: scene[side] && { ...scene[side]!, vigor: 0 } }, state);
    return f;
  };
  const differs = (a: Frame, b: Frame): number => {
    let n = 0;
    for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) n++;
    return n;
  };
  assert.ok(differs(chase, without('foe')) > 40 && differs(chase, without('own')) > 40, 'each creature is on the frame');
  const l = battleLayout(W, H);
  const flat = createFrame(W, H);
  createBattleSession(() => ({ ...state, view: 'topdown' })).draw(flat);
  const px = (f: Frame, x: number, y: number): string => [...f.data.slice((y * W + x) * 4, (y * W + x) * 4 + 3)].join(',');
  assert.equal(px(chase, l.message.x + 1, l.message.y + 1), px(flat, l.message.x + 1, l.message.y + 1), 'the box edge is the same');
  // The session draws the chase staging for a chase game and the flat screen from above.
  const viaSession = createFrame(W, H);
  createBattleSession(() => state).draw(viaSession);
  assert.deepEqual(viaSession.data, chase.data);
});

test('from the chase camera the boards stand above the message box and in front of the camera, and a wall pulls them in', () => {
  const state = startBattle('chase');
  for (const [w, h] of [[240, 160], [320, 200]] as const) {
    const cam = chaseCamera(state, {}, h);
    const s = stageOf(state, w, h, cam);
    assert.ok(s.foe.depth > s.own.depth && s.own.depth >= 1.2);
    // A board's feet, seen from the chase eye, clear the message box: depth from the camera is the board's depth plus the boom.
    const feet = h / 2 + cam.shift + (cam.eye.height * h) / (s.own.depth + cam.back);
    assert.ok(feet <= battleLayout(w, h).message.y, `the feet clear the box at ${w}x${h} (${feet} against ${battleLayout(w, h).message.y})`);
  }
  // Against a wall the camera is at the player and the staging is the first-person staging.
  state.player.x = 1.2;
  state.player.y = 18.5;
  state.player.angle = 0;
  const cam = chaseCamera(state, {}, 200);
  assert.equal(cam.back, 0);
  assert.deepEqual(stageOf(state, 320, 200, cam), stageOf(state, 320, 200));
});

// ---- Input ----

test('the number keys choose a view directly, once per press, and V steps through them', () => {
  const listeners = new Map<string, (e: unknown) => void>();
  (globalThis as unknown as { HTMLInputElement?: unknown }).HTMLInputElement ??= class {};
  (globalThis as unknown as { HTMLTextAreaElement?: unknown }).HTMLTextAreaElement ??= class {};
  const window = { addEventListener: (t: string, l: (e: unknown) => void) => void listeners.set(t, l), removeEventListener: () => undefined };
  const keyboard = createKeyboard(window as unknown as Window);
  const press = (code: string, repeat = false) => listeners.get('keydown')!({ code, repeat, target: null, preventDefault: () => undefined });
  assert.deepEqual(viewKeys(), { Digit1: 'topdown', Numpad1: 'topdown', Digit2: 'chase', Numpad2: 'chase', Digit3: 'firstperson', Numpad3: 'firstperson' });
  assert.equal(keyboard.read('topdown').setView, undefined, 'nothing is chosen unless a key is pressed');
  assert.equal('setView' in keyboard.read('topdown'), false, 'and no field is written then');
  press('Digit2');
  assert.equal(keyboard.read('topdown').setView, 'chase');
  assert.equal(keyboard.read('topdown').setView, undefined, 'reported once');
  press('Numpad3');
  assert.equal(keyboard.read('chase').setView, 'firstperson');
  press('Digit1', true);
  assert.equal(keyboard.read('chase').setView, undefined, 'a held key does not repeat');
  keyboard.requestView('topdown');
  assert.equal(keyboard.read('chase').setView, 'topdown');
  press('KeyV');
  const v = keyboard.read('chase');
  assert.equal(v.toggleView, true);
  assert.equal(v.setView, undefined);
  keyboard.dispose();
  // Merged with other devices the choice survives, and an empty merge is still IDLE.
  assert.equal(mergeIntents({ ...IDLE, setView: 'chase' }, { ...IDLE, axisX: 1 }).setView, 'chase');
  assert.deepEqual(mergeIntents(), IDLE);
  assert.equal('setView' in mergeIntents({ ...IDLE, axisX: 1 }), false);
});

test('chase uses the first-person keys: one table steers both, saved bindings stay whole, and the number keys cannot be bound', () => {
  assert.deepEqual(VIEW_IDS, ['topdown', 'firstperson']);
  assert.deepEqual(VIEW_ORDER.map(schemeOf), ['topdown', 'firstperson', 'firstperson']);
  const held = new Set(['KeyW', 'KeyD', 'KeyQ']);
  assert.deepEqual(axesFor(held, 'chase'), axesFor(held, 'firstperson'));
  assert.deepEqual(axesFor(held, 'chase'), { axisX: 1, axisY: -1, turn: -1 });
  assert.notDeepEqual(axesFor(held, 'topdown'), axesFor(held, 'chase'));
  // Bindings saved by an earlier version, with the two tables it had, parse without a note.
  const parsed = parseBindings(JSON.parse(JSON.stringify(DEFAULT_BINDINGS)));
  assert.deepEqual(parsed.notes, []);
  assert.deepEqual(parsed.bindings, DEFAULT_BINDINGS);
  for (const key of ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'KeyV']) assert.ok(RESERVED_KEYS.includes(key), key);
  assert.match(rebind(DEFAULT_BINDINGS, 'firstperson', 'forward', 'Digit2').note ?? '', /reserved/);
  assert.equal(ACTIONS.firstperson.length, 9);
});

test('the pad turns and the touch stick looks and sprints in chase as in first person', () => {
  const pad = (axes: number[]): PadLike => ({ axes, buttons: Array.from({ length: 16 }, () => ({ pressed: false })) });
  const input = createGamepad(() => [pad([0, 0, 0.8, 0])]);
  assert.equal(input.read('chase').turn, input.read('firstperson').turn);
  assert.ok(input.read('chase').turn > 0.5);
  assert.equal(input.read('topdown').turn, 0);
  const touch = createTouchState();
  touch.down(1, 40, 100, 400);
  touch.move(1, 40 + 56, 100);
  touch.down(2, 300, 100, 400);
  touch.move(2, 350, 100);
  const a = touch.read('chase');
  assert.ok(a.look! > 0 && a.sprint === true);
  touch.move(2, 400, 100);
  const b = createTouchState();
  b.down(1, 40, 100, 400);
  b.move(1, 40 + 56, 100);
  b.down(2, 300, 100, 400);
  b.move(2, 350, 100);
  const c = b.read('firstperson');
  assert.deepEqual({ ...a, look: a.look }, { ...c, look: c.look });
  const t = createTouchState();
  t.down(1, 40, 100, 400);
  t.move(1, 40 + 56, 100);
  assert.equal(t.read('topdown').sprint, false);
  // The one button on the screen steps through the views: a tap is one toggleView, the cycle's step.
  t.tapToggle();
  assert.equal(t.read('chase').toggleView, true);
});

// ---- Settings, comfort, words ----

test('settings keep a default view of any of the three, fall back with a note for anything else, and the player reads it', () => {
  const memory = new Map<string, string>();
  const open = () => ({ getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) });
  const store = createSettingsStore(open, () => false);
  assert.equal(store.get().defaultView, 'topdown');
  for (const view of VIEW_ORDER) {
    store.update({ defaultView: view });
    const again = createSettingsStore(open, () => false);
    assert.equal(again.get().defaultView, view);
    assert.deepEqual(again.notes(), []);
    assert.equal(viewFromSettings([...memory.values()][0]!), view);
  }
  memory.set([...memory.keys()][0]!, JSON.stringify({ defaultView: 'overhead' }));
  const bad = createSettingsStore(open, () => false);
  assert.equal(bad.get().defaultView, 'topdown');
  assert.ok(bad.notes().some(n => /defaultView/.test(n)));
  // Settings saved before the setting existed load with the default.
  memory.set([...memory.keys()][0]!, JSON.stringify({ volume: 0.5 }));
  const older = createSettingsStore(open, () => false);
  assert.equal(older.get().defaultView, 'topdown');
  assert.equal(older.get().volume, 0.5);
  assert.equal(viewFromSettings(null), null);
  assert.equal(viewFromSettings('not json'), null);
  assert.equal(viewFromSettings('{"defaultView":"chase"}'), 'chase');
});

test('comfort: chase takes the field of view and the fixed horizon, never a bob, and the other views are as they were', () => {
  const frame = { height: 200 };
  const state = (view: string) => ({ view, player: { walk: 0.7 } });
  const wide = { ...DEFAULT_COMFORT, reducedMotion: false, fov: 90, headBob: true };
  const chase = comfortViewOptions(wide, state('chase'), frame);
  assert.ok(chase.plane !== undefined && chase.plane > 0.66);
  assert.equal(chase.horizonShift, undefined, 'no head bob in the chase view');
  assert.equal(chase.fixedHorizon, undefined);
  assert.equal(comfortViewOptions({ ...wide, fixedHorizon: true }, state('chase'), frame).fixedHorizon, true);
  assert.equal(comfortViewOptions({ ...wide, fixedHorizon: true }, state('chase'), frame).horizonShift, undefined);
  assert.ok(comfortViewOptions(wide, state('firstperson'), frame).horizonShift !== undefined, 'first person still bobs');
  assert.equal(comfortViewOptions(wide, state('firstperson'), frame).fixedHorizon, undefined);
  assert.deepEqual(comfortViewOptions(wide, state('topdown'), frame), { reducedMotion: false });
  assert.deepEqual(comfortViewOptions({ ...DEFAULT_COMFORT, reducedMotion: true }, state('chase'), frame), { reducedMotion: true });
  // The field of view changes the picture.
  const s = game();
  s.view = 'chase';
  s.field.values.fill(1);
  const a = createFrame(160, 100);
  const b = createFrame(160, 100);
  drawChase(s, a, comfortViewOptions({ ...DEFAULT_COMFORT, reducedMotion: false }, s, a));
  drawChase(s, b, comfortViewOptions({ ...DEFAULT_COMFORT, reducedMotion: false, fov: 95 }, s, b));
  assert.notDeepEqual(a.data, b.data);
});

test('the labels of the views and the switch are in the interface tables in English and Spanish', () => {
  const keys = interfaceKeys();
  for (const view of VIEW_ORDER) assert.ok(keys.includes(`view.${view}`) && INTERFACE_TABLES.es![`view.${view}`], view);
  assert.ok(keys.includes('view.switchTo') && INTERFACE_TABLES.es!['view.switchTo']);
  assert.deepEqual(Object.keys(INTERFACE_TABLES.es!).sort(), [...keys].sort(), 'every English key has its Spanish text and no more');
  try {
    setLanguage('en');
    assert.equal(viewLabel('chase'), 'Chase');
    assert.equal(switchViewLabel('firstperson'), 'Switch to first person');
    setLanguage('es');
    assert.equal(viewLabel('chase'), 'Cámara trasera');
    assert.equal(switchViewLabel('topdown'), 'Cambiar a desde arriba');
    assert.notEqual(viewLabel('chase'), 'Chase');
  } finally {
    setLanguage('en');
  }
});

// ---- Over the picture: the display and the stage pulse ----

test('the chase display is the first-person display without the held tool and the reticle, and it follows the reveal', () => {
  const state = game();
  state.view = 'chase';
  state.field.values.fill(1);
  const bare = createFrame(320, 200);
  drawChase(state, bare);
  const chase = createFrame(320, 200);
  drawChase(state, chase);
  const layout = drawChaseHud(chase, state);
  const ground = createFrame(320, 200);
  drawFirstPerson(state, ground);
  const groundLayout = drawHud(ground, state);
  const l = hudLayout(320, 200);
  assert.deepEqual({ ...layout, target: null }, { ...(({ tool: _t, reticle: _r, ...rest }) => rest)(groundLayout), target: null });
  // The compass, the corner map and the region's name are drawn.
  const changed = (a: Frame, b: Frame, r: { x: number; y: number; width: number; height: number }): number => {
    let n = 0;
    for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) {
      const i = (y * a.width + x) * 4;
      if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) n++;
    }
    return n;
  };
  assert.ok(changed(chase, bare, l.compass) > 20 && changed(chase, bare, l.minimap) > 100 && changed(chase, bare, l.region) > 20);
  // No held tool: the corner where first person draws it is untouched. No reticle: the middle of the frame is untouched.
  assert.equal(changed(chase, bare, l.tool), 0);
  assert.equal(changed(chase, bare, { x: 160 - 12, y: 100 - 12, width: 24, height: 24 }), 0);
  assert.ok(changed(ground, (() => { const f = createFrame(320, 200); drawFirstPerson(state, f); return f; })(), l.tool) > 100, 'first person does draw its tool there');
  // In unknown ground the display is exactly gray.
  const unknown = game();
  unknown.view = 'chase';
  const gray = createFrame(320, 200);
  drawChase(unknown, gray);
  drawChaseHud(gray, unknown);
  for (let i = 0; i < gray.data.length; i += 4) assert.equal(Math.max(gray.data[i]!, gray.data[i + 1]!, gray.data[i + 2]!) - Math.min(gray.data[i]!, gray.data[i + 1]!, gray.data[i + 2]!), 0);
});

test('the stage pulse draws from the chase camera: it changes the ground in front of it, and gray stays gray', () => {
  const state = game();
  state.view = 'chase';
  state.player.x = 30.5;
  state.player.y = 18.5;
  state.player.angle = Math.PI / 2;
  const moments = createMoments();
  noteStrong(moments, { x: 30.5, y: 22.5, hue: 128, kind: 'beacon' });
  advanceMoments(moments, 0.3);
  const before = createFrame(320, 200);
  drawChase(state, before);
  const after = createFrame(320, 200);
  after.data.set(before.data);
  drawMoments(state, after, moments, {});
  let changed = 0;
  for (let i = 0; i < before.data.length; i += 4) if (before.data[i] !== after.data[i]) changed++;
  assert.ok(changed > 200, `${changed} pixels changed`);
  // Unexplored ground: the pulse is white, so gray stays gray.
  for (let i = 0; i < after.data.length; i += 4) assert.equal(Math.max(after.data[i]!, after.data[i + 1]!, after.data[i + 2]!) - Math.min(after.data[i]!, after.data[i + 1]!, after.data[i + 2]!), 0);
});

test('the stage marks and the thinner mist apply in the chase view, and with them off the picture is byte for byte the plain one', () => {
  const at = (level: number, options?: Parameters<typeof drawChase>[2]): Frame => {
    const state = game();
    state.field.values.fill(level);
    state.player.x = 30.5;
    state.player.y = 20;
    state.player.angle = Math.PI / 2;
    state.time = 4;
    const frame = createFrame(160, 100);
    drawChase(state, frame, options);
    return frame;
  };
  for (const level of [0.02, 0.25, 0.5, 0.72, 0.95]) {
    const plain = at(level);
    for (const off of [{}, { access: {} }, { access: { cues: false, thinMist: false } }, { access: undefined }]) assert.deepEqual(at(level, off).data, plain.data, `level ${level} with ${JSON.stringify(off)}`);
  }
  assert.equal(accessOptions({ highContrast: false, stageCues: false }), undefined);
  // Marks: more pixels at an extreme luminance on the ground than without them, in every stage but the unseen.
  const extremes = (f: Frame): number => {
    let n = 0;
    for (let y = 60; y < 100; y++) for (let x = 0; x < 160; x++) {
      if (x >= 55 && x < 105) continue; // the figure's columns
      const i = (y * 160 + x) * 4;
      if (isMarkLuma(grayscale([f.data[i]! / 255, f.data[i + 1]! / 255, f.data[i + 2]! / 255])[0])) n++;
    }
    return n;
  };
  for (const level of [0.25, 0.5, 0.72, 0.95]) assert.ok(extremes(at(level, { access: { cues: true } })) > extremes(at(level)) + 20, `marks at ${level}`);
  assert.deepEqual(at(0.02, { access: { cues: true } }).data, at(0.02).data, 'an unseen place has no marks');
  assert.notDeepEqual(at(0.3, { access: { thinMist: true } }).data, at(0.3).data, 'thinner mist changes the picture');
});

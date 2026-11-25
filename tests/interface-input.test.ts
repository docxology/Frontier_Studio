// Interface actions (src/input/interface.ts): one notion of up, down, left, right, accept, back and menu
// that keyboard, gamepad and touch all make, and that the pause menu, the battle screen and the dialogue
// box take. The keyboard's own paths are untouched; here its table is pinned to the menu's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NO_DIRECTIONS, NO_UI, PAD_UI, STICK_OFF, STICK_ON, UI_ACTIONS, UI_KEYS, UI_REPEAT_DELAY, UI_REPEAT_INTERVAL, anyUi, createUiPulses, mergeUi, padLevels, pulseStep, routeUi, stickDirections, uiFromKeys,
  type UiAction, type UiContext, type UiHeld,
} from '../src/input/interface.ts';
import { createGamepad, type PadLike } from '../src/input/gamepad.ts';
import { TOUCH_DEFAULTS, TOUCH_UI_BUTTONS, createTouchState } from '../src/input/touch.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { createBattleSession } from '../src/ui/battle-session.ts';
import { NO_INPUT, openDialogue, stepDialogue } from '../src/ui/dialogue.ts';
import { MENU_BUTTONS, MENU_KEYS, MENU_OPEN_KEYS, REPEAT_DELAY, REPEAT_INTERVAL, createScreen, menuOpen, openMenu, stepMenu, topScreen, STAY, CLOSE, type MenuInput } from '../src/ui/menu.ts';
import { bootFromDisk } from './support/project.ts';

const DT = 1 / 60;
const only = (...actions: UiAction[]): UiHeld => ({ ...NO_UI, ...Object.fromEntries(actions.map(a => [a, true])) });
const pad = (axes: number[] = [0, 0, 0, 0], pressed: number[] = []): PadLike => ({ axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) });

// ---- Keyboard ------------------------------------------------------------------------------

test('the keyboard table agrees with the menu: the same keys, the same buttons, and the same keys open the menu', () => {
  const asMenu = (held: UiHeld): MenuInput => routeUi(held, { battle: false, menu: true, dialogue: false }).menu;
  for (const [code, button] of Object.entries(MENU_KEYS)) {
    const got = asMenu(uiFromKeys([code]));
    assert.equal(got[button], true, `${code} is ${button}`);
    assert.deepEqual(MENU_BUTTONS.filter(b => got[b]), [button], `${code} is only ${button}`);
  }
  assert.deepEqual(Object.keys(UI_KEYS).sort(), Object.keys(MENU_KEYS).sort(), 'no key more or fewer');
  for (const code of MENU_OPEN_KEYS) assert.equal(uiFromKeys([code]).menu, true, `${code} opens the menu`);
  for (const code of Object.keys(UI_KEYS)) if (!MENU_OPEN_KEYS.includes(code)) assert.equal(uiFromKeys([code]).menu, false);
  assert.deepEqual(uiFromKeys(['KeyF', 'ShiftLeft']), NO_UI, 'other keys are nothing');
  assert.deepEqual(uiFromKeys(['ArrowUp', 'KeyD', 'Enter']), only('up', 'right', 'accept'));
});

test('merging ORs the actions', () => {
  assert.deepEqual(mergeUi(), NO_UI);
  assert.deepEqual(mergeUi(only('up'), only('accept'), NO_UI), only('up', 'accept'));
  assert.equal(anyUi(NO_UI), false);
  assert.equal(anyUi(only('menu')), true);
  assert.deepEqual(UI_ACTIONS.length, 7);
});

// ---- Edges and repeats ---------------------------------------------------------------------

test('the repeat timing is the menu\'s own', () => {
  assert.equal(UI_REPEAT_DELAY, REPEAT_DELAY);
  assert.equal(UI_REPEAT_INTERVAL, REPEAT_INTERVAL);
});

test('a press pulses once; a direction repeats after the delay and then every interval; the others never repeat', () => {
  const run = (repeats: boolean, dt: number, seconds: number): number[] => {
    let held = -1;
    const at: number[] = [];
    for (let i = 0, t = 0; t < seconds; i++, t = i * dt) {
      const r = pulseStep(held, true, dt, repeats);
      held = r.heldFor;
      if (r.pulse) at.push(Math.round(t * 1000) / 1000);
    }
    return at;
  };
  assert.deepEqual(run(false, DT, 2), [0], 'accept: one pulse however long held');
  const dir = run(true, DT, 1);
  assert.equal(dir[0], 0);
  assert.ok(Math.abs(dir[1]! - UI_REPEAT_DELAY) <= 2 * DT, `first repeat near ${UI_REPEAT_DELAY}, got ${dir[1]}`);
  for (let i = 2; i < dir.length; i++) assert.ok(Math.abs(dir[i]! - dir[i - 1]! - UI_REPEAT_INTERVAL) <= 2 * DT, 'then one each interval');
  assert.ok(dir.length >= 7);
  // A coarse step cannot skip a repeat: one long step across several intervals still pulses once, and the count follows the time.
  const coarse = run(true, 0.25, 2);
  assert.deepEqual(coarse.slice(0, 2), [0, 0.5]);
  // Letting go resets: the next press pulses at once.
  assert.deepEqual(pulseStep(0.7, false, DT, true), { heldFor: -1, pulse: false });
  assert.deepEqual(pulseStep(-1, true, DT, true), { heldFor: 0, pulse: true });
});

test('the pulse tracker keeps each action apart and forgets on reset', () => {
  const p = createUiPulses();
  assert.deepEqual(p.step(only('up', 'accept'), DT), only('up', 'accept'));
  assert.deepEqual(p.step(only('up', 'accept'), DT), NO_UI);
  assert.deepEqual(p.step(only('accept'), DT), NO_UI);
  assert.deepEqual(p.step(only('up', 'accept'), DT), only('up'), 'up pulses again after being let go; accept is still held');
  p.reset();
  assert.deepEqual(p.step(only('accept'), DT), only('accept'));
});

// ---- Stick and pad -------------------------------------------------------------------------

test('a stick gives the one direction it leans on, with a gap between starting and ending so it does not flicker', () => {
  assert.deepEqual(stickDirections(0, 0), NO_DIRECTIONS);
  assert.deepEqual(stickDirections(1, 0), { ...NO_DIRECTIONS, right: true });
  assert.deepEqual(stickDirections(-1, 0.2), { ...NO_DIRECTIONS, left: true });
  assert.deepEqual(stickDirections(0.1, -0.9), { ...NO_DIRECTIONS, up: true });
  assert.deepEqual(stickDirections(0, 0.9), { ...NO_DIRECTIONS, down: true });
  assert.deepEqual(stickDirections(0.8, 0.7), { ...NO_DIRECTIONS, right: true }, 'a diagonal picks the stronger axis');
  const between = (STICK_ON + STICK_OFF) / 2;
  assert.deepEqual(stickDirections(between, 0), NO_DIRECTIONS, 'not enough to start');
  assert.deepEqual(stickDirections(between, 0, { ...NO_DIRECTIONS, right: true }), { ...NO_DIRECTIONS, right: true }, 'enough to carry on');
  assert.deepEqual(stickDirections(STICK_OFF - 0.01, 0, { ...NO_DIRECTIONS, right: true }), NO_DIRECTIONS);
  assert.deepEqual(stickDirections(Number.NaN, Number.POSITIVE_INFINITY).left, false, 'garbage is not a direction');
});

test('a pad: A accepts, B goes back, Start opens the menu, the d-pad and the stick move', () => {
  assert.deepEqual(padLevels(pad()), NO_UI);
  assert.deepEqual(padLevels(pad([0, 0], [PAD_UI.accept])), only('accept'));
  assert.deepEqual(padLevels(pad([0, 0], [PAD_UI.back])), only('back'));
  assert.deepEqual(padLevels(pad([0, 0], [PAD_UI.menu])), only('menu'));
  assert.deepEqual(padLevels(pad([0, 0], [PAD_UI.up, PAD_UI.left])), only('up', 'left'));
  assert.deepEqual(padLevels(pad([0, 1])), only('down'));
  assert.deepEqual(padLevels(pad([-1, 0])), only('left'));
  assert.deepEqual(padLevels({ axes: [], buttons: [] }), NO_UI, 'a pad with fewer inputs is not an error');
});

test('the gamepad gives pulses from a pad, nothing without one, and its movement intent is as before', () => {
  let current: PadLike | null = null;
  const g = createGamepad(() => [null, current]);
  assert.deepEqual(g.readUi(DT), NO_UI);
  current = pad([0, 0], [PAD_UI.accept]);
  assert.deepEqual(g.readUi(DT), only('accept'));
  assert.deepEqual(g.readUi(DT), NO_UI, 'held A is one press');
  current = pad([0, 0]);
  g.readUi(DT);
  current = pad([0, 0], [PAD_UI.accept]);
  assert.deepEqual(g.readUi(DT), only('accept'), 'and a new press is another');
  // A stick held right repeats; the d-pad too.
  current = pad([1, 0]);
  const rights = Array.from({ length: 60 }, () => g.readUi(DT).right).filter(Boolean).length;
  assert.ok(rights >= 4 && rights <= 9, `about one press and a few repeats in a second, got ${rights}`);
  // A thumb drifting across the start line does not flicker.
  const slow = createGamepad(() => [pad([(STICK_ON + STICK_OFF) / 2, 0])]);
  assert.equal(slow.readUi(DT).right, false);
  const lean = createGamepad(() => [current]);
  current = pad([STICK_ON + 0.1, 0]);
  assert.equal(lean.readUi(DT).right, true);
  current = pad([(STICK_ON + STICK_OFF) / 2, 0]);
  lean.readUi(DT);
  assert.equal(createUiPulses().step(padLevels(current, { ...NO_DIRECTIONS, right: true }), DT).right, true);
  current = null;
  assert.deepEqual(g.readUi(DT), NO_UI);
  assert.deepEqual(g.read('topdown'), IDLE);
});

// ---- Touch ---------------------------------------------------------------------------------

test('touch has OK, Back and Menu buttons, and a tap shorter than one read still counts once', () => {
  assert.deepEqual(TOUCH_UI_BUTTONS.map(b => b.action), ['accept', 'back', 'menu']);
  const s = createTouchState();
  s.pressUi('accept');
  s.releaseUi('accept');
  assert.deepEqual(s.readUi(DT), only('accept'));
  assert.deepEqual(s.readUi(DT), NO_UI);
  s.pressUi('back');
  assert.deepEqual(s.readUi(DT), only('back'));
  assert.deepEqual(s.readUi(DT), NO_UI, 'held is one press');
  s.releaseUi('back');
  s.readUi(DT);
  s.pressUi('menu');
  assert.deepEqual(s.readUi(DT), only('menu'));
});

test('the touch pad gives the four directions in the interface, and the movement intent is unchanged by the buttons', () => {
  const R = TOUCH_DEFAULTS.radius;
  const cases: Array<[number, number, UiAction]> = [[R, 0, 'right'], [-R, 0, 'left'], [0, R, 'down'], [0, -R, 'up']];
  for (const [dx, dy, action] of cases) {
    const s = createTouchState();
    s.down(1, 100, 100, 400);
    s.move(1, 100 + dx, 100 + dy);
    assert.deepEqual(s.readUi(DT), only(action));
  }
  const s = createTouchState();
  s.down(1, 100, 100, 400);
  s.move(1, 100 + R * 0.3, 100);
  assert.deepEqual(s.readUi(DT), NO_UI, 'a small push is not a direction');
  const before = createTouchState();
  const after = createTouchState();
  for (const t of [before, after]) { t.down(1, 100, 100, 400); t.move(1, 150, 120); }
  after.pressUi('accept');
  after.readUi(DT);
  assert.deepEqual(after.read('topdown'), before.read('topdown'));
});

// ---- Routing -------------------------------------------------------------------------------

test('each step\'s pulses go to the one place that takes them', () => {
  const none: UiContext = { battle: false, menu: false, dialogue: false };
  const idle = routeUi(NO_UI, none);
  assert.deepEqual([idle.openMenu, idle.advance, idle.interact], [false, false, false]);
  // In the world: accept interacts, menu opens the pause menu, directions and back are nothing.
  assert.equal(routeUi(only('accept'), none).interact, true);
  assert.equal(routeUi(only('menu'), none).openMenu, true);
  assert.deepEqual(routeUi(only('up', 'back'), none), idle);
  // With a dialogue box open accept advances it and nothing else happens.
  const talk = routeUi(only('accept', 'menu'), { ...none, dialogue: true });
  assert.deepEqual([talk.advance, talk.interact, talk.openMenu], [true, false, false]);
  // With the pause menu open it gets the buttons; menu closes it like back; the menu does not open twice.
  const menu = routeUi(only('up', 'accept'), { ...none, menu: true });
  assert.deepEqual([menu.menu.up, menu.menu.confirm, menu.menu.cancel, menu.openMenu], [true, true, false, false]);
  assert.equal(routeUi(only('menu'), { ...none, menu: true }).menu.cancel, true);
  assert.equal(routeUi(only('back'), { ...none, menu: true }).menu.cancel, true);
  // A battle takes everything and the world gets none of it.
  const fight = routeUi(only('down', 'accept', 'menu'), { ...none, battle: true, menu: true, dialogue: true });
  assert.deepEqual([fight.battle.down, fight.battle.confirm, fight.battle.cancel, fight.interact, fight.advance, fight.openMenu], [true, true, true, false, false, false]);
  assert.deepEqual(fight.menu, { up: false, down: false, left: false, right: false, confirm: false, cancel: false });
});

// ---- The consumers -------------------------------------------------------------------------

test('a pad drives the dialogue box: accept finishes the typing, turns the page, and closes it', () => {
  const box = openDialogue(['One.', 'Two.'], 200);
  const pulses = createUiPulses();
  const stepPad = (accept: boolean): void => {
    const ui = routeUi(pulses.step(accept ? only('accept') : NO_UI, DT), { battle: false, menu: false, dialogue: true });
    stepDialogue(box, ui.advance ? { advance: true } : NO_INPUT, DT);
  };
  stepPad(false);
  assert.ok(box.shown < 4);
  stepPad(true);
  assert.equal(box.shown, 4, 'one press finishes the typing');
  stepPad(true);
  assert.equal(box.page, 0, 'held is the same press');
  stepPad(false);
  stepPad(true);
  assert.equal(box.page, 1);
  stepPad(false);
  stepPad(true);
  stepPad(false);
  stepPad(true);
  assert.equal(box.closed, true);
});

test('a pad drives a menu: directions move the cursor, accept chooses, back leaves', () => {
  let chosen = '';
  const root = createScreen({ title: 'Root', items: ['a', 'b', 'c'].map(label => ({ label, onConfirm: () => { chosen = label; return label === 'c' ? CLOSE : STAY; } })) });
  const stack = openMenu(root);
  const pulses = createUiPulses();
  const send = (...actions: UiAction[]): void => {
    stepMenu(stack, routeUi(pulses.step(only(...actions), DT), { battle: false, menu: true, dialogue: false }).menu, DT);
    stepMenu(stack, { up: false, down: false, left: false, right: false, confirm: false, cancel: false }, DT);
    pulses.step(NO_UI, DT);
  };
  send('down');
  assert.equal(topScreen(stack)!.cursor, 1);
  send('down');
  send('up');
  assert.equal(topScreen(stack)!.cursor, 1);
  send('accept');
  assert.equal(chosen, 'b');
  send('back');
  assert.equal(menuOpen(stack), false, 'back on the first screen leaves the menu');
});

/** The starter in a wild battle with the session watching it. */
function battleSession(): { state: GameState; session: ReturnType<typeof createBattleSession> } {
  const { state } = bootFromDisk();
  assert.ok(beginBattle(state, { species: 'fernwick', level: 4 }));
  state.events.length = 0;
  return { state, session: createBattleSession(() => state) };
}

test('a pad fights a whole battle through the session, with no key pressed, and leaves it', () => {
  const { state, session } = battleSession();
  const bus = (): void => { for (const e of state.events.splice(0)) if (e.type === 'battle-turn') session.feed(e); };
  const pulses = createUiPulses();
  let toggle = false;
  let steps = 0;
  for (; steps < 60 * 400 && state.battle !== null; steps++) {
    toggle = !toggle; // A pressed and released on alternate steps
    const ui = routeUi(pulses.step(toggle ? only('accept') : NO_UI, DT), { battle: session.active, menu: false, dialogue: false });
    session.device(ui.battle);
    step(state, session.shape(IDLE, DT), DT);
    bus();
  }
  assert.equal(state.battle, null, `the battle ended and was left after ${steps} steps`);
  assert.ok(steps > 30, 'it took some playing');
});

test('a pad chooses in the battle menu with directions, and back does not leave a battle', () => {
  const { state, session } = battleSession();
  for (let i = 0; i < 400 && !(session.screen?.menu && session.screen.line === null); i++) {
    session.device(i % 2 ? { up: false, down: false, left: false, right: false, confirm: true, cancel: false } : { up: false, down: false, left: false, right: false, confirm: false, cancel: false });
    step(state, session.shape(IDLE, DT), DT);
  }
  const at = () => topScreen(session.screen!.menu!)!.cursor;
  const first = at();
  const press = (button: keyof MenuInput): void => {
    session.device({ up: false, down: false, left: false, right: false, confirm: false, cancel: false, [button]: true });
    session.shape(IDLE, DT);
    session.device({ up: false, down: false, left: false, right: false, confirm: false, cancel: false });
    session.shape(IDLE, DT);
  };
  press('down');
  assert.notEqual(at(), first, 'down moved the cursor');
  press('cancel');
  assert.ok(state.battle && session.screen?.menu, 'cancel on the first screen keeps the menu');
  assert.equal(at(), first, 'the menu is built again, with the cursor back at the top');
  // Buttons given while no battle is on do not wait around for the next one.
  const { state: calm, session: idle } = (() => { const s = bootFromDisk().state; return { state: s, session: createBattleSession(() => s) }; })();
  idle.device({ up: false, down: false, left: false, right: false, confirm: true, cancel: false });
  assert.deepEqual(idle.shape({ ...IDLE, axisX: 1 }, DT), { ...IDLE, axisX: 1 }, 'no battle: the intent passes through');
  beginBattle(calm, { species: 'fernwick', level: 4 });
  const out = idle.shape(IDLE, DT);
  assert.equal(out.battle, undefined, 'the stale press was dropped');
});

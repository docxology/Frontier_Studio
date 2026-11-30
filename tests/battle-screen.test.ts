// The battle screen: the presentation machine that plays the resolver's events back, the menus it
// opens, the layout, and the picture. None of it holds a rule: the simulation resolves, the screen tells.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { BattleEvent } from '../src/rules/battle.ts';
import { createCreature } from '../src/rules/creature.ts';
import { battleLayout, drawBattle, MENU_ROWS, type Rect } from '../src/render/battle.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { battleScene, feedBattle, LINE_HOLD, openBattleScreen, pagesOf, stepBattleScreen, waitingToLeave, type BattleOutput, type BattleScreen } from '../src/ui/battle.ts';
import { createBattleSession } from '../src/ui/battle-session.ts';
import { NO_MENU_INPUT, type MenuInput } from '../src/ui/menu.ts';
import { bootFromDisk } from './support/project.ts';

const DT = 1 / 60;
const press = (button: keyof MenuInput): MenuInput => ({ ...NO_MENU_INPUT, [button]: true });

const startWith = (party: [string, number][], foe: [string, number], kind: 'wild' | 'trainer' = 'wild'): GameState => {
  const state = bootFromDisk().state;
  const kit = state.battleData!;
  state.party = party.map(([id, level], i) => createCreature(kit.species[id]!, level, i + 1, kit.moves));
  assert.ok(beginBattle(state, { species: foe[0], level: foe[1] }, kind));
  state.events.length = 0;
  return state;
};

/** One frame of the screen's life, then the simulation's answer to what it asked for. Turn events are fed back to the screen. */
function frame(screen: BattleScreen, state: GameState, input: MenuInput = NO_MENU_INPUT): BattleOutput {
  const out = stepBattleScreen(screen, state, input, DT);
  if (out.battle || out.confirm) step(state, { ...IDLE, ...out }, DT);
  for (const e of state.events.splice(0, state.events.length)) if (e.type === 'battle-turn') feedBattle(screen, state, e.from, e.events);
  return out;
}

/** Play the screen until `done`, pressing confirm on a new frame whenever a menu is open (which picks the first enabled thing). */
function drive(screen: BattleScreen, state: GameState, done: () => boolean, limit = 60 * 120): number {
  let held = false;
  for (let i = 0; i < limit; i++) {
    if (done()) return i;
    const asking = screen.line === null && screen.menu !== null && state.battle !== null && state.battle.phase !== 'ended';
    held = asking && !held;
    frame(screen, state, held ? press('confirm') : NO_MENU_INPUT);
  }
  throw new Error('the screen did not get there');
}

const text = (screen: BattleScreen, state: GameState): string => (battleScene(screen, state, 240, 160).message?.lines ?? []).join(' ');

test('every resolver event is told exactly once, in the order the resolver gave it, across turns, a faint and a replacement', () => {
  const state = startWith([['mistling', 4], ['fernwick', 6]], ['cindrel', 9]);
  const told: BattleEvent[] = [];
  const screen = openBattleScreen(state, { onPlay: e => told.push(e) });
  const given: BattleEvent[] = [];
  // What the simulation produced is read off the turn events as the driver feeds them to the screen.
  let turns = 0;
  const spy = (): void => {
    for (const e of state.events) if (e.type === 'battle-turn') { turns++; given.push(...e.events); }
  };
  let held = false;
  for (let i = 0; i < 60 * 300 && !waitingToLeave(screen, state); i++) {
    const asking = screen.line === null && screen.menu !== null && state.battle!.phase !== 'ended';
    held = asking && !held;
    const out = stepBattleScreen(screen, state, held ? press('confirm') : NO_MENU_INPUT, DT);
    if (out.battle) step(state, { ...IDLE, battle: out.battle }, DT);
    spy();
    for (const e of state.events.splice(0, state.events.length)) if (e.type === 'battle-turn') feedBattle(screen, state, e.from, e.events);
  }
  assert.equal(state.battle!.phase, 'ended');
  assert.ok(turns >= 2 && given.length > 6, 'a battle of several turns');
  assert.ok(given.some(e => e.type === 'faint') && given.some(e => e.type === 'switch'), 'with a faint and a switch');
  assert.deepEqual(told, given, 'each event once, in order');
  assert.equal(screen.played, given.length);
  assert.equal(screen.queue.length, 0);
});

test('bars and levels change as the line that tells of them begins, never before', () => {
  const state = startWith([['fernwick', 25]], ['mistling', 3]);
  const foeVigor = (screen: BattleScreen) => screen.display.sides[1].party[screen.display.sides[1].active]!.vigor;
  let expected = 0;
  let screen: BattleScreen;
  const checked: string[] = [];
  screen = openBattleScreen(state, {
    onPlay: e => {
      assert.equal(foeVigor(screen), expected, `before ${e.type} the bar still shows the last told value`);
      checked.push(e.type);
      if (e.type === 'hit' && e.target === 1) expected = e.vigor;
      if (e.type === 'recoil' && e.side === 1) expected = e.vigor;
      if (e.type === 'faint' && e.side === 1) expected = 0;
    },
  });
  expected = foeVigor(screen);
  const start = expected;
  drive(screen, state, () => waitingToLeave(screen, state));
  assert.ok(checked.includes('hit') && checked.includes('faint'));
  assert.equal(foeVigor(screen), 0);
  assert.ok(start > 0);
  assert.ok(screen.display.sides[0].party[0]!.level >= 25);
});

test('lines are paced: typed at a fixed rate, held, then on; a confirm finishes the typing and then moves on', () => {
  const state = startWith([['mistling', 5]], ['brookit', 4]);
  const screen = openBattleScreen(state);
  stepBattleScreen(screen, state, NO_MENU_INPUT, DT);
  assert.ok(screen.line, 'the opening line is on');
  assert.match(text(screen, state), /unknown appears/);
  const typed = (line: string): number => pagesOf(line, battleLayout(240, 160).message.width).flat().join('').length;
  const total = typed(screen.line!.text);
  assert.ok(screen.line!.shown < total);
  let frames = 0;
  while (screen.line !== null && frames < 600) { stepBattleScreen(screen, state, NO_MENU_INPUT, DT); frames++; }
  assert.ok(frames * DT >= total / 40 + LINE_HOLD - 3 * DT, 'typed, then held');
  assert.ok(frames * DT < total / 40 + LINE_HOLD + 3 * DT);
  assert.ok(screen.menu !== null || screen.line === null);

  const quick = openBattleScreen(state);
  stepBattleScreen(quick, state, NO_MENU_INPUT, DT);
  stepBattleScreen(quick, state, press('confirm'), DT);
  assert.equal(quick.line!.shown, typed(quick.line!.text), 'a first press shows the whole line');
  stepBattleScreen(quick, state, NO_MENU_INPUT, DT);
  stepBattleScreen(quick, state, press('confirm'), DT);
  assert.equal(quick.line, null, 'a second press moves on');
});

test('the menu: Fight lists the moves with their uses, Switch the party, Run only in a wild battle; cancel goes back and never out', () => {
  const state = startWith([['fernwick', 12], ['mistling', 5]], ['brookit', 6]);
  const screen = openBattleScreen(state);
  while (screen.menu === null) frame(screen, state);
  const rows = () => battleScene(screen, state, 240, 160).menu!;
  assert.deepEqual(rows().rows.map(r => [r.label, r.enabled]), [['Fight', true], ['Switch', true], ['Run', true], ['Attune', true], ['Bag', false]]);
  assert.equal(rows().moreBelow || rows().moreAbove, false, 'the whole menu shows at once, nothing to scroll to');
  assert.match(text(screen, state), /Use one of its moves/);
  // Fight.
  frame(screen, state, press('confirm'));
  frame(screen, state);
  const fight = rows();
  assert.deepEqual(fight.rows.map(r => r.label), ['Nudge', 'Frond Lash', 'Coal Breath']);
  assert.deepEqual(fight.rows.map(r => r.right), ['35', '25', '15'], 'uses left at the right edge');
  assert.match(text(screen, state), /Power 35  Acc 100  Uses 35\/35/);
  frame(screen, state, press('cancel'));
  frame(screen, state);
  assert.equal(rows().rows[0]!.label, 'Fight', 'back to the first screen');
  frame(screen, state, press('cancel'));
  frame(screen, state);
  assert.equal(rows().rows[0]!.label, 'Fight', 'cancel on the first screen keeps it open');
  // Switch.
  frame(screen, state, press('down'));
  frame(screen, state);
  frame(screen, state, press('confirm'));
  frame(screen, state);
  const sw = rows();
  assert.deepEqual(sw.rows.map(r => [r.label, r.enabled]), [['Fernwick', false], ['Mistling', true]], 'the creature in play cannot be chosen');
  assert.ok(sw.rows.every(r => /^\d+\/\d+$/.test(r.right!)));
  frame(screen, state, press('down'));
  frame(screen, state);
  const out = frame(screen, state, press('confirm'));
  assert.deepEqual(out.battle, { kind: 'switch', to: 1 });
  assert.equal(screen.menu, null, 'the menu closes while the turn is asked for');
  assert.equal(state.battle!.turn, 2, 'and the simulation took the choice');

  // A trainer's battle cannot be run from, and its creatures cannot be attuned; a wild one allows both.
  const trainer = startWith([['mistling', 5]], ['brookit', 6], 'trainer');
  const t = openBattleScreen(trainer);
  while (t.menu === null) frame(t, trainer);
  assert.deepEqual(battleScene(t, trainer, 240, 160).menu!.rows.map(r => r.enabled), [true, false, false, false, false]);
});

test('Run, then the foe: a chosen action comes out once and the screen waits for the turn it caused', () => {
  const state = startWith([['mistling', 5]], ['brookit', 6]);
  const screen = openBattleScreen(state);
  while (screen.menu === null) frame(screen, state);
  frame(screen, state, press('down'));
  frame(screen, state);
  assert.equal(battleScene(screen, state, 240, 160).menu!.cursor, 2, 'the cursor skips Switch, which has no one to send');
  let asked = 0;
  const out = stepBattleScreen(screen, state, press('confirm'), DT);
  assert.deepEqual(out.battle, { kind: 'run' });
  asked++;
  for (let i = 0; i < 30; i++) if (stepBattleScreen(screen, state, NO_MENU_INPUT, DT).battle) asked++;
  assert.equal(asked, 1, 'asked for once, and no menu came back before the turn was told');
});

test('after a faint the next creature is chosen from the party, and cannot be put off', () => {
  const state = startWith([['mistling', 2], ['fernwick', 20]], ['cindrel', 22]);
  const screen = openBattleScreen(state);
  drive(screen, state, () => state.battle!.phase === 'replace' && screen.menu !== null && screen.line === null && screen.queue.length === 0);
  const view = battleScene(screen, state, 240, 160);
  assert.deepEqual(view.menu!.rows.map(r => [r.label, r.enabled]), [['Mistling', false], ['Fernwick', true]]);
  frame(screen, state, press('cancel'));
  frame(screen, state);
  assert.ok(screen.menu, 'cancel does not leave the choice');
  assert.equal(state.battle!.phase, 'replace');
  drive(screen, state, () => state.battle!.phase !== 'replace');
});

test('a finished battle tells its outcome and waits for the player; one confirm leaves, once', () => {
  const state = startWith([['fernwick', 30]], ['mistling', 2]);
  const screen = openBattleScreen(state);
  drive(screen, state, () => waitingToLeave(screen, state));
  assert.match(text(screen, state), /You won/);
  const idle: BattleOutput[] = [];
  for (let i = 0; i < 600; i++) idle.push(stepBattleScreen(screen, state, NO_MENU_INPUT, DT));
  assert.ok(idle.every(o => o.confirm === undefined), 'it does not leave by itself');
  assert.equal(state.battle!.phase, 'ended');
  const out = frame(screen, state, press('confirm'));
  assert.equal(out.confirm, true);
  assert.equal(state.battle, null, 'the simulation left the battle');
  assert.equal(frame(screen, state).confirm, undefined);

  // A screen opened on a battle already finished (a loaded save) says the outcome first.
  const done = startWith([['fernwick', 30]], ['mistling', 2]);
  for (let i = 0; i < 400 && done.battle!.phase !== 'ended'; i++) { step(done, { ...IDLE, battle: { kind: 'move', slot: 0 } }, DT); }
  done.events.length = 0;
  const late = openBattleScreen(done);
  for (let i = 0; i < 400; i++) stepBattleScreen(late, done, NO_MENU_INPUT, DT);
  assert.match(text(late, done), /You won/);
});

test('long lines are split into pages that each fit the box', () => {
  const box = battleLayout(240, 160).message.width;
  const long = 'Mistling reached level 12! Mistling learned Frond Lash. Mistling could learn Coal Breath, but knows four moves.';
  const pages = pagesOf(long, box);
  assert.ok(pages.length >= 2);
  assert.ok(pages.every(p => p.length >= 1 && p.length <= 3));
  assert.equal(pages.flat().join(' ').replace(/\s+/g, ' '), long);
});

// ---- Layout and picture ------------------------------------------------------------

const inside = (r: Rect, w: number, h: number): boolean => r.x >= 0 && r.y >= 0 && r.width > 0 && r.height > 0 && r.x + r.width <= w && r.y + r.height <= h;
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('the layout puts every part inside the frame, apart, for both views and for sizes between and above', () => {
  for (const [w, h] of [[240, 160], [320, 200], [200, 140], [400, 300]] as const) {
    const l = battleLayout(w, h);
    const parts = { foeSprite: l.foe.sprite, foePlate: l.foe.plate, ownSprite: l.own.sprite, ownPlate: l.own.plate, message: l.message, menu: l.menu };
    for (const [name, r] of Object.entries(parts)) assert.ok(inside(r, w, h), `${name} is inside ${w}x${h}`);
    const names = Object.keys(parts) as (keyof typeof parts)[];
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      assert.ok(!overlap(parts[names[i]!], parts[names[j]!]), `${names[i]} and ${names[j]} do not overlap at ${w}x${h}`);
    }
    assert.equal(l.menuRows, MENU_ROWS);
    assert.ok(l.menu.height >= l.menuRows * 10);
  }
});

const draw = (state: GameState, screen: BattleScreen, w: number, h: number): Frame => {
  const f = createFrame(w, h);
  drawBattle(f, battleScene(screen, state, w, h));
  return f;
};
const chroma = (f: Frame, x: number, y: number): number => {
  const i = (y * f.width + x) * 4;
  return Math.max(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!) - Math.min(f.data[i]!, f.data[i + 1]!, f.data[i + 2]!);
};

test('the screen covers a frame of either size and draws every part, with the menu or a line of text', () => {
  const state = startWith([['mistling', 5]], ['brookit', 4]);
  const screen = openBattleScreen(state);
  for (const [w, h] of [[240, 160], [320, 200]] as const) {
    const lines = draw(state, screen, w, h);
    assert.equal(lines.width, w);
    for (let i = 3; i < lines.data.length; i += 4) assert.equal(lines.data[i], 255, 'every pixel is drawn');
  }
  while (screen.menu === null) frame(screen, state);
  const a = draw(state, screen, 240, 160);
  const b = draw(state, screen, 320, 200);
  const l = battleLayout(240, 160);
  let ink = 0;
  for (let y = l.menu.y; y < l.menu.y + l.menu.height; y++) for (let x = l.menu.x; x < l.menu.x + l.menu.width; x++) if (a.data[(y * 240 + x) * 4]! > 200) ink++;
  assert.ok(ink > 40, 'the menu text is drawn');
  assert.notDeepEqual(a.data, b.data);
});

test('an unknown opponent is a gray shape and ???; once met it has its name and its colour', () => {
  const state = startWith([['mistling', 5]], ['brookit', 4]);
  const screen = openBattleScreen(state);
  const l = battleLayout(240, 160);
  const scene = battleScene(screen, state, 240, 160);
  assert.equal(scene.foe!.name, '???');
  assert.equal(scene.own!.name, 'Mistling');
  const shapePixels = (f: Frame, bare: Frame): { x: number; y: number }[] => {
    const out: { x: number; y: number }[] = [];
    const r = l.foe.sprite;
    // The shadow is the bottom three rows; the creature is what differs from the same scene without it.
    for (let y = r.y; y < r.y + r.height - 3; y++) for (let x = r.x; x < r.x + r.width; x++) {
      const i = (y * f.width + x) * 4;
      if (f.data[i] !== bare.data[i] || f.data[i + 1] !== bare.data[i + 1] || f.data[i + 2] !== bare.data[i + 2]) out.push({ x, y });
    }
    return out;
  };
  const without = (): Frame => {
    const f = createFrame(240, 160);
    drawBattle(f, { ...battleScene(screen, state, 240, 160), foe: { ...scene.foe!, vigor: 0 } }, l);
    return f;
  };
  const gray = draw(state, screen, 240, 160);
  const pixels = shapePixels(gray, without());
  assert.ok(pixels.length > 100, `a shape is drawn (${pixels.length} pixels)`);
  assert.ok(pixels.every(p => chroma(gray, p.x, p.y) <= 3), 'and it is gray');

  // Once met (here: captured) the same creature has its name and colour.
  state.knowledge = { ...state.knowledge, brookit: { level: 'captured', value: 0.5 } };
  const met = battleScene(screen, state, 240, 160);
  assert.equal(met.foe!.name, 'Brookit');
  const colour = draw(state, screen, 240, 160);
  assert.ok(shapePixels(colour, without()).some(p => chroma(colour, p.x, p.y) > 30), 'it has colour');
});

test('a fainted creature leaves the picture but its plate stays, with an empty bar', () => {
  const state = startWith([['fernwick', 30]], ['mistling', 2]);
  const screen = openBattleScreen(state);
  const l = battleLayout(240, 160);
  const before = draw(state, screen, 240, 160);
  screen.display.sides[1].party[0]!.vigor = 0;
  const after = draw(state, screen, 240, 160);
  let changed = 0;
  for (let y = l.foe.sprite.y; y < l.foe.sprite.y + l.foe.sprite.height; y++) for (let x = l.foe.sprite.x; x < l.foe.sprite.x + l.foe.sprite.width; x++) if (before.data[(y * 240 + x) * 4] !== after.data[(y * 240 + x) * 4]) changed++;
  assert.ok(changed > 100);
  assert.equal(battleScene(screen, state, 240, 160).foe!.vigor, 0);
});

// ---- The session a page uses -------------------------------------------------------

test('a session shapes the intent only while a battle is on, keeps the view switch, and asks the simulation for the player\'s choice and the leave', () => {
  const state = startWith([['fernwick', 30]], ['mistling', 2]);
  let current: GameState | null = state;
  const session = createBattleSession(() => current);
  const walking = { ...IDLE, axisX: 1, toggleView: true, interact: true };
  assert.equal(session.active, true);
  const shaped = session.shape(walking, DT);
  assert.equal(shaped.axisX, 0);
  assert.equal(shaped.interact, false);
  assert.equal(shaped.toggleView, true);
  assert.equal(session.key('Enter', true), true);
  assert.equal(session.key('KeyZ', true), false, 'a key the battle does not use is left to the page');
  session.key('Enter', false);
  const frameA = createFrame(240, 160);
  session.draw(frameA);
  assert.ok(frameA.data.some(v => v !== 0));

  let done = false;
  let down = false;
  for (let i = 0; i < 60 * 200 && !done; i++) {
    down = !down;
    session.key('Enter', down);
    const intent = session.shape(IDLE, DT);
    step(state, intent, DT);
    for (const e of state.events.splice(0, state.events.length)) if (e.type === 'battle-turn') session.feed(e);
    done = state.battle === null;
  }
  assert.equal(done, true, 'the battle was played and left through the session alone');
  assert.equal(session.active, false);
  assert.equal(session.screen, null);
  const free = { ...IDLE, axisX: 1 };
  assert.equal(session.shape(free, DT), free, 'the intent passes through untouched when nothing is on');
  assert.equal(session.key('Enter', true), false);
  current = null;
  assert.equal(session.active, false);
});

// ---- Layers ------------------------------------------------------------------------

test('the screen imports the rules and the simulation, never the other way', () => {
  const files = (dir: string): string[] => readdirSync(new URL(`../src/${dir}/`, import.meta.url), { recursive: true }).map(String).filter(f => f.endsWith('.ts')).map(f => `src/${dir}/${f}`);
  for (const file of [...files('rules'), ...files('sim'), ...files('content'), ...files('world')]) {
    const code = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(!/from\s*'[^']*\/(ui|render)\/[^']*'/.test(code), `${file} does not import the screen`);
  }
  assert.ok(files('ui').includes('src/ui/battle.ts') && files('render').includes('src/render/battle.ts'));
});

test('at the frame the flat screen is drawn in no box covers a creature, and the whole battle menu shows without scrolling', () => {
  for (const [w, h] of [[240, 160], [200, 140]] as const) {
    const l = battleLayout(w, h);
    for (const [name, c] of [['foe', l.foe.sprite], ['own', l.own.sprite]] as const) {
      for (const [boxName, box] of [['foe plate', l.foe.plate], ['own plate', l.own.plate], ['message box', l.message], ['menu', l.menu]] as const) {
        assert.ok(!overlap(c, box), `the ${name} creature clears the ${boxName} at ${w}x${h}`);
      }
    }
    assert.ok(l.menu.height >= 5 * 10 + 2 * 4, 'the menu holds five rows of text');
  }
  const state = startWith([['mistling', 5]], ['brookit', 4]);
  const screen = openBattleScreen(state);
  while (screen.menu === null) frame(screen, state);
  const menu = battleScene(screen, state, 240, 160).menu!;
  assert.deepEqual(menu.rows.map(r => r.label), ['Fight', 'Switch', 'Run', 'Attune', 'Bag']);
  assert.equal(menu.moreAbove || menu.moreBelow, false);
  // And it is drawn: the last row's text is inside the menu box, above its lower edge.
  const f = draw(state, screen, 240, 160);
  const l = battleLayout(240, 160);
  const lastRow = l.menu.y + 4 + 4 * 10;
  let ink = 0;
  for (let y = lastRow; y < lastRow + 8; y++) for (let x = l.menu.x + 12; x < l.menu.x + l.menu.width - 6; x++) if (f.data[(y * 240 + x) * 4]! > 90) ink++;
  assert.ok(ink > 10 && lastRow + 8 < l.menu.y + l.menu.height - 1, 'the Bag row is on the menu panel');
});

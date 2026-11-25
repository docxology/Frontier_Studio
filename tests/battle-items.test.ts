// Bag items as a battle action: the rule (src/rules/battle-items.ts), the resolver's handling of
// `{ kind: 'item', index }`, the simulation spending the item, the recording code, the Bag entry
// of the battle menu, and a recorded battle with an item use replaying to the same digest.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { MAX_LENS_SHIFT, itemRefusal, useBattleItem, type ItemSituation } from '../src/rules/battle-items.ts';
import { choose, itemProblem, startBattle, type Action, type Battle, type BattleData, type BattleEvent } from '../src/rules/battle.ts';
import { CAPTURE_CEILING, captureOdds } from '../src/rules/capture.ts';
import { createCreature, statsOf, type Creature, type MoveData } from '../src/rules/creature.ts';
import type { ItemData } from '../src/rules/items.ts';
import { battleBag } from '../src/sim/battle-bag.ts';
import { ITEM_CODE_BASE, battleProblems, beginBattle, decodeBattleAction, encodeBattleAction, isBattleCode, submitBattleAction } from '../src/sim/battles.ts';
import { checkRecording, digest, newGame, record, replay, type Recording } from '../src/sim/replay.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { zoneAt } from '../src/world/encounters.ts';
import { battleScene, feedBattle, openBattleScreen, stepBattleScreen } from '../src/ui/battle.ts';
import { NO_MENU_INPUT, topScreen, type MenuInput } from '../src/ui/menu.ts';
import { getLanguage, interfaceKeys, setLanguage, t } from '../src/ui/strings.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const DT = 1 / 60;
const { stored } = readProject();
const items: ItemData[] = stored.items;
const idx = (id: string): number => items.findIndex(i => i.id === id);
const TONIC = idx('mist-tonic');
const STONE = idx('burr-stone');
const PANE = idx('clear-pane');
const KEY = idx('reed-lamp');

const moves: Record<string, MoveData> = Object.fromEntries(stored.moves.map((m: MoveData) => [m.id, m]));
const data: BattleData = { species: Object.fromEntries(stored.species.map((s: any) => [s.id, s])), moves, lensHue: 100, knowledge: { fernwick: 0.5 }, items };
const make = (id: string, level: number, seed = 1): Creature => createCreature(data.species[id]!, level, seed, moves);
const wild = (seed: number, kind: 'wild' | 'trainer' = 'wild'): Battle => startBattle({ kind, player: [make('cindrel', 12, 3)], foe: [make('fernwick', 12, 5)], seed }, data);
const item = (index: number): Action => ({ kind: 'item', index });
const fight: Action = { kind: 'move', slot: 0 };
const hurt = (b: Battle, by: number): Battle => ({ ...b, sides: [{ ...b.sides[0], party: b.sides[0].party.map(c => ({ ...c, vigor: c.vigor - by })) }, b.sides[1]] });
const situation = (over: Partial<ItemSituation> = {}): ItemSituation => ({ side: 0, phase: 'choose', kind: 'wild', creature: make('cindrel', 12, 3), species: data.species.cindrel!, lensShift: 0, ...over });

// ---- The rule ------------------------------------------------------------------------------

test('a tonic heals the creature in play up to its maximum, and is refused when fainted or full', () => {
  const c = make('cindrel', 12, 3);
  const max = statsOf(c, data.species.cindrel!).vigor;
  const some = useBattleItem(items[TONIC]!, situation({ creature: { ...c, vigor: max - 5 } }));
  assert.ok(some.ok && some.effect === 'heal');
  assert.equal(some.healed, 5, 'capped at what is missing');
  assert.equal(some.creature.vigor, max);
  const lots = useBattleItem(items[TONIC]!, situation({ creature: { ...c, vigor: 1 } }));
  assert.ok(lots.ok);
  assert.equal(lots.healed, Math.min(items[TONIC]!.amount!, max - 1));
  assert.match((useBattleItem(items[TONIC]!, situation()) as { reason: string }).reason, /full vigor/);
  assert.match((useBattleItem(items[TONIC]!, situation({ creature: { ...c, vigor: 0 } })) as { reason: string }).reason, /fainted/);
});

test('a lens filter adds its shift for the next attempt, stacks to a cap, and is refused in a trainer battle', () => {
  const pane = items[PANE]!;
  const once = useBattleItem(pane, situation());
  assert.ok(once.ok && once.effect === 'lens' && once.lensShift === 10);
  const twice = useBattleItem(pane, situation({ lensShift: 10 }));
  assert.ok(twice.ok && twice.lensShift === 20);
  const capped = useBattleItem(pane, situation({ lensShift: MAX_LENS_SHIFT - 4 }));
  assert.ok(capped.ok && capped.lensShift === MAX_LENS_SHIFT, 'the shift stops at the cap');
  assert.match((useBattleItem(pane, situation({ lensShift: MAX_LENS_SHIFT })) as { reason: string }).reason, /as steady/);
  assert.match((useBattleItem(pane, situation({ kind: 'trainer' })) as { reason: string }).reason, /wild creature/);
});

test('a whetstone gives a stage step, a key is refused, and only the player in a choosing turn has a bag', () => {
  const stone = useBattleItem(items[STONE]!, situation());
  assert.ok(stone.ok && stone.effect === 'whetstone');
  assert.deepEqual(stone.boost, { stat: 'force', steps: 1 });
  assert.equal(stone.creature.vigor, situation().creature.vigor);
  assert.equal(useBattleItem(items[KEY]!, situation()).ok, false);
  assert.match((useBattleItem(items[TONIC]!, situation({ side: 1 })) as { reason: string }).reason, /only the player/);
  assert.match((useBattleItem(items[TONIC]!, situation({ phase: 'replace' })) as { reason: string }).reason, /turn is being chosen/);
  assert.equal(itemRefusal(undefined, situation()), 'there is no such item to use');
});

test('capture odds take the shift after the three ingredients and stop at the ceiling', () => {
  const base = { vigor: 5, maxVigor: 10, creatureHue: 100, lensHue: 100, familiarity: 0.5 };
  assert.equal(captureOdds({ ...base, shift: 0 }), captureOdds(base), 'no shift changes nothing');
  assert.equal(captureOdds({ ...base, shift: 10 }), Math.round((captureOdds(base) + 0.1) * 100) / 100);
  assert.equal(captureOdds({ ...base, shift: 50, vigor: 1 }), CAPTURE_CEILING);
});

// ---- The resolver --------------------------------------------------------------------------

test('using an item costs the turn: it happens first, then the opponent acts, and the input battle is untouched', () => {
  const b = hurt(wild(4), 20);
  const frozen = JSON.stringify(b);
  const r = choose(b, [item(TONIC), fight], data);
  assert.equal(JSON.stringify(b), frozen);
  const kinds = r.events.map(e => e.type);
  assert.deepEqual(kinds.slice(0, 3), ['turn', 'item', 'mend']);
  const used = r.events.find(e => e.type === 'item');
  assert.deepEqual(used, { type: 'item', side: 0, item: 'mist-tonic', effect: 'heal', lensShift: 0 });
  const mover = r.events.find(e => e.type === 'move');
  assert.ok(mover && mover.type === 'move' && mover.side === 1, 'the opponent used its turn');
  assert.equal(r.state.turn, 2);
  assert.equal(r.state.sides[0].party[0]!.moves[0]!.uses, b.sides[0].party[0]!.moves[0]!.uses, 'the player used no move');
});

test('an item the rule refuses throws a sentence and an item the battle does not list is no item', () => {
  assert.throws(() => choose(wild(1), [item(TONIC), fight], data), /full vigor/);
  assert.throws(() => choose(wild(1), [item(99), fight], data), /no such item/);
  assert.throws(() => choose(wild(1), [item(-1), fight], data), /no such item/);
  assert.throws(() => choose(wild(1), [fight, item(TONIC)], data), /only the player/);
  assert.throws(() => choose(wild(1), [item(KEY), fight], data), /no use of its own/);
  assert.equal(itemProblem(wild(1), 0, TONIC, { ...data, items: undefined }), 'there is no such item to use', 'a project with no items has an empty bag');
});

test('a whetstone raises force through the stage event', () => {
  const r = choose(wild(2), [item(STONE), fight], data);
  assert.deepEqual(r.events.slice(0, 3).map(e => e.type), ['turn', 'item', 'stage']);
  assert.deepEqual(r.events[2], { type: 'stage', side: 0, stat: 'force', change: 1, stage: 1 });
  assert.equal(r.state.sides[0].stages.force, 1);
});

test('a lens filter improves only the next capture attempt of the battle, and is spent by it', () => {
  const capture: Action = { kind: 'capture' };
  const attemptOf = (events: readonly BattleEvent[]) => events.find((e): e is Extract<BattleEvent, { type: 'capture-attempt' }> => e.type === 'capture-attempt')!;
  const plain = attemptOf(choose(wild(7), [capture, fight], data).events).odds;

  const lens = choose(wild(7), [item(PANE), fight], data);
  assert.equal(lens.state.lensShift, 10, 'the shift is kept in the battle');
  assert.deepEqual(lens.events.find(e => e.type === 'item'), { type: 'item', side: 0, item: 'clear-pane', effect: 'lens', lensShift: 10 });
  assert.ok(!lens.events.some(e => e.type === 'capture-attempt' || e.type === 'mend'));

  // Second turn: the attempt is lifted by ten points (or reaches the ceiling) ...
  const first = choose(lens.state, [capture, fight], data);
  const lifted = attemptOf(first.events).odds;
  assert.ok(lifted > plain || plain === CAPTURE_CEILING);
  assert.equal(lifted, Math.min(CAPTURE_CEILING, Math.round((plain + 0.1) * 100) / 100), 'by exactly the item\'s ten points');
  assert.equal(first.state.lensShift, undefined, 'and spends the whole shift');
  assert.ok(!('lensShift' in first.state));
  // ... and a failed attempt keeps nothing for the one after. (Odds only: turn 3 at the same state.)
  if (first.state.phase === 'choose') {
    const next = attemptOf(choose(first.state, [capture, fight], data).events).odds;
    const base = captureOdds({ vigor: first.state.sides[1].party[0]!.vigor, maxVigor: statsOf(first.state.sides[1].party[0]!, data.species.fernwick!).vigor, creatureHue: data.species.fernwick!.hue, lensHue: 100, familiarity: 0.5 });
    assert.equal(next, base, 'the next attempt has no shift');
  }
});

test('a battle that never uses an item has no lensShift field, so it digests as it always did', () => {
  let b = wild(3);
  for (let i = 0; i < 6 && b.phase === 'choose'; i++) b = choose(b, [fight, fight], data).state;
  assert.ok(!('lensShift' in b));
});

// ---- Recording codes -----------------------------------------------------------------------

test('item actions have codes 20 to 59 and no existing code moves', () => {
  assert.equal(ITEM_CODE_BASE, 20);
  const before: Array<[Action, number]> = [
    [{ kind: 'move', slot: 0 }, 1], [{ kind: 'move', slot: 3 }, 4], [{ kind: 'scramble' }, 5], [{ kind: 'run' }, 6], [{ kind: 'capture' }, 7],
    [{ kind: 'switch', to: 0 }, 11], [{ kind: 'switch', to: 5 }, 16],
  ];
  for (const [a, code] of before) {
    assert.equal(encodeBattleAction(a), code);
    assert.deepEqual(decodeBattleAction(code), a);
  }
  for (let i = 0; i < 40; i++) {
    assert.equal(encodeBattleAction(item(i)), 20 + i);
    assert.deepEqual(decodeBattleAction(20 + i), item(i));
    assert.ok(isBattleCode(20 + i));
  }
  for (const bad of [8, 9, 10, 17, 19, 60, 61, 20.5, -1]) assert.equal(isBattleCode(bad), false, `${bad} is no battle code`);
});

// ---- The simulation ------------------------------------------------------------------------

/** The starter in a wild battle, holding a bag. */
function battleWithBag(bag: Record<string, number>, hurtBy = 0): GameState {
  const { state } = bootFromDisk();
  for (const id of Object.keys(state.progress.inventory)) delete state.progress.inventory[id];
  Object.assign(state.progress.inventory, bag);
  assert.ok(beginBattle(state, { species: 'fernwick', level: 6 }));
  if (hurtBy > 0) state.party = state.party.map((c, i) => (i === state.battle!.sides[0].active ? { ...c, vigor: c.vigor - hurtBy } : c));
  if (hurtBy > 0) state.battle = hurt(state.battle!, hurtBy);
  state.events.length = 0;
  return state;
}

test('the simulation spends the item when it works, and spends nothing when it is refused or not held', () => {
  const state = battleWithBag({ 'mist-tonic': 2 }, 30);
  const events = submitBattleAction(state, item(TONIC));
  assert.ok(events.some(e => e.type === 'item'));
  assert.equal(state.progress.inventory['mist-tonic'], 1);
  assert.ok(state.events.some(e => e.type === 'battle-turn'));

  const full = battleWithBag({ 'mist-tonic': 1 });
  assert.throws(() => submitBattleAction(full, item(TONIC)), /full vigor/);
  assert.equal(full.progress.inventory['mist-tonic'], 1, 'a refused item is not spent');
  assert.equal(full.battle!.turn, 1);

  const none = battleWithBag({}, 30);
  assert.throws(() => submitBattleAction(none, item(TONIC)), /no 'mist-tonic' in the bag/);
  assert.equal(none.battle!.turn, 1);

  const last = battleWithBag({ 'mist-tonic': 1 }, 30);
  submitBattleAction(last, item(TONIC));
  assert.ok(!('mist-tonic' in last.progress.inventory), 'the last one leaves no zero behind');
});

test('the battle bag lists held items a battle can use, with the reason for those it cannot', () => {
  const state = battleWithBag({ 'mist-tonic': 2, 'clear-pane': 1, 'reed-lamp': 1 });
  const bag = battleBag(state);
  assert.deepEqual(bag.map(b => b.id), ['mist-tonic', 'clear-pane'], 'keys are left out, and so is what is not held');
  assert.equal(bag[0]!.usable, false);
  assert.match(bag[0]!.reason!, /full vigor/);
  assert.equal(bag[1]!.usable, true);
  assert.deepEqual(bag[1]!.action, item(PANE));
  assert.deepEqual(battleBag(bootFromDisk().state), [], 'no battle, no bag');
});

test('a battle with a lens shift is saved and loaded, and a bad shift is a problem', () => {
  const state = battleWithBag({ 'clear-pane': 1 });
  submitBattleAction(state, item(PANE));
  assert.equal(state.battle!.lensShift, 10);
  const booted = bootFromDisk();
  const back = loadGame(JSON.parse(JSON.stringify(saveGame(state, booted.project))), booted.project, state.map, state.tuning);
  assert.equal(back.battle!.lensShift, 10);
  assert.equal(digest(back), digest(state));
  assert.deepEqual(battleProblems({ ...state.battle, lensShift: 0 }, state.battleData), ['battle.lensShift must be a whole number from 1 to 50 when present']);
  assert.deepEqual(battleProblems({ ...state.battle, lensShift: 51 }, state.battleData).length, 1);
  assert.deepEqual(battleProblems(state.battle, state.battleData), []);
});

// ---- A recorded battle with an item --------------------------------------------------------

test('a recorded battle with an item use and a lens-boosted attempt replays to the same digest', () => {
  const { stored: s, maps } = readProject();
  const probe = bootProject(s, { maps }).state;
  const at = (() => {
    for (let y = 0; y < probe.map.height; y++) for (let x = 0; x < probe.map.width - 6; x++) if ([0, 1, 2, 3, 4, 5].every(k => zoneAt(probe.map, x + k, y) !== 0)) return { x, y };
    throw new Error('no run of grass');
  })();
  const project = structuredClone(s) as Project & { encounters: { chance: number }[]; events: unknown[] };
  (project.world as { start: unknown }).start = { map: (s.world as any).start.map, x: at.x, y: at.y };
  for (const table of project.encounters) table.chance = 1;
  project.events = [...(project.events ?? []), { id: 'pack', trigger: { kind: 'start' }, steps: [{ do: 'give', item: 'mist-tonic', count: 2 }, { do: 'give', item: 'clear-pane', count: 2 }] }];

  const recorder = record(project, newGame(project, maps));
  const live = newGame(project, maps);
  const both = (intent: Parameters<typeof step>[1]) => {
    recorder.step(intent);
    step(live, intent, DT);
    live.events.length = 0;
  };
  for (let i = 0; i < 120 && live.battle === null; i++) both({ ...IDLE, axisX: 1 });
  assert.ok(live.battle, 'a battle began');
  assert.equal(live.progress.inventory['clear-pane'], 2, 'the start event gave the bag');
  // The foe's strike on the turn the filter was used leaves room for the tonic; then the lifted attempt.
  both({ ...IDLE, battle: item(PANE) });
  assert.equal(live.battle!.lensShift, 10);
  assert.equal(live.progress.inventory['clear-pane'], 1);
  for (let i = 0; i < 3 && live.battle!.phase === 'choose' && live.battle!.sides[0].party[0]!.vigor === statsOf(live.battle!.sides[0].party[0]!, live.battleData!.species[live.battle!.sides[0].party[0]!.species]!).vigor; i++) both({ ...IDLE, battle: { kind: 'move', slot: 0 } });
  if (live.battle!.phase === 'choose' && itemProblem(live.battle!, 0, TONIC, live.battleData!) === null) both({ ...IDLE, battle: item(TONIC) });
  if (live.battle!.phase === 'choose') both({ ...IDLE, battle: { kind: 'capture' } });
  for (let i = 0; i < 400 && live.battle !== null && live.battle.phase !== 'ended'; i++) both({ ...IDLE, battle: live.battle.phase === 'replace' ? { kind: 'switch', to: live.battle.sides[0].party.findIndex((c, k) => k !== live.battle!.sides[0].active && c.vigor > 0) } : { kind: 'move', slot: 0 } });
  if (live.battle) both({ ...IDLE, confirm: true });
  for (let i = 0; i < 20; i++) both({ ...IDLE, axisX: -1 });

  const recording = JSON.parse(JSON.stringify(recorder.stop())) as Recording;
  assert.deepEqual(checkRecording(recording), []);
  const codes = recording.runs.filter(r => r.length === 10).map(r => r[9]!);
  assert.ok(codes.includes(encodeBattleAction(item(PANE))), 'the item use is carried as its code');
  assert.deepEqual(codes.slice(0, 3), [22, 20, 7], 'a lens filter, a tonic after the foe struck, then the lifted attempt');
  assert.equal(replay(project as unknown as Project, recording, maps).digest, recording.digest);
  assert.equal(digest(live), recording.digest, 'and the live game agrees');
  // An item code outside the range is refused by the recording check.
  assert.match(checkRecording({ ...recording, runs: [[1, 0, 0, 0, 0, 0, 0, 0, 0, 60]] }).join(), /battle choice 60/);
});

// ---- The battle screen ---------------------------------------------------------------------

const press = (button: keyof MenuInput): MenuInput => ({ ...NO_MENU_INPUT, [button]: true });

function frames(screen: ReturnType<typeof openBattleScreen>, state: GameState, input: MenuInput, n = 1) {
  let out = {};
  for (let i = 0; i < n; i++) out = stepBattleScreen(screen, state, input, DT);
  return out;
}

/** Open the screen, skip the intro, and have the root menu on show. */
function atRootMenu(state: GameState) {
  const screen = openBattleScreen(state);
  for (let i = 0; i < 300 && !(screen.line === null && screen.menu !== null); i++) stepBattleScreen(screen, state, i % 2 ? press('confirm') : NO_MENU_INPUT, DT);
  assert.ok(screen.menu, 'the menu is open');
  return screen;
}

/** Every row of the menu on show, including the ones the four-row window has scrolled out of sight. */
const rootRows = (screen: ReturnType<typeof openBattleScreen>) => topScreen(screen.menu!)!.items.map(i => ({ label: i.label, enabled: i.enabled !== false }));

test('the battle menu has a Bag entry: greyed with nothing usable, and choosing an item sends its action', () => {
  const empty = battleWithBag({});
  const emptyRows = rootRows(atRootMenu(empty));
  const bag = emptyRows.find(r => r.label === 'Bag')!;
  assert.ok(bag, 'a Bag row');
  assert.equal(bag.enabled, false);

  const state = battleWithBag({ 'mist-tonic': 1, 'clear-pane': 2 }, 25);
  const screen = atRootMenu(state);
  const rows = rootRows(screen);
  assert.deepEqual(rows.map(r => r.label), ['Fight', 'Switch', 'Run', 'Attune', 'Bag']);
  assert.equal(rows[4]!.enabled, true);
  // Down (the cursor skips what is greyed out) until it rests on Bag, then confirm to open it.
  const onRow = () => topScreen(screen.menu!)!.items[topScreen(screen.menu!)!.cursor]!.label;
  for (let i = 0; i < 6 && onRow() !== 'Bag'; i++) { frames(screen, state, press('down')); frames(screen, state, NO_MENU_INPUT); }
  assert.equal(onRow(), 'Bag');
  frames(screen, state, press('confirm'));
  frames(screen, state, NO_MENU_INPUT);
  const inside = battleScene(screen, state, 240, 160).menu!.rows;
  assert.deepEqual(inside.map(r => [r.label, r.right]), [['Mist Tonic', 'x1'], ['Clear Pane', 'x2']]);
  const out = frames(screen, state, press('confirm')) as { battle?: Action };
  assert.deepEqual(out.battle, item(TONIC));
  // The simulation takes it and the screen tells it in words.
  step(state, { ...IDLE, battle: out.battle! }, DT);
  for (const e of state.events.splice(0)) if (e.type === 'battle-turn') feedBattle(screen, state, e.from, e.events);
  const said: string[] = [];
  for (let i = 0; i < 600 && screen.line === null; i++) stepBattleScreen(screen, state, NO_MENU_INPUT, DT);
  for (let i = 0; i < 600 && said.length < 3; i++) {
    if (screen.line && !said.includes(screen.line.text)) said.push(screen.line.text);
    stepBattleScreen(screen, state, i % 2 ? press('confirm') : NO_MENU_INPUT, DT);
  }
  assert.ok(said.includes('You used Mist Tonic.'), said.join(' | '));
  assert.ok(said.some(l => /regained \d+ vigor/.test(l)));
});

test('Bag has Spanish words and every interface key exists in both tables', () => {
  const was = getLanguage();
  try {
    setLanguage('es');
    assert.equal(t('battle.bag'), 'Mochila');
    assert.equal(t('battle.itemUsed', { name: 'Tónico' }), 'Usaste Tónico.');
    setLanguage('en');
    assert.equal(t('battle.bag'), 'Bag');
  } finally {
    setLanguage(was);
  }
  for (const key of ['battle.bag', 'battle.bagDetail', 'battle.bagEmpty', 'battle.itemUsed', 'battle.lensSteadier']) assert.ok(interfaceKeys().includes(key));
});

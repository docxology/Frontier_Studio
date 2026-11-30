// C-12: choosing a move to forget, and fetching from storage. A move a creature reaches with four known is kept on the
// creature (`pending`) until the player settles it; storage is listed, withdrawn from and deposited to through the pause
// menu. Every change is a `MenuAction`, so a recording that uses them replays to its digest, in the Playtest's menu and the
// exported player's.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { MAX_KNOWN_MOVES, createCreature, experienceForLevel, gainExperience, learnPending, offered, type Creature, type MoveData } from '../src/rules/creature.ts';
import { pauseEnv as runtimePauseEnv } from '../src/runtime/pause-env.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { applyMenuAction, encodeMenuAction, planMenuAction } from '../src/sim/menu-actions.ts';
import { digest, newGame, record, replay } from '../src/sim/replay.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { validateProject } from '../src/content/project.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { NO_MENU_INPUT, openMenu, stepMenu, topScreen, type MenuInput, type MenuStack } from '../src/ui/menu.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { tr } from '../src/ui/strings.ts';
import { readProject } from './support/project.ts';

const disk = readProject();
const project = disk.stored as Project;
const moves: Record<string, MoveData> = Object.fromEntries(project.moves.map(m => [m.id, m]));
const species = (id: string) => project.species.find(s => s.id === id)!;
const DT = 1 / 60;

/** A fernwick of level 7 that knows four moves and is one point of experience short of level 8, where it learns `coal-breath`. */
function full(): Creature {
  const base = createCreature(species('fernwick'), 7, 5, moves);
  const four = ['nudge', 'frond-lash', 'cold-spill', 'glint-dart'].map(id => ({ id, uses: moves[id]!.uses ?? 20 }));
  return { ...base, moves: four, experience: experienceForLevel(8) - 1 };
}

const press = (stack: MenuStack, ...buttons: (keyof MenuInput)[]): void => {
  const input = { ...NO_MENU_INPUT } as Record<string, boolean>;
  for (const b of buttons) input[b] = true;
  stepMenu(stack, input as unknown as MenuInput, DT);
  stepMenu(stack, NO_MENU_INPUT, DT);
};
const labels = (s: MenuStack): string[] => topScreen(s)!.items.map(i => i.label);
const goTo = (s: MenuStack, prefix: string): void => {
  const screen = topScreen(s)!;
  for (let i = 0; i < screen.items.length && !screen.items[screen.cursor]!.label.startsWith(prefix); i++) press(s, 'down');
  assert.ok(screen.items[screen.cursor]!.label.startsWith(prefix), `the cursor reached '${prefix}': ${labels(s).join(' | ')}`);
};
const game = (): GameState => {
  const state = newGame(project, disk.maps);
  state.party = [full()];
  return state;
};
const menuOf = (state: GameState, act = (a: Parameters<typeof applyMenuAction>[1]) => applyMenuAction(state, a)): MenuStack =>
  openMenu(createPauseMenu(pauseEnv(project, () => state, act)));

test('a move reached with four known is offered, not lost, and the offer is absent when there is none', () => {
  const c = full();
  const g = gainExperience(c, species('fernwick'), 1, moves);
  assert.equal(g.creature.level, 8);
  assert.deepEqual(g.pending, ['coal-breath']);
  assert.deepEqual(g.creature.pending, ['coal-breath']);
  assert.deepEqual(g.creature.moves.map(m => m.id), ['nudge', 'frond-lash', 'cold-spill', 'glint-dart'], 'nothing is forgotten by itself');
  assert.equal('pending' in gainExperience(createCreature(species('fernwick'), 7, 5, moves), species('fernwick'), 1, moves).creature, false, 'a creature that was not offered one has no field');
  assert.equal('pending' in g.creature && 'pending' in createCreature(species('fernwick'), 7, 5, moves), false);
  assert.deepEqual(offered({ moves: g.creature.moves, pending: ['coal-breath'] }, ['coal-breath', 'nudge', 'thorn-snarl']), { pending: ['coal-breath', 'thorn-snarl'] }, 'no repeats, and nothing it already knows');
  assert.deepEqual(offered({ moves: g.creature.moves }, []), {});
});

test('learnPending forgets the move chosen, or lets the offer go, and settles the oldest offer first', () => {
  const offeredTwo: Creature = { ...full(), pending: ['coal-breath', 'thorn-snarl'] };
  const first = learnPending(offeredTwo, 1, moves);
  assert.deepEqual(first.moves.map(m => m.id), ['nudge', 'coal-breath', 'cold-spill', 'glint-dart']);
  assert.deepEqual(first.pending, ['thorn-snarl']);
  const second = learnPending(first, null, moves);
  assert.equal('pending' in second, false, 'the last offer takes the field with it');
  assert.deepEqual(second.moves, first.moves);
  assert.throws(() => learnPending(second, null, moves), /no move is waiting/);
  assert.throws(() => learnPending(offeredTwo, 7, moves), /replace/);
  assert.equal(MAX_KNOWN_MOVES, 4);
});

test('a battle won with four moves known leaves the offer on the creature', () => {
  const state = game();
  state.party = [{ ...full(), experience: experienceForLevel(8) - 1 }];
  assert.ok(beginBattle(state, { species: 'mistling', level: 1 }));
  for (let turn = 0; turn < 40 && state.battle!.phase !== 'ended'; turn++) step(state, { ...IDLE, battle: { kind: 'move', slot: 0 } }, DT);
  assert.equal(state.battle!.outcome, 'won');
  step(state, { ...IDLE, confirm: true }, DT);
  assert.equal(state.battle, null);
  assert.deepEqual(state.party[0]!.pending, ['coal-breath']);
  assert.equal(state.party[0]!.level, 8);
});

test('the learn action settles an offer in the state, refuses when there is none, and keeps the party able to fight', () => {
  const state = game();
  state.party = [gainExperience(full(), species('fernwick'), 1, moves).creature];
  assert.equal(applyMenuAction(state, { kind: 'learn', at: 0, replace: 9 }).ok, false);
  assert.equal(applyMenuAction(state, { kind: 'learn', at: 3, replace: 0 }).ok, false);
  assert.ok(applyMenuAction(state, { kind: 'learn', at: 0, replace: 2 }).ok);
  assert.deepEqual(state.party[0]!.moves.map(m => m.id), ['nudge', 'frond-lash', 'coal-breath', 'glint-dart']);
  assert.equal('pending' in state.party[0]!, false);
  const refused = applyMenuAction(state, { kind: 'learn', at: 0, replace: null });
  assert.equal(refused.ok, false);
  assert.match(!refused.ok ? refused.message : '', /Nothing is waiting/);
});

test('withdraw brings a stored creature in, within the party size; deposit keeps one able to act', () => {
  const state = game();
  const spare = createCreature(species('brookit'), 4, 8, moves);
  state.party = [full()];
  state.storage = [spare, { ...spare, level: 5 }];
  assert.ok(applyMenuAction(state, { kind: 'withdraw', at: 1 }).ok);
  assert.deepEqual(state.party.map(c => c.level), [7, 5]);
  assert.equal(state.storage.length, 1);
  assert.equal(applyMenuAction(state, { kind: 'withdraw', at: 4 }).ok, false, 'there is no fifth stored creature');
  const small = game();
  small.rules = { ...small.rules, partySize: 1 };
  small.storage = [spare];
  const full1 = applyMenuAction(small, { kind: 'withdraw', at: 0 });
  assert.equal(full1.ok, false);
  assert.match(!full1.ok ? full1.message : '', /party is full \(1\)/);
  // The last able creature cannot be deposited; a fainted one can.
  const alone = game();
  alone.party = [full(), { ...spare, vigor: 0 }];
  const last = planMenuAction(alone, { kind: 'store', at: 0 });
  assert.equal(last.ok, false);
  assert.match(!last.ok ? last.message : '', /at least one creature able to act/);
  assert.ok(applyMenuAction(alone, { kind: 'store', at: 1 }).ok);
  assert.equal(alone.storage.length, 1);
});

test('the learn screen offers each known move to forget, or to skip, and settles through the menu action', () => {
  const state = game();
  state.party = [gainExperience(full(), species('fernwick'), 1, moves).creature];
  const seen: unknown[] = [];
  const m = menuOf(state, a => { seen.push(a); return applyMenuAction(state, a); });
  goTo(m, 'Party');
  press(m, 'confirm');
  assert.match(labels(m)[0]!, /\+$/, 'the row says a move waits');
  press(m, 'confirm'); // the creature's page
  assert.ok(labels(m)[0]!.startsWith('Learn '), labels(m).join(' | '));
  press(m, 'confirm');
  assert.ok(topScreen(m)!.title.includes('can learn'));
  const rows = labels(m);
  assert.equal(rows.filter(l => l.startsWith('Forget ')).length, 4, 'every known move is offered');
  assert.ok(rows.some(l => l.startsWith('Skip ')));
  press(m, 'down');
  press(m, 'down'); // the third move
  press(m, 'confirm');
  assert.deepEqual(seen, [{ kind: 'learn', at: 0, replace: 2 }]);
  assert.equal(m.screens.length, 2, 'back at the party list, the creature\'s page and the learn page both left');
  assert.deepEqual(state.party[0]!.moves.map(x => x.id), ['nudge', 'frond-lash', 'coal-breath', 'glint-dart']);
  assert.doesNotMatch(labels(m)[0]!, /\+$/, 'the list no longer marks it');
});

test('the learn screen can skip: the creature keeps its four and the offer is gone', () => {
  const state = game();
  state.party = [gainExperience(full(), species('fernwick'), 1, moves).creature];
  const m = menuOf(state);
  goTo(m, 'Party');
  press(m, 'confirm');
  press(m, 'confirm');
  press(m, 'confirm');
  goTo(m, 'Skip ');
  press(m, 'confirm');
  assert.equal('pending' in state.party[0]!, false);
  assert.deepEqual(state.party[0]!.moves.map(x => x.id), ['nudge', 'frond-lash', 'cold-spill', 'glint-dart']);
});

test('the storage screen lists, withdraws and deposits, and says why a deposit is refused', () => {
  const state = game();
  const a = createCreature(species('brookit'), 4, 8, moves);
  const b = createCreature(species('cindrel'), 6, 9, moves);
  state.party = [full()];
  state.storage = [a, b];
  const m = menuOf(state);
  goTo(m, 'Storage');
  press(m, 'confirm');
  assert.equal(topScreen(m)!.title, 'Storage');
  assert.match(topScreen(m)!.body!, /^Party 1\/6\. Stored 2\/60\.$/);
  assert.deepEqual(labels(m), ['Deposit a creature', 'Brookit L4', 'Cindrel L6']);
  press(m, 'down');
  press(m, 'confirm'); // the first stored creature's page
  assert.equal(topScreen(m)!.title, 'Brookit');
  press(m, 'confirm'); // Withdraw
  assert.deepEqual(state.party.map(c => c.species), ['fernwick', 'brookit']);
  assert.equal(state.storage.length, 1);
  assert.equal(topScreen(m)!.title, 'Storage', 'back at the list');
  assert.match(topScreen(m)!.body!, /^Party 2\/6\. Stored 1\/60\.$/, 'the summary is read again');
  assert.deepEqual(labels(m), ['Deposit a creature', 'Cindrel L6']);
  // Deposit: the last creature able to act cannot go, and the screen says why.
  state.party = [state.party[0]!, { ...state.party[1]!, vigor: 0 }];
  press(m, 'up');
  press(m, 'confirm'); // Deposit a creature
  assert.equal(topScreen(m)!.title, 'Deposit which?');
  press(m, 'confirm'); // the first, the only one able to act
  assert.equal(topScreen(m)!.title, 'Not possible');
  assert.match(topScreen(m)!.body!, /at least one creature able to act/);
  assert.equal(state.party.length, 2);
  press(m, 'confirm'); // Back
  press(m, 'down');
  press(m, 'confirm'); // the fainted one
  assert.equal(state.storage.length, 2);
  assert.equal(state.party.length, 1);
  assert.equal(topScreen(m)!.title, 'Storage');
});

test('both screens are in the Playtest\'s pause menu and the exported player\'s', () => {
  const state = game();
  const playtest = createPauseMenu(pauseEnv(project, () => state));
  assert.ok(playtest.items.some(i => i.label === 'Storage'));
  const exported = createPauseMenu({ ...runtimePauseEnv(project, () => state, tr), onlyReal: true });
  assert.deepEqual(exported.items.map(i => i.label), ['Party', 'Bag', 'Index', 'Journal', 'Storage', 'Resume']);
  const stack = openMenu(exported);
  goTo(stack, 'Storage');
  press(stack, 'confirm');
  assert.equal(topScreen(stack)!.title, 'Storage');
});

/**
 * A project whose first step is a fight that a level-up teaches a fifth move in: the mistling knows four moves and learns a
 * fifth at level 4, experience is cheap, and the project starts with two creatures so one can go to storage and come back.
 */
function fixture(): Project {
  const p = structuredClone(project) as any;
  const mistling = p.species.find((s: any) => s.id === 'mistling');
  mistling.moves = ['nudge', 'frond-lash', 'cold-spill', 'glint-dart'];
  mistling.learnset = [{ level: 4, move: 'coal-breath' }];
  p.start = { party: [{ species: 'mistling', level: 3 }, { species: 'brookit', level: 3 }] };
  p.rules = { experience: { quadratic: 0, linear: 1 } };
  p.events = [...p.events, { id: 'first-fight', trigger: { kind: 'enter', x: 11, y: 18 }, steps: [{ do: 'battle', opponent: { species: 'mistling', level: 1 }, wait: true }] }];
  return p as Project;
}

test('a recording that fights, learns, deposits and withdraws replays to its digest', () => {
  const p = fixture();
  assert.deepEqual(validateProject(p, generatorNames(), disk.maps), []);
  const live = newGame(p, disk.maps);
  const recorder = record(p, live);
  for (let i = 0; i < 90 && live.battle === null; i++) recorder.step({ ...IDLE, axisX: 1 });
  assert.ok(live.battle !== null, 'walking one tile east began the fight');
  for (let turn = 0; turn < 60 && live.battle!.phase !== 'ended'; turn++) recorder.step({ ...IDLE, battle: { kind: 'move', slot: 0 } });
  assert.equal(live.battle!.outcome, 'won');
  recorder.step({ ...IDLE, confirm: true });
  assert.equal(live.battle, null);
  assert.deepEqual(live.party[0]!.pending, ['coal-breath'], 'the move reached with four known waits');
  assert.equal(live.party[0]!.level, live.party[0]!.experience + 1, 'on the game\'s cheap curve a level is one point of experience, and the creature never fell below the level it began at');
  assert.ok(live.party[0]!.level > 3);
  recorder.step({ ...IDLE, menu: { kind: 'learn', at: 0, replace: 3 } });
  assert.deepEqual(live.party[0]!.moves.map(x => x.id), ['nudge', 'frond-lash', 'cold-spill', 'coal-breath']);
  assert.equal('pending' in live.party[0]!, false);
  recorder.step({ ...IDLE, menu: { kind: 'store', at: 1 } });
  assert.deepEqual([live.party.length, live.storage.length], [1, 1]);
  recorder.step({ ...IDLE, menu: { kind: 'store', at: 0 } }); // refused: the last creature able to act; not a change, but a step
  assert.deepEqual([live.party.length, live.storage.length], [1, 1]);
  recorder.step({ ...IDLE, menu: { kind: 'withdraw', at: 0 } });
  assert.deepEqual(live.party.map(c => c.species), ['mistling', 'brookit']);
  const recording = recorder.stop();
  const again = replay(p, recording, disk.maps);
  assert.equal(again.digest, recording.digest);
  assert.deepEqual(again.state.party.map(c => c.moves.map(m => m.id)), live.party.map(c => c.moves.map(m => m.id)));
  // The same session without the learn step ends elsewhere: the choice is part of the recording.
  const without = { ...recording, runs: recording.runs.filter(run => run[11] !== encodeMenuAction({ kind: 'learn', at: 0, replace: 3 })) };
  assert.notEqual(replay(p, without, disk.maps).digest, recording.digest);
});

test('a save keeps the offer, and a damaged one is refused', () => {
  const live = newGame(project, disk.maps);
  live.party = [gainExperience(full(), species('fernwick'), 1, moves).creature];
  const saved = JSON.parse(JSON.stringify(saveGame(live, project)));
  assert.deepEqual(saved.party[0].pending, ['coal-breath']);
  assert.deepEqual(loadGame(saved, project, live.map).party[0]!.pending, ['coal-breath']);
  assert.throws(() => loadGame({ ...saved, party: [{ ...saved.party[0], pending: [] }] }, project, live.map), /pending must list/);
  assert.notEqual(digest(live), digest(newGame(project, disk.maps)));
});

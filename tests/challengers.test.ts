import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateMap } from '../src/content/map.ts';
import { type Project, validateProject } from '../src/content/project.ts';
import { chooseOpponentAction } from '../src/rules/opponent.ts';
import { startBattle, legalActions } from '../src/rules/battle.ts';
import { createCreature } from '../src/rules/creature.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { challengeOf, challengerLost, challengerWon, isDefeated, seesTile } from '../src/sim/challengers.ts';
import { digest, record, replay } from '../src/sim/replay.ts';
import { getFlag } from '../src/sim/flags.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState, type Intent, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { readProject } from './support/project.ts';

const DT = 1 / 60;
const run = (state: GameState, steps: number, intent: Intent = IDLE): void => {
  for (let i = 0; i < steps; i++) step(state, intent, DT);
};
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);
const west: Intent = { ...IDLE, axisX: -1 };
const confirm: Intent = { ...IDLE, confirm: true };

const ANGLER = { x: 30, y: 6 };
const TEXTS = { before: 'You walk the shore as if no one had ever bested you. Let the tarn judge that.', after: 'Fair fishing. The tarn keeps its colours for those who earn them.' };

/** The starter booted with its angler changed by `patch` and extra entities added. */
function build(patch: (angler: Record<string, any>) => void = () => undefined, extraEntities: unknown[] = [], start?: { x: number; y: number }, fight = false): { project: Project; maps: Record<string, any>; state: GameState } {
  const { stored, maps } = readProject();
  if (start) stored.world = { ...stored.world, start: { ...stored.world.start, ...start } };
  const files = structuredClone(maps) as Record<string, any>;
  patch(files.meadow.entities.find((e: any) => e.id === 'tarn-angler'));
  files.meadow.entities.push(...extraEntities);
  const { project, state } = bootProject(structuredClone(stored), { maps: files });
  // These tests are about noticing and remembering; with no battle data the request is raised and no battle is fought.
  // The battle itself is fought in the last test of this file.
  if (!fight) state.battleData = null;
  return { project, maps: files, state };
}

/** Put the player on the tile east of (x, y) and walk west into it, or until something stops them; returns the events raised on the way. */
function walkInto(state: GameState, x: number, y: number): SimEvent[] {
  // From above the player walks tile to tile, so they start at rest on the middle of the tile to the east.
  Object.assign(state.player, { x: x + 1.5, y: y + 0.5, angle: Math.PI });
  delete state.player.stepTo;
  delete state.player.walkCtl;
  state.watch.tile = y * state.map.width + x + 1;
  drain(state);
  const events: SimEvent[] = [];
  for (let i = 0; i < 60 && Math.floor(state.player.x) > x; i++) {
    step(state, west, DT);
    events.push(...drain(state));
  }
  run(state, 2);
  events.push(...drain(state));
  return events;
}
const dialogues = (events: SimEvent[]) => events.filter(e => e.type === 'dialogue-requested');
const battles = (events: SimEvent[]) => events.filter(e => e.type === 'battle-requested');

test('the starter holds a challenger, valid against its project', () => {
  const { stored, maps } = readProject();
  assert.deepEqual(validateProject(stored, undefined, maps), []);
  const { state } = build();
  const angler = state.map.entities!.find(e => e.id === 'tarn-angler')!;
  assert.equal(angler.challenger!.skill, 'steady');
  assert.ok(state.entities.some(e => e.id === 'tarn-angler' && e.scripted), 'it can be talked to');
});

test('walking into the line of sight stops the player, speaks the before text, then asks for the battle once', () => {
  const { state } = build();
  const events = walkInto(state, ANGLER.x, 9);
  assert.deepEqual(dialogues(events).map(e => e.type === 'dialogue-requested' ? e.pages : null), [[TEXTS.before]], 'the before text, spoken once');
  assert.equal(battles(events).length, 0, 'the battle waits until the words are read');
  assert.equal(state.progress.runner.waiting, 'say');
  // A tile step under way finishes its tile; after that the player does not move, whatever is held.
  run(state, 20);
  const stopped = { x: state.player.x, y: state.player.y };
  run(state, 20, west);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, stopped, 'the player stands still while the challenger speaks');
  step(state, confirm, DT);
  const asked = battles(drain(state));
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0], {
    type: 'battle-requested',
    opponent: { species: 'brookit', level: 4 },
    party: [{ species: 'brookit', level: 4 }, { species: 'mistling', level: 3 }],
    skill: 'steady',
    challenger: 'tarn-angler',
  });
  assert.equal(state.progress.runner.waiting, 'battle');
  run(state, 30, west);
  assert.equal(battles(drain(state)).length, 0, 'and it is not asked again while it runs');
  assert.deepEqual(challengeOf(state), { id: 'tarn-angler', party: [{ species: 'brookit', level: 4 }, { species: 'mistling', level: 3 }], skill: 'steady' });
});

test('it does not notice the player from behind, beside, beyond its sight or on leaving a tile of the line', () => {
  const { state } = build();
  for (const [x, y] of [[ANGLER.x, 5], [ANGLER.x, 4], [ANGLER.x - 1, 8], [ANGLER.x + 1, 8], [ANGLER.x, 12]] as [number, number][]) {
    const events = walkInto(state, x, y);
    assert.equal(dialogues(events).length + battles(events).length, 0, `nothing at ${x}, ${y}`);
    assert.equal(state.progress.runner.script, null);
  }
  // Within sight, in front, and the first tile of the line: seen.
  for (const y of [7, 8, 9, 10, 11]) {
    const { state: s } = build();
    assert.equal(dialogues(walkInto(s, ANGLER.x, y)).length, 1, `seen at row ${y}`);
  }
});

test('walls and blocking entities stop the line; a person who faces another way sees another way', () => {
  const wall = build();
  wall.state.map.collision![8 * wall.state.map.width + ANGLER.x] = 1;
  assert.equal(dialogues(walkInto(wall.state, ANGLER.x, 10)).length, 0, 'a wall between');
  assert.equal(dialogues(walkInto(wall.state, ANGLER.x, 7)).length, 1, 'in front of the wall it still sees');
  const crate = build(() => undefined, [{ id: 'crate', kind: 'crate', x: ANGLER.x, y: 8 }]);
  assert.equal(dialogues(walkInto(crate.state, ANGLER.x, 10)).length, 0, 'a blocking entity between');
  const east = build(a => (a.facing = 'east'));
  assert.equal(dialogues(walkInto(east.state, ANGLER.x, 9)).length, 0, 'facing east, it does not see south');
  assert.equal(dialogues(walkInto(east.state, ANGLER.x + 3, ANGLER.y)).length, 1, 'but sees east');
  assert.equal(east.state.progress.runner.script, 'challenge:tarn-angler');
  const short = build(a => (a.challenger.sight = 2));
  assert.equal(dialogues(walkInto(short.state, ANGLER.x, 9)).length, 0);
  assert.equal(dialogues(walkInto(short.state, ANGLER.x, 8)).length, 1);
  assert.equal(seesTile(short.state, short.state.entities.find(e => e.id === 'tarn-angler')!, 2, ANGLER.x, 8), true);
});

test('W-12: a wall two tiles tall between them hides the player from a challenger, a fence it sees over does not, and a clear line sees', () => {
  const at = (state: GameState, x: number, y: number): number => y * state.map.width + x;
  const withWall = (quarters: number) => {
    const built = build();
    const map = built.state.map as { heights?: Uint8Array };
    map.heights = new Uint8Array(built.state.map.width * built.state.map.height);
    map.heights[at(built.state, ANGLER.x, 8)] = quarters;
    assert.equal(built.state.map.collision![at(built.state, ANGLER.x, 8)], 0, 'the wall is not solid: only its height can hide the player');
    return built;
  };
  const tall = withWall(8);
  assert.equal(dialogues(walkInto(tall.state, ANGLER.x, 10)).length, 0, 'behind a two-tile wall');
  assert.equal(seesTile(tall.state, tall.state.entities.find(e => e.id === 'tarn-angler')!, 5, ANGLER.x, 10), false);
  assert.equal(dialogues(walkInto(tall.state, ANGLER.x, 7)).length, 1, 'in front of it the line is clear');
  const fence = withWall(2);
  assert.equal(dialogues(walkInto(fence.state, ANGLER.x, 10)).length, 1, 'a half-tile fence is seen over, as the player sees over it');
  const clear = build();
  assert.equal(dialogues(walkInto(clear.state, ANGLER.x, 10)).length, 1, 'a clear line');
});

test('W-12: a rise of two ground levels in the line hides the player from a challenger, one level does not', () => {
  const rise = (levels: number) => {
    const built = build();
    const map = built.state.map as { levels?: Uint8Array };
    map.levels = new Uint8Array(built.state.map.width * built.state.map.height);
    map.levels[8 * built.state.map.width + ANGLER.x] = levels;
    return built;
  };
  assert.equal(dialogues(walkInto(rise(2).state, ANGLER.x, 10)).length, 0, 'a cliff stops the view');
  assert.equal(dialogues(walkInto(rise(1).state, ANGLER.x, 10)).length, 1, 'a ledge does not');
});

test('after the defeat the challenger only talks, and does not notice again', () => {
  const { state } = build();
  walkInto(state, ANGLER.x, 9);
  step(state, confirm, DT);
  drain(state);
  assert.equal(isDefeated(state, 'tarn-angler'), false);
  assert.equal(challengerLost(state, 'tarn-angler'), true);
  assert.equal(getFlag(state, 'tarn-angler-beaten'), 1);
  step(state, confirm, DT);
  const after = drain(state);
  assert.deepEqual(dialogues(after).map(e => e.type === 'dialogue-requested' ? e.pages : null), [[TEXTS.after]], 'the after text is queued the moment the defeat is recorded');
  step(state, confirm, DT);
  drain(state);
  assert.equal(state.progress.runner.script, null);
  const again = walkInto(state, ANGLER.x, 10);
  assert.equal(dialogues(again).length + battles(again).length, 0, 'in sight again, and nothing');
  // Talking to them: only the after text.
  Object.assign(state.player, { x: ANGLER.x + 0.5, y: ANGLER.y + 1.5, angle: -Math.PI / 2 });
  step(state, { ...IDLE, interact: true }, DT);
  const talk = drain(state);
  assert.deepEqual(dialogues(talk).map(e => e.type === 'dialogue-requested' ? e.pages : null), [[TEXTS.after]]);
  assert.equal(battles(talk).length, 0);
  run(state, 5);
  assert.equal(battles(drain(state)).length, 0);
});

test('talking to an undefeated challenger challenges the player; losing leaves the flag and the challenge open', () => {
  const { state } = build();
  Object.assign(state.player, { x: ANGLER.x + 0.5, y: ANGLER.y + 1.5, angle: -Math.PI / 2 });
  step(state, { ...IDLE, interact: true }, DT);
  assert.deepEqual(dialogues(drain(state)).map(e => e.type === 'dialogue-requested' ? e.pages : null), [[TEXTS.before]]);
  step(state, confirm, DT);
  assert.equal(battles(drain(state)).length, 1);
  step(state, confirm, DT);
  challengerWon(state, 'tarn-angler');
  assert.equal(getFlag(state, 'tarn-angler-beaten'), 0, 'the challenger won: nothing is recorded');
  assert.equal(dialogues(walkInto(state, ANGLER.x, 9)).length, 1, 'and it notices the player again');
  assert.throws(() => challengerLost(state, 'road-sign'), /no challenger 'road-sign'/);
});

test('a game saved while the challenger speaks loads back and carries on to the battle; the defeat is saved', () => {
  const { project, state } = build();
  walkInto(state, ANGLER.x, 9);
  const wire = JSON.parse(JSON.stringify(saveGame(state, project)));
  const back = loadGame(wire, project, state.map);
  assert.equal(back.progress.runner.script, 'challenge:tarn-angler');
  assert.deepEqual(dialogues(drain(back)).map(e => e.type === 'dialogue-requested' ? e.pages : null), [[TEXTS.before]], 'it asks again for its box');
  step(back, confirm, DT);
  assert.deepEqual(battles(drain(back)).map(e => e.type === 'battle-requested' ? e.challenger : null), ['tarn-angler']);
  challengerLost(back, 'tarn-angler');
  const done = loadGame(JSON.parse(JSON.stringify(saveGame(back, project))), project, back.map);
  assert.equal(isDefeated(done, 'tarn-angler'), true);
});

test('a recorded session that meets the challenger replays exactly', () => {
  const { project, maps, state } = build(undefined, [], { x: ANGLER.x + 1, y: 9 }, true);
  const recorder = record(project, state);
  const intents: Intent[] = [...Array(12).fill(west), ...Array(40).fill(IDLE), confirm, ...Array(10).fill(IDLE), confirm, ...Array(30).fill(west)];
  for (const intent of intents) recorder.step(intent);
  const wire = JSON.parse(JSON.stringify(recorder.stop()));
  assert.ok(battles(state.events).length >= 1 && dialogues(state.events).length >= 1, 'the session met the challenger');
  const again = replay(project, wire, maps);
  assert.equal(again.digest, digest(state));
  assert.deepEqual(again.state.progress, state.progress);
});

test('the policy plays the challenger: its skill and party come from the event, and every choice is legal', () => {
  const { stored } = readProject();
  const data = { species: Object.fromEntries(stored.species.map((s: any) => [s.id, s])), moves: Object.fromEntries(stored.moves.map((m: any) => [m.id, m])) };
  const { state } = build();
  const c = challengeOf((walkInto(state, ANGLER.x, 9), state))!;
  const foe = c.party.map((p, i) => createCreature(data.species[p.species], p.level, 90 + i, data.moves));
  const battle = startBattle({ kind: 'trainer', player: [createCreature(data.species.mistling, 3, 1, data.moves)], foe, seed: 9 }, data);
  const action = chooseOpponentAction(battle, 1, data, c.skill);
  assert.ok(legalActions(battle, 1).some(a => a.kind === action.kind));
});

// ---- Validation ------------------------------------------------------------------------------

const problemsOf = (patch: (angler: Record<string, any>, project: Record<string, any>) => void): string[] => {
  const { stored, maps } = readProject();
  const project = structuredClone(stored) as Record<string, any>;
  const files = structuredClone(maps) as Record<string, any>;
  patch(files.meadow.entities.find((e: any) => e.id === 'tarn-angler'), project);
  return validateProject(project, undefined, files).map(p => `${p.path}: ${p.message}`);
};

test('a bad challenger block is reported with a path into the map file, every problem at once', () => {
  assert.deepEqual(problemsOf(() => undefined), []);
  const at = 'maps/meadow.json#entities[2].challenger';
  assert.deepEqual(problemsOf(a => (a.challenger = 'x')), [`${at}: expected { "sight", "party", "skill", "before", "after", "flag" }`]);
  assert.deepEqual(problemsOf(a => (a.challenger.sight = 0)), [`${at}.sight: a number of tiles from 1 to 12 is required`]);
  assert.deepEqual(problemsOf(a => (a.challenger.sight = 2.5)), [`${at}.sight: a number of tiles from 1 to 12 is required`]);
  assert.deepEqual(problemsOf(a => (a.challenger.party = [])), [`${at}.party: a list of 1 to 6 creatures is required`]);
  assert.deepEqual(problemsOf(a => (a.challenger.party[1].level = 99)), [`${at}.party[1].level: a level from 1 to 50 is required`]);
  assert.deepEqual(problemsOf(a => (a.challenger.party[0].species = 'ghost')), [`${at}.party[0].species: the project has no species with the id 'ghost'`]);
  assert.deepEqual(problemsOf(a => (a.challenger.skill = 'cunning')), [`${at}.skill: one of novice, steady, keen`]);
  assert.deepEqual(problemsOf(a => (a.challenger.before = '')), [`${at}.before: the words said, a non-empty text, are required`]);
  assert.deepEqual(problemsOf(a => delete a.challenger.after), [`${at}.after: the words said, a non-empty text, are required`]);
  assert.deepEqual(problemsOf(a => (a.challenger.flag = 'never-declared')), [`${at}.flag: the project declares no flag 'never-declared'; declare it in "flags" so the defeat can be recorded`]);
  assert.deepEqual(problemsOf(a => (a.challenger.flag = 'talks')), [`${at}.flag: 'talks' is a counter; a defeat is recorded by a flag`]);
  assert.deepEqual(problemsOf(a => (a.challenger.stare = true)), [`${at}.stare: not a field of a challenger; the fields are sight, party, skill, before, after, flag`]);
  assert.deepEqual(problemsOf(a => { a.challenger.sight = 99; a.challenger.skill = 'x'; delete a.challenger.flag; }).length, 3);
});

test('validateMap alone checks the shape and leaves the references to the project', () => {
  const { maps } = readProject();
  const file = structuredClone(maps.meadow) as Record<string, any>;
  assert.deepEqual(validateMap(file, { kinds: 10 }), []);
  file.entities[2].challenger.party[0].species = 'ghost';
  assert.deepEqual(validateMap(file, { kinds: 10 }), []);
  file.entities[2].challenger.sight = 'far';
  assert.deepEqual(validateMap(file, { kinds: 10 }).map(p => p.path), ['entities[2].challenger.sight']);
});

test('a challenger is fought for real: their whole party, at their skill, and winning is remembered', () => {
  const { state } = build(a => { a.challenger.party = [{ species: 'mistling', level: 1 }, { species: 'mistling', level: 1 }]; }, [], undefined, true);
  // A party strong enough that the outcome is not in doubt.
  state.party = state.party.map(c => ({ ...c, level: 40, vigor: 400 }));
  walkInto(state, ANGLER.x, ANGLER.y + 3);
  for (let i = 0; i < 20 && state.battle === null; i++) step(state, confirm, DT);
  assert.ok(state.battle, 'the challenge became a battle');
  assert.equal(state.battle!.kind, 'trainer');
  assert.equal(state.battle!.sides[1].party.length, 2, 'the whole party came');
  for (let turn = 0; turn < 200 && state.battle && state.battle.phase !== 'ended'; turn++) {
    const move = state.battle.phase === 'choose' ? { kind: 'move' as const, slot: 0 } : undefined;
    step(state, move ? { ...IDLE, battle: move } : IDLE, DT);
  }
  assert.equal(state.battle!.outcome, 'won');
  step(state, confirm, DT);
  assert.equal(state.battle, null);
  assert.equal(isDefeated(state, 'tarn-angler'), true, 'the defeat is remembered');
});

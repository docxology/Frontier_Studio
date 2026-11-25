// Resting and recovering: the rest point, the `rest` step, what a lost battle does, and that saves carry the rest point.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { legalActions } from '../src/rules/battle.ts';
import { createCreature, statsOf } from '../src/rules/creature.ts';
import { anyCanAct } from '../src/rules/party.ts';
import { beginBattle, endBattle } from '../src/sim/battles.ts';
import { switchMap } from '../src/sim/maps.ts';
import { restart } from '../src/sim/replay.ts';
import { healParty, restPointOf, restProblems, startRestPoint } from '../src/sim/rest.ts';
import { loadGame, saveGame, SaveError } from '../src/sim/save.ts';
import { runEntityScript } from '../src/sim/script.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { describeEvent } from '../src/sim/events.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const DT = 1 / 60;
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);

/** Play a battle on to its end, always choosing the first thing a creature may do. */
function playOut(state: GameState): void {
  for (let i = 0; i < 400 && state.battle !== null && state.battle.phase !== 'ended'; i++) {
    const legal = legalActions(state.battle, 0);
    const action = legal.find(a => a.kind === 'move' || a.kind === 'scramble') ?? legal.find(a => a.kind === 'switch') ?? legal[0]!;
    step(state, { ...IDLE, battle: action }, DT);
  }
  assert.equal(state.battle?.phase, 'ended');
}

const leave = (state: GameState): SimEvent[] => {
  drain(state);
  step(state, { ...IDLE, confirm: true }, DT);
  return drain(state);
};

const frail = (state: GameState): void => {
  const kit = state.battleData!;
  state.party = [createCreature(kit.species.mistling!, 1, 5, kit.moves)];
};

/** Lose a battle against a creature far stronger than the party. */
function lose(state: GameState): SimEvent[] {
  assert.ok(beginBattle(state, { species: 'cindrel', level: 30 }));
  playOut(state);
  assert.equal(state.battle!.outcome, 'lost');
  return leave(state);
}

/** Say every line of the running script until it is done. */
function finishScript(state: GameState): void {
  for (let i = 0; i < 20 && state.progress.runner.script !== null; i++) step(state, { ...IDLE, confirm: true }, DT);
  assert.equal(state.progress.runner.script, null, 'the script finished');
}

const where = (state: GameState): [string, number, number] => [state.world.current, Math.floor(state.player.x), Math.floor(state.player.y)];

test('a game that has not rested has the start as its rest point', () => {
  const { state } = bootFromDisk();
  assert.equal(state.rest, undefined);
  assert.deepEqual(restPointOf(state), { map: 'meadow', x: 10, y: 18 });
  assert.deepEqual(startRestPoint(state), restPointOf(state));
});

test('a lost battle ends in the open: the player is back at the start, the party whole, one event says so, and the game goes on into a second battle', () => {
  const { state } = bootFromDisk();
  frail(state);
  for (let i = 0; i < 30; i++) step(state, { ...IDLE, axisX: 1 }, DT);
  assert.notDeepEqual(where(state), ['meadow', 10, 18], 'the player had walked away');
  const events = lose(state);
  assert.deepEqual(events.map(e => e.type), ['battle-ended', 'map-left', 'map-entered', 'party-recovered']);
  assert.deepEqual(events.at(-1), { type: 'party-recovered', map: 'meadow', x: 10, y: 18 });
  assert.deepEqual(where(state), ['meadow', 10, 18]);
  assert.equal(state.battle, null);
  const species = state.battleData!.species.mistling!;
  assert.equal(state.party[0]!.vigor, statsOf(state.party[0]!, species).vigor, 'the party is at full vigor');
  assert.ok(state.party[0]!.moves.every(m => m.uses > 0), 'and has its moves back');
  assert.equal(state.knowledge.cindrel!.level, 'seen', 'what was learned is kept');
  assert.match(describeEvent(events.at(-1)!), /party recovered/);
  // The game is not dead: a second battle begins, and the player can walk.
  assert.ok(beginBattle(state, { species: 'brookit', level: 2 }), 'a second battle begins');
  assert.equal(state.battle!.phase, 'choose');
});

test('resting at the hearth heals the party and makes the hut the rest point; losing then returns to the hut', () => {
  const { state } = bootFromDisk();
  frail(state);
  state.party = state.party.map(c => ({ ...c, vigor: 1, moves: c.moves.map(m => ({ ...m, uses: 0 })) }));
  switchMap(state, 'hut', 8, 7);
  drain(state);
  assert.ok(runEntityScript(state, 'hearth-note'));
  finishScript(state);
  const species = state.battleData!.species.mistling!;
  assert.equal(state.party[0]!.vigor, statsOf(state.party[0]!, species).vigor);
  assert.ok(state.party[0]!.moves.every(m => m.uses > 0));
  assert.deepEqual(state.rest, { map: 'hut', x: 8, y: 7 });
  // Out of the hut and into a lost battle on the meadow: the player wakes in the hut.
  switchMap(state, 'meadow', 22, 6);
  const events = lose(state);
  assert.deepEqual(events.map(e => e.type), ['battle-ended', 'map-left', 'map-entered', 'party-recovered']);
  assert.deepEqual(where(state), ['hut', 8, 7]);
  assert.equal(state.map, state.world.maps.hut!.map, 'the state reads the hut');
  assert.equal(state.rest!.map, 'hut', 'the rest point stays');
  assert.ok(anyCanAct(state.party));
});

test('a later rest replaces an earlier one, and a restart forgets them', () => {
  const { state } = bootFromDisk();
  switchMap(state, 'hut', 8, 7);
  runEntityScript(state, 'hearth-note');
  finishScript(state);
  assert.deepEqual(state.rest, { map: 'hut', x: 8, y: 7 });
  switchMap(state, 'hut', 7, 8);
  runEntityScript(state, 'hearth-note');
  finishScript(state);
  assert.deepEqual(state.rest, { map: 'hut', x: 7, y: 8 });
  restart(state);
  assert.equal(state.rest, undefined);
  assert.deepEqual(restPointOf(state), { map: 'meadow', x: 10, y: 18 });
});

test('a battle never begins when no creature can fight, by an encounter, a script or a direct call', () => {
  const { state } = bootFromDisk();
  frail(state);
  state.party = state.party.map(c => ({ ...c, vigor: 0 }));
  assert.equal(anyCanAct(state.party), false);
  assert.equal(beginBattle(state, { species: 'brookit', level: 2 }), false);
  assert.equal(beginBattle(state, { species: 'brookit', level: 2 }, 'trainer', [{ species: 'brookit', level: 2 }]), false);
  assert.equal(state.battle, null);
  state.events.push({ type: 'battle-requested', opponent: { species: 'brookit', level: 2 } });
  step(state, IDLE, DT);
  assert.equal(state.battle, null, 'a script asking for a battle gets none');
  // One creature able to act is enough.
  state.party = [...state.party, createCreature(state.battleData!.species.mistling!, 2, 9, state.battleData!.moves)];
  assert.equal(beginBattle(state, { species: 'brookit', level: 2 }), true);
});

test('healing a party that is whole changes nothing', () => {
  const { state } = bootFromDisk();
  const before = JSON.stringify(state.party);
  healParty(state);
  assert.equal(JSON.stringify(state.party), before);
});

test('the rest point is saved when set, loads back, and an old save loads with the start', () => {
  const { project, state } = bootFromDisk();
  const plain = saveGame(state, project);
  assert.equal('rest' in plain, false, 'a game that never rested saves no rest point');
  assert.equal(loadGame(plain, project, state.map).rest, undefined);
  switchMap(state, 'hut', 8, 7);
  runEntityScript(state, 'hearth-note');
  finishScript(state);
  const saved = JSON.parse(JSON.stringify(saveGame(state, project)));
  assert.deepEqual(saved.rest, { map: 'hut', x: 8, y: 7 });
  const loaded = loadGame(saved, project, state.map);
  assert.deepEqual(loaded.rest, { map: 'hut', x: 8, y: 7 });
  // Losing after loading returns to the hut too.
  frail(loaded);
  switchMap(loaded, 'meadow', 22, 6);
  lose(loaded);
  assert.deepEqual(where(loaded), ['hut', 8, 7]);
  // A save from before resting (no field at all) loads with the start as its rest point.
  delete saved.rest;
  assert.deepEqual(restPointOf(loadGame(saved, project, state.map)), { map: 'meadow', x: 10, y: 18 });
});

test('a save with a rest point that is not a place of the game is refused with every reason', () => {
  const { project, state } = bootFromDisk();
  const base = JSON.parse(JSON.stringify(saveGame(state, project)));
  for (const bad of [{ map: 'cellar', x: 1, y: 1 }, { map: 'hut', x: 99, y: 1 }, { map: 'hut', x: 1.5, y: 1 }, 'hut', null]) {
    assert.throws(() => loadGame({ ...base, rest: bad }, project, state.map), SaveError, JSON.stringify(bad));
  }
  assert.deepEqual(restProblems({ map: 'hut', x: 1, y: 1 }, { hut: { width: 16, height: 12 } }), []);
});

test('the rest step is part of the project format: the starter hearth has one and validates, a rest step with a field of its own does not', () => {
  const { stored, maps } = readProject();
  assert.deepEqual(validateProject(stored, ['sample'], maps), []);
  const hut = structuredClone(maps.hut) as { entities: { id: string; script: { steps: { do: string }[] }[] }[] };
  const hearth = hut.entities.find(e => e.id === 'hearth-note')!;
  assert.deepEqual(hearth.script[0]!.steps.map(s => s.do), ['say', 'rest', 'say']);
  Object.assign(hearth.script[0]!.steps[1]!, { extra: 1 });
  const problems = validateProject(stored, ['sample'], { ...maps, hut });
  assert.ok(problems.some(p => /extra/.test(p.path + p.message)), 'a rest step has no fields of its own');
});

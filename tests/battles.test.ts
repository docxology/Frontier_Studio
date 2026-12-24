// Battles inside the simulation: how one begins, that the world stands still meanwhile, how each
// outcome plays out, and that saves and recordings carry a battle exactly.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { legalActions, type Action } from '../src/rules/battle.ts';
import { createCreature } from '../src/rules/creature.ts';
import {
  battleProblems, beginBattle, ITEM_CODE_BASE, chooseOpponentAction, decodeBattleAction, encodeBattleAction, endBattle, isBattleCode, submitBattleAction, summarizeBattle, viewBattle,
} from '../src/sim/battles.ts';
import { digest, checkRecording, newGame, record, replay, restart, type Recording } from '../src/sim/replay.ts';
import { loadGame, saveGame, SaveError } from '../src/sim/save.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { zoneAt } from '../src/world/encounters.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const DT = 1 / 60;
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);

/** The first run of grass the player can walk east along, as a tile. */
function grassRun(state: GameState): { x: number; y: number } {
  const { map } = state;
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width - 6; x++) if ([0, 1, 2, 3, 4, 5].every(k => zoneAt(map, x + k, y) !== 0)) return { x, y };
  throw new Error('the starter has no run of six grass tiles');
}

/** The starter with every zone certain, and the player standing at the start of a run of grass. */
function certainProject(): { project: Project; maps: Record<string, unknown> } {
  const { stored, maps } = readProject();
  const project = structuredClone(stored) as unknown as { encounters: { chance: number }[]; world: { start: { map: string; x: number; y: number } } } & Project;
  const probe = bootProject(stored, { maps }).state;
  const at = grassRun(probe);
  project.world.start = { map: project.world.start.map, x: at.x, y: at.y };
  for (const table of project.encounters) table.chance = 1;
  return { project, maps };
}

/** What the player does in a battle when left to a simple policy: the first move, the first creature standing, or whatever `want` says. */
function nextAction(state: GameState, want?: (legal: Action[]) => Action | undefined): Action {
  const legal = legalActions(state.battle!, 0);
  return want?.(legal) ?? legal.find(a => a.kind === 'move' || a.kind === 'scramble') ?? legal.find(a => a.kind === 'switch') ?? legal[0]!;
}

/** Play the battle on to its end, feeding one choice per step; returns every event of every turn. */
function playOut(state: GameState, want?: (legal: Action[]) => Action | undefined): SimEvent[] {
  const seen: SimEvent[] = [];
  for (let i = 0; i < 400 && state.battle !== null && state.battle.phase !== 'ended'; i++) {
    step(state, { ...IDLE, battle: nextAction(state, want) }, DT);
    seen.push(...drain(state));
  }
  assert.equal(state.battle?.phase, 'ended', 'the battle ended');
  return seen;
}

const leave = (state: GameState): SimEvent[] => {
  step(state, { ...IDLE, confirm: true }, DT);
  return drain(state);
};

/** The battle on, or a failure. (A loop that waits for one narrows the type to null, so the check is a function.) */
function onBattle(state: GameState): NonNullable<GameState['battle']> {
  assert.ok(state.battle, 'a battle is on');
  return state.battle;
}

const withParty = (state: GameState, species: string, level: number, seed = 5): void => {
  const kit = state.battleData!;
  state.party = [createCreature(kit.species[species]!, level, seed, kit.moves)];
};

test('an encounter begins a wild battle in the same step, from the encounter generator, and a project with no party gets only the text', () => {
  const { project, maps } = certainProject();
  const state = newGame(project, maps);
  assert.equal(state.battle, null);
  let met: SimEvent | undefined;
  for (let i = 0; i < 120 && state.battle === null; i++) {
    step(state, { ...IDLE, axisX: 1 }, DT);
    met = drain(state).find(e => e.type === 'encounter') ?? met;
  }
  assert.ok(met && met.type === 'encounter', 'an encounter was met');
  const battle = onBattle(state);
  assert.equal(battle.kind, 'wild');
  assert.equal(battle.sides[1].party[0]!.species, met.species);
  assert.equal(battle.sides[1].party[0]!.level, met.level);
  assert.equal(battle.sides[0].party[0]!.species, 'mistling', 'the starting creature is the one in play');
  assert.deepEqual(battle.sides[0].party, state.party, 'the battle starts from the party as it is');

  // The same game without anything able to fight meets creatures and starts nothing.
  for (const empty of [[], [{ ...state.party[0]!, vigor: 0 }]]) {
    const idle = newGame(project, maps);
    idle.party = empty;
    const events: SimEvent[] = [];
    for (let i = 0; i < 120; i++) {
      step(idle, { ...IDLE, axisX: 1 }, DT);
      events.push(...drain(idle));
    }
    assert.ok(events.some(e => e.type === 'encounter'), 'creatures were still met');
    assert.equal(idle.battle, null, 'no battle');
    assert.ok(idle.player.x > idle.map.spawn.x + 2, 'and the player walked on');
    assert.ok(!events.some(e => e.type === 'battle-started'));
  }
});

test('an encounter and the battle that follows it are one deterministic sequence', () => {
  const { project, maps } = certainProject();
  const run = () => {
    const state = newGame(project, maps);
    for (let i = 0; i < 120 && state.battle === null; i++) step(state, { ...IDLE, axisX: 1 }, DT);
    return { battle: structuredClone(state.battle), rng: state.encounters.rng, at: state.time };
  };
  assert.deepEqual(run(), run());
  const state = newGame(project, maps);
  const before = state.encounters.rng;
  assert.ok(beginBattle(state, { species: 'fernwick', level: 4 }));
  assert.notEqual(state.encounters.rng, before, 'the seeds were drawn from the encounter generator');
});

test('the world stands still while a battle is on: no walking, no time, no new sightings of ground; a view switch still works', () => {
  const state = bootFromDisk().state;
  assert.ok(beginBattle(state, { species: 'fernwick', level: 3 }));
  drain(state);
  const player = { ...state.player };
  const field = Float32Array.from(state.field.values);
  for (let i = 0; i < 120; i++) step(state, { ...IDLE, axisX: 1, axisY: 1, sprint: true, interact: true }, DT);
  assert.deepEqual({ ...state.player }, player);
  assert.equal(state.time, 0);
  assert.deepEqual(Float32Array.from(state.field.values), field);
  assert.equal(state.battle!.turn, 1, 'and nothing was chosen');
  assert.deepEqual(drain(state), []);
  // The switch steps through the three views, in a battle as out of one, and a direct choice works too.
  const cycle: [Partial<typeof IDLE>, GameState['view'], GameState['view']][] = [
    [{ toggleView: true }, 'chase', 'topdown'],
    [{ toggleView: true }, 'firstperson', 'chase'],
    [{ toggleView: true }, 'topdown', 'firstperson'],
    [{ setView: 'firstperson' }, 'firstperson', 'topdown'],
  ];
  for (const [intent, view, from] of cycle) {
    step(state, { ...IDLE, ...intent }, DT);
    assert.equal(state.view, view);
    assert.deepEqual(drain(state), [{ type: 'view-changed', view, from }]);
  }
});

test('a battle won: the party comes back with its experience, the foe is seen, the confirm leaves it', () => {
  const state = bootFromDisk().state;
  withParty(state, 'fernwick', 30);
  const before = state.party[0]!;
  assert.ok(beginBattle(state, { species: 'cindrel', level: 2 }));
  assert.equal(state.knowledge.cindrel, undefined, 'a species not yet met');
  const events = playOut(state);
  assert.equal(state.battle!.outcome, 'won');
  assert.ok(events.some(e => e.type === 'battle-turn'));
  assert.equal(state.party[0]!.experience, before.experience, 'nothing is carried back before the player leaves');
  const after = leave(state);
  assert.deepEqual(after, [{ type: 'battle-ended', outcome: 'won' }]);
  assert.equal(state.battle, null);
  assert.ok(state.party[0]!.experience > before.experience, 'the resolver awarded experience, and it came back');
  assert.ok(state.party[0]!.vigor > 0);
  assert.equal(state.knowledge.cindrel!.level, 'seen', 'the foe is now seen');
  assert.equal(state.knowledge.fernwick!.level, 'mastered', 'a creature that reached level 20 masters what it holds');
  // The world runs again.
  const x = state.player.x;
  for (let i = 0; i < 20; i++) step(state, { ...IDLE, axisX: 1 }, DT);
  assert.ok(state.player.x > x);
});

test('a battle lost: the player is sent to the rest point and the party is healed (src/sim/rest.ts)', () => {
  const state = bootFromDisk().state;
  withParty(state, 'mistling', 1);
  assert.ok(beginBattle(state, { species: 'cindrel', level: 30 }));
  playOut(state);
  assert.equal(state.battle!.outcome, 'lost');
  assert.deepEqual(leave(state).map(e => e.type), ['battle-ended', 'map-left', 'map-entered', 'party-recovered']);
  assert.ok(state.party[0]!.vigor > 0, 'the party is healed');
  assert.ok(beginBattle(state, { species: 'mistling', level: 2 }), 'the game goes on into another battle');
  assert.equal(state.knowledge.cindrel!.level, 'seen');
});

test('a battle fled: running is a choice, it works in the end, and nothing is lost', () => {
  const state = bootFromDisk().state;
  withParty(state, 'mistling', 5);
  assert.ok(beginBattle(state, { species: 'brookit', level: 5 }));
  const events = playOut(state, legal => legal.find(a => a.kind === 'run'));
  assert.equal(state.battle!.outcome, 'fled');
  const turns = events.filter((e): e is Extract<SimEvent, { type: 'battle-turn' }> => e.type === 'battle-turn');
  assert.ok(turns.some(t => t.events.some(e => e.type === 'run' && e.success)));
  leave(state);
  assert.equal(state.battle, null);
  assert.ok(state.party[0]!.vigor > 0);
});

test('a switch and the replacement after a faint are played; the opponent replaces its own creature without being asked', () => {
  const state = bootFromDisk().state;
  const kit = state.battleData!;
  state.party = [createCreature(kit.species.mistling!, 2, 1, kit.moves), createCreature(kit.species.fernwick!, 30, 2, kit.moves)];
  assert.ok(beginBattle(state, { species: 'cindrel', level: 20 }));
  const events = playOut(state);
  const kinds = events.flatMap(e => (e.type === 'battle-turn' ? e.events.map(x => x.type) : []));
  assert.ok(kinds.includes('faint'));
  assert.ok(kinds.includes('needs-replacement') || state.battle!.outcome !== null);
  assert.equal(state.battle!.sides[0].party.length, 2);
});

test('the same seed and the same choices give the same battle and the same digest', () => {
  const play = () => {
    const state = bootFromDisk().state;
    withParty(state, 'cindrel', 8, 7);
    beginBattle(state, { species: 'fernwick', level: 8 });
    const log = playOut(state);
    return { log, digest: digest(state), battle: structuredClone(state.battle) };
  };
  const a = play();
  assert.deepEqual(play(), a);
  assert.match(a.digest, /^[0-9a-f]{16}$/);
  // A different encounter generator state is a different battle.
  const other = bootFromDisk().state;
  withParty(other, 'cindrel', 8, 7);
  other.encounters.rng = 12345;
  beginBattle(other, { species: 'fernwick', level: 8 });
  assert.notDeepEqual(playOut(other), a.log);
});

test('the opponent policy is a pure choice among its legal actions, one function to replace', () => {
  const state = bootFromDisk().state;
  beginBattle(state, { species: 'fernwick', level: 6 });
  const battle = state.battle!;
  const frozen = structuredClone(battle);
  const seen = new Set<string>();
  for (let t = 0; t < 40; t++) {
    const b = { ...battle, turn: t + 1 };
    const choice = chooseOpponentAction(b, state.battleData!)!;
    assert.deepEqual(choice, chooseOpponentAction(b, state.battleData!), 'the same battle, the same choice');
    assert.ok(legalActions(b, 1).some(a => a.kind === choice.kind && (a.kind !== 'move' || (choice.kind === 'move' && a.slot === choice.slot))));
    seen.add(JSON.stringify(choice));
  }
  assert.ok(seen.size > 1, 'it does not always choose the same thing');
  assert.deepEqual(battle, frozen);
  // Nothing to choose when it owes no action.
  assert.equal(chooseOpponentAction({ ...battle, phase: 'replace', pending: [0] }, state.battleData!), null);
});

test('a script that waits for its battle goes on when the battle is left, and at once when nothing can fight', () => {
  const { stored, maps } = readProject();
  const make = () => {
    const project = structuredClone(stored) as Record<string, any>;
    const files = structuredClone(maps) as Record<string, any>;
    project.flags = [...project.flags, { id: 'a', kind: 'flag' }];
    project.events = [...project.events, { id: 'duel', trigger: { kind: 'interact', entity: 'bell' }, steps: [{ do: 'battle', opponent: { species: 'brookit', level: 3 }, wait: true }, { do: 'set', flag: 'a' }] }];
    files.meadow.entities = [...files.meadow.entities, { id: 'bell', kind: 'sign', x: 12, y: 9, interact: { text: 'Plain bell.' } }];
    const { state } = bootProject(project, { maps: files });
    Object.assign(state.player, { x: 11.5, y: 9.5, angle: 0 });
    return state;
  };
  const state = make();
  step(state, { ...IDLE, interact: true }, DT);
  assert.ok(state.battle, 'the script began the battle');
  assert.equal(state.progress.runner.waiting, 'battle');
  playOut(state);
  assert.equal(state.progress.flags.a, 0, 'still waiting for the battle to be left');
  leave(state);
  step(state, IDLE, DT);
  assert.equal(state.progress.flags.a, 1, 'the script went on');

  const none = make();
  none.party = [];
  step(none, { ...IDLE, interact: true }, DT);
  step(none, IDLE, DT);
  assert.equal(none.battle, null);
  assert.equal(none.progress.flags.a, 1, 'with nothing able to fight the wait is not kept for ever');
});

test('a recording carries each battle choice; replaying gives the same digest, and runs of five, seven and nine entries still parse', () => {
  const { project, maps } = certainProject();
  const recorder = record(project, newGame(project, maps));
  // Drive a second copy by hand beside the recorder so the choices can depend on the battle.
  const live = newGame(project, maps);
  const both = (intent: Parameters<typeof step>[1]) => {
    recorder.step(intent);
    step(live, intent, DT);
    drain(live);
  };
  for (let i = 0; i < 120 && live.battle === null; i++) both({ ...IDLE, axisX: 1 });
  assert.ok(live.battle, 'a battle began while recording');
  for (let i = 0; i < 400 && live.battle!.phase !== 'ended'; i++) both({ ...IDLE, battle: nextAction(live) });
  both({ ...IDLE, confirm: true });
  assert.equal(live.battle, null);
  for (let i = 0; i < 30; i++) both({ ...IDLE, axisX: -1 });
  const recording = JSON.parse(JSON.stringify(recorder.stop())) as Recording;
  assert.deepEqual(checkRecording(recording), []);
  assert.ok(recording.runs.some(r => r.length === 10), 'battle choices are written as a tenth entry');
  assert.ok(recording.runs.every(r => [5, 7, 9, 10].includes(r.length)));
  assert.equal(replay(project, recording, maps).digest, recording.digest);
  assert.equal(digest(live), recording.digest, 'and the live game agrees');
  // The format stays compatible and strict.
  assert.deepEqual(checkRecording({ ...recording, runs: [[1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0, 1]] }), []);
  assert.match(checkRecording({ ...recording, runs: [[1, 0, 0, 0, 0, 0, 0, 0, 0, 8]] }).join(), /battle choice 8/);
  assert.match(checkRecording({ ...recording, runs: [[1, 0, 0, 0, 0, 0, 0, 0, 2, 1]] }).join(), /interact and confirm/);
});

test('every battle choice survives the recording code, and the codes are exactly the choices', () => {
  const all: Action[] = [
    ...[0, 1, 2, 3].map((slot): Action => ({ kind: 'move', slot })),
    { kind: 'scramble' }, { kind: 'run' }, { kind: 'capture' },
    ...[0, 1, 2, 3, 4, 5].map((to): Action => ({ kind: 'switch', to })),
  ];
  const codes = all.map(encodeBattleAction);
  assert.equal(new Set(codes).size, all.length);
  assert.deepEqual(codes.map(c => decodeBattleAction(c)), all);
  assert.deepEqual([...Array(ITEM_CODE_BASE).keys()].filter(isBattleCode), [0, ...codes].sort((a, b) => a - b));
  assert.equal(decodeBattleAction(0), undefined);
});

test('a battle is saved and loaded in the middle: the same choices then give the same ending', () => {
  const booted = bootFromDisk();
  const { state } = booted;
  withParty(state, 'cindrel', 9, 3);
  beginBattle(state, { species: 'brookit', level: 9 });
  step(state, { ...IDLE, battle: nextAction(state) }, DT);
  drain(state);
  assert.equal(state.battle!.phase, 'choose');
  const data = JSON.parse(JSON.stringify(saveGame(state, booted.project)));
  assert.ok(data.battle, 'the save holds the battle');
  const loaded = loadGame(data, booted.project, state.map, state.tuning);
  assert.deepEqual(loaded.battle, state.battle);
  assert.equal(loaded.encounters.rng, state.encounters.rng);
  assert.equal(digest(loaded), digest(state));
  const a = playOut(state);
  const b = playOut(loaded);
  assert.deepEqual(b, a);
  assert.equal(digest(loaded), digest(state));
  leave(state);
  leave(loaded);
  assert.deepEqual(loaded.party, state.party);
  assert.deepEqual(loaded.knowledge, state.knowledge);

  // A finished battle waiting to be left is saved too, and an old save with no battle loads with none.
  const ended = loadGame(JSON.parse(JSON.stringify(saveGame((() => { const s = bootFromDisk().state; withParty(s, 'fernwick', 30); beginBattle(s, { species: 'mistling', level: 2 }); playOut(s); return s; })(), booted.project))), booted.project, state.map, state.tuning);
  assert.equal(ended.battle!.phase, 'ended');
  const { battle: _gone, ...old } = data;
  assert.equal(loadGame(old, booted.project, state.map, state.tuning).battle, null);
});

test('a save with a battle that cannot be resumed is refused, with every reason', () => {
  const booted = bootFromDisk();
  const { state } = booted;
  beginBattle(state, { species: 'brookit', level: 4 });
  const data = JSON.parse(JSON.stringify(saveGame(state, booted.project)));
  const bad = (change: (b: any) => void) => {
    const copy = structuredClone(data);
    change(copy.battle);
    return assertThrows(() => loadGame(copy, booted.project, state.map, state.tuning));
  };
  const assertThrows = (fn: () => unknown): string => {
    try {
      fn();
    } catch (error) {
      assert.ok(error instanceof SaveError);
      return error.reasons.join('\n');
    }
    throw new Error('the save loaded');
  };
  assert.match(bad(b => (b.phase = 'paused')), /battle\.phase/);
  assert.match(bad(b => (b.sides[1].party[0].species = 'ghost')), /'ghost', which this project does not have/);
  assert.match(bad(b => (b.sides[0].active = 9)), /active must be a position/);
  assert.match(bad(b => (b.rng = { seed: 1.5, draws: 0 })), /battle\.rng/);
  assert.match(bad(b => ((b.phase = 'ended'), (b.outcome = null))), /outcome/);
  assert.deepEqual(battleProblems(data.battle, booted.state.battleData), []);
  assert.match(battleProblems(data.battle, null)[0]!, /no species or moves/);
});

test('a saved battle naming a species or move after an Object.prototype property is refused', () => {
  const booted = bootFromDisk();
  const { state } = booted;
  beginBattle(state, { species: 'brookit', level: 4 });
  const data = JSON.parse(JSON.stringify(saveGame(state, booted.project)));
  for (const key of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const copy = structuredClone(data);
    copy.battle.sides[1].party[0].species = key;
    copy.battle.sides[1].party[0].moves[0].id = key;
    const reasons = battleProblems(copy.battle, booted.state.battleData);
    assert.ok(reasons.some(r => r.includes(`is a '${key}', which this project does not have`)), key);
    assert.ok(reasons.some(r => r.includes(`knows '${key}', which this project does not have`)), key);
    assert.throws(() => loadGame(copy, booted.project, state.map, state.tuning), (e: unknown) => {
      assert.ok(e instanceof SaveError);
      assert.match(e.message, new RegExp(`which this project does not have`));
      return true;
    }, key);
  }
});

test('a restart leaves the battle; a battle in the summary, the digest and the party are all plain data', () => {
  const booted = bootFromDisk();
  const { state, project } = booted;
  const idle = digest(state);
  beginBattle(state, { species: 'fernwick', level: 3 });
  assert.notEqual(digest(state), idle, 'a battle on is part of the digest');
  const s = summarizeBattle(state)!;
  assert.equal(s.phase, 'choose');
  assert.equal(s.actives[1]!.species, 'fernwick');
  assert.ok(s.legal.length >= 2);
  assert.deepEqual(JSON.parse(JSON.stringify(state.battle)), state.battle);
  restart(state, project);
  assert.equal(state.battle, null);
  assert.equal(digest(state), idle, 'and with none it digests as it always did');
  assert.equal(summarizeBattle(state), null);
});

test('submitting out of turn or an action that is not legal throws a sentence and changes nothing', () => {
  const state = bootFromDisk().state;
  assert.throws(() => submitBattleAction(state, { kind: 'run' }), /no battle/);
  beginBattle(state, { species: 'fernwick', level: 3 });
  const frozen = structuredClone(state.battle);
  assert.throws(() => submitBattleAction(state, { kind: 'switch', to: 3 }), /may not/);
  assert.throws(() => endBattle(state), /finished/);
  assert.deepEqual(state.battle, frozen);
});

test('a wild creature can be attuned from the battle: it joins the party, its species is captured, and the battle ends', () => {
  let caught = false;
  // Capture is a seeded chance, so try from several games; each attempt that fails lets the opponent act.
  for (let seed = 0; seed < 40 && !caught; seed++) {
    const state = bootFromDisk().state;
    state.encounters.rng = seed + 1;
    assert.ok(beginBattle(state, { species: 'fernwick', level: 2 }));
    assert.ok(viewBattle(state.battle!, state.battleData!).legal.some(a => a.kind === 'capture'), 'capture is offered in a wild battle');
    const before = state.party.length + state.storage.length;
    for (let turn = 0; turn < 12 && state.battle!.phase === 'choose'; turn++) step(state, { ...IDLE, battle: { kind: 'capture' } }, 1 / 60);
    if (state.battle!.outcome !== 'captured') continue;
    caught = true;
    step(state, { ...IDLE, confirm: true }, 1 / 60);
    assert.equal(state.battle, null);
    assert.equal(state.party.length + state.storage.length, before + 1);
    assert.ok([...state.party, ...state.storage].some(c => c.species === 'fernwick'));
    assert.equal(state.knowledge.fernwick?.level, 'captured');
  }
  assert.ok(caught, 'at least one of forty seeded attempts succeeds');
});

test('capture round-trips through the recording code and is not offered against a challenger', () => {
  assert.deepEqual(decodeBattleAction(encodeBattleAction({ kind: 'capture' })), { kind: 'capture' });
  const state = bootFromDisk().state;
  assert.ok(beginBattle(state, { species: 'fernwick', level: 2 }, 'trainer'));
  assert.equal(viewBattle(state.battle!, state.battleData!).legal.some(a => a.kind === 'capture'), false);
});

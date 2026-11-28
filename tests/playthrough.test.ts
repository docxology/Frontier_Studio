// Q-01: the starter is a complete game. A scripted player (tools/playthrough/, following games/starter/playthrough.mjs) plays it from its start to its
// ending through the real simulation and records every step; these tests hold the recordings to their digests and
// to what a finished game must be: every task done, the ending reached, every beacon lit, every map gleaming, and
// the same game completed whether it is played from above or on the ground.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { stageOf } from '../src/reveal/reveal.ts';
import { getFlag } from '../src/sim/flags.ts';
import { REPLAY_DT, type Recording, checkRecording, digest, newGame, replay, stepCount } from '../src/sim/replay.ts';
import { decodeBattleAction } from '../src/sim/battles.ts';
import type { GameState, Intent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { onCentre } from '../src/sim/walk.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { playGame } from '../tools/playthrough/index.mjs';
// @ts-expect-error plain JavaScript game module without declarations
import * as plan from '../games/starter/playthrough.mjs';
// @ts-expect-error plain JavaScript game module without declarations
import { MAIN_TASKS } from '../games/starter/build/content.mjs';
import { gameFile, readProject } from './support/project.ts';

const load = (name: string): Recording => JSON.parse(readFileSync(gameFile(`recordings/${name}.json`), 'utf8'));
const { stored, maps } = readProject();
const project = stored as Project;

const RECORDINGS = { topdown: load('playthrough'), chase: load('playthrough-chase'), firstperson: load('playthrough-firstperson') } as const;
type View = keyof typeof RECORDINGS;

// Each recording is replayed once and shared by the tests; a replay is about a second.
const replayed = new Map<View, ReturnType<typeof replay>>();
const played = (view: View) => {
  let r = replayed.get(view);
  if (!r) replayed.set(view, (r = replay(project, RECORDINGS[view], maps)));
  return r;
};

for (const view of ['topdown', 'firstperson'] as const) {
  test(`the stored playthrough from ${view === 'topdown' ? 'above' : 'the ground'} is a well-formed recording that replays to its stored digest`, () => {
    const recording = RECORDINGS[view];
    assert.deepEqual(checkRecording(recording), []);
    assert.equal(recording.project, 'starter');
    assert.equal(recording.map, 'meadow');
    assert.ok(stepCount(recording) > 5000, 'a whole game, not a walk');
    const result = played(view);
    assert.equal(result.digest, recording.digest);
    assert.equal(result.state.view, view, 'the whole game was played in this view');
    assert.equal(result.checkpoints.length, Math.floor(stepCount(recording) / 100));
  });

  test(`played from ${view === 'topdown' ? 'above' : 'the ground'}, the game ends: every task done, the ending set, every beacon lit, every map at the metallic stage`, () => {
    const { state } = played(view);
    assert.deepEqual([...state.progress.done].sort(), [...MAIN_TASKS].sort(), 'every task of the game is done');
    assert.equal(getFlag(state, 'journey-complete'), 1, 'the closing passage was spoken');
    assert.equal(state.progress.runner.script, null, 'nothing is left running');
    assert.equal(state.battle, null);
    assert.deepEqual(Object.keys(state.world.maps), ['meadow', 'hut', 'reedway', 'lanternford', 'cinderstair', 'glasswell']);
    let beacons = 0;
    for (const [name, slot] of Object.entries(state.world.maps)) {
      slot.map.tiles.forEach((kind, i) => {
        if (slot.map.kinds![kind]!.key !== 'beacon') return;
        beacons++;
        assert.ok(slot.litBeacons.has(i), `the beacon at (${i % slot.map.width}, ${Math.floor(i / slot.map.width)}) of ${name} is lit`);
      });
      const least = Math.min(...slot.field.values);
      assert.equal(stageOf(least, state.tuning), 'metallic', `every tile of ${name} is at the metallic stage (the least is ${least.toFixed(3)})`);
    }
    assert.equal(beacons, 8, 'three beacons in the meadow, two in the Reedway, and one each in Lanternford, the Cinderstair and Glasswell');
  });
}

test('the playthrough fights its way through: people beaten, wild creatures met and held, a party carried, and a lost battle recovered from', () => {
  const { state } = played('topdown');
  const challengers = ['tarn-angler-beaten', 'heron-beaten', 'gardener-beaten', 'hawker-beaten', 'scout-beaten', 'kiln-beaten'];
  for (const flag of challengers) assert.equal(getFlag(state, flag), 1, flag);
  assert.ok(state.party.length >= 3, 'creatures were caught along the way');
  const ended = state.events.filter(e => e.type === 'battle-ended').map(e => (e.type === 'battle-ended' ? e.outcome : ''));
  assert.ok(ended.includes('won') && ended.includes('captured') && ended.includes('fled'), `outcomes: ${[...new Set(ended)].join(', ')}`);
  const recoveries = state.events.filter(e => e.type === 'party-recovered');
  assert.ok(recoveries.length >= 1, 'at least one lost battle sent the player back to a rest point and the game went on');
  assert.ok(recoveries.every(e => e.type === 'party-recovered' && ['hut', 'reedway', 'lanternford', 'cinderstair'].includes(e.map)), 'a rest point is a bench, an inn or the hearth');
  // The party was healed by resting and by the lost battle; the bag held what the game gave.
  for (const item of ['burr-stone', 'clear-pane', 'thorn-stone']) assert.ok((state.progress.inventory[item] ?? 0) >= 1, `${item} was found or given`);
  assert.equal(state.progress.inventory['reed-lamp'], undefined, 'the reed lamp was given to the lamplighter');
});

test('the same game ends the same way from above and on the ground', () => {
  const top = played('topdown').state;
  const ground = played('firstperson').state;
  assert.deepEqual([...top.progress.done].sort(), [...ground.progress.done].sort());
  const flagsSet = (s: GameState) => Object.entries(s.progress.flags).filter(([, v]) => v !== 0).map(([k]) => k).sort();
  assert.deepEqual(flagsSet(ground), flagsSet(top), 'the same flags are set at the end');
  assert.notEqual(RECORDINGS.topdown.digest, RECORDINGS.firstperson.digest, 'they are different walks');
});

/** A step's intent as the recording stores it. */
function intents(recording: Recording): Intent[] {
  const out: Intent[] = [];
  for (const run of recording.runs) {
    const [count, axisX, axisY, turn, toggle] = run;
    const battle = run[9] === undefined ? undefined : decodeBattleAction(run[9]);
    for (let i = 0; i < count; i++) out.push({ axisX, axisY, turn, toggleView: toggle === 1, look: run[5] ?? 0, sprint: run[6] === 1, interact: run[7] === 1, confirm: run[8] === 1, ...(battle ? { battle } : {}) });
  }
  return out;
}

test('the recording from above, played with the view switched to chase or first person wherever the player stands still, reaches the same state', () => {
  // Walking means different things in the two views (a tile step from above, free movement on the ground), so the
  // walking steps stay as recorded. Wherever the player is at rest on a tile and the recording asks for no movement
  // (dialogue, a battle, a stop), the game is switched to first person for that stretch and back: the simulation
  // does not know the difference, so the final state must be the recorded one.
  const list = intents(RECORDINGS.topdown);
  const state = newGame(project, maps);
  let toggles = 0;
  let inGround = false;
  const still = (i: Intent | undefined): boolean => i !== undefined && i.axisX === 0 && i.axisY === 0 && i.turn === 0 && !i.look;
  for (let n = 0; n < list.length; n++) {
    let intent = list[n]!;
    // A battle stands the world still, and a player at rest on a tile centre has nothing the ground view would drop.
    const quiet = state.battle !== null || (!state.player.stepTo && !state.player.walkCtl && onCentre(state.player));
    // Go to the ground view on the first step of a still stretch of at least four steps; come back on its last step.
    const keep = still(intent) && quiet && still(list[n + 1]);
    if (!inGround && quiet && list.slice(n, n + 4).every(still)) {
      // Alternate between the two close views, so both are exercised.
      intent = { ...intent, setView: toggles % 4 === 0 ? 'firstperson' : 'chase' };
      inGround = true;
      toggles++;
    } else if (inGround && !keep) {
      intent = { ...intent, setView: 'topdown' };
      inGround = false;
      toggles++;
    }
    step(state, intent, REPLAY_DT);
  }
  assert.ok(toggles >= 40, `the view was switched ${toggles} times`);
  assert.equal(inGround, false);
  assert.equal(state.view, 'topdown');
  assert.equal(digest(state), RECORDINGS.topdown.digest, 'the same game, whatever view the quiet stretches were seen in');
});

test('left in first person at the very end, the digest differs only by the view', () => {
  const state = newGame(project, maps);
  const list = intents(RECORDINGS.topdown);
  list.forEach((intent, n) => step(state, n === list.length - 1 ? { ...intent, setView: 'firstperson' } : intent, REPLAY_DT));
  assert.equal(state.view, 'firstperson');
  assert.notEqual(digest(state), RECORDINGS.topdown.digest, 'the view is part of the digest');
  state.view = 'topdown';
  assert.equal(digest(state), RECORDINGS.topdown.digest, 'and nothing else is');
});

for (const view of ['topdown', 'firstperson'] as const) {
  test(`the playthrough tool makes the stored recording from ${view === 'topdown' ? 'above' : 'the ground'} again: the same intents, the same digest`, () => {
    const { recording, stats } = playGame(stored, maps, plan, { view });
    assert.equal(recording.digest, RECORDINGS[view].digest);
    assert.deepEqual(recording.runs, RECORDINGS[view].runs);
    assert.equal(stats.steps, stepCount(RECORDINGS[view]));
  });
}

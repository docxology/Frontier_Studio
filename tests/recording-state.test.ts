// F-10 and F-15: what a recording carries and what its digest covers. The pause menu's changes to the party and the bag are
// part of the intent stream, so a session that used the bag replays to the digest it recorded; the digest holds the party,
// the storage, what is known of each species and the rest point, so a change to any of them moves it, while a recording of
// an earlier format keeps its shorter digest.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { statsOf } from '../src/rules/creature.ts';
import { PARTY_SIZE } from '../src/rules/party.ts';
import { decodeBattleAction } from '../src/sim/battles.ts';
import { applyMenuAction, decodeMenuAction, encodeMenuAction, isMenuCode, planMenuAction, type MenuAction } from '../src/sim/menu-actions.ts';
import { RECORDING_FORMAT, type Recording, checkRecording, digest, newGame, record, replay } from '../src/sim/replay.ts';
import { IDLE, type GameState, type Intent } from '../src/sim/state.ts';
import { gameFile, readProject } from './support/project.ts';

const { stored, maps } = readProject();
const project = stored as Project;
const whole: Recording = JSON.parse(readFileSync(gameFile('recordings/playthrough.json'), 'utf8'));

/** The stored whole-game session as one intent per step. */
function* intents(recording: Recording): Generator<Intent> {
  for (const run of recording.runs) {
    const choice = decodeBattleAction(run[9] ?? 0);
    for (let k = 0; k < run[0]; k++) yield { ...IDLE, axisX: run[1], axisY: run[2], turn: run[3], toggleView: run[4] === 1, look: run[5] ?? 0, sprint: run[6] === 1, interact: run[7] === 1, confirm: run[8] === 1, ...(choice === undefined ? {} : { battle: choice }) };
  }
}

const maxVigor = (state: GameState, at: number): number => {
  const c = state.party[at]!;
  return statsOf(c, state.battleData!.species[c.species]!).vigor;
};

/**
 * Play the whole-game recording live, recorded, until a creature is hurt and not fainted, no battle is on and a tonic
 * that heals in the field is held; then stop with the recorder still running.
 */
function sessionUntilHurtWithTonic() {
  const state = newGame(project, maps);
  const recorder = record(project, state);
  const tonics = (project.items ?? []).map((item, index) => ({ item, index })).filter(({ item }) => item.kind === 'tonic');
  assert.ok(tonics.length > 0, 'the starter declares a tonic');
  for (const intent of intents(whole)) {
    recorder.step(intent);
    if (state.battle !== null) continue;
    const at = state.party.findIndex((c, i) => c.vigor > 0 && c.vigor < maxVigor(state, i));
    const held = tonics.find(({ item }) => (state.progress.inventory[item.id] ?? 0) > 0);
    if (at >= 0 && held) return { state, recorder, at, item: held.index, id: held.item.id };
  }
  throw new Error('the whole-game session never left a creature hurt while a tonic was held');
}

test('a session that uses an item from the bag replays to the digest it recorded', () => {
  const { state, recorder, at, item, id } = sessionUntilHurtWithTonic();
  const vigorBefore = state.party[at]!.vigor;
  const heldBefore = state.progress.inventory[id]!;
  recorder.step({ ...IDLE, menu: { kind: 'use', item, at } });
  assert.ok(state.party[at]!.vigor > vigorBefore, 'the creature recovered');
  assert.equal(state.progress.inventory[id], heldBefore - 1 || undefined, 'one tonic is gone');
  for (let i = 0; i < 30; i++) recorder.step(IDLE);
  const recording = JSON.parse(JSON.stringify(recorder.stop())) as Recording;
  assert.equal(recording.format, RECORDING_FORMAT);
  const menuRuns = recording.runs.filter(r => r.length === 12);
  assert.equal(menuRuns.length, 1, 'the change is one run of twelve entries');
  assert.deepEqual(decodeMenuAction(menuRuns[0]![11]!), { kind: 'use', item, at });
  assert.deepEqual(checkRecording(recording), []);
  const again = replay(project, recording, maps);
  assert.equal(again.digest, recording.digest);
  assert.equal(digest(state), recording.digest, 'and the live game agrees');
  assert.deepEqual(again.state.party, state.party);
  assert.deepEqual(again.state.progress.inventory, state.progress.inventory);
  // Without the menu run the same session ends elsewhere: the change is carried, not guessed.
  const without = { ...recording, runs: recording.runs.filter(r => r.length !== 12) };
  assert.notEqual(replay(project, without, maps).digest, recording.digest);
});

test('changes to the party made in the menu replay too, and a refused one is not a change', () => {
  const { state, recorder } = sessionUntilHurtWithTonic();
  const before = state.party.map(c => c.species);
  if (state.party.length < 2) {
    // The first creature is the only one carried: moving it up has nowhere to go and is refused, leaving the state alone.
    assert.equal(applyMenuAction(state, { kind: 'up', at: 0 }).ok, false);
  } else {
    recorder.step({ ...IDLE, menu: { kind: 'down', at: 0 } });
    assert.deepEqual(state.party.map(c => c.species), [...before.slice(1, 2), before[0], ...before.slice(2)]);
  }
  const idle = digest(state);
  const refused = planMenuAction(state, { kind: 'use', item: 0, at: PARTY_SIZE - 1 });
  assert.equal(refused.ok, false, 'nobody stands at the sixth place');
  assert.equal(digest(state), idle, 'planning changes nothing');
  recorder.step({ ...IDLE, menu: { kind: 'store', at: 0 } });
  for (let i = 0; i < 10; i++) recorder.step(IDLE);
  const recording = JSON.parse(JSON.stringify(recorder.stop())) as Recording;
  assert.equal(replay(project, recording, maps).digest, recording.digest);
});

test('menu actions are plain numbers in the recording: every kind round-trips and nothing else decodes', () => {
  const actions: MenuAction[] = [];
  for (let at = 0; at < PARTY_SIZE; at++) {
    for (const kind of ['up', 'down', 'store', 'release'] as const) actions.push({ kind, at });
    for (const item of [0, 1, 7, 39]) actions.push({ kind: 'use', item, at });
  }
  const codes = actions.map(encodeMenuAction);
  assert.equal(new Set(codes).size, codes.length, 'distinct actions have distinct codes');
  actions.forEach((a, i) => assert.deepEqual(decodeMenuAction(codes[i]!), a));
  assert.ok(isMenuCode(0) && decodeMenuAction(0) === undefined);
  // 6 began the later kinds (the standard difficulty, as it happens), so it is a code now; 7 is still none.
  for (const bad of [-1, 1.5, 7, 8 * PARTY_SIZE + 2, Number.NaN]) assert.equal(isMenuCode(bad), false, `${bad}`);
  assert.throws(() => encodeMenuAction({ kind: 'up', at: PARTY_SIZE }), RangeError);
  assert.throws(() => encodeMenuAction({ kind: 'use', item: -1, at: 0 }), RangeError);
});

test('a run with a menu change is checked: its code must be real and its format the current one', () => {
  const base: Recording = { format: RECORDING_FORMAT, project: 'starter', seed: 1, runs: [[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, encodeMenuAction({ kind: 'up', at: 1 })]], digest: '' };
  assert.deepEqual(checkRecording(base), []);
  assert.match(checkRecording({ ...base, runs: [[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7]] })[0]!, /menu change 7/);
  assert.match(checkRecording({ ...base, format: 2 })[0]!, /needs format 3/);
  assert.deepEqual(checkRecording({ ...base, format: 2, runs: [[1, 0, 0, 0, 0]] }), [], 'format 2 stays a format a recording may have');
  assert.match(checkRecording({ ...base, format: 0 })[0]!, /format/);
});

// ---- F-15: the digest covers the whole state -------------------------------------------------

const fresh = (): GameState => {
  const state = newGame(project, maps);
  assert.ok(state.party.length > 0 && state.party[0]!.level > 0, 'the starter begins with a creature');
  return state;
};

test('the digest moves with a party member, a stored creature, a knowledge value and the rest point', () => {
  const base = digest(fresh());
  const changed: [string, (s: GameState) => void][] = [
    ['party level', s => { s.party = s.party.map((c, i) => (i === 0 ? { ...c, level: c.level + 1 } : c)); }],
    ['party vigor', s => { s.party = s.party.map((c, i) => (i === 0 ? { ...c, vigor: c.vigor - 1 } : c)); }],
    ['a move\'s uses', s => { s.party = s.party.map((c, i) => (i === 0 ? { ...c, moves: c.moves.map((m, j) => (j === 0 ? { ...m, uses: m.uses - 1 } : m)) } : c)); }],
    ['a stored creature', s => { s.storage = [...s.storage, s.party[0]!]; }],
    ['a knowledge value', s => { const species = s.party[0]!.species; s.knowledge = { ...s.knowledge, [species]: { ...s.knowledge[species]!, value: s.knowledge[species]!.value / 2 } }; }],
    ['the rest point', s => { s.rest = { map: s.world.current, x: 1, y: 1 }; }],
  ];
  const seen = new Set<string>([base]);
  for (const [what, change] of changed) {
    const s = fresh();
    change(s);
    const d = digest(s);
    assert.notEqual(d, base, `${what} moves the digest`);
    assert.ok(!seen.has(d), `${what} moves it to a digest of its own`);
    seen.add(d);
  }
});

test('the digest does not depend on the order an object lists its keys in', () => {
  const a = fresh();
  const b = fresh();
  b.knowledge = Object.fromEntries(Object.entries(b.knowledge).reverse());
  b.party = b.party.map(c => Object.fromEntries(Object.entries(c).reverse()) as typeof c);
  assert.equal(digest(a), digest(b));
});

test('an earlier format keeps its earlier digest: the same changes do not move it', () => {
  const base = digest(fresh(), 2);
  const s = fresh();
  s.party = s.party.map(c => ({ ...c, level: c.level + 3 }));
  s.storage = [s.party[0]!];
  s.rest = { map: s.world.current, x: 1, y: 1 };
  assert.equal(digest(s, 2), base);
  assert.equal(digest(s, 1), base);
  assert.notEqual(digest(s), digest(fresh()));
});

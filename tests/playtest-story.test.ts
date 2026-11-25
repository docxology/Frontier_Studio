// The playtest's Story and Battle tools: setting a declared flag or counter, and starting a test battle.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bootFromDisk } from './support/project.ts';
import { step } from '../src/sim/step.ts';
import { IDLE } from '../src/sim/state.ts';
import { flagRows, refusedWhileRecording, setFlagValue, startTestBattle } from '../src/studio/playtest/tools.ts';

test('flag rows list every declared flag and counter with its value in the running game', () => {
  const { project, state } = bootFromDisk();
  const rows = flagRows(project, state);
  assert.deepEqual(rows.map(r => r.id), (project.flags ?? []).map(f => f.id));
  assert.ok(rows.some(r => r.kind === 'counter'), 'the starter declares a counter');
  for (const r of rows) assert.equal(r.value, state.progress.flags[r.id] ?? 0);
});

test('setting a flag changes the game; a flag is 0 or 1, a counter a whole number from 0, and only declared names', () => {
  const { project, state } = bootFromDisk();
  const flag = (project.flags ?? []).find(f => f.kind === 'flag')!;
  const counter = (project.flags ?? []).find(f => f.kind === 'counter')!;
  assert.deepEqual(setFlagValue(project, state, flag.id, 1), { ok: true });
  assert.equal(state.progress.flags[flag.id], 1);
  assert.equal(flagRows(project, state).find(r => r.id === flag.id)!.value, 1);
  assert.deepEqual(setFlagValue(project, state, counter.id, 7), { ok: true });
  assert.equal(state.progress.flags[counter.id], 7);
  for (const [id, value] of [[flag.id, 2], [flag.id, -1], [counter.id, 1.5], [counter.id, -3], ['no-such-flag', 1]] as const) {
    const before = state.progress.flags[id];
    const result = setFlagValue(project, state, id, value);
    assert.equal(result.ok, false, `${id} = ${value} is refused`);
    assert.equal(state.progress.flags[id], before, `${id} is left as it was`);
  }
});

test('an event that waits on a flag runs on the next step after the tool sets it', () => {
  const { project, state } = bootFromDisk();
  const event = (project.events ?? []).find(e => e.trigger.kind === 'flag')!;
  assert.ok(event, 'the starter has an event on a flag');
  const id = (event.trigger as { readonly flag: string }).flag;
  step(state, IDLE, 1 / 60);
  assert.ok(!state.events.some(e => e.type === 'dialogue-requested'), 'nothing is said before the flag is set');
  assert.equal(setFlagValue(project, state, id, 1).ok, true);
  let said = false;
  for (let i = 0; i < 5 && !said; i++) {
    step(state, IDLE, 1 / 60);
    said = state.events.some(e => e.type === 'dialogue-requested');
  }
  assert.ok(said, `setting '${id}' runs the event '${event.id}'`);
});

test('a test battle begins against any species at any legal level, and is refused with a reason otherwise', () => {
  const { project, state } = bootFromDisk();
  const species = project.species[0]!.id;
  for (const [s, level] of [['no-such-species', 5], [species, 0], [species, 51], [species, 2.5]] as const) {
    const result = startTestBattle(state, s, level);
    assert.equal(result.ok, false, `${s} at ${level} is refused`);
    assert.equal(state.battle, null);
  }
  assert.deepEqual(startTestBattle(state, species, 5), { ok: true });
  assert.notEqual(state.battle, null);
  const again = startTestBattle(state, species, 5);
  assert.equal(again.ok, false);
  assert.match(again.ok ? '' : again.reason, /already/);
});

test('no test battle begins when nothing in the party can fight', () => {
  const { project, state } = bootFromDisk();
  state.party = state.party.map(c => ({ ...c, vigor: 0 }));
  const result = startTestBattle(state, project.species[0]!.id, 5);
  assert.equal(result.ok, false);
  assert.equal(state.battle, null);
});

test('both tools are refused while recording, like every other tool that a replay cannot repeat', () => {
  for (const tool of ['flags', 'battle'] as const) {
    assert.equal(refusedWhileRecording(tool, false), null);
    assert.match(refusedWhileRecording(tool, true) ?? '', /recording/);
  }
});

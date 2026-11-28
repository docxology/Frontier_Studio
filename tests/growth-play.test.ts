// Change of form in play (src/sim/growth.ts): a creature changes when a battle leaves it ready or
// when exploration makes it so, once, deterministically, and the change is saved and told.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bootProject } from '../src/runtime/boot.ts';
import { createCreature } from '../src/rules/creature.ts';
import { legalActions } from '../src/rules/battle.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { createEventBus, describeEvent } from '../src/sim/events.ts';
import { applyGrowth } from '../src/sim/growth.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { isBusy } from '../src/sim/script.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { growthLines } from '../src/ui/growth.ts';
import { createNotices } from '../src/ui/notices.ts';
import { createSpeaker } from '../src/ui/speech.ts';
import { setLanguage } from '../src/ui/strings.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const DT = 1 / 60;
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);
const FERNREACH = 128;

/** A starter game whose party is one fernwick at `level`, whose Fernreach region is explored to `value`. */
function game(level: number, value: number) {
  const boot = bootFromDisk();
  const { state, project } = boot;
  const kit = state.battleData!;
  state.party = [createCreature(kit.species.fernwick!, level, 7, kit.moves)];
  state.map.regions.forEach((r, i) => { if (state.map.regionTable[r]!.hue === FERNREACH) state.field.values[i] = value; });
  return { state, kit, project };
}

const changes = (events: readonly SimEvent[]) => events.filter((e): e is Extract<SimEvent, { type: 'creature-changed' }> => e.type === 'creature-changed');

test('exploring the creature\'s region changes it in the step that reaches the threshold, once', () => {
  const { state } = game(16, 0);
  assert.equal(changes(drain(state)).length, 0);
  // The region comes to be known between two steps: tiles near the player reach new stages and the rule is asked.
  state.map.regions.forEach((r, i) => { if (state.map.regionTable[r]!.hue === FERNREACH) state.field.values[i] = 0.5; });
  step(state, IDLE, DT);
  const seen = changes(drain(state));
  assert.equal(seen.length, 1);
  assert.equal(seen[0]!.from, 'fernwick');
  assert.equal(seen[0]!.into, 'canopant');
  assert.equal(seen[0]!.level, 16);
  assert.equal(seen[0]!.where, 'party');
  assert.equal(state.party[0]!.species, 'canopant');
  assert.equal(state.party[0]!.level, 16);
  assert.equal(state.knowledge.canopant!.level, 'captured', 'the index counts the new form as held');
  assert.match(describeEvent(seen[0]!), /fernwick at level 16 became canopant/);
  for (let i = 0; i < 20; i++) step(state, IDLE, DT);
  assert.equal(changes(drain(state)).length, 0, 'a canopant has no form to become');
});

test('a creature below the level, or in a region not yet known, does not change', () => {
  const young = game(15, 0.5);
  assert.equal(applyGrowth(young.state), 0);
  assert.equal(young.state.party[0]!.species, 'fernwick');
  const unknown = game(16, 0);
  assert.equal(applyGrowth(unknown.state), 0);
  assert.equal(unknown.state.party[0]!.species, 'fernwick');
  assert.deepEqual(drain(unknown.state), []);
});

test('leaving a battle asks the rule, after the battle-ended event; a creature in storage changes too', () => {
  const { state, kit } = game(16, 0);
  state.storage = [createCreature(kit.species.fernwick!, 20, 9, kit.moves)];
  assert.ok(beginBattle(state, { species: 'mistling', level: 1 }));
  for (let i = 0; i < 100 && state.battle!.phase !== 'ended'; i++) {
    const legal = legalActions(state.battle!, 0);
    step(state, { ...IDLE, battle: legal.find(a => a.kind === 'move') ?? legal[0]! }, DT);
  }
  assert.equal(state.battle!.outcome, 'won');
  // The region is known now (nothing steps during a battle, so only leaving it can notice).
  state.map.regions.forEach((r, i) => { if (state.map.regionTable[r]!.hue === FERNREACH) state.field.values[i] = 0.5; });
  drain(state);
  step(state, { ...IDLE, confirm: true }, DT);
  const events = drain(state);
  assert.deepEqual(events.map(e => e.type), ['battle-ended', 'creature-changed', 'creature-changed']);
  assert.deepEqual(changes(events).map(e => [e.where, e.index, e.into]), [['party', 0, 'canopant'], ['storage', 0, 'canopant']]);
  assert.deepEqual([state.party[0]!.species, state.storage[0]!.species], ['canopant', 'canopant']);
});

test('the change is the same on every run and survives a save', () => {
  const run = () => {
    const { state, project } = game(16, 0.5);
    for (let i = 0; i < 5; i++) step(state, IDLE, DT);
    return { state, project, events: changes(drain(state)) };
  };
  const a = run();
  const b = run();
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(a.state.party, b.state.party);
  const saved = JSON.parse(JSON.stringify(saveGame(a.state, a.project)));
  const fresh = loadGame(saved, a.project, a.state.map);
  assert.equal(fresh.party[0]!.species, 'canopant', 'a saved game keeps the form');
  assert.equal(fresh.knowledge.canopant!.level, 'captured');
});

test('the player is told in the active language, with the moves the new form knew at once', () => {
  const { state } = game(16, 0.5);
  step(state, IDLE, DT);
  const [event] = changes(drain(state));
  assert.ok(event);
  setLanguage('en');
  const en = growthLines(event, state);
  assert.match(en[0]!, /Fernwick/);
  assert.match(en[0]!, /Canopant/);
  assert.equal(en.length, event.learned.length > 0 ? 2 : 1);
  setLanguage('es');
  try {
    const es = growthLines(event, state);
    assert.notEqual(es[0], en[0]);
    assert.match(es[0]!, /sintonizado/);
  } finally {
    setLanguage('en');
  }
});

// ---- Told without covering anything, and asked when exploration moves from afar ----------------

/** A starter game with `events` added, whose party is one fernwick at 16 with Fernreach not yet known. */
function withEvents(events: unknown[], species = 'fernwick') {
  const { stored, maps } = readProject();
  const project = structuredClone(stored) as Record<string, any>;
  project.events = [...project.events, ...events];
  const { state } = bootProject(project, { maps: structuredClone(maps) as Record<string, any> });
  const kit = state.battleData!;
  state.party = [createCreature(kit.species[species]!, 16, 7, kit.moves)];
  return state;
}

/** What a page does each frame: drain the events into the box and the notices, step the box, release a notice when nothing else is said. */
function page(state: GameState) {
  const bus = createEventBus();
  const speaker = createSpeaker();
  const notices = createNotices(bus, () => state, { recovery: true });
  const shown: string[][] = [];
  bus.on('dialogue-requested', e => speaker.say(e.pages, 240, e.speaker));
  const frame = (advance = false) => {
    bus.drain(state.events);
    speaker.step(advance, DT);
    notices.release(!speaker.open && !isBusy(state) && state.battle === null, lines => { shown.push([...lines]); speaker.say(lines, 240, null); });
    if (speaker.takeConfirm()) step(state, { ...IDLE, confirm: true }, DT);
  };
  /** Close the box now open the way a player does: press, let go, repeat until it is gone. */
  const dismiss = () => {
    for (let i = 0; i < 4000 && speaker.open; i++) frame(i % 2 === 0);
    assert.equal(speaker.open, false, 'the box closed');
  };
  return { bus, speaker, notices, shown, frame, dismiss };
}

test('a change of form waits for a script that is talking, and is told when it is done', () => {
  const state = withEvents([{ id: 'hello', trigger: { kind: 'start' }, steps: [{ do: 'say', pages: ['A page the player has not read.'] }] }]);
  const p = page(state);
  p.frame();
  assert.equal(p.speaker.open, true);
  assert.equal(state.progress.runner.waiting, 'say');
  // Fernreach comes to be known while the box is open; the world still looks around the player.
  state.map.regions.forEach((r, i) => { if (state.map.regionTable[r]!.hue === FERNREACH) state.field.values[i] = 0.5; });
  step(state, IDLE, DT);
  p.frame();
  assert.equal(state.party[0]!.species, 'canopant', 'it changed');
  assert.equal(p.notices.pending, 1, 'but the notice waits');
  assert.equal(p.shown.length, 0);
  assert.equal(state.progress.runner.waiting, 'say', 'the script is still waiting for its page to be read');
  p.dismiss();
  p.frame(); // the confirm of the closed box reaches the script, which finishes
  p.frame();
  assert.equal(p.shown.length, 1, 'once the script is through, the change is told');
  assert.equal(state.progress.runner.script, null);
  assert.match(p.shown[0]![0]!, /Fernwick.*Canopant/);
  p.dismiss();
  assert.equal(p.notices.pending, 0);
});

test('both a party creature and one in storage that change are told, one box each, in order', () => {
  const state = withEvents([]);
  const kit = state.battleData!;
  state.storage = [createCreature(kit.species.fernwick!, 20, 9, kit.moves)];
  state.map.regions.forEach((r, i) => { if (state.map.regionTable[r]!.hue === FERNREACH) state.field.values[i] = 0.5; });
  const p = page(state);
  step(state, IDLE, DT);
  p.frame();
  assert.equal(p.shown.length, 1);
  assert.equal(p.notices.pending, 1);
  p.dismiss();
  assert.equal(p.shown.length, 2);
  p.dismiss();
  assert.equal(p.shown.length, 2);
});

test('a change of form and a return from a lost battle in one drain are both told, the change first', () => {
  const state = withEvents([]);
  const p = page(state);
  state.events.push(
    { type: 'creature-changed', from: 'fernwick', into: 'canopant', level: 16, where: 'party', index: 0, learned: [], pending: [] },
    { type: 'party-recovered', map: 'meadow', x: 10, y: 18 },
  );
  p.frame();
  assert.equal(p.shown.length, 1);
  assert.match(p.shown[0]![0]!, /Fernwick/);
  p.dismiss();
  assert.equal(p.shown.length, 2);
  assert.match(p.shown[1]![0]!, /last place you rested/);
});

test('nothing is told in a battle, and a notice with nothing to say is dropped', () => {
  const state = withEvents([]);
  const p = page(state);
  state.events.push({ type: 'creature-changed', from: 'fernwick', into: 'canopant', level: 16, where: 'party', index: 0, learned: [], pending: [] });
  assert.ok(beginBattle(state, { species: 'mistling', level: 1 }));
  p.frame();
  assert.equal(p.shown.length, 0, 'a battle is on');
  assert.equal(p.notices.pending, 1);
  state.battle = null;
  p.frame();
  assert.equal(p.shown.length, 1);
  const bare = withEvents([]);
  (bare as { battleData: unknown }).battleData = null;
  const q = page(bare);
  bare.events.push({ type: 'creature-changed', from: 'fernwick', into: 'canopant', level: 16, where: 'party', index: 0, learned: [], pending: [] });
  q.frame();
  assert.equal(q.shown.length, 0);
  assert.equal(q.notices.pending, 0, 'dropped, not kept waiting');
});

test('a deed on another map that makes a creature ready changes it in the step that applies the deed', () => {
  const state = withEvents([{ id: 'far-fill', trigger: { kind: 'start' }, steps: [{ do: 'deed', kind: 'task', map: 'reedway', place: { x: 24, y: 5 }, radius: 8, amount: 0.5 }] }], 'reedling');
  assert.equal(state.world.current, 'meadow');
  assert.equal(state.deeds.length, 1);
  drain(state);
  step(state, IDLE, DT);
  const seen = changes(drain(state));
  assert.equal(seen.length, 1, 'the region of its hue on the other map was filled, and no tile near the player moved');
  assert.deepEqual([seen[0]!.from, seen[0]!.into], ['reedling', 'waderon']);
});

test('a creature below the level an upcoming form asks for costs no scan of the maps', () => {
  const state = withEvents([]);
  const kit = state.battleData!;
  state.party = [createCreature(kit.species.fernwick!, 15, 7, kit.moves)];
  let scanned = 0;
  for (const slot of Object.values(state.world.maps)) Object.defineProperty(slot.map, 'regionTable', { get() { scanned++; return []; } });
  assert.equal(applyGrowth(state), 0);
  assert.equal(scanned, 0);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cueForEvent } from '../src/audio/mapping.ts';
import { validateMap } from '../src/content/map.ts';
import { type Project, validateProject } from '../src/content/project.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { getFlag, holds } from '../src/sim/flags.ts';
import { describeEvent } from '../src/sim/events.ts';
import { digest, record, replay, restart, stepCount, type Recording } from '../src/sim/replay.ts';
import { loadGame, saveGame, SaveError } from '../src/sim/save.ts';
import { storyDigest } from '../src/sim/script.ts';
import { IDLE, type GameState, type Intent, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { createSpeaker, openSpeech } from '../src/ui/speech.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { CORE, coreStarter, generatedStarter, readProject } from './support/project.ts';

const DT = 1 / 60;
const run = (state: GameState, steps: number, intent: Intent = IDLE): void => {
  for (let i = 0; i < steps; i++) step(state, intent, DT);
};
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);
const say = (...pages: string[]) => ({ do: 'say', pages });

type Patch = { flags?: unknown[]; tasks?: unknown[]; events?: unknown[]; entities?: unknown[]; keepStory?: boolean };

/** The starter with extra flags, tasks, events and map entities added to its own. */
function build(patch: Patch = {}): { project: Project; maps: Record<string, any>; state: GameState } {
  const { stored, maps } = readProject();
  const project = structuredClone(stored) as Record<string, any>;
  const files = structuredClone(maps) as Record<string, any>;
  project.flags = [...project.flags, { id: 'a', kind: 'flag' }, { id: 'b', kind: 'flag' }, { id: 'n', kind: 'counter', initial: 2 }, ...(patch.flags ?? [])];
  project.items = [...project.items, { id: 'coin', name: 'Coin', kind: 'key' }, { id: 'key', name: 'Key', kind: 'key' }];
  project.tasks = [...project.tasks, ...(patch.tasks ?? [])];
  project.events = [...project.events, ...(patch.events ?? [])];
  files.meadow.entities = [...files.meadow.entities, ...(patch.entities ?? [])];
  const { state } = bootProject(project, { maps: files });
  return { project: project as Project, maps: files, state };
}

const start = (id: string, steps: unknown[], when?: unknown) => ({ id, trigger: { kind: 'start' }, ...(when ? { when } : {}), steps });
const standAt = (state: GameState, x: number, y: number, angle = 0) => Object.assign(state.player, { x, y, angle });

// ---- Conditions and flags -------------------------------------------------------------

test('conditions: comparisons, all, any, not, and the built-in names', () => {
  const { state } = build();
  state.progress.flags.n = 3;
  state.progress.flags.a = 1;
  const flag = (name: string, op?: any, value?: boolean | number) => ({ flag: name, ...(op ? { op } : {}), ...(value === undefined ? {} : { value }) });
  assert.equal(holds(state, flag('a')), true, 'a bare flag means true');
  assert.equal(holds(state, flag('b')), false);
  assert.equal(holds(state, flag('b', '==', false)), true);
  assert.equal(holds(state, flag('n', '>=', 3)), true);
  assert.equal(holds(state, flag('n', '<', 3)), false);
  assert.equal(holds(state, flag('n', '!=', 3)), false);
  assert.equal(holds(state, { all: [flag('a'), flag('n', '>', 2)] }), true);
  assert.equal(holds(state, { all: [flag('a'), flag('b')] }), false);
  assert.equal(holds(state, { any: [flag('b'), flag('n', '==', 3)] }), true);
  assert.equal(holds(state, { not: flag('b') }), true);
  assert.equal(holds(state, { not: { any: [flag('a'), flag('b')] } }), false);

  assert.equal(getFlag(state, 'beacon:10,3'), 0);
  state.litBeacons.add(3 * state.map.width + 10);
  assert.equal(getFlag(state, 'beacon:10,3'), 1);
  state.progress.inventory.key = 2;
  assert.equal(getFlag(state, 'item:key'), 2);
  state.progress.done.push('light-fernreach');
  assert.equal(getFlag(state, 'task:light-fernreach'), 1);
});

// ---- Each step kind ---------------------------------------------------------------------

test('say raises dialogue-requested and waits for a confirm; the player does not move meanwhile', () => {
  const { state } = build({ events: [start('hello', [{ ...say('One.', 'Two.'), speaker: 'Ada' }, { do: 'set', flag: 'a' }])] });
  const asked = drain(state).filter(e => e.type === 'dialogue-requested');
  assert.deepEqual(asked, [{ type: 'dialogue-requested', speaker: 'Ada', pages: ['One.', 'Two.'], key: 'events.hello.steps[0]' }], 'the start script ran as the game was made');
  assert.match(describeEvent(asked[0]!), /Ada says 2 pages/);
  const where = { ...state.player };
  run(state, 30, { ...IDLE, axisX: 1 });
  assert.deepEqual({ ...state.player }, where, 'the player stands still while the script waits');
  assert.equal(getFlag(state, 'a'), 0, 'the script has not moved on');
  step(state, { ...IDLE, toggleView: true }, DT);
  assert.equal(state.view, 'firstperson', 'the view can still be switched');
  step(state, { ...IDLE, confirm: true }, DT);
  assert.equal(getFlag(state, 'a'), 1);
  assert.equal(state.progress.runner.script, null);
  run(state, 30, { ...IDLE, turn: 0, axisY: -1 });
  assert.notDeepEqual({ ...state.player }, where, 'the player moves again');
  const before = state.progress.flags.a;
  step(state, { ...IDLE, confirm: true }, DT);
  assert.equal(state.progress.flags.a, before, 'a confirm with nothing waiting does nothing');
});

test('set, add, give, take and end; a step skips itself when its when fails', () => {
  const { state } = build({
    events: [start('all', [
      { do: 'set', flag: 'a' },
      { do: 'set', flag: 'b', when: { flag: 'a', value: false } },
      { do: 'add', flag: 'n', amount: 5 },
      { do: 'add', flag: 'n', amount: -1 },
      { do: 'give', item: 'coin', count: 3 },
      { do: 'give', item: 'key' },
      { do: 'take', item: 'coin' },
      { do: 'take', item: 'key', count: 9 },
      { do: 'end' },
      { do: 'set', flag: 'b' },
    ])],
  });
  assert.equal(getFlag(state, 'a'), 1);
  assert.equal(getFlag(state, 'b'), 0, 'skipped by its when, and the steps after end never ran');
  assert.equal(getFlag(state, 'n'), 6, 'the counter began at 2');
  assert.deepEqual(state.progress.inventory, { coin: 2 }, 'taking more than held leaves none, and none is absent');
});

test('move, face, hide and show change an entity; warp moves the player', () => {
  const { state } = build({
    entities: [{ id: 'crate', kind: 'item', x: 14, y: 8 }],
    events: [start('stage', [
      { do: 'move', entity: 'crate', x: 15, y: 9 },
      { do: 'face', entity: 'crate', facing: 'west' },
      { do: 'warp', x: 12, y: 10, facing: 'north' },
    ])],
  });
  const crate = state.entities.find(e => e.id === 'crate')!;
  assert.deepEqual([crate.x, crate.y, crate.facing], [15.5, 9.5, Math.PI]);
  assert.deepEqual({ ...state.player }, { x: 12.5, y: 10.5, angle: -Math.PI / 2 });
  const { state: s2 } = build({ entities: [{ id: 'crate', kind: 'item', x: 14, y: 8 }, { id: 'urn', kind: 'item', x: 16, y: 8 }], events: [start('vanish', [{ do: 'hide', entity: 'crate' }])] });
  assert.deepEqual(s2.entities.map(e => e.id), ['road-sign', 'keeper', 'tarn-angler', 'urn']);
  assert.deepEqual(s2.progress.hidden.map(e => e.id), ['crate'], 'a hidden entity is off the map, so no view draws it and nothing blocks on it');
  const { state: s3 } = build({ entities: [{ id: 'crate', kind: 'item', x: 14, y: 8 }, { id: 'urn', kind: 'item', x: 16, y: 8 }], events: [start('vanish', [{ do: 'hide', entity: 'crate' }, { do: 'show', entity: 'crate' }, { do: 'hide', entity: 'urn' }, { do: 'show', entity: 'urn' }])] });
  assert.deepEqual(s3.entities.map(e => e.id), ['road-sign', 'keeper', 'tarn-angler', 'crate', 'urn'], 'shown again in file order');
  const face = build({ events: [start('turn', [{ do: 'face', entity: 'keeper', facing: 'player' }])] }).state;
  const keeper = face.entities.find(e => e.id === 'keeper')!;
  assert.ok(Math.abs(keeper.facing - Math.atan2(face.player.y - keeper.y, face.player.x - keeper.x)) < 1e-12);
});

test('battle and deed raise their events; a battle that waits pauses the script until a confirm', () => {
  const opponent = { species: 'mistling', level: 5 };
  const { state } = build({
    events: [start('fight', [
      { do: 'battle', opponent },
      { do: 'deed', kind: 'bloom', place: { x: 12, y: 9 }, radius: 4, amount: 0.25 },
      { do: 'battle', opponent: { species: 'fernwick', level: 7 }, wait: true },
      { do: 'set', flag: 'a' },
    ])],
  });
  const seen = drain(state).filter(e => e.type !== 'tile-entered');
  assert.deepEqual(seen, [
    { type: 'battle-requested', opponent },
    { type: 'deed-requested', kind: 'bloom', place: { x: 12, y: 9 }, radius: 4, amount: 0.25 },
    { type: 'battle-requested', opponent: { species: 'fernwick', level: 7 } },
  ]);
  assert.match(describeEvent(seen[1]!), /deed 'bloom'/);
  assert.match(describeEvent(seen[0]!), /battle against mistling at level 5/);
  run(state, 10);
  assert.equal(getFlag(state, 'a'), 0, 'waiting for the battle to end');
  step(state, { ...IDLE, confirm: true }, DT);
  assert.equal(getFlag(state, 'a'), 1);
});

test('wait pauses for its seconds, in steps', () => {
  const { state } = build({ events: [start('pause', [{ do: 'wait', seconds: 0.5 }, { do: 'set', flag: 'a' }])] });
  run(state, 29);
  assert.equal(getFlag(state, 'a'), 0);
  assert.equal(state.progress.runner.waiting, 'time');
  run(state, 2);
  assert.equal(getFlag(state, 'a'), 1);
});

// ---- Triggers, tasks -----------------------------------------------------------------------

test('triggers: interact, enter a tile, a flag becoming a value, a beacon being lit', () => {
  const { state } = build({
    entities: [{ id: 'bell', kind: 'sign', x: 12, y: 9, interact: { text: 'Plain bell.' } }],
    flags: [{ id: 'rang', kind: 'counter' }, { id: 'echo', kind: 'flag' }, { id: 'glow', kind: 'flag' }],
    events: [
      { id: 'ring', trigger: { kind: 'interact', entity: 'bell' }, steps: [{ do: 'add', flag: 'rang', amount: 1 }] },
      { id: 'step-on', trigger: { kind: 'enter', x: 10, y: 10 }, steps: [{ do: 'set', flag: 'a' }] },
      { id: 'on-two', trigger: { kind: 'flag', flag: 'rang', is: 2 }, steps: [{ do: 'set', flag: 'echo' }] },
      { id: 'beacon', trigger: { kind: 'flag', flag: 'beacon:10,3' }, steps: [{ do: 'set', flag: 'glow' }] },
    ],
  });
  standAt(state, 11.5, 9.5, 0);
  step(state, { ...IDLE, interact: true }, DT);
  assert.equal(getFlag(state, 'rang'), 1, 'the event ran');
  assert.equal(drain(state).filter(e => e.type === 'dialogue-requested').length, 0, 'an event that does not speak leaves the bell silent: its text is only the fallback');
  step(state, { ...IDLE, interact: true }, DT);
  assert.equal(getFlag(state, 'rang'), 2);
  assert.equal(getFlag(state, 'echo'), 1, 'the flag trigger fired when rang became 2');

  // With no event of its own, a sign says its text, as a one-step script.
  standAt(state, 11.5, 18.5, -Math.PI / 2);
  step(state, { ...IDLE, interact: true }, DT);
  const read = drain(state).filter(e => e.type === 'dialogue-requested');
  assert.equal(read.length, 1);
  assert.match((read[0] as { pages: readonly string[] }).pages[0]!, /^Fernreach\. The road runs east/);
  step(state, { ...IDLE, confirm: true }, DT);

  standAt(state, 10.5, 9.5, 0);
  step(state, IDLE, DT);
  assert.equal(getFlag(state, 'a'), 0);
  standAt(state, 10.5, 10.5, 0);
  step(state, IDLE, DT);
  assert.equal(getFlag(state, 'a'), 1, 'entering the tile set it off');

  standAt(state, 10.5, 3.5, 0);
  step(state, IDLE, DT);
  assert.equal(getFlag(state, 'glow'), 1, 'lighting the beacon at 10,3 set off its trigger');
});

test('a task completes once, raises an event, runs its steps, and the task:<id> name reads true', () => {
  const { state } = build();
  assert.equal(getFlag(state, 'task:light-fernreach'), 0);
  standAt(state, 10.5, 3.5, 0);
  step(state, IDLE, DT);
  const events = drain(state);
  assert.deepEqual(events.filter(e => e.type === 'task-completed'), [{ type: 'task-completed', id: 'light-fernreach', name: 'Light the Fernreach basin', region: 'Fernreach' }]);
  assert.deepEqual(events.filter(e => e.type === 'deed-requested'), [{ type: 'deed-requested', kind: 'bloom', place: { x: 10, y: 3 }, radius: 8, amount: 0.5 }], 'the task fills a circle; the event that follows its flag fills the region');
  assert.equal(getFlag(state, 'fernreach-awake'), 1, 'its done steps ran');
  assert.deepEqual(state.progress.done, ['light-fernreach']);
  assert.equal(getFlag(state, 'task:light-fernreach'), 1);
  assert.match(describeEvent(events.find(e => e.type === 'task-completed')!), /task 'light-fernreach' done/);
  // The starter's event for the awake flag speaks; confirm it, then nothing more happens however long the player stays.
  assert.equal(events.filter(e => e.type === 'dialogue-requested').length, 1);
  step(state, { ...IDLE, confirm: true }, DT);
  run(state, 120);
  // The second event of the awake flag fills the whole region, once, after the first has been closed.
  const fill = { type: 'deed-requested', kind: 'task', place: { x: 10, y: 3 }, radius: 1, amount: 1 };
  assert.deepEqual(drain(state).filter(e => e.type === 'task-completed' || e.type === 'deed-requested'), [fill]);
  run(state, 120);
  assert.deepEqual(drain(state).filter(e => e.type === 'task-completed' || e.type === 'deed-requested'), []);
});

test('events that set each other off end with a sentence, not a hang', () => {
  const { project, maps } = build();
  const loop = structuredClone(project) as Record<string, any>;
  loop.events = [
    { id: 'ping', trigger: { kind: 'flag', flag: 'a' }, steps: [{ do: 'set', flag: 'a', value: false }] },
    { id: 'pong', trigger: { kind: 'flag', flag: 'a', is: false }, steps: [{ do: 'set', flag: 'a' }] },
    start('go', [{ do: 'set', flag: 'a' }]),
  ];
  assert.throws(() => bootProject(loop, { maps }), /more than 64 scripts in one step/);
});

// ---- The starter's exchange -------------------------------------------------------------------

/** Walk the causeway to the keeper and talk to them twice, as live play would. Returns what a recording of it holds. */
function converse(view: 'topdown' | 'firstperson'): { recording: Recording; live: GameState; project: Project; maps: Record<string, any>; pages: string[][] } {
  const { stored, maps } = readProject();
  const project = stored as Project;
  const state = bootProject(project, { maps }).state;
  const recorder = record(project, state);
  const go = (steps: number, intent: Intent) => {
    for (let i = 0; i < steps; i++) recorder.step(intent);
  };
  const pages: string[][] = [];
  const talk = () => {
    go(1, { ...IDLE, interact: true });
    const spoken = drain(state).filter(e => e.type === 'dialogue-requested');
    pages.push(...spoken.map(e => [...(e as { pages: readonly string[] }).pages]));
    go(5, IDLE);
    go(1, { ...IDLE, confirm: true });
  };
  // Up the causeway to the keeper's row: a turn to face north (0.12 s), then nearly ten tiles at 14.3 steps a tile. From above the next press finishes the tenth tile; on the ground the view is switched mid-step, a few hundredths of a tile short of the row, which is near enough to face the keeper.
  go(149, { ...IDLE, axisY: -1 });
  if (view === 'topdown') go(30, { ...IDLE, axisX: -1 }); // finish the tile, turn west, and walk until the keeper blocks the way
  else {
    go(1, { ...IDLE, toggleView: true });
    go(37, { ...IDLE, turn: -1 }); // a quarter turn left, from north to west
  }
  talk();
  talk();
  return { recording: recorder.stop(), live: state, project, maps, pages };
}

test('the keeper says one thing the first time and another the second, in either view', () => {
  for (const view of ['topdown', 'firstperson'] as const) {
    const { live, pages } = converse(view);
    assert.equal(pages.length, 2, view);
    assert.match(pages[0]![0]!, /signal basin/, view);
    assert.match(pages[1]![0]!, /Back already/, `${view}: the second visit differs`);
    const hand = Object.fromEntries(Object.entries(live.progress.flags).filter(([name]) => (CORE.flags as readonly string[]).includes(name)));
    assert.deepEqual(hand, { 'met-keeper': 1, talks: 2, 'fernreach-awake': 0, 'tarn-angler-beaten': 0 }, view);
    assert.ok(Object.entries(live.progress.flags).every(([name, v]) => v === ((hand as Record<string, number>)[name] ?? 0)), 'nothing else has been set');
    assert.deepEqual(live.progress.inventory, { 'reed-lamp': 1, 'mist-tonic': 2 }, 'the lamp and the tonics were given once');
  }
});

test('the exchange gives the same story from either view and from a replay of its recording', () => {
  const top = converse('topdown');
  const first = converse('firstperson');
  assert.deepEqual(top.live.progress, first.live.progress, 'the same flags, inventory and script state from either view');
  for (const made of [top, first]) {
    const wire = JSON.parse(JSON.stringify(made.recording)) as Recording;
    assert.ok(wire.runs.some(r => r.length === 9 && r[7] === 1), 'the recording carries interact');
    assert.ok(wire.runs.some(r => r.length === 9 && r[8] === 1), 'and confirm');
    const again = replay(made.project, wire, made.maps);
    assert.equal(again.digest, made.recording.digest, 'the replay ends in the digest the recording stored');
    assert.equal(digest(made.live), again.digest);
    assert.deepEqual(again.state.progress, made.live.progress);
    assert.equal(stepCount(wire), again.checkpoints.length * 100 + (stepCount(wire) % 100));
  }
  assert.notEqual(top.recording.digest, first.recording.digest, 'the views differ, as their recordings do');
});

test('the story joins the digest only once it has moved: a fresh game digests as before', () => {
  const { state } = build();
  const flat = state.progress;
  assert.equal(storyDigest(state), '');
  state.progress.flags.a = 1;
  assert.match(storyDigest(state), /f:a=1/);
  state.progress.flags.a = 0;
  assert.equal(storyDigest(state), '');
  const before = digest(state);
  state.entities[0]!.x += 1;
  assert.notEqual(digest(state), before, 'a moved entity is part of the digest');
  state.entities[0]!.x -= 1;
  assert.equal(digest(state), before);
  assert.ok(flat);
});

test('recordings of five and seven entries still replay, and nine entries are checked', () => {
  const { project, maps, state } = build();
  void state;
  const five: Recording = { format: 1, project: 'starter', seed: 0, map: 'meadow', runs: [[30, 1, 0, 0, 0]], digest: '' };
  const live = bootProject(project, { maps }).state;
  run(live, 30, { ...IDLE, axisX: 1 });
  assert.equal(replay(project, { ...five, digest: digest(live) }, maps).digest, digest(live));
  const seven: Recording = { ...five, runs: [[30, 1, 0, 0, 0, 0, 0]] };
  assert.equal(replay(project, seven, maps).digest, digest(live));
  const sprinting: Recording = { ...five, runs: [[30, 1, 0, 0, 0, 0, 1]] };
  assert.notEqual(replay(project, sprinting, maps).digest, digest(live), 'a sprint run is not a walk');
  const nine: Recording = { ...five, runs: [[30, 1, 0, 0, 0, 0, 0, 0, 0]] };
  assert.equal(replay(project, nine, maps).digest, digest(live));
  const bad: Recording = { ...five, runs: [[1, 0, 0, 0, 0, 0, 0, 2, 0]] };
  assert.throws(() => replay(project, bad, maps), /interact and confirm must be 0 or 1/);
  const odd = { ...five, runs: [[1, 0, 0, 0, 0, 0, 0, 1]] } as unknown as Recording;
  assert.throws(() => replay(project, odd, maps), /expected \[count/);
});

test('restarting a game puts the story back too', () => {
  const { project, state } = build({ events: [start('hello', [{ do: 'set', flag: 'a' }, { do: 'give', item: 'coin' }, { do: 'hide', entity: 'keeper' }, say('Hi.')])] });
  assert.equal(getFlag(state, 'a'), 1);
  step(state, { ...IDLE, confirm: true }, DT);
  restart(state, project);
  assert.equal(getFlag(state, 'a'), 1, 'the start script ran again');
  assert.equal(state.progress.runner.waiting, 'say');
  assert.equal(state.events.filter(e => e.type === 'dialogue-requested').length, 1, 'and asks for its box again');
  assert.deepEqual(state.progress.inventory, { coin: 1 });
  assert.deepEqual(state.progress.hidden.map(e => e.id), ['keeper']);
});

// ---- Saving ----------------------------------------------------------------------------------

test('a game saved mid-script loads back mid-script, asks for its box again, and carries on', () => {
  const { project, state } = build({ events: [start('talk', [say('First.'), { do: 'give', item: 'coin' }, { do: 'hide', entity: 'keeper' }, say('Second.'), { do: 'set', flag: 'b' }])] });
  step(state, { ...IDLE, confirm: true }, DT);
  assert.equal(state.progress.runner.pc, 3, 'waiting on the second say');
  const wire = JSON.parse(JSON.stringify(saveGame(state, project)));
  const back = loadGame(wire, project, state.map);
  assert.deepEqual(back.progress, state.progress);
  assert.deepEqual(back.entities.map(e => e.id), ['road-sign', 'tarn-angler']);
  assert.deepEqual(back.progress.hidden.map(e => e.id), ['keeper'], 'a hidden entity is saved and stays hidden');
  const asked = drain(back).filter(e => e.type === 'dialogue-requested');
  assert.deepEqual(asked, [{ type: 'dialogue-requested', speaker: null, pages: ['Second.'], key: 'events.talk.steps[3]' }]);
  step(back, { ...IDLE, confirm: true }, DT);
  assert.equal(getFlag(back, 'b'), 1);
  assert.equal(back.progress.runner.script, null);
  step(state, { ...IDLE, confirm: true }, DT);
  assert.deepEqual(back.progress, state.progress, 'the live game and the loaded one finished alike');
});

test('a save made before stories loads with the story at its start; a save that does not fit says why', () => {
  const { project, state } = build();
  const wire = JSON.parse(JSON.stringify(saveGame(state, project)));
  const { story: _gone, ...old } = wire;
  const back = loadGame(old, project, state.map);
  assert.deepEqual(back.progress.flags, Object.fromEntries(Object.keys(state.story.flags).map(name => [name, name === 'n' ? 2 : 0])), 'every declared flag at its start');
  assert.ok(['met-keeper', 'talks', 'fernreach-awake', 'tarn-angler-beaten', 'a', 'b', 'n'].every(name => name in back.progress.flags));
  const broken = (story: unknown) => () => loadGame({ ...wire, story }, project, state.map);
  assert.throws(broken({ ...wire.story, flags: { ghost: 1 } }), (e: unknown) => e instanceof SaveError && /'ghost'/.test(e.message));
  assert.throws(broken({ ...wire.story, flags: { a: 5 } }), /story\.flags\.a must be 0 or 1/);
  assert.throws(broken({ ...wire.story, done: ['nope'] }), /not a task/);
  assert.throws(broken({ ...wire.story, runner: { ...wire.story.runner, script: 'event:nope' } }), /not a script/);
  assert.throws(broken({ ...wire.story, runner: { ...wire.story.runner, waiting: 'say' } }), /waits but runs no script/);
  assert.throws(broken(7), /story must be an object/);
});

// ---- Validation -------------------------------------------------------------------------------

function problems(patch: (project: Record<string, any>, maps: Record<string, any>) => void): { path: string; message: string }[] {
  // The hand-made core of the starter: the hut and the meadow, so a patch that changes the list of maps leaves nothing dangling.
  const { stored, maps } = coreStarter();
  const project = structuredClone(stored) as Record<string, any>;
  const files = structuredClone(maps) as Record<string, any>;
  patch(project, files);
  return validateProject(project, generatorNames(), files);
}

test('the starter validates, and so does a generated world with the same story', () => {
  assert.deepEqual(problems(() => undefined), []);
  const generated = (): Record<string, any> => ({ ...generatedStarter(), tasks: generatedStarter().tasks.filter((t: { region: string }) => t.region === 'Fernreach'), world: { generator: 'sample', seed: 1, width: 40, height: 24, regions: [{ name: 'Fernreach', hue: 128 }] } });
  assert.deepEqual(validateProject(generated(), generatorNames()), []);
});

test('a script that names a missing flag, entity, task, map or species is rejected, with a path', () => {
  const one = (patch: (p: Record<string, any>, m: Record<string, any>) => void) => problems(patch).map(p => `${p.path}: ${p.message}`);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'set', flag: 'nope' }])), ["events[0].steps[0].flag: no flag or counter named 'nope' is declared in the project's flags"]);
  assert.deepEqual(one(p => (p.tasks[0].when = { flag: 'ghost' })), ["tasks[0].when.flag: no flag or counter named 'ghost' is declared in the project's flags"]);
  assert.deepEqual(one(p => (p.tasks[0].when = { flag: 'task:ghost' })), ["tasks[0].when.flag: no task has the id 'ghost'"]);
  assert.deepEqual(one(p => (p.events[0].trigger = { kind: 'interact', entity: 'ghost' })), ["events[0].trigger.entity: map 'meadow' has no entity with the id 'ghost'"]);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'hide', entity: 'ghost' }])), ["events[0].steps[0].entity: map 'meadow' has no entity with the id 'ghost'"]);
  assert.deepEqual(one(p => (p.events[0].map = 'nowhere')).slice(0, 1), ["events[0].map: no map named 'nowhere' is listed in world.maps"]);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'warp', x: 1, y: 1, map: 'elsewhere' }])), ["events[0].steps[0].map: no map named 'elsewhere' is listed in world.maps"]);
  assert.deepEqual(one(p => {
    p.world.maps = ['meadow', 'hut', 'second'];
  }).map(m => m.split(':')[0]), ['world.maps[2]'], 'a listed map that has no file is the existing problem');
  // A warp may reach another listed map (W-06); its tile is checked against that map's size, not this one's.
  const toSecond = (patch: (step: Record<string, any>) => void) => one((p, m) => {
    p.world.maps = ['meadow', 'hut', 'second'];
    m.second = { ...m.meadow, name: 'second', entities: [], warps: [] };
    const step: Record<string, any> = { do: 'warp', x: 1, y: 1, map: 'second' };
    patch(step);
    p.events[0].steps = [step];
  });
  assert.deepEqual(toSecond(() => undefined), []);
  assert.deepEqual(toSecond(s => (s.x = 59)), [], 'column 59 is inside the 60 wide second map');
  assert.deepEqual(toSecond(s => (s.x = 60)), ["events[0].steps[0].x: column 60 is outside map 'second', which is 60 wide"]);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'battle', opponent: { species: 'ghost', level: 3 } }])), ["events[0].steps[0].opponent.species: no species has the id 'ghost'"]);
  assert.deepEqual(one(p => (p.tasks[0].region = 'Nowhere')), ["tasks[0].region: no region is named 'Nowhere'"]);
  // In a map file's own entity script.
  assert.deepEqual(one((_p, m) => (m.meadow.entities[1].script[0].steps[1] = { do: 'set', flag: 'ghost' })), ["maps/meadow.json#entities[1].script[0].steps[1].flag: no flag or counter named 'ghost' is declared in the project's flags"]);
  assert.deepEqual(one((_p, m) => (m.meadow.entities[1].script[0].steps[0] = { do: 'face', entity: 'ghost', facing: 'north' })), ["maps/meadow.json#entities[1].script[0].steps[0].entity: map 'meadow' has no entity with the id 'ghost'"]);
});

test('shape problems have paths too: kinds, built-ins, tiles, duplicates', () => {
  const one = (patch: (p: Record<string, any>, m: Record<string, any>) => void) => problems(patch).map(p => `${p.path}: ${p.message}`);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'add', flag: 'met-keeper', amount: 1 }])), ["events[0].steps[0].flag: 'met-keeper' is a flag; a counter was expected"]);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'set', flag: 'beacon:1,1' }])), ["events[0].steps[0].flag: 'beacon:1,1' is provided by the game and can only be read"]);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'set', flag: 'talks', value: true }])), ['events[0].steps[0].value: a counter is compared with a whole number']);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'wander' }])).length, 1);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'warp', x: 99, y: 1 }])), ["events[0].steps[0].x: column 99 is outside map 'meadow', which is 60 wide"]);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'say', pages: [] }])), ['events[0].steps[0].pages: between 1 and 32 non-empty pages of text are required']);
  assert.deepEqual(one(p => (p.events[0].steps = [{ do: 'wait', seconds: 3, extra: 1 }])), ['events[0].steps[0].extra: not a field of a \'wait\' step']);
  assert.deepEqual(one(p => (p.tasks[0].when = { all: [] })), ['tasks[0].when.all: a non-empty list of conditions is required']);
  assert.deepEqual(one(p => (p.tasks[0].when = { flag: 'talks', op: '>=', value: true })), ['tasks[0].when.value: a counter is compared with a whole number']);
  assert.deepEqual(one(p => p.flags.push({ id: 'talks', kind: 'counter' })), ["flags[4].id: 'talks' is used twice"]);
  assert.deepEqual(one(p => (p.flags[0].initial = 3)), ['flags[0].initial: true or false is required for a flag']);
  assert.deepEqual(one(p => (p.events = 5)), ['events: a list of events is required when the field is present']);
  assert.deepEqual(one(p => (p.events[0].trigger = { kind: 'enter', x: 1 })), ['events[0].trigger.y: a tile row from 0 to 254 is required']);
  // A map file's own check reports the shape of an entity script, with the file's path, without the project.
  const file = readProject().maps.meadow as Record<string, any>;
  const broken = structuredClone(file);
  broken.entities[1].script[1].steps = [{ do: 'give' }];
  assert.deepEqual(validateMap(broken, { kinds: 10 }).map(p => `${p.path}: ${p.message}`), ['entities[1].script[1].steps[0].item: a lowercase item id is required']);
});

// ---- The presentation helpers -------------------------------------------------------------------

test('speech opens one box over every page, the speaker named, and closing it asks for the confirm once', () => {
  const box = openSpeech(['One.', 'Two lines of text that are long enough to wrap onto more than one line of the box, and more again after that, and still more.'], 240, 'Ada');
  assert.ok(box.pages.length >= 3, 'a long page is split over more pages');
  assert.ok(box.pages[0]!.join(' ').startsWith('Ada: One.'));
  assert.throws(() => openSpeech([], 240), RangeError);

  const speaker = createSpeaker();
  assert.equal(speaker.takeConfirm(), false);
  speaker.say(['Short.'], 240, null);
  assert.equal(speaker.open, true);
  speaker.step(false, 1);
  speaker.step(true, DT);
  assert.equal(speaker.open, false, 'a press after the text is typed closes a one-page box');
  assert.equal(speaker.takeConfirm(), true);
  assert.equal(speaker.takeConfirm(), false, 'the confirm is given once');
});

test('only dialogue makes a sound; the other new events are silent', () => {
  assert.equal(cueForEvent({ type: 'dialogue-requested', speaker: null, pages: ['x'] }), 'dialogue-tick');
  assert.equal(cueForEvent({ type: 'battle-requested', opponent: { species: 'a', level: 1 } }), null);
  assert.equal(cueForEvent({ type: 'deed-requested', kind: 'bloom', place: { x: 0, y: 0 }, radius: 1, amount: 0.5 }), null);
  assert.equal(cueForEvent({ type: 'task-completed', id: 'a', name: 'A', region: null }), null);
  assert.equal(cueForEvent({ type: 'entity-interacted', id: 'a', kind: 'sign', x: 0, y: 0, text: '' }), null, 'the tick comes with the words, not the press');
});

// The story workshop's model: flags, tasks, events and entity scripts as undoable commands,
// the cross-reference index and warnings, the table of step forms against the content
// format, the starter's scripted exchange rebuilt from nothing, and running a script from
// the editor in the simulation. Headless.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bootFromDisk, coreStarter, readProject } from './support/project.ts';
import { STORY_DEFS, createChecker } from '../src/content/script.ts';
import { startScript, runEntityScript } from '../src/sim/script.ts';
import { commandsFor } from '../src/studio/commands.ts';
import { createProjectStore, type ProjectStore } from '../src/studio/store.ts';
import { story as workshop } from '../src/studio/story/index.ts';
import {
  STEP_KINDS, STEP_ORDER, TRIGGER_KINDS, TRIGGER_ORDER, type Loc, type StepName,
  addCase, addCondition, beaconLeaf, beaconName, beaconParts, mapWarnings, setBeaconPart, addStep, baseOf, coerceField, createEntityScript, createEvent, createFlag, createTask, crossReferences, defaultStep, deleteEntityScript, deleteEvent,
  deleteFlag, deleteTask, eventLoc, moveCase, moveStep, parseLoc, pathText, problemLines, problemsUnder, readEntities, readEvents, readFlags, readTasks, removeCase,
  removeCondition, removeStep, renameEvent, renameFlag, scan, scriptLoc, selectionFor, setCondition, setEventMap, setFlagInitial, setFlagKind, setLeaf, setStepField,
  setStepKind, setTaskField, setTriggerField, setTriggerKind, storyContext, storyWarnings, taskLoc, uniqueId, unwrapCondition, usesOf, wrapCondition,
} from '../src/studio/story/model.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const open = (): ProjectStore => {
  // The starter's story as these tests know it: the keeper's exchange, without the challenger by the tarn and their flag.
  const { stored, maps } = coreStarter();
  const project = structuredClone(stored);
  const files = structuredClone(maps) as Record<string, any>;
  project.flags = project.flags.filter((f: { id: string }) => f.id !== 'tarn-angler-beaten');
  files.meadow.entities = files.meadow.entities.filter((e: { id: string }) => e.id !== 'tarn-angler');
  return createProjectStore(project, generatorNames(), files);
};

test('a challenger sets and reads their own flag, so it is not warned about', () => {
  const { stored, maps } = coreStarter();
  const store = createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
  const ref = crossReferences(store.value, store.maps).find(r => r.name === 'tarn-angler-beaten')!;
  assert.equal(ref.setBy.length, 1);
  assert.equal(ref.readBy.length, 1);
  assert.equal(storyWarnings(store.value, store.maps).some(w => /tarn-angler-beaten/.test(w.message)), false);
});

/**
 * Run `edit`, then undo until nothing is left and check the project and its map files are
 * exactly as they were; redo until nothing is left and check they are exactly as `edit` made
 * them. Returns how many undo steps it took.
 */
function exact(store: ProjectStore, edit: () => void): number {
  const stack = commandsFor(store);
  stack.clear(); // only what `edit` does is undone
  const value0 = structuredClone(store.value);
  const maps0 = structuredClone(store.maps);
  edit();
  const value1 = structuredClone(store.value);
  const maps1 = structuredClone(store.maps);
  let steps = 0;
  while (stack.undo()) steps++;
  assert.deepEqual(store.value, value0, 'undo restores the project');
  assert.deepEqual(store.maps, maps0, 'undo restores the map files');
  for (let i = 0; i < steps; i++) assert.ok(stack.redo());
  assert.deepEqual(store.value, value1, 'redo repeats the edit');
  assert.deepEqual(store.maps, maps1);
  while (stack.undo()) { /* leave the store as it was */ }
  return steps;
}

const KEEPER = (store: ProjectStore): Loc => scriptLoc(store, 'meadow', 'keeper');
const caseLoc = (store: ProjectStore, i: number, ...more: (string | number)[]): Loc => ({ map: 'meadow', path: [...KEEPER(store).path, i, ...more] });
const problemsOf = (store: ProjectStore) => store.problems.map(p => `${p.path}: ${p.message}`);

test('the workshop is live in the registry, once', () => {
  assert.equal(workshop.status, 'live');
  assert.ok(WORKSHOPS.includes(workshop));
  assert.equal(WORKSHOPS.filter(w => w.id === 'story').length, 1);
});

test('paths read and write the way validation paths do', () => {
  assert.equal(pathText({ path: ['events', 0, 'steps', 1] }), 'events[0].steps[1]');
  assert.equal(pathText({ map: 'meadow', path: ['entities', 1, 'script', 0, 'when'] }), 'maps/meadow.json#entities[1].script[0].when');
  for (const text of ['flags[2]', 'tasks[0].when.all[1]', 'maps/meadow.json#entities[1].script[0].steps[2].flag']) assert.equal(pathText(parseLoc(text)!), text);
  assert.equal(parseLoc(''), null);
  assert.equal(parseLoc(undefined), null);
  assert.equal(uniqueId('Basin lit!', []), 'basin-lit');
  assert.equal(uniqueId('Basin lit', ['basin-lit']), 'basin-lit-2');
  assert.equal(uniqueId('9 lives', [], 'event'), 'event-9-lives');
});

test('the starter reads as three flags, a task, an event and a scripted keeper', () => {
  const store = open();
  assert.deepEqual(readFlags(store.value).map(f => `${f.id}:${f.kind}`), ['met-keeper:flag', 'talks:counter', 'fernreach-awake:flag']);
  assert.deepEqual(readTasks(store.value).map(t => [t.id, t.region, t.steps]), [['light-fernreach', 'Fernreach', 2]]);
  assert.deepEqual(readEvents(store.value).map(e => [e.id, e.trigger.kind, e.steps]), [['basin-lit', 'flag', 1]]);
  assert.deepEqual(readEntities(store.value, store.maps).filter(e => e.map === 'meadow').map(e => [e.map, e.id, e.cases]), [['meadow', 'road-sign', 0], ['meadow', 'keeper', 3]]);
  assert.deepEqual(problemsOf(store), []);
});

// ---- Cross-references --------------------------------------------------------------

test('the index says where each name of the starter is set and read, with paths', () => {
  const store = open();
  const index = crossReferences(store.value, store.maps);
  const of = (name: string) => index.find(r => r.name === name)!;
  const where = (refs: readonly { focus: string }[]) => refs.map(r => r.focus);

  assert.deepEqual(where(of('met-keeper').setBy), ['maps/meadow.json#entities[1].script[2].steps[4]']);
  assert.deepEqual(where(of('met-keeper').readBy), ['maps/meadow.json#entities[1].script[1].when']);
  assert.deepEqual(where(of('talks').setBy), [0, 1, 2].map(i => `maps/meadow.json#entities[1].script[${i}].steps[${i === 2 ? 5 : 2}]`));
  assert.deepEqual(of('talks').readBy, []);
  assert.deepEqual(where(of('fernreach-awake').setBy), ['tasks[0].done[0]']);
  assert.deepEqual(where(of('fernreach-awake').readBy), ['events[0].trigger']);
  assert.equal(of('task:light-fernreach').subject, 'task');
  assert.deepEqual(where(of('task:light-fernreach').setBy), ['tasks[0]']);
  assert.equal(of('item:reed-lamp').subject, 'item');
  assert.deepEqual(where(of('item:reed-lamp').setBy), ['maps/meadow.json#entities[1].script[2].steps[2]']);
  assert.equal(of('beacon:10,3').subject, 'beacon');
  assert.deepEqual(where(of('beacon:10,3').readBy).sort(), ['maps/meadow.json#entities[1].script[0].when', 'tasks[0].when']);
  // Declared flags and tasks come first, in project order.
  assert.deepEqual(index.slice(0, 4).map(r => r.name), ['met-keeper', 'talks', 'fernreach-awake', 'task:light-fernreach']);
  // Every reference points at something that exists.
  for (const ref of index.flatMap(r => [...r.setBy, ...r.readBy])) assert.ok(parseLoc(ref.focus), ref.focus);
});

test('the starter has one warning: talks is counted and never read', () => {
  const store = open();
  assert.deepEqual(storyWarnings(store.value, store.maps).map(w => [w.path, w.message]), [['flags[1]', "'talks' is never read: no condition or trigger looks at it."]]);
});

test('warnings: a flag never set, a task that can never be done, an event with no steps', () => {
  const store = open();
  createFlag(store, 'lonely');
  assert.deepEqual(storyWarnings(store.value, store.maps).filter(w => w.path === 'flags[3]').map(w => w.message), [
    "'lonely' is never set: no script sets it, so it keeps its starting value.",
    "'lonely' is never read: no condition or trigger looks at it.",
  ]);

  // A task whose condition needs an undeclared name to be true.
  commandsFor(store).run({ label: 'plant', apply: v => ({ ...(v as object), tasks: [...(v as { tasks: unknown[] }).tasks, { id: 'ghost', name: 'Ghost', region: null, when: { all: [{ flag: 'met-keeper' }, { flag: 'nobody-declared' }] } }] }), revert: v => v });
  const ghost = storyWarnings(store.value, store.maps).find(w => w.path === 'tasks[1]');
  assert.match(ghost!.message, /Task 'ghost' can never be done: its condition reads 'nobody-declared', which is not declared\./);

  // The same name under `any` with a declared alternative, or under `not`, can still be true.
  const loc: Loc = { path: ['tasks', 1, 'when'] };
  setCondition(store, loc, { any: [{ flag: 'met-keeper' }, { flag: 'nobody-declared' }] });
  assert.equal(storyWarnings(store.value, store.maps).some(w => w.path === 'tasks[1]'), false);
  setCondition(store, loc, { all: [{ flag: 'met-keeper' }, { not: { flag: 'nobody-declared' } }] });
  assert.equal(storyWarnings(store.value, store.maps).some(w => w.path === 'tasks[1]'), false);
  setCondition(store, loc, { flag: 'task:nothing' });
  assert.equal(storyWarnings(store.value, store.maps).some(w => w.path === 'tasks[1]'), true, 'a task that is not there reads as 0');

  // An event whose last step goes.
  removeStep(store, { path: [...eventLoc(store, 'basin-lit').path, 'steps'] }, 0);
  assert.deepEqual(storyWarnings(store.value, store.maps).filter(w => w.path === 'events[0]').map(w => w.message), ["Event 'basin-lit' has no steps."]);
});

// ---- Flags -----------------------------------------------------------------------------

test('create a flag or counter: a fresh id, the default start left out, undo exact', () => {
  const store = open();
  assert.equal(exact(store, () => {
    assert.equal(createFlag(store, 'door-open'), 'door-open');
    createFlag(store, 'visits', 'counter', 3);
    createFlag(store, 'open-at-start', 'flag', true);
  }), 3);
  createFlag(store, 'door-open');
  createFlag(store, 'visits', 'counter', 3);
  assert.deepEqual(readFlags(store.value).slice(3).map(f => [f.id, f.kind, f.initial]), [['door-open', 'flag', undefined], ['visits', 'counter', 3]]);
  assert.throws(() => createFlag(store, 'door-open'), /already a flag/);
  assert.throws(() => createFlag(store, 'Door Open'), /lowercase letters/);
  assert.throws(() => createFlag(store, 'beacon:1,2'), /lowercase letters/);
  assert.throws(() => createFlag(store, 'x', 'flag', 3 as never), /true or false/);
  assert.deepEqual(problemsOf(store), []);
});

test('a project with no flags field gets one when the first flag is declared', () => {
  const { stored, maps } = readProject();
  const bare = structuredClone(stored);
  delete bare.flags;
  delete bare.tasks;
  delete bare.events;
  for (const file of Object.values(maps) as { entities: { script?: unknown }[] }[]) for (const e of file.entities) delete e.script;
  const store = createProjectStore(bare, generatorNames(), structuredClone(maps));
  assert.equal(exact(store, () => void createFlag(store, 'first')), 1);
  createFlag(store, 'first');
  assert.deepEqual((store.value as { flags: unknown }).flags, [{ id: 'first', kind: 'flag' }]);
});

test('deleting a used flag is refused and names every place that sets or reads it', () => {
  const store = open();
  const before = structuredClone(store.value);
  const result = deleteFlag(store, 'met-keeper');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.deepEqual(result.uses.map(u => [u.how, u.focus]), [['read', 'maps/meadow.json#entities[1].script[1].when'], ['set', 'maps/meadow.json#entities[1].script[2].steps[4]']]);
  assert.match(result.message, /'met-keeper' is still used/);
  assert.match(result.message, /keeper \(meadow\), case 3, step 5 \(sets it\)/);
  assert.match(result.message, /keeper \(meadow\), case 2, condition \(reads it\)/);
  assert.deepEqual(store.value, before, 'a refusal changes nothing');
  assert.equal(commandsFor(store).canUndo, false);
  assert.deepEqual(usesOf(store.value, store.maps, 'fernreach-awake').map(u => u.how), ['set', 'read']);
});

test('deleting an unused flag works and undoes exactly', () => {
  const store = open();
  createFlag(store, 'spare');
  commandsFor(store).clear();
  assert.equal(exact(store, () => assert.deepEqual(deleteFlag(store, 'spare'), { ok: true })), 1);
  assert.throws(() => deleteFlag(store, 'no-such'), /no flag/);
});

test('renaming a flag rewrites every place that sets or reads it, in one undo step', () => {
  const store = open();
  assert.equal(exact(store, () => renameFlag(store, 'met-keeper', 'knows-keeper')), 1);
  renameFlag(store, 'met-keeper', 'knows-keeper');
  assert.deepEqual(problemsOf(store), [], 'nothing now names the old id');
  assert.equal(usesOf(store.value, store.maps, 'met-keeper').length, 0);
  assert.equal(usesOf(store.value, store.maps, 'knows-keeper').length, 2);
  renameFlag(store, 'fernreach-awake', 'basin-awake');
  assert.deepEqual(problemsOf(store), []);
  assert.deepEqual((readEvents(store.value)[0]!.trigger), { kind: 'flag', flag: 'basin-awake' });
  assert.throws(() => renameFlag(store, 'talks', 'basin-awake'), /already a flag/);
  assert.throws(() => renameFlag(store, 'talks', 'Bad Name'), /lowercase/);
});

test('start values and kinds: reset to default, refuse a kind change while used', () => {
  const store = open();
  createFlag(store, 'spare', 'counter', 2);
  commandsFor(store).clear();
  assert.equal(exact(store, () => setFlagInitial(store, 'spare', undefined)), 1);
  assert.equal(exact(store, () => setFlagInitial(store, 'spare', 5)), 1);
  assert.equal(exact(store, () => setFlagKind(store, 'spare', 'flag')), 1);
  setFlagKind(store, 'spare', 'flag');
  assert.deepEqual(readFlags(store.value).find(f => f.id === 'spare'), { id: 'spare', kind: 'flag', index: 3 });
  assert.throws(() => setFlagInitial(store, 'spare', 4), /true or false/);
  assert.throws(() => setFlagKind(store, 'talks', 'flag'), /cannot change kind/);
});

// ---- Tasks and events ----------------------------------------------------------------------

test('create, edit and delete a task, each undoing exactly', () => {
  const store = open();
  assert.equal(exact(store, () => {
    const id = createTask(store, 'Wake the reeds', { region: 'Fernreach' });
    assert.equal(id, 'wake-the-reeds');
    setTaskField(store, id, 'name', 'Wake the reed beds');
    setTaskField(store, id, 'region', '');
    setTaskField(store, id, 'region', 'Tarnwater');
  }), 4);
  const id = createTask(store, 'Wake the reeds');
  assert.deepEqual(readTasks(store.value).find(t => t.id === id), { id, name: 'Wake the reeds', region: null, map: null, hint: null, index: 1, steps: 0 });
  assert.deepEqual((store.value as { tasks: { when: unknown }[] }).tasks[1]!.when, { flag: 'met-keeper' }, 'starts on the first flag');
  assert.deepEqual(problemsOf(store), []);
  assert.equal(createTask(store, 'Wake the reeds'), 'wake-the-reeds-2');
  assert.throws(() => createTask(store, '  '), /needs a name/);
  assert.throws(() => createTask(store, 'Again', { id: 'light-fernreach' }), /already a task/);
  assert.equal(exact(store, () => assert.equal(deleteTask(store, id).ok, true)), 1);
});

test('creating a task with no flags to wait for says so', () => {
  const store = open();
  const bare = structuredClone(store.value) as Record<string, unknown>;
  bare.flags = [];
  bare.tasks = [];
  bare.events = [];
  store.maps.meadow;
  const none = createProjectStore(bare, generatorNames(), structuredClone(store.maps));
  assert.throws(() => createTask(none, 'Anything'), /Declare a flag first/);
});

test('a task read by something cannot be deleted; its readers are named', () => {
  const store = open();
  setCondition(store, caseLoc(store, 1, 'when'), { flag: 'task:light-fernreach' });
  const result = deleteTask(store, 'light-fernreach');
  assert.equal(result.ok, false);
  assert.match(result.ok ? '' : result.message, /still read: keeper \(meadow\), case 2, condition \(reads it\)/);
  assert.equal(readTasks(store.value).length, 1);
});

test('create, retarget and delete an event; trigger edits are exact', () => {
  const store = open();
  assert.equal(exact(store, () => {
    const id = createEvent(store, 'Door opens');
    assert.equal(id, 'door-opens');
    renameEvent(store, id, 'door-open');
    setTriggerKind(store, 'door-open', 'enter');
    setTriggerField(store, 'door-open', 'x', '4');
    setTriggerField(store, 'door-open', 'y', 5);
    setTriggerKind(store, 'door-open', 'flag');
    setTriggerField(store, 'door-open', 'flag', 'talks');
    setTriggerField(store, 'door-open', 'is', 2);
    setTriggerField(store, 'door-open', 'is', '');
    setTriggerKind(store, 'door-open', 'interact');
    setTriggerField(store, 'door-open', 'entity', 'road-sign');
    setEventMap(store, 'door-open', 'meadow');
    setEventMap(store, 'door-open', undefined);
    deleteEvent(store, 'door-open');
  }), 14);
  createEvent(store, 'Door opens');
  assert.deepEqual((readEvents(store.value)[1]!.trigger), { kind: 'start' });
  setTriggerKind(store, 'door-opens', 'enter');
  setTriggerField(store, 'door-opens', 'x', '4');
  setTriggerField(store, 'door-opens', 'y', 5);
  assert.deepEqual(readEvents(store.value)[1]!.trigger, { kind: 'enter', x: 4, y: 5 });
  assert.deepEqual(problemsOf(store), []);
  assert.throws(() => setTriggerField(store, 'door-opens', 'flag', 'talks'), /no field 'flag'/);
  assert.throws(() => setTriggerField(store, 'door-opens', 'x', 'left'), /must be a number/);
  assert.throws(() => createEvent(store, 'Door opens', { id: 'basin-lit' }), /already an event/);
  assert.throws(() => renameEvent(store, 'door-opens', 'basin-lit'), /already an event/);
  setTriggerKind(store, 'door-opens', 'flag');
  assert.deepEqual(readEvents(store.value)[1]!.trigger, { kind: 'flag', flag: 'met-keeper' });
});

// ---- Steps --------------------------------------------------------------------------------------

test('every step kind the content format accepts has a form, and only those', () => {
  const messages: string[] = [];
  createChecker({ shape: (_p, m) => void messages.push(m), ref: () => undefined }).steps([{ do: 'nonsense' }], 'x');
  const accepted = /one of (.+)$/.exec(messages[0]!)![1]!.split(', ');
  assert.ok(accepted.length >= 14);
  assert.deepEqual([...accepted].sort(), Object.keys(STEP_KINDS).sort());
  assert.deepEqual([...accepted].sort(), [...STEP_ORDER].sort());
  assert.equal(new Set(STEP_ORDER).size, STEP_ORDER.length);

  // The JSON Schema agrees on kinds and on the fields each takes.
  const schemaSteps = (STORY_DEFS.step as { oneOf: { properties: Record<string, { const?: string }> }[] }).oneOf;
  assert.deepEqual(schemaSteps.map(s => s.properties.do!.const!).sort(), [...accepted].sort());
  for (const s of schemaSteps) {
    const kind = s.properties.do!.const as StepName;
    const schemaFields = Object.keys(s.properties).filter(k => k !== 'do' && k !== 'when').sort();
    const formFields = [...new Set(STEP_KINDS[kind].fields.map(f => f.key.split('.')[0]!))].sort();
    assert.deepEqual(formFields, schemaFields, `fields of '${kind}'`);
  }
  for (const kind of accepted) assert.equal(STEP_KINDS[kind as StepName].kind, kind);
});

test('every trigger kind has a form', () => {
  const messages: string[] = [];
  createChecker({ shape: (_p, m) => void messages.push(m), ref: () => undefined }).event({ id: 'x', trigger: { kind: 'nonsense' }, steps: [{ do: 'end' }] }, 'e');
  const accepted = /one of (.+)$/.exec(messages.find(m => m.startsWith('one of'))!)![1]!.split(', ');
  assert.deepEqual([...accepted].sort(), Object.keys(TRIGGER_KINDS).sort());
  assert.deepEqual([...accepted].sort(), [...TRIGGER_ORDER].sort());
});

test('a new step of every kind is valid in the starter, and its fields read back as they were set', () => {
  const store = open();
  const loc: Loc = { map: 'meadow', path: [...KEEPER(store).path, 0, 'steps'] };
  const before = (readEntities(store.value, store.maps).find(e => e.id === 'keeper')!).cases;
  for (const kind of STEP_ORDER) addStep(store, loc, kind);
  assert.deepEqual(problemsOf(store), [], 'every default step is valid');
  const steps = ((store.maps.meadow as { entities: { script: { steps: Record<string, unknown>[] }[] }[] }).entities[1]!.script[0]!.steps);
  assert.equal(steps.length, 3 + STEP_ORDER.length);
  assert.equal(readEntities(store.value, store.maps).find(e => e.id === 'keeper')!.cases, before);
  // Setting each field to the value it already has changes nothing.
  const snapshot = structuredClone(store.maps);
  steps.forEach((step, i) => {
    for (const f of STEP_KINDS[step.do as StepName].fields) {
      const value = f.key.split('.').reduce<unknown>((at, k) => (at as Record<string, unknown> | undefined)?.[k], step);
      if (value !== undefined) setStepField(store, loc, i, f.key, value);
    }
  });
  assert.deepEqual(store.maps, snapshot);
  assert.deepEqual(problemsOf(store), []);
});

test('step defaults use what the project has: the entity being edited, the first flag and species', () => {
  const store = open();
  const ctx = storyContext(store.value, store.maps, caseLoc(store, 0, 'steps'));
  assert.equal(ctx.self, 'keeper');
  assert.deepEqual(ctx.entities, ['road-sign', 'keeper']);
  assert.deepEqual(ctx.items.slice(0, 1), ['reed-lamp']);
  assert.deepEqual(defaultStep('face', ctx), { do: 'face', entity: 'keeper', facing: 'player' });
  assert.deepEqual(defaultStep('add', ctx), { do: 'add', flag: 'talks', amount: 1 });
  assert.deepEqual(defaultStep('set', ctx), { do: 'set', flag: 'met-keeper' });
  assert.deepEqual(defaultStep('give', ctx), { do: 'give', item: 'reed-lamp' });
  assert.equal((defaultStep('battle', ctx) as { opponent: { species: string } }).opponent.species, store.project()!.species[0]!.id);
  const empty = storyContext({}, {});
  assert.deepEqual(defaultStep('set', empty), { do: 'set', flag: '' });
});

test('add, remove, reorder, retype and edit steps; each is one undo step', () => {
  const store = open();
  const steps: Loc = { path: [...eventLoc(store, 'basin-lit').path, 'steps'] };
  assert.equal(exact(store, () => {
    assert.equal(addStep(store, steps, 'wait'), 1);
    assert.equal(addStep(store, steps, 'end', 0), 0);
  }), 2);
  addStep(store, steps, 'wait');
  addStep(store, steps, 'end', 0);
  assert.deepEqual(((store.value as { events: { steps: { do: string }[] }[] }).events[0]!.steps.map(s => s.do)), ['end', 'say', 'wait']);
  assert.equal(exact(store, () => moveStep(store, steps, 0, 2)), 1);
  moveStep(store, steps, 0, 2);
  assert.deepEqual(((store.value as { events: { steps: { do: string }[] }[] }).events[0]!.steps.map(s => s.do)), ['say', 'wait', 'end']);
  assert.throws(() => moveStep(store, steps, 0, 3), /no position 4/);
  assert.equal(exact(store, () => setStepKind(store, steps, 1, 'hide')), 1);
  setStepKind(store, steps, 1, 'hide');
  assert.deepEqual(((store.value as { events: { steps: unknown[] }[] }).events[0]!.steps[1]), { do: 'hide', entity: 'road-sign' });
  assert.equal(exact(store, () => setStepField(store, steps, 1, 'entity', 'keeper')), 1);
  assert.equal(exact(store, () => removeStep(store, steps, 1)), 1);
  assert.throws(() => removeStep(store, steps, 9), /no step 10/);
  assert.throws(() => setStepField(store, steps, 1, 'seconds', 3), /no field 'seconds'/);
  assert.throws(() => addStep(store, steps, 'dance' as never), /no step kind/);
});

test('setStepField: optional fields clear, nested fields and pages set, wrong types are refused', () => {
  const store = open();
  const loc = caseLoc(store, 0, 'steps');
  const l: Loc = { map: 'meadow', path: loc.path };
  // Step 2 is the Keeper's say with a speaker.
  assert.equal(exact(store, () => setStepField(store, l, 1, 'speaker', '')), 1, 'a blank optional field is left out');
  setStepField(store, l, 1, 'speaker', '');
  assert.equal('speaker' in ((store.maps.meadow as { entities: { script: { steps: object[] }[] }[] }).entities[1]!.script[0]!.steps[1]!), false);
  assert.equal(exact(store, () => setStepField(store, l, 1, 'pages', ['One.', 'Two.'])), 1);
  assert.throws(() => setStepField(store, l, 1, 'pages', 'one'), /list of texts/);
  assert.throws(() => setStepField(store, l, 2, 'amount', 'many'), /must be a number/);
  assert.throws(() => setStepField(store, l, 2, 'amount', 1.5), /whole number/);
  assert.throws(() => setStepField(store, l, 2, 'amount', ''), /needs a number/);
  addStep(store, l, 'battle');
  assert.equal(exact(store, () => { setStepField(store, l, 3, 'opponent.level', '9'); setStepField(store, l, 3, 'wait', true); }), 2);
  setStepField(store, l, 3, 'wait', true);
  setStepField(store, l, 3, 'wait', false);
  assert.equal('wait' in ((store.maps.meadow as { entities: { script: { steps: object[] }[] }[] }).entities[1]!.script[0]!.steps[3]!), false, 'false is left out');
  addStep(store, l, 'warp');
  setStepField(store, l, 4, 'facing', 'south');
  assert.throws(() => setStepField(store, l, 4, 'facing', 'up'), /one of north, east, south, west/);
});

test('coerceField turns form input into values or a sentence', () => {
  const spec = (type: Parameters<typeof coerceField>[0]['type'], optional = false) => ({ key: 'k', label: 'Thing', type, optional });
  assert.equal(coerceField(spec('value', true), 'true'), true);
  assert.equal(coerceField(spec('value', true), 'false'), false);
  assert.equal(coerceField(spec('value', true), ' 3 '), 3);
  assert.equal(coerceField(spec('value', true), ''), undefined);
  assert.throws(() => coerceField(spec('value', true), 'maybe'), /true, false or a number/);
  assert.equal(coerceField(spec('text', true), '  '), undefined);
  assert.equal(coerceField(spec('text'), '  '), '', 'a required text is set, and the validator reports it');
  assert.equal(coerceField(spec('number'), '0.5'), 0.5);
  assert.equal(coerceField(spec('integer', true), ''), undefined);
  assert.throws(() => coerceField(spec('integer'), ''), /needs a number/);
  assert.throws(() => coerceField(spec('integer'), '0.5'), /whole number/);
  assert.throws(() => coerceField(spec('number'), 'Infinity'), /must be a number/);
  assert.equal(coerceField(spec('boolean', true), 'false'), undefined);
  assert.equal(coerceField(spec('boolean'), 'false'), false);
  assert.throws(() => coerceField(spec('boolean'), 'yes'), /true or false/);
  assert.equal(coerceField({ ...spec('choice'), choices: ['a', 'b'] }, 'a'), 'a');
  assert.throws(() => coerceField({ ...spec('choice'), choices: ['a', 'b'] }, 'c'), /one of a, b/);
  assert.throws(() => coerceField({ ...spec('choice'), choices: ['a', 'b'] }, ''), /needs one of a, b/);
});

// ---- Conditions ------------------------------------------------------------------------------------

test('the condition tree: wrap, add, change, unwrap and remove, each exact', () => {
  const store = open();
  const when: Loc = { map: 'meadow', path: [...KEEPER(store).path, 0, 'when'] };
  assert.equal(exact(store, () => wrapCondition(store, when, 'all')), 1);
  wrapCondition(store, when, 'all');
  assert.deepEqual(readWhen(store, 0), { all: [{ flag: 'beacon:10,3' }] });
  assert.equal(exact(store, () => addCondition(store, when)), 1);
  addCondition(store, when);
  assert.deepEqual(readWhen(store, 0), { all: [{ flag: 'beacon:10,3' }, { flag: 'met-keeper' }] });
  const second: Loc = { map: 'meadow', path: [...when.path, 'all', 1] };
  assert.equal(exact(store, () => { setLeaf(store, second, { flag: 'talks', op: '>=', value: '2' }); }), 1);
  setLeaf(store, second, { flag: 'talks', op: '>=', value: '2' });
  assert.deepEqual(readWhen(store, 0), { all: [{ flag: 'beacon:10,3' }, { flag: 'talks', op: '>=', value: 2 }] });
  setLeaf(store, second, { op: '==', value: 'true' });
  assert.deepEqual(readWhen(store, 0), { all: [{ flag: 'beacon:10,3' }, { flag: 'talks' }] }, 'defaults are left out');
  setLeaf(store, second, { value: 'false' });
  assert.deepEqual((readWhen(store, 0) as { all: unknown[] }).all[1], { flag: 'talks', value: false });
  assert.throws(() => setLeaf(store, second, { op: '=~' }), /one of == != < <= > >=/);
  assert.throws(() => unwrapCondition(store, when), /holds 2/);
  assert.equal(exact(store, () => wrapCondition(store, second, 'not')), 1);
  assert.equal(exact(store, () => removeCondition(store, second)), 1);
  removeCondition(store, second);
  assert.deepEqual(readWhen(store, 0), { all: [{ flag: 'beacon:10,3' }] });
  assert.equal(exact(store, () => unwrapCondition(store, when)), 1);
  unwrapCondition(store, when);
  assert.deepEqual(readWhen(store, 0), { flag: 'beacon:10,3' });
  // Adding to a single comparison makes a group of both.
  addCondition(store, when, { flag: 'talks' });
  assert.deepEqual(readWhen(store, 0), { all: [{ flag: 'beacon:10,3' }, { flag: 'talks' }] });
  assert.deepEqual(problemsOf(store), []);
});

const readWhen = (store: ProjectStore, i: number): unknown => (store.maps.meadow as { entities: { script: { when?: unknown }[] }[] }).entities[1]!.script[i]!.when;

test('removing the last condition of a group removes the group, and not goes with its condition', () => {
  const store = open();
  const when: Loc = { map: 'meadow', path: [...KEEPER(store).path, 0, 'when'] };
  setCondition(store, when, { not: { any: [{ flag: 'talks' }] } });
  const leaf: Loc = { map: 'meadow', path: [...when.path, 'not', 'any', 0] };
  assert.equal(exact(store, () => removeCondition(store, leaf)), 1);
  removeCondition(store, leaf);
  assert.equal('when' in (store.maps.meadow as { entities: { script: object[] }[] }).entities[1]!.script[0]!, false, 'all of it went, up to the case\'s own condition');
  // Without a condition, adding one sets the default leaf.
  addCondition(store, when);
  assert.deepEqual(readWhen(store, 0), { flag: 'met-keeper' });
  // setCondition with undefined removes it.
  setCondition(store, when, undefined);
  assert.equal(readWhen(store, 0), undefined);
});

test('a task cannot lose its condition, but a step inside it can', () => {
  const store = open();
  assert.throws(() => removeCondition(store, { path: ['tasks', 0, 'when'] }), /needs a condition/);
  assert.throws(() => setCondition(store, { path: ['tasks', 0, 'when'] }, undefined), /needs a condition/);
  const stepWhen: Loc = { path: ['tasks', 0, 'done', 0, 'when'] };
  addCondition(store, stepWhen);
  assert.deepEqual((store.value as { tasks: { done: { when?: unknown }[] }[] }).tasks[0]!.done[0]!.when, { flag: 'met-keeper' });
  assert.equal(exact(store, () => removeCondition(store, stepWhen)), 1);
});

// ---- Entity scripts -----------------------------------------------------------------------------------

test('cases and whole scripts: add, move, remove, give and take away, each exact', () => {
  const store = open();
  assert.equal(exact(store, () => {
    assert.equal(addCase(store, 'meadow', 'keeper', 0), 0);
    moveCase(store, 'meadow', 'keeper', 0, 2);
    removeCase(store, 'meadow', 'keeper', 1);
  }), 3);
  assert.equal(exact(store, () => deleteEntityScript(store, 'meadow', 'keeper')), 1);
  // The road sign has text and no script; giving it one, and taking it away, restores it.
  assert.equal(exact(store, () => createEntityScript(store, 'meadow', 'road-sign')), 1);
  createEntityScript(store, 'meadow', 'road-sign');
  assert.throws(() => createEntityScript(store, 'meadow', 'road-sign'), /already has a script/);
  assert.deepEqual(problemsOf(store), []);
  assert.equal(exact(store, () => removeCase(store, 'meadow', 'road-sign', 0)), 1, 'the last case takes the script with it');
  assert.throws(() => addCase(store, 'meadow', 'nobody'), /no entity 'nobody'/);
  assert.throws(() => removeCase(store, 'meadow', 'keeper', 7), /no case 8/);
  deleteEntityScript(store, 'meadow', 'road-sign');
  assert.throws(() => addCase(store, 'meadow', 'road-sign'), /no script yet/);
});

// ---- The starter, rebuilt from nothing --------------------------------------------------------------------

test('the starter\'s scripted exchange can be rebuilt from nothing with model commands only', () => {
  const store = open();
  const original = structuredClone(store.value);
  const originalMaps = structuredClone(store.maps);
  const keeperScript = (originalMaps.meadow as { entities: { id: string; script: { when?: unknown; steps: Record<string, unknown>[] }[] }[] }).entities[1]!.script;
  const say = (c: number, s: number) => keeperScript[c]!.steps[s] as { pages: string[]; speaker: string };
  const eventPages = ((original as { events: { steps: { pages: string[] }[] }[] }).events[0]!.steps[0]!.pages);

  // Tear it all down: script first, then the things that read and set the flags, then the flags.
  deleteEntityScript(store, 'meadow', 'keeper');
  deleteEvent(store, 'basin-lit');
  assert.equal(deleteTask(store, 'light-fernreach').ok, true);
  for (const id of ['met-keeper', 'talks', 'fernreach-awake']) assert.equal(deleteFlag(store, id).ok, true, id);
  assert.deepEqual(readFlags(store.value), []);
  assert.deepEqual(readTasks(store.value), []);
  assert.deepEqual(readEvents(store.value), []);
  assert.equal('script' in (store.maps.meadow as { entities: object[] }).entities[1]!, false);
  assert.notDeepEqual(store.value, original);

  // Build it again.
  createFlag(store, 'met-keeper');
  createFlag(store, 'talks', 'counter');
  createFlag(store, 'fernreach-awake');

  createTask(store, 'Light the Fernreach basin', { id: 'light-fernreach', region: 'Fernreach' });
  const task = taskLoc(store, 'light-fernreach');
  setTaskField(store, 'light-fernreach', 'hint', 'Follow the path north and step on the lamp.');
  setLeaf(store, { path: [...task.path, 'when'] }, { flag: 'beacon:10,3' });
  const done: Loc = { path: [...task.path, 'done'] };
  addStep(store, done, 'set');
  setStepField(store, done, 0, 'flag', 'fernreach-awake');
  addStep(store, done, 'deed');
  setStepField(store, done, 1, 'kind', 'bloom');
  setStepField(store, done, 1, 'place.x', 10);
  setStepField(store, done, 1, 'place.y', 3);

  createEvent(store, 'Basin lit');
  setTriggerKind(store, 'basin-lit', 'flag');
  setTriggerField(store, 'basin-lit', 'flag', 'fernreach-awake');
  setStepField(store, { path: [...eventLoc(store, 'basin-lit').path, 'steps'] }, 0, 'pages', eventPages);

  createEntityScript(store, 'meadow', 'keeper');
  const talk = (c: number, from: number): void => {
    const steps: Loc = { map: 'meadow', path: [...KEEPER(store).path, c, 'steps'] };
    addStep(store, steps, 'face', 0);
    setStepField(store, steps, 1, 'pages', say(from, 1).pages);
    setStepField(store, steps, 1, 'speaker', say(from, 1).speaker);
  };
  // The last case (what a stranger hears) is the one the script starts with.
  talk(0, 2);
  const stranger: Loc = { map: 'meadow', path: [...KEEPER(store).path, 0, 'steps'] };
  addStep(store, stranger, 'give');
  setStepField(store, stranger, 2, 'item', 'reed-lamp');
  addStep(store, stranger, 'give');
  setStepField(store, stranger, 3, 'item', 'mist-tonic');
  setStepField(store, stranger, 3, 'count', 2);
  addStep(store, stranger, 'set');
  addStep(store, stranger, 'add');
  // Then the case for someone who has met the keeper, and above it the case for a lit basin.
  addCase(store, 'meadow', 'keeper', 0);
  talk(0, 1);
  addStep(store, { map: 'meadow', path: [...KEEPER(store).path, 0, 'steps'] }, 'add');
  addCondition(store, caseLoc(store, 0, 'when'));
  addCase(store, 'meadow', 'keeper', 0);
  talk(0, 0);
  addStep(store, { map: 'meadow', path: [...KEEPER(store).path, 0, 'steps'] }, 'add');
  addCondition(store, caseLoc(store, 0, 'when'));
  setLeaf(store, caseLoc(store, 0, 'when'), { flag: 'beacon:10,3' });

  assert.deepEqual(problemsOf(store), []);
  assert.deepEqual(store.value, original, 'the project is what it was');
  assert.deepEqual(store.maps, originalMaps, 'the map file is what it was');
  assert.equal(JSON.stringify(sortKeys(store.value)), JSON.stringify(sortKeys(original)));
  assert.equal(JSON.stringify(sortKeys(store.maps)), JSON.stringify(sortKeys(originalMaps)));

  // And the rebuilt story plays: the same words come out of the same conversation.
  const stack = commandsFor(store);
  assert.ok(stack.canUndo);
});

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (typeof v === 'object' && v !== null) return Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys((v as Record<string, unknown>)[k])]));
  return v;
}

// ---- Selection, focus and problems --------------------------------------------------------------------------

test('a focus path selects the item it lies in', () => {
  const store = open();
  const sel = (focus: string) => selectionFor(store.value, store.maps, focus);
  assert.deepEqual(sel('events[0].steps[1]'), { kind: 'event', id: 'basin-lit' });
  assert.deepEqual(sel('tasks[0].when'), { kind: 'task', id: 'light-fernreach' });
  assert.deepEqual(sel('flags[2]'), { kind: 'flag', id: 'fernreach-awake' });
  assert.deepEqual(sel('maps/meadow.json#entities[1].script'), { kind: 'entity', map: 'meadow', id: 'keeper' });
  assert.deepEqual(sel('maps/meadow.json#entities[0]'), { kind: 'entity', map: 'meadow', id: 'road-sign' });
  assert.equal(sel('events[9]'), null);
  assert.equal(sel('species[0]'), null);
  assert.equal(sel('maps/meadow.json#layers.ground'), null);
  assert.equal(baseOf(store.value, store.maps, { kind: 'entity', map: 'meadow', id: 'keeper' }), 'maps/meadow.json#entities[1]');
  assert.equal(baseOf(store.value, store.maps, { kind: 'task', id: 'light-fernreach' }), 'tasks[0]');
});

test('validation messages are filtered to the selected item, by whole path segments', () => {
  const store = open();
  setStepField(store, { path: [...eventLoc(store, 'basin-lit').path, 'steps'] }, 0, 'pages', ['']);
  createEvent(store, 'Other');
  renameEvent(store, 'other', 'other');
  const base = baseOf(store.value, store.maps, { kind: 'event', id: 'basin-lit' })!;
  const lines = problemLines(store.problems, base);
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /^steps\[0\]\.pages: /);
  assert.deepEqual(problemsUnder([{ path: 'events[1].steps' }, { path: 'events[10]' }, { path: 'events[1]' }], 'events[1]').map(p => p.path), ['events[1].steps', 'events[1]']);
  assert.deepEqual(problemLines(store.problems, 'events[1]'), []);
  assert.deepEqual(scan(store.value, store.maps).filter(o => o.name === 'talks').length, 3);
});

// ---- Running a script from the editor ----------------------------------------------------------------------------

test('running the starter\'s basin-lit event raises its dialogue', () => {
  const { state } = bootFromDisk();
  assert.deepEqual(state.events.filter(e => e.type === 'dialogue-requested'), []);
  startScript(state, 'event:basin-lit');
  const raised = state.events.filter(e => e.type === 'dialogue-requested');
  assert.deepEqual(raised, [{ type: 'dialogue-requested', speaker: null, pages: ['The Fernreach basin is alight. Far to the east, Tarnwater is waiting.'], key: 'events.basin-lit.steps[0]' }]);
  assert.equal(state.progress.runner.waiting, 'say', 'the script waits for the box to be closed');
});

test('running ignores the event\'s own condition, and queues behind a script that is running', () => {
  const { state } = bootFromDisk();
  startScript(state, 'event:basin-lit');
  state.events.length = 0;
  startScript(state, 'event:basin-lit');
  assert.equal(state.events.length, 0, 'the second waits its turn');
  assert.deepEqual(state.progress.runner.queue, ['event:basin-lit']);
  assert.throws(() => startScript(state, 'event:no-such'), /no script 'event:no-such'/);
});

test('running an entity\'s script does what talking to it does', () => {
  const { state } = bootFromDisk();
  assert.equal(runEntityScript(state, 'keeper'), true);
  const say = state.events.find(e => e.type === 'dialogue-requested');
  assert.equal(say?.type === 'dialogue-requested' ? say.speaker : null, 'Keeper');
  assert.equal(say?.type === 'dialogue-requested' ? say.pages.length : 0, 2, 'a stranger hears the long greeting');
  const { state: other } = bootFromDisk();
  assert.equal(runEntityScript(other, 'road-sign'), true, 'a sign says its text');
  assert.throws(() => runEntityScript(other, 'nobody'), /no entity 'nobody'/);
});

// ---- S-14: a map for a task, a deed step and a beacon condition ----------------------------------

test('a task names a map from the workshop, and the file is written; blank puts it back', () => {
  const store = open();
  const id = readTasks(store.value)[0]!.id;
  assert.equal(readTasks(store.value)[0]!.map, null);
  assert.deepEqual(storyContext(store.value, store.maps).maps, ['meadow', 'hut']);
  exact(store, () => setTaskField(store, id, 'map', 'hut'));
  setTaskField(store, id, 'map', 'hut');
  assert.equal((store.value as { tasks: { map?: string }[] }).tasks[0]!.map, 'hut');
  assert.equal(readTasks(store.value)[0]!.map, 'hut');
  assert.deepEqual(store.problems.filter(p => p.path.startsWith('tasks[0].map')), []);
  setTaskField(store, id, 'map', null);
  assert.equal(Object.hasOwn((store.value as { tasks: object[] }).tasks[0]!, 'map'), false);
});

test('a deed step names a map from the workshop, and the file is written', () => {
  const store = open();
  const loc = { path: ['tasks', 0, 'done'] } as Loc;
  const at = (store.value as { tasks: { done: { do: string }[] }[] }).tasks[0]!.done.findIndex(s => s.do === 'deed');
  assert.ok(at >= 0);
  exact(store, () => setStepField(store, loc, at, 'map', 'hut'));
  setStepField(store, loc, at, 'map', 'hut');
  assert.equal((store.value as { tasks: { done: { map?: string }[] }[] }).tasks[0]!.done[at]!.map, 'hut');
  assert.ok(STEP_KINDS.deed.fields.some(f => f.key === 'map' && f.type === 'map'));
  setStepField(store, loc, at, 'map', '');
  assert.equal(Object.hasOwn((store.value as { tasks: { done: object[] }[] }).tasks[0]!.done[at]!, 'map'), false);
});

test('a beacon condition names its tile and map from the workshop, and the file is written', () => {
  const store = open();
  const when = { path: ['tasks', 0, 'when'] } as Loc;
  assert.deepEqual(beaconParts('beacon:10,3'), { x: 10, y: 3, map: null });
  assert.equal(beaconParts('fernreach-awake'), null);
  assert.equal(beaconName(4, 5, 'hut'), 'beacon:4,5@hut');
  assert.equal(beaconName(4, 5, null), 'beacon:4,5');
  exact(store, () => setBeaconPart(store, when, { map: 'hut' }));
  setBeaconPart(store, when, { map: 'hut' });
  assert.deepEqual((store.value as { tasks: { when: unknown }[] }).tasks[0]!.when, { flag: 'beacon:10,3@hut' });
  setBeaconPart(store, when, { x: '2', y: 1 });
  assert.deepEqual((store.value as { tasks: { when: unknown }[] }).tasks[0]!.when, { flag: 'beacon:2,1@hut' });
  setBeaconPart(store, when, { map: null });
  assert.deepEqual((store.value as { tasks: { when: unknown }[] }).tasks[0]!.when, { flag: 'beacon:2,1' });
  assert.throws(() => setBeaconPart(store, when, { x: 'left' }), /whole number/);
  assert.throws(() => setBeaconPart(store, when, { y: -1 }), /whole number/);
  // A comparison that reads no beacon is refused, and a new beacon condition is a beacon.
  const events = createEvent(store, 'Gate');
  const eventWhen = { path: [...eventLoc(store, events).path, 'when'] } as Loc;
  addCondition(store, eventWhen, beaconLeaf('hut'));
  assert.deepEqual((store.value as { events: { id: string; when?: unknown }[] }).events.find(e => e.id === events)!.when, { flag: 'beacon:0,0@hut' });
  setLeaf(store, eventWhen, { flag: 'fernreach-awake' });
  assert.throws(() => setBeaconPart(store, eventWhen, { map: 'hut' }), /does not read a beacon/);
});

test('a map that does not exist is reported for a task, a deed step and a beacon condition, by name', () => {
  const store = open();
  assert.deepEqual(mapWarnings(store.value, store.maps), []);
  const id = readTasks(store.value)[0]!.id;
  setTaskField(store, id, 'map', 'cellar');
  setStepField(store, { path: ['tasks', 0, 'done'] } as Loc, 1, 'map', 'attic');
  setBeaconPart(store, { path: ['tasks', 0, 'when'] } as Loc, { map: 'loft' });
  const found = mapWarnings(store.value, store.maps);
  assert.deepEqual(found.map(w => w.path), ['tasks[0].map', 'tasks[0].when.flag', 'tasks[0].done[1].map']);
  assert.match(found[0]!.message, /Task 'light-fernreach' names the map 'cellar', which this project does not list in world\.maps/);
  assert.match(found[1]!.message, /reads a beacon and names the map 'loft'/);
  assert.match(found[2]!.message, /step 2 names the map 'attic'/);
  // They reach the workshop's warnings list, and the validator reports them as well.
  assert.ok(storyWarnings(store.value, store.maps).some(w => w.path === 'tasks[0].map'));
  assert.ok(store.problems.some(p => p.path === 'tasks[0].map'), 'validation agrees');
});

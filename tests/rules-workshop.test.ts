// The Rules and Look workshop (S-16): every field of `rules`, a difficulty preset and `presentation` set through one undoable command,
// refused with the project's own validator's sentence when it would break the project, reset to the default by removing the key, and
// saved; the contrast warning for a hard-to-read palette; the page, driven in the stand-in page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRAME_LIMITS } from '../src/content/presentation.ts';
import { validateProject } from '../src/content/project.ts';
import { DEFAULT_RULES } from '../src/rules/ruleset.ts';
import { commandsFor } from '../src/studio/commands.ts';
import { classify } from '../src/studio/problems.ts';
import {
  MAX_DIFFICULTIES, PALETTE_KEYS, RULE_FIELDS, RULE_RANGES, STARTING_PALETTE, WEIGHT_KEYS, addPreset, effectiveRules, hexToRgb, inheritedRules, paletteContrast,
  paletteWarnings, parseFocus, readPresentation, readPresets, readRulesBlock, removePreset, resetRules, rgbToHex, setCaptureWeights, setFrame, setPaletteColour,
  setPresetField, setRule, setStartView, suggestPresetId, valueAt, viewRows,
} from '../src/studio/rules/model.ts';
import { rules as workshop } from '../src/studio/rules/index.ts';
import { createProjectStore, parseProject } from '../src/studio/store.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { FakeElement, installFakeDom } from './support/fakedom.ts';
import { readProject } from './support/project.ts';

const open = (edit?: (stored: Record<string, any>) => void) => {
  const { stored, maps } = readProject();
  const copy = structuredClone(stored);
  delete copy.rules; // the starter tunes its own rules (Q-12); these tests start from the engine's
  edit?.(copy);
  return createProjectStore(copy, generatorNames(), structuredClone(maps));
};
const snapshot = (store: ReturnType<typeof open>) => JSON.stringify(store.value);

/** Run an edit, check it changed the project and left it valid, that it saves and reads back, and that undo restores it exactly and redo repeats it. */
function undoesExactly(store: ReturnType<typeof open>, edit: () => void) {
  const before = snapshot(store);
  edit();
  const after = snapshot(store);
  assert.notEqual(after, before, 'the edit changed nothing');
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.equal(snapshot(createProjectStore(parseProject(store.serialise()), generatorNames(), store.maps)), after, 'the saved text does not read back the same');
  const stack = commandsFor(store);
  assert.equal(stack.undo(), true);
  assert.equal(snapshot(store), before, 'undo did not restore the project');
  assert.equal(stack.redo(), true);
  assert.equal(snapshot(store), after, 'redo did not repeat the edit');
  assert.equal(stack.undo(), true);
  assert.equal(snapshot(store), before);
}

/** Run an edit that must be refused: it throws the validator's sentence and changes nothing, not even the history. */
function refused(store: ReturnType<typeof open>, edit: () => void, message: RegExp) {
  const before = snapshot(store);
  const label = commandsFor(store).undoLabel;
  assert.throws(edit, message);
  assert.equal(snapshot(store), before, 'a refused edit changed the project');
  assert.equal(commandsFor(store).undoLabel, label, 'a refused edit left a step in the history');
}

test('the workshop is live in the registry, after Sound and before Export', () => {
  assert.equal(workshop.status, 'live');
  assert.equal(workshop.id, 'rules');
  const ids = WORKSHOPS.map(w => w.id);
  assert.ok(ids.includes('rules'));
  assert.deepEqual(ids, [...new Set(ids)]);
  assert.equal(ids.indexOf('rules'), ids.indexOf('sound') + 1);
  assert.equal(ids.indexOf('export'), ids.indexOf('rules') + 1);
});

test('the fields are the engine\'s own: every number of the rules is listed with its validated range', () => {
  const keys = RULE_FIELDS.map(f => f.key);
  // Every number of DEFAULT_RULES but the capture weights (set together) has a field.
  const leaves: string[] = [];
  const walk = (o: unknown, at: string[]): void => {
    if (typeof o === 'object' && o !== null) for (const [k, v] of Object.entries(o)) walk(v, [...at, k]);
    else leaves.push(at.join('.'));
  };
  walk(DEFAULT_RULES, []);
  assert.deepEqual(leaves.filter(l => !l.startsWith('capture.weights.')).sort(), [...keys].sort());
  for (const f of RULE_FIELDS) assert.ok(f.min < f.max, f.key);
  assert.deepEqual(RULE_FIELDS.filter(f => !f.preset).map(f => f.key), ['levelCap', 'partySize', 'experience.quadratic', 'experience.linear']);
  assert.deepEqual(WEIGHT_KEYS, ['weakness', 'accord', 'familiarity']);
});

test('every rule is set, saved and undone as one step, and a reset removes the key', () => {
  const store = open();
  assert.equal(readRulesBlock(store.value) && Object.keys(readRulesBlock(store.value)).length, 0, 'the starter sets no rules');
  const stack = commandsFor(store);
  for (const f of RULE_FIELDS) {
    // A value inside the range that is not the default and breaks nothing in the starter.
    const was = valueAt(readRulesBlock(store.value), f.path) ?? valueAt(DEFAULT_RULES, f.path)!;
    const wanted = f.key === 'levelCap' ? f.max - 1 : f.key === 'partySize' ? f.min + 1 : f.key === 'capture.floor' ? 0.1 : f.key === 'capture.ceiling' ? 0.9 : f.integer ? Math.min(f.max, was + 7) : Math.min(f.max, was + 1);
    undoesExactly(store, () => setRule(store, null, f.path, wanted));
    setRule(store, null, f.path, wanted);
    assert.equal(valueAt(readRulesBlock(store.value), f.path), wanted, f.key);
    assert.match(stack.undoLabel!, new RegExp(`Set ${f.label.toLowerCase()} to ${wanted} for the game`));
    undoesExactly(store, () => setRule(store, null, f.path, undefined));
    setRule(store, null, f.path, undefined);
    assert.equal(valueAt(readRulesBlock(store.value), f.path), undefined, `${f.key} is reset`);
  }
  assert.ok(!Object.hasOwn(store.value as object, 'rules'), 'every reset leaves no `rules` key at all');
  assert.equal(store.valid, true);
});

test('a rule outside its range, or one that breaks a rule between numbers, is refused with the validator\'s sentence', () => {
  const store = open();
  refused(store, () => setRule(store, null, ['sightRadius'], RULE_RANGES.sightRadius[1] + 1), /Sight radius: a number from 1 to 12 is required/);
  refused(store, () => setRule(store, null, ['sightRadius'], Number.NaN), /enter a number/);
  refused(store, () => setRule(store, null, ['foeDamage'], 100.5), /an integer from 25 to 300 is required/);
  refused(store, () => setRule(store, null, ['partySize'], 0), /a number from 1 to \d+ is required|integer from 1/);
  refused(store, () => setRule(store, null, ['nothing'], 1), /not a rule the workshop edits/);
  // The ceiling may not go under the floor; the floor may not rise to the ceiling.
  setRule(store, null, ['capture', 'ceiling'], 0.5);
  refused(store, () => setRule(store, null, ['capture', 'floor'], 0.5), /the capture floor \(0\.5\) must be below the ceiling \(0\.5\)/);
  setRule(store, null, ['capture', 'ceiling'], undefined);
  // The starting party and the encounter tables are checked against the cap: a level cap under a starting creature is refused.
  const top = Math.max(...(store.value as any).start.party.map((c: any) => c.level));
  assert.ok(top >= 2);
  refused(store, () => setRule(store, null, ['levelCap'], Math.max(2, top - 1)), /above the level cap/);
  // The experience curve must ask for something.
  setRule(store, null, ['experience', 'quadratic'], 0);
  refused(store, () => setRule(store, null, ['experience', 'linear'], 0), /cannot both be 0/);
});

test('the capture weights are set together, must add up to 1, and reset as one', () => {
  const store = open();
  undoesExactly(store, () => setCaptureWeights(store, null, { weakness: 0.5, accord: 0.3, familiarity: 0.2 }));
  refused(store, () => setCaptureWeights(store, null, { weakness: 0.5, accord: 0.5, familiarity: 0.5 }), /the three capture weights must add up to 1/);
  refused(store, () => setCaptureWeights(store, null, { weakness: 1.5, accord: -0.25, familiarity: -0.25 }), /weakness weight: a number from 0 to 1/);
  setCaptureWeights(store, null, { weakness: 0.2, accord: 0.2, familiarity: 0.6 });
  setRule(store, null, ['capture', 'floor'], 0.1);
  undoesExactly(store, () => setCaptureWeights(store, null, undefined));
  setCaptureWeights(store, null, undefined);
  assert.deepEqual(readRulesBlock(store.value), { capture: { floor: 0.1 } }, 'only the weights are reset, and the floor stays');
});

test('a difficulty preset is added, edited, renamed, reordered by id and removed, each as one undoable step, and the last removal drops the key', () => {
  const store = open();
  assert.equal(suggestPresetId(store.value), 'easy');
  undoesExactly(store, () => addPreset(store, 'easy', 'Easy'));
  addPreset(store, 'easy', 'Easy');
  assert.equal(suggestPresetId(store.value), 'hard');
  refused(store, () => addPreset(store, 'easy', 'Again'), /exists already/);
  refused(store, () => addPreset(store, 'Not an id', 'x'), /lowercase letters/);
  refused(store, () => addPreset(store, 'blank', '  '), /needs a name/);
  undoesExactly(store, () => setRule(store, 'easy', ['foeDamage'], 60));
  setRule(store, 'easy', ['foeDamage'], 60);
  assert.equal(effectiveRules(store.value, 'easy').foeDamage, 60);
  assert.equal(effectiveRules(store.value, null).foeDamage, 100, 'the game itself is unchanged');
  assert.equal(inheritedRules(store.value, 'easy').foeDamage, 100);
  refused(store, () => setRule(store, 'easy', ['levelCap'], 20), /cannot change in a difficulty preset/);
  refused(store, () => setRule(store, 'nope', ['foeDamage'], 60), /no difficulty preset 'nope'/);
  undoesExactly(store, () => setCaptureWeights(store, 'easy', { weakness: 0.4, accord: 0.4, familiarity: 0.2 }));
  undoesExactly(store, () => setPresetField(store, 'easy', 'name', 'Gentle'));
  undoesExactly(store, () => setPresetField(store, 'easy', 'id', 'gentle'));
  setPresetField(store, 'easy', 'id', 'gentle');
  assert.deepEqual(readPresets(store.value).map(p => p.id), ['gentle']);
  undoesExactly(store, () => resetRules(store, 'gentle'));
  // The most a project lists.
  for (let n = 1; n < MAX_DIFFICULTIES; n++) addPreset(store, `p${n}`, `P ${n}`);
  refused(store, () => addPreset(store, 'one-too-many', 'Too many'), /at most 6/);
  for (const p of readPresets(store.value)) removePreset(store, p.id);
  assert.ok(!Object.hasOwn(store.value as object, 'difficulties'), 'no presets, no key');
  assert.equal(store.valid, true);
});

test('the game\'s rules, a preset and the starter\'s own rules agree with the engine\'s resolved rules', () => {
  const store = open();
  setRule(store, null, ['sightRadius'], 6);
  addPreset(store, 'hard', 'Hard');
  setRule(store, 'hard', ['beaconRadius'], 5);
  assert.equal(effectiveRules(store.value, 'hard').sightRadius, 6, 'a preset inherits the game\'s rules');
  assert.equal(effectiveRules(store.value, 'hard').beaconRadius, 5);
  assert.equal(inheritedRules(store.value, 'hard').beaconRadius, 8);
  assert.equal(effectiveRules(store.value, null).beaconRadius, 8);
});

test('every frame size, the palette and the starting view are set, saved and undone, and refused outside what the validator and the views allow', () => {
  const store = open();
  const [first, second] = viewRows();
  assert.ok(first && second);
  undoesExactly(store, () => setFrame(store, first.name, { width: 200, height: 140 }));
  setFrame(store, first.name, { width: 200, height: 140 });
  assert.deepEqual(readPresentation(store.value).frames, { [first.name]: { width: 200, height: 140 } });
  undoesExactly(store, () => setFrame(store, second.name, { width: FRAME_LIMITS.maxWidth, height: FRAME_LIMITS.maxHeight }));
  refused(store, () => setFrame(store, first.name, { width: FRAME_LIMITS.minWidth - 1, height: 140 }), /a width from 160 to 640 is required/);
  refused(store, () => setFrame(store, first.name, { width: 200, height: FRAME_LIMITS.maxHeight + 1 }), /a height from 100 to 400 is required/);
  refused(store, () => setFrame(store, first.name, { width: 200.5, height: 140 }), /a width from 160 to 640/);
  refused(store, () => setFrame(store, 'nowhere', { width: 200, height: 140 }), /no view is named 'nowhere'; the views are topdown, chase, firstperson/);
  undoesExactly(store, () => setFrame(store, first.name, undefined));
  setFrame(store, first.name, undefined);
  assert.ok(!Object.hasOwn(store.value as object, 'presentation'), 'the last frame reset leaves no `presentation`');

  undoesExactly(store, () => setStartView(store, second.name));
  refused(store, () => setStartView(store, 'nowhere'), /no view is named 'nowhere'/);
  refused(store, () => setStartView(store, 'Has Capitals'), /a lowercase name of a view is required/);

  // A first colour starts the palette from the engine's own look; every colour is set and undone alone.
  for (const key of PALETTE_KEYS) {
    undoesExactly(store, () => setPaletteColour(store, key, [0.1, 0.2, 0.3]));
  }
  setPaletteColour(store, 'panel', [0.5, 0.25, 0.125]);
  assert.deepEqual(readPresentation(store.value).palette, { ...STARTING_PALETTE, panel: [0.5, 0.25, 0.125] });
  refused(store, () => setPaletteColour(store, 'ink', [1.5, 0, 0]), /three numbers from 0 to 1/);
  undoesExactly(store, () => setPaletteColour(store, 'panel', undefined));
  assert.equal(store.valid, true);
});

test('a palette that is legal but hard to read is let through and warned about, with the validation panel\'s own sentence', () => {
  const store = open();
  assert.deepEqual(paletteWarnings(store.value), []);
  assert.ok(paletteContrast(store.value).ink >= paletteContrast(store.value).inkLimit, 'the engine\'s own look reads well');
  // Dark grey writing on a dark panel: valid, and warned.
  setPaletteColour(store, 'panel', [0.1, 0.1, 0.1]);
  setPaletteColour(store, 'ink', [0.2, 0.2, 0.2]);
  assert.equal(store.valid, true);
  const warnings = paletteWarnings(store.value);
  assert.ok(warnings.some(w => w.path === 'presentation.palette.ink'));
  assert.match(warnings.find(w => w.path === 'presentation.palette.ink')!.message, /The ink has a contrast of [\d.]+ to 1 against the panel/);
  assert.ok(paletteContrast(store.value).ink < 4.5);
  setPaletteColour(store, 'ink', [0.95, 0.95, 0.95]);
  assert.deepEqual(paletteWarnings(store.value).filter(w => w.path.endsWith('.ink')), []);
});

test('colours go to hex and back without drifting by more than a step of 255', () => {
  assert.equal(rgbToHex([0, 0.5, 1]), '#0080ff');
  assert.deepEqual(hexToRgb('#ff0000'), [1, 0, 0]);
  assert.throws(() => hexToRgb('red'), /not a colour/);
  for (const c of [[0.07, 0.08, 0.12], [0.96, 0.96, 0.92], [0.3, 0.6, 0.9]] as const) {
    const back = hexToRgb(rgbToHex(c));
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(back[i]! - c[i]!) <= 0.5 / 255 + 1e-12);
  }
});

test('a project already invalid elsewhere can still be tuned, and no edit hides another problem', () => {
  const store = open(s => { s.name = ''; });
  assert.equal(store.valid, false);
  setRule(store, null, ['sightRadius'], 5);
  assert.equal(readRulesBlock(store.value).sightRadius, 5);
  assert.deepEqual(store.problems.map(p => p.path), ['name'], 'only the problem that was there');
});

test('validation paths of the three blocks open this workshop, with the preset and the field to show', () => {
  for (const path of ['rules.sightRadius', 'rules.capture.weights', 'difficulties[1].rules.foeDamage', 'presentation.palette.ink', 'presentation.frames.chase.width', 'presentation.startView']) {
    assert.equal(classify({ path, message: '' }).workshop, 'rules', path);
  }
  assert.equal(classify({ path: 'difficulties', message: '' }).workshop, 'rules');
  assert.deepEqual(parseFocus('difficulties[1].rules.foeDamage'), { preset: 1, path: 'difficulties[1].rules.foeDamage' });
  assert.deepEqual(parseFocus('rules.levelCap'), { preset: null, path: 'rules.levelCap' });
  assert.equal(parseFocus('species[0].name'), null);
  assert.equal(parseFocus(undefined), null);
  const valid = validateProject(open().value, generatorNames(), open().maps);
  assert.deepEqual(valid, []);
});

// ---- The page, driven in the stand-in page ----

function mount(focus?: string, edit?: (stored: Record<string, any>) => void) {
  const dom = installFakeDom();
  const store = open(edit);
  const kept = new Map<string, unknown>();
  const failures: unknown[] = [];
  const opened: string[] = [];
  const host = document.createElement('div') as unknown as FakeElement;
  const unmount = workshop.mount(host as unknown as HTMLElement, {
    store, settings: undefined as never, fail: e => void failures.push(e), open: id => void opened.push(id),
    keep: <T,>(k: string, c: () => T): T => { if (!kept.has(k)) kept.set(k, c()); return kept.get(k) as T; },
    ...(focus === undefined ? {} : { focus }),
  });
  return { store, host, failures, opened, done: () => { unmount(); dom.restore(); } };
}
const labelled = (host: FakeElement, label: string): FakeElement => {
  const hit = host.find(e => e.attributes.get('aria-label') === label)[0];
  if (!hit) throw new Error(`nothing labelled '${label}'`);
  return hit;
};
const change = (e: FakeElement, value: string) => { e.value = value; e.dispatch('change'); };

test('the page: a number is set from its box and from its slider, a refusal is told and the stored value shown again, and reset takes it back', () => {
  const t = mount();
  try {
    assert.match(t.host.textContent, /Sight radius/);
    assert.match(t.host.textContent, /\(1 to 12;/, 'the validated range is shown');
    const box = () => labelled(t.host, 'Sight radius');
    assert.equal(box().value, '4.5');
    change(box(), '7');
    assert.equal(readRulesBlock(t.store.value).sightRadius, 7);
    assert.equal(box().value, '7');
    assert.equal(commandsFor(t.store).undoLabel, 'Set sight radius to 7 for the game');
    change(labelled(t.host, 'Sight radius (slider)'), '9');
    assert.equal(readRulesBlock(t.store.value).sightRadius, 9);
    change(box(), '40');
    assert.match(t.host.find(e => e.className === 'rl-message')[0]!.textContent, /Sight radius: a number from 1 to 12 is required/);
    assert.equal(readRulesBlock(t.store.value).sightRadius, 9);
    assert.equal(box().value, '9', 'the box shows the stored value again');
    // Reset: the row's own button, disabled until the rule is set.
    const resetOf = () => box().parent!.byText('Reset');
    assert.equal(resetOf().disabled, false);
    resetOf().click();
    assert.equal(readRulesBlock(t.store.value).sightRadius, undefined);
    assert.equal(resetOf().disabled, true);
    assert.ok(commandsFor(t.store).undo());
    assert.equal(readRulesBlock(t.store.value).sightRadius, 9);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('the page: capture weights are applied together and must add up to 1', () => {
  const t = mount();
  try {
    const w = (k: string) => labelled(t.host, `Capture weight: ${k}`);
    assert.match(t.host.textContent, /adds up to 1 \(it must be 1\)/);
    w('weakness').value = '0.6';
    w('weakness').dispatch('input');
    assert.match(t.host.textContent, /adds up to 1\.\d* \(it must be 1\)|adds up to 1\.\d+/);
    t.host.byText('Apply weights').click();
    assert.match(t.host.find(e => e.className === 'rl-message')[0]!.textContent, /must add up to 1/);
    assert.equal(readRulesBlock(t.store.value).capture, undefined);
    w('weakness').value = '0.5';
    w('accord').value = '0.3';
    w('familiarity').value = '0.2';
    t.host.byText('Apply weights').click();
    assert.deepEqual((readRulesBlock(t.store.value).capture as any).weights, { weakness: 0.5, accord: 0.3, familiarity: 0.2 });
  } finally {
    t.done();
  }
});

test('the page: a difficulty is added, shows only the rules a preset may change, is renamed and removed', () => {
  const t = mount();
  try {
    t.host.byText('Add a difficulty').click();
    assert.deepEqual(readPresets(t.store.value).map(p => p.id), ['easy']);
    assert.match(t.host.textContent, /Difficulty: Easy/);
    assert.ok(t.host.find(e => e.attributes.get('aria-label') === 'Level cap').length === 0, 'a preset cannot change the level cap');
    change(labelled(t.host, 'Foe damage'), '60');
    assert.equal(effectiveRules(t.store.value, 'easy').foeDamage, 60);
    change(labelled(t.host, 'Difficulty name'), 'Gentle');
    assert.equal(readPresets(t.store.value)[0]!.name, 'Gentle');
    change(labelled(t.host, 'Difficulty id'), 'Bad Id');
    assert.match(t.host.find(e => e.className === 'rl-message')[0]!.textContent, /lowercase letters/);
    change(labelled(t.host, 'Difficulty id'), 'gentle');
    assert.deepEqual(readPresets(t.store.value).map(p => p.id), ['gentle']);
    assert.match(t.host.textContent, /Difficulty: Gentle/, 'the page follows the renamed preset');
    t.host.find(e => e.tag === 'button' && e.textContent.startsWith('The game'))[0]!.click();
    assert.ok(labelled(t.host, 'Level cap'));
    t.host.find(e => e.tag === 'button' && e.textContent.startsWith('Gentle'))[0]!.click();
    t.host.byText('Remove this difficulty').click();
    assert.equal(readPresets(t.store.value).length, 0);
    assert.match(t.host.textContent, /The game.s rules/);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('the page: frames, starting view and palette, with the contrast warning shown for a hard-to-read palette', () => {
  const t = mount();
  try {
    change(labelled(t.host, 'Top-down width'), '200');
    assert.deepEqual(readPresentation(t.store.value).frames, { topdown: { width: 200, height: 160 } });
    change(labelled(t.host, 'Top-down height'), '50');
    assert.match(t.host.find(e => e.className === 'rl-message')[0]!.textContent, /a height from 100 to 400 is required/);
    assert.equal(labelled(t.host, 'Top-down height').value, '160');
    change(labelled(t.host, 'Starting view'), 'chase');
    assert.equal(readPresentation(t.store.value).startView, 'chase');
    assert.match(t.host.textContent, /The palette reads well/);
    change(labelled(t.host, 'Palette: panel'), '#101010');
    change(labelled(t.host, 'Palette: ink'), '#303030');
    assert.match(t.host.textContent, /The ink has a contrast of [\d.]+ to 1 against the panel/);
    assert.equal(t.store.valid, true);
    assert.equal(t.host.byText('Use the engine\u2019s look').disabled, false);
    t.host.byText('Use the engine\u2019s look').click();
    assert.equal(readPresentation(t.store.value).palette, undefined);
    assert.match(t.host.textContent, /The palette reads well/);
    // The whole session undoes to the project as it was.
    const stack = commandsFor(t.store);
    while (stack.undo());
    assert.ok(!Object.hasOwn(t.store.value as object, 'presentation'));
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('the page: opened from a validation row it shows that preset and puts focus on the field, and it can send the player to the Playtest', () => {
  const t = mount('difficulties[0].rules.foeDamage', s => { s.difficulties = [{ id: 'hard', name: 'Hard', rules: { foeDamage: 150 } }]; });
  try {
    assert.match(t.host.textContent, /Difficulty: Hard/);
    assert.equal(FakeElement.focused?.attributes.get('data-path'), 'difficulties[0].rules.foeDamage');
    assert.equal(labelled(t.host, 'Foe damage').value, '150');
    t.host.byText('Playtest it').click();
    assert.deepEqual(t.opened, ['playtest']);
  } finally {
    t.done();
  }
});

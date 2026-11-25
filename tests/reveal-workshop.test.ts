// The regions and reveal workshop: region and tuning edits as undoable commands, the refusal of a
// tuning that breaks an invariant, the plotted curves, hue separation, the uniform-exploration
// game the scrubber draws, focus paths, and the page code driven through a stand-in page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installFakeDom, type FakeElement } from './support/fakedom.ts';
import { bootFromDisk, readProject } from './support/project.ts';
import { DEFAULT_TUNING, checkTuning, reveal } from '../src/reveal/reveal.ts';
import { commandsFor } from '../src/studio/commands.ts';
import {
  CURVE_SAMPLES, MIN_HUE_SEPARATION, TUNING_KEYS, drawBoth, frameChroma, hexToRgb, hueSeparation, neighbourSeparation, neighbourWarnings,
  parseFocus, previewTuning, readRegions, readTuning, regionKey, resetTuning, revealCurves, rgbToHex, setRegionHue, setRegionMist, setRegionName,
  setRegionOrder, setRegionSky, setTuningNumber, setTuningNumbers, stateAtExploration, tuningNumber,
} from '../src/studio/reveal/model.ts';
import { revealWorkshop } from '../src/studio/reveal/index.ts';
import { createProjectStore, serialiseProject } from '../src/studio/store.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const open = () => {
  const { stored, maps } = readProject();
  return createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
};
const snapshot = (store: ReturnType<typeof open>) => serialiseProject(store.value) + JSON.stringify(store.maps);
const meadow = { kind: 'map', map: 'meadow', index: 0 } as const;

test('the workshop is live in the registry, once, under its old id', () => {
  assert.equal(revealWorkshop.status, 'live');
  assert.ok(WORKSHOPS.includes(revealWorkshop));
  assert.equal(WORKSHOPS.filter((w) => w.id === 'palette').length, 1);
});

test('the starter regions are read from the map file, with keys that are validation paths', () => {
  const store = open();
  const rows = readRegions(store.value, store.maps);
  // The meadow's three regions come first; other maps' regions (the hut's) follow.
  assert.deepEqual(rows.map((r) => r.name).slice(0, 3), ['Fernreach', 'Tarnwater', 'Emberlow']);
  assert.equal(rows[0]!.key, 'maps/meadow.json#regions[0]');
  assert.equal(regionKey({ kind: 'world', index: 2 }), 'world.regions[2]');
  assert.equal(rows[0]!.skyAllowed, true);
});

test('every region command undoes exactly and redoes again, down to the saved text', () => {
  const store = open();
  const before = snapshot(store);
  const history = commandsFor(store);
  const steps: (() => void)[] = [
    () => setRegionName(store, meadow, '  Fernhold '),
    () => setRegionHue(store, meadow, 140),
    () => setRegionOrder(store, meadow, { mode: 'clockwise' }),
    () => setRegionOrder(store, meadow, { mode: 'bands', bands: [{ from: 10, to: 80 }, { from: 300, to: 20 }] }),
    () => setRegionMist(store, meadow, { hue: 200, strength: 0.2 }),
    () => setRegionSky(store, meadow, { top: [0.1, 0.2, 0.3], horizon: [0.6, 0.7, 0.8] }),
    () => setRegionMist(store, meadow, undefined),
    () => setRegionOrder(store, meadow, undefined),
    () => setRegionSky(store, meadow, undefined),
  ];
  const seen = [before];
  for (const s of steps) {
    s();
    seen.push(snapshot(store));
  }
  assert.equal(readRegions(store.value, store.maps)[0]!.name, 'Fernhold');
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  for (let i = steps.length - 1; i >= 0; i--) {
    assert.ok(history.undo());
    assert.equal(snapshot(store), seen[i], `undo of step ${i}`);
  }
  for (let i = 0; i < steps.length; i++) {
    assert.ok(history.redo());
    assert.equal(snapshot(store), seen[i + 1], `redo of step ${i}`);
  }
});

test('clearing a key puts it back in its old place on undo', () => {
  const store = open();
  setRegionMist(store, meadow, { hue: 200, strength: 0.1 });
  setRegionSky(store, meadow, { top: [0, 0, 0], horizon: [1, 1, 1] });
  const withBoth = snapshot(store);
  setRegionMist(store, meadow, undefined);
  assert.equal('mist' in (store.maps.meadow as any).regions[0], false);
  commandsFor(store).undo();
  assert.equal(snapshot(store), withBoth);
});

test('a generated world takes region edits in the project and refuses a sky', () => {
  const { stored } = readProject();
  const world = { generator: generatorNames()[0]!, seed: 7, width: 40, height: 30, regions: [{ name: 'A', hue: 10 }, { name: 'B', hue: 200 }] };
  const store = createProjectStore({ ...structuredClone(stored), world }, generatorNames(), {});
  const ref = { kind: 'world', index: 1 } as const;
  const before = snapshot(store);
  setRegionHue(store, ref, 250);
  setRegionOrder(store, ref, { mode: 'counter' });
  assert.equal((store.value as any).world.regions[1].hue, 250);
  assert.deepEqual((store.value as any).world.regions[1].order, { mode: 'counter' });
  assert.throws(() => setRegionSky(store, ref, { top: [0, 0, 0], horizon: [1, 1, 1] }), /no sky|generated/);
  commandsFor(store).undo();
  commandsFor(store).undo();
  assert.equal(snapshot(store), before);
});

test('bad region values are refused with a sentence and change nothing', () => {
  const store = open();
  const before = snapshot(store);
  assert.throws(() => setRegionName(store, meadow, '  '), /needs a name/);
  assert.throws(() => setRegionHue(store, meadow, 360), /0 up to/);
  assert.throws(() => setRegionHue(store, meadow, NaN), /0 up to/);
  assert.throws(() => setRegionOrder(store, meadow, { mode: 'bands' }), /bands/);
  assert.throws(() => setRegionOrder(store, meadow, { mode: 'clockwise', bands: [{ from: 1, to: 2 }] }), /bands/);
  assert.throws(() => setRegionOrder(store, meadow, { mode: 'bands', bands: [{ from: 5, to: 5 }] }), /from different/);
  assert.throws(() => setRegionMist(store, meadow, { hue: 10, strength: 0.9 }), /0 to 0.3/);
  assert.throws(() => setRegionSky(store, meadow, { top: [2, 0, 0], horizon: [0, 0, 0] }), /0 to 1/);
  assert.throws(() => setRegionName(store, { kind: 'map', map: 'meadow', index: 9 }, 'x'), /no region/);
  assert.equal(snapshot(store), before);
  assert.equal(commandsFor(store).canUndo, false);
});

test('colours round-trip through hex', () => {
  assert.equal(rgbToHex([1, 0, 0.2]), '#ff0033');
  assert.deepEqual(hexToRgb('#ff0033').map((n) => Math.round(n * 255)), [255, 0, 51]);
  assert.throws(() => hexToRgb('red'), /not a colour/);
});

test('the first tuning edit writes the whole tuning; reset removes it; both undo exactly', () => {
  const store = open();
  const before = snapshot(store);
  assert.equal((store.value as any).reveal, undefined);
  assert.throws(() => resetTuning(store), /already uses the default/);
  setTuningNumber(store, 'stages.sketch', 0.2);
  assert.deepEqual((store.value as any).reveal, { ...DEFAULT_TUNING, stages: { ...DEFAULT_TUNING.stages, sketch: 0.2 } });
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  const edited = snapshot(store);
  setTuningNumber(store, 'mist.to', 0.5);
  resetTuning(store);
  assert.equal((store.value as any).reveal, undefined);
  commandsFor(store).undo();
  assert.equal((store.value as any).reveal.mist.to, 0.5);
  commandsFor(store).undo();
  commandsFor(store).undo();
  assert.equal(snapshot(store), before);
  commandsFor(store).redo();
  assert.equal(snapshot(store), edited);
});

test('a tuning that breaks an invariant is refused naming it, and nothing is saved', () => {
  const store = open();
  const before = snapshot(store);
  // Colour before detail is full: saturation starts while texels are still coarse.
  assert.throws(() => setTuningNumber(store, 'texels.to', 0.9), /Invariant "detail comes before colour"/);
  // Hues open before saturation is full.
  assert.throws(() => setTuningNumber(store, 'hue.from', 0.4), /Invariant "no hue opens before saturation is full"/);
  // Stages out of order.
  assert.throws(() => setTuningNumber(store, 'stages.mono', 0.1), /Invariant "stages come in order"/);
  // Not a number at all.
  assert.throws(() => setTuningNumber(store, 'mist.to', NaN), /needs a number/);
  assert.throws(() => setTuningNumber(store, 'bogus' as any, 0.1), /not a number of the reveal tuning/);
  assert.equal(snapshot(store), before);
  assert.equal(commandsFor(store).canUndo, false);
  // The preview names the same invariant without saving.
  const p = previewTuning(store.value, { 'texels.to': 0.9 });
  assert.ok(p.problems.some((m) => m.includes('detail comes before colour')));
  assert.deepEqual(checkTuning(p.tuning), p.problems);
});

test('several numbers move together as one step, so a ramp can be shifted past a neighbour', () => {
  const store = open();
  // Moving mist.from past the current mist.to alone would fail; together they hold.
  assert.throws(() => setTuningNumber(store, 'mist.from', 0.5), /ramp must run from a smaller/);
  setTuningNumbers(store, { 'mist.from': 0.1, 'mist.to': 0.4 });
  assert.equal(tuningNumber(readTuning(store.value), 'mist.from'), 0.1);
  commandsFor(store).undo();
  assert.equal((store.value as any).reveal, undefined);
});

test('every tuning key is readable and settable to its own value', () => {
  const store = open();
  for (const key of TUNING_KEYS) assert.ok(Number.isFinite(tuningNumber(DEFAULT_TUNING, key)), key);
  // Setting a value to what it already is writes nothing on a project that carries a tuning.
  setTuningNumber(store, 'stages.sketch', 0.2);
  const history = commandsFor(store);
  setTuningNumber(store, 'stages.sketch', 0.2);
  history.undo();
  assert.equal((store.value as any).reveal, undefined);
});

test('the curves are reveal() sampled at 101 points, scaled to 0..1, with the stage bands', () => {
  const tunings = [DEFAULT_TUNING, previewTuning({}, { 'stages.sketch': 0.2, 'mist.to': 0.5 }).tuning];
  for (const tuning of tunings) {
    const c = revealCurves(tuning);
    assert.equal(c.e.length, CURVE_SAMPLES);
    assert.equal(c.e[0], 0);
    assert.equal(c.e[100], 1);
    c.e.forEach((e, i) => {
      const p = reveal(e, tuning);
      assert.equal(c.texels[i], (Math.log2(p.texels) - 1) / 3);
      assert.equal(c.mist[i], p.mist);
      assert.equal(c.saturation[i], p.saturation);
      assert.equal(c.hueSpan[i], p.hueSpan / 360);
      assert.equal(c.metallic[i], p.metallic);
      for (const name of ['texels', 'mist', 'saturation', 'hueSpan', 'metallic'] as const) assert.ok(c[name][i]! >= 0 && c[name][i]! <= 1, name);
    });
    assert.deepEqual(c.stages.map((s) => s.name), ['unseen', 'sketch', 'mono', 'spectrum', 'metallic']);
    assert.equal(c.stages[0]!.from, 0);
    assert.equal(c.stages[4]!.to, 1);
    assert.equal(c.stages[1]!.from, tuning.stages.sketch);
    c.stages.forEach((s, i) => { if (i > 0) assert.equal(s.from, c.stages[i - 1]!.to); });
  }
});

test('hue separation: the smaller arc, touching pairs only, close ones warned', () => {
  assert.equal(hueSeparation(10, 350), 20);
  assert.equal(hueSeparation(0, 180), 180);
  assert.equal(hueSeparation(90, 90), 0);
  // 3 by 2: region 0 | 1 | 2 along the top row, region 2 below too; 0 and 2 never touch.
  const ids = [0, 1, 2, 0, 1, 2];
  const n = neighbourSeparation(3, 2, ids, [10, 25, 200]);
  assert.deepEqual(n.map((x) => [x.a, x.b, x.shared]), [[0, 1, 2], [1, 2, 2]]);
  assert.equal(n[0]!.degrees, 15);
  assert.equal(n[0]!.close, true);
  assert.equal(n[1]!.close, false);
  const w = neighbourWarnings(n, ['Aa', 'Bb', 'Cc']);
  assert.equal(w.length, 1);
  assert.match(w[0]!, /Aa and Bb touch along 2 tile edges and their hues are only 15 degrees apart/);
  assert.ok(MIN_HUE_SEPARATION > 0);
});

test('the starter map reports its touching regions', () => {
  const { state } = bootFromDisk();
  const t = state.map.regionTable;
  const n = neighbourSeparation(state.map.width, state.map.height, state.map.regions, t.map((r) => r.hue));
  assert.ok(n.length > 0);
  for (const x of n) assert.equal(x.degrees, hueSeparation(t[x.a]!.hue, t[x.b]!.hue));
});

test('the uniform-exploration state is a copy: every tile at e, the original untouched', () => {
  const { state } = bootFromDisk();
  const was = Array.from(state.field.values);
  const at = stateAtExploration(state, 0.37);
  assert.ok(at.field.values.every((v) => v === Math.fround(0.37)));
  assert.equal(at.field.values.length, state.field.values.length);
  assert.notEqual(at.field.values, state.field.values);
  assert.deepEqual(Array.from(state.field.values), was);
  assert.throws(() => stateAtExploration(state, 1.5), /0 to 1/);
  assert.throws(() => stateAtExploration(state, NaN), /0 to 1/);
});

test('all three views draw exactly gray frames at 0 and coloured ones at 1', () => {
  const { state } = bootFromDisk();
  const dark = drawBoth(state, 0);
  assert.equal(frameChroma(dark.topdown), 0, 'top-down at 0');
  assert.equal(frameChroma(dark.chase), 0, 'chase at 0');
  assert.equal(frameChroma(dark.firstperson), 0, 'first person at 0');
  const lit = drawBoth(state, 1);
  assert.ok(frameChroma(lit.topdown) > 40, 'top-down at 1');
  assert.ok(frameChroma(lit.chase) > 40, 'chase at 1');
  assert.ok(frameChroma(lit.firstperson) > 40, 'first person at 1');
  // The ramp is a ramp: a middle value differs from both ends in both views.
  const mid = drawBoth(state, 0.5);
  for (const view of ['topdown', 'chase', 'firstperson'] as const) {
    assert.notDeepEqual(mid[view].data, dark[view].data);
    assert.notDeepEqual(mid[view].data, lit[view].data);
  }
  // Drawing never touched the game's own field.
  assert.ok(state.field.values.every((v) => v <= 1));
});

test('a tuning from the project reaches the scrubber frames', () => {
  const store = open();
  setTuningNumbers(store, { 'stages.sketch': 0.2, 'texels.to': 0.3, 'mist.to': 0.3 });
  const { bootProject } = awaitedBoot;
  const a = drawBoth(bootProject(store.value, { maps: store.maps }).state, 0.3);
  const b = drawBoth(bootFromDisk().state, 0.3);
  assert.notDeepEqual(a.topdown.data, b.topdown.data);
  assert.notDeepEqual(a.chase.data, b.chase.data, 'and the chase frame');
});
import * as awaitedBoot from '../src/runtime/boot.ts';

test('focus paths name the tuning, a generated region or a map file region', () => {
  assert.deepEqual(parseFocus('reveal'), { target: 'reveal', rest: '' });
  assert.deepEqual(parseFocus('reveal.stages.sketch'), { target: 'reveal', rest: 'stages.sketch' });
  assert.deepEqual(parseFocus('world.regions[1].hue'), { target: 'region', ref: { kind: 'world', index: 1 }, rest: 'hue' });
  assert.deepEqual(parseFocus('world.regions[0]'), { target: 'region', ref: { kind: 'world', index: 0 }, rest: '' });
  assert.deepEqual(parseFocus('maps/meadow.json#regions[0].hue'), { target: 'region', ref: { kind: 'map', map: 'meadow', index: 0 }, rest: 'hue' });
  assert.deepEqual(parseFocus('maps/meadow.json#regions[2].order.mode'), { target: 'region', ref: { kind: 'map', map: 'meadow', index: 2 }, rest: 'order.mode' });
  assert.equal(parseFocus('moves[1].hue'), null);
  assert.equal(parseFocus('revealed'), null);
  assert.equal(parseFocus(undefined), null);
});

function setup(focus?: string) {
  const dom = installFakeDom();
  const store = open();
  const kept = new Map<string, unknown>();
  const failures: unknown[] = [];
  const focused: string[] = [];
  const host = document.createElement('div') as unknown as FakeElement;
  // The stand-in page has no focus; note which control was focused.
  (Object.getPrototypeOf(host) as any).focus = function (this: FakeElement) { focused.push(this.attributes.get('data-path') ?? ''); };
  const unmount = revealWorkshop.mount(host as unknown as HTMLElement, {
    store, settings: undefined as never, fail: (e) => void failures.push(e),
    keep: <T,>(k: string, c: () => T): T => { if (!kept.has(k)) kept.set(k, c()); return kept.get(k) as T; },
    ...(focus === undefined ? {} : { focus }),
  });
  return { store, host, failures, focused, done: () => { unmount(); dom.restore(); } };
}
const byPath = (host: FakeElement, path: string): FakeElement => host.find((e) => e.attributes.get('data-path') === path)[0]!;

test('the page: a field edit goes through the stack, a refused tuning shows its invariant and keeps the old value', () => {
  const t = setup();
  try {
    const hue = byPath(t.host, 'maps/meadow.json#regions[0].hue');
    hue.value = '150';
    hue.dispatch('change');
    assert.equal((t.store.maps.meadow as any).regions[0].hue, 150);
    assert.equal(commandsFor(t.store).undoLabel, 'Set the hue of Fernreach to 150');
    const toTexels = byPath(t.host, 'reveal.texels.to');
    toTexels.value = '0.9';
    toTexels.dispatch('input');
    const note = t.host.find((e) => e.className === 'reveal-invariant')[0]!;
    assert.match(note.textContent, /Invariant "detail comes before colour"/);
    toTexels.dispatch('change');
    assert.equal((t.store.value as any).reveal, undefined);
    assert.match(t.host.find((e) => e.className === 'reveal-invariant')[0]!.textContent, /Not saved/);
    const mist = byPath(t.host, 'reveal.mist.to');
    mist.value = '0.5';
    mist.dispatch('change');
    assert.equal((t.store.value as any).reveal.mist.to, 0.5);
    t.host.byText('Reset to defaults').click();
    assert.equal((t.store.value as any).reveal, undefined);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('the page: the scrubber redraws without error, and a focus path selects its region', () => {
  const t = setup('maps/meadow.json#regions[2].hue');
  try {
    const slider = t.host.find((e) => e.tag === 'input' && (e as any).type === 'range' && e.attributes.get('aria-label') === 'Exploration for every tile')[0]!;
    for (const v of ['0', '1', '0.4']) {
      slider.value = v;
      slider.dispatch('input');
    }
    assert.equal(t.host.find((e) => e.tag === 'output')[0]!.textContent, '0.40');
    assert.ok(t.host.find((e) => e.tag === 'h2' && e.textContent === 'Emberlow').length === 1);
    assert.deepEqual(t.focused, ['maps/meadow.json#regions[2].hue']);
  } finally {
    t.done();
  }
});

test('renaming a region carries the tasks that name it, as one undo step', () => {
  const store = open();
  const tasks = (store.value as any).tasks as { region: string | null }[];
  const named = tasks.filter((t) => t.region === 'Fernreach').length;
  assert.ok(named > 0, 'the starter has a task in Fernreach');
  const before = snapshot(store);
  setRegionName(store, meadow, 'Fernhold');
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  assert.equal(((store.value as any).tasks as { region: string | null }[]).filter((t) => t.region === 'Fernhold').length, named);
  assert.equal(commandsFor(store).undoLabel, 'Rename region Fernreach to Fernhold');
  commandsFor(store).undo();
  assert.equal(snapshot(store), before);
  assert.equal(commandsFor(store).canUndo, false);
});

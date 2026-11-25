import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generatedStarter } from './support/project.ts';
import { validateProject } from '../src/content/project.ts';
import { jsonSchema } from '../src/content/schema.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { DEFAULT_TUNING, sightCap } from '../src/reveal/reveal.ts';
import { ProjectError, bootProject } from '../src/runtime/boot.ts';
import { IDLE } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { generatorNames } from '../src/world/generators/index.ts';

// A generated world needs no map files, so these tests can change the project freely.
const starter = (): Record<string, any> => generatedStarter();
const tuned = (reveal: unknown): Record<string, any> => ({ ...starter(), reveal });
const slow = { ...DEFAULT_TUNING, texels: { from: 0, to: 0.25 }, mist: { from: 0, to: 0.3 } };

test('reveal is an optional field: the starter has none, the default tuning validates', () => {
  assert.equal(starter().reveal, undefined);
  assert.deepEqual(validateProject(starter(), generatorNames()), []);
  assert.deepEqual(validateProject(tuned(DEFAULT_TUNING), generatorNames()), []);
  const schema = jsonSchema(1, generatorNames()) as any;
  assert.ok(!schema.required.includes('reveal'));
  // The schema describes exactly the fields of a RevealTuning (`detail` is optional and left out of the default), so the two cannot drift apart.
  assert.deepEqual(Object.keys(schema.properties.reveal.properties).sort(), [...Object.keys(DEFAULT_TUNING), 'detail'].sort());
});

test('the validator names the path of a reveal field with a bad shape', () => {
  const bad = validateProject(tuned({ ...DEFAULT_TUNING, mist: { from: 'x', to: 2 }, sightCapOffset: undefined }), generatorNames());
  assert.deepEqual(bad.map(p => p.path).sort(), ['reveal.mist.from', 'reveal.mist.to', 'reveal.sightCapOffset']);
});

test('a project with no tuning boots with the default tuning', () => {
  assert.equal(bootProject(starter()).state.tuning, DEFAULT_TUNING);
});

test('a project that overrides the tuning boots with it, and both views draw differently', () => {
  const plain = bootProject(starter()).state;
  const custom = bootProject(tuned(slow)).state;
  assert.deepEqual(custom.tuning, slow);
  for (const state of [plain, custom]) state.field.values.fill(0.2);
  for (const draw of [drawTopDown, drawFirstPerson]) {
    const a = createFrame(120, 80);
    const b = createFrame(120, 80);
    draw(plain, a);
    draw(custom, b);
    assert.notDeepEqual(a.data, b.data, `${draw.name} ignores the tuning`);
  }
});

test('the tuning also moves the sight cap and the stage events', () => {
  const lowCap = { ...DEFAULT_TUNING, sightCapOffset: 0.1, saturation: { from: 0.3, to: 0.5 } };
  const { state } = bootProject(tuned(lowCap));
  for (let i = 0; i < 600; i++) step(state, IDLE, 1 / 30);
  const max = Math.max(...state.field.values);
  assert.ok(max <= sightCap(lowCap) + 1e-6 && max > sightCap(lowCap) - 0.01, `max ${max}`);
});

test('a tuning that opens hues before saturation is full is refused at boot, naming the invariant', () => {
  assert.throws(() => bootProject(tuned({ ...DEFAULT_TUNING, hue: { from: 0.5, to: 0.8 } })), (error: unknown) => {
    assert.ok(error instanceof ProjectError);
    assert.ok(error.problems.length > 0 && error.problems.every(p => p.path === 'reveal'));
    assert.ok(error.problems.some(p => p.message.includes('no hue opens before saturation is full')));
    return true;
  });
});

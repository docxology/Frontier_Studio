import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { STEPS, type Step, latestVersion, migrate } from '../src/content/migrate.ts';
import { PROJECT_FORMAT, validateProject } from '../src/content/project.ts';
import { jsonSchema } from '../src/content/schema.ts';
import { bootProject, ProjectError } from '../src/runtime/boot.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { generatedStarter, readProject } from './support/project.ts';

const starter = (): Record<string, any> => readProject().stored;
/** The starter as it was stored in format 1: a generated world, no tilesets. */
const v1 = (): Record<string, any> => JSON.parse(readFileSync(new URL('./support/starter-v1.json', import.meta.url), 'utf8'));

// A test-only version 2: species gain a `tier`.
const toV2: Step = p => ({ ...p, species: (p.species as Record<string, unknown>[]).map(s => ({ ...s, tier: 1 })) });

test('the shipped chain ends at the current format', () => {
  assert.equal(latestVersion(STEPS), PROJECT_FORMAT);
  assert.deepEqual(validateProject(migrate(starter())), []);
});

test('a stored version-1 project opens as version 2 after a version-2 change, and the original is untouched', () => {
  const stored = v1();
  const before = structuredClone(stored);
  const out = migrate(stored, [toV2]) as Record<string, any>;
  assert.deepEqual(stored, before);
  assert.notEqual(out, stored);
  assert.equal(out.format, 2);
  assert.equal(out.species[0].tier, 1);
  assert.equal(stored.species[0].tier, undefined);
});

test('steps chain in order and a step may mutate its input without touching the original', () => {
  const stored = v1();
  const a: Step = p => { (p.world as Record<string, unknown>).seed = 7; return p; };
  const b: Step = p => ({ ...p, note: `seed ${(p.world as Record<string, any>).seed}` });
  const out = migrate(stored, [a, b]) as Record<string, any>;
  assert.equal(out.format, 3);
  assert.equal(out.note, 'seed 7');
  assert.notEqual(stored.world.seed, 7);
});

test('a project already at the newest version is copied unchanged', () => {
  const stored = starter();
  const out = migrate(stored);
  assert.deepEqual(out, stored);
  assert.notEqual(out, stored);
});

test('a newer format is refused with a clear message', () => {
  const stored = { ...starter(), format: 9 };
  assert.throws(() => migrate(stored), /format 9.*up to 2.*newer Frontier Studio/);
  assert.throws(() => bootProject(stored), (e: unknown) => e instanceof ProjectError && e.problems[0]?.path === 'format');
});

test('values that are not projects pass through for validateProject to describe', () => {
  assert.equal(migrate(null), null);
  assert.deepEqual(validateProject(migrate({ format: 'x' })).map(p => p.path).includes('format'), true);
});

test('the validator reports the same paths and messages as before', () => {
  const broken = generatedStarter();
  broken.world.generator = 'nope';
  broken.species[0].moves = ['ghost'];
  assert.deepEqual(validateProject(broken, ['sample', 'cave']), [
    { path: 'world.generator', message: 'expected one of: sample, cave' },
    { path: 'species[0].moves[0]', message: "no move has the id 'ghost'" },
  ]);
  assert.deepEqual(validateProject(5), [{ path: '', message: 'a project is a JSON object' }]);
});

test('the generated JSON Schema mirrors the rules and the tracked file is fresh', () => {
  const schema = jsonSchema(PROJECT_FORMAT, ['sample', 'cave']) as any;
  assert.equal(schema.properties.format.const, PROJECT_FORMAT);
  assert.deepEqual(schema.properties.world.oneOf[1].properties.generator.enum, ['sample', 'cave']);
  assert.equal(schema.properties.world.oneOf[1].properties.width.minimum, 16);
  assert.deepEqual(schema.properties.world.oneOf[0].required, ['maps', 'start']);
  assert.equal(schema.properties.tilesets.items.properties.kinds.items.properties.color.minItems, 3);
  assert.equal(schema.properties.species.items.properties.stats.properties.pace.maximum, 255);
  const tracked = readFileSync(new URL('../docs/project.schema.json', import.meta.url), 'utf8');
  assert.equal(tracked, JSON.stringify(jsonSchema(PROJECT_FORMAT, generatorNames()), null, 2) + '\n');
});

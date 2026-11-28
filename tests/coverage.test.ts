// `frontier coverage`: which features of the format a game uses. The feature list is derived from the definitions the
// validator uses, so these tests hold that it follows them, that each detector finds what it names in a game folder,
// and that the command prints a table for one game, a table for every game, and JSON.

import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CHALLENGER_SKILLS } from '../src/content/challenger.ts';
import { COLLISION } from '../src/content/map.ts';
import { STORY_DEFS as DEFINITIONS } from '../src/content/script.ts';
import { ORDER_MODES } from '../src/core/palette.ts';
import { DEED_KINDS, deedProblem } from '../src/world/deeds.ts';
import { ENTITY_KINDS } from '../src/world/entities.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { catalog, coverageOf } from '../tools/coverage.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { main } from '../tools/frontier.mjs';
import { gameIds } from '../tools/games.mjs';
import { projectDir, skeletonDir } from './support/project.ts';

/** The story definitions are plain JSON Schema; the test reads and (once) extends them. */
const STORY_DEFS = DEFINITIONS as unknown as Record<string, any>;

type Row = { id: string; group: string; label: string; count: number; where: string[] };
const ids = (): string[] => catalog().map((f: { id: string }) => f.id);
const row = (rows: Row[], id: string): Row => rows.find(r => r.id === id) ?? assert.fail(`no feature ${id}`);

/** Runs the command line and returns its exit code and what it printed to stdout. */
async function run(...argv: string[]): Promise<{ code: number; out: string }> {
  const lines: string[] = [];
  const code = await main(argv, (line: string) => void lines.push(line));
  return { code, out: lines.join('\n') };
}

test('the list follows the definitions: every step, trigger, operator, item kind, skill and order mode is a feature', () => {
  const have = new Set(ids());
  for (const s of STORY_DEFS.step.oneOf) assert.ok(have.has(`step.${s.properties.do.const}`), `step ${s.properties.do.const}`);
  for (const t of STORY_DEFS.trigger.oneOf) assert.ok(have.has(`trigger.${t.properties.kind.const}`), `trigger ${t.properties.kind.const}`);
  const ops = STORY_DEFS.condition.oneOf.find((c: { properties: { op?: unknown } }) => c.properties.op).properties.op.enum as string[];
  for (const op of ops) assert.ok(have.has(`condition.op-${op}`), `operator ${op}`);
  for (const kind of ['tonic', 'whetstone', 'key', 'lens-filter']) assert.ok(have.has(`item.${kind}`), kind);
  for (const skill of CHALLENGER_SKILLS) assert.ok(have.has(`challenger.${skill}`), skill);
  for (const mode of ORDER_MODES) assert.ok(have.has(`region.order-${mode}`), mode);
  for (const mode of ['blocked', 'open']) assert.ok(mode in COLLISION && have.has(`collision.${mode}`), mode);
  for (const kind of DEED_KINDS) assert.ok(have.has(`deed.${kind}`), `deed ${kind}`);
  for (const kind of ENTITY_KINDS) assert.ok(have.has(`entity.${kind}`), `entity ${kind}`);
  for (const category of ['strike', 'surge', 'support']) assert.ok(have.has(`move.${category}`), category);
  for (const kind of ['raise', 'lower', 'mend', 'recoil']) assert.ok(have.has(`move.effect-${kind}`), kind);
  for (const stage of ['sketch', 'mono', 'spectrum', 'metallic']) assert.ok(have.has(`species.attunement-${stage}`), stage);
  for (const detail of ['blend', 'dither']) assert.ok(have.has(`reveal.detail-${detail}`), detail);
  assert.equal(new Set(ids()).size, ids().length, 'every id is unique');
  assert.ok(ids().every((id: string) => /^[a-z]+\.[a-z0-9<>=!-]+$/i.test(id)), 'every id is group.name');
});

test('the deed and entity kinds are the runtime constants of the code that defines them, which the simulation also accepts', () => {
  assert.deepEqual([...DEED_KINDS], ['beacon', 'capture', 'task']);
  assert.deepEqual([...ENTITY_KINDS], ['sign', 'person', 'item', 'creature', 'door']);
  const deed = { x: 0, y: 0, region: 0, radius: 1, amount: 1, rises: false, fill: false };
  for (const kind of DEED_KINDS) assert.equal(deedProblem({ kind, ...deed }, 1), null, kind);
  assert.match(deedProblem({ kind: 'sing', ...deed }, 1)!, /not a known deed/);
  const features = ids();
  assert.deepEqual(features.filter((id: string) => id.startsWith('deed.') && id !== 'deed.custom'), DEED_KINDS.map(k => `deed.${k}`));
  for (const kind of ENTITY_KINDS) assert.ok(features.includes(`entity.${kind}`), kind);
});

test('a step type added to the definitions becomes a feature without any change to the tool', () => {
  const steps = STORY_DEFS.step.oneOf as { properties: { do: { const: string } } }[];
  steps.push({ properties: { do: { const: 'sing' } } });
  try {
    assert.ok(ids().includes('step.sing'));
  } finally {
    steps.pop();
  }
  assert.equal(ids().includes('step.sing'), false);
});

test('a skeleton uses little and a finished game much more, and each detector names where it found the feature', () => {
  const blank = coverageOf(skeletonDir('blank')) as Row[];
  const used = blank.filter(r => r.count > 0).map(r => r.id);
  for (const id of ['world.authored', 'tile.wall', 'tile.beacon', 'deed.beacon', 'move.strike', 'species.achromatic', 'layer.ground']) assert.ok(used.includes(id), id);
  assert.equal(row(blank, 'step.say').count, 0);
  assert.equal(row(blank, 'language.third').count, 0);
  assert.ok(row(blank, 'world.authored').where[0]!.startsWith('project.json'));
  const first = coverageOf(projectDir()) as Row[];
  assert.ok(first.filter(r => r.count > 0).length > used.length * 4, 'a finished game uses several times what a skeleton does');
  assert.ok(row(first, 'step.say').count > 10);
  assert.ok(row(first, 'challenger.keen').where[0]!.startsWith('maps/'));
  assert.ok(row(first, 'region.order-bands').count >= 1);
  assert.ok(row(first, 'heights.low-wall').count >= 1);
  assert.deepEqual(first.map(r => r.id), ids(), 'the report is the catalog, in order');
});

test('each detector finds its feature in a game written to use it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'frontier-coverage-'));
  try {
    cpSync(skeletonDir('blank'), dir, { recursive: true });
    const file = join(dir, 'project.json');
    const project = JSON.parse(readFileSync(file, 'utf8'));
    const all = (kind: string) => ({ do: kind });
    project.flags = [{ id: 'a', kind: 'flag' }, { id: 'n', kind: 'counter', initial: 2 }];
    project.events = [
      { id: 'one', trigger: { kind: 'start' }, when: { any: [{ flag: 'a' }, { not: { flag: 'n', op: '>=', value: 3 } }] }, steps: [{ do: 'say', pages: ['x', 'y'], speaker: 'S', when: { flag: 'task:t' } }, all('rest'), { do: 'deed', kind: 'bloom', place: { x: 1, y: 1 }, radius: 2, amount: 0.5 }] },
      { id: 'two', map: 'other', trigger: { kind: 'flag', flag: 'beacon:1,1' }, when: { flag: 'beacon:1,1' }, steps: [{ do: 'give', item: 'i', count: 2 }] },
    ];
    project.tasks = [{ id: 't', name: 'T', region: null, when: { flag: 'item:i', op: '<', value: 1 }, done: [all('end')] }];
    writeFileSync(file, JSON.stringify(project));
    const rows = coverageOf(dir) as Row[];
    for (const id of ['step.say', 'step.say-pages', 'step.speaker', 'step.when', 'step.rest', 'step.end', 'step.give', 'step.give-count', 'deed.custom', 'trigger.start', 'trigger.flag', 'trigger.event-map', 'trigger.event-when',
      'condition.any', 'condition.not', 'condition.flag', 'condition.op->=', 'condition.op-<', 'condition.task', 'condition.beacon', 'condition.item', 'flag.flag', 'flag.counter', 'flag.initial', 'task.task', 'task.done', 'task.unplaced']) {
      assert.ok(row(rows, id).count > 0, `${id} is found`);
    }
    for (const id of ['step.warp', 'trigger.enter', 'condition.all', 'deed.task', 'step.battle']) assert.equal(row(rows, id).count, 0, `${id} is not`);
    assert.equal(row(rows, 'step.say').where[0], 'project.json#events[0].steps[0]');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a folder that is not a game is a problem naming it, and a plain error is never a stack', async () => {
  assert.throws(() => coverageOf(join(tmpdir(), 'no-such-game-folder')), /project\.json/);
  const none = await run('coverage', 'no-such-game');
  assert.equal(none.code, 1);
  const two = await run('coverage', 'a', 'b');
  assert.equal(two.code, 1);
});

test('the command prints one game as a list, every game as a table, and both as JSON', async () => {
  const id = gameIds()[0]!;
  const one = await run('coverage', id);
  assert.equal(one.code, 0);
  assert.match(one.out, new RegExp(`^${id}: \\d+ of ${ids().length} features used`, 'm'));
  assert.ok(one.out.split('\n').some(l => l.startsWith('used  ')), 'used features are listed');

  const oneJson = JSON.parse((await run('coverage', id, '--json')).out);
  assert.equal(oneJson.command, 'coverage');
  assert.equal(oneJson.game, id);
  assert.equal(oneJson.total, ids().length);
  assert.equal(oneJson.features.length, ids().length);
  assert.equal(oneJson.used + oneJson.unused.length, oneJson.total);
  assert.ok(oneJson.features.every((f: Row) => typeof f.count === 'number' && Array.isArray(f.where)));

  const table = await run('coverage');
  assert.equal(table.code, 0);
  const lines = table.out.split('\n');
  assert.equal(lines.length, ids().length + 2, 'a header, a row for every feature and a total');
  for (const g of gameIds()) assert.ok(lines[0]!.includes(g), `${g} is a column`);
  assert.match(lines.at(-1)!, /^used \(of \d+\)/);

  const tableJson = JSON.parse((await run('coverage', '--json')).out);
  assert.deepEqual(tableJson.games, gameIds());
  assert.equal(tableJson.features.length, ids().length);
  for (const g of gameIds()) {
    assert.equal(Object.keys(tableJson.table[g]).length, ids().length);
    assert.equal(tableJson.used[g], Object.values(tableJson.table[g] as Record<string, number>).filter(n => n > 0).length);
  }
});

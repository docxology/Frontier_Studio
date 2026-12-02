// The engine as one file other programs import (tools/engine-bundle.mjs) and the reference written from it (tools/api-docs.mjs):
// a program outside the repository boots a game from the bundle alone, two builds are the same bytes, the types
// compile for a strict consumer, every export is stable or experimental, and docs/API.md matches the source.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import * as engine from '../src/engine/index.ts';
import { IDLE, REPLAY_DT, bootProject, digest, step } from '../src/engine/index.ts';
import { readProject } from './support/project.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { API_PATH, apiMarkdown, apiProblems, describeExports } from '../tools/api-docs.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { BUNDLE_DTS, BUNDLE_JS, buildEngine, checkEngine, engineSurface, stability } from '../tools/engine-bundle.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { ROOT } from '../tools/lib.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { buildSite } from '../tools/site.mjs';

const temp = (): string => mkdtempSync(join(tmpdir(), 'frontier-engine-test-'));

type EngineBundle = { js: string; dts: string };

// The read-only consumers share the first real determinism build. The second
// build, the CLI, and the site still build independently at their own paths.
const bundleDir = temp();
const bundleOut = join(bundleDir, 'one');
let firstBuild: EngineBundle | undefined;
const engineFixture = (): EngineBundle => firstBuild ??= buildEngine(bundleOut) as EngineBundle;
after(() => rmSync(bundleDir, { recursive: true, force: true }));

/** Steps a game 120 times east and then north, and prints the state's digest, from whatever engine the script imports. */
const SCRIPT = (from: string): string => `
import { readFileSync, readdirSync } from 'node:fs';
import { IDLE, REPLAY_DT, bootProject, createFrame, digest, drawChase, drawFirstPerson, drawTopDown, step } from ${JSON.stringify(from)};
const dir = process.argv[2];
const stored = JSON.parse(readFileSync(dir + '/project.json', 'utf8'));
const maps = {};
for (const file of readdirSync(dir + '/maps')) maps[file.replace(/\\.json$/, '')] = JSON.parse(readFileSync(dir + '/maps/' + file, 'utf8'));
const { state } = bootProject(stored, { maps });
for (let i = 0; i < 120; i++) step(state, { ...IDLE, axisX: i < 60 ? 1 : 0, axisY: i < 60 ? 0 : 1 }, REPLAY_DT);
const final = digest(state);
state.field.values.fill(1);
const lit = [];
for (const [view, draw, w, h] of [['topdown', drawTopDown, 240, 160], ['chase', drawChase, 160, 100], ['firstperson', drawFirstPerson, 160, 100]]) {
  state.view = view;
  const frame = createFrame(w, h);
  draw(state, frame);
  lit.push(frame.data.some(b => b !== 0));
}
console.log(JSON.stringify({ digest: final, lit }));
`;

test('negative control: a script outside the repository boots a game folder, steps it and draws all three views from the one file', () => {
  const dir = temp();
  try {
    const built = engineFixture();
    assert.equal(built.js, join(bundleOut, BUNDLE_JS));
    assert.equal(built.dts, join(bundleOut, BUNDLE_DTS));
    // A world of its own: the bundle, the game's files and a script, and nothing else. No path of the repository is in reach.
    const world = join(dir, 'elsewhere');
    mkdirSync(world);
    cpSync(built.js, join(world, BUNDLE_JS));
    cpSync(join(ROOT, 'games', 'starter'), join(world, 'game'), { recursive: true, filter: src => !/[\\/]build$/.test(src) });
    writeFileSync(join(world, 'use.mjs'), SCRIPT(`./${BUNDLE_JS}`));
    const run = spawnSync(process.execPath, ['use.mjs', 'game'], { cwd: world, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    const out = JSON.parse(run.stdout);
    assert.deepEqual(out.lit, [true, true, true]);

    // The same script against the source gives the same digest: the bundle is the engine, not a copy that drifted.
    writeFileSync(join(world, 'source.mjs'), SCRIPT(new URL('../src/engine/index.ts', import.meta.url).href));
    const source = spawnSync(process.execPath, ['source.mjs', 'game'], { cwd: world, encoding: 'utf8' });
    assert.equal(source.status, 0, source.stderr);
    assert.deepEqual(JSON.parse(source.stdout), out);
    const { stored, maps } = readProject('starter');
    const { state } = bootProject(stored, { maps });
    for (let i = 0; i < 120; i++) step(state, { ...IDLE, axisX: i < 60 ? 1 : 0, axisY: i < 60 ? 0 : 1 }, REPLAY_DT);
    assert.equal(out.digest, digest(state));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('two builds are byte for byte the same, wherever they are written', () => {
  const dir = temp();
  try {
    const a = engineFixture();
    const b = buildEngine(join(dir, 'two', 'deeper')) as EngineBundle;
    assert.ok(readFileSync(a.js).equals(readFileSync(b.js)));
    assert.ok(readFileSync(a.dts).equals(readFileSync(b.dts)));
    assert.deepEqual(readdirSync(bundleOut).sort(), [BUNDLE_DTS, BUNDLE_JS]);
    const text = readFileSync(a.js, 'utf8');
    assert.ok(!/\bimport\s*\(|from\s+['"]\./.test(text.replace(/\/\/[^\n]*/g, '')), 'one file: no import of another');
    assert.ok(!text.includes(ROOT), 'no absolute path of this machine');
    assert.ok(!/\d{4}-\d{2}-\d{2}T/.test(text), 'no time stamp');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the bundle exports exactly the values of src/engine/index.ts', async () => {
  const bundle = await import(engineFixture().js);
  assert.deepEqual(Object.keys(bundle).sort(), Object.keys(engine).sort());
  for (const name of Object.keys(engine)) assert.equal(typeof bundle[name], typeof (engine as Record<string, unknown>)[name], name);
});

test('the declaration file compiles for a strict consumer, and a wrong use of it does not', () => {
  const dir = temp();
  try {
    const built = engineFixture();
    cpSync(built.js, join(dir, BUNDLE_JS));
    cpSync(built.dts, join(dir, BUNDLE_DTS));
    writeFileSync(join(dir, 'good.ts'), [
      `import { IDLE, REPLAY_DT, bootProject, createFrame, drawTopDown, step, type GameState, type Intent, type Project, type ProjectFiles } from './${BUNDLE_JS}';`,
      'declare const stored: unknown;',
      'declare const files: ProjectFiles;',
      'const { state, project }: { state: GameState; project: Project } = bootProject(stored, files);',
      'const intent: Intent = { ...IDLE, axisX: 1 };',
      'step(state, intent, REPLAY_DT);',
      'const frame = createFrame(240, 160);',
      'drawTopDown(state, frame);',
      'export const id: string = project.id;',
      '',
    ].join('\n'));
    writeFileSync(join(dir, 'bad.ts'), [`import { step } from './${BUNDLE_JS}';`, "step('not a state', 1, 1);", ''].join('\n'));
    const tsc = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
    const flags = ['--noEmit', '--strict', '--target', 'es2023', '--module', 'esnext', '--moduleResolution', 'bundler', '--lib', 'es2023,dom', '--skipLibCheck', 'false', '--allowJs', 'false'];
    const good = spawnSync(process.execPath, [tsc, ...flags, join(dir, 'good.ts')], { cwd: dir, encoding: 'utf8' });
    assert.equal(good.status, 0, good.stdout + good.stderr);
    const bad = spawnSync(process.execPath, [tsc, ...flags, join(dir, 'bad.ts')], { cwd: dir, encoding: 'utf8' });
    assert.notEqual(bad.status, 0, 'the types refuse a state that is not one');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every export of the engine is stable or experimental in docs/COMPOSING.md, once, and none that is listed has gone', async () => {
  assert.deepEqual(await checkEngine(), []);
  const surface = engineSurface() as { values: string[]; types: string[] };
  const marks = stability() as { stable: string[]; experimental: string[] };
  assert.equal(surface.values.length + surface.types.length, marks.stable.length + marks.experimental.length);
  assert.ok(marks.stable.includes('bootProject') && marks.stable.includes('step') && marks.experimental.includes('generateWorld'));
});

test('negative control: the gate fails when a stable export disappears, and when an export is not marked', async () => {
  const dir = temp();
  try {
    for (const rel of ['src', 'docs/COMPOSING.md', 'games']) cpSync(join(ROOT, rel), join(dir, rel), { recursive: true });
    // `step` stays in the document as stable but leaves the engine.
    const index = join(dir, 'src', 'engine', 'index.ts');
    writeFileSync(index, readFileSync(index, 'utf8').replace("export { step } from '../sim/step.ts';\n", ''));
    const problems: string[] = await checkEngine(dir);
    assert.ok(problems.some(p => /stable export step, which src\/engine\/index\.ts no longer exports/.test(p)), problems.join('\n'));
    // A new export nobody marked.
    writeFileSync(index, readFileSync(join(ROOT, 'src', 'engine', 'index.ts'), 'utf8') + "export { hash } from '../core/rng.ts';\n");
    const unmarked: string[] = await checkEngine(dir);
    assert.ok(unmarked.some(p => /^hash is exported by src\/engine\/index\.ts but docs\/COMPOSING\.md does not say/.test(p)), unmarked.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the bundle refuses what it cannot join: an import cycle, a default export, a dynamic import', () => {
  const dir = temp();
  const base = (): void => {
    mkdirSync(join(dir, 'src', 'engine'), { recursive: true });
    mkdirSync(join(dir, 'src', 'core'), { recursive: true });
    writeFileSync(join(dir, 'src', 'engine', 'index.ts'), "export { a } from '../core/a.ts';\n");
  };
  try {
    base();
    writeFileSync(join(dir, 'src', 'core', 'a.ts'), "import { b } from './b.ts';\nexport const a = b;\n");
    writeFileSync(join(dir, 'src', 'core', 'b.ts'), "import { a } from './a.ts';\nexport const b = () => a;\n");
    assert.throws(() => buildEngine(join(dir, 'out'), dir), /in a cycle: .*core\/a\.ts -> .*core\/b\.ts -> .*core\/a\.ts/);
    writeFileSync(join(dir, 'src', 'core', 'a.ts'), 'export default 1;\n');
    assert.throws(() => buildEngine(join(dir, 'out'), dir), /core\/a\.ts: has a default export/);
    writeFileSync(join(dir, 'src', 'core', 'a.ts'), 'export const a = () => import(name);\n');
    assert.throws(() => buildEngine(join(dir, 'out'), dir), /core\/a\.ts has a dynamic import/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('docs/API.md lists every export, with its signature and its stability, and is what the source says', () => {
  assert.deepEqual(apiProblems(), []);
  const text = readFileSync(join(ROOT, API_PATH), 'utf8');
  const listed = (describeExports() as { name: string; stability: string; signature: string }[]);
  const surface = engineSurface() as { values: string[]; types: string[] };
  assert.deepEqual(listed.map(e => e.name).sort(), [...surface.values, ...surface.types].sort());
  for (const e of listed) {
    assert.ok(text.includes(`## ${e.name}\n`), `${e.name} has a section`);
    assert.ok(text.includes(e.signature), `${e.name} has its signature`);
    assert.ok(e.stability === 'stable' || e.stability === 'experimental', `${e.name} is ${e.stability}`);
  }
  assert.match(text, /function step\(state: GameState, intent: Intent, dt: number\)/);
  assert.match(text, /class ProjectError extends Error/);
});

test('negative control: a stale docs/API.md is reported, naming how to write it again', () => {
  const dir = temp();
  try {
    for (const rel of ['src', 'docs']) cpSync(join(ROOT, rel), join(dir, rel), { recursive: true });
    assert.deepEqual(apiProblems(dir), []);
    writeFileSync(join(dir, API_PATH), (apiMarkdown(dir) as string).replace('function step(', 'function stepp('));
    const stale: string[] = apiProblems(dir);
    assert.equal(stale.length, 1);
    assert.match(stale[0]!, /docs\/API\.md is out of date with src\/engine\/index\.ts; write it again with node tools\/api-docs\.mjs/);
    rmSync(join(dir, API_PATH));
    assert.match((apiProblems(dir) as string[])[0]!, /docs\/API\.md is missing/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the command line writes the bundle: frontier engine <outDir>', () => {
  const dir = temp();
  try {
    const run = spawnSync(process.execPath, [join(ROOT, 'tools', 'frontier.mjs'), 'engine', join(dir, 'out'), '--json'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    const body = JSON.parse(run.stdout);
    assert.equal(body.ok, true);
    assert.deepEqual(readdirSync(join(dir, 'out')).sort(), [BUNDLE_DTS, BUNDLE_JS]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the public site carries the bundle beside the studio, the same bytes as a build of its own, and only with the studio', () => {
  const dir = temp();
  try {
    const one = { games: ['starter'], repo: null, manuscripts: false };
    buildSite(join(dir, 'site'), one);
    const built = engineFixture();
    for (const [file, own] of [[BUNDLE_JS, built.js], [BUNDLE_DTS, built.dts]] as const) {
      assert.ok(readFileSync(join(dir, 'site', 'engine', file)).equals(readFileSync(own)), `engine/${file} on the site is the bundle`);
    }
    assert.ok(existsSync(join(dir, 'site', 'studio', 'index.html')), 'beside the studio');
    buildSite(join(dir, 'bare'), { ...one, studio: false });
    assert.ok(!existsSync(join(dir, 'bare', 'engine')), 'a site without the studio has no engine folder');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

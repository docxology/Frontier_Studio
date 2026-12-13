// The gate. Prints one line per check: 'ok', 'FAIL' or 'skip', in a fixed order, then the time each check took and the
// total. Exits non-zero on any FAIL. A skip is never a pass: tools/ci.mjs refuses one.
//
//   node tools/check.mjs                 every check
//   node tools/check.mjs --list          the id of each check, one per line
//   node tools/check.mjs --only <id>...  only those checks (same output, for working on one)
//
// The checks that do not depend on each other run at the same time: each slow one in a worker process of its own
// (`--worker <id>`, which prints one JSON result), the quick ones in this process while the workers run. The order of
// the lines does not depend on which finishes first. docs/TESTING.md holds the total time as a budget.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from 'node:test';
import { tap } from 'node:test/reporters';
import { checkBoundaries } from './boundaries.mjs';
import { build } from './build.mjs';
import { checkExport } from './export.mjs';
import { checkProvenance } from './provenance.mjs';
import { checkSchema } from './schema.mjs';
import { checkFolder, templateNames } from './new-game.mjs';
import { GAMES, INDEX_PATH, defaultGame, gameIds, gamesIndex } from './games.mjs';
import { checkBacklog, parseBacklog } from './issues.mjs';
import { checkDocLinks } from './doc-links.mjs';
import { apiProblems } from './api-docs.mjs';
import { checkEngine } from './engine-bundle.mjs';
import { manuscriptProblems, names as manuscriptNames } from './manuscripts/facts.mjs';
import { ROOT, checkTestIndex, checkToolchain, gateBudgetSeconds, isMain, requireNode, walk } from './lib.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

/** Every game folder and every skeleton, as { label, dir }: the folders the checks that loop over projects cover. */
const projectFolders = () => [...gameIds().map(id => ({ label: `${GAMES}/${id}`, dir: join(ROOT, GAMES, id) })), ...templateNames().map(n => ({ label: `templates/${n}`, dir: join(ROOT, 'templates', n) }))];

const MARKER = '@@frontier-check@@';

/**
 * Each check: its `id` (for --only and the time table), its `name` (the line it prints), whether it is `slow` enough to
 * deserve a process of its own, and `run`, which returns the problems as sentences, or `{ name, problems }` when the
 * name carries a count, or `{ skip }` with a sentence when it cannot run. `run` may be async.
 */
const CHECKS = [
  { id: 'toolchain', name: 'toolchain: .node-version, package.json engines and package-lock.json agree', run: () => checkToolchain() },
  { id: 'test-index', name: 'test index: tests/README.md lists exactly the top-level test files', run: () => checkTestIndex() },
  { id: 'layers', name: 'layers: imports follow tools/boundaries.mjs and headless layers stay headless', run: () => checkBoundaries() },
  { id: 'assets', name: 'assets: every file under assets/ has a provenance record', run: () => checkProvenance(join(ROOT, 'assets'), { label: 'assets' }) },
  { id: 'game-art', name: 'game art: every file under art/ of every game and skeleton has a provenance record', run: () => projectFolders().flatMap(({ label, dir }) => (existsSync(join(dir, 'art')) ? checkProvenance(join(dir, 'art'), { label: `${label}/art` }) : [])) },
  { id: 'backlog', name: 'backlog: docs/BACKLOG.md parses and its references resolve', run: () => checkBacklog(parseBacklog()) },
  { id: 'schema', name: 'schema: docs/project.schema.json matches src/content/schema.ts', run: () => checkSchema() },
  { id: 'strings', name: 'strings: every game and skeleton that lists languages has a table for each, and no table holds a key that matches nothing', run: () => projectFolders().filter(({ dir }) => existsSync(join(dir, 'strings'))).flatMap(({ label, dir }) => checkFolder(dir).map(p => `${label}: ${p}`)) },
  { id: 'manuscripts', name: 'manuscripts: the architecture and handbook manuscripts state numbers only as tokens, cite every entry they list, and place only figures that are drawn', run: () => manuscriptNames().flatMap(name => manuscriptProblems(name)) },
  { id: 'docs', name: 'docs: every relative link in the Markdown documents points at a file that exists', run: () => checkDocLinks() },
  { id: 'api', name: 'api: docs/API.md is what src/engine/index.ts says, and every export is stable or experimental in docs/COMPOSING.md', slow: true, run: async () => [...apiProblems(), ...(await checkEngine())] },
  { id: 'templates', name: 'templates: every skeleton under templates/ is a valid project', run: () => templateNames().flatMap(n => checkFolder(join(ROOT, 'templates', n)).map(p => `templates/${n}: ${p}`)) },
  { id: 'games', name: 'games: studio.json names a game that exists, every game has a README.md, and `frontier test` passes on each', slow: true, run: gamesCheck },
  { id: 'tests', name: 'tests', slow: true, run: testsCheck },
  { id: 'build', name: 'build: the static build writes the page, its modules, every game and the index of games', slow: true, run: buildCheck },
  { id: 'export', name: 'export: every game and skeleton exports without studio or app code, with every import resolved, identically twice', slow: true, run: () => projectFolders().flatMap(({ label, dir }) => checkExport(dir).map(p => `${label}: ${p}`)) },
  { id: 'types', name: 'types: tsc --noEmit', slow: true, run: typesCheck },
];

/** `frontier test` on every game, all at once: one child process each. */
async function gamesCheck() {
  const ids = gameIds();
  const problems = [];
  if (!ids.includes(defaultGame())) problems.push(`studio.json names the default game '${defaultGame()}', which is not a folder under ${GAMES}/ (${ids.join(', ') || 'none'})`);
  for (const id of ids) if (!existsSync(join(ROOT, GAMES, id, 'README.md'))) problems.push(`${GAMES}/${id}/README.md is missing`);
  const runs = await Promise.all(ids.map(id => capture(process.execPath, [join(ROOT, 'tools', 'frontier.mjs'), 'test', id, '--json'])));
  ids.forEach((id, i) => {
    const t = runs[i];
    let body;
    try {
      body = JSON.parse(t.stdout);
    } catch {
      problems.push(`${id}: frontier test printed no JSON (exit ${t.status}): ${t.stderr.trim()}`);
      return;
    }
    for (const c of body.checks ?? []) for (const p of c.problems) problems.push(`${id}: ${c.name}: ${p}`);
    if (body.ok !== true && !(body.checks ?? []).some(c => !c.ok)) problems.push(`${id}: frontier test failed: ${(body.problems ?? []).map(p => p.message).join('; ')}`);
  });
  return problems;
}

/** Test files that sit on the critical path of the gate, started first so shorter files pack beside them. */
export const SLOW_TEST_FILES = [
  'manuscripts.test.ts',
  'cli.test.ts',
  'player-screens.test.ts',
  'engine.test.ts',
  'player-hints.test.ts',
  'player-page.test.ts',
  'parity.test.ts',
  'site.test.ts',
  'player-access.test.ts',
  'chase.test.ts',
  'single-writer.test.ts',
];

/** Every top-level test file under `tests/`, slowest first and the rest sorted by name. */
export function orderedTestFiles(root = ROOT) {
  const all = readdirSync(join(root, 'tests')).filter(f => f.endsWith('.test.ts')).sort();
  const rank = new Map(SLOW_TEST_FILES.map((f, i) => [f, i]));
  return [...all].sort((a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity) || a.localeCompare(b)).map(f => `tests/${f}`);
}

/** Run the suite in priority order. The CLI sorts explicit paths before running them. */
export async function testsCheck(root = ROOT, concurrency = true) {
  const files = orderedTestFiles(root).map(file => join(root, file));
  const suite = run({ files, concurrency });
  let summary;
  suite.on('test:summary', result => {
    if (!result.file) summary = result;
  });
  let report = '';
  for await (const chunk of suite.compose(tap)) report += chunk;
  const { passed = 0, failed = 0 } = summary?.counts ?? {};
  const good = summary?.success && passed > 0;
  return { name: `tests: ${passed} passed, ${failed} failed`, problems: good ? [] : [report] };
}

function buildCheck() {
  const out = mkdtempSync(join(tmpdir(), 'frontier-build-'));
  try {
    const { modules } = build(out);
    const need = ['index.html', 'src/app/main.js', INDEX_PATH, ...gameIds().map(id => `${GAMES}/${id}/project.json`)].filter(f => !existsSync(join(out, f)));
    const index = existsSync(join(out, INDEX_PATH)) ? readFileSync(join(out, INDEX_PATH), 'utf8') : null;
    const staleIndex = index !== null && index !== JSON.stringify(gamesIndex(), null, 2) + '\n' ? [`${INDEX_PATH} differs from tools/games.mjs`] : [];
    const stale = walk(join(out, 'src')).filter(f => /from\s*['"][^'"]+\.ts['"]/.test(readFileSync(join(out, 'src', f), 'utf8')));
    return [...need.map(f => `missing ${f}`), ...staleIndex, ...stale.map(f => `${f} still imports a .ts file`), ...(modules > 0 ? [] : ['no modules were built'])];
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

function typesCheck() {
  const tsc = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  if (!existsSync(tsc)) return { name: 'types: the compiler is not installed (run npm ci)', skip: true };
  const t = spawnSync(process.execPath, [tsc, '--noEmit', '-p', ROOT], { cwd: ROOT, encoding: 'utf8' });
  return { name: 'types: tsc --noEmit', problems: t.status === 0 ? [] : [t.stdout + t.stderr] };
}

/** Runs a command to the end without blocking this process; resolves `{ status, stdout, stderr }`. */
function capture(command, args) {
  return new Promise(resolve => {
    const child = spawn(command, args, { cwd: ROOT });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', error => resolve({ status: null, stdout, stderr: stderr + String(error) }));
    child.on('close', status => resolve({ status, stdout, stderr }));
  });
}

/** One check's outcome as `{ status, name, detail, ms }`; a thrown error is a FAIL with its stack, never a pass. */
async function execute(check) {
  const started = performance.now();
  let status;
  let name = check.name;
  let detail = '';
  try {
    const result = await check.run();
    const outcome = Array.isArray(result) ? { problems: result } : result;
    name = outcome.name ?? name;
    if (outcome.skip) status = 'skip';
    else {
      status = outcome.problems.length ? 'FAIL' : 'ok';
      detail = outcome.problems.join('\n');
    }
  } catch (error) {
    status = 'FAIL';
    detail = String(error.stack || error);
  }
  return { status, name, detail, ms: Math.round(performance.now() - started) };
}

/** The same, in a worker process of its own. */
async function inWorker(check) {
  const started = performance.now();
  const t = await capture(process.execPath, [join(ROOT, 'tools', 'check.mjs'), '--worker', check.id]);
  const at = t.stdout.lastIndexOf(MARKER);
  if (at < 0) return { status: 'FAIL', name: check.name, detail: `the worker for '${check.id}' printed no result (exit ${t.status}): ${(t.stderr || t.stdout).trim()}`, ms: Math.round(performance.now() - started) };
  return JSON.parse(t.stdout.slice(at + MARKER.length));
}

const seconds = ms => `${(ms / 1000).toFixed(1)}s`;

async function main(argv) {
  if (argv.includes('--list')) {
    for (const c of CHECKS) console.log(c.id);
    return 0;
  }
  const at = argv.indexOf('--worker');
  if (at >= 0) {
    const check = CHECKS.find(c => c.id === argv[at + 1]);
    if (!check) {
      console.error(`there is no check '${argv[at + 1]}'`);
      return 2;
    }
    process.stdout.write(`\n${MARKER}${JSON.stringify(await execute(check))}`);
    return 0;
  }
  const only = argv.includes('--only') ? argv.slice(argv.indexOf('--only') + 1).filter(a => !a.startsWith('--')) : null;
  const unknown = (only ?? []).filter(id => !CHECKS.some(c => c.id === id));
  if (unknown.length) {
    console.error(`there is no check ${unknown.map(u => `'${u}'`).join(', ')}; the checks are ${CHECKS.map(c => c.id).join(', ')}`);
    return 2;
  }
  const chosen = only === null ? CHECKS : CHECKS.filter(c => only.includes(c.id));
  const started = performance.now();
  // The slow ones start first, each in its own process; the quick ones run here meanwhile.
  const results = new Map();
  const running = chosen.filter(c => c.slow).map(async c => { results.set(c.id, await inWorker(c)); });
  for (const c of chosen.filter(c => !c.slow)) results.set(c.id, await execute(c));
  await Promise.all(running);
  const total = performance.now() - started;

  let failed = false;
  for (const c of chosen) {
    const r = results.get(c.id);
    if (r.status === 'FAIL') failed = true;
    console.log(`${r.status} ${r.name}`);
    if (r.detail) console.log(r.detail.replace(/^/gm, '    '));
  }
  const width = Math.max(...chosen.map(c => c.id.length));
  console.log('');
  for (const c of chosen) console.log(`time ${seconds(results.get(c.id).ms).padStart(7)} ${c.id.padEnd(width)}`);
  const budget = gateBudgetSeconds();
  console.log(`total ${seconds(total)} for ${chosen.length} checks run side by side (the slow ones in processes of their own); the budget in docs/TESTING.md is ${budget}s${only === null && total > budget * 1000 ? ': OVER BUDGET on this machine' : ''}`);
  return failed ? 1 : 0;
}

// Not process.exit: a worker's result is written to a pipe, and exiting at once could cut it short.
if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));

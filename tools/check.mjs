// The gate. Prints one line per check: 'ok', 'FAIL' or 'skip'.
// Exits non-zero on any FAIL. A skip is never a pass: tools/ci.mjs refuses one.
//
//   node tools/check.mjs

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBoundaries } from './boundaries.mjs';
import { build } from './build.mjs';
import { checkExport } from './export.mjs';
import { checkProvenance } from './provenance.mjs';
import { checkSchema } from './schema.mjs';
import { checkFolder, templateNames } from './new-game.mjs';
import { GAMES, INDEX_PATH, defaultGame, gameIds, gamesIndex } from './games.mjs';
import { checkBacklog, parseBacklog } from './issues.mjs';
import { checkDocLinks } from './doc-links.mjs';
import { manuscriptProblems, names as manuscriptNames } from './manuscripts/facts.mjs';
import { ROOT, checkTestIndex, checkToolchain, requireNode, walk } from './lib.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

let failed = false;
const report = (status, name, detail = '') => {
  if (status === 'FAIL') failed = true;
  console.log(`${status} ${name}`);
  if (detail) console.log(detail.replace(/^/gm, '    '));
};
const run = (name, fn) => {
  try {
    const problems = fn();
    report(problems.length ? 'FAIL' : 'ok', name, problems.join('\n'));
  } catch (error) {
    report('FAIL', name, String(error.stack || error));
  }
};

run('toolchain: .node-version, package.json engines and package-lock.json agree', () => checkToolchain());
run('test index: tests/README.md lists exactly the top-level test files', () => checkTestIndex());

run('layers: imports follow tools/boundaries.mjs and headless layers stay headless', () => checkBoundaries());

run('assets: every file under assets/ has a provenance record', () => checkProvenance(join(ROOT, 'assets'), { label: 'assets' }));

/** Every game folder and every skeleton, as { label, dir }: the folders the checks that loop over projects cover. */
const projectFolders = () => [...gameIds().map(id => ({ label: `${GAMES}/${id}`, dir: join(ROOT, GAMES, id) })), ...templateNames().map(n => ({ label: `templates/${n}`, dir: join(ROOT, 'templates', n) }))];

run('game art: every file under art/ of every game and skeleton has a provenance record', () => projectFolders().flatMap(({ label, dir }) => (existsSync(join(dir, 'art')) ? checkProvenance(join(dir, 'art'), { label: `${label}/art` }) : [])));

run('backlog: docs/BACKLOG.md parses and its references resolve', () => checkBacklog(parseBacklog()));

run('schema: docs/project.schema.json matches src/content/schema.ts', () => checkSchema());

run('strings: every game and skeleton that lists languages has a table for each, and no table holds a key that matches nothing', () => projectFolders().filter(({ dir }) => existsSync(join(dir, 'strings'))).flatMap(({ label, dir }) => checkFolder(dir).map(p => `${label}: ${p}`)));
run('manuscripts: the architecture and handbook manuscripts state numbers only as tokens, cite every entry they list, and place only figures that are drawn', () => manuscriptNames().flatMap(name => manuscriptProblems(name)));
run('docs: every relative link in the Markdown documents points at a file that exists', () => checkDocLinks());

run('templates: every skeleton under templates/ is a valid project', () => templateNames().flatMap(n => checkFolder(join(ROOT, 'templates', n)).map(p => `templates/${n}: ${p}`)));

run('games: studio.json names a game that exists, every game has a README.md, and `frontier test` passes on each', () => {
  const ids = gameIds();
  const problems = [];
  if (!ids.includes(defaultGame())) problems.push(`studio.json names the default game '${defaultGame()}', which is not a folder under ${GAMES}/ (${ids.join(', ') || 'none'})`);
  for (const id of ids) {
    if (!existsSync(join(ROOT, GAMES, id, 'README.md'))) problems.push(`${GAMES}/${id}/README.md is missing`);
    const t = spawnSync(process.execPath, [join(ROOT, 'tools', 'frontier.mjs'), 'test', id, '--json'], { cwd: ROOT, encoding: 'utf8' });
    let body;
    try {
      body = JSON.parse(t.stdout);
    } catch {
      problems.push(`${id}: frontier test printed no JSON (exit ${t.status}): ${t.stderr.trim()}`);
      continue;
    }
    for (const c of body.checks ?? []) for (const p of c.problems) problems.push(`${id}: ${c.name}: ${p}`);
    if (body.ok !== true && !(body.checks ?? []).some(c => !c.ok)) problems.push(`${id}: frontier test failed: ${(body.problems ?? []).map(p => p.message).join('; ')}`);
  }
  return problems;
});

{
  const t = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/*.test.ts'], { cwd: ROOT, encoding: 'utf8' });
  const count = name => Number((t.stdout.match(new RegExp(`^# ${name} (\\d+)`, 'm')) || [])[1] ?? NaN);
  const pass = count('pass');
  const fail = count('fail');
  const good = t.status === 0 && pass > 0 && fail === 0;
  report(good ? 'ok' : 'FAIL', `tests: ${pass} passed, ${fail} failed`, good ? '' : t.stdout + t.stderr);
}

{
  const out = mkdtempSync(join(tmpdir(), 'frontier-build-'));
  run('build: the static build writes the page, its modules, every game and the index of games', () => {
    const { modules } = build(out);
    const need = ['index.html', 'src/app/main.js', INDEX_PATH, ...gameIds().map(id => `${GAMES}/${id}/project.json`)].filter(f => !existsSync(join(out, f)));
    const index = existsSync(join(out, INDEX_PATH)) ? readFileSync(join(out, INDEX_PATH), 'utf8') : null;
    const staleIndex = index !== null && index !== JSON.stringify(gamesIndex(), null, 2) + '\n' ? [`${INDEX_PATH} differs from tools/games.mjs`] : [];
    const stale = walk(join(out, 'src')).filter(f => /from\s*['"][^'"]+\.ts['"]/.test(readFileSync(join(out, 'src', f), 'utf8')));
    return [...need.map(f => `missing ${f}`), ...staleIndex, ...stale.map(f => `${f} still imports a .ts file`), ...(modules > 0 ? [] : ['no modules were built'])];
  });
  rmSync(out, { recursive: true, force: true });
}

run('export: every game and skeleton exports without studio or app code, with every import resolved, identically twice', () => projectFolders().flatMap(({ label, dir }) => checkExport(dir).map(p => `${label}: ${p}`)));

{
  const tsc = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  if (!existsSync(tsc)) report('skip', 'types: the compiler is not installed (run npm ci)');
  else {
    const t = spawnSync(process.execPath, [tsc, '--noEmit', '-p', ROOT], { cwd: ROOT, encoding: 'utf8' });
    report(t.status === 0 ? 'ok' : 'FAIL', 'types: tsc --noEmit', t.status === 0 ? '' : t.stdout + t.stderr);
  }
}

process.exit(failed ? 1 : 0);

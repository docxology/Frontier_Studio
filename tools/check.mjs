// The gate. Prints one line per check: 'ok', 'FAIL' or 'skip'.
// Exits non-zero on any FAIL. A skip is never a pass: tools/ci.mjs refuses one.
//
//   node tools/check.mjs

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBoundaries } from './boundaries.mjs';
import { build } from './build.mjs';
import { checkExport } from './export.mjs';
import { checkProvenance } from './provenance.mjs';
import { checkSchema } from './schema.mjs';
import { checkFolder, templateNames } from './new-project.mjs';
import { checkBacklog, parseBacklog } from './issues.mjs';
import { checkDocLinks } from './doc-links.mjs';
import { manuscriptProblems, names as manuscriptNames } from './manuscripts/facts.mjs';
import { ROOT, checkToolchain, requireNode, walk } from './lib.mjs';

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

run('layers: imports follow tools/boundaries.mjs and headless layers stay headless', () => checkBoundaries());

run('assets: every file under assets/ has a provenance record', () => checkProvenance(join(ROOT, 'assets'), { label: 'assets' }));

run('project art: every file under projects/*/art/ has a provenance record', () => {
  const problems = [];
  for (const project of readdirSync(join(ROOT, 'projects'), { withFileTypes: true }).filter(d => d.isDirectory())) {
    const dir = join(ROOT, 'projects', project.name, 'art');
    if (existsSync(dir)) problems.push(...checkProvenance(dir, { label: `projects/${project.name}/art` }));
  }
  return problems;
});

run('backlog: docs/BACKLOG.md parses and its references resolve', () => checkBacklog(parseBacklog()));

run('schema: docs/project.schema.json matches src/content/schema.ts', () => checkSchema());

run('strings: every project that lists languages has a table for each, and no table holds a key that matches nothing', () => readdirSync(join(ROOT, 'projects'), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(ROOT, 'projects', d.name, 'strings'))).flatMap(d => checkFolder(join(ROOT, 'projects', d.name)).map(p => `projects/${d.name}: ${p}`)));
run('manuscripts: the architecture and handbook manuscripts state numbers only as tokens, cite every entry they list, and place only figures that are drawn', () => manuscriptNames().flatMap(name => manuscriptProblems(name)));
run('docs: every relative link in the Markdown documents points at a file that exists', () => checkDocLinks());

run('templates: every folder under templates/ is a valid project', () => templateNames().filter(n => existsSync(join(ROOT, 'templates', n))).flatMap(n => checkFolder(join(ROOT, 'templates', n)).map(p => `templates/${n}: ${p}`)));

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
  run('build: the static build writes the page, its modules and the starter project', () => {
    const { modules } = build(out);
    const need = ['index.html', 'src/app/main.js', 'projects/starter/project.json'].filter(f => !existsSync(join(out, f)));
    const stale = walk(join(out, 'src')).filter(f => /from\s*['"][^'"]+\.ts['"]/.test(readFileSync(join(out, 'src', f), 'utf8')));
    return [...need.map(f => `missing ${f}`), ...stale.map(f => `${f} still imports a .ts file`), ...(modules > 0 ? [] : ['no modules were built'])];
  });
  rmSync(out, { recursive: true, force: true });
}

run('export: the starter exports without studio or app code, with every import resolved, identically twice', () => checkExport(join(ROOT, 'projects', 'starter')));

{
  const tsc = join(ROOT, 'node_modules', '.bin', 'tsc');
  if (!existsSync(tsc)) report('skip', 'types: the compiler is not installed (run npm ci)');
  else {
    const t = spawnSync(tsc, ['--noEmit', '-p', ROOT], { cwd: ROOT, encoding: 'utf8' });
    report(t.status === 0 ? 'ok' : 'FAIL', 'types: tsc --noEmit', t.status === 0 ? '' : t.stdout + t.stderr);
  }
}

process.exit(failed ? 1 : 0);

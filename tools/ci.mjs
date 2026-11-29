// Local CI: the whole gate, run on a clean copy of one commit.
//
// Nothing runs on GitHub. This exports the committed tree of a revision (HEAD
// by default) into a temporary folder, lends it this checkout's node_modules,
// runs tools/check.mjs there using its exact .node-version, and prints a verdict
// bound to that commit. A skipped check fails here. Run `npm ci` first so the
// compiler is present.
//
//   node tools/ci.mjs                          check HEAD
//   node tools/ci.mjs --rev <sha>              check another commit
//   node tools/ci.mjs --receipt-dir <folder>   also write <commit>.json there (outside the checkout)

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { arch, platform, tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { ROOT, floorRuntime, requireNode, requiredNode } from './lib.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

const args = process.argv.slice(2);
const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' }).trim();

const commit = git('rev-parse', '--verify', `${opt('--rev') || 'HEAD'}^{commit}`);
const tree = git('rev-parse', `${commit}^{tree}`);
const dirty = git('status', '--porcelain').length > 0;
const started = new Date().toISOString();

const work = mkdtempSync(join(tmpdir(), 'frontier-ci-'));
let run, runtime;
try {
  const archive = execFileSync('git', ['-C', ROOT, 'archive', '--format=tar', commit], { maxBuffer: 256 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-C', work], { input: archive });
  if (existsSync(join(ROOT, 'node_modules'))) symlinkSync(join(ROOT, 'node_modules'), join(work, 'node_modules'), 'dir');
  runtime = floorRuntime(requiredNode(work), { cwd: work });
  if (runtime.problem) {
    run = { status: 1, stdout: `FAIL Node floor: ${runtime.problem}\n` };
  } else {
    run = spawnSync(runtime.executable, [join(work, 'tools', 'check.mjs')], { cwd: work, encoding: 'utf8' });
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

const checks = (run.stdout || '').split('\n').filter(l => /^(ok|FAIL|skip) /.test(l)).map(l => ({ status: l.split(' ')[0], name: l.replace(/^\S+ /, '') }));
const count = status => checks.filter(c => c.status === status).length;
const verdict = run.status === 0 && count('ok') > 0 && count('FAIL') === 0 && count('skip') === 0 ? 'pass' : 'fail';
const receipt = {
  repository: 'docxology/Frontier_Studio',
  gate: 'node tools/check.mjs on a clean export of the commit',
  commit, tree, verdict,
  exit_status: run.status,
  checks,
  node: runtime.version ?? null,
  platform: `${platform()}-${arch()}`,
  started,
  finished: new Date().toISOString(),
  working_tree_dirty_at_run: dirty,
};

process.stdout.write(run.stdout || '');
if (run.stderr) process.stderr.write(run.stderr);
console.log(`\nlocal CI: ${verdict.toUpperCase()} for ${commit.slice(0, 12)} (tree ${tree.slice(0, 12)}): ${count('ok')} ok, ${count('FAIL')} failed, ${count('skip')} skipped${dirty ? '; uncommitted changes were not part of this run' : ''}`);

const dir = opt('--receipt-dir');
if (dir) {
  const abs = resolve(dir);
  const rel = relative(ROOT, abs);
  if (!rel.startsWith('..') && !isAbsolute(rel)) {
    console.error('Keep receipts outside the checkout, so they never become part of what they certify.');
    process.exit(2);
  }
  mkdirSync(abs, { recursive: true });
  writeFileSync(join(abs, `${commit}.json`), JSON.stringify(receipt, null, 2) + '\n');
  console.log(`receipt: ${join(abs, `${commit}.json`)}`);
}
process.exit(verdict === 'pass' ? 0 : 1);

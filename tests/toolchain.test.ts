import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
// @ts-expect-error plain JavaScript tool module without declarations
import { ROOT, checkTestIndex, checkToolchain, floorRuntime, nodeProblem, parseVersion, requiredNode } from '../tools/lib.mjs';

test('an old Node gets a sentence naming the requirement', () => {
  const problem: string = nodeProblem('20.11.1', '22.18.0');
  assert.match(problem, /22\.18\.0/);
  assert.match(problem, /20\.11\.1/);
  assert.ok(nodeProblem('22.17.9', '22.18.0'));
  assert.ok(nodeProblem('21.99.0', '22.18.0'));
});

test('the required version and anything newer pass', () => {
  assert.equal(nodeProblem('22.18.0', '22.18.0'), null);
  assert.equal(nodeProblem('22.19.0', '22.18.0'), null);
  assert.equal(nodeProblem('24.0.0', '22.18.0'), null);
  assert.equal(nodeProblem('v26.13.1', '22.18.0'), null);
});

test('the running Node satisfies the pin', () => {
  assert.equal(nodeProblem(), null);
});

test('versions parse strictly', () => {
  assert.deepEqual(parseVersion('v22.18.0'), [22, 18, 0]);
  assert.equal(parseVersion('22'), null);
  assert.ok(nodeProblem('22.18.0', 'latest'));
});

test('requireNode exits non-zero with the requirement on stderr', () => {
  const t = spawnSync(process.execPath, ['--input-type=module', '-e', `import { requireNode } from ${JSON.stringify(new URL('../tools/lib.mjs', import.meta.url).href)}; requireNode('18.0.0', '22.18.0');`], { encoding: 'utf8' });
  assert.equal(t.status, 1);
  assert.match(t.stderr, /needs Node 22\.18\.0 or newer/);
});

test('the repository toolchain is consistent', () => {
  assert.deepEqual(checkToolchain(), []);
  assert.equal(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).engines.node, `>=${requiredNode()}`);
});

test('disagreeing pins and a stale lockfile are reported', () => {
  const dir = mkdtempSync(join(tmpdir(), 'frontier-toolchain-'));
  try {
    for (const f of ['package.json', 'package-lock.json', '.node-version']) cpSync(join(ROOT, f), join(dir, f));
    writeFileSync(join(dir, '.node-version'), '99.0.0\n');
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    pkg.devDependencies.typescript = '^6.0.0';
    writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
    const problems: string[] = checkToolchain(dir);
    assert.ok(problems.some(p => p.includes('engines.node') && p.includes('.node-version')), problems.join('\n'));
    assert.ok(problems.some(p => p.includes('typescript') && p.includes('out of date')), problems.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the floor check accepts only the exact executable version', () => {
  assert.deepEqual(floorRuntime(process.versions.node, { executable: process.execPath }), {
    executable: process.execPath,
    version: process.version,
  });
  const wrong = floorRuntime('99.0.0', { executable: process.execPath });
  assert.ok(wrong.problem?.includes(process.version));
  assert.ok(wrong.problem?.includes('expected v99.0.0'));
});

test('clean CI uses the exported pin and fails if its runtime is unavailable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'frontier-ci-test-'));
  try {
    const repo = join(dir, 'repository');
    const tools = join(repo, 'tools');
    const receipts = join(dir, 'receipts');
    mkdirSync(tools, { recursive: true });
    cpSync(join(ROOT, 'tools', 'ci.mjs'), join(tools, 'ci.mjs'));
    cpSync(join(ROOT, 'tools', 'lib.mjs'), join(tools, 'lib.mjs'));
    writeFileSync(join(tools, 'check.mjs'), "console.log('ok fixture runtime ' + process.version);\n");
    writeFileSync(join(repo, '.node-version'), process.versions.node + '\n');
    const env = {
      ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: devNull,
    };
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });
    git('init', '-q');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', `core.hooksPath=${devNull}`, 'commit', '-qm', 'Fixture');
    const commit = git('rev-parse', 'HEAD').trim();
    writeFileSync(join(repo, '.node-version'), '0.0.0\n');
    const run = (executable: string) => spawnSync(
      process.execPath, [join(tools, 'ci.mjs'), '--receipt-dir', receipts],
      { encoding: 'utf8', env: { ...env, FRONTIER_NODE_FLOOR: executable } },
    );

    const passed = run(process.execPath);
    assert.equal(passed.status, 0, passed.stdout + passed.stderr);
    assert.ok(passed.stdout.includes(`ok fixture runtime ${process.version}`));
    const readReceipt = () => JSON.parse(readFileSync(join(receipts, `${commit}.json`), 'utf8'));
    assert.equal(readReceipt().node, process.version);

    const failed = run(join(dir, 'missing-node'));
    assert.equal(failed.status, 1, failed.stdout + failed.stderr);
    assert.match(failed.stdout, /^FAIL Node floor: .*missing-node/m);
    assert.doesNotMatch(failed.stdout, /^ok fixture runtime /m);
    assert.equal(readReceipt().verdict, 'fail');
    assert.equal(readReceipt().node, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the test index names unlisted and missing files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'frontier-test-index-'));
  try {
    const tests = join(dir, 'tests');
    mkdirSync(join(tests, 'support'), { recursive: true });
    for (const name of ['listed.test.ts', 'unlisted.test.ts', 'support/helper.test.ts']) {
      writeFileSync(join(tests, name), '');
    }
    const index = join(tests, 'README.md');
    writeFileSync(index, [
      'The unlisted.test.ts file has no row.',
      '| File | Purpose |',
      '|------|---------|',
      '| `listed.test.ts` | Listed. |',
      '| `missing.test.ts` | Missing. |',
      '| `support/helpers.ts` | Shared helper. |',
    ].join('\n'));
    assert.deepEqual(checkTestIndex(dir), [
      'tests/README.md needs a row for unlisted.test.ts.',
      'tests/README.md lists missing top-level test file missing.test.ts.',
    ]);

    writeFileSync(index, '| `listed.test.ts` | Listed. |\n| `unlisted.test.ts` | Also listed. |\n');
    assert.deepEqual(checkTestIndex(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

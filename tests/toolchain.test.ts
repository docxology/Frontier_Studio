import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
// @ts-expect-error plain JavaScript tool module without declarations
import { ROOT, checkToolchain, nodeProblem, parseVersion, requiredNode } from '../tools/lib.mjs';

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
    writeFileSync(join(dir, '.node-version'), '24.0.0\n');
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

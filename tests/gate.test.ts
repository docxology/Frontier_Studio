// The gate (tools/check.mjs): it lists its checks, prints the time of each and the total against the budget in
// docs/TESTING.md, keeps its lines in a fixed order however the checks finish, runs the slow ones in processes of
// their own; the figures of the manuscripts are drawn once per process; and docs/CONTRIBUTING.md is true.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
// @ts-expect-error plain JavaScript tool module without declarations
import { ROOT, gateBudgetSeconds, requiredNode } from '../tools/lib.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { SLOW_TEST_FILES, orderedTestFiles } from '../tools/check.mjs';

const gate = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'tools', 'check.mjs'), ...args], { cwd: ROOT, encoding: 'utf8' });
const read = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

test('the gate lists its checks, and each is in docs/CLI.md', () => {
  const run = gate('--list');
  assert.equal(run.status, 0, run.stderr);
  const ids = run.stdout.trim().split('\n');
  for (const id of ['toolchain', 'test-index', 'layers', 'manuscripts', 'api', 'games', 'tests', 'build', 'export', 'types']) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  const section = read('docs/CLI.md').split('## The gate')[1]!.split('\n## ')[0]!;
  for (const id of ids) assert.ok(section.includes(`\`${id.replace(/-/g, ' ')}\``) || section.includes(`\`${id}\``), `docs/CLI.md names the check ${id}`);
});

test('the gate prints each check, then the time of each and a total against the budget, and the order is fixed', () => {
  // `types` is slow, so it runs in a process of its own and finishes after `layers`; its line still comes last.
  const run = gate('--only', 'types', 'layers', 'toolchain');
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const lines = run.stdout.split('\n');
  const verdicts = lines.filter(l => /^(ok|FAIL|skip) /.test(l));
  assert.equal(verdicts.length, 3);
  assert.deepEqual(verdicts.map(l => l.split(' ')[1]), ['toolchain:', 'layers:', 'types:']);
  assert.ok(verdicts.every(l => l.startsWith('ok ')), run.stdout);
  const times = lines.filter(l => /^time /.test(l));
  assert.deepEqual(times.map(l => l.trim().split(/\s+/)[2]), ['toolchain', 'layers', 'types']);
  assert.ok(times.every(l => /^time\s+\d+\.\ds /.test(l)), 'each time is in seconds');
  const total = lines.find(l => /^total /.test(l))!;
  assert.match(total, /^total \d+\.\ds for 3 checks run side by side/);
  assert.ok(total.includes(`budget in docs/TESTING.md is ${gateBudgetSeconds()}s`));
});

test('an unknown check is refused with a sentence that names the checks', () => {
  const run = gate('--only', 'nonesuch');
  assert.equal(run.status, 2);
  assert.match(run.stderr, /there is no check 'nonesuch'; the checks are toolchain, test-index, layers/);
});

test('the budget is read from docs/TESTING.md, and a missing line is a sentence', () => {
  assert.equal(typeof gateBudgetSeconds(), 'number');
  assert.ok(gateBudgetSeconds() >= 30 && gateBudgetSeconds() <= 600);
  const dir = mkdtempSync(join(tmpdir(), 'frontier-budget-'));
  try {
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(dir, 'docs', 'TESTING.md'), 'Gate budget: 75 seconds.\n');
    assert.equal(gateBudgetSeconds(dir), 75);
    writeFileSync(join(dir, 'docs', 'TESTING.md'), 'No budget here.\n');
    assert.throws(() => gateBudgetSeconds(dir), /no line "Gate budget: N seconds\."/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- docs/CONTRIBUTING.md -------------------------------------------------------

const PAGE = read('docs/CONTRIBUTING.md');

test('the page gets a clone to a green gate in five commands, and each is a command that exists', () => {
  const block = [...PAGE.matchAll(/```bash\n([\s\S]*?)```/g)][0]![1]!;
  const commands = block.split('\n').filter(l => l.trim() !== '').map(l => l.replace(/\s+#.*$/, '').trim());
  assert.equal(commands.length, 5, commands.join(' | '));
  assert.match(commands[0]!, /^git clone https:\/\/github\.com\/docxology\/Frontier_Studio\.git$/);
  assert.deepEqual(commands.slice(1), ['cd Frontier_Studio', 'node --version', 'npm ci', 'npm run check']);
  const scripts = JSON.parse(read('package.json')).scripts as Record<string, string>;
  for (const m of PAGE.matchAll(/npm run (\w+)/g)) assert.ok(m[1]! in scripts, `npm run ${m[1]} exists`);
  assert.equal(scripts.check, 'node tools/check.mjs');
});

test('the page names the Node floor of .node-version and every tool it quotes exists', () => {
  assert.ok(PAGE.includes(`Node ${requiredNode()}`), 'the floor on the page is the one in .node-version');
  for (const m of PAGE.matchAll(/node (tools\/[\w./-]+\.mjs)/g)) assert.ok(existsSync(join(ROOT, m[1]!)), `${m[1]} exists`);
  for (const m of PAGE.matchAll(/python3 (tools\/[\w./-]+\.py)/g)) assert.ok(existsSync(join(ROOT, m[1]!)), `${m[1]} exists`);
  const hook = PAGE.match(/git config core\.hooksPath (\S+)/)![1]!;
  assert.ok(existsSync(join(ROOT, hook, 'pre-push')), `${hook}/pre-push exists`);
  for (const link of ['../AGENTS.md', 'TESTING.md', 'CLI.md', 'BACKLOG.md', '../TODO.md', 'ISSUES.md', 'DECISIONS.md']) assert.ok(PAGE.includes(`](${link})`), `links ${link}`);
});

test('the page is linked from the front door and the index of documents, and AGENTS.md stays the owner of the rules', () => {
  assert.ok(read('README.md').includes('docs/CONTRIBUTING.md'));
  assert.ok(read('docs/README.md').includes('](CONTRIBUTING.md)'));
  assert.ok(read('docs/README.md').includes('](API.md)'));
  assert.ok(read('AGENTS.md').includes('docs/CONTRIBUTING.md'));
  assert.ok(PAGE.includes('which owns them'), 'the page says where the rules live');
  assert.ok(!/^- \*\*Layers\.\*\*/m.test(PAGE), 'the page does not restate the rules of AGENTS.md');
});

test('docs/TESTING.md names every top-level test file in its area table exactly once, and no other', () => {
  const area = read('docs/TESTING.md').split('| Area | Files |')[1]!.split('\n\n')[0]!;
  const named = [...area.matchAll(/`([\w.-]+)`/g)].map(m => m[1]!);
  const files = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.ts')).map(f => f.slice(0, -'.test.ts'.length));
  for (const f of files) assert.equal(named.filter(n => n === f).length, 1, `${f} is named once`);
  for (const n of named) assert.ok(files.includes(n), `${n} is a test file`);
});

test('the gate orders the slowest test files first and covers every top-level test file once', () => {
  const ordered: string[] = orderedTestFiles();
  const actual = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.ts')).sort().map(f => `tests/${f}`);
  assert.deepEqual([...ordered].sort(), actual, 'every top-level test file is scheduled exactly once');
  const expectedPrefix = (SLOW_TEST_FILES as string[]).filter(f => existsSync(join(ROOT, 'tests', f))).map(f => `tests/${f}`);
  assert.deepEqual(ordered.slice(0, expectedPrefix.length), expectedPrefix, 'slowest files start first');
});

test('the gate starts a priority file before an alphabetically earlier file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'frontier-test-order-'));
  try {
    const log = join(dir, 'order.txt');
    mkdirSync(join(dir, 'tests'));
    for (const name of ['alphabetical', 'manuscripts']) {
      writeFileSync(join(dir, 'tests', `${name}.test.ts`), [
        "import { appendFileSync } from 'node:fs';",
        "import { test } from 'node:test';",
        `test('${name}', () => appendFileSync(${JSON.stringify(log)}, '${name}\\n'));`,
      ].join('\n'));
    }
    const runner = join(dir, 'runner.mjs');
    writeFileSync(runner, [
      `import { testsCheck } from ${JSON.stringify(new URL('../tools/check.mjs', import.meta.url).href)};`,
      `console.log(JSON.stringify(await testsCheck(${JSON.stringify(dir)}, 1)));`,
    ].join('\n'));
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, [runner], { encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { name: 'tests: 2 passed, 0 failed', problems: [] });
    assert.equal(readFileSync(log, 'utf8'), 'manuscripts\nalphabetical\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

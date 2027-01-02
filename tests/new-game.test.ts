import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { bootProject, mapNames } from '../src/runtime/boot.ts';
import { step } from '../src/sim/step.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { checkFolder, gameReadme, newGame, operatingCommands, templateNames } from '../tools/new-game.mjs';
import { projectDir, skeletonDir } from './support/project.ts';

const ROOT = new URL('../', import.meta.url).pathname;
const temp = (): string => mkdtempSync(join(tmpdir(), 'frontier-new-'));
const read = (dir: string): { stored: any; maps: Record<string, unknown> } => {
  const stored = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
  const maps: Record<string, unknown> = {};
  for (const n of mapNames(stored)) maps[n] = JSON.parse(readFileSync(join(dir, 'maps', `${n}.json`), 'utf8'));
  return { stored, maps };
};

test('a fork\'s art records do not name a generator the fork lacks', () => {
  const out = temp();
  try {
    const r = newGame({ from: 'starter', id: 'fk', out });
    const record = JSON.parse(readFileSync(join(r.dir, 'art', 'PROVENANCE.json'), 'utf8'));
    for (const entry of Object.values(record.files) as { origin: string }[]) {
      assert.ok(!/build\//.test(entry.origin.replace(/whose build\/ folder/, '')), entry.origin);
      assert.match(entry.origin, /Copied from starter/);
    }
    assert.equal(existsSync(join(r.dir, 'build')), false);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the skeletons are blank, first-route and no-battles; games are forked with from', () => {
  const names: string[] = templateNames();
  assert.deepEqual(names, ['blank', 'first-route', 'no-battles']);
});

// A skeleton, a fork by id and a fork by folder all make a valid game.
const SOURCES = [{ template: 'blank' }, { template: 'first-route' }, { template: 'no-battles' }, { from: 'starter' }, { from: projectDir() }] as const;
for (const source of SOURCES) {
  test(`a game made from ${'template' in source ? `the ${source.template} skeleton` : `a fork of ${source.from}`} validates and boots`, () => {
    const out = temp();
    try {
      const r = newGame({ ...source, id: 'my-game', name: 'My Game', out });
      assert.equal(r.problems, undefined);
      assert.deepEqual(checkFolder(r.dir), []);
      const { stored, maps } = read(r.dir);
      assert.equal(stored.id, 'my-game');
      assert.equal(stored.name, 'My Game');
      for (const owned of ['recordings', 'build', 'playthrough.mjs', 'checks.mjs']) assert.equal(existsSync(join(r.dir, owned)), false, `${owned} stays with the original`);
      const readme = readFileSync(join(r.dir, 'README.md'), 'utf8');
      assert.match(readme, /^# My Game\n/);
      for (const [, command] of operatingCommands('my-game')) assert.ok(readme.includes(command), `the README states: ${command}`);
      const { state } = bootProject(stored, { maps });
      const x = state.player.x;
      for (let i = 0; i < 10; i++) step(state, { axisX: 1, axisY: 0, turn: 0, toggleView: false }, 1 / 60);
      assert.ok(state.player.x > x, 'the player walks east along the path');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
}

test('the name defaults to the id', () => {
  const out = temp();
  try {
    const r = newGame({ template: 'blank', id: 'plain', out });
    assert.equal(read(r.dir).stored.name, 'plain');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('refusals say what is wrong and write nothing', () => {
  const out = temp();
  try {
    assert.match(newGame({ template: 'nope', id: 'a', out }).problems[0], /unknown template 'nope'.*blank, first-route/);
    for (const id of ['Bad', 'has space', 'under_score', '', 'a/b']) assert.match(newGame({ template: 'blank', id, out }).problems[0], /not a valid id/, id);
    mkdirSync(join(out, 'taken'));
    assert.match(newGame({ template: 'blank', id: 'taken', out }).problems[0], /already exists/);
    assert.match(newGame({ from: 'no-such-game', id: 'a', out }).problems[0], /not a game folder or a game id.*starter/);
    assert.match(newGame({ id: 'a', out }).problems[0], /exactly one of/);
    assert.match(newGame({ template: 'blank', from: 'starter', id: 'a', out }).problems[0], /exactly one of/);
    assert.equal(existsSync(join(out, 'a')), false);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('an invalid template is refused with every problem listed, and nothing is written', () => {
  const root = temp();
  const out = temp();
  try {
    mkdirSync(join(root, 'templates', 'broken'), { recursive: true });
    writeFileSync(join(root, 'templates', 'broken', 'project.json'), JSON.stringify({ format: 2, id: 'x', name: '', world: { maps: ['gone'], start: { map: 'gone', x: 1, y: 1 } }, tilesets: [], moves: [], species: [] }));
    const r = newGame({ template: 'broken', id: 'made', out, root });
    assert.ok(r.problems.length > 2, r.problems.join('\n'));
    assert.match(r.problems.join('\n'), /maps\/gone\.json cannot be read/);
    assert.equal(existsSync(join(out, 'made')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test('the command line exits non-zero with the message, and zero on success', () => {
  const out = temp();
  try {
    const run = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'tools/new-game.mjs'), ...args], { encoding: 'utf8' });
    const bad = run('blank', 'Bad Id', '--out', out);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /not a valid id/);
    assert.equal(run('blank').status, 1);
    const good = run('blank', 'cli-made', '--name', 'Cli Made', '--out', out);
    assert.equal(good.status, 0, good.stderr);
    assert.equal(read(join(out, 'cli-made')).stored.name, 'Cli Made');
    const forked = run('--from', 'starter', 'cli-fork', '--out', out);
    assert.equal(forked.status, 0, forked.stderr);
    assert.equal(read(join(out, 'cli-fork')).stored.id, 'cli-fork');
    assert.equal(run('--from', 'starter', 'a', 'b', '--out', out).status, 1);
    assert.equal(run('blank', 'cli-made', '--out', out).status, 1);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the command line rejects another option as a value and writes nothing', () => {
  const cwd = temp();
  try {
    const run = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'tools/new-game.mjs'), ...args], { encoding: 'utf8', cwd });
    const r = run('blank', 'fresh', '--out', '--json');
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /--out needs a value/);
    assert.equal(existsSync(join(cwd, '--json')), false);
    assert.deepEqual(readdirSync(cwd), []);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('every folder under templates/ validates', () => {
  for (const name of templateNames()) assert.deepEqual(checkFolder(skeletonDir(name)), [], name);
});

test('a game README names the game and states every operating command for its id', () => {
  const text = gameReadme({ id: 'x-y', name: 'X Y', source: 'a test' });
  assert.match(text, /^# X Y\n/);
  for (const [, command] of operatingCommands('x-y')) assert.ok(text.includes(command), command);
});

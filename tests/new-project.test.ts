import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { bootProject, mapNames } from '../src/runtime/boot.ts';
import { step } from '../src/sim/step.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { checkFolder, newProject, templateNames } from '../tools/new-project.mjs';

const ROOT = new URL('../', import.meta.url).pathname;
const temp = (): string => mkdtempSync(join(tmpdir(), 'frontier-new-'));
const read = (dir: string): { stored: any; maps: Record<string, unknown> } => {
  const stored = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
  const maps: Record<string, unknown> = {};
  for (const n of mapNames(stored)) maps[n] = JSON.parse(readFileSync(join(dir, 'maps', `${n}.json`), 'utf8'));
  return { stored, maps };
};

test('the templates are blank and starter', () => {
  const names: string[] = templateNames();
  assert.ok(names.includes('blank') && names.includes('starter'), `blank and starter are templates; found ${names.join(', ')}`);
});

for (const template of ['blank', 'starter']) {
  test(`a project made from ${template} validates and boots`, () => {
    const out = temp();
    try {
      const r = newProject({ template, id: 'my-game', name: 'My Game', out });
      assert.equal(r.problems, undefined);
      assert.deepEqual(checkFolder(r.dir), []);
      const { stored, maps } = read(r.dir);
      assert.equal(stored.id, 'my-game');
      assert.equal(stored.name, 'My Game');
      assert.equal(existsSync(join(r.dir, 'recordings')), false, 'recordings stay with the original');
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
    const r = newProject({ template: 'blank', id: 'plain', out });
    assert.equal(read(r.dir).stored.name, 'plain');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('refusals say what is wrong and write nothing', () => {
  const out = temp();
  try {
    assert.match(newProject({ template: 'nope', id: 'a', out }).problems[0], /unknown template 'nope'.*blank, .*starter/);
    for (const id of ['Bad', 'has space', 'under_score', '', 'a/b']) assert.match(newProject({ template: 'blank', id, out }).problems[0], /not a valid id/, id);
    mkdirSync(join(out, 'taken'));
    assert.match(newProject({ template: 'blank', id: 'taken', out }).problems[0], /already exists/);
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
    const r = newProject({ template: 'broken', id: 'made', out, root });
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
    const run = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'tools/new-project.mjs'), ...args], { encoding: 'utf8' });
    const bad = run('blank', 'Bad Id', '--out', out);
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /not a valid id/);
    assert.equal(run('blank').status, 1);
    const good = run('blank', 'cli-made', '--name', 'Cli Made', '--out', out);
    assert.equal(good.status, 0, good.stderr);
    assert.equal(read(join(out, 'cli-made')).stored.name, 'Cli Made');
    assert.equal(run('blank', 'cli-made', '--out', out).status, 1);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('every folder under templates/ validates', () => {
  for (const name of templateNames().filter((n: string) => n !== 'starter')) assert.deepEqual(checkFolder(join(ROOT, 'templates', name)), [], name);
});

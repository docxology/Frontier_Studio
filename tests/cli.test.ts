// The command line for agents, run as a child process against the starter project.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../tools/png.mjs';
import { projectDir } from './support/project.ts';

const TOOL = fileURLToPath(new URL('../tools/frontier.mjs', import.meta.url));
const STARTER = projectDir();
const scratch = mkdtempSync(join(tmpdir(), 'frontier-cli-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

function run(...args: string[]) {
  const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const json = (...args: string[]) => {
  const r = run(...args, '--json');
  return { code: r.code, body: JSON.parse(r.out) as Record<string, any>, err: r.err };
};

describe('frontier validate', () => {
  it('passes the starter and prints one JSON object', () => {
    const r = json('validate', STARTER);
    assert.equal(r.code, 0);
    assert.equal(r.body.ok, true);
    assert.equal(r.body.project, 'starter');
    assert.equal(r.err, '');
  });

  it('lists every problem of a broken project and exits non-zero', () => {
    const dir = join(scratch, 'broken');
    cpSync(STARTER, dir, { recursive: true });
    const file = join(dir, 'project.json');
    const project = JSON.parse(readFileSync(file, 'utf8'));
    project.name = 42;
    project.species[0].moves = ['no-such-move'];
    project.world.maps = [...project.world.maps, 'missing'];
    writeFileSync(file, JSON.stringify(project));
    const r = json('validate', dir);
    assert.equal(r.code, 1);
    assert.equal(r.body.ok, false);
    const problems = r.body.problems as { path: string; message: string }[];
    assert.ok(problems.length >= 3, JSON.stringify(problems));
    assert.ok(problems.every(p => typeof p.path === 'string' && p.message));
    assert.ok(problems.some(p => p.path === 'maps/missing.json'));
    assert.ok(problems.some(p => p.path.startsWith('name')));
  });

  it('fails on a folder with no project and on unknown commands and options', () => {
    assert.equal(json('validate', join(scratch, 'nothing')).code, 1);
    assert.equal(json('frobnicate').code, 1);
    assert.equal(json('validate', STARTER, '--bogus', '1').code, 1);
    assert.equal(run('validate', join(scratch, 'nothing')).code, 1);
  });
});

describe('frontier render', () => {
  it('writes a PNG of the right size', () => {
    const out = join(scratch, 'sized.png');
    const r = json('render', STARTER, '--view', 'firstperson', '--size', '64x40', '--explore', '0.5', '--out', out);
    assert.equal(r.code, 0);
    assert.deepEqual([r.body.width, r.body.height], [64, 40]);
    const frame = decodePng(readFileSync(out));
    assert.deepEqual([frame.width, frame.height], [64, 40]);
  });

  it('matches the golden frame of the equivalent scene, byte for byte', () => {
    const cases = [
      ['topdown', 'e030', 'west', '0.3', '10.5', '0'],
      ['firstperson', 'e100', 'middle', '1', '30.5', String(Math.PI / 2)],
      ['chase', 'e100', 'middle', '1', '30.5', String(Math.PI / 2)],
      ['chase', 'e050', 'east', '0.5', '49.5', String(Math.PI)],
    ] as const;
    for (const [view, tag, place, level, x, angle] of cases) {
      const out = join(scratch, `${view}.png`);
      const r = json('render', STARTER, '--view', view, '--x', x, '--y', '18.5', '--angle', angle, '--explore', level, '--time', '12.5', '--out', out);
      assert.equal(r.code, 0);
      const golden = readFileSync(new URL(`./golden/${view}-${tag}-${place}.png`, import.meta.url));
      assert.ok(readFileSync(out).equals(golden), `${view}-${tag}-${place} differs from its golden frame`);
    }
  });

  it('shows more with more exploration, and sight explores by idling', () => {
    const bytes = (explore: string) => {
      const out = join(scratch, `e-${explore}.png`);
      assert.equal(json('render', STARTER, '--view', 'topdown', '--explore', explore, '--steps', '120', '--out', out).code, 0);
      return readFileSync(out);
    };
    assert.ok(!bytes('0').equals(bytes('1')));
    assert.ok(!bytes('0').equals(bytes('sight')));
  });

  it('rejects bad arguments', () => {
    const out = join(scratch, 'x.png');
    assert.equal(json('render', STARTER, '--view', 'sideways', '--out', out).code, 1);
    assert.equal(json('render', STARTER, '--view', 'topdown').code, 1);
    assert.equal(json('render', STARTER, '--view', 'topdown', '--explore', '2', '--out', out).code, 1);
    assert.equal(json('render', STARTER, '--view', 'topdown', '--size', '10', '--out', out).code, 1);
  });
});

describe('frontier play', () => {
  it('replays the committed recording and reports the matching digest', () => {
    const recording = JSON.parse(readFileSync(join(STARTER, 'recordings', 'walk.json'), 'utf8'));
    const r = json('play', STARTER, join(STARTER, 'recordings', 'walk.json'));
    assert.equal(r.code, 0);
    assert.equal(r.body.matches, true);
    assert.equal(r.body.digest, recording.digest);
    assert.ok(Array.isArray(r.body.checkpoints) && r.body.checkpoints.length > 0);
  });

  it('exits non-zero when the stored digest is wrong', () => {
    const file = join(scratch, 'bad.json');
    const recording = JSON.parse(readFileSync(join(STARTER, 'recordings', 'walk.json'), 'utf8'));
    writeFileSync(file, JSON.stringify({ ...recording, digest: '0000000000000000' }));
    const r = json('play', STARTER, file);
    assert.equal(r.code, 1);
    assert.equal(r.body.matches, false);
    assert.equal(r.body.problems.length, 1);
  });
});

describe('frontier info', () => {
  it('describes the starter', () => {
    const r = json('info', STARTER);
    assert.equal(r.code, 0);
    assert.equal(r.body.name, 'Starter Frontier');
    assert.deepEqual(r.body.maps, [
      { name: 'meadow', width: 60, height: 36 }, { name: 'hut', width: 16, height: 16 }, { name: 'reedway', width: 56, height: 34 },
      { name: 'lanternford', width: 40, height: 28 }, { name: 'cinderstair', width: 52, height: 26 }, { name: 'glasswell', width: 24, height: 18 },
    ]);
    assert.deepEqual(r.body.regions.map((x: { hue: number }) => x.hue), [128, 208, 24, 36, 168, 300, 52, 350, 262]);
    assert.equal(r.body.species, 12);
    assert.equal(r.body.moves, 12);
  });
});

describe('frontier new and export', () => {
  it('delegate to their tools, or say plainly that this checkout lacks them', () => {
    for (const [command, file] of [['new', 'new-project.mjs'], ['export', 'export.mjs']] as const) {
      const present = existsSync(fileURLToPath(new URL(`../tools/${file}`, import.meta.url)));
      if (present) continue;
      const r = json(command);
      assert.equal(r.code, 1);
      assert.match(r.body.problems[0].message, /not available in this checkout/);
    }
  });
});

import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
// @ts-expect-error the tools are plain .mjs without types
import { ENTRY, checkExport, exportGame, reachable } from '../tools/export.mjs';
import { mapNames } from '../src/runtime/boot.ts';
import { projectDir } from './support/project.ts';

const temp = () => mkdtempSync(join(tmpdir(), 'frontier-export-test-'));

test('the reachable walk starts at the player and never touches the studio or the app', () => {
  const modules: string[] = reachable();
  assert.ok(modules.includes(ENTRY));
  assert.ok(modules.includes('src/runtime/boot.ts'));
  assert.deepEqual(modules.filter(m => /^src\/(studio|app)\//.test(m)), []);
  assert.deepEqual(modules, [...modules].sort());
});

test('the gate check finds no problem with the starter export', () => {
  assert.deepEqual(checkExport(projectDir()), []);
});

test('two exports are byte-identical and contain the project, its maps and the page', () => {
  const a = temp();
  const b = temp();
  try {
    const first: string[] = exportGame(projectDir(), a);
    assert.deepEqual(exportGame(projectDir(), b), first);
    for (const f of first) assert.ok(readFileSync(join(a, f)).equals(readFileSync(join(b, f))), f);
    for (const f of ['index.html', 'project.json', 'maps/meadow.json', 'src/player/main.js']) assert.ok(first.includes(f), `missing ${f}`);
    assert.ok(!first.some(f => f.startsWith('recordings/')));
    assert.match(readFileSync(join(a, 'index.html'), 'utf8'), /src\/player\/main\.js/);
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

test('a project folder named inside project.json travels with the export', () => {
  const src = temp();
  const out = temp();
  try {
    const stored = JSON.parse(readFileSync(join(projectDir(), 'project.json'), 'utf8'));
    stored.note = 'art/tiles.txt';
    writeFileSync(join(src, 'project.json'), JSON.stringify(stored));
    mkdirSync(join(src, 'art'));
    writeFileSync(join(src, 'art', 'tiles.txt'), 'x');
    const files: string[] = exportGame(src, out);
    assert.ok(files.includes('art/tiles.txt'));
  } finally {
    rmSync(src, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test('the exported project boots headlessly from the exported files, using the exported modules', async () => {
  const out = temp();
  try {
    exportGame(projectDir(), out);
    writeFileSync(join(out, 'package.json'), '{"type":"module"}');
    const stored = JSON.parse(readFileSync(join(out, 'project.json'), 'utf8'));
    const maps: Record<string, unknown> = {};
    for (const name of mapNames(stored)) maps[name] = JSON.parse(readFileSync(join(out, 'maps', `${name}.json`), 'utf8'));
    const boot = await import(pathToFileURL(join(out, 'src/runtime/boot.js')).href);
    const { project, state } = boot.bootProject(stored, { maps });
    assert.equal(project.id, 'starter');
    assert.ok(state.map.width > 0);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

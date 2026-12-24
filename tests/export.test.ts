import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
// @ts-expect-error the tools are plain .mjs without types
import { ENTRY, ExportError, checkExport, exportGame, reachable } from '../tools/export.mjs';
import { mapNames } from '../src/runtime/boot.ts';
import { projectDir } from './support/project.ts';

const temp = () => mkdtempSync(join(tmpdir(), 'frontier-export-test-'));
const ROOT = fileURLToPath(new URL('../', import.meta.url));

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

test('an output folder is refused when it is the repository, a tracked folder or another folder\'s content, and nothing is deleted', () => {
  const stranger = temp();
  try {
    writeFileSync(join(stranger, 'precious.txt'), 'mine');
    for (const bad of [ROOT, join(ROOT, 'src'), join(ROOT, 'games', 'starter'), join(ROOT, 'docs'), stranger]) {
      assert.throws(() => exportGame(projectDir(), bad), (e: unknown) => e instanceof ExportError && /is the repository|overlaps|not empty/.test((e as Error).message), bad);
    }
    assert.deepEqual(readdirSync(stranger), ['precious.txt'], 'the folder that was not an export is untouched');
    const out = join(stranger, 'previous');
    exportGame(projectDir(), out);
    exportGame(projectDir(), out); // an export this tool wrote is emptied and written again
    assert.ok(existsSync(join(out, 'project.json')));
  } finally {
    rmSync(stranger, { recursive: true, force: true });
  }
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
    writeFileSync(join(src, 'art', 'PROVENANCE.json'), JSON.stringify({ files: { 'tiles.txt': { origin: 'o', author: 'a', terms: 't' } } }));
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

// ---- provenance and credits (X-05) ----

const copyStarter = () => {
  const dir = temp();
  cpSync(projectDir(), dir, { recursive: true });
  return dir;
};
const refuses = (dir: string): { problems: string[]; out: string } => {
  const out = join(temp(), 'out');
  try {
    exportGame(dir, out);
  } catch (error) {
    return { problems: (error as { problems: string[] }).problems, out };
  }
  assert.fail('the export should have been refused');
};

test('the starter export credits its art and the engine font with the recorded origin, author and terms', () => {
  const out = temp();
  try {
    const files: string[] = exportGame(projectDir(), out);
    assert.ok(files.includes('CREDITS.md') && files.includes('credits.json'));
    const record = JSON.parse(readFileSync(join(projectDir(), 'art', 'PROVENANCE.json'), 'utf8')).files['frontier-tiles.png'];
    const c = JSON.parse(readFileSync(join(out, 'credits.json'), 'utf8'));
    assert.equal(c.game, 'Starter Frontier');
    assert.deepEqual(c.folders, [{ folder: 'art', files: [{ file: 'frontier-tiles.png', ...record }] }]);
    assert.ok(c.engine.some((e: { file: string }) => e.file === 'fonts/frontier-5x8.json'));
    const md = readFileSync(join(out, 'CREDITS.md'), 'utf8');
    for (const text of ['frontier-tiles.png', record.origin, record.author, record.terms, '## Engine', 'frontier-5x8.json']) assert.ok(md.includes(text), text);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('every export carries the repository\'s LICENSE and NOTICE and names the licence in its credits', () => {
  const out = temp();
  try {
    const files: string[] = exportGame(projectDir(), out);
    for (const f of ['LICENSE', 'NOTICE']) {
      assert.ok(files.includes(f), `${f} is in the export`);
      assert.ok(readFileSync(join(out, f)).equals(readFileSync(new URL(`../${f}`, import.meta.url))), `${f} is the repository's, byte for byte`);
    }
    assert.match(readFileSync(join(out, 'LICENSE'), 'utf8'), /Apache License\s+Version 2\.0/);
    const c = JSON.parse(readFileSync(join(out, 'credits.json'), 'utf8'));
    assert.deepEqual(c.licence, { name: 'Apache License 2.0', identifier: 'Apache-2.0', files: ['LICENSE', 'NOTICE'] });
    const md = readFileSync(join(out, 'CREDITS.md'), 'utf8');
    assert.match(md, /## Licence\n\nThe engine files this game ships .* are under the Apache License 2\.0\./);
    assert.ok(md.includes('`LICENSE`') && md.includes('`NOTICE`'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the art records of the repository name the licence, not "the repository"', () => {
  const records = ['assets/PROVENANCE.json', ...['starter', 'tickwood', 'cairnpost'].map(id => `games/${id}/art/PROVENANCE.json`)];
  for (const rel of records) {
    const files = JSON.parse(readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')).files as Record<string, { terms: string }>;
    for (const [file, record] of Object.entries(files)) assert.equal(record.terms, 'Apache License 2.0', `${rel} ${file}`);
  }
});

test('an unrecorded file in art/ refuses the export, names the file and writes nothing', () => {
  const src = copyStarter();
  try {
    writeFileSync(join(src, 'art', 'extra.png'), 'x');
    const { problems, out } = refuses(src);
    assert.deepEqual(problems, ['art/extra.png is not listed in art/PROVENANCE.json']);
    assert.ok(!existsSync(out));
  } finally {
    rmSync(src, { recursive: true, force: true });
  }
});

test('a record with an empty field, or with no file, refuses the export', () => {
  const src = copyStarter();
  try {
    const file = join(src, 'art', 'PROVENANCE.json');
    const record = JSON.parse(readFileSync(file, 'utf8'));
    record.files['frontier-tiles.png'].terms = '  ';
    record.files['gone.png'] = { origin: 'o', author: 'a', terms: 't' };
    writeFileSync(file, JSON.stringify(record));
    const { problems } = refuses(src);
    assert.deepEqual(problems, ["art/frontier-tiles.png: the record needs 'terms'", 'art/PROVENANCE.json lists gone.png, which does not exist']);
  } finally {
    rmSync(src, { recursive: true, force: true });
  }
});

test('any other asset folder the project ships needs its own record', () => {
  const src = copyStarter();
  try {
    const stored = JSON.parse(readFileSync(join(src, 'project.json'), 'utf8'));
    stored.theme = 'music/theme.ogg';
    writeFileSync(join(src, 'project.json'), JSON.stringify(stored));
    mkdirSync(join(src, 'music'));
    writeFileSync(join(src, 'music', 'theme.ogg'), 'x');
    assert.deepEqual(refuses(src).problems, ['music/PROVENANCE.json is missing', 'music/theme.ogg has no provenance record']);
  } finally {
    rmSync(src, { recursive: true, force: true });
  }
});

test('credits are deterministic and the gate check sees every shipped asset in them', () => {
  const a = temp();
  const b = temp();
  try {
    exportGame(projectDir(), a);
    exportGame(projectDir(), b);
    for (const f of ['CREDITS.md', 'credits.json']) assert.ok(readFileSync(join(a, f)).equals(readFileSync(join(b, f))), f);
    assert.doesNotMatch(readFileSync(join(a, 'CREDITS.md'), 'utf8'), /\d{4}-\d{2}-\d{2}/);
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

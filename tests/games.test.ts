// Games are folders under games/, and the studio is generic: where games live, which one is the default, how a
// folder is named on a command line, what the studio is told about them, and that nothing under src/ or tools/ is
// written for one particular game. The commands that operate a folder are in cli.test.ts.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CONFIG_FILE, GAMES, INDEX_PATH, defaultGame, gameDir, gameIds, gamesIndex, recordingFiles, resolveGame, studioConfig, templateIds } from '../tools/games.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { build } from '../tools/build.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { operatingCommands } from '../tools/new-game.mjs';
import { FIXTURE_GAME, gameFile, gamesRoot, projectDir, readProject, skeletonDir } from './support/project.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const temp = (): string => mkdtempSync(join(tmpdir(), 'frontier-games-'));
const files = (dir: string, accept: (name: string) => boolean): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(dir, e.name), accept).map(f => `${e.name}/${f}`) : accept(e.name) ? [e.name] : []));

test('games live under games/<id>/, and a game is a folder with a project.json', () => {
  assert.equal(GAMES, 'games');
  assert.ok(gameIds().includes('starter'));
  for (const id of gameIds()) {
    assert.equal(gameDir(id), join(gamesRoot, id));
    assert.ok(existsSync(join(gameDir(id), 'project.json')), id);
  }
  assert.equal(projectDir(FIXTURE_GAME), gameDir(FIXTURE_GAME));
  assert.equal(gameFile('project.json'), join(gameDir(FIXTURE_GAME), 'project.json'));
  assert.equal(existsSync(join(ROOT, 'projects')), false, 'the old folder is gone');
});

test('the default game comes from studio.json alone, and names a game that exists', () => {
  assert.equal(CONFIG_FILE, 'studio.json');
  assert.equal(studioConfig().defaultGame, defaultGame());
  assert.ok(gameIds().includes(defaultGame()));
  assert.equal(resolveGame(undefined, { required: false }).id, defaultGame());
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(ROOT, 'studio.json'), 'utf8'))), ['defaultGame']);
});

test('studio.json that is missing, unreadable or empty is an error, never a silent default', () => {
  const root = temp();
  try {
    assert.throws(() => defaultGame(root), /studio\.json cannot be read/);
    writeFileSync(join(root, 'studio.json'), '{ nope');
    assert.throws(() => defaultGame(root), /cannot be read/);
    writeFileSync(join(root, 'studio.json'), '{}');
    assert.throws(() => defaultGame(root), /needs a "defaultGame"/);
    writeFileSync(join(root, 'studio.json'), JSON.stringify({ defaultGame: 'x' }));
    assert.equal(defaultGame(root), 'x');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a game is named by an id, or by any folder that holds a project.json', () => {
  assert.deepEqual(resolveGame('starter'), { id: 'starter', dir: gameDir('starter') });
  assert.deepEqual(resolveGame(gameDir('starter')), { id: 'starter', dir: gameDir('starter') });
  assert.equal(resolveGame(skeletonDir('blank')).id, 'blank');
  assert.throws(() => resolveGame('no-such-game'), /'no-such-game' is not a game folder or a game id\. The games are: .*starter/);
  assert.throws(() => resolveGame(), /a game is needed/);
  assert.throws(() => resolveGame(gamesRoot), /is not a game folder/);
});

test('the games found and the skeletons found are read from the folders', () => {
  const root = temp();
  try {
    for (const [dir, id] of [['games', 'beta'], ['games', 'alpha'], ['templates', 'seed']] as const) {
      mkdirSync(join(root, dir, id), { recursive: true });
      writeFileSync(join(root, dir, id, 'project.json'), JSON.stringify({ name: id === 'alpha' ? '' : `Name of ${id}` }));
    }
    mkdirSync(join(root, 'games', 'not-a-game'));
    writeFileSync(join(root, 'studio.json'), JSON.stringify({ defaultGame: 'beta' }));
    assert.deepEqual(gameIds(root), ['alpha', 'beta']);
    assert.deepEqual(templateIds(root), ['seed']);
    assert.deepEqual(gamesIndex(root), { format: 1, default: 'beta', games: [{ id: 'alpha', name: 'alpha', path: 'games/alpha/' }, { id: 'beta', name: 'Name of beta', path: 'games/beta/' }] });
    assert.deepEqual(gameIds(temp()), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('one game folder whose project.json does not parse is still listed, and does not stop the index', () => {
  const root = temp();
  try {
    for (const id of ['good', 'broken']) mkdirSync(join(root, 'games', id), { recursive: true });
    writeFileSync(join(root, 'games', 'good', 'project.json'), JSON.stringify({ name: 'Good' }));
    writeFileSync(join(root, 'games', 'broken', 'project.json'), '{');
    writeFileSync(join(root, 'studio.json'), JSON.stringify({ defaultGame: 'good' }));
    assert.deepEqual(gamesIndex(root).games, [{ id: 'broken', name: 'broken', path: 'games/broken/' }, { id: 'good', name: 'Good', path: 'games/good/' }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the index of games lists every game with its name, and the static build writes exactly it', () => {
  const index = gamesIndex();
  assert.equal(index.default, defaultGame());
  assert.deepEqual(index.games.map(g => g.id), gameIds());
  assert.equal(index.games.find(g => g.id === 'starter')!.name, readProject('starter').stored.name);
  assert.equal(INDEX_PATH, 'games/index.json');
  const out = temp();
  try {
    build(out);
    assert.equal(readFileSync(join(out, INDEX_PATH), 'utf8'), JSON.stringify(index, null, 2) + '\n');
    for (const id of gameIds()) assert.ok(existsSync(join(out, 'games', id, 'project.json')), `${id} is built`);
    assert.equal(existsSync(join(out, 'games', 'starter', 'build')), false, 'a game\'s generator is not copied');
    assert.ok(existsSync(join(out, 'games', 'starter', 'recordings', 'walk.json')));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('every game folder is complete: a README with the commands for its id, a project, its art records', () => {
  for (const id of gameIds()) {
    const dir = gameDir(id);
    assert.ok(existsSync(join(dir, 'README.md')), `${id} has a README.md`);
    const readme = readFileSync(join(dir, 'README.md'), 'utf8');
    for (const [, command] of operatingCommands(id)) {
      const prefix = command.replace(/ <[^>]+>.*$/, '');
      assert.ok(readme.includes(prefix), `games/${id}/README.md states \`${prefix}\``);
    }
    if (existsSync(join(dir, 'art'))) assert.ok(existsSync(join(dir, 'art', 'PROVENANCE.json')), `${id}: art/ has its record`);
    for (const rel of files(dir, n => n.endsWith('.json') && n !== 'project.json')) assert.doesNotThrow(() => JSON.parse(readFileSync(join(dir, rel), 'utf8')), `${id}/${rel} is JSON`);
  }
  assert.ok(existsSync(join(gamesRoot, 'README.md')));
});

test('the games README lists the games that ship, each of which exists, and a skeleton is not a game', () => {
  // The table is the list of games that ship with the repository; a game made locally is listed by `frontier list`.
  const text = readFileSync(join(gamesRoot, 'README.md'), 'utf8');
  const listed = [...text.matchAll(/^\| \[`([a-z0-9-]+)`\]\(([a-z0-9-]+)\/README\.md\) \|/gm)].map(m => m[1]!);
  assert.ok(listed.includes(FIXTURE_GAME), 'the starter is listed');
  for (const id of listed) assert.ok(gameIds().includes(id), `${id} is listed but is not a folder under games/`);
  for (const id of templateIds()) assert.equal(gameIds().includes(id), false, `${id} is a skeleton, not a game`);
});

test('recording files are listed from a game folder, sorted', () => {
  assert.deepEqual(recordingFiles(gameDir('starter')), ['playthrough-chase.json', 'playthrough-firstperson.json', 'playthrough.json', 'walk.json']);
  assert.deepEqual(recordingFiles(skeletonDir('blank')), []);
});

// ---- The studio names no game ---------------------------------------------------------------------------------

/** Every name a game gives to its own things: its id and name, maps, regions, species, moves, items, tasks, events and people. */
function namesOf(id: string): string[] {
  const { stored, maps } = readProject(id);
  const out = new Set<string>([stored.id, stored.name]);
  const add = (list: { id?: string; name?: string }[] | undefined) => list?.forEach(e => [e.id, e.name].forEach(v => typeof v === 'string' && v.length > 0 && out.add(v)));
  for (const key of ['species', 'moves', 'items', 'tasks', 'events']) add(stored[key]);
  for (const [name, file] of Object.entries(maps as Record<string, { regions?: { name: string }[]; entities?: { id: string }[] }>)) {
    out.add(name);
    add(file.regions);
    add(file.entities);
  }
  add(stored.world?.regions);
  return [...out];
}

test('no file under src/ names the fixture game, its maps, species, regions, people or any other id it gives to things', () => {
  // Only the fixture's names: a game someone makes beside it may well call a map `field`, a word the engine's own code uses.
  const src = join(ROOT, 'src');
  const targets = [...files(src, () => true).map(f => join(src, f)), join(ROOT, 'index.html'), join(ROOT, 'player.html')];
  const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = namesOf(FIXTURE_GAME);
  assert.ok(names.length > 100, 'the games give the check a good many names to look for');
  // The flag 'talks' is a word of the studio's own text; it is the one name of a game that is also plain English.
  const pattern = new RegExp(`(?<![\\w-])(${names.filter(n => n !== 'talks').map(escape).join('|')})(?![\\w-])`, 'i');
  const found = targets.flatMap(file => readFileSync(file, 'utf8').split('\n').flatMap((line, i) => (pattern.test(line) ? [`${relative(ROOT, file)}:${i + 1}: ${line.trim().slice(0, 100)}`] : [])));
  assert.deepEqual(found, []);
});

test('no tool names a game in code: a default comes from studio.json, a game from the command line', () => {
  const tools = join(ROOT, 'tools');
  const code = files(tools, n => n.endsWith('.mjs') || n.endsWith('.mts')).filter(f => !f.startsWith('manuscripts/'));
  const hits = code.flatMap(f => {
    const text = readFileSync(join(tools, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    return /starter|['"`/]projects\//.test(text) ? [`tools/${f}`] : [];
  });
  assert.deepEqual(hits, []);
});

test('no tool names an item or a species of the fixture game in code', () => {
  const tools = join(ROOT, 'tools');
  const { stored } = readProject(FIXTURE_GAME);
  const ids = [...(stored.items ?? []), ...(stored.species ?? [])].map((e: { id: string }) => e.id);
  assert.ok(ids.length > 10);
  const code = files(tools, n => n.endsWith('.mjs') || n.endsWith('.mts')).filter(f => !f.startsWith('manuscripts/'));
  const hits = code.flatMap(f => {
    const text = readFileSync(join(tools, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    return ids.filter(id => text.includes(`'${id}'`) || text.includes(`"${id}"`)).map(id => `tools/${f}: ${id}`);
  });
  assert.deepEqual(hits, []);
});

test('the studio page opens the game the address names and lists the games the server knows', () => {
  const main = readFileSync(join(ROOT, 'src', 'app', 'main.ts'), 'utf8');
  assert.match(main, /chooseGame\(window\.location\.search, index\)/);
  assert.match(readFileSync(join(ROOT, 'src', 'app', 'games.ts'), 'utf8'), /URLSearchParams\(search\)\.get\('game'\) \?\? index\.default/);
  assert.match(main, /fetchChecked\('\.\/games\/index\.json'/);
  assert.ok(readFileSync(join(ROOT, 'index.html'), 'utf8').includes('id="game-picker"'));
  assert.ok(statSync(gamesRoot).isDirectory());
});

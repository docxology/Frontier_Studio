// Cairnpost's own build: it makes every data file of the game from the compact description beside it, so the game can
// be made again byte for byte. It writes
//
//   - project.json (the tileset and its atlas block, items, flags, tasks and events),
//   - the three maps in maps/, painted by maps.mjs,
//   - strings/es.json, made from the translations kept beside each English line (text.mjs).
//
// The tile atlas is drawn by draw-tiles.mjs; the build reads the atlas block from that drawing, so the project and the
// picture cannot disagree. There is no species, move, encounter table or starting party: nothing here fights. The
// project lists `species` and `moves` as empty because the format requires the two lists, not because it needs content.
//
//   node games/cairnpost/build/build.mjs            write the files
//   node games/cairnpost/build/build.mjs --check    say which files differ from a fresh build; exit 1 when any does
//   node games/cairnpost/build/build.mjs --ascii    print the maps as character pictures
//
// Running it twice changes nothing. The build fails with every problem it finds, naming each: a project that does not
// validate, a studio warning, a place that cannot be walked to, a line with no translation, a letter the font lacks.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeMap, formatMap } from '../../../src/content/map.ts';
import { validateProject } from '../../../src/content/project.ts';
import { stringKeys } from '../../../src/content/strings.ts';
import { warnings } from '../../../src/studio/problems.ts';
import { tileKinds, worldFromMap } from '../../../src/world/authored.ts';
import { generatorNames } from '../../../src/world/generators/index.ts';
import { canStepTo } from '../../../src/world/heights.ts';
import { solidAt } from '../../../src/world/map.ts';
import { isMain, requireNode } from '../../../tools/lib.mjs';
import { EVENTS, FLAGS, ITEMS, TASKS } from './content.mjs';
import { drawAtlas } from './draw-tiles.mjs';
import { LOWPOST } from './layout.mjs';
import { NONE, buildMaps } from './maps.mjs';
import { KIND, KINDS } from './tileset.mjs';
import { OTHERS, missingGlyphs, translated } from './text.mjs';

/** The game folder this build belongs to: the one above build/. */
const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MAP_NAMES = ['lowpost', 'terraces', 'stair'];

// ---- A formatter that keeps the file's shape: one entry to a line ---------------------------------------

const inline = v => {
  if (Array.isArray(v)) return v.length === 0 ? '[]' : `[${v.map(inline).join(', ')}]`;
  if (v !== null && typeof v === 'object') {
    const keys = Object.keys(v);
    return keys.length === 0 ? '{}' : `{ ${keys.map(k => `${JSON.stringify(k)}: ${inline(v[k])}`).join(', ')} }`;
  }
  return JSON.stringify(v);
};

const isCell = v => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).join() === 'name,col,row';

/** The project as text: objects one key to a line, entries of a list one to a line when they fit, atlas cells one atlas row to a line. */
export function formatProject(value) {
  const lines = (v, depth, limit) => {
    const pad = '  '.repeat(depth);
    const flat = inline(v);
    if (v === null || typeof v !== 'object' || flat.length <= limit) return flat;
    if (Array.isArray(v)) {
      if (v.length > 0 && v.every(isCell)) {
        const rows = [];
        for (const cell of v) {
          if (rows.length === 0 || rows[rows.length - 1].row !== cell.row) rows.push({ row: cell.row, cells: [] });
          rows[rows.length - 1].cells.push(inline(cell));
        }
        return `[\n${rows.map(r => `${pad}  ${r.cells.join(', ')}`).join(',\n')}\n${pad}]`;
      }
      return `[\n${v.map(x => `${pad}  ${lines(x, depth + 1, depth === 1 ? 420 : 170)}`).join(',\n')}\n${pad}]`;
    }
    return `{\n${Object.keys(v).map(k => `${pad}  ${JSON.stringify(k)}: ${lines(v[k], depth + 1, 110)}`).join(',\n')}\n${pad}}`;
  };
  return lines(value, 0, -1) + '\n';
}

// ---- The project -------------------------------------------------------------------------------------------

/** The whole project.json, as data. */
export function buildProject() {
  const { spec } = drawAtlas(KINDS);
  return {
    format: 2,
    id: 'cairnpost',
    name: 'Cairnpost',
    languages: { default: 'en', others: OTHERS },
    world: { maps: MAP_NAMES, start: { map: 'lowpost', x: LOWPOST.start[0], y: LOWPOST.start[1] } },
    tilesets: [{ id: 'cairnpost', kinds: KINDS, atlas: spec }],
    player: { sprite: 'runner' },
    moves: [],
    species: [],
    items: ITEMS,
    flags: FLAGS,
    tasks: TASKS,
    events: EVENTS,
  };
}

// ---- Checks that a built game can be walked ------------------------------------------------------------------

/** Entities that stand in a way until a script moves them; the walk check does not count them as obstacles. */
const MOVABLE = ['ridge-gate', 'terrace-gate', 'summit-gate'];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** The tiles a walker can reach from (sx, sy), as 'x,y' strings; entities in `blocking` stop it. */
export function reachable(world, sx, sy, blocking = []) {
  const blocked = new Set(blocking.map(e => `${e.x},${e.y}`));
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const [nx, ny] = [x + dx, y + dy];
      const key = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height || seen.has(key) || solidAt(world, nx, ny) || blocked.has(key) || !canStepTo(world, x, y, nx, ny)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

/** Sentences about anything the maps promise and cannot keep: unreachable entities, beacons, warps and arrivals. */
export function walkabilityProblems(project, files) {
  const problems = [];
  const kindDefs = project.tilesets[0].kinds;
  const worlds = Object.fromEntries(project.world.maps.map(name => [name, worldFromMap(decodeMap(files[name], { kinds: kindDefs.length }), tileKinds(kindDefs), { x: 0, y: 0 })]));
  for (const [name, file] of Object.entries(files)) {
    const entities = file.entities ?? [];
    const blocking = entities.filter(e => (e.blocks ?? e.kind !== 'item') && !MOVABLE.includes(e.id));
    const arrivals = [];
    for (const other of Object.values(files)) for (const w of other.warps ?? []) if (w.to.map === name && other.name !== name) arrivals.push([w.to.x, w.to.y]);
    if (name === project.world.start.map) arrivals.push([project.world.start.x, project.world.start.y]);
    if (arrivals.length === 0) {
      problems.push(`${name}: no warp leads here`);
      continue;
    }
    const reach = new Set();
    for (const [x, y] of arrivals) for (const k of reachable(worlds[name], x, y, blocking)) reach.add(k);
    const can = (x, y) => reach.has(`${x},${y}`);
    const touches = (x, y) => can(x, y) || DIRS.some(([dx, dy]) => can(x + dx, y + dy));
    for (const e of entities) if (!touches(e.x, e.y)) problems.push(`${name}: nothing can reach the tile next to '${e.id}' (${e.x}, ${e.y})`);
    for (const w of file.warps ?? []) if (!can(w.x, w.y)) problems.push(`${name}: the warp at (${w.x}, ${w.y}) cannot be reached`);
    const world = worlds[name];
    for (let i = 0; i < world.tiles.length; i++) {
      if (world.kinds[world.tiles[i]].key !== 'beacon') continue;
      const x = i % world.width;
      const y = Math.floor(i / world.width);
      if (!can(x, y)) problems.push(`${name}: the beacon at (${x}, ${y}) cannot be reached`);
    }
  }
  return problems;
}

/** A character picture of a canvas, for looking at while building. */
export function ascii(canvas) {
  const chars = { heath: '.', track: ',', scree: ':', slate: '_', tarn: '~', crag: '#', beacon: 'B', parapet: '=', 'post-i': '1', 'post-ii': '2', 'post-iii': '3', 'mural-bell': 'b', 'mural-star': 's', 'mural-leaf': 'l' };
  const char = Object.fromEntries(Object.entries(KIND).map(([key, i]) => [i, chars[key]]));
  const rows = [];
  for (let y = 0; y < canvas.height; y++) {
    let row = '';
    for (let x = 0; x < canvas.width; x++) {
      const i = y * canvas.width + x;
      const entity = canvas.entities.find(e => e.x === x && e.y === y);
      if (entity) row += entity.kind === 'sign' ? 'S' : entity.kind === 'person' ? 'P' : entity.kind === 'gate' ? 'G' : entity.kind === 'lamp' ? 'L' : 'e';
      else if (canvas.warps.some(w => w.x === x && w.y === y)) row += '>';
      else row += char[canvas.objects[i] !== NONE ? canvas.objects[i] : canvas.ground[i]];
    }
    rows.push(row);
  }
  return rows.join('\n');
}

// ---- The build ------------------------------------------------------------------------------------------------------

/**
 * Every file this build owns, as `{ path relative to the game folder: text }`, plus the painted canvases. Nothing is
 * written. Throws a sentence listing every problem when the result is not a valid, walkable, fully translated project.
 */
export function buildCairnpost() {
  const project = buildProject();
  const canvases = buildMaps();
  const files = Object.fromEntries(Object.entries(canvases).map(([name, canvas]) => [name, canvas.file()]));
  const problems = [];
  for (const p of validateProject(project, generatorNames(), files)) problems.push(`${p.path || '(root)'}: ${p.message}`);
  if (problems.length === 0) {
    problems.push(...walkabilityProblems(project, files));
    for (const w of warnings(project, files)) problems.push(`warning ${w.path}: ${w.message}`);
  }

  const tables = Object.fromEntries(OTHERS.map(code => [code, {}]));
  for (const { key, text } of stringKeys(project, files)) {
    for (const code of OTHERS) {
      const t = translated(text, code);
      if (t === undefined) problems.push(`no ${code} text for ${key}: ${text}`);
      else {
        tables[code][key] = t;
        const bad = missingGlyphs(t);
        if (bad.length > 0) problems.push(`${code} text for ${key} has letters the font lacks (${bad.join(' ')})`);
      }
    }
    const bad = missingGlyphs(text);
    if (bad.length > 0) problems.push(`English text for ${key} has letters the font lacks (${bad.join(' ')})`);
  }
  if (problems.length > 0) throw new Error(`Cairnpost does not build:\n${problems.map(p => `  ${p}`).join('\n')}`);

  const out = { 'project.json': formatProject(project) };
  for (const code of OTHERS) out[`strings/${code}.json`] = JSON.stringify(tables[code], null, 2) + '\n';
  for (const [name, file] of Object.entries(files)) out[`maps/${name}.json`] = formatMap(file);
  return { files: out, canvases, project };
}

if (isMain(import.meta.url)) {
  requireNode();
  const flag = process.argv[2];
  const built = buildCairnpost();
  if (flag === '--ascii') {
    for (const [name, canvas] of Object.entries(built.canvases)) console.log(`\n== ${name} (${canvas.width}x${canvas.height})\n${ascii(canvas)}`);
  } else if (flag === '--check') {
    const differing = Object.entries(built.files).filter(([rel, text]) => !existsSync(join(GAME, rel)) || readFileSync(join(GAME, rel), 'utf8') !== text).map(([rel]) => rel);
    if (differing.length > 0) {
      console.error(`These files differ from a fresh build; run node games/cairnpost/build/build.mjs:\n${differing.map(f => `  ${f}`).join('\n')}`);
      process.exit(1);
    }
    console.log(`cairnpost matches a fresh build (${Object.keys(built.files).length} files)`);
  } else if (flag === undefined) {
    for (const [rel, text] of Object.entries(built.files)) {
      const file = join(GAME, rel);
      mkdirSync(dirname(file), { recursive: true });
      if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
        writeFileSync(file, text);
        console.log(`wrote ${rel}`);
      }
    }
    console.log('cairnpost is up to date');
  } else {
    console.error(`unknown option ${flag}; use --check or --ascii, or none to write`);
    process.exit(2);
  }
}

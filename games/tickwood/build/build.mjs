// Tickwood's own build: it makes every data file of the game from the compact description beside it, so the game can be
// made again byte for byte. It writes
//
//   - project.json (the tileset and its atlas block, moves, creatures, items, encounter tables, flags, tasks, events,
//     the reveal tuning and the start), from tileset.mjs and content.mjs,
//   - the five maps in maps/, painted by maps.mjs,
//   - strings/es.json and strings/fr.json, made from the translations kept beside each English line (text.mjs); fr.json also
//     carries the French words of the engine's own interface (interface.mjs).
//
// The tile atlas is drawn by draw-tiles.mjs; the build reads the atlas block from that drawing, so the project and the
// picture cannot disagree.
//
//   node games/tickwood/build/build.mjs            write the files
//   node games/tickwood/build/build.mjs --check    say which files differ from a fresh build; exit 1 when any does
//   node games/tickwood/build/build.mjs --ascii    print the maps as character pictures
//
// Running it twice changes nothing. The build fails with every problem it finds, naming each: a project that does not
// validate, a studio warning, a place that cannot be walked to, a line with no translation, a letter the font lacks.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatMap } from '../../../src/content/map.ts';
import { validateProject } from '../../../src/content/project.ts';
import { stringKeys } from '../../../src/content/strings.ts';
import { warnings } from '../../../src/studio/problems.ts';
import { generatorNames } from '../../../src/world/generators/index.ts';
import { isMain, requireNode } from '../../../tools/lib.mjs';
import { ENCOUNTERS, EVENTS, FLAGS, ITEMS, MOVES, SPECIES, TASKS } from './content.mjs';
import { drawAtlas } from './draw-tiles.mjs';
import { HOLLOW } from './layout.mjs';
import { buildMaps } from './maps.mjs';
import { ascii, reachable, worldOf } from './paint.mjs';
import { KINDS } from './tileset.mjs';
import { checkInterfaceStrings, interfaceKeys, missingInterfaceStrings } from '../../../src/ui/strings.ts';
import { INTERFACE_FR } from './interface.mjs';
import { OTHERS, missingGlyphs, translated } from './text.mjs';

/** The game folder this build belongs to: the one above build/. */
const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MAP_NAMES = ['hollow', 'plan-court', 'shoulder-garden', 'eye-halls', 'escapement'];

/** The reveal curves of this game: stages come a little earlier, the air clears sooner, and a change of detail is an ordered dither. */
export const REVEAL = {
  stages: { sketch: 0.12, mono: 0.38, spectrum: 0.58, metallic: 0.82 },
  texels: { from: 0, to: 0.38 },
  mist: { from: 0, to: 0.42 },
  saturation: { from: 0.28, to: 0.52 },
  hue: { from: 0.58, to: 0.8 },
  metallic: { from: 0.82, to: 1 },
  sightCapOffset: 0.004,
  detail: 'dither',
};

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
    id: 'tickwood',
    name: 'Tickwood',
    languages: { default: 'en', others: OTHERS },
    world: { maps: MAP_NAMES, start: { map: 'hollow', x: HOLLOW.start[0], y: HOLLOW.start[1] } },
    tilesets: [{ id: 'tickwood', kinds: KINDS, atlas: spec }],
    player: { sprite: 'wanderer' },
    moves: MOVES,
    species: SPECIES,
    items: ITEMS,
    encounters: ENCOUNTERS,
    reveal: REVEAL,
    start: { party: [{ species: 'paletick', level: 5 }, { species: 'cogsprout', level: 4 }] },
    flags: FLAGS,
    tasks: TASKS,
    events: EVENTS,
  };
}

// ---- Checks that a built game can be walked ----------------------------------------------------------------------

/** Entities that stand in a way until a script moves them; the walk check does not count them as obstacles. */
const MOVABLE = ['gatekeeper'];

/** Sentences about anything the maps promise and cannot keep: unreachable entities, beacons, warps and arrivals. */
export function walkabilityProblems(project, files) {
  const problems = [];
  const kindDefs = project.tilesets[0].kinds;
  const worlds = Object.fromEntries(project.world.maps.map(name => [name, worldOf(files[name], kindDefs)]));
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
    for (const [x, y] of arrivals) for (const k of reachable(worlds[name], name, file.warps ?? [], x, y, blocking)) reach.add(k);
    const can = (x, y) => reach.has(`${x},${y}`);
    const touches = (x, y) => can(x, y) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => can(x + dx, y + dy));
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

// ---- The build ------------------------------------------------------------------------------------------------------

/**
 * Every file this build owns, as `{ path relative to the game folder: text }`, plus the painted canvases. Nothing is
 * written. Throws a sentence listing every problem when the result is not a valid, walkable, fully translated project.
 */
export function buildTickwood() {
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
  // The engine's own words in French come first in the table, as they do in the English table of src/ui/strings.ts.
  const interfaceTables = { fr: INTERFACE_FR };
  tables.fr = { ...INTERFACE_FR, ...tables.fr };
  const known = new Set(interfaceKeys());
  for (const key of Object.keys(INTERFACE_FR)) if (!known.has(key)) problems.push(`interface.mjs has the key ${key}, which the engine does not have`);
  for (const { language, missing } of missingInterfaceStrings({ default: 'en', others: OTHERS }, tables)) if (missing.length > 0) problems.push(`no ${language} words for the interface keys ${missing.join(', ')}`);
  for (const p of checkInterfaceStrings(interfaceTables)) problems.push(`${p.path}: ${p.message}`);
  for (const [key, text] of Object.entries(INTERFACE_FR)) {
    const bad = missingGlyphs(text);
    if (bad.length > 0) problems.push(`French interface text for ${key} has letters the font lacks (${bad.join(' ')})`);
  }
  if (problems.length > 0) throw new Error(`Tickwood does not build:\n${problems.map(p => `  ${p}`).join('\n')}`);

  const out = { 'project.json': formatProject(project) };
  for (const code of OTHERS) out[`strings/${code}.json`] = JSON.stringify(tables[code], null, 2) + '\n';
  for (const [name, file] of Object.entries(files)) out[`maps/${name}.json`] = formatMap(file);
  return { files: out, canvases, project };
}

if (isMain(import.meta.url)) {
  requireNode();
  const flag = process.argv[2];
  const built = buildTickwood();
  if (flag === '--ascii') {
    for (const [name, canvas] of Object.entries(built.canvases)) console.log(`\n== ${name} (${canvas.width}x${canvas.height})\n${ascii(canvas)}`);
  } else if (flag === '--check') {
    const differing = Object.entries(built.files).filter(([rel, text]) => !existsSync(join(GAME, rel)) || readFileSync(join(GAME, rel), 'utf8') !== text).map(([rel]) => rel);
    if (differing.length > 0) {
      console.error(`These files differ from a fresh build; run node games/tickwood/build/build.mjs:\n${differing.map(f => `  ${f}`).join('\n')}`);
      process.exit(1);
    }
    console.log(`tickwood matches a fresh build (${Object.keys(built.files).length} files)`);
  } else if (flag === undefined) {
    for (const [rel, text] of Object.entries(built.files)) {
      const file = join(GAME, rel);
      mkdirSync(dirname(file), { recursive: true });
      if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
        writeFileSync(file, text);
        console.log(`wrote ${rel}`);
      }
    }
    console.log('tickwood is up to date');
  } else {
    console.error(`unknown option ${flag}; use --check or --ascii, or none to write`);
    process.exit(2);
  }
}

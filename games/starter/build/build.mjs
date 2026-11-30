// The starter's own build: it makes the new part of the game in this folder from a compact description, so it can be made again
// byte for byte. The hand-made part (the hut, the meadow's tiles and its people, the first five creatures,
// the tileset and its art) is read from the files and kept; this tool adds to it:
//
//   - the maps reedway, lanternford, cinderstair and glasswell, painted by maps.mjs,
//   - the two warps on the meadow's road ends that lead to them,
//   - the rules (the game's balance), the moves, creatures, items, encounter tables, flags, tasks and events of content.mjs,
//   - strings/es.json, made from the Spanish kept beside each English line (spanish.mjs).
//
//   node games/starter/build/build.mjs            write the files
//   node games/starter/build/build.mjs --check    say which files differ from a fresh build; exit 1 when any does
//   node games/starter/build/build.mjs --ascii    print the new maps as character pictures
//
// Running it twice changes nothing. Entries of project.json that this tool owns (the ids in OWNED of
// content.mjs) are replaced; every other entry stays as the file has it.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatMap } from '../../../src/content/map.ts';
import { stringKeys } from '../../../src/content/strings.ts';
import { validateProject } from '../../../src/content/project.ts';
import { warnings } from '../../../src/studio/problems.ts';
import { generatorNames } from '../../../src/world/generators/index.ts';
import { isMain, requireNode } from '../../../tools/lib.mjs';
import { ENCOUNTERS, EVENTS, FLAGS, ITEMS, MOVES, OWNED, RULES, SPECIES, TASKS } from './content.mjs';
import { MEADOW_WARPS, buildMaps } from './maps.mjs';
import { ascii, reachableTiles, worldOf } from './paint.mjs';
import { spanishFor } from './spanish.mjs';

/** The game folder this build belongs to: the one above build/. */
const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
export const NEW_MAPS = ['reedway', 'lanternford', 'cinderstair', 'glasswell'];

// ---- A formatter that keeps the file's look: one entry to a line ----------------------------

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
    const keys = Object.keys(v);
    return `{\n${keys.map(k => `${pad}  ${JSON.stringify(k)}: ${lines(v[k], depth + 1, 110)}`).join(',\n')}\n${pad}}`;
  };
  return lines(value, 0, -1) + '\n';
}

// ---- Putting the new part into the project -----------------------------------------------------

const replacing = (list = [], owned, idOf, added) => [...list.filter(e => !owned.includes(idOf(e))), ...added];

/** The project with this tool's entries put in place of any it wrote before. */
export function withNewContent(base) {
  const project = structuredClone(base);
  project.world = { ...project.world, maps: [...project.world.maps.filter(m => !NEW_MAPS.includes(m)), ...NEW_MAPS] };
  project.moves = replacing(project.moves, OWNED.moves, m => m.id, MOVES);
  project.species = replacing(project.species, OWNED.species, s => s.id, SPECIES);
  project.items = replacing(project.items, OWNED.items, i => i.id, ITEMS);
  project.encounters = replacing(project.encounters, OWNED.encounters, e => e.zone, ENCOUNTERS);
  project.rules = { ...RULES };
  project.flags = replacing(project.flags, OWNED.flags, f => f.id, FLAGS);
  project.tasks = replacing(project.tasks, OWNED.tasks, t => t.id, TASKS);
  project.events = replacing(project.events, OWNED.events, e => e.id, EVENTS);
  return project;
}

/** The meadow file with its two new warps, after the hut's. */
function withMeadowWarps(meadow) {
  const kept = (meadow.warps ?? []).filter(w => !MEADOW_WARPS.some(n => n.x === w.x && n.y === w.y));
  return { ...meadow, warps: [...kept, ...MEADOW_WARPS] };
}

// ---- Checks that a built game can be walked ----------------------------------------------------

/** Sentences about anything the new maps promise and cannot keep: unreachable entities, beacons, warps and arrivals. */
export function walkabilityProblems(project, files) {
  const problems = [];
  const kindDefs = project.tilesets[0].kinds;
  const maps = {};
  for (const name of project.world.maps) maps[name] = { file: files[name], world: worldOf(files[name], kindDefs) };
  // A person who stands in the way and is hidden once spoken to is not an obstacle for the check.
  const MOVABLE = ['gate-warden'];
  for (const [name, { file, world }] of Object.entries(maps)) {
    const entities = file.entities ?? [];
    const blocking = entities.filter(e => (e.blocks ?? e.kind !== 'item') && !MOVABLE.includes(e.id));
    const arrivals = [];
    for (const [other, o] of Object.entries(maps)) for (const w of o.file.warps ?? []) if (w.to.map === name) arrivals.push([w.to.x, w.to.y]);
    if (name === project.world.start.map) arrivals.push([project.world.start.x, project.world.start.y]);
    if (arrivals.length === 0) {
      problems.push(`${name}: no warp leads here`);
      continue;
    }
    const reach = new Set();
    for (const [x, y] of arrivals) for (const k of reachableTiles(world, x, y, blocking)) reach.add(k);
    const can = (x, y) => reach.has(`${x},${y}`);
    const touches = (x, y) => can(x, y) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => can(x + dx, y + dy));
    for (const e of entities) if (!touches(e.x, e.y)) problems.push(`${name}: nothing can reach the tile next to '${e.id}' (${e.x}, ${e.y})`);
    for (const w of file.warps ?? []) if (!can(w.x, w.y)) problems.push(`${name}: the warp at (${w.x}, ${w.y}) cannot be reached`);
    const decoded = world;
    for (let i = 0; i < decoded.tiles.length; i++) {
      if (decoded.kinds[decoded.tiles[i]].key !== 'beacon') continue;
      const x = i % decoded.width;
      const y = Math.floor(i / decoded.width);
      if (!can(x, y)) problems.push(`${name}: the beacon at (${x}, ${y}) cannot be reached`);
    }
  }
  return problems;
}

// ---- The build -----------------------------------------------------------------------------------

const readJson = rel => JSON.parse(readFileSync(join(GAME, rel), 'utf8'));

/**
 * Every file this tool owns, as `{ path relative to the game folder: text }`, plus the painted canvases. Nothing is written.
 * Throws a sentence listing every problem when the result is not a valid, walkable, fully translated project.
 */
export function buildStarter() {
  const base = readJson('project.json');
  const project = withNewContent(base);
  const canvases = buildMaps();
  const files = {};
  for (const [name, canvas] of Object.entries(canvases)) files[name] = canvas.file();
  files.meadow = withMeadowWarps(readJson('maps/meadow.json'));
  files.hut = readJson('maps/hut.json');

  const problems = [];
  for (const p of validateProject(project, generatorNames(), files)) problems.push(`${p.path || '(root)'}: ${p.message}`);
  problems.push(...walkabilityProblems(project, files));
  for (const w of warnings(project, files)) problems.push(`warning ${w.path}: ${w.message}`);

  // The Spanish table: a text for every key, from the English that stands there.
  const es = {};
  const missing = [];
  for (const { key, text } of stringKeys(project, files)) {
    const spanish = spanishFor(text);
    if (spanish === undefined) missing.push(`${key}: ${text}`);
    else es[key] = spanish;
  }
  if (missing.length > 0) problems.push(...missing.map(m => `no Spanish for ${m}`));
  if (problems.length > 0) throw new Error(`The starter does not build:\n${problems.map(p => `  ${p}`).join('\n')}`);

  const out = { 'project.json': formatProject(project), 'strings/es.json': JSON.stringify(es, null, 2) + '\n' };
  for (const [name, file] of Object.entries(files)) if (name !== 'hut') out[`maps/${name}.json`] = formatMap(file);
  return { files: out, canvases, project };
}

if (isMain(import.meta.url)) {
  requireNode();
  const flag = process.argv[2];
  const built = buildStarter();
  if (flag === '--ascii') {
    for (const [name, canvas] of Object.entries(built.canvases)) console.log(`\n== ${name} (${canvas.width}x${canvas.height})\n${ascii(canvas)}`);
  } else if (flag === '--check') {
    const differing = Object.entries(built.files).filter(([rel, text]) => !existsSync(join(GAME, rel)) || readFileSync(join(GAME, rel), 'utf8') !== text).map(([rel]) => rel);
    if (differing.length > 0) {
      console.error(`These files differ from a fresh build; run node games/starter/build/build.mjs:\n${differing.map(f => `  ${f}`).join('\n')}`);
      process.exit(1);
    }
    console.log(`the starter matches a fresh build (${Object.keys(built.files).length} files)`);
  } else if (flag === undefined) {
    for (const [rel, text] of Object.entries(built.files)) {
      const file = join(GAME, rel);
      mkdirSync(dirname(file), { recursive: true });
      if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
        writeFileSync(file, text);
        console.log(`wrote ${rel}`);
      }
    }
    console.log('the starter is up to date');
  } else {
    console.error(`unknown option ${flag}; use --check or --ascii, or none to write`);
    process.exit(2);
  }
}

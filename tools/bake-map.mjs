// Runs a world generator and writes the result as a map file, so a generated world can
// become an authored one.
//
//   node tools/bake-map.mjs --game starter --name meadow --generator sample --seed 20261124 \
//        --width 60 --height 36 --region Fernreach:128 --region Tarnwater:208 --region Emberlow:24
//   node tools/bake-map.mjs --from path/to/project.json --name meadow --out path/to/meadow.json
//
// The options of the generator come from --from (a project whose world is generated; older
// formats are migrated first) or from the flags, and flags win. The map goes to
// <game>/maps/<name>.json unless --out says otherwise; the game is a folder or an id, and without --game it is the
// default game of studio.json. --tileset names the tileset
// the map uses (default 'frontier', the built-in kinds). The start tile of the generated world
// is printed, for the project's `world.start`.
//
// Entities are authored by hand, not generated. When the map file being written already exists,
// its `entities` list is carried into the new file unchanged, so baking again never drops them;
// bake() itself takes them as `entities`. The same goes for the encounter layer (painted by
// tools/paint-encounters.mjs): an existing file's zones are carried over when the size is
// unchanged, and bake() takes them as `encounters`, a decoded layer. So are the `heights` (wall heights and ground
// levels, painted in the Maps workshop): an existing file's are carried over when the size is unchanged (bake() takes
// them as `heights`, `{ walls?, ground? }` as decoded arrays), and a changed size says they were dropped. Warps are hand-written too and are
// carried over the same way (bake() takes them as `warps`), and so are the objects an author placed on
// top of the generated ones, such as the door and the stones around it (`stamps`: {x, y, kind} cells of
// the objects layer, which `handPlaced` finds by comparing an existing file with a fresh bake).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { formatMap, encodeMap, decodeMap } from '../src/content/map.ts';
import { migrate } from '../src/content/migrate.ts';
import { GENERATED_UNDER, generateWorld } from '../src/world/generators/index.ts';
import { mapFromWorld } from '../src/world/authored.ts';
import { DEFAULT_TILESET_ID } from '../src/world/tiles.ts';
import { resolveGame } from './games.mjs';
import { isMain, requireNode } from './lib.mjs';

/** Which ground a generated object stands on in the baked map. */
export const UNDER = GENERATED_UNDER;

/** The baked map file (as an object) and the world's start tile. */
export function bake({ generator, seed, width, height, regions, name, tileset = DEFAULT_TILESET_ID, entities, encounters, warps, stamps, heights }) {
  const world = generateWorld(generator, seed, { width, height, regions });
  const source = mapFromWorld(world, UNDER);
  const zones = encounters && encounters.length === source.encounters.length ? { encounters } : {};
  for (const { x, y, kind } of stamps ?? []) if (x < source.width && y < source.height) source.objects[y * source.width + x] = kind;
  const cells = source.width * source.height;
  const kept = {
    ...(heights?.walls && heights.walls.length === cells ? { wallHeights: heights.walls } : {}),
    ...(heights?.ground && heights.ground.length === cells ? { groundLevels: heights.ground } : {}),
  };
  const file = encodeMap({ ...source, ...zones, ...kept, name, tileset, generated: { generator, seed }, regionIds: source.regionIds, ...(entities && entities.length > 0 ? { entities } : {}), ...(warps && warps.length > 0 ? { warps } : {}) });
  return { file, start: { x: Math.floor(world.spawn.x), y: Math.floor(world.spawn.y) } };
}

/** The cells of an existing baked map file's objects layer that differ from a fresh bake of the same world: what an author placed by hand. */
export function handPlaced(existing) {
  const { generator, seed } = existing.generated;
  const fresh = decodeMap(bake({ generator, seed, width: existing.width, height: existing.height, regions: existing.regions, name: existing.name, tileset: existing.tileset }).file);
  const mine = decodeMap(existing);
  const out = [];
  mine.objects.forEach((kind, i) => {
    if (kind !== fresh.objects[i]) out.push({ x: i % mine.width, y: Math.floor(i / mine.width), kind });
  });
  return out;
}

/**
 * Bake `params` over an existing map file (or none): the hand-made parts of the old file (entities, encounter zones,
 * warps, hand-placed objects, heights) are carried into the new one where they still fit. Returns the new file, the start
 * tile and the sentences to print about what was kept or dropped.
 */
export function bakeOver(params, existing) {
  const notes = [];
  const kept = existing?.entities;
  const zones = existing ? decodeMap(existing).encounters : undefined;
  const warps = existing?.warps;
  const stamps = existing?.generated ? handPlaced(existing) : [];
  // Heights are authored by hand, in the Maps workshop: carry the parts that still fit the size.
  const decoded = existing ? decodeMap(existing) : undefined;
  const sameSize = decoded !== undefined && decoded.width === params.width && decoded.height === params.height;
  const heights = sameSize ? { walls: decoded.wallHeights, ground: decoded.groundLevels } : undefined;
  const result = bake({ ...params, entities: kept, encounters: zones, warps, stamps, heights });
  if (kept?.length) notes.push(`kept ${kept.length} hand-added entit${kept.length === 1 ? 'y' : 'ies'} from the existing file`);
  if (warps?.length) notes.push(`kept ${warps.length} warp${warps.length === 1 ? '' : 's'} and ${stamps.length} hand-placed object${stamps.length === 1 ? '' : 's'} from the existing file`);
  if (heights?.walls || heights?.ground) notes.push(`kept the ${[heights.walls && 'wall heights', heights.ground && 'ground levels'].filter(Boolean).join(' and ')} from the existing file`);
  else if (decoded && (decoded.wallHeights || decoded.groundLevels)) notes.push(`dropped the heights of the existing file: its size (${decoded.width} by ${decoded.height}) is not the new ${params.width} by ${params.height}`);
  return { ...result, notes };
}

function options(argv) {
  const o = { regions: [] };
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (!flag.startsWith('--') || value === undefined) throw new Error(`expected --flag value, got '${flag}'`);
    const key = flag.slice(2);
    if (key === 'region') {
      const [rname, hue] = value.split(':');
      o.regions.push({ name: rname, hue: Number(hue) });
    } else o[key] = value;
  }
  return o;
}

if (isMain(import.meta.url)) {
  requireNode();
  const o = options(process.argv.slice(2));
  const base = o.from ? migrate(JSON.parse(readFileSync(resolve(o.from), 'utf8'))).world : {};
  if (o.from && !base.generator) throw new Error(`${o.from}: its world is not generated, so there is nothing to bake`);
  const params = {
    generator: o.generator ?? base.generator,
    seed: o.seed === undefined ? base.seed : Number(o.seed),
    width: o.width === undefined ? base.width : Number(o.width),
    height: o.height === undefined ? base.height : Number(o.height),
    regions: o.regions.length ? o.regions : base.regions,
    name: o.name,
    tileset: o.tileset,
  };
  for (const [k, v] of Object.entries(params)) if (k !== 'tileset' && (v === undefined || (typeof v === 'number' && Number.isNaN(v)))) throw new Error(`missing or bad --${k}`);
  const out = o.out ? resolve(o.out) : join(resolveGame(o.game, { required: false }).dir, 'maps', `${params.name}.json`);
  const existing = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : undefined;
  const { file, start, notes } = bakeOver(params, existing);
  for (const note of notes) console.log(note);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, formatMap(file));
  console.log(`wrote ${out}`);
  console.log(`start tile for world.start: { "map": "${params.name}", "x": ${start.x}, "y": ${start.y} }`);
}

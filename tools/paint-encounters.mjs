// Paints encounter zones onto a map's encounter layer: every tile whose ground is the
// named kind gets the zone id of its region (region 0 is zone 1, region 1 is zone 2, ...).
// Run again after re-baking the map; the result is the same each time.
//
//   node tools/paint-encounters.mjs --map <map> [--game <id>] [--kind tallgrass]
//
// The game is a folder or an id; without --game it is the default game of studio.json.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeMap, encodeMap, formatMap } from '../src/content/map.ts';
import { resolveGame } from './games.mjs';
import { isMain, requireNode } from './lib.mjs';

/** The map with zones painted: a decoded map in, a decoded map out. Tiles of other kinds keep zone 0. */
export function paintZones(map, kindId) {
  const encounters = new Uint8Array(map.ground.length);
  for (let i = 0; i < encounters.length; i++) if (map.ground[i] === kindId && map.objects[i] === 255) encounters[i] = map.regionIds[i] + 1;
  return { ...map, encounters };
}

if (isMain(import.meta.url)) {
  requireNode();
  const o = { kind: 'tallgrass' };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined) throw new Error(`expected --flag value, got '${argv[i]}'`);
    o[argv[i].slice(2)] = argv[i + 1];
  }
  if (o.map === undefined) throw new Error('--map <map> is needed: the map file to paint, by name.');
  const { dir } = resolveGame(o.game, { required: false });
  const project = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
  const file = join(dir, 'maps', `${o.map}.json`);
  const source = JSON.parse(readFileSync(file, 'utf8'));
  const tileset = project.tilesets.find(t => t.id === source.tileset);
  const kindId = tileset?.kinds.findIndex(k => k.key === o.kind);
  if (kindId === undefined || kindId < 0) throw new Error(`the tileset '${source.tileset}' has no tile kind '${o.kind}'`);
  const painted = paintZones(decodeMap(source, { kinds: tileset.kinds.length }), kindId);
  writeFileSync(file, formatMap(encodeMap(painted)));
  const counts = new Map();
  for (const z of painted.encounters) if (z) counts.set(z, (counts.get(z) ?? 0) + 1);
  console.log(`wrote ${file}: ` + [...counts].sort((a, b) => a[0] - b[0]).map(([z, n]) => `zone ${z}: ${n} tiles`).join(', '));
}

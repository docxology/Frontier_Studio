// Building the world a project describes: generated from its seed, or decoded from its
// map files. Booting a project and replaying a recording both go through here, so they
// can never build different worlds.

import { decodeMap } from '../content/map.ts';
import { type Project, isGenerated } from '../content/project.ts';
import { tileKinds, worldFromMap } from '../world/authored.ts';
import { generateWorld } from '../world/generators/index.ts';
import type { WorldMap } from '../world/map.ts';

/** Map files already read and parsed, keyed by the name the project lists (`maps/<name>.json`). */
export type MapFiles = Readonly<Record<string, unknown>>;

/** The world of a valid project. An authored world plays its start map; its other maps wait for warps. */
export function loadWorld(project: Project, maps: MapFiles = {}): WorldMap {
  const world = project.world;
  if (isGenerated(world)) return generateWorld(world.generator, world.seed, world);
  const file = Object.hasOwn(maps, world.start.map) ? maps[world.start.map] : undefined;
  if (file === undefined) throw new Error(`the map file maps/${world.start.map}.json was not supplied`);
  const tileset = (project.tilesets ?? []).find(t => isObject(file) && t.id === file.tileset);
  if (!tileset) throw new Error(`map '${world.start.map}' names a tileset the project does not have`);
  const map = decodeMap(file, { kinds: tileset.kinds.length });
  return worldFromMap(map, tileKinds(tileset.kinds), world.start);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

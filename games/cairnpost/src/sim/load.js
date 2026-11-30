// Building the world a project describes: generated from its seed, or decoded from its
// map files. Booting a project and replaying a recording both go through here, so they
// can never build different worlds.

import { decodeMap } from '../content/map.js';
import {               isGenerated } from '../content/project.js';
import { tileKinds, worldFromMap } from '../world/authored.js';
import { registerMaps } from './maps.js';
import {             attachStory, compileStory, storyOf } from './script.js';
import { generateWorld } from '../world/generators/index.js';
                                                

/** Map files already read and parsed, keyed by the name the project lists (`maps/<name>.json`). */
                                                         

/** One map file of an authored world, decoded and given its story. `start` is the tile the player is placed on when the map is the start map. */
function loadMap(project         , name        , file         , start                                            , startMap        )           {
  const tileset = (project.tilesets ?? []).find(t => isObject(file) && t.id === file.tileset);
  if (!tileset) throw new Error(`map '${name}' names a tileset the project does not have`);
  const map = decodeMap(file, { kinds: tileset.kinds.length });
  const loaded = worldFromMap(map, tileKinds(tileset.kinds), start);
  return attachStory(loaded, compileStory(project, loaded, name, startMap));
}

/**
 * The world of a valid project: the start map. An authored world also loads its other listed maps
 * that were supplied; they are reached through the start map's set (`registerMaps`), and a warp or a
 * script leads the player to them.
 */
export function loadWorld(project         , maps           = {})           {
  const world = project.world;
  if (isGenerated(world)) {
    const generated = generateWorld(world.generator, world.seed, world);
    return attachStory(generated, compileStory(project, generated, null));
  }
  const file = Object.hasOwn(maps, world.start.map) ? maps[world.start.map] : undefined;
  if (file === undefined) throw new Error(`the map file maps/${world.start.map}.json was not supplied`);
  const first = loadMap(project, world.start.map, file, world.start, world.start.map);
  const loaded                                                  = { [world.start.map]: { map: first, story: storyOf(first) } };
  for (const name of world.maps) {
    if (name === world.start.map || !Object.hasOwn(maps, name)) continue;
    // The player never starts on these: the tile only gives the map a spawn.
    const other = loadMap(project, name, maps[name], { x: 0, y: 0 }, world.start.map);
    loaded[name] = { map: other, story: storyOf(other) };
  }
  registerMaps({ start: world.start.map, maps: loaded });
  return first;
}

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);

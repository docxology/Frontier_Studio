// The references of warps, which need the whole project: the target map is one the project
// lists, the target tile lies inside it and can be stood on, and the tile a warp stands on can
// be walked onto. Called by `validateProject` once every map file has been checked on its own.

import { NO_OBJECT, decodeMap, validateMap } from './map.js';

                                                   

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A map file that is valid against its tileset, decoded, with whether each of its cells blocks walking. */
                 
                         
                          
                                                      
                                                                                                                                                       
 

function know(project                         , file         )               {
  if (!isObject(file) || typeof file.tileset !== 'string') return null;
  const tilesets = Array.isArray(project.tilesets) ? project.tilesets.filter(isObject) : [];
  const tileset = tilesets.find(t => t.id === file.tileset);
  const kinds = tileset && Array.isArray(tileset.kinds) ? tileset.kinds : undefined;
  if (!kinds || validateMap(file, { kinds: kinds.length }).length > 0) return null;
  const map = decodeMap(file, { kinds: kinds.length });
  return {
    width: map.width,
    height: map.height,
    blocked(x, y) {
      const cell = y * map.width + x;
      const kind = kinds[map.objects[cell] !== NO_OBJECT ? map.objects[cell]  : map.ground[cell] ];
      return map.collision[cell] === 1 || (map.collision[cell] === 0 && isObject(kind) && kind.solid === true);
    },
    warps: map.warps ?? [],
  };
}

/**
 * Report every warp whose target map is not listed in `world.maps`, whose target tile is outside
 * that map or blocked, or whose own tile is blocked. Paths read `maps/<name>.json#warps[i]...`.
 * A target map whose file is missing or invalid is reported where that file is checked.
 */
export function checkWarpTargets(project                         , files                                   , bad     )       {
  const world = project.world                           ;
  const listed = (Array.isArray(world.maps) ? world.maps : []).filter((n)              => typeof n === 'string');
  const known = new Map               ();
  for (const name of listed) {
    const k = Object.hasOwn(files, name) ? know(project, files[name]) : null;
    if (k) known.set(name, k);
  }
  for (const [name, here] of known) {
    here.warps.forEach((w, i) => {
      const at = `maps/${name}.json#warps[${i}]`;
      if (w.x < here.width && w.y < here.height && here.blocked(w.x, w.y)) bad(`${at}`, `the tile (${w.x}, ${w.y}) is blocked, so the player could never step onto this warp`);
      if (!listed.includes(w.to.map)) return bad(`${at}.to.map`, `no map named '${w.to.map}' is listed in world.maps`);
      const there = known.get(w.to.map);
      if (!there) return;
      if (w.to.x >= there.width) bad(`${at}.to.x`, `column ${w.to.x} is outside map '${w.to.map}', which is ${there.width} wide`);
      else if (w.to.y >= there.height) bad(`${at}.to.y`, `row ${w.to.y} is outside map '${w.to.map}', which is ${there.height} high`);
      else if (there.blocked(w.to.x, w.to.y)) bad(`${at}.to`, `(${w.to.x}, ${w.to.y}) in map '${w.to.map}' is blocked; the player could not stand there`);
    });
  }
}

/**
 * The maps a player can come to from the start map: through a map's `warps`, or a `warp` step
 * (with a `map`) of a project event or of an entity's script in a map already reached. Map files
 * that are not supplied or not valid lead nowhere.
 */
export function reachableMaps(start        , events         , files                                   )              {
  const arrays = (v         )            => (Array.isArray(v) ? v : []);
  const warpedTo = (steps         )           => arrays(steps).flatMap(s => (isObject(s) && s.do === 'warp' && typeof s.map === 'string' ? [s.map] : []));
  const fromEvents = new Map                  ();
  for (const e of arrays(events)) if (isObject(e)) fromEvents.set(typeof e.map === 'string' ? e.map : start, [...(fromEvents.get(typeof e.map === 'string' ? e.map : start) ?? []), ...warpedTo(e.steps)]);
  const seen = new Set        ([start]);
  for (const queue = [start]; queue.length > 0; ) {
    const name = queue.pop() ;
    const file = Object.hasOwn(files, name) ? files[name] : undefined;
    const leads = [...(fromEvents.get(name) ?? [])];
    if (isObject(file) && validateMap(file).length === 0) {
      for (const w of arrays(file.warps)) if (isObject(w) && isObject(w.to) && typeof w.to.map === 'string') leads.push(w.to.map);
      for (const e of arrays(file.entities)) if (isObject(e)) for (const c of arrays(e.script)) if (isObject(c)) leads.push(...warpedTo(c.steps));
    }
    for (const next of leads) if (!seen.has(next)) {
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

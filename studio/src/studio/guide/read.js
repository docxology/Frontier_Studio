// What the guide's checks read of a project, as small pure functions: plain data in, plain data out. Shared by the steps of every part
// of the tutorial (steps.ts, bigger.ts, ship.ts). Headless: no browser globals.

import { decodeMap, validateMap, NO_OBJECT,                 } from '../../content/map.js';
                                                            

export const isRecord = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
export const list = (v         )            => (Array.isArray(v) ? v : []);
export const result = (missing                   )              => ({ done: missing.length === 0, missing });

/** The start map decoded, with the index of the tile kind each key names; null when the project has no readable start map. */
export function startMap(c              )                                                                                                                        {
  const v = c.value;
  if (!isRecord(v) || !isRecord(v.world) || !isRecord(v.world.start) || typeof v.world.start.map !== 'string') return null;
  const file = c.maps[v.world.start.map];
  const tileset = list(v.tilesets).find(t => isRecord(t) && isRecord(file) && t.id === file.tileset);
  if (!isRecord(tileset) || !Array.isArray(tileset.kinds)) return null;
  if (validateMap(file, { kinds: tileset.kinds.length }).length > 0) return null;
  const map = decodeMap(file, { kinds: tileset.kinds.length });
  const keys = tileset.kinds.map(k => (isRecord(k) ? k.key : undefined));
  return { map, kind: key => keys.indexOf(key), start: { x: Number(v.world.start.x), y: Number(v.world.start.y) } };
}

/** The kind at a tile: what stands on it, else the ground. */
export const kindAt = (m            , x        , y        )         => (m.objects[y * m.width + x] !== NO_OBJECT ? m.objects[y * m.width + x]  : m.ground[y * m.width + x] );

export const tiles = (m            , kind        )                             => {
  const out                             = [];
  if (kind < 0) return out;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (kindAt(m, x, y) === kind) out.push({ x, y });
  return out;
};

export const countOf = (v         , key        )         => (isRecord(v) ? list(v[key]).length : 0);

/** The creature the guide gives the player to begin with: the first species of the game. */
export const firstSpecies = (v         )                => {
  const species = isRecord(v) ? list(v.species).filter(isRecord) : [];
  const id = species[0]?.id;
  return typeof id === 'string' ? id : null;
};

export const partyOf = (v         )            => (isRecord(v) && isRecord(v.start) ? list(v.start.party) : []);

/** The maps the world lists, and the one the game starts on; null for a world with no listed maps. */
export function worldMaps(v         )                                                                       {
  if (!isRecord(v) || !isRecord(v.world) || !Array.isArray(v.world.maps) || !isRecord(v.world.start) || typeof v.world.start.map !== 'string') return null;
  return { names: v.world.maps.filter((m)              => typeof m === 'string'), start: v.world.start.map };
}

/** The entities and warps of a map file, as records. */
export const entitiesOf = (file         )                            => (isRecord(file) ? list(file.entities).filter(isRecord) : []);
export const warpsOf = (file         )                            => (isRecord(file) ? list(file.warps).filter(isRecord) : []);

/** Every step an entity's script can run, across its cases. */
export const scriptSteps = (entity                         )                            => list(entity.script).filter(isRecord).flatMap(c => list(c.steps).filter(isRecord));

/** Every entity of every listed map, with the map it stands on. */
export function everyEntity(c              )                                                                       {
  const world = worldMaps(c.value);
  return (world?.names ?? []).flatMap(map => entitiesOf(c.maps[map]).map(entity => ({ map, entity })));
}

/** The ids the project declares as flags or counters. */
export const declaredFlags = (v         )           => (isRecord(v) ? list(v.flags).filter(isRecord).map(f => String(f.id)) : []);

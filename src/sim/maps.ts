// A game is many maps. Each map keeps its own exploration, lit beacons, things, crossing
// bookkeeping and scripts (a `MapSlot`); the game state's `map`, `field`, `litBeacons`,
// `entities`, `watch` and `story` are those of the map being played, the very same objects as in
// that map's slot, so everything that reads `state.map` and friends (all three views, the tools,
// the step) works on whichever map is current without knowing there are others. `switchMap`
// re-points them. Warps (src/world/warps.ts) and the script `warp` step both come through it.

import type { Runner } from './flags.ts';
import type { RevealTuning } from '../reveal/reveal.ts';
import { type Entity, type Facing, FACING_ANGLE, createEntities } from '../world/entities.ts';
import { type ExplorationField, createField } from '../world/exploration.ts';
import type { WorldMap } from '../world/map.ts';
import { isWalkStep, warpAt } from '../world/warps.ts';
import { createWatch } from './events.ts';
import type { Story } from './script.ts';
import { setLook } from './staging.ts';
import type { GameState, Watch } from './state.ts';

/** One map of the game with everything the player changes in it. */
export interface MapSlot {
  readonly map: WorldMap;
  /** The scripts of this map's entities and events; the story the state carries while this map is current. */
  readonly story: Story;
  readonly field: ExplorationField;
  readonly entities: Entity[];
  readonly watch: Watch;
  readonly litBeacons: Set<number>;
  /** Entities a script hid on this map while it is not the current one; the current map's are `state.progress.hidden`. */
  hidden: Entity[];
}

export interface World {
  /** The name of the map being played. */
  current: string;
  /** The name of the map the game began on. */
  readonly start: string;
  /** Every map of the project by name. A generated world has one, named `GENERATED`. */
  readonly maps: Record<string, MapSlot>;
}

/** The name of the only map of a generated world. */
export const GENERATED = 'world';

/** A map as it was loaded, with its story. */
export interface LoadedMap {
  readonly map: WorldMap;
  readonly story: Story;
}

/** All the maps a project lists, as loaded, and the one the game begins on. */
export interface MapSet {
  readonly start: string;
  readonly maps: Readonly<Record<string, LoadedMap>>;
}

// A world map carries the set it belongs to without the world layer knowing what a set is.
const SETS = new WeakMap<WorldMap, MapSet>();

/** Make every map of the set know the set; `createGame` and `loadGame` find the other maps through any one of them. */
export function registerMaps(set: MapSet): void {
  for (const loaded of Object.values(set.maps)) SETS.set(loaded.map, set);
}

/** The set a map was loaded in, or undefined for a map made any other way (then it is a game of one map). */
export const mapSetIfAny = (map: WorldMap): MapSet | undefined => SETS.get(map);

/** The maps of a map's game by name, the map itself alone when it was loaded on its own. */
export function mapsOf(map: WorldMap): readonly { readonly name: string; readonly map: WorldMap }[] {
  const loaded: Readonly<Record<string, { readonly map: WorldMap }>> = SETS.get(map)?.maps ?? { [GENERATED]: { map } };
  return Object.entries(loaded).map(([name, one]) => ({ name, map: one.map }));
}

const setOf = (map: WorldMap, story: Story): MapSet => SETS.get(map) ?? { start: GENERATED, maps: { [GENERATED]: { map, story } } };

/** A map not yet visited: nothing explored, nothing lit, its things where the file puts them. */
export function freshSlot(loaded: LoadedMap, tuning: RevealTuning): MapSlot {
  const { map } = loaded;
  const field = createField(map.width, map.height);
  const watch = createWatch(map, { x: map.spawn.x, y: map.spawn.y, angle: 0 }, undefined, tuning);
  return { map, story: loaded.story, field, entities: createEntities(map.entities), watch, litBeacons: new Set(), hidden: [] };
}

/** The world of a new game on `map`: its own state as given, and a fresh slot for every other map of its set. */
export function createWorld(map: WorldMap, story: Story, own: Pick<MapSlot, 'field' | 'entities' | 'watch' | 'litBeacons'>, tuning: RevealTuning): World {
  const set = setOf(map, story);
  const maps: Record<string, MapSlot> = {};
  let current = set.start;
  for (const [name, loaded] of Object.entries(set.maps)) {
    if (loaded.map === map) {
      current = name;
      maps[name] = { map, story, ...own, hidden: [] };
    } else maps[name] = freshSlot(loaded, tuning);
  }
  return { current, start: set.start, maps };
}

type Writable<T> = { -readonly [K in keyof T]: T[K] };

/**
 * The story of the map arriving at, plus any script of the map left that is running or queued,
 * so a script that warps and goes on (a `say` after the `warp`) still finds its steps.
 */
function carried(next: Story, from: Story, runner: Runner): Story {
  let extra: Record<string, Story['scripts'][string]> | null = null;
  for (const id of [...(runner.script === null ? [] : [runner.script]), ...runner.queue]) {
    const def = Object.hasOwn(from.scripts, id) ? from.scripts[id] : undefined;
    if (def && next.scripts[id] !== def) (extra ??= {})[id] = def;
  }
  return extra === null ? next : { ...next, scripts: { ...next.scripts, ...extra } };
}

/** Re-point the state's own map objects at the slot of `name`, setting aside and bringing back the entities scripts have hidden. */
function enter(state: GameState, name: string, keepRunning: boolean): void {
  const { world } = state;
  const next = world.maps[name]!;
  const leaving = world.maps[world.current]!;
  leaving.hidden = state.progress.hidden.splice(0, state.progress.hidden.length);
  state.progress.hidden.push(...next.hidden);
  next.hidden = [];
  const s = state as Writable<GameState>;
  s.map = next.map;
  s.field = next.field;
  s.entities = next.entities;
  s.watch = next.watch;
  s.litBeacons = next.litBeacons;
  s.story = keepRunning ? carried(next.story, state.story, state.progress.runner) : next.story;
  world.current = name;
}

/** The names of the maps the game has, current first. */
export const mapNames = (state: GameState): string[] => Object.keys(state.world.maps);

/**
 * Take the player to tile (`x`, `y`) of map `name`: raises `map-left`, re-points the state at the
 * other map, places the player in the middle of the tile (facing `facing` when given) and raises
 * `map-entered`. The crossing bookkeeping of the map arrived at is set to the arrival tile, so the
 * player stands on a warp's target without setting off whatever lies on it, and walking onto it
 * later does. `name` may be the current map; the player then only moves.
 */
export function switchMap(state: GameState, name: string, x: number, y: number, facing?: Facing): void {
  const { world } = state;
  const next = Object.hasOwn(world.maps, name) ? world.maps[name]! : undefined;
  if (!next) throw new Error(`There is no map '${name}' in this game; the maps are ${mapNames(state).join(', ')}.`);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= next.map.width || y >= next.map.height) {
    throw new Error(`The tile (${x}, ${y}) is outside map '${name}', which is ${next.map.width} by ${next.map.height}.`);
  }
  const from = world.current;
  state.events.push({ type: 'map-left', map: from, to: name });
  if (name !== from) {
    enter(state, name, true);
    setLook(state, null); // a place the camera was pointed at belongs to the map left
  }
  state.player.x = x + 0.5;
  state.player.y = y + 0.5;
  if (facing) state.player.angle = FACING_ANGLE[facing];
  const tile = y * next.map.width + x;
  state.watch.tile = tile;
  state.watch.region = next.map.regions[tile]!;
  state.events.push({ type: 'map-entered', map: name, from, x, y, region: next.map.regions[tile]! });
}

/**
 * Called by the step when the player's tile changed: if the tile they entered holds a warp and they
 * got there by walking (from a neighbouring tile), take it. Arriving by `switchMap` sets the watch
 * to the arrival tile, so this is never reached for it.
 */
export function walkIntoWarp(state: GameState, tileBefore: number): void {
  const { map, player } = state;
  const x = Math.floor(player.x);
  const y = Math.floor(player.y);
  const warp = warpAt(map.warps, x, y);
  if (!warp || !isWalkStep(tileBefore % map.width, Math.floor(tileBefore / map.width), x, y)) return;
  switchMap(state, warp.to.map, warp.to.x, warp.to.y, warp.to.facing);
}

/** Put the state back on its start map without a word and without moving the player; returns that map. `restart` uses it. */
export function rewind(state: GameState): WorldMap {
  const { world } = state;
  if (world.current !== world.start) enter(state, world.start, false);
  return world.maps[world.start]!.map;
}

/** Make every map but the current one what `fresh` (a new game of the same world) has. The current map is reset by the caller. */
export function resetOthers(state: GameState, fresh: GameState): void {
  for (const [name, slot] of Object.entries(state.world.maps)) {
    if (name === state.world.current) continue;
    const from = fresh.world.maps[name]!;
    slot.field.values.set(from.field.values);
    slot.litBeacons.clear();
    slot.entities.splice(0, slot.entities.length, ...from.entities);
    Object.assign(slot.watch, from.watch);
    slot.hidden = [];
  }
}

// What a save and the replay digest keep of the maps a game is made of. The save's own top-level
// fields (`field`, `litBeacons`, `entities`, `player`, ...) describe the current map; this module
// adds the name of that map and the state of every other map that has been changed. A save of a
// project with one map gains nothing, and a save without these fields (made before warps) is the
// start map's. Kept apart from save.ts so that file takes only a few hook-up lines.

import { createEntity } from '../world/entities.ts';
import type { RevealTuning } from '../reveal/reveal.ts';
import type { WorldMap } from '../world/map.ts';
import { type MapSet, type MapSlot, freshSlot, mapSetIfAny } from './maps.ts';
import type { Story } from './script.ts';
import type { GameState } from './state.ts';
import { createWatch } from './events.ts';

/** The saved state of a map that is not the current one. */
export interface SavedMap {
  readonly width: number;
  readonly height: number;
  /** As the save's top-level `litBeacons`. */
  readonly litBeacons: readonly number[];
  /** As the save's top-level `entities`, hidden ones included (`hidden: true`). */
  readonly entities: readonly { readonly id: string; readonly x: number; readonly y: number; readonly facing: number; readonly hidden?: boolean; readonly open?: true }[];
  /** As the save's top-level `field`: one byte per tile, base64. */
  readonly field: string;
}

/** The fields of a save that belong to the maps. */
export interface SavedWorld {
  /** The map being played. Present when the project has more than one map. */
  readonly map?: string;
  /** Maps other than the current one that differ from a fresh game's. Absent means none do. */
  readonly maps?: Readonly<Record<string, SavedMap>>;
}

// ---- A tiny base64, the same text save.ts writes -----------------------------------

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(text);
}

/** Null when the text is not well-formed base64. */
function fromBase64(text: string): Uint8Array | null {
  if (text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  return Uint8Array.from(atob(text), c => c.charCodeAt(0));
}

const pack = (values: Float64Array | Float32Array): Uint8Array => {
  const bytes = new Uint8Array(values.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.min(1, Math.max(0, values[i]!)) * 255 + 1e-6);
  return bytes;
};

// ---- A slot against a fresh one ------------------------------------------------------

/** Where an entity stands and faces, and whether a door that opens is open (written only then, so a map without open doors reads as it always did). */
const pose = (e: { x: number; y: number; facing: number; open?: boolean }): string => `${e.x},${e.y},${e.facing}${e.open === true ? ',open' : ''}`;

/** Whether a map's state is what a game that never went there has. */
function untouched(slot: MapSlot, hidden: readonly { x: number; y: number; facing: number }[]): boolean {
  if (slot.litBeacons.size > 0 || hidden.length > 0 || slot.field.values.some(v => v !== 0)) return false;
  const defs = slot.map.entities ?? [];
  return slot.entities.length === defs.length && defs.every((d, i) => pose(slot.entities[i]!) === pose(createEntity(d)));
}

/** The hidden entities of a slot: the state's own list for the current map, the slot's for the others. */
const hiddenOf = (state: GameState, name: string): MapSlot['hidden'] => (name === state.world.current ? state.progress.hidden : state.world.maps[name]!.hidden);

// ---- Saving --------------------------------------------------------------------------

/** What to add to a save: nothing for a game of one map. */
export function saveWorld(state: GameState): SavedWorld {
  const names = Object.keys(state.world.maps);
  if (names.length < 2) return {};
  const maps: Record<string, SavedMap> = {};
  for (const name of names) {
    const slot = state.world.maps[name]!;
    if (name === state.world.current || untouched(slot, hiddenOf(state, name))) continue;
    maps[name] = {
      width: slot.map.width,
      height: slot.map.height,
      litBeacons: [...slot.litBeacons].sort((a, b) => a - b),
      entities: [...slot.entities.map(e => ({ id: e.id, x: e.x, y: e.y, facing: e.facing, ...(e.open === true ? { open: true as const } : {}) })), ...slot.hidden.map(e => ({ id: e.id, x: e.x, y: e.y, facing: e.facing, hidden: true }))],
      field: toBase64(pack(slot.field.values)),
    };
  }
  return { map: state.world.current, ...(Object.keys(maps).length > 0 ? { maps } : {}) };
}

// ---- Loading -------------------------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * The map a save is of: the start map when it names none (a save made before warps), else the
 * one it names. `given` is any map of the game; it only says which game this is. A name the game
 * does not have is reported in `why` and `given` is returned.
 */
export function currentMapOf(data: Record<string, unknown>, given: WorldMap, why: string[]): WorldMap {
  const set = mapSetIfAny(given);
  if (!set) {
    if (data.map !== undefined) why.push(`the save is of map '${String(data.map)}', but this game has one map and no such name`);
    return given;
  }
  const name = data.map === undefined ? set.start : data.map;
  if (typeof name !== 'string' || !Object.hasOwn(set.maps, name)) {
    why.push(`the save is of map '${String(name)}', which this game does not have; its maps are ${Object.keys(set.maps).join(', ')}`);
    return given;
  }
  return set.maps[name]!.map;
}

/**
 * The story of the map being loaded, with the scripts of the game's other maps added where it has
 * none of that name, so a save made while a script from another map ran is accepted and runs on.
 */
export function mergedStory(map: WorldMap, own: Story): Story {
  const set = mapSetIfAny(map);
  if (!set) return own;
  let scripts = own.scripts;
  for (const loaded of Object.values(set.maps)) if (loaded.story !== own) scripts = { ...loaded.story.scripts, ...scripts };
  return scripts === own.scripts ? own : { ...own, scripts };
}

/**
 * The other maps of a save, built: a fresh slot for each, with what the save says. Every reason a
 * map's entry does not fit goes into `why`. Maps the save does not mention are fresh.
 */
export function loadOtherMaps(data: Record<string, unknown>, current: WorldMap, tuning: RevealTuning, why: string[]): Record<string, MapSlot> {
  const out: Record<string, MapSlot> = {};
  if (data.maps === undefined) return out;
  const set: MapSet | undefined = mapSetIfAny(current);
  if (!isObject(data.maps)) {
    why.push('maps must be an object');
    return out;
  }
  for (const [name, raw] of Object.entries(data.maps)) {
    const at = `maps.${name}`;
    const loaded = set && Object.hasOwn(set.maps, name) ? set.maps[name]! : undefined;
    if (!loaded || loaded.map === current) {
      why.push(`${at} names a map that is not one of the other maps of this game`);
      continue;
    }
    if (!isObject(raw)) {
      why.push(`${at} must be an object`);
      continue;
    }
    const { map } = loaded;
    const cells = map.width * map.height;
    if (raw.width !== map.width || raw.height !== map.height) {
      why.push(`${at} is for a map of ${String(raw.width)} by ${String(raw.height)} tiles, but '${name}' is ${map.width} by ${map.height}`);
      continue;
    }
    const slot = freshSlot(loaded, tuning);
    const bytes = typeof raw.field === 'string' ? fromBase64(raw.field) : null;
    if (bytes === null) why.push(`${at}.field is not valid base64`);
    else if (bytes.length !== cells) why.push(`${at}.field holds ${bytes.length} tiles, but '${name}' has ${cells}`);
    else for (let i = 0; i < cells; i++) slot.field.values[i] = bytes[i]! / 255;
    const beacons = raw.litBeacons;
    if (!Array.isArray(beacons) || beacons.some(b => !Number.isInteger(b) || (b as number) < 0 || (b as number) >= cells)) why.push(`${at}.litBeacons must list cell indices inside the map`);
    else for (const b of beacons as number[]) slot.litBeacons.add(b);
    if (!Array.isArray(raw.entities)) why.push(`${at}.entities must be a list`);
    else {
      (raw.entities as unknown[]).forEach((s, i) => {
        if (!isObject(s) || typeof s.id !== 'string' || !isNum(s.x) || !isNum(s.y) || !isNum(s.facing)) return void why.push(`${at}.entities[${i}] must have an id and numeric x, y and facing`);
        const index = slot.entities.findIndex(e => e.id === s.id);
        if (index < 0) return void why.push(`${at}.entities[${i}] names '${s.id}', which map '${name}' does not have`);
        if (s.x < 0 || s.y < 0 || s.x >= map.width || s.y >= map.height) return void why.push(`${at}.entities[${i}] is outside the map`);
        Object.assign(slot.entities[index]!, { x: s.x, y: s.y, facing: s.facing });
        if (s.open === true && slot.entities[index]!.opens === true) Object.assign(slot.entities[index]!, { open: true, swing: 1 });
        if (s.hidden === true) slot.hidden.push(...slot.entities.splice(index, 1));
      });
    }
    // The stages already reached are not announced again.
    Object.assign(slot.watch, createWatch(map, { x: map.spawn.x, y: map.spawn.y, angle: 0 }, slot.field, tuning));
    out[name] = slot;
  }
  return out;
}

/** Put the slots read from a save into the game, in place of the fresh ones. */
export function adoptOtherMaps(state: GameState, slots: Readonly<Record<string, MapSlot>>): void {
  for (const [name, slot] of Object.entries(slots)) state.world.maps[name] = slot;
}

// ---- The replay digest -----------------------------------------------------------------

/** FNV-1a over bytes, 32 bits. */
function hash(bytes: Uint8Array): string {
  let a = 0x811c9dc5;
  for (const byte of bytes) a = Math.imul(a ^ byte, 0x01000193) >>> 0;
  return a.toString(16).padStart(8, '0');
}

/**
 * A line describing the maps other than the current one that differ from a fresh game's, and the
 * current map when it is not the start map; '' when none does. The replay digest hashes it only when
 * it is not empty, so a game that never leaves its start map digests as it did before warps.
 */
export function worldDigest(state: GameState): string {
  const { world } = state;
  const parts: string[] = [];
  if (world.current !== world.start) parts.push(`at:${world.current}`);
  for (const name of Object.keys(world.maps).sort()) {
    const slot = world.maps[name]!;
    if (name === world.current || untouched(slot, slot.hidden)) continue;
    const field = hash(pack(slot.field.values));
    const poses = [...slot.entities, ...slot.hidden].map(e => `${e.id}=${pose(e)}${slot.hidden.includes(e) ? '!' : ''}`).join(',');
    parts.push(`m:${name}:${field}:${[...slot.litBeacons].sort((x, y) => x - y).join(',')}:${poses}`);
  }
  return parts.join(';');
}

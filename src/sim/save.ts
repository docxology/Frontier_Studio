// Saving and loading a game as plain values. Where the bytes go (a file, local
// storage, a server) is somebody else's business: this module only turns a
// GameState into a versioned plain object and back again.

import type { Project } from '../content/project.ts';
import { DEFAULT_TUNING, type RevealTuning } from '../reveal/reveal.ts';
import { deedProblem, type Deed } from '../world/deeds.ts';
import { rosterProblems } from '../rules/party.ts';
import { createEntities } from '../world/entities.ts';
import { type ExplorationField, createField } from '../world/exploration.ts';
import type { WorldMap } from '../world/map.ts';
import { battleKitOf, battleProblems, type BattleKit } from './battles.ts';
import { encounterSetup } from './encounters.ts';
import { createWatch } from './events.ts';
import { rulebookOf, rulesFor } from '../rules/ruleset.ts';
import { createWorld, mapsOf } from './maps.ts';
import { restOf, restProblems } from './rest.ts';
import { loadStaging } from './staging.ts';
import { type SavedStory, loadStory, reannounce, saveStory, storyOf } from './script.ts';
import { applyStart } from './start.ts';
import { viewNamed, type GameState, type Player, type ViewMode } from './state.ts';
import { type SavedWorld, adoptOtherMaps, currentMapOf, loadOtherMaps, mergedStory, saveWorld } from './worldsave.ts';

export const SAVE_FORMAT = 1;

export interface SaveData extends SavedWorld {
  readonly format: number;
  readonly projectId: string;
  readonly width: number;
  readonly height: number;
  /** `walk` is the distance walked, which sets the walk frame; absent in saves made before it and then 0. */
  readonly player: { readonly x: number; readonly y: number; readonly angle: number; readonly walk?: number; readonly stepTo?: { readonly x: number; readonly y: number }; readonly walkCtl?: { readonly x: number; readonly y: number; readonly wait: number; readonly pick: number } };
  readonly view: ViewMode;
  readonly time: number;
  readonly litBeacons: readonly number[];
  /** Deeds requested and not yet applied. Absent in older saves and when there are none. */
  readonly deeds?: readonly Deed[];
  /** Where each entity stands and faces. Absent in saves made before entities; the map's own list is used then. */
  readonly entities?: readonly { readonly id: string; readonly x: number; readonly y: number; readonly facing: number; readonly hidden?: boolean; readonly open?: true }[];
  /** The encounter generator's state. Absent in saves made before encounters, and for projects without tables. */
  readonly encounterRng?: number;
  /** The party, storage and species knowledge (src/rules/party.ts). Absent in saves made before the party; they load with none. */
  readonly party?: GameState['party'];
  readonly storage?: GameState['storage'];
  readonly knowledge?: GameState['knowledge'];
  /** The battle in progress, plain data (src/rules/battle.ts). Absent when there is none, and in saves made before battles. */
  readonly battle?: GameState['battle'];
  /** What a script's `fade` and `look-at` left (src/sim/staging.ts). Absent when nothing is staged, and in older saves. */
  readonly staging?: { readonly fade?: number; readonly look?: { readonly x: number; readonly y: number } };
  /** The difficulty chosen (an id from the project's `difficulties`). Absent when the standard rules are in force, and in older saves. */
  readonly difficulty?: string;
  /** Where the player last rested (src/sim/rest.ts). Absent in saves made before resting and when the player has not rested; the start is the rest point then. */
  readonly rest?: { readonly map: string; readonly x: number; readonly y: number };
  /** Flags, inventory, tasks done and the running script. Absent in saves made before stories; the game then has its story's start. */
  readonly story?: SavedStory;
  /** One byte per tile, row-major, base64: exploration * 255, rounded down so a reloaded tile never reads as a later stage than it had reached. */
  readonly field: string;
}

/** A save that cannot be loaded, with every reason found. */
export class SaveError extends Error {
  readonly reasons: readonly string[];
  constructor(reasons: readonly string[]) {
    super(`This save cannot be loaded:\n` + reasons.map(r => `  ${r}`).join('\n'));
    this.name = 'SaveError';
    this.reasons = reasons;
  }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!;
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '=';
    out += i + 2 < bytes.length ? B64[n & 63]! : '=';
  }
  return out;
}

/** Returns null when the text is not well-formed base64. */
function fromBase64(text: string): Uint8Array | null {
  if (text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    let n = 0;
    for (let j = 0; j < 4; j++) {
      const ch = text[i + j]!;
      n = (n << 6) | (ch === '=' ? 0 : B64.indexOf(ch));
    }
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** Pack the field to one byte per tile. Rounding keeps the error within 1/510. */
const packField = (field: ExplorationField): Uint8Array => {
  const bytes = new Uint8Array(field.values.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.min(1, Math.max(0, field.values[i]!)) * 255 + 1e-6);
  return bytes;
};

export function saveGame(state: GameState, project: Pick<Project, 'id'>): SaveData {
  const { map, player } = state;
  return {
    format: SAVE_FORMAT,
    projectId: project.id,
    width: map.width,
    height: map.height,
    player: { x: player.x, y: player.y, angle: player.angle, ...(player.walk === undefined ? {} : { walk: player.walk }), ...(player.stepTo ? { stepTo: { ...player.stepTo } } : {}), ...(player.walkCtl ? { walkCtl: { ...player.walkCtl } } : {}) },
    view: state.view,
    time: state.time,
    litBeacons: [...state.litBeacons].sort((a, b) => a - b),
    ...(state.deeds.length > 0 ? { deeds: state.deeds.map(d => ({ ...d })) } : {}),
    entities: [
      ...state.entities.map(e => ({ id: e.id, x: e.x, y: e.y, facing: e.facing, ...(e.open === true ? { open: true as const } : {}) })),
      ...state.progress.hidden.map(e => ({ id: e.id, x: e.x, y: e.y, facing: e.facing, hidden: true })),
    ],
    ...(state.encounters.tables.length > 0 || state.encounters.rng !== state.encounters.seed ? { encounterRng: state.encounters.rng } : {}),
    ...(state.battle === null ? {} : { battle: structuredClone(state.battle) }),
    ...(state.staging === undefined ? {} : { staging: structuredClone(state.staging) }),
    ...(state.difficulty === undefined ? {} : { difficulty: state.difficulty }),
    ...(state.rest === undefined ? {} : { rest: restOf(state.rest) }),
    party: state.party,
    storage: state.storage,
    knowledge: state.knowledge,
    story: saveStory(state.progress),
    field: toBase64(packField(state.field)),
    ...saveWorld(state),
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Every reason a saved roster or knowledge book names a species or a move this project no longer has, as the battle
 * check states them; empty when they all exist. A save written before a species or move was renamed or removed is
 * then refused on loading, with its reason, instead of throwing when a screen opens it.
 */
function rosterReferenceProblems(data: Record<string, unknown>, kit: BattleKit): string[] {
  const why: string[] = [];
  for (const name of ['party', 'storage'] as const) {
    const list = data[name];
    if (!Array.isArray(list)) continue;
    list.forEach((creature, i) => {
      if (!isObject(creature)) return;
      const at = `${name}[${i}]`;
      if (typeof creature.species === 'string' && !Object.hasOwn(kit.species, creature.species)) why.push(`${at} is a '${creature.species}', which this project does not have`);
      if (!Array.isArray(creature.moves)) return;
      for (const move of creature.moves) {
        if (isObject(move) && typeof move.id === 'string' && !Object.hasOwn(kit.moves, move.id)) why.push(`${at} knows '${move.id}', which this project does not have`);
      }
    });
  }
  if (isObject(data.knowledge)) {
    for (const id of Object.keys(data.knowledge)) if (!Object.hasOwn(kit.species, id)) why.push(`knowledge names '${id}', which this project does not have`);
  }
  return why;
}

/**
 * Rebuild a game from a save. `map` is the world the project generates; the
 * save never carries the map, only what the player changed. Throws a SaveError
 * naming every reason the save does not fit.
 */
export function loadGame(data: unknown, project: Pick<Project, 'id' | 'encounters' | 'rules' | 'difficulties'>, given: WorldMap, tuning: RevealTuning = DEFAULT_TUNING): GameState {
  if (!isObject(data)) throw new SaveError(['the save is not an object']);
  const why: string[] = [];
  // The save's own fields describe the map it was made on; `given` is any map of the game.
  const map = currentMapOf(data, given, why);
  if (data.format !== SAVE_FORMAT) why.push(`the save has format ${String(data.format)}, but this game reads format ${SAVE_FORMAT}`);
  if (data.projectId !== project.id) why.push(`the save was made for project '${String(data.projectId)}', but this is project '${project.id}'`);
  if (data.width !== map.width || data.height !== map.height) {
    why.push(`the save is for a world of ${String(data.width)} by ${String(data.height)} tiles, but this world is ${map.width} by ${map.height}`);
  }
  if (why.length > 0) throw new SaveError(why);

  const cells = map.width * map.height;
  const p = data.player;
  if (!isObject(p) || !isNum(p.x) || !isNum(p.y) || !isNum(p.angle)) why.push('player must have numeric x, y and angle');
  else if (p.x < 0 || p.y < 0 || p.x >= map.width || p.y >= map.height) why.push('the player is outside the world');
  if (viewNamed(data.view) === null) why.push(`view '${String(data.view)}' is not a known view`);
  if (!isNum(data.time) || data.time < 0) why.push('time must be a number of seconds, zero or more');
  const beacons = data.litBeacons;
  if (!Array.isArray(beacons) || beacons.some(b => !Number.isInteger(b) || (b as number) < 0 || (b as number) >= cells)) {
    why.push('litBeacons must list cell indices inside the world');
  }
  const deeds: Deed[] = [];
  if (data.deeds !== undefined) {
    if (!Array.isArray(data.deeds)) why.push('deeds must be a list');
    else {
      const saved: unknown[] = data.deeds;
      saved.forEach((d, i) => {
        const problem = deedProblem(d, map.regionTable.length, name => mapsOf(map).find(m => m.name === name)?.map.regionTable.length);
        if (problem) why.push(`deeds[${i}] ${problem}`);
        else deeds.push({ ...(d as Deed) });
      });
    }
  }
  const entities = createEntities(map.entities);
  const hiding: string[] = [];
  if (data.entities !== undefined) {
    if (!Array.isArray(data.entities)) why.push('entities must be a list');
    else {
      const saved: unknown[] = data.entities;
      saved.forEach((s, i) => {
        if (!isObject(s) || typeof s.id !== 'string' || !isNum(s.x) || !isNum(s.y) || !isNum(s.facing)) return void why.push(`entities[${i}] must have an id and numeric x, y and facing`);
        const live = entities.find(e => e.id === s.id);
        if (!live) return void why.push(`entities[${i}] names '${s.id}', which this world does not have`);
        if (s.x < 0 || s.y < 0 || s.x >= map.width || s.y >= map.height) return void why.push(`entities[${i}] is outside the world`);
        Object.assign(live, { x: s.x, y: s.y, facing: s.facing });
        if (s.open === true && live.opens === true) Object.assign(live, { open: true, swing: 1 }); // a door left open stands open
        if (s.hidden === true) hiding.push(s.id);
      });
    }
  }
  if (data.encounterRng !== undefined && !(isNum(data.encounterRng) && Number.isInteger(data.encounterRng) && data.encounterRng >= 0 && data.encounterRng < 2 ** 32)) why.push('encounterRng must be a whole number from 0 to 4294967295');
  const staging = loadStaging(data.staging, map.width, map.height, why);
  const rulebook = rulebookOf(project);
  let difficulty: string | undefined;
  if (data.difficulty !== undefined) {
    if (typeof data.difficulty === 'string' && rulebook.presets.some(p => p.id === data.difficulty)) difficulty = data.difficulty;
    else why.push(`difficulty '${String(data.difficulty)}' is not one of this game's difficulties`);
  }
  const rules = rulesFor(rulebook, difficulty);
  const roster = rosterProblems(data, rules.partySize);
  why.push(...roster);
  if (data.rest !== undefined) why.push(...restProblems(data.rest, Object.fromEntries(mapsOf(map).map(m => [m.name, m.map]))));
  const whole = project as Partial<Project>;
  const kit = whole.species !== undefined && whole.moves !== undefined ? battleKitOf(whole as Project, rules) : null;
  if (data.battle !== undefined) why.push(...battleProblems(data.battle, kit));
  if (kit !== null && roster.length === 0) why.push(...rosterReferenceProblems(data, kit));
  const story = mergedStory(map, storyOf(map));
  const progress = loadStory(data.story, story, why);
  const bytes = typeof data.field === 'string' ? fromBase64(data.field) : null;
  if (bytes === null) why.push('field is not valid base64');
  else if (bytes.length !== cells) why.push(`field holds ${bytes.length} tiles, but the world has ${cells}`);
  const others = loadOtherMaps(data, map, tuning, why);
  if (why.length > 0) throw new SaveError(why);

  const field = createField(map.width, map.height);
  for (let i = 0; i < cells; i++) field.values[i] = bytes![i]! / 255;
  const setup = encounterSetup(project);
  for (const id of hiding) progress.hidden.push(...entities.splice(entities.findIndex(e => e.id === id), 1));
  const pl = p as { x: number; y: number; angle: number; walk?: unknown; stepTo?: unknown; walkCtl?: unknown };
  const player: Player = { x: pl.x, y: pl.y, angle: pl.angle, ...(isNum(pl.walk) && pl.walk >= 0 ? { walk: pl.walk } : {}), ...walkMemory(pl.stepTo, pl.walkCtl) };
  const litBeacons = new Set(beacons as number[]);
  const watch = createWatch(map, player, field, tuning);
  const state: GameState = {
    map,
    field,
    player,
    view: data.view as ViewMode,
    time: data.time as number,
    litBeacons,
    deeds,
    entities,
    events: [],
    watch,
    tuning,
    rules,
    rulebook,
    ...(difficulty === undefined ? {} : { difficulty }),
    ...(staging === undefined ? {} : { staging }),
    encounters: { ...setup, rng: typeof data.encounterRng === 'number' ? data.encounterRng : setup.seed },
    party: (data.party ?? []) as GameState['party'],
    storage: (data.storage ?? []) as GameState['storage'],
    knowledge: (data.knowledge ?? {}) as GameState['knowledge'],
    story,
    progress,
    world: createWorld(map, story, { field, entities, watch, litBeacons }, tuning),
    battle: data.battle === undefined ? null : (structuredClone(data.battle) as GameState['battle']),
    battleData: kit,
    ...(data.rest === undefined ? {} : { rest: restOf(data.rest as { map: string; x: number; y: number }) }),
  };
  adoptOtherMaps(state, others);
  // A game saved while a script waited on the box asks for it again, so the presentation can show it.
  reannounce(state);
  // A save from before creatures were carried begins with what the project starts with.
  if ((data as { party?: unknown }).party === undefined && whole.species !== undefined && whole.moves !== undefined) applyStart(state, project as Project);
  return state;
}

/** The top-down walk's target and held keys, kept only when well formed; a missing or bad one means the player is at rest. */
function walkMemory(stepTo: unknown, ctl: unknown): Pick<Player, 'stepTo' | 'walkCtl'> {
  const out: Pick<Player, 'stepTo' | 'walkCtl'> = {};
  if (isObject(stepTo) && isNum(stepTo.x) && isNum(stepTo.y)) out.stepTo = { x: stepTo.x, y: stepTo.y };
  if (isObject(ctl) && isNum(ctl.x) && isNum(ctl.y) && isNum(ctl.wait) && ctl.wait >= 0) out.walkCtl = { x: ctl.x, y: ctl.y, wait: ctl.wait, pick: isNum(ctl.pick) ? ctl.pick : 0 };
  return out;
}

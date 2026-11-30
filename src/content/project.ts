// The project format: everything a game made in the studio consists of.
// A project is plain JSON; docs/PROJECT_FORMAT.md describes it in prose.

import { type RegionMusic, regionMusicProblems } from '../core/music.ts';
import { type RegionMist, type RegionOrder, regionPaletteProblems } from '../core/palette.ts';
import { decodeMap, validateMap, NO_OBJECT } from './map.ts';
import { type EventDef, type FlagDef, type TaskDef, checkStory } from './script.ts';
import { type Node, projectSchema } from './schema.ts';
import { checkWarpTargets } from './warp-targets.ts';
import { type PresentationDef, presentationProblems } from './presentation.ts';
import { checkMoves } from '../rules/battle.ts';
import { checkForms, type Becomes } from '../rules/growth.ts';
import { checkItems, type ItemData } from '../rules/items.ts';
import { DEFAULT_RULES, type PresetRulesDef, type RulesDef, resolveRules, rulesProblems } from '../rules/ruleset.ts';

export const PROJECT_FORMAT = 2;

export interface RegionDef {
  readonly name: string;
  /** Signature hue in degrees, [0, 360). */
  readonly hue: number;
  /** How other hues open; absent means both ways from the signature. */
  readonly order?: RegionOrder;
  /** A tint for the region's mist; absent means none. */
  readonly mist?: RegionMist;
  /** The music the region plays; absent means the built-in tune for its place in the list. */
  readonly music?: RegionMusic;
}

/** A world made by a generator: the same seed always gives the same world. */
export interface GeneratedWorldDef {
  /** A name from the generator registry in src/world/generators/. */
  readonly generator: string;
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly regions: readonly RegionDef[];
}

/** A world of authored maps, each stored as a map file `maps/<name>.json` (see map.ts). */
export interface AuthoredWorldDef {
  readonly maps: readonly string[];
  /** Where the player begins: one of the maps, and a tile in it. */
  readonly start: { readonly map: string; readonly x: number; readonly y: number };
}

export type WorldDef = GeneratedWorldDef | AuthoredWorldDef;

export const isGenerated = (world: WorldDef): world is GeneratedWorldDef => 'generator' in world;

export interface TileKindDef {
  /** Rendering picks a texture by this key. A kind's id is its position in the tileset. */
  readonly key: string;
  /** Blocks walking. */
  readonly solid: boolean;
  /** Stands up as a wall in first person and blocks sight. */
  readonly wall: boolean;
  /** Full-colour base and accent, red, green, blue in [0, 1]. */
  readonly color: readonly number[];
  readonly accent: readonly number[];
  /** A roof stands over this kind: first person draws a ceiling above it. Absent means open sky. */
  readonly roofed?: boolean;
  /** Stands taller than its tile (a tree): from above, its upper half is drawn over figures behind it. Default false. */
  readonly tall?: boolean;
}

/** Drawn art for a tileset; the same shape as `AtlasSpec` in src/world/art.ts. */
export interface AtlasDef {
  /** The image's file name under the project's `art/` folder. */
  readonly file: string;
  /** Pixels per cell side. */
  readonly size: number;
  readonly cells: readonly { readonly name: string; readonly col: number; readonly row: number }[];
  /** Which cell draws which tile kind; `face` is its standing face in first person, `edges` turns on auto-tiling (`cell`, `cell-n`, `cell-ne`, ...). */
  readonly kinds: readonly { readonly key: string; readonly cell: string; readonly face?: string; readonly edges?: boolean }[];
  /** Figures drawn from the atlas: things with four facings and walk frames (see `SpriteSpec` in src/world/art.ts). Optional. */
  readonly sprites?: readonly { readonly id: string; readonly south: readonly string[]; readonly north: readonly string[]; readonly east: readonly string[]; readonly west?: readonly string[]; readonly mirrorWest?: boolean }[];
}

export interface TilesetDef {
  readonly id: string;
  readonly kinds: readonly TileKindDef[];
  /** Optional drawn art; absent means the procedural textures. */
  readonly atlas?: AtlasDef;
}

export interface MoveDef {
  readonly id: string;
  readonly name: string;
  readonly hue: number | null;
  readonly power: number;
  /** Chance to hit, 1 to 100. Default 100. */
  readonly accuracy?: number;
  /** Default 'strike'. */
  readonly category?: 'strike' | 'surge' | 'support';
  /** Uses before it must be restored, 1 to 99. Default 20. */
  readonly uses?: number;
  readonly effects?: readonly {
    readonly kind: 'raise' | 'lower' | 'mend' | 'recoil';
    readonly stat?: 'force' | 'guard' | 'pace';
    readonly amount: number;
    readonly target?: 'self' | 'foe';
  }[];
}

export interface SpeciesDef {
  readonly id: string;
  readonly name: string;
  /** `null` is an achromatic creature. */
  readonly hue: number | null;
  readonly stats: { readonly vigor: number; readonly force: number; readonly guard: number; readonly pace: number };
  readonly moves: readonly string[];
  /** Moves learned on reaching a level, 2 to 50. Default none. */
  readonly learnset?: readonly { readonly level: number; readonly move: string }[];
  /** Experience weight when this species is defeated, 1 to 255. Default 40. */
  readonly yield?: number;
  /** Optional: the id of an atlas sprite that draws this species (its south cells from the front, its north cells from the back). Absent means the generated placeholder. */
  readonly sprite?: string;
  /** Optional: the form this species changes into, and what must be true first (docs/RULES.md). */
  readonly becomes?: Becomes;
}

/** What a zone of the map's encounter layer produces; the same shape as `EncounterTable` in src/world/encounters.ts. */
export interface EncounterTableDef {
  /** The zone id painted on the map, 1 to 255. */
  readonly zone: number;
  /** Chance, 0 to 1, of a meeting on each tile entered. */
  readonly chance: number;
  readonly entries: readonly { readonly species: string; readonly weight: number; readonly level: { readonly min: number; readonly max: number } }[];
}

/** A ramp of the reveal curves: 0 at or below `from`, 1 at or above `to`. */
export interface RevealRampDef {
  readonly from: number;
  readonly to: number;
}

/** The reveal tuning a project may carry; same shape as `RevealTuning` in src/reveal/reveal.ts (a test holds the two together). */
export interface RevealDef {
  readonly stages: { readonly sketch: number; readonly mono: number; readonly spectrum: number; readonly metallic: number };
  readonly texels: RevealRampDef;
  readonly mist: RevealRampDef;
  readonly saturation: RevealRampDef;
  readonly hue: RevealRampDef;
  readonly metallic: RevealRampDef;
  readonly sightCapOffset: number;
  readonly detail?: 'blend' | 'dither';
}

/** A named set of rule changes a player may choose (Settings, Difficulty); only the rules that bear on play can change (src/rules/ruleset.ts). */
export interface DifficultyDef {
  readonly id: string;
  readonly name: string;
  readonly rules: PresetRulesDef;
}

export interface Project {
  readonly format: number;
  readonly id: string;
  readonly name: string;
  readonly world: WorldDef;
  /** Optional reveal curves; absent means the defaults. */
  readonly reveal?: RevealDef;
  /** Optional frame sizes, interface palette and starting view (src/content/presentation.ts); absent means the engine's own. */
  readonly presentation?: PresentationDef;
  /** Optional rules a game tunes without code (src/rules/ruleset.ts); absent means the engine's own values. */
  readonly rules?: RulesDef;
  /** Optional named difficulty presets over `rules`; a game that has any shows a Difficulty row in Settings. */
  readonly difficulties?: readonly DifficultyDef[];
  readonly tilesets: readonly TilesetDef[];
  /** How the player is drawn. Optional; absent means the dot. */
  readonly player?: { readonly sprite: string };
  readonly moves: readonly MoveDef[];
  readonly species: readonly SpeciesDef[];
  /** Optional items; absent means none are declared (scripts may then name any item). */
  readonly items?: readonly ItemData[];
  /** Optional encounter tables, one per zone; absent means none. */
  readonly encounters?: readonly EncounterTableDef[];
  /** Optional: what the player begins with. */
  readonly start?: { readonly party: readonly { readonly species: string; readonly level: number }[] };
  /** Declared flags and counters (docs/SCRIPTS.md). Absent means none. */
  readonly flags?: readonly FlagDef[];
  /** Named goals over flags. Absent means none. */
  readonly tasks?: readonly TaskDef[];
  /** Scripted events with their triggers. Absent means none. */
  readonly events?: readonly EventDef[];
  /** Optional: the language the project's text is written in and the others it has string tables for (src/content/strings.ts). Absent means English only. */
  readonly languages?: { readonly default: string; readonly others: readonly string[] };
}

export interface Problem {
  readonly path: string;
  readonly message: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isHue = (v: unknown): boolean => typeof v === 'number' && v >= 0 && v < 360;
const isInt = (v: unknown, min = -Infinity, max = Infinity): boolean => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/**
 * Every problem found, never just the first. An empty list means the value is a Project.
 * `maps` holds the map files an authored world lists, by name; when it is given, each is
 * checked too, with paths such as `maps/<name>.json#layers.ground[3]`.
 */
export function validateProject(value: unknown, generators: readonly string[] = ['sample'], maps?: Readonly<Record<string, unknown>>): Problem[] {
  const problems: Problem[] = [];
  const bad = (path: string, message: string): void => void problems.push({ path, message });
  const schema = projectSchema(PROJECT_FORMAT);
  // Ids a `ref` may name: the ids of the list at `to`, whatever else is wrong with them.
  const idsOf = (to: string): Set<string> => {
    const list = isObject(value) ? value[to] : undefined;
    return new Set(Array.isArray(list) ? list.flatMap(item => (isObject(item) && typeof item.id === 'string' ? [item.id] : [])) : []);
  };

  const check = (node: Node, v: unknown, path: string): void => {
    switch (node.kind) {
      case 'string':
        if (typeof v !== 'string' || v === '' || (node.pattern !== undefined && !new RegExp(node.pattern).test(v))) bad(path, node.message);
        return;
      case 'integer':
        if (!isInt(v, node.min, node.max)) bad(path, node.message);
        return;
      case 'number':
        if (typeof v !== 'number' || !Number.isFinite(v) || v < node.min || v > node.max) bad(path, node.message);
        return;
      case 'optional':
        if (v !== undefined) check(node.of, v, path);
        return;
      case 'boolean':
        if (typeof v !== 'boolean') bad(path, node.message);
        return;
      case 'listed': {
        const list = node.in.split('.').reduce<unknown>((at, key) => (isObject(at) ? at[key] : undefined), value);
        if (typeof v !== 'string' || !Array.isArray(list) || !list.includes(v)) bad(path, `no map named '${String(v)}' is listed in ${node.in}`);
        return;
      }
      case 'choice': {
        if (!isObject(v)) return bad(path, node.message);
        if (!Object.hasOwn(v, node.key)) return check(node.absent, v, path);
        for (const f of node.forbid) if (Object.hasOwn(v, f)) bad(`${path}.${f}`, `a world is either generated or authored; '${f}' cannot appear with '${node.key}'`);
        return check(node.present, v, path);
      }
      case 'custom':
        return; // checked by checkStory below, which needs the whole project
      case 'hue':
        if (!(node.nullable && v === null) && !isHue(v)) bad(path, node.message);
        return;
      case 'version':
        if (v !== node.value) bad(path, node.message);
        return;
      case 'generator':
        if (typeof v !== 'string' || !generators.includes(v)) bad(path, `expected one of: ${generators.join(', ')}`);
        return;
      case 'ref':
        if (typeof v !== 'string' || !idsOf(node.to).has(v)) bad(path, `no ${node.to === 'moves' ? 'move' : node.to} has the id '${String(v)}'`);
        return;
      case 'object': {
        if (!isObject(v)) return bad(path, node.message);
        for (const [key, child] of Object.entries(node.fields)) check(child, v[key], path ? `${path}.${key}` : key);
        return;
      }
      case 'array': {
        if (!Array.isArray(v)) return bad(path, node.message);
        if (v.length < node.min || (node.max !== undefined && v.length > node.max) || (node.min > 0 && v.length === 0)) return bad(path, node.message);
        const seen = new Set<unknown>();
        v.forEach((item, i) => {
          check(node.items, item, `${path}[${i}]`);
          if (node.uniqueItems && typeof item === 'string') {
            if (seen.has(item)) bad(`${path}[${i}]`, `'${item}' is listed twice`);
            seen.add(item);
          }
          if (node.unique && isObject(item)) {
            const key = item[node.unique];
            if (typeof key === 'string' && seen.has(key)) bad(`${path}[${i}].${node.unique}`, `'${key}' is used twice`);
            seen.add(key);
          }
        });
        return;
      }
    }
  };

  check(schema, value, '');
  if (isObject(value) && Array.isArray(value.moves)) problems.push(...checkMoves(value.moves));
  if (isObject(value)) problems.push(...checkForms(value.species), ...checkItems(value.items), ...checkSpeciesSprites(value), ...presentationProblems(value.presentation));
  if (isObject(value)) {
    checkStory(value, maps, bad);
    const tilesets = Array.isArray(value.tilesets) ? value.tilesets : [];
    tilesets.forEach((t, i) => {
      if (isObject(t) && Array.isArray(t.kinds) && t.kinds.length > 0 && !t.kinds.some(k => isObject(k) && k.solid === true && k.wall === true)) {
        bad(`tilesets[${i}].kinds`, 'a tileset needs a kind that is both solid and a wall, for the edge of the world');
      }
    });
    checkEncounters(value.encounters, bad);
    checkRules(value, bad);
    if (isObject(value.world) && Array.isArray(value.world.regions)) {
      value.world.regions.forEach((r, i) => { for (const p of [...regionPaletteProblems(r, `world.regions[${i}]`, false), ...regionMusicProblems(r, `world.regions[${i}]`)]) bad(p.path, p.message); });
    }
    if (maps !== undefined && isObject(value.world) && Array.isArray(value.world.maps)) checkMapFiles(value, maps, bad);
  }
  return problems;
}

type Bad = (path: string, message: string) => void;

/** A species' sprite must be one an atlas describes, in any tileset, so a drawing of it can be found wherever the player stands. */
function checkSpeciesSprites(project: Record<string, unknown>): Problem[] {
  if (!Array.isArray(project.species)) return [];
  const drawn = new Set<string>();
  if (Array.isArray(project.tilesets)) for (const t of project.tilesets) {
    const sprites = isObject(t) && isObject(t.atlas) && Array.isArray(t.atlas.sprites) ? t.atlas.sprites : [];
    for (const s of sprites) if (isObject(s) && typeof s.id === 'string') drawn.add(s.id);
  }
  const out: Problem[] = [];
  project.species.forEach((s, i) => {
    if (isObject(s) && typeof s.sprite === 'string' && /^[a-z][a-z0-9-]*$/.test(s.sprite) && !drawn.has(s.sprite)) out.push({ path: `species[${i}].sprite`, message: `no sprite has the id '${s.sprite}' in any tileset's atlas` });
  });
  return out;
}

/** What the schema cannot say about the rules: the sums and orders inside a block, and a game that begins or meets more than the rules allow. */
function checkRules(project: Record<string, unknown>, bad: Bad): void {
  for (const p of rulesProblems(project.rules, 'rules')) bad(p.path, p.message);
  if (Array.isArray(project.difficulties)) {
    project.difficulties.forEach((d, i) => {
      if (!isObject(d)) return;
      for (const p of rulesProblems(d.rules, `difficulties[${i}].rules`)) bad(p.path, p.message);
      // What shapes a saved party cannot change in the middle of a game.
      if (isObject(d.rules)) for (const key of ['levelCap', 'partySize', 'experience']) if (Object.hasOwn(d.rules, key)) bad(`difficulties[${i}].rules.${key}`, 'not a field of a difficulty preset: it would change a party that is already saved');
    });
  }
  if (!isObject(project.rules)) return;
  const rules = resolveRules(project.rules as RulesDef);
  const start = isObject(project.start) && Array.isArray(project.start.party) ? project.start.party : [];
  if (start.length > rules.partySize) bad('start.party', `${start.length} creatures start, but the party size is ${rules.partySize}`);
  start.forEach((c, i) => {
    if (isObject(c) && Number.isInteger(c.level) && (c.level as number) > rules.levelCap) bad(`start.party[${i}].level`, `level ${String(c.level)} is above the level cap, ${rules.levelCap}`);
  });
  if (rules.levelCap === DEFAULT_RULES.levelCap || !Array.isArray(project.encounters)) return;
  project.encounters.forEach((table, i) => {
    if (!isObject(table) || !Array.isArray(table.entries)) return;
    table.entries.forEach((entry, j) => {
      const level = isObject(entry) ? entry.level : undefined;
      if (isObject(level) && Number.isInteger(level.max) && (level.max as number) > rules.levelCap) bad(`encounters[${i}].entries[${j}].level`, `the highest level ${String(level.max)} is above the level cap, ${rules.levelCap}`);
    });
  });
}

/** What the schema cannot say: a zone has one table, and a level range runs upward. */
function checkEncounters(tables: unknown, bad: Bad): void {
  if (!Array.isArray(tables)) return;
  const zones = new Set<unknown>();
  tables.forEach((table, i) => {
    if (!isObject(table)) return;
    if (Number.isInteger(table.zone)) {
      if (zones.has(table.zone)) bad(`encounters[${i}].zone`, `zone ${String(table.zone)} has two tables`);
      zones.add(table.zone);
    }
    if (!Array.isArray(table.entries)) return;
    table.entries.forEach((entry, j) => {
      const level = isObject(entry) ? entry.level : undefined;
      if (isObject(level) && Number.isInteger(level.min) && Number.isInteger(level.max) && (level.min as number) > (level.max as number)) {
        bad(`encounters[${i}].entries[${j}].level`, `the lowest level ${String(level.min)} is above the highest, ${String(level.max)}`);
      }
    });
  });
}

/** The map files an authored world lists: each valid against its tileset, and the start a tile the player can stand on. */
function checkMapFiles(project: Record<string, unknown>, maps: Readonly<Record<string, unknown>>, bad: Bad): void {
  const world = project.world as Record<string, unknown>;
  const tilesets = Array.isArray(project.tilesets) ? project.tilesets.filter(isObject) : [];
  (world.maps as unknown[]).forEach((name, i) => {
    if (typeof name !== 'string') return;
    const file = Object.hasOwn(maps, name) ? maps[name] : undefined;
    if (file === undefined) return bad(`world.maps[${i}]`, `the map file maps/${name}.json was not supplied`);
    const at = `maps/${name}.json#`;
    const tileset = isObject(file) && typeof file.tileset === 'string' ? tilesets.find(t => t.id === file.tileset) : undefined;
    const kinds = tileset && Array.isArray(tileset.kinds) ? tileset.kinds : undefined;
    const found = validateMap(file, kinds ? { kinds: kinds.length } : {});
    for (const p of found) bad(at + p.path, p.message);
    if (isObject(file)) {
      if (file.name !== name && !found.some(p => p.path === 'name')) bad(`${at}name`, `expected '${name}', the name the project lists`);
      if (typeof file.tileset === 'string' && !tileset) bad(`${at}tileset`, `the project has no tileset with the id '${file.tileset}'`);
    }
    const start = world.start;
    if (found.length === 0 && kinds && isObject(start) && start.map === name && Number.isInteger(start.x) && Number.isInteger(start.y)) {
      const map = decodeMap(file, { kinds: kinds.length });
      const x = start.x as number;
      const y = start.y as number;
      if (x >= map.width || y >= map.height) return bad('world.start', `(${x}, ${y}) is outside the ${map.width} by ${map.height} map '${name}'`);
      const cell = y * map.width + x;
      const kind = kinds[map.objects[cell] !== NO_OBJECT ? map.objects[cell]! : map.ground[cell]!];
      const solid = map.collision[cell] === 1 || (map.collision[cell] === 0 && isObject(kind) && kind.solid === true);
      if (solid) bad('world.start', `(${x}, ${y}) in map '${name}' is blocked; the player could not stand there`);
    }
  });
  checkWarpTargets(project, maps, bad);
}

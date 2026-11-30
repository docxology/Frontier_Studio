// Reading a game and its map files from disk, for tests and tools. Headless code cannot read
// files, so whoever boots a game from disk goes through here. This is the one place the tests
// learn where games live (tools/games.mjs knows, and says); a test names the game it is about
// by id, and the tests that are about the studio's own fixture take FIXTURE_GAME.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES, TEMPLATES, gameDir } from '../../tools/games.mjs';
import { readProjectDir } from '../../tools/project.mjs';
import { bootProject } from '../../src/runtime/boot.ts';
import type { AtlasImage } from '../../src/world/art.ts';
import type { GameState } from '../../src/sim/state.ts';
import { createGame } from '../../src/sim/step.ts';
import { worldFromMap, type MapSource } from '../../src/world/authored.ts';
import { TILE, TILES } from '../../src/world/tiles.ts';

/** The game the studio's own tests use as their fixture: the complete starter game, whatever studio.json names as the default. */
export const FIXTURE_GAME = 'starter';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** The folder that holds the games, `games/`. */
export const gamesRoot: string = join(ROOT, GAMES);

/** The folder of a skeleton under templates/. */
export const skeletonDir = (name: string): string => join(ROOT, TEMPLATES, name);

/** The folder of a game under games/. */
export const projectDir = (id: string = FIXTURE_GAME): string => gameDir(id);

/** A file inside a game folder, as a path: `gameFile('recordings/walk.json')`. */
export const gameFile = (relative: string, id: string = FIXTURE_GAME): string => join(projectDir(id), relative);

export interface DiskProject {
  /** `project.json` exactly as stored (any format version). */
  readonly stored: Record<string, any>;
  /** The map files the project lists, parsed, by name. */
  readonly maps: Record<string, unknown>;
  /** The atlas images the tilesets name, decoded, by file name (from `art/`). */
  readonly atlases: Record<string, AtlasImage>;
  /**
   * The string tables of the languages the project lists, parsed, by code (from `strings/`). Deliberately not
   * called `strings`: many tests pass a DiskProject straight to `bootProject` as its files after swapping part of
   * the project, and tables checked against a swapped project would be stale. `bootFromDisk` passes them.
   */
  readonly stringTables: Record<string, unknown>;
}

/** A game's `project.json` and the map files it lists, read from `games/<id>/`. */
export function readProject(id: string = FIXTURE_GAME): DiskProject {
  const { strings, ...files } = readProjectDir(projectDir(id));
  return { ...files, stringTables: strings };
}

/** Boots a game from disk, map files included. */
export function bootFromDisk(id: string = FIXTURE_GAME): ReturnType<typeof bootProject> {
  const { stored, maps, atlases, stringTables } = readProject(id);
  return bootProject(stored, { maps, atlases, strings: stringTables });
}

/** The world the starter map was baked from, in the form a project states it. */
export const STARTER_GENERATOR = {
  generator: 'sample',
  seed: 20261124,
  width: 60,
  height: 36,
  regions: [
    { name: 'Fernreach', hue: 128 },
    { name: 'Tarnwater', hue: 208 },
    { name: 'Emberlow', hue: 24 },
  ],
} as const;

/**
 * The starter project with its authored world swapped for the generated one it was baked from. Its story keeps only
 * what a world of that one map can hold: tasks of the generated regions and events that speak of the start map.
 */
export function generatedStarter(): Record<string, any> {
  const { stored } = readProject();
  const regions = new Set<string>(STARTER_GENERATOR.regions.map(r => r.name));
  return {
    ...stored,
    world: structuredClone(STARTER_GENERATOR),
    tasks: stored.tasks.filter((t: { region: string | null }) => t.region === null || regions.has(t.region)),
    events: stored.events.filter((e: { map?: string }) => e.map === undefined),
  };
}

/** What the hand-made starter held before the complete game was built on it: the hut and the meadow, five creatures, one task. */
export const CORE = {
  maps: ['meadow', 'hut'],
  moves: ['nudge', 'frond-lash', 'cold-spill', 'coal-breath'],
  species: ['mistling', 'fernwick', 'brookit', 'cindrel', 'canopant'],
  items: ['mist-tonic', 'burr-stone', 'clear-pane', 'reed-lamp'],
  zones: [1, 2, 3],
  flags: ['met-keeper', 'talks', 'fernreach-awake', 'tarn-angler-beaten'],
  tasks: ['light-fernreach'],
  events: ['basin-lit'],
} as const;

/**
 * The starter reduced to its hand-made core: only the hut and the meadow (with the hut's warp), the first five creatures and
 * their moves, and the first story. For tests that edit, count or swap parts of the project and want a small known one;
 * the complete game is `readProject()`.
 */
export function coreStarter(): DiskProject {
  const whole = readProject();
  const keep = <T,>(list: readonly T[] | undefined, ids: readonly unknown[], idOf: (x: T) => unknown): T[] => (list ?? []).filter(x => ids.includes(idOf(x)));
  const stored: Record<string, any> = structuredClone(whole.stored);
  stored.world.maps = [...CORE.maps];
  stored.moves = keep(stored.moves, CORE.moves, (m: { id: string }) => m.id);
  stored.species = keep(stored.species, CORE.species, (s: { id: string }) => s.id);
  stored.items = keep(stored.items, CORE.items, (i: { id: string }) => i.id);
  stored.encounters = keep(stored.encounters, CORE.zones, (e: { zone: number }) => e.zone);
  stored.flags = keep(stored.flags, CORE.flags, (f: { id: string }) => f.id);
  stored.tasks = keep(stored.tasks, CORE.tasks, (t: { id: string }) => t.id);
  stored.events = keep(stored.events, CORE.events, (e: { id: string }) => e.id);
  const maps: Record<string, any> = {};
  for (const name of CORE.maps) maps[name] = structuredClone(whole.maps[name]);
  maps.meadow.warps = maps.meadow.warps.filter((w: { to: { map: string } }) => w.to.map === 'hut');
  const tables: Record<string, Record<string, string>> = {};
  for (const [language, table] of Object.entries(whole.stringTables as Record<string, Record<string, string>>)) {
    tables[language] = Object.fromEntries(Object.entries(table).filter(([k]) => !/^maps\.(reedway|lanternford|cinderstair|glasswell)\./.test(k)));
  }
  return { stored, maps, atlases: whole.atlases, stringTables: tables };
}

// ---- Fixed worlds for the golden frames ----

/** The small fixed worlds the golden frames draw besides the starter (`tests/golden/scenes.ts`): none belongs to a game, so a game can change without touching them. */
export type FixtureName = 'plain' | 'regions' | 'relief';

const FIXTURE_W = 24;
const FIXTURE_H = 16;

/**
 * A 24 by 16 world, ringed by trees, whose ground runs in stripes three tiles wide (grass, path, tall grass, sand, water, beacon) so every
 * hue has something to colour. `plain` has one region. `regions` has two, by rows: the upper one plain, the lower one with a colour order
 * (the blues and violets first) and a tinted mist, and a person standing in each. `relief` has one region and the layers of heights: a
 * half-tile rock fence across x = 14, a two-tile tree wall at x = 9, ground a step higher from x = 19 and two steps from x = 21 on the lower rows,
 * with a person behind the fence (to its west) and one in front of it. The player starts at (6.5, 8.5), looking east; a scene may place them elsewhere.
 */
export function fixtureState(name: FixtureName): GameState {
  const n = FIXTURE_W * FIXTURE_H;
  const stripes = [TILE.grass!, TILE.path!, TILE.tallgrass!, TILE.sand!, TILE.water!, TILE.beacon!];
  const ground = new Uint8Array(n);
  const objects = new Uint8Array(n).fill(255);
  const collision = new Uint8Array(n);
  const regionIds = new Uint8Array(n);
  const walls = new Uint8Array(n);
  const levels = new Uint8Array(n);
  for (let y = 0; y < FIXTURE_H; y++) {
    for (let x = 0; x < FIXTURE_W; x++) {
      const i = y * FIXTURE_W + x;
      ground[i] = stripes[Math.floor(x / 3) % stripes.length]!;
      if (x === 0 || y === 0 || x === FIXTURE_W - 1 || y === FIXTURE_H - 1) objects[i] = TILE.tree!;
      if (name === 'regions' && y >= 8) regionIds[i] = 1;
      if (name === 'relief') {
        if (x === 14 && y >= 5 && y <= 11) {
          objects[i] = TILE.rock!;
          collision[i] = 1;
          walls[i] = 2;
        }
        if (x === 9 && y >= 7 && y <= 9) {
          objects[i] = TILE.tree!;
          collision[i] = 1;
          walls[i] = 8;
        }
        if (x >= 19) levels[i] = 1;
        if (x >= 21 && y >= 10) levels[i] = 2;
      }
    }
  }
  const person = (id: string, x: number, y: number) => ({ id, kind: 'person', x, y });
  const source: MapSource = {
    width: FIXTURE_W,
    height: FIXTURE_H,
    ground,
    objects,
    collision,
    regionIds,
    encounters: new Uint8Array(n),
    regions: name === 'regions'
      ? [{ name: 'Open', hue: 130 }, { name: 'Ordered', hue: 30, order: { mode: 'bands', bands: [{ from: 200, to: 290 }] }, mist: { hue: 215, strength: 0.3 } }]
      : [{ name: 'Open', hue: 130 }],
    ...(name === 'regions' ? { entities: [person('upper', 11.5, 6.5), person('lower', 11.5, 10.5)] } : {}),
    ...(name === 'relief' ? { entities: [person('behind', 11.5, 8.5), person('before', 15.5, 9.5)], wallHeights: walls, groundLevels: levels } : {}),
  };
  return createGame(worldFromMap(source, TILES, { x: 6, y: 8 }));
}

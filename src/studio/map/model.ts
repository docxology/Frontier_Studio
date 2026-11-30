// The map editing model: what each tool does to a map file, as commands for the studio's
// undo stack. Headless on purpose (no browser globals), so every action is tested in Node.
//
// A map file is held as the store holds it, layers as run-length rows (src/content/map.ts).
// A command on one map takes the file and returns the next file, touching only the rows it
// changes, and keeps the rows it replaced so undo restores them exactly, run strings and all.

import { HEIGHT_LIMITS, type LayerName, LAYER_NAMES, type MapFile, type MapHeights, type MapRegion, NO_OBJECT, encodeRow, parseRow } from '../../content/map.ts';
import type { TileKindDef } from '../../content/project.ts';
import { type Command, type CommandStack, insertItemCommand, removeItemCommand, setValueCommand } from '../commands.ts';
import type { ProjectStore } from '../store.ts';
import { mapFromWorld } from '../../world/authored.ts';
import { GENERATED_UNDER, generateWorld, generatorNames } from '../../world/generators/index.ts';
import { TILES } from '../../world/tiles.ts';

export const MIN_SIZE = 16;
export const MAX_SIZE = 255;
/** The largest tile coordinate the project's start can name (see src/content/schema.ts). */
export const MAX_START = 254;
export const MAP_NAME = /^[a-z][a-z0-9-]*$/;

export type Tool = 'brush' | 'fill' | 'rect' | 'pick';
export const TOOLS: readonly Tool[] = ['brush', 'fill', 'rect', 'pick'];

/** What a cell's collision value means, in the order of `COLLISION`. */
export const COLLISION_LABELS = ['The tile decides', 'Blocked', 'Open'] as const;

/**
 * The two height modes the workshop paints besides the five layers: how tall a wall stands (quarter tiles, 0 to
 * `HEIGHT_LIMITS.maxWall`) and the level the ground stands at (0 to `HEIGHT_LIMITS.maxLevel`). The file keeps them as
 * `heights.walls` and `heights.ground` (docs/PROJECT_FORMAT.md, Heights).
 */
export const HEIGHT_MODES = ['walls', 'levels'] as const;
export type HeightMode = (typeof HEIGHT_MODES)[number];
/** Anything the workshop paints: a layer of the file or a height mode. */
export type PaintLayer = LayerName | HeightMode;
export const isHeightMode = (layer: PaintLayer): layer is HeightMode => (HEIGHT_MODES as readonly string[]).includes(layer);
/** The part of `heights` in the file a mode is written to. */
export const HEIGHT_PART: Readonly<Record<HeightMode, keyof MapHeights>> = { walls: 'walls', levels: 'ground' };
/** The largest value of each mode. */
export const HEIGHT_MAX: Readonly<Record<HeightMode, number>> = { walls: HEIGHT_LIMITS.maxWall, levels: HEIGHT_LIMITS.maxLevel };

export interface Cell {
  readonly x: number;
  readonly y: number;
}

// ---- Reading a file --------------------------------------------------------

/** One layer as one byte per cell, row-major. Throws a sentence naming the row when a row cannot be read. */
export function readLayer(file: MapFile, layer: LayerName): Uint8Array {
  const out = new Uint8Array(file.width * file.height);
  file.layers[layer].forEach((row, y) => {
    const cells = parseRow(row, file.width);
    if (typeof cells === 'string') throw new Error(`Map '${file.name}', layer ${layer}, row ${y + 1}: ${cells}.`);
    out.set(cells, y * file.width);
  });
  return out;
}

/** A height mode as one byte per cell, row-major; all 0 when the file has no such part. */
export function readHeights(file: MapFile, mode: HeightMode): Uint8Array {
  const out = new Uint8Array(file.width * file.height);
  const part = HEIGHT_PART[mode];
  const rows = file.heights?.[part];
  if (rows === undefined) return out;
  if (rows.length !== file.height) throw new Error(`Map '${file.name}', heights.${part}: ${rows.length} rows, expected ${file.height}.`);
  rows.forEach((row, y) => {
    const cells = parseRow(row, file.width);
    if (typeof cells === 'string') throw new Error(`Map '${file.name}', heights.${part}, row ${y + 1}: ${cells}.`);
    out.set(cells, y * file.width);
  });
  return out;
}

/** One layer or height mode as one byte per cell. */
export const readPaintLayer = (file: MapFile, layer: PaintLayer): Uint8Array => (isHeightMode(layer) ? readHeights(file, layer) : readLayer(file, layer));

export const cellIndex = (file: Pick<MapFile, 'width'>, x: number, y: number): number => y * file.width + x;
export const inFile = (file: Pick<MapFile, 'width' | 'height'>, x: number, y: number): boolean => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < file.width && y < file.height;

/** The value of one cell of one layer. */
export function cellValue(file: MapFile, layer: LayerName, x: number, y: number): number {
  if (!inFile(file, x, y)) throw new Error(`(${x}, ${y}) is outside the ${file.width} by ${file.height} map '${file.name}'.`);
  const cells = parseRow(file.layers[layer][y], file.width);
  if (typeof cells === 'string') throw new Error(`Map '${file.name}', layer ${layer}, row ${y + 1}: ${cells}.`);
  return cells[x]!;
}

/** The kinds of a tileset, the part of it the model needs. */
export interface KindInfo {
  readonly key: string;
  readonly solid: boolean;
}

/** True when the player could not stand on the cell: the same rule the project's validation applies to the start. */
export function blockedAt(file: MapFile, kinds: readonly KindInfo[], x: number, y: number): boolean {
  const collision = cellValue(file, 'collision', x, y);
  if (collision === 1) return true;
  if (collision === 2) return false;
  const object = cellValue(file, 'objects', x, y);
  const kind = kinds[object !== NO_OBJECT ? object : cellValue(file, 'ground', x, y)];
  return kind === undefined ? false : kind.solid;
}

/** The value range a layer accepts, as a sentence-ready check; null when `value` is acceptable. */
export function valueProblem(layer: PaintLayer, value: number, limits: { readonly kinds: number; readonly regions: number }): string | null {
  if (!Number.isInteger(value) || value < 0 || value > 255) return `${value} is not a whole number from 0 to 255.`;
  switch (layer) {
    case 'walls':
      return value <= HEIGHT_LIMITS.maxWall ? null : `A wall is 0 to ${HEIGHT_LIMITS.maxWall} quarter tiles tall; there is no ${value}.`;
    case 'levels':
      return value <= HEIGHT_LIMITS.maxLevel ? null : `The ground level is 0 to ${HEIGHT_LIMITS.maxLevel}; there is no ${value}.`;
    case 'ground':
      return value < limits.kinds ? null : `The tileset has ${limits.kinds} tile kinds, numbered from 0; there is no ${value}.`;
    case 'objects':
      return value === NO_OBJECT || value < limits.kinds ? null : `The tileset has ${limits.kinds} tile kinds, numbered from 0; there is no ${value}. ${NO_OBJECT} means no object.`;
    case 'collision':
      return value <= 2 ? null : 'Collision is 0 (the tile decides), 1 (blocked) or 2 (open).';
    case 'regions':
      return value < limits.regions ? null : `The map has ${limits.regions} region${limits.regions === 1 ? '' : 's'}, numbered from 0; there is no ${value}.`;
    case 'encounters':
      return null;
  }
}

// ---- Which cells a tool touches --------------------------------------------

function lineBetween(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    out.push({ x, y });
    if (x === b.x && y === b.y) return out;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

/** The cells a brush stroke covers: a square of `size` cells on each point, joined by straight lines. Inside the map only, each once, in the order painted. */
export function brushCells(file: Pick<MapFile, 'width' | 'height'>, points: readonly Cell[], size: number): number[] {
  if (!Number.isInteger(size) || size < 1 || size > 16) throw new Error(`A brush is 1 to 16 cells wide, not ${size}.`);
  const seen = new Set<number>();
  const out: number[] = [];
  const back = Math.floor((size - 1) / 2);
  const add = (cx: number, cy: number) => {
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        const x = cx - back + dx;
        const y = cy - back + dy;
        if (!inFile(file, x, y)) continue;
        const i = y * file.width + x;
        if (seen.has(i)) continue;
        seen.add(i);
        out.push(i);
      }
    }
  };
  points.forEach((p, i) => {
    for (const c of i === 0 ? [p] : lineBetween(points[i - 1]!, p)) add(c.x, c.y);
  });
  return out;
}

/** The cells of the rectangle with opposite corners `a` and `b`, clipped to the map. */
export function rectCells(file: Pick<MapFile, 'width' | 'height'>, a: Cell, b: Cell): number[] {
  const x0 = Math.max(0, Math.min(a.x, b.x));
  const x1 = Math.min(file.width - 1, Math.max(a.x, b.x));
  const y0 = Math.max(0, Math.min(a.y, b.y));
  const y1 = Math.min(file.height - 1, Math.max(a.y, b.y));
  const out: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(y * file.width + x);
  return out;
}

/** The cells joined to (x, y) by sides that hold the same value, including it. */
export function fillCells(file: Pick<MapFile, 'width' | 'height'>, values: Uint8Array, x: number, y: number): number[] {
  if (!inFile(file, x, y)) return [];
  const target = values[y * file.width + x]!;
  const seen = new Uint8Array(values.length);
  const out: number[] = [];
  const stack = [y * file.width + x];
  seen[stack[0]!] = 1;
  while (stack.length > 0) {
    const i = stack.pop()!;
    out.push(i);
    const cx = i % file.width;
    const cy = (i - cx) / file.width;
    for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]] as const) {
      if (!inFile(file, nx, ny)) continue;
      const n = ny * file.width + nx;
      if (seen[n] || values[n] !== target) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  return out.sort((a, b) => a - b);
}

/** Of `cells`, those that do not already hold `value`. */
export const changedCells = (values: Uint8Array, cells: readonly number[], value: number): number[] => cells.filter(i => values[i] !== value);

// ---- Painting ---------------------------------------------------------------

/** Set the cells of one layer. Only the rows that hold a cell are rewritten, and undo puts the old rows back. */
export function paintCommand(map: string, layer: LayerName, cells: readonly number[], value: number, label: string): Command {
  let before = new Map<number, string>();
  return {
    label,
    target: { map },
    apply(current) {
      const file = current as MapFile;
      const rows = file.layers[layer].slice();
      before = new Map();
      const byRow = new Map<number, number[]>();
      for (const i of cells) {
        if (!Number.isInteger(i) || i < 0 || i >= file.width * file.height) throw new Error(`Cell ${i} is outside the map '${file.name}'.`);
        const y = Math.floor(i / file.width);
        const list = byRow.get(y);
        if (list) list.push(i % file.width);
        else byRow.set(y, [i % file.width]);
      }
      for (const [y, xs] of byRow) {
        const parsed = parseRow(rows[y], file.width);
        if (typeof parsed === 'string') throw new Error(`Map '${file.name}', layer ${layer}, row ${y + 1}: ${parsed}.`);
        for (const x of xs) parsed[x] = value;
        before.set(y, rows[y]!);
        rows[y] = encodeRow(parsed);
      }
      return { ...file, layers: { ...file.layers, [layer]: rows } };
    },
    revert(current) {
      const file = current as MapFile;
      const rows = file.layers[layer].slice();
      for (const [y, row] of before) rows[y] = row;
      return { ...file, layers: { ...file.layers, [layer]: rows } };
    },
  };
}

export interface PaintResult {
  /** How many cells changed; 0 means nothing was run and no undo step exists. */
  readonly changed: number;
}

const HEIGHT_NAMES: Readonly<Record<HeightMode, string>> = { walls: 'wall height', levels: 'ground level' };

/**
 * Set the cells of one height mode. The part of `heights` is made (all 0) when the file has none, and undo puts back the
 * `heights` the file had, or none at all.
 */
export function paintHeightsCommand(map: string, mode: HeightMode, cells: readonly number[], value: number, label: string): Command {
  const part = HEIGHT_PART[mode];
  let before: MapHeights | undefined;
  return {
    label,
    target: { map },
    apply(current) {
      const file = current as MapFile;
      before = file.heights;
      const rows = (before?.[part] ?? Array.from({ length: file.height }, () => encodeRow(new Array<number>(file.width).fill(0)))).slice();
      const byRow = new Map<number, number[]>();
      for (const i of cells) {
        if (!Number.isInteger(i) || i < 0 || i >= file.width * file.height) throw new Error(`Cell ${i} is outside the map '${file.name}'.`);
        const y = Math.floor(i / file.width);
        const list = byRow.get(y);
        if (list) list.push(i % file.width);
        else byRow.set(y, [i % file.width]);
      }
      for (const [y, xs] of byRow) {
        const parsed = parseRow(rows[y], file.width);
        if (typeof parsed === 'string') throw new Error(`Map '${file.name}', heights.${part}, row ${y + 1}: ${parsed}.`);
        for (const x of xs) parsed[x] = value;
        rows[y] = encodeRow(parsed);
      }
      return { ...file, heights: { ...before, [part]: rows } };
    },
    revert(current) {
      const { heights: _now, ...rest } = current as MapFile;
      return before === undefined ? rest : { ...rest, heights: before };
    },
  };
}

/** Paint `cells` as one undo step, skipping cells that already hold the value. */
export function paintCells(stack: CommandStack, file: MapFile, layer: PaintLayer, cells: readonly number[], value: number, verb = 'Paint'): PaintResult {
  const changed = changedCells(readPaintLayer(file, layer), cells, value);
  if (changed.length === 0) return { changed: 0 };
  const what = isHeightMode(layer) ? HEIGHT_NAMES[layer] : layer;
  const label = changed.length === 1 ? `${verb} 1 ${what} cell` : `${verb} ${changed.length} ${what} cells`;
  const command = isHeightMode(layer) ? paintHeightsCommand(file.name, layer, changed, value, label) : paintCommand(file.name, layer, changed, value, label);
  stack.group(label, () => stack.run(command));
  return { changed: changed.length };
}

// ---- Size -------------------------------------------------------------------

function sizeProblem(width: number, height: number): string | null {
  for (const [what, v] of [['width', width], ['height', height]] as const) {
    if (!Number.isInteger(v) || v < MIN_SIZE || v > MAX_SIZE) return `A map's ${what} is a whole number from ${MIN_SIZE} to ${MAX_SIZE}, not ${v}.`;
  }
  return null;
}

/** The map file with its size changed. Content stays where it is, measured from the top left; new cells get `pad` as ground and nothing else. */
export function resizeFile(file: MapFile, width: number, height: number, pad: number): MapFile {
  const bad = sizeProblem(width, height);
  if (bad) throw new Error(bad);
  const layers = {} as Record<LayerName, string[]>;
  const filler: Record<LayerName, number> = { ground: pad, objects: NO_OBJECT, collision: 0, regions: 0, encounters: 0 };
  for (const layer of LAYER_NAMES) {
    const cells = readLayer(file, layer);
    const rows: string[] = [];
    for (let y = 0; y < height; y++) {
      const row = new Array<number>(width).fill(filler[layer]);
      if (y < file.height) for (let x = 0; x < Math.min(width, file.width); x++) row[x] = cells[y * file.width + x]!;
      rows.push(encodeRow(row));
    }
    layers[layer] = rows;
  }
  // The heights keep their place the same way: what is there stays, new cells stand at 0.
  let heights: MapHeights | undefined;
  if (file.heights) {
    const parts: { walls?: string[]; ground?: string[] } = {};
    for (const mode of HEIGHT_MODES) {
      if (file.heights[HEIGHT_PART[mode]] === undefined) continue;
      const cells = readHeights(file, mode);
      const rows: string[] = [];
      for (let y = 0; y < height; y++) {
        const row = new Array<number>(width).fill(0);
        if (y < file.height) for (let x = 0; x < Math.min(width, file.width); x++) row[x] = cells[y * file.width + x]!;
        rows.push(encodeRow(row));
      }
      parts[HEIGHT_PART[mode] as 'walls' | 'ground'] = rows;
    }
    heights = parts;
  }
  const { heights: _old, ...rest } = file;
  return { ...rest, width, height, layers, ...(heights ? { heights } : {}) };
}

/** A sentence saying why the map cannot be resized as asked (its size is out of range, or an entity or the start would fall outside), or null. */
export function resizeProblem(project: unknown, file: MapFile, width: number, height: number): string | null {
  const bad = sizeProblem(width, height);
  if (bad) return bad;
  for (const e of file.entities ?? []) {
    if (e.x >= width || e.y >= height) return `The entity '${e.id}' stands at (${e.x}, ${e.y}), outside ${width} by ${height}. Move or remove it first.`;
  }
  const start = startOf(project);
  if (start && start.map === file.name && (start.x >= width || start.y >= height)) return `The start position (${start.x}, ${start.y}) would fall outside ${width} by ${height}. Set the start first.`;
  return null;
}

/** Change a map's size. Undo gives back the file as it was. */
export function resizeCommand(map: string, width: number, height: number, pad: number): Command {
  let before: unknown;
  return {
    label: `Resize ${map} to ${width} by ${height}`,
    target: { map },
    apply(current) {
      before = current;
      return resizeFile(current as MapFile, width, height, pad);
    },
    revert() {
      return before;
    },
  };
}

// ---- Generated terrain (W-11) -------------------------------------------------

/** The generators the workshop offers, by the name the project's format uses, with the words a creator sees. */
export const GENERATOR_TITLES: Readonly<Record<string, string>> = { sample: 'Meadows and roads', cave: 'Cave', islands: 'Islands', town: 'Walled town' };

/** The generators the workshop offers: every registered one, titled. A registered generator with no title shows its name. */
export const generatorChoices = (): { readonly name: string; readonly title: string }[] => generatorNames().map(name => ({ name, title: GENERATOR_TITLES[name] ?? name }));

/** A sentence saying why a map's tileset cannot take generated terrain (the generators draw with the built-in kinds, by position), or null. */
export function generateProblem(project: unknown, file: MapFile): string | null {
  const kinds = tilesetOf(project, file)?.kinds;
  if (!kinds) return `The map '${file.name}' names a tileset the project does not have.`;
  const wrong = TILES.find(t => kinds[t.id]?.key !== t.key);
  return wrong ? `Generated terrain is drawn with the built-in tile kinds, in their order, and the tileset '${file.tileset}' has '${kinds[wrong.id]?.key ?? 'nothing'}' where the built-in set has '${wrong.key}' (kind ${wrong.id}).` : null;
}

/** The generated terrain for a map file's own size and regions, as new rows of its ground, objects, collision and regions layers, and the tile the world's start would be. Throws the generator's sentence when the map is too small. */
export function generatedLayers(file: MapFile, generator: string, seed: number): { readonly layers: Pick<MapFile['layers'], 'ground' | 'objects' | 'collision' | 'regions'>; readonly start: Cell } {
  const world = generateWorld(generator, seed, { width: file.width, height: file.height, regions: file.regions.map(({ name, hue, order, mist }) => ({ name, hue, ...(order ? { order } : {}), ...(mist ? { mist } : {}) })) });
  const source = mapFromWorld(world, GENERATED_UNDER);
  const rows = (cells: Uint8Array): string[] => Array.from({ length: file.height }, (_, y) => encodeRow(cells.subarray(y * file.width, (y + 1) * file.width)));
  return { layers: { ground: rows(source.ground), objects: rows(source.objects), collision: rows(source.collision), regions: rows(source.regionIds) }, start: { x: Math.floor(world.spawn.x), y: Math.floor(world.spawn.y) } };
}

/**
 * Replace a map's ground, objects, collision and regions layers with terrain from a seeded generator, as one undo step. The map keeps its size, its
 * region list, its entities, warps and encounter zones (a thing the new terrain leaves on blocked ground is listed by the validation). When the
 * game starts on this map, the start moves to the generated one. Returns whether it did. Throws a sentence when the terrain cannot be made.
 */
export function generateTerrain(store: ProjectStore, stack: CommandStack, map: string, generator: string, seed: number): { readonly movedStart: boolean } {
  const file = store.maps[map] as MapFile | undefined;
  if (!file) throw new Error(`There is no map named '${map}' in the project.`);
  if (!generatorNames().includes(generator)) throw new Error(`There is no generator '${generator}'; the generators are ${generatorNames().join(', ')}.`);
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error(`A seed is a whole number from 0 to 4294967295, not ${seed}.`);
  const why = generateProblem(store.value, file);
  if (why) throw new Error(why);
  const { layers, start } = generatedLayers(file, generator, seed);
  const label = `Generate ${generator} terrain on ${map} (seed ${seed})`;
  const world = authoredWorld(store.value);
  const movedStart = world?.start.map === map;
  let before: unknown;
  stack.group(label, () => {
    stack.run({
      label,
      target: { map },
      apply(current) {
        before = current;
        return { ...(current as MapFile), layers: { ...(current as MapFile).layers, ...layers } };
      },
      revert() {
        return before;
      },
    });
    if (movedStart) stack.run(setValueCommand(label, ['world', 'start'], { map, x: start.x, y: start.y }));
  });
  return { movedStart };
}

// ---- Maps in the project ----------------------------------------------------

/** What the project says about its world, when the world is authored. */
export interface AuthoredInfo {
  readonly maps: readonly string[];
  readonly start: { readonly map: string; readonly x: number; readonly y: number };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The authored world of a project value, or null for a generated world or anything unreadable. */
export function authoredWorld(project: unknown): AuthoredInfo | null {
  const world = isObject(project) ? project.world : undefined;
  if (!isObject(world) || !Array.isArray(world.maps) || !isObject(world.start)) return null;
  const { map, x, y } = world.start;
  if (typeof map !== 'string' || typeof x !== 'number' || typeof y !== 'number') return null;
  return { maps: world.maps.filter((m): m is string => typeof m === 'string'), start: { map, x, y } };
}

const startOf = (project: unknown) => authoredWorld(project)?.start ?? null;

/** The tileset a map file names, as the project holds it: its kinds, in order. Null when the project has no such tileset. */
export function tilesetOf(project: unknown, file: unknown): { readonly id: string; readonly kinds: readonly TileKindDef[] } | null {
  const id = isObject(file) ? file.tileset : undefined;
  const sets = isObject(project) && Array.isArray(project.tilesets) ? project.tilesets : [];
  const found = sets.find(t => isObject(t) && t.id === id);
  if (!isObject(found) || !Array.isArray(found.kinds) || typeof found.id !== 'string') return null;
  return { id: found.id, kinds: found.kinds as TileKindDef[] };
}

/** A blank map: all ground of one kind, no objects, nothing blocked, one region, no encounters. */
export function newMapFile(name: string, width: number, height: number, tileset: string, ground: number, regions: readonly MapRegion[]): MapFile {
  const bad = sizeProblem(width, height);
  if (bad) throw new Error(bad);
  const row = (v: number) => encodeRow(new Array<number>(width).fill(v));
  const rows = (v: number) => Array.from({ length: height }, () => row(v));
  return {
    format: 1,
    name,
    width,
    height,
    tileset,
    regions: (regions.length > 0 ? regions : [{ name: 'Region', hue: 128 }]).map(r => ({ name: r.name, hue: r.hue })),
    layers: { ground: rows(ground), objects: rows(NO_OBJECT), collision: rows(0), regions: rows(0), encounters: rows(0) },
  };
}

/**
 * A command on the project that adds or removes one map file in the store's map record, and
 * puts the record back as it was on undo. It leaves the project value alone; pair it with a
 * change to `world.maps` so the project and its files agree.
 */
function mapFileCommand(store: ProjectStore, label: string, name: string, file: unknown | undefined): Command {
  let before: Readonly<Record<string, unknown>> = {};
  return {
    label,
    apply(current) {
      before = store.maps;
      store.updateMaps(maps => {
        if (file === undefined) {
          const { [name]: _gone, ...rest } = maps;
          return rest;
        }
        return { ...maps, [name]: file };
      });
      return current;
    },
    revert(current) {
      const restore = before;
      store.updateMaps(() => restore);
      return current;
    },
  };
}

export interface NewMap {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** The tile kind the ground is filled with. */
  readonly ground: number;
  /** The tileset id; the project's first when omitted. */
  readonly tileset?: string;
  readonly regions?: readonly MapRegion[];
}

/** Add a map to the project: its file and its place in `world.maps`, as one undo step. Throws a sentence when it cannot. */
export function createMap(store: ProjectStore, stack: CommandStack, spec: NewMap): void {
  const world = authoredWorld(store.value);
  if (!world) throw new Error('This project has a generated world, which has no map files. Bake one into a map file first (node tools/bake-map.mjs).');
  if (!MAP_NAME.test(spec.name)) throw new Error(`A map's name is lowercase letters, digits and hyphens, starting with a letter; '${spec.name}' is not.`);
  if (world.maps.includes(spec.name) || Object.hasOwn(store.maps, spec.name)) throw new Error(`There is already a map named '${spec.name}'.`);
  if (world.maps.length >= 255) throw new Error('A world lists at most 255 maps.');
  const sets = isObject(store.value) && Array.isArray(store.value.tilesets) ? store.value.tilesets : [];
  const tileset = spec.tileset ?? (isObject(sets[0]) && typeof sets[0].id === 'string' ? sets[0].id : undefined);
  const kinds = tilesetOf(store.value, { tileset })?.kinds;
  if (tileset === undefined || !kinds) throw new Error('The project has no tileset to paint a map with.');
  const bad = valueProblem('ground', spec.ground, { kinds: kinds.length, regions: 1 });
  if (bad) throw new Error(`The ground tile: ${bad}`);
  const file = newMapFile(spec.name, spec.width, spec.height, tileset, spec.ground, spec.regions ?? []);
  const label = `Create map ${spec.name}`;
  // The file goes in first, so no one sees a listed map with no file; undo takes the name out first.
  stack.group(label, () => {
    stack.run(mapFileCommand(store, label, spec.name, file));
    stack.run(insertItemCommand(label, ['world', 'maps'], spec.name));
  });
}

/** Remove a map from the project: its name in `world.maps` and its file, as one undo step. The start map cannot be deleted. */
export function deleteMap(store: ProjectStore, stack: CommandStack, name: string): void {
  const world = authoredWorld(store.value);
  if (!world) throw new Error('This project has a generated world, which has no map files to delete.');
  const index = world.maps.indexOf(name);
  if (index < 0) throw new Error(`There is no map named '${name}' in the project.`);
  if (world.start.map === name) throw new Error(`'${name}' is the start map, the one the game begins on. Set the start on another map first.`);
  const label = `Delete map ${name}`;
  stack.group(label, () => {
    stack.run(removeItemCommand(label, ['world', 'maps'], index));
    stack.run(mapFileCommand(store, label, name, undefined));
  });
}

/** Make (x, y) in `map` the start of the game, as one undo step. Throws a sentence when the player could not stand there. */
export function setStart(store: ProjectStore, stack: CommandStack, map: string, x: number, y: number): void {
  const world = authoredWorld(store.value);
  if (!world) throw new Error('This project has a generated world, which has no start position to set here.');
  const file = store.maps[map] as MapFile | undefined;
  if (!file || !world.maps.includes(map)) throw new Error(`There is no map named '${map}' in the project.`);
  if (!inFile(file, x, y) || x > MAX_START || y > MAX_START) throw new Error(`(${x}, ${y}) is outside the map '${map}'.`);
  const kinds = tilesetOf(store.value, file)?.kinds;
  if (!kinds) throw new Error(`The map '${map}' names a tileset the project does not have.`);
  if (blockedAt(file, kinds, x, y)) throw new Error(`(${x}, ${y}) in '${map}' is blocked; the player could not stand there.`);
  stack.group('Set start position', () => stack.run(setValueCommand('Set start position', ['world', 'start'], { map, x, y })));
}

// ---- Focus ------------------------------------------------------------------

/** Where a validation path points, as far as the map workshop can show it. */
export interface Focus {
  readonly map?: string;
  /** The position in `world.maps`, when the path names a map by position. */
  readonly mapIndex?: number;
  readonly layer?: LayerName;
  /** A row of the layer, counted from 0. */
  readonly row?: number;
  readonly entity?: number;
  /** The path is the start position. */
  readonly start?: boolean;
}

/** Read a validation path (`maps/<name>.json#layers.ground[3]`, `world.start.x`, `world.maps[1]`). Anything else gives an empty focus. */
export function parseFocus(path: string | undefined): Focus {
  if (!path) return {};
  const hash = path.indexOf('#');
  if (hash >= 0) {
    const map = /^maps\/(.*)\.json$/.exec(path.slice(0, hash))?.[1];
    if (map === undefined) return {};
    const rest = path.slice(hash + 1);
    const layer = /^layers\.([a-z]+)(?:\[(\d+)\])?/.exec(rest);
    if (layer && (LAYER_NAMES as readonly string[]).includes(layer[1]!)) return { map, layer: layer[1] as LayerName, ...(layer[2] === undefined ? {} : { row: Number(layer[2]) }) };
    const entity = /^entities\[(\d+)\]/.exec(rest);
    if (entity) return { map, entity: Number(entity[1]) };
    return { map };
  }
  if (path === 'world.start' || path.startsWith('world.start.')) return { start: true };
  const listed = /^world\.maps\[(\d+)\]/.exec(path);
  if (listed) return { mapIndex: Number(listed[1]) };
  return {};
}

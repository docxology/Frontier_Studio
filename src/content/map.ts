// The map file: one authored map as plain JSON, projects/<id>/maps/<name>.json.
// docs/PROJECT_FORMAT.md describes it. This module holds its types, its validation
// (every problem, with a path into the file) and the run-length coding of its rows.
// Turning a decoded map into a runnable world is src/world/authored.ts.

export const MAP_FORMAT = 1;

/** The layers every map file carries, in file order. */
export const LAYER_NAMES = ['ground', 'objects', 'collision', 'regions', 'encounters'] as const;
export type LayerName = (typeof LAYER_NAMES)[number];

/** An objects-layer value meaning no object stands on the cell. */
export const NO_OBJECT = 255;

/** A collision-layer value: the tile kind decides, or the cell is forced blocked or open. */
export const COLLISION = { byTile: 0, blocked: 1, open: 2 } as const;

export interface MapRegion {
  readonly name: string;
  /** Signature hue in degrees, [0, 360). */
  readonly hue: number;
}

/** The stored form. Each layer is one run-length string per row, top row first. */
export interface MapFile {
  readonly format: number;
  /** Matches the file name and the name the project lists. */
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** The id of a tileset in the project. */
  readonly tileset: string;
  /** Present when the map was baked from a generator, so it can be baked again. */
  readonly generated?: { readonly generator: string; readonly seed: number };
  /** The regions the `regions` layer indexes. */
  readonly regions: readonly MapRegion[];
  readonly layers: Readonly<Record<LayerName, readonly string[]>>;
}

/** A map file decoded to one byte per cell, row-major. */
export interface DecodedMap {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly tileset: string;
  readonly generated?: { readonly generator: string; readonly seed: number };
  readonly regions: readonly MapRegion[];
  readonly ground: Uint8Array;
  readonly objects: Uint8Array;
  readonly collision: Uint8Array;
  readonly regionIds: Uint8Array;
  readonly encounters: Uint8Array;
}

export interface MapProblem {
  readonly path: string;
  readonly message: string;
}

export class MapError extends Error {
  readonly problems: readonly MapProblem[];
  constructor(problems: readonly MapProblem[]) {
    super(`The map file has ${problems.length} problem(s):\n` + problems.map(p => `  ${p.path || '(root)'}: ${p.message}`).join('\n'));
    this.name = 'MapError';
    this.problems = problems;
  }
}

// ---- Rows -------------------------------------------------------------------

/** One row as runs: `7` is one cell of value 7, `7x12` is twelve. Runs are separated by spaces. */
export function encodeRow(values: ArrayLike<number>): string {
  const runs: string[] = [];
  for (let i = 0; i < values.length; ) {
    let j = i + 1;
    while (j < values.length && values[j] === values[i]) j++;
    runs.push(j - i === 1 ? String(values[i]) : `${values[i]}x${j - i}`);
    i = j;
  }
  return runs.join(' ');
}

const RUN = /^(\d+)(?:x(\d+))?$/;

/** The values a row holds, or a sentence saying what is wrong with it. `width` caps the work done on a bad row. */
export function parseRow(row: unknown, width: number): number[] | string {
  if (typeof row !== 'string') return 'a row is a string of runs such as "0x12 4 0x3"';
  const out: number[] = [];
  const runs = row.trim() === '' ? [] : row.trim().split(/\s+/);
  for (const [n, run] of runs.entries()) {
    const m = RUN.exec(run);
    if (!m) return `run ${n + 1} ('${run}') is not a value or a value x count`;
    const value = Number(m[1]);
    const count = m[2] === undefined ? 1 : Number(m[2]);
    if (value > 255) return `run ${n + 1} ('${run}') has the value ${value}; values are 0 to 255`;
    if (count < 1) return `run ${n + 1} ('${run}') has a count of 0`;
    if (out.length + count > width) return `the row covers more than ${width} cells`;
    for (let k = 0; k < count; k++) out.push(value);
  }
  return out.length === width ? out : `the row covers ${out.length} cells, expected ${width}`;
}

// ---- Validation -------------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): boolean => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export interface MapCheckOptions {
  /** How many tile kinds the map's tileset has; ground and objects must name one of them. Unchecked when absent (up to 254 are possible). */
  readonly kinds?: number;
}

/** Every problem in a parsed map file, never just the first. An empty list means it decodes. */
export function validateMap(value: unknown, options: MapCheckOptions = {}): MapProblem[] {
  const problems: MapProblem[] = [];
  const bad = (path: string, message: string): void => void problems.push({ path, message });
  if (!isObject(value)) return [{ path: '', message: 'a map file is a JSON object' }];

  if (value.format !== MAP_FORMAT) bad('format', `expected ${MAP_FORMAT}`);
  if (typeof value.name !== 'string' || !/^[a-z][a-z0-9-]*$/.test(value.name)) bad('name', 'a lowercase name is required');
  const sized = (key: 'width' | 'height'): number => {
    const v = value[key];
    if (isInt(v, 16, 255)) return v as number;
    bad(key, 'an integer from 16 to 255 is required');
    return -1;
  };
  const width = sized('width');
  const height = sized('height');
  if (typeof value.tileset !== 'string' || value.tileset === '') bad('tileset', 'the id of a tileset is required');
  if (value.generated !== undefined) {
    const g = value.generated;
    if (!isObject(g) || typeof g.generator !== 'string' || g.generator === '' || !Number.isInteger(g.seed)) bad('generated', 'expected { "generator": a name, "seed": an integer }');
  }

  let regionCount = -1;
  if (!Array.isArray(value.regions) || value.regions.length < 1 || value.regions.length > 255) bad('regions', 'between 1 and 255 regions are required');
  else {
    regionCount = value.regions.length;
    value.regions.forEach((r, i) => {
      if (!isObject(r)) return bad(`regions[${i}]`, 'an object is required');
      if (typeof r.name !== 'string' || r.name === '') bad(`regions[${i}].name`, 'a non-empty string is required');
      if (typeof r.hue !== 'number' || !(r.hue >= 0 && r.hue < 360)) bad(`regions[${i}].hue`, 'a hue in [0, 360) is required');
    });
  }

  if (!isObject(value.layers)) {
    bad('layers', `an object with the layers ${LAYER_NAMES.join(', ')} is required`);
    return problems;
  }
  const limits: Record<LayerName, { max: number; allow?: number; what: string }> = {
    ground: { max: (options.kinds ?? 255) - 1, what: options.kinds === undefined ? 'a tile kind id' : `a tile kind id from 0 to ${options.kinds - 1}` },
    objects: { max: (options.kinds ?? 255) - 1, allow: NO_OBJECT, what: options.kinds === undefined ? `a tile kind id or ${NO_OBJECT} for none` : `a tile kind id from 0 to ${options.kinds - 1}, or ${NO_OBJECT} for none` },
    collision: { max: 2, what: '0 (the tile decides), 1 (blocked) or 2 (open)' },
    regions: { max: regionCount > 0 ? regionCount - 1 : 255, what: regionCount > 0 ? `a region id from 0 to ${regionCount - 1}` : 'a region id' },
    encounters: { max: 255, what: 'an encounter zone id from 0 to 255' },
  };
  for (const name of Object.keys(value.layers)) if (!(LAYER_NAMES as readonly string[]).includes(name)) bad(`layers.${name}`, `not a layer; the layers are ${LAYER_NAMES.join(', ')}`);
  for (const layer of LAYER_NAMES) {
    const rows = value.layers[layer];
    const path = `layers.${layer}`;
    if (!Array.isArray(rows)) {
      bad(path, 'a list of rows is required');
      continue;
    }
    if (height >= 0 && rows.length !== height) bad(path, `${rows.length} rows, expected ${height}`);
    if (width < 0) continue;
    const { max, allow, what } = limits[layer];
    rows.forEach((row, y) => {
      const cells = parseRow(row, width);
      if (typeof cells === 'string') return bad(`${path}[${y}]`, cells);
      const x = cells.findIndex(v => v > max && v !== allow);
      if (x >= 0) bad(`${path}[${y}]`, `cell ${x} holds ${cells[x]}; expected ${what}`);
    });
  }
  return problems;
}

// ---- Decoding and encoding --------------------------------------------------

/** A map file as arrays. Throws a `MapError` listing every problem when the file is not valid. */
export function decodeMap(value: unknown, options: MapCheckOptions = {}): DecodedMap {
  const problems = validateMap(value, options);
  if (problems.length > 0) throw new MapError(problems);
  const file = value as MapFile;
  const layer = (name: LayerName): Uint8Array => {
    const out = new Uint8Array(file.width * file.height);
    file.layers[name].forEach((row, y) => out.set(parseRow(row, file.width) as number[], y * file.width));
    return out;
  };
  return {
    name: file.name,
    width: file.width,
    height: file.height,
    tileset: file.tileset,
    ...(file.generated ? { generated: { ...file.generated } } : {}),
    regions: file.regions.map(r => ({ name: r.name, hue: r.hue })),
    ground: layer('ground'),
    objects: layer('objects'),
    collision: layer('collision'),
    regionIds: layer('regions'),
    encounters: layer('encounters'),
  };
}

/** The stored form of a decoded map. */
export function encodeMap(map: DecodedMap): MapFile {
  const rows = (cells: Uint8Array): string[] => Array.from({ length: map.height }, (_, y) => encodeRow(cells.subarray(y * map.width, (y + 1) * map.width)));
  return {
    format: MAP_FORMAT,
    name: map.name,
    width: map.width,
    height: map.height,
    tileset: map.tileset,
    ...(map.generated ? { generated: { ...map.generated } } : {}),
    regions: map.regions.map(r => ({ name: r.name, hue: r.hue })),
    layers: { ground: rows(map.ground), objects: rows(map.objects), collision: rows(map.collision), regions: rows(map.regionIds), encounters: rows(map.encounters) },
  };
}

/** The text of a map file: one row per line, so a changed tile is a changed line. */
export const formatMap = (file: MapFile): string => JSON.stringify(file, null, 2) + '\n';

// The project format: everything a game made in the studio consists of.
// A project is plain JSON; docs/PROJECT_FORMAT.md describes it in prose.

export const PROJECT_FORMAT = 1;

export interface RegionDef {
  readonly name: string;
  /** Signature hue in degrees, [0, 360). */
  readonly hue: number;
}

export interface WorldDef {
  /** A name from the generator registry in src/world/generators/. */
  readonly generator: string;
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly regions: readonly RegionDef[];
}

export interface MoveDef {
  readonly id: string;
  readonly name: string;
  readonly hue: number | null;
  readonly power: number;
}

export interface SpeciesDef {
  readonly id: string;
  readonly name: string;
  /** `null` is an achromatic creature. */
  readonly hue: number | null;
  readonly stats: { readonly vigor: number; readonly force: number; readonly guard: number; readonly pace: number };
  readonly moves: readonly string[];
}

export interface Project {
  readonly format: number;
  readonly id: string;
  readonly name: string;
  readonly world: WorldDef;
  readonly moves: readonly MoveDef[];
  readonly species: readonly SpeciesDef[];
}

export interface Problem {
  readonly path: string;
  readonly message: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isHue = (v: unknown): boolean => typeof v === 'number' && v >= 0 && v < 360;
const isCount = (v: unknown, min: number, max: number): boolean => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Every problem found, never just the first. An empty list means the value is a Project. */
export function validateProject(value: unknown, generators: readonly string[] = ['sample']): Problem[] {
  const problems: Problem[] = [];
  const bad = (path: string, message: string) => problems.push({ path, message });
  if (!isObject(value)) return [{ path: '', message: 'a project is a JSON object' }];
  if (value.format !== PROJECT_FORMAT) bad('format', `expected ${PROJECT_FORMAT}`);
  for (const key of ['id', 'name']) if (typeof value[key] !== 'string' || value[key] === '') bad(key, 'a non-empty string is required');

  const world = value.world;
  if (!isObject(world)) bad('world', 'an object is required');
  else {
    if (typeof world.generator !== 'string' || !generators.includes(world.generator)) bad('world.generator', `expected one of: ${generators.join(', ')}`);
    if (!Number.isInteger(world.seed)) bad('world.seed', 'an integer is required');
    if (!isCount(world.width, 16, 255)) bad('world.width', 'an integer from 16 to 255 is required');
    if (!isCount(world.height, 16, 255)) bad('world.height', 'an integer from 16 to 255 is required');
    if (!Array.isArray(world.regions) || world.regions.length === 0 || world.regions.length > 255) bad('world.regions', 'between 1 and 255 regions are required');
    else world.regions.forEach((r, i) => {
      if (!isObject(r) || typeof r.name !== 'string' || r.name === '') bad(`world.regions[${i}].name`, 'a non-empty string is required');
      if (!isObject(r) || !isHue(r.hue)) bad(`world.regions[${i}].hue`, 'a hue in [0, 360) is required');
    });
  }

  const ids = (list: unknown, path: string, each: (item: Record<string, unknown>, at: string) => void): Set<string> => {
    const seen = new Set<string>();
    if (!Array.isArray(list)) {
      bad(path, 'a list is required');
      return seen;
    }
    list.forEach((item, i) => {
      const at = `${path}[${i}]`;
      if (!isObject(item)) return bad(at, 'an object is required');
      if (typeof item.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(item.id)) bad(`${at}.id`, 'a lowercase id is required');
      else if (seen.has(item.id)) bad(`${at}.id`, `'${item.id}' is used twice`);
      else seen.add(item.id);
      if (typeof item.name !== 'string' || item.name === '') bad(`${at}.name`, 'a non-empty string is required');
      if (item.hue !== null && !isHue(item.hue)) bad(`${at}.hue`, 'a hue in [0, 360) or null is required');
      each(item, at);
    });
    return seen;
  };

  const moveIds = ids(value.moves, 'moves', (m, at) => {
    if (!isCount(m.power, 0, 250)) bad(`${at}.power`, 'an integer from 0 to 250 is required');
  });
  ids(value.species, 'species', (s, at) => {
    if (!isObject(s.stats)) bad(`${at}.stats`, 'an object is required');
    else for (const stat of ['vigor', 'force', 'guard', 'pace']) if (!isCount(s.stats[stat], 1, 255)) bad(`${at}.stats.${stat}`, 'an integer from 1 to 255 is required');
    if (!Array.isArray(s.moves) || s.moves.length === 0) bad(`${at}.moves`, 'at least one move is required');
    else s.moves.forEach((id, j) => {
      if (typeof id !== 'string' || !moveIds.has(id)) bad(`${at}.moves[${j}]`, `no move has the id '${String(id)}'`);
    });
  });
  return problems;
}

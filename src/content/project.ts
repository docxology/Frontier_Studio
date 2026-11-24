// The project format: everything a game made in the studio consists of.
// A project is plain JSON; docs/PROJECT_FORMAT.md describes it in prose.

import { type Node, projectSchema } from './schema.ts';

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
}

export interface Project {
  readonly format: number;
  readonly id: string;
  readonly name: string;
  readonly world: WorldDef;
  /** Optional reveal curves; absent means the defaults. */
  readonly reveal?: RevealDef;
  readonly moves: readonly MoveDef[];
  readonly species: readonly SpeciesDef[];
}

export interface Problem {
  readonly path: string;
  readonly message: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isHue = (v: unknown): boolean => typeof v === 'number' && v >= 0 && v < 360;
const isInt = (v: unknown, min = -Infinity, max = Infinity): boolean => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Every problem found, never just the first. An empty list means the value is a Project. */
export function validateProject(value: unknown, generators: readonly string[] = ['sample']): Problem[] {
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
  return problems;
}

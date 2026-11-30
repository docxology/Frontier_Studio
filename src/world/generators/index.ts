// The registry of world generators, keyed by the name a project's `world.generator` uses.
// To add one, write a `Generator` and list it here.

import { generateSampleWorld } from '../generate.ts';
import type { WorldMap } from '../map.ts';
import { generateCaveWorld } from './cave.ts';
import { generateIslandsWorld } from './islands.ts';
import { generateTownWorld } from './town.ts';
import type { Generator, GeneratorOptions } from './types.ts';

export type { Generator, GeneratorOptions } from './types.ts';

const REGISTRY: Readonly<Record<string, Generator>> = {
  sample: (seed, options) => generateSampleWorld({ ...options, seed }),
  cave: generateCaveWorld,
  islands: generateIslandsWorld,
  town: generateTownWorld,
};

/** Which ground a generated object stands on once the world is split into map layers (`mapFromWorld`): the objects layer holds the tree, rock or beacon, the ground layer this. */
export const GENERATED_UNDER: Readonly<Record<string, string>> = { tree: 'grass', rock: 'grass', beacon: 'path' };

/** Every registered generator name, in registration order. */
export const generatorNames = (): string[] => Object.keys(REGISTRY);

/** Runs a registered generator; an unknown name throws and lists the valid ones. */
export function generateWorld(name: string, seed: number, options: GeneratorOptions): WorldMap {
  const generator = Object.hasOwn(REGISTRY, name) ? REGISTRY[name] : undefined;
  if (!generator) throw new Error(`unknown generator '${name}'; valid generators: ${generatorNames().join(', ')}`);
  return generator(seed, options);
}

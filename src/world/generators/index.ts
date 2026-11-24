// The registry of world generators, keyed by the name a project's `world.generator` uses.
// To add one, write a `Generator` and list it here.

import { generateSampleWorld } from '../generate.ts';
import type { WorldMap } from '../map.ts';
import { generateCaveWorld } from './cave.ts';
import type { Generator, GeneratorOptions } from './types.ts';

export type { Generator, GeneratorOptions } from './types.ts';

const REGISTRY: Readonly<Record<string, Generator>> = {
  sample: (seed, options) => generateSampleWorld({ ...options, seed }),
  cave: generateCaveWorld,
};

/** Every registered generator name, in registration order. */
export const generatorNames = (): string[] => Object.keys(REGISTRY);

/** Runs a registered generator; an unknown name throws and lists the valid ones. */
export function generateWorld(name: string, seed: number, options: GeneratorOptions): WorldMap {
  const generator = Object.hasOwn(REGISTRY, name) ? REGISTRY[name] : undefined;
  if (!generator) throw new Error(`unknown generator '${name}'; valid generators: ${generatorNames().join(', ')}`);
  return generator(seed, options);
}

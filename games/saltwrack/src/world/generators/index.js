// The registry of world generators, keyed by the name a project's `world.generator` uses.
// To add one, write a `Generator` and list it here.

import { generateSampleWorld } from '../generate.js';
                                          
import { generateCaveWorld } from './cave.js';
                                                              

                                                              

const REGISTRY                                      = {
  sample: (seed, options) => generateSampleWorld({ ...options, seed }),
  cave: generateCaveWorld,
};

/** Every registered generator name, in registration order. */
export const generatorNames = ()           => Object.keys(REGISTRY);

/** Runs a registered generator; an unknown name throws and lists the valid ones. */
export function generateWorld(name        , seed        , options                  )           {
  const generator = Object.hasOwn(REGISTRY, name) ? REGISTRY[name] : undefined;
  if (!generator) throw new Error(`unknown generator '${name}'; valid generators: ${generatorNames().join(', ')}`);
  return generator(seed, options);
}

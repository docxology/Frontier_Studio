import type { WorldMap } from '../map.ts';

/** What every generator is given besides the seed. */
export interface GeneratorOptions {
  readonly width: number;
  readonly height: number;
  readonly regions: readonly { readonly name: string; readonly hue: number }[];
}

/** A generator is deterministic: the same seed and options give the same map. */
export type Generator = (seed: number, options: GeneratorOptions) => WorldMap;

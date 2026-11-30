import type { RegionMusic } from '../../core/music.ts';
import type { RegionMist, RegionOrder } from '../../core/palette.ts';
import type { WorldMap } from '../map.ts';

/** What every generator is given besides the seed. */
export interface GeneratorOptions {
  readonly width: number;
  readonly height: number;
  readonly regions: readonly { readonly name: string; readonly hue: number; readonly order?: RegionOrder; readonly mist?: RegionMist; readonly music?: RegionMusic }[];
}

/** A generator is deterministic: the same seed and options give the same map. */
export type Generator = (seed: number, options: GeneratorOptions) => WorldMap;

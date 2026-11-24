// Attunement: how much of each region has reached each reveal stage. Pure; reads the map and the field.

import { REVEAL_STAGES, stageOf, type RevealTuning } from '../reveal/reveal.ts';
import type { ExplorationField } from './exploration.ts';
import type { WorldMap } from './map.ts';

export interface Attunement {
  readonly region: number;
  readonly tiles: number;
  /** Share of the region's tiles at each reveal stage, in REVEAL_STAGES order. They sum to 1. */
  readonly shares: readonly number[];
  /** Share at Mono or later: the part of the region that has taken its colour. */
  readonly known: number;
}

const TILE_LISTS = new WeakMap<WorldMap, number[][]>();

/** Cell indices of each region's tiles, worked out once per map. */
export function regionTiles(map: WorldMap, region: number): readonly number[] {
  let lists = TILE_LISTS.get(map);
  if (!lists) {
    lists = map.regionTable.map(() => []);
    map.regions.forEach((r, i) => lists![r]?.push(i));
    TILE_LISTS.set(map, lists);
  }
  return lists[region] ?? [];
}

/** How much of one region has reached each reveal stage. Counts every tile of the region. */
export function attunement(map: WorldMap, field: ExplorationField, tuning: RevealTuning, region: number): Attunement {
  const counts = REVEAL_STAGES.map(() => 0);
  let tiles = 0;
  for (const i of regionTiles(map, region)) {
    counts[REVEAL_STAGES.findIndex(s => s.name === stageOf(field.values[i]!, tuning))]!++;
    tiles++;
  }
  const shares = counts.map(c => (tiles === 0 ? 0 : c / tiles));
  return { region, tiles, shares, known: shares[2]! + shares[3]! + shares[4]! };
}

/** Attunement of every region, in region-table order, for the interface and for rules that read it. */
export function attunementAll(map: WorldMap, field: ExplorationField, tuning: RevealTuning): Attunement[] {
  return map.regionTable.map((_, region) => attunement(map, field, tuning, region));
}

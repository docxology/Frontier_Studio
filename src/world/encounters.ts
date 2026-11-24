// Encounter tables and the roll made when the player enters a tile of a zone.
// Pure: a table and the generator state go in, an outcome and the next state come
// out, so the same state and the same path always meet the same creatures. The
// tables are plain data (the project carries them); this layer never reads a project.

import { createRng } from '../core/rng.ts';
import type { WorldMap } from './map.ts';

/** One species a zone can produce. */
export interface EncounterEntry {
  readonly species: string;
  /** Relative weight, above 0: the share of this entry is its weight over the table's total. */
  readonly weight: number;
  /** Inclusive level range, within 1 to 50, `min` at most `max`. */
  readonly level: { readonly min: number; readonly max: number };
}

/** What lives in one zone of the map's encounter layer. */
export interface EncounterTable {
  /** The zone id painted on the map's encounter layer (1 to 255; 0 means no zone). */
  readonly zone: number;
  /** Chance, 0 to 1, that entering a tile of the zone meets something. */
  readonly chance: number;
  readonly entries: readonly EncounterEntry[];
}

export interface EncounterResult {
  readonly species: string;
  readonly level: number;
}

/** How far the seeded generator's state moves with each number it draws. */
const RNG_STEP = 0x6d2b79f5;

/** The generator state after `draws` numbers have been drawn from `state`. */
export const advanceRng = (state: number, draws: number): number => ((state >>> 0) + Math.imul(draws, RNG_STEP)) >>> 0;

/**
 * Roll once for entering a tile of the table's zone. Always consumes the same
 * number of draws for the same outcome (one for the chance, and two more on a
 * meeting), and returns the generator state to carry on with.
 */
export function rollEncounter(table: EncounterTable, rngState: number): { readonly result: EncounterResult | null; readonly rngState: number } {
  const rng = createRng(rngState);
  let draws = 1;
  if (rng() >= table.chance || table.entries.length === 0) return { result: null, rngState: advanceRng(rngState, draws) };
  const total = table.entries.reduce((n, e) => n + e.weight, 0);
  let pick = rng() * total;
  draws++;
  let entry = table.entries[table.entries.length - 1]!;
  for (const e of table.entries) {
    if (pick < e.weight) {
      entry = e;
      break;
    }
    pick -= e.weight;
  }
  const level = entry.level.min + Math.floor(rng() * (entry.level.max - entry.level.min + 1));
  draws++;
  return { result: { species: entry.species, level }, rngState: advanceRng(rngState, draws) };
}

/** The zone id painted on a tile, 0 for none or outside the map. */
export function zoneAt(map: WorldMap, x: number, y: number): number {
  if (!map.encounters || x < 0 || y < 0 || x >= map.width || y >= map.height) return 0;
  return map.encounters[y * map.width + x]!;
}

export const tableForZone = (tables: readonly EncounterTable[], zone: number): EncounterTable | undefined => tables.find(t => t.zone === zone);

/** The share of each species in a table, as fractions that add to 1 (a species listed twice is summed). */
export function oddsOf(table: EncounterTable): Map<string, number> {
  const total = table.entries.reduce((n, e) => n + e.weight, 0);
  const odds = new Map<string, number>();
  for (const e of table.entries) odds.set(e.species, (odds.get(e.species) ?? 0) + e.weight / total);
  return odds;
}

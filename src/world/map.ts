import { TILE, TILES, type TileKind } from './tiles.ts';

export interface Region {
  readonly id: number;
  readonly name: string;
  /** Signature hue in degrees: the first colour this region shows. */
  readonly hue: number;
}

export interface WorldMap {
  readonly width: number;
  readonly height: number;
  /** Tile kind id per cell, row-major. */
  readonly tiles: Uint8Array;
  /** Region id per cell, row-major. */
  readonly regions: Uint8Array;
  readonly regionTable: readonly Region[];
  readonly spawn: { readonly x: number; readonly y: number };
}

export const inBounds = (map: WorldMap, x: number, y: number): boolean => x >= 0 && y >= 0 && x < map.width && y < map.height;

/** The kind at a cell. Everything outside the map is forest. */
export function kindAt(map: WorldMap, x: number, y: number): TileKind {
  const id = inBounds(map, x, y) ? map.tiles[y * map.width + x]! : TILE.tree!;
  return TILES[id]!;
}

export function regionAt(map: WorldMap, x: number, y: number): Region {
  const cx = Math.min(map.width - 1, Math.max(0, x));
  const cy = Math.min(map.height - 1, Math.max(0, y));
  return map.regionTable[map.regions[cy * map.width + cx]!]!;
}

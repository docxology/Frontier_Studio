import type { Rgb } from '../core/color.ts';
import type { RegionMusic } from '../core/music.ts';
import type { RegionMist, RegionOrder } from '../core/palette.ts';
import type { EntityDef } from './entities.ts';
import type { Warp } from './warps.ts';
import { TILES, type TileKind } from './tiles.ts';

/** Two colours of a sky, at the top of the view and at the horizon, full colour before the reveal. */
export interface Sky {
  readonly top: Rgb;
  readonly horizon: Rgb;
}

export interface Region {
  readonly id: number;
  readonly name: string;
  /** Signature hue in degrees: the first colour this region shows. */
  readonly hue: number;
  /** The sky first person shows while the player stands in this region. Absent means the default gradient. */
  readonly sky?: Sky;
  /** How other hues open; absent means both ways from the signature. */
  readonly order?: RegionOrder;
  /** A tint for the region's mist; absent means none. */
  readonly mist?: RegionMist;
  /** The music the region plays (src/core/music.ts); absent means the built-in tune for its place in the list. Presentation only: nothing in the simulation reads it. */
  readonly music?: RegionMusic;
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
  /** The tile kinds the ids in `tiles` index. Absent means the built-in kinds in tiles.ts. */
  readonly kinds?: readonly TileKind[];
  /** Per cell: 0 follows the tile kind, 1 blocks walking, 2 allows walking. Absent means all 0. */
  readonly collision?: Uint8Array;
  /** Encounter zone id per cell, 0 for none. Absent means no zones. */
  readonly encounters?: Uint8Array;
  /** The things that stand on the map when a game begins. Absent means none. */
  readonly entities?: readonly EntityDef[];
  /** The tiles that lead to other maps (src/world/warps.ts). Absent means none. */
  readonly warps?: readonly Warp[];
  /** Wall height per cell in quarter tiles; 0 follows the kind (src/world/heights.ts). Absent means all 0. */
  readonly heights?: Uint8Array;
  /** Ground level per cell in steps of half a tile (src/world/heights.ts). Absent means all 0. */
  readonly levels?: Uint8Array;
}

export const inBounds = (map: WorldMap, x: number, y: number): boolean => x >= 0 && y >= 0 && x < map.width && y < map.height;

const OUTSIDE = new WeakMap<readonly TileKind[], TileKind>();

/** What lies beyond the edge: the first kind that is both solid and a wall (forest, in the built-in kinds). */
function outsideKind(kinds: readonly TileKind[]): TileKind {
  let kind = OUTSIDE.get(kinds);
  if (!kind) {
    kind = kinds.find(k => k.solid && k.wall);
    if (!kind) throw new Error('a tileset needs a kind that is both solid and a wall, for the edge of the world');
    OUTSIDE.set(kinds, kind);
  }
  return kind;
}

/** The kind at a cell, from the map's own kinds. Everything outside the map is the tileset's edge kind. */
export function kindAt(map: WorldMap, x: number, y: number): TileKind {
  const kinds = map.kinds ?? TILES;
  return inBounds(map, x, y) ? kinds[map.tiles[y * map.width + x]!]! : outsideKind(kinds);
}

/** True when walking is blocked at a cell: the collision layer first, then the tile kind. */
export function solidAt(map: WorldMap, x: number, y: number): boolean {
  const c = map.collision && inBounds(map, x, y) ? map.collision[y * map.width + x]! : 0;
  return c === 1 ? true : c === 2 ? false : kindAt(map, x, y).solid;
}

export function regionAt(map: WorldMap, x: number, y: number): Region {
  const cx = Math.min(map.width - 1, Math.max(0, x));
  const cy = Math.min(map.height - 1, Math.max(0, y));
  return map.regionTable[map.regions[cy * map.width + cx]!]!;
}

// Drawn art for tile kinds: an atlas image bound to the kinds of one map. This layer only
// binds and validates; src/render/atlas.ts samples. Headless code cannot read files, so the
// image arrives already decoded (Node tests and tools decode PNG; the page uses the browser).

import type { Facing } from './entities.ts';
import { type WorldMap, kindAt } from './map.ts';
import { TILES, type TileKind } from './tiles.ts';

/** Decoded pixels: red, green, blue, alpha bytes, row-major. */
export interface AtlasImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray | Uint8Array;
}

/** A tileset's atlas as the project states it (the same shape as `AtlasDef` in src/content/project.ts). */
export interface AtlasSpec {
  /** The image's file name under the project's `art/` folder. */
  readonly file: string;
  /** Pixels per cell side; tiles are 16. */
  readonly size: number;
  /** Named cells by grid position, `col` and `row` counted in cells from the top left. */
  readonly cells: readonly { readonly name: string; readonly col: number; readonly row: number }[];
  /** Which cell draws which tile kind. */
  readonly kinds: readonly { readonly key: string; readonly cell: string; readonly face?: string; readonly edges?: boolean }[];
  /** Figures: things drawn with a facing and walk frames. Optional. */
  readonly sprites?: readonly SpriteSpec[];
}

/** A figure as the project states it: the named cells of each facing, one per walk frame. `west` left out with `mirrorWest` flips the east cells. */
export interface SpriteSpec {
  readonly id: string;
  readonly south: readonly string[];
  readonly north: readonly string[];
  readonly east: readonly string[];
  readonly west?: readonly string[];
  readonly mirrorWest?: boolean;
}

/** A bound figure: the top-left pixel of each walk frame of each facing. */
export interface SpriteArt {
  readonly image: AtlasImage;
  readonly size: number;
  readonly frames: Readonly<Record<Facing, readonly { readonly x: number; readonly y: number }[]>>;
  /** True for a facing whose frames are drawn flipped left to right. */
  readonly mirrored: Readonly<Record<Facing, boolean>>;
}

/** The figures bound to one map, and which one draws the player. */
export interface MapSprites {
  readonly sprites: ReadonlyMap<string, SpriteArt>;
  /** The id of the figure that draws the player, when the project names one. */
  readonly player: string | undefined;
}

/** What a bound tile kind draws from. */
export interface KindArt {
  readonly image: AtlasImage;
  readonly size: number;
  /** Top-left pixel of each named cell. */
  readonly cells: ReadonlyMap<string, { readonly x: number; readonly y: number }>;
  readonly cell: string;
  /** Drawn on the standing face in first person, when it differs from the top. */
  readonly face: string | undefined;
  /** Choose among `cell`, `cell-n`, `cell-ne`, ... by which sides touch another kind. */
  readonly edges: boolean;
  readonly map: WorldMap;
  /** The cell last chosen and where it came from, so the pixels of one tile share one choice. Sampling only. */
  readonly memo: { tx: number; ty: number; face: boolean; x: number; y: number };
}

const ART = new WeakMap<TileKind, KindArt>();
const SPRITES = new WeakMap<WorldMap, MapSprites>();

/** The art bound to a kind, or undefined: then the procedural texture is used. */
export const artFor = (kind: TileKind): KindArt | undefined => ART.get(kind);

/** The figures bound to a map, or undefined: then entities are drawn as markers and the player as a dot. */
export const spritesFor = (map: WorldMap): MapSprites | undefined => SPRITES.get(map);

/** Binds an atlas to the kinds of a map. Throws a sentence for a cell outside the image or a name that is not there. `playerSprite` names the figure that draws the player. */
export function bindArt(map: WorldMap, spec: AtlasSpec, image: AtlasImage, playerSprite?: string): void {
  const { size } = spec;
  if (image.data.length !== image.width * image.height * 4) throw new Error(`${spec.file}: the image has ${image.data.length} bytes, expected ${image.width * image.height * 4}`);
  const cells = new Map<string, { x: number; y: number }>();
  for (const c of spec.cells) {
    if ((c.col + 1) * size > image.width || (c.row + 1) * size > image.height) throw new Error(`${spec.file}: cell '${c.name}' lies outside the ${image.width}x${image.height} image`);
    cells.set(c.name, { x: c.col * size, y: c.row * size });
  }
  const kinds = map.kinds ?? TILES;
  const bound: [TileKind, KindArt][] = [];
  for (const k of spec.kinds) {
    const kind = kinds.find(t => t.key === k.key);
    if (!kind) throw new Error(`${spec.file}: no tile kind '${k.key}' in the tileset`);
    for (const name of [k.cell, ...(k.face === undefined ? [] : [k.face])]) if (!cells.has(name)) throw new Error(`${spec.file}: kind '${k.key}' names the cell '${name}', which the atlas does not describe`);
    bound.push([kind, { image, size, cells, cell: k.cell, face: k.face, edges: k.edges === true, map, memo: { tx: NaN, ty: NaN, face: false, x: 0, y: 0 } }]);
  }
  const figures = new Map<string, SpriteArt>();
  const frames = (id: string, facing: string, names: readonly string[]): { x: number; y: number }[] => names.map(n => {
    const at = cells.get(n);
    if (!at) throw new Error(`${spec.file}: sprite '${id}' names the cell '${n}' for ${facing}, which the atlas does not describe`);
    return at;
  });
  for (const s of spec.sprites ?? []) {
    if (s.west !== undefined && s.mirrorWest === true) throw new Error(`${spec.file}: sprite '${s.id}' gives west cells and also asks to mirror east`);
    if (s.west === undefined && s.mirrorWest !== true) throw new Error(`${spec.file}: sprite '${s.id}' has no west cells; give them or set mirrorWest`);
    const east = frames(s.id, 'east', s.east);
    figures.set(s.id, {
      image,
      size,
      frames: { south: frames(s.id, 'south', s.south), north: frames(s.id, 'north', s.north), east, west: s.west === undefined ? east : frames(s.id, 'west', s.west) },
      mirrored: { south: false, north: false, east: false, west: s.west === undefined },
    });
  }
  if (playerSprite !== undefined && !figures.has(playerSprite)) throw new Error(`${spec.file}: player.sprite names '${playerSprite}', which the atlas does not describe as a sprite`);
  for (const [kind, art] of bound) ART.set(kind, art);
  if (figures.size > 0) SPRITES.set(map, { sprites: figures, player: playerSprite });
}

/** True when the cell next to (x, y) holds the same kind, which is all auto-tiling asks. */
export const sameKindAt = (map: WorldMap, kind: TileKind, x: number, y: number): boolean => kindAt(map, x, y) === kind;

// Procedural stand-ins for tile art, shared by both views so they can never
// disagree about what a tile looks like. Authored tilesets replace this.

import { type Rgb, mix } from '../core/color.ts';
import { hash } from '../core/rng.ts';
import { artFor } from '../world/art.ts';
import type { TileKind } from '../world/tiles.ts';
import { sampleArt } from './atlas.ts';

/**
 * Full colour of a tile at (u, v) in [0, 1) across its face. Callers quantize
 * u and v first, so a coarse reveal stage samples a coarse picture.
 * (tx, ty) is the cell, so neighbouring tiles differ. `face` is true for the standing face of a
 * wall in first person. A kind with drawn art (src/world/art.ts) is sampled from its atlas;
 * every other kind gets the procedural texture below.
 */
export function tileColor(kind: TileKind, u: number, v: number, tx: number, ty: number, face = false): Rgb {
  const art = artFor(kind);
  if (art) return sampleArt(art, kind, u, v, tx, ty, face);
  const n = hash(Math.floor(u * 16), Math.floor(v * 16), tx, ty);
  const r = Math.hypot(u - 0.5, v - 0.5);
  switch (kind.key) {
    case 'tree':
      return r < 0.18 ? kind.accent : mix(kind.color, [0.06, 0.2, 0.1], r < 0.46 ? n * 0.5 : 0.85);
    case 'water':
      return mix(kind.color, kind.accent, 0.5 + 0.5 * Math.sin((v * 3 + u + tx * 0.7) * 6.283) > 0.82 ? 0.8 : n * 0.15);
    case 'beacon':
      return r < 0.2 ? kind.accent : r < 0.4 ? kind.color : mix([0.78, 0.66, 0.44], kind.color, n * 0.2);
    case 'tallgrass':
      return mix(kind.color, kind.accent, Math.floor(u * 8) % 2 === 0 ? n : n * 0.3);
    default:
      return mix(kind.color, kind.accent, n * n);
  }
}

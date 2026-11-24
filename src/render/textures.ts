// Procedural stand-ins for tile art, shared by both views so they can never
// disagree about what a tile looks like. Authored tilesets replace this.

import { type Rgb, mix } from '../core/color.ts';
import { hash } from '../core/rng.ts';
import type { TileKind } from '../world/tiles.ts';

/**
 * Full colour of a tile at (u, v) in [0, 1) across its face. Callers quantize
 * u and v first, so a coarse reveal stage samples a coarse picture.
 * (tx, ty) is the cell, so neighbouring tiles differ.
 */
export function tileColor(kind: TileKind, u: number, v: number, tx: number, ty: number): Rgb {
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

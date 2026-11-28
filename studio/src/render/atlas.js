// Sampling drawn tile art. `tileColor` (textures.ts) calls this for any kind with an atlas
// bound (src/world/art.ts) and falls back to the procedural textures otherwise, so both
// views read one picture of every tile.

                                            
import {               sameKindAt } from '../world/art.js';
                                                  

/** Bits of an edge mask: a set bit means that side touches a different kind. */
export const OPEN_N = 1;
export const OPEN_E = 2;
export const OPEN_S = 4;
export const OPEN_W = 8;

/** The sides that touch a different kind, from a test of whether the neighbour at (dx, dy) is the same. */
export function edgeMask(same                                     )         {
  return (same(0, -1) ? 0 : OPEN_N) | (same(1, 0) ? 0 : OPEN_E) | (same(0, 1) ? 0 : OPEN_S) | (same(-1, 0) ? 0 : OPEN_W);
}

/** The cell a mask selects: the base name when no side is open, else the base and the open sides in the order n, e, s, w (`path-ne`). */
export function variantName(base        , mask        )         {
  if (mask === 0) return base;
  return `${base}-${mask & OPEN_N ? 'n' : ''}${mask & OPEN_E ? 'e' : ''}${mask & OPEN_S ? 's' : ''}${mask & OPEN_W ? 'w' : ''}`;
}

/** Colour of the drawn tile at (u, v) in [0, 1) across its face. `face` asks for the standing face of a wall, when the kind has one. */
export function sampleArt(art         , kind          , u        , v        , tx        , ty        , face         )      {
  const out                           = [0, 0, 0];
  sampleArtInto(out, art, kind, u, v, tx, ty, face);
  return out;
}

/** `sampleArt` without allocation: the colour goes into `out`. `sampleArt` wraps this. */
export function sampleArtInto(out                         , art         , kind          , u        , v        , tx        , ty        , face         )       {
  const m = art.memo;
  if (m.tx !== tx || m.ty !== ty || m.face !== face) {
    let name = art.cell;
    if (face && art.face !== undefined) name = art.face;
    else if (art.edges) {
      const wanted = variantName(art.cell, edgeMask((dx, dy) => sameKindAt(art.map, kind, tx + dx, ty + dy)));
      // A set may leave some variants undrawn; the base cell stands in.
      if (art.cells.has(wanted)) name = wanted;
    }
    const at = art.cells.get(name) ;
    m.tx = tx;
    m.ty = ty;
    m.face = face;
    m.x = at.x;
    m.y = at.y;
  }
  const last = art.size - 1;
  const x = m.x + Math.min(last, Math.floor(u * art.size));
  const y = m.y + Math.min(last, Math.floor(v * art.size));
  const i = (y * art.image.width + x) * 4;
  const d = art.image.data;
  const a = d[i + 3]  / 255;
  if (a === 1) {
    out[0] = d[i]  / 255;
    out[1] = d[i + 1]  / 255;
    out[2] = d[i + 2]  / 255;
    return;
  }
  // A see-through texel shows the kind's own colour behind it.
  out[0] = d[i]  / 255 * a + kind.color[0] * (1 - a);
  out[1] = d[i + 1]  / 255 * a + kind.color[1] * (1 - a);
  out[2] = d[i + 2]  / 255 * a + kind.color[2] * (1 - a);
}

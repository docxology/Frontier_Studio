// A species' own picture. A species may name a sprite of the game's atlas (`species[].sprite`); its south cells draw it from the front
// and its north cells from the back, one cell for each frame. This file cuts that picture out of the atlas at the size a screen asks for
// (the index draws it at 8 and 24 pixels, the battle at its layout's size, the creature workshop at 32), so the screens draw it as they
// draw the generated placeholder: through `drawSprite` with the species' knowledge. A species with no sprite has no picture here, and
// the caller keeps its placeholder.

import {                 creatureArt } from '../world/art.js';
                                                
import { figureSprite } from './figures.js';
import {              createSprite } from './sprite.js';

/** Which side of the creature is shown: the front faces the player (a foe in battle, a species on a page), the back faces away (the player's own creature in battle). */
                                            

/** The frames a side of a sprite has: how many cells the atlas lists for it. */
export const creatureFrames = (art           , side              )         => art.frames[side === 'front' ? 'south' : 'north'].length;

/**
 * A picture scaled to `size` pixels square, keeping the outline crisp: a larger size repeats pixels, a smaller one takes the mean colour of
 * the opaque pixels each new pixel covers and is opaque when at least half of them are. The same input always gives the same pixels.
 */
export function scaleSprite(sprite        , size        )         {
  if (!Number.isInteger(size) || size < 1) throw new Error(`A picture is scaled to a whole number of pixels, not ${size}.`);
  if (sprite.width === size && sprite.height === size) return sprite;
  const out = createSprite(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const x0 = Math.floor((x * sprite.width) / size);
      const x1 = Math.max(x0 + 1, Math.ceil(((x + 1) * sprite.width) / size));
      const y0 = Math.floor((y * sprite.height) / size);
      const y1 = Math.max(y0 + 1, Math.ceil(((y + 1) * sprite.height) / size));
      let r = 0;
      let g = 0;
      let b = 0;
      let opaque = 0;
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * sprite.width + sx) * 4;
          if (sprite.data[i + 3] === 0) continue;
          r += sprite.data[i] ;
          g += sprite.data[i + 1] ;
          b += sprite.data[i + 2] ;
          opaque++;
        }
      }
      const covered = (x1 - x0) * (y1 - y0);
      if (opaque === 0 || opaque * 2 < covered) continue;
      out.data.set([Math.round(r / opaque), Math.round(g / opaque), Math.round(b / opaque), 255], (y * size + x) * 4);
    }
  }
  return out;
}

/** The same picture with its colour taken out (the luminance of each pixel), for a species not yet met: the reveal is never handed a hue it should not show. */
export function grayOut(sprite        )         {
  const out = createSprite(sprite.width, sprite.height, Uint8ClampedArray.from(sprite.data));
  for (let i = 0; i < out.data.length; i += 4) {
    const l = Math.round(0.299 * out.data[i]  + 0.587 * out.data[i + 1]  + 0.114 * out.data[i + 2] );
    out.data[i] = out.data[i + 1] = out.data[i + 2] = l;
  }
  return out;
}

const CACHE = new WeakMap                                ();

/**
 * The picture of `species` on `map`, `size` pixels square, or undefined when the species has no sprite there. `frame` counts from 0 and
 * wraps over the frames of the side. `known` false takes the colour out, so a species not yet met shows no hue.
 */
export function creatureSprite(map          , species        , side              , size        , frame = 0, known = true)                     {
  const art = creatureArt(map, species);
  if (!art) return undefined;
  let cache = CACHE.get(art);
  if (!cache) CACHE.set(art, (cache = new Map()));
  const key = `${side}:${frame}:${size}:${known}`;
  let sprite = cache.get(key);
  if (!sprite) {
    const cut = scaleSprite(figureSprite(art, side === 'front' ? 'south' : 'north', frame), size);
    sprite = known ? cut : grayOut(cut);
    cache.set(key, sprite);
  }
  return sprite;
}

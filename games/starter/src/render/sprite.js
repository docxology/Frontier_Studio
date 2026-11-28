                                        
import { DEFAULT_TUNING,                    applyReveal, quantize, reveal } from '../reveal/reveal.js';

/** A small picture with transparency, held in memory. */
                         
                         
                          
                                                                          
                                   
 

export const createSprite = (width        , height        , data                    = new Uint8ClampedArray(width * height * 4))         => {
  if (data.length !== width * height * 4) throw new Error(`sprite data has ${data.length} bytes, expected ${width * height * 4}`);
  return { width, height, data };
};

/**
 * Draw a sprite with its top-left corner at (x, y), one frame pixel per sprite pixel.
 * `value` is the reveal value: knowledge of the thing, or revealValue() of it and its tile.
 * The sprite is sampled through quantize() at the stage's texel count, so coarse stages
 * are drawn in blocks. Transparent pixels leave the frame untouched, at every stage.
 * `sharp` keeps the sprite at full detail and out of the mist whatever the value, as the player is seen;
 * its colour still follows the reveal, so a figure on unexplored ground is gray.
 */
export function drawSprite(frame       , sprite        , x        , y        , value        , signatureHue        , tuning               = DEFAULT_TUNING, sharp = false)       {
  const seen = reveal(value, tuning);
  const p = sharp ? { ...seen, texels: Math.max(seen.texels, sprite.width, sprite.height), mist: 0 } : seen;
  for (let sy = 0; sy < sprite.height; sy++) {
    const fy = y + sy;
    if (fy < 0 || fy >= frame.height) continue;
    const v = quantize((sy + 0.5) / sprite.height, p.texels);
    const ty = Math.min(sprite.height - 1, Math.floor(v * sprite.height));
    for (let sx = 0; sx < sprite.width; sx++) {
      const fx = x + sx;
      if (fx < 0 || fx >= frame.width) continue;
      const u = quantize((sx + 0.5) / sprite.width, p.texels);
      const own = (sy * sprite.width + sx) * 4;
      const alpha = sprite.data[own + 3]  / 255;
      if (alpha === 0) continue;
      // Colour comes from the coarse texel; the outline keeps the sprite's own alpha.
      const coarse = (ty * sprite.width + Math.min(sprite.width - 1, Math.floor(u * sprite.width))) * 4;
      const i = sprite.data[coarse + 3] === 0 ? own : coarse;
      const c = applyReveal([sprite.data[i]  / 255, sprite.data[i + 1]  / 255, sprite.data[i + 2]  / 255], p, signatureHue);
      const o = (fy * frame.width + fx) * 4;
      for (let k = 0; k < 3; k++) frame.data[o + k] = c[k]  * 255 * alpha + frame.data[o + k]  * (1 - alpha);
      frame.data[o + 3] = 255;
    }
  }
}

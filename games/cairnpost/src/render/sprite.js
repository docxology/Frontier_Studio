                                        
import { blendCoverage, detailAt } from '../reveal/detail.js';
import {                     withPalette } from '../reveal/order.js';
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
 * are drawn in blocks; between two stages it is drawn from the two neighbouring levels of detail,
 * mixed with the weight the ground uses (`blendDetail`), so it does not pop when the ground does not.
 * Transparent pixels leave the frame untouched, at every stage.
 * `sharp` keeps the sprite at full detail and out of the mist whatever the value, as the player is seen;
 * its colour still follows the reveal, so a figure on unexplored ground is gray.
 * `region` is the region the thing stands in: its colour order and tinted mist apply as they do to the ground there.
 */
export function drawSprite(frame       , sprite        , x        , y        , value        , signatureHue        , tuning               = DEFAULT_TUNING, sharp = false, region                )       {
  const seen = reveal(value, tuning);
  const plain = sharp ? { ...seen, texels: Math.max(seen.texels, sprite.width, sprite.height), mist: 0 } : seen;
  const p = region === undefined ? plain : withPalette(plain, region);
  const between = sharp ? null : detailAt(value, tuning);
  const detail = between !== null && between.w > 0 ? between : null;
  let own = 0;
  // The colour of the texel a quantized (u, v) falls in; where that texel is see-through the pixel's own colour stands in, so the outline never moves.
  const texel = (out              , u        , v        )         => {
    const tx = Math.min(sprite.width - 1, Math.floor(u * sprite.width));
    const ty = Math.min(sprite.height - 1, Math.floor(v * sprite.height));
    const coarse = (ty * sprite.width + tx) * 4;
    const i = sprite.data[coarse + 3] === 0 ? own : coarse;
    out[0] = sprite.data[i]  / 255;
    out[1] = sprite.data[i + 1]  / 255;
    out[2] = sprite.data[i + 2]  / 255;
    return 1;
  };
  const mixed = new Float64Array(3);
  for (let sy = 0; sy < sprite.height; sy++) {
    const fy = y + sy;
    if (fy < 0 || fy >= frame.height) continue;
    for (let sx = 0; sx < sprite.width; sx++) {
      const fx = x + sx;
      if (fx < 0 || fx >= frame.width) continue;
      own = (sy * sprite.width + sx) * 4;
      const alpha = sprite.data[own + 3]  / 255;
      if (alpha === 0) continue;
      const u = (sx + 0.5) / sprite.width;
      const v = (sy + 0.5) / sprite.height;
      if (detail !== null) blendCoverage(mixed, detail, u, v, texel);
      else texel(mixed, quantize(u, p.texels), quantize(v, p.texels));
      const c = applyReveal([mixed[0] , mixed[1] , mixed[2] ], p, signatureHue);
      const o = (fy * frame.width + fx) * 4;
      for (let k = 0; k < 3; k++) frame.data[o + k] = c[k]  * 255 * alpha + frame.data[o + k]  * (1 - alpha);
      frame.data[o + 3] = 255;
    }
  }
}

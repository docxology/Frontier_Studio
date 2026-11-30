// The picture of a species the screens draw. A species with a sprite of its own (`species[].sprite`, cut from the atlas by
// src/render/creature.ts) is drawn from that; any other gets a placeholder. The placeholder is NOT art: it is a deterministic
// blob made from the species id, so each species has a stable shape of its own and the gray-to-colour ramp of the reveal has
// something to act on. Draw either with `drawSprite` and the species' knowledge value.

import { hslToRgb } from '../../core/color.js';
import { createRng } from '../../core/rng.js';
import { creatureSprite,                   } from '../../render/creature.js';
import { createSprite,             } from '../../render/sprite.js';
                                                    

const seedOf = (id        )         => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
};

/**
 * A `size` by `size` blob for the species `id`. `hue` colours it; null (or an unmet species, whose
 * hue the index does not pass) gives a gray one. Eyes show once the sprite is at least 12 pixels wide.
 */
export function placeholderBlob(id        , hue               , size        )         {
  const rng = createRng(seedOf(id));
  const lobes = 2 + Math.floor(rng() * 3);
  const phase = rng() * Math.PI * 2;
  const wobble = 0.06 + rng() * 0.08;
  const squash = 0.8 + rng() * 0.25;
  const sprite = createSprite(size, size);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half / squash;
      const angle = Math.atan2(dy, dx);
      const edge = 0.78 + wobble * Math.sin(lobes * angle + phase);
      const d = Math.hypot(dx, dy);
      if (d > edge) continue;
      const shade = 0.58 - 0.22 * (d / edge) - 0.1 * dy;
      const [r, g, b] = hslToRgb([hue ?? 0, hue === null ? 0 : 0.65, shade]);
      const o = (y * size + x) * 4;
      sprite.data.set([r * 255, g * 255, b * 255, 255], o);
    }
  }
  if (size >= 12) {
    for (const ex of [-0.3, 0.3]) {
      const px = Math.floor(half + ex * half);
      const py = Math.floor(half - 0.12 * half);
      sprite.data.set([20, 20, 28, 255], (py * size + px) * 4);
    }
  }
  return sprite;
}

/**
 * What a screen draws for a species: its own picture from the atlas, `size` pixels square, when the open game gave it a sprite, else
 * the placeholder blob. `known` false (the species has not been met) takes colour out of either, so no hue shows before it should.
 * `frame` counts from 0 and wraps over the sprite's frames; a screen picks it from its own clock, never from the state.
 */
export function speciesPicture(map                  , id        , hue               , size        , known         , side               = 'front', frame = 0)         {
  return creatureSprite(map, id, side, size, frame, known) ?? placeholderBlob(id, known ? hue : null, size);
}

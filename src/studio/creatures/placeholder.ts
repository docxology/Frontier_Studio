// A stand-in picture for a species until the art workshop supplies sprites: a deterministic,
// left-right symmetric blob grown from the species id, in the species hue (gray when it has
// none), with two eyes. It is only a placeholder, so it carries no meaning beyond "this
// species, at full colour"; the reveal ramp is applied to it by drawSprite as for any sprite.

import { createRng } from '../../core/rng.ts';
import { hslToRgb } from '../../core/color.ts';
import { type Sprite, createSprite } from '../../render/sprite.ts';

/** FNV-1a over the text, a stable 32-bit seed. */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export const PLACEHOLDER_SIZE = 32;

export function placeholderSprite(id: string, hue: number | null, size: number = PLACEHOLDER_SIZE): Sprite {
  const rng = createRng(seedOf(id));
  const harmonics = [1, 2, 3, 4].map(k => ({ k, amp: (0.05 + rng() * 0.22) / k, phase: rng() * Math.PI * 2 }));
  const base = size * (0.3 + rng() * 0.1);
  const sprite = createSprite(size, size);
  const cx = size / 2;
  const cy = size * 0.56;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Distances use |dx| so the left half mirrors the right.
      const dx = Math.abs(x + 0.5 - cx);
      const dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      const theta = Math.atan2(dy, dx);
      const edge = base * (1 + harmonics.reduce((sum, h) => sum + h.amp * Math.sin(h.k * theta * 2 + h.phase), 0));
      if (r >= edge) continue;
      const rim = r > edge - 1.4;
      const shade = 0.32 + 0.3 * (1 - y / size);
      const [red, green, blue] = hue === null ? hslToRgb([0, 0, rim ? shade * 0.55 : shade + 0.08]) : hslToRgb([hue, 0.68, rim ? shade * 0.6 : shade]);
      const i = (y * size + x) * 4;
      sprite.data[i] = red * 255;
      sprite.data[i + 1] = green * 255;
      sprite.data[i + 2] = blue * 255;
      sprite.data[i + 3] = 255;
    }
  }
  // Eyes: two dark squares, mirrored.
  const eyeY = Math.round(cy - size * 0.08);
  const eyeDx = Math.max(2, Math.round(size * 0.13));
  const eye = Math.max(1, Math.round(size / 16));
  for (const side of [-1, 1]) {
    for (let ey = 0; ey < eye; ey++) {
      for (let ex = 0; ex < eye; ex++) {
        const x = Math.round(cx + side * eyeDx) - (side < 0 ? eye : 0) + ex;
        const y = eyeY + ey;
        if (x < 0 || x >= size || y < 0 || y >= size) continue;
        const i = (y * size + x) * 4;
        sprite.data[i] = 20;
        sprite.data[i + 1] = 20;
        sprite.data[i + 2] = 26;
        sprite.data[i + 3] = 255;
      }
    }
  }
  return sprite;
}

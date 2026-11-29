// The handbook's chapter pictures: scenery and people drawn at low resolution (one cell of art is several pixels of the
// page), and the one function that makes a picture look as well known as a place: it pushes a finished layer through the
// game's own reveal (src/reveal/reveal.ts), pixel by pixel, from a field of exploration values.

import { DEFAULT_TUNING, applyReveal, quantize, reveal } from '../../src/reveal/reveal.ts';
import { C, bayer, blend, dither, ellipse, hash, hex, mixc, pline, rect, spriteOf, vgrad, disc, line } from './art-handbook-chapters-kit.mjs';

// ---- The reveal, applied to a picture ----------------------------------------------------------------------------------

/**
 * Pass every pixel of `layer` through the reveal. `field(x, y)` is the exploration value of that pixel (0 unseen to 1 mastered);
 * `hue` is the signature hue (a number, or a function of (x, y)); `tile` is the width in pixels of one tile of the world, so
 * that unknown ground is drawn in the coarse blocks the game draws. Changes the layer in place.
 */
export function revealLayer(layer, field, hue, o = {}) {
  const tile = o.tile ?? 16;
  const src = Uint8ClampedArray.from(layer.data);
  const skip = o.skip;
  const W = layer.width;
  const H = layer.height;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (o.skip && o.skip.data[(y * W + x) * 4] === layer.data[(y * W + x) * 4] && o.skip.data[(y * W + x) * 4 + 1] === layer.data[(y * W + x) * 4 + 1] && o.skip.data[(y * W + x) * 4 + 2] === layer.data[(y * W + x) * 4 + 2]) continue;
      const e = field(x, y);
      const p = reveal(e, DEFAULT_TUNING);
      const block = Math.max(1, Math.round(tile / p.texels));
      const bx = Math.min(W - 1, Math.floor(x / block) * block + (block >> 1));
      const by = Math.min(H - 1, Math.floor(y / block) * block + (block >> 1));
      // Blocks only blur colour; a hard edge in the picture stays where it is.
      const own = (y * W + x) * 4;
      const coarse = (by * W + bx) * 4;
      const mixK = block > 1 ? 0.8 : 0;
      const r = (src[own] * (1 - mixK) + src[coarse] * mixK) / 255;
      const g = (src[own + 1] * (1 - mixK) + src[coarse + 1] * mixK) / 255;
      const b = (src[own + 2] * (1 - mixK) + src[coarse + 2] * mixK) / 255;
      const spec = o.spec ? o.spec(x, y) : 0;
      const h = typeof hue === 'function' ? hue(x, y) : hue;
      const c = applyReveal([r, g, b], p, h, spec, 0);
      layer.data[own] = c[0] * 255;
      layer.data[own + 1] = c[1] * 255;
      layer.data[own + 2] = c[2] * 255;
    }
  }
}

/** An exploration field that is `top` at (cx, cy) and falls to `floor` at `radius` and beyond; `rings` steps it into rings. */
export const lampField = (cx, cy, radius, top = 0.95, rings = 0, floor = 0) => (x, y) => {
  const d = Math.min(1, Math.hypot(x - cx, (y - cy) * 1.15) / radius);
  const v = floor + (top - floor) * Math.pow(1 - d, 0.75);
  return rings > 0 ? Math.round(v * rings) / rings : v;
};

// ---- Ground, sky, plants --------------------------------------------------------------------------------------------------

/** A rolling horizon: fills from a wavy top edge down to the bottom of the layer. */
export function hills(layer, baseY, amp, freq, phase, c, o = {}) {
  for (let x = o.x0 ?? 0; x < (o.x1 ?? layer.width); x++) {
    const top = Math.round(baseY + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + phase * 1.7) * amp * 0.35);
    // Near an end of a limited run the ground sinks, so a knoll is a knoll.
    const edge = o.x1 !== undefined ? Math.max(0, 1 - Math.min(x - (o.x0 ?? 0), o.x1 - 1 - x) / (o.round ?? 24)) : 0;
    for (let y = top + Math.round(edge * edge * (o.drop ?? 14)); y < (o.to ?? layer.height); y++) {
      let col = c;
      if (o.lit && y - top < 2) col = mixc(c, o.lit, 0.7);
      blend(layer, x, y, col, 1);
    }
  }
}

/** Short grass strokes along a band, in a darker and a lighter tone. */
export function grassTufts(layer, x0, x1, y0, y1, c, seed = 1, density = 0.06) {
  const dark = mixc(c, C.black, 0.22);
  const light = mixc(c, C.white, 0.2);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const h = hash(x, y, seed);
    if (h < density) {
      blend(layer, x, y, dark, 1);
      blend(layer, x, y - 1, light, 1);
    }
  }
}

/** A round-crowned tree: a trunk, a crown of two greens with lit top-left, a few leaf dots. */
export function leafyTree(layer, x, baseY, h, g1 = hex('#4f8a3c'), g2 = hex('#6fae4a')) {
  const trunk = Math.max(2, Math.round(h * 0.12));
  rect(layer, x - (trunk >> 1), baseY - Math.round(h * 0.45), trunk, Math.round(h * 0.45), C.woodDark);
  const r = h * 0.34;
  ellipse(layer, x, baseY - h * 0.66, r * 1.1, r, g1);
  ellipse(layer, x - r * 0.25, baseY - h * 0.72, r * 0.8, r * 0.7, g2);
  for (let i = 0; i < 6; i++) blend(layer, Math.round(x - r + hash(i, 1, x) * r * 2), Math.round(baseY - h * 0.66 - r * 0.6 + hash(i, 2, x) * r * 1.2), mixc(g2, C.white, 0.3), 1);
}

/** A tree built of crates, the way the unknown shore draws one: crates for a trunk and crates stacked in tiers for a crown. */
export function crateTree(layer, x, baseY, tiers = 3, s = 6) {
  const crate = (cx, cy) => {
    rect(layer, cx, cy, s, s, C.woodDark);
    rect(layer, cx + 1, cy + 1, s - 2, s - 2, C.woodLight);
    line(layer, cx + 1, cy + 1, cx + s - 2, cy + s - 2, C.wood, 1);
    line(layer, cx + s - 2, cy + 1, cx + 1, cy + s - 2, C.wood, 1);
  };
  crate(x - (s >> 1), baseY - s);
  crate(x - (s >> 1), baseY - 2 * s);
  for (let t = 0; t < tiers; t++) {
    const n = tiers - t + (tiers > 2 ? 1 : 0);
    for (let i = 0; i < n; i++) crate(Math.round(x - (n * s) / 2 + i * s), baseY - 3 * s - t * s);
  }
}

/** Reeds: thin curved stalks with a darker plume. */
export function reeds(layer, x, baseY, h, c = hex('#7fa04a'), seed = 1, lean = 0.2) {
  const dark = mixc(c, C.black, 0.3);
  for (let i = 0; i < 6; i++) {
    const bx = x + Math.round((hash(i, 1, seed) - 0.5) * 12);
    const hh = h * (0.75 + hash(i, 2, seed) * 0.5);
    const dir = (hash(i, 3, seed) - 0.5) * 2 + lean * 4;
    for (let t = 0; t <= hh; t++) {
      const bend = (t / hh) * (t / hh) * dir * 3;
      blend(layer, Math.round(bx + bend), Math.round(baseY - t), t > hh - 4 ? dark : c, 1);
    }
  }
}

/** A cattail row across a band of the layer. */
export function reedBed(layer, x0, x1, baseY, h, c, seed = 3, step = 5) {
  for (let x = x0; x < x1; x += step) reeds(layer, x, baseY + Math.round(hash(x, 1, seed) * 3), h, c, x + seed, 0.1);
}

/** Little flowers or sparks of colour scattered over a band. */
export function speckle(layer, x0, x1, y0, y1, colours, n, seed = 1) {
  for (let i = 0; i < n; i++) {
    const x = x0 + Math.floor(hash(i, 1, seed) * (x1 - x0));
    const y = y0 + Math.floor(hash(i, 2, seed) * (y1 - y0));
    blend(layer, x, y, colours[i % colours.length], 1);
  }
}

/** A band of water with sparkle strokes. */
export function water(layer, y0, y1, c1 = C.water, c2 = C.waterDeep, seed = 4) {
  vgrad(layer, 0, y0, layer.width, y1 - y0, c1, c2, 4);
  for (let y = y0 + 2; y < y1; y += 3) for (let x = 0; x < layer.width; x++) {
    if (hash(x >> 2, y, seed) > 0.86 && hash(x, y, seed + 1) > 0.3) blend(layer, x, y, mixc(c1, C.white, 0.5), 0.9);
  }
}

// ---- Buildings and things ------------------------------------------------------------------------------------------------

/** A triangle (a roof) with a flat base at `baseY`, apex at (cx, apexY), half-width `half`. */
function gable(layer, cx, apexY, baseY, half, c, hi) {
  for (let y = apexY; y <= baseY; y++) {
    const t = (y - apexY) / Math.max(1, baseY - apexY);
    const w = Math.round(half * t);
    rect(layer, cx - w, y, w * 2 + 1, 1, (y - apexY) % 3 === 2 ? mixc(c, C.black, 0.18) : c);
    if (hi) blend(layer, cx - w, y, hi, 1);
  }
}

/** The lamp-hut: low stone walls, a thatched roof, a chimney, a round window and a door. `lit` lights the window and the lamp. About 52 cells wide, 38 tall. */
export function hut(layer, x, baseY, o = {}) {
  const lit = o.lit ?? true;
  const w = 44;
  const wallTop = baseY - 15;
  rect(layer, x, wallTop, w, 15, C.stoneDark);
  for (let r = 0; r < 4; r++) for (let i = 0; i < w; i += 7) {
    const off = r % 2 === 0 ? 0 : 3;
    rect(layer, x + ((i + off) % (w - 6)), wallTop + 1 + r * 4, 6, 3, mixc(C.stone, C.stoneLight, hash(i, r, 5) * 0.8));
  }
  // The chimney and its smoke.
  rect(layer, x + w - 12, wallTop - 20, 7, 14, C.stoneDark);
  rect(layer, x + w - 13, wallTop - 21, 9, 3, C.stone);
  if (o.smoke !== false) for (let i = 0; i < 5; i++) {
    const sx = x + w - 9 + Math.sin(i * 1.3) * (2 + i * 0.8);
    ellipse(layer, sx, wallTop - 25 - i * 5, 2.6 + i * 0.5, 2.1 + i * 0.4, mixc(C.fogLight, C.white, 0.2));
  }
  // The roof.
  gable(layer, x + w / 2, wallTop - 20, wallTop + 2, w / 2 + 5, hex('#c99a48'), hex('#e6c070'));
  rect(layer, x - 5, wallTop + 2, w + 10, 2, hex('#8a642c'));
  // The door.
  const dx = x + 8;
  rect(layer, dx - 1, wallTop + 3, 12, 12, C.woodDark);
  rect(layer, dx, wallTop + 4, 10, 11, C.wood);
  rect(layer, dx + 5, wallTop + 4, 1, 11, C.woodDark);
  disc(layer, dx + 8, wallTop + 10, 1, C.gold);
  // The round window.
  const wx = x + 30;
  disc(layer, wx, wallTop + 8, 6, C.woodDark);
  disc(layer, wx, wallTop + 8, 4.6, lit ? C.gold : C.fogDark);
  if (lit) disc(layer, wx, wallTop + 8, 2.5, C.goldLight);
  line(layer, wx - 4.6, wallTop + 8, wx + 4.6, wallTop + 8, C.woodDark, 1);
  line(layer, wx, wallTop + 3.4, wx, wallTop + 12.6, C.woodDark, 1);
}

/** A lamp on a post: the lantern glass lit or dull. */
export function lampPost(layer, x, baseY, h = 22, lit = true) {
  rect(layer, x, baseY - h, 2, h, C.woodDark);
  rect(layer, x - 3, baseY - h - 2, 8, 2, C.brassDark);
  rect(layer, x - 2, baseY - h - 9, 6, 7, C.ink);
  rect(layer, x - 1, baseY - h - 8, 4, 5, lit ? C.gold : C.fogDark);
  if (lit) rect(layer, x, baseY - h - 7, 2, 3, C.goldLight);
}

/** A wooden landing: planks and piles, from x to x + w, deck at y. */
export function landing(layer, x, y, w, depth = 22) {
  for (let i = 0; i < w; i += 4) {
    rect(layer, x + i, y, 3, 4, mixc(C.woodLight, C.wood, hash(i, 1, 9)));
    rect(layer, x + i + 3, y, 1, 4, C.woodDark);
  }
  rect(layer, x, y + 4, w, 2, C.woodDark);
  for (let i = 4; i < w; i += 14) rect(layer, x + i, y + 6, 3, depth, C.woodDark);
}

/** The ferry: a flat dark hull with a high bow, rails, a short mast with a lantern, ropes. About 70 cells wide. */
export function ferry(layer, x, y, o = {}) {
  const w = 70;
  const hull = hex('#5b3a22');
  for (let i = 0; i < w; i++) {
    const lift = i < 8 ? Math.round((8 - i) * 0.9) : i > w - 6 ? Math.round((i - (w - 6)) * 0.6) : 0;
    rect(layer, x + i, y - lift, 1, 8 + lift, i % 6 === 0 ? mixc(hull, C.black, 0.25) : hull);
  }
  rect(layer, x, y + 8, w, 2, C.woodDark);
  rect(layer, x + 4, y + 2, w - 12, 1, mixc(C.woodLight, C.white, 0.15));
  // Rails.
  for (let i = 6; i < w - 6; i += 8) rect(layer, x + i, y - 9, 1, 9, C.woodDark);
  rect(layer, x + 6, y - 9, w - 20, 1, C.woodDark);
  // The mast and lantern.
  rect(layer, x + 38, y - 30, 2, 30, C.woodDark);
  lampPost(layer, x + 38, y - 22, 0, o.lit ?? true);
  line(layer, x + 38, y - 29, x + 4, y - 7, C.inkSoft, 1);
  line(layer, x + 38, y - 29, x + w - 6, y - 8, C.inkSoft, 1);
  // A coil of rope and a crate.
  ellipse(layer, x + 18, y - 2, 4, 2, C.woodLight);
  rect(layer, x + 50, y - 7, 8, 7, C.woodDark);
  rect(layer, x + 51, y - 6, 6, 5, C.woodLight);
}

/** Stone steps climbing from (x, y) to the right. */
export function steps(layer, x, y, n, w = 14, h = 4) {
  for (let i = 0; i < n; i++) {
    rect(layer, x + i * w, y - i * h, w + 20, h + 40, C.stoneDark);
    rect(layer, x + i * w, y - i * h, w + 20, 2, C.stoneLight);
    rect(layer, x + i * w, y - i * h + 2, w + 20, h - 2, C.stone);
  }
}

/** A flat stone slab (the beacon's stone) seen from the front. */
export function slab(layer, cx, y, w = 22) {
  ellipse(layer, cx, y + 2, w / 2 + 1, 4, C.stoneDark);
  ellipse(layer, cx, y, w / 2, 3.4, C.stone);
  ellipse(layer, cx - 1, y - 1, w / 2 - 3, 2.2, C.stoneLight);
}

/** A fence post line along y, from x0 to x1. */
export function fence(layer, x0, x1, y, step = 9) {
  for (let x = x0; x < x1; x += step) rect(layer, x, y - 8, 2, 9, C.woodDark);
  rect(layer, x0, y - 6, x1 - x0, 1, C.wood);
  rect(layer, x0, y - 3, x1 - x0, 1, C.wood);
}

/** A moth: two pale wings round a dark body, and a dusting of light. */
export function moth(layer, x, y, c = hex('#fff3b0')) {
  ellipse(layer, x - 2.5, y - 1, 2.6, 2, c);
  ellipse(layer, x + 2.5, y - 1, 2.6, 2, c);
  ellipse(layer, x - 2, y + 1.5, 1.8, 1.4, mixc(c, C.white, 0.2));
  ellipse(layer, x + 2, y + 1.5, 1.8, 1.4, mixc(c, C.white, 0.2));
  rect(layer, x, y - 2, 1, 5, C.ink);
  blend(layer, x - 1, y - 3, C.ink, 1);
  blend(layer, x + 1, y - 3, C.ink, 1);
}

// ---- People: one small builder for the folk of the Lowlight ---------------------------------------------------------

/**
 * A person of the Lowlight, 12 cells wide and 22 tall: hat or shawl, a face, a coat. Options: `hat` ('wide', 'cap', 'shawl', 'bare'),
 * `skin`, `hair`, `coat`, `trim`, `hatColour`, `beard`.
 */
export function folk(o = {}) {
  const s = spriteOf(12, 22);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < 12 && y < 22) s.cells[y * 12 + x] = c; };
  const skin = hex(o.skin ?? '#f1cc9c');
  const coat = hex(o.coat ?? '#4d6fa8');
  const coatD = mixc(coat, C.black, 0.28);
  const trim = hex(o.trim ?? '#e0b050');
  const hatC = hex(o.hatColour ?? '#8a6a3a');
  const hair = hex(o.hair ?? '#4a3224');
  const dark = hex('#2b1a14');
  // Coat.
  for (let y = 10; y < 20; y++) {
    const half = y < 12 ? 3 : y < 16 ? 4 : 5;
    for (let x = 6 - half; x < 6 + half; x++) set(x, y, x >= 6 + half - 1 ? coatD : coat);
  }
  for (let x = 4; x < 8; x++) set(x, 12, trim);
  set(5, 16, trim);
  set(5, 14, trim);
  // Boots.
  for (const x of [3, 4, 7, 8]) { set(x, 20, hex('#4a2f1e')); set(x, 21, hex('#4a2f1e')); }
  // Head.
  for (let y = 5; y < 10; y++) for (let x = 3; x < 9; x++) if (!((y === 5 || y === 9) && (x === 3 || x === 8))) set(x, y, skin);
  set(4, 7, dark);
  set(7, 7, dark);
  set(5, 9, hex('#c88060'));
  set(6, 9, hex('#c88060'));
  if (o.beard) for (let x = 3; x < 9; x++) for (let y = 8; y < 11; y++) if (!(y === 10 && (x === 3 || x === 8))) set(x, y, hex(o.beard));
  if (o.hat === 'wide') {
    for (let x = 0; x < 12; x++) set(x, 4, hatC);
    for (let x = 3; x < 9; x++) { set(x, 3, hatC); set(x, 2, hatC); }
    for (let x = 3; x < 9; x++) set(x, 4, mixc(hatC, C.black, 0.25));
  } else if (o.hat === 'cap') {
    for (let x = 3; x < 9; x++) { set(x, 4, hatC); set(x, 3, hatC); }
    for (let x = 4; x < 8; x++) set(x, 2, hatC);
    for (let x = 8; x < 11; x++) set(x, 5, mixc(hatC, C.black, 0.3));
  } else if (o.hat === 'shawl') {
    for (let y = 3; y < 8; y++) for (let x = 2; x < 10; x++) if (y > 3 || (x > 3 && x < 8)) if (!(x >= 4 && x < 8 && y >= 5)) set(x, y, hatC);
    for (let y = 8; y < 12; y++) { set(2, y, hatC); set(9, y, hatC); }
  } else {
    for (let x = 3; x < 9; x++) { set(x, 4, hair); set(x, 5, hair); }
    set(3, 6, hair);
    set(8, 6, hair);
  }
  // The rim.
  const rim = [];
  for (let y = 0; y < 22; y++) for (let x = 0; x < 12; x++) {
    if (s.cells[y * 12 + x]) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => s.cells[(y + dy) * 12 + x + dx] && x + dx >= 0 && x + dx < 12 && y + dy >= 0 && y + dy < 22)) rim.push([x, y]);
  }
  for (const [x, y] of rim) set(x, y, dark);
  return s;
}

/** Dither a rectangle of fog over the bottom of a layer region, as a soft drifting veil. */
export function fogVeil(layer, x0, x1, yTop, yBottom, c = C.fogLight, top = 0.0, bottom = 0.85, feather = 30) {
  for (let y = yTop; y < yBottom; y++) {
    const t = (y - yTop) / Math.max(1, yBottom - yTop - 1);
    for (let x = x0; x < x1; x++) {
      const d = (top + (bottom - top) * t) * Math.min(1, (x - x0) / feather, (x1 - 1 - x) / feather > 1 ? 1 : (x1 - 1 - x) / feather);
      if (bayer(x, y) < d) blend(layer, x, y, c, 0.92);
    }
  }
}

export { dither, pline };

// Shared tools for the handbook's four front pages (cover and plates), on top of the drawing kit in draw.mjs:
// value noise, additive glow, a floor-caster that lays a top-down map out as a receding land, a way to shoot
// the real renderers with any exploration pattern, ornamental frames, and a tiny pixel-sprite stamper.
// Everything is a pure function of its arguments; there is no randomness, only the engine's integer hash.

import { bootFromDisk } from '../../tests/support/project.ts';
import { switchMap } from '../../src/sim/maps.ts';
import { hash } from '../../src/core/rng.ts';
import { createFrame } from '../../src/render/frame.ts';
import { drawChase } from '../../src/render/chase.ts';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import { applyReveal, reveal } from '../../src/reveal/reveal.ts';
import { blend, canvas, clamp01 } from './draw.mjs';

export { hash };

// ---- Colour -----------------------------------------------------------------------------------------------------

/** '#rrggbb' to [r, g, b] in 0..1, the draw kit's colour form. */
export const hex = s => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const scale3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---- Noise ------------------------------------------------------------------------------------------------------

/** Smooth value noise in 0..1. */
export function noise(x, y, seed = 0) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function fbm(x, y, seed = 0, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x, y, seed + i * 17);
    norm += amp;
    x *= 2;
    y *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

// ---- Pixels -----------------------------------------------------------------------------------------------------

export const getPx = (f, x, y) => {
  const i = (y * f.width + x) * 4;
  return [f.data[i] / 255, f.data[i + 1] / 255, f.data[i + 2] / 255];
};

export const setPx = (f, x, y, c) => {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= f.width || y >= f.height) return;
  const i = (y * f.width + x) * 4;
  f.data[i] = c[0] * 255;
  f.data[i + 1] = c[1] * 255;
  f.data[i + 2] = c[2] * 255;
  f.data[i + 3] = 255;
};

/** Light added to the frame (clipped at white): a warm glow with a soft, squared falloff. */
export function glow(f, cx, cy, r, c, strength = 1, power = 2, squash = 1) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(f.width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r * squash));
  const y1 = Math.min(f.height - 1, Math.ceil(cy + r * squash));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) / squash) / r;
      if (d >= 1) continue;
      const k = strength * (1 - d) ** power;
      const i = (y * f.width + x) * 4;
      for (let j = 0; j < 3; j++) f.data[i + j] = Math.min(255, f.data[i + j] + c[j] * 255 * k);
    }
  }
}

/** Fill a rectangle with a vertical gradient. */
export function vgradient(f, x, y, w, h, top, bottom) {
  for (let yy = 0; yy < h; yy++) {
    const c = mix(top, bottom, h <= 1 ? 0 : yy / (h - 1));
    for (let xx = 0; xx < w; xx++) setPx(f, x + xx, y + yy, c);
  }
}

/** Darken (and tint) toward the corners and edges. */
export function vignette(f, c, strength, inner = 0.55, y0 = 0, y1 = f.height, fadeIn = 0) {
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < f.width; x++) {
      const dx = (x / f.width - 0.5) * 2;
      const dy = ((y - y0) / (y1 - y0) - 0.5) * 2;
      const d = Math.hypot(dx * 0.92, dy);
      const k = smooth(inner, 1.35, d) * strength * (fadeIn > 0 ? smooth(0, fadeIn, y - y0) : 1);
      blend(f, x, y, c, k);
    }
  }
}

/** Copy a frame onto another with a whole-number scale, without touching alpha rules. Source pixels with alpha 0 are skipped. */
export function paste(dst, src, x, y, scale = 1) {
  for (let sy = 0; sy < src.height; sy++) {
    for (let sx = 0; sx < src.width; sx++) {
      const i = (sy * src.width + sx) * 4;
      if (src.data[i + 3] === 0) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const tx = x + sx * scale + dx;
          const ty = y + sy * scale + dy;
          if (tx < 0 || ty < 0 || tx >= dst.width || ty >= dst.height) continue;
          const o = (ty * dst.width + tx) * 4;
          dst.data[o] = src.data[i];
          dst.data[o + 1] = src.data[i + 1];
          dst.data[o + 2] = src.data[i + 2];
          dst.data[o + 3] = 255;
        }
      }
    }
  }
}

/** A copy of the region of `src` as its own frame. */
export function crop(src, x, y, w, h) {
  const out = createFrame(w, h);
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const sx = x + xx;
      const sy = y + yy;
      if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) continue;
      const i = (sy * src.width + sx) * 4;
      const o = (yy * w + xx) * 4;
      out.data[o] = src.data[i];
      out.data[o + 1] = src.data[i + 1];
      out.data[o + 2] = src.data[i + 2];
      out.data[o + 3] = 255;
    }
  }
  return out;
}

/** Nearest-neighbour upscale to a new frame. */
export function upscale(src, k) {
  const out = createFrame(src.width * k, src.height * k);
  paste(out, src, 0, 0, k);
  return out;
}

// ---- Sprites from character grids --------------------------------------------------------------------------------

/** Rows of characters and a palette ('.' and ' ' are clear) become a sprite: { width, height, cells: (colour|null)[] }. */
export function sprite(rows, palette) {
  const height = rows.length;
  const width = Math.max(...rows.map(r => r.length));
  const cells = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = rows[y][x] ?? '.';
      if (ch === '.' || ch === ' ') cells.push(null);
      else if (!(ch in palette)) throw new Error(`sprite: no colour for '${ch}'`);
      else cells.push(palette[ch]);
    }
  }
  return { width, height, cells };
}

/**
 * Stamp a sprite with its top-left corner at (x, y), each cell `k` pixels square. `tint` may rewrite a colour as it is
 * stamped (the reveal ramp, a light, a shadow); `flip` mirrors it left to right.
 */
export function stamp(dst, spr, x, y, k = 1, tint = null, flip = false) {
  for (let sy = 0; sy < spr.height; sy++) {
    for (let sx = 0; sx < spr.width; sx++) {
      const c = spr.cells[sy * spr.width + (flip ? spr.width - 1 - sx : sx)];
      if (c === null) continue;
      const col = tint ? tint(c, sx, sy) : c;
      for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) setPx(dst, x + sx * k + dx, y + sy * k + dy, col);
    }
  }
}

/** A silhouette outline: every clear cell that touches a coloured one (4-neighbours), as a new sprite of a single colour. */
export function outline(spr, color) {
  const out = { width: spr.width + 2, height: spr.height + 2, cells: new Array((spr.width + 2) * (spr.height + 2)).fill(null) };
  const at = (x, y) => (x < 0 || y < 0 || x >= spr.width || y >= spr.height ? null : spr.cells[y * spr.width + x]);
  for (let y = -1; y <= spr.height; y++) {
    for (let x = -1; x <= spr.width; x++) {
      const here = at(x, y);
      out.cells[(y + 1) * out.width + x + 1] = here !== null ? here : at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? color : null;
    }
  }
  return out;
}

/** Push one colour through the game's own reveal ramp (src/reveal/reveal.ts) at exploration `e`, for a region whose first hue is `hue`. */
export const revealed = (c, e, hue) => applyReveal(c, reveal(e), hue);

// ---- The real renderers, under any exploration ------------------------------------------------------------------

/**
 * Boot `game`, go to `map`, and set what the views read: `field(x, y)` is the exploration of each tile (a number from
 * 0 to 1, or the same number everywhere), `player` is where the player stands, `entities` false hides every entity.
 * Returns the state, for drawing views of it again.
 */
export function stage(game, mapName, { field = 1, player = null, time = 12.5, entities = true, view = 'topdown' } = {}) {
  const { state } = bootFromDisk(game);
  if (mapName !== undefined && mapName !== state.world.current) {
    const m = state.world.maps[mapName].map;
    switchMap(state, mapName, Math.floor(m.spawn.x), Math.floor(m.spawn.y));
  }
  const { width: W, height: H } = state.map;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) state.field.values[y * W + x] = typeof field === 'function' ? clamp01(field(x, y)) : field;
  if (!entities) state.entities.length = 0;
  if (player) Object.assign(state.player, player);
  state.time = time;
  state.view = view;
  return state;
}

const DRAWERS = { topdown: drawTopDown, chase: drawChase, firstperson: drawFirstPerson };

/** One view of a staged state into a new frame. */
export function shoot(state, view, width, height, options) {
  state.view = view;
  const frame = createFrame(width, height);
  DRAWERS[view](state, frame, options);
  return frame;
}

/** The whole of a map, sixteen pixels to a tile, from above. */
export const wholeMap = state => shoot(state, 'topdown', state.map.width * 16, state.map.height * 16);

// ---- A top-down map laid out as a receding land --------------------------------------------------------------------

function mipChain(src, levels) {
  const out = [src];
  for (let l = 1; l < levels; l++) {
    const p = out[l - 1];
    const w = Math.max(1, p.width >> 1);
    const h = Math.max(1, p.height >> 1);
    const m = createFrame(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let j = 0; j < 3; j++) {
          const a = p.data[((2 * y) * p.width + 2 * x) * 4 + j] + p.data[((2 * y) * p.width + Math.min(p.width - 1, 2 * x + 1)) * 4 + j] + p.data[((Math.min(p.height - 1, 2 * y + 1)) * p.width + 2 * x) * 4 + j] + p.data[((Math.min(p.height - 1, 2 * y + 1)) * p.width + Math.min(p.width - 1, 2 * x + 1)) * 4 + j];
          m.data[(y * w + x) * 4 + j] = a / 4;
        }
        m.data[(y * w + x) * 4 + 3] = 255;
      }
    }
    out.push(m);
  }
  return out;
}

/**
 * Lay a top-down picture (16 pixels to a tile) out as ground seen from a camera `height` tiles up, standing at tile
 * (camX, camY) and looking along `heading` (radians, 0 east, a quarter turn south), into the rows of `dst` from
 * `horizon` down. `focal` is the focal length in pixels. Rows far away average a wide patch of the picture, so the
 * distance fades to a calm mean instead of crawling. Pixels that fall off the picture take `outside(z, wx, wy)`, or stay as they were when it returns null.
 */
export function floorcast(dst, src, { camX, camY, heading, height, focal, horizon, outside, bottom = dst.height }) {
  const chain = mipChain(src, 7);
  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  const rx = -fy;
  const ry = fx;
  const half = dst.width / 2;
  for (let y = horizon + 1; y < bottom; y++) {
    const dy = y - horizon;
    const z = (height * focal) / dy;
    const stepY = ((height * focal) / (dy * dy)) * 16;
    for (let x = 0; x < dst.width; x++) {
      const u = ((x + 0.5 - half) * z) / focal;
      const stepX = (z / focal) * 16;
      const wx = camX + fx * z + rx * u;
      const wy = camY + fy * z + ry * u;
      const level = Math.min(chain.length - 1, Math.max(0, Math.round(Math.log2(Math.max(1, Math.hypot(stepX, stepY) * 0.7)))));
      const m = chain[level];
      const sx = Math.floor((wx * 16) / (1 << level));
      const sy = Math.floor((wy * 16) / (1 << level));
      if (sx < 0 || sy < 0 || sx >= m.width || sy >= m.height) {
        const c = outside(z, wx, wy);
        if (c) setPx(dst, x, y, c);
        continue;
      }
      const i = (sy * m.width + sx) * 4;
      const o = (y * dst.width + x) * 4;
      dst.data[o] = m.data[i];
      dst.data[o + 1] = m.data[i + 1];
      dst.data[o + 2] = m.data[i + 2];
      dst.data[o + 3] = 255;
    }
  }
}

// ---- Ornament ---------------------------------------------------------------------------------------------------

/** A stepped, pixel-ruled frame: `layers` is a list of [inset, thickness, colour] from the outside in. */
export function ruledFrame(f, x, y, w, h, layers) {
  for (const [inset, t, c] of layers) {
    for (let i = 0; i < t; i++) {
      const xx = x + inset + i;
      const yy = y + inset + i;
      const ww = w - 2 * (inset + i);
      const hh = h - 2 * (inset + i);
      for (let k = 0; k < ww; k++) {
        setPx(f, xx + k, yy, c);
        setPx(f, xx + k, yy + hh - 1, c);
      }
      for (let k = 0; k < hh; k++) {
        setPx(f, xx, yy + k, c);
        setPx(f, xx + ww - 1, yy + k, c);
      }
    }
  }
}

/** A diamond (rhombus) of half-width r, filled. */
export function diamond(f, cx, cy, r, c) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -(r - Math.abs(dy)); dx <= r - Math.abs(dy); dx++) setPx(f, cx + dx, cy + dy, c);
}

/** A filled disc with hard (non-blended) pixels, for pixel art. */
export function pdisc(f, cx, cy, r, c) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) setPx(f, x, y, c);
}

/** A filled ellipse with hard pixels. */
export function pellipse(f, cx, cy, rx, ry, c) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) setPx(f, x, y, c);
}

/** A filled rectangle with hard pixels. */
export function prect(f, x, y, w, h, c) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setPx(f, xx, yy, c);
}

/** A hard-pixel line (Bresenham). */
export function pline(f, x0, y0, x1, y1, c) {
  let dx = Math.abs(x1 - x0);
  let dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    setPx(f, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

export { canvas };

/** A transparent layer to draw a sprite into; `paste` lays it on a page, skipping the clear pixels. */
export const layer = (w, h) => createFrame(w, h);

/** Fill a polygon (even-odd, hard pixels). `paint` is a colour or `(x, y) => colour`. */
export function poly(f, pts, paint) {
  const ys = pts.map(p => p[1]);
  const y0 = Math.floor(Math.min(...ys));
  const y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      for (let x = Math.ceil(xs[i] - 0.5); x <= Math.floor(xs[i + 1] - 0.5); x++) setPx(f, x, y, typeof paint === 'function' ? paint(x, y) : paint);
    }
  }
}

/** True when the pixel of a layer is drawn. */
export const solid = (f, x, y) => x >= 0 && y >= 0 && x < f.width && y < f.height && f.data[(y * f.width + x) * 4 + 3] !== 0;

/** Colour a layer by a rule `(x, y, c) => colour` over its drawn pixels. */
export function recolor(f, rule) {
  for (let y = 0; y < f.height; y++) {
    for (let x = 0; x < f.width; x++) {
      if (!solid(f, x, y)) continue;
      const i = (y * f.width + x) * 4;
      const c = rule(x, y, [f.data[i] / 255, f.data[i + 1] / 255, f.data[i + 2] / 255]);
      f.data[i] = c[0] * 255;
      f.data[i + 1] = c[1] * 255;
      f.data[i + 2] = c[2] * 255;
    }
  }
}

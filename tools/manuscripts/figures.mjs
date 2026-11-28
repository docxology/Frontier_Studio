// The manuscripts' figures, drawn by the repository's own code with no dependencies.
//
//   node tools/manuscripts/figures.mjs [name|all] [--out DIR]
//
// Every picture of the game is drawn by the real views (src/render) from the starter project; every
// chart is computed from reveal() itself; the layer diagram is read from tools/boundaries.mjs; the hue
// wheel is read from the starter project's data. Nothing here is a screenshot or a hand-made image.
// The same inputs give the same bytes: drawFigures() twice returns identical buffers (tests/manuscripts.test.ts).

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LAYERS, HEADLESS } from '../boundaries.mjs';
import { ROOT, isMain, requireNode, walk } from '../lib.mjs';
import { decodePng, encodePng } from '../png.mjs';
import { bootFromDisk } from '../../tests/support/project.ts';
import { hslToRgb } from '../../src/core/color.ts';
import { DEFAULT_TUNING, REVEAL_STAGES, reveal } from '../../src/reveal/reveal.ts';
import { createFrame } from '../../src/render/frame.ts';
import { drawChase } from '../../src/render/chase.ts';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import { drawText, lineWidth } from '../../src/render/text.ts';
import { FIGURES } from './figure-files.mjs';
import { createHash } from 'node:crypto';
import { MANUSCRIPTS, figuresDir, names } from './paths.mjs';
import { defaultGame, gameDir } from '../games.mjs';

/** The game the manuscripts draw and count: the studio's default game (studio.json). */
const EXAMPLE_GAME = defaultGame();

requireNode();

// ---- A small drawing kit ---------------------------------------------------------------------------------------

const PAPER = [0.985, 0.978, 0.96];
const INK = [0.13, 0.14, 0.17];
const SOFT = [0.62, 0.63, 0.66];
const GRID = [0.88, 0.88, 0.87];
const BLUE = [0.0, 0.45, 0.7];
const VERMILION = [0.84, 0.37, 0.0];
const GREEN = [0.0, 0.55, 0.4];
const PURPLE = [0.62, 0.3, 0.55];
const GRAY = [0.45, 0.45, 0.47];

const clamp01 = v => Math.max(0, Math.min(1, v));

function canvas(width, height, color = PAPER) {
  const frame = createFrame(width, height);
  for (let i = 0; i < width * height; i++) {
    frame.data[i * 4] = color[0] * 255;
    frame.data[i * 4 + 1] = color[1] * 255;
    frame.data[i * 4 + 2] = color[2] * 255;
    frame.data[i * 4 + 3] = 255;
  }
  return frame;
}

/** Mix `c` into a pixel with coverage `a` (0 to 1). */
function blend(frame, x, y, c, a) {
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height || a <= 0) return;
  const i = (y * frame.width + x) * 4;
  const k = clamp01(a);
  for (let j = 0; j < 3; j++) frame.data[i + j] = frame.data[i + j] * (1 - k) + c[j] * 255 * k;
}

function rect(frame, x, y, w, h, c) {
  for (let yy = Math.max(0, y); yy < Math.min(frame.height, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(frame.width, x + w); xx++) blend(frame, xx, yy, c, 1);
}

function frameRect(frame, x, y, w, h, c, t = 1) {
  rect(frame, x, y, w, t, c);
  rect(frame, x, y + h - t, w, t, c);
  rect(frame, x, y, t, h, c);
  rect(frame, x + w - t, y, t, h, c);
}

/** A soft-edged line segment of the given width, by distance to the segment. */
function line(frame, x0, y0, x1, y1, c, width = 2, dash = 0) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  const pad = width / 2 + 1;
  const total = Math.sqrt(len2);
  for (let y = Math.floor(Math.min(y0, y1) - pad); y <= Math.ceil(Math.max(y0, y1) + pad); y++) {
    for (let x = Math.floor(Math.min(x0, x1) - pad); x <= Math.ceil(Math.max(x0, x1) + pad); x++) {
      const t = len2 === 0 ? 0 : clamp01(((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / len2);
      const d = Math.hypot(x + 0.5 - (x0 + t * dx), y + 0.5 - (y0 + t * dy));
      if (dash > 0 && Math.floor((t * total) / dash) % 2 === 1) continue;
      blend(frame, x, y, c, width / 2 + 0.5 - d);
    }
  }
}

function disc(frame, cx, cy, r, c) {
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) blend(frame, x, y, c, r + 0.5 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
}

function ring(frame, cx, cy, r, w, c) {
  for (let y = Math.floor(cy - r - w); y <= Math.ceil(cy + r + w); y++) for (let x = Math.floor(cx - r - w); x <= Math.ceil(cx + r + w); x++) blend(frame, x, y, c, w / 2 + 0.5 - Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r));
}

function arrowHead(frame, x, y, fromX, fromY, c, size = 9) {
  const a = Math.atan2(y - fromY, x - fromX);
  const p = (da, k) => [x - Math.cos(a + da) * size * k, y - Math.sin(a + da) * size * k];
  const [x1, y1] = p(0.42, 1);
  const [x2, y2] = p(-0.42, 1);
  line(frame, x, y, x1, y1, c, 2);
  line(frame, x, y, x2, y2, c, 2);
}

/** Text with its top-left corner at (x, y). Returns the width. */
function text(frame, str, x, y, c = INK, scale = 2) {
  drawText(frame, str, Math.round(x), Math.round(y), c, { scale });
  return lineWidth(str, scale);
}

const centered = (frame, str, cx, y, c = INK, scale = 2) => text(frame, str, Math.round(cx - lineWidth(str, scale) / 2), y, c, scale);

/** Copy `src` into `dst` at (x, y), each pixel `scale` times wide and tall. */
function blit(dst, src, x, y, scale = 1) {
  for (let sy = 0; sy < src.height; sy++) {
    for (let sx = 0; sx < src.width; sx++) {
      const i = (sy * src.width + sx) * 4;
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

// ---- The starter project, drawn by the real views --------------------------------------------------------------

const CLOCK = 12.5;
const TOPDOWN = [240, 160];
const FIRSTPERSON = [320, 200];

/** One view of the starter at the spawn point looking along the road, every tile at exploration `level`. */
function shoot(view, level, size) {
  const { state } = bootFromDisk(EXAMPLE_GAME);
  state.field.values.fill(level);
  state.time = CLOCK;
  state.view = view;
  const frame = createFrame(size[0], size[1]);
  ({ topdown: drawTopDown, chase: drawChase, firstperson: drawFirstPerson })[view](state, frame);
  return frame;
}

/** The exploration value at the middle of each stage: where a place sits while it is in that stage, never on an edge. */
function stageLevels() {
  return REVEAL_STAGES.map((stage, i) => {
    const next = REVEAL_STAGES[i + 1];
    const from = i === 0 ? 0 : DEFAULT_TUNING.stages[stage.name];
    return next === undefined ? 1 : (from + DEFAULT_TUNING.stages[next.name]) / 2;
  });
}

const two = v => v.toFixed(2);

function figureStages() {
  const levels = stageLevels();
  const cell = [TOPDOWN[0], TOPDOWN[0] * FIRSTPERSON[1] / FIRSTPERSON[0]];
  const gap = 12;
  const left = 14;
  const top = 44;
  const width = left * 2 + levels.length * cell[0] + (levels.length - 1) * gap;
  const height = top + TOPDOWN[1] + 10 + cell[1] + 34;
  const out = canvas(width, height);
  levels.forEach((level, i) => {
    const x = left + i * (cell[0] + gap);
    centered(out, REVEAL_STAGES[i].name.toUpperCase(), x + cell[0] / 2, 10, INK, 2);
    centered(out, `e = ${two(level)}`, x + cell[0] / 2, 28, SOFT, 1);
    blit(out, shoot('topdown', level, TOPDOWN), x, top);
    // The first-person frame is drawn at its shipped size and shown at the cell's width, so the pixel grid stays square.
    const fp = shoot('firstperson', level, [cell[0], Math.round(cell[1])]);
    blit(out, fp, x, top + TOPDOWN[1] + 10);
    frameRect(out, x - 1, top - 1, cell[0] + 2, TOPDOWN[1] + 2, SOFT);
    frameRect(out, x - 1, top + TOPDOWN[1] + 9, cell[0] + 2, fp.height + 2, SOFT);
  });
  text(out, 'upper row: top-down; lower row: first person; same place, same state, five stages', left, height - 20, SOFT, 1);
  return out;
}

function figureViews() {
  const level = (DEFAULT_TUNING.stages.spectrum + DEFAULT_TUNING.stages.metallic) / 2;
  const a = shoot('topdown', level, TOPDOWN);
  const b = shoot('firstperson', level, FIRSTPERSON);
  const s = 2;
  const gap = 24;
  const left = 16;
  const top = 38;
  const out = canvas(left * 2 + a.width * s + gap + b.width * s, top + Math.max(a.height, b.height) * s + 24);
  centered(out, 'TOP-DOWN', left + (a.width * s) / 2, 10);
  centered(out, 'FIRST PERSON', left + a.width * s + gap + (b.width * s) / 2, 10);
  blit(out, a, left, top, s);
  blit(out, b, left + a.width * s + gap, top, s);
  frameRect(out, left - 1, top - 1, a.width * s + 2, a.height * s + 2, SOFT);
  frameRect(out, left + a.width * s + gap - 1, top - 1, b.width * s + 2, b.height * s + 2, SOFT);
  text(out, `one scene, one state, e = ${two(level)} everywhere`, left, out.height - 16, SOFT, 1);
  return out;
}

/** The three views of one scene, side by side: top-down, the chase view from behind the player, and first person. Added for the architecture paper; fig_views.png stays as the handbook has it. */
function figureTriple() {
  const level = (DEFAULT_TUNING.stages.spectrum + DEFAULT_TUNING.stages.metallic) / 2;
  const frames = [['TOP-DOWN', shoot('topdown', level, TOPDOWN)], ['CHASE', shoot('chase', level, FIRSTPERSON)], ['FIRST PERSON', shoot('firstperson', level, FIRSTPERSON)]];
  const s = 2;
  const gap = 24;
  const left = 16;
  const top = 38;
  const width = left * 2 + frames.reduce((n, [, f]) => n + f.width * s, 0) + gap * (frames.length - 1);
  const out = canvas(width, top + Math.max(...frames.map(([, f]) => f.height)) * s + 24);
  let x = left;
  for (const [label, f] of frames) {
    centered(out, label, x + (f.width * s) / 2, 10);
    blit(out, f, x, top, s);
    frameRect(out, x - 1, top - 1, f.width * s + 2, f.height * s + 2, SOFT);
    x += f.width * s + gap;
  }
  text(out, `one scene, one state, e = ${two(level)} everywhere`, left, out.height - 16, SOFT, 1);
  return out;
}

// ---- The path of a frame, drawn from the code's own vocabulary ---------------------------------------------------

/**
 * The path of a frame and a step: what feeds the one writer, what reads what it wrote, and what is checked on the way.
 * Added for the architecture paper (fig_frame.png); the handbook does not place it. The boxes are a fixed description of
 * the loop in src/sim and src/render, not read from the code, so a change to the loop's shape changes this function.
 */
function figureFrame() {
  const bw = 284;
  const bh = 58;
  const gapY = 40;
  const gapX = 128;
  const left = 16;
  const top = 44;
  const W = left * 2 + bw * 2 + gapX;
  const H = top + 5 * bh + 4 * gapY + 20;
  const out = canvas(W, H);
  const main = [
    ['input', 'devices make intents', [0.94, 0.94, 0.92], SOFT],
    ['step', 'the only writer', [0.99, 0.9, 0.8], VERMILION],
    ['GameState', 'plain data, savable', [0.86, 0.92, 0.97], BLUE],
    ['view', 'reads, never writes', [0.86, 0.92, 0.97], BLUE],
    ['frame', 'pixels, then overlays', [0.86, 0.92, 0.97], BLUE],
  ];
  // [title, subtitle, arrow label, direction: true when the arrow points at the main box]
  const side = [
    ['recording', 'intents and a digest', 'replay', true],
    ['events', 'sound and pulses read', 'queues', false],
    ['project', 'validated plain JSON', 'boots', true],
    ['reveal()', 'one ramp for colour', 'colour', true],
    ['digest', 'golden frames compare', 'hash', false],
  ];
  const lx = left;
  const rx = left + bw + gapX;
  const rowY = i => top + i * (bh + gapY);
  text(out, 'the path of a frame and a step', left, 12, SOFT, 1);
  main.forEach(([title, sub, fill, edge], i) => {
    const y = rowY(i);
    rect(out, lx, y, bw, bh, fill);
    frameRect(out, lx, y, bw, bh, edge, 2);
    centered(out, title, lx + bw / 2, y + 5, INK, 3);
    centered(out, sub, lx + bw / 2, y + 35, GRAY, 2);
    if (i > 0) {
      const ax = lx + bw / 2;
      line(out, ax, rowY(i - 1) + bh, ax, y - 2, [0.5, 0.52, 0.58], 1.6);
      arrowHead(out, ax, y - 1, ax, rowY(i - 1) + bh, [0.35, 0.37, 0.43], 8);
    }
  });
  ['intent', 'writes', 'read by', 'draws'].forEach((label, i) => text(out, label, lx + bw / 2 + 10, rowY(i) + bh + 12, SOFT, 2));
  side.forEach(([title, sub, label, toMain], i) => {
    const y = rowY(i);
    rect(out, rx, y, bw, bh, [0.97, 0.97, 0.95]);
    frameRect(out, rx, y, bw, bh, SOFT, 1);
    centered(out, title, rx + bw / 2, y + 5, INK, 3);
    centered(out, sub, rx + bw / 2, y + 35, GRAY, 2);
    const ay = y + bh / 2;
    const [x0, x1] = toMain ? [rx, lx + bw + 2] : [lx + bw, rx - 2];
    line(out, x0, ay, x1, ay, [0.5, 0.52, 0.58], 1.6);
    arrowHead(out, x1, ay, x0, ay, [0.35, 0.37, 0.43], 8);
    centered(out, label, lx + bw + gapX / 2, ay - 20, SOFT, 2);
  });
  return out;
}

// ---- The reveal curves, from reveal() ---------------------------------------------------------------------------

function figureCurves() {
  const W = 760;
  const H = 440;
  const x0 = 70;
  const y0 = 52;
  const pw = 500;
  const ph = 330;
  const out = canvas(W, H);
  const X = e => x0 + e * pw;
  const Y = v => y0 + (1 - v) * ph;
  for (let i = 0; i <= 5; i++) {
    const v = i / 5;
    line(out, x0, Y(v), x0 + pw, Y(v), GRID, 1);
    text(out, two(v), x0 - 42, Y(v) - 4, SOFT, 1);
    line(out, X(v), y0 + ph, X(v), y0 + ph + 5, SOFT, 1);
    centered(out, two(v), X(v), y0 + ph + 10, SOFT, 1);
  }
  frameRect(out, x0, y0, pw, ph, SOFT);
  centered(out, 'exploration e', x0 + pw / 2, y0 + ph + 30, INK, 2);
  text(out, 'parameter, scaled to 0..1', x0 - 54, 12, INK, 1);
  // The stage starts.
  REVEAL_STAGES.slice(1).forEach(stage => {
    const e = DEFAULT_TUNING.stages[stage.name];
    line(out, X(e), y0, X(e), y0 + ph, SOFT, 1, 5);
    text(out, stage.name, Math.round(X(e)) + 3, y0 - 12, SOFT, 1);
  });
  text(out, REVEAL_STAGES[0].name, x0 + 3, y0 - 12, SOFT, 1);
  const curves = [
    ['texels / 16', BLUE, p => p.texels / 16],
    ['mist', GRAY, p => p.mist],
    ['saturation', VERMILION, p => p.saturation],
    ['hue span / 360', GREEN, p => p.hueSpan / 360],
    ['metallic', PURPLE, p => p.metallic],
  ];
  const N = 1000;
  curves.forEach(([, color, f]) => {
    let px = X(0);
    let py = Y(f(reveal(0)));
    for (let i = 1; i <= N; i++) {
      const e = i / N;
      const qx = X(e);
      const qy = Y(f(reveal(e)));
      line(out, px, py, qx, qy, color, 3);
      px = qx;
      py = qy;
    }
  });
  curves.forEach(([label, color], i) => {
    const y = y0 + 20 + i * 30;
    line(out, x0 + pw + 22, y + 7, x0 + pw + 52, y + 7, color, 4);
    text(out, label, x0 + pw + 60, y, INK, 1);
  });
  return out;
}

// ---- The layers, from tools/boundaries.mjs ----------------------------------------------------------------------

/** The edges of the import rule with every edge another path already implies removed. */
function reduction() {
  const layers = Object.keys(LAYERS);
  const reach = new Map();
  const closure = l => {
    if (!reach.has(l)) {
      const set = new Set();
      for (const d of LAYERS[l]) {
        set.add(d);
        for (const r of closure(d)) set.add(r);
      }
      reach.set(l, set);
    }
    return reach.get(l);
  };
  const edges = [];
  for (const l of layers) for (const d of LAYERS[l]) if (!LAYERS[l].some(o => o !== d && closure(o).has(d))) edges.push([l, d]);
  return edges;
}

function figureLayers() {
  const layers = Object.keys(LAYERS);
  const rank = {};
  const rankOf = l => (rank[l] ??= LAYERS[l].length === 0 ? 0 : 1 + Math.max(...LAYERS[l].map(rankOf)));
  layers.forEach(rankOf);
  const columns = [];
  for (const l of layers) (columns[rank[l]] ??= []).push(l);
  const files = Object.fromEntries(layers.map(l => [l, walk(join(ROOT, 'src')).filter(f => f.endsWith('.ts') && f.split('/')[0] === l).length]));
  const bw = 112;
  const bh = 58;
  const gx = 62;
  const gy = 24;
  const left = 16;
  const top = 48;
  const rows = Math.max(...columns.map(c => c.length));
  const W = left * 2 + columns.length * bw + (columns.length - 1) * gx;
  const H = top + rows * bh + (rows - 1) * gy + 60;
  const out = canvas(W, H);
  const pos = {};
  columns.forEach((col, ci) => {
    const colH = col.length * bh + (col.length - 1) * gy;
    const offset = (rows * bh + (rows - 1) * gy - colH) / 2;
    col.forEach((l, ri) => (pos[l] = { x: left + ci * (bw + gx), y: top + offset + ri * (bh + gy) }));
  });
  for (const [from, to] of reduction()) {
    const a = pos[from];
    const b = pos[to];
    const sx = a.x;
    const sy = a.y + bh / 2;
    const ex = b.x + bw;
    const ey = b.y + bh / 2;
    line(out, sx, sy, ex + 2, ey, [0.5, 0.52, 0.58], 1.6);
    arrowHead(out, ex + 1, ey, sx, sy, [0.35, 0.37, 0.43], 8);
  }
  for (const l of layers) {
    const { x, y } = pos[l];
    const headless = HEADLESS.includes(l);
    rect(out, x, y, bw, bh, headless ? [0.86, 0.92, 0.97] : [0.99, 0.9, 0.8]);
    frameRect(out, x, y, bw, bh, headless ? BLUE : VERMILION, 2);
    centered(out, l, x + bw / 2, y + 8, INK, 2);
    centered(out, `${files[l]} files`, x + bw / 2, y + 34, GRAY, 2);
  }
  text(out, 'an arrow points from a layer to a layer it may import from', left, 12, GRAY, 2);
  rect(out, left, H - 34, 20, 16, [0.86, 0.92, 0.97]);
  frameRect(out, left, H - 34, 20, 16, BLUE, 2);
  text(out, 'headless: runs in Node', left + 28, H - 34, INK, 2);
  rect(out, left + 330, H - 34, 20, 16, [0.99, 0.9, 0.8]);
  frameRect(out, left + 330, H - 34, 20, 16, VERMILION, 2);
  text(out, 'may use the browser', left + 358, H - 34, INK, 2);
  return out;
}

// ---- The hue wheel, from the starter project's data -----------------------------------------------------------------

function figureHues() {
  const project = JSON.parse(readStarter());
  const W = 860;
  const H = 640;
  const cx = W / 2;
  const cy = H / 2 + 6;
  const R = 200;
  const w = 46;
  const out = canvas(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      const cover = Math.min(R + 0.5 - d, d - (R - w) + 0.5);
      if (cover <= 0) continue;
      const hue = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
      blend(out, x, y, hslToRgb([hue, 0.8, 0.52]), cover);
    }
  }
  const at = (hue, r) => [cx + Math.sin((hue * Math.PI) / 180) * r, cy - Math.cos((hue * Math.PI) / 180) * r];
  for (let h = 0; h < 360; h += 30) {
    const [x1, y1] = at(h, R + 6);
    const [x2, y2] = at(h, R + 16);
    line(out, x1, y1, x2, y2, SOFT, 1);
    const [tx, ty] = at(h, R + 30);
    centered(out, String(h), tx, ty - 4, SOFT, 1);
  }
  // Region signature hues: ticks on the inner edge, named inside the wheel.
  const seen = new Set();
  const regionHues = [];
  for (const name of project.world.maps) {
    const map = JSON.parse(readMap(name));
    for (const r of map.regions ?? []) if (!seen.has(r.name)) {
      seen.add(r.name);
      regionHues.push(r);
    }
  }
  regionHues.forEach((r, i) => {
    const [x1, y1] = at(r.hue, R - w - 2);
    const [x2, y2] = at(r.hue, R - w - 24 - i * 14);
    line(out, x1, y1, x2, y2, INK, 2);
    disc(out, x2, y2, 3.5, INK);
    const [lx, ly] = at(r.hue, R - w - 40 - i * 14);
    centered(out, `${r.name} (${r.hue})`, lx, ly - 4, INK, 1);
  });
  // Species: a disc on the ring, named outside it; two species sharing a hue are stacked outward.
  const used = new Map();
  for (const sp of project.species) {
    if (typeof sp.hue !== 'number') continue;
    const n = used.get(sp.hue) ?? 0;
    used.set(sp.hue, n + 1);
    const [x, y] = at(sp.hue, R - w / 2);
    disc(out, x, y, 11, PAPER);
    disc(out, x, y, 8, INK);
    const [lx, ly0] = at(sp.hue, R + 56);
    const ly = ly0 + n * 20;
    const label = `${sp.name} (${sp.hue})`;
    const right = Math.sin((sp.hue * Math.PI) / 180) >= 0;
    text(out, label, Math.round(right ? lx : lx - lineWidth(label, 2)), Math.round(ly - 8), INK, 2);
  }
  const gray = project.species.filter(sp => typeof sp.hue !== 'number');
  disc(out, cx, cy + 8, 40, [0.78, 0.78, 0.8]);
  ring(out, cx, cy + 8, 40, 2, SOFT);
  centered(out, 'no hue', cx, cy - 4, INK, 1);
  gray.forEach((sp, i) => centered(out, sp.name, cx, cy + 12 + i * 12, INK, 1));
  text(out, 'hue wheel, degrees; species discs on the ring, region signature hues on ticks inside', 16, 12, SOFT, 1);
  return out;
}

const readStarter = () => readFileSync(join(gameDir(EXAMPLE_GAME), 'project.json'), 'utf8');
const readMap = name => readFileSync(join(gameDir(EXAMPLE_GAME), 'maps', `${name}.json`), 'utf8');

// ---- All of it ------------------------------------------------------------------------------------------------------

const DRAW = {
  'fig_stages.png': figureStages,
  'fig_views.png': figureViews,
  'fig_triple.png': figureTriple,
  'fig_curves.png': figureCurves,
  'fig_layers.png': figureLayers,
  'fig_frame.png': figureFrame,
  'fig_hues.png': figureHues,
};

/** Every figure as `name -> PNG bytes`. A figure drawn here but not listed in figure-files.mjs, or listed and not drawn, is an error. */
export function drawFigures() {
  const listed = Object.keys(FIGURES).sort().join();
  const drawn = Object.keys(DRAW).sort().join();
  if (listed !== drawn) throw new Error(`figure-files.mjs lists ${listed} but figures.mjs draws ${drawn}`);
  return new Map(Object.keys(DRAW).map(name => [name, encodePng(DRAW[name]())]));
}

/** SHA-256 of each figure's size and pixels, by file name: what the figure shows, independent of how the PNG is compressed. */
export function figureDigests() {
  const out = {};
  for (const [name, bytes] of drawFigures()) {
    const png = decodePng(bytes);
    out[name] = createHash('sha256').update(`${png.width}x${png.height}\0`).update(png.data).digest('hex');
  }
  return out;
}

/** Write every figure and its Template reference entry into `dir`. */
export function writeFigures(dir, figures = drawFigures()) {
  mkdirSync(dir, { recursive: true });
  for (const [name, bytes] of figures) writeFileSync(join(dir, name), bytes);
  const registry = Array.from(figures.keys(), filename => ({
    label: `fig:${filename.slice('fig_'.length, -'.png'.length)}`,
    filename,
    generated_by: 'tools/manuscripts/figures.mjs',
    alt_text: FIGURES[filename],
  }));
  writeFileSync(join(dir, 'figure_registry.json'), JSON.stringify(registry, null, 2) + '\n');
  return figures;
}

function main(argv) {
  const out = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : null;
  const arg = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--out');
  const targets = !arg || arg === 'all' ? names() : [arg];
  for (const t of targets) if (!(t in MANUSCRIPTS)) {
    console.error(`unknown manuscript "${t}"; they are ${names().join(', ')}, or all`);
    return 2;
  }
  const drawn = drawFigures();
  for (const name of targets) {
    const dir = out ? join(out, name) : figuresDir(name);
    writeFigures(dir, drawn);
    console.log(`wrote ${drawn.size} figures to ${dir}`);
  }
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));

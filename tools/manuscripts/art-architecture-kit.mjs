// The shared kit of the architecture paper's four opening pages (art-architecture.mjs): quick fills and rules,
// labelled chips, wrapped text, a nearest-neighbour stretch, the real views shot from a prepared game state, and the
// readers that take every count on the pages from the source tree and the game folders. Pure functions; no
// randomness, so the same calls give the same pixels.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LAYERS, HEADLESS } from '../boundaries.mjs';
import { ROOT, walk } from '../lib.mjs';
import { bootFromDisk } from '../../tests/support/project.ts';
import { createFrame } from '../../src/render/frame.ts';
import { drawChase } from '../../src/render/chase.ts';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import { lineWidth, wrapText } from '../../src/render/text.ts';
import { text } from './draw.mjs';

export { LAYERS, HEADLESS };

// ---- Colour ---------------------------------------------------------------------------------------------------

export const rgb = (r, g, b) => [r / 255, g / 255, b / 255];
export const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** The restrained technical palette of the paper pages: ink, one blue, one orange, grays. */
export const P = {
  paper: rgb(247, 244, 236),
  paperDeep: rgb(236, 232, 220),
  ink: rgb(26, 29, 36),
  ink2: rgb(58, 63, 74),
  gray: rgb(112, 116, 126),
  rule: rgb(176, 178, 182),
  hair: rgb(214, 212, 204),
  blue: rgb(0, 92, 158),
  blueTint: rgb(214, 228, 241),
  blueMid: rgb(120, 168, 206),
  orange: rgb(224, 98, 8),
  orangeTint: rgb(250, 226, 204),
  navy: rgb(11, 15, 24),
  navy2: rgb(18, 25, 40),
  navyLine: rgb(52, 66, 92),
  navyText: rgb(206, 214, 228),
  navyDim: rgb(128, 142, 168),
  cyan: rgb(110, 190, 240),
  amber: rgb(255, 168, 64),
  white: [1, 1, 1],
};

// ---- Fast drawing ---------------------------------------------------------------------------------------------

/** A filled rectangle at coverage `a`, clipped to the frame. */
export function fill(f, x, y, w, h, c, a = 1) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(f.width, Math.round(x + w));
  const y1 = Math.min(f.height, Math.round(y + h));
  const r = c[0] * 255;
  const g = c[1] * 255;
  const b = c[2] * 255;
  const d = f.data;
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * f.width + x0) * 4;
    for (let xx = x0; xx < x1; xx++, i += 4) {
      if (a >= 1) {
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
      } else {
        d[i] += (r - d[i]) * a;
        d[i + 1] += (g - d[i + 1]) * a;
        d[i + 2] += (b - d[i + 2]) * a;
      }
      d[i + 3] = 255;
    }
  }
}

export function outline(f, x, y, w, h, c, t = 1, a = 1) {
  fill(f, x, y, w, t, c, a);
  fill(f, x, y + h - t, w, t, c, a);
  fill(f, x, y + t, t, h - 2 * t, c, a);
  fill(f, x + w - t, y + t, t, h - 2 * t, c, a);
}

/** A box with a fill and an edge. */
export function box(f, x, y, w, h, bg, edge, t = 2) {
  if (bg) fill(f, x, y, w, h, bg);
  if (edge) outline(f, x, y, w, h, edge, t);
}

/** A horizontal rule from x0 to x1 (dash > 0 makes it dashed: dash pixels on, gap off). */
export function hrule(f, x0, x1, y, c, t = 1, dash = 0, gap = dash, a = 1) {
  if (dash <= 0) return fill(f, x0, y, x1 - x0, t, c, a);
  for (let x = x0; x < x1; x += dash + gap) fill(f, x, y, Math.min(dash, x1 - x), t, c, a);
}

export function vrule(f, x, y0, y1, c, t = 1, dash = 0, gap = dash, a = 1) {
  if (dash <= 0) return fill(f, x, y0, t, y1 - y0, c, a);
  for (let y = y0; y < y1; y += dash + gap) fill(f, x, y, t, Math.min(dash, y1 - y), c, a);
}

/** A filled triangle arrow head with its tip at (x, y), pointing along the unit vector (dx, dy). */
export function head(f, x, y, dx, dy, c, s = 9) {
  const bx = x - dx * s;
  const by = y - dy * s;
  const hw = s * 0.46;
  const P1 = [bx - dy * hw, by + dx * hw];
  const P2 = [bx + dy * hw, by - dx * hw];
  const den = (P1[1] - P2[1]) * (x - P2[0]) + (P2[0] - P1[0]) * (y - P2[1]);
  for (let yy = Math.floor(Math.min(y, P1[1], P2[1])) - 1; yy <= Math.ceil(Math.max(y, P1[1], P2[1])) + 1; yy++) {
    for (let xx = Math.floor(Math.min(x, P1[0], P2[0])) - 1; xx <= Math.ceil(Math.max(x, P1[0], P2[0])) + 1; xx++) {
      const px = xx + 0.5;
      const py = yy + 0.5;
      const u = ((P1[1] - P2[1]) * (px - P2[0]) + (P2[0] - P1[0]) * (py - P2[1])) / den;
      const v = ((P2[1] - y) * (px - P2[0]) + (x - P2[0]) * (py - P2[1])) / den;
      const w = 1 - u - v;
      const m = Math.min(u, v, w);
      if (m > -0.05) fill(f, xx, yy, 1, 1, c, Math.min(1, 0.5 + m * s * 2));
    }
  }
}

/** An orthogonal polyline with a head at the end; points are [x, y] pairs with each leg horizontal or vertical. */
export function route(f, pts, c, t = 2, arrow = true, dash = 0) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const last = arrow && i === pts.length - 1;
    const dx = Math.sign(x1 - x0);
    const dy = Math.sign(y1 - y0);
    const ex = last ? x1 - dx * 6 : x1;
    const ey = last ? y1 - dy * 6 : y1;
    if (y0 === y1) hrule(f, Math.min(x0, ex), Math.max(x0, ex) + t, Math.round(y0 - t / 2), c, t, dash);
    else vrule(f, Math.round(x0 - t / 2), Math.min(y0, ey), Math.max(y0, ey) + t, c, t, dash);
    if (last) head(f, x1, y1, dx, dy, c, 9);
  }
}

// ---- Text -----------------------------------------------------------------------------------------------------

export const tw = (s, scale = 2) => lineWidth(s, scale);
export const label = (f, s, x, y, c = P.ink, scale = 2) => text(f, s, x, y, c, scale);
export const labelR = (f, s, xr, y, c = P.ink, scale = 2) => text(f, s, xr - tw(s, scale), y, c, scale);
export const labelC = (f, s, cx, y, c = P.ink, scale = 2) => text(f, s, Math.round(cx - tw(s, scale) / 2), y, c, scale);

/** Text on a filled chip; returns the chip's width. */
export function chip(f, s, x, y, fg, bg, scale = 2, pad = 5) {
  const w = tw(s, scale) + pad * 2;
  fill(f, x, y, w, 8 * scale + pad * 2 - 2, bg);
  text(f, s, x + pad, y + pad - 1, fg, scale);
  return w;
}

/** Wrapped text; returns the y below the last line. */
export function para(f, s, x, y, maxW, c = P.ink, scale = 2, lead = 0) {
  const step = lead || scale * 10 + 2;
  for (const line of wrapText(s, maxW, scale)) {
    text(f, line, x, y, c, scale);
    y += step;
  }
  return y;
}

// ---- Pictures -------------------------------------------------------------------------------------------------

/** Copy `src` into the rectangle (x, y, w, h) of `dst`, nearest neighbour; at an integer ratio this is a plain upscale. */
export function stretch(dst, src, x, y, w, h) {
  for (let ty = 0; ty < h; ty++) {
    const sy = Math.min(src.height - 1, Math.floor((ty * src.height) / h));
    const dy = y + ty;
    if (dy < 0 || dy >= dst.height) continue;
    for (let tx = 0; tx < w; tx++) {
      const dx = x + tx;
      if (dx < 0 || dx >= dst.width) continue;
      const sx = Math.min(src.width - 1, Math.floor((tx * src.width) / w));
      const i = (sy * src.width + sx) * 4;
      const o = (dy * dst.width + dx) * 4;
      dst.data[o] = src.data[i];
      dst.data[o + 1] = src.data[i + 1];
      dst.data[o + 2] = src.data[i + 2];
      dst.data[o + 3] = 255;
    }
  }
}

/** Darken (k < 1) or lighten a rectangle of a frame by mixing toward a colour. */
export const wash = (f, x, y, w, h, c, a) => fill(f, x, y, w, h, c, a);

/** A vertical gradient of `c` from alpha `a0` at the top to `a1` at the bottom, over the rectangle. */
export function fade(f, x, y, w, h, c, a0, a1) {
  for (let i = 0; i < h; i++) fill(f, x, y + i, w, 1, c, a0 + ((a1 - a0) * (i + 0.5)) / h);
}

// ---- The real views ---------------------------------------------------------------------------------------------

const DRAW = { topdown: drawTopDown, chase: drawChase, firstperson: drawFirstPerson };

/** The sizes the views are shipped at: the VIEWS table of src/player/main.ts, read from it. */
export function shippedSizes() {
  const src = readFileSync(join(ROOT, 'src/player/main.ts'), 'utf8');
  const sizes = {};
  for (const m of src.matchAll(/(topdown|chase|firstperson): \{ draw: \w+, frame: createFrame\((\d+), (\d+)\) \}/g)) sizes[m[1]] = [Number(m[2]), Number(m[3])];
  for (const v of Object.keys(DRAW)) if (!sizes[v]) throw new Error(`src/player/main.ts: no shipped size for ${v}`);
  return sizes;
}
export const VIEW_NAMES = { topdown: 'top-down', chase: 'chase', firstperson: 'first person' };
export const VIEW_FUNCTIONS = { topdown: 'drawTopDown', chase: 'drawChase', firstperson: 'drawFirstPerson' };
export const CLOCK = 12.5;

/**
 * A game booted from disk and put in a chosen state: `e(tx, ty, state)` gives each tile's exploration value,
 * `player` places the player ({ x, y, angle }), `time` is the clock. The same state is then drawn by `render` in any view.
 */
export function prepare(game, { e = () => 1, player, time = CLOCK } = {}) {
  const { state } = bootFromDisk(game);
  if (player) Object.assign(state.player, player);
  const { width, height, values } = state.field;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) values[y * width + x] = Math.max(0, Math.min(1, e(x, y, state)));
  state.time = time;
  return state;
}

/** Draw the state in a view at a frame size (default: as shipped); the state's view is set, nothing else is touched. */
export function render(state, view, size = shippedSizes()[view]) {
  state.view = view;
  const frame = createFrame(size[0], size[1]);
  DRAW[view](state, frame);
  return frame;
}

// ---- Counts read from the repository ---------------------------------------------------------------------------

const read = path => readFileSync(join(ROOT, path), 'utf8');

let layerCache = null;
/** Per layer: source files, lines, headless, the layers it may import; plus the totals. */
export function layerStats() {
  if (layerCache) return layerCache;
  const files = walk(join(ROOT, 'src')).filter(f => f.endsWith('.ts'));
  const layers = {};
  for (const name of Object.keys(LAYERS)) layers[name] = { name, files: 0, lines: 0, headless: HEADLESS.includes(name), imports: LAYERS[name] };
  for (const rel of files) {
    const l = layers[rel.split('/')[0]];
    if (!l) continue;
    l.files++;
    const body = read(`src/${rel}`);
    l.lines += body.split('\n').length - (body.endsWith('\n') ? 1 : 0);
  }
  const list = Object.values(layers);
  layerCache = {
    layers,
    list,
    files: list.reduce((n, l) => n + l.files, 0),
    lines: list.reduce((n, l) => n + l.lines, 0),
    allowed: list.reduce((n, l) => n + l.imports.length, 0),
    headless: list.filter(l => l.headless).length,
  };
  return layerCache;
}

let gameCache = null;
/** The folders under games/ with a project.json: name, maps, species, regions, tasks, tilesets, recordings, golden size. */
export function gameStats() {
  if (gameCache) return gameCache;
  gameCache = readdirSync(join(ROOT, 'games'), { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(join(ROOT, 'games', d.name, 'project.json')))
    .map(d => {
      const project = JSON.parse(read(`games/${d.name}/project.json`));
      const maps = project.world?.maps ?? [];
      const regions = new Set();
      for (const m of maps) for (const r of JSON.parse(read(`games/${d.name}/maps/${m}.json`)).regions ?? []) regions.add(r.name);
      const rec = join(ROOT, 'games', d.name, 'recordings');
      const whole = ['playthrough.json', 'playthrough-chase.json', 'playthrough-firstperson.json'].filter(n => existsSync(join(rec, n))).length;
      return {
        id: d.name,
        name: project.name,
        maps: maps.length,
        species: project.species.length,
        regions: regions.size,
        tasks: (project.tasks ?? []).length,
        recordings: whole,
        ownTuning: project.reveal !== undefined,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  return gameCache;
}

/** Counts of the verification the paper names, read from the folders that hold it. */
export function evidence() {
  const goldenDir = join(ROOT, 'tests', 'golden');
  const golden = existsSync(join(goldenDir, 'digests.json')) ? Object.keys(JSON.parse(read('tests/golden/digests.json'))).length : 0;
  const tests = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.ts')).length;
  const gate = read('tools/check.mjs');
  const checks = (gate.match(/^\s*run\('/gm) ?? []).length + 2;
  const tools = readdirSync(join(ROOT, 'tools')).filter(f => f.endsWith('.mjs')).length;
  const templates = existsSync(join(ROOT, 'templates')) ? readdirSync(join(ROOT, 'templates'), { withFileTypes: true }).filter(d => d.isDirectory()).length : 0;
  const parity = read('tests/parity.test.ts');
  const states = Number((parity.match(/seen\.states >= (\d+)/) ?? [])[1] ?? 0);
  return { golden, tests, checks, tools, templates, parityStates: states };
}

// ---- The paper plates' common frame --------------------------------------------------------------------------------

export const PW = 1275;
export const PH = 1650;
export const MARGIN = 60;

/** A numeral with a thousands-style short form: 4210 is "4.2k". */
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const short = n => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/** The paper page: tone, a faint engineering grid, the header (plate chip, title, subtitle) and the footer rule. */
export function plateFrame(f, n, title, subtitle, foot = 'every count on this page is read from the repository when the page is drawn') {
  fill(f, 0, 0, PW, PH, P.paper);
  for (let x = MARGIN; x < PW; x += 30) vrule(f, x, 0, PH, P.hair, 1, 0, 0, x % 150 === MARGIN % 150 ? 0.7 : 0.35);
  for (let y = MARGIN % 30; y < PH; y += 30) hrule(f, 0, PW, y, P.hair, 1, 0, 0, y % 150 === MARGIN % 30 ? 0.7 : 0.35);
  fill(f, 0, 0, PW, 14, P.ink);
  chip(f, `PLATE ${n} OF 3`, MARGIN, 40, P.white, P.orange, 2);
  labelR(f, 'FRONTIER STUDIO  ARCHITECTURE', PW - MARGIN, 44, P.gray, 2);
  label(f, title, MARGIN, 80, P.ink, 5);
  label(f, subtitle, MARGIN, 128, P.ink2, 2);
  fill(f, MARGIN, 160, PW - 2 * MARGIN, 4, P.ink);
  fill(f, MARGIN, PH - 52, PW - 2 * MARGIN, 2, P.ink);
  label(f, foot, MARGIN, PH - 40, P.gray, 2);
  fill(f, 0, PH - 14, PW, 14, P.ink);
}

/** A column or panel heading: small caps text over a rule. */
export function heading(f, s, x, y, w, c = P.ink) {
  label(f, s, x, y, c, 2);
  fill(f, x, y + 22, w, 2, c);
}

// ---- Facts read from the docs and the code, with a guard against drift -----------------------------------------------

/** Throw, naming the file, unless the file holds the pattern: a drawn claim about code the code no longer makes is an error. */
export function must(path, pattern) {
  const body = read(path);
  if (!(typeof pattern === 'string' ? body.includes(pattern) : pattern.test(body))) throw new Error(`${path}: expected ${pattern} (a page of the architecture paper draws it)`);
  return true;
}

/** The three seams of docs/ARCHITECTURE.md: name, where (with the layers it names), promise, held by. */
export function seams() {
  const doc = read('docs/ARCHITECTURE.md');
  const part = (doc.split('## The three seams')[1] ?? '').split('\n## ')[0];
  const rows = part.split('\n').filter(l => l.startsWith('|')).slice(2);
  if (rows.length !== 3) throw new Error(`docs/ARCHITECTURE.md: expected three seams, found ${rows.length}`);
  return rows.map(r => {
    const [name, where, promise, held] = r.split('|').slice(1, 5).map(s => s.trim());
    const layers = [...where.matchAll(/src\/([a-z]+)\//g)].map(m => m[1]).filter((l, i, a) => a.indexOf(l) === i);
    return { name, where: where.replace(/`/g, ''), layers, promise: promise.replace(/`/g, ''), held: held.split(',').map(s => s.replace(/`/g, '').trim().replace(/^tests\//, '')) };
  });
}

/** The labels of the gate's checks, from the run('label: ...') lines of tools/check.mjs, plus the test run and the type check. */
export function gateChecks() {
  const gate = read('tools/check.mjs');
  const names = [...gate.matchAll(/^\s*run\('([^:']+):/gm)].map(m => m[1]);
  return [...names, 'tests', 'types'];
}

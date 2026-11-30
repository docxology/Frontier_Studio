// Plate 1 of the architecture paper (fig_ar_plate1.png): the system at a glance. The seventeen layers of src/ as a stack
// read from tools/boundaries.mjs (headless against browser-facing, the import arrows with the redundant ones removed), the
// three seams of docs/ARCHITECTURE.md placed on it, the games as folders that feed it, the path of a frame through it, and
// the tools, the gate and the evidence around it. Every count is read from the source tree when the page is drawn.

import { canvas, line } from './draw.mjs';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';
import { wrapText } from '../../src/render/text.ts';
import { REPLAY_DT } from '../../src/sim/replay.ts';
import { P, LAYERS, MARGIN, PW, PH, box, chip, evidence, fill, gameStats, gateChecks, head, heading, hrule, label, labelC, labelR, layerStats, must, para, plateFrame, route, seams, plural, short, tw, vrule } from './art-architecture-kit.mjs';

/** The edges of the import rule with every edge another path already implies removed (the same reduction as figures.mjs). */
function reduction() {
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
  for (const l of Object.keys(LAYERS)) for (const d of LAYERS[l]) if (!LAYERS[l].some(o => o !== d && closure(o).has(d))) edges.push([l, d]);
  return edges;
}

/** The rank of a layer: 0 for one that imports nothing, one more than its highest import otherwise. */
function ranks() {
  const rank = {};
  const rankOf = l => (rank[l] ??= LAYERS[l].length === 0 ? 0 : 1 + Math.max(...LAYERS[l].map(rankOf)));
  Object.keys(LAYERS).forEach(rankOf);
  return rank;
}

/** Order within a rank chosen so that games and the readers of the state sit where their arrows are short. */
const ORDER = [['core'], ['reveal', 'rules'], ['content', 'world'], ['sim'], ['runtime', 'render', 'input', 'audio'], ['web', 'engine', 'ui', 'settings', 'gl'], ['player', 'studio'], ['app']];

const GAP_X = 10;
/** The widest row of ORDER has five boxes; the stack keeps the width four boxes of 152 once had, so the boxes are narrower than they were. */
const BOX_W = 119;
const BOX_H = 92;
const ROW_STEP = 115;
const lines = (s, w, scale = 2) => wrapText(s, w, scale).length;

function layout(x0, w, yTop) {
  const rank = ranks();
  const rows = Math.max(...Object.values(rank)) + 1;
  const pos = {};
  const listed = ORDER.flat();
  for (const l of Object.keys(LAYERS)) if (!listed.includes(l)) throw new Error(`plate 1: layer ${l} has no place in ORDER`);
  // A row that an import skipping rows runs into sits flush right, where the route down the margin reaches it; the others are centred.
  const flushRight = new Set(reduction().filter(([a, b]) => rank[a] - rank[b] > 1).map(([, b]) => rank[b]));
  ORDER.forEach((names, r) => {
    const rw = names.length * BOX_W + (names.length - 1) * GAP_X;
    const left = flushRight.has(r) ? x0 + w - rw : x0 + (w - rw) / 2;
    names.forEach((n, i) => {
      if (rank[n] !== r) throw new Error(`plate 1: ${n} is rank ${rank[n]}, not ${r}`);
      pos[n] = { x: Math.round(left + i * (BOX_W + GAP_X)), y: yTop + (rows - 1 - r) * ROW_STEP, rank: r };
    });
  });
  return pos;
}

function drawEdges(f, pos) {
  const edges = reduction();
  const outs = {};
  const ins = {};
  for (const [a, b] of edges) {
    if (pos[a].rank - pos[b].rank > 1) continue;
    (outs[a] ??= []).push(b);
    (ins[b] ??= []).push(a);
  }
  const cx = n => pos[n].x + BOX_W / 2;
  const spread = (n, list, other) => {
    const sorted = [...list].sort((p, q) => cx(p) - cx(q));
    return pos[n].x + (BOX_W * (sorted.indexOf(other) + 1)) / (sorted.length + 1);
  };
  for (const [a, b] of edges) {
    if (pos[a].rank - pos[b].rank > 1) continue;
    const sx = spread(a, outs[a], b);
    const ex = spread(b, ins[b], a);
    const sy = pos[a].y + BOX_H;
    const ey = pos[b].y - 1;
    line(f, sx, sy, ex, ey - 6, P.blue, 2);
    const ang = Math.atan2(ey - sy, ex - sx);
    head(f, ex, ey, Math.cos(ang), Math.sin(ang), P.blue, 11);
  }
}

function pathBand(f, y0) {
  heading(f, 'THE PATH OF ONE FRAME AND ONE STEP', MARGIN, y0, PW - 2 * MARGIN);
  must('src/sim/state.ts', /export interface Intent/);
  must('src/sim/step.ts', /export function step\(/);
  must('src/sim/state.ts', /export interface GameState/);
  must('src/render/frame.ts', /export type View =/);
  must('src/render/frame.ts', /export const createFrame/);
  must('src/input/interface.ts', '');
  must('src/ui/menu.ts', '');
  must('src/player/main.ts', /createViewSet\(/);
  const nodes = [
    ['input', 'devices', 120, 'input', 'ink'],
    ['intent', 'per step', 124, 'sim', 'ink'],
    ['step', 'writes', 124, 'sim', 'writer'],
    ['GameState', 'plain data', 140, 'sim', 'state'],
    ['view', '', 170, 'render', 'views'],
    ['frame', 'pixels', 110, 'render', 'ink'],
    ['overlays', 'menus', 120, 'ui', 'ink'],
    ['screen', 'canvas', 120, 'player', 'ink'],
  ];
  const total = nodes.reduce((n, a) => n + a[2], 0);
  const gap = (PW - 2 * MARGIN - total) / (nodes.length - 1);
  const stats = layerStats().layers;
  let x = MARGIN;
  const y = y0 + 40;
  const h = 76;
  let prevRight = null;
  nodes.forEach(([name, verb, w, layer, kind]) => {
    const l = stats[layer];
    const edge = l.headless ? P.blue : P.orange;
    const tint = kind === 'writer' ? P.orange : kind === 'state' ? P.blueTint : P.paper;
    const border = kind === 'writer' ? P.orange : kind === 'state' ? P.blue : P.ink;
    const rx = Math.round(x);
    if (kind === 'views') {
      ['top-down', 'chase', 'first person'].forEach((v, i) => {
        const vy = y + i * 26;
        box(f, rx, vy, w, 22, P.paper, P.ink, 2);
        label(f, v, rx + 8, vy + 3, P.ink, 2);
      });
    } else {
      box(f, rx, y, w, h, tint, border, 2);
      label(f, name, rx + 8, y + 12, kind === 'writer' ? P.white : P.ink, 2);
      if (verb) label(f, verb, rx + 8, y + 44, kind === 'writer' ? P.white : P.gray, 2);
    }
    chip(f, layer, rx, y + h + 8, P.white, edge, 2, 4);
    if (prevRight !== null) {
      hrule(f, prevRight + 2, rx - 8, y + 36, P.ink, 2);
      head(f, rx - 1, y + 37, 1, 0, P.ink, 9);
    }
    prevRight = rx + w;
    x += w + gap;
  });
  return y + h + 8 + 24;
}

function panels(f, y0, h) {
  const ev = evidence();
  const stats = layerStats();
  const gap = 20;
  const wA = 340;
  const wB = 450;
  const wC = PW - 2 * MARGIN - wA - wB - 2 * gap;
  const xA = MARGIN;
  const xB = xA + wA + gap;
  const xC = xB + wB + gap;
  // The tools: every script in tools/, by name.
  heading(f, `THE TOOLS: ${ev.tools} SCRIPTS`, xA, y0, wA);
  const names = readdirSync(join(ROOT, 'tools')).filter(n => n.endsWith('.mjs')).map(n => n.slice(0, -4)).sort();
  let tx = xA;
  let ty = y0 + 34;
  for (const n of names) {
    const w = tw(n, 2);
    if (tx + w > xA + wA) {
      tx = xA;
      ty += 22;
    }
    label(f, n, tx, ty, n === 'boundaries' || n === 'check' ? P.orange : P.ink2, 2);
    tx += w + 14;
  }
  // The evidence beside the code.
  heading(f, 'THE EVIDENCE BESIDE THE CODE', xB, y0, wB);
  const games = gameStats();
  const tiles = [
    [ev.tests, 'test files'],
    [ev.golden, 'golden digests'],
    [`${ev.parityStates}+`, 'parity states'],
    [games.reduce((n, g) => n + g.recordings, 0), 'recordings'],
    [games.length, 'games'],
    [ev.checks, 'gate checks'],
  ];
  const tw3 = (wB - 2 * 12) / 3;
  const th = (h - 50 - 12) / 2;
  tiles.forEach(([n, cap], i) => {
    const cx = xB + (i % 3) * (tw3 + 12);
    const cy = y0 + 38 + Math.floor(i / 3) * (th + 12);
    box(f, cx, cy, tw3, th, P.paperDeep, P.ink, 2);
    label(f, String(n), cx + 10, cy + 10, P.ink, 4);
    para(f, cap, cx + 10, cy + 50, tw3 - 14, P.ink2, 2, 20);
  });
  // How to read the page.
  heading(f, 'HOW TO READ IT', xC, y0, wC);
  let ly = y0 + 38;
  const key = (draw, text) => {
    draw(xC, ly);
    para(f, text, xC + 44, ly + 2, wC - 44, P.ink, 2, 20);
    ly += 20 * Math.max(1, lines(text, wC - 44)) + 12;
  };
  key((x, y) => box(f, x, y, 32, 20, P.blueTint, P.blue, 2), `headless: runs in Node (${stats.headless} layers)`);
  key((x, y) => box(f, x, y, 32, 20, P.orangeTint, P.orange, 2), `may touch the page (${stats.list.length - stats.headless} layers)`);
  key((x, y) => {
    hrule(f, x, x + 30, y + 10, P.blue, 2);
    head(f, x + 32, y + 11, 1, 0, P.blue, 9);
  }, 'may import from; implied arrows left out');
  key((x, y) => fill(f, x, y + 6, 30, 6, P.blue), 'bar: lines of code, against the largest layer');
  return y0 + h;
}

export function drawPlate1() {
  const f = canvas(PW, PH, P.paper);
  const stats = layerStats();
  const games = gameStats();
  const ev = evidence();
  plateFrame(f, 1, 'THE SYSTEM AT A GLANCE', `${stats.list.length} layers, ${stats.files} files, ${short(stats.lines)} lines under src/; ${stats.allowed} permitted imports, three seams, one writer`);

  const colL = [MARGIN, 190];
  const widest = Math.max(...ORDER.map(r => r.length));
  const colStack = [MARGIN + 190 + 26, widest * BOX_W + (widest - 1) * GAP_X];
  const colSeams = [colStack[0] + colStack[1] + 30, 0];
  colSeams[1] = PW - MARGIN - colSeams[0];
  const top = 224;
  heading(f, 'THE GATE', colL[0], 186, colL[1]);
  heading(f, 'THE LAYERS OF src/', colStack[0], 186, colStack[1]);
  heading(f, 'THE THREE SEAMS', colSeams[0], 186, colSeams[1]);

  // ---- The layer stack ----
  const pos = layout(colStack[0], colStack[1], top);
  const maxLines = Math.max(...stats.list.map(l => l.lines));
  const stackBottom = top + 7 * ROW_STEP + BOX_H;
  drawEdges(f, pos);
  for (const l of stats.list) {
    const { x, y } = pos[l.name];
    const tint = l.headless ? P.blueTint : P.orangeTint;
    const edge = l.headless ? P.blue : P.orange;
    box(f, x, y, BOX_W, BOX_H, tint, edge, 2);
    const s = tw(l.name, 3) <= BOX_W - 16 ? 3 : 2;
    label(f, l.name, x + 9, y + 8, P.ink, s);
    const small = t => (tw(t, 2) <= BOX_W - 14 ? 2 : 1); // a box narrower than the longest count drops to the small size
    label(f, plural(l.files, 'file'), x + 9, y + 38, P.ink2, small(plural(l.files, 'file')));
    label(f, `${short(l.lines)} lines`, x + 9, y + 58, P.ink2, small(`${short(l.lines)} lines`));
    fill(f, x + 9, y + 80, Math.max(3, Math.round(((BOX_W - 18) * l.lines) / maxLines)), 5, edge);
  }
  // The imports that skip a row leave the bottom of their layer, run along the gap above the row below, and down the right margin
  // into a layer at the right end of its row; any other long import would need a route of its own, so it is an error.
  const right = colStack[0] + colStack[1];
  const long = reduction().filter(([a, b]) => pos[a].rank - pos[b].rank > 1);
  long.forEach(([from, to], k) => {
    const p = pos[from];
    const target = pos[to];
    if (target.x + BOX_W < right - 2) throw new Error(`plate 1: ${from} imports ${to} across rows, and ${to} is not at the right end of its row`);
    const gy = p.y + BOX_H + 6 + k * 8;
    const sx = p.x + BOX_W - 16 - k * 14;
    const xr = right + 6 + k * 10;
    const y1 = target.y + BOX_H / 2 + (k ? 10 : -10);
    vrule(f, sx - 1, p.y + BOX_H, gy + 1, P.blue, 2);
    hrule(f, sx - 1, xr + 1, gy - 1, P.blue, 2);
    vrule(f, xr - 1, gy - 1, y1 + 1, P.blue, 2);
    hrule(f, target.x + BOX_W + 7, xr, y1 - 1, P.blue, 2);
    head(f, target.x + BOX_W + 1, y1, -1, 0, P.blue, 9);
  });
  // The enforced boundary: a dashed frame round the stack, named for the file that holds the rule.
  const ex0 = colStack[0] - 8;
  const ex1 = right + 24;
  const ey0 = top - 8;
  const ey1 = stackBottom + 8;
  hrule(f, ex0, ex1, ey0, P.ink, 2, 10, 6);
  hrule(f, ex0, ex1, ey1, P.ink, 2, 10, 6);
  vrule(f, ex0, ey0, ey1, P.ink, 2, 10, 6);
  vrule(f, ex1 - 2, ey0, ey1, P.ink, 2, 10, 6);

  // The one writer, once, on the stack: step lives in sim, and the views above it only read.
  const sim = pos.sim;
  chip(f, 'the one writer', sim.x - 14 - 178, sim.y + 30, P.white, P.orange, 2);
  hrule(f, sim.x - 14, sim.x, sim.y + 41, P.orange, 3);

  // In the voids beside the narrow rows: the reveal in one box, the step in another.
  {
    const bx = pos.rules.x + BOX_W + 16;
    const bw = right - 4 - bx;
    const by = pos.world.y;
    const bh = pos.rules.y + BOX_H - by;
    box(f, bx, by, bw, bh, P.paperDeep, P.ink, 2);
    label(f, 'reveal(e)', bx + 8, by + 8, P.orange, 2);
    ['texels', 'mist', 'saturation', 'hue span', 'metallic'].forEach((n, i) => label(f, n, bx + 8, by + 38 + i * 24, P.ink, 2));
    label(f, 'see plate 2', bx + 8, by + bh - 26, P.gray, 2);
    const lx = colStack[0] + 8;
    const ly = pos.content.y + BOX_H / 2 + 30;
    const lw = pos.content.x - 16 - lx;
    const lh = pos.rules.y + BOX_H - ly;
    box(f, lx, ly, lw, lh, P.paperDeep, P.ink, 2);
    label(f, 'step()', lx + 8, ly + 8, P.orange, 2);
    ['fixed step', `of 1/${Math.round(1 / REPLAY_DT)} s`, 'replays to', 'one digest'].forEach((t, i) => label(f, t, lx + 8, ly + 38 + i * 22, P.ink, 2));
  }

  // ---- The seams, drawn on the stack and told on the right ----
  const S = seams();
  const discAt = (cx, cy, n) => {
    for (let dy = -13; dy <= 13; dy++) for (let dx = -13; dx <= 13; dx++) if (dx * dx + dy * dy <= 169) fill(f, cx + dx, cy + dy, 1, 1, dx * dx + dy * dy > 121 ? P.paper : P.orange);
    labelC(f, String(n), cx, cy - 7, P.white, 2);
  };
  S.forEach((s, i) => s.layers.forEach(l => discAt(pos[l].x + BOX_W - 8, pos[l].y + 8, i + 1)));
  let sy = top;
  const inner = colSeams[1] - 24;
  S.forEach((s, i) => {
    const nameLines = lines(s.name.toUpperCase(), colSeams[1] - 60);
    const promiseLines = lines(s.promise, inner);
    const h = 10 + Math.max(36, nameLines * 20) + 6 + promiseLines * 20 + 12 + 22 + s.held.length * 20 + 12;
    box(f, colSeams[0], sy, colSeams[1], h, P.paperDeep, P.ink, 2);
    discAt(colSeams[0] + 26, sy + 28, i + 1);
    let y = para(f, s.name.toUpperCase(), colSeams[0] + 50, sy + 10, colSeams[1] - 60, P.ink, 2, 20);
    y = Math.max(y, sy + 50) + 4;
    y = para(f, s.promise, colSeams[0] + 12, y, inner, P.ink2, 2, 20);
    y += 10;
    label(f, 'held by', colSeams[0] + 12, y, P.orange, 2);
    y += 22;
    for (const t of s.held) {
      label(f, t.replace(/\.ts$/, ''), colSeams[0] + 12, y, P.ink, 2);
      y += 20;
    }
    sy += h + 12;
  });
  // In the two empty corners of the stack: how much of the source runs in Node, and which layers may touch a page.
  const hl = stats.list.filter(l => l.headless).reduce((n, l) => n + l.lines, 0);
  const share = hl / stats.lines;
  const cx0 = colStack[0] + 8;
  const cw = pos.app.x - 16 - cx0;
  label(f, 'RUNS IN NODE', cx0, top + 4, P.ink, 2);
  fill(f, cx0, top + 30, cw, 26, P.orange);
  fill(f, cx0, top + 30, Math.round(cw * share), 26, P.blue);
  label(f, `${Math.round(share * 100)}% of lines`, cx0 + 8, top + 35, P.white, 2);
  para(f, `are in ${stats.headless} headless layers`, cx0, top + 64, cw, P.ink2, 2, 20);
  const rx0 = pos.app.x + BOX_W + 16;
  const rw = colStack[0] + colStack[1] - rx0;
  label(f, 'USES THE PAGE', rx0, top + 4, P.ink, 2);
  para(f, stats.list.filter(l => !l.headless).map(l => l.name).join(', '), rx0, top + 34, rw, P.orange, 2, 20);

  // ---- The gate: the checks, one line each, and the rule it holds ----
  const checks = gateChecks();
  box(f, colL[0], top, colL[1], 30, P.ink, P.ink, 2);
  label(f, 'tools/check.mjs', colL[0] + 8, top + 7, P.white, 2);
  let cy = top + 38;
  checks.forEach(c => {
    const hot = c === 'layers';
    if (hot) fill(f, colL[0], cy - 2, colL[1], 20, P.ink);
    label(f, c, colL[0] + 8, cy, hot ? P.white : P.ink2, 2);
    cy += 20;
  });
  label(f, `${checks.length} checks`, colL[0], cy + 4, P.orange, 2);
  must('tools/boundaries.mjs', /export const LAYERS/);
  // The layers check holds tools/boundaries.mjs, the table the dashed frame stands for.
  const layersY = top + 38 + checks.indexOf('layers') * 20 + 8;
  hrule(f, colL[0] + colL[1], ex0 - 12, layersY, P.ink, 2, 8, 5);
  head(f, ex0, layersY + 1, 1, 0, P.ink, 9);
  chip(f, `${stats.allowed} imports allowed`, ex0 + 8, ey1 - 12, P.white, P.ink, 2, 4);

  // ---- The games: plain data in folders, feeding validate and boot ----
  const gTop = 746;
  heading(f, 'GAMES AS FOLDERS', colL[0], gTop - 28, colL[1]);
  const cardH = 118;
  const busX = colStack[0] - 13;
  const mids = [];
  games.forEach((g, i) => {
    const gy = gTop + i * (cardH + 10);
    box(f, colL[0], gy + 12, colL[1], cardH - 12, P.paperDeep, P.ink, 2);
    fill(f, colL[0], gy, 78, 14, P.ink);
    label(f, `games/${g.id}`, colL[0] + 10, gy + 20, P.ink, 2);
    label(f, `${g.maps} maps`, colL[0] + 10, gy + 46, P.ink2, 2);
    label(f, `${g.species} species`, colL[0] + 10, gy + 66, P.ink2, 2);
    label(f, `${g.recordings} recordings`, colL[0] + 10, gy + 86, P.ink2, 2);
    mids.push(gy + 12 + (cardH - 12) / 2);
  });
  const runtimeMid = pos.runtime.y + BOX_H / 2;
  const contentMid = pos.content.y + BOX_H / 2;
  vrule(f, busX - 1, runtimeMid, mids[mids.length - 1] + 2, P.orange, 3);
  mids.forEach(m => hrule(f, colL[0] + colL[1], busX + 1, m - 1, P.orange, 3));
  route(f, [[busX, runtimeMid], [pos.runtime.x - 3, runtimeMid]], P.orange, 3);
  route(f, [[busX, contentMid], [pos.content.x - 3, contentMid]], P.orange, 3);
  label(f, 'validate', busX + 8, contentMid - 26, P.orange, 2);
  labelR(f, 'boot', busX - 8, runtimeMid - 26, P.orange, 2);
  para(f, 'plain data in, a game state out', colL[0], runtimeMid + 30, colL[1] - 4, P.ink2, 2, 20);

  // ---- The path and the panels ----
  const pathBottom = pathBand(f, stackBottom + 34);
  panels(f, pathBottom + 22, PH - 52 - 16 - (pathBottom + 22));
  return f;
}

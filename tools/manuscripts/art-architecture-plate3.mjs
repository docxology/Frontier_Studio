// Plate 3 of the architecture paper (fig_ar_plate3.png): one state, three views, every game. For each game shipped in games/,
// one row: the real top-down, chase and first-person views drawn from the same state, the exploration field a radial fall-off
// from the player so every stage shows in every view. Over each column a pair of insets, plan and elevation, put the camera
// where it stands against the player (the numbers are the constants of src/render); under the grid, the parity guarantee
// as docs/TRIPLE_VIEW.md states it and the frame sizes as shipped.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canvas, line, disc } from './draw.mjs';
import { countWord } from './figure-files.mjs';
import { ROOT } from '../lib.mjs';
import { REVEAL_STAGES, DEFAULT_TUNING, applyReveal, reveal } from '../../src/reveal/reveal.ts';
import { CHASE } from '../../src/render/chase.ts';
import { PLANE } from '../../src/render/firstperson.ts';
import { TILE_PX } from '../../src/render/topdown.ts';
import { HEIGHTS } from '../../src/world/heights.ts';
import { VIEW_ORDER } from '../../src/sim/state.ts';
import { P, PW, PH, box, chip, fill, gameStats, head, heading, hrule, label, labelC, labelR, must, outline, para, plateFrame, prepare, render, stretch, tw, vrule, VIEW_NAMES, VIEW_FUNCTIONS, plural, shippedSizes } from './art-architecture-kit.mjs';

const read = path => readFileSync(join(ROOT, path), 'utf8');

/** Where each game's player stands for the plate, and which way they face: chosen for what the views show from there. */
const SPOTS = {
  starter: { x: 22.5, y: 18.5, angle: 0 },
  saltwrack: { x: 8.5, y: 10.5, angle: 0 },
  tickwood: { x: 26.5, y: 24.5, angle: 0 },
  cairnpost: { x: 8.5, y: 11.5, angle: 0 },
};

/** Exploration falls off with the distance from the player, in tiles: all five stages lie within the radius. */
const RADIAL = { top: 1.04, slope: 0.1 };
const radial = (x, y, s) => RADIAL.top - RADIAL.slope * Math.hypot(x + 0.5 - s.player.x, y + 0.5 - s.player.y);

const FRAME = [360, 164];
/** The most the rows of games may take, in pixels: four rows at the size above and what the page has to spare. Past four games the frames get shorter, so the plate keeps its size. */
const ROWS_BUDGET = 4 * (28 + FRAME[1] + 10) + 22;
const GAP = 22;
const GRID_W = 3 * FRAME[0] + 2 * GAP;
const GX = Math.round((PW - GRID_W) / 2);

const BLUE = P.blue;
const ORANGE = P.orange;

// ---- The insets -----------------------------------------------------------------------------------------------------

const INSET = [176, 176];
const STRIP = 44;

/** A translucent wedge from the origin between two directions (radians, y down), out to `len`, clipped to the box and above `floorY`. */
function wedge(f, ox, oy, a0, a1, len, color, alpha, box4, floorY = Infinity) {
  const p0 = [ox + len * Math.cos(a0), oy + len * Math.sin(a0)];
  const p1 = [ox + len * Math.cos(a1), oy + len * Math.sin(a1)];
  const den = (p0[1] - p1[1]) * (ox - p1[0]) + (p1[0] - p0[0]) * (oy - p1[1]);
  const [bx0, by0, bx1, by1] = box4;
  for (let y = Math.max(by0, Math.floor(Math.min(oy, p0[1], p1[1]))); y <= Math.min(by1, floorY, Math.ceil(Math.max(oy, p0[1], p1[1]))); y++) {
    for (let x = Math.max(bx0, Math.floor(Math.min(ox, p0[0], p1[0]))); x <= Math.min(bx1, Math.ceil(Math.max(ox, p0[0], p1[0]))); x++) {
      const u = ((p0[1] - p1[1]) * (x + 0.5 - p1[0]) + (p1[0] - p0[0]) * (y + 0.5 - p1[1])) / den;
      const v = ((p1[1] - oy) * (x + 0.5 - p1[0]) + (ox - p1[0]) * (y + 0.5 - p1[1])) / den;
      if (u >= 0 && v >= 0 && u + v <= 1) fill(f, x, y, 1, 1, color, alpha);
    }
  }
}

/** The edges of a wedge as lines, clipped by stopping at the box edge or the floor (sampled along the ray). */
function ray(f, ox, oy, a, len, color, w, box4, floorY = Infinity, dash = 0) {
  const [bx0, by0, bx1, by1] = box4;
  let last = [ox, oy];
  for (let s = 1; s <= len; s++) {
    const x = ox + s * Math.cos(a);
    const y = oy + s * Math.sin(a);
    if (x > bx1 || x < bx0 || y < by0 || y > Math.min(by1, floorY)) break;
    last = [x, y];
  }
  line(f, ox, oy, last[0], last[1], color, w, dash);
}

function camIcon(f, x, y, c) {
  fill(f, Math.round(x) - 7, Math.round(y) - 5, 14, 10, c);
  fill(f, Math.round(x) + 5, Math.round(y) - 7, 5, 14, c);
}

/** One inset: a frame, the drawing area above a caption strip with two lines of values, and its name underneath. */
function insetBox(f, x, y, title, lines) {
  fill(f, x, y, INSET[0], INSET[1], P.paper);
  outline(f, x, y, INSET[0], INSET[1], P.ink, 1);
  hrule(f, x, x + INSET[0], y + INSET[1] - STRIP, P.ink, 1);
  lines.forEach((t, i) => label(f, t, x + 6, y + INSET[1] - STRIP + 4 + i * 20, P.ink, 2));
  label(f, title, x, y + INSET[1] + 4, P.ink2, 2);
}

/** Plan and elevation insets for one view: where the camera stands against the player, in the constants of src/render. */
function insets(f, view, x, y) {
  const [w, h] = INSET;
  const half = Math.atan(PLANE);
  const px = Math.round(x);
  const ex = px + w + 8;
  const draw = h - STRIP;
  const topdown = view === 'topdown';
  const chase = view === 'chase';
  const back = chase ? CHASE.back : 0;
  const color = topdown ? BLUE : chase ? BLUE : ORANGE;
  const planLines = topdown ? [`${(FRAME[0] / TILE_PX).toFixed(1)} x ${(FRAME[1] / TILE_PX).toFixed(1)}`, 'tiles in view'] : [chase ? `boom ${CHASE.back}` : 'at the eye', `plane ${PLANE}`];
  const tilt = chase ? Math.atan(CHASE.pitch) : 0;
  const elevLines = topdown ? ['straight down', 'parallel rays'] : chase ? [`up ${CHASE.height} tiles`, `pitch ${CHASE.pitch}`] : [`eye ${HEIGHTS.eye} up`, 'level horizon'];
  insetBox(f, px, y, 'plan', planLines);
  insetBox(f, ex, y, 'elevation', elevLines);

  // ---- plan ----
  const ps = topdown ? 5.5 : 16;
  for (let gx = 0; gx < w; gx += Math.max(8, Math.round(ps))) vrule(f, px + gx, y + 1, y + draw, P.hair, 1);
  for (let gy = 0; gy < draw; gy += Math.max(8, Math.round(ps))) hrule(f, px + 1, px + w - 1, y + gy, P.hair, 1);
  const pbox = [px + 1, y + 1, px + w - 1, y + draw - 1];
  const cy = y + draw / 2;
  if (topdown) {
    const fw = (FRAME[0] / TILE_PX) * ps;
    const fh = (FRAME[1] / TILE_PX) * ps;
    fill(f, px + w / 2 - fw / 2, cy - fh / 2, fw, fh, BLUE, 0.14);
    outline(f, Math.round(px + w / 2 - fw / 2), Math.round(cy - fh / 2), Math.round(fw), Math.round(fh), BLUE, 2);
    disc(f, px + w / 2, cy, 4.5, P.ink);
    line(f, px + w / 2, cy, px + w / 2 + 14, cy, P.ink, 2);
    head(f, px + w / 2 + 18, cy, 1, 0, P.ink, 7);
  } else {
    const pcx = px + (chase ? 70 : 28);
    const camx = pcx - back * ps;
    wedge(f, camx, cy, -half, half, 150, color, 0.13, pbox);
    ray(f, camx, cy, -half, 150, color, 2, pbox);
    ray(f, camx, cy, half, 150, color, 2, pbox);
    if (chase) line(f, camx, cy, pcx, cy, P.ink, 2, 4);
    camIcon(f, camx, cy, color);
    disc(f, pcx, cy, 5, P.ink);
    line(f, pcx, cy, pcx + 14, cy, P.ink, 2);
    head(f, pcx + 20, cy, 1, 0, P.ink, 7);
  }

  // ---- elevation ----
  const es = 30;
  const ground = y + draw - 8;
  const ebox = [ex + 1, y + 1, ex + w - 1, ground];
  hrule(f, ex + 1, ex + w - 1, ground, P.ink, 2);
  fill(f, ex + 1, ground + 2, w - 2, 6, P.hair);
  const fx = ex + (chase ? 112 : 40);
  const figW = Math.round(es * 0.4);
  if (topdown) {
    for (let k = 0; k < 7; k++) {
      const rx = ex + 18 + k * 22;
      vrule(f, rx, y + 34, ground - 7, BLUE, 2, 8, 5);
      head(f, rx + 1, ground - 1, 0, 1, BLUE, 8);
    }
    camIcon(f, ex + w / 2, y + 18, BLUE);
    hrule(f, ex + 14, ex + w - 14, y + 30, BLUE, 2);
  }
  fill(f, fx - figW / 2, ground - es, figW, es, P.paperDeep);
  outline(f, fx - figW / 2, ground - es, figW, es, P.ink, 2);
  if (!topdown) {
    const camx = fx - back * es;
    const camy = ground - (chase ? CHASE.height : HEIGHTS.eye) * es;
    const vhalf = Math.atan(0.5);
    wedge(f, camx, camy, tilt - vhalf, tilt + vhalf, 190, color, 0.13, ebox, ground);
    ray(f, camx, camy, tilt - vhalf, 190, color, 2, ebox, ground);
    ray(f, camx, camy, tilt + vhalf, 190, color, 2, ebox, ground);
    ray(f, camx, camy, tilt, 190, color, 1, ebox, ground, 5);
    if (chase) {
      vrule(f, Math.round(camx), Math.round(camy), ground, P.ink, 1, 3, 3);
      hrule(f, Math.round(camx), Math.round(fx - figW / 2), ground + 4, P.ink, 1);
    }
    camIcon(f, camx, camy, color);
  }
}

// ---- The parity guarantee and the frame sizes, read from the docs and the code ----------------------------------------

function parityItems() {
  const doc = read('docs/TRIPLE_VIEW.md');
  const part = doc.split('## Sight and parity')[1] ?? '';
  const items = [...part.matchAll(/^(\d)\. (.+)$/gm)].map(m => m[2]);
  if (items.length !== 6) throw new Error(`docs/TRIPLE_VIEW.md: expected six parity properties, found ${items.length}`);
  return items.map(s => {
    const first = s.split(/[;:(]/)[0].trim().replace(/\s+$/, '');
    return first[0].toUpperCase() + first.slice(1);
  });
}

function parityNumbers() {
  const parity = read('tests/parity.test.ts');
  const per = Number((parity.match(/const STATES_PER_WORLD = (\d+);/) ?? [])[1]);
  const seeds = ((parity.match(/\.\.\.\[([\d, ]+)\]\.map\(seed/) ?? [])[1] ?? '').split(',').length;
  const floor = Number((parity.match(/seen\.states >= (\d+)/) ?? [])[1]);
  return { per, worlds: seeds + 1, floor };
}

// ---- The page ---------------------------------------------------------------------------------------------------------------

export function drawPlate3() {
  const f = canvas(PW, PH, P.paper);
  const def = JSON.parse(read('studio.json')).defaultGame;
  const games = [...gameStats()].sort((a, b) => (b.id === def) - (a.id === def));
  const sizes = shippedSizes();
  must('src/render/chase.ts', /back: [\d.]+/);
  must('src/render/firstperson.ts', /eyeHeight \* h\) \/ wallDist/);
  plateFrame(f, 3, `ONE STATE, THREE VIEWS, ${countWord(games.length).toUpperCase()} GAMES`, `${games.length} games, one state each, drawn by the three real views`, 'frames drawn by drawTopDown, drawChase and drawFirstPerson; insets use CHASE, PLANE and HEIGHTS');

  // ---- column headers with insets ----
  const frameSize = [FRAME[0], Math.min(FRAME[1], Math.floor(ROWS_BUDGET / games.length) - 38)];
  const colX = c => GX + c * (FRAME[0] + GAP);
  VIEW_ORDER.forEach((view, c) => {
    const x = colX(c);
    chip(f, `${c + 1}`, x, 182, P.white, ORANGE, 2, 5);
    label(f, VIEW_NAMES[view].toUpperCase(), x + 34, 182, P.ink, 3);
    label(f, VIEW_FUNCTIONS[view], x, 206, P.ink2, 2);
    label(f, `shipped ${sizes[view][0]}x${sizes[view][1]}, here ${frameSize[0]}x${frameSize[1]}`, x, 228, P.gray, 2);
    insets(f, view, x, 252);
  });

  // ---- one row for each game ----
  const rowTop = 252 + INSET[1] + 30 + 6;
  const rowH = 28 + frameSize[1] + 10;
  games.forEach((g, r) => {
    const y = rowTop + r * rowH;
    const state = prepare(g.id, { player: SPOTS[g.id], e: radial });
    label(f, g.name.toUpperCase(), GX, y, P.ink, 2);
    label(f, `${plural(g.maps, 'map')}, ${plural(g.species, 'species').replace('speciess', 'species')}, ${plural(g.regions, 'region')}${g.ownTuning ? ', its own reveal tuning' : ''}`, GX + tw(g.name.toUpperCase(), 2) + 18, y, P.gray, 2);
    labelR(f, `${state.world.current} at ${state.player.x}, ${state.player.y}`, GX + GRID_W, y, P.ink2, 2);
    VIEW_ORDER.forEach((view, c) => {
      const frame = render(state, view, frameSize);
      const x = colX(c);
      stretch(f, frame, x, y + 24, frameSize[0], frameSize[1]);
      outline(f, x - 2, y + 22, frameSize[0] + 4, frameSize[1] + 4, P.ink, 2);
      if (c > 0) {
        const gx = x - GAP / 2 - 6;
        fill(f, gx, y + 24 + frameSize[1] / 2 - 5, 12, 3, P.ink);
        fill(f, gx, y + 24 + frameSize[1] / 2 + 2, 12, 3, P.ink);
      }
    });
  });

  // ---- below the grid ----
  const by = rowTop + games.length * rowH + 4;
  if (by + 300 > PH - 52) throw new Error(`plate 3: ${games.length} games need ${by + 300 - (PH - 52)} more pixels than the page has above its footer`);
  const pn = parityNumbers();
  const lw = 690;
  heading(f, 'THE PARITY GUARANTEE', GX, by, lw);
  label(f, `tests/parity.test.ts: ${pn.worlds} worlds, ${pn.floor}+ random states`, GX, by + 30, P.ink2, 2);
  const items = parityItems();
  const colW = (lw - 20) / 2;
  items.forEach((t, i) => {
    const x = GX + (i % 2) * (colW + 20);
    const y = by + 66 + Math.floor(i / 2) * 68;
    fill(f, x, y - 2, 26, 26, ORANGE);
    labelC(f, String(i + 1), x + 13, y + 3, P.white, 2);
    para(f, t, x + 36, y, colW - 40, P.ink, 2, 20);
  });

  const rx = GX + lw + 50;
  const rw = GX + GRID_W - rx;
  heading(f, 'FRAME SIZES, AS SHIPPED', rx, by, rw);
  let ty = by + 30;
  VIEW_ORDER.forEach(v => {
    label(f, VIEW_NAMES[v], rx, ty, P.ink, 2);
    labelR(f, `${sizes[v][0]} x ${sizes[v][1]}`, rx + rw, ty, P.ink2, 2);
    ty += 20;
  });
  ty += 8;
  // The field: which stage lies how far from the player, from the tuning that is in force in the default tuning.
  heading(f, 'STAGE BY DISTANCE', rx, ty, rw);
  ty += 28;
  const starts = REVEAL_STAGES.map((s, i) => (i === 0 ? 0 : DEFAULT_TUNING.stages[s.name]));
  const dist = e => (RADIAL.top - e) / RADIAL.slope;
  REVEAL_STAGES.slice().reverse().forEach((s, i) => {
    const k = REVEAL_STAGES.length - 1 - i;
    const near = k === REVEAL_STAGES.length - 1 ? 0 : dist(starts[k + 1]);
    const far = k === 0 ? null : dist(starts[k]);
    const range = far === null ? `beyond ${near.toFixed(1)}` : `${near.toFixed(1)} to ${far.toFixed(1)}`;
    const mid = k === REVEAL_STAGES.length - 1 ? 1 : (starts[k] + starts[k + 1]) / 2;
    fill(f, rx, ty + 1, 14, 14, applyReveal([0.36, 0.66, 0.3], reveal(mid), 120, mid > starts[4] ? 0.6 : 0, 0));
    label(f, s.name, rx + 24, ty, P.ink, 2);
    labelR(f, range, rx + rw, ty, P.ink2, 2);
    ty += 20;
  });
  label(f, `d in tiles; e = ${RADIAL.top} - ${RADIAL.slope} d`, rx, ty + 4, P.gray, 2);
  const own = games.filter(g => g.ownTuning).map(g => g.name.toLowerCase());
  label(f, own.length ? 'default tuning;' : 'default tuning', rx, ty + 24, P.gray, 2);
  if (own.length) label(f, `${own.join(' and ')} ${own.length > 1 ? 'have' : 'has'} ${own.length > 1 ? 'their' : 'its'} own`, rx, ty + 44, P.gray, 2);
  return f;
}

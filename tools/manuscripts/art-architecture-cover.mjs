// The architecture paper's cover (fig_ar_cover.png): a blueprint-dark page whose upper band is a real top-down frame of one
// game swept from Unseen to Metallic, a calm paper panel for the title, and below it the image of the paper itself: one
// game state, drawn by the three real views, joined to the state by the cameras' own geometry, with the five reveal curves
// drawn from reveal() on the same exploration axis as the sweep above them.

import { PAGE } from './figure-files.mjs';
import { canvas, line, disc, ring } from './draw.mjs';
import { DEFAULT_TUNING, REVEAL_STAGES, reveal } from '../../src/reveal/reveal.ts';
import { cameraAxis } from '../../src/render/camera.ts';
import { chaseCamera } from '../../src/render/chase.ts';
import { PLANE } from '../../src/render/firstperson.ts';
import { TILE_PX } from '../../src/render/topdown.ts';
import { P, box, chip, fill, fade, hrule, vrule, label, labelC, labelR, mix, outline, prepare, render, route, stretch, tw } from './art-architecture-kit.mjs';

const [W, H] = PAGE;
const M = 60;

/** Stage start values in order, with the name of each: [name, from, to]; from a game's own tuning when it has one. */
function stageSpans(tuning = DEFAULT_TUNING) {
  return REVEAL_STAGES.map((s, i) => [s.name, i === 0 ? 0 : tuning.stages[s.name], i === REVEAL_STAGES.length - 1 ? 1 : tuning.stages[REVEAL_STAGES[i + 1].name]]);
}

const STAGE_INK = [P.navyDim, mix(P.navyDim, P.navyText, 0.5), P.navyText, P.cyan, P.amber];

function blueprint(f) {
  fill(f, 0, 0, W, H, P.navy);
  for (let x = M; x < W; x += 30) vrule(f, x, 0, H, P.navyLine, 1, 0, 0, x % 150 === M % 150 ? 0.3 : 0.14);
  for (let y = 0; y < H; y += 30) hrule(f, 0, W, y, P.navyLine, 1, 0, 0, y % 150 === 0 ? 0.3 : 0.14);
}

/** A soft triangle: the camera's field of view on the plan. */
function wedge(f, a, b, c, col, alpha) {
  const x0 = Math.floor(Math.min(a[0], b[0], c[0]));
  const x1 = Math.ceil(Math.max(a[0], b[0], c[0]));
  const y0 = Math.floor(Math.min(a[1], b[1], c[1]));
  const y1 = Math.ceil(Math.max(a[1], b[1], c[1]));
  const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const u = ((b[1] - c[1]) * (x + 0.5 - c[0]) + (c[0] - b[0]) * (y + 0.5 - c[1])) / den;
      const v = ((c[1] - a[1]) * (x + 0.5 - c[0]) + (a[0] - c[0]) * (y + 0.5 - c[1])) / den;
      if (u >= 0 && v >= 0 && u + v <= 1) fill(f, x, y, 1, 1, col, alpha);
    }
  }
}

function casedLine(f, p, q, col, w, dash = 0) {
  line(f, p[0], p[1], q[0], q[1], P.navy, w + 3, dash);
  line(f, p[0], p[1], q[0], q[1], col, w, dash);
}

// ---- The banner: a panorama of a second game, swept from Unseen to Metallic ------------------------------------------

function banner(f) {
  const game = 'tickwood';
  const size = [Math.ceil(W / 2), 138];
  const player = { x: 12.5, y: 22.5, angle: 0 };
  const span = size[0] / TILE_PX;
  const state = prepare(game, { player, e: (x, y, s) => (x + 0.5 - cameraAxis(s.player.x, size[0], s.map.width * TILE_PX, TILE_PX) / TILE_PX) / span });
  const frame = render(state, 'topdown', size);
  stretch(f, frame, 0, 0, W, size[1] * 2);
  fade(f, 0, size[1] * 2 - 70, W, 70, P.navy, 0, 0.55);
  // The ribbon under the picture: the stage names and where each starts, on the same axis as the sweep.
  const top = size[1] * 2;
  fill(f, 0, top, W, 56, P.navy2);
  hrule(f, 0, W, top, P.navyDim, 2);
  for (const [i, [name, from, to]] of stageSpans(state.tuning).entries()) {
    const x0 = Math.round(from * W);
    const x1 = Math.round(to * W);
    if (i > 0) vrule(f, x0, 0, top + 56, P.white, 1, 6, 6, 0.55);
    const cx = (x0 + x1) / 2;
    const place = (s, scale) => Math.round(Math.min(W - 8 - tw(s, scale), Math.max(8, cx - tw(s, scale) / 2)));
    const range = `e ${from.toFixed(2)} to ${to.toFixed(2)}`;
    label(f, name.toUpperCase(), place(name, 3), top + 8, STAGE_INK[i], 3);
    label(f, range, place(range, 2), top + 36, P.navyDim, 2);
  }
  // This game draws with a tuning of its own, so the starts above are its starts, not the shipped default's.
  const own = JSON.stringify(state.tuning) !== JSON.stringify(DEFAULT_TUNING);
  chip(f, own ? 'TICKWOOD  its own reveal tuning' : 'TICKWOOD', 14, 14, P.white, P.navy, 2, 5);
  return top + 56;
}

// ---- The title panel -------------------------------------------------------------------------------------------------

function titlePanel(f, y0) {
  const x = 140;
  const w = W - 2 * x;
  const h = 282;
  fill(f, x, y0, w, h, P.paper);
  for (let yy = y0 + 20; yy < y0 + h - 12; yy += 24) for (let xx = x + 20; xx < x + w - 12; xx += 24) fill(f, xx, yy, 1, 1, P.hair);
  outline(f, x + 10, y0 + 10, w - 20, h - 20, P.ink, 2);
  outline(f, x + 16, y0 + 16, w - 32, h - 32, P.rule, 1);
  for (const [cx, cy, sx, sy] of [[x, y0, 1, 1], [x + w, y0, -1, 1], [x, y0 + h, 1, -1], [x + w, y0 + h, -1, -1]]) {
    fill(f, cx + (sx > 0 ? -12 : 0), cy - 1, 12, 3, P.orange);
    fill(f, cx - 1, cy + (sy > 0 ? -12 : 0), 3, 12, P.orange);
  }
  // Registration ticks on the outer edge of the panel: the exploration axis, tenths.
  for (let i = 0; i <= 10; i++) {
    const tx = Math.round(x + (w * i) / 10);
    vrule(f, tx, y0 + h + 4, y0 + h + (i % 5 === 0 ? 14 : 9), P.navyDim, 1);
  }
  return y0 + h;
}

// ---- One state, three views ------------------------------------------------------------------------------------------

function threeViews(f, y0) {
  const game = 'starter';
  const stateSize = [720, 520];
  const side = [384, 240];
  const player = { x: 22.5, y: 18.5, angle: 0 };
  const span = stateSize[0] / TILE_PX;
  const state = prepare(game, { player, e: (x, y, s) => (x + 0.5 - cameraAxis(s.player.x, stateSize[0], s.map.width * TILE_PX, TILE_PX) / TILE_PX) / span });
  const { width: mapW, height: mapH } = state.map;
  const left = cameraAxis(player.x, stateSize[0], mapW * TILE_PX, TILE_PX) / TILE_PX;
  const top = cameraAxis(player.y, stateSize[1], mapH * TILE_PX, TILE_PX) / TILE_PX;
  const plaqueY = y0;
  const plaqueH = 92;
  const fy = plaqueY + plaqueH + 36;
  const tdX = M;
  const rx = W - M - side[0];

  const td = render(state, 'topdown', stateSize);
  const ch = render(state, 'chase', side);
  const fp = render(state, 'firstperson', side);
  stretch(f, td, tdX, fy, stateSize[0], stateSize[1]);
  const chY = fy;
  const fpY = fy + stateSize[1] - side[1];
  stretch(f, ch, rx, chY, side[0], side[1]);
  stretch(f, fp, rx, fpY, side[0], side[1]);
  for (const [x, y, w, h, c] of [[tdX, fy, stateSize[0], stateSize[1], P.cyan], [rx, chY, side[0], side[1], P.cyan], [rx, fpY, side[0], side[1], P.cyan]]) outline(f, x - 3, y - 3, w + 6, h + 6, c, 2);

  // Stage boundaries drawn through the real sweep: the same e on every strip below.
  const X = e => tdX + e * stateSize[0];
  for (const [, from] of stageSpans(state.tuning).slice(1)) vrule(f, Math.round(X(from)), fy, fy + stateSize[1], P.white, 1, 5, 5, 0.6);

  // The stage names along the top of the sweep, on a translucent ribbon.
  fill(f, tdX, fy, stateSize[0], 24, P.navy, 0.62);
  for (const [i, [name, from, to]] of stageSpans(state.tuning).entries()) labelC(f, name.toUpperCase(), tdX + ((from + to) / 2) * stateSize[0], fy + 4, STAGE_INK[i], 2);

  // The camera plan on the top-down frame: the player, the first-person fan, the chase fan.
  const sx = tdX + player.x * TILE_PX - left * TILE_PX;
  const sy = fy + player.y * TILE_PX - top * TILE_PX;
  const half = Math.atan(PLANE);
  const L = 15 * TILE_PX;
  const behind = chaseCamera(state, {}, side[1]).back * TILE_PX;
  const fpA = [sx, sy];
  const fpB = [sx + L * Math.cos(half), sy - L * Math.sin(half)];
  const fpC = [sx + L * Math.cos(half), sy + L * Math.sin(half)];
  const chA = [sx - behind, sy];
  const Lc = L + behind;
  const chB = [chA[0] + Lc * Math.cos(half), chA[1] - Lc * Math.sin(half)];
  const chC = [chA[0] + Lc * Math.cos(half), chA[1] + Lc * Math.sin(half)];
  wedge(f, chA, chB, chC, P.cyan, 0.1);
  wedge(f, fpA, fpB, fpC, P.amber, 0.16);
  casedLine(f, chA, chB, P.cyan, 2, 8);
  casedLine(f, chA, chC, P.cyan, 2, 8);
  casedLine(f, fpA, fpB, P.amber, 2);
  casedLine(f, fpA, fpC, P.amber, 2);
  casedLine(f, chA, fpA, P.white, 2);
  disc(f, chA[0], chA[1], 5, P.navy);
  disc(f, chA[0], chA[1], 3.5, P.cyan);
  ring(f, sx, sy, 13, 3, P.navy);
  ring(f, sx, sy, 13, 2, P.white);

  // Leaders from the far edges of the fans to the two frames drawn from them.
  const gx = tdX + stateSize[0] + 18;
  const chMid = chY + side[1] / 2;
  const fpMid = fpY + side[1] / 2;
  const lead = (from, mid, c) => {
    const pts = [from, [gx, from[1]], [gx, mid], [rx - 6, mid]];
    for (let i = 1; i < pts.length; i++) casedLine(f, pts[i - 1], pts[i], c, 2);
    const [px, py] = pts[pts.length - 1];
    fill(f, px - 10, py - 5, 10, 10, P.navy);
    for (let k = 0; k < 8; k++) fill(f, px - 1 - k, py - Math.floor(k * 0.6), 1, Math.floor(k * 1.2) + 1, c);
  };
  lead(chB, chMid, P.cyan);
  lead(fpC, fpMid, P.amber);
  disc(f, chB[0], chB[1], 4, P.cyan);
  disc(f, fpC[0], fpC[1], 4, P.amber);

  // The tags.
  chip(f, '1  TOP-DOWN', tdX, fy - 3 - 28, P.navy, P.cyan);
  chip(f, '2  CHASE', rx, chY - 3 - 28, P.navy, P.cyan);
  chip(f, '3  FIRST PERSON', rx, fpY - 3 - 28, P.navy, P.amber);
  label(f, 'drawTopDown', tdX + 200, fy - 3 - 22, P.navyDim, 2);
  labelR(f, 'drawChase', rx + side[0], chY - 3 - 22, P.navyDim, 2);
  labelR(f, 'drawFirstPerson', rx + side[0], fpY - 3 - 22, P.navyDim, 2);

  // The state plaque above them: the one writer, the one state, its real fields.
  const px0 = M;
  const pw = W - 2 * M;
  box(f, px0, plaqueY, pw, plaqueH, P.navy2, P.cyan, 2);
  chip(f, 'step()', px0 + 14, plaqueY + 14, P.navy, P.amber, 2);
  label(f, 'the only', px0 + 14, plaqueY + 44, P.navyDim, 2);
  label(f, 'writer', px0 + 14, plaqueY + 64, P.navyDim, 2);
  vrule(f, px0 + 122, plaqueY + 10, plaqueY + plaqueH - 10, P.navyLine, 2);
  label(f, 'GameState', px0 + 140, plaqueY + 12, P.white, 3);
  label(f, `${state.world.current}  ${mapW}x${mapH}`, px0 + 140, plaqueY + 42, P.cyan, 2);
  label(f, `at ${player.x}, ${player.y}  t ${state.time}`, px0 + 140, plaqueY + 64, P.cyan, 2);
  const kx0 = px0 + 460;
  vrule(f, kx0 - 16, plaqueY + 10, plaqueY + plaqueH - 10, P.navyLine, 2);
  const keys = Object.keys(state);
  let kx = kx0;
  let ky = plaqueY + 10;
  for (const k of keys) {
    const w = tw(k, 2) + 12;
    if (kx + w > px0 + pw - 10) {
      kx = kx0;
      ky += 24;
    }
    label(f, k, kx, ky, ['map', 'field', 'player', 'view', 'time'].includes(k) ? P.white : P.navyDim, 2);
    kx += w;
  }
  // The drop lines from the state to its first two readers.
  route(f, [[tdX + 360, plaqueY + plaqueH], [tdX + 360, fy - 30]], P.white, 2, false);
  route(f, [[rx + side[0] / 2, plaqueY + plaqueH], [rx + side[0] / 2, chY - 30]], P.white, 2, false);
  return { fy, bottom: fy + stateSize[1], tdX, tdW: stateSize[0], rx, side, tuning: state.tuning };
}

// ---- The curves band -------------------------------------------------------------------------------------------------

const curvesOf = tuning => [
  ['texels', P.cyan, e => (Math.log2(reveal(e, tuning).texels) - 1) / 3, () => `2 to 16 blocks`, 'texels'],
  ['mist', P.navyText, e => reveal(e, tuning).mist, () => '1 to 0 veil', 'mist'],
  ['saturation', P.amber, e => reveal(e, tuning).saturation, () => '0 to 1', 'saturation'],
  ['hue span', [0.38, 0.85, 0.62], e => reveal(e, tuning).hueSpan / 360, () => '0 to 360 deg', 'hue'],
  ['metallic', [0.82, 0.62, 0.95], e => reveal(e, tuning).metallic, () => '0 to 1 sheen', 'metallic'],
];

function curves(f, geo, y0) {
  const { tdX, tdW, rx, side, tuning } = geo;
  const sh = 26;
  const gap = 6;
  const X = e => tdX + e * tdW;
  // The axis ticks at the stage starts, then the strips.
  for (const [, from] of stageSpans(tuning).slice(1)) labelC(f, from.toFixed(2), X(from), y0 - 24, P.navyDim, 2);
  label(f, '0', tdX - 3, y0 - 24, P.navyDim, 2);
  labelC(f, '1', tdX + tdW, y0 - 24, P.navyDim, 2);
  label(f, 'exploration e through reveal()', tdX + tdW + 22, y0 - 24, P.navyText, 2);
  const textX = tdX + tdW + 22;
  const CURVES = curvesOf(tuning);
  CURVES.forEach(([name, color, fn, range, key], i) => {
    const y = y0 + i * (sh + gap);
    fill(f, tdX, y, tdW, sh, P.navy2);
    hrule(f, tdX, tdX + tdW, y + sh - 1, P.navyLine, 1);
    hrule(f, tdX, tdX + tdW, y, P.navyLine, 1);
    let px = X(0);
    let py = y + sh - 3 - fn(0) * (sh - 6);
    for (let k = 1; k <= 360; k++) {
      const e = k / 360;
      const qx = X(e);
      const qy = y + sh - 3 - fn(e) * (sh - 6);
      line(f, px, py, qx, qy, color, 2.4);
      px = qx;
      py = qy;
    }
    const ramp = tuning[key];
    label(f, name, textX, y + 2, color, 2);
    labelR(f, `e ${ramp.from.toFixed(2)} to ${ramp.to.toFixed(2)}`, rx + side[0], y + 2, P.navyDim, 2);
  });
  for (const [, from] of stageSpans(tuning).slice(1)) vrule(f, Math.round(X(from)), y0 - 6, y0 + CURVES.length * (sh + gap) - gap, P.white, 1, 5, 5, 0.5);
  return y0 + CURVES.length * (sh + gap) - gap;
}

export function drawCover() {
  const f = canvas(W, H, P.navy);
  blueprint(f);
  const bannerBottom = banner(f);
  const panelBottom = titlePanel(f, bannerBottom + 14);
  const geo = threeViews(f, panelBottom + 18);
  const rowsY = geo.bottom + 54;
  curves(f, geo, rowsY);
  // The bottom band, dark and quiet: the authors and the date are printed over it.
  fill(f, 0, Math.round(H * 0.925), W, H, P.navy);
  hrule(f, 0, W, Math.round(H * 0.925), P.navyLine, 2);
  return f;
}

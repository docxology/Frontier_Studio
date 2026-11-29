// The architecture paper's diagrams of the views' geometry: the three cameras in plan and in elevation (the chase camera is the
// real chaseCamera of src/render/chase.ts, called on a small map), and the walk of one ray over the grid, which repeats the
// recurrence of the first-person raycaster.

import { CHASE, chaseCamera } from '../../src/render/chase.ts';
import { PLANE } from '../../src/render/firstperson.ts';
import { RAY_STEPS } from '../../src/render/visible.ts';
import { TILE_PX } from '../../src/render/topdown.ts';
import { HEIGHTS } from '../../src/world/heights.ts';
import { worldFromMap } from '../../src/world/authored.ts';
import { TILE, TILES } from '../../src/world/tiles.ts';
import { lineWidth } from '../../src/render/text.ts';
import { ARROW, BLUE, GRAY, GREEN, INK, PAPER, PURPLE, SOFT, TONE, VERMILION, arrow, badge, box, caption, disc, finish, frameRect, grab, inOrder, line, para, path, rect, ring, sheet, tag, text } from './art-architecture-diagrams-kit.mjs';

const fixed = (v, n = 1) => String(Number(v.toFixed(n)));
const GRID = [0.88, 0.88, 0.86];

// ---- The three cameras, in plan and in elevation ----------------------------------------------------------------------

/** A map of grass with one wall, a column of rock, and the real chase camera on it. */
function chaseOnWall() {
  const w = 12;
  const h = 9;
  const n = w * h;
  const ground = new Uint8Array(n).fill(TILE.grass);
  const collision = new Uint8Array(n);
  const wallCol = 3;
  for (let y = 1; y < h - 1; y++) ground[y * w + wallCol] = TILE.rock;
  const map = worldFromMap({ width: w, height: h, ground, objects: new Uint8Array(n).fill(255), collision, regionIds: new Uint8Array(n), encounters: new Uint8Array(n), regions: [{ name: 'r', hue: 100 }] }, TILES, { x: 5, y: 4 });
  const player = { x: 5.5, y: 4.5, angle: 0 };
  return { w, h, wallCol, player, camera: chaseCamera({ map, player }, {}, 160) };
}

function cameras() {
  inOrder('src/render/chase.ts', ['export const CHASE', 'export function boomClearance', 'export function eased', 'export function chaseCamera']);
  const { w, h, wallCol, player, camera } = chaseOnWall();
  const W = 1500;
  const H = 800;
  const out = sheet(W, H);
  caption(out, 'the same player and the same wall, seen by the three cameras');
  const tag4 = (letter, tone, x, y) => badge(out, letter, x, y, { tone, r: 15, scale: 3 });
  // ---- Plan ----
  const S = 56;
  const ox = 30;
  const oy = 100;
  const X = x => ox + x * S;
  const Y = y => oy + y * S;
  text(out, 'in plan', ox, 64, INK, 3);
  rect(out, X(0), Y(0), w * S, h * S, [0.96, 0.97, 0.93]);
  for (let i = 0; i <= w; i++) line(out, X(i), Y(0), X(i), Y(h), GRID, 1);
  for (let j = 0; j <= h; j++) line(out, X(0), Y(j), X(w), Y(j), GRID, 1);
  for (let y = 1; y < h - 1; y++) rect(out, X(wallCol), Y(y), S, S, [0.42, 0.43, 0.47]);
  frameRect(out, X(0), Y(0), w * S, h * S, SOFT, 2);
  const px = X(player.x);
  const py = Y(player.y);
  const half = Math.atan(PLANE);
  const wedge = (ex, ey, color, len) => {
    for (const sgn of [-1, 1]) line(out, ex, ey, ex + Math.cos(sgn * half) * len, ey + Math.sin(sgn * half) * len, color, 2, 7);
  };
  wedge(X(camera.eye.x), Y(camera.eye.y), BLUE, 300);
  wedge(px, py, GREEN, 110);
  // The full boom would put the camera inside the wall.
  const fullX = X(player.x - CHASE.back);
  line(out, px, py, fullX, py, SOFT, 2, 6);
  ring(out, fullX, py, 11, 3, SOFT);
  line(out, fullX - 8, py - 8, fullX + 8, py + 8, SOFT, 2);
  line(out, fullX - 8, py + 8, fullX + 8, py - 8, SOFT, 2);
  tag4('d', 'gray', fullX - 8, py - 34);
  // The chase camera on the shortened boom.
  line(out, px, py, X(camera.eye.x), Y(camera.eye.y), BLUE, 4);
  disc(out, X(camera.eye.x), Y(camera.eye.y), 11, BLUE);
  tag4('a', 'blue', X(camera.eye.x), Y(camera.eye.y) - 34);
  // The player and the first-person eye.
  disc(out, px, py, 16, INK);
  line(out, px, py, px + 34, py, [1, 1, 1], 3);
  tag4('b', 'green', px + 6, py + 38);
  // The top-down camera: above the player, looking down.
  ring(out, px, py - 3 * S, 22, 3, VERMILION);
  disc(out, px, py - 3 * S, 6, VERMILION);
  line(out, px, py - 3 * S + 24, px, py - 20, VERMILION, 2, 6);
  tag4('c', 'orange', px + 36, py - 3 * S);
  text(out, 'wall', Math.round(X(wallCol) + S / 2 - lineWidth('wall', 2) / 2), Y(h) + 10, GRAY, 2);

  // ---- Elevation ----
  const ex0 = 790;
  const eW = 680;
  const gy = 600;
  const T = 270;
  const EX = d => ex0 + 300 + d * 85;
  const EY = z => gy - z * T * 0.8;
  text(out, 'in elevation, along the facing', ex0, 64, INK, 3);
  line(out, ex0, gy, ex0 + eW, gy, INK, 3);
  const wallNear = player.x - (wallCol + 1);
  const wallFar = player.x - wallCol;
  rect(out, Math.round(EX(-wallFar)), Math.round(EY(1)), Math.round(EX(-wallNear) - EX(-wallFar)), Math.round(gy - EY(1)), [0.42, 0.43, 0.47]);
  rect(out, Math.round(EX(0) - 10), Math.round(EY(1)), 20, Math.round(gy - EY(1)), [0.2, 0.55, 0.62]);
  const eyeY = EY(HEIGHTS.eye);
  const chaseY = EY(camera.eye.height);
  line(out, EX(0), eyeY, EX(4.2), eyeY, GREEN, 2, 8);
  disc(out, EX(0), eyeY, 10, GREEN);
  tag4('b', 'green', EX(0) + 34, eyeY - 4);
  const cx = EX(-camera.back);
  line(out, EX(0), eyeY, cx, chaseY, BLUE, 3);
  line(out, cx, chaseY, EX(4.2), EY(0), BLUE, 2, 8);
  disc(out, cx, chaseY, 10, BLUE);
  tag4('a', 'blue', cx - 8, chaseY - 34);
  const fullBack = EX(-CHASE.back);
  disc(out, fullBack, EY(CHASE.height), 8, SOFT);
  ring(out, fullBack, EY(CHASE.height), 14, 2, SOFT);
  tag4('d', 'gray', fullBack + 34, EY(CHASE.height) + 2);
  const tdY = EY(1.5);
  arrow(out, [[EX(0) + 70, tdY], [EX(0) + 70, EY(1.08)]], { color: VERMILION, width: 3 });
  disc(out, EX(0) + 70, tdY, 10, VERMILION);
  tag4('c', 'orange', EX(0) + 104, tdY);
  text(out, 'wall, one tile', Math.round(EX(-wallFar)) - 20, Math.round(EY(1)) - 28, GRAY, 2);
  text(out, 'player, one tile', Math.round(EX(0)) + 14, Math.round(EY(1)) - 4, GRAY, 2);
  for (const z of [0, 0.5, 1]) {
    line(out, ex0, EY(z), ex0 + 8, EY(z), SOFT, 2);
    text(out, fixed(z, 1), ex0 + 14, Math.round(EY(z)) - 8, GRAY, 2);
  }
  text(out, 'height above the ground, in tiles', ex0, EY(1) - 74, GRAY, 2);
  // The key.
  const ky = 690;
  [['a', 'blue', `chase camera: on a boom of ${fixed(camera.back, 1)} of the ${fixed(CHASE.back, 1)} tiles of a full boom, at ${fixed(camera.eye.height, 2)} high`],
    ['b', 'green', `first-person eye: the player's own, ${fixed(HEIGHTS.eye, 1)} above the ground`],
    ['c', 'orange', 'top-down camera: above the player, looking straight down'],
    ['d', 'gray', 'where a full boom would put the camera: inside the wall, so the wall shortens it']].forEach(([l, tone, t], i) => {
    badge(out, l, 48, ky + i * 24 + 9, { tone, r: 11, scale: 2 });
    text(out, t, 74, ky + i * 24, INK, 2);
  });
  return finish(out, 'fig_ar_cameras.png');
}

// ---- The walk of one ray over the grid ---------------------------------------------------------------------------------

/** The cells a ray crosses, by the recurrence of the first-person raycaster: step to the nearer of the next vertical and horizontal edge. */
function walkRay(ex, ey, angle, steps) {
  const rayX = Math.cos(angle);
  const rayY = Math.sin(angle);
  let mapX = Math.floor(ex);
  let mapY = Math.floor(ey);
  const deltaX = Math.abs(1 / rayX);
  const deltaY = Math.abs(1 / rayY);
  const stepX = rayX < 0 ? -1 : 1;
  const stepY = rayY < 0 ? -1 : 1;
  let sideX = (rayX < 0 ? ex - mapX : mapX + 1 - ex) * deltaX;
  let sideY = (rayY < 0 ? ey - mapY : mapY + 1 - ey) * deltaY;
  const cells = [{ x: mapX, y: mapY, t: 0 }];
  for (let i = 0; i < steps; i++) {
    if (sideX < sideY) {
      cells.push({ x: (mapX += stepX), y: mapY, t: sideX });
      sideX += deltaX;
    } else {
      cells.push({ x: mapX, y: (mapY += stepY), t: sideY });
      sideY += deltaY;
    }
  }
  return { cells, rayX, rayY };
}

function raycast() {
  inOrder('src/render/firstperson.ts', ['let mapX = Math.floor(eye.x)', 'const deltaX = Math.abs(1 / rayX)', 'for (let i = 0; i < MAX_STEPS && !hit; i++)', 'if (sideX < sideY)', 'drawLowStrips(']);
  const limit = Number(grab('src/render/firstperson.ts', /MAX_STEPS = (\d+)/));
  if (limit !== RAY_STEPS) throw new Error(`src/render/firstperson.ts: MAX_STEPS is ${limit} and src/render/visible.ts says ${RAY_STEPS}`);
  const W = 1500;
  const H = 720;
  const out = sheet(W, H);
  caption(out, 'one ray of the first-person view over the grid');
  const cols = 12;
  const rows = 8;
  const S = 58;
  const ox = 30;
  const oy = 100;
  const X = x => ox + x * S;
  const Y = y => oy + y * S;
  const eyeX = 1.5;
  const eyeY = 5.6;
  const angle = -0.2;
  const walk = walkRay(eyeX, eyeY, angle, 14);
  // The third and the sixth cell crossed are low fences, the ninth is the wall; every other is open ground.
  const fences = [3, 6];
  const wallAt = 9;
  const kind = i => (i === wallAt ? 'wall' : fences.includes(i) ? 'fence' : 'open');
  const heightOf = i => (i === wallAt ? 1 : i === fences[0] ? 0.25 : HEIGHTS.eye);
  text(out, 'in plan', ox, 66, INK, 3);
  rect(out, X(0), Y(0), cols * S, rows * S, [0.96, 0.97, 0.93]);
  for (let i = 0; i <= cols; i++) line(out, X(i), Y(0), X(i), Y(rows), GRID, 1);
  for (let j = 0; j <= rows; j++) line(out, X(0), Y(j), X(cols), Y(j), GRID, 1);
  const marks = [];
  walk.cells.slice(0, wallAt + 1).forEach((c, i) => {
    const k = kind(i);
    const fill = k === 'wall' ? [0.42, 0.43, 0.47] : k === 'fence' ? TONE.orange.fill : TONE.blue.fill;
    rect(out, X(c.x), Y(c.y), S, S, fill);
    frameRect(out, X(c.x), Y(c.y), S, S, k === 'wall' ? INK : k === 'fence' ? VERMILION : BLUE, 2);
    marks.push({ ...c, k, i });
  });
  frameRect(out, X(0), Y(0), cols * S, rows * S, SOFT, 2);
  // The ray, to the wall, and the points where it enters each cell.
  const wall = walk.cells[wallAt];
  line(out, X(eyeX), Y(eyeY), X(eyeX + walk.rayX * wall.t), Y(eyeY + walk.rayY * wall.t), INK, 3);
  walk.cells.slice(1, wallAt + 1).forEach(c => disc(out, X(eyeX + walk.rayX * c.t), Y(eyeY + walk.rayY * c.t), 6, INK));
  disc(out, X(eyeX), Y(eyeY), 12, GREEN);
  text(out, 'eye', Math.round(X(eyeX)) - 14, Math.round(Y(eyeY)) + 18, GREEN, 2);
  // Labels on the fences and the wall.
  marks.filter(m => m.k !== 'open').forEach(m => {
    const lab = m.k;
    text(out, lab, Math.round(X(m.x) + S / 2 - lineWidth(lab, 2) / 2), Math.round(Y(m.y)) - 24, m.k === 'wall' ? INK : VERMILION, 2);
  });
  para(out, `Each step goes to the nearer of the next vertical and the next horizontal cell edge. The search crosses at most ${RAY_STEPS} cells and then gives up. The orange cells are low fences and the dark cell is a wall.`, ox, Y(rows) + 22, 690, GRAY, 2);
  // ---- Elevation along the ray ----
  const ex0 = 790;
  const gy = 500;
  const D = 66; // pixels per tile along the ray
  const EXd = t => ex0 + 80 + t * D;
  const EYz = z => gy - z * 300;
  text(out, 'in elevation, along the ray', ex0, 66, INK, 3);
  line(out, ex0, gy, ex0 + 690, gy, INK, 3);
  const bars = walk.cells.slice(0, wallAt + 1).map((c, i) => ({ ...c, i, end: walk.cells[i + 1]?.t ?? c.t + 1 }));
  // Farthest first: the wall, then the fences from far to near, each covering what lies behind it.
  [...bars].reverse().forEach(b => {
    const k = kind(b.i);
    if (k === 'open') return;
    const z = heightOf(b.i);
    rect(out, Math.round(EXd(b.t)), Math.round(EYz(z)), Math.max(6, Math.round(EXd(b.end) - EXd(b.t))), Math.round(gy - EYz(z)), k === 'wall' ? [0.42, 0.43, 0.47] : TONE.orange.fill);
    frameRect(out, Math.round(EXd(b.t)), Math.round(EYz(z)), Math.max(6, Math.round(EXd(b.end) - EXd(b.t))), Math.round(gy - EYz(z)), k === 'wall' ? INK : VERMILION, 2);
  });
  disc(out, EXd(0), EYz(HEIGHTS.eye), 11, GREEN);
  line(out, EXd(0), EYz(HEIGHTS.eye), EXd(wall.t), EYz(HEIGHTS.eye), GREEN, 2, 8);
  text(out, `eye height ${fixed(HEIGHTS.eye, 1)}`, ex0 + 10, Math.round(EYz(HEIGHTS.eye)) - 30, GREEN, 2);
  // Which parts of the wall column the fences hide.
  fences.forEach(i => {
    const b = bars[i];
    text(out, 'fence', Math.round(EXd(b.t)) - 4, Math.round(EYz(heightOf(i))) - 24, VERMILION, 2);
  });
  text(out, 'wall', Math.round(EXd(bars[wallAt].t)) + 6, Math.round(EYz(1)) - 26, INK, 2);
  for (const z of [0, 0.5, 1]) {
    line(out, ex0 - 6, EYz(z), ex0 + 6, EYz(z), SOFT, 2);
    text(out, fixed(z, 1), ex0 + 12, Math.round(EYz(z)) - 8, GRAY, 2);
  }
  para(out, 'The ray records every low fence it passes, because its top is not above the eye, and stops at the first wall that is higher than the eye. The fences are drawn after the column, from the farthest to the nearest, so each covers part of what lies behind it.', ex0, 540, 680, GRAY, 2);
  return finish(out, 'fig_ar_raycast.png');
}

export const WORLD_DIAGRAMS = {
  'fig_ar_cameras.png': cameras,
  'fig_ar_raycast.png': raycast,
};

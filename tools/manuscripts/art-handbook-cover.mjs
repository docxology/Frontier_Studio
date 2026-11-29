// The handbook cover. A road runs from the viewer to the crossroads at Oldcairn, where the lamp-hut stands with its
// lantern lit. The ground is the starter meadow's real top-down picture (the real renderer, with the exploration
// of every tile set by distance from the lamp) laid out as receding land by a floor-caster; the reveal radiates
// outward from the lamp in rings that are then painted over (a wheel of hues where the spectrum opens, a gold sheen
// where the ground is metallic), through a coarse sketch to the gray fog of the unseen. Teasel, the lamp-keeper, stands in
// the foreground with her back to us and her pole lantern raised; creatures peek from the fog, gray ones with their
// eyes alight; the sky has stars, a moon and veils of spectrum colour. The title cartouche (x 12% to 88%, y 21% to
// 38%) is a calm paper panel with a frame; the three medallions on its foot are the three ways of seeing (from above,
// from behind, through the eye), and the beads of its lower band wake from gray to gold. The strip from 93% down is
// a dark, quiet ground for the credits. Drawn small (425 by 550) and scaled by three.

import { PAGE } from './figure-files.mjs';
import { blend, canvas } from './draw.mjs';
import { hslToRgb } from '../../src/core/color.ts';
import { applyReveal, reveal } from '../../src/reveal/reveal.ts';
import { conifer, cairn, creature, ferry, hut, teasel, tree } from './art-handbook-sprites.mjs';
import { diamond, poly, fbm, floorcast, glow, hash, hex, mix, noise, paste, pdisc, prect, ruledFrame, setPx, smooth, stage, stamp, vignette, wholeMap } from './art-handbook-kit.mjs';

const K = 3;
const VW = PAGE[0] / K;
const VH = PAGE[1] / K;

const HORIZON = 256;
/** The road runs north along this column of the starter meadow; Fernreach (green) lies to either side of it. */
const ROAD = 10.5;
const CAM = { camX: ROAD, camY: 31.0, heading: -Math.PI / 2, height: 5.4, focal: 232, horizon: HORIZON };
const LAMP = { x: ROAD + 1.4, y: 17.4 };
const KEEPER = { x: ROAD - 1.4, y: 26.0 };

/** Where a point of the ground (tile units) and a height above it land on the small canvas: [sx, sy, pixels per tile, depth]. */
export function project(wx, wy, up = 0) {
  const z = Math.max(0.3, CAM.camY - wy);
  const sx = VW / 2 + ((wx - CAM.camX) * CAM.focal) / z;
  const ppt = CAM.focal / z;
  const sy = HORIZON + (CAM.height * CAM.focal) / z - up * ppt;
  return [sx, sy, ppt, z];
}

const SKY_TOP = hex('#1f2658');
const SKY_MID = hex('#59578f');
const SKY_LOW = hex('#e3b3a3');
const FOG = hex('#cfc3cc');
const LAMP_COLOR = hex('#ffc46a');
const COOL = [0.88, 0.9, 1.0];

/** How well each tile is known: a lit clearing around the lamp, the keeper's own small light, a trodden road, wobbling rings by noise. */
function explored(x, y) {
  const wob = (fbm(x * 0.33, y * 0.33, 11) - 0.5) * 0.34;
  const lamp = 1.14 - Math.hypot((x + 0.5 - LAMP.x) * 0.9, (y + 0.5 - LAMP.y) * 1.1) / 9.6 + wob;
  const keeper = 1.1 - Math.hypot(x + 0.5 - KEEPER.x, (y + 0.5 - KEEPER.y) * 1.2) / 5.2 + wob;
  const road = 0.46 * Math.max(0, 1 - Math.abs(x + 0.5 - ROAD) / 1.3) * smooth(14, 21, y) * (1 - smooth(32, 35, y));
  return Math.max(lamp, keeper, road);
}

/** The exploration at a point on the ground, as the tiles hold it. */
const exploredAt = (wx, wy) => Math.max(0, Math.min(1, explored(Math.floor(wx), Math.floor(wy))));

function sky(f) {
  for (let y = 0; y < HORIZON + 8; y++) {
    const t = y / HORIZON;
    const c = t < 0.6 ? mix(SKY_TOP, SKY_MID, smooth(0, 0.6, t)) : mix(SKY_MID, SKY_LOW, smooth(0.6, 1, t) ** 1.3);
    for (let x = 0; x < VW; x++) setPx(f, x, y, c);
  }
  for (let y = 0; y < HORIZON - 60; y++) {
    for (let x = 0; x < VW; x++) {
      const h = hash(x, y, 3);
      if (h < 0.0042 * (1 - y / HORIZON) + 0.0003) {
        const b = 0.6 + 0.4 * hash(x, y, 4);
        setPx(f, x, y, [b, b * 0.97, b * 0.9]);
        if (h < 0.0003) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) setPx(f, x + dx, y + dy, [b * 0.55, b * 0.55, b * 0.55]);
      }
    }
  }
}

/** Layers of far hills in the fog: the farthest almost the colour of the air, the nearer ones bluer; the middle ones catch a little colour. */
function hills(f) {
  const layers = [
    { lift: 30, amp: 24, freq: 0.012, seed: 21, c: hex('#d3c4cf'), tint: hex('#d2a8b4') },
    { lift: 18, amp: 18, freq: 0.019, seed: 22, c: hex('#bfb4c6'), tint: hex('#9a96bc') },
    { lift: 8, amp: 12, freq: 0.03, seed: 23, c: hex('#a79fbd'), tint: hex('#6f88a8') },
  ];
  const base = HORIZON + 34;
  for (const L of layers) {
    for (let x = 0; x < VW; x++) {
      const top = Math.round(HORIZON - L.lift - L.amp * (fbm(x * L.freq, 3, L.seed, 4) - 0.35));
      const centre = smooth(200, 0, Math.abs(x - VW / 2));
      const body = mix(L.c, L.tint, 0.5 * centre);
      for (let y = top; y <= base; y++) setPx(f, x, y, mix(body, FOG, Math.min(1, 0.15 + (y - top) / (base - top + 1))));
    }
  }
}

function ground(f) {
  const state = stage('starter', 'meadow', { field: explored, entities: false, player: { x: -40, y: -40 } });
  const top = wholeMap(state);
  floorcast(f, top, { ...CAM, outside: (z, wx, wy) => (wy < 0 ? null : mix(FOG, hex('#e0d4dc'), noise(wx * 0.4, wy * 0.4, 9))) });
  for (let y = HORIZON + 1; y < VH; y++) {
    const z = (CAM.height * CAM.focal) / (y - HORIZON);
    const haze = smooth(8, 29, z);
    for (let x = 0; x < VW; x++) {
      const i = (y * VW + x) * 4;
      for (let j = 0; j < 3; j++) f.data[i + j] = f.data[i + j] * COOL[j] * (1 - haze) + FOG[j] * 255 * haze;
    }
  }
}

/** A sprite layer standing on the ground at tile (wx, wy), through the reveal at that spot and the evening air. */
function standing(f, spr, wx, wy, { hue = 128, e = exploredAt(wx, wy), lift = 0, keep = 0.8, flip = false } = {}) {
  const [sx, sy, , z] = project(wx, wy);
  const p = reveal(e);
  const haze = smooth(9, 46, z) * 0.95;
  const x0 = Math.round(sx - spr.width / 2);
  const y0 = Math.round(sy - spr.height - lift);
  for (let y = 0; y < spr.height; y++) {
    for (let x = 0; x < spr.width; x++) {
      const si = (y * spr.width + (flip ? spr.width - 1 - x : x)) * 4;
      if (spr.data[si + 3] === 0) continue;
      const c = [spr.data[si] / 255, spr.data[si + 1] / 255, spr.data[si + 2] / 255];
      const lum = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
      let out;
      if (lum > keep) out = c;
      else {
        const r = applyReveal(c, p, hue);
        out = [0, 1, 2].map(j => r[j] * COOL[j] * (1 - haze) + FOG[j] * haze);
      }
      setPx(f, x0 + x, y0 + y, out);
    }
  }
}

/** A cone of lamplight from a point, as additive-looking translucent warm, fading with distance. */
function beam(f, x, y, dir, spread, length, color, strength) {
  for (let yy = Math.max(0, Math.floor(y - length)); yy < Math.min(f.height, Math.ceil(y + length)); yy++) {
    for (let xx = Math.max(0, Math.floor(x - length)); xx < Math.min(f.width, Math.ceil(x + length)); xx++) {
      const dx = xx - x;
      const dy = (yy - y) * 1.6;
      const d = Math.hypot(dx, dy);
      if (d > length || d < 3) continue;
      const a = Math.abs(Math.atan2(dy, dx) - dir);
      const da = Math.min(a, Math.PI * 2 - a);
      if (da > spread) continue;
      const k = strength * (1 - d / length) ** 1.6 * (1 - da / spread) ** 0.6;
      const i = (yy * f.width + xx) * 4;
      for (let j = 0; j < 3; j++) f.data[i + j] = Math.min(255, f.data[i + j] + color[j] * 255 * k);
    }
  }
}

/** A creature standing at a spot on the ground, drawn through the reveal there; its eyes keep their glow in the fog. */
function critter(f, name, wx, wy, body, accent, { k = 1, hue = 128, e = exploredAt(wx, wy), flip = false, gray = false } = {}) {
  const spr = creature(name, body, accent);
  const [sx, sy, , z] = project(wx, wy);
  const p = reveal(gray ? 0.2 : e);
  const haze = smooth(9, 46, z) * 0.9;
  stamp(f, spr, Math.round(sx - (spr.width * k) / 2), Math.round(sy - spr.height * k), k, (c) => {
    if (c[0] > 0.97 && c[1] > 0.97) return [1, 0.94, 0.62];
    const r = applyReveal(c, p, hue);
    return [0, 1, 2].map(j => r[j] * COOL[j] * (1 - haze) + FOG[j] * haze);
  }, flip);
}

/** Tall dark grass along the foot of the page, shorter in the middle, with a lit tip where the lanterns reach. */
function grass(f, y1) {
  for (let i = 0; i < 300; i++) {
    const x = Math.floor(hash(i, 1, 40) * VW);
    const edge = smooth(0.1, 0.5, Math.abs(x / VW - 0.5));
    const h = 8 + hash(i, 2, 40) * 24 * (0.25 + edge * 1.6) + edge * 26 * hash(i, 5, 40);
    const lean = (hash(i, 3, 40) - 0.5) * 12 + (x < VW / 2 ? 5 : -5) * edge;
    const base = y1 + 2 + Math.floor(hash(i, 4, 40) * 6);
    const shade = 0.55 + 0.5 * hash(i, 6, 40);
    let px = x;
    for (let t = 0; t <= h; t++) {
      const u = t / h;
      const xx = Math.round(x + lean * u * u);
      const yy = Math.round(base - t);
      const w = u < 0.7 ? 2 : 1;
      const warm = smooth(0.5, 1, u) * smooth(90, 0, Math.abs(x - 112));
      const c = mix(mix([0.04, 0.09, 0.12], [0.1, 0.22, 0.24], shade * u), [0.95, 0.7, 0.35], warm * 0.7);
      for (let d = 0; d < w; d++) setPx(f, xx + d, yy, c);
      px = xx;
    }
    if (hash(i, 7, 40) > 0.93 && edge > 0.4) {
      pdisc(f, px, Math.round(base - h) - 1, 2, [0.35, 0.24, 0.16]);
    }
  }
}

/** Small warm motes drifting in the lamplight. */
function fireflies(f, n, around) {
  for (let i = 0; i < n; i++) {
    const [cx, cy, rx, ry] = around[i % around.length];
    const x = cx + (hash(i, 1, 55) - 0.5) * 2 * rx;
    const y = cy + (hash(i, 2, 55) - 0.5) * 2 * ry;
    glow(f, x, y, 5, hex('#ffd77a'), 0.35, 2);
    setPx(f, Math.round(x), Math.round(y), hex('#fff4c0'));
  }
}

/** Small glints of sheen where the ground is metallic: plus-shaped sparkles of gold and white in the lit ring. */
function sparkles(f, cx, cy, rx, ry, n) {
  for (let i = 0; i < n; i++) {
    const a = hash(i, 1, 70) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 2, 70));
    const x = Math.round(cx + Math.cos(a) * r * rx);
    const y = Math.round(cy + Math.sin(a) * r * ry);
    const c = hash(i, 3, 70) > 0.5 ? [1, 0.93, 0.62] : [1, 1, 1];
    setPx(f, x, y, c);
    if (hash(i, 4, 70) > 0.45) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) setPx(f, x + dx, y + dy, mix(c, [0.7, 0.8, 0.6], 0.5));
  }
}

/** Where, as tile coordinates, a screen pixel below the horizon falls on the ground. */
function groundAt(x, y) {
  const dy = y - HORIZON;
  const z = (CAM.height * CAM.focal) / dy;
  return [CAM.camX + ((x + 0.5 - VW / 2) * z) / CAM.focal, CAM.camY - z, z];
}

/** The reveal's rings, painted over the ground: a wheel of hues around the lamp where the spectrum opens, then a gold sheen where the ground is metallic. */
function rings(f) {
  for (let y = HORIZON + 6; y < 512; y++) {
    for (let x = 0; x < VW; x++) {
      const [wx, wy, z] = groundAt(x, y);
      const dx = (wx - LAMP.x) * 0.9;
      const dy = (wy - LAMP.y) * 1.1;
      const d = Math.hypot(dx, dy);
      const wob = (fbm(wx * 0.33, wy * 0.33, 11) - 0.5) * 0.34;
      const e = 1.14 - d / 9.6 + wob;
      const band = smooth(0.52, 0.62, e) * (1 - smooth(0.83, 0.92, e));
      const gold = smooth(0.84, 0.95, e);
      const fade = 1 - smooth(14, 40, z);
      if (band * fade < 0.01 && gold * fade < 0.01) continue;
      const i = (y * VW + x) * 4;
      const c = [f.data[i] / 255, f.data[i + 1] / 255, f.data[i + 2] / 255];
      const L = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
      if (band > 0) {
        const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        const w = hslToRgb([hue, 0.9, Math.min(0.75, 0.3 + L * 0.6)]);
        blend(f, x, y, w, band * fade * 0.42);
      }
      if (gold > 0) blend(f, x, y, mix([1, 0.86, 0.5], [1, 1, 0.9], hash(Math.floor(x / 2), Math.floor(y / 2), 61)), gold * fade * (0.1 + 0.26 * hash(Math.floor(x / 2), Math.floor(y / 2), 62)));
    }
  }
}

/** The night sky's own reveal: veils of spectrum colour, brighter near the lamp, over the dark and the stars. */
function aurora(f) {
  for (let y = 0; y < 225; y++) {
    for (let x = 0; x < VW; x++) {
      const t = x / VW;
      const ridge = 70 + 38 * Math.sin(t * 5.2 + 0.8) + 14 * Math.sin(t * 12 + 2) + (noise(t * 6, 1.7, 33) - 0.5) * 30;
      const d = (y - ridge) / 34;
      const veil = Math.exp(-d * d) * (0.35 + 0.65 * noise(x * 0.03, y * 0.05, 34));
      const rays = 0.7 + 0.3 * Math.sin(x * 0.9 + noise(x * 0.05, 0, 35) * 6);
      const k = veil * rays * 0.3;
      if (k < 0.01) continue;
      const hue = (150 + t * 170 + 40 * Math.sin(y * 0.03)) % 360;
      blend(f, x, y, hslToRgb([hue, 0.75, 0.6]), k);
    }
  }
}

function moon(f, cx, cy) {
  glow(f, cx, cy, 34, hex('#e8e4ff'), 0.28, 2);
  pdisc(f, cx, cy, 9, hex('#f4efe0'));
  pdisc(f, cx + 4, cy - 2, 8, mix(hex('#4a4a86'), hex('#5d5a97'), 0.3));
  glow(f, cx, cy, 14, hex('#fff6dc'), 0.25, 2);
}

function birds(f, spots) {
  for (const [x, y, s] of spots) {
    const c = hex('#171834');
    for (let i = 0; i <= s; i++) {
      setPx(f, x - i, y - Math.floor(i * 0.5), c);
      setPx(f, x + i, y - Math.floor(i * 0.5), c);
    }
    setPx(f, x, y, c);
  }
}

// ---- The title cartouche -----------------------------------------------------------------------------------------

/** The paper panel the title is printed on: x 12% to 88%, y 21% to 38% of the page, on the small canvas. */
const PANEL = { x: Math.floor(0.12 * VW), y: Math.floor(0.21 * VH), w: Math.ceil(0.88 * VW) - Math.floor(0.12 * VW), h: Math.ceil(0.38 * VH) - Math.floor(0.21 * VH) };

const GOLD = hex('#e0b050');
const GOLD_D = hex('#a87a30');
const NAVY = hex('#1b1a3c');
const INKB = hex('#2b1d24');

function panelPaper(f) {
  const { x, y, w, h } = PANEL;
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const edge = Math.min(xx, w - 1 - xx, (yy) * 1.6, (h - 1 - yy) * 1.6);
      let c = mix(hex('#e6d7b2'), hex('#f3ead2'), smooth(0, 26, edge));
      const n = hash(xx, yy, 80);
      if (n > 0.985) c = mix(c, hex('#cdb98a'), 0.6);
      else if (n < 0.012) c = mix(c, hex('#fffaf0'), 0.7);
      c = mix(c, hex('#d9c79c'), 0.18 * noise(xx * 0.08, yy * 0.14, 81));
      setPx(f, x + xx, y + yy, c);
    }
  }
  // A fine inner rule, four pixels in.
  ruledFrame(f, x, y, w, h, [[4, 1, hex('#c4ad78')]]);
}

function medallion(f, cx, cy, r, draw) {
  pdisc(f, cx, cy, r + 2, INKB);
  pdisc(f, cx, cy, r + 1, GOLD);
  pdisc(f, cx, cy, r - 1, GOLD_D);
  pdisc(f, cx, cy, r - 2, hex('#14122e'));
  draw(f, cx, cy);
}

function iconMap(f, cx, cy) {
  const G = hex('#58b060');
  const B = hex('#4c9ad8');
  const S = hex('#e6c878');
  const T = hex('#2c7a44');
  const grid = [[G, G, B], [S, S, G], [G, T, G]];
  grid.forEach((row, j) => row.forEach((c, i) => prect(f, cx - 6 + i * 4, cy - 6 + j * 4, 4, 4, c)));
  ruledFrame(f, cx - 6, cy - 6, 12, 12, [[0, 1, hex('#14122e')]]);
}

function iconBehind(f, cx, cy) {
  const C = hex('#7e92d8');
  const CL = hex('#a8b8f0');
  poly(f, [[cx, cy - 2], [cx + 6, cy + 6], [cx - 6, cy + 6]], C);
  pdisc(f, cx, cy - 4, 3.2, C);
  prect(f, cx - 1, cy - 8, 2, 1, C);
  setPx(f, cx + 3, cy - 3, CL);
  prect(f, cx + 7, cy - 6, 1, 12, hex('#a87a46'));
  prect(f, cx + 6, cy - 9, 3, 3, hex('#ffe08a'));
  setPx(f, cx + 7, cy - 8, hex('#ffffff'));
}

function iconEye(f, cx, cy) {
  for (let x = -8; x <= 8; x++) {
    const hh = Math.round(4.6 * (1 - (x / 8.5) ** 2) ** 0.8);
    for (let y = -hh; y <= hh; y++) setPx(f, cx + x, cy + y, hex('#f4f0e6'));
    setPx(f, cx + x, cy - hh - 1, hex('#a8b8f0'));
    setPx(f, cx + x, cy + hh + 1, hex('#a8b8f0'));
  }
  pdisc(f, cx, cy, 3.6, hex('#3aa0b0'));
  pdisc(f, cx, cy, 1.8, hex('#101018'));
  setPx(f, cx - 1, cy - 2, hex('#ffffff'));
}

function flame(f, cx, cy) {
  poly(f, [[cx, cy - 9], [cx + 4, cy - 1], [cx + 3, cy + 5], [cx, cy + 7], [cx - 3, cy + 5], [cx - 4, cy - 1]], hex('#ff9a38'));
  poly(f, [[cx, cy - 5], [cx + 2, cy], [cx + 1, cy + 5], [cx - 1, cy + 5], [cx - 2, cy]], hex('#ffd860'));
  poly(f, [[cx, cy - 1], [cx + 1, cy + 3], [cx - 1, cy + 3]], hex('#fffbe8'));
}

function cartouche(f) {
  const { x, y, w, h } = PANEL;
  // A soft shadow behind the frame so the gold reads against the sky.
  for (let yy = y - 26; yy < y + h + 26; yy++) {
    for (let xx = x - 26; xx < x + w + 26; xx++) {
      const dx = Math.max(x - xx, 0, xx - (x + w - 1));
      const dy = Math.max(y - yy, 0, yy - (y + h - 1));
      blend(f, xx, yy, [0.03, 0.02, 0.09], 0.5 * (1 - smooth(8, 26, Math.hypot(dx, dy))));
    }
  }
  panelPaper(f);
  const X0 = x - 14;
  const Y0 = y - 14;
  const W = w + 28;
  const H = h + 28;
  ruledFrame(f, X0, Y0, W, H, [[0, 1, INKB], [1, 2, GOLD], [3, 1, INKB], [4, 6, NAVY], [10, 1, INKB], [11, 2, GOLD], [13, 1, INKB]]);
  // The navy band carries a rhythm of gold beads and diamonds.
  for (let i = 0; i < W - 16; i += 8) {
    prect(f, X0 + 8 + i, Y0 + 6, 2, 2, i % 24 === 0 ? hex('#fff0c0') : GOLD);
    // The lower band wakes along its length: gray blocks, one colour, the spectrum, gold.
    const t = i / (W - 16);
    const c = t < 0.2 ? mix([0.55, 0.56, 0.6], [0.75, 0.76, 0.8], hash(i, 1, 84)) : t < 0.45 ? mix(hex('#5f9a78'), hex('#8fc8a8'), hash(i, 2, 84)) : t < 0.8 ? hslToRgb([((t - 0.45) / 0.35) * 330, 0.85, 0.6]) : mix(GOLD, hex('#fff0c0'), hash(i, 3, 84));
    prect(f, X0 + 8 + i, Y0 + H - 8, t < 0.2 ? 3 : 2, t < 0.2 ? 3 : 2, c);
  }
  for (let i = 0; i < H - 16; i += 8) {
    for (const xx of [X0 + 6, X0 + W - 8]) prect(f, xx, Y0 + 8 + i, 2, 2, i % 24 === 0 ? hex('#fff0c0') : GOLD);
  }
  // Corner blocks with a jewel each.
  for (const [cx, cy] of [[X0, Y0], [X0 + W - 1, Y0], [X0, Y0 + H - 1], [X0 + W - 1, Y0 + H - 1]]) {
    prect(f, cx - 8, cy - 8, 17, 17, INKB);
    prect(f, cx - 7, cy - 7, 15, 15, GOLD);
    prect(f, cx - 5, cy - 5, 11, 11, NAVY);
    diamond(f, cx, cy, 4, hex('#fff0c0'));
    diamond(f, cx, cy, 2, hex('#d9482e'));
    setPx(f, cx, cy, hex('#ffd0b0'));
  }
  // Top centre: the lamp's flame on a medallion that rises above the frame, with a small star either side.
  const mx = x + Math.floor(w / 2);
  glow(f, mx, Y0 - 2, 30, hex('#ffc46a'), 0.35, 2);
  medallion(f, mx, Y0 - 1, 11, flame);
  for (const dx of [-32, 32]) {
    diamond(f, mx + dx, Y0 + 2, 3, hex('#fff0c0'));
    diamond(f, mx + dx, Y0 + 2, 1, hex('#d9482e'));
  }
  // Bottom centre: the three ways of seeing as three medallions: from above, from behind, through the eye.
  const by = Y0 + H;
  medallion(f, mx - 30, by - 1, 11, iconMap);
  medallion(f, mx, by - 1, 11, iconBehind);
  medallion(f, mx + 30, by - 1, 11, iconEye);
  for (const dx of [-15, 15]) diamond(f, mx + dx, by - 1, 2, GOLD);
  // Side diamonds at the middle of each long edge.
  for (const [cx, cy] of [[X0 + 7, y + Math.floor(h / 2)], [X0 + W - 8, y + Math.floor(h / 2)]]) {
    diamond(f, cx, cy, 5, INKB);
    diamond(f, cx, cy, 4, GOLD);
    diamond(f, cx, cy, 2, hex('#fff0c0'));
  }
}

/** Wisps of mist over ground that is still unknown: broad, slow and pale, thickest where the exploration is lowest. */
function wisps(f) {
  for (let y = HORIZON + 8; y < 512; y++) {
    for (let x = 0; x < VW; x++) {
      const [wx, wy, z] = groundAt(x, y);
      const e = Math.max(0, Math.min(1, explored(Math.floor(wx), Math.floor(wy))));
      const n = fbm(wx * 0.22 + 4, wy * 0.9, 91, 4);
      const k = smooth(0.52, 0.8, n) * (1 - smooth(0.1, 0.55, e)) * 0.42;
      if (k > 0.01) blend(f, x, y, mix(hex('#f1ecf2'), FOG, 0.3), k);
    }
  }
}

/** Chimney smoke: a few round puffs rising and drifting, growing paler. */
function smoke(f, x, y) {
  for (let i = 0; i < 7; i++) {
    const r = 2.2 + i * 0.9;
    const px = x + i * 2.4 + Math.sin(i * 1.3) * 1.5;
    const py = y - i * 6.5;
    for (let yy = Math.floor(py - r); yy <= Math.ceil(py + r); yy++) {
      for (let xx = Math.floor(px - r); xx <= Math.ceil(px + r); xx++) {
        if ((xx + 0.5 - px) ** 2 + (yy + 0.5 - py) ** 2 > r * r) continue;
        if (hash(xx, yy, 5 + i) < 0.18 + i * 0.05) continue;
        blend(f, xx, yy, hex('#f4eaf0'), 0.85 - i * 0.08);
      }
    }
  }
}

/** A pair of eyes in the dark: two lit pixels each with a small glow. */
function eyes(f, x, y, gap = 6) {
  for (const dx of [-gap / 2, gap / 2]) {
    glow(f, x + dx, y, 6, hex('#ffe69a'), 0.35, 2);
    prect(f, Math.round(x + dx), y, 2, 2, hex('#fff6c8'));
  }
}

/** Far off in the fog: stacked gray blocks that might be trees and might be crates, and the small lamps of other keepers. */
function farFog(f) {
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(hash(i, 1, 95) * VW);
    if (Math.abs(x - VW / 2) < 40) continue;
    const base = HORIZON + 14 + Math.floor(hash(i, 2, 95) * 22);
    const w = 6 + Math.floor(hash(i, 3, 95) * 8);
    const h = 8 + Math.floor(hash(i, 4, 95) * 18);
    const shade = mix(hex('#c9c3d0'), hex('#a39db4'), hash(i, 5, 95));
    for (let yy = 0; yy < h; yy += 4) {
      const ww = Math.max(3, w - Math.floor((yy / h) * 3)) ;
      prect(f, x + Math.floor((w - ww) / 2), base - h + yy, ww, 4, mix(shade, FOG, 0.25 + 0.4 * (yy / h) * 0 + 0.15 * hash(i, yy, 96)));
    }
  }
  for (const [x, y] of [[44, 264], [96, 270], [168, 262], [292, 266], [350, 262], [398, 270]]) {
    glow(f, x, y, 11, hex('#ffd480'), 0.5, 2);
    prect(f, x - 1, y - 1, 2, 2, hex('#fff2c0'));
  }
}

export function drawCover() {
  const f = canvas(VW, VH, [0, 0, 0]);
  sky(f);
  hills(f);
  ground(f);
  farFog(f);
  rings(f);
  wisps(f);
  aurora(f);
  moon(f, 384, 44);
  birds(f, [[300, 78, 3], [312, 86, 2], [324, 72, 3], [64, 92, 2], [78, 84, 3]]);
  const [hx, hy] = project(ROAD + 3.5, 17.3);
  glow(f, hx, hy - 40, 190, LAMP_COLOR, 0.3, 2.2, 0.75);
  glow(f, hx - 8, hy + 2, 70, hex('#ffd480'), 0.35, 2, 0.28);
  sparkles(f, hx - 12, hy + 6, 90, 12, 26);
  const things = [];
  const add = (wy, draw) => things.push({ wy, draw });
  for (const [wx, wy, n] of [[ROAD - 3.0, 22.8, 1], [ROAD + 4.4, 22.2, 2], [ROAD - 3.4, 19.0, 3], [ROAD + 8.0, 19.4, 4], [ROAD - 4.4, 16.2, 5], [ROAD - 6.6, 20.8, 6], [ROAD + 8.4, 15.4, 7], [ROAD - 8.4, 17.6, 8], [ROAD + 9.4, 24.0, 9], [ROAD + 6.3, 15.2, 10]]) {
    const [, , ppt] = project(wx, wy);
    const h = Math.round(ppt * (n % 3 === 0 ? 2.5 : 2.0));
    add(wy, () => standing(f, n % 3 === 0 ? conifer(h, n) : tree(h, n), wx, wy, { hue: 128 }));
  }
  add(17.2, () => standing(f, cairn(22), ROAD - 1.9, 17.2, { hue: 128 }));
  add(16.8, () => standing(f, ferry(), ROAD + 9.4, 16.8, { hue: 208 }));
  add(17.3, () => standing(f, hut(), ROAD + 3.5, 17.3, { hue: 128, keep: 0.82 }));
  // Creatures: gray ones in the fog with their eyes alight, coloured ones in the clearing.
  add(21.4, () => critter(f, 'thistlemaw', ROAD - 7.2, 21.6, hex('#8f6aa8'), hex('#f0c040'), { hue: 300 }));
  add(22.4, () => critter(f, 'cindrel', ROAD + 4.6, 22.0, hex('#e0703a'), hex('#ffd060'), { hue: 24, k: 2 }));
  add(19.2, () => critter(f, 'brookit', ROAD - 2.9, 19.4, hex('#4aa0c8'), hex('#f0e070'), { hue: 208 }));
  add(17.0, () => critter(f, 'reedling', ROAD + 7.6, 17.2, hex('#6bc4a0'), hex('#f0a040'), { hue: 170 }));
  add(20.6, () => critter(f, 'sunnet', ROAD + 1.9, 20.6, hex('#f2c040'), hex('#e87020'), { hue: 56, k: 2 }));
  add(24.6, () => critter(f, 'kilnback', ROAD - 8.4, 25.2, hex('#9a6a50'), hex('#e0c060'), { hue: 350 }));
  add(23.4, () => critter(f, 'thistlemaw', ROAD - 5.9, 22.6, hex('#8f6aa8'), hex('#f0c040'), { k: 2, gray: true }));
  add(22.8, () => critter(f, 'mistling', ROAD + 8.4, 21.4, hex('#b9b7c2'), hex('#e0e0e8'), { k: 2, gray: true }));
  add(19.6, () => critter(f, 'duskmoth', ROAD - 8.6, 19.8, hex('#7a6ad0'), hex('#f0c040'), { k: 2, gray: true }));
  things.sort((a, b) => a.wy - b.wy).forEach(t => t.draw());
  beam(f, hx, hy - 66, 0, 0.5, 120, LAMP_COLOR, 0.2);
  beam(f, hx, hy - 66, Math.PI, 0.5, 120, LAMP_COLOR, 0.2);
  glow(f, hx, hy - 66, 40, hex('#fff0b0'), 0.6, 2, 1);
  // Teasel in the foreground with her back to us, and the grey mistling at her feet.
  const [tx, ty] = project(ROAD - 1.4, 25.9);
  stamp(f, creature('mistling', hex('#b9b7c2'), hex('#e0e0e8')), Math.round(tx + 28), Math.round(ty - 24), 2, c => (c[0] > 0.97 && c[1] > 0.97 ? [1, 1, 0.9] : c));
  paste(f, teasel(), Math.round(tx - 26), Math.round(ty - 96), 1);
  glow(f, tx + 34, ty - 84, 46, LAMP_COLOR, 0.4, 2);
  smoke(f, hx + 22, hy - 62);
  grass(f, 504);
  eyes(f, 360, 494, 7);
  eyes(f, 30, 498, 5);
  vignette(f, [0.03, 0.04, 0.12], 0.4, 0.8, 300, 512, 120);
  fireflies(f, 46, [[hx, hy - 20, 110, 60], [tx + 20, ty - 60, 90, 60], [212, 380, 120, 60]]);
  cartouche(f);
  prect(f, 0, 511, VW, VH - 511, [0.055, 0.06, 0.12]);
  const out = canvas(PAGE[0], PAGE[1], [0, 0, 0]);
  paste(out, f, 0, 0, K);
  return out;
}

// The handbook's chapter-opening vignettes: one wide, short picture for each chapter, the italic scene made visible.
// Each is drawn on a small layer of 375 by 105 cells and shown four times as large, so every pixel of art is a crisp square.

import { C, badge, callout, blend, canvas, centered, disc, ellipse, frameBox, glow, glowRings, hash, hex, line, mixc, paperCanvas, pline, rect, ribbon, stamp, stars, tag, text, vgrad, silhouette } from './art-handbook-chapters-kit.mjs';
import { BAG, BELL, CRATE, FLASK, GLASS, KEY, KETTLE, LANTERN, LANTERN_DULL, SIGNPOST, SPECIES, STONE, TONIC, TEASEL, TEASEL_BACK, TRAVELLER, TRAVELLER_BACK, creature } from './art-handbook-chapters-cast.mjs';
import { crateTree, fence, ferry, fogVeil, folk, grassTufts, hills, hut, landing, lampField, lampPost, leafyTree, moth, reedBed, reeds, revealLayer, slab, speckle, steps, water } from './art-handbook-chapters-scenes.mjs';
import { frameRect, ring } from './draw.mjs';
import { frameBlit, setUp, shoot } from './art-handbook-chapters-real.mjs';
import { DEFAULT_TUNING, REVEAL_STAGES } from '../../src/reveal/reveal.ts';

export const VW = 375;
export const VH = 105;
export const VS = 4;

/** Make the final 1500 by 420 picture from a drawing of the low-resolution layer; `after` may draw on the final canvas. */
function vignette(draw, after) {
  const layer = canvas(VW, VH, C.paper);
  draw(layer);
  const out = canvas(VW * VS, VH * VS, C.paper);
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
    const i = (y * VW + x) * 4;
    const c = [layer.data[i] / 255, layer.data[i + 1] / 255, layer.data[i + 2] / 255];
    rect(out, x * VS, y * VS, VS, VS, c);
  }
  after?.(out);
  // A thin storybook edge.
  rect(out, 0, 0, out.width, 4, C.ember);
  rect(out, 0, out.height - 4, out.width, 4, C.ember);
  rect(out, 0, 0, 4, out.height, C.ember);
  rect(out, out.width - 4, 0, 4, out.height, C.ember);
  rect(out, 8, 8, out.width - 16, 1, C.emberLight);
  rect(out, 8, out.height - 9, out.width - 16, 1, C.emberLight);
  rect(out, 8, 8, 1, out.height - 16, C.emberLight);
  rect(out, out.width - 9, 8, 1, out.height - 16, C.emberLight);
  return out;
}

const copyOf = layer => ({ width: layer.width, height: layer.height, data: Uint8ClampedArray.from(layer.data) });

const put = (layer, spr, x, y, o = {}) => stamp(layer, spr, x, y, 1, o);
const shadow = (layer, cx, y, rx = 7) => ellipse(layer, cx, y, rx, 1.6, mixc(C.ink, C.paper, 0.55));

// ---- Preface: the edge of the Lowlight ----------------------------------------------------------------------------------

const SPECTRUM = [[0.92, 0.32, 0.32], [0.96, 0.6, 0.25], [0.97, 0.86, 0.3], [0.45, 0.8, 0.4], [0.3, 0.72, 0.85], [0.36, 0.46, 0.86], [0.62, 0.4, 0.82]];

function edge() {
  return vignette(L => {
    const hy = 58;
    vgrad(L, 0, 0, VW, hy, hex('#cfc9e2'), hex('#f9dcc4'), 7);
    // The colour that is waiting: a spectrum laid low along the far horizon, and the sun behind it.
    glowRings(L, 268, hy - 3, 50, hex('#fff1c4'), 0.5, 6);
    ellipse(L, 268, hy - 4, 14, 12, hex('#fff6dc'));
    SPECTRUM.forEach((c, i) => rect(L, 150, hy - 20 + i * 2, 230, 2, mixc(c, hex('#f9dcc4'), 0.28)));
    glow(L, 268, hy - 6, 64, hex('#fff6dc'), 0.5, 2);
    stars(L, 0, 2, VW, 26, 20, 3, hex('#ffffff'));
    const sky = copyOf(L);
    hills(L, hy - 1, 2.5, 0.035, 0.4, hex('#7a9c5a'));
    hills(L, hy + 6, 3, 0.05, 2.2, hex('#6f9a50'));
    for (let x = 140; x < 372; x += 8 + Math.floor(hash(x, 1, 2) * 8)) crateTree(L, x, hy + 6 + Math.round(hash(x, 2, 2) * 9), 2 + (x % 3 === 0 ? 1 : 0), 5);
    hills(L, hy + 16, 2, 0.04, 0.9, hex('#6aa04a'));
    for (let x = 120; x < 372; x += 14) reeds(L, x, hy + 26 + Math.round(hash(x, 4, 1) * 18), 10, hex('#7fa04a'), x, 0.1);
    // A gray shape in the grass that has not been looked at yet.
    revealLayer(L, (x, y) => Math.max(0.1, 0.96 - Math.max(0, x - 70) / 105), 118, { tile: 16, skip: sky });
    fogVeil(L, 120, VW, hy, hy + 34, C.fogLight, 0.1, 0.6, 50);
    for (let x = 160; x < 372; x += 31) reeds(L, x + 8, 100, 15, hex('#a9aeb0'), x + 3, 0.1);
    stamp(L, creature('slatewick'), 300, 78, 1, { level: 0.3, hue: null });
    stamp(L, creature('slatewick'), 214, 86, 1, { level: 0.12, hue: null });
    // The knoll you stand on, in colour, with a signpost.
    hills(L, 82, 1.4, 0.07, 1.4, hex('#5e9a40'), { lit: hex('#a6d070'), x0: 0, x1: 150, round: 34, drop: 26 });
    speckle(L, 0, 100, 86, 104, [hex('#ffe066'), hex('#ff9fb0'), hex('#ffffff')], 26, 9);
    grassTufts(L, 0, 120, 84, 105, hex('#5e9a40'), 8, 0.05);
    stamp(L, SIGNPOST, 38, 66, 1);
    shadow(L, 82, 98, 8);
    stamp(L, TRAVELLER_BACK, 76, 76, 1);
    shadow(L, 102, 99, 6);
    stamp(L, creature('puddlekin'), 92, 84, 1);
    moth(L, 135, 52, hex('#fff6c8'));
    glow(L, 135, 52, 9, hex('#fff6c8'), 0.45, 2);
  });
}

// ---- Chapter one: the ferry at the landing -----------------------------------------------------------------------------

function ferryLanding() {
  return vignette(L => {
    const hy = 40;
    vgrad(L, 0, 0, VW, hy + 4, hex('#c4d2dc'), hex('#eef0ec'), 6);
    const sky = copyOf(L);
    hills(L, hy - 3, 2, 0.04, 0.2, hex('#7a9a60'), { x0: 190, x1: VW });
    for (let x = 200; x < 375; x += 9 + Math.floor(hash(x, 1, 4) * 6)) crateTree(L, x, hy + 4 + Math.round(hash(x, 5, 1) * 12), 2 + (x % 4 === 0 ? 1 : 0), 6);
    hills(L, hy + 18, 2, 0.06, 1.0, hex('#6a9a4a'), { x0: 200, x1: VW, round: 30, drop: 8 });
    water(L, hy + 12, VH, hex('#8fb8c8'), hex('#4a7a96'));
    ellipse(L, 288, 98, 120, 8, hex('#6a9a4a'));
    ferry(L, 10, 66);
    landing(L, 78, 63, 80, 32);
    for (let x = 210; x < 372; x += 16) reeds(L, x, 97 + Math.round(hash(x, 4, 1) * 4), 9, hex('#7fa04a'), x, 0.1);
    revealLayer(L, lampField(122, 56, 62, 0.99, 0, 0.27), 24, { tile: 16, skip: sky });
    fogVeil(L, 200, VW, hy - 4, hy + 22, C.fogLight, 0.0, 0.5, 40);
    glow(L, 124, 50, 30, hex('#fff0b0'), 0.5, 2);
    stamp(L, TEASEL, 116, 40, 1);
    stamp(L, LANTERN, 131, 38, 1);
    moth(L, 139, 33, hex('#fff6c8'));
    shadow(L, 124, 64, 7);
    stamp(L, TRAVELLER_BACK, 94, 42, 1);
    shadow(L, 100, 64, 6);
    stamp(L, creature('puddlekin'), 137, 40, 1);
    // The landing's gear: bollards and a mooring rope to the ferry, two barrels, ripples at the piles, the lantern's gold on the water, gulls.
    for (const bx of [79, 152]) { rect(L, bx, 58, 4, 5, C.woodDark); rect(L, bx - 1, 57, 6, 2, C.wood); }
    line(L, 80, 59, 60, 64, hex('#d8c090'), 1);
    for (const bx of [86]) { rect(L, bx, 55, 7, 8, C.woodDark); rect(L, bx + 1, 56, 5, 6, C.wood); rect(L, bx + 1, 58, 5, 1, C.woodDark); rect(L, bx + 1, 61, 5, 1, C.woodDark); }
    for (let i = 4; i < 80; i += 14) { rect(L, 78 + i - 3, 96, 9, 1, hex('#e6f0f4')); rect(L, 78 + i - 1, 98, 5, 1, hex('#cfe2ea')); }
    for (let k = 0; k < 7; k++) blend(L, 124 + (k % 2) * 2 - 1, 70 + k * 4, hex('#ffe9a0'), 0.85 - k * 0.1);
    for (const [gx, gy] of [[60, 14], [74, 20], [96, 10]]) { pline(L, gx - 4, gy, gx - 2, gy - 2, C.white); pline(L, gx - 2, gy - 2, gx, gy, C.white); pline(L, gx, gy, gx + 2, gy - 2, C.white); pline(L, gx + 2, gy - 2, gx + 4, gy, C.white); }
    for (let x = 6; x < 70; x += 9) rect(L, x, 78 + (x % 3), 4, 1, hex('#e6f0f4'));
  });
}

// ---- Chapter two: one place, three questions --------------------------------------------------------------------------------

/** The box of the pixels that change when the entities are taken away: where the signpost is in a frame (null when it is out of view). */
function entityBox(state, view, w, h) {
  const withAll = shoot(state, view, w, h);
  const saved = state.entities.slice();
  state.entities.length = 0;
  const without = shoot(state, view, w, h);
  state.entities.push(...saved);
  let box = null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (Math.abs(withAll.data[i] - without.data[i]) + Math.abs(withAll.data[i + 1] - without.data[i + 1]) + Math.abs(withAll.data[i + 2] - without.data[i + 2]) <= 24) continue;
    box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
  }
  return box;
}

/** A small round window showing where a camera sits against the traveller: high above, behind and above, or in her eyes. */
function cameraMedallion(out, cx, cy, view) {
  const k = 1.3;
  const at = (dx, dy) => [cx + dx * k, cy + dy * k];
  disc(out, cx, cy, 20 * k, C.cream);
  ring(out, cx, cy, 20 * k, 4, C.ember);
  rect(out, Math.round(cx - 15 * k), Math.round(cy + 10 * k), Math.round(30 * k), Math.round(5 * k), C.mossLight);
  const [fx, fy] = at(-2, 3);
  rect(out, Math.round(fx - 4), Math.round(fy + 3), 9, 11, hex('#3f62a0'));
  disc(out, fx, fy, 5, hex('#f1cc9c'));
  const [camx, camy] = view === 'topdown' ? at(-2, -13) : view === 'chase' ? at(-13, -7) : at(5, 2);
  const gold = hex('#e0902a');
  if (view === 'firstperson') line(out, camx + 4, camy, cx + 20 * k - 3, cy + 2, gold, 2);
  else line(out, camx, camy + 3, fx, fy - 4, gold, 2, 4);
  rect(out, Math.round(camx - 4), Math.round(camy - 3), 9, 6, C.ink);
  disc(out, camx + 1, camy, 2, C.gold);
}

/** Four gold corner marks round a box, as the plates mark the signpost. */
function brackets(out, x0, y0, x1, y1, c = hex('#ffc85a')) {
  const m = 5;
  const t = 5;
  for (const [px, py, sx, sy] of [[x0 - m, y0 - m, 1, 1], [x1 + m, y0 - m, -1, 1], [x0 - m, y1 + m, 1, -1], [x1 + m, y1 + m, -1, -1]]) {
    line(out, px, py, px + sx * 2 * t, py, c, 3);
    line(out, px, py, px, py + sy * 2 * t, c, 3);
  }
}

function threeWays() {
  const frames = [['from above', 'topdown'], ['from behind', 'chase'], ['through your eyes', 'firstperson']];
  return vignette(L => {
    vgrad(L, 0, 0, VW, VH, hex('#e9e2f2'), hex('#fbe9d2'), 8);
    stars(L, 0, 0, VW, 60, 30, 11, hex('#ffffff'));
    for (const [cx, cy, rx] of [[30, 6, 16], [190, 3, 20], [340, 8, 14]]) { ellipse(L, cx, cy, rx, 3, mixc(C.white, hex('#e9e2f2'), 0.15)); ellipse(L, cx + 5, cy - 2, rx * 0.55, 2.4, C.white); }
    hills(L, 84, 3, 0.03, 0.4, hex('#b8c9a0'));
    hills(L, 92, 2, 0.05, 1.7, hex('#9dbb86'));
    for (let x = 22; x < VW; x += 31 + Math.floor(hash(x, 3, 3) * 14)) leafyTree(L, x, 93, 10 + Math.round(hash(x, 4, 3) * 4));
    fence(L, 0, VW, 100, 9);
    grassTufts(L, 0, VW, 95, 104, hex('#7fa35a'), 5, 0.08);
    speckle(L, 0, VW, 94, 104, [hex('#ffffff'), hex('#ffe066'), hex('#ffb3c1')], 70, 4);
  }, out => {
    const state = setUp({ map: 'meadow', at: { x: 11, y: 19 }, angle: -Math.PI / 2, field: 0.72 });
    frames.forEach(([label, view], i) => {
      const x = 60 + i * 488;
      const y = 22;
      frameBox(out, x, y, 432, 270, { thick: 7 });
      frameBlit(out, shoot(state, view, 144, 90), x, y, 3);
      const box = entityBox(state, view, 144, 90);
      if (box) brackets(out, x + box[0] * 3, y + box[1] * 3, x + box[2] * 3 + 2, y + box[3] * 3 + 2);
      badge(out, i + 1, x + 22, y + 22, 14);
      cameraMedallion(out, x + 432 - 36, y + 38, view);
      tag(out, label, x + 216, y + 296, 3, { center: true });
    });
    // The pattern lifts and tilts: the key that steps from one view to the next, and a dotted arc across.
    for (const ax of [520, 1008]) {
      rect(out, ax - 19, 141, 40, 44, mixc(C.ink, C.paper, 0.7));
      rect(out, ax - 21, 137, 40, 44, C.ink);
      rect(out, ax - 18, 140, 34, 36, C.cream);
      centered(out, 'V', ax - 1, 148, C.ember, 3);
      for (let k = 0; k < 3; k++) disc(out, ax + k * 14 - 14, 204 - (k === 1 ? 6 : 0), 4, C.ember);
    }
    stamp(out, TEASEL, 12, 322, 4);
    stamp(out, KETTLE, 1380, 368, 4);
    ribbon(out, 'Same place. Three questions.', 740, 354, 3);
  });
}

// ---- Chapter three: ring after ring --------------------------------------------------------------------------------------------

function stairRings() {
  return vignette(L => {
    const hy = 40;
    vgrad(L, 0, 0, VW, hy + 4, hex('#a8d0ec'), hex('#f6f0d0'), 6);
    glowRings(L, 300, 20, 30, hex('#fff6c0'), 0.4, 4);
    const sky = copyOf(L);
    // The stone stands at the top of the stair on the left; the country lies below and to the right.
    hills(L, hy, 2, 0.03, 0.7, hex('#6aa04a'));
    for (let x = 90; x < 372; x += 9 + Math.floor(hash(x, 1, 6) * 9)) leafyTree(L, x, hy + 14 + Math.round(hash(x, 2, 6) * 30), 14 + Math.round(hash(x, 3, 6) * 10));
    for (const hx of [150, 250, 330]) hut(L, hx, hy + 34, { smoke: true, lit: true });
    rect(L, 0, hy + 12, VW, VH - hy - 12, hex('#79ae52'));
    for (let i = 0; i < 9; i++) rect(L, 0, hy + 14 + i * 8, VW, 3, i % 2 ? hex('#6aa04a') : hex('#86b85c'));
    // A road finds its colour.
    for (let x = 80; x < VW; x++) { const yy = Math.round(hy + 34 + Math.sin(x * 0.03) * 8 + (x - 80) * 0.05); rect(L, x, yy, 1, 6, hex('#c9a874')); }
    water(L, 86, 105, hex('#7ab4d0'), hex('#4f86a8'));
    steps(L, 4, 82, 5, 14, 4);
    revealLayer(L, STAIR_LAMP, 112, { tile: 16, skip: sky });
    slab(L, 44, 56, 26);
    glow(L, 44, 50, 34, hex('#fff0b0'), 0.55, 2);
    // Ring after ring: dotted contours round the stone, one for each stage the light reaches, drawn flat on the ground.
    for (const { radius: rx } of stairRings_()) {
      for (let a = 0; a < 360; a += 0.6) {
        const px = Math.round(44 + Math.cos((a * Math.PI) / 180) * rx);
        const py = Math.round(63 + Math.sin((a * Math.PI) / 180) * rx * 0.2);
        if (px < 58 || px >= VW || py < 62) continue;
        blend(L, px, py, C.ink, 0.5);
      }
    }
    // Moss and cracks on the stair, flowers by the stone, footprints climbing, birds and clouds.
    speckle(L, 4, 54, 62, 100, [hex('#6f8f4a'), hex('#8aa860'), C.stoneDark], 34, 6);
    speckle(L, 26, 70, 56, 66, [hex('#ffffff'), hex('#ffe066'), hex('#ffb3c1')], 12, 7);
    for (let i = 0; i < 5; i++) { rect(L, 12 + i * 10, 84 - i * 4 - 3, 2, 1, C.stoneDark); rect(L, 15 + i * 10, 84 - i * 4 - 5, 2, 1, C.stoneDark); }
    for (const [bx, by] of [[200, 12], [212, 17], [226, 10], [120, 22]]) { pline(L, bx - 3, by - 1, bx, by, C.ink); pline(L, bx, by, bx + 3, by - 1, C.ink); }
    for (const [cx, cy, rx] of [[110, 10, 14], [230, 22, 18], [350, 8, 12]]) { ellipse(L, cx, cy, rx, 2.6, hex('#ffffff')); ellipse(L, cx + 4, cy - 2, rx * 0.5, 2, hex('#ffffff')); }
    stamp(L, TRAVELLER_BACK, 33, 29, 1);
    stamp(L, LANTERN, 50, 46, 1);
    stamp(L, TEASEL, 74, 62, 1, { flip: true });
    shadow(L, 82, 87, 6);
    moth(L, 56, 44, hex('#fff6c8'));
  }, out => {
    // Each ring is named where the lamp's field falls below the start of a stage.
    stairRings_().forEach(({ name, radius }, i) => tag(out, name, Math.round((44 + Math.cos(0.7) * radius) * VS) + (i === 0 ? 100 : 0), Math.round((63 + Math.sin(0.7) * radius * 0.2) * VS) + 18, 2, { center: true }));
  });
}

/** The lamp's field at the stone on the stair: full at the stone, falling to a floor at its radius, in ten steps. */
const STAIR_LAMP = lampField(44, 60, 170, 1, 10, 0.27);

/** The rings the lamp's field makes: for each stage start above the field's floor (Metallic, Spectrum, Mono), the distance from the stone, in cells, where the field first falls below it. */
function stairRings_() {
  return REVEAL_STAGES.filter(st => st.name !== 'unseen').reverse().map(st => {
    const start = DEFAULT_TUNING.stages[st.name];
    let radius = 0;
    while (44 + radius < VW && STAIR_LAMP(44 + radius, 60) >= start) radius++;
    return { name: st.name, radius };
  }).filter(r => r.radius > 0 && 44 + r.radius < VW);
}

// ---- Chapter four: something in the sedge --------------------------------------------------------------------------------------

function sedge() {
  return vignette(L => {
    const hy = 46;
    vgrad(L, 0, 0, VW, hy + 6, hex('#d3d8dc'), hex('#f0eee8'), 6);
    const sky = copyOf(L);
    hills(L, hy, 2, 0.03, 0.2, hex('#8aa860'));
    hills(L, hy + 10, 2.5, 0.05, 2.0, hex('#7ea255'));
    rect(L, 0, hy + 22, VW, VH, hex('#74a04c'));
    for (let x = 0; x < VW; x += 6) reeds(L, x + 2, hy + 24 + Math.round(hash(x, 1, 8) * 22), 13 + Math.round(hash(x, 2, 8) * 7), hex('#86a850'), x, 0.1);
    revealLayer(L, (x, y) => (x < 150 ? 0.95 : Math.max(0.05, 0.95 - (x - 150) / 140)), 96, { tile: 16, skip: sky });
    fogVeil(L, 200, VW, hy - 6, hy + 30, C.fogLight, 0.0, 0.7, 60);
    // Far right: the gray shape lifts its head above the reeds.
    stamp(L, creature('slatewick'), 292, 40, 2, { level: 0.12, hue: null, mistExtra: -0.5 });
    for (const ex of [308, 318]) { rect(L, ex, 68, 3, 3, C.white); rect(L, ex + 1, 69, 2, 2, C.ink); }
    reedBed(L, 270, 375, 92, 20, hex('#aeb3b4'), 5, 7);
    reedBed(L, 0, 375, 103, 16, hex('#5d8a3a'), 9, 6);
    // Teasel behind, the traveller and the little companion at the heel.
    stamp(L, TEASEL, 18, 66, 1);
    stamp(L, LANTERN, 33, 66, 1);
    shadow(L, 26, 91, 7);
    stamp(L, TRAVELLER_BACK, 112, 66, 1);
    shadow(L, 118, 91, 6);
    stamp(L, creature('puddlekin'), 138, 69, 1);
    glow(L, 28, 70, 14, hex('#fff0b0'), 0.35, 2);
  }, out => {
    tag(out, '?', 1240, 150, 6, { center: true, rim: C.ember });
  });
}

// ---- Chapter five: the reeds part -----------------------------------------------------------------------------------------------

function meadowBattle() {
  return vignette(L => {
    const hy = 40;
    vgrad(L, 0, 0, VW, hy + 6, hex('#cfd6dc'), hex('#efece4'), 6);
    const sky = copyOf(L);
    hills(L, hy, 2, 0.03, 1.2, hex('#8aa860'));
    rect(L, 0, hy + 12, VW, VH, hex('#74a04c'));
    reedBed(L, 0, VW, 100, 24, hex('#6f9a44'), 11, 5);
    revealLayer(L, (x, y) => (x < 140 ? 0.95 : x > 230 ? 0.06 : 0.95 - (x - 140) / 100), 100, { tile: 16, skip: sky });
    fogVeil(L, 150, VW, hy - 6, hy + 40, C.fogLight, 0.0, 0.65, 60);
    stamp(L, creature('slatewick'), 270, 50, 2, { level: 0.1, hue: null, mistExtra: -0.5 });
    for (const ex of [287, 297]) { rect(L, ex, 74, 3, 4, C.white); rect(L, ex + 1, 75, 2, 3, C.ink); }
    shadow(L, 294, 99, 20);
    // The reeds part around the gray shape: tall stalks leaning away on either side.
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const base = 296 + side * (24 + (i >> 1) * 6);
      reeds(L, base, 100, 26 + (i % 3) * 3, side < 0 ? hex('#6a9442') : hex('#b0b4b4'), i + 3, side * 0.5);
    }
    // Your companion steps forward; the traveller holds still; Teasel waits with the lens.
    stamp(L, creature('puddlekin'), 178, 52, 2);
    shadow(L, 202, 99, 14);
    stamp(L, TRAVELLER_BACK, 120, 66, 1);
    shadow(L, 126, 92, 6);
    stamp(L, TEASEL, 40, 66, 1);
    shadow(L, 48, 92, 7);
    disc(L, 36, 78, 5, C.brass);
    disc(L, 36, 78, 3.4, hex('#cfeaf4'));
    glow(L, 36, 78, 10, hex('#e8f8ff'), 0.4, 2);
  }, out => {
    // The sudden hush: a few ink strokes round the foe, like a held breath.
    for (const [x1, y1, x2, y2] of [[1000, 150, 1030, 130], [1160, 130, 1170, 100], [1260, 130, 1262, 96], [1350, 150, 1380, 128]]) line(out, x1, y1, x2, y2, C.ember, 4);
  });
}

// ---- Chapter six: the crossing and the hearth ----------------------------------------------------------------------------------

const DROVER = folk({ hat: 'wide', hatColour: '#7a5a2c', coat: '#3f6f48', trim: '#d9b050', skin: '#e8b88a', hair: '#8a5a30' });
const AMBROSE = folk({ hat: 'cap', hatColour: '#2f4f7a', coat: '#e0b83a', trim: '#8a6a1a', skin: '#e0a878', beard: '#d8d4cc' });
const WINCH_WOMAN = folk({ hat: 'shawl', hatColour: '#8a4a8a', coat: '#6a4a8a', trim: '#e8d8a0', skin: '#c88a5a' });
const GREEN_TRAVELLER = folk({ hat: 'bare', hair: '#3a2a1a', coat: '#4d6fa8', trim: '#e0b050', skin: '#9ccf8a' });

function crossing() {
  return vignette(L => {
    // Left: the lane at dusk; right: the hearth.
    vgrad(L, 0, 0, 205, 60, hex('#6a5a9a'), hex('#f2a860'), 8);
    stars(L, 0, 0, 205, 24, 12, 21, hex('#fff6dc'));
    ellipse(L, 160, 52, 28, 18, hex('#ffd890'));
    hills(L, 54, 2.5, 0.05, 0.3, hex('#4a4a6a'), { x1: 205, x0: 0 });
    rect(L, 0, 62, 205, 44, hex('#5a7a46'));
    // The lane runs away down the middle.
    for (let y = 62; y < 105; y++) { const t = (y - 62) / 43; rect(L, Math.round(102 - 16 - t * 42), y, Math.round(32 + t * 84), 1, hex('#c4a474')); }
    fence(L, 4, 60, 76);
    fence(L, 150, 202, 76);
    stamp(L, SIGNPOST, 168, 56, 1);
    stamp(L, DROVER, 64, 56, 2);
    // Her crook, planted like a flag.
    rect(L, 98, 40, 2, 62, C.woodDark);
    rect(L, 94, 38, 6, 2, C.woodDark);
    rect(L, 93, 40, 2, 3, C.woodDark);
    shadow(L, 76, 101, 14);
    stamp(L, creature('emberpup'), 120, 56, 2, { flip: true });
    shadow(L, 144, 101, 14);
    // The hearth: stone chimney breast, a low fire, a bed.
    rect(L, 205, 0, 170, VH, hex('#7a5a40'));
    for (let x = 205; x < 375; x += 6) rect(L, x, 0, 1, VH, hex('#6a4a30'));
    rect(L, 246, 28, 78, 78, C.stoneDark);
    for (let r = 0; r < 9; r++) for (let i = 0; i < 80; i += 11) rect(L, 246 + ((i + (r % 2) * 5) % 70), 30 + r * 8, 10, 6, mixc(C.stone, C.stoneLight, hash(i, r, 3) * 0.7));
    rect(L, 258, 52, 54, 54, hex('#241810'));
    glow(L, 285, 92, 52, hex('#ff9a3c'), 0.55, 2);
    for (const [fx, fh] of [[274, 22], [284, 30], [294, 24]]) { ellipse(L, fx + 4, 102 - fh / 2, 5, fh / 2, hex('#ff8a2c')); ellipse(L, fx + 4, 104 - fh / 3, 3, fh / 3, hex('#ffd860')); }
    rect(L, 262, 102, 46, 4, C.woodDark);
    // A pot over the fire, and a bowl in Teasel's hands.
    rect(L, 276, 58, 18, 2, C.ink);
    rect(L, 272, 60, 26, 14, hex('#3a3a44'));
    rect(L, 274, 61, 22, 4, hex('#5a5a66'));
    for (let i = 0; i < 4; i++) ellipse(L, 284 + Math.sin(i) * 3, 52 - i * 4, 2.4 + i * 0.4, 2, mixc(C.fogLight, C.white, 0.2));
    // The bed with its patchwork blanket, and the traveller's head on the pillow.
    rect(L, 214, 80, 54, 22, hex('#c0584a'));
    for (let y = 0; y < 22; y += 5) for (let x = 0; x < 54; x += 6) rect(L, 214 + x, 80 + y, 5, 4, [hex('#e8b84a'), hex('#5a9ac0'), hex('#8ab05a'), hex('#c0584a')][(x / 6 + y / 5) % 4 | 0]);
    ellipse(L, 222, 78, 9, 5, C.cream);
    ellipse(L, 222, 76, 5, 4, hex('#f1cc9c'));
    stamp(L, TEASEL, 328, 52, 2);
    ellipse(L, 322, 92, 9, 4, hex('#e8d8b0'));
    ellipse(L, 322, 90, 7, 2.4, hex('#d8a050'));
    for (let i = 0; i < 3; i++) ellipse(L, 322 + Math.sin(i * 2) * 3, 84 - i * 4, 2 + i * 0.4, 1.6, mixc(C.fogLight, C.white, 0.2));
    glow(L, 322, 92, 30, hex('#ffc070'), 0.3, 2);
  }, out => {
    // The torn seam between the lane and the hearth.
    for (let y = 0; y < out.height; y++) rect(out, 820 + Math.round(Math.sin(y * 0.09) * 5 + Math.sin(y * 0.31) * 2), y, 6, 1, C.paper);
  });
}

// ---- Chapter seven: two gifts at the foot of the stair --------------------------------------------------------------------

function gifts() {
  return vignette(L => {
    const hy = 48;
    vgrad(L, 0, 0, VW, hy + 4, hex('#e8d8f0'), hex('#fde8c8'), 6);
    stars(L, 0, 0, VW, 36, 14, 17, C.white);
    hills(L, hy, 3, 0.03, 0.9, hex('#8ab070'));
    rect(L, 0, hy + 14, VW, 60, hex('#7aa856'));
    grassTufts(L, 0, VW, hy + 14, VH, hex('#7aa856'), 3, 0.05);
    steps(L, 214, 100, 6, 20, 5);
    lampPost(L, 190, 95, 30, true);
    glow(L, 190, 66, 28, hex('#ffe9a0'), 0.45, 2);
    // Teasel, large, holds out her hand; the traveller's hands are cupped below.
    stamp(L, TEASEL, 70, 27, 3);
    rect(L, 112, 80, 14, 9, hex('#a4502a'));
    rect(L, 112, 88, 14, 2, hex('#763820'));
    ellipse(L, 130, 86, 6, 5, hex('#f3d2a6'));
    ellipse(L, 133, 84, 3, 2, hex('#f9e4c4'));
    stamp(L, FLASK, 132, 72, 3);
    stamp(L, GLASS, 168, 74, 2);
    glow(L, 177, 80, 14, hex('#ffffff'), 0.55, 2);
    for (const [sx, sy] of [[160, 72], [196, 76], [170, 66]]) { blend(L, sx, sy, C.white, 1); blend(L, sx - 1, sy, C.white, 0.6); blend(L, sx + 1, sy, C.white, 0.6); blend(L, sx, sy - 1, C.white, 0.6); blend(L, sx, sy + 1, C.white, 0.6); }
    stamp(L, TRAVELLER_BACK, 262, 50, 2);
    shadow(L, 278, 103, 12);
    stamp(L, creature('kettleback'), 322, 66, 1);
  });
}

// ---- Chapter eight: the lens -------------------------------------------------------------------------------------------------

/** A room of the lamp-hut: plank walls, a floor, a window, hooks and a shelf. */
function hutRoom(L, { window: win = true, night = false } = {}) {
  const wall = night ? hex('#5a4030') : hex('#9a6a40');
  rect(L, 0, 0, VW, 80, wall);
  for (let x = 0; x < VW; x += 9) { rect(L, x, 0, 1, 80, mixc(wall, C.black, 0.25)); rect(L, x + 3, 0, 1, 80, mixc(wall, C.white, 0.08)); }
  rect(L, 0, 80, VW, 25, night ? hex('#3a2616') : hex('#7a4e2c'));
  for (let x = 0; x < VW; x += 22) rect(L, x, 80, 1, 25, mixc(C.woodDark, C.black, 0.2));
  rect(L, 0, 80, VW, 2, C.woodDark);
  if (win) {
    rect(L, 14, 14, 38, 38, C.woodDark);
    vgrad(L, 17, 17, 32, 32, night ? hex('#1c2250') : hex('#d8dee0'), night ? hex('#3a3a70') : hex('#eceae4'), 4);
    rect(L, 32, 17, 2, 32, C.woodDark);
    rect(L, 17, 32, 32, 2, C.woodDark);
  }
}

function lens() {
  return vignette(L => {
    hutRoom(L);
    // A shelf with the kettle, the key and a bell; a lantern hung from a beam.
    rect(L, 300, 40, 70, 3, C.woodDark);
    stamp(L, KETTLE, 304, 30, 1);
    stamp(L, KEY, 336, 33, 1);
    stamp(L, BELL, 352, 28, 1);
    glow(L, 240, 26, 40, hex('#ffd890'), 0.25, 2);
    rect(L, 239, 0, 1, 14, C.ink);
    stamp(L, LANTERN, 236, 14, 1);
    for (let x = 18; x < 50; x += 7) crateTree(L, x + 3, 44, 1, 3);
    stamp(L, TEASEL, 98, 54, 1);
    shadow(L, 106, 80, 8);
  }, out => {
    // The lens: a brass ring around a glass, and in it the real first-person view with its display, at the moment the player first lifts it.
    const state = setUp({ map: 'meadow', at: { x: 11, y: 19 }, angle: -Math.PI / 2, view: 'firstperson', field: (x, y) => Math.max(0.04, 0.62 - Math.hypot(x - 11, y - 19) * 0.09) });
    const fp = shoot(state, 'firstperson', 132, 132, { hud: true });
    const cx = 700;
    const cy = 208;
    const r = 188;
    // The glass: a pale misted disc, with the square of the view set in it, then the brass round both.
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      if (d > r) continue;
      blend(out, cx + x, cy + y, mixc(hex('#dfe8ea'), hex('#b8c8cc'), d / r), 1);
    }
    const side = 132 * 2;
    for (let y = 0; y < 132; y++) for (let x = 0; x < 132; x++) {
      const i = (y * 132 + x) * 4;
      rect(out, cx - side / 2 + x * 2, cy - side / 2 + y * 2, 2, 2, [fp.data[i] / 255, fp.data[i + 1] / 255, fp.data[i + 2] / 255]);
    }
    ring(out, cx, cy, r + 8, 18, C.brassDark);
    ring(out, cx, cy, r + 8, 12, C.brass);
    ring(out, cx, cy, r + 14, 3, mixc(C.brass, C.white, 0.5));
    // A pale glint across the glass.
    for (let k = 0; k < 3; k++) line(out, cx - 150 + k * 12, cy - 70 + k * 3, cx - 90 + k * 12, cy - 140 + k * 3, C.white, 3 + k, 0);
    // The handle runs down to Teasel's hand.
    line(out, cx - 120, cy + 140, 470, 330, C.brassDark, 22);
    line(out, cx - 120, cy + 140, 470, 330, C.brass, 14);
    disc(out, 470, 330, 16, hex('#f3d2a6'));
  });
}

// ---- Chapter nine: the card pinned inside the door ------------------------------------------------------------------------

function card() {
  return vignette(L => {
    const wood = hex('#a07448');
    rect(L, 0, 0, VW, VH, wood);
    for (let x = 0; x < VW; x += 19) { rect(L, x, 0, 2, VH, mixc(wood, C.black, 0.3)); rect(L, x + 2, 0, 1, VH, mixc(wood, C.white, 0.1)); }
    for (let i = 0; i < 60; i++) rect(L, Math.floor(hash(i, 1, 4) * VW), Math.floor(hash(i, 2, 4) * VH), 1 + Math.floor(hash(i, 3, 4) * 3), 1, mixc(wood, C.black, 0.25));
    rect(L, 0, 0, VW, 4, C.woodDark);
    stamp(L, TEASEL, 328, 60, 2 - 1);
    // Hinges and a latch.
    rect(L, 4, 20, 26, 5, C.ink);
    rect(L, 4, 74, 26, 5, C.ink);
    disc(L, 345, 44, 3, C.brass);
  }, out => {
    const cardAt = (x, y, w, h, tilt = 0) => {
      rect(out, x + 8, y + 10, w, h, mixc(C.ink, hex('#a07448'), 0.7));
      rect(out, x, y, w, h, C.cream);
      rect(out, x + 4, y + 4, w - 8, h - 8, mixc(C.cream, C.paper2, 0.5));
      for (let k = 0; k < 40; k++) blend(out, x + 8 + Math.floor(hash(k, 1, 6) * (w - 16)), y + 8 + Math.floor(hash(k, 2, 6) * (h - 16)), C.inkSoft, 0.15);
      // Worn corners and a crease.
      line(out, x + w * 0.5, y + 4, x + w * 0.5, y + h - 4, C.paper2, 3);
      line(out, x + 4, y + h * 0.55, x + w - 4, y + h * 0.55, C.paper2, 2);
      disc(out, x + w - 4, y + 4, 8, hex('#a07448'));
    };
    // The first card: a hand with its fingers marked for walking.
    cardAt(330, 40, 360, 330);
    text(out, 'walk', 352, 58, C.ember, 4);
    const hand = hex('#f1cc9c');
    rect(out, 400, 220, 220, 110, hand);
    ellipse(out, 510, 330, 110, 20, hand);
    for (const [fx, label, fh] of [[404, 'A', 130], [450, 'W', 160], [496, 'S', 150], [542, 'D', 130]]) {
      rect(out, fx, 330 - fh - 60, 38, fh, hand);
      ellipse(out, fx + 19, 330 - fh - 60, 19, 14, hand);
      rect(out, fx + 36, 330 - fh - 60, 2, fh, mixc(hand, C.ink, 0.3));
      tag(out, label, fx + 19, 330 - fh - 100, 3, { center: true });
    }
    ellipse(out, 622, 280, 24, 38, hand);
    // The second card: a thumb on a glass.
    cardAt(770, 40, 360, 330);
    text(out, 'tap', 792, 58, C.ember, 4);
    rect(out, 810, 104, 290, 250, C.ink);
    rect(out, 820, 114, 270, 230, hex('#cfe6f0'));
    // The touch buttons stack up the right edge, Switch view at the foot; a floating pad sits where a thumb landed on the left.
    [['Menu', 120], ['Back', 168], ['OK', 216], ['Switch view', 288]].forEach(([label, by]) => {
      const w = label === 'Switch view' ? 150 : 96;
      rect(out, 1080 - w, by, w, 40, label === 'OK' ? C.ember : C.cream);
      frameRect(out, 1080 - w, by, w, 40, C.ink, 2);
      centered(out, label, 1080 - w / 2, by + 12, label === 'OK' ? C.cream : C.ink, 2);
    });
    ring(out, 905, 270, 44, 4, mixc(C.ink, hex('#cfe6f0'), 0.6));
    disc(out, 905, 270, 20, mixc(C.ink, hex('#cfe6f0'), 0.5));
    disc(out, 990, 252, 14, hex('#f1cc9c'));
    ring(out, 990, 252, 26, 3, C.ember);
    // The pin that holds them, and Teasel's hand.
    for (const px of [352, 748, 792, 1108]) { disc(out, px, 62, 11, C.ember); disc(out, px - 3, 59, 4, hex('#f4a070')); }
    ring(out, 1188, 330, 22, 4, mixc(C.woodDark, hex('#a07448'), 0.55));
    // Tape at the corners, folded and worn at the edges.
    for (const [tx, ty, w] of [[326, 36, 44], [650, 340, 44], [766, 340, 44], [1090, 36, 44]]) {
      rect(out, tx, ty, w, 18, mixc(hex('#f4e8b0'), hex('#a07448'), 0.12));
      rect(out, tx, ty, w, 2, hex('#fff6c8'));
    }
    // The way a hand walks: a dotted arrow from each marked finger toward the top of the picture.
    for (const fx of [423, 469, 515, 561]) for (let k = 0; k < 3; k++) disc(out, fx, 196 - k * 14, 3, hex('#d9503c'));
    // A hanging lantern, lit, on a hook beside the first card; a bell on a cord beside Teasel.
    line(out, 168, 8, 168, 92, C.ink, 3);
    glow(out, 168, 150, 110, hex('#ffd870'), 0.5, 2);
    stamp(out, LANTERN, 168 - 28, 88, 8);
    rect(out, 160, 4, 16, 10, C.ink);
    line(out, 1236, 8, 1236, 100, C.ink, 3);
    stamp(out, BELL, 1236 - 24, 98, 4);
    rect(out, 1212, 150, 48, 4, C.brassDark);
    // Boot scraper and the nails that hold the straps.
    for (const [nx, ny] of [[30, 38], [70, 38], [30, 316], [70, 316], [1260, 38], [1260, 316]]) { disc(out, nx, ny, 5, C.ink); disc(out, nx - 1, ny - 1, 2, hex('#6a6a72')); }
  });
}

// ---- Chapter ten: the ferry deck -----------------------------------------------------------------------------------------------

function deck() {
  return vignette(L => {
    const hy = 40;
    vgrad(L, 0, 0, VW, hy, hex('#8cc6ee'), hex('#e6f4fc'), 7);
    for (const [cx, cy, rx] of [[70, 14, 22], [160, 22, 16], [290, 10, 26]]) { ellipse(L, cx, cy, rx, 4, C.white); ellipse(L, cx - 4, cy - 3, rx * 0.6, 3, C.white); }
    vgrad(L, 0, hy, VW, 34, hex('#4f95c6'), hex('#2f6ea4'), 6);
    for (let y = hy + 2; y < hy + 34; y += 3) for (let x = 0; x < VW; x++) if (hash(x >> 1, y, 9) > 0.9) blend(L, x, y, hex('#bfe0f2'), 0.9);
    // A steady horizon line.
    rect(L, 0, hy, VW, 1, hex('#e6f4fc'));
    // A far landing with five posts, each notched in its own pattern: one for every stage of the shore.
    rect(L, 140, hy - 4, 170, 4, hex('#c9b080'));
    for (let i = 0; i < 5; i++) {
      const px = 152 + i * 34;
      rect(L, px, hy - 16, 4, 14, C.woodDark);
      rect(L, px + 1, hy - 15, 2, 12, C.woodLight);
      if (i === 1) rect(L, px, hy - 9, 4, 1, C.ink);
      if (i === 2) { rect(L, px, hy - 12, 4, 1, C.ink); rect(L, px, hy - 7, 4, 1, C.ink); }
      if (i === 3) for (let k = 0; k < 4; k++) blend(L, px + (k % 2) * 2, hy - 14 + k * 3, C.ink, 1);
      if (i === 4) for (let k = 0; k < 6; k++) rect(L, px + 1, hy - 15 + k * 2, 2, 1, i === 4 && k % 2 ? C.ink : C.goldDeep);
    }
    // Buoys, red and green.
    for (const [bx, bc] of [[100, hex('#d94a3c')], [140, hex('#3aa05c')], [330, hex('#d94a3c')]]) { ellipse(L, bx, hy + 14, 4, 5, bc); rect(L, bx - 4, hy + 15, 8, 1, C.white); ellipse(L, bx, hy + 20, 6, 1.4, hex('#bfe0f2')); }
    // The deck and its rail.
    rect(L, 0, 70, VW, 35, hex('#a8794c'));
    for (let x = 0; x < VW; x += 14) rect(L, x, 70, 1, 35, C.woodDark);
    for (let y = 74; y < 105; y += 9) rect(L, 0, y, VW, 1, mixc(C.woodDark, hex('#a8794c'), 0.5));
    rect(L, 0, 66, VW, 4, C.woodDark);
    for (let x = 6; x < VW; x += 24) rect(L, x, 56, 3, 12, C.woodDark);
    rect(L, 0, 56, VW, 2, C.woodDark);
    // A winch with its rope.
    rect(L, 224, 70, 6, 22, C.woodDark);
    rect(L, 256, 70, 6, 22, C.woodDark);
    ellipse(L, 243, 78, 18, 7, C.woodLight);
    rect(L, 226, 74, 34, 8, C.woodLight);
    for (let x = 228; x < 258; x += 3) rect(L, x, 74, 1, 8, C.woodDark);
    line(L, 262, 78, 300, 92, hex('#d8c090'), 2);
    // Wave crests on the sea, gulls overhead, a far sail, and a flag on the far landing.
    for (let i = 0; i < 26; i++) {
      const wx = Math.floor(hash(i, 1, 12) * (VW - 6));
      const wy = hy + 4 + Math.floor(hash(i, 2, 12) * 26);
      rect(L, wx, wy, 3, 1, hex('#f2fafc'));
      rect(L, wx + 1, wy - 1, 1, 1, hex('#f2fafc'));
    }
    for (const [gx, gy] of [[34, 20], [48, 26], [238, 12], [330, 30]]) { pline(L, gx - 4, gy, gx - 2, gy - 2, C.white); pline(L, gx - 2, gy - 2, gx, gy, C.white); pline(L, gx, gy, gx + 2, gy - 2, C.white); pline(L, gx + 2, gy - 2, gx + 4, gy, C.white); }
    rect(L, 203, hy + 10, 9, 2, C.woodDark);
    for (let i = 0; i < 8; i++) rect(L, 205, hy + 2 + i, 1 + Math.min(i, 5), 1, hex('#f7f2e4'));
    rect(L, 296, hy - 26, 1, 22, C.woodDark);
    rect(L, 297, hy - 26, 9, 5, hex('#d94a3c'));
    rect(L, 297, hy - 22, 6, 1, hex('#d94a3c'));
    // The folk.
    stamp(L, GREEN_TRAVELLER, 14, 56, 2);
    shadow(L, 26, 101, 11);
    stamp(L, TEASEL, 66, 52, 2);
    rect(L, 100, 80, 10, 9, hex('#c8a060'));
    rect(L, 101, 81, 8, 2, hex('#e6c88a'));
    shadow(L, 82, 101, 11);
    stamp(L, WINCH_WOMAN, 204, 56, 2);
    shadow(L, 216, 101, 11);
    stamp(L, AMBROSE, 318, 56, 2);
    shadow(L, 330, 101, 11);
    rect(L, 338, 82, 3, 14, C.woodDark);
    // The ginger itself: knobbly roots on the crate, a steaming cup beside it, and a lifebelt and two lamps on the rail.
    for (const [gx, gy, gw] of [[101, 77, 4], [105, 78, 5], [108, 76, 3]]) { ellipse(L, gx + gw / 2, gy + 1, gw / 2 + 0.5, 1.6, hex('#d9a860')); rect(L, gx + 1, gy + 1, 1, 1, hex('#a87a38')); }
    rect(L, 114, 83, 6, 7, hex('#f4ede0'));
    rect(L, 120, 85, 2, 3, hex('#f4ede0'));
    rect(L, 115, 84, 4, 1, hex('#b8803c'));
    for (const [sx, sy] of [[116, 80], [118, 78], [116, 76]]) rect(L, sx, sy, 1, 2, hex('#ffffff'));
    ring(L, 188, 63, 6, 3, hex('#d94a3c'));
    for (const [bx, by] of [[188, 57], [188, 69], [182, 63], [194, 63]]) rect(L, bx - 1, by - 1, 3, 3, C.white);
    for (const lx of [150, 270]) {
      rect(L, lx, 46, 3, 10, C.woodDark);
      glow(L, lx + 1, 50, 14, hex('#ffd870'), 0.35, 2);
      stamp(L, LANTERN, lx - 2, 38, 1);
    }
  }, out => {
    // Ginger passes from hand to hand: a few small gold sparks.
    for (const [x, y] of [[420, 330], [438, 322], [454, 338]]) { disc(out, x, y, 4, hex('#e8b04a')); }
  });
}

// ---- Chapter eleven: dusk, and the morning after -----------------------------------------------------------------------------------

function morning() {
  return vignette(L => {
    // Left: the hut at dusk, the kettle set down. Right: the same hut in the morning, the lantern still in its window.
    hutRoom(L, { night: true });
    rect(L, 0, 0, 187, 105, hex('#2a1e18'));
    rect(L, 0, 0, 187, 80, hex('#5a4030'));
    for (let x = 0; x < 187; x += 9) { rect(L, x, 0, 1, 80, hex('#43301f')); }
    rect(L, 0, 80, 187, 25, hex('#3a2616'));
    rect(L, 0, 80, 187, 2, C.woodDark);
    // The window at dusk: indigo with a moon, and the lantern glowing in it.
    rect(L, 20, 14, 44, 40, C.woodDark);
    vgrad(L, 23, 17, 38, 34, hex('#1c2250'), hex('#4a4a88'), 4);
    ellipse(L, 52, 26, 4, 4, hex('#fff0c0'));
    stars(L, 23, 17, 38, 20, 6, 8, C.white);
    rect(L, 41, 17, 2, 34, C.woodDark);
    rect(L, 23, 34, 38, 2, C.woodDark);
    stamp(L, LANTERN, 38, 48, 1);
    glow(L, 42, 56, 26, hex('#5fd0c0'), 0.35, 2);
    // The stove and the kettle.
    rect(L, 96, 56, 52, 30, C.stoneDark);
    rect(L, 100, 62, 44, 22, hex('#241810'));
    glow(L, 122, 78, 40, hex('#ff9a3c'), 0.5, 2);
    ellipse(L, 118, 80, 5, 7, hex('#ff8a2c'));
    ellipse(L, 126, 80, 4, 5, hex('#ffd860'));
    stamp(L, KETTLE, 108, 44, 1);
    for (let i = 0; i < 4; i++) ellipse(L, 112 + Math.sin(i * 1.7) * 3, 36 - i * 5, 2.2 + i * 0.5, 1.8, mixc(C.fogLight, C.white, 0.2));
    stamp(L, TEASEL, 150, 54, 1, { flip: true });
    shadow(L, 158, 80, 8);
    // Right: the morning.
    vgrad(L, 187, 0, VW - 187, 66, hex('#8ec8ee'), hex('#fdecc8'), 7);
    ellipse(L, 340, 40, 12, 12, hex('#fff2b8'));
    glow(L, 340, 40, 44, hex('#fff2b8'), 0.4, 2);
    hills(L, 62, 2.5, 0.04, 0.6, hex('#8ab070'), { x0: 187, x1: VW });
    rect(L, 187, 72, VW - 187, 34, hex('#6aa04a'));
    grassTufts(L, 187, VW, 72, 105, hex('#6aa04a'), 2, 0.06);
    hut(L, 200, 92, { lit: true });
    stamp(L, LANTERN, 228, 74, 1);
    glow(L, 232, 80, 18, hex('#5fd0c0'), 0.4, 2);
    stamp(L, TEASEL, 262, 66, 1);
    shadow(L, 270, 92, 7);
    stamp(L, TRAVELLER, 312, 66, 1, { flip: true });
    shadow(L, 320, 92, 7);
    speckle(L, 187, VW, 94, 105, [hex('#ffe066'), hex('#ff9fb0'), C.white], 18, 3);
  }, out => {
    for (let y = 0; y < out.height; y++) rect(out, 748 + Math.round(Math.sin(y * 0.07) * 4), y, 5, 1, C.paper);
  });
}

// ---- Chapter twelve: the wall of maps -------------------------------------------------------------------------------------------

function wall() {
  return vignette(L => {
    const plaster = hex('#efe0c2');
    rect(L, 0, 0, VW, VH, plaster);
    for (let i = 0; i < 220; i++) blend(L, Math.floor(hash(i, 1, 2) * VW), Math.floor(hash(i, 2, 2) * VH), hex('#d8c298'), 0.7);
    rect(L, 0, 92, VW, 13, hex('#7a4e2c'));
    rect(L, 0, 90, VW, 2, C.woodDark);
    const pencil = hex('#5a5a62');
    // Pencilled outlines of places: the stair, the sound, the sedge, the crossing, and more.
    const doodle = {
      stair: (x, y) => { for (let i = 0; i < 6; i++) { line(L, x + i * 5, y + 24 - i * 4, x + i * 5 + 5, y + 24 - i * 4, pencil, 1); line(L, x + i * 5 + 5, y + 24 - i * 4, x + i * 5 + 5, y + 20 - i * 4, pencil, 1); } },
      sound: (x, y) => { for (let r = 0; r < 4; r++) for (let i = 0; i < 28; i++) blend(L, x + i, Math.round(y + 6 + r * 6 + Math.sin(i * 0.5 + r) * 2), pencil, 1); },
      sedge: (x, y) => { for (let i = 0; i < 9; i++) { const bx = x + i * 3; line(L, bx, y + 26, bx + (i % 3) - 1, y + 8 + (i % 4) * 2, pencil, 1); } },
      crossing: (x, y) => { line(L, x, y + 14, x + 30, y + 14, pencil, 1); line(L, x + 15, y, x + 15, y + 28, pencil, 1); line(L, x + 22, y + 4, x + 22, y + 22, pencil, 1); disc(L, x + 22, y + 3, 2, pencil); },
    };
    const sheet = (x, y, w, h) => { rect(L, x + 2, y + 2, w, h, hex('#d8c298')); rect(L, x, y, w, h, hex('#f8eed8')); rect(L, x, y, w, 1, hex('#cdb98e')); rect(L, x, y + h - 1, w, 1, hex('#cdb98e')); rect(L, x, y, 1, h, hex('#cdb98e')); rect(L, x + w - 1, y, 1, h, hex('#cdb98e')); };
    [['stair', 20, 14], ['sound', 90, 20], ['sedge', 150, 12], ['crossing', 210, 22]].forEach(([k, x, y], i) => { sheet(x - 6, y - 6, 48, 46); doodle[k](x, y); });
    // The bare patch of plaster at the edge, ringed in a faint dashed line.
    for (let x = 262; x < 330; x += 4) { rect(L, x, 8, 2, 1, hex('#cdb98e')); rect(L, x, 80, 2, 1, hex('#cdb98e')); }
    for (let y = 8; y < 80; y += 4) { rect(L, 262, y, 1, 2, hex('#cdb98e')); rect(L, 330, y, 1, 2, hex('#cdb98e')); }
    stamp(L, TEASEL, 336, 66, 1);
    rect(L, 326, 84, 9, 2, C.ink);
    shadow(L, 344, 92, 8);
    stamp(L, creature('pinfox'), 120, 68, 1);
    stamp(L, creature('slatewick'), 200, 74, 1, { level: 0.3, hue: null });
    // Pins and tape on the sheets, a dotted pencil path from one place to the next, and a pencil's compass rose.
    for (const x of [18, 88, 148, 208]) { disc(L, x + 14, 6, 1.6, hex('#d94a3c')); rect(L, x + 12, 5, 1, 1, hex('#f4a090')); }
    for (const x of [8, 78, 138, 198]) rect(L, x, 3, 8, 3, mixc(hex('#e8d890'), C.white, 0.2));
    for (const [x0, y0, x1] of [[62, 36, 80], [132, 36, 140], [192, 40, 200]]) for (let x = x0; x < x1; x += 3) rect(L, x, y0 + ((x - x0) % 2), 1, 1, pencil);
    ring(L, 352, 24, 9, 1, pencil);
    line(L, 352, 12, 352, 36, pencil, 1);
    line(L, 340, 24, 364, 24, pencil, 1);
    rect(L, 351, 10, 3, 2, pencil);
    // The rail beneath: a lantern, a jar of pencils, a ball of string.
    stamp(L, LANTERN, 226, 80, 1);
    rect(L, 238, 80, 8, 10, hex('#cfe6f0'));
    rect(L, 238, 80, 8, 1, C.stoneDark);
    for (let i = 0; i < 4; i++) line(L, 240 + i * 2, 80, 239 + i * 2 + (i % 2), 76 - (i % 3) * 2, i % 2 ? hex('#d9503c') : hex('#e8b84a'), 1);
    disc(L, 256, 86, 4, hex('#c8a878'));
    for (let a = 0; a < 4; a++) ring(L, 256, 86, 1 + a, 1, mixc(hex('#c8a878'), C.woodDark, 0.25));
  }, out => {
    [['the Stair', 20, 14], ['the sound', 90, 20], ['the sedge', 150, 12], ['the crossing', 210, 22]].forEach(([t, x, y]) => text(out, t, (x - 6) * 4 + 8, (y + 40) * 4 + 12, C.inkSoft, 2));
    text(out, 'draw the next piece', 1060, 150, C.ember, 3);
  });
}

// ---- The glossary: a shelf of curios --------------------------------------------------------------------------------------------

function shelf() {
  return vignette(L => {
    const wood = hex('#8a5a33');
    rect(L, 0, 0, VW, VH, hex('#e6d4b0'));
    for (let x = 0; x < VW; x += 12) rect(L, x, 0, 1, VH, hex('#d8c498'));
    rect(L, 0, 0, VW, 3, wood);
    for (const y of [32, 68, 102]) { rect(L, 0, y, VW, 4, C.woodDark); rect(L, 0, y, VW, 2, C.woodLight); rect(L, 0, y + 4, VW, 1, mixc(C.ink, hex('#e6d4b0'), 0.6)); }
    const items = [
      [[LANTERN, 2, 'beacon'], [KEY, 2, 'key'], [BELL, 2, 'bell'], [KETTLE, 2, 'hearth'], [GLASS, 3, 'lens filter'], [FLASK, 3, 'tonic'], [SIGNPOST, 2, 'prompt']],
    ];
    void items;
  }, out => {
    const row = (y, list) => {
      const n = list.length;
      list.forEach(([spr, sc, label, o], i) => {
        const cx = Math.round(((i + 0.5) * out.width) / n);
        const w = spr.w * sc;
        const h = spr.h * sc;
        const sx = cx - Math.round(w / 2);
        // A little shadow, then the object, then its paper label.
        ellipse(out, cx, y - 2, w / 2 + 8, 6, mixc(C.ink, hex('#8a5a33'), 0.7));
        stamp(out, spr, sx, y - h - 2, sc, o ?? {});
        tag(out, label, cx, y + 6, 2, { center: true, pad: 4 });
      });
    };
    row(122, [[LANTERN, 8, 'beacon'], [KEY, 8, 'key'], [BELL, 7, 'bell'], [KETTLE, 7, 'hearth'], [GLASS, 9, 'lens filter'], [FLASK, 9, 'tonic'], [SIGNPOST, 6, 'prompt'], [STONE, 9, 'whetstone']]);
    row(268, [[creature('kettleback'), 5, 'unmet', { level: 0.04, hue: null }], [creature('kettleback'), 5, 'seen', { level: 0.3, hue: null }], [creature('kettleback'), 5, 'captured', { level: 0.5, hue: 195 }], [creature('kettleback'), 5, 'mastered', { level: 1, hue: 195, spec: (x, y) => Math.max(0, 1 - Math.abs(x + y - 22) / 5) }], [CRATE, 7, 'tile'], [BAG, 6, 'bag']]);
    // The unmet one is gray and blocky, as it is in the index.
  });
}

export const VIGNETTES = {
  edge, ferryLanding, threeWays, stairRings, sedge, meadowBattle, crossing, gifts, lens, card, deck, morning, wall, shelf,
};

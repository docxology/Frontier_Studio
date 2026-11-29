// Plate 2 of the architecture paper (fig_ar_plate2.png): the reveal contract on one page. The exploration axis runs across
// the page from 0 to 1 and every row shares it: the colour function drawn as source hue against exploration, the five ramps
// from reveal(), the stage starts and the sight cap as vertical rules, a strip of real top-down tiles drawn at twenty-one
// exploration values, the same source colours through applyReveal(), the four lines of the colour function as boxes with
// their own small plots, and the invariants of docs/REVEAL.md as checks run when the page is drawn.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canvas, line } from './draw.mjs';
import { ROOT } from '../lib.mjs';
import { hslToRgb, rgbToHsl } from '../../src/core/color.ts';
import { DEFAULT_TUNING, MIST_COLOR, REVEAL_STAGES, SIGHT_CAP, applyReveal, applyRevealInto, checkTuning, reveal, sightCap } from '../../src/reveal/reveal.ts';
import { STAGE_MARKS, CELLS } from '../../src/reveal/access.ts';
import { P, MARGIN, PW, PH, box, chip, fill, hrule, vrule, heading, label, labelC, outline, para, plateFrame, prepare, render, stretch, tw } from './art-architecture-kit.mjs';
import { TILE_PX } from '../../src/render/topdown.ts';
import { cameraAxis } from '../../src/render/camera.ts';

// The axis: e = 0 is the middle of the first tile of the strip and e = 1 the middle of the last.
/** The signature hue the hue plate and the hue window are drawn with, in degrees. */
const SIGNATURE = 210;
const COLS = 21;
const COL_W = 48;
const STRIP_X = 210;
const AX0 = STRIP_X + COL_W / 2;
const AX1 = STRIP_X + COLS * COL_W - COL_W / 2;
const X = e => AX0 + e * (AX1 - AX0);

const read = path => readFileSync(join(ROOT, path), 'utf8');
function grab(path, pattern) {
  const m = read(path).match(pattern);
  if (!m) throw new Error(`${path}: could not find ${pattern}`);
  return Number(m[1]);
}

const STAGE_FROM = () => REVEAL_STAGES.map((s, i) => (i === 0 ? 0 : DEFAULT_TUNING.stages[s.name]));

const PARAMS = [
  { key: 'texels', name: 'texels', color: P.blue, fn: e => (Math.log2(reveal(e).texels) - 1) / 3, ramp: DEFAULT_TUNING.texels, ends: () => `${reveal(0).texels} to ${reveal(1).texels}` },
  { key: 'mist', name: 'mist', color: P.gray, fn: e => reveal(e).mist, ramp: DEFAULT_TUNING.mist, ends: () => `${reveal(0).mist} to ${reveal(1).mist}` },
  { key: 'saturation', name: 'saturation', color: P.orange, fn: e => reveal(e).saturation, ramp: DEFAULT_TUNING.saturation, ends: () => `${reveal(0).saturation} to ${reveal(1).saturation}` },
  { key: 'hue', name: 'hue span', color: rgb3(0, 140, 100), fn: e => reveal(e).hueSpan / 360, ramp: DEFAULT_TUNING.hue, ends: () => `${reveal(0).hueSpan} to ${reveal(1).hueSpan} deg` },
  { key: 'metallic', name: 'metallic', color: rgb3(150, 70, 140), fn: e => reveal(e).metallic, ramp: DEFAULT_TUNING.metallic, ends: () => `${reveal(0).metallic} to ${reveal(1).metallic}` },
];

function rgb3(r, g, b) {
  return [r / 255, g / 255, b / 255];
}

/** The first e (to a thousandth) at which a predicate holds. */
function firstE(pred) {
  for (let i = 0; i <= 1000; i++) if (pred(i / 1000)) return i / 1000;
  return null;
}

// ---- Rows of the shared axis ------------------------------------------------------------------------------------------

function rules(f, y0, y1) {
  STAGE_FROM().slice(1).forEach(e => vrule(f, Math.round(X(e)), y0, y1, P.ink, 1, 6, 5, 0.7));
  vrule(f, Math.round(X(SIGHT_CAP)) - 2, y0, y1, P.orange, 2, 0, 0, 1);
}

/** The hue plate: source hue (vertical, 0 to 360) against exploration, every pixel through applyRevealInto. */
function huePlate(f, y0, h) {
  const sigHue = SIGNATURE;
  const out = [0, 0, 0];
  for (let py = 0; py < h; py++) {
    const hue = (py / (h - 1)) * 360;
    const src = hslToRgb([hue, 0.75, 0.5]);
    for (let px = 0; px <= AX1 - AX0; px++) {
      const p = reveal(px / (AX1 - AX0));
      applyRevealInto(out, src[0], src[1], src[2], p, sigHue, 0, 0);
      fill(f, AX0 + px, y0 + py, 1, 1, out);
    }
  }
  // The plate is continuous, so the half tile either side of the axis is filled by its end values.
  for (let py = 0; py < h; py++) {
    const hue = (py / (h - 1)) * 360;
    const src = hslToRgb([hue, 0.75, 0.5]);
    for (const [ex, e] of [[STRIP_X, 0], [AX1, 1]]) {
      applyRevealInto(out, src[0], src[1], src[2], reveal(e), sigHue, 0, 0);
      fill(f, ex, y0 + py, COL_W / 2, 1, out);
    }
  }
  outline(f, STRIP_X, y0, COLS * COL_W, h, P.ink, 2);
  return y0 + h;
}

function strips(f, y0, sh, gap) {
  const grid = P.hair;
  let y = y0;
  PARAMS.forEach(p => {
    fill(f, STRIP_X, y, COLS * COL_W, sh, P.paperDeep);
    for (const k of [0.5, 1]) hrule(f, STRIP_X, STRIP_X + COLS * COL_W, Math.round(y + 3 + (1 - k) * (sh - 6)), grid, 1);
    // the area under the curve, then the curve
    const N = AX1 - AX0;
    const pts = [];
    for (let k = 0; k <= N; k++) pts.push(y + 3 + (1 - p.fn(k / N)) * (sh - 6));
    for (let k = 0; k <= N; k++) fill(f, AX0 + k, pts[k], 1, y + sh - 3 - pts[k], p.color, 0.16);
    fill(f, STRIP_X, pts[0], COL_W / 2, 3, p.color);
    fill(f, AX1, pts[N], COL_W / 2, 3, p.color);
    for (let k = 1; k <= N; k++) line(f, AX0 + k - 1, pts[k - 1], AX0 + k, pts[k], p.color, 3);
    outline(f, STRIP_X, y, COLS * COL_W, sh, P.ink, 1);
    // the ramp: where this parameter moves, as a bracket on the strip
    const rx0 = Math.round(X(p.ramp.from));
    const rx1 = Math.round(X(p.ramp.to));
    fill(f, rx0, y + 1, rx1 - rx0, 4, p.color);
    // the left label
    label(f, p.name, MARGIN, y + 6, p.color, 2);
    label(f, `${p.ramp.from.toFixed(2)} to ${p.ramp.to.toFixed(2)}`, MARGIN, y + 26, P.ink2, 2);
    let extra = 0;
    if (p.key === 'texels') {
      // the levels and where the steps fall, read from reveal() itself
      const steps = [4, 8, 16].map(t => [t, firstE(e => reveal(e).texels >= t)]);
      const edges = [0, ...steps.map(s => s[1]), 1];
      [2, 4, 8, 16].forEach((t, i) => {
        const mid = i === 3 ? (edges[i] + 0.28) / 2 + 0.2 : (edges[i] + edges[i + 1]) / 2;
        const yy = y + 3 + (1 - (Math.log2(t) - 1) / 3) * (sh - 6);
        labelC(f, String(t), X(Math.min(mid, 0.9)), t >= 8 ? yy + 6 : yy - 20, P.blue, 2);
      });
      steps.forEach(([, e]) => {
        fill(f, Math.round(X(e)) - 1, y + sh - 7, 3, 7, P.blue);
        labelC(f, e.toFixed(2), X(e), y + sh + 2, P.blue, 2);
      });
      extra = 12;
    }
    y += sh + gap + extra;
  });
  return y - gap - 0;
}

// ---- The real tiles ---------------------------------------------------------------------------------------------------

function tileStrip(f, y0) {
  const game = 'starter';
  const size = [COLS * TILE_PX, 48];
  const state = prepare(game, {
    player: { x: 30.5, y: 13.5, angle: 0 },
    e: (x, y, s) => (x - cameraAxis(s.player.x, size[0], s.map.width * TILE_PX, TILE_PX) / TILE_PX) / (COLS - 1),
  });
  const frame = render(state, 'topdown', size);
  const s = COL_W / TILE_PX;
  stretch(f, frame, STRIP_X, y0, size[0] * s, size[1] * s);
  outline(f, STRIP_X, y0, size[0] * s, size[1] * s, P.ink, 2);
  // one label under every other column
  for (let c = 0; c < COLS; c++) {
    const cx = STRIP_X + c * COL_W + COL_W / 2;
    vrule(f, cx, y0 + size[1] * s + 1, y0 + size[1] * s + (c % 2 === 0 ? 8 : 5), P.ink, 1);
    if (c % 2 === 0) labelC(f, (c / (COLS - 1)).toFixed(2), cx, y0 + size[1] * s + 10, P.ink, 2);
  }
  return y0 + size[1] * s + 28;
}

/** Three source colours of the starter's tileset through applyReveal at the same twenty-one values. */
function swatches(f, y0) {
  const kinds = JSON.parse(read('games/starter/project.json')).tilesets[0].kinds;
  const pick = ['grass', 'water', 'sand'].map(k => kinds.find(x => x.key === k));
  pick.forEach((kind, r) => {
    const y = y0 + r * 18;
    const hue = rgbToHsl(kind.color)[0];
    for (let c = 0; c < COLS; c++) {
      const e = c / (COLS - 1);
      const out = applyReveal(kind.color, reveal(e), hue, e >= DEFAULT_TUNING.stages.metallic ? 0.6 : 0, 0);
      fill(f, STRIP_X + c * COL_W, y, COL_W, 16, out);
    }
    outline(f, STRIP_X, y, COLS * COL_W, 16, P.ink, 1);
    label(f, kind.key, MARGIN, y, P.ink2, 2);
  });
  return y0 + pick.length * 18;
}

// ---- The colour function, in four boxes ----------------------------------------------------------------------------------

function miniPlot(f, x, y, w, h, series, opts = {}) {
  fill(f, x, y, w, h, P.paper);
  for (const k of [0.5]) hrule(f, x, x + w, Math.round(y + (1 - k) * h), P.hair, 1);
  for (const { color, fn, dash } of series) {
    let px = x;
    let py = y + (1 - fn(0)) * (h - 3) + 1;
    for (let i = 1; i <= w; i++) {
      const qx = x + i;
      const qy = y + (1 - fn(i / w)) * (h - 3) + 1;
      if (!dash || Math.floor(i / 5) % 2 === 0) line(f, px, py, qx, qy, color, 2.4);
      px = qx;
      py = qy;
    }
  }
  outline(f, x, y, w, h, P.ink, 1);
  if (opts.axis) label(f, opts.axis, x, y + h + 4, P.gray, 2);
}

function colourBoxes(f, y0, h) {
  const tint = grab('src/reveal/reveal.ts', /const tintFloor = ([\d.]+) \* \(1 - p\.hueSpan/);
  const gain = grab('src/reveal/reveal.ts', /\(1 \+ ([\d.]+) \* p\.metallic\)/);
  const glint = grab('src/reveal/reveal.ts', /\+ ([\d.]+) \* p\.metallic \* spec \* spec/);
  const mist = grab('src/reveal/reveal.ts', /clamp\(([\d.]+) \* p\.mist \+ extraMist/);
  const gap = 18;
  const w = (PW - 2 * MARGIN - 3 * gap) / 4;
  const inner = w - 24;
  const boxes = [
    {
      n: 1,
      title: 'HUE WINDOW',
      text: 'the source hue is pulled to within span / 2 of the signature hue',
      draw: (x, y) => {
        // the open window on the hue circle, at four values of e, as a bar from 0 to 360 degrees
        const sig = SIGNATURE;
        label(f, 'e', x, y - 2, P.gray, 2);
        label(f, 'span deg', x + inner - 96, y - 2, P.gray, 2);
        [0.6, 0.7, 0.8, 0.9].forEach((e, i) => {
          const by = y + 20 + i * 24;
          const span = reveal(e).hueSpan;
          const bw = inner - 100;
          for (let k = 0; k < bw; k++) {
            const hue = (k / bw) * 360;
            const d = Math.abs(((hue - sig + 540) % 360) - 180);
            const inWin = 180 - d <= span / 2 || span >= 360;
            fill(f, x + 50 + k, by, 1, 16, hslToRgb([hue, 0.75, 0.5]), inWin ? 1 : 0.14);
          }
          outline(f, x + 50, by, bw, 16, P.ink, 1);
          label(f, e.toFixed(1), x, by, P.ink2, 2);
          label(f, `${Math.round(span)}`, x + 50 + bw + 6, by, P.ink, 2);
        });
        fill(f, x + 50 + Math.round((sig / 360) * (inner - 100)) - 1, y + 16, 3, 96, P.ink);
      },
    },
    {
      n: 2,
      title: 'SATURATION AND TINT FLOOR',
      text: `sat = max(s, floor) x saturation; floor = ${tint} (1 - span / 360)`,
      draw: (x, y) => {
        miniPlot(f, x, y, inner, 88, [
          { color: P.blue, fn: e => tint * (1 - reveal(e).hueSpan / 360) },
          { color: P.orange, fn: e => reveal(e).saturation },
        ], { axis: 'e' });
        label(f, 'saturation', x + inner - 118, y + 94, P.orange, 2);
        label(f, 'floor', x + 4, y + 70 - 30, P.blue, 2);
      },
    },
    {
      n: 3,
      title: 'LIGHTNESS AND GLINT',
      text: `l' = 0.5 + (l - 0.5)(1 + ${gain} metal) + ${glint} metal spec^2`,
      draw: (x, y) => {
        const clamp = v => Math.max(0, Math.min(1, v));
        miniPlot(f, x, y, inner, 88, [
          { color: P.gray, fn: l => l },
          { color: rgb3(150, 70, 140), fn: l => clamp(0.5 + (l - 0.5) * (1 + gain)) },
          { color: rgb3(150, 70, 140), fn: l => clamp(0.5 + (l - 0.5) * (1 + gain) + glint), dash: true },
        ], { axis: 'l to l\'' });
        label(f, 'metal 1', x + inner - 84, y + 94, rgb3(150, 70, 140), 2);
        label(f, 'matte', x + 96, y + 94, P.gray, 2);
      },
    },
    {
      n: 4,
      title: 'MIST MIX',
      text: `t = clamp(${mist} mist + extra); the colour moves toward the mist gray by t`,
      draw: (x, y) => {
        miniPlot(f, x, y, inner, 62, [{ color: P.ink2, fn: e => Math.min(1, mist * reveal(e).mist) }], { axis: '' });
        label(f, `t = ${mist} mist`, x + 6, y + 66, P.ink2, 2);
        fill(f, x, y + 96, 30, 18, MIST_COLOR);
        outline(f, x, y + 96, 30, 18, P.ink, 1);
        label(f, `mist gray ${MIST_COLOR[0]}`, x + 40, y + 97, P.ink2, 2);
      },
    },
  ];
  boxes.forEach((b, i) => {
    const x = MARGIN + i * (w + gap);
    box(f, x, y0, w, h, P.paperDeep, P.ink, 2);
    for (let dy = -13; dy <= 13; dy++) for (let dx = -13; dx <= 13; dx++) if (dx * dx + dy * dy <= 169) fill(f, x + 26 + dx, y0 + 26 + dy, 1, 1, dx * dx + dy * dy > 121 ? P.paperDeep : P.orange);
    labelC(f, String(b.n), x + 26, y0 + 19, P.white, 2);
    const t = para(f, b.title, x + 50, y0 + 8, w - 60, P.ink, 2, 20);
    let ty = Math.max(t, y0 + 52) + 4;
    ty = para(f, b.text, x + 12, ty, w - 24, P.ink2, 2, 20) + 8;
    b.draw(x + 12, ty);
  });
}

// ---- The invariants, checked as the page is drawn -------------------------------------------------------------------------

function unexploredColoured() {
  let coloured = 0;
  let total = 0;
  for (const view of ['topdown', 'chase', 'firstperson']) {
    const state = prepare('starter', { e: () => 0 });
    const fr = render(state, view);
    for (let i = 0; i < fr.data.length; i += 4) {
      total++;
      if (Math.max(fr.data[i], fr.data[i + 1], fr.data[i + 2]) - Math.min(fr.data[i], fr.data[i + 1], fr.data[i + 2]) > 0) coloured++;
    }
  }
  return { coloured, total };
}

function invariants() {
  const t = DEFAULT_TUNING;
  const fr = n => n.toFixed(2);
  const lo = reveal(0);
  const hi = reveal(1);
  const sampled = (pred, step = 0.001) => {
    for (let e = 0; e <= 1 + 1e-9; e += step) if (!pred(e)) return false;
    return true;
  };
  const starts = STAGE_FROM();
  const texels8 = firstE(e => reveal(e).texels >= 8);
  const satStart = firstE(e => reveal(e).saturation > 1e-9);
  const satFull = firstE(e => reveal(e).saturation >= 1 - 1e-9);
  const mistClear = firstE(e => reveal(e).mist <= 1e-9);
  const hueStart = firstE(e => reveal(e).hueSpan > 1e-9);
  const hueFull = firstE(e => reveal(e).hueSpan >= 360 - 1e-9);
  const metalStart = firstE(e => reveal(e).metallic > 1e-9);
  const cap = sightCap();
  const atCap = reveal(cap);
  const un = unexploredColoured();
  const src = [0.36, 0.66, 0.3];
  const passes = applyReveal(src, reveal(1), rgbToHsl(src)[0], 0, 0);
  const a = rgbToHsl(src);
  const b = rgbToHsl(passes);
  const n = v => String(+v.toFixed(2)).replace(/^0\./, '.');
  const tol = 0.002;
  const results = [
    ['ends fixed', ['The ends are fixed'], lo.texels === 2 && lo.mist === 1 && lo.saturation === 0 && lo.hueSpan === 0 && lo.metallic === 0 && hi.texels === 16 && hi.mist === 0 && hi.saturation === 1 && hi.hueSpan === 360 && hi.metallic === 1, `e 0: ${lo.texels} ${lo.mist} ${lo.saturation} ${lo.hueSpan} ${lo.metallic}; e 1: ${hi.texels} ${hi.mist} ${hi.saturation} ${hi.hueSpan} ${hi.metallic}`],
    ['stages in order', ['Stages come in order'], starts.every((v, i) => i === 0 || v > starts[i - 1]) && starts[starts.length - 1] < 1, `${starts.map(n).join(' < ')} < 1`],
    ['one direction only', ['one direction'], sampled(e => reveal(e + 0.001).texels >= reveal(e).texels && reveal(e + 0.001).mist <= reveal(e).mist + 1e-9 && reveal(e + 0.001).saturation >= reveal(e).saturation - 1e-9 && reveal(e + 0.001).hueSpan >= reveal(e).hueSpan - 1e-9 && reveal(e + 0.001).metallic >= reveal(e).metallic - 1e-9, 0.001), '5 parameters, 1000 steps, none turns back'],
    ['the order is fixed', ['The order is fixed'], texels8 <= satStart + tol && satFull <= hueStart + tol && mistClear <= hueStart + tol && hueFull <= metalStart + tol, `detail ${n(texels8)}, colour ${n(satStart)}, hues ${n(hueStart)}, metal ${n(metalStart)}`],
    ['sketch is gray', ['Sketch start is exactly gray'], reveal(t.stages.sketch).saturation === 0, `saturation at ${n(t.stages.sketch)} is ${reveal(t.stages.sketch).saturation}`],
    ['mono has one hue', ['Mono shows only the signature hue'], sampled(e => e >= t.stages.spectrum || reveal(e).hueSpan === 0), `span 0 for every e below ${n(t.stages.spectrum)}`],
    ['sight ends at one colour', ['Sight alone ends at one full colour'], atCap.saturation >= 1 - 1e-9 && atCap.hueSpan === 0 && cap < t.stages.spectrum, `cap ${cap.toFixed(3)}: saturation ${atCap.saturation}, span ${atCap.hueSpan}`],
    ['e 1 changes only contrast', ['no highlight'], Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6, 'hue and saturation pass through unchanged'],
    ['unexplored has no colour', ['An unexplored world'], un.coloured === 0, `${un.coloured} of ${un.total} pixels coloured, 3 views`],
  ];
  const body = read('docs/REVEAL.md').split('## Invariants')[1].split('\n## ')[0];
  const bullets = body.split('\n').filter(l => l.startsWith('- **'));
  if (bullets.length !== results.length) throw new Error(`docs/REVEAL.md lists ${bullets.length} invariants, plate 2 checks ${results.length}`);
  const grid = grab('src/reveal/reveal.ts', /for \(let i = 0; i <= (\d+); i\+\+\) points\.add/) + 1;
  results.push(['checkTuning grid', ['The ends are fixed'], checkTuning(t).length === 0, `${grid} grid points and each edge, 0 found`]);
  results.forEach(([, needles], i) => {
    if (i >= bullets.length) return;
    if (!needles.some(s => bullets[i].replace(/`/g, '').includes(s))) throw new Error(`docs/REVEAL.md invariant ${i + 1} is no longer "${needles[0]}"`);
  });
  return results.map(([title, , ok, detail]) => ({ title, ok, detail }));
}

function invariantList(f, y0, y1) {
  const list = invariants();
  const problems = checkTuning(DEFAULT_TUNING);
  heading(f, `THE INVARIANTS, CHECKED AS THIS PAGE IS DRAWN: checkTuning() FINDS ${problems.length} PROBLEMS`, MARGIN, y0, PW - 2 * MARGIN);
  const colW = (PW - 2 * MARGIN - 24) / 2;
  const rows = Math.ceil(list.length / 2);
  const rh = Math.min(58, (y1 - y0 - 38) / rows);
  list.forEach((it, i) => {
    const col = i < rows ? 0 : 1;
    const r = i % rows;
    const x = MARGIN + col * (colW + 24);
    const y = y0 + 38 + r * rh;
    box(f, x, y, colW, rh - 8, P.paperDeep, P.ink, 1);
    fill(f, x, y, 44, rh - 8, it.ok ? P.blue : P.orange);
    labelC(f, it.ok ? 'OK' : 'NO', x + 22, y + (rh - 8) / 2 - 8, P.white, 2);
    label(f, `${i + 1}`, x + 54, y + 6, P.orange, 2);
    label(f, it.title, x + 54 + tw(String(i + 1), 2) + 12, y + 6, P.ink, 2);
    label(f, it.detail, x + 54, y + 6 + 22, P.ink2, 2);
  });
}

// ---- The page ---------------------------------------------------------------------------------------------------------------

export function drawPlate2() {
  const f = canvas(PW, PH, P.paper);
  plateFrame(f, 2, 'THE REVEAL CONTRACT ON ONE PAGE', 'one number per tile, e from 0 to 1, decides five parameters; every row below shares that axis', 'reveal() curves, drawTopDown tiles, applyReveal colours, checks run at draw time');

  // Stage names over the hue plate.
  const stages = REVEAL_STAGES.map((s, i) => [s.name, i === 0 ? 0 : DEFAULT_TUNING.stages[s.name], i === REVEAL_STAGES.length - 1 ? 1 : DEFAULT_TUNING.stages[REVEAL_STAGES[i + 1].name]]);
  const yName = 182;
  stages.forEach(([name, from, to]) => {
    const x0 = from === 0 ? STRIP_X : X(from);
    const x1 = to === 1 ? STRIP_X + COLS * COL_W : X(to);
    labelC(f, name.toUpperCase(), (x0 + x1) / 2, yName, P.ink, 2);
    // the stage's stage-mark pattern, as drawn by the access cues
    const cell = 3;
    const mx = Math.round((x0 + x1) / 2 - (CELLS * cell) / 2);
    const my = yName + 22;
    labelC(f, from === 0 ? 'from 0' : `from ${from}`, (x0 + x1) / 2, my + CELLS * cell + 6, P.ink2, 2);
    for (let cy = 0; cy < CELLS; cy++) for (let cx = 0; cx < CELLS; cx++) fill(f, mx + cx * cell, my + cy * cell, cell, cell, STAGE_MARKS[name](cx, cy) ? P.ink : P.hair);
  });
  label(f, 'STAGE', MARGIN, yName, P.ink, 2);
  label(f, 'its cue mark', MARGIN, yName + 22, P.gray, 2);
  label(f, 'and start e', MARGIN, yName + 44, P.gray, 2);

  let y = 258;
  label(f, 'SOURCE HUE', MARGIN, y + 4, P.ink, 2);
  label(f, '0-360 down', MARGIN, y + 24, P.gray, 2);
  label(f, `sig hue ${SIGNATURE}`, MARGIN, y + 44, P.gray, 2);
  label(f, 'applyReveal', MARGIN, y + 64, P.gray, 2);
  const plateTop = y;
  y = huePlate(f, y, 84);
  const stripsTop = y + 18;
  const stripsBottom = strips(f, stripsTop, 52, 10);
  // axis
  hrule(f, STRIP_X, STRIP_X + COLS * COL_W, stripsBottom + 6, P.ink, 2);
  for (let i = 0; i <= 10; i++) {
    const e = i / 10;
    vrule(f, Math.round(X(e)), stripsBottom + 6, stripsBottom + 14, P.ink, 2);
  }
  label(f, 'exploration e', MARGIN, stripsBottom + 6, P.ink, 2);
  // the sight cap, named
  const capLabel = `sight cap ${sightCap().toFixed(3)}`;
  chip(f, capLabel, Math.round(X(SIGHT_CAP)) + 6, stripsTop + (52 + 10) + 12 + 10, P.white, P.orange, 2, 4);
  rules(f, plateTop - 24, stripsBottom + 6);

  const tilesTop = stripsBottom + 40;
  label(f, 'REAL TILES', MARGIN, tilesTop + 6, P.ink, 2);
  label(f, 'drawTopDown,', MARGIN, tilesTop + 26, P.gray, 2);
  label(f, 'one column', MARGIN, tilesTop + 46, P.gray, 2);
  label(f, 'per e', MARGIN, tilesTop + 66, P.gray, 2);
  const tilesBottom = tileStrip(f, tilesTop);
  const sw = swatches(f, tilesBottom + 6);
  rules(f, tilesTop - 6, sw + 2);

  colourBoxes(f, sw + 34, 266);
  invariantList(f, sw + 34 + 266 + 14, PH - 52 - 10);
  return f;
}

// The architecture paper's diagrams of the reveal: the stage partition of exploration with its five ramps and the sight cap,
// and the colour function as a flow of what happens to one pixel. Drawn from reveal() and the source of applyReveal.

import { DEFAULT_TUNING, REVEAL_STAGES, SIGHT_CAP, reveal } from '../../src/reveal/reveal.ts';
import { ARROW, BLUE, GRAY, GREEN, INK, PAPER, PURPLE, SOFT, VERMILION, TONE, arrow, badge, box, boxHeight, caption, finish, frameRect, grab, inOrder, key, line, lines, para, path, rect, sheet, span, tag, text } from './art-architecture-diagrams-kit.mjs';
import { lineWidth } from '../../src/render/text.ts';

const fixed = (v, n = 2) => String(Number(v.toFixed(n)));

// ---- The stage partition, the ramps and the sight cap -------------------------------------------------------------------

/** Exploration on one axis: the five stages as bands, where sight stops, and the five ramps drawn from reveal() itself. */
function bands() {
  const W = 1500;
  const H = 840;
  const out = sheet(W, H);
  const x0 = 330;
  const x1 = 1450;
  const X = e => x0 + e * (x1 - x0);
  const t = DEFAULT_TUNING;
  const cap = SIGHT_CAP;
  caption(out, 'exploration e: its five stages, who raises it, and the five ramps of reveal(e)');

  // The stage bands.
  const tops = [0, t.stages.sketch, t.stages.mono, t.stages.spectrum, t.stages.metallic, 1];
  const tones = [[0.9, 0.9, 0.89], [0.93, 0.94, 0.95], TONE.blue.fill, TONE.green.fill, TONE.orange.fill];
  const by = 92;
  const bh = 74;
  REVEAL_STAGES.forEach((stage, i) => {
    rect(out, Math.round(X(tops[i])), by, Math.round(X(tops[i + 1])) - Math.round(X(tops[i])), bh, tones[i]);
    frameRect(out, Math.round(X(tops[i])), by, Math.round(X(tops[i + 1])) - Math.round(X(tops[i])), bh, SOFT, 2);
    const mid = (X(tops[i]) + X(tops[i + 1])) / 2;
    const name = stage.name[0].toUpperCase() + stage.name.slice(1);
    text(out, name, Math.round(mid - lineWidth(name, 3) / 2), by + 14, INK, 3);
    const from = `from ${fixed(tops[i])}`;
    text(out, from, Math.round(mid - lineWidth(from, 2) / 2), by + 46, GRAY, 2);
  });
  text(out, 'stage', 24, by + 28, INK, 3);

  // Where sight stops, and what reaches past it.
  const sy = by + bh + 50;
  span(out, X(0), X(cap), sy, BLUE, '');
  span(out, X(cap), X(1), sy, VERMILION, '');
  line(out, X(cap), by + bh, X(cap), sy + 10, GRAY, 2, 6);
  text(out, 'sight, never above the cap', Math.round(X(0) + 8), sy + 18, BLUE, 3);
  text(out, 'deeds, up to one', Math.round(X(cap) + 12), sy + 18, VERMILION, 3);
  const capLabel = `cap ${fixed(cap, 3)}`;
  text(out, capLabel, Math.round(X(cap) - lineWidth(capLabel, 2) - 10), sy - 28, GRAY, 2);
  text(out, 'raised by', 24, sy - 10, INK, 3);

  // The five ramps, each drawn from reveal().
  const ramps = [
    ['detail', 'texels', t.texels, BLUE, p => (Math.log2(p.texels) - 1) / 3, `${reveal(0).texels} to ${reveal(1).texels}`],
    ['mist', 'veil', t.mist, GRAY, p => p.mist, 'one to none'],
    ['saturation', 'saturation', t.saturation, VERMILION, p => p.saturation, 'zero to one'],
    ['hue span', 'hues open', t.hue, GREEN, p => p.hueSpan / 360, `none to all`],
    ['metallic', 'sheen', t.metallic, PURPLE, p => p.metallic, 'zero to one'],
  ];
  const ry = sy + 88;
  const rh = 60;
  const gap = 24;
  ramps.forEach(([name, what, ramp, color, f, range], i) => {
    const y = ry + i * (rh + gap);
    text(out, name, 24, y, INK, 3);
    text(out, `${what}, ${range}`, 24, y + 28, GRAY, 2);
    // faint stage starts behind the curve
    for (const e of tops.slice(1, 5)) line(out, X(e), y - 4, X(e), y + rh + 4, [0.86, 0.86, 0.84], 1, 5);
    line(out, x0, y + rh, x1, y + rh, SOFT, 1);
    let px = X(0);
    let py = y + rh - f(reveal(0)) * rh;
    const N = 560;
    for (let k = 1; k <= N; k++) {
      const e = k / N;
      const qx = X(e);
      const qy = y + rh - f(reveal(e)) * rh;
      line(out, px, py, qx, qy, color, 4);
      px = qx;
      py = qy;
    }
    text(out, `ramp ${fixed(ramp.from)} to ${fixed(ramp.to)}`, 24, y + 48, color, 2);
  });
  // Axis.
  const ay = ry + 5 * (rh + gap) - 6;
  for (let k = 0; k <= 10; k++) {
    const e = k / 10;
    line(out, X(e), ay, X(e), ay + 8, SOFT, 1);
    const lab = fixed(e, 1);
    text(out, lab, Math.round(X(e) - lineWidth(lab, 2) / 2), ay + 14, GRAY, 2);
  }
  text(out, 'e', 24, ay + 12, INK, 3);
  text(out, 'each curve is scaled from its first value to its last; the detail curve steps because a texel count is a power of two', 24, H - 30, GRAY, 2);
  return finish(out, 'fig_ar_bands.png');
}

// ---- The colour function as a flow --------------------------------------------------------------------------------------

/** What happens to one pixel between the texture and the frame, in the order the source applies it, with the constants read from the source. */
function colour() {
  inOrder('src/reveal/reveal.ts', ['rgbToHslInto(HSL, sr, sg, sb)', 'const hue =', 'const tintFloor =', 'const sat =', 'const contrast =', 'const light =', 'hslToRgbInto(out', 'const t = clamp(']);
  const tint = grab('src/reveal/reveal.ts', /const tintFloor = ([\d.]+) \* \(1 - p\.hueSpan/);
  const contrast = grab('src/reveal/reveal.ts', /\(1 \+ ([\d.]+) \* p\.metallic\)/);
  const glint = grab('src/reveal/reveal.ts', /\+ ([\d.]+) \* p\.metallic \* spec \* spec/);
  const weight = grab('src/reveal/reveal.ts', /clamp\(([\d.]+) \* p\.mist \+ extraMist/);
  const gray = grab('src/reveal/reveal.ts', /MIST_COLOR: Rgb = \[([\d.]+),/);
  const W = 1500;
  const H = 820;
  const out = sheet(W, H);
  caption(out, 'one pixel, from a texture sample to the frame');
  const bw = 430;
  const bh = 200;
  const cx = [30, 535, 1040];
  const yA = 150;
  const yB = 480;

  const steps = [
    [0, yA, 'blue', '1  sample', ['the texture colour at the point, coordinates snapped to the texel count tau; while detail changes, the two nearest levels are mixed']],
    [1, yA, 'green', '2  hue window', ["h' = h_s + clamp(delta(h, h_s), -eta/2, eta/2)", 'the source hue is drawn toward the signature hue until it lies within half the open span']],
    [2, yA, 'orange', '3  saturation', [`s' = max(s, f) * sigma`, `f = ${tint} * (1 - eta / ${reveal(1).hueSpan})`, 'while few hues are open, grays take the signature hue']],
    [2, yB, 'purple', '4  lightness and glint', [`L' = 1/2 + (L - 1/2)(1 + ${contrast} M) + ${glint} M q^2`, 'L is lightness; clamped to zero and one; the glint only adds light', 'then back to red, green and blue']],
    [1, yB, 'blue', '5  mist', [`u' = u + (g - u) * clamp(${weight} mu + x, 0, 1)`, `g is the mist gray, ${gray} in each channel`, 'x is the view\'s own veil: distance, drifting noise']],
    [0, yB, 'green', '6  pixel', ['the colour written to the frame', 'stage marks and a thinner mist, when switched on, act after this']],
  ];
  const rect4 = [];
  steps.forEach(([c, y, tone, title, body], i) => {
    rect4[i] = box(out, cx[c], y, bw, bh, { tone, title, body, align: 'left', bs: 2, ts: 3 });
  });
  // Row one, left to right; the turn at the right edge; row two, right to left.
  arrow(out, [[rect4[0].right + 3, yA + bh / 2], [rect4[1].left - 3, yA + bh / 2]]);
  arrow(out, [[rect4[1].right + 3, yA + bh / 2], [rect4[2].left - 3, yA + bh / 2]]);
  arrow(out, [[rect4[2].cx, yA + bh + 3], [rect4[3].cx, yB - 3]]);
  arrow(out, [[rect4[3].left - 3, yB + bh / 2], [rect4[4].right + 3, yB + bh / 2]]);
  arrow(out, [[rect4[4].left - 3, yB + bh / 2], [rect4[5].right + 3, yB + bh / 2]]);

  // The inputs of each step, each a chip above its box with an arrow down.
  const chip = (x, y, w, label, color) => {
    rect(out, x, y, w, 38, [1, 1, 1]);
    frameRect(out, x, y, w, 38, color, 2);
    text(out, label, Math.round(x + (w - lineWidth(label, 2)) / 2), y + 11, color, 2);
  };
  const feed = (c, y, label, color, dx = 0, up = true) => {
    const w = lineWidth(label, 2) + 36;
    const x = Math.round(cx[c] + bw / 2 - w / 2 + dx);
    const top = up ? y - 82 : y + bh + 44;
    chip(x, top, w, label, color);
    if (up) arrow(out, [[x + w / 2, top + 38], [x + w / 2, y - 3]], { color });
    else arrow(out, [[x + w / 2, top - 0], [x + w / 2, y + bh + 3]], { color });
  };
  feed(0, yA, 'tau: texels', BLUE);
  feed(1, yA, 'eta: hue span', GREEN, -130);
  feed(1, yA, 'h_s: signature hue', GREEN, 110);
  feed(2, yA, 'sigma: saturation', VERMILION);
  feed(2, yB, 'M: metallic', PURPLE, -120, false);
  feed(2, yB, 'q: highlight band', PURPLE, 100, false);
  feed(1, yB, 'mu: mist', BLUE, -120, false);
  feed(1, yB, 'x: extra veil', BLUE, 100, false);
  text(out, 'tau, mu, sigma, eta and M are the parameters of reveal(e); h_s, q and x come from the view; L is lightness', 30, H - 40, GRAY, 2);
  return finish(out, 'fig_ar_colour.png');
}

export const REVEAL_DIAGRAMS = {
  'fig_ar_bands.png': bands,
  'fig_ar_colour.png': colour,
};

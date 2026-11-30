// The handbook's explanatory plates that are drawn by hand rather than from a screen: a creature at each level of knowing,
// the friendly hue wheel, the five choices of a battle, hands (a keyboard, a pad and a phone), what is kept when you leave,
// a game as a picnic basket, the four kinds of item, a tree at four levels of detail and a lantern with its moth.
// Creatures and objects are the cast's pixel grids; the colour ramp is the game's own reveal.

import { applyReveal, reveal } from '../../src/reveal/reveal.ts';
import { CAPTURED_VALUE, MASTERED_VALUE, SEEN_CEILING, SEEN_VALUE } from '../../src/rules/party.ts';
import { wrapText } from '../../src/render/text.ts';
import { C, badge, blend, callout, centered, disc, ellipse, glow, glowRings, hash, hex, hsl, line, mixc, paperCanvas, rect, ribbon, stamp, stars, tag, text, silhouette } from './art-handbook-chapters-kit.mjs';
import { BAG, BELL, CRATE, FLASK, GLASS, KEY, KETTLE, LANTERN, SIGNPOST, SPECIES, STONE, TEASEL, TONIC, WHEEL_ORDER, creature } from './art-handbook-chapters-cast.mjs';
import { crateTree, leafyTree, moth, revealLayer } from './art-handbook-chapters-scenes.mjs';
import { spriteOf } from './art-handbook-chapters-kit.mjs';
import { frameRect, ring, arrowHead } from './draw.mjs';

const PW = 1500;
const PH = 900;

function page(title, o = {}) {
  const out = paperCanvas(o.width ?? PW, o.height ?? PH);
  const w = out.width;
  const h = out.height;
  rect(out, 10, 10, w - 20, 3, C.emberLight);
  rect(out, 10, h - 13, w - 20, 3, C.emberLight);
  rect(out, 10, 10, 3, h - 20, C.emberLight);
  rect(out, w - 13, 10, 3, h - 20, C.emberLight);
  if (title) ribbon(out, title, w / 2, 26, o.titleScale ?? 4);
  return out;
}

/** A paragraph in the engine's font, wrapped to `width` pixels, one line per `lh` pixels. */
function paragraph(out, str, x, y, width, scale = 2, color = C.ink, lh) {
  wrapText(str, width, scale).forEach((l, k) => text(out, l, x, y + k * (lh ?? 10 * scale + 2), color, scale));
}

/** A cream card with a shadow and a rim. */
function card(out, x, y, w, h, rim = C.paper2) {
  rect(out, x + 7, y + 9, w, h, mixc(C.ink, C.paper, 0.82));
  rect(out, x, y, w, h, C.cream);
  frameRect(out, x, y, w, h, rim, 6);
}

// ---- Chapter four: a creature you do not know yet -----------------------------------------------------------------------------

export function unknownCreature() {
  const out = page('a creature you do not know yet');
  const pet = SPECIES.kettleback;
  const stages = [
    { label: 'unmet', words: 'never seen: a gray shape, its name hidden', value: 0, hue: null, name: '?????' },
    { label: 'seen', words: 'met once: still gray, but clearing', value: SEEN_VALUE, hue: null, name: pet.name },
    { label: 'seen often', words: 'each sighting adds a little, up to a ceiling', value: SEEN_CEILING, hue: null, name: pet.name },
    { label: 'captured', words: 'held in your lens: it has its colour', value: CAPTURED_VALUE, hue: pet.hue, name: pet.name },
    { label: 'mastered', words: 'raised high: fully revealed, with a sheen', value: MASTERED_VALUE, hue: pet.hue, name: pet.name },
  ];
  const cw = 270;
  const gap = 25;
  const x0 = 25;
  const cy = 110;
  stages.forEach((st, i) => {
    const x = x0 + i * (cw + gap);
    card(out, x, cy, cw, 520, i === 4 ? C.gold : C.paper2);
    glowRings(out, x + cw / 2, cy + 190, 120, st.hue === null ? C.fogLight : hsl(st.hue, 0.7, 0.85), 0.5, 4);
    stamp(out, pet.sprite(), x + (cw - 24 * 9) / 2, cy + 70, 9, { level: st.value, hue: st.hue, spec: st.value > 0.9 ? (sx, sy) => Math.max(0, 1 - Math.abs(sx + sy - 24) / 6) : undefined });
    centered(out, st.name, x + cw / 2, cy + 306, C.ink, 3);
    tag(out, st.label, x + cw / 2, cy + 350, 3, { center: true, fill: st.hue === null ? C.paper : mixc(hsl(st.hue, 0.6, 0.55), C.cream, 0.7) });
    paragraph(out, st.words, x + 22, cy + 420, cw - 44, 2, C.inkSoft);
  });
  // The ramp underneath: the same reveal that draws the creature, applied to a band of colours from nothing known to everything.
  const bx = 60;
  const bw = 1380;
  const by = 690;
  const bh = 96;
  for (let xx = 0; xx < bw; xx++) {
    const e = xx / (bw - 1);
    const p = reveal(e);
    for (let yy = 0; yy < bh; yy++) {
      const hue = (yy / bh) * 330;
      const spec = Math.max(0, 1 - Math.abs(((xx + yy * 3) % 90) - 45) / 12);
      blend(out, bx + xx, by + yy, applyReveal(hsl(hue, 0.85, 0.55), p, 195, spec), 1);
    }
  }
  frameRect(out, bx - 3, by - 3, bw + 6, bh + 6, C.ink, 3);
  stages.forEach(st => {
    const mx = bx + st.value * (bw - 1);
    line(out, mx, by - 18, mx, by + bh + 16, C.ink, 3);
    disc(out, mx, by - 20, 7, C.ember);
  });
  text(out, 'how well you know the kind, from nothing to everything', bx, by + bh + 28, C.inkSoft, 2);
  stamp(out, TEASEL, 1340, 790, 3);
  ring(out, 1400, 806, 20, 5, C.brass);
  line(out, 1412, 820, 1430, 840, C.brassDark, 6);
  return out;
}

// ---- Chapter four: the friendly wheel ----------------------------------------------------------------------------------------------

export function hueWheel() {
  const out = page('the hue wheel, and who beats whom');
  const cx = 540;
  const cy = 500;
  const R = 290;
  const band = 54;
  // The wheel itself, the hue at each angle, pale.
  for (let y = cy - R - band; y <= cy + R + band; y++) for (let x = cx - R - band; x <= cx + R + band; x++) {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const d = Math.hypot(dx, dy);
    const cover = Math.min(R + band / 2 + 0.5 - d, d - (R - band / 2) + 0.5);
    if (cover <= 0) continue;
    const hue = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    blend(out, x, y, hsl(hue, 0.7, 0.8), cover);
  }
  const at = (hue, r = R) => [cx + Math.sin((hue * Math.PI) / 180) * r, cy - Math.cos((hue * Math.PI) / 180) * r];
  // Arrows first (the creatures sit on top): each creature hits hardest at the one a quarter of the wheel before its own.
  WHEEL_ORDER.forEach(id => {
    const h = SPECIES[id].hue;
    const [x1, y1] = at(h);
    const [x2, y2] = at(h - 90);
    const a = Math.atan2(y2 - y1, x2 - x1);
    const c = hsl(h, 0.75, 0.42);
    const sx = x1 + Math.cos(a) * 62;
    const sy = y1 + Math.sin(a) * 62;
    const ex = x2 - Math.cos(a) * 66;
    const ey = y2 - Math.sin(a) * 66;
    line(out, sx, sy, ex, ey, c, 6);
    arrowHead(out, ex, ey, sx, sy, c, 26);
  });
  WHEEL_ORDER.forEach(id => {
    const sp = SPECIES[id];
    const [x, y] = at(sp.hue, R);
    disc(out, x, y, 52, C.cream);
    ring(out, x, y, 52, 6, hsl(sp.hue, 0.7, 0.5));
    stamp(out, sp.sprite(), Math.round(x - 36), Math.round(y - 40), 3);
    const [lx, ly] = at(sp.hue, R + 78);
    const side = Math.sin((sp.hue * Math.PI) / 180);
    const w = sp.name.length * 12;
    text(out, sp.name, side > 0.3 ? x + 62 : side < -0.3 ? x - 62 - w : lx - w / 2, side > 0.3 || side < -0.3 ? y - 8 : ly - 8, C.ink, 2);
    // Its second pose, glad, small beside the name.
    const gx = side > 0.3 ? x + 62 : side < -0.3 ? x - 62 - 48 : lx + w / 2 + 6;
    const gy = side > 0.3 || side < -0.3 ? y + 12 : ly - 22;
    stamp(out, sp.sprite('glad'), Math.round(gx), Math.round(gy), 2);
  });
  // The achromatic creature stands in the middle, on no side of anything.
  disc(out, cx, cy, 70, C.cream);
  ring(out, cx, cy, 70, 6, C.fogDark);
  stamp(out, SPECIES.slatewick.sprite(), cx - 60, cy - 66, 5);
  centered(out, SPECIES.slatewick.name, cx, cy + 82, C.ink, 2);
  stamp(out, SPECIES.slatewick.sprite('glad'), cx - 24, cy + 100, 2);
  text(out, 'each friend twice: calm, and glad', 990, 850, C.inkSoft, 2);
  // The legend.
  const lx = 990;
  card(out, lx, 130, 470, 230, C.emberLight);
  text(out, 'strong hit', lx + 22, 148, C.ember, 3);
  text(out, 'a quarter turn back', lx + 22, 196, C.inkSoft, 2);
  stamp(out, SPECIES.emberpup.sprite(), lx + 250, 150, 3);
  line(out, lx + 330, 190, lx + 372, 190, hsl(15, 0.75, 0.42), 6);
  arrowHead(out, lx + 378, 190, lx + 346, 190, hsl(15, 0.75, 0.42), 20);
  stamp(out, SPECIES.bellwren.sprite(), lx + 386, 150, 2);
  paragraph(out, 'A move is strongest against a creature a quarter of the wheel before its own colour. The arrow points at the one it beats.', lx + 22, 236, 424, 2);
  card(out, lx, 390, 470, 200, C.moss);
  text(out, 'weak hit', lx + 22, 408, C.moss, 3);
  paragraph(out, 'The same move is weakest against the creature a quarter of the wheel ahead of it: follow the arrows the other way round.', lx + 22, 452, 424, 2);
  card(out, lx, 620, 470, 200, C.fogDark);
  text(out, 'even', lx + 22, 638, C.inkSoft, 3);
  paragraph(out, 'The same colour, the opposite colour, and any creature or move with no colour are even. Because the wheel is a circle, no colour beats everything.', lx + 22, 682, 424, 2);
  return out;
}

// ---- Chapter five: five choices ---------------------------------------------------------------------------------------------------

export function fiveChoices() {
  const out = page('the five things you can do in a battle');
  const kinds = [
    { name: 'Fight', words: 'Choose one of your creature\'s moves. Each has a limited number of uses, and a spent creature wants resting.', foot: 'uses run out', draw: (x, y) => {
      stamp(out, creature('puddlekin'), x + 20, y + 80, 5);
      stamp(out, creature('slatewick'), x + 150, y + 60, 4, { level: 0.1, hue: null, flip: true });
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; line(out, x + 128 + Math.cos(a) * 14, y + 130 + Math.sin(a) * 14, x + 128 + Math.cos(a) * 36, y + 130 + Math.sin(a) * 36, C.goldDeep, 6); }
      disc(out, x + 128, y + 130, 12, C.gold);
    } },
    { name: 'Switch', words: 'Send in another creature. It takes your whole turn and comes before any attack, so the blow lands on whoever you sent in.', foot: 'costs the turn', draw: (x, y) => {
      stamp(out, creature('emberpup'), x + 14, y + 94, 4);
      stamp(out, creature('bellwren'), x + 156, y + 94, 4);
      line(out, x + 60, y + 70, x + 178, y + 70, C.ember, 6); arrowHead(out, x + 182, y + 70, x + 150, y + 70, C.ember, 22);
      line(out, x + 205, y + 60, x + 90, y + 60, C.moss, 6); arrowHead(out, x + 86, y + 60, x + 120, y + 60, C.moss, 22);
    } },
    { name: 'Run', words: 'Try to slip away. Quicker creatures get away more easily, and every failed try makes the next likelier.', foot: 'wild battles only', draw: (x, y) => {
      stamp(out, creature('rushhare'), x + 100, y + 70, 6, { flip: true });
      for (let k = 0; k < 5; k++) line(out, x + 30 + k * 4, y + 100 + k * 18, x + 100 - k * 2, y + 100 + k * 18, C.inkSoft, 5);
      for (let k = 0; k < 3; k++) ellipse(out, x + 34 + k * 14, y + 224 - k * 4, 9, 5, C.paper2);
    } },
    { name: 'Attune', words: 'Bring the foe into your lens. A worn creature of the place\'s colour is easiest. Never hopeless, never certain.', foot: 'wild battles only', draw: (x, y) => {
      glow(out, x + 135, y + 130, 120, hex('#fff0b0'), 0.5, 2);
      stamp(out, creature('slatewick'), x + 75, y + 70, 5, { level: 0.35, hue: null });
      ring(out, x + 135, y + 130, 98, 14, C.brassDark);
      ring(out, x + 135, y + 130, 98, 8, C.brass);
      for (let k = 0; k < 6; k++) { const a = k * 1.1; disc(out, x + 135 + Math.cos(a) * 118, y + 130 + Math.sin(a) * 118, 5, C.goldLight); }
    } },
    { name: 'Bag', words: 'Use something you carry. It costs the turn, and the list shows only what a battle could use.', foot: 'costs the turn', draw: (x, y) => {
      stamp(out, BAG, x + 70, y + 130, 11);
      stamp(out, FLASK, x + 60, y + 60, 6);
      stamp(out, KEY, x + 170, y + 90, 6);
    } },
  ];
  const cw = 272;
  const gap = 24;
  const x0 = 32;
  kinds.forEach((k, i) => {
    const x = x0 + i * (cw + gap);
    const y = 120;
    card(out, x, y, cw, 600, C.paper2);
    rect(out, x + 8, y + 8, cw - 16, 290, mixc(hsl(i * 70 + 20, 0.5, 0.8), C.cream, 0.5));
    k.draw(x, y);
    text(out, k.name, x + 22, y + 318, C.ember, 4);
    paragraph(out, k.words, x + 22, y + 376, cw - 44, 2);
    tag(out, k.foot, x + cw / 2, y + 548, 2, { center: true, fill: C.paper });
  });
  ribbon(out, 'all five fit at once: nothing to scroll to', 750, 790, 3, C.moss);
  return out;
}

// ---- Chapter nine: your hands --------------------------------------------------------------------------------------------------------

/** A friendly keycap with a lit top and a darker foot. */
function key(out, x, y, w, label, colour, h = 62, scale = 3) {
  rect(out, x + 3, y + 8, w, h, mixc(colour, C.black, 0.45));
  rect(out, x, y, w, h, mixc(colour, C.black, 0.25));
  rect(out, x + 3, y + 3, w - 6, h - 10, colour);
  rect(out, x + 6, y + 5, w - 12, 5, mixc(colour, C.white, 0.35));
  centered(out, label, x + w / 2, y + h / 2 - 12, C.ink, scale);
}

export function hands() {
  const out = page('your hands: a keyboard, a pad, a phone');
  const walk = C.mossLight;
  const act = hex('#f0a06a');
  const views = hex('#8cc0e8');
  const menu = hex('#f2d36a');
  const sprint = hex('#c8a0e0');
  // The keyboard.
  card(out, 30, 120, 700, 440, C.paper2);
  text(out, 'keyboard and mouse', 56, 136, C.ember, 3);
  const row = (x, y, items) => items.forEach(([label, c, w = 56], i) => {
    key(out, x + items.slice(0, i).reduce((n, it) => n + (it[2] ?? 56) + 8, 0), y, w, label, c, 56, 2);
  });
  row(56, 186, [['Esc', menu], ['1', views], ['2', views], ['3', views]]);
  row(56, 262, [['Tab', menu, 72], ['Q', walk], ['W', walk], ['E', act], ['P', menu]]);
  row(56, 338, [['Shift', sprint, 92], ['A', walk], ['S', walk], ['D', walk], ['F', act], ['V', views]]);
  key(out, 56, 414, 290, 'Space', act, 56, 2);
  key(out, 564, 340, 56, 'Up', walk, 56, 2);
  key(out, 500, 414, 56, 'Lt', walk, 56, 2);
  key(out, 564, 414, 56, 'Dn', walk, 56, 2);
  key(out, 628, 414, 56, 'Rt', walk, 56, 2);
  stamp(out, creature('rushhare'), 584, 170, 3);
  // The gamepad.
  card(out, 760, 120, 420, 600, C.paper2);
  text(out, 'gamepad', 786, 136, C.ember, 3);
  const gx = 970;
  const gy = 268;
  ellipse(out, gx - 124, gy + 74, 58, 80, hex('#4a4f66'));
  ellipse(out, gx + 124, gy + 74, 58, 80, hex('#4a4f66'));
  ellipse(out, gx, gy, 170, 92, hex('#4a4f66'));
  ellipse(out, gx, gy - 6, 164, 86, hex('#5c6280'));
  rect(out, gx - 150, gy - 106, 84, 20, hex('#8a90a8'));
  rect(out, gx + 66, gy - 106, 84, 20, hex('#8a90a8'));
  disc(out, gx - 96, gy - 14, 38, hex('#2f3348'));
  disc(out, gx - 96, gy - 14, 24, hex('#8a90a8'));
  rect(out, gx - 42, gy + 26, 20, 60, hex('#2f3348'));
  rect(out, gx - 62, gy + 46, 60, 20, hex('#2f3348'));
  disc(out, gx + 70, gy + 36, 26, hex('#2f3348'));
  disc(out, gx + 70, gy + 36, 15, hex('#8a90a8'));
  disc(out, gx + 96, gy - 52, 18, views);
  disc(out, gx + 62, gy - 14, 18, hex('#c7ced8'));
  disc(out, gx + 130, gy - 14, 18, hex('#f08a7a'));
  disc(out, gx + 96, gy + 24, 18, act);
  rect(out, gx - 14, gy - 22, 28, 10, hex('#aab0c8'));
  [[1, gx + 96, gy - 52], [2, gx + 96, gy + 24], [3, gx + 130, gy - 14], [4, gx, gy - 17], [5, gx - 108, gy - 96], [6, gx - 96, gy - 14]].forEach(([n, x, y]) => badge(out, n, x, y, 12));
  [['top: step through the views'], ['bottom: interact and confirm'], ['right: go back'], ['Start: the pause menu'], ['left bumper: sprint'], ['left stick, d-pad: walk']].forEach(([label], i) => {
    badge(out, i + 1, 790, 452 + i * 42 + 8, 12);
    text(out, label, 814, 452 + i * 42, C.ink, 1 + 1);
  });
  stamp(out, creature('bellwren'), 1070, 160, 3);
  // The phone.
  card(out, 1210, 120, 262, 600, C.paper2);
  text(out, 'phone', 1236, 136, C.ember, 3);
  rect(out, 1228, 180, 226, 520, C.ink);
  rect(out, 1238, 192, 206, 496, hex('#cfe6f0'));
  line(out, 1341, 200, 1341, 680, mixc(C.ink, hex('#cfe6f0'), 0.8), 2, 8);
  text(out, 'walk', 1254, 204, C.inkSoft, 2);
  text(out, 'look', 1380, 204, C.inkSoft, 2);
  ring(out, 1290, 440, 34, 4, mixc(C.ink, hex('#cfe6f0'), 0.6));
  disc(out, 1290, 440, 15, mixc(C.ink, hex('#cfe6f0'), 0.5));
  [['Menu', 250], ['Back', 304], ['OK', 358], ['Switch view', 620]].forEach(([label, by]) => {
    const w = label === 'Switch view' ? 150 : 100;
    rect(out, 1436 - w, by, w, 46, label === 'OK' ? act : C.cream);
    frameRect(out, 1436 - w, by, w, 46, C.ink, 2);
    centered(out, label, 1436 - w / 2, by + 15, C.ink, 2);
  });
  stamp(out, creature('emberpup'), 1252, 480, 2);
  // The legend of the keyboard's colours.
  const legend = [['walk and turn', walk], ['interact, confirm', act], ['views: V, 1, 2, 3', views], ['menu and back', menu], ['sprint', sprint]];
  legend.forEach(([label, c], i) => {
    const lx = 40 + i * 140;
    rect(out, lx, 596, 26, 26, c);
    frameRect(out, lx, 596, 26, 26, C.ink, 2);
    paragraph(out, label, lx, 634, 124, 2, C.ink, 18);
  });
  ribbon(out, 'hand, hand and thumb', 750, 770, 3, C.moss);
  paragraph(out, 'Tap the view button to step through the views. Hold it and press a bumper or the trigger on a pad, or slide to a view on a phone, to choose one.', 100, 836, 1300, 2, C.inkSoft);
  return out;
}

// ---- Chapter eleven: what is kept ---------------------------------------------------------------------------------------------------

/** A small browser window with a game in it. */
function browserWindow(out, x, y, w, h, tint) {
  rect(out, x + 6, y + 8, w, h, mixc(C.ink, C.paper, 0.82));
  rect(out, x, y, w, h, C.cream);
  frameRect(out, x, y, w, h, C.ink, 4);
  rect(out, x + 4, y + 4, w - 8, 30, hex('#d8d2c4'));
  for (let k = 0; k < 3; k++) disc(out, x + 22 + k * 22, y + 19, 6, [C.ember, C.gold, C.mossLight][k]);
  rect(out, x + 100, y + 9, w - 130, 20, C.cream);
  rect(out, x + 8, y + 38, w - 16, h - 46, tint);
  for (let k = 0; k < 9; k++) rect(out, x + 8 + k * ((w - 16) / 9), y + h - 70, (w - 16) / 9 + 1, 62, mixc(tint, C.black, 0.1 + 0.05 * (k % 2)));
}

/** A pair of footprints, one left and one right of a line, facing up. */
function footsteps(out, x0, y0, x1, y1, n, c, fade = false) {
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1);
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const side = i % 2 ? 9 : -9;
    const k = fade ? Math.max(0, 1 - t * 1.15) : 1;
    ellipse(out, x + side, y, 7, 11, mixc(C.paper, c, k));
  }
}

export function kept() {
  const out = page('what is kept when you leave');
  const colW = 700;
  // Left: a game played from a link.
  card(out, 40, 110, colW, 700, C.paper2);
  ribbon(out, 'from a link', 40 + colW / 2, 128, 3, C.ember);
  browserWindow(out, 100, 210, 280, 200, hex('#7ab05a'));
  stamp(out, creature('puddlekin'), 200, 300, 4);
  footsteps(out, 240, 560, 240, 440, 7, C.inkSoft);
  // The walk stays when the tab is closed: the game saves itself.
  footsteps(out, 440, 500, 640, 600, 9, C.ember);
  text(out, 'close the tab', 430, 450, C.inkSoft, 2);
  line(out, 420, 440, 400, 400, C.inkSoft, 3);
  // The jar of settings stays on the shelf.
  rect(out, 520, 220, 130, 150, hex('#dbe9ee'));
  frameRect(out, 520, 220, 130, 150, C.ink, 4);
  rect(out, 510, 196, 150, 28, C.woodLight);
  frameRect(out, 510, 196, 150, 28, C.ink, 4);
  centered(out, 'settings', 585, 244, C.ink, 2);
  stamp(out, creature('bellwren'), 561, 290, 2);
  paragraph(out, 'Kept, for each game: the view you like to start in, comfort choices, stage marks, the keys, your language and the volume, and the walk itself.', 80, 650, 620, 2, C.ink);
  paragraph(out, 'The walk saves itself. Come back to the same link and the card offers Continue or New game. Switching tabs or locking the phone only pauses it.', 80, 726, 620, 2, C.inkSoft);
  // Right: the studio's Playtest.
  card(out, 760, 110, colW, 700, C.paper2);
  ribbon(out, 'the Playtest', 760 + colW / 2, 128, 3, C.moss);
  browserWindow(out, 820, 210, 280, 200, hex('#7ab05a'));
  stamp(out, creature('puddlekin'), 920, 300, 4);
  footsteps(out, 960, 560, 960, 440, 7, C.moss);
  footsteps(out, 1160, 500, 1360, 600, 9, C.moss);
  text(out, 'close the tab', 1150, 450, C.inkSoft, 2);
  line(out, 1140, 440, 1120, 400, C.inkSoft, 3);
  // A lamp that keeps burning and a ribbon in the page.
  stamp(out, LANTERN, 1340, 214, 9);
  glow(out, 1372, 268, 60, hex('#fff0b0'), 0.45, 2);
  text(out, 'autosave', 1290, 316, C.ember, 2);
  rect(out, 1262, 340, 26, 70, C.ember);
  rect(out, 1262, 410, 13, 14, C.ember);
  rect(out, 1275, 410, 13, 14, C.cream);
  paragraph(out, 'Saved by itself every so often, and whenever the page is hidden or closed, in your browser: where you are, which way you face, the view, every tile you know, your party and bag, tasks, and your rest point.', 800, 650, 620, 2, C.ink);
  paragraph(out, 'Open the same game in the same browser and it resumes; nothing to choose.', 800, 760, 620, 2, C.inkSoft);
  return out;
}

// ---- Chapter twelve: a game is a folder ---------------------------------------------------------------------------------------------------

export function basket() {
  const out = page('a game is a folder');
  // The cloth.
  const cloth = (x, y) => (Math.floor(x / 36) + Math.floor(y / 36)) % 2 === 0 ? hex('#e8a090') : hex('#fbf0e0');
  for (let y = 560; y < 880; y++) for (let x = 14; x < PW - 14; x++) blend(out, x, y, mixc(cloth(x, y), C.paper, 0.2 + (880 - y) * 0.0006), 1);
  rect(out, 14, 556, PW - 28, 8, C.emberLight);
  // The basket: a woven body with a handle and an open lid.
  const bx = 750;
  const by = 560;
  const wicker = [hex('#c8964c'), hex('#a8742e'), hex('#dcb066')];
  for (let y = by - 150; y < by + 160; y++) {
    const t = (y - (by - 150)) / 310;
    const half = 300 - t * 70;
    for (let x = Math.round(bx - half); x < Math.round(bx + half); x++) {
      const weave = (Math.floor((x + y) / 14) + Math.floor((x - y) / 14)) % 3;
      blend(out, x, y, wicker[(weave + 3) % 3], 1);
    }
  }
  rect(out, bx - 310, by - 168, 620, 28, hex('#8a5a28'));
  rect(out, bx - 310, by - 168, 620, 8, hex('#b88848'));
  for (let k = 0; k < 90; k++) { const a0 = Math.PI + (k / 90) * Math.PI; const a1 = Math.PI + ((k + 1) / 90) * Math.PI; line(out, bx + Math.cos(a0) * 250, by - 168 + Math.sin(a0) * 250 * 0.9, bx + Math.cos(a1) * 250, by - 168 + Math.sin(a1) * 250 * 0.9, hex('#8a5a28'), 18); }
  // Things in the basket: maps, creatures, words, pictures, and a fork.
  for (const [id, dx, dy, sc] of [['emberpup', -170, -222, 5], ['rushhare', 20, -236, 5], ['bellwren', 190, -214, 5]]) stamp(out, creature(id), bx + dx - 60, by + dy - 40, sc);
  rect(out, bx - 310, by - 168, 620, 28, hex('#8a5a28'));
  rect(out, bx - 310, by - 168, 620, 8, hex('#b88848'));
  // A rolled map.
  rect(out, 140, 640, 210, 56, hex('#f0e2b8')); ellipse(out, 140, 668, 14, 28, hex('#d8c48a')); ellipse(out, 350, 668, 14, 28, hex('#e8d9a8'));
  line(out, 170, 656, 214, 676, C.inkSoft, 3); line(out, 214, 676, 260, 652, C.inkSoft, 3); line(out, 260, 652, 320, 680, C.inkSoft, 3);
  rect(out, 236, 640, 12, 56, C.ember);
  // A book of words.
  rect(out, 1090, 630, 230, 150, hex('#5a7aa8'));
  rect(out, 1100, 640, 210, 130, C.cream);
  for (let k = 0; k < 5; k++) line(out, 1120, 668 + k * 22, 1290 - (k % 2) * 40, 668 + k * 22, C.inkSoft, 3);
  rect(out, 1090, 630, 18, 150, hex('#3f5a85'));
  // A framed picture.
  rect(out, 1330, 590, 130, 150, C.woodDark);
  rect(out, 1340, 600, 110, 130, hex('#a8d0ec'));
  ellipse(out, 1395, 700, 50, 26, hex('#6aa04a'));
  leafyTree(out, 1405, 700, 70);
  disc(out, 1360, 626, 12, C.gold);
  // A fork, stuck into the cloth.
  rect(out, 470, 760, 14, 100, hex('#c0c4cc'));
  for (const dx of [-14, 0, 14]) rect(out, 468 + dx / 2 + (dx === 0 ? 0 : dx / 2), 706, 6, 56, hex('#c0c4cc'));
  rect(out, 466, 750, 20, 14, hex('#c0c4cc'));
  // Labels.
  callout(out, 'maps: where the tiles, walls, regions and people are', 70, 180, 240, 640, { scale: 2, maxWidth: 270, line: C.ember });
  callout(out, 'creatures, moves, items, tasks: the project file', 500, 130, bx - 20, by - 290, { scale: 2, maxWidth: 300, line: C.moss });
  callout(out, 'words: a string table for each language', 1040, 150, 1180, 640, { scale: 2, maxWidth: 300, line: hex('#4a90c8') });
  callout(out, 'pictures: the art of the tiles and figures', 1090, 290, 1395, 610, { scale: 2, maxWidth: 300, line: C.goldDeep });
  callout(out, 'fork it: copy the folder, rename it, change what you like', 160, 790, 466, 800, { scale: 2, maxWidth: 270, line: C.inkSoft });
  return out;
}

// ---- Chapter seven: four kinds of thing -----------------------------------------------------------------------------------------------------

export function items() {
  const out = page('four kinds of thing in the bag', { height: 560 });
  const list = [
    [TONIC, 'Tonic', 'mends vigor, in a battle or out of one', 11],
    [STONE, 'Whetstone', 'raises one stat for the rest of a battle', 11],
    [GLASS, 'Lens filter', 'helps your next try to attune a creature', 12],
    [KEY, 'Key', 'nothing of its own: the story looks for it', 11],
  ];
  const cw = 330;
  list.forEach(([spr, name, words, sc], i) => {
    const x = 36 + i * (cw + 30);
    card(out, x, 110, cw, 380, C.paper2);
    rect(out, x + 8, 118, cw - 16, 230, mixc(hsl(i * 80 + 30, 0.5, 0.82), C.cream, 0.5));
    glowRings(out, x + cw / 2, 234, 90, C.cream, 0.5, 4);
    stamp(out, spr, Math.round(x + cw / 2 - (spr.w * sc) / 2), Math.round(234 - (spr.h * sc) / 2), sc);
    text(out, name, x + 22, 372, C.ember, 3);
    paragraph(out, words, x + 22, 424, cw - 44, 2);
  });
  return out;
}

// ---- Chapter one: a crate becomes a tree ----------------------------------------------------------------------------------------------------

/** A tile of the world with a tree on it, 32 cells square: sky, a crown with a lit side, a trunk, grass, and a few flowers. */
function treeTile() {
  const t = spriteOf(32, 32);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < 32 && y < 32) t.cells[y * 32 + x] = c; };
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) set(x, y, y < 22 ? mixc(hex('#a8d4f0'), hex('#e0f0f8'), y / 22) : mixc(hex('#6aa84a'), hex('#4f8a3c'), (y - 22) / 10));
  for (let y = 14; y < 27; y++) for (let x = 14; x < 18; x++) set(x, y, x < 16 ? hex('#7a4e2c') : hex('#5a3720'));
  for (let y = 2; y < 20; y++) for (let x = 6; x < 26; x++) {
    const dx = (x + 0.5 - 16) / 10;
    const dy = (y + 0.5 - 11) / 9;
    if (dx * dx + dy * dy > 1) continue;
    set(x, y, dx + dy < -0.2 ? hex('#7cc454') : dx + dy > 0.7 ? hex('#2f6a2c') : hex('#4a9a3a'));
  }
  for (const [x, y] of [[4, 28], [9, 30], [22, 29], [27, 26], [12, 27]]) set(x, y, hex('#ffe066'));
  return t;
}

export function crateToTree() {
  const out = page('one tile, four levels of knowing', { height: 640 });
  const levels = [[0, 'unseen'], [0.25, 'sketch'], [0.5, 'mono'], [0.72, 'spectrum']];
  levels.forEach(([e, label], i) => {
    const x = 36 + i * 360;
    card(out, x, 110, 330, 400, C.paper2);
    stamp(out, treeTile(), x + 17, 126, 10, { level: e, hue: 118 });
    centered(out, label, x + 165, 460, C.ember, 3);
  });
  paragraph(out, 'The same tile, drawn through the same rule at four levels of knowing. Far ground looks like crates stacked on crates because it is drawn from only a few blocks.', 60, 540, 1380, 2, C.inkSoft);
  return out;
}

// ---- The glossary: a lantern and its moth ------------------------------------------------------------------------------------------------------

export function lanternMoth() {
  const out = paperCanvas(700, 500);
  rect(out, 0, 0, 700, 500, C.night);
  stars(out, 0, 0, 700, 360, 60, 5, C.goldLight);
  glow(out, 350, 260, 260, hex('#ffd890'), 0.55, 2);
  glow(out, 350, 260, 120, hex('#fff6c8'), 0.6, 2);
  stamp(out, LANTERN, 350 - 7 * 16, 130, 16);
  rect(out, 336, 306, 28, 190, C.woodDark);
  // Moths round the glass.
  const m = (cx, cy, s, c) => { ellipse(out, cx - 5 * s, cy, 5 * s, 3.4 * s, c); ellipse(out, cx + 5 * s, cy, 5 * s, 3.4 * s, c); rect(out, cx - s / 2, cy - 3 * s, s, 6 * s, C.ink); };
  m(212, 170, 4, hex('#fff3b0'));
  m(498, 250, 3, hex('#ffe9a0'));
  m(400, 90, 2, hex('#fff6c8'));
  m(260, 340, 2, hex('#fff6c8'));
  stamp(out, creature('wickmoth'), 480, 330, 4);
  for (let y = 0; y < 500; y++) { blend(out, 0, y, C.ember, 1); blend(out, 699, y, C.ember, 1); }
  rect(out, 0, 0, 700, 4, C.ember);
  rect(out, 0, 496, 700, 4, C.ember);
  rect(out, 0, 0, 4, 500, C.ember);
  rect(out, 696, 0, 4, 500, C.ember);
  return out;
}

export const PLATES2 = { unknownCreature, hueWheel, fiveChoices, hands, kept, basket, items, crateToTree, lanternMoth };
void [CAPTURED_VALUE, BAG, BELL, CRATE, KETTLE, SIGNPOST, badge, crateTree, silhouette];

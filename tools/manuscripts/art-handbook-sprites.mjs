// Hand-authored pixel art for the handbook's front pages: Teasel the lamp-keeper, the lamp-hut at Oldcairn, trees,
// a ferry, a cairn and the little creatures of the Lowlight. Each function returns a transparent layer (a frame whose
// undrawn pixels have alpha 0) that `paste` lays onto a page; colours are 0..1 triples. Nothing here is random: texture
// comes from the engine's integer hash, so the same call gives the same pixels.

import { hash, hex, layer, mix, pdisc, pellipse, pline, poly, prect, recolor, setPx, solid, sprite, outline, smooth } from './art-handbook-kit.mjs';

const dark = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ---- Teasel, from behind, with her keeper's pole ---------------------------------------------------------------

/**
 * Teasel the lamp-keeper seen from behind: a hooded cloak, a knitted scarf, a satchel and a crook pole whose lantern
 * hangs at the top right. The warm rim light on her right side (the lantern's side) is part of the drawing.
 * Layer size 72 by 96; her feet are at the bottom row.
 */
export function teasel() {
  const f = layer(72, 96);
  const CLOAK = hex('#3a4a74');
  const CLOAK_D = hex('#222c4a');
  const CLOAK_L = hex('#5568a0');
  const RIM = hex('#ffc070');
  const COOL = hex('#9fb4e6');
  const cx = 26;
  // The cloak: a bell from the shoulders to a scalloped hem.
  const cloak = [[cx - 9, 31], [cx - 15, 35], [cx - 18, 46], [cx - 21, 62], [cx - 24, 80]];
  const right = [[cx + 9, 31], [cx + 15, 35], [cx + 18, 46], [cx + 21, 62], [cx + 24, 80]];
  const hem = [];
  for (let i = 0; i <= 12; i++) {
    const x = cx - 25 + (i * 50) / 12;
    hem.push([x, 93 - (i % 2 === 0 ? 0 : 2) - 1.5 * Math.sin(i * 1.7)]);
  }
  poly(f, [...cloak, ...hem, ...right.reverse()], (x, y) => CLOAK);
  // The hood: a tall teardrop with a soft point, leaning a little toward the lamp.
  const hood = [[cx + 3, 3], [cx + 8, 6], [cx + 12, 12], [cx + 14, 19], [cx + 13, 26], [cx + 11, 32], [cx - 11, 32], [cx - 14, 26], [cx - 15, 19], [cx - 13, 12], [cx - 8, 6], [cx - 3, 1]];
  poly(f, hood, CLOAK);
  // The mantle over the shoulders.
  poly(f, [[cx - 13, 29], [cx - 19, 34], [cx - 21, 41], [cx - 15, 45], [cx, 47], [cx + 15, 45], [cx + 21, 41], [cx + 19, 34], [cx + 13, 29]], CLOAK_L);
  // Raised right arm in a heavy sleeve, up to the pole.
  poly(f, [[cx + 15, 33], [cx + 22, 30], [cx + 27, 20], [cx + 29, 12], [cx + 33, 12], [cx + 33, 22], [cx + 27, 36], [cx + 19, 44]], CLOAK_L);
  // Folds: dark streaks climbing from the hem, a seam down the hood.
  for (let i = 0; i < 11; i++) {
    const x = cx - 20 + i * 4 + (hash(i, 1, 8) > 0.5 ? 1 : 0);
    const top = 50 + Math.floor(hash(i, 2, 8) * 22);
    for (let y = top; y < 90; y++) if (solid(f, x, y) && y < 90 - (i % 2)) setPx(f, x + Math.round((y - top) * (x - cx) * 0.012), y, CLOAK_D);
  }
  pline(f, cx, 4, cx + 1, 28, CLOAK_D);
  pline(f, cx - 12, 30, cx + 11, 30, CLOAK_D);
  // The scarf: warm wool at the neck, one end hanging on the left.
  const SCARF = hex('#d9592e');
  const SCARF_D = hex('#a23a22');
  poly(f, [[cx - 12, 27], [cx + 12, 27], [cx + 13, 32], [cx, 34], [cx - 13, 32]], (x, y) => ((x + y) % 4 < 2 ? SCARF : SCARF_D));
  poly(f, [[cx - 12, 32], [cx - 8, 32], [cx - 9, 46], [cx - 13, 47]], (x, y) => ((x + y) % 4 < 2 ? SCARF : SCARF_D));
  for (let i = 0; i < 4; i++) setPx(f, cx - 13 + i, 48 + (i % 2), SCARF_D);
  // Grey hair at the nape under the hood.
  for (let i = 0; i < 9; i++) setPx(f, cx - 4 + i, 33 + (i % 3 === 0 ? 1 : 0), hex('#cfd2d8'));
  // The satchel on her left hip, with its strap across the back.
  prect(f, cx - 20, 56, 11, 12, hex('#8a5a32'));
  prect(f, cx - 20, 56, 11, 2, hex('#a8733f'));
  prect(f, cx - 16, 60, 3, 3, hex('#d8b25a'));
  pline(f, cx + 12, 33, cx - 17, 57, hex('#6d4626'));
  pline(f, cx + 12, 34, cx - 17, 58, hex('#6d4626'));
  // Boots under the hem.
  prect(f, cx - 12, 92, 8, 4, hex('#1c1820'));
  prect(f, cx + 3, 92, 8, 4, hex('#1c1820'));
  // The crook pole: a staff in her raised hand, hooked at the top, with the lantern hanging from the crook.
  const WOOD = hex('#7a5430');
  const WOOD_L = hex('#a87a46');
  for (let y = 6; y < 94; y++) {
    setPx(f, cx + 32, y, WOOD);
    setPx(f, cx + 33, y, y % 5 === 0 ? WOOD_L : WOOD);
  }
  pline(f, cx + 32, 6, cx + 34, 3, WOOD);
  pline(f, cx + 34, 3, cx + 38, 3, WOOD);
  pline(f, cx + 38, 3, cx + 38, 6, WOOD);
  // Her hand over the pole.
  prect(f, cx + 29, 18, 7, 5, hex('#2c3558'));
  // The lantern: iron cap, glass of flame, base.
  const lx = cx + 33;
  const ly = 6;
  prect(f, lx + 1, ly, 8, 2, hex('#2a2430'));
  prect(f, lx + 2, ly - 1, 6, 1, hex('#2a2430'));
  prect(f, lx + 1, ly + 2, 8, 9, hex('#ffe9a0'));
  prect(f, lx + 3, ly + 3, 4, 6, hex('#fffbe8'));
  prect(f, lx, ly + 2, 1, 9, hex('#2a2430'));
  prect(f, lx + 9, ly + 2, 1, 9, hex('#2a2430'));
  prect(f, lx + 1, ly + 11, 8, 2, hex('#2a2430'));
  // Rim light: warm along the cloak's edge nearest the lantern, cool on the far edge.
  recolor(f, (x, y, c) => {
    if (c[0] > 0.8 && c[1] > 0.8) return c;
    const edgeR = !solid(f, x + 1, y) || !solid(f, x + 2, y);
    const edgeL = !solid(f, x - 1, y);
    const edgeT = !solid(f, x, y - 1);
    const d = Math.hypot(x - (lx + 5), y - (ly + 6));
    const warm = smooth(70, 6, d);
    if (edgeR && c[0] < 0.7) return mix(c, RIM, 0.35 + 0.6 * warm);
    if (edgeT && x > cx - 4) return mix(c, RIM, 0.25 + 0.6 * warm);
    if (edgeL && c[0] < 0.7) return mix(c, COOL, 0.45);
    return mix(c, RIM, 0.28 * warm);
  });
  return f;
}

// ---- The lamp-hut at Oldcairn ----------------------------------------------------------------------------------

/**
 * A small stone-footed cottage with a glass lantern-room on its ridge, a lit door and two lit windows, a chimney
 * and its smoke. Layer 84 by 78; the ground line is the bottom row; the lantern-room's flame is at (42, 14).
 * `lit` (0..1) is how much of the ground floor's warm light shows; the roof and walls take the colours given.
 */
export function hut(tint = c => c) {
  const f = layer(84, 80);
  const T = (hexcode) => tint(hex(hexcode));
  const STONE = [T('#6c6670'), T('#807a84'), T('#58525e')];
  const PLASTER = T('#d9c9a4');
  const PLASTER_D = T('#b9a784');
  const BEAM = T('#4a3426');
  const ROOF = [T('#3f4f78'), T('#4d5f8c'), T('#33426a')];
  // Footing of rough stones.
  for (let y = 66; y < 78; y++) {
    for (let x = 6; x < 78; x++) {
      const row = Math.floor((y - 66) / 4);
      const off = row % 2 ? 4 : 0;
      const mortar = (y - 66) % 4 === 3 || (x + off) % 8 === 7;
      setPx(f, x, y, mortar ? STONE[2] : STONE[Math.floor(hash(Math.floor((x + off) / 8), row, 5) * 2)]);
    }
  }
  // Walls: plaster between timbers.
  prect(f, 9, 40, 66, 26, PLASTER);
  for (let y = 40; y < 66; y++) for (let x = 9; x < 75; x++) if (hash(x, y, 9) > 0.93) setPx(f, x, y, PLASTER_D);
  for (const x of [9, 29, 53, 73]) prect(f, x, 40, 3, 26, BEAM);
  prect(f, 9, 40, 66, 3, BEAM);
  prect(f, 9, 62, 66, 3, BEAM);
  pline(f, 12, 62, 28, 43, BEAM);
  pline(f, 56, 43, 72, 62, BEAM);
  // The lit door, with a step.
  poly(f, [[34, 66], [34, 51], [36, 48], [46, 48], [48, 51], [48, 66]], hex('#ffcf74'));
  poly(f, [[36, 66], [36, 52], [37, 50], [45, 50], [46, 52], [46, 66]], hex('#ffe9a8'));
  prect(f, 40, 50, 2, 16, hex('#a8693a'));
  prect(f, 32, 66, 18, 3, T('#9a949c'));
  // Two lit windows with crossbars.
  for (const wx of [14, 60]) {
    prect(f, wx, 48, 11, 11, BEAM);
    prect(f, wx + 1, 49, 9, 9, hex('#ffd480'));
    prect(f, wx + 1, 49, 9, 3, hex('#ffeeb0'));
    prect(f, wx + 5, 49, 1, 9, BEAM);
    prect(f, wx + 1, 53, 9, 1, BEAM);
  }
  // The roof: a steep gable of slate courses, overhanging the walls.
  const roof = [[2, 42], [42, 14], [82, 42]];
  poly(f, roof, (x, y) => {
    const course = Math.floor((y - 14) / 4);
    const edge = (x + (course % 2 ? 4 : 0)) % 8 === 0 || (y - 14) % 4 === 3;
    const c = ROOF[Math.floor(hash(Math.floor((x + (course % 2 ? 4 : 0)) / 8), course, 6) * 3)];
    return edge ? ROOF[2] : c;
  });
  pline(f, 2, 42, 42, 14, BEAM);
  pline(f, 82, 42, 42, 14, BEAM);
  pline(f, 3, 43, 81, 43, BEAM);
  // The chimney and its smoke.
  prect(f, 60, 18, 8, 17, T('#7b6868'));
  prect(f, 59, 16, 10, 3, T('#5e4e52'));
  // The lantern-room on the ridge: a glass cage with a flame and a little cap.
  prect(f, 36, 4, 12, 12, BEAM);
  prect(f, 37, 5, 10, 10, hex('#fff2b8'));
  prect(f, 39, 7, 6, 6, hex('#ffffff'));
  prect(f, 41, 4, 2, 12, BEAM);
  poly(f, [[34, 5], [42, 0], [50, 5]], ROOF[2]);
  setPx(f, 42, -1, hex('#fff2b8'));
  return f;
}

// ---- Trees, a cairn, a boat ------------------------------------------------------------------------------------

/** A round-crowned tree, `h` pixels tall: a short trunk and a crown of overlapping lobes, lit from the upper left. Layer about 0.8 h wide by h. */
export function tree(h, seed = 0, crown = hex('#3f8a4a'), trunk = hex('#5a3d28')) {
  const w = Math.round(h * 0.82);
  const f = layer(w, h);
  const tw = Math.max(2, Math.round(h * 0.1));
  const ch = Math.round(h * 0.74);
  poly(f, [[w / 2 - tw / 2 - 1, h], [w / 2 - tw / 2, h * 0.55], [w / 2 + tw / 2, h * 0.55], [w / 2 + tw / 2 + 1, h]], trunk);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(i, seed, 3);
    const rr = 0.17 + 0.1 * hash(i, seed, 4);
    const lx = w / 2 + Math.cos(a) * w * 0.27;
    const ly = ch * 0.5 + Math.sin(a) * ch * 0.3;
    pdisc(f, lx, ly, rr * w * 1.05, crown);
  }
  pdisc(f, w / 2, ch * 0.48, w * 0.26, crown);
  recolor(f, (x, y, c) => {
    if (Math.abs(c[0] - trunk[0]) < 0.02 && Math.abs(c[1] - trunk[1]) < 0.02) return dark(c, 0.8 + 0.3 * (1 - x / w));
    const n1 = hash(x, y, seed + 7);
    const light = 1.2 - 0.55 * (x / w) - 0.5 * (y / ch) + (n1 - 0.5) * 0.3;
    return dark(c, Math.max(0.45, Math.min(1.25, light)));
  });
  return f;
}

/** A conifer: stacked skirts, `h` pixels tall. */
export function conifer(h, seed = 0, crown = hex('#2f6f58')) {
  const w = Math.round(h * 0.55);
  const f = layer(w, h);
  prect(f, Math.round(w / 2) - 1, h - Math.round(h * 0.14), 2, Math.round(h * 0.14), hex('#4a3322'));
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const top = Math.round((t * h * 0.78) / tiers);
    const bot = Math.round(((t + 1.55) * h * 0.78) / tiers);
    const half = (w / 2) * (0.45 + (0.55 * (t + 1)) / tiers);
    poly(f, [[w / 2, top], [w / 2 + half, bot], [w / 2 - half, bot]], (x, y) => dark(crown, Math.max(0.5, Math.min(1.2, 1.1 - 0.5 * (x / w) + (hash(x, y, seed) - 0.5) * 0.25))));
  }
  return f;
}

/** A cairn: a stack of flat stones, `h` pixels tall (the namesake of Oldcairn). */
export function cairn(h) {
  const w = Math.round(h * 0.8);
  const f = layer(w, h);
  const rows = Math.max(3, Math.round(h / 5));
  for (let i = 0; i < rows; i++) {
    const rw = w * (1 - (i * 0.78) / rows) * (0.86 + 0.14 * hash(i, 1, 4));
    const rh = Math.round(h / rows);
    const y = h - (i + 1) * rh;
    pellipse(f, w / 2 + (hash(i, 2, 4) - 0.5) * 3, y + rh / 2, rw / 2, rh * 0.62, mix(hex('#8c8794'), hex('#6c6772'), hash(i, 3, 4)));
  }
  recolor(f, (x, y, c) => dark(c, 0.8 + 0.4 * (1 - x / w) + (hash(x, y, 2) - 0.5) * 0.12));
  return f;
}

/** A flat ferry with a short mast and a hanging lantern, 56 by 36, waterline at the bottom. */
export function ferry() {
  const f = layer(56, 36);
  const HULL = hex('#6a4a34');
  const HULL_D = hex('#4a3224');
  poly(f, [[2, 24], [54, 24], [48, 33], [8, 33]], (x, y) => (y > 29 ? HULL_D : HULL));
  prect(f, 0, 22, 56, 3, hex('#8a6648'));
  for (let x = 6; x < 52; x += 6) prect(f, x, 26, 1, 6, HULL_D);
  prect(f, 27, 2, 2, 22, hex('#3a2a20'));
  poly(f, [[29, 4], [46, 12], [29, 16]], hex('#e8dcc0'));
  prect(f, 12, 14, 8, 9, hex('#2a2430'));
  prect(f, 13, 15, 6, 7, hex('#ffd480'));
  prect(f, 15, 16, 2, 4, hex('#fffbe8'));
  pline(f, 16, 14, 16, 8, hex('#3a2a20'));
  prect(f, 5, 17, 2, 6, hex('#3a2a20'));
  prect(f, 47, 17, 2, 6, hex('#3a2a20'));
  pline(f, 6, 17, 48, 17, hex('#3a2a20'));
  return f;
}

// ---- The creatures ---------------------------------------------------------------------------------------------

const P = {
  k: hex('#1c1620'),
  w: hex('#ffffff'),
  e: hex('#fff0a0'),
};

/** Little creatures of the Lowlight, as character grids: 'a' body, 'b' shade, 'c' light, 'd' accent, 'k' ink, 'w' eye white. */
const CREATURE_ROWS = {
  mistling: [
    '....aaaaaa....',
    '..aaccccccaa..',
    '.aaccccccccaa.',
    '.accwwccwwcca.',
    'acccwkccwkccca',
    'acccwwccwwccca',
    'aaccccccccccaa',
    'aaaaaaaaaaaaaa',
    '.abaabaabaaba.',
    '..b.bb..bb.b..',
  ],
  duskmoth: [
    'dd........dd',
    'dddd..a.dddd',
    'ddcddaaadcdd',
    '.dccdaaadccd',
    '..dcddaddcd.',
    '...dddakddd.',
    '....dd.a.dd.',
  ],
  reedling: [
    '...aaa....',
    '..aaaaa...',
    '..aawaadd.',
    '..aakaaddd',
    '..aaaaad..',
    '.bbaaaaa..',
    'bbbbaaaab.',
    '..bbbbbb..',
    '...d..d...',
    '...d..d...',
  ],
  brookit: [
    '..aa....aa..',
    '.awka..awka.',
    '.aaaaaaaaaa.',
    'aaaaaaaaaaaa',
    'abaaccccaaba',
    '.bbaaccaabb.',
    '..b.bbbb.b..',
    '.bb......bb.',
  ],
  thistlemaw: [
    '.d..d..d..d.',
    '..dd.dd.dd..',
    '.aaaaaaaaaa.',
    'aaaawaawaaaa',
    'aaaakaakaaaa',
    'aaaaaaaaaaaa',
    'abakwkwkwkba',
    'abbawkwkwkab',
    '.bbbbbbbbbb.',
    '..bb....bb..',
  ],
  cindrel: [
    '..d....d..',
    '.ddd..ddd.',
    '.aaaaaaaa.',
    'aawkaawkaa',
    'aaaaaaaaaa',
    'abcccccbba',
    '.bbbbbbbb.',
    '.bb....bb.',
  ],
  sunnet: [
    'd..dd..dd..d',
    '.d.dddddd.d.',
    '..dddaadddd.',
    '.ddaawaaddd.',
    'ddaaakaaadd.',
    '.ddaaaaaadd.',
    '..ddbbbbdd..',
    '...bb..bb...',
  ],
  kilnback: [
    '....bbbb....',
    '..bbbbbbbb..',
    '.bbdbbbbdbb.',
    'bbbbbbbbbbbb',
    'aaaaaaaaaaab',
    'aawkaaaaaaab',
    'aaaaaaaaaaab',
    '.bb.bb..bb..',
  ],
};

/** The names of the creature sprites. */
export const CREATURES = Object.keys(CREATURE_ROWS);

/** A creature as a sprite (cells), coloured `body` with its usual shades; `ink` outlines it when given. */
export function creature(name, body, accent = hex('#f0c040'), withOutline = true) {
  const palette = { a: body, b: mix(body, hex('#201830'), 0.35), c: mix(body, hex('#ffffff'), 0.4), d: accent, k: P.k, w: P.w };
  const s = sprite(CREATURE_ROWS[name], palette);
  return withOutline ? outline(s, hex('#241c2c')) : s;
}

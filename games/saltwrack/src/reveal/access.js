// Reveal that does not depend on colour vision (backlog R-09).
//
// The reveal's main signal is colour, so a player who cannot tell hues apart needs a second
// channel. This module is pure and holds three things:
//   1. Stage marks: a small pattern per stage (dots, bars, diagonals, crosshatch) laid over the
//      picture, so the stage reads in gray. Detail (texels) and mist already carry a little of it;
//      the marks make it measurable. They are off by default and then change nothing.
//   2. A thinner mist, for the high-contrast option.
//   3. Colour-vision simulation (used by tests and tools/access-check.mjs, never by a view) and a
//      check that the signature hues of neighbouring regions stay apart under it.
// docs/REVEAL.md ("Reveal without colour vision") is the prose version.

import {           hslToRgb } from '../core/color.js';
                                                             

/** What the player asked for. Both off (or no object at all) leaves the picture exactly as it is. */
                                
                                              
                          
                                                  
                              
 

/** The part of the settings the options come from; the app's settings satisfy it. */
                                 
                                  
                               
 

/** The view options for some settings: undefined when nothing is asked for. */
export function accessOptions(s                )                            {
  if (s.stageCues !== true && s.highContrast !== true) return undefined;
  return { cues: s.stageCues === true, thinMist: s.highContrast === true };
}

/** The mist is multiplied by this when it is thinned. */
export const THIN_MIST = 0.45;

/** Marks are cells of a CELLS x CELLS grid laid over each tile (or wall face). */
export const CELLS = 8;

/** The mark pattern of each stage: true where the cell is marked. Unseen is bare; each later stage marks more, and differently. */
export const STAGE_MARKS                                                                     = {
  unseen: () => false,
  sketch: (cx, cy) => cx % 2 === 1 && cy % 4 === 1,
  mono: (_cx, cy) => cy % 4 === 3,
  spectrum: (cx, cy) => (cx + cy) % 3 === 0,
  metallic: (cx, cy) => (cx + cy) % 4 === 0 || (cx - cy + CELLS) % 4 === 0,
};

/** How far a marked pixel moves toward ink (on light ground) or paper (on dark ground). */
export const MARK_STRENGTH = 0.92;
const INK = 0;
const PAPER = 1;
/** A marked pixel ends below `DARK_MARK` or above `LIGHT_MARK` in luminance, whatever it lay on. */
export const DARK_MARK = 0.1;
export const LIGHT_MARK = 0.88;
/** How far inside the mark thresholds unmarked ground is kept while the marks are shown. */
const BAND_MARGIN = 0.04;

/** Is the point (u, v), each in [0, 1) across the tile, marked at this stage? */
export function marked(stage             , u        , v        )          {
  return STAGE_MARKS[stage](Math.floor(u * CELLS) % CELLS, Math.floor(v * CELLS) % CELLS);
}

/** Lay the stage's mark over the colour in `out` (red, green, blue in [0, 1]) at (u, v) across the tile. */
export function accessInto(out                         , p              , u        , v        )       {
  if (p.stage === 'unseen') return;
  const luma = 0.2126 * out[0]  + 0.7152 * out[1]  + 0.0722 * out[2] ;
  if (!marked(p.stage, u, v)) {
    // Keep ground that is not marked off the extremes the marks use, so a bright glint or a pale
    // tile cannot pass for a mark: too light is dimmed, too dark is lifted, the hue kept either way.
    if (luma > LIGHT_MARK - BAND_MARGIN) for (let i = 0; i < 3; i++) out[i] = out[i]  * ((LIGHT_MARK - BAND_MARGIN) / luma);
    else if (luma < DARK_MARK + BAND_MARGIN) for (let i = 0; i < 3; i++) out[i] = out[i]  + (DARK_MARK + BAND_MARGIN - luma);
    return;
  }
  const target = luma > 0.45 ? INK : PAPER;
  for (let i = 0; i < 3; i++) out[i] = out[i]  + (target - out[i] ) * MARK_STRENGTH;
}

/**
 * A reveal lookup (such as `revealCache(tuning)`) with the mist thinned. With `thinMist` off it is the
 * lookup itself, so nothing changes. Thinned values are made once per source value.
 */
export function accessReveal(lookup                             , access                           )                              {
  if (access?.thinMist !== true) return lookup;
  const thinned = new WeakMap                            ();
  return e => {
    const p = lookup(e);
    let t = thinned.get(p);
    if (t === undefined) {
      t = { ...p, mist: p.mist * THIN_MIST };
      thinned.set(p, t);
    }
    return t;
  };
}

// --- Reading the marks back (tests and the check tool) ---

/**
 * Which stage a tile's marks say it is, from a CELLS x CELLS grid (row-major) giving for each cell the
 * share of its pixels (0 to 1) whose luminance is at an extreme, see `isMarkLuma`. For each stage it
 * takes the mean share over that stage's marked cells minus the mean over its other cells, and the
 * best stage wins; too weak a best means the bare, unseen look. Ground that itself reaches the
 * extremes lowers every score but not the right one's lead.
 */
export function readStage(cells                   )              {
  let best              = 'unseen';
  let bestScore = READ_THRESHOLD;
  for (const stage of ['sketch', 'mono', 'spectrum', 'metallic']         ) {
    let on = 0;
    let onExtreme = 0;
    let offExtreme = 0;
    for (let i = 0; i < CELLS * CELLS; i++) {
      if (STAGE_MARKS[stage](i % CELLS, Math.floor(i / CELLS))) {
        on++;
        onExtreme += cells[i] ;
      } else offExtreme += cells[i] ;
    }
    const score = onExtreme / on - offExtreme / (CELLS * CELLS - on);
    if (score > bestScore) {
      bestScore = score;
      best = stage;
    }
  }
  return best;
}

const READ_THRESHOLD = 0.5;

/** Is a luminance one a mark leaves behind (a mark ends at an extreme whatever it lay on)? */
export const isMarkLuma = (luma        )          => luma < DARK_MARK || luma > LIGHT_MARK;

// --- Colour-vision simulation ---

                                                        
export const DEFICIENCIES                        = ['protan', 'deutan', 'tritan'];

// Full-severity matrices on linear light (Machado, Oliveira and Fernandes, 2009).
const MATRIX                                                  = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

const toLinear = (c        )         => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c        )         => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const unit = (c        )         => (c < 0 ? 0 : c > 1 ? 1 : c);

/** How a colour looks to someone with the given deficiency (red, green, blue in [0, 1]). */
export function simulate(c     , kind            )      {
  const m = MATRIX[kind];
  const r = toLinear(c[0]);
  const g = toLinear(c[1]);
  const b = toLinear(c[2]);
  return [0, 1, 2].map(i => toGamma(unit(m[i * 3]  * r + m[i * 3 + 1]  * g + m[i * 3 + 2]  * b)))                  ;
}

/** A colour with the colour removed: its luminance on all three channels. */
export function grayscale(c     )      {
  const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return [y, y, y];
}

/** CIE L*a*b* (D65) of an sRGB colour. */
export function toLab(c     )                                    {
  const r = toLinear(c[0]);
  const g = toLinear(c[1]);
  const b = toLinear(c[2]);
  const f = (t        )         => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** The distance between two colours in L*a*b* (CIE76): about 2.3 is just noticeable, 20 or more is plain. */
export function deltaE(a     , b     )         {
  const p = toLab(a);
  const q = toLab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// --- Region hues ---

/** How a signature hue is shown for the comparison: a strong, mid-light colour of that hue. */
export const sampleOf = (hue        )      => hslToRgb([hue, 0.7, 0.5]);

/** Two regions closer than this (CIE76) under some way of seeing are flagged. */
export const MIN_HUE_DELTA_E = 25;

                          
                                                                          
                          
                                        
                                        
 

/** How far apart two signature hues stay, taking the worst way of seeing. */
export function hueSeparation(a        , b        )          {
  const ca = sampleOf(a);
  const cb = sampleOf(b);
  let worst          = { deltaE: deltaE(ca, cb), under: 'normal' };
  for (const kind of DEFICIENCIES) {
    const d = deltaE(simulate(ca, kind), simulate(cb, kind));
    if (d < worst.deltaE) worst = { deltaE: d, under: kind };
  }
  return worst;
}

                           
                                                      
                     
                     
                         
 

/**
 * Pairs of regions that touch (share an edge between tiles, row-major `regions` of the given width)
 * whose signature hues come closer than `MIN_HUE_DELTA_E` under some way of seeing.
 */
export function adjacentHueClashes(regions                   , width        , hues                   , limit = MIN_HUE_DELTA_E)             {
  const seen = new Set        ();
  const n = regions.length;
  const touch = (i        , j        )       => {
    const a = regions[i] ;
    const b = regions[j] ;
    if (a !== b) seen.add(Math.min(a, b) * 256 + Math.max(a, b));
  };
  for (let i = 0; i < n; i++) {
    if ((i + 1) % width !== 0 && i + 1 < n) touch(i, i + 1);
    if (i + width < n) touch(i, i + width);
  }
  const out             = [];
  for (const key of [...seen].sort((x, y) => x - y)) {
    const a = Math.floor(key / 256);
    const b = key % 256;
    if (hues[a] === undefined || hues[b] === undefined) continue;
    const pair = hueSeparation(hues[a] , hues[b] );
    if (pair.deltaE < limit) out.push({ a, b, pair });
  }
  return out;
}

/** The sentence for a clash, naming both regions and the way of seeing. */
export function clashMessage(map        , nameA        , nameB        , c          )         {
  const way = c.pair.under === 'normal' ? 'even with full colour vision' : `to someone with ${c.pair.under} colour vision`;
  return `In '${map}' the regions '${nameA}' and '${nameB}' touch, but their hues are hard to tell apart ${way} (distance ${c.pair.deltaE.toFixed(0)}, least ${MIN_HUE_DELTA_E}). Move one hue further round the wheel.`;
}

// The reveal contract: how much a place has been explored decides how it looks.
//
// Every view (top-down, first-person, menus, and later audio) reads the same
// exploration value e in [0, 1] and passes its colours through the same two
// functions. A view may not invent its own ramp. docs/REVEAL.md is the prose
// version; tests/reveal.test.ts holds the invariants.

import { clamp, smoothstep } from '../core/math.js';
import {           hslToRgbInto, hueDelta, rgbToHslInto } from '../core/color.js';
import {                   snapHue } from './order.js';

/** A smoothstep ramp: the parameter is 0 at or below `from` and 1 at or above `to`. */
                       
                        
                      
 

/**
 * Every number that shapes the reveal curves, as plain data (a project may carry one).
 * `DEFAULT_TUNING` holds the shipped values; `checkTuning` says whether a tuning keeps the invariants.
 */
                               
                                                                     
                                                                                                                            
                                                                   
                        
                                                          
                      
                            
                                                                 
                     
                          
                                                             
                                  
                                                                                                                             
                                       
 

export const DEFAULT_TUNING               = {
  stages: { sketch: 0.15, mono: 0.4, spectrum: 0.6, metallic: 0.85 },
  texels: { from: 0, to: 0.4 },
  mist: { from: 0, to: 0.45 },
  saturation: { from: 0.3, to: 0.55 },
  hue: { from: 0.6, to: 0.85 },
  metallic: { from: 0.85, to: 1 },
  sightCapOffset: 1 / 512,
};

/** Stage names and the default exploration value each one starts at, in order. A tuning moves the starts, never the names. */
export const REVEAL_STAGES = [
  { name: 'unseen', from: 0 },
  { name: 'sketch', from: 0.15 },
  { name: 'mono', from: 0.4 },
  { name: 'spectrum', from: 0.6 },
  { name: 'metallic', from: 0.85 },
]         ;

                                                                 

/**
 * Walking and looking alone lift a tile no higher than this: sharp, clear, one colour.
 * It sits just short of the Spectrum stage, so a tile known only by sight is named Mono.
 */
export const SIGHT_CAP = REVEAL_STAGES[3].from - DEFAULT_TUNING.sightCapOffset;

/** The sight cap of a tuning: just short of its Spectrum start. */
export const sightCap = (tuning               = DEFAULT_TUNING)         => tuning.stages.spectrum - tuning.sightCapOffset;

                               
                              
                                                                                 
                          
                                       
                        
                                               
                              
                                                                                                              
                           
                                     
                            
                                                                                                                                  
                                 
 

export const MIST_COLOR      = [0.79, 0.79, 0.79];

export function stageOf(e        , tuning               = DEFAULT_TUNING)              {
  let name              = REVEAL_STAGES[0].name;
  for (const s of REVEAL_STAGES) if (e >= (s.name === 'unseen' ? 0 : tuning.stages[s.name])) name = s.name;
  return name;
}

export function reveal(exploration        , tuning               = DEFAULT_TUNING)               {
  const e = clamp(exploration, 0, 1);
  const t = tuning;
  return {
    stage: stageOf(e, t),
    texels: 2 ** Math.round(1 + 3 * smoothstep(t.texels.from, t.texels.to, e)),
    mist: 1 - smoothstep(t.mist.from, t.mist.to, e),
    saturation: smoothstep(t.saturation.from, t.saturation.to, e),
    hueSpan: 360 * smoothstep(t.hue.from, t.hue.to, e),
    metallic: smoothstep(t.metallic.from, t.metallic.to, e),
  };
}

const RAMPS = ['texels', 'mist', 'saturation', 'hue', 'metallic']         ;
const STAGE_KEYS = ['sketch', 'mono', 'spectrum', 'metallic']         ;
const NEAR = 1e-9;

/**
 * The invariants of docs/REVEAL.md, checked against a tuning by sampling its curves.
 * Returns one sentence per broken invariant, naming it; an empty list means the tuning is safe to use.
 */
export function checkTuning(tuning              )           {
  const out           = [];
  const t = tuning;
  const finite = (v         )              => typeof v === 'number' && Number.isFinite(v);

  // Shape first: nothing below is meaningful on numbers that are not numbers or not ordered.
  let sound = true;
  const broken = (msg        )       => {
    sound = false;
    out.push(msg);
  };
  for (const r of RAMPS) {
    const ramp = t[r];
    if (!finite(ramp?.from) || !finite(ramp?.to) || ramp.from < 0 || ramp.to > 1 || !(ramp.from < ramp.to)) {
      broken(`Invariant "the ends are fixed at e = 0 and e = 1": the ${r} ramp must run from a smaller number to a larger one inside 0 to 1.`);
    }
  }
  const starts = STAGE_KEYS.map(k => t.stages?.[k]);
  if (!starts.every(finite) || starts[0]  <= 0 || starts[3]  >= 1 || starts.some((v, i) => i > 0 && !(v  > starts[i - 1] ))) {
    broken('Invariant "stages come in order": the sketch, mono, spectrum and metallic starts must be numbers that rise strictly inside 0 to 1.');
  }
  if (!finite(t.sightCapOffset) || t.sightCapOffset < 0) broken('Invariant "sight stops at or below the Spectrum start": the sight cap offset must be zero or more.');
  if (!sound) return out;

  const found = new Set        ();
  const fail = (key        , msg        )       => {
    if (!found.has(key)) {
      found.add(key);
      out.push(msg);
    }
  };

  // Sample a fine grid plus every edge and a hair either side of it, so a thin overlap cannot slip between samples.
  const points = new Set        ();
  for (let i = 0; i <= 2000; i++) points.add(i / 2000);
  for (const e of [...RAMPS.flatMap(r => [t[r].from, t[r].to]), ...starts            , sightCap(t)]) {
    for (const d of [-1e-6, -1e-9, 0, 1e-9, 1e-6]) if (e + d >= 0 && e + d <= 1) points.add(e + d);
  }
  const grid = [...points].sort((a, b) => a - b);

  let prev = reveal(grid[0] , t);
  for (const e of grid) {
    const p = reveal(e, t);
    const at = `at e = ${e.toFixed(4)}`;
    if (p.texels < prev.texels) fail('mono-texels', `Invariant "every parameter moves one way": texels fall ${at}.`);
    if (p.mist > prev.mist + NEAR) fail('mono-mist', `Invariant "every parameter moves one way": mist rises ${at}.`);
    if (p.saturation < prev.saturation - NEAR) fail('mono-saturation', `Invariant "every parameter moves one way": saturation falls ${at}.`);
    if (p.hueSpan < prev.hueSpan - NEAR) fail('mono-hue', `Invariant "every parameter moves one way": the hue span closes ${at}.`);
    if (p.metallic < prev.metallic - NEAR) fail('mono-metallic', `Invariant "every parameter moves one way": metallic falls ${at}.`);
    if (p.saturation > NEAR && p.texels < 8) fail('order-detail', `Invariant "detail comes before colour": colour appears ${at} while texels are still ${p.texels}.`);
    if (p.hueSpan > NEAR && p.saturation < 1 - NEAR) fail('order-hue', `Invariant "no hue opens before saturation is full": hues open ${at} while saturation is only ${p.saturation.toFixed(3)}.`);
    if (p.hueSpan > NEAR && p.mist > NEAR) fail('order-air', `Invariant "clear air comes before more hues": hues open ${at} while mist is still ${p.mist.toFixed(3)}.`);
    if (p.metallic > NEAR && p.hueSpan < 360 - NEAR) fail('order-metal', `Invariant "no metal before the full wheel": metal appears ${at} while the hue span is only ${p.hueSpan.toFixed(1)} degrees.`);
    if (e <= t.stages.sketch && p.saturation > NEAR) fail('gray', `Invariant "a tile at or below Sketch is gray": saturation is ${p.saturation.toFixed(3)} ${at}.`);
    if (e < t.stages.spectrum && p.hueSpan > NEAR) fail('one-hue', `Invariant "Mono shows only the signature hue": a second hue opens ${at}, before the Spectrum start.`);
    prev = p;
  }

  const cap = sightCap(t);
  if (cap < 0 || cap > t.stages.spectrum) fail('cap-place', `Invariant "sight stops at or below the Spectrum start": the sight cap ${cap.toFixed(4)} is not between 0 and the Spectrum start ${t.stages.spectrum}.`);
  const atCap = reveal(Math.max(0, cap), t);
  if (atCap.saturation < 1 - NEAR) fail('cap-sat', `Invariant "sight alone ends at one full colour": saturation at the sight cap is ${atCap.saturation.toFixed(3)}, not 1.`);
  if (atCap.hueSpan > NEAR) fail('cap-hue', `Invariant "sight alone ends at one full colour": the hue span at the sight cap is ${atCap.hueSpan.toFixed(1)} degrees, not 0.`);

  const lo = reveal(0, t);
  const hi = reveal(1, t);
  if (lo.texels !== 2 || lo.mist !== 1 || lo.saturation !== 0 || lo.hueSpan !== 0 || lo.metallic !== 0) fail('end-0', 'Invariant "the ends are fixed": at e = 0 the reveal must be 2 texels, full mist, gray, one hue and matte.');
  if (hi.texels !== 16 || hi.mist !== 0 || hi.saturation !== 1 || hi.hueSpan !== 360 || hi.metallic !== 1) fail('end-1', 'Invariant "the ends are fixed": at e = 1 the reveal must be 16 texels, no mist, full colour, the whole wheel and full sheen.');
  return out;
}

/** Snap a coordinate in [0, 1) to the centre of its texel, so coarse stages draw in blocks. */
export const quantize = (u        , texels        )         => (Math.floor(u * texels) + 0.5) / texels;

/**
 * Pass a full-colour source through the reveal.
 * `signatureHue` is the hue of the region the tile belongs to.
 * `spec` in [0, 1] is the view's highlight term, used only by the metallic stage.
 * `extraMist` in [0, 1] is the view's own veil, such as distance in first person.
 */
export function applyReveal(source     , p              , signatureHue        , spec = 0, extraMist = 0)      {
  const out                           = [0, 0, 0];
  applyRevealInto(out, source[0], source[1], source[2], p, signatureHue, spec, extraMist);
  return out;
}

const HSL = new Float64Array(3);

/**
 * The fixed numbers of `applyRevealInto` that are not in a tuning, named for the GPU's shader (src/gl), which is generated from them:
 * the weight of the tuning's mist, the floor of the tint that lets a single colour read on grays, the contrast the sheen adds and
 * the light it adds. The function below keeps its literals, which tools/manuscripts read from the source text, so these four are a
 * second spelling of them and `tests/gl.test.ts` holds each to the literal it names.
 */
export const APPLY = { mistWeight: 0.82, tintFloor: 0.3, metalContrast: 0.35, metalLight: 0.22 }         ;

/**
 * `applyReveal` without allocation: the source is three numbers, the result goes into `out`
 * (which may be a Float64Array, so the views write it straight into the frame). `applyReveal`
 * is a wrapper around this function; the arithmetic is one copy and must stay in this order
 * so every frame stays byte for byte what the golden frames hold.
 */
export function applyRevealInto(out                         , sr        , sg        , sb        , p              , signatureHue        , spec        , extraMist        )       {
  rgbToHslInto(HSL, sr, sg, sb);
  const h = HSL[0] ;
  const s = HSL[1] ;
  const l = HSL[2] ;
  const half = p.hueSpan / 2;
  const pal = p.palette;
  const hue = pal !== undefined && pal.pieces !== undefined ? snapHue(pal, h, signatureHue, p.hueSpan) : signatureHue + clamp(hueDelta(h, signatureHue), -half, half);
  // While only one hue is open, grays are tinted with it so the single colour reads everywhere.
  const tintFloor = 0.3 * (1 - p.hueSpan / 360);
  const sat = Math.max(s, tintFloor) * p.saturation;
  const contrast = 0.5 + (l - 0.5) * (1 + 0.35 * p.metallic);
  const light = clamp(contrast + 0.22 * p.metallic * spec * spec, 0, 1);
  hslToRgbInto(out, hue, clamp(sat, 0, 1), light);
  const t = clamp(0.82 * p.mist + extraMist, 0, 1);
  let m0 = MIST_COLOR[0];
  let m1 = MIST_COLOR[1];
  let m2 = MIST_COLOR[2];
  if (pal !== undefined && pal.tint !== undefined) {
    const k = pal.tintStrength * p.saturation;
    m0 += (pal.tint[0] - m0) * k;
    m1 += (pal.tint[1] - m1) * k;
    m2 += (pal.tint[2] - m2) * k;
  }
  out[0] = out[0]  + (m0 - out[0] ) * t;
  out[1] = out[1]  + (m1 - out[1] ) * t;
  out[2] = out[2]  + (m2 - out[2] ) * t;
}

/**
 * A memo of `reveal(e, tuning)` for one tuning, for a view that asks for the same few exploration
 * values thousands of times a frame. It returns what `reveal` returns, the same object for the same
 * value; callers must not change it.
 */
export function revealCache(tuning               = DEFAULT_TUNING)                                        {
  const memo = new Map                      ();
  let lastE = Number.NaN;
  let last                          ;
  return exploration => {
    if (exploration === lastE) return last ;
    let p = memo.get(exploration);
    if (p === undefined) {
      if (memo.size >= 4096) memo.clear();
      p = reveal(exploration, tuning);
      memo.set(exploration, p);
    }
    lastE = exploration;
    last = p;
    return p;
  };
}

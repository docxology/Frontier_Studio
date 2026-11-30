// The heads-up display of the first-person view: the held tool, a reticle, a compass strip,
// a corner map and the region's name with its attunement. The chase view's (`drawChaseHud`, at the end) is the same without the tool and the reticle. It is drawn onto a frame after the
// view has drawn. It reads the state and never changes it.
//
// The display follows the reveal. Every colour here is a full-colour source passed through
// applyReveal with the reveal of the tile under the player and that tile's region hue, so in
// unknown ground the display is sparse and exactly gray, then takes the region's one colour,
// then the full wheel. Text and shapes are interface; the reveal decides only their colour.
//
// The held tool is the "lantern-lens": a brass ring around a glass disc with a small warm core,
// a hood on top and a grip below. It is for looking closer, capturing and lighting beacons.
// It is not a weapon and nothing is fired from it.

                                            
import { applyReveal, reveal, stageOf,                                      } from '../reveal/reveal.js';
import { target, TARGET_REACH,                          } from '../sim/interact.js';
                                                 
import { valueAt,                       } from '../world/exploration.js';
import { kindAt, regionAt,               } from '../world/map.js';
import {                              } from './frame.js';
import { GLYPH_H, GLYPHS } from './font.js';
import { drawPrompt } from './prompt.js';
import { drawText, fillRect, lineWidth } from './text.js';

                                                 
                                                                                             
                              
                                                                    
                                
                                                                                                                                                     
                                                                   
                                                                                                      
                            
                                                                                                                                                                  
                             
 

// ---- Pure helpers, shared with tests and later with the interaction code ----

/** How far ahead of the player the lens can pick something out, in tiles. The simulation's reach. */
export const REACH = TARGET_REACH;

/** What the reticle rests on. Defined once in the simulation (`target`); re-exported here. */
                               

/** What the reticle rests on: the simulation's target, so the reticle, the prompt and the interact key agree. */
export const targetAhead = (state           , reach = REACH)                => target(state, reach);

/** Compass bearing in degrees clockwise from north, in [0, 360). Angle 0 faces east; a quarter turn is south. */
export const bearingOf = (angle        )         => ((((angle * 180) / Math.PI + 90) % 360) + 360) % 360;

                              
                           
                                                                                               
                          
                                               
                                                                      
                           
 

const CARDINALS = ['N', 'E', 'S', 'W']         ;

/** The ticks of a compass strip that shows `span` degrees either side of the facing. */
export function compassMarks(angle        , span = 50, step = 15)                {
  const facing = bearingOf(angle);
  const out                = [];
  for (let b = 0; b < 360; b += step) {
    const delta = ((((b - facing + 180) % 360) + 360) % 360) - 180;
    if (Math.abs(delta) > span) continue;
    out.push({ bearing: b, offset: delta / span, label: b % 90 === 0 ? CARDINALS[b / 90]  : null, rank: b % 90 === 0 ? 2 : b % 45 === 0 ? 1 : 0 });
  }
  return out;
}

import { attunement,                 } from '../world/attunement.js';
export { attunement,                 };

/** The cache lives half a second of game time, so the HUD does not rescan a region every frame. */
const ATTUNE_TTL = 0.5;
const ATTUNE_CACHE = new WeakMap                                                                           ();

/** `attunement`, reused for half a second of game time per field. A new clock reading or region recomputes it. */
export function attunementCached(state           , region        )             {
  const hit = ATTUNE_CACHE.get(state.field);
  if (hit && hit.value.region === region && hit.tuning === state.tuning && state.time >= hit.at && state.time - hit.at < ATTUNE_TTL) return hit.value;
  const value = attunement(state.map, state.field, state.tuning, region);
  ATTUNE_CACHE.set(state.field, { at: state.time, tuning: state.tuning, value });
  return value;
}

/** What the display says about a state, before any pixel is drawn. */
                           
                          
                            
                                                            
                           
                                         
                                 
 

export function hudModel(state           )           {
  const x = Math.floor(state.player.x);
  const y = Math.floor(state.player.y);
  const region = regionAt(state.map, x, y);
  return { region: region.name, regionId: region.id, tile: { x, y }, bearing: bearingOf(state.player.angle), marks: compassMarks(state.player.angle), target: targetAhead(state) };
}

// ---- Layout ----

                       
                     
                     
                         
                          
 

/** Where everything went, so tests and later code need not look at pixels to find it. */
                            
                                                                   
                        
                      
                         
                                                                                                                                                                                                             
                        
                                                                                               
 

/** Everything about the layout that depends only on the frame's size. */
export function hudLayout(width        , height        )                                                       {
  const u = height >= 160 ? 2 : 1;
  const compassW = Math.round(width * 0.5);
  const radius = 7;
  const cell = 2 * u;
  const side = (2 * radius + 1) * cell;
  const regionH = 21 * u;
  return {
    unit: u,
    tool: { x: width - 31 * u, y: height - 27 * u, width: 24 * u, height: 28 * u },
    compass: { x: Math.round((width - compassW) / 2), y: 2 * u, width: compassW, height: GLYPH_H * u + 3 * u },
    minimap: { x: 3 * u, y: 3 * u, width: side, height: side, cell, radius, player: { x: 3 * u + radius * cell + Math.floor(cell / 2), y: 3 * u + radius * cell + Math.floor(cell / 2) } },
    region: { x: 3 * u, y: height - 3 * u - regionH, width: 60 * u, height: regionH },
  };
}

// ---- Colour ----

const INK      = [0.97, 0.95, 0.88];
const SHADOW      = [0.07, 0.07, 0.09];
const BRASS      = [0.82, 0.62, 0.26];
const BRASS_DARK      = [0.5, 0.34, 0.14];
const GRIP      = [0.3, 0.2, 0.14];
const GLASS      = [0.55, 0.82, 0.9];
const CORE      = [1, 0.9, 0.5];
const CORE_LIT      = [1, 0.97, 0.78];
const VOID      = [0.1, 0.1, 0.12];

/** The reveal as the display uses it: the same curves, with the mist thinned so glass stays legible. */
function hudParams(state           )                                   {
  const x = Math.floor(state.player.x);
  const y = Math.floor(state.player.y);
  const p = reveal(valueAt(state.field, x, y), state.tuning);
  return { p: { ...p, mist: p.mist * 0.35 }, hue: regionAt(state.map, x, y).hue };
}

/** Blend a colour over what is already in the frame. Gray over gray stays exactly gray. */
function blend(frame       , x        , y        , w        , h        , c     , a        )       {
  const x1 = Math.min(frame.width, x + w);
  const y1 = Math.min(frame.height, y + h);
  for (let py = Math.max(0, y); py < y1; py++) {
    for (let px = Math.max(0, x); px < x1; px++) {
      const i = (py * frame.width + px) * 4;
      for (let k = 0; k < 3; k++) frame.data[i + k] = frame.data[i + k]  + (c[k]  * 255 - frame.data[i + k] ) * a;
    }
  }
}

const printable = (s        )         => [...s.normalize('NFC')].map(c => (Object.hasOwn(GLYPHS, c) ? c : '?')).join('');

// ---- The held tool ----

/** Pixel rows of the lantern-lens in tool units, 24 wide and 28 tall. Returns the source colour, or null for empty. */
function toolPixel(lx        , ly        , lit         , sparse         )             {
  const cx = 11.5;
  const cy = 11;
  const d = Math.hypot(lx + 0.5 - cx, ly + 0.5 - cy);
  // Hood: a small cap above the ring with a bead on top.
  if (ly >= 0 && ly <= 2 && Math.abs(lx + 0.5 - cx) <= 2 + ly * 1.5) return ly === 0 ? BRASS : BRASS_DARK;
  // Grip: a slightly slanted staff below the ring, with two brass bands.
  const slant = (ly - 19) * 0.3;
  if (ly >= 19 && ly < 28 && Math.abs(lx + 0.5 - (cx + slant)) <= 2) return ly === 21 || ly === 25 ? BRASS : GRIP;
  if (d > 9.6) return null;
  if (d > 7.4) return lx + ly > 21 ? BRASS_DARK : BRASS;
  // Inside the ring: glass, a glint, and the core.
  if (!sparse && lit && d < 4.8) return CORE_LIT;
  if (!sparse && d < 3) return CORE;
  if (!sparse && Math.hypot(lx + 0.5 - 8, ly + 0.5 - 7.5) < 1.6) return [0.95, 0.99, 1];
  return GLASS;
}

function drawTool(frame       , state           , p              , hue        , rect      , u        , phase        , reduced         , lit         )       {
  const sway = reduced ? { dx: 0, dy: 0 } : { dx: Math.round(Math.sin(phase * 0.5) * 1.5) * u, dy: Math.round(Math.abs(Math.sin(phase)) * 2) * u };
  const sparse = stageOf(valueAt(state.field, Math.floor(state.player.x), Math.floor(state.player.y)), state.tuning) === 'unseen';
  const ox = rect.x + sway.dx;
  const oy = rect.y + sway.dy;
  for (let ly = 0; ly < 28; ly++) {
    for (let lx = 0; lx < 24; lx++) {
      const src = toolPixel(lx, ly, lit, sparse);
      if (src) fillRect(frame, ox + lx * u, oy + ly * u, u, u, applyReveal(src, p, hue, 0, 0));
    }
  }
  return { x: ox, y: oy, width: 24 * u, height: 28 * u };
}

// ---- The reticle ----

function drawReticle(frame       , p              , hue        , u        , target               )                           {
  const cx = Math.floor(frame.width / 2);
  const cy = Math.floor(frame.height / 2);
  const ink = applyReveal(INK, p, hue);
  const dark = applyReveal(SHADOW, p, hue);
  const mark = (dx        , dy        , w        , h        )       => {
    fillRect(frame, cx + dx + u, cy + dy + u, w, h, dark);
    fillRect(frame, cx + dx, cy + dy, w, h, ink);
  };
  if (!target) {
    // Resting on nothing: four short strokes around an open centre.
    mark(-5 * u, 0, 3 * u, u);
    mark(2 * u, 0, 3 * u, u);
    mark(0, -5 * u, u, 3 * u);
    mark(0, 2 * u, u, 3 * u);
  } else {
    // Resting on a beacon: a closed diamond, filled once the beacon is lit.
    const r = 4;
    for (let i = -r; i <= r; i++) {
      const j = r - Math.abs(i);
      for (const sy of j === 0 ? [0] : [-1, 1]) mark(i * u, sy * j * u, u, u);
    }
    if (target.lit) for (let i = -2; i <= 2; i++) mark(i * u, 0, u, u);
    else mark(0, 0, u, u);
  }
  return { x: cx, y: cy };
}

// ---- The compass ----

function drawCompass(frame       , state           , p              , hue        , rect      , u        , sparse         )       {
  const ink = applyReveal(INK, p, hue);
  const dark = applyReveal(SHADOW, p, hue);
  blend(frame, rect.x, rect.y, rect.width, rect.height, dark, 0.45);
  const mid = rect.x + Math.floor(rect.width / 2);
  const half = rect.width / 2 - 2 * u;
  for (const m of compassMarks(state.player.angle)) {
    // Unknown ground keeps only the four cardinal ticks; no minor ticks, no letters.
    if (sparse && m.rank < 2) continue;
    const x = Math.round(mid + m.offset * half);
    const len = (m.rank === 2 ? 4 : m.rank === 1 ? 3 : 2) * u;
    fillRect(frame, x, rect.y + rect.height - len, u, len, ink);
    if (m.label && !sparse) {
      const w = lineWidth(m.label, u);
      drawText(frame, m.label, x - Math.floor(w / 2) + 1, rect.y + u, dark, { scale: u });
      drawText(frame, m.label, x - Math.floor(w / 2), rect.y, ink, { scale: u });
    }
  }
  // The notch that marks straight ahead.
  fillRect(frame, mid, rect.y, u, 2 * u, ink);
}

// ---- The corner map ----

function drawMinimap(frame       , state           , p              , hue        , box                      , u        )       {
  const { map, field, player, tuning } = state;
  const px = Math.floor(player.x);
  const py = Math.floor(player.y);
  const dark = applyReveal(SHADOW, p, hue);
  const ink = applyReveal(INK, p, hue);
  blend(frame, box.x - u, box.y - u, box.width + 2 * u, box.height + 2 * u, dark, 0.55);
  // North is up. Each tile is drawn through the reveal of its own exploration, so unknown tiles
  // are a gray stipple and known ones take their region's colour.
  for (let j = -box.radius; j <= box.radius; j++) {
    for (let i = -box.radius; i <= box.radius; i++) {
      const tx = px + i;
      const ty = py + j;
      if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) continue;
      const e = valueAt(field, tx, ty);
      const tp = reveal(e, tuning);
      if (tp.stage === 'unseen' && (tx + ty) % 2 !== 0) continue;
      const kind = kindAt(map, tx, ty);
      const src = kind.wall ? kind.accent : kind.color;
      const c = applyReveal(src, { ...tp, mist: tp.mist * 0.5 }, regionAt(map, tx, ty).hue);
      fillRect(frame, box.x + (i + box.radius) * box.cell, box.y + (j + box.radius) * box.cell, box.cell, box.cell, tp.stage === 'unseen' ? applyReveal(VOID, tp, hue) : c);
    }
  }
  // The player: a bright block with a pointer on the side they face.
  const half = Math.floor(box.cell / 2);
  fillRect(frame, box.player.x - half, box.player.y - half, box.cell, box.cell, ink);
  const tip = box.cell * 1.5;
  fillRect(frame, Math.round(box.player.x + Math.cos(player.angle) * tip) - Math.floor(u / 2), Math.round(box.player.y + Math.sin(player.angle) * tip) - Math.floor(u / 2), u, u, ink);
}

// ---- The region and its attunement ----

const STAGE_LIGHT = [0.28, 0.4, 0.55, 0.75, 0.95]         ;

function drawRegion(frame       , state           , p              , hue        , rect      , u        , regionName                           )       {
  const model = hudModel(state);
  const at = attunementCached(state, model.regionId);
  const ink = applyReveal(INK, p, hue);
  const dark = applyReveal(SHADOW, p, hue);
  const name = printable(regionName ? regionName(model.regionId, model.region) : model.region);
  drawText(frame, name, rect.x + u, rect.y + u, dark, { scale: u });
  drawText(frame, name, rect.x, rect.y, ink, { scale: u });
  // One bar: the region's tiles by stage, unseen on the left to metallic on the right.
  const barY = rect.y + 11 * u;
  const barW = 40 * u;
  fillRect(frame, rect.x - u, barY - u, barW + 2 * u, 5 * u, dark);
  let x = rect.x;
  const total = at.shares.reduce((a, b) => a + b, 0) || 1;
  at.shares.forEach((share, k) => {
    const w = Math.round((share / total) * barW);
    const shade = STAGE_LIGHT[k] ;
    if (w > 0) fillRect(frame, x, barY, Math.min(w, rect.x + barW - x), 3 * u, applyReveal([shade, shade, shade], p, hue));
    x += w;
  });
  const pct = `${Math.round(at.known * 100)}%`;
  drawText(frame, pct, rect.x + barW + 3 * u + u, barY - 2 * u + u, dark, { scale: u });
  drawText(frame, pct, rect.x + barW + 3 * u, barY - 2 * u, ink, { scale: u });
}

// ---- The whole display ----

/** Phase of the walking sway when the caller gives none: it advances as the player's position changes. */
const phaseAt = (x        , y        )         => (x * 0.9 + y * 1.3) * Math.PI * 1.6;

/** Draw the display onto a first-person frame, after the view has drawn. Reads the state, never changes it. */
export function drawHud(frame       , state           , options             = {})            {
  const base = hudLayout(frame.width, frame.height);
  const u = base.unit;
  const { p, hue } = hudParams(state);
  const target = targetAhead(state);
  const sparse = p.stage === 'unseen';
  const phase = options.walkPhase ?? phaseAt(state.player.x, state.player.y);

  if (options.display !== false) {
    drawMinimap(frame, state, p, hue, base.minimap, u);
    drawCompass(frame, state, p, hue, base.compass, u, sparse);
    drawRegion(frame, state, p, hue, base.region, u, options.regionName);
  }
  const reticle = drawReticle(frame, p, hue, u, target);
  if (options.prompt !== false) drawPrompt(frame, state, { key: options.interactKey, at: { x: reticle.x, y: reticle.y + 8 * u }, unit: u });
  const tool = drawTool(frame, state, p, hue, base.tool, u, phase, options.reducedMotion === true, target !== null);
  return { ...base, tool, reticle: { ...reticle, target } };
}

/** Where the chase view's display put things: the first-person layout without the held tool and the reticle, which the chase view does not have. */
                                                                                                      

/**
 * Draw the display onto a chase frame, after the view has drawn: the corner map, the compass strip, the region's name
 * with its attunement and, when the player faces something to interact with, the prompt (as from above). There is no
 * held tool and no reticle: the player's figure is in the picture, and the thing faced is outlined on its board.
 * The colours go through the reveal exactly as the first-person display's do. Reads the state, never changes it.
 */
export function drawChaseHud(frame       , state           , options             = {})                 {
  const { tool: _tool, ...base } = hudLayout(frame.width, frame.height);
  const u = base.unit;
  const { p, hue } = hudParams(state);
  const sparse = p.stage === 'unseen';
  if (options.display !== false) {
    drawMinimap(frame, state, p, hue, base.minimap, u);
    drawCompass(frame, state, p, hue, base.compass, u, sparse);
    drawRegion(frame, state, p, hue, base.region, u, options.regionName);
  }
  if (options.prompt !== false) drawPrompt(frame, state, { key: options.interactKey, unit: u });
  return { ...base, target: targetAhead(state) };
}

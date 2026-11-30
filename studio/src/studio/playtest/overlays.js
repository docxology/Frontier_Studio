// Playtest overlays: drawn onto a finished frame, after the view, to show what the world is made of.
// They are for the studio only. Nothing here is part of the game, a golden frame or a recording.
//
// Every overlay is top-down only: it needs the tile grid laid flat to mean anything. In first person
// `drawOverlay` draws nothing and says so (it returns false); the playtest's side-by-side view puts
// a top-down picture, with the overlays, next to the first-person one.

import { GLYPHS } from '../../render/font.js';
import { cameraOrigin } from '../../render/camera.js';
                                                   
import { TILE_PX } from '../../render/topdown.js';
import { drawText, fillRect, lineWidth } from '../../render/text.js';
                                               
                                                              
import { viewInfo } from '../../sim/view.js';
import { valueAt } from '../../world/exploration.js';
import { inBounds, kindAt, solidAt } from '../../world/map.js';
import { eyeVisibleTiles } from '../../world/sight.js';
import { levelTint, wallTint } from '../map/draw.js';

export const OVERLAY_NAMES = ['collision', 'regions', 'exploration', 'sight', 'entities', 'encounters']         ;
                                                         

export const OVERLAY_LABELS                                        = {
  collision: 'Collision',
  regions: 'Regions',
  exploration: 'Exploration',
  sight: 'Sight',
  entities: 'Entities',
  encounters: 'Encounters',
};

export const isOverlayName = (name        )                      => (OVERLAY_NAMES                     ).includes(name);

                                 
                                                                                                                                        
                           
                                                                                                                   
                           
 

/** Where the tile grid lies in the frame, the same arithmetic the top-down view uses. */
                    
                        
                       
                          
                                                                                                       
                           
 

const geometry = (state           , frame       , tilePx        )           => ({
  ...cameraOrigin(state, frame.width, frame.height, tilePx),
  tilePx,
});

/** The frame pixel of a tile's top-left corner. */
const originOf = (g          , tx        , ty        )                            => [Math.round((tx - g.left) * g.tilePx), Math.round((ty - g.top) * g.tilePx)];

/** Blend a colour (0 to 255 per channel) over a pixel. */
function tint(frame       , x        , y        , c                                   , alpha        )       {
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return;
  const i = (y * frame.width + x) * 4;
  const d = frame.data;
  d[i] = d[i]  + (c[0] - d[i] ) * alpha;
  d[i + 1] = d[i + 1]  + (c[1] - d[i + 1] ) * alpha;
  d[i + 2] = d[i + 2]  + (c[2] - d[i + 2] ) * alpha;
}

                     
                      
                      
                      
                      
                                                    
                         
                          
                         
                          
 

/** Visit every pixel with the tile the view drew there (the view's own mapping, so the two agree to the pixel). */
function eachPixel(frame       , g          , visit                        )       {
  const edge = 1 / g.tilePx;
  for (let py = 0; py < frame.height; py++) {
    const wy = g.top + (py + 0.5) / g.tilePx;
    const ty = Math.floor(wy);
    const fy = wy - ty;
    for (let px = 0; px < frame.width; px++) {
      const wx = g.left + (px + 0.5) / g.tilePx;
      const tx = Math.floor(wx);
      const fx = wx - tx;
      visit({ px, py, tx, ty, west: fx < edge, north: fy < edge, east: fx >= 1 - edge, south: fy >= 1 - edge });
    }
  }
}

/** Text the font can draw: anything it has no glyph for becomes a question mark. */
const drawable = (text        )         => [...text].map(ch => (ch in GLYPHS && ch !== '\n' ? ch : '?')).join('');

const INK      = [0.08, 0.08, 0.08];
const PAPER      = [1, 1, 1];

/** A short label on a paper chip, clipped by the frame. `x`, `y` is the chip's top-left corner. */
function label(frame       , text        , x        , y        , ink      = INK)       {
  const t = drawable(text);
  fillRect(frame, x - 1, y - 1, lineWidth(t) + 2, 10, PAPER);
  drawText(frame, t, x, y, ink);
}

const hueRgb = (hue        )                                    => {
  const h = ((hue % 360) + 360) % 360 / 60;
  const x = 1 - Math.abs((h % 2) - 1);
  const [r, g, b] = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : h < 4 ? [0, x, 1] : h < 5 ? [x, 0, 1] : [1, 0, x];
  return [r  * 255, g  * 255, b  * 255];
};

const HEAT                                                   = [[40, 60, 200], [50, 190, 100], [240, 220, 60], [240, 60, 50]];
/** Cold to hot: blue, green, yellow, red. */
export function heatColor(v        )                                    {
  const t = Math.min(1, Math.max(0, v)) * (HEAT.length - 1);
  const i = Math.min(HEAT.length - 2, Math.floor(t));
  const a = HEAT[i] ;
  const b = HEAT[i + 1] ;
  const f = t - i;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** The two digits shown on a tile: hundredths, with a full tile as 99. */
export const heatDigits = (v        )         => String(Math.min(99, Math.floor(Math.max(0, v) * 100))).padStart(2, '0');

const RED                                    = [235, 40, 40];
const GREEN                                    = [40, 200, 80];

/**
 * Ground levels and wall heights, as the map workshop's height view tints them (paler when low, deeper when high), and on
 * tiles 16 pixels wide or more `L` and the level above, `W` and the wall's height in quarter tiles below. A map with
 * neither layer draws nothing. Drawn by the collision and sight overlays, the two that heights change the meaning of.
 */
function heightMarks(frame       , state           , g          )       {
  const { map } = state;
  if (map.heights === undefined && map.levels === undefined) return;
  const rgb = (c     )                                    => [c[0] * 255, c[1] * 255, c[2] * 255];
  eachPixel(frame, g, p => {
    if (!inBounds(map, p.tx, p.ty)) return;
    const i = p.ty * map.width + p.tx;
    const level = map.levels?.[i] ?? 0;
    const wall = map.heights?.[i] ?? 0;
    if (level > 0) tint(frame, p.px, p.py, rgb(levelTint(level)), 0.3);
    if (wall > 0) tint(frame, p.px, p.py, rgb(wallTint(wall)), 0.45);
  });
  if (g.tilePx < 16) return;
  for (let ty = Math.max(0, Math.floor(g.top)); ty <= Math.min(map.height - 1, Math.ceil(g.top + frame.height / g.tilePx)); ty++) {
    for (let tx = Math.max(0, Math.floor(g.left)); tx <= Math.min(map.width - 1, Math.ceil(g.left + frame.width / g.tilePx)); tx++) {
      const level = map.levels?.[ty * map.width + tx] ?? 0;
      const wall = map.heights?.[ty * map.width + tx] ?? 0;
      const [x, y] = originOf(g, tx, ty);
      if (level > 0) drawText(frame, `L${level}`, x + 2, y + 1, INK);
      if (wall > 0) drawText(frame, `W${wall}`, x + 2, y + g.tilePx - 9, INK);
    }
  }
}

function collision(frame       , state           , g          )       {
  const { map } = state;
  eachPixel(frame, g, p => {
    if (!inBounds(map, p.tx, p.ty)) return;
    const override = map.collision?.[p.ty * map.width + p.tx] ?? 0;
    const solid = solidAt(map, p.tx, p.ty);
    const rim = p.west || p.north || p.east || p.south;
    if (solid) tint(frame, p.px, p.py, RED, override === 1 ? (rim ? 0.95 : 0.6) : 0.4);
    // The collision layer says walk here on a tile whose kind would block.
    else if (override === 2 && kindAt(map, p.tx, p.ty).solid) tint(frame, p.px, p.py, GREEN, rim ? 0.95 : 0.4);
  });
  heightMarks(frame, state, g);
}

function regions(frame       , state           , g          )       {
  const { map } = state;
  const at = (x        , y        )         => (inBounds(map, x, y) ? map.regions[y * map.width + x]  : -1);
  eachPixel(frame, g, p => {
    const here = at(p.tx, p.ty);
    if (here < 0) return;
    const colour = hueRgb(map.regionTable[here]?.hue ?? 0);
    // A border is drawn on the inside of each tile that borders a different region.
    const border = (p.west && at(p.tx - 1, p.ty) !== here) || (p.east && at(p.tx + 1, p.ty) !== here) || (p.north && at(p.tx, p.ty - 1) !== here) || (p.south && at(p.tx, p.ty + 1) !== here);
    if (border) tint(frame, p.px, p.py, colour, 1);
  });
  // The name of each region on screen, on the tile of that region nearest its middle that is in view.
  const sums = map.regionTable.map(() => ({ x: 0, y: 0, n: 0 }));
  for (let i = 0; i < map.regions.length; i++) {
    const s = sums[map.regions[i] ];
    if (s) {
      s.x += i % map.width;
      s.y += Math.floor(i / map.width);
      s.n++;
    }
  }
  const best = map.regionTable.map(() => ({ x: -1, y: -1, d: Infinity }));
  const x0 = Math.max(0, Math.floor(g.left));
  const y0 = Math.max(0, Math.floor(g.top));
  const x1 = Math.min(map.width - 1, Math.ceil(g.left + frame.width / g.tilePx));
  const y1 = Math.min(map.height - 1, Math.ceil(g.top + frame.height / g.tilePx));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const id = map.regions[ty * map.width + tx] ;
      const s = sums[id];
      const b = best[id];
      if (!s || !b) continue;
      // Only where the whole label fits in the frame.
      const [ox, oy] = originOf(g, tx, ty);
      const lx = ox + 2;
      const ly = oy + Math.floor(g.tilePx / 2) - 4;
      if (lx < 1 || ly < 1 || lx + lineWidth(drawable(map.regionTable[id] .name)) + 1 > frame.width || ly + 9 > frame.height) continue;
      const d = Math.hypot(tx - s.x / s.n, ty - s.y / s.n);
      if (d < b.d) { b.x = tx; b.y = ty; b.d = d; }
    }
  }
  best.forEach((b, id) => {
    if (b.x < 0) return;
    const [x, y] = originOf(g, b.x, b.y);
    label(frame, map.regionTable[id] .name, x + 2, y + Math.floor(g.tilePx / 2) - 4);
  });
}

function exploration(frame       , state           , g          )       {
  const { map, field } = state;
  eachPixel(frame, g, p => {
    if (!inBounds(map, p.tx, p.ty)) return;
    const v = valueAt(field, p.tx, p.ty);
    tint(frame, p.px, p.py, heatColor(v), v === 0 ? 0.18 : 0.5);
  });
  if (g.tilePx < 16) return;
  const x0 = Math.floor(g.left);
  const y0 = Math.floor(g.top);
  const x1 = Math.ceil(g.left + frame.width / g.tilePx);
  const y1 = Math.ceil(g.top + frame.height / g.tilePx);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!inBounds(map, tx, ty)) continue;
      const v = valueAt(field, tx, ty);
      if (v <= 0) continue;
      const [x, y] = originOf(g, tx, ty);
      drawText(frame, heatDigits(v), x + Math.floor((g.tilePx - lineWidth('00')) / 2), y + Math.floor((g.tilePx - 8) / 2), INK);
    }
  }
}

/** The cells the step's sight raises around the player: the visible set within the sight radius. Read-only; the field's own cache is left alone. */
export function sightCells(state           )           {
  const { map, player } = state;
  const cells = eyeVisibleTiles(map, Math.floor(player.x), Math.floor(player.y), Math.ceil(state.rules.sightRadius) + 1);
  return [...cells].filter(i => Math.hypot((i % map.width) + 0.5 - player.x, Math.floor(i / map.width) + 0.5 - player.y) < state.rules.sightRadius);
}

function sight(frame       , state           , g          )       {
  const seen = new Set(sightCells(state));
  const { map } = state;
  eachPixel(frame, g, p => {
    if (!inBounds(map, p.tx, p.ty) || !seen.has(p.ty * map.width + p.tx)) return;
    tint(frame, p.px, p.py, [40, 200, 230], 0.35);
  });
  if (g.marks !== false) heightMarks(frame, state, g);
}

const MARK                                    = [250, 40, 200];
const MARK_INK      = [0.6, 0.05, 0.45];

function entities(frame       , state           , g          )       {
  for (const e of state.entities) {
    const [x0, y0] = originOf(g, Math.floor(e.x), Math.floor(e.y));
    for (let k = 0; k < g.tilePx; k++) {
      for (const [x, y] of [[x0 + k, y0], [x0 + k, y0 + g.tilePx - 1], [x0, y0 + k], [x0 + g.tilePx - 1, y0 + k]]         ) tint(frame, x, y, MARK, 1);
    }
    // Facing: a line from the middle of the entity out past the edge of its tile.
    const cx = (e.x - g.left) * g.tilePx;
    const cy = (e.y - g.top) * g.tilePx;
    for (let s = 0; s <= g.tilePx * 0.75; s++) tint(frame, Math.round(cx + Math.cos(e.facing) * s), Math.round(cy + Math.sin(e.facing) * s), MARK, 1);
    const id = e.id.length > 12 ? e.id.slice(0, 11) + '~' : e.id;
    label(frame, id, x0, y0 - 11, MARK_INK);
  }
}

function encounters(frame       , state           , g          )       {
  const { map } = state;
  const zones = map.encounters;
  if (!zones) return;
  eachPixel(frame, g, p => {
    if (!inBounds(map, p.tx, p.ty)) return;
    const zone = zones[p.ty * map.width + p.tx] ;
    if (zone === 0) return;
    const rim = p.west || p.north || p.east || p.south;
    tint(frame, p.px, p.py, hueRgb(zone * 47), rim ? 0.9 : 0.3);
  });
  if (g.tilePx < 16) return;
  for (let ty = Math.floor(g.top); ty <= Math.ceil(g.top + frame.height / g.tilePx); ty++) {
    for (let tx = Math.floor(g.left); tx <= Math.ceil(g.left + frame.width / g.tilePx); tx++) {
      if (!inBounds(map, tx, ty)) continue;
      const zone = zones[ty * map.width + tx] ;
      if (zone === 0) continue;
      const [x, y] = originOf(g, tx, ty);
      const text = String(zone);
      drawText(frame, text, x + Math.floor((g.tilePx - lineWidth(text)) / 2), y + Math.floor((g.tilePx - 8) / 2), INK);
    }
  }
}

const DRAWERS                                                                                       = { collision, regions, exploration, sight, entities, encounters };

/**
 * Draw one overlay onto a frame the top-down view has just drawn. Returns true when it drew;
 * false when the frame shows first person, where overlays are not drawn. Reads the state, never changes it.
 */
export function drawOverlay(frame       , state           , which             , options                 = {})          {
  if (viewInfo(options.view ?? state.view).family !== 'map') return false;
  DRAWERS[which](frame, state, geometry(state, frame, options.tilePx ?? TILE_PX));
  return true;
}

/** Draw every overlay in the set, in the fixed order of OVERLAY_NAMES (ground tints first, labels last). */
export function drawOverlays(frame       , state           , which                          , options                 = {})       {
  if (viewInfo(options.view ?? state.view).family !== 'map') return;
  const g = geometry(state, frame, options.tilePx ?? TILE_PX);
  for (const name of OVERLAY_NAMES) if (which.has(name)) DRAWERS[name](frame, state, name === 'sight' && which.has('collision') ? { ...g, marks: false } : g);
}

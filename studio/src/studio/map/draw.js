// Drawing a map for the editor, into a plain pixel buffer so it can be checked in Node. Tiles are
// sampled with the renderer's own `tileColor` (drawn art included when an atlas is bound), and the
// preview runs them through `reveal` and `applyReveal` like every view does. Overlays are tints.

import {           hslToRgb, mix } from '../../core/color.js';
import {                                                NO_OBJECT, decodeMap } from '../../content/map.js';
                                                           
import {            } from '../../render/frame.js';
import { tileColor } from '../../render/textures.js';
import { DEFAULT_TUNING,                    applyReveal, quantize, reveal } from '../../reveal/reveal.js';
import {                  bindArt } from '../../world/art.js';
import {                 tileKinds, worldFromMap } from '../../world/authored.js';
import {                solidAt } from '../../world/map.js';
                                          

/** A map file decoded and turned into a world the renderer can sample, plus the arrays the editor patches. */
                        
                         
                               
                           
                                                                                                                
                                  
                                                      
                                            
 

/** Decode `file` and build its world. Throws the `MapError` that lists every problem when the file is not valid. */
export function buildScene(file         , tileset            , image                        )        {
  const decoded = decodeMap(file, { kinds: tileset.kinds.length });
  const source            = {
    width: decoded.width,
    height: decoded.height,
    ground: decoded.ground,
    objects: decoded.objects,
    collision: decoded.collision,
    regionIds: decoded.regionIds,
    encounters: decoded.encounters,
    regions: decoded.regions,
  };
  const world = worldFromMap(source, tileKinds(tileset.kinds), { x: 0, y: 0 });
  let artNote                = null;
  if (tileset.atlas) {
    if (!image) artNote = `The tileset's art (art/${tileset.atlas.file}) is not loaded, so tiles are drawn with the procedural textures.`;
    else {
      try {
        bindArt(world, tileset.atlas, image);
      } catch (error) {
        artNote = `The tileset's art could not be used (${error instanceof Error ? error.message : String(error)}), so tiles are drawn with the procedural textures.`;
      }
    }
  }
  const entityCells = new Set        ();
  for (const e of file.entities ?? []) entityCells.add(e.y * file.width + e.x);
  return { file, decoded, world, artNote, entityCells };
}

/** Write `value` into the cells of one layer of a scene, in the arrays the drawing reads. Used while a stroke is under way, before it becomes a command. */
export function patchCells(scene       , layer           , cells                   , value        )       {
  const { decoded, world } = scene;
  for (const i of cells) {
    switch (layer) {
      case 'ground':
        decoded.ground[i] = value;
        world.tiles[i] = decoded.objects[i] !== NO_OBJECT ? decoded.objects[i]  : value;
        break;
      case 'objects':
        decoded.objects[i] = value;
        world.tiles[i] = value !== NO_OBJECT ? value : decoded.ground[i] ;
        break;
      case 'collision':
        decoded.collision[i] = value;
        world.collision [i] = value;
        break;
      case 'regions':
        decoded.regionIds[i] = value;
        world.regions[i] = value;
        break;
      case 'encounters':
        decoded.encounters[i] = value;
        world.encounters [i] = value;
        break;
    }
  }
}

                           
                              
                            
                               
                             
                         
 

                              
                                                                                                     
                                  
                                 
                              
 

export const BACKGROUND      = [0.09, 0.09, 0.11];
const BLOCK      = [0.92, 0.22, 0.22];
const OPEN      = [0.25, 0.85, 0.4];
const INK      = [0.06, 0.06, 0.08];
const PAPER      = [0.97, 0.97, 0.94];

/** The tint a region index wears in the region overlay. */
export const regionTint = (hue        )      => hslToRgb([hue, 0.75, 0.5]);
/** The tint an encounter zone wears; zone 0 is none. Neighbouring numbers differ in hue. */
export const zoneTint = (zone        )      => hslToRgb([(zone * 137.5) % 360, 0.8, 0.52]);

/** The smallest zoom at which the grid and the entity marks are drawn; below it a tile is too small for either. */
export const DETAIL_ZOOM = 6;

function setPixel(frame       , x        , y        , c     )       {
  const i = (y * frame.width + x) * 4;
  frame.data[i] = c[0] * 255;
  frame.data[i + 1] = c[1] * 255;
  frame.data[i + 2] = c[2] * 255;
  frame.data[i + 3] = 255;
}

/**
 * Draw the map into `frame`. With `only`, draw just those cells (by index) and leave the rest, for
 * repainting what a stroke changed; without it, clear the frame and draw every visible cell.
 */
export function drawScene(frame       , scene       , view          , options             , only                   )       {
  const { world } = scene;
  const { zoom, ox, oy } = view;
  const tuning = options.tuning ?? DEFAULT_TUNING;
  const params = options.preview === null ? null : reveal(options.preview, tuning);
  const o = options.overlays;

  const drawTile = (tx        , ty        )       => {
    const x0 = ox + tx * zoom;
    const y0 = oy + ty * zoom;
    const xa = Math.max(0, x0);
    const xb = Math.min(frame.width, x0 + zoom);
    const ya = Math.max(0, y0);
    const yb = Math.min(frame.height, y0 + zoom);
    if (xa >= xb || ya >= yb) return;
    const i = ty * world.width + tx;
    const kind = world.kinds [world.tiles[i] ] ;
    const hue = world.regionTable[world.regions[i] ]?.hue ?? 0;
    const tints                             = [];
    if (o.regions) tints.push([regionTint(hue), 0.38]);
    if (o.encounters && world.encounters [i]  > 0) tints.push([zoneTint(world.encounters [i] ), 0.5]);
    if (o.collision) {
      const forced = world.collision [i] ;
      if (forced === 1) tints.push([BLOCK, 0.55]);
      else if (forced === 2) tints.push([OPEN, 0.5]);
      else if (solidAt(world, tx, ty)) tints.push([BLOCK, 0.22]);
    }
    const marked = o.entities && zoom >= DETAIL_ZOOM && scene.entityCells.has(i);
    for (let py = ya; py < yb; py++) {
      const v = (py - y0 + 0.5) / zoom;
      for (let px = xa; px < xb; px++) {
        const u = (px - x0 + 0.5) / zoom;
        let c     ;
        if (params) c = applyReveal(tileColor(kind, quantize(u, params.texels), quantize(v, params.texels), tx, ty), params, hue);
        else c = tileColor(kind, u, v, tx, ty);
        for (const [tint, amount] of tints) c = mix(c, tint, amount);
        if (marked && Math.abs(u - 0.5) < 0.3 && Math.abs(v - 0.5) < 0.3) c = Math.abs(u - 0.5) > 0.2 || Math.abs(v - 0.5) > 0.2 ? INK : PAPER;
        if (o.grid && zoom >= DETAIL_ZOOM && (px === x0 || py === y0)) c = mix(c, INK, 0.3);
        setPixel(frame, px, py, c);
      }
    }
  };

  if (only) {
    for (const i of only) {
      const tx = i % world.width;
      drawTile(tx, (i - tx) / world.width);
    }
    return;
  }
  for (let py = 0; py < frame.height; py++) for (let px = 0; px < frame.width; px++) setPixel(frame, px, py, BACKGROUND);
  const tx0 = Math.max(0, Math.floor(-ox / zoom));
  const tx1 = Math.min(world.width - 1, Math.floor((frame.width - 1 - ox) / zoom));
  const ty0 = Math.max(0, Math.floor(-oy / zoom));
  const ty1 = Math.min(world.height - 1, Math.floor((frame.height - 1 - oy) / zoom));
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) drawTile(tx, ty);
}

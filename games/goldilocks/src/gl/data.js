// What the top-down shader is given for one frame (R-08): the visible tiles' exploration, kinds, art cells and hues as small textures.
//
// Every decision about a tile is made here with the reference's own functions, so the shader repeats none of them: which kind and art
// cell a tile has (`kindAt`, `artFor` and the atlas's own choice of cell), what the tile's sight and hue are (`valueAt`, `steadyHue`,
// `hueAt`), the glint a kind takes (`materialGain`) and the camera (`cameraOrigin`). The shader does the per-pixel arithmetic.
//
// `topDownSupport` says what the shader does not do. Those frames are drawn by the reference; a renderer that cannot draw a frame
// must say so, never draw something near it (docs/GL.md).

import {                     THIN_MIST } from '../reveal/access.js';
import { materialGain } from '../reveal/metal.js';
import { createDetail, detailInto } from '../reveal/detail.js';
import { revealCache } from '../reveal/reveal.js';
import { withPalette } from '../reveal/order.js';
import { cameraOrigin } from '../render/camera.js';
import { sampleArtInto } from '../render/atlas.js';
                                                      
import { TILE_PX } from '../render/topdown.js';
                                                 
import {               artFor } from '../world/art.js';
import { valueAt } from '../world/exploration.js';
import { kindAt, regionAt } from '../world/map.js';
import { hueAt, steadyHue } from '../world/regions.js';
import { PROCEDURAL_CODES, TILE_PIXELS, TILE_TEXELS } from './shader.js';

/** A texture as the shader reads it: whole numbers addressed with `texelFetch`, never filtered. */
                          
                         
                          
                                                         
                           
                                           
                                                                               
                                
 

/** Everything one frame's shader run needs. Plain data; a painter uploads it (WebGL2) or runs the shader's text on it (tests). */
                               
                         
                          
                                                        
                                             
                                                         
                                            
                                                                                       
                        
                                                                
                             
                                                                                 
                             
                                                                                                    
                           
                      
                             
                            
                             
                             
    
 

/**
 * Why the shader cannot draw this frame, one sentence each; empty when it can. Anything listed is drawn by the reference.
 * Frames whose view options ask for the stage marks, maps smaller than the frame and region palettes are the ones it does not do.
 */
export function topDownSupport(state           , width        , height        , options              = {})           {
  const out           = [];
  const { map } = state;
  if (!(width > 0 && height > 0 && Number.isInteger(width) && Number.isInteger(height))) {
    return [`The frame ${width} by ${height} is not a whole number of pixels each way.`];
  }
  if (map.width * TILE_PX < width || map.height * TILE_PX < height) out.push('The map is smaller than the frame, so the view shows ground beyond its edge (the reference draws that; the shader does not).');
  if (options.access?.cues === true) out.push('The stage marks (the colour-independent cues) are on; the shader does not draw them.');
  if (out.length > 0) return out;
  const { tx0, ty0, nx, ny } = windowOf(state, width, height);
  const probe = revealCache(state.tuning)(0.5);
  let image                              ;
  let size = 0;
  let palette = false;
  let mixed = false;
  for (let ty = ty0; ty < ty0 + ny; ty++) {
    for (let tx = tx0; tx < tx0 + nx; tx++) {
      if (withPalette(probe, regionAt(map, tx, ty)) !== probe) palette = true;
      const art = artFor(kindAt(map, tx, ty));
      if (art === undefined) continue;
      if (image === undefined) { image = art.image; size = art.size; } else if (image !== art.image || size !== art.size) mixed = true;
    }
  }
  if (palette) out.push('A region in view has its own colour order or mist tint; the shader draws the symmetric hue range and the plain mist only.');
  if (mixed) out.push('The kinds in view are drawn from more than one atlas image or cell size; the shader binds one atlas.');
  return out;
}

/** The tiles the frame touches: the first, and how many along each side. */
function windowOf(state           , width        , height        )                                                                                         {
  const { left, top } = cameraOrigin(state, width, height, TILE_PX);
  const originX = Math.round(left * TILE_PX);
  const originY = Math.round(top * TILE_PX);
  const tx0 = Math.floor(originX / TILE_PX);
  const ty0 = Math.floor(originY / TILE_PX);
  return { originX, originY, tx0, ty0, nx: Math.floor((originX + width - 1) / TILE_PX) - tx0 + 1, ny: Math.floor((originY + height - 1) / TILE_PX) - ty0 + 1 };
}

const SCRATCH = new Float64Array(3);

/** Everything the shader needs for this frame. Throws when `topDownSupport` finds a reason, so a caller cannot draw an unsupported frame by mistake. */
export function prepareTopDown(state           , width        , height        , options              = {})               {
  const reasons = topDownSupport(state, width, height, options);
  if (reasons.length > 0) throw new Error(`The GPU top-down renderer cannot draw this frame: ${reasons.join(' ')}`);
  const { map, field } = state;
  const { originX, originY, tx0, ty0, nx, ny } = windowOf(state, width, height);

  // The exploration of the window and one tile around it, edge-extended as the reference reads past the map's edge.
  const fw = nx + 2;
  const fh = ny + 2;
  const fieldData = new Float32Array(fw * fh);
  const cx = (x        )         => Math.min(field.width - 1, Math.max(0, x));
  const cy = (y        )         => Math.min(field.height - 1, Math.max(0, y));
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) fieldData[j * fw + i] = valueAt(field, cx(tx0 - 1 + i), cy(ty0 - 1 + j));

  const tileData = new Float32Array(nx * TILE_TEXELS * ny * 4);
  const patches           = []; // the window index of each tile whose hue is not steady
  const revealAt = revealCache(state.tuning);
  const detail = createDetail();
  let atlas                     ;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const tx = tx0 + i;
      const ty = ty0 + j;
      const kind = kindAt(map, tx, ty);
      const art = artFor(kind);
      let ax = -1;
      let ay = -1;
      if (art !== undefined) {
        atlas ??= art;
        sampleArtInto(SCRATCH, art, kind, 0, 0, tx, ty, false); // leaves the cell it chose in `art.memo`
        ax = art.memo.x;
        ay = art.memo.y;
      }
      const at = (j * nx + i) * TILE_TEXELS * 4;
      tileData.set([PROCEDURAL_CODES[kind.key] ?? 0, ax, ay, materialGain(kind)], at);
      tileData.set([kind.color[0], kind.color[1], kind.color[2], 0], at + 4);
      tileData.set([kind.accent[0], kind.accent[1], kind.accent[2], 0], at + 8);
      const steady = steadyHue(map, tx, ty);
      let patch = -1;
      if (steady !== steady) {
        patch = patches.length;
        patches.push(j * nx + i);
      }
      tileData.set([steady === steady ? steady : -1, patch, 0, 0], at + 12);
      // The texel count and the two levels of detail are the reference's own, decided in 64 bits: a threshold is never left to the GPU.
      const e = valueAt(field, tx, ty);
      detailInto(detail, e, state.tuning);
      tileData.set([revealAt(e).texels, detail.a, detail.b, detail.w], at + 16);
      // The dither picks the finer level where the weight beats a threshold (k + 0.5) / 16 of rank k; counted here, in 64 bits, so a weight
      // within a float's rounding of a threshold cannot flip the pick.
      let wins = 0;
      for (let k = 0; k < 16; k++) if (detail.w > (k + 0.5) / 16) wins++;
      tileData[at + 14] = wins;
    }
  }

  // A hue for each pixel of a tile near a border: the reference's own `hueAt` at the pixel's centre.
  const patchData = new Float32Array(TILE_PIXELS * TILE_PIXELS * Math.max(1, patches.length));
  patches.forEach((index, k) => {
    const tx = tx0 + (index % nx);
    const ty = ty0 + Math.floor(index / nx);
    for (let fy = 0; fy < TILE_PIXELS; fy++) for (let fx = 0; fx < TILE_PIXELS; fx++) patchData[(k * TILE_PIXELS + fy) * TILE_PIXELS + fx] = hueAt(map, tx + (fx + 0.5) / TILE_PX, ty + (fy + 0.5) / TILE_PX);
  });

  const image = atlas?.image;
  return {
    width,
    height,
    origin: [originX, originY],
    tile0: [tx0, ty0],
    time: options.reducedMotion === true ? 0 : state.time,
    mistScale: (options.access                             )?.thinMist === true ? THIN_MIST : 1,
    atlasSize: atlas?.size ?? 1,
    dither: state.tuning.detail === 'dither',
    textures: {
      uField: { width: fw, height: fh, channels: 1, data: fieldData },
      uTile: { width: nx * TILE_TEXELS, height: ny, channels: 4, data: tileData },
      uPatch: { width: TILE_PIXELS, height: TILE_PIXELS * Math.max(1, patches.length), channels: 1, data: patchData },
      uAtlas: image === undefined
        ? { width: 1, height: 1, channels: 4, data: new Uint8Array(4), normalized: true }
        : { width: image.width, height: image.height, channels: 4, data: image.data instanceof Uint8Array ? image.data : new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.length), normalized: true },
    },
  };
}

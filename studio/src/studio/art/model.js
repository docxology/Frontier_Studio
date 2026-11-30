// The art workshop's model: pixel operations limited to one cell of an atlas image, commands
// that carry them through the undo stack, palettes, atlas bookkeeping (cells, kind assignments,
// new and imported atlases) and the reveal preview. Headless and pure; index.ts is the view.
//
// Every operation takes an image and returns a new one (never editing in place). A command
// targets `{ art: file }`, so it runs on the store's images and undoes like any other edit.
// Frames for sprites are planned (a sprite is a cell for now) and not modelled here.

import {           hueDelta, rgbToHsl } from '../../core/color.js';
import {                     withPalette } from '../../reveal/order.js';
import { DEFAULT_TUNING,                    applyReveal, quantize, reveal } from '../../reveal/reveal.js';
                                                     
import {               insertItemCommand, setValueCommand } from '../commands.js';
import { EMPTY_PROVENANCE,                                              canSave } from './files.js';

export { canSave };
                                                  

/** Pixels per cell side for tiles. */
export const CELL = 16;

/** Red, green, blue, alpha, each a byte. Alpha 0 is see-through. */
                                                             
export const CLEAR       = [0, 0, 0, 0];

/** A cell by grid position, counted in cells from the top left. */
                       
                       
                       
 

                        
                     
                     
 

                        

const fail = (message        )        => {
  throw new Error(message);
};

const copyImage = (img       )                                                             => ({ width: img.width, height: img.height, data: Uint8ClampedArray.from(img.data) });

/** The top-left pixel of a cell. Throws a sentence when the cell lies outside the image. */
export function cellOrigin(img       , cell      , size = CELL)        {
  if (!Number.isInteger(cell.col) || !Number.isInteger(cell.row) || cell.col < 0 || cell.row < 0 || (cell.col + 1) * size > img.width || (cell.row + 1) * size > img.height) {
    fail(`The cell at column ${cell.col}, row ${cell.row} lies outside the ${img.width} by ${img.height} image.`);
  }
  return { x: cell.col * size, y: cell.row * size };
}

const inside = (x        , y        , size        )          => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < size && y < size;

const at = (img       , o       , x        , y        )         => ((o.y + y) * img.width + o.x + x) * 4;

/** The pixel at (x, y) inside a cell. */
export function pixelAt(img       , cell      , x        , y        , size = CELL)       {
  const o = cellOrigin(img, cell, size);
  if (!inside(x, y, size)) fail(`The pixel (${x}, ${y}) is outside the ${size} by ${size} cell.`);
  const i = at(img, o, x, y);
  return [img.data[i] , img.data[i + 1] , img.data[i + 2] , img.data[i + 3] ];
}

const put = (data                   , i        , c      ) => {
  data[i] = c[0];
  data[i + 1] = c[1];
  data[i + 2] = c[2];
  data[i + 3] = c[3];
};

/** A blank (see-through) image of `cols` by `rows` cells. */
export function blankImage(cols        , rows        , size = CELL)                                                             {
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || cols > 64 || rows > 64) fail('An atlas needs from 1 to 64 columns and rows of cells.');
  return { width: cols * size, height: rows * size, data: new Uint8ClampedArray(cols * size * rows * size * 4) };
}

// Pixel operations ----------------------------------------------------------------------

/** Pencil, or erase when `color` is CLEAR: sets each point of the cell. A point outside the cell is refused. */
export function paintPixels(img       , cell      , points                  , color      , size = CELL)        {
  const o = cellOrigin(img, cell, size);
  const out = copyImage(img);
  for (const p of points) {
    if (!inside(p.x, p.y, size)) fail(`The pixel (${p.x}, ${p.y}) is outside the ${size} by ${size} cell.`);
    put(out.data, at(out, o, p.x, p.y), color);
  }
  return out;
}

/** Flood fill: the connected pixels (four ways) of the colour at the start, within the cell only. */
export function fillCell(img       , cell      , start       , color      , size = CELL)        {
  const o = cellOrigin(img, cell, size);
  if (!inside(start.x, start.y, size)) fail(`The pixel (${start.x}, ${start.y}) is outside the ${size} by ${size} cell.`);
  const out = copyImage(img);
  const target = pixelAt(img, cell, start.x, start.y, size);
  const same = (i        ) => target.every((v, k) => out.data[i + k] === v);
  if (target.every((v, k) => v === color[k])) return out;
  const todo          = [start];
  while (todo.length > 0) {
    const p = todo.pop() ;
    if (!inside(p.x, p.y, size)) continue;
    const i = at(out, o, p.x, p.y);
    if (!same(i)) continue;
    put(out.data, i, color);
    todo.push({ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 });
  }
  return out;
}

/** Flip the cell left to right (`horizontal`) or top to bottom (`vertical`). */
export function mirrorCell(img       , cell      , axis                           , size = CELL)        {
  const o = cellOrigin(img, cell, size);
  const out = copyImage(img);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = at(img, o, axis === 'horizontal' ? size - 1 - x : x, axis === 'vertical' ? size - 1 - y : y);
    out.data.set(img.data.subarray(from, from + 4), at(out, o, x, y));
  }
  return out;
}

/** Move the cell's pixels by (dx, dy); what leaves one side comes back on the other. */
export function shiftCell(img       , cell      , dx        , dy        , size = CELL)        {
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) fail('A shift is a whole number of pixels.');
  const o = cellOrigin(img, cell, size);
  const out = copyImage(img);
  const wrap = (v        ) => ((v % size) + size) % size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = at(img, o, wrap(x - dx), wrap(y - dy));
    out.data.set(img.data.subarray(from, from + 4), at(out, o, x, y));
  }
  return out;
}

/** Copy one cell's pixels over another's. */
export function copyCell(img       , from      , to      , size = CELL)        {
  const a = cellOrigin(img, from, size);
  const b = cellOrigin(img, to, size);
  const out = copyImage(img);
  for (let y = 0; y < size; y++) {
    const i = at(img, a, 0, y);
    out.data.set(img.data.subarray(i, i + size * 4), at(out, b, 0, y));
  }
  return out;
}

/** Make the whole cell see-through. */
export function clearCell(img       , cell      , size = CELL)        {
  const o = cellOrigin(img, cell, size);
  const out = copyImage(img);
  for (let y = 0; y < size; y++) out.data.fill(0, at(out, o, 0, y), at(out, o, 0, y) + size * 4);
  return out;
}

/** The pixels a drag passes over, joined with straight lines so a fast stroke leaves no gaps. Each pixel once, in order. */
export function strokePoints(raw                  )          {
  const out          = [];
  const seen = new Set        ();
  const add = (p       ) => {
    const k = `${p.x},${p.y}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(p);
    }
  };
  raw.forEach((p, n) => {
    const from = raw[n - 1] ?? p;
    const steps = Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y));
    for (let s = 0; s <= steps; s++) add({ x: Math.round(from.x + ((p.x - from.x) * s) / Math.max(1, steps)), y: Math.round(from.y + ((p.y - from.y) * s) / Math.max(1, steps)) });
  });
  return out;
}

// Commands -------------------------------------------------------------------------------

/** A command that replaces one image by whatever `edit` makes of it; undo puts the old one back. A missing image (a new file) is undefined. */
export function imageCommand(label        , file        , edit                       )          {
  let before         ;
  return {
    label,
    target: { art: file },
    apply(current) {
      before = current;
      if (current === undefined) return fail(`"${label}" targets art/${file}, which is not open.`);
      return edit(current         );
    },
    revert: () => before,
  };
}

/** Add a whole image under a new file name (a new or imported atlas); undo removes it. */
export function addImageCommand(label        , file        , image       )          {
  let before         ;
  return {
    label,
    target: { art: file },
    apply(current) {
      before = current;
      if (current !== undefined) fail(`art/${file} already exists; choose another file name.`);
      return image;
    },
    revert: () => before,
  };
}

/** One stroke with the pencil (or the eraser): one undo step however many pixels it crosses. */
export function strokeCommand(file        , cell      , tool                    , raw                  , color      , size = CELL)          {
  const points = strokePoints(raw);
  return imageCommand(tool === 'erase' ? `Erase ${points.length} pixel${points.length === 1 ? '' : 's'}` : `Draw ${points.length} pixel${points.length === 1 ? '' : 's'}`, file, img => paintPixels(img, cell, points, tool === 'erase' ? CLEAR : color, size));
}

export const fillCommand = (file        , cell      , start       , color      , size = CELL)          => imageCommand('Fill', file, img => fillCell(img, cell, start, color, size));
export const mirrorCommand = (file        , cell      , axis                           , size = CELL)          => imageCommand(`Mirror ${axis}ly`, file, img => mirrorCell(img, cell, axis, size));
export const shiftCommand = (file        , cell      , dx        , dy        , size = CELL)          => imageCommand('Shift', file, img => shiftCell(img, cell, dx, dy, size));
export const copyCellCommand = (file        , from      , to      , size = CELL)          => imageCommand('Copy cell', file, img => copyCell(img, from, to, size));
export const clearCommand = (file        , cell      , size = CELL)          => imageCommand('Clear cell', file, img => clearCell(img, cell, size));

// Palette --------------------------------------------------------------------------------

                               
                       
                         
 

/** The colours an image (or one cell of it) uses, most used first; see-through pixels are not colours. */
export function extractPalette(img       , cell       , size = CELL, limit = 64)                 {
  const counts = new Map                ();
  const o = cell ? cellOrigin(img, cell, size) : { x: 0, y: 0 };
  const [w, h] = cell ? [size, size] : [img.width, img.height];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((o.y + y) * img.width + o.x + x) * 4;
    if (img.data[i + 3] === 0) continue;
    const key = ((img.data[i]  << 24) | (img.data[i + 1]  << 16) | (img.data[i + 2]  << 8) | img.data[i + 3] ) >>> 0;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, limit)
    .map(([key, count]) => ({ color: [key >>> 24, (key >>> 16) & 255, (key >>> 8) & 255, key & 255]         , count }));
}

/** `#rrggbb` for a colour (alpha is shown separately). */
export const toHex = (c      )         => `#${[c[0], c[1], c[2]].map(v => v.toString(16).padStart(2, '0')).join('')}`;

/** An opaque colour from `#rrggbb`. Throws a sentence for anything else. */
export function fromHex(text        )       {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text);
  if (!m) return fail(`'${text}' is not a colour written as #rrggbb.`);
  return [parseInt(m[1] , 16), parseInt(m[2] , 16), parseInt(m[3] , 16), 255];
}

// Atlas bookkeeping ----------------------------------------------------------------------

                             
                        
                        
                                                                                                   
                                                                                                                               
 

const ID = /^[a-z][a-z0-9-]*$/;
const FILE = /^[a-z0-9][a-z0-9._-]*\.png$/;

const tilesetAt = (project         , index        )                                                                 => {
  const list = (project                          ).tilesets;
  const t = Array.isArray(list) ? list[index] : undefined;
  if (typeof t !== 'object' || t === null) return fail(`The project has no tileset number ${index}.`);
  return t                                                                  ;
};

/** The atlas a tileset names, or undefined. */
export const atlasOf = (project         , index        )                         => tilesetAt(project, index).atlas;

/** What stops a cell with this name and place from being added, as a sentence, or null. */
export function cellProblem(atlas            , image       , name        , col        , row        )                {
  if (!ID.test(name)) return `A cell name is lowercase letters, digits and hyphens, starting with a letter; '${name}' is not.`;
  if (atlas.cells.some(c => c.name === name)) return `The atlas already has a cell named '${name}'.`;
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || (col + 1) * atlas.size > image.width || (row + 1) * atlas.size > image.height) return `The place at column ${col}, row ${row} is outside the ${image.width} by ${image.height} image.`;
  const taken = atlas.cells.find(c => c.col === col && c.row === row);
  if (taken) return `The place at column ${col}, row ${row} already holds the cell '${taken.name}'.`;
  return null;
}

/** Name a cell of the atlas at a place in its image. Throws the `cellProblem` sentence. */
export function addCellCommand(project         , tileset        , image       , name        , col        , row        )          {
  const atlas = atlasOf(project, tileset);
  if (!atlas) return fail(`The tileset has no atlas to add a cell to.`);
  const problem = cellProblem(atlas, image, name, col, row);
  if (problem) return fail(problem);
  return insertItemCommand(`Add cell ${name}`, ['tilesets', tileset, 'atlas', 'cells'], { name, col, row });
}

/**
 * Make a tile kind draw a cell: `slot` 'cell' is the top, 'face' the standing face in first
 * person (null takes the face away). A kind the atlas does not list yet is added by choosing its cell.
 */
export function assignCommand(project         , tileset        , kind        , slot                 , cell               )          {
  const atlas = atlasOf(project, tileset);
  if (!atlas) return fail('The tileset has no atlas.');
  if (!(tilesetAt(project, tileset).kinds ?? []).some(k => k.key === kind)) return fail(`The tileset has no tile kind '${kind}'.`);
  if (cell !== null && !atlas.cells.some(c => c.name === cell)) return fail(`The atlas has no cell named '${cell}'.`);
  const index = atlas.kinds.findIndex(k => k.key === kind);
  if (index < 0) {
    if (slot === 'face' || cell === null) return fail(`Choose the top cell for '${kind}' before its face.`);
    return insertItemCommand(`Draw ${kind} with ${cell}`, ['tilesets', tileset, 'atlas', 'kinds'], { key: kind, cell });
  }
  const entry = atlas.kinds[index] ;
  if (slot === 'cell' && cell === null) return fail(`A kind drawn from this atlas needs a top cell; choose one for '${kind}'.`);
  const next                                                                = { key: entry.key, cell: entry.cell };
  if (entry.edges !== undefined) next.edges = entry.edges;
  if (entry.face !== undefined) next.face = entry.face;
  if (slot === 'cell') next.cell = cell ;
  else if (cell === null) delete next.face;
  else next.face = cell;
  return setValueCommand(`${slot === 'face' ? 'Face of' : 'Cell for'} ${kind}`, ['tilesets', tileset, 'atlas', 'kinds', index], next);
}

/** The kinds that draw a cell, and with which slot. */
export function kindsUsing(atlas            , cell        )                                           {
  const out                                           = [];
  for (const k of atlas.kinds) {
    if (k.cell === cell) out.push({ key: k.key, slot: 'cell' });
    if (k.face === cell) out.push({ key: k.key, slot: 'face' });
  }
  return out;
}

/** A name for each cell of a grid: `cell-<col>-<row>`. */
export const gridCellName = (col        , row        )         => `cell-${col}-${row}`;

/** What stops an image from becoming an atlas file, as sentences. */
export function importProblems(file        , image       , size = CELL)           {
  const out           = [];
  if (!FILE.test(file)) out.push(`The file name '${file}' must be lowercase letters, digits, dots, hyphens or underscores, ending in .png.`);
  if (image.data.length !== image.width * image.height * 4) out.push('The image has the wrong number of bytes for its size.');
  if (image.width < size || image.height < size || image.width % size !== 0 || image.height % size !== 0) out.push(`The image is ${image.width} by ${image.height}; its sides must be whole multiples of the ${size}-pixel cell.`);
  return out;
}

/**
 * The commands that add `image` to a tileset as its atlas: the image, an empty provenance record
 * (the file cannot be saved until it is filled in) and the atlas description with one cell per grid
 * place. The first tile kind draws the first cell, since an atlas must draw at least one kind.
 * One undo step when run as a group. Throws a sentence when the image or name is unusable.
 */
export function newAtlasCommands(project         , tileset        , file        , image       , size = CELL, existing                      = new Set())            {
  const problems = importProblems(file, image, size);
  if (existing.has(file)) problems.push(`art/${file} already exists; choose another file name.`);
  if (problems.length > 0) return fail(problems.join(' '));
  const kinds = tilesetAt(project, tileset).kinds ?? [];
  if (kinds.length === 0) return fail('The tileset has no tile kinds to draw.');
  const cells                                               = [];
  for (let row = 0; row < image.height / size; row++) for (let col = 0; col < image.width / size; col++) cells.push({ name: gridCellName(col, row), col, row });
  const atlas             = { file, size, cells, kinds: [{ key: kinds[0] .key, cell: cells[0] .name }] };
  return [addImageCommand(`Add atlas ${file}`, file, image), provenanceCommand(file, EMPTY_PROVENANCE), setValueCommand(`Use ${file} for the tileset`, ['tilesets', tileset, 'atlas'], atlas)];
}

/** Set a file's whole provenance record; undo restores the old one (or none). */
export function provenanceCommand(file        , record                  )          {
  let before         ;
  return {
    label: `Provenance of ${file}`,
    target: { provenance: file },
    apply(current) {
      before = current;
      return record;
    },
    revert: () => before,
  };
}

/** Change one field of a file's record (a missing record starts blank). */
export function provenanceFieldCommand(file        , field                 , text        )          {
  let before         ;
  return {
    label: `Provenance ${field} of ${file}`,
    target: { provenance: file },
    apply(current) {
      before = current;
      return { ...EMPTY_PROVENANCE, ...(current                                ), [field]: text };
    },
    revert: () => before,
  };
}

/** The tileset and kind a validation path points into (`tilesets[0].kinds[1].color`), or null. */
export function parseFocus(path                    )                                                  {
  const m = /^tilesets\[(\d+)\](?:\.kinds\[(\d+)\])?/.exec(path ?? '');
  return m ? { tileset: Number(m[1]), kind: m[2] === undefined ? null : Number(m[2]) } : null;
}

// Reveal preview -------------------------------------------------------------------------

/** The exploration values the preview shows: veiled, one hue coming, one hue, nearly open, open. */
export const PREVIEW_EXPLORATIONS                    = [0, 0.3, 0.5, 0.7, 1];

                               
                               
                         
                         
                          
                                                   
                                   
 

const byte = (v        ) => Math.round(Math.max(0, Math.min(1, v)) * 255);

/**
 * The cell tiled 3 by 3 as the game would draw it at each exploration value, through the same
 * `reveal` and `applyReveal` the views use, with the region's signature hue `hue`. See-through
 * pixels show `backdrop`, as a tile kind's colour shows behind drawn art. With `region` (the order and mist of a region, see
 * `regionPalette`) the cell is drawn with that region's colour order and tinted mist, as the views draw the ground there.
 */
export function previewFrames(img       , cell      , hue        , backdrop      = [0.5, 0.5, 0.5], size = CELL, tuning               = DEFAULT_TUNING, explorations                    = PREVIEW_EXPLORATIONS, region                )                 {
  const o = cellOrigin(img, cell, size);
  return explorations.map(exploration => {
    const seen = reveal(exploration, tuning);
    const params = region === undefined ? seen : withPalette(seen, region);
    const side = size * 3;
    const data = new Uint8ClampedArray(side * side * 4);
    for (let py = 0; py < side; py++) for (let px = 0; px < side; px++) {
      // Coarse stages draw in blocks: snap to the texel centre exactly as the views do.
      const u = quantize(((px % size) + 0.5) / size, params.texels);
      const v = quantize(((py % size) + 0.5) / size, params.texels);
      const i = at(img, o, Math.min(size - 1, Math.floor(u * size)), Math.min(size - 1, Math.floor(v * size)));
      const a = img.data[i + 3]  / 255;
      const src      = [0, 1, 2].map(k => (img.data[i + k]  / 255) * a + backdrop[k]  * (1 - a))                  ;
      const out = applyReveal(src, params, hue);
      const j = (py * side + px) * 4;
      data[j] = byte(out[0]);
      data[j + 1] = byte(out[1]);
      data[j + 2] = byte(out[2]);
      data[j + 3] = 255;
    }
    return { exploration, stage: params.stage, width: side, height: side, data };
  });
}

/**
 * The colour order and tinted mist of the first region whose signature hue is `hue`, among those a generated world lists in
 * `project.world.regions` and those in the map files, as a `previewFrames` region; undefined when none has one.
 */
export function regionPalette(project         , maps                                   , hue        )                            {
  const listed = (holder         )            => {
    const regions = typeof holder === 'object' && holder !== null ? (holder                         ).regions : undefined;
    return Array.isArray(regions) ? regions : [];
  };
  const world = typeof project === 'object' && project !== null ? (project                       ).world : undefined;
  for (const r of [...listed(world), ...Object.values(maps).flatMap(listed)]) {
    if (typeof r !== 'object' || r === null || (r                     ).hue !== hue) continue;
    const { order, mist } = r                 ;
    if (order !== undefined || mist !== undefined) return { ...(order !== undefined ? { order } : {}), ...(mist !== undefined ? { mist } : {}) };
  }
  return undefined;
}

/** True when every non-gray pixel of a preview frame sits within `tolerance` degrees of `hue`. */
export function isOneHue(frame              , hue        , tolerance = 4)          {
  for (let i = 0; i < frame.data.length; i += 4) {
    const [h, s] = rgbToHsl([frame.data[i]  / 255, frame.data[i + 1]  / 255, frame.data[i + 2]  / 255]);
    if (s > 0.12 && Math.abs(hueDelta(h, hue)) > tolerance) return false;
  }
  return true;
}

/** True when every pixel of a preview frame is a gray (red, green and blue within one byte). */
export const isGray = (frame              )          => {
  for (let i = 0; i < frame.data.length; i += 4) if (Math.max(frame.data[i] , frame.data[i + 1] , frame.data[i + 2] ) - Math.min(frame.data[i] , frame.data[i + 1] , frame.data[i + 2] ) > 1) return false;
  return true;
};

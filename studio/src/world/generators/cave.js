// A seeded cave system: cellular-automata rock with a lit beacon in each region,
// every one joined to the spawn by a carved tunnel.

import { createRng } from '../../core/rng.js';
                                                  
import { TILE } from '../tiles.js';
import { checked } from './shared.js';
                                                   

/** The narrowest region a tunnel and its beacon fit in, in tiles: a beacon is placed inside its own band, clear of the rock edge and of the next band. */
const MIN_BAND = 4;

export function generateCaveWorld(seed        , opts                  )           {
  const { width, height } = opts;
  const rng = createRng(seed);
  const regionTable           = opts.regions.map((r, id) => ({ id, ...r }));
  const band = width / regionTable.length;
  if (band < MIN_BAND) throw new RangeError(`A cave of ${regionTable.length} regions needs a larger map than ${width} by ${height}: each region needs ${MIN_BAND} tiles of width.`);
  const midY = Math.floor(height / 2);
  const inside = (x        , y        ) => x > 0 && y > 0 && x < width - 1 && y < height - 1;

  let wall = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) wall[y * width + x] = !inside(x, y) || rng() < 0.45 ? 1 : 0;
  for (let pass = 0; pass < 4; pass++) {
    const next = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx !== 0 || dy !== 0) n += !inside(x + dx, y + dy) || wall[(y + dy) * width + x + dx] ? 1 : 0;
        next[y * width + x] = inside(x, y) && n < 5 ? 0 : 1;
      }
    }
    wall = next;
  }

  const open = (x        , y        ) => {
    if (inside(x, y)) wall[y * width + x] = 0;
  };
  const sx = Math.min(width - 3, Math.max(2, Math.floor(band * 0.5)));
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) open(sx + dx, midY + dy);

  // Beacons: one per region, joined to the spawn by an L-shaped tunnel.
  const beacons                             = [];
  regionTable.forEach((_, r) => {
    const x0 = Math.max(2, Math.floor(band * r) + 1);
    const x1 = Math.min(width - 3, Math.ceil(band * (r + 1)) - 2);
    const bx = Math.min(x1, Math.max(x0, Math.floor(band * (r + 0.5) + (rng() - 0.5) * band * 0.4)));
    let by = 2 + Math.floor(rng() * (height - 4));
    if (bx === sx && by === midY) by = midY + 1; // never on the spawn tile
    beacons.push({ x: bx, y: by });
    const stepX = bx >= sx ? 1 : -1;
    for (let x = sx; x !== bx; x += stepX) open(x, midY);
    open(bx, midY);
    const stepY = by >= midY ? 1 : -1;
    for (let y = midY; y !== by; y += stepY) open(bx, y);
    open(bx, by);
  });

  const tiles = new Uint8Array(width * height);
  const regions = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      regions[i] = Math.min(regionTable.length - 1, Math.floor(x / band));
      tiles[i] = wall[i] ? TILE.rock  : rng() < 0.12 ? TILE.sand  : TILE.path ;
    }
  }
  for (const b of beacons) tiles[b.y * width + b.x] = TILE.beacon ;
  return checked('cave', { width, height, tiles, regions, regionTable, spawn: { x: sx + 0.5, y: midY + 0.5 } });
}

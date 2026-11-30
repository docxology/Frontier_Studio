// A seeded walled town: a wall of rock round the map with a gate in the middle of each side, a high street
// across the middle, a cross street through the heart of each region, and rows of houses between the streets.
// Each region is a vertical district with a lit beacon where its cross street meets the high street. The
// spawn is on the high street in the first district. Every street is a straight line from wall to wall, so
// every beacon is reachable by construction; the ground outside the wall is grass and trees.

import { createRng } from '../../core/rng.js';
                                                  
import { TILE } from '../tiles.js';
import { bandOf, bandWidth, checked, connect } from './shared.js';
                                                   

/** How many tiles of open grass lie between the map's edge and the wall. */
const MARGIN = 2;
/** The narrowest district the cross street and the houses beside it fit in. */
const MIN_BAND = 5;

export function generateTownWorld(seed        , opts                  )           {
  const { width, height } = opts;
  const rng = createRng(seed);
  const regionTable           = opts.regions.map((r, id) => ({ id, ...r }));
  const count = regionTable.length;
  const band = bandWidth(width, count);
  if (band < MIN_BAND || height < 2 * MARGIN + 9) throw new RangeError(`A town of ${count} districts needs a larger map than ${width} by ${height}: each district needs ${MIN_BAND} tiles of width and the town 9 tiles of height inside its grass.`);

  const left = MARGIN;
  const right = width - 1 - MARGIN;
  const top = MARGIN;
  const bottom = height - 1 - MARGIN;
  const midY = Math.floor(height / 2);
  const tiles = new Uint8Array(width * height);
  const regions = new Uint8Array(width * height);
  const set = (x        , y        , tile        )       => {
    if (x >= 0 && y >= 0 && x < width && y < height) tiles[y * width + x] = tile;
  };

  // Grass outside, with a few trees; the street ground inside is laid below.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      regions[y * width + x] = bandOf(x, width, count);
      const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      const r = rng();
      tiles[y * width + x] = edge ? TILE.tree  : r < 0.08 ? TILE.tree  : r < 0.2 ? TILE.tallgrass  : TILE.grass ;
    }
  }
  // The town's own ground: bare earth inside the wall, then the wall itself.
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) set(x, y, TILE.grass );
  for (let x = left; x <= right; x++) {
    set(x, top, TILE.rock );
    set(x, bottom, TILE.rock );
  }
  for (let y = top; y <= bottom; y++) {
    set(left, y, TILE.rock );
    set(right, y, TILE.rock );
  }

  // Streets: the high street (two tiles wide) from gate to gate, and a cross street through the middle of each district.
  const lanes = regionTable.map((_, r) => Math.min(right - 2, Math.max(left + 2, Math.floor(band * (r + 0.5)))));
  lanes.forEach((lane, r) => {
    if (bandOf(lane, width, count) !== r) throw new RangeError(`The cross street of district ${r} fell outside its district on a map ${width} wide with ${count} districts; give each district at least ${MIN_BAND} tiles of width.`);
  });
  for (let x = left; x <= right; x++) {
    set(x, midY, TILE.path );
    set(x, midY + 1, TILE.path );
  }
  for (const lane of lanes) for (let y = top; y <= bottom; y++) set(lane, y, TILE.path );

  // Houses: solid blocks of rock in the grass between streets, never on a street or touching one's tile row or the wall.
  const street = (x        , y        )          => tiles[y * width + x] === TILE.path;
  for (let y = top + 2; y + 1 < bottom; y += 3) {
    if (y >= midY - 2 && y <= midY + 2) continue;
    for (let x = left + 2; x + 2 < right; ) {
      const w = 2 + Math.floor(rng() * 2);
      let fits = x + w < right;
      for (let dy = 0; dy < 2 && fits; dy++) for (let dx = -1; dx <= w && fits; dx++) if (street(x + dx, y + dy)) fits = false;
      if (fits && rng() < 0.7) {
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < w; dx++) set(x + dx, y + dy, TILE.rock );
        x += w + 1;
      } else x += 1;
    }
  }

  // The gates: the high street breaks through the east and west walls, and the first and last cross streets through the north and south walls.
  for (const dy of [0, 1]) {
    set(left, midY + dy, TILE.path );
    set(right, midY + dy, TILE.path );
  }
  for (const lane of [lanes[0] , lanes[count - 1] ]) {
    set(lane, top, TILE.path );
    set(lane, bottom, TILE.path );
  }

  const beaconCells = lanes.map(lane => {
    set(lane, midY, TILE.beacon );
    return midY * width + lane;
  });
  const spawn = { x: lanes[0] , y: midY + 1 };
  connect(tiles, width, height, spawn.y * width + spawn.x, beaconCells, TILE.path );
  return checked('town', { width, height, tiles, regions, regionTable, spawn: { x: spawn.x + 0.5, y: spawn.y + 0.5 } });
}

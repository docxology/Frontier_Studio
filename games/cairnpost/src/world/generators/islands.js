// A seeded archipelago: one island for each region, each with a lit beacon at its heart, in open water.
// The sea is solid ground to the player, so islands that the shores do not join are joined by a causeway of
// path tiles along the shortest crossing. The spawn is on the first region's island, beside its beacon.

import { createRng, hash } from '../../core/rng.js';
import { valueNoise } from '../generate.js';
                                                  
import { TILE } from '../tiles.js';
import { checked, connect } from './shared.js';
                                                   

/** The smallest cell of the grid the islands are laid on, in tiles: smaller leaves no room for an island and a shore. */
const MIN_CELL = 5;

export function generateIslandsWorld(seed        , opts                  )           {
  const { width, height } = opts;
  const rng = createRng(seed);
  const regionTable           = opts.regions.map((r, id) => ({ id, ...r }));
  const count = regionTable.length;

  // A grid with a cell for each region, the cells shuffled so region 0 is not always in the corner, one centre in each.
  const cols = Math.max(1, Math.round(Math.sqrt((count * width) / height)));
  const rows = Math.ceil(count / cols);
  const cellW = width / cols;
  const cellH = height / rows;
  if (cellW < MIN_CELL || cellH < MIN_CELL) throw new RangeError(`An islands world of ${count} regions needs a larger map than ${width} by ${height}: each island needs a space ${MIN_CELL} tiles wide and high.`);
  const cells = Array.from({ length: cols * rows }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cells[i], cells[j]] = [cells[j] , cells[i] ];
  }
  const clamp = (v        , lo        , hi        )         => Math.min(hi, Math.max(lo, v));
  const centres = regionTable.map((_, r) => {
    const cell = cells[r] ;
    const cx = (cell % cols) + 0.3 + 0.4 * rng();
    const cy = Math.floor(cell / cols) + 0.3 + 0.4 * rng();
    return { x: clamp(Math.floor(cx * cellW), 2, width - 3), y: clamp(Math.floor(cy * cellH), 2, height - 3) };
  });
  const radius = 0.5 * Math.min(cellW, cellH) - 1;

  // Each tile belongs to the region of the nearest centre; land is what lies within an uneven radius of its own centre.
  const regions = new Uint8Array(width * height);
  const land = new Uint8Array(width * height);
  const depth = new Float64Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let best = 0;
      let nearest = Infinity;
      centres.forEach((c, r) => {
        const d = (c.x - x) ** 2 + (c.y - y) ** 2;
        if (d < nearest) {
          nearest = d;
          best = r;
        }
      });
      const i = y * width + x;
      regions[i] = best;
      const d = Math.sqrt(nearest);
      const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      const shape = radius * (0.7 + 0.6 * valueNoise(x, y, 4, seed));
      land[i] = !edge && (d <= 1.5 || d < shape) ? 1 : 0;
      depth[i] = d;
    }
  }

  const tiles = new Uint8Array(width * height);
  const at = (x        , y        )         => (x < 0 || y < 0 || x >= width || y >= height ? 0 : land[y * width + x] );
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!land[i]) {
        tiles[i] = TILE.water ;
        continue;
      }
      const shore = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1);
      const tall = valueNoise(x, y, 3, seed + 1);
      const wild = hash(x, y, seed + 2);
      if (depth[i]  <= 1.5) tiles[i] = TILE.grass ;
      else if (shore) tiles[i] = TILE.sand ;
      else if (wild > 0.93) tiles[i] = wild > 0.97 ? TILE.rock  : TILE.tree ;
      else tiles[i] = tall > 0.6 ? TILE.tallgrass  : TILE.grass ;
    }
  }
  const beaconCells = centres.map(c => c.y * width + c.x);
  for (const i of beaconCells) tiles[i] = TILE.beacon ;

  // The spawn is one tile beside the first beacon: the island's own grass, never the sea or the beacon.
  const first = centres[0] ;
  const spawn = { x: first.x + 1, y: first.y };
  connect(tiles, width, height, spawn.y * width + spawn.x, beaconCells, TILE.path );
  return checked('islands', { width, height, tiles, regions, regionTable, spawn: { x: spawn.x + 0.5, y: spawn.y + 0.5 } });
}

// A seeded sample map, so the skeleton has ground to walk on before the map
// editor exists. Authored maps replace it; see docs/PROJECT_FORMAT.md.

                                                    
                                                                  
import { createRng, hash } from '../core/rng.js';
                                                 
import { TILE } from './tiles.js';

                                     
                        
                         
                          
                                                                                                                                                                       
 

/** Smooth value noise in [0, 1) on a lattice `cell` tiles wide. */
export function valueNoise(x        , y        , cell        , seed        )         {
  const gx = x / cell;
  const gy = y / cell;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function generateSampleWorld(opts                    )           {
  const { seed, width, height } = opts;
  const rng = createRng(seed);
  const tiles = new Uint8Array(width * height);
  const regions = new Uint8Array(width * height);
  const regionTable           = opts.regions.map((r, id) => ({ id, ...r }));
  const band = width / regionTable.length;
  const midY = Math.floor(height / 2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      regions[i] = Math.min(regionTable.length - 1, Math.floor(x / band));
      const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      const wet = valueNoise(x, y, 9, seed);
      const wood = valueNoise(x, y, 5, seed + 1);
      const grassy = valueNoise(x, y, 4, seed + 2);
      let t = TILE.grass ;
      if (edge) t = TILE.tree ;
      else if (wet > 0.72) t = TILE.water ;
      else if (wet > 0.66) t = TILE.sand ;
      else if (wood > 0.68) t = hash(x, y, seed + 3) > 0.8 ? TILE.rock  : TILE.tree ;
      else if (grassy > 0.6) t = TILE.tallgrass ;
      tiles[i] = t;
    }
  }

  // One road along the middle and one lane down each region, so every region can be reached.
  const lay = (x        , y        ) => {
    if (x > 0 && y > 0 && x < width - 1 && y < height - 1) tiles[y * width + x] = TILE.path ;
  };
  for (let x = 1; x < width - 1; x++) {
    lay(x, midY);
    lay(x, midY + 1);
  }
  regionTable.forEach((_, r) => {
    const laneX = Math.floor(band * (r + 0.5));
    for (let y = 2; y < height - 2; y++) lay(laneX, y);
    const beaconY = r % 2 === 0 ? 3 + Math.floor(rng() * 3) : height - 4 - Math.floor(rng() * 3);
    tiles[beaconY * width + laneX] = TILE.beacon ;
  });

  return { width, height, tiles, regions, regionTable, spawn: { x: Math.floor(band * 0.5) + 0.5, y: midY + 0.5 } };
}

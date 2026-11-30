// What the seeded generators share: the region bands, a reachability check, a route-carving pass that
// joins whatever the terrain left apart, and the final check every generator runs on its own result.

                                          
import { TILE, TILES } from '../tiles.js';

/** The width of one region's band when regions are cut as vertical bands across a map. */
export const bandWidth = (width        , regions        )         => width / regions;

/** The region of column `x` when the map is cut into `regions` vertical bands of equal width. */
export const bandOf = (x        , width        , regions        )         => Math.min(regions - 1, Math.floor(x / bandWidth(width, regions)));

/** True when the player can stand on the kind. */
export const walkable = (tile        )          => !TILES[tile] .solid;

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]]         ;

/** The cells the player can walk to from `start` (a cell index) by steps to the four sides over walkable tiles. */
export function reachableFrom(tiles            , width        , height        , start        )             {
  const seen = new Uint8Array(tiles.length);
  if (!walkable(tiles[start] )) return seen;
  const stack = [start];
  seen[start] = 1;
  while (stack.length > 0) {
    const i = stack.pop() ;
    const x = i % width;
    const y = (i - x) / width;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const n = ny * width + nx;
      if (!seen[n] && walkable(tiles[n] )) {
        seen[n] = 1;
        stack.push(n);
      }
    }
  }
  return seen;
}

/** A binary min-heap of [cost, cell] pairs, ordered by cost and then by cell, so equal costs always come out in the same order. */
class Heap {
                   cost           = [];
                   cell           = [];
  get size()         {
    return this.cost.length;
  }
          less(a        , b        )          {
    return this.cost[a]  < this.cost[b]  || (this.cost[a] === this.cost[b] && this.cell[a]  < this.cell[b] );
  }
          swap(a        , b        )       {
    [this.cost[a], this.cost[b]] = [this.cost[b] , this.cost[a] ];
    [this.cell[a], this.cell[b]] = [this.cell[b] , this.cell[a] ];
  }
  push(cost        , cell        )       {
    this.cost.push(cost);
    this.cell.push(cell);
    let i = this.cost.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }
  pop()                   {
    const top                   = [this.cost[0] , this.cell[0] ];
    const lastCost = this.cost.pop() ;
    const lastCell = this.cell.pop() ;
    if (this.cost.length > 0) {
      this.cost[0] = lastCost;
      this.cell[0] = lastCell;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.cost.length && this.less(l, m)) m = l;
        if (r < this.cost.length && this.less(r, m)) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
}

/** What crossing a solid tile costs the carving pass, against 1 for a walkable one: it prefers to go round, and cuts only where cutting is much shorter. */
const CUT_COST = 4;

/**
 * Makes every cell in `targets` reachable from `from`. For each one that is not, the cheapest route to the ground that is
 * reachable (walkable tiles cost 1, solid ones `CUT_COST`; the map's border is never cut) has its solid tiles turned into
 * `carve`, which must be walkable. Targets are taken in the order given, and every tie is broken by cell index, so the result
 * depends only on the tiles. Throws when no route exists (a map with no inside).
 */
export function connect(tiles            , width        , height        , from        , targets                   , carve        )       {
  if (!walkable(carve)) throw new RangeError('The tile a route is carved with must be one the player can walk on.');
  const inner = (x        , y        )          => x > 0 && y > 0 && x < width - 1 && y < height - 1;
  for (const target of targets) {
    const reached = reachableFrom(tiles, width, height, from);
    if (reached[target]) continue;
    const best = new Float64Array(tiles.length).fill(Infinity);
    const came = new Int32Array(tiles.length).fill(-1);
    const heap = new Heap();
    best[target] = 0;
    heap.push(0, target);
    let meet = -1;
    while (heap.size > 0) {
      const [cost, i] = heap.pop();
      if (cost > best[i] ) continue;
      if (reached[i]) {
        meet = i;
        break;
      }
      const x = i % width;
      const y = (i - x) / width;
      for (const [dx, dy] of STEPS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inner(nx, ny)) continue;
        const n = ny * width + nx;
        const next = cost + (walkable(tiles[n] ) ? 1 : CUT_COST);
        if (next < best[n] ) {
          best[n] = next;
          came[n] = i;
          heap.push(next, n);
        }
      }
    }
    if (meet < 0) throw new RangeError(`The map has no ground to join the cell ${target} to.`);
    for (let i = meet; i !== -1; i = came[i] ) if (!walkable(tiles[i] )) tiles[i] = carve;
  }
}

/**
 * The check every generator runs on its own result, so a broken one fails here with a sentence and never hands a world on: the
 * spawn stands on open ground, each region holds exactly one beacon, and every beacon is reachable from the spawn. Returns the map.
 */
export function checked(name        , map          )           {
  const { width, height, tiles, regions, regionTable, spawn } = map;
  const start = Math.floor(spawn.y) * width + Math.floor(spawn.x);
  if (!walkable(tiles[start] ) || tiles[start] === TILE.beacon) throw new Error(`The ${name} generator put its spawn on a tile the player cannot stand on, or on a beacon.`);
  const reached = reachableFrom(tiles, width, height, start);
  const found = new Array        (regionTable.length).fill(0);
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== TILE.beacon) continue;
    found[regions[i] ] ++;
    if (!reached[i]) throw new Error(`The ${name} generator left a beacon at cell ${i} that the spawn cannot reach.`);
  }
  found.forEach((n, r) => {
    if (n !== 1) throw new Error(`The ${name} generator put ${n} beacons in region ${r}; each region has exactly one.`);
  });
  return map;
}

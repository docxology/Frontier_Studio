// A small painter for the starter's maps: a canvas of the five layers (and the optional heights),
// helpers that write rectangles, lines and blobs, and the checks that keep a built map honest
// (what can be walked to, where a maze leads). Nothing here is random: every scatter comes from the
// stateless `hash` of src/core/rng.ts, and the maze from a seeded generator, so a map is the same every run.

import { encodeMap, decodeMap } from '../../../src/content/map.ts';
import { tileKinds, worldFromMap } from '../../../src/world/authored.ts';
import { solidAt } from '../../../src/world/map.ts';
import { canStepTo } from '../../../src/world/heights.ts';
import { createRng, hash } from '../../../src/core/rng.ts';

/** The starter tileset's kinds by name: the value a ground or objects cell holds. */
export const KIND = { grass: 0, path: 1, tall: 2, water: 3, tree: 4, rock: 5, sand: 6, beacon: 7, door: 8, floor: 9 };
export const NONE = 255;

const FACE = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };

/** The facing word that looks from (ax, ay) at the adjacent tile (bx, by). */
export function facingToward(ax, ay, bx, by) {
  for (const [name, [dx, dy]] of Object.entries(FACE)) if (ax + dx === bx && ay + dy === by) return name;
  throw new Error(`(${bx}, ${by}) is not next to (${ax}, ${ay})`);
}

export class Canvas {
  /** `regions` is the map file's list (name, hue, and optionally order, mist, sky). */
  constructor(name, width, height, regions) {
    this.name = name;
    this.width = width;
    this.height = height;
    this.regions = regions;
    const n = width * height;
    this.ground = new Uint8Array(n);
    this.objects = new Uint8Array(n).fill(NONE);
    this.collision = new Uint8Array(n);
    this.regionIds = new Uint8Array(n);
    this.encounters = new Uint8Array(n);
    this.wallHeights = null;
    this.groundLevels = null;
    this.entities = [];
    this.warps = [];
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  at(x, y) {
    if (!this.inside(x, y)) throw new Error(`${this.name}: (${x}, ${y}) is outside the map`);
    return y * this.width + x;
  }

  setGround(x, y, kind) {
    this.ground[this.at(x, y)] = kind;
  }

  setObject(x, y, kind) {
    this.objects[this.at(x, y)] = kind;
  }

  clearObject(x, y) {
    this.objects[this.at(x, y)] = NONE;
  }

  /** The cells of the rectangle with corners (x0, y0) and (x1, y1), both included. */
  cells(x0, y0, x1, y1) {
    const out = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
    return out;
  }

  fillGround(kind) {
    this.ground.fill(kind);
  }

  rectGround(x0, y0, x1, y1, kind) {
    for (const [x, y] of this.cells(x0, y0, x1, y1)) this.setGround(x, y, kind);
  }

  rectObject(x0, y0, x1, y1, kind) {
    for (const [x, y] of this.cells(x0, y0, x1, y1)) this.setObject(x, y, kind);
  }

  rectRegion(x0, y0, x1, y1, id) {
    for (const [x, y] of this.cells(x0, y0, x1, y1)) this.regionIds[this.at(x, y)] = id;
  }

  rectZone(x0, y0, x1, y1, zone, ground = KIND.tall) {
    for (const [x, y] of this.cells(x0, y0, x1, y1)) {
      this.setGround(x, y, ground);
      this.encounters[this.at(x, y)] = zone;
    }
  }

  /** A ring of trees round the map's edge, the way the hand-made maps end. */
  border(kind = KIND.tree) {
    this.rectObject(0, 0, this.width - 1, 0, kind);
    this.rectObject(0, this.height - 1, this.width - 1, this.height - 1, kind);
    this.rectObject(0, 0, 0, this.height - 1, kind);
    this.rectObject(this.width - 1, 0, this.width - 1, this.height - 1, kind);
  }

  /** A one-tile road along the points, corner to corner. Ground only; it clears any object it crosses. */
  road(points, kind = KIND.path) {
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      if (ax !== bx && ay !== by) throw new Error(`${this.name}: a road runs along one axis at a time`);
      for (const [x, y] of this.cells(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by))) {
        this.setGround(x, y, kind);
        this.clearObject(x, y);
        this.encounters[this.at(x, y)] = 0;
      }
    }
  }

  /** A pool of water in an ellipse, ringed with sand. */
  pool(cx, cy, rx, ry) {
    for (const [x, y] of this.cells(Math.floor(cx - rx - 2), Math.floor(cy - ry - 2), Math.ceil(cx + rx + 2), Math.ceil(cy + ry + 2))) {
      if (!this.inside(x, y)) continue;
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1) this.setGround(x, y, KIND.water);
      else if (d <= 1.9 && this.ground[this.at(x, y)] === KIND.grass) this.setGround(x, y, KIND.sand);
    }
  }

  /** A low wall of rock: blocked, half a tile tall, so the ground view looks over it. */
  lowWall(x, y, quarters = 2) {
    this.setObject(x, y, KIND.rock);
    this.setWallHeight(x, y, quarters);
  }

  setWallHeight(x, y, quarters) {
    this.wallHeights ??= new Uint8Array(this.width * this.height);
    this.wallHeights[this.at(x, y)] = quarters;
  }

  setLevel(x, y, level) {
    this.groundLevels ??= new Uint8Array(this.width * this.height);
    this.groundLevels[this.at(x, y)] = level;
  }

  entity(def) {
    if (this.entities.some(e => e.id === def.id)) throw new Error(`${this.name}: two entities are called '${def.id}'`);
    this.entities.push(def);
    return def;
  }

  warp(x, y, to) {
    this.warps.push({ x, y, to });
  }

  /** Whether any entity stands on a tile. */
  entityAt(x, y) {
    return this.entities.some(e => e.x === x && e.y === y);
  }

  file() {
    return encodeMap({
      name: this.name,
      width: this.width,
      height: this.height,
      tileset: 'frontier',
      regions: this.regions,
      ground: this.ground,
      objects: this.objects,
      collision: this.collision,
      regionIds: this.regionIds,
      encounters: this.encounters,
      ...(this.entities.length > 0 ? { entities: this.entities } : {}),
      ...(this.warps.length > 0 ? { warps: this.warps } : {}),
      ...(this.wallHeights ? { wallHeights: this.wallHeights } : {}),
      ...(this.groundLevels ? { groundLevels: this.groundLevels } : {}),
    });
  }
}

/** A runnable world for a map file, with the project's tile kinds, for the checks below. */
export function worldOf(file, kindDefs) {
  const map = decodeMap(file, { kinds: kindDefs.length });
  return worldFromMap(map, tileKinds(kindDefs), { x: 0, y: 0 });
}

/**
 * The tiles a walker can reach from (sx, sy): four-way steps over tiles that are not solid, without
 * stepping up a ledge, and without stepping onto a blocking entity. Warps are not followed.
 */
export function reachableTiles(world, sx, sy, blocking = []) {
  const blocked = new Set(blocking.map(e => `${e.x},${e.y}`));
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of Object.values(FACE)) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height || seen.has(key) || solidAt(world, nx, ny) || blocked.has(key) || !canStepTo(world, x, y, nx, ny)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

/** A character picture of a canvas, for looking at while building: ground, objects, entities and warps. */
export function ascii(canvas) {
  const groundChar = ['.', '=', ',', '~', 'T', '#', ':', 'B', 'D', '_'];
  const rows = [];
  for (let y = 0; y < canvas.height; y++) {
    let row = '';
    for (let x = 0; x < canvas.width; x++) {
      const i = y * canvas.width + x;
      const entity = canvas.entities.find(e => e.x === x && e.y === y);
      const warp = canvas.warps.find(w => w.x === x && w.y === y);
      if (entity) row += entity.kind === 'item' ? 'i' : entity.kind === 'sign' ? 's' : entity.challenger ? 'C' : 'P';
      else if (warp) row += '>';
      else row += canvas.objects[i] !== NONE ? groundChar[canvas.objects[i]] : groundChar[canvas.ground[i]];
    }
    rows.push(row);
  }
  return rows.join('\n');
}

// ---- Mazes -------------------------------------------------------------------------

/**
 * A perfect maze of `cols` by `rows` cells, carved depth first from a seeded generator. Returns the passages as a
 * set of "a:b" strings between neighbouring cell indices (index = row * cols + col, a < b).
 */
export function carveMaze(cols, rows, seed) {
  const rng = createRng(seed);
  const open = new Set();
  const seen = new Set([0]);
  const stack = [0];
  const key = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  while (stack.length > 0) {
    const here = stack[stack.length - 1];
    const cx = here % cols;
    const cy = Math.floor(here / cols);
    const next = [];
    if (cx > 0) next.push(here - 1);
    if (cx < cols - 1) next.push(here + 1);
    if (cy > 0) next.push(here - cols);
    if (cy < rows - 1) next.push(here + cols);
    const fresh = next.filter(n => !seen.has(n));
    if (fresh.length === 0) {
      stack.pop();
      continue;
    }
    const there = fresh[Math.floor(rng() * fresh.length)];
    open.add(key(here, there));
    seen.add(there);
    stack.push(there);
  }
  return { cols, rows, open, linked: (a, b) => open.has(key(a, b)) };
}

/** The cells a maze links to a cell. */
export function mazeNeighbours(maze, cell) {
  const { cols, rows } = maze;
  const cx = cell % cols;
  const cy = Math.floor(cell / cols);
  const out = [];
  if (cx > 0) out.push(cell - 1);
  if (cx < cols - 1) out.push(cell + 1);
  if (cy > 0) out.push(cell - cols);
  if (cy < rows - 1) out.push(cell + cols);
  return out.filter(n => maze.linked(cell, n));
}

/** The cells on the one route between two cells of a perfect maze, from `from` to `to`. */
export function mazeRoute(maze, from, to) {
  const before = new Map([[from, -1]]);
  const queue = [from];
  while (queue.length > 0) {
    const cell = queue.shift();
    for (const n of mazeNeighbours(maze, cell)) {
      if (before.has(n)) continue;
      before.set(n, cell);
      queue.push(n);
    }
  }
  const route = [];
  for (let c = to; c !== -1; c = before.get(c)) route.unshift(c);
  return route;
}

export { hash };

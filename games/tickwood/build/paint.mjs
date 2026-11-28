// A small painter for Tickwood's maps: a canvas of the five layers and the two height layers, rectangle and line
// helpers, and the checks that keep a built map honest (what can be walked to, what can be seen from where). Nothing
// here is random: every scatter comes from the stateless `hash` of src/core/rng.ts, so a map is the same every run.

import { decodeMap, encodeMap } from '../../../src/content/map.ts';
import { hash } from '../../../src/core/rng.ts';
import { tileKinds, worldFromMap } from '../../../src/world/authored.ts';
import { canStepTo } from '../../../src/world/heights.ts';
import { solidAt } from '../../../src/world/map.ts';
import { KIND } from './tileset.mjs';

export const NONE = 255;
export { hash };

const DIRS = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };

/** The facing that looks from (ax, ay) at the neighbouring tile (bx, by). */
export function facingToward(ax, ay, bx, by) {
  for (const [name, [dx, dy]] of Object.entries(DIRS)) if (ax + dx === bx && ay + dy === by) return name;
  throw new Error(`(${bx}, ${by}) is not next to (${ax}, ${ay})`);
}

export class Canvas {
  /** `regions` is the map file's list (name, hue, and optionally order, mist, sky). */
  constructor(name, width, height, regions) {
    Object.assign(this, { name, width, height, regions });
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

  at(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) throw new Error(`${this.name}: (${x}, ${y}) is outside the map`);
    return y * this.width + x;
  }

  cells(x0, y0, x1, y1) {
    const out = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
    return out;
  }

  ground_(x, y, kind) { this.ground[this.at(x, y)] = kind; }
  object(x, y, kind) { this.objects[this.at(x, y)] = kind; }
  clear(x, y) { this.objects[this.at(x, y)] = NONE; }
  fill(kind) { this.ground.fill(kind); }
  rect(x0, y0, x1, y1, kind) { for (const [x, y] of this.cells(x0, y0, x1, y1)) this.ground_(x, y, kind); }
  rectObjects(x0, y0, x1, y1, kind) { for (const [x, y] of this.cells(x0, y0, x1, y1)) this.object(x, y, kind); }
  region(x0, y0, x1, y1, id) { for (const [x, y] of this.cells(x0, y0, x1, y1)) this.regionIds[this.at(x, y)] = id; }

  /** A patch of the encounter ground: kind `fern` and an encounter zone. */
  zone(x0, y0, x1, y1, zone) {
    for (const [x, y] of this.cells(x0, y0, x1, y1)) {
      this.ground_(x, y, KIND.fern);
      this.encounters[this.at(x, y)] = zone;
    }
  }

  /** A ring of one object kind round the edge. */
  border(kind) {
    this.rectObjects(0, 0, this.width - 1, 0, kind);
    this.rectObjects(0, this.height - 1, this.width - 1, this.height - 1, kind);
    this.rectObjects(0, 0, 0, this.height - 1, kind);
    this.rectObjects(this.width - 1, 0, this.width - 1, this.height - 1, kind);
  }

  /** A one-tile road along the points, corner to corner; it clears objects and encounter zones it crosses. */
  road(points, kind = KIND.plate) {
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      if (ax !== bx && ay !== by) throw new Error(`${this.name}: a road runs along one axis at a time`);
      for (const [x, y] of this.cells(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by))) {
        this.ground_(x, y, kind);
        this.clear(x, y);
        this.encounters[this.at(x, y)] = 0;
      }
    }
  }

  /** An ellipse of the liquid kind, ringed with grit. */
  pool(cx, cy, rx, ry) {
    for (const [x, y] of this.cells(Math.floor(cx - rx - 2), Math.floor(cy - ry - 2), Math.ceil(cx + rx + 2), Math.ceil(cy + ry + 2))) {
      if (x < 1 || y < 1 || x >= this.width - 1 || y >= this.height - 1) continue;
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1) this.ground_(x, y, KIND.oil);
      else if (d <= 1.8 && this.ground[this.at(x, y)] === KIND.moss) this.ground_(x, y, KIND.grit);
    }
  }

  /** A wall of `quarters` quarter tiles on a cell of the given kind. */
  wall(x, y, kind, quarters) {
    this.object(x, y, kind);
    this.wallHeights ??= new Uint8Array(this.width * this.height);
    this.wallHeights[this.at(x, y)] = quarters;
  }

  level(x, y, level) {
    this.groundLevels ??= new Uint8Array(this.width * this.height);
    this.groundLevels[this.at(x, y)] = level;
  }

  entity(def) {
    if (this.entities.some(e => e.id === def.id)) throw new Error(`${this.name}: two entities are called '${def.id}'`);
    this.entities.push(def);
    return def;
  }

  warp(x, y, to) { this.warps.push({ x, y, to }); }

  entityAt(x, y) { return this.entities.some(e => e.x === x && e.y === y); }

  file() {
    return encodeMap({
      name: this.name, width: this.width, height: this.height, tileset: 'tickwood', regions: this.regions,
      ground: this.ground, objects: this.objects, collision: this.collision, regionIds: this.regionIds, encounters: this.encounters,
      ...(this.entities.length > 0 ? { entities: this.entities } : {}),
      ...(this.warps.length > 0 ? { warps: this.warps } : {}),
      ...(this.wallHeights ? { wallHeights: this.wallHeights } : {}),
      ...(this.groundLevels ? { groundLevels: this.groundLevels } : {}),
    });
  }
}

/** A runnable world for a map file, with the project's kinds, for the checks. */
export function worldOf(file, kindDefs) {
  return worldFromMap(decodeMap(file, { kinds: kindDefs.length }), tileKinds(kindDefs), { x: 0, y: 0 });
}

/**
 * The tiles a walker can reach from (sx, sy): four-way steps over open tiles, never up a ledge, never onto a blocking
 * entity. A warp whose target is on the same map is followed (a ladder up a ledge); a warp to another map is not.
 */
export function reachable(world, mapName, warps, sx, sy, blocking = []) {
  const blocked = new Set(blocking.map(e => `${e.x},${e.y}`));
  const same = new Map(warps.filter(w => w.to.map === mapName).map(w => [`${w.x},${w.y}`, [w.to.x, w.to.y]]));
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    const next = Object.values(DIRS).map(([dx, dy]) => [x + dx, y + dy, true]);
    const jump = same.get(`${x},${y}`);
    if (jump) next.push([jump[0], jump[1], false]);
    for (const [nx, ny, step] of next) {
      const key = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height || seen.has(key)) continue;
      if (step && (solidAt(world, nx, ny) || blocked.has(key) || !canStepTo(world, x, y, nx, ny))) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

/** A character picture of a canvas, for looking at while building. */
export function ascii(canvas) {
  const chars = [];
  for (const [key, i] of Object.entries(KIND)) chars[i] = { moss: '.', plate: '=', fern: ',', oil: '~', geartree: 'T', girder: '#', grit: ':', beacon: 'B', hatch: 'H', deck: '_', bramble: '%', rail: '|', cairn: 'o' }[key] ?? key[key.length - 1];
  const rows = [];
  for (let y = 0; y < canvas.height; y++) {
    let row = '';
    for (let x = 0; x < canvas.width; x++) {
      const i = y * canvas.width + x;
      const entity = canvas.entities.find(e => e.x === x && e.y === y);
      const warp = canvas.warps.find(w => w.x === x && w.y === y);
      if (entity) row += entity.kind === 'item' ? 'i' : entity.kind === 'sign' ? 's' : entity.challenger ? 'C' : entity.kind === 'person' ? 'P' : 'e';
      else if (warp && canvas.objects[i] === NONE) row += '>';
      else row += chars[canvas.objects[i] !== NONE ? canvas.objects[i] : canvas.ground[i]];
    }
    rows.push(row);
  }
  return rows.join('\n');
}

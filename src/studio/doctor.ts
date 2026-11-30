// The story doctor (F-17): whether a game can be finished, found without playing it.
//
// It reads the project and its maps and plays them out on paper. What the player could ever reach is grown to a
// fixed point: the tiles walkable from the start (one-way drops and blocking things included), the warps and
// `warp` steps that carry the player to other maps, the scripts that can run, the flags, counters and items they
// can change, the tasks that can be done and the beacons that can be lit. Each round only adds; nothing is taken
// back. So the doctor over-reads the player: a thing it calls unreachable cannot be reached by any play, while a
// thing it calls reachable may still need a fight or a puzzle it does not judge. A clean report says no blocker was
// found; it does not say the game is easy, and the recordings of a game remain the proof that it was won.
//
// What it reads: a condition holds when some value in the range a name can take satisfies it (a flag in {0, 1}, a
// counter in an interval, an item from none up to any number once something gives it). A blocking entity keeps its
// tile shut unless a reachable `hide` or `move` step moves it. An entity can be spoken to from a tile beside it
// (or its own, when it does not block). A challenger sets its flag when it can be walked up to. Steps are taken
// whole: `end` and the order of cases are ignored, which only ever makes more reachable.
//
// Headless: used by the `doctor` command (tools/frontier.mjs), the validation panel (problems.ts) and the Story
// workshop's graph.

import { decodeMap, validateMap, type DecodedMap } from '../content/map.ts';
import { type Project, isGenerated } from '../content/project.ts';
import { type Condition, type Step, parseBeacon } from '../content/script.ts';
import { tileKinds, worldFromMap } from '../world/authored.ts';
import { type EntityDef, blocksByDefault } from '../world/entities.ts';
import { canStepTo } from '../world/heights.ts';
import { type WorldMap, inBounds, kindAt, solidAt } from '../world/map.ts';

/** One thing the player gets done, in an order that could be played: each follows only from what came before. */
export interface Milestone {
  /** The pass of the doctor in which it first became possible; later passes need what earlier ones gave. */
  readonly round: number;
  readonly kind: 'map' | 'beacon' | 'task' | 'event' | 'item';
  /** The map, beacon (`beacon:x,y@map`), task, event or item id. */
  readonly id: string;
  readonly label: string;
}

/** Something that can never happen, with the path of the thing in the project (the panel's focus) and why. */
export interface Finding {
  readonly kind: 'map' | 'beacon' | 'task' | 'event';
  readonly id: string;
  readonly path: string;
  readonly message: string;
}

export interface Diagnosis {
  /** False for a generated world, which has no maps, doors or story to check. */
  readonly checked: boolean;
  readonly order: readonly Milestone[];
  readonly findings: readonly Finding[];
  /**
   * What can never happen, by the names the story uses: `task:<id>`, `event:<id>`, `beacon:<x>,<y>@<map>`, `flag:<id>` (a
   * declared flag or counter that nothing can ever change), `item:<id>` (a declared item that nothing gives),
   * `map:<name>` (a map no walkable route enters) and `entity:<map>/<id>` (a person or thing with a script that cannot be walked up to).
   */
  readonly stuck: ReadonlySet<string>;
  /** How many of each there are in the project, and how many of them are reachable. */
  readonly totals: { readonly beacons: number; readonly beaconsLit: number; readonly tasks: number; readonly tasksDone: number; readonly events: number; readonly eventsRun: number };
}

const INF = 1_000_000;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

interface Range {
  lo: number;
  hi: number;
}

interface Place {
  readonly name: string;
  readonly map: WorldMap;
  readonly decoded: DecodedMap;
  readonly defs: readonly EntityDef[];
}

/** One body of steps that runs in some circumstances: an event, a case of an entity, a task's finishing steps, a defeat. */
interface Source {
  readonly label: string;
  readonly home: string | null;
  readonly steps: readonly Step[];
  readonly applied: Set<Step>;
  fired: boolean;
  /** Whether the circumstances can come about now. */
  can(): boolean;
  /** Why they cannot, in words. */
  why(depth: number, seen: Set<string>): string;
}

const num = (v: boolean | number | undefined): number => (v === undefined ? 1 : typeof v === 'boolean' ? (v ? 1 : 0) : v);

function compare(a: number, op: string | undefined, b: number): boolean {
  switch (op ?? '==') {
    case '!=': return a !== b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
    default: return a === b;
  }
}

const quote = (s: string): string => `'${s}'`;

/** Whether a game can be finished: see the file header. `files` are the map files by name, as the studio holds them. */
export function diagnose(project: Project, files: Readonly<Record<string, unknown>>): Diagnosis {
  const empty = { checked: false, order: [], findings: [], stuck: new Set<string>(), totals: { beacons: 0, beaconsLit: 0, tasks: 0, tasksDone: 0, events: 0, eventsRun: 0 } } as const;
  if (isGenerated(project.world)) return empty;
  const { maps: listed, start } = project.world;

  // ---- The maps, as the game builds them -------------------------------------------------------------------
  const places = new Map<string, Place>();
  for (const name of listed) {
    const file = Object.hasOwn(files, name) ? files[name] : undefined;
    const tileset = isRecord(file) ? project.tilesets.find(t => t.id === file.tileset) : undefined;
    if (!tileset || validateMap(file, { kinds: tileset.kinds.length }).length > 0) continue;
    const decoded = decodeMap(file, { kinds: tileset.kinds.length });
    places.set(name, { name, map: worldFromMap(decoded, tileKinds(tileset.kinds), { x: 0, y: 0 }), decoded, defs: decoded.entities ?? [] });
  }
  if (!places.has(start.map)) return empty;
  const at = (map: WorldMap, x: number, y: number): number => y * map.width + x;
  const blocks = (d: EntityDef): boolean => d.blocks ?? blocksByDefault(d.kind);
  const key = (map: string, id: string): string => `${map}/${id}`;

  // ---- What can change ------------------------------------------------------------------------------------
  const ranges = new Map<string, Range>();
  for (const f of project.flags ?? []) {
    const v = num(f.initial === undefined ? 0 : f.initial);
    ranges.set(f.id, { lo: v, hi: v });
  }
  const items = new Set<string>(); // items something gives
  const taskDone = new Set<string>();
  const passable = new Set<string>(); // blocking entities some reachable step hides or moves, by `map/id`
  const moved = new Map<string, { map: string; x: number; y: number }[]>(); // where a `move` step can take an entity
  const entries = new Map<string, Set<number>>();
  const visited = new Map<string, Set<number>>();
  let epoch = 0;
  const order: Milestone[] = [];
  let round = 0;
  const note = (kind: Milestone['kind'], id: string, label: string): void => void order.push({ round, kind, id, label });

  const enter = (map: string, x: number, y: number): void => {
    const place = places.get(map);
    if (!place || !inBounds(place.map, x, y)) return;
    let set = entries.get(map);
    if (!set) {
      entries.set(map, (set = new Set()));
      note('map', map, `walk into the map ${quote(map)}`);
    }
    const cell = at(place.map, x, y);
    if (!set.has(cell)) {
      set.add(cell);
      epoch++;
    }
  };
  enter(start.map, start.x, start.y);

  const widen = (name: string, value: number): void => {
    let r = ranges.get(name);
    if (!r) ranges.set(name, (r = { lo: 0, hi: 0 }));
    if (value < r.lo || value > r.hi) {
      r.lo = Math.min(r.lo, value);
      r.hi = Math.max(r.hi, value);
      epoch++;
    }
  };

  // ---- Walking --------------------------------------------------------------------------------------------
  /** The tiles walkable from `from`, one step at a time; entities that block shut their tile unless `open` holds for them. */
  const flood = (place: Place, from: ReadonlySet<number>, open: (d: EntityDef) => boolean): Set<number> => {
    const { map } = place;
    const shut = new Set<number>();
    for (const d of place.defs) if (blocks(d) && !open(d)) shut.add(at(map, d.x, d.y));
    const seen = new Set<number>(from);
    const queue = [...from];
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]!;
      const x = cell % map.width;
      const y = Math.floor(cell / map.width);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inBounds(map, nx, ny)) continue;
        const next = at(map, nx, ny);
        if (seen.has(next) || solidAt(map, nx, ny) || shut.has(next) || !canStepTo(map, x, y, nx, ny)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
    return seen;
  };
  const isOpen = (place: Place) => (d: EntityDef): boolean => passable.has(key(place.name, d.id));

  /** Whether an entity can be spoken to: its own tile (or where a step can move it) or a tile beside it can be walked onto. */
  const talkable = (place: Place, d: EntityDef): boolean => {
    const seen = visited.get(place.name);
    if (!seen) return false;
    const spots = [{ map: place.name, x: d.x, y: d.y }, ...(moved.get(key(place.name, d.id)) ?? [])];
    return spots.some(s => {
      const where = places.get(s.map);
      const there = visited.get(s.map);
      if (!where || !there) return false;
      return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inBounds(where.map, s.x + dx!, s.y + dy!) && there.has(at(where.map, s.x + dx!, s.y + dy!)));
    });
  };
  const tileSeen = (map: string, x: number, y: number): boolean => {
    const place = places.get(map);
    return place !== undefined && inBounds(place.map, x, y) && (visited.get(map)?.has(at(place.map, x, y)) ?? false);
  };
  const beaconLit = (map: string, x: number, y: number): boolean => tileSeen(map, x, y) && kindAt(places.get(map)!.map, x, y).key === 'beacon';

  // ---- Reading conditions -----------------------------------------------------------------------------------
  const rangeOf = (name: string, home: string | null): Range => {
    const b = parseBeacon(name);
    if (b) {
      const maps = b.map !== null ? [b.map] : home !== null ? [home] : [...places.keys()];
      return { lo: 0, hi: maps.some(m => beaconLit(m, b.x, b.y)) ? 1 : 0 };
    }
    if (name.startsWith('task:')) return { lo: 0, hi: taskDone.has(name.slice(5)) ? 1 : 0 };
    if (name.startsWith('item:')) return { lo: 0, hi: items.has(name.slice(5)) ? INF : 0 };
    return ranges.get(name) ?? { lo: 0, hi: 0 };
  };
  /** Some value in the range of `leaf`'s name makes it true (`want`) or false (`!want`). */
  const leafCan = (leaf: Extract<Condition, { readonly flag: string }>, home: string | null, want: boolean): boolean => {
    const { lo, hi } = rangeOf(leaf.flag, home);
    const v = num(leaf.value);
    return [lo, hi, v - 1, v, v + 1].some(x => x >= lo && x <= hi && compare(x, leaf.op, v) === want);
  };
  const can = (c: Condition | undefined, home: string | null, want = true): boolean => {
    if (c === undefined) return want;
    if ('all' in c) return want ? c.all.every(x => can(x, home, true)) : c.all.some(x => can(x, home, false));
    if ('any' in c) return want ? c.any.some(x => can(x, home, true)) : c.any.every(x => can(x, home, false));
    if ('not' in c) return can(c.not, home, !want);
    return leafCan(c, home, want);
  };

  // ---- The scripts ------------------------------------------------------------------------------------------
  const sources: Source[] = [];
  const entityKeys = (home: string | null, id: string): string[] => (home !== null ? [key(home, id)] : [...places.values()].filter(p => p.defs.some(d => d.id === id)).map(p => key(p.name, id)));

  const taskById = new Map((project.tasks ?? []).map(t => [t.id, t]));
  const givers = (name: string): Source[] => sources.filter(s => s.steps.some(st => ((st.do === 'set' || st.do === 'add') && st.flag === name) || (st.do === 'give' && `item:${st.item}` === name)));

  const sourceWhy = (s: Source, depth: number, seen: Set<string>): string => {
    const k = `source:${s.label}`;
    if (depth > 3 || seen.has(k)) return 'and so on round to the same place';
    return s.why(depth + 1, new Set([...seen, k]));
  };
  const leafWhy = (leaf: Extract<Condition, { readonly flag: string }>, home: string | null, depth: number, seen: Set<string>): string => {
    const name = leaf.flag;
    const b = parseBeacon(name);
    if (b) {
      const map = b.map ?? home;
      return `no walkable route leads to the beacon at (${b.x}, ${b.y})${map === null ? '' : ` of ${quote(map)}`}`;
    }
    if (name.startsWith('task:')) {
      const t = taskById.get(name.slice(5));
      const inner = t === undefined ? '' : `: ${conditionWhy(t.when, t.map ?? null, depth + 1, seen)}`;
      return `the task ${quote(name.slice(5))} is never done${depth > 3 ? '' : inner}`;
    }
    const all = givers(name);
    const first = all.find(s => !s.fired);
    const item = name.startsWith('item:');
    const thing = item ? `the item ${quote(name.slice(5))}` : quote(name);
    if (all.length === 0) return item ? `nothing gives ${thing}` : `nothing sets ${thing}${leaf.op === undefined || leaf.op === '==' ? '' : ` to ${leaf.op} ${String(leaf.value)}`}`;
    if (first === undefined) return `${thing} cannot take the value the condition needs`;
    return `${thing} ${item ? 'is given' : 'is set'} only by ${first.label}, which can never run${depth > 2 ? '' : `: ${sourceWhy(first, depth, seen)}`}`;
  };
  const conditionWhy = (c: Condition | undefined, home: string | null, depth: number, seen: Set<string>): string => {
    if (c === undefined) return 'no condition';
    if ('all' in c) return c.all.filter(x => !can(x, home)).map(x => conditionWhy(x, home, depth, seen)).join('; and ');
    if ('any' in c) return `none of these can hold: ${c.any.map(x => conditionWhy(x, home, depth, seen)).join('; or ')}`;
    if ('not' in c) return `the condition ${quote(JSON.stringify(c.not))} is always true`;
    return leafWhy(c, home, depth, seen);
  };

  /** Why a tile of a map that something needs to stand on has no route to it. */
  const tileWhy = (mapName: string, cell: number, depth: number, seen: Set<string>): string => {
    const place = places.get(mapName)!;
    const from = entries.get(mapName);
    if (!from) return `the map ${quote(mapName)} has no way in`;
    const there = visited.get(mapName)!;
    const everything = flood(place, from, () => true);
    if (!everything.has(cell)) return 'walls, water or a drop too long to step down close it off';
    const shut = place.defs.filter(d => blocks(d) && !passable.has(key(mapName, d.id)) && !there.has(at(place.map, d.x, d.y)));
    const beside = shut.filter(d => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => there.has(at(place.map, d.x + dx!, d.y + dy!))));
    // The doors: a blocking thing whose opening alone lets the tile be walked to.
    const doors = beside.filter(d => flood(place, from, o => passable.has(key(mapName, o.id)) || o === d).has(cell));
    const stuck = (doors.length > 0 ? doors : beside.length > 0 ? beside : shut).slice(0, 2);
    return `it is shut in behind ${stuck.map(d => `${quote(d.id)} (${closedWhy(mapName, d, depth, seen)})`).join(' and ') || 'something that never moves'}`;
  };
  const closedWhy = (mapName: string, d: EntityDef, depth: number, seen: Set<string>): string => {
    const k = key(mapName, d.id);
    if (depth > 3 || seen.has(`closed:${k}`)) return 'which stays shut';
    const next = new Set([...seen, `closed:${k}`]);
    const openers = sources.filter(s => s.steps.some(st => (st.do === 'hide' || st.do === 'move') && st.entity === d.id && entityKeys(s.home, d.id).includes(k)));
    if (openers.length === 0) return 'nothing hides or moves it';
    const o = openers[0]!;
    const step = o.steps.find(st => (st.do === 'hide' || st.do === 'move') && st.entity === d.id)!;
    const reasons = o.fired ? conditionWhy(step.when, o.home, depth + 1, next) : o.why(depth + 1, next);
    return `it opens only through ${o.label}, which can never run: ${reasons}`;
  };

  const talkWhy = (mapName: string, d: EntityDef, depth: number, seen: Set<string>): string => {
    const place = places.get(mapName)!;
    if (!entries.has(mapName)) return `the map ${quote(mapName)} has no way in`;
    return `${quote(d.id)} cannot be walked up to: ${tileWhy(mapName, at(place.map, d.x, d.y), depth, seen)}`;
  };

  // Events of the project.
  for (const e of project.events ?? []) {
    const home = e.map ?? start.map;
    const triggerWhy = (depth: number, seen: Set<string>): string => {
      const t = e.trigger;
      if (t.kind === 'interact') {
        const d = places.get(home)?.defs.find(x => x.id === t.entity);
        return d === undefined ? `the entity ${quote(t.entity)} is not on ${quote(home)}` : talkWhy(home, d, depth, seen);
      }
      if (t.kind === 'enter') return `the tile (${t.x}, ${t.y}) of ${quote(home)} has no route: ${places.has(home) ? tileWhy(home, at(places.get(home)!.map, t.x, t.y), depth, seen) : 'no such map'}`;
      if (t.kind === 'flag') return leafWhy({ flag: t.flag, value: t.is }, home, depth, seen);
      return '';
    };
    const triggers = (): boolean => {
      const t = e.trigger;
      if (t.kind === 'start') return true;
      if (t.kind === 'enter') return tileSeen(home, t.x, t.y);
      if (t.kind === 'interact') {
        const d = places.get(home)?.defs.find(x => x.id === t.entity);
        return d !== undefined && talkable(places.get(home)!, d);
      }
      return leafCan({ flag: t.flag, value: t.is }, home, true);
    };
    sources.push({
      label: `the event ${quote(e.id)}`,
      home,
      steps: e.steps,
      applied: new Set(),
      fired: false,
      can: () => triggers() && can(e.when, home),
      why: (depth, seen) => [triggerWhy(depth, seen), can(e.when, home) ? '' : conditionWhy(e.when, home, depth, seen)].filter(s => s !== '').join('; and '),
    });
  }
  // Entities: the cases of their scripts, and a challenger's defeat.
  for (const place of places.values()) {
    for (const d of place.defs) {
      const raw = (d as { script?: unknown }).script;
      const cases = Array.isArray(raw) ? raw.filter(isRecord) : [];
      cases.forEach((c, i) => {
        const when = c.when as Condition | undefined;
        sources.push({
          label: `${quote(d.id)} on ${quote(place.name)}${cases.length > 1 ? ` (case ${i + 1})` : ''}`,
          home: place.name,
          steps: (Array.isArray(c.steps) ? c.steps : []) as Step[],
          applied: new Set(),
          fired: false,
          can: () => talkable(place, d) && can(when, place.name),
          why: (depth, seen) => [talkable(place, d) ? '' : talkWhy(place.name, d, depth, seen), can(when, place.name) ? '' : conditionWhy(when, place.name, depth, seen)].filter(s => s !== '').join('; and '),
        });
      });
      if (d.challenger) {
        sources.push({
          label: `the defeat of ${quote(d.id)} on ${quote(place.name)}`,
          home: place.name,
          steps: [{ do: 'set', flag: d.challenger.flag }],
          applied: new Set(),
          fired: false,
          can: () => talkable(place, d),
          why: (depth, seen) => talkWhy(place.name, d, depth, seen),
        });
      }
    }
  }
  // A task's finishing steps run once it is done.
  for (const t of project.tasks ?? []) {
    sources.push({ label: `the task ${quote(t.id)}`, home: t.map ?? null, steps: t.done ?? [], applied: new Set(), fired: false, can: () => taskDone.has(t.id), why: (depth, seen) => conditionWhy(t.when, t.map ?? null, depth, seen) });
  }

  // ---- Applying a step ------------------------------------------------------------------------------------
  const apply = (step: Step, home: string | null): void => {
    switch (step.do) {
      case 'set': return widen(step.flag, num(step.value));
      case 'add':
        if (step.amount !== 0) widen(step.flag, step.amount > 0 ? INF : -INF);
        return;
      case 'give':
        if (!items.has(step.item)) {
          items.add(step.item);
          epoch++;
          note('item', step.item, `get the item ${quote(step.item)}`);
        }
        return;
      case 'hide':
      case 'move':
        for (const k of entityKeys(home, step.entity)) {
          if (!passable.has(k)) {
            passable.add(k);
            epoch++;
          }
          if (step.do === 'move') {
            const map = k.slice(0, k.indexOf('/'));
            const list = moved.get(k) ?? [];
            if (!list.some(s => s.x === step.x && s.y === step.y)) {
              list.push({ map, x: step.x, y: step.y });
              moved.set(k, list);
              epoch++;
            }
          }
        }
        return;
      case 'warp': {
        const map = step.map ?? home ?? start.map;
        return enter(map, step.x, step.y);
      }
      default:
    }
  };

  // ---- The fixed point -----------------------------------------------------------------------------------
  const beaconCells: { readonly map: string; readonly x: number; readonly y: number; readonly lit: boolean }[] = [];
  const seenBeacon = new Set<string>();
  for (let last = -1; last !== epoch; round++) {
    last = epoch;
    for (const place of places.values()) {
      const from = entries.get(place.name);
      if (!from) continue;
      const seen = flood(place, from, isOpen(place));
      const before = visited.get(place.name)?.size ?? 0;
      visited.set(place.name, seen);
      if (seen.size !== before) epoch++;
    }
    for (const place of places.values()) {
      const seen = visited.get(place.name);
      if (!seen) continue;
      for (const w of place.map.warps ?? []) if (seen.has(at(place.map, w.x, w.y))) enter(w.to.map, w.to.x, w.to.y);
      for (let cell = 0; cell < place.map.width * place.map.height; cell++) {
        const x = cell % place.map.width;
        const y = Math.floor(cell / place.map.width);
        if (seen.has(cell) && kindAt(place.map, x, y).key === 'beacon' && !seenBeacon.has(`${place.name}:${cell}`)) {
          seenBeacon.add(`${place.name}:${cell}`);
          epoch++;
          note('beacon', `beacon:${x},${y}@${place.name}`, `light the beacon at (${x}, ${y}) of ${quote(place.name)}`);
        }
      }
    }
    for (const t of project.tasks ?? []) {
      if (!taskDone.has(t.id) && can(t.when, t.map ?? null)) {
        taskDone.add(t.id);
        epoch++;
        note('task', t.id, `finish the task ${quote(t.name)}`);
      }
    }
    sources.forEach((s, i) => {
      if (!s.fired && s.can()) {
        s.fired = true;
        epoch++;
        const event = i < (project.events ?? []).length ? project.events![i]! : undefined;
        if (event) note('event', event.id, `the event ${quote(event.id)} runs`);
      }
      if (s.fired) {
        for (const step of s.steps) {
          if (s.applied.has(step) || !can(step.when, s.home)) continue;
          s.applied.add(step);
          apply(step, s.home);
          epoch++;
        }
      }
    });
  }

  // ---- What is left --------------------------------------------------------------------------------------
  const findings: Finding[] = [];
  const stuck = new Set<string>();
  listed.forEach((name, i) => {
    if (places.has(name) && !entries.has(name)) {
      stuck.add(`map:${name}`);
      findings.push({ kind: 'map', id: name, path: `world.maps[${i}]`, message: `The map '${name}' has no walkable route in from the start: ${warpsInto(name)}.` });
    }
  });
  function warpsInto(name: string): string {
    const leading = [...places.values()].flatMap(p => (p.map.warps ?? []).filter(w => w.to.map === name).map(w => ({ place: p, w })));
    const first = leading.find(l => entries.has(l.place.name));
    if (leading.length === 0) return 'no warp or script leads to it';
    if (!first) return `the maps whose warps lead to it (${[...new Set(leading.map(l => quote(l.place.name)))].join(', ')}) have no route in either`;
    return `its warp at (${first.w.x}, ${first.w.y}) of ${quote(first.place.name)} is shut in: ${tileWhy(first.place.name, at(first.place.map, first.w.x, first.w.y), 0, new Set())}`;
  }
  let beaconsTotal = 0;
  for (const place of places.values()) {
    for (let cell = 0; cell < place.map.width * place.map.height; cell++) {
      const x = cell % place.map.width;
      const y = Math.floor(cell / place.map.width);
      if (kindAt(place.map, x, y).key !== 'beacon') continue;
      beaconsTotal++;
      beaconCells.push({ map: place.name, x, y, lit: seenBeacon.has(`${place.name}:${cell}`) });
      if (seenBeacon.has(`${place.name}:${cell}`)) continue;
      const id = `beacon:${x},${y}@${place.name}`;
      stuck.add(id);
      if (!entries.has(place.name)) continue; // the map's own finding says it
      const layer = place.decoded.objects[cell] !== 255 ? 'objects' : 'ground';
      findings.push({ kind: 'beacon', id, path: `maps/${place.name}.json#layers.${layer}[${y}]`, message: `The beacon at (${x}, ${y}) of '${place.name}' has no walkable route to it: ${tileWhy(place.name, cell, 0, new Set())}.` });
    }
  }
  (project.tasks ?? []).forEach((t, i) => {
    if (taskDone.has(t.id)) return;
    stuck.add(`task:${t.id}`);
    findings.push({ kind: 'task', id: t.id, path: `tasks[${i}]`, message: `The task '${t.id}' can never be done: ${conditionWhy(t.when, t.map ?? null, 0, new Set([`task:${t.id}`]))}.` });
  });
  const events = project.events ?? [];
  events.forEach((e, i) => {
    if (sources[i]!.fired) return;
    stuck.add(`event:${e.id}`);
    findings.push({ kind: 'event', id: e.id, path: `events[${i}]`, message: `The event '${e.id}' can never run: ${sources[i]!.why(0, new Set([`source:${sources[i]!.label}`]))}.` });
  });
  for (const f of project.flags ?? []) {
    const r = ranges.get(f.id)!;
    if (r.lo === r.hi) stuck.add(`flag:${f.id}`);
  }
  for (const item of project.items ?? []) if (!items.has(item.id)) stuck.add(`item:${item.id}`);
  for (const place of places.values()) for (const d of place.defs) if (((d as { script?: unknown }).script !== undefined || d.challenger !== undefined) && !talkable(place, d)) stuck.add(`entity:${place.name}/${d.id}`);

  const tasks = project.tasks ?? [];
  return {
    checked: true,
    order,
    findings,
    stuck,
    totals: {
      beacons: beaconsTotal,
      beaconsLit: beaconCells.filter(b => b.lit).length,
      tasks: tasks.length,
      tasksDone: tasks.filter(t => taskDone.has(t.id)).length,
      events: events.length,
      eventsRun: events.filter((_, i) => sources[i]!.fired).length,
    },
  };
}

/** The sentence a terminal prints for a diagnosis: the order found, or what cannot be done and why. */
export function diagnosisText(d: Diagnosis): string {
  if (!d.checked) return 'a generated world has no maps, doors or story to check';
  const { totals: t } = d;
  const counts = `${t.beaconsLit} of ${t.beacons} beacons can be lit, ${t.tasksDone} of ${t.tasks} tasks done, ${t.eventsRun} of ${t.events} events run`;
  if (d.findings.length === 0) {
    const goals = d.order.filter(m => m.kind === 'beacon' || m.kind === 'task');
    return [`a full order exists: ${counts}.`, ...goals.map((m, i) => `${String(i + 1).padStart(3)}. ${m.label}`)].join('\n');
  }
  return [`${d.findings.length} thing${d.findings.length === 1 ? '' : 's'} cannot be done: ${counts}.`, ...d.findings.map(f => `  ${f.message}`)].join('\n');
}

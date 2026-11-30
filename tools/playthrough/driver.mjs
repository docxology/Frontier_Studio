// A scripted player for a game: it plays the real simulation (src/sim/step.ts) through the recorder
// of src/sim/replay.ts, one intent per fixed step, and decides each step from the state it sees. It
// knows how to walk (tile to tile from above, free movement on the ground), talk, answer a dialogue, fight
// a battle with the opponent policy of src/rules/opponent.ts and heal at a rest point; the plan it follows
// is the game's playthrough.mjs (tools/playthrough/index.mjs). Nothing here is random, so the same project always gives the same recording.

import { itemProblem } from '../../src/rules/battle.ts';
import { statsOf } from '../../src/rules/creature.ts';
import { chooseOpponentAction } from '../../src/rules/opponent.ts';
import { newGame, record } from '../../src/sim/replay.ts';
import { IDLE } from '../../src/sim/state.ts';
import { onCentre } from '../../src/sim/walk.ts';
import { startView, walksOnGround } from '../../src/sim/view.ts';
import { blockedByEntity } from '../../src/world/entities.ts';
import { zoneAt } from '../../src/world/encounters.ts';
import { canStepTo } from '../../src/world/heights.ts';
import { inBounds, solidAt } from '../../src/world/map.ts';
import { seesTile } from '../../src/sim/challengers.ts';
import { getFlag } from '../../src/sim/flags.ts';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x, y) => y * 4096 + x;
/** A search node for standing on a tile one has just been carried to by a warp, which is not the node of walking onto it. */
const ARRIVED = 1 << 28;
const tileOf = node => [(node & 0xffffff) % 4096, Math.floor((node & 0xffffff) / 4096)];
/** True when two tiles are not neighbours: the step between them in a walk's path is a warp's jump. */
const jumps = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1;

/** A tiny binary heap of [cost, value] pairs, for the path search. */
class Heap {
  constructor() {
    this.a = [];
  }

  push(cost, value) {
    const a = this.a;
    a.push([cost, value]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }

  get size() {
    return this.a.length;
  }
}

export class StuckError extends Error {}

export class Driver {
  /** `view` is 'topdown', 'chase' or 'firstperson': the view the whole game is played in (chase and first person walk freely on the ground). `maxSteps` bounds the whole session. */
  constructor(project, maps, { view = startView(), maxSteps = 400000, label = () => '' } = {}) {
    this.project = project;
    this.state = newGame(project, maps);
    this.rec = record(project, this.state);
    this.view = view;
    this.maxSteps = maxSteps;
    this.label = label;
    this.steps = 0;
    this.plan = null;
    this.sub = null;
    this.stats = { battles: 0, won: 0, lost: 0, lostToPeople: 0, fled: 0, dialogues: 0, interactions: 0, recoveries: 0 };
    this.lastEvents = [];
    this.itemIndex = Object.fromEntries((project.items ?? []).map((item, i) => [item.id, i]));
    // The game's own healing items (kind 'tonic'), the stronger first; the driver names no item of any game.
    this.tonics = (project.items ?? []).filter(item => item.kind === 'tonic').sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)).map(item => item.id);
    if (view !== startView()) this.tick({ setView: view });
  }

  // ---- Stepping ----------------------------------------------------------------------------

  /** One recorded step. Returns the events the step raised. */
  tick(intent = {}) {
    if (this.steps >= this.maxSteps) throw new StuckError(`the session ran out of steps (${this.maxSteps}) ${this.label()}`);
    const s = this.state;
    const before = s.events.length;
    this.rec.step({ ...IDLE, ...intent });
    this.steps++;
    this.lastEvents = s.events.slice(before);
    for (const e of this.lastEvents) {
      if (e.type === 'dialogue-requested') this.stats.dialogues++;
      else if (e.type === 'battle-started') {
        this.stats.battles++;
        this.lastKind = e.kind;
        this.onBattleStart?.(e);
      }
      else if (e.type === 'battle-ended') {
        this.stats[e.outcome === 'won' ? 'won' : e.outcome === 'lost' ? 'lost' : 'fled']++;
        if (e.outcome === 'lost' && this.lastKind === 'trainer') this.stats.lostToPeople++;
        this.onBattleEnd?.(e.outcome);
      }
      else if (e.type === 'party-recovered') this.stats.recoveries++;
      else if (e.type === 'entity-interacted') this.stats.interactions++;
    }
    return this.lastEvents;
  }

  get map() {
    return this.state.world.current;
  }

  /** The tile the player stands on, or is walking into from above. */
  anchor() {
    const p = this.state.player;
    // A walk target left over from before a warp is dropped by the next step; it is not where the player is going.
    const walking = p.stepTo && Math.hypot(p.stepTo.x - p.x, p.stepTo.y - p.y) <= 1.01 && onCentre(p.stepTo);
    return walking ? [Math.floor(p.stepTo.x), Math.floor(p.stepTo.y)] : [Math.floor(p.x), Math.floor(p.y)];
  }

  /** True when the player stands still on a tile centre (from above) or within a hair of it (on the ground). */
  atRest() {
    const p = this.state.player;
    if (!walksOnGround(this.view)) return !p.stepTo && onCentre(p);
    return Math.hypot(p.x - Math.floor(p.x) - 0.5, p.y - Math.floor(p.y) - 0.5) < 0.12;
  }

  /** True when the player stands on tile (x, y) and has stopped. */
  at(x, y) {
    const [ax, ay] = this.anchor();
    return ax === x && ay === y && this.atRest();
  }

  entity(id) {
    const e = this.state.entities.find(en => en.id === id);
    if (!e) throw new StuckError(`there is no entity '${id}' on ${this.map} ${this.label()}`);
    return e;
  }

  // ---- Battles and dialogue ----------------------------------------------------------------

  /** The fraction of its full vigor the party holds, from 0 to 1. */
  health() {
    let have = 0;
    let full = 0;
    for (const c of this.state.party) {
      have += c.vigor;
      full += statsOf(c, this.state.battleData.species[c.species]).vigor;
    }
    return full === 0 ? 1 : have / full;
  }

  bestLevel() {
    return Math.max(0, ...this.state.party.map(c => c.level));
  }

  /** What the player does in the battle on, or null when the battle only needs a step to go on. */
  battleChoice() {
    const s = this.state;
    const b = s.battle;
    if (b.phase === 'replace' && !b.pending.includes(0)) return null;
    const mine = b.sides[0].party[b.sides[0].active];
    const max = statsOf(mine, s.battleData.species[mine.species]).vigor;
    // A tonic when the creature in play is low and a tonic is held; the stronger first.
    if (b.phase === 'choose' && mine.vigor > 0 && mine.vigor / max < 0.35) {
      for (const id of this.tonics) {
        const index = this.itemIndex[id];
        if (index !== undefined && (s.progress.inventory[id] ?? 0) > 0 && itemProblem(b, 0, index, s.battleData) === null) return { kind: 'item', index };
      }
    }
    if (b.kind === 'wild' && b.phase === 'choose') {
      if (this.wantsToCatch(b)) return { kind: 'capture' };
      // A wild creature well above the lead's level is not worth the fight: leave it.
      const foe = b.sides[1].party[b.sides[1].active];
      if (foe.level >= mine.level + 2 && mine.vigor > 0) return { kind: 'run' };
    }
    return chooseOpponentAction(b, 0, s.battleData, 'keen');
  }

  /** Whether the wild creature in play is worth the lens: a species not yet held, hurt enough to settle, with room to carry it. */
  wantsToCatch(b) {
    const s = this.state;
    const foe = b.sides[1].party[b.sides[1].active];
    const held = new Set([...s.party, ...s.storage].map(c => c.species));
    if (held.has(foe.species) || s.party.length >= 6) return false;
    const max = statsOf(foe, s.battleData.species[foe.species]).vigor;
    return foe.vigor / max <= 0.6;
  }

  handleBattle() {
    const b = this.state.battle;
    if (b.phase === 'ended') return void this.tick({ confirm: true });
    const choice = this.battleChoice();
    this.tick(choice === null ? {} : { battle: choice });
  }

  handleScript() {
    const waiting = this.state.progress.runner.waiting;
    this.tick(waiting === 'say' ? { confirm: true } : {});
  }

  // ---- Paths --------------------------------------------------------------------------------

  /** Tiles a challenger who has not yet been beaten would notice the player on. */
  sightTiles() {
    const s = this.state;
    const out = new Set();
    for (const def of s.map.entities ?? []) {
      const c = def.challenger;
      if (!c || getFlag(s, c.flag) !== 0) continue;
      const entity = s.entities.find(e => e.id === def.id);
      if (!entity) continue;
      for (let y = 0; y < s.map.height; y++) for (let x = 0; x < s.map.width; x++) if (Math.abs(x - def.x) + Math.abs(y - def.y) <= c.sight && seesTile(s, entity, c.sight, x, y)) out.add(key(x, y));
    }
    return out;
  }

  open(fx, fy, x, y) {
    const s = this.state;
    return inBounds(s.map, x, y) && !solidAt(s.map, x, y) && !blockedByEntity(s.entities, x, y) && canStepTo(s.map, fx, fy, x, y);
  }

  /**
   * The cheapest walk from (sx, sy) to the tile `to`, as a list of tiles from the start to it, or null when there is none.
   * `zone: true` allows walking through tall grass freely; otherwise it costs. `avoid` is a set of tile keys to stay off.
   * A warp to a tile of the same map is followed: the path steps onto the warp's tile and goes on from the tile it leads to
   * (a step of the path between tiles that are not neighbours). It costs as much as any warp, so it is used only when the
   * walk has no cheaper way, and a warp to another map is never followed: only a goal on its tile reaches it.
   */
  search(sx, sy, goal, { zone = false, avoid = new Set(), sight = true } = {}) {
    const s = this.state;
    const warps = new Set((s.map.warps ?? []).map(w => key(w.x, w.y)));
    const carries = new Map((s.map.warps ?? []).filter(w => w.to.map === this.map).map(w => [key(w.x, w.y), [w.to.x, w.to.y]]));
    const seen = sight ? this.sightTiles() : new Set();
    const best = new Map([[key(sx, sy), 0]]);
    const from = new Map();
    const heap = new Heap();
    heap.push(0, [sx, sy, false]);
    const accept = typeof goal === 'function' ? goal : (x, y) => x === goal[0] && y === goal[1];
    while (heap.size > 0) {
      const [cost, [x, y, arrived]] = heap.pop();
      const here = key(x, y) + (arrived ? ARRIVED : 0);
      if (cost > (best.get(here) ?? Infinity)) continue;
      if (accept(x, y)) {
        const path = [[x, y]];
        for (let k = here; from.has(k); k = from.get(k)) path.unshift(tileOf(from.get(k)));
        return path;
      }
      // Standing on a warp's tile is not possible: the walk is carried to where the warp leads (not set off again on arriving).
      const carried = arrived ? undefined : carries.get(key(x, y));
      if (carried) {
        const to = key(carried[0], carried[1]) + ARRIVED;
        if (cost + 1 < (best.get(to) ?? Infinity)) {
          best.set(to, cost + 1);
          from.set(to, here);
          heap.push(cost + 1, [carried[0], carried[1], true]);
        }
        continue;
      }
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!this.open(x, y, nx, ny)) continue;
        const k = key(nx, ny);
        let step = 1;
        const isGoal = accept(nx, ny);
        if (!isGoal) {
          if (!zone && zoneAt(s.map, nx, ny) > 0) step += 40;
          if (warps.has(k)) step += 5000;
          if (avoid.has(k)) step += 2000;
          if (seen.has(k)) step += 25;
        }
        const total = cost + step;
        if (total < (best.get(k) ?? Infinity)) {
          best.set(k, total);
          from.set(k, here);
          heap.push(total, [nx, ny, false]);
        }
      }
    }
    return null;
  }

  /** Walk one step toward tile `to` (a pair) on this map. Replans when the walk it had no longer fits. */
  walkTo(to, options = {}) {
    const [ax, ay] = this.anchor();
    const id = `${this.map}|${to}|${options.zone ? 1 : 0}|${[...(options.avoid ?? [])].join()}`;
    let plan = this.plan;
    let at = plan && plan.id === id ? plan.path.findIndex(([x, y]) => x === ax && y === ay) : -1;
    // The step from a warp's tile to where it leads is not a step on the ground: it is not asked whether it is open.
    if (at < 0 || (!jumps(plan.path[at], plan.path[at + 1] ?? plan.path[at]) && !this.open(plan.path[at][0], plan.path[at][1], plan.path[at + 1]?.[0] ?? plan.path[at][0], plan.path[at + 1]?.[1] ?? plan.path[at][1]))) {
      const path = this.search(ax, ay, to, options);
      if (path === null) throw new StuckError(`there is no way from (${ax}, ${ay}) to (${to}) on ${this.map} ${this.label()}`);
      plan = this.plan = { id, path };
      at = 0;
    }
    const next = plan.path[at + 1];
    if (!next) return void this.settle(ax, ay);
    // On a warp's tile: the walk onto it finishes by itself, and the warp carries the player on.
    if (jumps([ax, ay], next)) return void this.tick();
    this.move(next[0] - ax, next[1] - ay, next);
  }

  /** On the last tile of a walk: from above the walk ends on its own; on the ground, step onto the middle of the tile and stop. */
  settle(x, y) {
    if (!walksOnGround(this.view) || this.atRest()) return void this.tick();
    const p = this.state.player;
    this.tick({ look: turnBy(p.angle, Math.atan2(y + 0.5 - p.y, x + 0.5 - p.x)), axisY: -1 });
  }

  /** One step of walking toward the neighbouring tile `next`, direction (dx, dy). */
  move(dx, dy, next) {
    if (!walksOnGround(this.view)) return void this.tick({ axisX: dx, axisY: dy, sprint: true });
    const p = this.state.player;
    const want = Math.atan2(next[1] + 0.5 - p.y, next[0] + 0.5 - p.x);
    this.tick({ look: turnBy(p.angle, want), axisY: -1, sprint: true });
  }

  /** Face the tile (tx, ty) from where the player stands and press interact, in one step. */
  interactToward(tx, ty) {
    const p = this.state.player;
    if (!walksOnGround(this.view)) {
      const [px, py] = [Math.floor(p.x), Math.floor(p.y)];
      this.tick({ axisX: Math.sign(tx - px), axisY: Math.sign(ty - py), interact: true });
    } else {
      this.tick({ look: turnBy(p.angle, Math.atan2(ty + 0.5 - p.y, tx + 0.5 - p.x)), interact: true });
    }
  }

  // ---- Maps ----------------------------------------------------------------------------------

  /** The maps a warp on `from` leads to, with the warp's tile. */
  warpsFrom(from) {
    return (this.state.world.maps[from].map.warps ?? []).map(w => ({ x: w.x, y: w.y, to: w.to.map }));
  }

  /** The names of the maps from `from` to `to`, both ends included, through the fewest warps; null when there is no way. */
  mapRoute(from, to) {
    const before = new Map([[from, null]]);
    const queue = [from];
    while (queue.length > 0) {
      const here = queue.shift();
      if (here === to) break;
      for (const w of this.warpsFrom(here)) {
        if (before.has(w.to)) continue;
        before.set(w.to, here);
        queue.push(w.to);
      }
    }
    if (!before.has(to)) return null;
    const route = [];
    for (let m = to; m !== null; m = before.get(m)) route.unshift(m);
    return route;
  }

  /** One step toward map `name`: walk to the warp that leads the way. True when the player is already on it. */
  towards(name) {
    if (this.map === name) return true;
    const route = this.mapRoute(this.map, name);
    if (route === null) throw new StuckError(`no warp leads from ${this.map} to ${name} ${this.label()}`);
    const w = this.warpsFrom(this.map).find(x => x.to === route[1]);
    this.walkTo([w.x, w.y]);
    return false;
  }
}

/**
 * The turn, in radians, that takes a facing `from` to a facing `to` the short way round, to four decimals, and none at
 * all when the facing is within 0.03 radians (under two degrees, a lateral drift of a hundredth of a tile over half a
 * tile): the next step corrects what is left, and a walk along a straight line turns by exactly nothing, so the
 * recording of it is a few runs and not one entry for each step.
 */
export function turnBy(from, to) {
  let d = (to - from) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d) < 0.03 ? 0 : Math.round(d * 1e4) / 1e4;
}


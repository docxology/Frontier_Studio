// The goals a whole-game plan is made of. A goal is { label, done(driver), act(driver), fights? }, and `act`
// makes exactly one recorded step. A game's plan (games/<id>/playthrough.mjs) is a list of these, in the
// order a player would do them; nothing here names a game, a map or an entity.

import { getFlag } from '../../src/sim/flags.ts';
import { StuckError } from './driver.mjs';

// A goal is { label, done(driver), act(driver), fights? }. `act` makes exactly one recorded step.

export const flagSet = id => d => getFlag(d.state, id) !== 0;

/** Walk to a tile of a map and stop on it. Crossing the map's warps on the way as needed. */
export function go(map, tile, extra = {}) {
  return { label: `go to ${map} ${tile}`, done: d => d.map === map && d.at(...tile), act: d => { if (d.towards(map)) d.walkTo(tile, extra.walk); }, ...extra.goal };
}

/** Walk to the tile in front of an entity and talk to it, until `until` holds (or once, when it is absent). */
export function talk(map, id, until) {
  let base = null;
  let tries = 0;
  return {
    label: `talk to ${id}`,
    done: d => (until ? until(d) : base !== null && d.stats.interactions > base),
    act(d) {
      base ??= d.stats.interactions;
      if (!d.towards(map)) return;
      const e = d.entity(id);
      const [ex, ey] = [Math.floor(e.x), Math.floor(e.y)];
      const next = (x, y) => Math.abs(x - ex) + Math.abs(y - ey) === 1;
      const [ax, ay] = d.anchor();
      if (next(ax, ay) && d.atRest()) {
        if (++tries > 8) throw new StuckError(`talking to '${id}' does nothing ${d.label()}`);
        return void d.interactToward(ex, ey);
      }
      const path = d.search(ax, ay, next);
      if (path === null) throw new StuckError(`no way to the tile in front of '${id}' ${d.label()}`);
      d.walkTo(path[path.length - 1]);
    },
  };
}

/**
 * Walk onto the tile a challenger watches, which starts the battle; done once the defeat flag is set. The player first
 * trains in the map's tall grass until the best creature reaches `minLevel`, two levels more for every defeat so far.
 * `zone` names the encounter zone to train in (see `level`); absent means the nearest tall grass of any zone.
 */
export function challenge(map, id, ctx, minLevel, zone = null) {
  const def = ctx.maps[map].entities.find(e => e.id === id);
  const c = def.challenger;
  const way = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }[def.facing ?? 'south'];
  const reach = Math.min(c.sight, 2);
  const tile = [def.x + way[0] * reach, def.y + way[1] * reach];
  let lost0 = null;
  let trainer = null;
  return {
    label: `beat ${id}`,
    fights: true,
    done: d => getFlag(d.state, c.flag) !== 0,
    act(d) {
      lost0 ??= d.stats.lostToPeople;
      const need = minLevel + 2 * (d.stats.lostToPeople - lost0);
      if (d.bestLevel() < need) {
        trainer = trainer?.need === need ? trainer : { need, goal: level(need, map, zone) };
        return void trainer.goal.act(d);
      }
      if (d.towards(map)) d.walkTo(tile, { zone: true, sight: false });
    },
  };
}

/** Fight wild creatures in the nearest patch of tall grass of a map (of the encounter zone `zone`, when one is named) until the party's best creature reaches `n`. */
export function level(n, map, zone = null) {
  let pair = null;
  let turn = 0;
  return {
    label: `train to level ${n} on ${map}`,
    fights: true,
    done: d => d.bestLevel() >= n,
    act(d) {
      if (!d.towards(map)) return void (pair = null);
      const zones = d.state.map.encounters;
      if (pair === null) {
        const { width, height } = d.state.map;
        const [ax, ay] = d.anchor();
        const isZone = (x, y) => x >= 0 && y >= 0 && x < width && y < height && (zone === null ? zones[y * width + x] > 0 : zones[y * width + x] === zone) && d.open(x, y, x, y);
        const found = d.search(ax, ay, (x, y) => isZone(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isZone(x + dx, y + dy)), { zone: true });
        if (found === null) throw new StuckError(`no tall grass on ${map} to train in ${d.label()}`);
        const [tx, ty] = found[found.length - 1];
        const other = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [tx + dx, ty + dy]).find(([x, y]) => isZone(x, y));
        pair = [[tx, ty], other];
        turn = 0;
      }
      const target = pair[turn];
      if (d.at(...target)) turn = 1 - turn;
      d.walkTo(pair[turn], { zone: true, sight: false });
    },
  };
}

/** A goal that walks to the nearest rest point of the game's `rest` table ({ map: entity id }) and rests there. */
export function heal(d, rest) {
  const options = Object.keys(rest).map(m => ({ m, route: d.mapRoute(d.map, m) })).filter(o => o.route !== null).sort((a, b) => a.route.length - b.route.length);
  const { m } = options[0];
  const g = talk(m, rest[m]);
  return { ...g, label: `rest at ${rest[m]}` };
}


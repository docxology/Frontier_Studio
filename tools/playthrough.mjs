// Plays the whole starter game, start to ending, with a scripted player, and records it.
//
//   node tools/playthrough.mjs                      play from above; write recordings/playthrough.json
//   node tools/playthrough.mjs --view firstperson   play on the ground; write recordings/playthrough-firstperson.json
//   node tools/playthrough.mjs --check              play again (add --view for the ground) and say whether the stored recording still matches
//
// The player is tools/starter/driver.mjs: it reads the state each step and decides what to do, so the story
// below is a list of things to get done (talk to this person, light that beacon, win this challenge) rather than
// a list of keys. The session goes through the real simulation and the recorder of src/sim/replay.ts, so the
// recording replays to its digest by construction. It uses no randomness: the same project gives the same file.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getFlag } from '../src/sim/flags.ts';
import { isBusy } from '../src/sim/script.ts';
import { ROOT, isMain, requireNode } from './lib.mjs';
import { readProjectDir } from './project.mjs';
import { DISCS, MAIN_TASKS } from './starter/content.mjs';
import { Driver, StuckError } from './starter/driver.mjs';
import { CINDERSTAIR, GLASSWELL, LANTERNFORD, MEADOW, REEDWAY } from './starter/layout.mjs';

export const RECORDINGS = { topdown: 'projects/starter/recordings/playthrough.json', firstperson: 'projects/starter/recordings/playthrough-firstperson.json' };

// ---- Goals ------------------------------------------------------------------------------------
// A goal is { label, done(driver), act(driver), fights? }. `act` makes exactly one recorded step.

const flagSet = id => d => getFlag(d.state, id) !== 0;

/** Walk to a tile of a map and stop on it. Crossing the map's warps on the way as needed. */
function go(map, tile, extra = {}) {
  return { label: `go to ${map} ${tile}`, done: d => d.map === map && d.at(...tile), act: d => { if (d.towards(map)) d.walkTo(tile, extra.walk); }, ...extra.goal };
}

/** Walk to the tile in front of an entity and talk to it, until `until` holds (or once, when it is absent). */
function talk(map, id, until) {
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
 */
function challenge(map, id, ctx, minLevel) {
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
        trainer = trainer?.need === need ? trainer : { need, goal: level(need, map) };
        return void trainer.goal.act(d);
      }
      if (d.towards(map)) d.walkTo(tile, { zone: true, sight: false });
    },
  };
}

/** Fight wild creatures in the nearest patch of tall grass of a map until the party's best creature reaches `n`. */
function level(n, map, zone = null) {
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

/** Where to rest on each map that has somewhere to. */
const REST = { hut: 'hearth-note', reedway: 'wayside-bench', lanternford: 'innkeeper', cinderstair: 'kiln-bench' };

/** A goal that walks to the nearest rest point and rests there. */
function heal(d) {
  const options = Object.keys(REST).map(m => ({ m, route: d.mapRoute(d.map, m) })).filter(o => o.route !== null).sort((a, b) => a.route.length - b.route.length);
  const { m } = options[0];
  const g = talk(m, REST[m]);
  return { ...g, label: `rest at ${REST[m]}` };
}

/** Everything the starter asks, in the order a player would do it. */
export function story(ctx) {
  const M = MEADOW;
  return [
    talk('hut', 'hearth-note', flagSet('hearth-tended')),
    talk('meadow', 'keeper', flagSet('met-keeper')),
    go('meadow', M.fernBeacon),
    challenge('meadow', 'tarn-angler', ctx, 6),
    go('meadow', M.tarnBeacon),
    go('meadow', M.emberBeacon),
    // The route west: the marsh, its lamp, its hedge maze and the town.
    go('reedway', REEDWAY.eastWarp.map((v, i) => (i === 0 ? v - 1 : v))),
    challenge('reedway', 'heron-keeper', ctx, 8),
    talk('reedway', 'bank-tonic'),
    go('reedway', REEDWAY.beacon),
    level(9, 'reedway'),
    go('reedway', REEDWAY.mazeBeacon, { goal: { fights: true } }),
    go('lanternford', [LANTERNFORD.eastWarp[0] - 1, LANTERNFORD.eastWarp[1]]),
    challenge('lanternford', 'hawker', ctx, 10),
    talk('lanternford', 'innkeeper'),
    talk('lanternford', 'lamplighter', flagSet('lamps-lit')),
    ...DISCS.map(({ disc }) => go('lanternford', disc, { walk: { avoid: new Set(DISCS.map(x => x.disc[1] * 4096 + x.disc[0]).filter(k => k !== disc[1] * 4096 + disc[0])) } })),
    talk('lanternford', 'garden-tonic'),
    go('lanternford', LANTERNFORD.beacon),
    // The route east: the gate, the stair and the glasswell.
    talk('cinderstair', 'gate-warden', flagSet('gate-open')),
    challenge('cinderstair', 'cinder-scout', ctx, 11),
    go('cinderstair', CINDERSTAIR.beacon),
    talk('cinderstair', 'kiln-bench'),
    challenge('cinderstair', 'kiln-warden', ctx, 13),
    go('glasswell', [GLASSWELL.westWarp[0] + 1, GLASSWELL.westWarp[1]]),
    talk('glasswell', 'great-lens', flagSet('journey-complete')),
  ];
}

// ---- The session --------------------------------------------------------------------------------

/**
 * Play the starter from its start to its ending. `project` is the stored project, `maps` its map files.
 * Returns the recording, the final state and what happened.
 */
export function playStarter(project, maps, { view = 'topdown', log = () => {} } = {}) {
  const ctx = { maps };
  const goals = story(ctx);
  let at = 0;
  const d = new Driver(project, maps, { view, label: () => `(goal ${at + 1} of ${goals.length}, ${goals[at]?.label ?? 'finished'}, step ${d.steps})` });
  let announced = -1;
  d.onBattleStart = e => log(`${String(d.steps).padStart(6)}   ${e.kind} battle against ${e.species} L${e.level} on ${d.map} at (${d.anchor()}); party ${d.state.party.map(c => `${c.species} L${c.level} ${c.vigor}`).join(', ')}`);
  d.onBattleEnd = outcome => log(`${String(d.steps).padStart(6)}   battle ${outcome} on ${d.map} at (${d.anchor()}); party ${d.state.party.map(c => `${c.species} L${c.level} ${c.vigor}`).join(', ')}`);
  while (at < goals.length) {
    if (d.state.battle !== null) {
      d.handleBattle();
      continue;
    }
    if (isBusy(d.state)) {
      d.handleScript();
      continue;
    }
    if (d.sub) {
      if (d.sub.done(d) || d.health() >= 0.99) d.sub = null;
      else {
        d.sub.act(d);
        continue;
      }
    }
    const goal = goals[at];
    if (goal.done(d)) {
      at++;
      continue;
    }
    if (announced !== at) {
      announced = at;
      log(`${String(d.steps).padStart(6)} ${goal.label}`);
    }
    if (goal.fights && d.health() < 0.55) {
      d.sub = heal(d);
      continue;
    }
    goal.act(d);
  }
  // Let the last words and the last deed finish.
  for (let i = 0; i < 90; i++) {
    if (d.state.battle !== null) d.handleBattle();
    else if (isBusy(d.state)) d.handleScript();
    else d.tick();
  }
  return { recording: d.rec.stop(), state: d.state, stats: { steps: d.steps, seconds: d.state.time, ...d.stats } };
}

/** The starter project and its map files, from disk. */
export function readStarter() {
  const { stored, maps } = readProjectDir(join(ROOT, 'projects', 'starter'));
  return { project: stored, maps };
}

export { MAIN_TASKS };

if (isMain(import.meta.url)) {
  requireNode();
  const args = process.argv.slice(2);
  const view = args.includes('--view') ? args[args.indexOf('--view') + 1] : 'topdown';
  if (view !== 'topdown' && view !== 'firstperson') throw new Error(`--view is topdown or firstperson, not '${view}'`);
  const { project, maps } = readStarter();
  const verbose = args.includes('--verbose');
  const { recording, stats } = playStarter(project, maps, { view, log: verbose ? console.log : () => {} });
  const file = join(ROOT, RECORDINGS[view]);
  if (args.includes('--check')) {
    const stored = JSON.parse(readFileSync(file, 'utf8'));
    const same = JSON.stringify(stored) === JSON.stringify(recording);
    console.log(`${view}: ${same ? 'the stored recording matches a fresh playthrough' : 'the stored recording differs from a fresh playthrough'}`);
    process.exit(same ? 0 : 1);
  }
  writeFileSync(file, JSON.stringify(recording) + '\n');
  console.log(`wrote ${RECORDINGS[view]}: ${stats.steps} steps, ${stats.seconds.toFixed(1)} s of game time, ${stats.battles} battles (${stats.won} won, ${stats.lost} lost, ${stats.fled} fled), digest ${recording.digest}`);
}

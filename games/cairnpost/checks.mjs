// The checks Cairnpost declares, which `node tools/frontier.mjs test cairnpost` runs after the standard ones
// (tools/game-test.mjs). Each is { name, run() } and run() returns a sentence per problem, or nothing.
//
//   build        the project, maps and translation match a fresh run of build/build.mjs
//   art          the tileset image matches a fresh run of build/draw-tiles.mjs
//   ending       all three recordings play to the same ending: every task done, every lamp lit, every map at the
//                metallic stage, in the view the file is named for
//   no battles   nothing in the game can start a battle: no species, move, encounter table, party or challenger, and
//                the coverage of every battle feature is none
//   spanish      every text the game shows has a Spanish line
//   warnings     the studio has nothing to warn about
//   gates        each of the three gates is the only way on, and everything can be reached once they are open
//   finish       the ending comes in any order the three lamps are lit in, the Stair first or last
//   clues        the keeper's page opens the three posts to the Mono stage, so their bars can be read
//   order        the plates and the lamps open only in their order, a wrong one starts the order again, and every
//                order but one fails
//   views        what the README says about the three views is true of the data: the ring is read from above, the
//                murals are read on the ground, and the posts are read over the parapet from the chase camera only

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bootProject } from '../../src/engine/index.ts';
import { missingStrings } from '../../src/content/strings.ts';
import { visibleChase, visibleFirstPerson } from '../../src/render/visible.ts';
import { stageOf } from '../../src/reveal/reveal.ts';
import { getFlag } from '../../src/sim/flags.ts';
import { switchMap } from '../../src/sim/maps.ts';
import { replay } from '../../src/sim/replay.ts';
import { runEntityScript } from '../../src/sim/script.ts';
import { IDLE } from '../../src/sim/state.ts';
import { step } from '../../src/sim/step.ts';
import { warnings } from '../../src/studio/problems.ts';
import { blockedByEntity } from '../../src/world/entities.ts';
import { HEIGHTS, canStepTo, stopsSight, wallHeightAt } from '../../src/world/heights.ts';
import { inBounds, solidAt } from '../../src/world/map.ts';
import { coverageOf } from '../../tools/coverage.mjs';
import { readProjectFolder } from '../../tools/project.mjs';
import { LOWPOST, STAIR, TERRACES } from './build/layout.mjs';
import { ringTiles } from './build/maps.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const folder = readProjectFolder(HERE);
const boot = () => bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
const { project, state: fresh } = boot();

/** Recordings, by file, with the view each one is played in. */
const RECORDINGS = { 'playthrough.json': 'topdown', 'playthrough-chase.json': 'chase', 'playthrough-firstperson.json': 'firstperson' };
const TASKS = ['settle-lowpost', 'wake-the-terraces', 'kindle-the-stair'];
const MAPS = ['lowpost', 'terraces', 'stair'];
const BEACONS = { lowpost: LOWPOST.lamp, terraces: TERRACES.lamp, stair: STAIR.summit };
const CHASE_EYE = 0.9; // the height of the chase camera at full boom (CHASE.height in src/render/chase.ts)
const NORTH = -Math.PI / 2;

/** Runs a script of this game's build/ with --check and turns a non-zero exit into its message. */
const script = file => () => {
  const run = spawnSync(process.execPath, [join(HERE, 'build', file), '--check'], { encoding: 'utf8' });
  if (run.status === 0) return [];
  return (run.stdout + run.stderr).split('\n').map(l => l.trim()).filter(l => l && !/ExperimentalWarning|--trace-warnings/.test(l));
};

const played = new Map();
const play = file => {
  if (!played.has(file)) played.set(file, replay(project, JSON.parse(readFileSync(join(HERE, 'recordings', file), 'utf8')), folder.maps));
  return played.get(file);
};

/** A fresh game with the player standing in the middle of tile (x, y) of a map, facing north. */
function standing(map, x, y) {
  const { state } = boot();
  if (state.world.current !== map) switchMap(state, map, x, y);
  state.player.x = x + 0.5;
  state.player.y = y + 0.5;
  state.player.angle = NORTH;
  return state;
}

/** The tiles that can be walked to from (x, y) on a map, as 'x,y' strings. `without` names entities to treat as gone. */
function reach(map, x, y, without = []) {
  const slot = fresh.world.maps[map];
  const entities = slot.entities.filter(e => !without.includes(e.id));
  const seen = new Set([`${x},${y}`]);
  const queue = [[x, y]];
  while (queue.length > 0) {
    const [cx, cy] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, ny] = [cx + dx, cy + dy];
      if (seen.has(`${nx},${ny}`) || !inBounds(slot.map, nx, ny) || solidAt(slot.map, nx, ny) || blockedByEntity(entities, nx, ny) || !canStepTo(slot.map, cx, cy, nx, ny)) continue;
      seen.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

const ends = () => Object.entries(RECORDINGS).flatMap(([file, view]) => {
  const { state } = play(file);
  const problems = [];
  const say = text => problems.push(`${file}: ${text}`);
  if (state.view !== view) say(`was played in ${state.view}, not ${view}`);
  if (JSON.stringify([...state.progress.done].sort()) !== JSON.stringify([...TASKS].sort())) say(`tasks done are ${state.progress.done.join(', ')}, not all of ${TASKS.join(', ')}`);
  if (getFlag(state, 'ridge-awake') !== 1) say('the ending flag ridge-awake is not set');
  if (state.progress.runner.script !== null || state.battle !== null) say('a script or a battle is still running at the end');
  for (const f of ['bag-given', 'wenn-served', 'odd-served', 'ledger-found', 'murals-done']) if (getFlag(state, f) !== 1) say(`the flag ${f} is not set`);
  if (getFlag(state, 'lamps') !== 3 || getFlag(state, 'seq') !== 3) say(`the counters are lamps ${getFlag(state, 'lamps')} and seq ${getFlag(state, 'seq')}, not 3 and 3`);
  for (const name of MAPS) {
    const slot = state.world.maps[name];
    if (slot === undefined) { say(`the world has no map ${name}`); continue; }
    const least = Math.min(...slot.field.values);
    if (stageOf(least, state.tuning) !== 'metallic') say(`${name} is not wholly at the metallic stage (its least tile is ${least.toFixed(3)})`);
    const [bx, by] = BEACONS[name];
    if (!slot.litBeacons.has(by * slot.map.width + bx)) say(`the beacon at (${bx}, ${by}) of ${name} is not lit`);
  }
  const inventory = state.progress.inventory;
  if ((inventory['ledger-page'] ?? 0) !== 1) say('the keeper\'s page was not found');
  for (const item of ['letter-wenn', 'parcel-odd']) if ((inventory[item] ?? 0) !== 0) say(`${item} was not delivered`);
  if (state.events.some(e => e.type === 'battle-started')) say('a battle started');
  if (state.events.filter(e => e.type === 'beacon-lit').length !== 3) say('three beacons were not lit');
  return problems;
});

/** Strikes an entity and lets its words be read, until nothing is running. */
function strike(state, id) {
  runEntityScript(state, id);
  for (let i = 0; i < 40 && state.progress.runner.script !== null; i++) step(state, { ...IDLE, confirm: true }, 1 / 60);
  state.events.length = 0;
}

/** Put the player on a tile of a map, changing map when needed, and let one step pass so a tile or a beacon is noticed. */
function moveTo(state, map, x, y) {
  if (state.world.current !== map) switchMap(state, map, x, y);
  state.player.x = x + 0.5;
  state.player.y = y + 0.5;
  settle(state);
}

/** Let a second of the game pass, reading every box a script puts up: a tile, a beacon or a flag sets a script off a step later, so the wait is by time, not by a script being seen. */
function settle(state) {
  for (let i = 0; i < 90; i++) step(state, { ...IDLE, confirm: i % 3 === 0 }, 1 / 60);
}

/** The whole game played by hand to a given order of the lamps; `terraceLast` lights the terrace lamp after the Stair is done. */
function playOut({ terraceLast }) {
  const { state } = boot();
  for (const id of ['haldis', 'wenn', 'odd']) strike(state, id);
  moveTo(state, 'lowpost', ...LOWPOST.heart);
  moveTo(state, 'lowpost', ...LOWPOST.lamp);
  moveTo(state, 'terraces', 1, TERRACES.warp[1]);
  for (const id of TERRACES.order) strike(state, `plate-${id}`);
  if (!terraceLast) moveTo(state, 'terraces', ...TERRACES.lamp);
  moveTo(state, 'stair', 1, STAIR.warp[1]);
  for (const lamp of [...STAIR.lamps].sort((a, b) => a.bars - b.bars)) strike(state, lamp.id);
  moveTo(state, 'stair', ...STAIR.summit);
  if (terraceLast) {
    if (getFlag(state, 'ridge-awake') === 1) throw new Error('the ending came before the terrace lamp was lit');
    moveTo(state, 'terraces', ...TERRACES.lamp);
  }
  return state;
}

/** Every ordering of the entries of a list. */
const orders = list => (list.length <= 1 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [x, ...rest])));

export const checks = [
  { name: 'build: the project, the maps and the translation match a fresh build', run: script('build.mjs') },
  { name: 'art: the tileset matches a fresh drawing', run: script('draw-tiles.mjs') },
  { name: 'ending: all three recordings play to the end: every task done, the ending set, every map at the metallic stage, all three lamps lit', run: ends },
  {
    name: 'recordings: one whole game in each view, and they are three different digests',
    run() {
      const digests = Object.keys(RECORDINGS).map(f => play(f).digest);
      return new Set(digests).size === digests.length ? [] : ['two of the recordings end on the same digest, so they are not played in different views'];
    },
  },
  {
    name: 'no battles: no species, move, encounter table, party or challenger, no encounter ground, and none of the battle features of the format is used',
    run() {
      const problems = [];
      for (const key of ['species', 'moves', 'encounters']) if ((folder.stored[key] ?? []).length > 0) problems.push(`project.json lists ${key}`);
      if (folder.stored.start !== undefined) problems.push('project.json has a starting party');
      if (fresh.party.length !== 0) problems.push(`the game begins with ${fresh.party.length} creatures`);
      for (const name of MAPS) {
        const file = folder.maps[name];
        for (const e of file.entities ?? []) if (e.challenger !== undefined || e.kind === 'creature') problems.push(`${name}: '${e.id}' can fight`);
        if (file.layers.encounters.some(row => !/^0(x\d+)?$/.test(row))) problems.push(`${name}: the encounter layer is not empty`);
      }
      const battle = /^(species|move|encounter|challenger)\.|^step\.battle|^world\.(encounter-zone|start-party)$|^layer\.encounters$|^item\.(tonic|whetstone|lens-filter)$/;
      for (const row of coverageOf(HERE)) if (battle.test(row.id) && row.count > 0) problems.push(`the battle feature ${row.id} is used ${row.count} times`);
      return problems;
    },
  },
  {
    name: 'spanish: every text the game shows has a Spanish line (the gate only refuses stale keys)',
    run: () => missingStrings(project, folder.maps, folder.strings).flatMap(m => m.missing.map(e => `${m.language} lacks ${e.key}`)),
  },
  { name: 'warnings: the studio has nothing to warn about', run: () => warnings(folder.stored, folder.maps).map(w => `${w.path}: ${w.message}`) },
  {
    name: 'region hues: three regions, apart on the wheel, one with an order and a tinted mist',
    run() {
      const regions = MAPS.map(m => folder.maps[m].regions[0]);
      const problems = [];
      for (let i = 0; i < regions.length; i++) for (let j = i + 1; j < regions.length; j++) {
        const d = Math.abs(regions[i].hue - regions[j].hue) % 360;
        if (Math.min(d, 360 - d) < 60) problems.push(`${regions[i].name} and ${regions[j].name} are only ${Math.min(d, 360 - d)} degrees apart`);
      }
      if (!regions.some(r => r.order !== undefined && r.mist !== undefined)) problems.push('no region has both an order and a mist tint');
      return problems;
    },
  },
  {
    name: 'gates: each gate is the only way on, and with all three gone every person, sign, warp and lamp can be reached',
    run() {
      const problems = [];
      const gates = { lowpost: ['ridge-gate', LOWPOST.start, LOWPOST.warp], terraces: ['terrace-gate', [1, TERRACES.warp[1]], TERRACES.eastWarp], stair: ['summit-gate', [1, STAIR.warp[1]], STAIR.summit] };
      for (const [map, [gate, [sx, sy], beyond]] of Object.entries(gates)) {
        if (reach(map, sx, sy).has(beyond.join(','))) problems.push(`${map}: (${beyond.join(', ')}) can be reached with ${gate} shut`);
        if (!reach(map, sx, sy, [gate]).has(beyond.join(','))) problems.push(`${map}: (${beyond.join(', ')}) cannot be reached with ${gate} open`);
      }
      const open = ['ridge-gate', 'terrace-gate', 'summit-gate'];
      const arrivals = { lowpost: [LOWPOST.start], terraces: [], stair: [] };
      for (const m of MAPS) for (const w of fresh.world.maps[m].map.warps ?? []) if (w.to.map !== m) arrivals[w.to.map].push([w.to.x, w.to.y]);
      for (const m of MAPS) {
        const slot = fresh.world.maps[m];
        const can = new Set(arrivals[m].flatMap(([x, y]) => [...reach(m, x, y, open)]));
        const touches = (x, y) => can.has(`${x},${y}`) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => can.has(`${x + dx},${y + dy}`));
        for (const e of slot.entities) if (!touches(Math.floor(e.x), Math.floor(e.y))) problems.push(`${m}: nothing can reach the tile beside '${e.id}'`);
        for (const w of slot.map.warps ?? []) if (!can.has(`${w.x},${w.y}`)) problems.push(`${m}: the warp at (${w.x}, ${w.y}) cannot be reached`);
        if (!can.has(BEACONS[m].join(','))) problems.push(`${m}: the lamp cannot be reached`);
      }
      return problems;
    },
  },
  {
    name: 'finish: the ending comes whether the terrace lamp is lit before the Stair or after it, and every task is done either way',
    run() {
      const problems = [];
      for (const terraceLast of [false, true]) {
        const state = playOut({ terraceLast });
        const label = terraceLast ? 'with the terrace lamp lit last' : 'with the terrace lamp lit before the Stair';
        if (getFlag(state, 'ridge-awake') !== 1) problems.push(`${label}: the ending flag ridge-awake is not set`);
        if (JSON.stringify([...state.progress.done].sort()) !== JSON.stringify([...TASKS].sort())) problems.push(`${label}: the tasks done are ${state.progress.done.join(', ')}`);
        for (const name of MAPS) {
          const least = Math.min(...state.world.maps[name].field.values);
          if (stageOf(least, state.tuning) !== 'metallic') problems.push(`${label}: ${name} is not wholly at the metallic stage`);
        }
      }
      return problems;
    },
  },
  {
    name: 'clues: finding the keeper\'s page opens each lamp post to the Mono stage or beyond, though the parapet hides them from the sight of the ground',
    run() {
      const problems = [];
      const state = standing('lowpost', ...LOWPOST.start);
      const slot = state.world.maps.stair;
      const at = (x, y) => slot.field.values[y * slot.map.width + x];
      for (const lamp of STAIR.lamps) if (stageOf(at(lamp.x, STAIR.postY), state.tuning) !== 'unseen') problems.push(`the post behind ${lamp.id} is already open before the page is found`);
      moveTo(state, 'lowpost', ...LOWPOST.heart);
      if (getFlag(state, 'ledger-found') !== 1) problems.push('the heart of the ring does not give the page');
      for (const lamp of STAIR.lamps) {
        const stage = stageOf(at(lamp.x, STAIR.postY), state.tuning);
        if (!['mono', 'spectrum', 'metallic'].includes(stage)) problems.push(`the post behind ${lamp.id} is at the ${stage} stage after the page is found, not Mono or beyond`);
      }
      return problems;
    },
  },
  {
    name: 'order: the plates and the lamps work in one order only, a wrong strike starts the order again, and the gates open on the right one',
    run() {
      const problems = [];
      const setup = (map, x, y) => standing(map, x, y);
      // The plates: star, bell, leaf. Of the six orders of three, exactly one opens the gate.
      const plates = TERRACES.order.map(id => `plate-${id}`);
      for (const order of orders(plates)) {
        const state = setup('terraces', 10, 6);
        for (const id of order) strike(state, id);
        const right = JSON.stringify(order) === JSON.stringify(plates);
        if ((getFlag(state, 'murals-done') === 1) !== right) problems.push(`terraces: striking ${order.join(', ')} ${right ? 'does not open' : 'opens'} the gate`);
        if (getFlag(state, 'murals-done') === 1 && !state.progress.hidden.some(e => e.id === 'terrace-gate')) problems.push('terraces: the gate is not hidden by the right order');
      }
      // The lamps, by the bars on their posts.
      const byBars = [...STAIR.lamps].sort((a, b) => a.bars - b.bars).map(l => l.id);
      for (const order of orders(byBars)) {
        const state = setup('stair', 10, 9);
        for (const id of order) strike(state, id);
        const right = JSON.stringify(order) === JSON.stringify(byBars);
        if ((getFlag(state, 'lamps') === 3) !== right) problems.push(`stair: lighting ${order.join(', ')} ${right ? 'does not light' : 'lights'} the stair`);
        if (right && !state.progress.hidden.some(e => e.id === 'summit-gate')) problems.push('stair: the summit gate is not hidden by the right order');
      }
      // A wrong strike in the middle starts the order again.
      const state = setup('stair', 10, 9);
      strike(state, byBars[0]);
      strike(state, byBars[2]);
      if (getFlag(state, 'lamps') !== 0) problems.push(`stair: a lamp out of order leaves the count at ${getFlag(state, 'lamps')}, not 0`);
      return problems;
    },
  },
  {
    name: 'above: the ring of stones is whole but for one gap, equally far from its heart, made of scree, and read from above; the heart is plain ground',
    run() {
      const problems = [];
      const map = fresh.world.maps.lowpost.map;
      const ring = ringTiles();
      const [cx, cy] = LOWPOST.heart;
      const scree = (x, y) => map.kinds[map.tiles[y * map.width + x]].key === 'scree';
      for (const [x, y] of ring) {
        const d = Math.hypot(x - cx, y - cy);
        if (Math.abs(d - LOWPOST.radius) > 0.5) problems.push(`the ring tile (${x}, ${y}) is ${d.toFixed(2)} from the heart`);
        if (!scree(x, y)) problems.push(`the ring tile (${x}, ${y}) is not scree`);
      }
      if (ring.length < 14) problems.push(`the ring has only ${ring.length} tiles`);
      if (scree(...LOWPOST.gap)) problems.push('the gap in the ring is scree');
      if (scree(cx, cy)) problems.push('the heart of the ring is scree, so it shows from the ground');
      let scattered = 0;
      for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (scree(x, y) && !ring.some(([rx, ry]) => rx === x && ry === y)) scattered++;
      if (scattered !== 0) problems.push(`${scattered} scree tiles lie outside the ring, so the ring is not the one pattern of scree`);
      const event = project.events.find(e => e.id === 'ring-heart');
      if (event.trigger.x !== cx || event.trigger.y !== cy) problems.push('the keeper\'s page is not at the heart of the ring');
      return problems;
    },
  },
  {
    name: 'on the ground: the three murals share one top and have three different faces, each is read in first person from in front of its plate, and the chase figure stands over it',
    run() {
      const problems = [];
      const cells = new Map(folder.stored.tilesets[0].atlas.kinds.map(k => [k.key, k]));
      const kinds = TERRACES.murals.map(m => cells.get(`mural-${m.id}`));
      if (new Set(kinds.map(k => k.cell)).size !== 1) problems.push('the three murals do not share one top cell, so from above they differ');
      if (new Set(kinds.map(k => k.face)).size !== 3) problems.push('the three murals do not have three different face cells');
      for (const m of TERRACES.murals) {
        const fp = visibleFirstPerson(standing('terraces', m.x, TERRACES.plateY + 1), 320, 200).columns[160];
        if (!(fp?.x === m.x && fp.y === TERRACES.wallY)) problems.push(`from in front of the ${m.id} plate a first-person eye ends on (${fp?.x}, ${fp?.y}), not on its mural`);
        // In chase the figure drawn on the player stands in the line of the picture, and the picture is no wider than it.
        const seen = visibleChase(standing('terraces', m.x, TERRACES.plateY + 1), 320, 200);
        const columns = seen.columns.flatMap((t, i) => (t?.x === m.x && t.y === TERRACES.wallY ? [i] : []));
        if (!seen.figure || columns.length === 0 || columns.some(c => c < seen.figure.x0 || c > seen.figure.x1)) problems.push(`from in front of the ${m.id} plate the figure of the chase camera does not stand over its mural`);
        const plate = fresh.world.maps.terraces.entities.find(e => e.id === `plate-${m.id}`);
        if (Math.floor(plate?.x) !== m.x || Math.floor(plate.y) !== TERRACES.plateY) problems.push(`the ${m.id} plate is not in front of its mural`);
      }
      return problems;
    },
  },
  {
    name: 'chase: the parapet stops a first-person eye and not the chase camera, so only the chase camera reads the bars on the posts',
    run() {
      const problems = [];
      const stairMap = fresh.world.maps.stair.map;
      const height = wallHeightAt(stairMap, 3, STAIR.parapetY);
      if (!(height > HEIGHTS.eye && height < CHASE_EYE)) problems.push(`the parapet is ${height} tiles tall; it must stand between the eye (${HEIGHTS.eye}) and the chase camera (${CHASE_EYE})`);
      if (!stopsSight(stairMap, 3, STAIR.parapetY, HEIGHTS.eye) || stopsSight(stairMap, 3, STAIR.parapetY, CHASE_EYE)) problems.push('the parapet does not stop the eye alone');
      const cells = new Map(folder.stored.tilesets[0].atlas.kinds.map(k => [k.key, k]));
      const posts = ['post-i', 'post-ii', 'post-iii'].map(k => cells.get(k));
      if (new Set(posts.map(p => p.cell)).size !== 1 || new Set(posts.map(p => p.face)).size !== 3) problems.push('the posts do not share one top and have three faces');
      for (const lamp of STAIR.lamps) {
        const fp = visibleFirstPerson(standing('stair', lamp.x, STAIR.lampY + 1), 320, 200).columns[160];
        const chase = visibleChase(standing('stair', lamp.x, STAIR.lampY + 1), 320, 200).columns[160];
        if (!(fp?.x === lamp.x && fp.y === STAIR.parapetY)) problems.push(`from before ${lamp.id} the first-person eye ends on (${fp?.x}, ${fp?.y}), not on the parapet`);
        if (!(chase?.x === lamp.x && chase.y === STAIR.postY)) problems.push(`from before ${lamp.id} the chase camera ends on (${chase?.x}, ${chase?.y}), not on its post`);
        const post = stairMap.kinds[stairMap.tiles[STAIR.postY * stairMap.width + lamp.x]].key;
        if (post !== { 1: 'post-i', 2: 'post-ii', 3: 'post-iii' }[lamp.bars]) problems.push(`the post behind ${lamp.id} is ${post}, not the one with ${lamp.bars} bars`);
      }
      // The bars are in the top of a face two tiles tall: that top stands above the head of the figure drawn on the player.
      const postHeight = wallHeightAt(stairMap, STAIR.lamps[0].x, STAIR.postY);
      if (postHeight < 2) problems.push(`the posts are ${postHeight} tiles tall; the bars need two tiles to stand above the figure`);
      for (const lamp of STAIR.lamps) {
        const seen = visibleChase(standing('stair', lamp.x, STAIR.lampY + 1), 320, 200);
        const column = seen.columns.findIndex((t, i) => i === 160 && t?.x === lamp.x && t.y === STAIR.postY);
        if (column < 0 || !seen.figure) { problems.push(`from before ${lamp.id} the chase camera has no post and figure to compare`); continue; }
        const top = 100 + seen.camera.shift - ((postHeight - seen.camera.eye.height) * 200) / seen.wallDepth[160];
        if (!(top < seen.figure.y0 - 20)) problems.push(`from before ${lamp.id} the top of its post (row ${top.toFixed(0)}) does not stand clear above the figure's head (row ${seen.figure.y0}), so the bars are hidden`);
      }
      if (new Set(STAIR.lamps.map(l => l.bars)).size !== 3) problems.push('two posts have the same number of bars');
      return problems;
    },
  },
];

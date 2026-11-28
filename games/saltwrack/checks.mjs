// The checks Saltwrack declares, which `node tools/frontier.mjs test saltwrack` runs after the standard ones
// (tools/game-test.mjs). Each is { name, run() } and run() returns a sentence per problem, or nothing.
//
// They hold the game to what its README promises: all three recordings play to the same ending, the Spanish is
// complete, the project has no studio warning, the gate on the strand really is a gate, every thing on a map can
// be reached, and each of the three view-specific details really is there in the geometry.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootProject } from '../../src/engine/index.ts';
import { missingStrings } from '../../src/content/strings.ts';
import { createCreature } from '../../src/rules/creature.ts';
import { hueNear, readyToChange } from '../../src/rules/growth.ts';
import { visibleChase, visibleFirstPerson } from '../../src/render/visible.ts';
import { stageOf } from '../../src/reveal/reveal.ts';
import { getFlag } from '../../src/sim/flags.ts';
import { switchMap } from '../../src/sim/maps.ts';
import { replay } from '../../src/sim/replay.ts';
import { warnings } from '../../src/studio/problems.ts';
import { attunementAll } from '../../src/world/attunement.ts';
import { blockedByEntity } from '../../src/world/entities.ts';
import { HEIGHTS, canStepTo, stopsSight, wallHeightAt } from '../../src/world/heights.ts';
import { inBounds, solidAt } from '../../src/world/map.ts';
import { readProjectFolder } from '../../tools/project.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const folder = readProjectFolder(HERE);
const { project, state: fresh } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });

/** Recordings, by file, with the view each one is played in. */
const RECORDINGS = { 'playthrough.json': 'topdown', 'playthrough-chase.json': 'chase', 'playthrough-firstperson.json': 'firstperson' };
const TASKS = ['tally-the-strand', 'rake-the-saltpans', 'light-the-sea-mark'];
const MAPS = ['strand', 'saltpans', 'headland'];
const BEACONS = { saltpans: [10, 2], headland: [15, 11] };
const CHASE_EYE = 0.9; // the height of the chase camera at full boom (CHASE.height in src/render/chase.ts)
const NORTH = -Math.PI / 2;

const played = new Map();
const play = file => {
  if (!played.has(file)) played.set(file, replay(project, JSON.parse(readFileSync(join(HERE, 'recordings', file), 'utf8')), folder.maps));
  return played.get(file);
};

/** A fresh game with the player standing in the middle of tile (x, y) of a map, facing north. */
function standing(map, x, y) {
  const { state } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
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
  if (getFlag(state, 'coast-awake') !== 1) say('the ending flag coast-awake is not set');
  if (state.progress.runner.script !== null || state.battle !== null) say('a script or a battle is still running at the end');
  for (const f of ['ketta-beaten', 'orrin-beaten', 'key-given', 'sluice-open', 'pans-lit', 'head-lit', 'gauge-read', 'line-read', 'stake-a', 'stake-b', 'stake-c']) if (getFlag(state, f) !== 1) say(`the flag ${f} is not set`);
  if (getFlag(state, 'tally') !== 3) say(`the tally counter is ${getFlag(state, 'tally')}, not 3`);
  for (const name of MAPS) {
    const slot = state.world.maps[name];
    if (slot === undefined) { say(`the world has no map ${name}`); continue; }
    const least = Math.min(...slot.field.values);
    if (stageOf(least, state.tuning) !== 'metallic') say(`${name} is not wholly at the metallic stage (its least tile is ${least.toFixed(3)})`);
    if (name in BEACONS) {
      const [bx, by] = BEACONS[name];
      if (!slot.litBeacons.has(by * slot.map.width + bx)) say(`the beacon at (${bx}, ${by}) of ${name} is not lit`);
    }
  }
  const inventory = state.progress.inventory;
  if ((inventory['barnacle-stone'] ?? 0) < 1) say('the barnacle stone at the end of the sandbar was not found');
  if ((inventory['brine-tonic'] ?? 0) < 1) say('the tonic at the end of the Heron planks was not found');
  if ((inventory['sluice-key'] ?? 0) !== 0) say('the sluice key was not used up at the sluice');
  const outcomes = new Set(state.events.filter(e => e.type === 'battle-ended').map(e => e.outcome));
  for (const o of ['won', 'captured']) if (!outcomes.has(o)) say(`no battle ended '${o}' (${[...outcomes].join(', ')})`);
  if (!state.events.some(e => e.type === 'battle-started' && e.kind === 'trainer')) say('no trainer battle was fought');
  if (state.party.length < 3) say(`only ${state.party.length} creatures were carried`);
  const gleams = state.events.filter(e => e.type === 'beacon-lit').length;
  if (gleams !== 2) say(`${gleams} beacons were lit, not 2`);
  return problems;
});

export const checks = [
  { name: 'ending: all three recordings play to the end: every task done, the ending set, every map at the metallic stage, both beacons lit', run: ends },
  {
    name: 'recordings: one whole game in each view, and they are three different digests',
    run() {
      const digests = Object.keys(RECORDINGS).map(f => play(f).digest);
      return new Set(digests).size === digests.length ? [] : ['two of the recordings end on the same digest, so they are not played in different views'];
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
    name: 'growth: Skerrel becomes Skerrion, and a region of its hue exists to be attuned to',
    run() {
      const skerrel = project.species.find(s => s.id === 'skerrel');
      const problems = [];
      if (skerrel?.becomes?.species !== 'skerrion') problems.push('skerrel does not become skerrion');
      const regions = attunementAll(fresh.world.maps.strand.map, fresh.field, fresh.tuning).map(a => ({ hue: fresh.world.maps.strand.map.regionTable[a.region].hue, shares: a.shares }));
      if (!hueNear(regions[0].hue, skerrel.hue)) problems.push('the strand is not a region of Skerrel\'s hue, so its growth could never be reached');
      // At the end of the game every tile is at the metallic stage, so a level-16 Skerrel is ready (the rules' answer; src/sim/growth.ts applies it in play).
      const { state } = play('playthrough.json');
      const end = attunementAll(state.world.maps.strand.map, state.world.maps.strand.field, state.tuning).map(a => ({ hue: state.world.maps.strand.map.regionTable[a.region].hue, shares: a.shares }));
      const grown = readyToChange(createCreature(skerrel, 16, 1, state.battleData.moves), skerrel, end);
      if (!grown.ready) problems.push(`a level-16 skerrel is not ready to change at the end: ${grown.reason}`);
      return problems;
    },
  },
  {
    name: 'gate: the strand\'s sluice is the only way east, and every person, sign, warp and beacon can be reached once it is open',
    run() {
      const problems = [];
      const start = fresh.world.maps.strand;
      const [sx, sy] = [folder.stored.world.start.x, folder.stored.world.start.y];
      const warp = start.map.warps[0];
      if (reach('strand', sx, sy).has(`${warp.x},${warp.y}`)) problems.push('the warp east can be reached with the sluice shut');
      const arrivals = { strand: [[sx, sy]], saltpans: [], headland: [] };
      for (const m of MAPS) for (const w of fresh.world.maps[m].map.warps ?? []) arrivals[w.to.map].push([w.to.x, w.to.y]);
      for (const m of MAPS) {
        const slot = fresh.world.maps[m];
        const can = new Set(arrivals[m].flatMap(([x, y]) => [...reach(m, x, y, ['sluice'])]));
        const touches = (x, y) => can.has(`${x},${y}`) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => can.has(`${x + dx},${y + dy}`));
        for (const e of slot.entities) if (!touches(Math.floor(e.x), Math.floor(e.y))) problems.push(`${m}: nothing can reach the tile beside '${e.id}'`);
        for (const w of slot.map.warps ?? []) if (!can.has(`${w.x},${w.y}`)) problems.push(`${m}: the warp at (${w.x}, ${w.y}) cannot be reached`);
        if (m in BEACONS && !can.has(BEACONS[m].join(','))) problems.push(`${m}: the beacon cannot be reached`);
      }
      return problems;
    },
  },
  {
    name: 'heights: a low sea-wall is seen over from the ground (half a tile), as is the shorter gauge stake',
    run() {
      const strand = fresh.world.maps.strand.map;
      const pans = fresh.world.maps.saltpans.map;
      const problems = [];
      if (stopsSight(strand, 15, 7, HEIGHTS.eye)) problems.push('the low sea-wall on the strand stops the eye');
      if (stopsSight(pans, 5, 11, HEIGHTS.eye) || stopsSight(pans, 11, 11, HEIGHTS.eye)) problems.push('a short gauge stake stops the eye');
      return problems;
    },
  },
  {
    name: 'above: the sandbar forks, one fork ends in the stone and the other ends in nothing, and the stone is reached by one road only',
    run() {
      const problems = [];
      const can = reach('strand', 4, 6);
      for (const tile of ['13,2', '9,0', '9,1']) if (!can.has(tile)) problems.push(`the sandbar tile ${tile} cannot be reached`);
      const open = (x, y) => can.has(`${x},${y}`);
      const spur = [...can].map(t => t.split(',').map(Number)).filter(([, y]) => y <= 5);
      const degree = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(x + dx, y + dy)).length;
      const tips = spur.filter(([x, y]) => degree(x, y) === 1);
      const sorted = tips.map(t => t.join(',')).sort().join(' ');
      if (sorted !== '13,2 9,0') problems.push(`the sandbar should have exactly two tips, (13, 2) and (9, 0), and has ${sorted}`);
      return problems;
    },
  },
  {
    name: 'first person: the gauge\'s tall stake stops the eye and its short stakes are seen over, so only from the ground can they be told apart',
    run() {
      const problems = [];
      const pans = fresh.world.maps.saltpans.map;
      if (!stopsSight(pans, 8, 11, HEIGHTS.eye)) problems.push('the tall gauge stake does not stop the eye');
      const centre = (x, y) => visibleFirstPerson(standing('saltpans', x, y), 320, 200).columns[160];
      const tall = centre(8, 12);
      const short = centre(5, 12);
      if (!(tall?.x === 8 && tall.y === 11)) problems.push(`from the foot of the tall stake the eye ends on (${tall?.x}, ${tall?.y}), not on the stake (8, 11)`);
      if (!(short && short.x === 5 && short.y < 11)) problems.push(`from the foot of a short stake the eye ends on (${short?.x}, ${short?.y}); it should see over the stake`);
      const event = project.events.find(e => e.id === 'gauge-true');
      if (event.trigger.x !== 8 || event.trigger.y !== 12) problems.push('the gauge reward is not at the foot of the tall stake, (8, 12)');
      return problems;
    },
  },
  {
    name: 'chase: on the line of the planks the Heron Post rises above the player\'s own figure like a hat, and two tiles off the line it stands beside it',
    run() {
      const problems = [];
      const post = fresh.world.maps.headland.map;
      const height = wallHeightAt(post, 12, 6);
      // Where the post sits in a 320 by 200 chase frame: the columns it fills, and the row its top is drawn on.
      const where = (x, y) => {
        const seen = visibleChase(standing('headland', x, y), 320, 200);
        const columns = seen.columns.flatMap((t, i) => (t?.x === 12 && t.y === 6 ? [i] : []));
        const horizon = 100 + seen.camera.shift;
        const top = columns.length === 0 ? null : horizon - ((height - seen.camera.eye.height) * 200) / seen.wallDepth[columns[0]];
        return { figure: seen.figure, columns, top };
      };
      const on = where(12, 10);
      const off = where(10, 10);
      if (!on.figure) return ['the chase camera draws no figure on the line'];
      if (!on.columns.includes(160)) problems.push('from the line the post is not in the middle of the picture, where the figure stands');
      if (on.columns.length === 0 || on.columns.some(c => c < on.figure.x0 || c > on.figure.x1)) problems.push('from the line the post is wider than the figure, not behind it');
      if (on.top === null || !(on.top < on.figure.y0)) problems.push(`from the line the post's top (row ${on.top}) is not above the figure's head (row ${on.figure.y0})`);
      if (off.columns.includes(160) || off.columns.some(c => c < 160)) problems.push('two tiles off the line the post is still over the figure, not beside it');
      if (!stopsSight(post, 12, 6, HEIGHTS.eye) || !stopsSight(post, 12, 6, CHASE_EYE)) problems.push('the Heron Post does not stand taller than both eyes');
      const event = project.events.find(e => e.id === 'heron-line');
      if (event.trigger.x !== 12 || event.trigger.y !== 7) problems.push('the Heron Line reward is not at the end of the planks, (12, 7)');
      return problems;
    },
  },
];

// The checks Tickwood declares, which `node tools/frontier.mjs test tickwood` runs after the standard ones
// (tools/game-test.mjs). Each is { name, run() } and run() returns a sentence per problem, or nothing.
//
//   build      the project, maps and both translations match a fresh run of build/build.mjs
//   art        the tileset image matches a fresh run of build/draw-tiles.mjs
//   ending     every recording reaches the ending: every task done, every shrine open, every beacon lit, every map at
//              the metallic stage, in the view the file is named for, with the same flags from all three
//   features   the README's feature table lists exactly the features the game uses (tools/coverage.mjs), each present
//              in the data and each with a file that exists and a key that is in it
//   shrines    the three shrines open on exactly their code, and can be found by trying: from every setting of the dials
//              a few strikes of the gong find the code
//   views      what each shrine's README says about the three views is true of the data: the sight the engine gives a
//              first-person eye and a chase camera, the plan window, and the drawings of the stones

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRecording, replay } from '../../src/sim/replay.ts';
import { stageOf } from '../../src/reveal/reveal.ts';
import { bootProject } from '../../src/runtime/boot.ts';
import { cameraOrigin } from '../../src/render/camera.ts';
import { chaseCamera } from '../../src/render/chase.ts';
import { getFlag } from '../../src/sim/flags.ts';
import { switchMap } from '../../src/sim/maps.ts';
import { runEntityScript } from '../../src/sim/script.ts';
import { IDLE } from '../../src/sim/state.ts';
import { step } from '../../src/sim/step.ts';
import { HEIGHTS, levelAt, stopsSight, wallHeightAt } from '../../src/world/heights.ts';
import { solidAt } from '../../src/world/map.ts';
import { visibleTiles } from '../../src/world/sight.ts';
import { catalog, coverageOf } from '../../tools/coverage.mjs';
import { readProjectFolder } from '../../tools/project.mjs';
import { EYE, PLAN, SHOULDER } from './build/layout.mjs';
import { reachable } from './build/paint.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Runs a script of this game's build/ with --check and turns a non-zero exit into its message. */
const script = file => () => {
  const run = spawnSync(process.execPath, [join(HERE, 'build', file), '--check'], { encoding: 'utf8' });
  if (run.status === 0) return [];
  return (run.stdout + run.stderr).split('\n').map(l => l.trim()).filter(l => l && !/ExperimentalWarning|--trace-warnings/.test(l));
};

const folder = () => {
  const f = readProjectFolder(HERE);
  if (f.problems.length > 0) throw new Error(f.problems.map(p => `${p.path}: ${p.message}`).join('\n'));
  return { ...f, ...bootProject(f.stored, { maps: f.maps, atlases: f.atlases, strings: f.strings }) };
};

const RECORDINGS = { topdown: 'playthrough.json', chase: 'playthrough-chase.json', firstperson: 'playthrough-firstperson.json' };

// ---- The ending, from every view -------------------------------------------------------------------------------------

function ending() {
  const g = folder();
  const problems = [];
  const flagsOf = {};
  const digests = new Set();
  for (const [view, file] of Object.entries(RECORDINGS)) {
    const path = join(HERE, 'recordings', file);
    if (!existsSync(path)) {
      problems.push(`recordings/${file} is missing`);
      continue;
    }
    const recording = JSON.parse(readFileSync(path, 'utf8'));
    problems.push(...checkRecording(recording).map(p => `${file}: ${p}`));
    const { state } = replay(g.project, recording, g.maps);
    const at = `${file}`;
    if (state.view !== view) problems.push(`${at}: the game ended in ${state.view}, not ${view}`);
    const tasks = g.project.tasks.map(t => t.id);
    const missing = tasks.filter(id => !state.progress.done.includes(id));
    if (missing.length > 0) problems.push(`${at}: tasks not done: ${missing.join(', ')}`);
    if (getFlag(state, 'journey-complete') !== 1) problems.push(`${at}: the closing passage was not spoken`);
    for (const shrine of ['plan', 'shoulder', 'eye']) if (getFlag(state, `${shrine}-solved`) !== 1) problems.push(`${at}: the ${shrine} shrine is not open`);
    if (getFlag(state, 'gate-open') !== 1) problems.push(`${at}: the gate is not open`);
    if (state.progress.runner.script !== null || state.battle !== null) problems.push(`${at}: something is still running`);
    if (Object.keys(state.world.maps).sort().join() !== [...g.project.world.maps].sort().join()) problems.push(`${at}: not every map was visited`);
    for (const [name, slot] of Object.entries(state.world.maps)) {
      const least = Math.min(...slot.field.values);
      if (stageOf(least, state.tuning) !== 'metallic') problems.push(`${at}: ${name} is not at the metallic stage everywhere (the least is ${least.toFixed(3)})`);
      slot.map.tiles.forEach((kind, i) => {
        if (slot.map.kinds[kind].key === 'beacon' && !slot.litBeacons.has(i)) problems.push(`${at}: the beacon at (${i % slot.map.width}, ${Math.floor(i / slot.map.width)}) of ${name} is not lit`);
      });
    }
    flagsOf[view] = Object.entries(state.progress.flags).filter(([, v]) => v !== 0).map(([k]) => k).sort().join(' ');
    digests.add(recording.digest);
  }
  if (new Set(Object.values(flagsOf)).size > 1) problems.push(`the three playthroughs end with different flags: ${JSON.stringify(flagsOf)}`);
  if (digests.size !== Object.keys(RECORDINGS).length) problems.push('two of the three recordings have the same digest');
  return problems;
}

// ---- The feature table -------------------------------------------------------------------------------------------------

/** Features a game cannot use together with one it does: a world is authored or generated, and the reveal's detail is dither or the default blend. */
const ALTERNATIVES = ['world.generated', 'reveal.detail-blend'];

/** The rows of the table under a heading of the README: their cells. */
function tableRows(text, heading) {
  const start = text.indexOf(`\n## ${heading}`);
  if (start < 0) return null;
  const rest = text.slice(start + 1).split('\n').slice(1);
  const rows = [];
  for (const line of rest) {
    if (line.startsWith('## ')) break;
    if (!line.startsWith('|') || /^\|[\s|:-]+\|?$/.test(line)) continue;
    rows.push(line.split('|').slice(1, -1).map(c => c.trim()));
  }
  return rows.slice(1);
}

const ticks = cell => [...cell.matchAll(/`([^`]+)`/g)].map(m => m[1]);

function features() {
  const problems = [];
  const text = readFileSync(join(HERE, 'README.md'), 'utf8');
  const rows = tableRows(text, 'The feature table');
  const unusedRows = tableRows(text, 'Features the format has that this game cannot use');
  if (rows === null || unusedRows === null) return ['README.md needs the sections "The feature table" and "Features the format has that this game cannot use"'];
  const ids = catalog().map(f => f.id);
  const used = new Map(coverageOf(HERE).map(r => [r.id, r.count]));
  const listed = new Set();
  for (const cells of rows) {
    const [name, coverage, , where] = cells;
    if (cells.length !== 4) {
      problems.push(`the feature table has a row of ${cells.length} cells, not four: ${cells[0]}`);
      continue;
    }
    const wanted = ticks(coverage);
    if (wanted.length === 0) problems.push(`the row '${name}' names no feature id`);
    for (const id of wanted) {
      if (!ids.includes(id)) problems.push(`the row '${name}' names '${id}', which is not a feature of the format (frontier coverage lists them)`);
      else if ((used.get(id) ?? 0) === 0) problems.push(`the row '${name}' says the game uses ${id}, and it does not`);
      if (listed.has(id)) problems.push(`${id} is listed twice`);
      listed.add(id);
    }
    const tokens = ticks(where);
    const files = tokens.filter(t => /\.(json|mjs|png|md)$/.test(t) || t.includes('/'));
    const keys = tokens.filter(t => !files.includes(t));
    for (const file of files) {
      if (file.includes('*')) {
        if (!existsSync(join(HERE, dirname(file)))) problems.push(`the row '${name}' names ${file}, whose folder does not exist`);
      } else if (!existsSync(join(HERE, file))) problems.push(`the row '${name}' names ${file}, which does not exist`);
    }
    const jsons = files.filter(f => f.endsWith('.json') && !f.includes('*')).map(f => readFileSync(join(HERE, f), 'utf8'));
    const globbed = files.filter(f => f.includes('*')).flatMap(f => ['hollow', 'plan-court', 'shoulder-garden', 'eye-halls', 'escapement'].map(m => readFileSync(join(HERE, f.replace('*', m)), 'utf8')));
    for (const key of keys) {
      const last = key.split('.').pop().replace(/\[.*\]$/, '');
      if (jsons.length + globbed.length > 0 && ![...jsons, ...globbed].some(t => t.includes(`"${last}"`))) problems.push(`the row '${name}' names the key ${key}, and '${last}' is in none of its files`);
    }
  }
  for (const id of ids) if ((used.get(id) ?? 0) > 0 && !listed.has(id)) problems.push(`${id} is used and the feature table does not list it`);
  const unusedListed = new Set(unusedRows.flatMap(cells => ticks(cells[0] ?? '')));
  for (const id of ids) if ((used.get(id) ?? 0) === 0 && !unusedListed.has(id)) problems.push(`${id} is not used, and the README does not say why`);
  for (const id of unusedListed) if (!ids.includes(id) || (used.get(id) ?? 0) > 0) problems.push(`the README says ${id} is not used, and it is`);
  for (const id of ALTERNATIVES) if (!unusedListed.has(id)) problems.push(`${id} should be in the list of features this game cannot use`);
  return problems;
}

// ---- The shrines -------------------------------------------------------------------------------------------------------

const SHRINES = [
  { name: 'plan', map: 'plan-court', code: PLAN.code, from: PLAN.dials[0] },
  { name: 'shoulder', map: 'shoulder-garden', code: SHOULDER.code, from: SHOULDER.dials[0] },
  { name: 'eye', map: 'eye-halls', code: EYE.code, from: EYE.dials[0] },
];

/** A game standing at a dial of a shrine, with the dials and gong of the shrine ready to be struck. */
function atShrine(g, shrine) {
  const { state } = bootProject(g.stored, { maps: g.maps, atlases: g.atlases, strings: g.strings });
  switchMap(state, shrine.map, shrine.from[0], shrine.from[1] + 1);
  return state;
}

/** Strikes an entity and lets its words be read, until nothing is running. */
function strike(state, id) {
  runEntityScript(state, id);
  for (let i = 0; i < 40 && state.progress.runner.script !== null; i++) step(state, { ...IDLE, confirm: true }, 1 / 60);
  state.events.length = 0;
}

function shrines() {
  const g = folder();
  const problems = [];
  for (const shrine of SHRINES) {
    const { name, code } = shrine;
    const set = (state, combo) => combo.forEach((n, i) => (state.progress.flags[`${name}-d${i + 1}`] = n));
    // Every setting of the three dials: the gong counts the dials that are right, and the seal opens on all three.
    for (let n = 0; n < 27; n++) {
      const combo = [1 + (n % 3), 1 + (Math.floor(n / 3) % 3), 1 + Math.floor(n / 9)];
      const state = atShrine(g, shrine);
      set(state, combo);
      strike(state, `${name}-gong`);
      const right = combo.filter((v, i) => v === code[i]).length;
      if (getFlag(state, `${name}-hits`) !== right) problems.push(`${name}: dials ${combo} ring ${getFlag(state, `${name}-hits`)} notes, not ${right}`);
      if ((getFlag(state, `${name}-solved`) === 1) !== (right === 3)) problems.push(`${name}: dials ${combo} ${right === 3 ? 'do not open' : 'open'} the seal`);
    }
    // A dial goes round: one, two, three, one.
    const state = atShrine(g, shrine);
    const seen = [];
    for (let i = 0; i < 4; i++) {
      strike(state, `${name}-dial-1`);
      seen.push(getFlag(state, `${name}-d1`));
    }
    if (seen.join() !== '2,3,1,2') problems.push(`${name}: a dial shows ${seen} on four turns, not 2,3,1,2`);
    // Found by trying, from any setting: strike, then turn each dial to its next number and strike, keeping what rang truer.
    for (let n = 0; n < 27; n++) {
      const combo = [1 + (n % 3), 1 + (Math.floor(n / 3) % 3), 1 + Math.floor(n / 9)];
      const s = atShrine(g, shrine);
      set(s, combo);
      let strikes = 0;
      const ring = () => {
        strike(s, `${name}-gong`);
        strikes++;
        return getFlag(s, `${name}-hits`);
      };
      const turnTo = (i, v) => {
        for (let k = 0; k < 3 && getFlag(s, `${name}-d${i}`) !== v; k++) strike(s, `${name}-dial-${i}`);
      };
      let best = ring();
      for (let i = 1; i <= 3 && getFlag(s, `${name}-solved`) !== 1; i++) {
        const was = getFlag(s, `${name}-d${i}`);
        const to = (was % 3) + 1;
        turnTo(i, to);
        const h = ring();
        if (getFlag(s, `${name}-solved`) === 1) break;
        if (h > best) best = h;
        else if (h < best) {
          turnTo(i, was);
          ring();
        } else {
          turnTo(i, [1, 2, 3].find(v => v !== was && v !== to));
          best = ring();
        }
      }
      if (getFlag(s, `${name}-solved`) !== 1) problems.push(`${name}: trying from ${combo} did not open the seal`);
      if (strikes > 8) problems.push(`${name}: trying from ${combo} took ${strikes} strikes of the gong`);
    }
  }
  return problems;
}

// ---- The three views ---------------------------------------------------------------------------------------------------

/** Whether an eye at `from` (world tiles) at height `eye` sees the middle of tile (tx, ty): no tile between stops its sight. */
function sees(map, from, eye, tx, ty) {
  const [fx, fy] = from;
  const [cx, cy] = [tx + 0.5, ty + 0.5];
  const length = Math.hypot(cx - fx, cy - fy);
  const n = Math.max(2, Math.ceil(length / 0.02));
  for (let i = 1; i < n; i++) {
    const x = Math.floor(fx + ((cx - fx) * i) / n);
    const y = Math.floor(fy + ((cy - fy) * i) / n);
    if ((x === tx && y === ty) || (x === Math.floor(fx) && y === Math.floor(fy))) continue;
    if (stopsSight(map, x, y, eye)) return false;
  }
  return true;
}

/** The tiles a walker can reach on a map from where the player arrives, with the entities that block. */
function walkable(g, state, name, from) {
  const slot = state.world.maps[name];
  const file = g.maps[name];
  const blocking = (file.entities ?? []).filter(e => e.blocks ?? e.kind !== 'item');
  return [...reachable(slot.map, name, file.warps ?? [], from[0], from[1], blocking)].map(k => k.split(',').map(Number));
}

function views() {
  const g = folder();
  const problems = [];
  const state0 = bootProject(g.stored, { maps: g.maps, atlases: g.atlases, strings: g.strings }).state;
  const eyes = { firstperson: HEIGHTS.eye, chase: 0.5 + (0.9 - HEIGHTS.eye) };

  // The Plan Court: no walker, in either ground view, sees a cairn; the plan window from the walkway holds every room.
  {
    const slot = state0.world.maps['plan-court'];
    const cairns = PLAN.cairns.flat();
    PLAN.cairns.forEach((room, i) => {
      if (room.length !== PLAN.code[i]) problems.push(`plan: room ${i + 1} holds ${room.length} cairns, and the code says ${PLAN.code[i]}`);
    });
    const tiles = walkable(g, state0, 'plan-court', PLAN.arrive);
    for (const [x, y] of tiles) {
      for (const [view, eye] of Object.entries(eyes)) for (const [cx, cy] of cairns) if (sees(slot.map, [x + 0.5, y + 0.5], eye, cx, cy)) problems.push(`plan: the ${view} eye on (${x}, ${y}) sees the cairn at (${cx}, ${cy})`);
      const sight = visibleTiles(slot.map, x, y, 24);
      if (cairns.some(([cx, cy]) => sight.includes(cy * slot.map.width + cx))) problems.push(`plan: the sight of (${x}, ${y}) holds a cairn`);
    }
    for (const [cx, cy] of cairns) if (tiles.some(([x, y]) => x === cx && y === cy)) problems.push(`plan: a walker can stand on the cairn at (${cx}, ${cy}), or inside a room`);
    const state = bootProject(g.stored, { maps: g.maps, atlases: g.atlases, strings: g.strings }).state;
    switchMap(state, 'plan-court', 14, PLAN.walkY);
    const { left, top } = cameraOrigin(state, 240, 160, 16);
    for (const [cx, cy] of cairns) if (cx < Math.floor(left) || cx >= left + 15 || cy < Math.floor(top) || cy >= top + 10) problems.push(`plan: the cairn at (${cx}, ${cy}) is outside the plan window from the walkway`);
  }

  // The Shoulder Garden: the rail stops a first-person eye and not the chase camera's, and the chase camera has room behind the plate.
  {
    const slot = state0.world.maps['shoulder-garden'];
    const tablets = SHOULDER.tablets;
    const tiles = walkable(g, state0, 'shoulder-garden', SHOULDER.arrive);
    for (const [x, y] of tiles) for (const [tx, ty] of tablets) if (sees(slot.map, [x + 0.5, y + 0.5], eyes.firstperson, tx, ty)) problems.push(`shoulder: a first-person eye on (${x}, ${y}) sees the tablet at (${tx}, ${ty})`);
    const state = bootProject(g.stored, { maps: g.maps, atlases: g.atlases, strings: g.strings }).state;
    switchMap(state, 'shoulder-garden', SHOULDER.stone[0], SHOULDER.stone[1], 'north');
    const camera = chaseCamera(state, {}, 200);
    if (camera.back < 2.19 || camera.eye.height < 0.89) problems.push(`shoulder: on the plate the chase camera stands back ${camera.back.toFixed(2)} at ${camera.eye.height.toFixed(2)}, not 2.2 at 0.9`);
    for (const [tx, ty] of tablets) {
      if (!sees(slot.map, [camera.eye.x, camera.eye.y], camera.eye.height, tx, ty)) problems.push(`shoulder: the chase camera on the plate does not see the tablet at (${tx}, ${ty})`);
      if (sees(slot.map, [SHOULDER.stone[0] + 0.5, SHOULDER.stone[1] + 0.5], eyes.firstperson, tx, ty)) problems.push(`shoulder: a first-person eye on the plate sees the tablet at (${tx}, ${ty})`);
      if (Math.abs(tx - SHOULDER.stone[0]) < 2) problems.push(`shoulder: the tablet at (${tx}, ${ty}) lies behind the player's own figure from the plate`);
      if (wallHeightAt(slot.map, tx, ty) <= camera.eye.height) problems.push(`shoulder: the tablet at (${tx}, ${ty}) is not taller than the camera, so it would be seen over`);
    }
    const ring = SHOULDER.ring;
    const rail = wallHeightAt(slot.map, SHOULDER.stone[0], ring.y1);
    if (!(rail > HEIGHTS.eye && rail < camera.eye.height)) problems.push(`shoulder: the rail is ${rail} tiles tall, which must lie between the first-person eye (${HEIGHTS.eye}) and the chase camera (${camera.eye.height})`);
    for (let dy = 1; dy <= 3; dy++) for (const dx of [-1, 0, 1]) {
      const [x, y] = [SHOULDER.stone[0] + dx, SHOULDER.stone[1] + dy];
      if (solidAt(slot.map, x, y) || wallHeightAt(slot.map, x, y) > 0 || levelAt(slot.map, x, y) !== 0) problems.push(`shoulder: (${x}, ${y}) behind the plate is not clear, level ground`);
    }
    // The tablets are in the sight of no first-person tile, so the game opens them to the eye by a deed when the player first steps on the plate.
    const event = g.project.events.find(e => e.trigger.kind === 'enter' && e.map === 'shoulder-garden' && e.trigger.x === SHOULDER.stone[0] && e.trigger.y === SHOULDER.stone[1]);
    if (!event || !event.steps.some(s => s.do === 'deed')) problems.push('shoulder: nothing opens the tablets to the eye when the player steps on the plate');
  }

  // The Eye Halls: each hall is one tile wide and straight, its end stone on the axis, and the glyph is in the lower half of the stone's face only.
  {
    const slot = state0.world.maps['eye-halls'];
    for (const hall of EYE.halls) {
      const [ex, ey] = hall.end;
      const vertical = hall.name === 'north';
      for (let k = 1; k <= 3; k++) {
        const [x, y] = vertical ? [ex, ey + k] : [ex + (hall.name === 'west' ? k : -k), ey];
        const side = vertical ? [[x - 1, y], [x + 1, y]] : [[x, y - 1], [x, y + 1]];
        if (solidAt(slot.map, x, y)) problems.push(`eye: the ${hall.name} hall is blocked at (${x}, ${y})`);
        for (const [sx, sy] of side) if (!slot.map.kinds[slot.map.tiles[sy * slot.map.width + sx]].wall) problems.push(`eye: the ${hall.name} hall is wider than a tile at (${x}, ${y})`);
      }
      if (!slot.map.kinds[slot.map.tiles[ey * slot.map.width + ex]].key.startsWith('sigil-')) problems.push(`eye: the ${hall.name} hall does not end in a sigil stone`);
    }
    const state = bootProject(g.stored, { maps: g.maps, atlases: g.atlases, strings: g.strings }).state;
    switchMap(state, 'eye-halls', 13, 4, 'north');
    const camera = chaseCamera(state, {}, 200);
    if (camera.figureShare !== 1 || camera.back < 2.1) problems.push(`eye: in a hall the chase camera stands back ${camera.back.toFixed(2)} with the figure ${camera.figureShare}, not whole at about 2.2`);
    const atlas = g.atlases['tickwood-tiles.png'];
    const spec = g.stored.tilesets[0].atlas;
    const cell = name => {
      const c = spec.cells.find(x => x.name === name);
      const px = [];
      for (let y = 0; y < spec.size; y++) for (let x = 0; x < spec.size; x++) {
        const i = ((c.row * spec.size + y) * atlas.width + c.col * spec.size + x) * 4;
        px.push(atlas.data.slice(i, i + 4).join(','));
      }
      return px;
    };
    const kindCells = key => spec.kinds.find(k => k.key === key);
    for (const family of ['sigil', 'tablet']) {
      const kinds = [1, 2, 3].map(n => kindCells(`${family}-${['i', 'ii', 'iii'][n - 1]}`));
      if (new Set(kinds.map(k => k.cell)).size !== 1) problems.push(`${family}: the three stones do not share one top, so from above they differ`);
      if (new Set(kinds.map(k => k.face)).size !== 3) problems.push(`${family}: the three stones do not have three faces`);
    }
    const faces = [1, 2, 3].map(n => cell(`sigil-${['i', 'ii', 'iii'][n - 1]}-face`));
    const upper = f => f.slice(0, 7 * spec.size).join('|');
    const lower = f => f.slice(9 * spec.size).join('|');
    if (new Set(faces.map(upper)).size !== 1) problems.push('eye: the upper part of the sigil faces differs, so a glyph shows above the chase figure');
    if (new Set(faces.map(lower)).size !== 3) problems.push('eye: the lower part of the sigil faces does not differ, so the glyphs cannot be told apart');
  }
  return problems;
}

// ---- The clues are drawn sharp when they are read ------------------------------------------------------------------------

/** Walks the player north along a column from its arrival to `y`, in the view from above (a tile at a time), and lets every box be read. */
function walkNorthTo(state, y) {
  state.view = 'topdown';
  for (let i = 0; i < 90; i++) step(state, { ...IDLE, confirm: true }, 1 / 60);
  for (let i = 0; i < 600 && !(Math.floor(state.player.y) <= y && !state.player.stepTo); i++) step(state, { ...IDLE, axisY: -1 }, 1 / 60);
  for (let i = 0; i < 90; i++) step(state, { ...IDLE, confirm: true }, 1 / 60);
}

/**
 * What the player sees is drawn through the reveal, so a clue is only readable when the tiles that hold it are explored to
 * the Mono stage (sharp, clear, one hue). Sight cannot reach the cairns of the Plan Court or the tablets of the Shoulder
 * Garden (that is the point of them), so each is opened by a deed when the player first walks to where it is read; the stones
 * of the Eye Halls are reached by sight alone.
 */
function clues() {
  const g = folder();
  const problems = [];
  const fresh = () => bootProject(g.stored, { maps: g.maps, atlases: g.atlases, strings: g.strings }).state;
  const mono = state => state.tuning.stages.mono;
  const check = (what, state, tiles) => {
    for (const [x, y] of tiles) {
      const e = state.field.values[y * state.map.width + x];
      if (e < mono(state)) problems.push(`${what}: the tile (${x}, ${y}) is explored to ${e.toFixed(3)} when it is read, below the Mono stage ${mono(state)}`);
    }
  };
  {
    const state = fresh();
    switchMap(state, 'plan-court', PLAN.arrive[0], PLAN.arrive[1], 'north');
    const [cx, cy] = PLAN.cairns[0][0];
    if (state.field.values[cy * state.map.width + cx] >= mono(state)) problems.push('plan: the cairns are already explored before the deed, so the deed is not what opens them');
    walkNorthTo(state, PLAN.doorway[1]);
    check('plan (at the doorway)', state, PLAN.cairns.flat());
  }
  {
    const state = fresh();
    switchMap(state, 'shoulder-garden', SHOULDER.arrive[0], SHOULDER.arrive[1], 'north');
    walkNorthTo(state, SHOULDER.stone[1]);
    check('shoulder (on the plate)', state, SHOULDER.tablets.map(([x, y]) => [x, y]));
  }
  for (const hall of EYE.halls) {
    const state = fresh();
    const [ex, ey] = hall.end;
    const [dx, dy] = hall.name === 'north' ? [0, 2] : hall.name === 'west' ? [2, 0] : [-2, 0];
    switchMap(state, 'eye-halls', ex + dx, ey + dy);
    for (let i = 0; i < 400; i++) step(state, IDLE, 1 / 60);
    check(`eye (two tiles from the ${hall.name} stone)`, state, [hall.end]);
  }
  return problems;
}

export const checks = [
  { name: 'build: the project, maps and both translations match a fresh run of build/build.mjs', run: script('build.mjs') },
  { name: 'art: the tileset image matches a fresh run of build/draw-tiles.mjs', run: script('draw-tiles.mjs') },
  { name: 'ending: the three recordings reach the ending, every task done and every map at the metallic stage', run: ending },
  { name: 'features: the README table lists every feature the game uses, each present in the data', run: features },
  { name: 'shrines: each seal opens on exactly its code, and can be found by trying from any setting', run: shrines },
  { name: 'views: what the shrines say about the three views is true of the data', run: views },
  { name: 'clues: every tile that holds a shrine\'s answer is drawn sharp when the answer is read', run: clues },
];

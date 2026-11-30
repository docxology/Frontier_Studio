// The architecture paper's diagrams of the simulation: the step in order, the game state and who writes each part, the battle as a
// state machine, the model of scripts, tasks, deeds and beacons, and the replay loop. Each reads what it can from the source and
// stops, naming the file, when the code no longer says what the diagram says.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';
import { STORY_DEFS } from '../../src/content/script.ts';
import { CHECKPOINT_EVERY, RECORDING_FORMAT, REPLAY_DT } from '../../src/sim/replay.ts';
import { lineWidth } from '../../src/render/text.ts';
import { ARROW, BLUE, GRAY, GREEN, INK, PAPER, PURPLE, SOFT, TONE, VERMILION, arrow, badge, box, caption, fields, finish, frameRect, grab, inOrder, key, line, list, para, path, rect, sheet, tag, text, union } from './art-architecture-diagrams-kit.mjs';

// ---- The step, in order -------------------------------------------------------------------------------------------------

function step() {
  inOrder('src/sim/step.ts', [
    'if (state.battle !== null) return stepBattle',
    'isBusy(state)',
    'switchView(state, intent)',
    'walkTopdown(',
    'observeSight(',
    "kindAt(map, cx, cy).key === 'beacon'",
    'applyDeeds(state, dt)',
    'trackCrossings(',
    'rollEncounters(',
    'applyGrowth(state)',
    'enteredTile(',
    'walkIntoWarp(',
    'if (intent.interact) interact(state)',
    'runScripts(',
    'challengerStep(',
    'state.time += dt',
    'startBattleFromEvents(',
  ]);
  const W = 1500;
  const H = 880;
  const out = sheet(W, H);
  caption(out, 'one call of step(state, intent, dt), in the order of its source');
  // Cells: [badge, title, body, tone]. The first is the check that comes before everything; the rest are the phases of the algorithm.
  const cells = [
    ['0', 'a battle on?', 'yes: only the battle step runs; no: go on', 'green'],
    ['1', 'a script running?', 'the movement of the intent is set to nothing; the view may still switch', 'blue'],
    ['2', 'switch the view', 'queue a view-changed event', 'blue'],
    ['3', 'move the player', 'tile walk from above; turn, strafe and slide on the ground', 'blue'],
    ['4', 'sight', 'raises the exploration field near the player', 'orange'],
    ['5', 'beacon', 'on a beacon tile: light it once, set its flag, request its deed', 'blue'],
    ['6', 'deeds', 'apply requested deeds, raising the field; a one-shot deed asks the growth rule', 'orange'],
    ['7', 'crossings', 'queue tile, region and stage events', 'blue'],
    ['8', 'encounters', 'roll the table of a zone just entered with the game\'s generator', 'blue'],
    ['9', 'growth', 'if a stage was reached in this step, ask the growth rule', 'blue'],
    ['10', 'tile entered', 'start the scripts of the tile; take a warp walked onto', 'blue'],
    ['11', 'interact', 'with the target, if the intent asks', 'blue'],
    ['12', 'scripts', 'run the running script; challengers notice the player', 'blue'],
    ['13', 'clock', 'time advances by dt', 'blue'],
    ['14', 'battle begins', 'if an encounter or a script asked for one in this step', 'green'],
  ];
  const cols = 5;
  const bw = 264;
  const bh = 182;
  const gx = 34;
  const gy = 70;
  const left = 30;
  const top = 92;
  const at = i => ({ x: left + (i % cols) * (bw + gx), y: top + Math.floor(i / cols) * (bh + gy) });
  const boxes = cells.map(([n, title, body, tone], i) => {
    const { x, y } = at(i);
    const b = box(out, x, y, bw, bh, { tone, title, body: [body], align: 'left', ts: 3, bs: 2 });
    badge(out, n, x + 4, y - 4, { r: 19, tone: tone === 'orange' ? 'orange' : tone === 'green' ? 'green' : 'blue', scale: n.length > 1 ? 2 : 3 });
    return b;
  });
  for (let i = 0; i + 1 < cells.length; i++) {
    const a = boxes[i];
    const b = boxes[i + 1];
    if ((i + 1) % cols !== 0) arrow(out, [[a.right + 3, a.cy], [b.left - 3, b.cy]]);
    else {
      const gap = a.bottom + gy / 2;
      arrow(out, [[a.cx, a.bottom + 3], [a.cx, gap], [b.cx, gap], [b.cx, b.top - 3]]);
    }
  }
  const ky = H - 44;
  let kx = 30;
  kx += key(out, kx, ky, 'orange', 'writes the field') + 40;
  kx += key(out, kx, ky, 'blue', 'another phase') + 40;
  kx += key(out, kx, ky, 'green', 'a battle') + 40;
  text(out, 'a badge is an item of the algorithm; zero is the check before it', kx, ky + 2, GRAY, 2);
  return finish(out, 'fig_ar_step.png');
}

// ---- The game state and who writes each part -----------------------------------------------------------------------------

/** Each component of GameState with what writes it. Every field of the interface must appear here, or the diagram stops. */
const WRITERS = {
  map: ['fixed', 'the map being played; maps.ts re-points it on a warp', 'src/sim/maps.ts'],
  field: ['step', 'sight and deeds, through world/exploration.ts', 'src/world/exploration.ts'],
  player: ['step', 'step.ts and walk.ts; maps.ts on a warp', 'src/sim/walk.ts'],
  view: ['sim', 'view.ts, from the intent', 'src/sim/view.ts'],
  time: ['step', 'step.ts: advances by dt', 'src/sim/step.ts'],
  litBeacons: ['step', 'step.ts: a beacon lit once', 'src/sim/step.ts'],
  deeds: ['sim', 'deeds.ts: requested, applied and cleared', 'src/sim/deeds.ts'],
  entities: ['sim', 'script.ts, challengers.ts, maps.ts', 'src/sim/challengers.ts'],
  events: ['events', 'every phase appends; the presentation empties it each frame', 'src/sim/events.ts'],
  watch: ['sim', 'events.ts: the crossing bookkeeping', 'src/sim/events.ts'],
  tuning: ['fixed', 'the reveal tuning, set when the game is built', 'src/reveal/reveal.ts'],
  rules: ['sim', 'menu-actions.ts: a difficulty choice swaps it', 'src/sim/menu-actions.ts'],
  rulebook: ['fixed', 'the project\'s rules and difficulty presets', 'src/rules/ruleset.ts'],
  difficulty: ['sim', 'menu-actions.ts: the preset chosen, if any', 'src/sim/menu-actions.ts'],
  encounters: ['sim', 'the generator: encounters.ts, battles.ts', 'src/sim/encounters.ts'],
  party: ['sim', 'battles.ts, capture.ts, growth.ts, rest.ts, start.ts', 'src/sim/capture.ts'],
  storage: ['sim', 'capture.ts, growth.ts, start.ts', 'src/sim/capture.ts'],
  knowledge: ['sim', 'battles.ts, capture.ts, growth.ts, start.ts', 'src/sim/growth.ts'],
  story: ['fixed', 'compiled from the project when the world is loaded', 'src/sim/script.ts'],
  progress: ['sim', 'script.ts, flags.ts, battles.ts', 'src/sim/flags.ts'],
  world: ['sim', 'maps.ts: the slot of every map', 'src/sim/maps.ts'],
  battle: ['sim', 'battles.ts: begins, plays and ends it', 'src/sim/battles.ts'],
  battleData: ['fixed', 'the species and moves a battle reads, set by start.ts', 'src/sim/start.ts'],
  rest: ['sim', 'rest.ts: the place the player last rested', 'src/sim/rest.ts'],
  staging: ['sim', 'script.ts: a fade and a look-at, absent until staged', 'src/sim/staging.ts'],
};

function state() {
  const names = fields('src/sim/state.ts', 'GameState');
  const missing = names.filter(n => !(n in WRITERS));
  const extra = Object.keys(WRITERS).filter(n => !names.includes(n));
  if (missing.length || extra.length) throw new Error(`src/sim/state.ts: GameState has ${missing.join(', ') || 'no new field'} that fig_ar_state.png does not place, and the figure places ${extra.join(', ') || 'no stale field'}`);
  for (const [name, [, , file]] of Object.entries(WRITERS)) if (!existsSync(join(ROOT, file))) throw new Error(`fig_ar_state.png: ${name} names ${file}, which does not exist`);
  const tone = { step: 'orange', sim: 'blue', fixed: 'gray', events: 'purple' };
  const cols = 4;
  const W = 1500;
  const H = 134 + Math.ceil(names.length / cols) * 126;
  const out = sheet(W, H);
  caption(out, `GameState: its ${names.length} components, and what writes each`);
  const bw = 338;
  const bh = 114;
  const gx = 30;
  const gy = 12;
  const left = 30;
  const top = 80;
  // Order: what the step itself writes first, then the other simulation modules, then what is fixed, then the queue.
  const order = [...names].sort((a, b) => ['step', 'sim', 'events', 'fixed'].indexOf(WRITERS[a][0]) - ['step', 'sim', 'events', 'fixed'].indexOf(WRITERS[b][0]) || names.indexOf(a) - names.indexOf(b));
  order.forEach((name, i) => {
    const x = left + (i % cols) * (bw + gx);
    const y = top + Math.floor(i / cols) * (bh + gy);
    box(out, x, y, bw, bh, { tone: tone[WRITERS[name][0]], title: name, body: [WRITERS[name][1]], align: 'left', ts: 3, bs: 2, shade: true });
  });
  const ky = H - 46;
  let kx = 30;
  kx += key(out, kx, ky, 'orange', 'the step itself') + 34;
  kx += key(out, kx, ky, 'blue', 'another module of src/sim') + 34;
  kx += key(out, kx, ky, 'purple', 'also emptied by the presentation') + 34;
  key(out, kx, ky, 'gray', 'fixed after boot');
  return finish(out, 'fig_ar_state.png');
}

// ---- The battle as a state machine ----------------------------------------------------------------------------------------

function battle() {
  const phases = union('src/rules/battle.ts', 'Outcome');
  const phaseNames = [...grab('src/rules/battle.ts', /readonly phase: ([^;]+);/).matchAll(/'([^']+)'/g)].map(m => m[1]);
  if (phaseNames.join() !== 'choose,replace,ended') throw new Error(`src/rules/battle.ts: the phases are ${phaseNames.join(', ')}; fig_ar_battle.png draws choose, replace and ended`);
  if (phases.join() !== 'won,lost,fled,captured') throw new Error(`src/rules/battle.ts: the outcomes are ${phases.join(', ')}; fig_ar_battle.png names won, lost, fled and captured`);
  inOrder('src/sim/battles.ts', ['export function beginBattle', 'export function endBattle', 'export function stepBattle']);
  const W = 1500;
  const H = 800;
  const out = sheet(W, H);
  caption(out, 'a battle: the resolver\'s phases inside, what the simulation adds outside');
  // The resolver, dashed.
  const rx = 340;
  const ry = 110;
  const rw = 1130;
  const rh = 450;
  rect(out, rx, ry, rw, rh, [0.975, 0.97, 0.955]);
  const dash = (x0, y0, x1, y1) => line(out, x0, y0, x1, y1, SOFT, 2, 8);
  dash(rx, ry, rx + rw, ry);
  dash(rx, ry + rh, rx + rw, ry + rh);
  dash(rx, ry, rx, ry + rh);
  dash(rx + rw, ry, rx + rw, ry + rh);
  text(out, 'the resolver: choose(battle, actions, data)', rx + 16, ry + 14, GRAY, 2);
  const y0 = 260;
  const none = box(out, 30, y0, 250, 150, { tone: 'gray', title: 'no battle', body: ['the battle component of the state is none; the world steps'] });
  const choose = box(out, 380, y0, 250, 150, { tone: 'blue', title: 'choose', body: ['both sides pick an action and a turn is played'] });
  const replace = box(out, 880, y0, 250, 150, { tone: 'orange', title: 'replace', body: ['the sides whose creature fell pick a switch'] });
  const ended = box(out, 1210, y0, 230, 150, { tone: 'green', title: 'ended', body: [`outcome: ${phases.join(', ')}`] });
  // From outside: a battle begins.
  arrow(out, [[none.right + 3, 335], [choose.left - 3, 335]]);
  tag(out, 'begin', (none.right + choose.left) / 2, 312, { scale: 2 });
  // choose to choose: a turn played.
  arrow(out, [[choose.cx - 50, choose.top], [choose.cx - 50, 215], [choose.cx + 50, 215], [choose.cx + 50, choose.top - 3]]);
  tag(out, 'a turn is played', choose.cx, 190, { scale: 2 });
  // choose to replace and back.
  arrow(out, [[choose.right + 3, 310], [replace.left - 3, 310]]);
  tag(out, 'a creature fell', (choose.right + replace.left) / 2, 286, { scale: 2 });
  arrow(out, [[replace.left - 3, 372], [choose.right + 3, 372]]);
  tag(out, 'switches made', (choose.right + replace.left) / 2, 396, { scale: 2 });
  // choose to ended.
  arrow(out, [[choose.cx, choose.bottom + 3], [choose.cx, 490], [ended.cx - 40, 490], [ended.cx - 40, ended.bottom + 3]]);
  tag(out, 'a side is empty, a run works or a capture works', 780, 490, { scale: 2 });
  // The simulation's confirmation leaves ended.
  arrow(out, [[ended.cx + 60, ended.bottom + 3], [ended.cx + 60, 640], [none.cx, 640], [none.cx, none.bottom + 3]]);
  tag(out, 'a confirmation: the surviving party goes back, a capture joins it, a script goes on', 760, 640, { scale: 2 });
  // What the simulation adds, below.
  para(out, 'A battle begins when an encounter or a script asks and the party can act. While it is on the world stands still: no walking, no scripts, no time. The opponent\'s action is a seeded function of the battle. A turn of the resolver is a function of the battle, the actions and the data; it never changes the battle it is given.', 30, 700, 1440, GRAY, 2);
  return finish(out, 'fig_ar_battle.png');
}

// ---- Scripts, tasks, deeds and beacons -------------------------------------------------------------------------------------

function story() {
  const steps = STORY_DEFS.step.oneOf.map(o => o.properties.do.const);
  const maxSteps = grab('src/content/script.ts', /const MAX_STEPS = (\d+)/);
  const triggers = STORY_DEFS.trigger.oneOf.map(o => o.properties.kind.const);
  const W = 1500;
  const H = 800;
  const out = sheet(W, H);
  caption(out, 'story: triggers, scripts, tasks, beacons and deeds');
  const c = [30, 410, 790, 1170];
  const bw = 300;
  text(out, 'triggers', c[0], 74, INK, 3);
  text(out, 'script', c[1], 74, INK, 3);
  text(out, 'effects', c[2], 74, INK, 3);
  text(out, 'the field', c[3], 74, INK, 3);
  const trig = triggers.map((t, i) => box(out, c[0], 112 + i * 76, bw, 62, { tone: 'gray', title: t }));
  const scr = box(out, c[1], 112, bw, 318, { tone: 'blue', title: `a script: up to ${maxSteps} steps`, body: [`each of ${steps.length} kinds, each optionally guarded by a condition:`, steps.join(', '), 'one script runs at a time; the rest queue; a line of dialogue waits for a confirmation'], align: 'left' });
  const flags = box(out, c[2], 112, bw, 112, { tone: 'green', title: 'flags, counters', body: ['set and add; the game adds names for beacons, tasks and items'], align: 'left' });
  const inv = box(out, c[2], 236, bw, 74, { tone: 'green', title: 'inventory', body: ['give, take'], align: 'left' });
  const place = box(out, c[2], 322, bw, 100, { tone: 'green', title: 'things, places', body: ['move, face, show, hide, warp, rest'], align: 'left' });
  const fight = box(out, c[2], 434, bw, 82, { tone: 'blue', title: 'a battle', body: ['may make the script wait'], align: 'left' });
  const deed = box(out, c[2], 528, bw, 100, { tone: 'orange', title: 'a deed request', body: ['kind, place, radius, amount'], align: 'left' });
  const apply = box(out, c[3], 528, bw, 100, { tone: 'orange', title: 'applyDeed', body: ['the only writer of the field for a deed'], align: 'left' });
  const field = box(out, c[3], 672, bw, 90, { tone: 'orange', title: 'exploration field', body: ['raised, never lowered'], align: 'left' });
  const beacon = box(out, c[0], 440, bw, 150, { tone: 'orange', title: 'a beacon', body: ['a tile, lit once when stood on; sets the flag beacon:x,y, then holds a rising deed'], align: 'left' });
  const task = box(out, c[1], 470, bw, 150, { tone: 'purple', title: 'a task', body: ['a name, a region and a condition over flags and the built-in names; done once, the first time it holds; then its own script runs'], align: 'left' });
  // Triggers start the script.
  trig.forEach(t => arrow(out, [[t.right + 3, t.cy], [scr.left - 3, Math.min(scr.bottom - 14, Math.max(scr.top + 14, t.cy))]]));
  // The script's effects.
  [[flags, 150], [inv, 206], [place, 262], [fight, 318], [deed, 374]].forEach(([b, y]) => arrow(out, [[scr.right + 3, y], [b.left - 3, b.cy]]));
  // The deed reaches the field.
  arrow(out, [[deed.right + 3, deed.cy], [apply.left - 3, apply.cy]]);
  arrow(out, [[apply.cx, apply.bottom + 3], [field.cx, field.top - 3]]);
  // A finished task runs a script of its own.
  arrow(out, [[task.cx, task.top - 3], [task.cx, scr.bottom + 3]]);
  // A lit beacon holds a rising deed.
  arrow(out, [[beacon.cx, beacon.bottom + 3], [beacon.cx, 660], [deed.cx, 660], [deed.cx, deed.bottom + 3]], { color: VERMILION });
  tag(out, 'a rising deed while stood on', 560, 660, { scale: 2, color: VERMILION });
  para(out, 'Sight is the other way the field rises, and it is not a script. A deed step of kind task fills the region that its place lies in.', c[0], 700, 700, GRAY, 2);
  return finish(out, 'fig_ar_story.png');
}

// ---- The replay loop ---------------------------------------------------------------------------------------------------------

function replayLoop() {
  inOrder('src/sim/replay.ts', ['export function record', 'export function checkRecording', 'export function replay']);
  const sets = list('games').filter(id => existsSync(join(ROOT, 'games', id, 'project.json')));
  const recordings = sets.reduce((n, id) => n + list(`games/${id}/recordings`).filter(f => f.endsWith('.json')).length, 0);
  const rate = Math.round(1 / REPLAY_DT);
  const W = 1500;
  const H = 760;
  const out = sheet(W, H);
  caption(out, 'record, store, replay, compare: the loop that binds the behaviour to a digest');
  const y = 130;
  const h = 190;
  const bw = 300;
  const xs = [30, 410, 790, 1170];
  const live = box(out, xs[0], y, bw, h, { tone: 'blue', title: 'a live game', body: [`intents, one for each step of ${rate} to the second`, 'by a person, a test or a scripted player'], align: 'left' });
  const rec = box(out, xs[1], y, bw, h, { tone: 'green', title: 'a recording', body: [`format ${RECORDING_FORMAT}`, 'project id, seed or start map', 'intents in runs', 'the state digest after the last step'], align: 'left' });
  const rep = box(out, xs[2], y, bw, h, { tone: 'orange', title: 'replay', body: ['refuse a recording that does not fit', 'build the game from the project', 'step with each intent', `a checkpoint every ${CHECKPOINT_EVERY}th step`], align: 'left' });
  const dig = box(out, xs[3], y, bw, h, { tone: 'purple', title: 'digest and checkpoints', body: ['the final digest', 'a digest at each checkpoint'], align: 'left' });
  arrow(out, [[live.right + 3, live.cy], [rec.left - 3, rec.cy]]);
  tag(out, 'record', (live.right + rec.left) / 2, live.cy - 22, { scale: 2 });
  arrow(out, [[rec.right + 3, rec.cy], [rep.left - 3, rep.cy]]);
  tag(out, 'load', (rec.right + rep.left) / 2, rec.cy - 22, { scale: 2 });
  arrow(out, [[rep.right + 3, rep.cy], [dig.left - 3, dig.cy]]);
  tag(out, 'play', (rep.right + dig.left) / 2, rep.cy - 22, { scale: 2 });
  // Compare.
  const cmp = box(out, 790, 420, 300, 170, { tone: 'orange', title: 'compare', body: ['equal to the stored digest: the behaviour is what it was', 'different: it moved, first seen at the checkpoint that differs'], align: 'left' });
  arrow(out, [[dig.cx, dig.bottom + 3], [dig.cx, 505], [cmp.right + 3, 505]]);
  tag(out, 'the replayed digest', 1215, 505, { scale: 2 });
  arrow(out, [[rec.cx, rec.bottom + 3], [rec.cx, 505], [cmp.left - 3, 505]]);
  tag(out, 'the stored digest', 668, 505, { scale: 2 });
  // The two answers.
  const ok = box(out, 560, 650, 300, 100, { tone: 'green', title: 'unchanged', body: ['nothing to do'] });
  const bad = box(out, 1020, 650, 380, 100, { tone: 'orange', title: 'changed', body: ['on purpose: re-stamp or regenerate; by accident: find the phase'] });
  arrow(out, [[cmp.cx - 60, cmp.bottom + 3], [ok.cx + 60, ok.top - 3]], { color: GREEN });
  arrow(out, [[cmp.cx + 60, cmp.bottom + 3], [bad.cx - 60, bad.top - 3]], { color: VERMILION });
  para(out, `${recordings} recordings of the games on disk are replayed this way by the gate. A deliberate change to the step makes them fail; the short recordings are re-stamped with their inputs kept, and the whole-game recordings are regenerated by playing the plan again.`, 30, 420, 500, GRAY, 2);
  return finish(out, 'fig_ar_replay.png');
}

export const SIM_DIAGRAMS = {
  'fig_ar_step.png': step,
  'fig_ar_state.png': state,
  'fig_ar_battle.png': battle,
  'fig_ar_story.png': story,
  'fig_ar_replay.png': replayLoop,
};

// Plays a whole game, start to ending, with a scripted player, and records it.
//
// The player is tools/playthrough/driver.mjs: it reads the state each step and decides what to do, so what a
// game supplies is only its plan: a list of things to get done (talk to this person, light that beacon, win this
// challenge) rather than a list of keys. A plan is the module games/<id>/playthrough.mjs, which exports
//
//   recordings   { topdown: 'playthrough.json', chase: 'playthrough-chase.json', firstperson: 'playthrough-firstperson.json' }:
//                the file under recordings/ each view's playthrough is written to (a game may list any of the three)
//   rest         { <map>: <entity id> }: where a tired party can rest, when the game has such places
//   goals(ctx)   the ordered goals. ctx is { project, maps, go, talk, challenge, level, flagSet }: the game's data and
//                the studio's goal builders (tools/playthrough/goals.mjs), so a plan imports nothing from the studio
//
// The session goes through the real simulation and the recorder of src/sim/replay.ts, so the recording replays
// to its digest by construction. It uses no randomness: the same game gives the same file. Run it with
// `node tools/frontier.mjs playthrough <game>`.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isBusy } from '../../src/sim/script.ts';
import { VIEW_ORDER, startView } from '../../src/sim/view.ts';
import { readProjectDir } from '../project.mjs';
import { Driver } from './driver.mjs';
import * as builders from './goals.mjs';

export const VIEWS = VIEW_ORDER;
export const PLAN_FILE = 'playthrough.mjs';

/**
 * Play a game from its start to its ending. `project` is the stored project, `maps` its map files, `plan` the game's
 * plan module (see below). Returns the recording, the final state and what happened.
 */
export function playGame(project, maps, plan, { view = startView(), log = () => {} } = {}) {
  const goals = plan.goals({ project, maps, ...builders });
  const rest = plan.rest ?? {};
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
      d.sub = builders.heal(d, rest);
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

/** The plan module of a game folder, or null when the game has none. */
export async function loadPlan(dir) {
  const file = join(dir, PLAN_FILE);
  if (!existsSync(file)) return null;
  const plan = await import(pathToFileURL(file).href);
  if (typeof plan.goals !== 'function' || typeof plan.recordings !== 'object' || plan.recordings === null) throw new Error(`${file} must export recordings (an object) and goals (a function).`);
  return plan;
}

/**
 * Plays a game folder's plan in each view it lists (or only \`views\`) and either writes the recordings or, with
 * \`check\`, compares them with the stored files. Returns one row per view.
 */
export async function playthrough(dir, { views, check = false, log = () => {} } = {}) {
  const plan = await loadPlan(dir);
  if (!plan) throw new Error(`${dir} has no ${PLAN_FILE}; a game supplies its plan there (tools/playthrough/index.mjs says how).`);
  const { stored: project, maps } = readProjectDir(dir);
  const chosen = views ?? Object.keys(plan.recordings);
  const rows = [];
  for (const view of chosen) {
    if (!VIEWS.includes(view)) throw new Error(`a view is ${VIEWS.slice(0, -1).join(', ')} or ${VIEWS.at(-1)}, not '${view}'.`);
    if (!(view in plan.recordings)) throw new Error(`the plan of ${dir} records no ${view} playthrough; it lists ${Object.keys(plan.recordings).join(', ')}.`);
    const { recording, stats } = playGame(project, maps, plan, { view, log });
    const rel = `recordings/${plan.recordings[view]}`;
    const file = join(dir, rel);
    const text = JSON.stringify(recording) + '\n';
    const matches = existsSync(file) && readFileSync(file, 'utf8') === text;
    if (!check) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
    rows.push({ view, file: rel, digest: recording.digest, matches, written: !check, stats });
  }
  return rows;
}

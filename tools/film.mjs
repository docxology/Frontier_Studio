// Films a recording (P-11): replays it step by step and draws the game as it goes, so a recording, which replays only in
// the engine, becomes pictures a person can watch anywhere: an animated PNG, and a strip of stills.
//
//   node tools/frontier.mjs film <game> <recording> [--view topdown|chase|firstperson] [--from STEP] [--to STEP]
//                                [--every STEPS] [--size WxH] [--stills N] [--out file.png]
//
// Every frame is the view alone, as `render` draws it (no menu, dialogue or battle screen), taken after a whole number of
// steps of the recording. The replay is the game's own (src/sim/step.ts with the recording's intents) and the whole recording is
// played whatever `--from` and `--to` say, so the film is only of a recording that still ends in its stored digest: a
// recording that does not is refused, and nothing is written. Nothing is random and nothing depends on the clock, so the same
// game and recording give the same bytes, which is how a site can build its cards from them.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { withBuiltinMath } from '../src/core/trig.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawChase } from '../src/render/chase.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { decodeBattleAction } from '../src/sim/battles.ts';
import { mapsOf } from '../src/sim/maps.ts';
import { decodeMenuAction } from '../src/sim/menu-actions.ts';
import { REPLAY_DT, VIEW_CODE, checkRecording, digest, newGame, stepCount } from '../src/sim/replay.ts';
import { VIEW_ORDER } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { bindArt } from '../src/world/art.ts';
import { encodeApng, encodePng } from './png.mjs';

/** Raised for a film that cannot be made; `problems` are sentences, and nothing was written. */
export class FilmError extends Error {
  constructor(problems) {
    super((Array.isArray(problems) ? problems : [problems]).join('\n'));
    this.problems = Array.isArray(problems) ? problems : [problems];
  }
}

export const DRAW = { topdown: drawTopDown, chase: drawChase, firstperson: drawFirstPerson };
export const DEFAULT_SIZE = { topdown: [240, 160], chase: [160, 100], firstperson: [160, 100] };
/** A film plays at ten frames a second; `every` is how many steps of the game (sixty to a second) pass between frames. */
export const FRAME_MS = 100;
/** A film that is not told how often to take a frame takes at most this many, and at least one every six steps (real time at ten frames a second). */
export const MOST_FRAMES = 120;
export const REAL_TIME_EVERY = 6;
export const DEFAULT_STILLS = 6;
const GAP = 2;
const GAP_RGBA = [141, 143, 148, 255];

/** Where a format-1 toggle goes from `view`: a recording made when there were two views flips between top-down and first person. */
const legacyView = view => (view === 'topdown' ? 'firstperson' : 'topdown');
const viewOfCode = code => VIEW_ORDER.find(v => VIEW_CODE[v] === code);

/** Gives every map of the game the art of its tileset, as booting a project does, so the film shows the tiles the player sees. Drawing only: the step never reads it. */
function bindWorldArt(state, game) {
  if (game.atlases === undefined || !Array.isArray(game.project.world.maps)) return;
  for (const { name, map } of mapsOf(state.map)) {
    const file = game.maps[name];
    const tileset = game.project.tilesets.find(t => t.id === file?.tileset);
    const image = tileset?.atlas ? game.atlases[tileset.atlas.file] : undefined;
    if (tileset?.atlas && image) bindArt(map, tileset.atlas, image, game.project.player?.sprite);
  }
}

/**
 * Plays `recording` in `game` (`{ project, maps, atlases }`; the decoded atlas images are optional, and without them the tiles are drawn as plain colour) and returns the frames: `{ frames, at, total, digest, matches, view }`. `at[i]` is the
 * step frame i was taken after (0 is the game before the first step). Options: `view` (draw this view whatever the game shows;
 * default the view the game is in), `from` and `to` (the steps to film, default all), `every` (steps between frames; default so
 * that the film has at most MOST_FRAMES, and no more than one frame every REAL_TIME_EVERY steps), `size` (`[width, height]`; default that of the view the film begins in).
 */
export function filmRecording(game, recording, { view, from = 0, to, every, size } = {}) {
  const problems = checkRecording(recording);
  if (problems.length > 0) throw new FilmError(['the recording is not valid:', ...problems.map(p => `  ${p}`)]);
  if (recording.project !== game.project.id) throw new FilmError(`the recording was made in project '${recording.project}', not '${game.project.id}'`);
  if (view !== undefined && !(view in DRAW)) throw new FilmError(`--view must be topdown, chase or firstperson, not '${view}'`);
  const total = stepCount(recording);
  const last = to ?? total;
  if (!Number.isInteger(from) || from < 0 || !Number.isInteger(last) || last > total || from > last) throw new FilmError(`--from and --to are steps of the recording, which has ${total}; got ${from} to ${last}`);
  const gap = every ?? Math.max(REAL_TIME_EVERY, Math.ceil((last - from) / MOST_FRAMES));
  if (!Number.isInteger(gap) || gap < 1) throw new FilmError('--every is a whole number of steps, at least 1');
  const play = recording.format < 3 ? withBuiltinMath : fn => fn();
  return play(() => {
    const state = newGame(game.project, game.maps);
    bindWorldArt(state, game);
    const frames = [];
    const at = [];
    // One size for the whole film: that of the view it begins in, whichever views it passes through.
    const [w, h] = size ?? DEFAULT_SIZE[view ?? state.view];
    const take = n => {
      const shown = view ?? state.view;
      const frame = createFrame(w, h);
      const was = state.view;
      state.view = shown; // drawn as this view; the game's own view, which the step reads, goes back at once
      DRAW[shown](state, frame);
      state.view = was;
      frames.push({ width: frame.width, height: frame.height, data: Uint8ClampedArray.from(frame.data) });
      at.push(n);
    };
    let n = 0;
    if (from === 0) take(0);
    for (const run of recording.runs) {
      const [count, axisX, axisY, turn, toggle] = run;
      const choice = decodeBattleAction(run[9] ?? 0);
      const setView = viewOfCode(run[10]);
      const menu = decodeMenuAction(run[11] ?? 0);
      const intent = { axisX, axisY, turn, toggleView: toggle === 1, look: run[5] ?? 0, sprint: run[6] === 1, interact: run[7] === 1, confirm: run[8] === 1, ...(choice === undefined ? {} : { battle: choice }), ...(setView === undefined ? {} : { setView }), ...(menu === undefined ? {} : { menu }) };
      for (let k = 0; k < count; k++) {
        step(state, recording.format === 1 && intent.toggleView ? { ...intent, toggleView: false, setView: legacyView(state.view) } : intent, REPLAY_DT);
        n++;
        if (n >= from && n <= last && (n - from) % gap === 0) take(n);
      }
    }
    if (frames.length === 0) take(n);
    const final = digest(state, recording.format);
    return { frames, at, total, digest: final, matches: final === recording.digest, every: gap, from, to: last };
  });
}

/** A strip of `count` stills taken evenly from `frames`, side by side with a gap between them, as PNG bytes. */
export function stripOf(frames, count) {
  const n = Math.max(1, Math.min(count, frames.length));
  const pick = Array.from({ length: n }, (_, i) => frames[n === 1 ? 0 : Math.round((i * (frames.length - 1)) / (n - 1))]);
  const { width, height } = pick[0];
  const wide = n * width + (n - 1) * GAP;
  const data = new Uint8ClampedArray(wide * height * 4);
  for (let i = 0; i < wide * height; i++) data.set(GAP_RGBA, i * 4);
  pick.forEach((f, i) => {
    for (let y = 0; y < height; y++) data.set(f.data.subarray(y * width * 4, (y + 1) * width * 4), (y * wide + i * (width + GAP)) * 4);
  });
  return encodePng({ width: wide, height, data });
}

/** The bytes of a film: the animated PNG, and the strip (null when `stills` is 0). */
export function filmFiles(film, { stills = DEFAULT_STILLS } = {}) {
  return { film: encodeApng(film.frames, { delayMs: FRAME_MS }), strip: stills > 0 ? stripOf(film.frames, stills) : null };
}

/** The strip's file name for a film's: `name.png` becomes `name-strip.png`. */
export const stripName = out => out.replace(/(\.png)?$/i, '-strip.png');

/** Writes a film and its strip; returns what was written. Refuses (writing nothing) a recording that does not end in its digest. */
export function writeFilm(game, recording, out, options = {}) {
  const film = filmRecording(game, recording, options);
  if (!film.matches) throw new FilmError(`the recording does not replay to its stored digest (${film.digest} instead of ${recording.digest}), so a film of it would show something else`);
  const { film: apng, strip } = filmFiles(film, options);
  const target = resolve(out);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, apng);
  const stripPath = strip === null ? null : stripName(target);
  if (stripPath !== null) writeFileSync(stripPath, strip);
  const { width, height } = film.frames[0];
  return { out: target, strip: stripPath, frames: film.frames.length, width, height, bytes: apng.length, every: film.every, from: film.from, to: film.to, total: film.total, digest: film.digest };
}

export const defaultOut = (id, name) => join('out', 'film', `${id}-${name.replace(/\.json$/, '')}.png`);

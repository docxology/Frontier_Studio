// The studio without a browser, for agents: one command line that operates any game folder.
//
//   node tools/frontier.mjs <command> <game folder or id> [options]
//
//   validate <game>                     check the project, its maps, strings and art; each problem has a code and a fix
//   info <game>                         what the game holds
//   warnings <game>                     the studio's warnings (things valid but probably unintended)
//   test <game>                         validate, strings, art provenance, every recording replayed against
//                                       its digest, and the checks the folder declares (games/<id>/checks.mjs)
//   play <game> <recording>             replay one recording (a file, or a name in the game's recordings/)
//   doctor <game>                       whether the game can be finished, found without playing: an order that lights every beacon and
//                                       finishes every task, or what can never happen and why (src/studio/doctor.ts)
//   playthrough <game> [--view topdown|chase|firstperson] [--check] [--verbose]
//                                       regenerate the game's recordings from its plan (playthrough.mjs)
//   render <game> --view topdown|chase|firstperson [--map NAME] [--x N --y N --angle RADIANS]
//          [--explore 0..1 | --explore sight [--steps N]] [--time HOURS] [--size WxH] --out file.png
//   film <game> <recording> [--view topdown|chase|firstperson] [--from STEP] [--to STEP] [--every STEPS] [--size WxH]
//        [--stills N] [--out file.png]  replay a recording and write an animated PNG of it and a strip of stills beside it
//   serve <game> [--port N]             serve the exported player of the game
//   studio <game> [--port N]            serve the studio opened on the game
//   export <game> [outDir]              a standalone game (default out/<id>)
//   package <game> [outDir]             a desktop folder (default out/<id>-desktop)
//   press <game> <outDir> [--url address] [--studio-commit sha]
//                                       everything a game's own repository needs to be played without the studio: the export
//                                       as the root of a branch (offline worker, manifest, icons) and desktop/ (the package)
//   site [outDir] [--check] [--branch-tree dir] [--repo url|none] [--url address] [--incubated]
//                                       the public site: every game, the studio, the licence (default dist/site)
//   build <game> [--check]              run the game's own build, when it has one (build/build.mjs); --check writes nothing
//   new <template> <id> | new --from <game> <id> [--name "Name"] [--languages es,fr] [--hue 0..359] [--out dir]
//   fork <game> <id> [--name "Name"]    new --from <game> <id>
//   list                                every game under games/, one line each
//   engine [outDir]                     the engine as one ES module and one .d.ts for programs outside the repository (default dist/engine)
//   coverage [game]                     which features of the format a game uses; with no game, every game against every feature
//
// A game id means games/<id>. Every subcommand takes --json: one JSON object on stdout and nothing else.
// Any problem exits non-zero, with the problems listed (as { path, message }) in the output.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { ROOT, isMain, optionValue, requireNode } from './lib.mjs';
import { GAMES, absentGameIds, absentNote, incubatedGameIds, presentGameIds, recordingFiles, resolveGame, templateIds } from './games.mjs';

/** Thrown for anything an agent should hear about; carries the list of problems. */
class CliError extends Error {
  constructor(problems) {
    const list = (Array.isArray(problems) ? problems : [problems]).map(p => (typeof p === 'string' ? { path: '', message: p } : p));
    super(list.map(p => (p.path ? `${p.path}: ${p.message}` : p.message)).join('\n'));
    this.problems = list;
  }
}

const VALUE_FLAGS = new Set(['view', 'x', 'y', 'angle', 'explore', 'size', 'out', 'steps', 'time', 'port', 'from', 'name', 'map', 'branch-tree', 'repo', 'languages', 'hue', 'to', 'every', 'stills', 'url', 'studio-commit']);
const SWITCHES = new Set(['json', 'check', 'verbose', 'incubated']);

/** `{ positional, flags }`; the switches (`--json`, `--check`, `--verbose`) take no value, every other flag takes one. */
export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const name = a.slice(2);
      if (SWITCHES.has(name)) flags[name] = true;
      else if (VALUE_FLAGS.has(name)) {
        const value = optionValue(argv, i);
        if (value === undefined) throw new CliError(`--${name} needs a value`);
        i += 1;
        flags[name] = value;
      } else throw new CliError(`unknown option --${name}`);
    } else positional.push(a);
  }
  return { positional, flags };
}

const number = (flags, name) => {
  if (flags[name] === undefined) return undefined;
  const n = Number(flags[name]);
  if (!Number.isFinite(n)) throw new CliError(`--${name} must be a number, not '${flags[name]}'`);
  return n;
};

/** The game a command names (a folder or an id), or a CliError saying which games there are. */
function game(positional) {
  try {
    return resolveGame(positional[0]);
  } catch (error) {
    throw new CliError(error.message);
  }
}

/** Problems of a project with their code, how to fix them and where the format document describes the thing (src/content/remedies.ts). */
async function explained(problems) {
  const { explain } = await import('../src/content/remedies.ts');
  return problems.map(p => {
    const { code, remedy, doc } = explain(p);
    return { ...p, code, remedy, doc: `docs/${doc}` };
  });
}

/** One problem as the lines a terminal shows: the place and what is wrong, then, when it has a code, how to fix it. */
function problemText(p) {
  const head = `${p.path ? `${p.path}: ` : ''}${p.message}`;
  return p.code ? `${head}\n    [${p.code}] ${p.remedy} See ${p.doc}.` : head;
}

/** Boots a game folder, or throws a CliError listing every problem. */
async function boot(dir) {
  const { readProjectFolder } = await import('./project.mjs');
  const { bootProject, ProjectError } = await import('../src/runtime/boot.ts');
  const folder = readProjectFolder(dir);
  if (folder.stored === null) throw new CliError(await explained(folder.problems));
  try {
    return { ...bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings }), maps: folder.maps, atlases: folder.atlases, strings: folder.strings, stored: folder.stored, readProblems: folder.problems };
  } catch (error) {
    if (error instanceof ProjectError) throw new CliError(await explained([...folder.problems, ...error.problems]));
    throw error;
  }
}

// ---- Subcommands ------------------------------------------------------------

async function validate({ positional }) {
  const { dir } = game(positional);
  const { project, readProblems } = await boot(dir);
  if (readProblems.length > 0) throw new CliError(await explained(readProblems));
  return { ok: true, project: project.id, name: project.name, format: project.format, game: project.id, text: `${positional[0]} is a valid project (${project.id}).` };
}

/** The size of a still when `--size` is not given: the first-person and chase stills are small, so a still is quick to look at; any other view uses its registered size. */
const stillSize = registered => (registered.family === 'behind' || registered.family === 'eyes' ? [160, 100] : [registered.size.width, registered.size.height]);

async function render({ positional, flags }) {
  const { dir } = game(positional);
  const { VIEW_ORDER, viewNamed, viewInfo } = await import('../src/sim/view.ts');
  const view = flags.view;
  if (viewNamed(view) === null) throw new CliError(`--view must be ${VIEW_ORDER.slice(0, -1).join(', ')} or ${VIEW_ORDER.at(-1)}`);
  if (!flags.out) throw new CliError('--out <file.png> is needed');
  let [width, height] = stillSize(viewInfo(view));
  if (flags.size !== undefined) {
    const m = /^(\d+)x(\d+)$/.exec(flags.size);
    if (!m || Number(m[1]) < 1 || Number(m[2]) < 1) throw new CliError(`--size must look like 240x160, not '${flags.size}'`);
    [width, height] = [Number(m[1]), Number(m[2])];
  }
  const x = number(flags, 'x');
  const y = number(flags, 'y');
  const angle = number(flags, 'angle');
  const time = number(flags, 'time');
  const steps = number(flags, 'steps') ?? 600;
  const explore = flags.explore ?? '0';
  const level = explore === 'sight' ? null : Number(explore);
  if (level !== null && !(level >= 0 && level <= 1)) throw new CliError(`--explore must be a number from 0 to 1, or 'sight', not '${explore}'`);

  const { state } = await boot(dir);
  // --map draws another map of the game: the player starts where a warp into it arrives (else on its spawn tile), and --x and --y place them on it.
  const mapName = flags.map;
  if (mapName !== undefined) {
    const names = Object.keys(state.world.maps);
    if (!names.includes(mapName)) throw new CliError({ path: 'map', message: `--map '${mapName}' is not a map of this game; the maps are ${names.join(', ')}` });
    const target = state.world.maps[mapName].map;
    const arrival = Object.values(state.world.maps).flatMap(slot => slot.map.warps ?? []).find(w => w.to.map === mapName);
    const [sx, sy] = arrival ? [arrival.to.x, arrival.to.y] : [Math.floor(target.spawn.x), Math.floor(target.spawn.y)];
    const { switchMap } = await import('../src/sim/maps.ts');
    if (mapName !== state.world.current) switchMap(state, mapName, sx, sy);
    else Object.assign(state.player, { x: sx + 0.5, y: sy + 0.5 });
  }
  const here = state.map;
  for (const [name, v, size] of [['x', x, here.width], ['y', y, here.height]]) {
    if (v !== undefined && !(v >= 0 && v < size)) throw new CliError({ path: name, message: `--${name} ${v} is outside the map '${state.world.current}', which is ${here.width} by ${here.height} tiles` });
  }
  const { createFrame } = await import('../src/render/frame.ts');
  const { drawingOf } = await import('../src/render/views.ts');
  const { step } = await import('../src/sim/step.ts');
  const { REPLAY_DT } = await import('../src/sim/replay.ts');
  const { encodePng } = await import('./png.mjs');

  if (x !== undefined) state.player.x = x;
  if (y !== undefined) state.player.y = y;
  if (angle !== undefined) state.player.angle = angle;
  if (level === null) for (let i = 0; i < steps; i++) step(state, { axisX: 0, axisY: 0, turn: 0, toggleView: false }, REPLAY_DT);
  else state.field.values.fill(level);
  if (time !== undefined) state.time = time;
  state.view = view;
  const frame = createFrame(width, height);
  drawingOf(view).draw(state, frame);
  const out = resolve(flags.out);
  const png = encodePng(frame);
  try {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, png);
  } catch (error) {
    throw new CliError({ path: flags.out, message: `cannot write the PNG: ${error.code ?? error.message}` });
  }
  const { player } = state;
  return {
    ok: true,
    view,
    map: state.world.current,
    out,
    width,
    height,
    bytes: png.length,
    player: { x: player.x, y: player.y, angle: player.angle },
    explore: level === null ? { mode: 'sight', steps } : { mode: 'fill', level },
    text: `wrote ${flags.out} (${view}${mapName === undefined ? '' : `, map ${mapName}`}, ${width}x${height}, player at ${player.x}, ${player.y}, angle ${player.angle}, explore ${explore})`,
  };
}

/** The recording a command names: a file, or a name (with or without .json) in the game's recordings/. */
function recordingPath(id, dir, arg) {
  if (!arg) throw new CliError(`a recording is needed: a file, or one of ${recordingFiles(dir).join(', ') || '(this game holds none)'} in ${GAMES}/${id}/recordings/.`);
  const candidates = [resolve(arg), join(dir, 'recordings', arg), join(dir, 'recordings', `${arg}.json`)];
  const found = candidates.find(c => existsSync(c) && c.endsWith('.json'));
  if (!found) throw new CliError({ path: arg, message: `cannot read the recording: no such file, and ${id} has no recordings/${arg}.json (it has ${recordingFiles(dir).join(', ') || 'none'})` });
  return found;
}

async function play({ positional }) {
  const { id, dir } = game(positional);
  const { project, maps } = await boot(dir);
  const { replay, ReplayError, stepCount } = await import('../src/sim/replay.ts');
  const file = recordingPath(id, dir, positional[1]);
  let recording;
  try {
    recording = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new CliError({ path: positional[1], message: `cannot read the recording: ${error.code ?? error.message}` });
  }
  let result;
  try {
    result = replay(project, recording, maps);
  } catch (error) {
    if (error instanceof ReplayError) throw new CliError(error.message.split('\n').map(s => s.trim()).filter(Boolean));
    throw error;
  }
  const matches = result.digest === recording.digest;
  const out = {
    ok: matches,
    project: project.id,
    steps: stepCount(recording),
    digest: result.digest,
    stored: recording.digest,
    matches,
    checkpoints: result.checkpoints,
    text: `${matches ? 'replay matches' : 'replay DIFFERS'}: final digest ${result.digest}, stored ${recording.digest}, ${stepCount(recording)} steps\ncheckpoints: ${result.checkpoints.join(' ')}`,
  };
  if (!matches) out.problems = [{ path: 'digest', message: `final digest ${result.digest} differs from the stored ${recording.digest}` }];
  return out;
}

/** `film <game> <recording>`: the recording as an animated PNG and a strip of stills (tools/film.mjs). */
async function filmCommand({ positional, flags }) {
  const { id, dir } = game(positional);
  const { project, maps, atlases } = await boot(dir);
  const { FilmError, DEFAULT_STILLS, defaultOut, writeFilm } = await import('./film.mjs');
  const file = recordingPath(id, dir, positional[1]);
  let recording;
  try {
    recording = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new CliError({ path: positional[1], message: `cannot read the recording: ${error.code ?? error.message}` });
  }
  let size;
  if (flags.size !== undefined) {
    const m = /^(\d+)x(\d+)$/.exec(flags.size);
    if (!m || Number(m[1]) < 1 || Number(m[2]) < 1) throw new CliError(`--size must look like 240x160, not '${flags.size}'`);
    size = [Number(m[1]), Number(m[2])];
  }
  const stills = number(flags, 'stills') ?? DEFAULT_STILLS;
  if (!Number.isInteger(stills) || stills < 0) throw new CliError('--stills is a whole number of stills, 0 for none');
  const out = flags.out ?? defaultOut(id, positional[1]);
  try {
    const done = writeFilm({ project, maps, atlases }, recording, out, { view: flags.view, from: number(flags, 'from'), to: number(flags, 'to'), every: number(flags, 'every'), size, stills });
    return {
      ok: true, game: id, ...done,
      text: `wrote ${flags.out ?? out} (${done.frames} frames of ${done.width}x${done.height}, steps ${done.from} to ${done.to} of ${done.total}, one frame every ${done.every}, ${done.bytes} bytes)${done.strip ? ` and ${done.strip}` : ''}`,
    };
  } catch (error) {
    if (error instanceof FilmError) throw new CliError(error.problems);
    throw error;
  }
}

async function info({ positional }) {
  const { dir } = game(positional);
  const { project, maps } = await boot(dir);
  const world = project.world;
  const regionsOf = list => list.map(r => ({ name: r.name, hue: r.hue }));
  let mapInfo;
  let regions;
  if (Array.isArray(world.maps)) {
    mapInfo = world.maps.map(name => ({ name, width: maps[name].width, height: maps[name].height }));
    regions = world.maps.flatMap(name => regionsOf(maps[name].regions ?? []));
  } else {
    mapInfo = [{ name: '(generated)', width: world.width, height: world.height }];
    regions = regionsOf(world.regions ?? []);
  }
  const out = {
    ok: true,
    id: project.id,
    name: project.name,
    format: project.format,
    world: Array.isArray(world.maps) ? 'authored' : 'generated',
    maps: mapInfo,
    regions,
    species: project.species.length,
    moves: project.moves.length,
    recordings: recordingFiles(dir),
  };
  out.text = [
    `${out.name} (${out.id}), format ${out.format}, ${out.world} world`,
    ...mapInfo.map(m => `map ${m.name}: ${m.width}x${m.height}`),
    ...regions.map(r => `region ${r.name}: hue ${r.hue}`),
    `${out.species} species, ${out.moves} moves`,
    `recordings: ${out.recordings.join(', ') || 'none'}`,
  ].join('\n');
  return out;
}

async function warningsCommand({ positional }) {
  const { dir } = game(positional);
  const { stored, maps, strings } = await boot(dir);
  const { warnings } = await import('../src/studio/problems.ts');
  const list = await explained(warnings(stored, maps, strings).map(w => ({ path: w.path, message: w.message })));
  return { ok: true, warnings: list, text: list.length === 0 ? 'no warnings' : list.map(problemText).join('\n') };
}

/** `doctor <game>`: an order of goals that lights every beacon and finishes every task, found without playing, or what can never happen. */
async function doctorCommand({ positional }) {
  const { id, dir } = game(positional);
  const { project, maps } = await boot(dir);
  const { diagnose, diagnosisText } = await import('../src/studio/doctor.ts');
  const d = diagnose(project, maps);
  const out = { ok: d.findings.length === 0, game: id, checked: d.checked, totals: d.totals, order: d.order, findings: d.findings, stuck: [...d.stuck], text: diagnosisText(d) };
  if (!out.ok) out.problems = d.findings.map(f => ({ path: f.path, message: f.message }));
  return out;
}

async function test({ positional }) {
  const { id, dir } = game(positional);
  const { testGame } = await import('./game-test.mjs');
  const result = await testGame(dir);
  const failed = result.checks.filter(c => !c.ok);
  const lines = result.checks.flatMap(c => [`${c.ok ? 'ok' : 'FAIL'} ${c.name}`, ...c.problems.map(p => `    ${p}`)]);
  lines.push(failed.length === 0 ? `${id}: ${result.checks.length} checks, all ok` : `${id}: ${failed.length} of ${result.checks.length} checks failed`);
  const out = { ok: result.ok, game: id, checks: result.checks, text: lines.join('\n') };
  if (!result.ok) out.problems = failed.flatMap(c => c.problems.map(message => ({ path: c.name, message })));
  return out;
}

async function playthroughCommand({ positional, flags }) {
  const { id, dir } = game(positional);
  const { playthrough } = await import('./playthrough/index.mjs');
  const views = flags.view === undefined ? undefined : [flags.view];
  let rows;
  try {
    rows = await playthrough(dir, { views, check: flags.check === true, log: flags.verbose ? line => process.stderr.write(line + '\n') : () => {} });
  } catch (error) {
    if (error?.constructor?.name === 'StuckError') throw new CliError(`the scripted player is stuck: ${error.message}`);
    if (error instanceof Error && !error.stack?.includes('node:internal')) throw new CliError(error.message);
    throw error;
  }
  const same = rows.every(r => r.matches);
  const text = rows.map(r => `${r.view}: ${r.written ? 'wrote' : 'checked'} ${r.file}: ${r.stats.steps} steps, ${r.stats.seconds.toFixed(1)} s of game time, ${r.stats.battles} battles (${r.stats.won} won, ${r.stats.lost} lost, ${r.stats.fled} fled), digest ${r.digest}, ${r.matches ? 'identical to the stored file' : 'differs from the stored file'}`).join('\n');
  const out = { ok: flags.check === true ? same : true, game: id, recordings: rows.map(({ stats, ...r }) => ({ ...r, steps: stats.steps })), text };
  if (!out.ok) out.problems = rows.filter(r => !r.matches).map(r => ({ path: r.file, message: 'the stored recording differs from a fresh playthrough' }));
  return out;
}

async function list() {
  const { loadGame } = await import('./game-test.mjs');
  const ids = presentGameIds();
  const incubated = new Set(incubatedGameIds());
  const games = ids.map(id => {
    const dir = join(ROOT, GAMES, id);
    const loaded = loadGame(dir);
    const stored = loaded.stored ?? {};
    const names = (v) => (Array.isArray(v) ? v.length : 0);
    const maps = Array.isArray(stored.world?.maps) ? stored.world.maps.length : 1;
    const recordings = recordingFiles(dir).length;
    const status = loaded.problems.length === 0 ? 'valid' : `${loaded.problems.length} problem${loaded.problems.length === 1 ? '' : 's'}`;
    return { id, name: stored.name ?? id, status, ok: loaded.problems.length === 0, maps, species: names(stored.species), recordings, readme: existsSync(join(dir, 'README.md')), ...(incubated.has(id) ? { incubated: true } : {}) };
  });
  const width = Math.max(0, ...ids.map(i => i.length));
  const text = games.length === 0 ? 'no games under games/' : games.map(g => `${g.id.padEnd(width)}  ${g.name}: ${g.status}, ${g.maps} map${g.maps === 1 ? '' : 's'}, ${g.species} species, ${g.recordings} recording${g.recordings === 1 ? '' : 's'}${g.readme ? '' : ', no README'}${g.incubated ? ', in its own repository (a git submodule; not part of the studio\'s gate)' : ''}`).join('\n');
  const absent = absentGameIds();
  return { ok: true, games, ...(absent.length > 0 ? { absent } : {}), text: [text, ...absent.map(id => absentNote(id))].join('\n') };
}

async function exportCommand({ positional }) {
  const { id, dir } = game(positional);
  const { exportGame, ExportError } = await import('./export.mjs');
  const out = resolve(positional[1] ?? join('out', id));
  try {
    const files = exportGame(dir, out);
    return { ok: true, game: id, out, files: files.length, text: `exported ${files.length} files into ${out}` };
  } catch (error) {
    if (error instanceof ExportError) throw new CliError(error.problems);
    throw error;
  }
}

/** `press <game> <outDir>`: the game as its own repository's playable root (tools/press.mjs). */
async function pressCommand({ positional, flags }) {
  const { id, dir } = game(positional);
  if (positional[1] === undefined) throw new CliError('usage: press <game> <outDir> [--url <address>] [--studio-commit <sha>]');
  const { pressGame, PressError } = await import('./press.mjs');
  try {
    const { out, files, bytes, index } = pressGame(dir, resolve(positional[1]), { url: flags.url, studioCommit: flags['studio-commit'] });
    return { ok: true, game: id, out, files: files.length, bytes, version: index.game.version, studioCommit: index.studio.commit, text: `pressed ${files.length} files (${bytes} bytes) into ${out}: version ${index.game.version ?? 'none (no VERSION file)'}, studio commit ${index.studio.commit ?? 'unknown'}; serve it from the root of a branch, and open desktop/game.html to play without a server` };
  } catch (error) {
    if (error instanceof PressError) throw new CliError(error.problems);
    throw error;
  }
}

/** `site [outDir]`, `site --check`, `site --branch-tree <dir>`: the public site (tools/site.mjs); never contacts GitHub. */
async function siteCommand({ positional, flags }) {
  const { SiteError, siteCommand: run } = await import('./site.mjs');
  try {
    const result = await run({ outDir: positional[0], check: flags.check === true, branchTree: flags['branch-tree'], repo: flags.repo, url: flags.url, incubated: flags.incubated === true });
    if (result.problems) throw new CliError(result.problems);
    return result;
  } catch (error) {
    if (error instanceof SiteError) throw new CliError(error.problems);
    throw error;
  }
}

async function packageCommand({ positional }) {
  const { id, dir } = game(positional);
  const { exportGame, ExportError } = await import('./export.mjs');
  const { packageGame, PackageError } = await import('./package/package.mjs');
  const out = resolve(positional[1] ?? join('out', `${id}-desktop`));
  const scratch = mkdtempSync(join(tmpdir(), 'frontier-package-'));
  try {
    exportGame(dir, scratch);
    const files = packageGame(scratch, out);
    return { ok: true, game: id, out, files: files.length, text: `packaged ${files.length} files into ${out} (open game.html)` };
  } catch (error) {
    if (error instanceof ExportError || error instanceof PackageError) throw new CliError(error.problems);
    throw error;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** `build` runs the game's own build; a game that is not generated from a description has none. */
function buildCommand({ positional, flags }) {
  const { id, dir } = game(positional);
  const script = join(dir, 'build', 'build.mjs');
  if (!existsSync(script)) throw new CliError(`${id} has no build/build.mjs; it is edited by hand or in the studio.`);
  const run = spawnSync(process.execPath, flags.check ? [script, '--check'] : [script], { encoding: 'utf8' });
  const lines = text => (text || '').split('\n').filter(l => l.trim() !== '' && !/ExperimentalWarning|--trace-warnings/.test(l));
  if (run.status !== 0) throw new CliError(lines(run.stderr.length ? run.stderr : run.stdout));
  return { ok: true, game: id, output: lines(run.stdout), text: lines(run.stdout).join('\n') };
}

function created(result) {
  if (result.problems) throw new CliError(result.problems);
  return { ok: true, dir: result.dir, id: result.dir.split('/').pop(), text: `created ${result.dir}` };
}

/** `--languages es,fr` as a list of codes and `--hue 200` as a number; undefined when the option is absent. */
function newOptions(flags) {
  const languages = flags.languages === undefined ? undefined : flags.languages.split(',').map(l => l.trim()).filter(l => l !== '');
  const hue = number(flags, 'hue');
  return { languages, hue };
}

async function newCommand({ positional, flags }) {
  const { newGame } = await import('./new-game.mjs');
  const out = flags.out ? resolve(flags.out) : undefined;
  const more = newOptions(flags);
  if (flags.from !== undefined) return created(newGame({ from: flags.from, id: positional[0], name: flags.name, out, ...more }));
  if (positional.length !== 2) throw new CliError(`usage: new <template> <id> | new --from <game> <id>. The templates are: ${templateIds().join(', ')}.`);
  return created(newGame({ template: positional[0], id: positional[1], name: flags.name, out, ...more }));
}

async function fork({ positional, flags }) {
  const { newGame } = await import('./new-game.mjs');
  if (positional.length !== 2) throw new CliError('usage: fork <game> <id> [--name "Name"] [--languages es,fr] [--hue 0..359]');
  return created(newGame({ from: positional[0], id: positional[1], name: flags.name, out: flags.out ? resolve(flags.out) : undefined, ...newOptions(flags) }));
}

/** Starts a server and answers at once with its address; the process stays up while the server listens. */
async function serveCommand({ positional, flags }) {
  const { id, dir } = game(positional);
  const { startPlayerServer } = await import('./serve.mjs');
  const port = number(flags, 'port') ?? 5174;
  const server = await startPlayerServer(dir, { port }).catch(error => { throw new CliError(error.message); });
  return { ok: true, game: id, url: server.url, text: `serving ${id} (the exported game) at ${server.url}  (Ctrl-C to stop)`, server };
}

async function studioCommand({ positional, flags }) {
  const { id, dir } = game(positional);
  // The studio lists only the folders directly under games/; any other folder would open to "no game".
  const listed = join(ROOT, GAMES, id);
  if (!existsSync(listed) || realpathSync(dir) !== realpathSync(listed)) throw new CliError(`the studio opens only the games under ${GAMES}/; '${dir}' is elsewhere. Copy it into ${GAMES}/ first (serve plays it from anywhere).`);
  const { startStudioServer } = await import('./serve.mjs');
  const port = number(flags, 'port') ?? 5173;
  const server = await startStudioServer({ port }).catch(error => { throw new CliError(error.message); });
  const url = `${server.url}?game=${id}`;
  return { ok: true, game: id, url, text: `the studio, open on ${id}, at ${url}  (Ctrl-C to stop)`, server };
}

/** `engine [outDir]`: the bundle of the engine (tools/engine-bundle.mjs). */
async function engineCommand({ positional }) {
  const { buildEngine } = await import('./engine-bundle.mjs');
  const out = resolve(positional[0] ?? join('dist', 'engine'));
  try {
    const { js, dts } = buildEngine(out);
    return { ok: true, out, files: [js, dts], text: `wrote ${js} and ${dts}` };
  } catch (error) {
    throw new CliError(error.message);
  }
}

const COMMANDS = {
  validate, info, warnings: warningsCommand, doctor: doctorCommand, test, play, film: filmCommand, playthrough: playthroughCommand, render, list,
  export: exportCommand, package: packageCommand, press: pressCommand, site: siteCommand, engine: engineCommand, build: buildCommand, new: newCommand, fork, serve: serveCommand, studio: studioCommand,
  coverage: async args => (await import('./coverage.mjs')).coverageCommand(args, { CliError }),
};

/**
 * Runs one command line. Returns the exit code; prints through `write`. A command that starts a server keeps
 * its handle in `main.servers` (so a test can close it); the process stays alive while one listens.
 */
export async function main(argv, write = line => process.stdout.write(line + '\n')) {
  const json = argv.includes('--json');
  const fail = error => {
    const problems = error instanceof CliError ? error.problems : [{ path: '', message: error?.stack ?? String(error) }];
    if (json) write(JSON.stringify({ ok: false, problems }));
    else for (const p of problems) process.stderr.write(`error: ${problemText(p)}\n`);
    return 1;
  };
  try {
    const command = argv.find(a => !a.startsWith('--'));
    if (!command) throw new CliError(`usage: frontier <${Object.keys(COMMANDS).join('|')}> <game> ... [--json]`);
    const rest = argv.slice(argv.indexOf(command) + 1);
    if (!(command in COMMANDS)) throw new CliError(`unknown command '${command}'`);
    const result = await COMMANDS[command](parseArgs(rest));
    const { text, server, ...data } = result;
    if (server) main.servers.push(server);
    if (json) write(JSON.stringify({ command, ...data }));
    else {
      write(text);
      for (const p of data.problems ?? []) process.stderr.write(`error: ${problemText(p)}\n`);
    }
    return result.ok === false ? 1 : 0;
  } catch (error) {
    return fail(error);
  }
}
main.servers = [];

if (isMain(import.meta.url)) {
  requireNode();
  process.exitCode = await main(process.argv.slice(2));
}

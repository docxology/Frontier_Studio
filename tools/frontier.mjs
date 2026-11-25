// The studio without a browser, for agents.
//
//   node tools/frontier.mjs validate <projectDir>
//   node tools/frontier.mjs render <projectDir> --view topdown|firstperson|chase [--x N --y N --angle RADIANS]
//                                  [--explore 0..1 | --explore sight [--steps N]] [--time HOURS] [--size WxH] --out file.png
//   node tools/frontier.mjs play <projectDir> <recording.json>
//   node tools/frontier.mjs info <projectDir>
//   node tools/frontier.mjs new ...       (delegates to tools/new-project.mjs)
//   node tools/frontier.mjs export ...    (delegates to tools/export.mjs)
//   node tools/frontier.mjs package ...   (delegates to tools/package/package.mjs)
//
// Every subcommand takes --json: one JSON object on stdout and nothing else. Any problem
// exits non-zero, with the problems listed (as { path, message }) in the output.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, requireNode } from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Thrown for anything an agent should hear about; carries the list of problems. */
class CliError extends Error {
  constructor(problems) {
    const list = (Array.isArray(problems) ? problems : [problems]).map(p => (typeof p === 'string' ? { path: '', message: p } : p));
    super(list.map(p => (p.path ? `${p.path}: ${p.message}` : p.message)).join('\n'));
    this.problems = list;
  }
}

const VALUE_FLAGS = new Set(['view', 'x', 'y', 'angle', 'explore', 'size', 'out', 'steps', 'time']);

/** `{ positional, flags }`; `--json` is a switch, every other flag takes a value. */
export function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') flags.json = true;
    else if (a.startsWith('--')) {
      const name = a.slice(2);
      if (!VALUE_FLAGS.has(name)) throw new CliError(`unknown option --${name}`);
      const value = argv[++i];
      if (value === undefined) throw new CliError(`--${name} needs a value`);
      flags[name] = value;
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

/** Boots a project folder, or throws a CliError listing every problem. */
async function boot(dir) {
  const { readProjectFolder } = await import('./project.mjs');
  const { bootProject, ProjectError } = await import('../src/runtime/boot.ts');
  const folder = readProjectFolder(dir);
  if (folder.stored === null) throw new CliError(folder.problems);
  try {
    return { ...bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings }), maps: folder.maps, stored: folder.stored, readProblems: folder.problems };
  } catch (error) {
    if (error instanceof ProjectError) throw new CliError([...folder.problems, ...error.problems]);
    throw error;
  }
}

const needDir = positional => {
  if (!positional[0]) throw new CliError('a project folder is needed');
  return resolve(positional[0]);
};

// ---- Subcommands ------------------------------------------------------------

async function validate({ positional }) {
  const dir = needDir(positional);
  const { project, readProblems } = await boot(dir);
  if (readProblems.length > 0) throw new CliError(readProblems);
  return { ok: true, project: project.id, name: project.name, format: project.format, text: `${positional[0]} is a valid project (${project.id}).` };
}

const DEFAULT_SIZE = { topdown: [240, 160], firstperson: [160, 100], chase: [160, 100] };

async function render({ positional, flags }) {
  const dir = needDir(positional);
  const view = flags.view;
  if (view !== 'topdown' && view !== 'firstperson' && view !== 'chase') throw new CliError('--view must be topdown, firstperson or chase');
  if (!flags.out) throw new CliError('--out <file.png> is needed');
  let [width, height] = DEFAULT_SIZE[view];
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
  const { createFrame } = await import('../src/render/frame.ts');
  const { drawTopDown } = await import('../src/render/topdown.ts');
  const { drawFirstPerson } = await import('../src/render/firstperson.ts');
  const { drawChase } = await import('../src/render/chase.ts');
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
  (view === 'topdown' ? drawTopDown : view === 'chase' ? drawChase : drawFirstPerson)(state, frame);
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
    out,
    width,
    height,
    bytes: png.length,
    player: { x: player.x, y: player.y, angle: player.angle },
    explore: level === null ? { mode: 'sight', steps } : { mode: 'fill', level },
    text: `wrote ${flags.out} (${view}, ${width}x${height}, player at ${player.x}, ${player.y}, angle ${player.angle}, explore ${explore})`,
  };
}

async function play({ positional }) {
  const dir = needDir(positional);
  if (!positional[1]) throw new CliError('a recording file is needed');
  const { project, maps } = await boot(dir);
  const { replay, ReplayError, stepCount } = await import('../src/sim/replay.ts');
  let recording;
  try {
    recording = JSON.parse(readFileSync(resolve(positional[1]), 'utf8'));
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

async function info({ positional }) {
  const dir = needDir(positional);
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
  };
  out.text = [
    `${out.name} (${out.id}), format ${out.format}, ${out.world} world`,
    ...mapInfo.map(m => `map ${m.name}: ${m.width}x${m.height}`),
    ...regions.map(r => `region ${r.name}: hue ${r.hue}`),
    `${out.species} species, ${out.moves} moves`,
  ].join('\n');
  return out;
}

/** `new` and `export` live in their own tools; run them when this checkout has them. */
function delegate(file, argv, json) {
  const path = join(HERE, file);
  if (!existsSync(path)) {
    throw new CliError(`'${basename(file, '.mjs')}' is not available in this checkout (${file} does not exist).`);
  }
  // The delegated tools print plain text; with --json their output is wrapped so stdout stays one JSON object.
  const args = argv.filter(a => a !== '--json');
  const run = spawnSync(process.execPath, [path, ...args], json ? { encoding: 'utf8' } : { stdio: 'inherit' });
  if (run.error) throw new CliError(`could not run ${file}: ${run.error.message}`);
  const exit = run.status ?? 1;
  if (json) {
    const lines = text => (text || '').split('\n').filter(l => l.trim() !== '' && !/ExperimentalWarning|--trace-warnings/.test(l));
    process.stdout.write(JSON.stringify({ ok: exit === 0, command: basename(file, '.mjs'), output: lines(run.stdout), problems: exit === 0 ? [] : lines(run.stderr).map(message => ({ path: '', message })) }) + '\n');
  }
  return { exit, json };
}

const COMMANDS = { validate, render, play, info };
const DELEGATED = { new: 'new-project.mjs', export: 'export.mjs', package: 'package/package.mjs' };

/** Runs one command line. Returns the exit code; prints through `write`. */
export async function main(argv, write = line => process.stdout.write(line + '\n')) {
  const json = argv.includes('--json');
  const fail = error => {
    const problems = error instanceof CliError ? error.problems : [{ path: '', message: error?.stack ?? String(error) }];
    if (json) write(JSON.stringify({ ok: false, problems }));
    else for (const p of problems) process.stderr.write(`error: ${p.path ? `${p.path}: ` : ''}${p.message}\n`);
    return 1;
  };
  try {
    const command = argv.find(a => !a.startsWith('--'));
    if (!command) throw new CliError(`usage: frontier <${[...Object.keys(COMMANDS), ...Object.keys(DELEGATED)].join('|')}> ... [--json]`);
    const rest = argv.slice(argv.indexOf(command) + 1);
    if (command in DELEGATED) return delegate(DELEGATED[command], rest, json).exit;
    if (!(command in COMMANDS)) throw new CliError(`unknown command '${command}'`);
    const result = await COMMANDS[command](parseArgs(rest));
    const { text, ...data } = result;
    if (json) write(JSON.stringify({ command, ...data }));
    else {
      write(text);
      for (const p of data.problems ?? []) process.stderr.write(`error: ${p.path ? `${p.path}: ` : ''}${p.message}\n`);
    }
    return result.ok === false ? 1 : 0;
  } catch (error) {
    return fail(error);
  }
}

if (isMain(import.meta.url)) {
  requireNode();
  process.exitCode = await main(process.argv.slice(2));
}

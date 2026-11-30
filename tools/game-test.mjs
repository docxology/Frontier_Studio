// `frontier test`: everything that can be checked about one game folder without a browser.
//
// The standard checks, in order: the project (project.json, every map, every atlas image, as the studio
// reads them), its string tables, the provenance records of art/, every
// recording in recordings/ replayed against its stored digest, the plan in playthrough.mjs (when there is
// one) played again against the recordings it makes, and then whatever the folder declares:
// an optional games/<id>/checks.mjs exporting `checks`, a list of { name, run() } where run returns a
// sentence per problem (a promise is awaited).

import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { warnings } from '../src/studio/problems.ts';
import { ReplayError, replay, stepCount } from '../src/sim/replay.ts';
import { ProjectError, bootProject } from '../src/runtime/boot.ts';
import { MigrationError, migrate } from '../src/content/migrate.ts';
import { validateProject } from '../src/content/project.ts';
import { explain } from '../src/content/remedies.ts';
import { checkStrings } from '../src/content/strings.ts';
import { checkInterfaceStrings, interfaceKeys } from '../src/ui/strings.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { recordingFiles } from './games.mjs';
import { PLAN_FILE, playthrough } from './playthrough/index.mjs';
import { checkProvenance } from './provenance.mjs';
import { readProjectFolder } from './project.mjs';

/**
 * Loads a game folder the way the tools do: { stored, maps, atlases, strings, problems, booted }, where `problems`
 * are the sentences about reading and validating it and `booted` is the booted project (or null when it does not boot).
 */
export function loadGame(dir) {
  const folder = readProjectFolder(dir);
  const problems = folder.problems.map(p => `${p.path}: ${p.message}`);
  let booted = null;
  if (folder.stored !== null) {
    let migrated = null;
    try {
      migrated = migrate(folder.stored);
    } catch (error) {
      if (!(error instanceof MigrationError)) throw error;
      problems.push(`format: ${error.message}`);
    }
    if (migrated !== null) {
      const found = validateProject(migrated, generatorNames(), folder.maps);
      problems.push(...found.map(p => { const k = explain(p); return `${p.path || '(project)'}: ${p.message} [${k.code}] ${k.remedy} See docs/${k.doc}.`; }));
      if (found.length === 0) {
        try {
          booted = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
        } catch (error) {
          if (!(error instanceof ProjectError)) throw error;
        }
      }
    }
  }
  return { ...folder, problems, booted };
}

/** The studio's warnings for a game, as { path, message }. Empty when the project does not load. */
export function gameWarnings(dir) {
  const { stored, maps, strings, booted } = loadGame(dir);
  return booted ? warnings(stored, maps, strings).map(w => ({ path: w.path, message: w.message })) : [];
}

/** Replays one recording file of a game; returns a sentence per problem (none when it replays to its digest). */
export function replayProblems(game, file) {
  let recording;
  try {
    recording = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return [`cannot read the recording: ${error.code ?? error.message}`];
  }
  try {
    const result = replay(game.booted.project, recording, game.maps);
    return result.digest === recording.digest ? [] : [`the final digest ${result.digest} differs from the stored ${recording.digest} (${stepCount(recording)} steps)`];
  } catch (error) {
    if (error instanceof ReplayError) return error.message.split('\n').map(s => s.trim()).filter(Boolean);
    throw error;
  }
}

/** The declared checks of a game folder: a list of { name, run }, empty when it has no checks.mjs. */
export async function declaredChecks(dir) {
  const file = join(dir, 'checks.mjs');
  if (!existsSync(file)) return [];
  const module = await import(pathToFileURL(file).href);
  if (!Array.isArray(module.checks) || module.checks.some(c => typeof c?.name !== 'string' || typeof c?.run !== 'function')) throw new Error(`${file} must export checks: a list of { name, run() }.`);
  return module.checks;
}

/** Runs every check on the game folder `dir`. Returns { ok, checks: [{ name, ok, problems }] }. */
export async function testGame(dir) {
  const checks = [];
  const add = (name, problems) => checks.push({ name, ok: problems.length === 0, problems });
  const game = loadGame(dir);
  add('project: project.json, its maps and its atlas images read and validate', game.problems);
  const strings = game.problems.length === 0 && game.booted !== null ? [...checkStrings(game.booted.project, game.maps, game.strings, new Set(interfaceKeys())), ...checkInterfaceStrings(game.strings)].map(p => `${p.path}: ${p.message}`) : ['not checked: the project does not load'];
  add('strings: every listed language has a table and no table holds a key that matches nothing (project text or interface words)', strings);
  const art = join(dir, 'art');
  add('art: every file under art/ has a provenance record', existsSync(art) ? checkProvenance(art, { label: 'art' }) : []);
  const recordings = recordingFiles(dir);
  for (const name of recordings) {
    add(`recording: recordings/${name} replays to its stored digest`, game.booted === null ? ['not replayed: the project does not boot'] : replayProblems(game, join(dir, 'recordings', name)));
  }
  if (recordings.length === 0) add('recordings: none to replay', []);
  if (existsSync(join(dir, PLAN_FILE))) {
    let rows = [];
    let problems = [];
    try {
      rows = game.booted === null ? [] : await playthrough(dir, { check: true });
    } catch (error) {
      problems = [`the scripted player failed: ${error.message}`];
    }
    if (game.booted === null) problems = ['not played: the project does not boot'];
    for (const r of rows) if (!r.matches) problems.push(`${r.file} differs from a fresh playthrough of the plan; run node tools/frontier.mjs playthrough ${basename(dir)}`);
    add(`playthrough: the plan in ${PLAN_FILE} regenerates the stored recordings byte for byte`, problems);
  }
  for (const check of await declaredChecks(dir)) add(`declared: ${check.name}`, ((await check.run()) ?? []).map(String));
  return { ok: checks.every(c => c.ok), checks };
}

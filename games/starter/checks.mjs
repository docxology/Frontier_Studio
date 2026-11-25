// The checks this game declares, which `node tools/frontier.mjs test starter` runs after the standard ones
// (tools/game-test.mjs). Each is { name, run() } and run() returns a sentence per problem, or nothing.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Runs a script of this game's build/ with --check and turns a non-zero exit into its message. */
const script = file => () => {
  const run = spawnSync(process.execPath, [join(HERE, 'build', file), '--check'], { encoding: 'utf8' });
  if (run.status === 0) return [];
  return (run.stdout + run.stderr).split('\n').map(l => l.trim()).filter(l => l && !/ExperimentalWarning|--trace-warnings/.test(l));
};

export const checks = [
  { name: 'build: the project, maps and Spanish match a fresh run of build/build.mjs', run: script('build.mjs') },
  { name: 'art: the tileset image matches a fresh run of build/draw-tiles.mjs', run: script('draw-tiles.mjs') },
];

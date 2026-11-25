// Re-stamp the stored digest of every committed recording after a deliberate
// change to how the simulation behaves. The inputs are kept; only the digest moves.
//
//   node tools/rerecord.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAMES, gameDir, gameIds, recordingFiles } from './games.mjs';
import { requireNode } from './lib.mjs';

requireNode();
const { replay } = await import('../src/sim/replay.ts');
const { readProject } = await import('../tests/support/project.ts');

for (const id of gameIds()) {
  const dir = join(gameDir(id), 'recordings');
  const { stored: project, maps } = readProject(id);
  for (const name of recordingFiles(gameDir(id))) {
    const file = join(dir, name);
    const recording = JSON.parse(readFileSync(file, 'utf8'));
    const digest = replay(project, recording, maps).digest;
    console.log(`${digest === recording.digest ? 'same   ' : 'changed'} ${GAMES}/${id}/recordings/${name}  ${recording.digest} -> ${digest}`);
    writeFileSync(file, JSON.stringify({ ...recording, digest }) + '\n');
  }
}

// Re-stamp the stored digest of every committed recording after a deliberate
// change to how the simulation behaves. The inputs are kept; only the digest moves.
//
//   node tools/rerecord.mjs

import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, requireNode } from './lib.mjs';

requireNode();
const { replay } = await import('../src/sim/replay.ts');
const { readProject } = await import('../tests/support/project.ts');

for (const id of readdirSync(join(ROOT, 'projects'))) {
  const dir = join(ROOT, 'projects', id, 'recordings');
  if (!existsSync(dir)) continue;
  const { stored: project, maps } = readProject(id);
  for (const name of readdirSync(dir).filter(n => n.endsWith('.json'))) {
    const file = join(dir, name);
    const recording = JSON.parse(readFileSync(file, 'utf8'));
    const digest = replay(project, recording, maps).digest;
    console.log(`${digest === recording.digest ? 'same   ' : 'changed'} projects/${id}/recordings/${name}  ${recording.digest} -> ${digest}`);
    writeFileSync(file, JSON.stringify({ ...recording, digest }) + '\n');
  }
}

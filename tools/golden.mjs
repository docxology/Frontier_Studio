// Golden frames: the three views (top-down, first person, chase) drawn from fixed scenes, each stored as a digest and a PNG.
//
//   node tools/golden.mjs            compare fresh renders with the stored digests
//   node tools/golden.mjs --record   re-record every digest and PNG on purpose

import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { digest, encodePng, GOLDEN_DIR, readDigests, scenes } from '../tests/golden/scenes.ts';
import { isMain, requireNode } from './lib.mjs';

requireNode();

const dir = fileURLToPath(GOLDEN_DIR);

/** Re-renders every scene and replaces the stored digests and PNGs. */
export function record() {
  mkdirSync(dir, { recursive: true });
  const digests = {};
  for (const scene of scenes()) {
    const frame = scene.render();
    digests[scene.name] = digest(frame);
    writeFileSync(`${dir}${scene.name}.png`, encodePng(frame));
  }
  for (const file of readdirSync(dir)) if (file.endsWith('.png') && !(file.slice(0, -4) in digests)) rmSync(`${dir}${file}`);
  writeFileSync(`${dir}digests.json`, JSON.stringify(digests, null, 2) + '\n');
  return Object.keys(digests).length;
}

/** The scenes whose fresh render differs from the stored digest, as readable sentences. */
export function compare() {
  const stored = readDigests();
  const problems = [];
  const names = new Set();
  for (const scene of scenes()) {
    names.add(scene.name);
    if (!(scene.name in stored)) problems.push(`${scene.name}: no stored digest`);
    else if (digest(scene.render()) !== stored[scene.name]) problems.push(`${scene.name}: the frame changed`);
  }
  for (const name of Object.keys(stored)) if (!names.has(name)) problems.push(`${name}: stored, but no such scene`);
  return problems;
}

if (isMain(import.meta.url)) {
  if (process.argv.includes('--record')) console.log(`recorded ${record()} golden frames in tests/golden/`);
  else {
    const problems = compare();
    for (const p of problems) console.log(`FAIL ${p}`);
    if (problems.length) {
      console.log('If the change is intended, re-record with: node tools/golden.mjs --record');
      process.exit(1);
    }
    console.log('ok golden frames match');
  }
}

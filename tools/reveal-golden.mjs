// The golden table of the reveal contract: reveal(e) at 101 points, applyReveal on a fixed colour set.
//
//   node tools/reveal-golden.mjs            compare the code with tests/reveal.golden.json
//   node tools/reveal-golden.mjs --record   rewrite the table on purpose

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { REVEAL_GOLDEN, diffTables, revealTable } from '../tests/golden/reveal-table.ts';
import { isMain, requireNode } from './lib.mjs';

/** Rewrite the stored table from the current code. Returns the number of rows written. */
export function record() {
  const table = revealTable();
  writeFileSync(fileURLToPath(REVEAL_GOLDEN), JSON.stringify(table, null, 1) + '\n');
  return table.reveal.length + table.apply.length;
}

/** Differences between the code and the stored table, as sentences. */
export function compare() {
  return diffTables(revealTable(), JSON.parse(readFileSync(fileURLToPath(REVEAL_GOLDEN), 'utf8')));
}

if (isMain(import.meta.url)) {
  requireNode();
  if (process.argv.includes('--record')) {
    console.log(`wrote tests/reveal.golden.json (${record()} rows)`);
  } else {
    const problems = compare();
    for (const p of problems) console.error(p);
    if (problems.length) process.exit(1);
    console.log('the reveal table matches');
  }
}

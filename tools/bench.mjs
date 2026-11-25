// Times the three views (top-down, first person, chase) over a fixed scene and prints milliseconds per frame.
// Exits non-zero when a frame exceeds the budget by half. See docs/PERFORMANCE.md.
//
//   node tools/bench.mjs            (or: npm run bench)

import { isMain, requireNode } from './lib.mjs';

requireNode();
import { drawChase } from '../src/render/chase.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { bootFromDisk } from '../tests/support/project.ts';
import { defaultGame } from './games.mjs';

/** Milliseconds a frame at a shipped size may take; a frame twice as wide and tall has four times the pixels, so four times the budget. The bench fails when a frame exceeds its budget by half. Keep docs/PERFORMANCE.md in step. */
export const BUDGET_MS = 8;
export const FAIL_FACTOR = 1.5;

const WARMUP = 20;
const FRAMES = 100;
/** Frame sizes as shipped (the playtest and the player), and twice that in each direction. */
const SIZES = [
  ['top-down', drawTopDown, 240, 160],
  ['first-person', drawFirstPerson, 320, 200],
  // The chase view draws at the first-person size and has the first-person budget.
  ['chase', drawChase, 320, 200],
];

/** The fixed scene: the default game (studio.json) at its spawn point with every tile fully explored (all reveal work active). */
function scene() {
  const { state } = bootFromDisk(defaultGame());
  state.field.values.fill(1);
  return state;
}

/** Median and worst milliseconds over FRAMES draws after WARMUP draws. */
function time(draw, state, frame) {
  for (let i = 0; i < WARMUP; i++) draw(state, frame);
  const ms = [];
  for (let i = 0; i < FRAMES; i++) {
    const t = performance.now();
    draw(state, frame);
    ms.push(performance.now() - t);
  }
  ms.sort((a, b) => a - b);
  return { median: ms[FRAMES >> 1], worst: ms[FRAMES - 1] };
}

/** Runs every case; returns the rows and whether all stayed within budget * FAIL_FACTOR. */
export function bench() {
  const state = scene();
  const rows = [];
  for (const [name, draw, w, h] of SIZES) {
    for (const scale of [1, 2]) {
      const { median, worst } = time(draw, state, createFrame(w * scale, h * scale));
      rows.push({ view: name, size: `${w * scale}x${h * scale}`, median, worst, budget: BUDGET_MS * scale * scale, over: median > BUDGET_MS * scale * scale * FAIL_FACTOR });
    }
  }
  return { rows, ok: rows.every(r => !r.over) };
}

if (isMain(import.meta.url)) {
  const { rows, ok } = bench();
  console.log(`node ${process.version}, ${FRAMES} frames after ${WARMUP} warm-up, budget ${BUDGET_MS} ms per shipped-size frame, 4x for double size; fails above 1.5x budget (median)`);
  console.log('view          size      median ms  worst ms  budget ms');
  for (const r of rows) console.log(`${r.view.padEnd(13)} ${r.size.padEnd(9)} ${r.median.toFixed(2).padStart(9)}  ${r.worst.toFixed(2).padStart(8)}  ${String(r.budget).padStart(9)}${r.over ? '  OVER BUDGET' : ''}`);
  if (!ok) {
    console.error('FAIL a frame exceeded the budget by half');
    process.exit(1);
  }
}

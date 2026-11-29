// Times the three views across the full and ragged exploration scenes.
// Exits non-zero when a median exceeds its budget by half. See docs/PERFORMANCE.md.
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

/** The same spawn, with half of each row explored and partial levels along its edges. */
function raggedScene() {
  const { state } = bootFromDisk(defaultGame());
  const { width, height, values } = state.field;
  const span = Math.floor(width / 2);
  const origin = Math.floor(state.player.x);
  const shifts = [0, 2, -1, 3, -2];
  for (let y = 0; y < height; y++) {
    const edge = origin + shifts[y % shifts.length];
    for (let x = 0; x < width; x++) {
      const offset = ((x - edge) % width + width) % width;
      values[y * width + x] = offset < span
        ? Math.min(1, Math.min(offset + 1, span - offset) / 3)
        : 0;
    }
  }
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

/** Measure the full scene by default. The CLI also includes the ragged frontier. */
export function bench({ includeRagged = false, measure = time } = {}) {
  const scenes = [['full', scene()]];
  if (includeRagged) scenes.push(['ragged', raggedScene()]);
  const rows = [];
  for (const [name, draw, w, h] of SIZES) {
    for (const scale of [1, 2]) {
      const budget = BUDGET_MS * scale * scale;
      for (const [label, state] of scenes) {
        const { median, worst } = measure(draw, state, createFrame(w * scale, h * scale));
        rows.push({
          scene: label, view: name, size: `${w * scale}x${h * scale}`, median, worst, budget,
          overBudget: median > budget,
          over: median > budget * FAIL_FACTOR,
        });
      }
    }
  }
  return { rows, ok: rows.every(r => !r.over) };
}

if (isMain(import.meta.url)) {
  const { rows, ok } = bench({ includeRagged: true });
  console.log(`node ${process.version}, ${FRAMES} frames after ${WARMUP} warm-up, budget ${BUDGET_MS} ms per shipped-size frame, 4x for double size; fails above ${FAIL_FACTOR}x budget (median)`);
  console.log('view          size      scene     median ms  worst ms  budget ms');
  for (const r of rows) {
    const status = r.over ? '  OVER BUDGET (FAIL)' : r.overBudget ? '  OVER BUDGET' : '';
    console.log(`${r.view.padEnd(13)} ${r.size.padEnd(9)} ${r.scene.padEnd(8)} ${r.median.toFixed(2).padStart(9)}  ${r.worst.toFixed(2).padStart(8)}  ${String(r.budget).padStart(9)}${status}`);
  }
  if (!ok) {
    console.error('FAIL a frame exceeded the budget by half');
    process.exit(1);
  }
}

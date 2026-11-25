// Records the frame times the architecture manuscript states, in tools/manuscripts/measurements.json.
//
//   node tools/manuscripts/measure.mjs
//
// Timing depends on the machine, so the numbers are measured here, on demand, and committed as data; the
// manuscript's tokens read that file and never run a timer (a token that changed between two runs would
// make the PDF's digest unstable). The record says what was measured, on what, and when.
//
// It runs the repository's own benchmark (tools/bench.mjs) three times and reports, for each case, the
// lowest and highest of the three medians. It then times the one case the benchmark has not got: the
// same scene with exploration rising from 0 at the left edge of the map to 1 at the right, so that mist
// and its noise, detail blending and smoothing between tiles are all at work. The method of that case
// is the benchmark's: the warm-up and frame counts and the median are the same.

import { writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { join } from 'node:path';
import { BUDGET_MS, FAIL_FACTOR, bench } from '../bench.mjs';
import { ROOT, isMain, requireNode } from '../lib.mjs';
import { drawChase } from '../../src/render/chase.ts';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { createFrame } from '../../src/render/frame.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import { bootFromDisk } from '../../tests/support/project.ts';
import { defaultGame, gameDir } from '../games.mjs';

/** The game the manuscripts draw and count: the studio's default game (studio.json). */
const EXAMPLE_GAME = defaultGame();

requireNode();

export const MEASUREMENTS = join(ROOT, 'tools', 'manuscripts', 'measurements.json');

const RUNS = 3;
const WARMUP = 20;
const FRAMES = 100;

const median = (draw, state, frame) => {
  for (let i = 0; i < WARMUP; i++) draw(state, frame);
  const ms = [];
  for (let i = 0; i < FRAMES; i++) {
    const t = performance.now();
    draw(state, frame);
    ms.push(performance.now() - t);
  }
  ms.sort((a, b) => a - b);
  return ms[FRAMES >> 1];
};

/** The starter at its spawn point with exploration rising along x from 0 to 1. */
function gradient() {
  const { state } = bootFromDisk(EXAMPLE_GAME);
  const { width, height, values } = state.field;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) values[y * width + x] = x / (width - 1);
  return state;
}

const one = v => Math.round(v * 10) / 10;

export function measure() {
  const runs = Array.from({ length: RUNS }, () => bench().rows);
  const cases = runs[0].map((row, i) => {
    const medians = runs.map(r => r[i].median);
    return { view: row.view, size: row.size, low: one(Math.min(...medians)), high: one(Math.max(...medians)), budget: row.budget };
  });
  const state = gradient();
  const gradients = [['top-down', drawTopDown, 240, 160], ['first-person', drawFirstPerson, 320, 200], ['chase', drawChase, 320, 200]].map(([view, draw, w, h]) => {
    const medians = Array.from({ length: RUNS }, () => median(draw, state, createFrame(w, h)));
    return { view, size: `${w}x${h}`, low: one(Math.min(...medians)), high: one(Math.max(...medians)) };
  });
  return {
    note: 'Written by tools/manuscripts/measure.mjs. Each figure is the lowest or highest of three medians, in milliseconds per frame, from the benchmark (every tile fully explored) and from the gradient scene (exploration rising across the map).',
    measuredOn: new Date().toISOString().slice(0, 10),
    machine: `${cpus()[0].model}, ${platform()} ${release()}`,
    node: process.version,
    runs: RUNS,
    warmup: WARMUP,
    frames: FRAMES,
    budgetMs: BUDGET_MS,
    failFactor: FAIL_FACTOR,
    benchmark: cases,
    gradient: gradients,
  };
}

if (isMain(import.meta.url)) {
  const record = measure();
  writeFileSync(MEASUREMENTS, JSON.stringify(record, null, 2) + '\n');
  console.log(JSON.stringify(record, null, 2));
}

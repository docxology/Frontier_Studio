import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameState } from '../src/sim/state.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { BUDGET_MS, FAIL_FACTOR, bench } from '../tools/bench.mjs';

test('the benchmark pairs the full and ragged scenes at each view and size', () => {
  const scenes = new Set<GameState>();
  const measure = (_draw: unknown, state: GameState) => {
    scenes.add(state);
    return { median: 0, worst: 0 };
  };
  const { rows, ok } = bench({ includeRagged: true, measure });
  assert.equal(ok, true);
  assert.equal(rows.length, 12);
  assert.equal(scenes.size, 2);
  const [full, ragged] = [...scenes];
  assert.ok(full && ragged);
  assert.deepEqual(ragged.player, full.player);
  assert.ok(full.field.values.every(value => value === 1));
  const { width, height, values } = ragged.field;
  const firstExplored = new Set<number>();
  for (let y = 0; y < height; y++) {
    const row = values.subarray(y * width, (y + 1) * width);
    assert.equal(row.filter(value => value > 0).length, Math.floor(width / 2));
    firstExplored.add(row.findIndex(value => value > 0));
  }
  assert.ok(values.some(value => value > 0 && value < 1));
  assert.ok(firstExplored.size > 1);

  const cases = new Map<string, string[]>();
  for (const row of rows) {
    const key = `${row.view} ${row.size}`;
    const labels = cases.get(key) ?? [];
    labels.push(row.scene);
    cases.set(key, labels);
  }
  assert.equal(cases.size, 6);
  for (const labels of cases.values()) assert.deepEqual(labels, ['full', 'ragged']);
  assert.equal(bench({ measure }).rows.length, 6);
});

test('the nominal budget and failure threshold apply to both scenes', () => {
  const failureThreshold = BUDGET_MS * FAIL_FACTOR;
  for (const median of [BUDGET_MS, BUDGET_MS + 1, failureThreshold, failureThreshold + 1]) {
    const { rows, ok } = bench({ includeRagged: true, measure: () => ({ median, worst: median }) });
    const shipped = rows.filter((row: { budget: number }) => row.budget === BUDGET_MS);
    assert.equal(shipped.length, 6);
    assert.equal(ok, median <= failureThreshold);
    for (const row of shipped) {
      assert.equal(row.overBudget, median > BUDGET_MS);
      assert.equal(row.over, median > failureThreshold);
    }
  }
});

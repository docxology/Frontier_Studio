import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

/** Wait for a page that finishes real I/O, instead of counting event-loop turns. */
export async function waitFor(check: () => boolean, expected: string): Promise<void> {
  const deadline = performance.now() + 15_000;
  while (!check() && performance.now() < deadline) await delay(10);
  assert.ok(check(), `timed out waiting for ${expected}`);
}

export function waitForText(read: () => string, expected: RegExp | string): Promise<void> {
  return waitFor(() => typeof expected === 'string' ? read().includes(expected) : expected.test(read()), String(expected));
}

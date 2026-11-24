import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDiagnostics, installGlobalHandlers } from '../src/app/diagnostics.ts';
import { createLoopGuard } from '../src/studio/playtest/guard.ts';

test('diagnostics keep message, stack, time and source, bounded to the limit', () => {
  let t = 100;
  const d = createDiagnostics(3, () => t++);
  let heard = 0;
  d.subscribe(() => heard++);
  d.record(new Error('boom'), 'error');
  d.record('plain text', 'unhandledrejection');
  const first = d.list()[0]!;
  assert.equal(first.message, 'boom');
  assert.match(first.stack, /boom/);
  assert.equal(first.time, 100);
  assert.equal(d.list()[1]!.message, 'plain text');
  for (let i = 0; i < 5; i++) d.record(new Error(`e${i}`), 'error');
  assert.deepEqual(d.list().map(x => x.message), ['e2', 'e3', 'e4']);
  assert.equal(heard, 7);
  d.clear();
  assert.equal(d.list().length, 0);
  assert.throws(() => createDiagnostics(0), /positive/);
});

test('global handlers record errors and rejections', () => {
  const handlers: Record<string, (e: never) => void> = {};
  const target = { addEventListener: (type: string, fn: (e: never) => void) => { handlers[type] = fn; } };
  const d = createDiagnostics();
  const seen: string[] = [];
  installGlobalHandlers(target as never, d, (e) => seen.push(e.message));
  handlers.error!({ error: new Error('thrown') } as never);
  handlers.unhandledrejection!({ reason: new Error('rejected') } as never);
  assert.deepEqual(d.list().map(x => x.source), ['error', 'unhandledrejection']);
  assert.deepEqual(seen, ['thrown', 'rejected']);
});

test('a throwing tick stops the loop once, reports once, and resumes on request', () => {
  const reported: unknown[] = [];
  const guard = createLoopGuard((e) => reported.push(e));
  let ticks = 0;
  const bad = () => { ticks++; throw new Error('step failed'); };
  for (let i = 0; i < 10; i++) guard.run(bad);
  assert.equal(ticks, 1);
  assert.equal(reported.length, 1);
  assert.equal(guard.stopped, true);
  guard.resume();
  guard.run(() => { ticks++; });
  assert.equal(ticks, 2);
  assert.equal(guard.stopped, false);
});

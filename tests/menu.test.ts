// The menu framework: the screen stack, the cursor, held keys, and the overlay on both views' frames.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame, type View } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import {
  CLOSE, createScreen, drawMenu, menuOpen, menuRect, NO_MENU_INPUT, openMenu, pausesWorld, POP, push, REPEAT_DELAY, REPEAT_INTERVAL,
  stepMenu, STAY, topScreen, type MenuInput, type MenuStack,
} from '../src/ui/menu.ts';
import { createPauseMenu, PAUSE_DESTINATIONS } from '../src/ui/screens/pause.ts';
import { bootFromDisk } from './support/project.ts';

const press = (stack: MenuStack, ...buttons: (keyof MenuInput)[]) => {
  const input = { ...NO_MENU_INPUT } as Record<string, boolean>;
  for (const b of buttons) input[b] = true;
  stepMenu(stack, input as unknown as MenuInput, 1 / 60);
  stepMenu(stack, NO_MENU_INPUT, 1 / 60);
};
const labels = (s: MenuStack) => topScreen(s)!.items[topScreen(s)!.cursor]!.label;

test('pause menu: open, move, wrap both ways, confirm into a placeholder naming its backlog key, cancel back, resume closes', () => {
  const m = openMenu(createPauseMenu());
  assert.deepEqual(topScreen(m)!.items.map(i => i.label), ['Party', 'Bag', 'Index', 'Journal', 'Storage', 'World map', 'Save', 'Settings', 'Resume']);
  assert.ok(pausesWorld(m));
  assert.equal(labels(m), 'Party');
  press(m, 'up');
  assert.equal(labels(m), 'Resume');
  press(m, 'down');
  assert.equal(labels(m), 'Party');
  press(m, 'down');
  assert.equal(labels(m), 'Bag');
  press(m, 'confirm');
  assert.equal(m.screens.length, 2);
  assert.equal(topScreen(m)!.title, 'Bag');
  assert.match(topScreen(m)!.body!, /C-08/);
  press(m, 'cancel');
  assert.equal(m.screens.length, 1);
  assert.equal(labels(m), 'Bag');
  press(m, 'cancel');
  assert.equal(menuOpen(m), false);
  assert.equal(pausesWorld(m), false);
});

test('pause menu: every destination names the right key and Back returns to it', () => {
  const keys: Record<string, string> = { Party: 'C-06', Bag: 'C-08', Index: 'C-06', Journal: 'C-13', Storage: 'C-12', 'World map': 'T-07', Save: 'X-03' };
  for (const [label, key] of PAUSE_DESTINATIONS) {
    if (!(label in keys)) continue;
    const m = openMenu(createPauseMenu());
    while (labels(m) !== label) press(m, 'down');
    press(m, 'confirm');
    assert.match(topScreen(m)!.body!, new RegExp(key), label);
    press(m, 'confirm'); // the only item is Back
    assert.equal(topScreen(m)!.title, 'Paused');
  }
  const m = openMenu(createPauseMenu());
  for (let i = 0; i < 8; i++) press(m, 'down');
  assert.equal(labels(m), 'Resume');
  press(m, 'confirm');
  assert.equal(menuOpen(m), false);
});

test('cursor skips disabled items, wraps past them, and stays put when nothing is enabled', () => {
  const item = (label: string, enabled = true) => ({ label, enabled, onConfirm: () => STAY });
  const m = openMenu(createScreen({ title: 't', items: [item('a', false), item('b'), item('c', false), item('d'), item('e', false)] }));
  assert.equal(labels(m), 'b', 'starts on the first enabled item');
  press(m, 'down');
  assert.equal(labels(m), 'd');
  press(m, 'down');
  assert.equal(labels(m), 'b', 'wraps past the disabled end');
  press(m, 'up');
  assert.equal(labels(m), 'd');
  const dead = openMenu(createScreen({ title: 't', items: [item('x', false), item('y', false)] }));
  press(dead, 'down');
  press(dead, 'confirm');
  assert.equal(topScreen(dead)!.cursor, 0);
  assert.equal(dead.screens.length, 1);
});

test('confirm on a disabled item does nothing; actions push, pop, close and stay', () => {
  let confirmed = 0;
  const sub = createScreen({ title: 'sub', items: [{ label: 'back', onConfirm: () => POP }] });
  const root = createScreen({
    title: 'root',
    items: [
      { label: 'off', enabled: false, onConfirm: () => { confirmed++; return STAY; } },
      { label: 'stay', onConfirm: () => { confirmed++; return STAY; } },
      { label: 'into', onConfirm: () => push(sub) },
      { label: 'shut', onConfirm: () => CLOSE },
    ],
  });
  const m = openMenu(root);
  press(m, 'confirm');
  assert.equal(confirmed, 1);
  assert.equal(m.screens.length, 1);
  press(m, 'down');
  press(m, 'confirm');
  assert.equal(topScreen(m)!.title, 'sub');
  press(m, 'confirm');
  assert.equal(topScreen(m)!.title, 'root');
  press(m, 'down');
  press(m, 'confirm');
  assert.equal(menuOpen(m), false);
});

test('a long list scrolls to keep the cursor in view, in both directions and across a wrap', () => {
  const items = Array.from({ length: 9 }, (_, i) => ({ label: `item ${i}`, onConfirm: () => STAY }));
  const s = createScreen({ title: 'long', items, rows: 4 });
  const m = openMenu(s);
  for (let i = 0; i < 3; i++) press(m, 'down');
  assert.equal(s.scroll, 0);
  press(m, 'down');
  assert.equal(s.scroll, 1);
  for (let i = 0; i < 4; i++) press(m, 'down');
  assert.equal(s.cursor, 8);
  assert.equal(s.scroll, 5);
  press(m, 'down');
  assert.deepEqual([s.cursor, s.scroll], [0, 0]);
  press(m, 'up');
  assert.deepEqual([s.cursor, s.scroll], [8, 5]);
  for (let i = 0; i < 8; i++) press(m, 'up');
  assert.deepEqual([s.cursor, s.scroll], [0, 0]);
});

test('blocking: a non-blocking screen alone does not pause the world; a blocking one anywhere in the stack does', () => {
  const hud = createScreen({ title: 'hint', blocking: false, items: [{ label: 'ok', onConfirm: () => push(createScreen({ title: 'deep', items: [] })) }] });
  const m = openMenu(hud);
  assert.equal(pausesWorld(m), false);
  press(m, 'confirm');
  assert.equal(pausesWorld(m), true);
  assert.equal(topScreen(m)!.cursor, 0, 'an empty screen has a harmless cursor');
  press(m, 'confirm');
  press(m, 'up');
  assert.equal(m.screens.length, 2);
});

test('a held button counts once; directions repeat after the delay at the interval', () => {
  const s = createScreen({ title: 'l', items: Array.from({ length: 30 }, (_, i) => ({ label: `i${i}`, onConfirm: () => STAY })) });
  const m = openMenu(s);
  const down = { ...NO_MENU_INPUT, down: true };
  stepMenu(m, down, 0);
  assert.equal(s.cursor, 1);
  stepMenu(m, down, REPEAT_DELAY - 0.01);
  assert.equal(s.cursor, 1, 'held but not yet repeating');
  stepMenu(m, down, 0.02);
  assert.equal(s.cursor, 2, 'first repeat once the delay has passed');
  stepMenu(m, down, REPEAT_INTERVAL / 2);
  assert.equal(s.cursor, 2, 'half an interval later, nothing');
  stepMenu(m, down, REPEAT_INTERVAL / 2);
  assert.equal(s.cursor, 3, 'then one per interval');
  stepMenu(m, NO_MENU_INPUT, 1 / 60);
  stepMenu(m, down, 1 / 60);
  assert.equal(s.cursor, 4, 'releasing and pressing again is a new press');
});

test('a held confirm or cancel never repeats', () => {
  let confirmed = 0;
  const m = openMenu(createScreen({ title: 'c', items: [{ label: 'x', onConfirm: () => { confirmed++; return STAY; } }] }));
  for (let i = 0; i < 120; i++) stepMenu(m, { ...NO_MENU_INPUT, confirm: true }, 1 / 60);
  assert.equal(confirmed, 1);
  const n = openMenu(createPauseMenu());
  press(n, 'confirm');
  for (let i = 0; i < 120; i++) stepMenu(n, { ...NO_MENU_INPUT, cancel: true }, 1 / 60);
  assert.equal(n.screens.length, 1, 'one cancel closed the placeholder only');
});

test('left and right call the item adjuster', () => {
  const seen: number[] = [];
  const m = openMenu(createScreen({ title: 'a', items: [{ label: 'vol', onConfirm: () => STAY, onAdjust: d => { seen.push(d); } }] }));
  press(m, 'left');
  press(m, 'right');
  assert.deepEqual(seen, [-1, 1]);
});

/** The bounding box of every pixel that differs between two frames. */
function diffBox(a: Frame, b: Frame) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const i = (y * a.width + x) * 4;
    if ([0, 1, 2].some(k => a.data[i + k] !== b.data[i + k])) { count++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return { x0, y0, x1, y1, count };
}

for (const [name, draw, w, h] of [['top-down', drawTopDown, 240, 160], ['first person', drawFirstPerson, 320, 200]] as [string, View, number, number][]) {
  test(`overlay on the ${name} frame changes only the panel area`, () => {
    const { state } = bootFromDisk();
    const before = createFrame(w, h);
    draw(state, before);
    const after = createFrame(w, h);
    after.data.set(before.data);
    const m = openMenu(createPauseMenu());
    const box = drawMenu(after, m)!;
    const rect = menuRect(w, h, topScreen(m)!);
    assert.deepEqual([box.x, box.y, box.width, box.height], [rect.x, rect.y, rect.width, rect.height]);
    const d = diffBox(before, after);
    assert.ok(d.count > 0);
    assert.ok(d.x0 >= rect.x && d.y0 >= rect.y && d.x1 < rect.x + rect.width && d.y1 < rect.y + rect.height, 'nothing outside the panel');
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= w && rect.y + rect.height <= h, 'the panel fits the frame');
    // Moving the cursor changes the picture, still inside the panel.
    const moved = createFrame(w, h);
    moved.data.set(before.data);
    press(m, 'down');
    drawMenu(moved, m);
    const d2 = diffBox(after, moved);
    assert.ok(d2.count > 0 && d2.x0 >= rect.x && d2.x1 < rect.x + rect.width && d2.y0 >= rect.y && d2.y1 < rect.y + rect.height);
  });
}

test('drawMenu on a closed stack draws nothing and returns null', () => {
  const m = openMenu(createPauseMenu());
  m.screens.length = 0;
  const f = createFrame(240, 160);
  assert.equal(drawMenu(f, m), null);
  assert.ok(f.data.every(v => v === 0));
});

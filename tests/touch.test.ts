import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeIntents, MAX_LOOK } from '../src/input/merge.ts';
import { LONG_PRESS_SECONDS, TOUCH_DEFAULTS, TOUCH_VIEW_CHOICES, createTouchState, zoneAt } from '../src/input/touch.ts';
import { IDLE, type ViewMode } from '../src/sim/state.ts';

const W = 400;
const R = TOUCH_DEFAULTS.radius;
const VIEWS: ViewMode[] = ['topdown', 'firstperson'];

test('zones: the left half moves, the right half looks', () => {
  assert.equal(zoneAt(10, W), 'move');
  assert.equal(zoneAt(199, W), 'move');
  assert.equal(zoneAt(200, W), 'look');
});

for (const view of VIEWS) {
  test(`${view}: the floating pad gives the four directions from where the thumb landed`, () => {
    const cases: Array<[number, number, number, number]> = [[R, 0, 1, 0], [-R, 0, -1, 0], [0, R, 0, 1], [0, -R, 0, -1]];
    for (const [dx, dy, ax, ay] of cases) {
      const s = createTouchState();
      s.down(1, 100, 100, W);
      s.move(1, 100 + dx, 100 + dy);
      const i = s.read(view);
      assert.equal(i.axisX, ax);
      assert.equal(i.axisY, ay);
      assert.equal(i.turn, 0);
    }
  });

  test(`${view}: a thumb inside the dead zone gives nothing, and a long drag is clamped`, () => {
    const s = createTouchState();
    s.down(1, 100, 100, W);
    s.move(1, 100 + R * TOUCH_DEFAULTS.deadZone * 0.9, 100);
    assert.equal(s.read(view).axisX, 0);
    s.move(1, 100 + R * 5, 100 - R * 5);
    const i = s.read(view);
    assert.ok(Math.hypot(i.axisX, i.axisY) <= 1 + 1e-9);
    assert.ok(i.axisX > 0 && i.axisY < 0);
  });

  test(`${view}: the view toggle fires once per tap`, () => {
    const s = createTouchState();
    assert.equal(s.read(view).toggleView, false);
    s.tapToggle();
    assert.equal(s.read(view).toggleView, true);
    assert.equal(s.read(view).toggleView, false);
    s.tapToggle();
    s.tapToggle();
    assert.equal(s.read(view).toggleView, true);
    assert.equal(s.read(view).toggleView, false);
  });
}

test('on the ground a drag in the right half turns by its movement, read once', () => {
  const s = createTouchState();
  s.down(2, 300, 100, W);
  s.move(2, 350, 140);
  const i = s.read('firstperson');
  assert.ok(Math.abs(i.look! - 50 * TOUCH_DEFAULTS.lookSensitivity) < 1e-12);
  assert.equal(i.axisX, 0);
  assert.equal(i.axisY, 0);
  assert.equal(s.read('firstperson').look, 0);
  s.move(2, 330, 140);
  assert.ok(s.read('firstperson').look! < 0);
});

test('look comes only from the right half, and never from above', () => {
  const left = createTouchState();
  left.down(1, 100, 100, W);
  left.move(1, 190, 100);
  assert.equal(left.read('firstperson').look, 0);
  const right = createTouchState();
  right.down(2, 300, 100, W);
  right.move(2, 380, 100);
  assert.equal(right.read('topdown').look, 0);
  assert.equal(right.read('topdown').axisX, 0);
});

test('a single huge drag cannot turn past the limit', () => {
  const s = createTouchState();
  s.down(2, 300, 100, W);
  s.move(2, 300 + 1e6, 100);
  assert.equal(s.read('firstperson').look, MAX_LOOK);
});

test('sprint only when the stick is at its edge on the ground', () => {
  const s = createTouchState();
  s.down(1, 100, 100, W);
  s.move(1, 100, 100 - R * 0.6);
  assert.equal(s.read('firstperson').sprint, false);
  s.move(1, 100, 100 - R * 2);
  assert.equal(s.read('firstperson').sprint, true);
  assert.equal(s.read('topdown').sprint, false);
  s.up(1);
  assert.equal(s.read('firstperson').sprint, false);
});

test('both thumbs at once move and look; a second finger in a held zone is ignored', () => {
  const s = createTouchState();
  s.down(1, 100, 100, W);
  s.down(2, 300, 100, W);
  s.down(3, 50, 50, W);
  s.move(1, 100, 100 - R);
  s.move(2, 320, 100);
  s.move(3, 50, 0);
  const i = s.read('firstperson');
  assert.equal(i.axisY, -1);
  assert.ok(i.look! > 0);
  assert.equal(s.touches.length, 2);
});

test('merging a touch intent with an idle keyboard gives the touch intent', () => {
  const s = createTouchState();
  s.down(1, 100, 100, W);
  s.move(1, 100 + R, 100);
  s.tapToggle();
  const touch = s.read('firstperson');
  const merged = mergeIntents(IDLE, touch);
  assert.deepEqual(merged, { ...IDLE, ...touch, look: touch.look ?? 0, sprint: touch.sprint ?? false });
  assert.equal(merged.axisX, 1);
  assert.equal(merged.toggleView, true);
});

test('a quick press of Switch view is a tap and steps once; the press is not a choice', () => {
  const s = createTouchState();
  s.viewDown();
  s.readUi(LONG_PRESS_SECONDS / 2);
  assert.equal(s.choosing, false);
  s.viewUp();
  const i = s.read('topdown');
  assert.equal(i.toggleView, true);
  assert.equal(i.setView, undefined);
  assert.equal(s.read('topdown').toggleView, false);
  s.viewUp(); // a release with no press does nothing
  assert.equal(s.read('topdown').toggleView, false);
});

test('holding Switch view opens three choices, and each view is one gesture away', () => {
  for (const { view } of TOUCH_VIEW_CHOICES) {
    // Hold, slide onto the choice, lift: one gesture.
    const slid = createTouchState();
    slid.viewDown();
    for (let t = 0; t < LONG_PRESS_SECONDS; t += 1 / 60) slid.readUi(1 / 60);
    assert.equal(slid.choosing, true, 'the choices open once the hold is long enough');
    slid.viewOver(view);
    assert.equal(slid.over, view);
    slid.viewUp();
    assert.equal(slid.choosing, false);
    const a = slid.read('firstperson');
    assert.equal(a.setView, view);
    assert.equal(a.toggleView, false);
    assert.equal(slid.read('firstperson').setView, undefined, 'one choice, once');
    // Hold, lift, tap the choice: the choices wait for the tap.
    const tapped = createTouchState();
    tapped.viewDown();
    tapped.readUi(LONG_PRESS_SECONDS);
    tapped.viewUp();
    assert.equal(tapped.choosing, true, 'lifting without choosing leaves them open');
    assert.equal(tapped.read('chase').setView, undefined);
    tapped.chooseView(view);
    assert.equal(tapped.choosing, false);
    assert.equal(tapped.read('chase').setView, view);
  }
  assert.deepEqual(TOUCH_VIEW_CHOICES.map(c => c.view), ['topdown', 'chase', 'firstperson']);
});

test('the choices can be closed without choosing, and an unknown view is refused', () => {
  const s = createTouchState();
  s.viewDown();
  s.readUi(1);
  s.viewUp();
  s.closeChoices();
  assert.equal(s.choosing, false);
  assert.equal(s.read('topdown').setView, undefined);
  assert.throws(() => s.chooseView('sideways' as never), RangeError);
  s.viewDown();
  s.readUi(1);
  s.viewOver('chase');
  s.viewUp();
  s.viewOver('topdown'); // not holding any more: ignored
  assert.equal(s.over, null);
});

test('a choice or a close while the first finger still holds ends the hold, so the choices do not open again', () => {
  const closed = createTouchState();
  closed.viewDown();
  closed.readUi(1);
  assert.equal(closed.choosing, true);
  closed.closeChoices();
  closed.readUi(1 / 60);
  assert.equal(closed.choosing, false, 'a touch elsewhere closed them for good');
  closed.viewUp();
  assert.equal(closed.read('topdown').toggleView, false, 'and the lift of the first finger steps nothing');
  const chosen = createTouchState();
  chosen.viewDown();
  chosen.readUi(1);
  chosen.chooseView('chase'); // a second finger tapped a choice
  chosen.readUi(1 / 60);
  assert.equal(chosen.choosing, false);
  chosen.viewUp();
  assert.equal(chosen.read('topdown').setView, 'chase');
  assert.equal(chosen.read('topdown').toggleView, false);
});

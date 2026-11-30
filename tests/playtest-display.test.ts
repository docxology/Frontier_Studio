// The Playtest reads its own Settings rows (S-22): the prompt, the ground display and the first minute's hints, drawn
// by the studio's settings as the exported player draws them by its own. The pictures are real frames from the real
// views, drawn with the options the Playtest passes (src/studio/playtest/display.ts); the page itself needs a browser.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bootFromDisk } from './support/project.ts';
import { createViewSet } from '../src/render/views.ts';
import { regionKey } from '../src/core/textkeys.ts';
import { createSettingsStore, type Settings } from '../src/settings/store.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { createHintWatch, createHints, drawHint, HINTS } from '../src/ui/notices.ts';
import { tr } from '../src/ui/strings.ts';
import { playtestHintText, playtestHudOptions } from '../src/studio/playtest/display.ts';

const settingsWith = (patch: Partial<Settings> = {}) => {
  const store = createSettingsStore(() => new Map<string, string>() as never, () => false);
  store.update(patch);
  return store;
};

/** Standing south of the starter's road sign, facing it. */
const atTheSign = (view: GameState['view']): GameState => {
  const { state } = bootFromDisk();
  Object.assign(state.player, { x: 11.5, y: 18.5, angle: -Math.PI / 2 });
  state.view = view;
  return state;
};

const hashOf = (data: Uint8ClampedArray | Uint8Array): number => {
  let h = 2166136261;
  for (const v of data) h = Math.imul(h ^ v, 16777619) >>> 0;
  return h;
};

/** The picture of `view` with the heads-up display the Playtest draws for `settings`. */
const picture = (view: 'topdown' | 'chase' | 'firstperson', settings: Partial<Settings>, device: 'keys' | 'pad' | 'touch' = 'keys'): number => {
  const state = atTheSign(view);
  const s = settingsWith(settings).get();
  const slot = createViewSet().slot(view);
  slot.draw(state, slot.frame, {});
  slot.hud?.(slot.frame, state, playtestHudOptions(s, state, device, (id, name) => tr(regionKey(state.story.map, id), name)));
  return hashOf(slot.frame.data);
};

/** What the Playtest drew before S-22: the options it passed and nothing else. */
const before = (view: 'topdown' | 'chase' | 'firstperson'): number => {
  const state = atTheSign(view);
  const slot = createViewSet().slot(view);
  slot.draw(state, slot.frame, {});
  slot.hud?.(slot.frame, state, { reducedMotion: settingsWith().get().reducedMotion, regionName: (id, name) => tr(regionKey(state.story.map, id), name) });
  return hashOf(slot.frame.data);
};

test('with the rows at their defaults, every view is drawn byte for byte as the Playtest drew it before', () => {
  for (const view of ['topdown', 'chase', 'firstperson'] as const) assert.equal(picture(view, {}), before(view), view);
});

test('the Prompt row takes the prompt off the picture and back, in each view', () => {
  for (const view of ['topdown', 'chase', 'firstperson'] as const) {
    const on = picture(view, { prompt: true });
    const off = picture(view, { prompt: false });
    assert.notEqual(on, off, `${view}: the picture differs by what the prompt draws`);
    assert.equal(picture(view, { prompt: false }), off, `${view}: turned off is stable`);
    assert.equal(picture(view, { prompt: true }), on, `${view}: turned on again, the picture returns`);
  }
});

test('the Ground display row takes the compass, corner map and region name off the chase and first-person pictures, and leaves the top-down picture alone', () => {
  for (const view of ['chase', 'firstperson'] as const) {
    const all = picture(view, {});
    const noDisplay = picture(view, { groundDisplay: false });
    const neither = picture(view, { prompt: false, groundDisplay: false });
    assert.equal(new Set([all, noDisplay, neither, picture(view, { prompt: false })]).size, 4, `${view}: each row changes the picture, the two together change it again`);
  }
  assert.equal(picture('topdown', { groundDisplay: false }), picture('topdown', {}), 'from above there is no ground display to take off');
});

test('the prompt names the button of the device in use, from the studio\'s key bindings', () => {
  const state = atTheSign('topdown');
  const s = settingsWith().get();
  const name = (device: 'keys' | 'pad' | 'touch') => playtestHudOptions(s, state, device, (_, n) => n).interactKey;
  assert.equal(name('keys'), 'F');
  assert.equal(name('pad'), 'A');
  assert.equal(name('touch'), 'OK');
  assert.notEqual(picture('topdown', {}, 'pad'), picture('topdown', {}, 'keys'), 'the label is drawn');
});

test('the first minute\'s hints come once, by the studio\'s settings, and the Hints row shows them again', () => {
  const store = settingsWith();
  const state = atTheSign('topdown');
  const hints = createHints(() => store.get().hintsSeen, id => store.update({ hintsSeen: [...store.get().hintsSeen, id] }));
  const allSeen = () => HINTS.every(id => store.get().hintsSeen.includes(id));
  const watch = createHintWatch(state, hints, allSeen);
  const play = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      step(state, IDLE, 1 / 60);
      watch.step(state, 1 / 60, false, false);
    }
  };
  assert.equal(hints.current, null, 'nothing before play');
  play(6);
  const first = hints.current;
  assert.equal(first, 'interact', 'standing at the sign, the hint for what can be used comes first');
  const text = playtestHintText(hints.current, 'keys', store.get(), state.view);
  assert.ok(text !== null && text.length > 0);
  assert.equal(playtestHintText(null, 'keys', store.get(), state.view), null);
  assert.notEqual(playtestHintText(hints.current, 'touch', store.get(), state.view), text, 'a hint speaks in the terms of the device in use');
  const slot = createViewSet().slot('topdown');
  slot.draw(state, slot.frame, {});
  const bare = hashOf(slot.frame.data);
  drawHint(slot.frame, text!);
  assert.notEqual(hashOf(slot.frame.data), bare, 'the hint is drawn over the picture');
  play(12);
  assert.ok(store.get().hintsSeen.includes(first!), 'a hint that ends is remembered in the studio\'s settings');
  // The Hints row: confirming it empties the list, and the hints begin again.
  store.update({ hintsSeen: [...HINTS] });
  const finished = createHints(() => store.get().hintsSeen, () => assert.fail('every hint was seen'));
  const quiet = createHintWatch(state, finished, allSeen);
  for (let t = 0; t < 120; t += 1 / 60) quiet.step(state, 1 / 60, false, false);
  assert.equal(finished.current, null, 'with every hint seen none is shown');
  store.update({ hintsSeen: [] });
  const again = createHints(() => store.get().hintsSeen, id => store.update({ hintsSeen: [...store.get().hintsSeen, id] }));
  const second = createHintWatch(state, again, allSeen);
  for (let t = 0; t < 6; t += 1 / 60) second.step(state, 1 / 60, false, false);
  assert.equal(again.current, first, 'after the Hints row empties the list the first hint comes again');
});

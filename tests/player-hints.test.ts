// A first minute that teaches itself (Q-15): at most four hints, each once when its moment comes, in the words of the
// device in use, remembered in the game's own settings; a returning player sees none, and a Settings row shows them
// again. The moments are decided in Node (src/ui/notices.ts, src/player/device.ts); the page tests run the exported
// player and read what it said.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { DEFAULT_BINDINGS } from '../src/input/bindings.ts';
import { hintWords } from '../src/player/device.ts';
import { playerSettingsKey } from '../src/settings/store.ts';
import { HINT_GAP, HINT_MAX, HINT_MIN, HINTS, createHints, hintText, type HintContext, type HintDevice, type HintId } from '../src/ui/notices.ts';
import { INTERFACE_TABLES, setLanguage } from '../src/ui/strings.ts';
import { GAME, HANDS, exportPlayer, goTo, holdPad, tapKey, type ExportedPlayer } from './support/player-drive.ts';
import { seedSave } from './support/seed-save.ts';

const words = (device: HintDevice) => hintWords(device, DEFAULT_BINDINGS, 'topdown', 'Switch view');
const text = (id: HintId, device: HintDevice) => hintText(id, device, words(device));
const idle: HintContext = { dt: 0.1, busy: false, played: 0, walked: 0, viewChanges: 0, facing: false, interactions: 0, menuOpens: 0 };

/** Plays a minute for a player who does the thing each hint asks as soon as it appears, and returns the order the hints came in. */
function minute(seen: string[]): { shown: HintId[]; remembered: HintId[] } {
  const remembered: HintId[] = [];
  const hints = createHints(() => seen, id => void (seen.push(id), remembered.push(id)));
  const shown: HintId[] = [];
  const c = { ...idle };
  const sums = { played: 0, walked: 0, viewChanges: 0, facing: false, interactions: 0, menuOpens: 0 };
  for (let t = 0; t < 600; t++) {
    sums.played += 0.1;
    sums.facing = t > 300; // a sign comes into view half a minute in
    const now = hints.current;
    if (now === 'walk') sums.walked += 0.1; // walking, while the hint asks for it
    if (now === 'view' && t % 5 === 0) sums.viewChanges++;
    if (now === 'interact') sums.interactions++;
    if (now === 'menu') sums.menuOpens++;
    hints.step({ ...c, ...sums });
    if (hints.current !== null && shown.at(-1) !== hints.current) shown.push(hints.current);
  }
  return { shown, remembered };
}

describe('the four hints, in Node', () => {
  it('a new player sees walk, view, interact and menu, each once, and each is remembered', () => {
    const seen: string[] = [];
    const { shown, remembered } = minute(seen);
    assert.deepEqual(shown.length, 4);
    assert.deepEqual([...shown].sort(), [...HINTS].sort());
    assert.deepEqual(remembered, shown, 'each is remembered as it ends, in order');
    assert.deepEqual(seen, shown);
    assert.equal(new Set(shown).size, 4);
  });

  it('a returning player, whose settings remember all four, sees none', () => {
    const seen = [...HINTS];
    const { shown, remembered } = minute(seen);
    assert.deepEqual(shown, []);
    assert.deepEqual(remembered, []);
  });

  it('a hint waits for its moment: interact for a thing to use, view for a while on foot, menu for a minute', () => {
    const seen: string[] = ['walk'];
    const hints = createHints(() => seen, id => void seen.push(id));
    for (let t = 0; t < 100; t++) hints.step({ ...idle, played: 5 + t * 0.1 });
    assert.equal(hints.current, null, 'ten seconds in, with nothing to use: nothing is due');
    hints.step({ ...idle, played: 16, facing: true });
    assert.equal(hints.current, 'interact', 'a thing in front is the moment for interact');
    const late = createHints(() => ['walk', 'interact'], () => {});
    late.step({ ...idle, played: 26 });
    assert.equal(late.current, 'view');
    const last = createHints(() => ['walk', 'interact', 'view'], () => {});
    last.step({ ...idle, played: 49 });
    assert.equal(last.current, null);
    last.step({ ...idle, played: 51 });
    assert.equal(last.current, 'menu');
  });

  it('a hint stays at least a moment, goes when done or after its limit, and waits while something else is said', () => {
    const seen: string[] = [];
    const hints = createHints(() => seen, id => void seen.push(id));
    hints.step({ ...idle, played: 1 });
    assert.equal(hints.current, 'walk');
    hints.step({ ...idle, played: 1.1, walked: 5 });
    assert.equal(hints.current, 'walk', 'walking at once does not take it off before it was read');
    for (let t = 0; t < HINT_MIN * 10; t++) hints.step({ ...idle, played: 2 + t * 0.1, walked: 5, busy: true });
    assert.equal(hints.current, 'walk', 'its clock stops while a box or a menu holds the player');
    hints.step({ ...idle, dt: HINT_MIN, played: 5, walked: 5 });
    assert.equal(hints.current, null);
    assert.deepEqual(seen, ['walk']);
    // A hint nobody acts on still goes after its limit.
    const slow = createHints(() => seen, id => void seen.push(id));
    slow.step({ ...idle, played: 26, walked: 5 });
    assert.equal(slow.current, 'view');
    slow.step({ ...idle, dt: HINT_MAX, played: 40, walked: 5 });
    assert.equal(slow.current, null);
    assert.deepEqual(seen, ['walk', 'view']);
    assert.ok(HINT_GAP > 0 && HINT_MIN < HINT_MAX);
  });

  it('each hint speaks in the terms of the device: keys, a pad\'s buttons, the touch screen\'s', () => {
    const k = (id: HintId) => text(id, 'keys');
    assert.match(k('walk'), /Walk with W A S D\./);
    assert.match(k('walk'), /Stand still a moment: the ground wakes/, 'the first minute says what standing still does');
    assert.match(k('view'), /Press V .*1, 2 and 3/);
    assert.match(k('interact'), /Press F to read/);
    assert.match(k('menu'), /Press Tab \/ P for the pause menu/);
    const p = (id: HintId) => text(id, 'pad');
    assert.match(p('walk'), /left stick or the directional pad/);
    assert.match(p('view'), /Press Y to step through the views, or hold it and press LB, RB, RT to choose one/);
    assert.match(p('interact'), /Press A to read/);
    assert.match(p('menu'), /Press Start for the pause menu/);
    const t = (id: HintId) => text(id, 'touch');
    assert.match(t('walk'), /Drag on the left half of the screen to walk/);
    assert.match(t('view'), /Tap Switch view to step through the views; hold it to choose one/);
    assert.match(t('interact'), /Tap OK to read/);
    assert.match(t('menu'), /Tap Menu for the pause menu/);
    // And no hint names a key the player has since changed it from: the words come from the bindings.
    const rebound = { ...DEFAULT_BINDINGS, topdown: { ...DEFAULT_BINDINGS.topdown, interact: ['KeyG'] } };
    assert.match(hintText('interact', 'keys', hintWords('keys', rebound, 'topdown', 'Switch view')), /Press G to read/);
  });

  it('the hints are in Spanish too, with the same words in the same places', () => {
    for (const id of HINTS) for (const device of ['keys', 'pad', 'touch'] as const) assert.ok(INTERFACE_TABLES.es![`hint.${id}.${device}`], `hint.${id}.${device}`);
    setLanguage('es');
    try {
      assert.match(text('walk', 'keys'), /Camina con W A S D/);
      assert.match(text('menu', 'touch'), /Toca Menu/);
    } finally {
      setLanguage('en');
    }
  });
});

describe('the hints in the exported player', () => {
  let player: ExportedPlayer;
  before(() => void (player = exportPlayer()));
  after(() => player.cleanup());
  const hintsIn = (lines: readonly string[], device: HintDevice) => HINTS.filter(id => lines.includes(text(id, device)));
  const order = (lines: readonly string[], device: HintDevice) => lines.filter(l => HINTS.some(id => l === text(id, device)));

  it('on a keyboard, a new player is told to walk, how to switch the view, what to use and about the menu, each once', async () => {
    const storage = new Map<string, string>();
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(60);
      assert.deepEqual(order(page.liveLines(), 'keys'), [text('walk', 'keys')], 'walking first, and only that');
      page.key('keydown', 'KeyA');
      page.run(40);
      page.key('keyup', 'KeyA');
      page.run(24, 250); // the hint is done and some quiet passes
      assert.deepEqual(order(page.liveLines(), 'keys'), [text('walk', 'keys')], 'nothing else is due yet: no sign in front, little walked, little time');
      // Up to the sign and facing it: its moment for interact.
      tapKey(page, 'KeyW', 20);
      page.key('keydown', 'KeyD');
      page.run(150);
      page.key('keyup', 'KeyD');
      page.run(80, 250);
      assert.ok(page.liveLines().includes(text('interact', 'keys')), `interact came: ${JSON.stringify(order(page.liveLines(), 'keys'))}`);
      tapKey(page, 'KeyF', 30); // read the sign
      for (let i = 0; i < 6; i++) tapKey(page, 'Enter', 30);
      tapKey(page, 'KeyV'); // and switch the view, as the hint for it says
      tapKey(page, 'Digit1', 4);
      page.run(300, 250); // a minute and a half in: the pause menu is the last
      const told = order(page.liveLines(), 'keys');
      assert.equal(told.length, 4, `four, each once: ${JSON.stringify(told)}`);
      assert.equal(new Set(told).size, 4);
      assert.equal(told[0], text('walk', 'keys'));
      assert.equal(told[3], text('menu', 'keys'));
      assert.deepEqual([...told].sort(), HINTS.map(id => text(id, 'keys')).sort());
    });
    assert.deepEqual(JSON.parse(storage.get(playerSettingsKey(GAME))!).hintsSeen.sort(), [...HINTS].sort(), 'all four are remembered in the game\'s settings');
    // The same player, back another day, sees none.
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(400, 250);
      for (const device of ['keys', 'pad', 'touch'] as const) assert.deepEqual(hintsIn(page.liveLines(), device), [], `no ${device} hint for a returning player`);
    });
  });

  it('on a pad and on touch the same hints come, in the words of the device', async () => {
    // A pad: begun with A, so the pad is the device in use.
    await player.boot({}, page => {
      holdPad(page, [0], 3);
      page.run(100, 250); // idle: walking is offered, and the rest follow with time
      page.run(250, 250);
      assert.deepEqual(order(page.liveLines(), 'pad'), [text('walk', 'pad'), text('view', 'pad'), text('menu', 'pad')], 'a player standing still is told to walk, how to switch, and the menu, once each');
      assert.deepEqual(hintsIn(page.liveLines(), 'keys'), []);
    });
    await player.boot({ coarse: true }, page => {
      page.start.dispatch('click', {});
      page.run(100, 250);
      page.run(250, 250);
      assert.deepEqual(order(page.liveLines(), 'touch'), [text('walk', 'touch'), text('view', 'touch'), text('menu', 'touch')]);
      assert.deepEqual(hintsIn(page.liveLines(), 'keys'), []);
    });
    // And facing a sign: the interact hint names the button of each.
    for (const [device, options] of [['touch', { coarse: true }], ['pad', {}]] as const) {
      const storage = new Map<string, string>();
      seedSave(storage, s => { s.player.x = 11.5; s.player.y = 18.5; s.player.angle = -Math.PI / 2; });
      player.settings(storage, { hintsSeen: ['walk', 'view', 'menu'] });
      await player.boot({ storage, ...options }, page => {
        if (device === 'pad') holdPad(page, [0], 3);
        else page.start.dispatch('click', {});
        page.run(20, 250);
        assert.deepEqual(order(page.liveLines(), device), [text('interact', device)]);
      });
    }
  });

  it('a Settings row shows the hints again', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, { hintsSeen: [...HINTS] });
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(40, 250);
      assert.deepEqual(hintsIn(page.liveLines(), 'keys'), []);
      const hands = HANDS[0]!;
      hands.menu(page);
      goTo(page, hands, /Settings, \d+ of/);
      hands.accept(page);
      goTo(page, hands, /Hints: 4 of 4 shown/);
      hands.accept(page);
      assert.match(page.liveLines().at(-1)!, /Hints: 0 of 4 shown/);
      assert.deepEqual(JSON.parse(page.storage.get(playerSettingsKey(GAME))!).hintsSeen, []);
      hands.back(page);
      hands.back(page);
      page.run(10, 250);
      assert.ok(page.liveLines().includes(text('walk', 'keys')), 'the first hint is back');
    });
  });
});

// A player's page a screen reader can follow (Q-17): everything the game says as pixels is also said as text into a
// live region of the page, so with the picture hidden the region alone lets a player read a sign, choose a battle
// action and change a setting; and the Settings hold High contrast and the key list. The page is the exported player
// run in a stand-in; the tests never look at the canvas.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { DEFAULT_BINDINGS } from '../src/input/bindings.ts';
import { createKeyCapture } from '../src/player/keys-screen.ts';
import { playerSettingsKey } from '../src/settings/store.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { createAnnouncer, describeScreen } from '../src/ui/announce.ts';
import { createScreen, POP } from '../src/ui/menu.ts';
import { HINTS, createNotices } from '../src/ui/notices.ts';
import { createEventBus } from '../src/sim/events.ts';
import { GAME, HANDS, exportPlayer, goTo, tapKey, tapPad, type ExportedPlayer } from './support/player-drive.ts';
import { seedSave } from './support/seed-save.ts';
import { bootFromDisk } from './support/project.ts';

const SEEN = { hintsSeen: [...HINTS] };

describe('what the game says, as text', () => {
  it('a watched source is said when it changes, not again while it stays, and again after it goes away', () => {
    const a = createAnnouncer();
    a.watch('box', 'Hello.');
    a.watch('box', 'Hello.');
    a.watch('menu', 'Paused.');
    assert.deepEqual(a.take(), ['Hello.', 'Paused.']);
    a.watch('box', 'Hello.');
    assert.deepEqual(a.take(), [], 'the same words, still there');
    a.watch('box', null);
    a.watch('box', 'Hello.');
    assert.deepEqual(a.take(), ['Hello.'], 'said again once it came back');
    a.watch('screen', 'Keys. A, 1 of 2.', 'Keys. Read me once. A, 1 of 2.');
    a.watch('screen', 'Keys. A, 1 of 2.', 'Keys. A, 1 of 2.');
    a.watch('screen', 'Keys. B, 2 of 2.');
    assert.deepEqual(a.take(), ['Keys. Read me once. A, 1 of 2.', 'Keys. B, 2 of 2.'], 'what is said on a change can be more than what is compared');
    a.say('Saved.');
    a.say('Saved.');
    a.say('   ');
    assert.deepEqual(a.take(), ['Saved.', 'Saved.'], 'a message is said every time; nothing is said for no words');
  });

  it('a screen reads as its title, its body, the row under the cursor with its place, and that row\'s detail', () => {
    const screen = createScreen({ title: 'Settings', body: 'Choose.', items: [{ label: 'A', detail: 'First.', onConfirm: () => POP }, { label: 'B', onConfirm: () => POP }] });
    assert.equal(describeScreen(screen), 'Settings. Choose. A, 1 of 2. First.');
    screen.cursor = 1;
    assert.equal(describeScreen(screen), 'Settings. Choose. B, 2 of 2.');
    assert.equal(describeScreen(screen, false), 'Settings. B, 2 of 2.', 'the body is read when a screen opens, not at every row');
  });

  it('the next key press is taken for a binding while the key list is on top; Escape lets it go, and leaving the list does too', () => {
    const capture = createKeyCapture();
    const list = createScreen({ title: 'Keys', items: [{ label: 'Back', onConfirm: () => POP }] });
    const other = createScreen({ title: 'Settings', items: [{ label: 'Back', onConfirm: () => POP }] });
    capture.owner = list;
    assert.equal(capture.take('KeyG', list), false, 'nothing is waiting');
    let got = '';
    capture.wait(code => { got = code; });
    assert.equal(capture.waiting, true);
    assert.equal(capture.take('KeyG', list), true);
    assert.equal(got, 'KeyG');
    assert.equal(capture.waiting, false);
    capture.wait(code => { got = 'taken'; });
    assert.equal(capture.take('Escape', list), true);
    assert.equal(got, 'KeyG', 'Escape cancels, and binds nothing');
    assert.equal(capture.waiting, false);
    capture.wait(code => { got = code; });
    assert.equal(capture.take('KeyH', other), false, 'another screen is on top: the key is not a binding, and is left to the menu');
    assert.equal(capture.waiting, false, 'and the wait is over');
    capture.wait(code => { got = code; });
    assert.equal(capture.take('KeyH', null), false, 'the menu was closed');
    assert.equal(got, 'KeyG');
  });

  it('what the page itself has to say waits its turn like any notice', () => {
    const { state } = bootFromDisk();
    const notices = createNotices(createEventBus(), () => state);
    notices.post(['Saved games cannot be kept in this browser.']);
    assert.equal(notices.pending, 1);
    const shown: string[][] = [];
    const show = (l: readonly string[]): void => void shown.push([...l]);
    notices.release(false, show);
    assert.deepEqual(shown, [], 'not while something else is being said');
    notices.release(true, show);
    assert.deepEqual(shown, [['Saved games cannot be kept in this browser.']]);
  });
});

describe('with the picture hidden, the live region alone is enough', () => {
  let player: ExportedPlayer;
  before(() => void (player = exportPlayer()));
  after(() => player.cleanup());

  it('a sign: it is announced in front of the player, and reading it says its words, page by page', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => { s.player.x = 11.5; s.player.y = 18.5; s.player.angle = -Math.PI / 2; });
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(10);
      assert.deepEqual(page.liveLines(), ['In front of you: F  Read']);
      tapKey(page, 'KeyF', 30);
      const first = page.liveLines().at(-1)!;
      assert.match(first, /^Fernreach\. The road runs east/, 'the first page of the sign');
      tapKey(page, 'Enter', 40);
      tapKey(page, 'Enter', 40);
      const later = page.liveLines().slice(1);
      assert.ok(later.length >= 2, `the box's later pages are said too: ${JSON.stringify(later)}`);
      assert.equal(new Set(later).size, later.length, 'each page once');
    });
  });

  it('a press shorter than a frame still turns the page of a box', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => { s.player.x = 11.5; s.player.y = 18.5; s.player.angle = -Math.PI / 2; });
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(10);
      tapKey(page, 'KeyF', 30);
      page.run(40); // the first page has finished writing itself
      const before = page.liveLines().length;
      for (let press = 0; press < 2; press++) { // the first finishes writing the page, the second turns it
        page.key('keydown', 'Enter'); // down and up again before any frame runs
        page.key('keyup', 'Enter');
        page.run(40);
      }
      assert.ok(page.liveLines().length > before, `the next page is said: ${JSON.stringify(page.liveLines())}`);
    });
  });

  it('a battle: its lines are said, and so is the menu it waits on, so an action can be chosen by ear', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => { if (!beginBattle(s, { species: 'fernwick', level: 6 })) throw new Error('the fixture could not begin a battle'); });
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(120);
      assert.deepEqual(page.liveLines().slice(0, 2), ['Something unknown appears!', 'Choose what to do. Battle. Fight, 1 of 5. Use one of its moves.']);
      tapKey(page, 'Enter'); // Fight
      page.run(30);
      assert.match(page.liveLines().at(-1)!, /^Choose what to do\. Fight\. Nudge, 1 of 1\. Power 35/, 'the moves are read with their numbers');
      tapKey(page, 'Enter'); // Nudge
      page.run(240);
      const told = page.liveLines().slice(-3);
      assert.deepEqual(told.map(l => /used Nudge|damage/.test(l)), [true, true, true], `what happened is told: ${JSON.stringify(told)}`);
    });
  });

  it('a setting: Settings is reached, a row is read with its value, changed, and read again, and the change is kept', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      const hands = HANDS[0]!;
      page.start.dispatch('click', {});
      page.run(3);
      hands.menu(page);
      goTo(page, hands, /Settings, \d+ of/);
      hands.accept(page);
      assert.match(page.liveLines().at(-1)!, /^Settings\. View at start: Top-down, 1 of \d+\. Where a new game starts/);
      goTo(page, hands, /^Settings\. Reduced motion: off/);
      hands.accept(page);
      assert.match(page.liveLines().at(-1)!, /^Settings\. Reduced motion: on, \d+ of \d+/);
      assert.equal(JSON.parse(page.storage.get(playerSettingsKey(GAME))!).reducedMotion, true);
    });
  });

  it('each device reaches the same words: the menu and a setting with a pad and with touch', async () => {
    for (const hands of HANDS.slice(1)) {
      const storage = new Map<string, string>();
      player.settings(storage, SEEN);
      await player.boot({ storage, ...hands.options }, page => {
        page.start.dispatch('click', {});
        page.run(3);
        hands.menu(page);
        goTo(page, hands, /Settings, \d+ of/);
        hands.accept(page);
        goTo(page, hands, /^Settings\. High contrast: off/);
        hands.accept(page);
        assert.match(page.liveLines().at(-1)!, /^Settings\. High contrast: on/, hands.name);
      });
    }
  });

  it('only the last twelve lines are kept in the region, so a long game does not grow the page', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      const hands = HANDS[0]!;
      page.start.dispatch('click', {});
      page.run(3);
      hands.menu(page);
      for (let i = 0; i < 30; i++) hands.down(page);
      assert.equal(page.live.children.length, 12);
    });
  });

  it('the page says its language to a reader, and the words follow it', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, SEEN);
    await player.boot({ storage, query: '?lang=es' }, page => {
      assert.equal(page.root.attributes.get('lang'), 'es');
      page.start.dispatch('click', {});
      page.run(3);
      HANDS[0]!.menu(page);
      assert.match(page.liveLines().at(-1)!, /^Pausa\. Grupo, 1 de 8\./);
    });
    await player.boot({}, page => assert.equal(page.root.attributes.get('lang'), 'en'));
  });
});

describe('High contrast and the key list in the exported Settings', () => {
  let player: ExportedPlayer;
  before(() => void (player = exportPlayer()));
  after(() => player.cleanup());

  it('High contrast is a Settings row, kept for the game and told to the page\'s stylesheet', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      assert.equal(page.root.attributes.get('data-contrast'), 'normal');
      const hands = HANDS[0]!;
      page.start.dispatch('click', {});
      page.run(3);
      hands.menu(page);
      goTo(page, hands, /Settings, \d+ of/);
      hands.accept(page);
      goTo(page, hands, /High contrast: off/);
      hands.accept(page);
      assert.equal(page.root.attributes.get('data-contrast'), 'high');
      assert.equal(JSON.parse(page.storage.get(playerSettingsKey(GAME))!).highContrast, true);
    });
    await player.boot({ storage }, page => assert.equal(page.root.attributes.get('data-contrast'), 'high', 'and it is still on the next day'));
  });

  /** Into Settings, Keys. */
  const openKeys = (page: Parameters<Parameters<ExportedPlayer['boot']>[1]>[0]) => {
    const hands = HANDS[0]!;
    page.start.dispatch('click', {});
    page.run(3);
    hands.menu(page);
    goTo(page, hands, /Settings, \d+ of/);
    hands.accept(page);
    goTo(page, hands, /^Settings\. Keys, /);
    hands.accept(page);
    return hands;
  };

  it('the key list names every action with its keys, for walking from above and on the ground', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      const hands = openKeys(page);
      assert.match(page.liveLines().at(-1)!, /^Keys\. V steps through the views; 1, 2 and 3 choose one\./);
      const seen: string[] = [];
      for (let i = 0; i < 16; i++) {
        seen.push(page.liveLines().at(-1)!);
        hands.down(page);
      }
      const all = seen.join('\n');
      assert.match(all, /Walk north: W \/ Arrow Up/);
      assert.match(all, /Interact: F/);
      assert.match(all, /Strafe left: A/);
      assert.match(all, /Turn right: Arrow Right \/ E/);
      assert.match(all, /Walk forward: W \/ Arrow Up/);
    });
  });

  it('a key is changed by choosing its row and pressing the new one; the game then uses it, and only it', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => { s.player.x = 11.5; s.player.y = 18.5; s.player.angle = -Math.PI / 2; });
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      const hands = openKeys(page);
      goTo(page, hands, /^Keys\. Interact: F/);
      tapKey(page, 'Enter'); // choose the row
      assert.match(page.liveLines().at(-1)!, /Interact: press a key \(Esc cancels\)/);
      tapKey(page, 'KeyG'); // the new key
      assert.match(page.liveLines().at(-1)!, /Interact: G, \d+ of \d+\. Interact is now G\./);
      assert.deepEqual(JSON.parse(page.storage.get(playerSettingsKey(GAME))!).bindings.topdown.interact, ['KeyG']);
      // Back to the game: G reads the sign, F no longer does.
      for (let i = 0; i < 5; i++) tapKey(page, 'Escape');
      page.run(20);
      assert.equal(page.start.hidden, true);
      tapKey(page, 'KeyF', 30);
      assert.equal(page.liveLines().some(l => /^Fernreach/.test(l)), false, 'F no longer interacts');
      tapKey(page, 'KeyG', 30);
      assert.equal(page.liveLines().some(l => /^Fernreach/.test(l)), true, 'G does');
    });
  });

  it('a reserved key is refused with a sentence, Escape leaves a row alone, and Reset puts the usual keys back', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      const hands = openKeys(page);
      goTo(page, hands, /^Keys\. Interact: F/);
      tapKey(page, 'Enter');
      tapKey(page, 'KeyV'); // V steps through the views: it cannot be bound
      assert.match(page.liveLines().at(-1)!, /Interact: F, .* V cannot be used for this\./);
      tapKey(page, 'Enter');
      tapKey(page, 'Escape'); // let it go
      assert.match(page.liveLines().at(-1)!, /^Keys\. Interact: F/);
      assert.ok(page.liveLines().some(l => /Interact: press a key \(Esc cancels\)/.test(l)), 'the wait was said on the row');
      tapKey(page, 'Enter');
      tapKey(page, 'KeyG');
      goTo(page, hands, /^Keys\. Reset keys/);
      tapKey(page, 'Enter');
      assert.deepEqual(JSON.parse(page.storage.get(playerSettingsKey(GAME))!).bindings, DEFAULT_BINDINGS);
    });
  });

  it('leaving the key list while a key is awaited binds nothing: Back on a pad, then any key', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      const hands = openKeys(page);
      goTo(page, hands, /^Keys\. Interact: F/);
      tapKey(page, 'Enter'); // wait for a key
      assert.ok(page.liveLines().some(l => /Interact: press a key/.test(l)));
      tapPad(page, 1); // B: back out of the list, with the key still awaited
      assert.match(page.liveLines().at(-1)!, /^Settings\. Keys, /);
      tapKey(page, 'KeyG'); // not a binding
      tapKey(page, 'Enter'); // into the list again
      goTo(page, hands, /^Keys\. Interact: /);
      assert.match(page.liveLines().at(-1)!, /Interact: F, /, 'the key is still F');
      assert.equal(JSON.parse(page.storage.get(playerSettingsKey(GAME)) ?? '{}').bindings, undefined, 'and nothing was changed or saved');
    });
  });

  it('the keys are in Spanish with the game', async () => {
    const storage = new Map<string, string>();
    player.settings(storage, SEEN);
    await player.boot({ storage, query: '?lang=es' }, page => {
      const hands = HANDS[0]!;
      page.start.dispatch('click', {});
      page.run(3);
      hands.menu(page);
      goTo(page, hands, /Ajustes, \d+ de/);
      hands.accept(page);
      goTo(page, hands, /^Ajustes\. Teclas, /);
      hands.accept(page);
      goTo(page, hands, /^Teclas\. Ir al norte:/);
      assert.match(page.liveLines().at(-1)!, /Ir al norte: W \/ Arrow Up/);
    });
  });
});

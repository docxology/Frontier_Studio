// Saved games in the exported player (X-11): what the start card offers, the autosave, the Save screen's two actions,
// and that a game on one origin never touches another's save or the studio's. The decisions run in Node on their own
// (src/player/saves.ts); the page tests run the exported player in stand-in pages that share one browser storage, so
// "the page was closed and opened again" is a second page over the same storage.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { KEY_PREFIX, createSaveStore } from '../src/runtime/storage.ts';
import { SAVE_PREFIX, createPlayerSaves, prefixed } from '../src/player/saves.ts';
import { SAVE_FORMAT } from '../src/sim/save.ts';
import { createSaveScreen } from '../src/ui/screens/save.ts';
import { stepMenu, NO_MENU_INPUT } from '../src/ui/menu.ts';
import { setLanguage } from '../src/ui/strings.ts';
import { GAME, exportPlayer, tapKey, said, type ExportedPlayer } from './support/player-drive.ts';
import { bootFromDisk } from './support/project.ts';
import { mapStorage, seedSave } from './support/seed-save.ts';

const SAVE_KEY = `${SAVE_PREFIX}${KEY_PREFIX}${GAME}.auto`;

describe('the player saves, in Node', () => {
  const open = (map: Map<string, string>, reports: string[] = []) => {
    const game = bootFromDisk();
    return { game, saves: createPlayerSaves(() => mapStorage(map), game, m => reports.push(m)), reports };
  };

  it('keeps its saves under its own prefix, so the studio\'s saves of the same game on the same origin are neither read nor replaced', () => {
    const map = new Map<string, string>();
    const studio = createSaveStore(() => mapStorage(map));
    const { project, state } = bootFromDisk();
    state.time = 99;
    studio.write('auto', state, project); // what the Playtest keeps, under KEY_PREFIX
    const { saves, game } = open(map);
    assert.equal(saves.offer.kind, 'fresh', 'the studio\'s save is not the player\'s');
    assert.equal(saves.begin('continue'), 'began');
    game.state.time = 5;
    saves.save();
    assert.equal(JSON.parse(map.get(`${KEY_PREFIX}${GAME}.auto`)!).time, 99, 'the studio\'s save is untouched');
    assert.equal(JSON.parse(map.get(SAVE_KEY)!).time, 5);
    assert.deepEqual([...map.keys()].sort(), [`${KEY_PREFIX}${GAME}.auto`, SAVE_KEY].sort());
    assert.equal(prefixed(mapStorage(map)).getItem(`${KEY_PREFIX}${GAME}.auto`)!.includes('"time":5'), true);
  });

  it('offers Continue for a save, takes it into the game, and writes nothing before the player has chosen', () => {
    const map = new Map<string, string>();
    const written = seedSave(map, s => {
      s.player.x = 14.5;
      s.player.y = 20.5;
      s.time = 42;
      s.party = s.party.map(c => ({ ...c, level: 9 }));
      s.progress.flags['met-keeper'] = 1;
      s.progress.inventory['mist-tonic'] = 3;
    });
    const before = map.get(SAVE_KEY)!;
    const { saves, game } = open(map);
    assert.equal(saves.offer.kind, 'saved');
    assert.equal(game.state.time, 0, 'a fresh game until the player chooses');
    saves.tick(60);
    saves.flush();
    assert.equal(map.get(SAVE_KEY), before, 'a page that is opened and left again replaces nothing');
    assert.equal(saves.begin('continue'), 'began');
    const now = game.state;
    assert.deepEqual([now.player.x, now.player.y, now.time], [14.5, 20.5, 42]);
    assert.equal(now.party[0]!.level, 9);
    assert.equal(now.progress.flags['met-keeper'], 1);
    assert.equal(now.progress.inventory['mist-tonic'], 3);
    assert.deepEqual(now.party, written.party);
    assert.equal(saves.active, true);
  });

  it('autosaves every thirty seconds of play and when the page is hidden, never a game that has not begun', () => {
    const map = new Map<string, string>();
    const { saves, game } = open(map);
    assert.equal(saves.offer.kind, 'fresh');
    assert.equal(saves.begin('continue'), 'began', 'with nothing to continue, Continue starts a new game');
    saves.tick(100);
    assert.equal(map.size, 0, 'a game with no time played is not saved');
    game.state.time = 10;
    saves.tick(29);
    assert.equal(map.size, 0);
    saves.tick(2);
    assert.equal(JSON.parse(map.get(SAVE_KEY)!).time, 10, 'the interval passed');
    game.state.time = 11;
    saves.flush();
    assert.equal(JSON.parse(map.get(SAVE_KEY)!).time, 11, 'a hidden page is saved at once');
  });

  it('New game with a save asks twice, and only the second answer erases it', () => {
    const map = new Map<string, string>();
    seedSave(map, s => { s.time = 7; });
    const { saves, game } = open(map);
    assert.equal(saves.begin('new'), 'confirm');
    assert.equal(saves.confirming, true);
    assert.ok(map.has(SAVE_KEY));
    assert.equal(game.state.time, 0);
    assert.equal(saves.begin('new'), 'began');
    assert.equal(map.has(SAVE_KEY), false, 'the second choice erased it');
    assert.equal(saves.active, true);
    // Changing one's mind: Continue after the first New game still continues.
    const again = new Map<string, string>();
    seedSave(again, s => { s.time = 7; });
    const second = open(again);
    second.saves.begin('new');
    assert.equal(second.saves.begin('continue'), 'began');
    assert.equal(second.game.state.time, 7);
    assert.ok(again.has(SAVE_KEY));
  });

  it('refuses a save of a newer format with a sentence, keeps it, and offers only a new game', () => {
    const map = new Map<string, string>();
    seedSave(map, () => {}, { format: SAVE_FORMAT + 1 });
    const kept = map.get(SAVE_KEY)!;
    const { saves } = open(map);
    assert.equal(saves.offer.kind, 'blocked');
    assert.match(saves.offer.kind === 'blocked' ? saves.offer.reason : '', new RegExp(`format ${SAVE_FORMAT + 1}.*newer`));
    assert.equal(saves.begin('continue'), 'confirm', 'a blocked save cannot be continued');
    assert.equal(map.get(SAVE_KEY), kept, 'and it is kept until the player says otherwise');
    assert.equal(saves.begin('new'), 'began');
    assert.equal(map.has(SAVE_KEY), false);
  });

  it('refuses a damaged save, and a save of another world, each with its own sentence', () => {
    const damaged = new Map<string, string>([[SAVE_KEY, '{"not":"a save"']]);
    const a = open(damaged).saves.offer;
    assert.equal(a.kind, 'blocked');
    assert.match(a.kind === 'blocked' ? a.reason : '', /not valid JSON/);
    const other = new Map<string, string>();
    seedSave(other);
    const env = JSON.parse(other.get(SAVE_KEY)!);
    env.save.width += 1; // a game that has since changed its map
    other.set(SAVE_KEY, JSON.stringify(env));
    const b = open(other).saves.offer;
    assert.equal(b.kind, 'blocked');
    assert.match(b.kind === 'blocked' ? b.reason : '', /cannot be loaded|world/);
  });

  it('Save writes now, Clear erases and keeps autosave off until the player saves again', () => {
    const map = new Map<string, string>();
    const { saves, game } = open(map);
    saves.begin('continue');
    assert.equal(saves.hasSave(), false);
    game.state.time = 3;
    assert.equal(saves.save(), 'Game saved.');
    assert.equal(saves.hasSave(), true);
    assert.equal(JSON.parse(map.get(SAVE_KEY)!).time, 3);
    assert.match(saves.clear(), /cleared/);
    assert.equal(map.has(SAVE_KEY), false);
    game.state.time = 90;
    saves.tick(100);
    saves.flush();
    assert.equal(map.has(SAVE_KEY), false, 'autosave stays off after a clear');
    assert.equal(saves.save(), 'Game saved.');
    game.state.time = 91;
    saves.tick(31);
    assert.equal(JSON.parse(map.get(SAVE_KEY)!).time, 91, 'and is back after a save');
  });

  it('says so when storage cannot keep a save, once, and plays on', () => {
    const reports: string[] = [];
    const game = bootFromDisk();
    const full = { getItem: () => null, setItem: () => { throw new Error('storage is full'); }, removeItem: () => {} };
    const saves = createPlayerSaves(() => full, game, m => reports.push(m));
    saves.begin('continue');
    game.state.time = 5;
    saves.tick(31);
    saves.tick(31);
    assert.equal(reports.length, 1, 'the problem is told once, not every thirty seconds');
    assert.match(saves.save(), /could not be saved/);
    const blocked = createPlayerSaves(() => { throw new Error('storage is blocked'); }, game, m => reports.push(m));
    assert.equal(blocked.offer.kind, 'fresh');
    blocked.begin('continue');
    assert.match(blocked.save(), /cannot be kept in this browser|could not be/);
  });

  it('the Save screen saves, and clears only after a second confirm; both say what they did', () => {
    setLanguage('en');
    let saved = 0;
    let cleared = 0;
    let has = true;
    const screen = createSaveScreen({ save: () => (saved++, 'Game saved.'), clear: () => (cleared++, (has = false), 'Cleared.'), hasSave: () => has });
    const press = (button: 'down' | 'confirm') => stepMenu({ screens: [screen], time: 0, heldFor: { up: -1, down: -1, left: -1, right: -1, confirm: -1, cancel: -1 } }, { ...NO_MENU_INPUT, [button]: true }, 0.02);
    screen.items[0]!.onConfirm();
    assert.equal(saved, 1);
    assert.equal(screen.items[0]!.detail, 'Game saved.');
    screen.items[1]!.onConfirm();
    assert.equal(cleared, 0, 'the first press only asks');
    assert.equal(screen.items[1]!.label, 'Really clear it?');
    screen.items[1]!.onConfirm();
    assert.equal(cleared, 1);
    assert.equal(screen.items[1]!.enabled, false, 'with nothing saved there is nothing to clear');
    assert.equal(typeof press, 'function');
  });
});

describe('the exported player keeps and resumes a game', () => {
  let player: ExportedPlayer;
  let other: ExportedPlayer;
  before(() => {
    player = exportPlayer();
    other = exportPlayer('second-game');
  });
  after(() => {
    player.cleanup();
    other.cleanup();
  });

  it('closing the page and opening it again resumes at the same place, party and progress', async () => {
    const storage = new Map<string, string>();
    // First visit: a new game, walked and played, and the page hidden.
    await player.boot({ storage }, page => {
      assert.equal(page.newGame.hidden, true, 'with nothing saved, the card is the one it always was');
      assert.match(page.start.textContent, /start/i);
      page.start.dispatch('click', {});
      page.key('keydown', 'KeyD');
      page.run(90);
      page.key('keyup', 'KeyD');
      page.run(20);
      page.setHidden(true);
      assert.ok(storage.has(SAVE_KEY), 'hiding the page saved the game');
    });
    const first = JSON.parse(storage.get(SAVE_KEY)!);
    assert.ok(first.save.player.x > 10.5, 'the player walked east');
    assert.ok(first.time > 0);
    // Second visit: the same storage, a new page.
    await player.boot({ storage }, page => {
      assert.equal(page.newGame.hidden, false, 'New game is offered beside Continue');
      assert.match(page.start.textContent, /continue your game/i);
      page.start.dispatch('click', {});
      assert.equal(page.start.hidden, true);
      page.setHidden(true); // saves what was loaded, unchanged
    });
    const second = JSON.parse(storage.get(SAVE_KEY)!);
    assert.deepEqual(second.save.player, first.save.player, 'at the same place');
    assert.deepEqual(second.save.party, first.save.party, 'with the same party');
    assert.deepEqual(second.save.story, first.save.story, 'and the same progress');
    assert.equal(second.save.field, first.save.field, 'and the same ground explored');
    assert.equal(second.time, first.time);
  });

  it('resumes a party and a bag a visit before made, which Party and Bag then list', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => {
      s.party = s.party.map(c => ({ ...c, level: 9 }));
      s.progress.inventory['mist-tonic'] = 4;
    });
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(3);
      tapKey(page, 'KeyP');
      tapKey(page, 'Enter'); // Party
      assert.match(said(page), /Party/);
      assert.match(said(page), /Mistling L9/);
      tapKey(page, 'Escape');
      tapKey(page, 'ArrowDown');
      tapKey(page, 'Enter'); // Bag
      assert.match(said(page), /Mist Tonic x4/);
    });
  });

  it('two games on one origin keep separate saves, and neither sees the other\'s', async () => {
    const storage = new Map<string, string>();
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.key('keydown', 'KeyD');
      page.run(60);
      page.key('keyup', 'KeyD');
      page.setHidden(true);
    });
    const keyOther = `${SAVE_PREFIX}${KEY_PREFIX}second-game.auto`;
    assert.ok(storage.has(SAVE_KEY));
    assert.equal(storage.has(keyOther), false);
    await other.boot({ storage }, page => {
      assert.equal(page.newGame.hidden, true, 'the other game finds no save of its own');
      assert.match(page.start.textContent, /start/i);
      page.start.dispatch('click', {});
      page.key('keydown', 'KeyA');
      page.run(40);
      page.key('keyup', 'KeyA');
      page.setHidden(true);
    });
    assert.ok(storage.has(keyOther));
    const a = JSON.parse(storage.get(SAVE_KEY)!);
    const b = JSON.parse(storage.get(keyOther)!);
    assert.equal(a.save.projectId, GAME);
    assert.equal(b.save.projectId, 'second-game');
    assert.notEqual(a.time, b.time);
    // Each page, opened again, offers its own.
    await player.boot({ storage }, page => assert.equal(page.newGame.hidden, false));
    assert.deepEqual([...storage.keys()].filter(k => k.includes('.saves.')).sort(), [SAVE_KEY, keyOther].sort());
  });

  it('a page opened and closed without a choice replaces nothing', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => { s.time = 42; });
    const kept = storage.get(SAVE_KEY)!;
    await player.boot({ storage }, page => {
      page.run(100, 1000); // the card stands still; a long wait changes nothing
      page.setHidden(true);
      page.window('pagehide');
    });
    assert.equal(storage.get(SAVE_KEY), kept);
  });

  it('a save of a newer format is refused with a sentence on the card, and a new game replaces it only after a second New game', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, () => {}, { format: SAVE_FORMAT + 1 });
    await player.boot({ storage }, page => {
      assert.equal(page.failure.textContent, '', 'a save that cannot be read is not a failure of the page');
      assert.match(page.start.textContent, /format \d+/);
      assert.match(page.start.textContent, /newer/);
      assert.equal(page.newGame.hidden, false);
      page.start.dispatch('click', {});
      assert.equal(page.start.hidden, false, 'a tap on the card does not start over and lose the save');
      assert.match(page.start.textContent, /erases your saved game/);
      assert.ok(storage.has(SAVE_KEY));
      page.newGame.dispatch('click', {});
      assert.equal(page.start.hidden, true, 'the second answer starts a new game');
      assert.equal(storage.has(SAVE_KEY), false);
    });
  });

  it('New game beside a readable save asks once more before erasing it; Continue still continues', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => { s.time = 12; });
    await player.boot({ storage }, page => {
      page.newGame.dispatch('click', {});
      assert.equal(page.start.hidden, false);
      assert.match(page.start.textContent, /erases your saved game/);
      page.start.dispatch('click', {}); // changed their mind
      assert.equal(page.start.hidden, true);
      assert.ok(storage.has(SAVE_KEY));
    });
    await player.boot({ storage }, page => {
      page.newGame.dispatch('click', {});
      page.newGame.dispatch('click', {});
      assert.equal(page.start.hidden, true);
      assert.equal(storage.has(SAVE_KEY), false, 'erased on the second choice');
    });
  });

  it('on a keyboard N chooses New game and any other key continues; on a pad A continues and B chooses New game', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => { s.time = 12; });
    await player.boot({ storage }, page => {
      page.key('keydown', 'KeyN');
      assert.match(page.start.textContent, /erases/);
      page.key('keyup', 'KeyN');
      page.key('keydown', 'KeyD');
      assert.equal(page.start.hidden, true, 'another key continues');
      assert.ok(storage.has(SAVE_KEY));
    });
    await player.boot({ storage }, page => {
      page.setPads([{ axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 1 })) }]);
      page.run(3);
      assert.match(page.start.textContent, /erases/, 'B asks to start over');
      page.setPads([{ axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0 })) }]);
      page.run(3);
      assert.equal(page.start.hidden, true, 'A continues');
      assert.ok(storage.has(SAVE_KEY));
    });
  });

  it('the pause menu saves on request and clears the save, from the keyboard', async () => {
    const storage = new Map<string, string>();
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.key('keydown', 'KeyD');
      page.run(30);
      page.key('keyup', 'KeyD');
      tapKey(page, 'KeyP');
      for (let i = 0; i < 5; i++) tapKey(page, 'ArrowDown'); // Party, Bag, Index, Journal, Storage, then Save
      tapKey(page, 'Enter');
      assert.match(said(page), /Save\. Save now, 1 of 3\./);
      assert.equal(storage.has(SAVE_KEY), false, 'nothing is written before Save is pressed');
      tapKey(page, 'Enter');
      assert.ok(storage.has(SAVE_KEY), 'Save now wrote the game');
      assert.match(said(page), /Game saved\./);
      tapKey(page, 'ArrowDown');
      tapKey(page, 'Enter'); // asks
      assert.ok(storage.has(SAVE_KEY));
      tapKey(page, 'Enter'); // erases
      assert.equal(storage.has(SAVE_KEY), false);
      assert.match(said(page), /cleared/);
      tapKey(page, 'Escape');
      tapKey(page, 'Escape'); // back to the game
      page.key('keydown', 'KeyD');
      page.run(150, 250);
      page.key('keyup', 'KeyD');
      assert.equal(storage.has(SAVE_KEY), false, 'autosave stays off after a clear');
    });
  });

  it('autosaves while it is played, every thirty seconds', async () => {
    const storage = new Map<string, string>();
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.key('keydown', 'KeyD');
      page.run(80, 250); // twenty seconds of play
      assert.equal(storage.has(SAVE_KEY), false, 'not yet');
      page.run(60, 250); // and fifteen more
      page.key('keyup', 'KeyD');
      assert.ok(storage.has(SAVE_KEY), 'after thirty seconds of play');
    });
  });
});

// The exported player's heads-up display, prompt and screens (T-08): the prompt at a sign and the ground display, each
// behind a Settings row; and Party, Bag and Index in the pause menu, opened with keys, a pad and touch. The page is the
// real player run in a stand-in; a game "being at a sign" is a real save written into its storage and continued.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { HINTS } from '../src/ui/notices.ts';
import { HANDS, exportPlayer, goTo, holdPad, said, tapKey, type ExportedPlayer } from './support/player-drive.ts';
import { seedSave } from './support/seed-save.ts';
import { playerSettingsKey } from '../src/settings/store.ts';
import { GAME } from './support/player-drive.ts';
import { gameIds } from '../tools/games.mjs';
import { projectDir, skeletonDir } from './support/project.ts';

/** Standing south of the starter's road sign, facing it. */
const atTheSign = (s: { player: { x: number; y: number; angle: number }; view: string }, view: 'topdown' | 'chase' | 'firstperson' = 'topdown'): void => {
  s.player.x = 11.5;
  s.player.y = 18.5;
  s.player.angle = -Math.PI / 2;
  s.view = view;
};
const SEEN = { hintsSeen: [...HINTS] }; // no hint over the picture, so what is compared is the display alone

describe('the heads-up display and the prompt, each behind a Settings row', () => {
  let player: ExportedPlayer;
  before(() => void (player = exportPlayer()));
  after(() => player.cleanup());

  const lastFrame = async (record: Record<string, unknown>, view: 'topdown' | 'chase' | 'firstperson', coarse = false) => {
    const storage = new Map<string, string>();
    seedSave(storage, s => atTheSign(s, view));
    player.settings(storage, { ...SEEN, ...record });
    return player.boot({ storage, coarse }, page => {
      page.start.dispatch('click', {});
      page.run(8);
      return { hash: page.canvas.drawn.at(-1)!.hash, said: page.liveLines(), page };
    });
  };

  it('the prompt names the key at a sign from above, and the Prompt row takes it off the picture', async () => {
    const shown = await lastFrame({}, 'topdown');
    const hidden = await lastFrame({ prompt: false }, 'topdown');
    assert.notEqual(shown.hash, hidden.hash, 'the picture differs by exactly what the prompt draws');
    assert.ok(shown.said.includes('In front of you: F  Read'), 'the live text names it as well');
    assert.ok(hidden.said.includes('In front of you: F  Read'), 'a screen reader still hears it with the prompt off the picture');
  });

  it('the prompt and the compass, map and region name show in the ground views, each with its own row', async () => {
    for (const view of ['chase', 'firstperson'] as const) {
      const all = await lastFrame({}, view);
      const noPrompt = await lastFrame({ prompt: false }, view);
      const noDisplay = await lastFrame({ groundDisplay: false }, view);
      const neither = await lastFrame({ prompt: false, groundDisplay: false }, view);
      const hashes = new Set([all.hash, noPrompt.hash, noDisplay.hash, neither.hash]);
      assert.equal(hashes.size, 4, `${view}: each row changes the picture, and the two together change it again`);
    }
  });

  it('the prompt speaks in the terms of the device in use: a letter on a keyboard, A on a pad, OK on touch', async () => {
    const keys = await lastFrame({}, 'topdown');
    assert.ok(keys.said.includes('In front of you: F  Read'));
    const touch = await lastFrame({}, 'topdown', true);
    assert.ok(touch.said.includes('In front of you: OK  Read'), `touch said ${JSON.stringify(touch.said)}`);
    const storage = new Map<string, string>();
    seedSave(storage, s => atTheSign(s));
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(4);
      holdPad(page, [10], 3); // a click of the left stick: the pad is in use
      assert.ok(page.liveLines().includes('In front of you: A  Read'), `the pad said ${JSON.stringify(page.liveLines())}`);
    });
  });

  it('the Settings screen has the two rows, and a change is kept for this game', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => atTheSign(s));
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(3);
      const hands = HANDS[0]!;
      hands.menu(page);
      goTo(page, hands, /Settings, \d+ of/);
      hands.accept(page);
      goTo(page, hands, /Prompt: on/);
      hands.accept(page);
      assert.match(page.liveLines().at(-1)!, /Prompt: off/);
      goTo(page, hands, /Ground display: on/);
      hands.accept(page);
      assert.match(page.liveLines().at(-1)!, /Ground display: off/);
      const kept = JSON.parse(page.storage.get(playerSettingsKey(GAME))!);
      assert.equal(kept.prompt, false);
      assert.equal(kept.groundDisplay, false);
    });
  });
});

describe('Party, Bag and Index in the exported pause menu', () => {
  let player: ExportedPlayer;
  before(() => void (player = exportPlayer()));
  after(() => player.cleanup());

  for (const hands of HANDS) {
    it(`open from the pause menu with ${hands.name}, and Back leaves them`, async () => {
      const storage = new Map<string, string>();
      seedSave(storage, s => { s.progress.inventory['mist-tonic'] = 2; });
      player.settings(storage, SEEN);
      await player.boot({ storage, ...hands.options }, page => {
        page.start.dispatch('click', {});
        page.run(3);
        hands.menu(page);
        const root = page.canvas.drawn.at(-1)!.hash;
        assert.match(page.liveLines().at(-1)!, /^Paused\. Party, 1 of 8/, 'the menu lists Party first');
        const opened: string[] = [];
        for (const [title, row] of [['Party', /Mistling/], ['Bag', /Mist Tonic/], ['Index', /Mistling|Not met/]] as const) {
          goTo(page, hands, new RegExp(`^Paused\\. ${title}, `));
          hands.accept(page);
          opened.push(page.liveLines().at(-1)!);
          assert.match(page.liveLines().at(-1)!, new RegExp(`^${title}\\. `), `${title} opened`);
          assert.match(page.liveLines().at(-1)!, row);
          assert.notEqual(page.canvas.drawn.at(-1)!.hash, root, `${title} is drawn`);
          hands.back(page);
          assert.match(page.liveLines().at(-1)!, new RegExp(`^Paused\\. ${title}, `), `Back returned from ${title}`);
        }
        assert.equal(new Set(opened).size, 3);
      });
    });
  }

  it('an item is used outside a battle: a tonic from the Bag heals the party member it is used on', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => {
      s.party = s.party.map(c => ({ ...c, vigor: 20 }));
      s.progress.inventory['mist-tonic'] = 2;
    });
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      const hands = HANDS[0]!;
      page.start.dispatch('click', {});
      page.run(3);
      hands.menu(page);
      goTo(page, hands, /^Paused\. Bag, /);
      hands.accept(page); // the bag
      hands.accept(page); // Mist Tonic
      assert.match(page.liveLines().at(-1)!, /Use on Mistling L3, 1 of 2\. Vigor 20\//);
      hands.accept(page); // use it
      assert.match(said(page), /Used\. .*20|Used\./);
      hands.back(page);
      assert.match(page.liveLines().at(-1)!, /Use on Mistling L3, 1 of 2\. Vigor 40\/.*1 held/, `the tonic healed it: ${page.liveLines().at(-1)}`);
    });
  });

  it('the menu does not open over a dialogue box', async () => {
    const storage = new Map<string, string>();
    seedSave(storage, s => atTheSign(s));
    player.settings(storage, SEEN);
    await player.boot({ storage }, page => {
      page.start.dispatch('click', {});
      page.run(3);
      tapKey(page, 'KeyF'); // read the sign: a box
      const reading = page.liveLines().length;
      tapKey(page, 'KeyP');
      assert.equal(page.liveLines().length, reading, 'no menu over a box');
    });
  });
});

describe('every game and skeleton, played from a link, opens the screens of its pause menu', () => {
  const folders = [...gameIds().map(id => [`game ${id}`, projectDir(id)] as const), ...['blank', 'first-route', 'no-battles'].map(name => [`skeleton ${name}`, skeletonDir(name)] as const)];
  for (const [what, dir] of folders) {
    it(`${what}: Party, Bag, Index, Save and the key list open, a hidden page is saved, and the game continues`, async () => {
      const player = exportPlayer(undefined, dir);
      const species = (JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8')) as { species: unknown[] }).species.length;
      try {
        const storage = new Map<string, string>();
        const hands = HANDS[0]!;
        await player.boot({ storage }, page => {
          assert.equal(page.failure.textContent, '', `${what} boots`);
          page.start.dispatch('click', {});
          page.key('keydown', 'KeyD');
          page.run(40);
          page.key('keyup', 'KeyD');
          for (let i = 0; i < 8; i++) { // a game that opens with a box (a script's page) is read through first
            hands.menu(page);
            if (/^Paused\./.test(page.liveLines().at(-1) ?? '')) break;
            tapKey(page, 'Enter', 40);
          }
          if (!/^Paused\./.test(page.liveLines().at(-1) ?? '')) hands.menu(page);
          for (const title of ['Party', 'Bag', 'Index', 'Save']) {
            goTo(page, hands, new RegExp(`^Paused\\. ${title}, `));
            hands.accept(page);
            // A project with no species has nothing to list in the Index, which then says so, as the Party screen does.
            const empty = title === 'Index' && species === 0;
            assert.match(page.liveLines().at(-1)!, new RegExp(`^${title}\\. `), `${what}: ${title} opens`);
            if (empty) assert.match(page.liveLines().at(-1)!, /^Index\. \(no species\)/, `${what}: the Index says it has no species`);
            hands.back(page);
          }
          goTo(page, hands, /^Paused\. Settings, /);
          hands.accept(page);
          goTo(page, hands, /^Settings\. Keys, /);
          hands.accept(page);
          assert.match(page.liveLines().at(-1)!, /^Keys\. /);
          assert.equal(page.failure.textContent, '', `${what}: nothing failed`);
          page.setHidden(true);
        });
        assert.ok([...storage.keys()].some(k => k.includes('.saves.')), `${what}: the hidden page was saved`);
        await player.boot({ storage }, page => {
          assert.equal(page.newGame.hidden, false, `${what}: a save is offered`);
          page.start.dispatch('click', {});
          page.run(5);
          assert.equal(page.start.hidden, true, `${what}: and continued`);
          assert.equal(page.failure.textContent, '');
        });
      } finally {
        player.cleanup();
      }
    });
  }
});

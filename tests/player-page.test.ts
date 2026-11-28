// The exported player on a phone and on a desktop, run in Node against stand-ins for the browser (tests/support/player-page.ts):
// what waits for a tap, what a pause does, where the touch controls come from, and how big the canvas is drawn.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
// @ts-expect-error the tools are plain .mjs without types
import { exportGame } from '../tools/export.mjs';
import { createGate, fitCanvas, isPauseKey, isStartKey, wantsPointerLock } from '../src/player/page.ts';
import { withPlayerPage, type PlayerPage } from './support/player-page.ts';
import { projectDir } from './support/project.ts';

describe('the player page decisions', () => {
  it('a game starts once, pauses and resumes, and the pause key does nothing before the start', () => {
    const gate = createGate();
    assert.equal(gate.phase, 'ready');
    assert.equal(gate.toggle(), false);
    assert.equal(gate.pause(), false);
    assert.equal(gate.resume(), false);
    assert.equal(gate.start(), true);
    assert.equal(gate.start(), false);
    assert.equal(gate.running, true);
    assert.equal(gate.toggle(), true);
    assert.equal(gate.phase, 'paused');
    assert.equal(gate.start(), false);
    assert.equal(gate.resume(), true);
    assert.equal(gate.pause(), true);
    assert.equal(gate.pause(), false);
    assert.equal(gate.toggle(), true);
    assert.equal(gate.running, true);
  });

  it('any key but a modifier starts the game; P and Tab are the pause keys', () => {
    for (const code of ['KeyD', 'Space', 'Enter', 'ArrowUp', 'Tab', 'KeyP']) assert.equal(isStartKey(code), true, code);
    for (const code of ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltRight', 'MetaLeft', 'CapsLock']) assert.equal(isStartKey(code), false, code);
    assert.deepEqual(['KeyP', 'Tab', 'KeyD', 'Escape'].map(isPauseKey), [true, true, false, false]);
  });

  it('only a mouse or a pen asks for pointer lock, never a finger', () => {
    assert.equal(wantsPointerLock('touch'), false);
    assert.equal(wantsPointerLock('mouse'), true);
    assert.equal(wantsPointerLock('pen'), true);
    assert.equal(wantsPointerLock(undefined), true);
  });

  it('the canvas is a whole number of device pixels per game pixel, in the room the stage has', () => {
    const phone = fitCanvas(240, 160, 390, 780, 3); // 1170 by 2340 device pixels: four to the pixel
    assert.deepEqual(phone, { scale: 4, width: 320, height: (160 * 4) / 3 });
    assert.deepEqual(fitCanvas(320, 200, 844, 360, 3), { scale: 5, width: (320 * 5) / 3, height: (200 * 5) / 3 }); // landscape: the height decides
    assert.deepEqual(fitCanvas(240, 160, 960, 640, 1), { scale: 4, width: 960, height: 640 });
    for (const [w, h, r] of [[390, 700, 3], [412, 800, 2.625], [360, 640, 2], [1280, 720, 1.5]] as const) {
      const fit = fitCanvas(320, 200, w, h, r);
      assert.equal(Number.isInteger(fit.scale), true);
      assert.ok(Math.abs(fit.width * r - 320 * fit.scale) < 1e-9, 'whole device pixels across');
      assert.ok(fit.width <= w + 1e-9 && fit.height <= h + 1e-9);
    }
    assert.equal(fitCanvas(320, 200, 100, 100, 1).scale, 1); // a window smaller than the frame crops it, never blurs it
    assert.deepEqual(fitCanvas(240, 160, 500, 500, 0), fitCanvas(240, 160, 500, 500, 1));
    assert.throws(() => fitCanvas(0, 160, 100, 100, 1), RangeError);
  });
});

describe('the exported player in a page', () => {
  let out = '';
  const files = (path: string) => (existsSync(join(out, path)) ? readFileSync(join(out, path)) : null);
  const boot = <T>(options: { width?: number; height?: number; pixelRatio?: number; coarse?: boolean }, body: (page: PlayerPage) => T | Promise<T>) =>
    withPlayerPage({ files, entry: { module: join(out, 'src/player/main.js') }, ...options }, body);
  before(() => {
    out = mkdtempSync(join(tmpdir(), 'frontier-player-page-'));
    exportGame(projectDir(), out);
  });
  after(() => rmSync(out, { recursive: true, force: true }));

  it('draws a first frame behind a visible "tap to start", and plays nothing until the first tap', async () => {
    await boot({}, page => {
      assert.equal(page.failure.textContent, '');
      assert.equal(page.start.hidden, false);
      assert.match(page.start.textContent, /start/i);
      const first = page.canvas.drawn.at(-1)!;
      assert.ok(first.lit > 0);
      page.key('keydown', 'ShiftLeft'); // a modifier does not start the game
      page.run(60);
      page.key('keyup', 'ShiftLeft');
      assert.equal(page.start.hidden, false);
      assert.equal(page.canvas.drawn.at(-1)!.hash, first.hash, 'nothing moves before the start');
    });
  });

  it('a tap on the card starts the game, which then answers the keys; the key that starts it is not a step of play', async () => {
    await boot({}, page => {
      const first = page.canvas.drawn.at(-1)!.hash;
      page.start.dispatch('click', {});
      assert.equal(page.start.hidden, true);
      page.key('keydown', 'KeyD');
      page.run(40);
      page.key('keyup', 'KeyD');
      assert.notEqual(page.canvas.drawn.at(-1)!.hash, first, 'the view moved');
    });
    const idle = await boot({}, page => {
      page.start.dispatch('click', {});
      page.run(30);
      return page.canvas.drawn.at(-1)!.hash;
    });
    const afterKey = await boot({}, page => {
      page.key('keydown', 'KeyD'); // the key that starts the game
      assert.equal(page.start.hidden, true);
      page.key('keyup', 'KeyD');
      page.run(30);
      return page.canvas.drawn.at(-1)!.hash;
    });
    assert.equal(afterKey, idle, 'the key that began the game did not also walk');
  });

  it('P opens the pause menu, which stops the world, and P closes it; a hidden page stands still until a tap', async () => {
    await boot({}, page => {
      page.start.dispatch('click', {});
      page.run(5);
      const before = page.canvas.drawn.at(-1)!.hash;
      page.key('keydown', 'KeyP');
      page.key('keyup', 'KeyP');
      page.run(3);
      assert.equal(page.start.hidden, true, 'the pause is the menu, not the card');
      const menu = page.canvas.drawn.at(-1)!.hash;
      assert.notEqual(menu, before, 'the menu is drawn over the view');
      page.run(60);
      assert.equal(page.canvas.drawn.at(-1)!.hash, menu, 'the world waits while the menu is open');
      page.key('keydown', 'KeyP'); // closes the menu
      page.key('keyup', 'KeyP');
      page.run(3);
      assert.notEqual(page.canvas.drawn.at(-1)!.hash, menu, 'the menu is gone');
      page.setHidden(true);
      assert.equal(page.start.hidden, false, 'a page that is hidden stops the game');
      assert.match(page.start.textContent, /Paused/);
      page.setHidden(false);
      page.run(1);
      const still = page.canvas.drawn.at(-1)!.hash;
      page.run(60);
      assert.equal(page.canvas.drawn.at(-1)!.hash, still, 'a game that stands still does not move');
      page.key('keydown', 'KeyD'); // any key resumes, and is not a step of play
      assert.equal(page.start.hidden, true);
      page.key('keyup', 'KeyD');
    });
  });

  it('the touch controls are there from the first frame on a phone, and not on a desktop', async () => {
    await boot({ width: 390, height: 780, pixelRatio: 3, coarse: true }, page => {
      const overlay = page.stage.find(e => e.className === 'touch-controls')[0];
      assert.ok(overlay, 'the controls were made');
      assert.equal(overlay.hidden, false);
      assert.deepEqual(overlay.find(e => e.tag === 'button').map(b => b.textContent).sort(), ['Back', 'Menu', 'OK', 'Switch view']);
    });
    await boot({}, page => {
      assert.equal(page.stage.find(e => e.className === 'touch-controls')[0]!.hidden, true);
    });
  });

  it('the touch Menu button opens the pause menu', async () => {
    await boot({ coarse: true }, page => {
      page.start.dispatch('click', {});
      page.run(5);
      const before = page.canvas.drawn.at(-1)!.hash;
      const menu = page.stage.find(e => e.className === 'touch-ui touch-menu')[0]!;
      menu.dispatch('pointerdown', { pointerType: 'touch' });
      menu.dispatch('pointerup', { pointerType: 'touch' });
      page.run(3);
      assert.equal(page.start.hidden, true);
      const open = page.canvas.drawn.at(-1)!.hash;
      assert.notEqual(open, before, 'the menu is drawn over the view');
      // A finger can leave the menu again: OK on its first row opens Settings, Back twice closes both screens.
      const tap = (name: string) => {
        const button = page.stage.find(e => e.className === `touch-ui touch-${name}`)[0]!;
        button.dispatch('pointerdown', { pointerType: 'touch' });
        button.dispatch('pointerup', { pointerType: 'touch' });
        page.run(3);
        return page.canvas.drawn.at(-1)!.hash;
      };
      const settings = tap('accept');
      assert.notEqual(settings, open, 'OK opened the Settings screen');
      assert.equal(tap('back'), open, 'Back returned to the pause menu');
      tap('back');
      page.run(60);
      const closed = page.canvas.drawn.at(-1)!.hash;
      assert.notEqual(closed, open, 'Back closed the menu');
      assert.notEqual(closed, settings);
    });
  });

  it('an on-screen button answers a mouse or a pen as well as a finger', async () => {
    for (const pointerType of ['mouse', 'pen']) {
      await boot({ coarse: true }, page => {
        page.start.dispatch('click', {});
        page.run(5);
        const before = page.canvas.drawn.at(-1)!.hash;
        const menu = page.stage.find(e => e.className === 'touch-ui touch-menu')[0]!;
        menu.dispatch('pointerdown', { pointerType });
        menu.dispatch('pointerup', { pointerType });
        page.run(3);
        assert.notEqual(page.canvas.drawn.at(-1)!.hash, before, `${pointerType} opened the menu`);
      });
    }
  });

  it('a thumb on the pad walks the player; a tap on the pad never asks for pointer lock, a mouse click on the ground view does', async () => {
    await boot({ coarse: true }, page => {
      page.start.dispatch('click', {});
      const before = page.canvas.drawn.at(-1)!.hash;
      page.pad.dispatch('pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 80, clientY: 300 });
      page.pad.dispatch('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 160, clientY: 300 });
      page.run(40);
      page.pad.dispatch('pointerup', { pointerType: 'touch', pointerId: 1 });
      assert.notEqual(page.canvas.drawn.at(-1)!.hash, before, 'the touch moved the view');
      page.key('keydown', 'Digit3');
      page.run(2);
      page.pad.dispatch('click', { pointerType: 'touch' });
      assert.equal(page.canvas.locked, 0);
      page.pad.dispatch('click', { pointerType: 'mouse' });
      assert.equal(page.canvas.locked, 1);
    });
  });

  it('scales by whole device pixels on a phone, and again after the phone is turned', async () => {
    await boot({ width: 390, height: 780, pixelRatio: 3, coarse: true }, page => {
      assert.equal(page.canvas.style.width, '320px');
      assert.equal(page.canvas.style.height, `${(160 * 4) / 3}px`);
      page.resize(844, 390, 3);
      page.run(2);
      assert.equal(page.canvas.style.height, `${(160 * 7) / 3}px`, 'landscape: seven device pixels to the game pixel');
    });
  });

  it('reaches only for the files of its own folder', async () => {
    await boot({}, page => {
      assert.deepEqual(page.escapes, []);
      assert.ok(page.fetched.every(f => f.startsWith('./')));
    });
  });

  it('the page forbids zoom and scrolling and carries the phone meta tags', () => {
    const html = readFileSync(fileURLToPath(new URL('../player.html', import.meta.url)), 'utf8');
    assert.match(html, /<meta name="viewport" content="[^"]*width=device-width[^"]*user-scalable=no[^"]*">/);
    assert.match(html, /touch-action: none/);
    assert.match(html, /overscroll-behavior: none/);
    assert.match(html, /<button id="start"/);
    assert.ok(!/\bhttps?:\/\//.test(html), 'the page names no outside address');
  });
});

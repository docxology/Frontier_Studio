// Driving the exported player in a stand-in page the way a person would, on each device: one export shared by the
// tests of a file, and small gestures (a key, a pad button, a touch button or stick) that each leave the page where a
// person's finger would. Used by the player's page tests.

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error the tools are plain .mjs without types
import { exportGame } from '../../tools/export.mjs';
import { playerSettingsKey } from '../../src/settings/store.ts';
import { withPlayerPage, type PlayerPage, type PlayerPageOptions, type StandInPad } from './player-page.ts';
import { projectDir } from './project.ts';

/** The id of the game the tests play: the fixture game's. */
export const GAME = 'starter';

export interface ExportedPlayer {
  readonly out: string;
  /** Open the exported game in a stand-in page and run `body` against it. */
  boot<T>(options: Partial<Omit<PlayerPageOptions, 'files' | 'entry'>>, body: (page: PlayerPage) => T | Promise<T>): Promise<T>;
  /** Write the game's settings record into `storage`, as a visit before this one would have left it. */
  settings(storage: Map<string, string>, record: Record<string, unknown>): void;
  cleanup(): void;
}

/** Export the fixture game (or the project folder `dir`) once; `id` renames the project so the same files can stand for another game on the same origin. */
export function exportPlayer(id?: string, dir: string = projectDir()): ExportedPlayer {
  const out = mkdtempSync(join(tmpdir(), 'frontier-player-drive-'));
  exportGame(dir, out);
  if (id !== undefined) {
    const file = join(out, 'project.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), id }));
  }
  const files = (path: string) => (existsSync(join(out, path)) ? readFileSync(join(out, path)) : null);
  return {
    out,
    boot: (options, body) => withPlayerPage({ files, entry: { module: join(out, 'src/player/main.js') }, ...options }, body),
    settings: (storage, record) => void storage.set(playerSettingsKey(id ?? (dir === projectDir() ? GAME : (JSON.parse(readFileSync(join(out, 'project.json'), 'utf8')) as { id: string }).id)), JSON.stringify(record)),
    cleanup: () => rmSync(out, { recursive: true, force: true }),
  };
}

/** A pad with these standard-mapping buttons down. */
export const pad = (pressed: readonly number[] = [], axes: readonly number[] = [0, 0, 0, 0]): StandInPad => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })) });

/** Press a key, run a few frames, let go. */
export function tapKey(page: PlayerPage, code: string, frames = 2): void {
  page.key('keydown', code);
  page.run(frames);
  page.key('keyup', code);
  page.run(1);
}

/** Press a pad button (by index), run a few frames, let go. */
export function tapPad(page: PlayerPage, button: number, frames = 2): void {
  page.setPads([pad([button])]);
  page.run(frames);
  page.setPads([pad()]);
  page.run(1);
}

/** Hold some pad buttons for some frames, then let them all go. */
export function holdPad(page: PlayerPage, buttons: readonly number[], frames: number): void {
  page.setPads([pad(buttons)]);
  page.run(frames);
  page.setPads([pad()]);
  page.run(1);
}

/** Press one of the on-screen buttons (`touch-ui touch-menu`, `touch-ui touch-accept`, `touch-switch`...), by its class. */
export function tapTouch(page: PlayerPage, className: string, frames = 2): void {
  const button = page.stage.find(e => e.className === className)[0];
  if (!button) throw new Error(`the page has no touch button '${className}'`);
  button.dispatch('pointerdown', { pointerType: 'touch', pointerId: 7 });
  page.run(frames);
  button.dispatch('pointerup', { pointerType: 'touch', pointerId: 7 });
  page.run(1);
}

/** Lean the touch stick one way (a finger down on the left half, dragged a full radius), hold, and lift. */
export function leanTouch(page: PlayerPage, direction: 'up' | 'down' | 'left' | 'right', frames = 2): void {
  const [dx, dy] = ({ up: [0, -60], down: [0, 60], left: [-60, 0], right: [60, 0] } as const satisfies Record<string, readonly [number, number]>)[direction];
  page.pad.dispatch('pointerdown', { pointerType: 'touch', pointerId: 3, clientX: 200, clientY: 200 });
  page.pad.dispatch('pointermove', { pointerType: 'touch', pointerId: 3, clientX: 200 + dx, clientY: 200 + dy });
  page.run(frames);
  page.pad.dispatch('pointerup', { pointerType: 'touch', pointerId: 3, clientX: 200 + dx, clientY: 200 + dy });
  page.run(1);
}

/** The text of the live region, all of it. */
export const said = (page: PlayerPage): string => page.liveLines().join('\n');

/** A person's way of driving the menus on one device: open the menu, move down, confirm and go back. */
export interface Hands {
  readonly name: 'keyboard' | 'pad' | 'touch';
  readonly options: { readonly coarse?: boolean };
  menu(page: PlayerPage): void;
  down(page: PlayerPage): void;
  accept(page: PlayerPage): void;
  back(page: PlayerPage): void;
}

export const HANDS: readonly Hands[] = [
  { name: 'keyboard', options: {}, menu: p => tapKey(p, 'KeyP'), down: p => tapKey(p, 'ArrowDown'), accept: p => tapKey(p, 'Enter'), back: p => tapKey(p, 'Escape') },
  { name: 'pad', options: {}, menu: p => tapPad(p, 9), down: p => tapPad(p, 13), accept: p => tapPad(p, 0), back: p => tapPad(p, 1) },
  { name: 'touch', options: { coarse: true }, menu: p => tapTouch(p, 'touch-ui touch-menu'), down: p => leanTouch(p, 'down'), accept: p => tapTouch(p, 'touch-ui touch-accept'), back: p => tapTouch(p, 'touch-ui touch-back') },
];

/** Press Down until the live region's last line matches `row`, at most `limit` times; throws a sentence when it never does. */
export function goTo(page: PlayerPage, hands: Hands, row: RegExp, limit = 30): void {
  for (let i = 0; i < limit; i++) {
    if (row.test(page.liveLines().at(-1) ?? '')) return;
    hands.down(page);
  }
  throw new Error(`the menu never reached ${row}; the last thing said was '${page.liveLines().at(-1)}'`);
}

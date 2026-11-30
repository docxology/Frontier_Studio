// The battle screen's picture. It draws a `BattleScene`, plain data a presentation (src/ui/battle.ts)
// hands it: both creatures, their names, levels and vigor bars, the message box and the action menu.
// It knows no rules and reads no game state. Where each part goes comes from `battleLayout`, a
// function of the frame's size alone, so the same battle can be staged in any view's frame, and a
// later staging in the world can reuse the plates, the message box and the menu with a layout of its own.

import type { Rgb } from '../core/color.ts';
import { GLYPH_H, LINE_HEIGHT } from './font.ts';
import type { Frame } from './frame.ts';
import { drawSprite, type Sprite } from './sprite.ts';
import { columnsFor, drawLines, fillRect } from './text.ts';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Where each element of the battle screen goes in a frame of a given size. Every rectangle lies inside the frame. */
export interface BattleLayout {
  readonly width: number;
  readonly height: number;
  /** The row where the ground begins. */
  readonly horizon: number;
  /** Width and height of a creature's picture. */
  readonly spriteSize: number;
  readonly foe: { readonly sprite: Rect; readonly plate: Rect };
  readonly own: { readonly sprite: Rect; readonly plate: Rect };
  /** The box the events are told in. */
  readonly message: Rect;
  /** The action list, beside the message box. */
  readonly menu: Rect;
  /** Menu rows that fit in `menu`. */
  readonly menuRows: number;
}

const MARGIN = 4;
const PADDING = 4;
const PLATE_H = 3 * LINE_HEIGHT + 2;
/** Rows of the action list. The battle's own menu (Fight, Switch, Run, Attune, Bag) is five long, so all of it shows at once; a longer list (a party, a bag) scrolls. The message box is as tall. */
export const MENU_ROWS = 5;
/** Lines of text the message box holds. */
export const MESSAGE_LINES = 3;

/** The smallest frame the layout holds: every part inside it and none over another. The views draw 240 by 160 (top-down) and 320 by 200. */
export const MIN_FRAME = { width: 200, height: 140 } as const;

/** The layout for a frame `width` by `height` pixels, at least `MIN_FRAME`. */
export function battleLayout(width: number, height: number): BattleLayout {
  const band = MENU_ROWS * LINE_HEIGHT + 2 * PADDING;
  const bandY = height - MARGIN - band;
  const gap = MARGIN;
  const inner = width - 2 * MARGIN - gap;
  const messageW = Math.floor(inner * 0.52);
  // A creature's picture is at most 28 percent of the frame's height, and small enough that the player's plate below the foe's picture clears it.
  const spriteSize = Math.max(24, Math.min(48, Math.floor(height * 0.28), height - band - PLATE_H - 3 * MARGIN - PADDING));
  const plateW = Math.min(Math.floor(width * 0.46), 120);
  const foePlate = { x: MARGIN, y: MARGIN, width: plateW, height: PLATE_H };
  const foeSprite = { x: width - MARGIN - 2 * PADDING - spriteSize, y: MARGIN + PADDING, width: spriteSize, height: spriteSize };
  const ownSprite = { x: MARGIN + 2 * PADDING, y: bandY - MARGIN - spriteSize, width: spriteSize, height: spriteSize };
  const ownPlate = { x: width - MARGIN - plateW, y: bandY - MARGIN - PLATE_H, width: plateW, height: PLATE_H };
  return {
    width, height, horizon: Math.floor(height * 0.42), spriteSize,
    foe: { sprite: foeSprite, plate: foePlate },
    own: { sprite: ownSprite, plate: ownPlate },
    message: { x: MARGIN, y: bandY, width: messageW, height: band },
    menu: { x: MARGIN + messageW + gap, y: bandY, width: inner - messageW, height: band },
    menuRows: MENU_ROWS,
  };
}

/** One creature as the screen shows it. */
export interface PlateScene {
  readonly name: string;
  readonly level: number;
  readonly vigor: number;
  readonly maxVigor: number;
  /** Whether the numbers under the bar are shown (the player's own creature only). */
  readonly numbers: boolean;
  readonly sprite: Sprite;
  /** The knowledge value the picture is drawn with, through the reveal. */
  readonly value: number;
  /** The hue the reveal may tint the picture with. */
  readonly hue: number;
}

export interface MessageScene {
  /** Already wrapped to the box (`battleLayout(...).message`). */
  readonly lines: readonly string[];
  /** Characters of the lines drawn so far, for the typing effect. */
  readonly limit: number;
  /** Draw the small arrow that says the text is done and waits. */
  readonly prompt: boolean;
}

export interface MenuRowScene {
  readonly label: string;
  /** Text at the right edge of the row, such as the uses a move has left. */
  readonly right?: string;
  readonly enabled: boolean;
}

export interface MenuScene {
  /** At most `MENU_ROWS` rows: the visible window of the list. */
  readonly rows: readonly MenuRowScene[];
  /** Position of the cursor in `rows`. */
  readonly cursor: number;
  readonly moreAbove: boolean;
  readonly moreBelow: boolean;
}

/** Everything the screen draws. `foe` or `own` is null when that side has no creature to show (a fainted one is drawn as a plate only). */
export interface BattleScene {
  readonly foe: PlateScene | null;
  readonly own: PlateScene | null;
  readonly message: MessageScene | null;
  readonly menu: MenuScene | null;
}

const SKY: Rgb = [0.2, 0.24, 0.36];
const GROUND: Rgb = [0.2, 0.3, 0.24];
const SHADOW: Rgb = [0.13, 0.2, 0.17];
const PANEL: Rgb = [0.07, 0.08, 0.12];
const EDGE: Rgb = [0.85, 0.87, 0.92];
const INK: Rgb = [0.96, 0.96, 0.92];
const DIM: Rgb = [0.45, 0.47, 0.54];
const BAR_BACK: Rgb = [0.16, 0.17, 0.22];
const CURSOR: Rgb = [0.2, 0.26, 0.42];

/** The color of a vigor bar: green while healthy, amber when low, red when nearly gone. */
const vigorColor = (fraction: number): Rgb => (fraction > 0.5 ? [0.4, 0.8, 0.45] : fraction > 0.25 ? [0.9, 0.7, 0.25] : [0.85, 0.3, 0.28]);

function panel(frame: Frame, r: Rect): void {
  fillRect(frame, r.x, r.y, r.width, r.height, EDGE);
  fillRect(frame, r.x + 1, r.y + 1, r.width - 2, r.height - 2, PANEL);
}

const clip = (text: string, maxWidth: number): string => {
  const cols = columnsFor(maxWidth);
  return text.length <= cols ? text : text.slice(0, Math.max(0, cols - 1)) + '.';
};

function drawPlate(frame: Frame, r: Rect, plate: PlateScene): void {
  panel(frame, r);
  const inner = r.width - 2 * PADDING;
  const level = `L${plate.level}`;
  drawLines(frame, [clip(plate.name, inner - (level.length + 1) * 6)], r.x + PADDING, r.y + PADDING, INK);
  drawLines(frame, [level], r.x + r.width - PADDING - (level.length * 6 - 1), r.y + PADDING, INK);
  const barY = r.y + PADDING + LINE_HEIGHT + 1;
  fillRect(frame, r.x + PADDING - 1, barY - 1, inner + 2, 6, EDGE);
  fillRect(frame, r.x + PADDING, barY, inner, 4, BAR_BACK);
  const fraction = plate.maxVigor > 0 ? Math.max(0, Math.min(1, plate.vigor / plate.maxVigor)) : 0;
  const filled = Math.round(inner * fraction);
  if (filled > 0) fillRect(frame, r.x + PADDING, barY, filled, 4, vigorColor(fraction));
  if (plate.numbers) drawLines(frame, [`${plate.vigor}/${plate.maxVigor}`], r.x + PADDING, barY + 6, DIM);
}

function drawCreature(frame: Frame, r: Rect, plate: PlateScene): void {
  // A shadow under it, then the placeholder picture through the reveal, so what is unknown stays gray.
  fillRect(frame, r.x + 4, r.y + r.height - 3, r.width - 8, 3, SHADOW);
  drawSprite(frame, plate.sprite, r.x, r.y, plate.value, plate.hue);
}

function drawMenuScene(frame: Frame, r: Rect, menu: MenuScene): void {
  panel(frame, r);
  const inner = r.width - 2 * PADDING;
  menu.rows.forEach((row, i) => {
    const y = r.y + PADDING + i * LINE_HEIGHT;
    const on = i === menu.cursor;
    if (on) fillRect(frame, r.x + 2, y - 1, r.width - 4, GLYPH_H + 2, CURSOR);
    const color = row.enabled ? INK : DIM;
    const right = row.right ?? '';
    const room = inner - (right.length > 0 ? right.length * 6 + 6 : 0);
    drawLines(frame, [(on ? '> ' : '  ') + clip(row.label, room - 12)], r.x + PADDING, y, color);
    if (right.length > 0) drawLines(frame, [right], r.x + r.width - PADDING - (right.length * 6 - 1), y, color);
  });
  const ax = r.x + r.width - PADDING - 5;
  if (menu.moreAbove) for (let i = 0; i < 3; i++) fillRect(frame, ax + i, r.y + 2 - i + 1, 5 - 2 * i, 1, INK);
  if (menu.moreBelow) for (let i = 0; i < 3; i++) fillRect(frame, ax + i, r.y + r.height - 5 + i, 5 - 2 * i, 1, INK);
}

/** Draw the whole screen over `frame`, covering what was there. `layout` defaults to the one for the frame's size. */
export function drawBattle(frame: Frame, scene: BattleScene, layout: BattleLayout = battleLayout(frame.width, frame.height)): void {
  fillRect(frame, 0, 0, frame.width, layout.horizon, SKY);
  fillRect(frame, 0, layout.horizon, frame.width, frame.height - layout.horizon, GROUND);
  if (scene.foe && scene.foe.vigor > 0) drawCreature(frame, layout.foe.sprite, scene.foe);
  if (scene.own && scene.own.vigor > 0) drawCreature(frame, layout.own.sprite, scene.own);
  drawBattleHud(frame, scene, layout);
}

/** The plates, the message box and the menu alone, over whatever `frame` holds: the part of the screen both stagings share (battle3d.ts draws a world behind it). */
export function drawBattleHud(frame: Frame, scene: BattleScene, layout: BattleLayout = battleLayout(frame.width, frame.height)): void {
  if (scene.foe) drawPlate(frame, layout.foe.plate, scene.foe);
  if (scene.own) drawPlate(frame, layout.own.plate, scene.own);
  const m = layout.message;
  panel(frame, m);
  if (scene.message) {
    drawLines(frame, scene.message.lines.slice(0, MESSAGE_LINES), m.x + PADDING, m.y + PADDING, INK, { limit: scene.message.limit });
    if (scene.message.prompt) {
      const ax = m.x + m.width - PADDING - 5;
      const ay = m.y + m.height - PADDING - 4;
      for (let i = 0; i < 3; i++) fillRect(frame, ax + i, ay + i, 5 - 2 * i, 1, INK);
    }
  }
  if (scene.menu) drawMenuScene(frame, layout.menu, scene.menu);
  else panel(frame, layout.menu);
}

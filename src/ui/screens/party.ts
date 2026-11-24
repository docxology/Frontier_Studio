// The party screen: the creatures the player carries, one row each with a vigor bar
// and a hue swatch. Confirm opens a page with the creature's stats and moves and the
// actions that change the party. The rules (src/rules/party.ts) are reached through
// `PartyEnv`, because this layer may not import them.

import { hslToRgb, type Rgb } from '../../core/color.ts';
import { LINE_HEIGHT } from '../../render/font.ts';
import { fillRect } from '../../render/text.ts';
import type { GameState } from '../../sim/state.ts';
import { createScreen, POP, push, STAY, type MenuAction, type MenuItem, type MenuPanel, type MenuScreen } from '../menu.ts';

export type Creature = GameState['party'][number];

/** What the screens show of a creature. The studio builds it from the rules and the project's species. */
export interface CreatureCard {
  readonly name: string;
  /** `null` is an achromatic creature. */
  readonly hue: number | null;
  readonly level: number;
  readonly vigor: number;
  readonly maxVigor: number;
  readonly stats: { readonly vigor: number; readonly force: number; readonly guard: number; readonly pace: number };
  readonly moves: readonly { readonly name: string; readonly uses: number; readonly maxUses: number }[];
}

/** Each returns null when done, or the reason it was refused. Positions are in the party. */
export interface PartyOps {
  moveUp(at: number): string | null;
  moveDown(at: number): string | null;
  toStorage(at: number): string | null;
  release(at: number): string | null;
}

export interface PartyEnv {
  /** The live state, read each time because a load replaces it. */
  readonly state: () => GameState;
  readonly card: (creature: Creature) => CreatureCard;
  readonly ops: PartyOps;
}

const GRAY: Rgb = [0.5, 0.5, 0.52];
const BAR_BACK: Rgb = [0.16, 0.17, 0.22];
const SWATCH_EDGE: Rgb = [0.85, 0.87, 0.92];

export const swatchColor = (hue: number | null): Rgb => (hue === null ? GRAY : hslToRgb([hue, 0.7, 0.5]));

const BAR_W = 28;
const SWATCH = 6;

/** The color of a vigor bar: green while healthy, amber when low, red when nearly gone. */
export const barColor = (fraction: number): Rgb => (fraction > 0.5 ? [0.4, 0.8, 0.45] : fraction > 0.25 ? [0.9, 0.7, 0.25] : [0.85, 0.3, 0.28]);

/** Draws a swatch and a vigor bar for the row at `y`, ending 12 pixels from the panel's right edge. */
export function drawRowGauge(frame: Parameters<typeof fillRect>[0], panel: MenuPanel, y: number, card: CreatureCard): void {
  const right = panel.x + panel.width - 12;
  const barX = right - BAR_W;
  const swatchX = barX - SWATCH - 3;
  fillRect(frame, swatchX - 1, y, SWATCH + 2, SWATCH + 2, SWATCH_EDGE);
  fillRect(frame, swatchX, y + 1, SWATCH, SWATCH, swatchColor(card.hue));
  fillRect(frame, barX - 1, y + 1, BAR_W + 2, 6, SWATCH_EDGE);
  fillRect(frame, barX, y + 2, BAR_W, 4, BAR_BACK);
  const fraction = card.maxVigor > 0 ? Math.max(0, Math.min(1, card.vigor / card.maxVigor)) : 0;
  const filled = Math.round(BAR_W * fraction);
  if (filled > 0) fillRect(frame, barX, y + 2, filled, 4, barColor(fraction));
}

const short = (name: string): string => (name.length > 9 ? name.slice(0, 8) + '.' : name);

/** The text of a creature's page: level, stats and each move with its uses. */
export function cardText(card: CreatureCard): string {
  const s = card.stats;
  return [
    `${card.name}  Lv ${card.level}`,
    `Vigor ${card.vigor}/${card.maxVigor}  Pace ${s.pace}`,
    `Force ${s.force}  Guard ${s.guard}`,
    ...card.moves.map(m => `${m.name} ${m.uses}/${m.maxUses}`),
  ].join('\n');
}

const notice = (title: string, text: string): MenuScreen => createScreen({ title, body: text, items: [{ label: 'Back', onConfirm: () => POP }] });

export function createPartyScreen(env: PartyEnv): MenuScreen {
  const items: MenuItem[] = [];

  const detailScreen = (at: number): MenuScreen => {
    const creature = env.state().party[at]!;
    const card = env.card(creature);
    let asking = false;
    const rows: MenuItem[] = [];
    const settle = (reason: string | null, landOn: number): MenuAction => {
      if (reason !== null) return push(notice('Not possible', `${card.name} stays where it is: ${reason}.`));
      refresh(landOn);
      return POP;
    };
    const build = () => {
      rows.length = 0;
      const last = env.state().party.length - 1;
      rows.push(
        { label: 'Move up', detail: 'One place earlier in the party.', enabled: at > 0, onConfirm: () => settle(env.ops.moveUp(at), at - 1) },
        { label: 'Move down', detail: 'One place later in the party.', enabled: at < last, onConfirm: () => settle(env.ops.moveDown(at), at + 1) },
        { label: 'To storage', detail: 'Leave it in storage; bring it back from there later.', onConfirm: () => settle(env.ops.toStorage(at), Math.max(0, at - 1)) },
        asking
          ? { label: 'Really release?', detail: `${card.name} is gone for good. Confirm to release.`, onConfirm: () => settle(env.ops.release(at), Math.max(0, at - 1)) }
          : { label: 'Release', detail: 'Asks once more before letting it go.', onConfirm: () => { asking = true; build(); return STAY; } },
        { label: 'Back', onConfirm: () => POP },
      );
    };
    build();
    return createScreen({ title: card.name, body: cardText(card), items: rows, rows: 5 });
  };

  const refresh = (cursor = 0): void => {
    const state = env.state();
    items.length = 0;
    state.party.forEach((creature, at) => {
      const card = env.card(creature);
      items.push({
        label: `${short(card.name)} L${card.level}`,
        detail: `Vigor ${card.vigor}/${card.maxVigor}. ${state.storage.length} in storage.`,
        onConfirm: () => push(detailScreen(at)),
      });
    });
    if (items.length === 0) items.push({ label: '(no creatures)', enabled: false, onConfirm: () => STAY });
    screen.cursor = Math.max(0, Math.min(cursor, items.length - 1));
  };

  const screen = createScreen({
    title: 'Party',
    items,
    rows: 6,
    draw: (frame, panel, s) => {
      const state = env.state();
      for (let row = 0; row < s.rows; row++) {
        const creature = state.party[s.scroll + row];
        if (creature) drawRowGauge(frame, panel, panel.listTop + row * LINE_HEIGHT, env.card(creature));
      }
    },
  });
  refresh();
  return screen;
}

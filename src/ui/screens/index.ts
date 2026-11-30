// The index: every species of the project in its order, gray until met. What is shown
// follows what is known (seen, captured, mastered) through the same reveal ramp as
// everything else, via `drawSprite`. A species with a sprite of its own is drawn from it; any other is drawn as a
// placeholder blob (blob.ts). The ramp acting on either is the real one.

import { LINE_HEIGHT } from '../../render/font.ts';
import { drawSprite } from '../../render/sprite.ts';
import { fillRect } from '../../render/text.ts';
import type { GameState } from '../../sim/state.ts';
import { createScreen, POP, push, STAY, type MenuItem, type MenuPanel, type MenuScreen } from '../menu.ts';
import { t } from '../strings.ts';
import { speciesPicture } from './blob.ts';
import { swatchColor } from './party.ts';

/** What the index shows of a species. The studio builds it from the project. */
export interface SpeciesCard {
  readonly id: string;
  readonly name: string;
  readonly hue: number | null;
  readonly stats: { readonly vigor: number; readonly force: number; readonly guard: number; readonly pace: number };
  /** Names of the moves it starts with. */
  readonly moves: readonly string[];
}

export interface IndexEnv {
  readonly state: () => GameState;
  /** Every species, in the project's order. */
  readonly species: readonly SpeciesCard[];
}

type Level = GameState['knowledge'][string]['level'];
const levelOf = (state: GameState, id: string): { level: Level; value: number } => state.knowledge[id] ?? { level: 'unmet', value: 0 };

/** The text a row shows: an unmet species has no name. */
export const rowLabel = (card: SpeciesCard, level: Level): string =>
  level === 'unmet' ? '???' : (card.name.length > 9 ? card.name.slice(0, 8) + '.' : card.name) + (level === 'captured' ? ' +' : level === 'mastered' ? ' ++' : '');

const ROW_SPRITE = 8;
const BIG_SPRITE = 24;

/** The picture of a species at its knowledge: its own sprite, else the placeholder. An unmet species is built without its hue, so none can show. */
export function drawSpecies(frame: Parameters<typeof drawSprite>[0], map: GameState['map'], card: SpeciesCard, level: Level, value: number, x: number, y: number, size: number): void {
  const known = level !== 'unmet';
  drawSprite(frame, speciesPicture(map, card.id, card.hue, size, known), x, y, known ? value : 0, known ? (card.hue ?? 0) : 0);
}

/** Where a row's small picture is drawn, given the panel and the row's top. */
export const rowSpriteAt = (panel: MenuPanel, rowTop: number): { x: number; y: number } => ({ x: panel.x + panel.width - 12 - ROW_SPRITE, y: rowTop });

function describe(card: SpeciesCard, level: Level, value: number): string {
  const lines = [t('index.known', { percent: Math.round(value * 100) })];
  if (level === 'seen') lines.push(t('index.seen'));
  if (level === 'captured' || level === 'mastered') {
    const s = card.stats;
    lines.push(t('index.hue', { hue: card.hue === null ? t('index.hueNone') : Math.round(card.hue) }), t('index.base1', { vigor: s.vigor, force: s.force }), t('index.base2', { guard: s.guard, pace: s.pace }));
  }
  if (level === 'mastered') lines.push(t('index.startsWith', { moves: card.moves.join(', ') }));
  return '\n\n\n' + lines.join('\n');
}

/** The index as it stands when opened; the world is paused while a menu is open, so knowledge cannot change under it. */
export function createIndexScreen(env: IndexEnv): MenuScreen {
  const state = env.state();
  const detailScreen = (card: SpeciesCard, level: Level, value: number): MenuScreen =>
    createScreen({
      title: card.name,
      body: describe(card, level, value),
      items: [{ label: t('common.back'), onConfirm: () => POP }],
      draw: (frame, panel) => {
        drawSpecies(frame, state.map, card, level, value, panel.x + 6, panel.bodyTop, BIG_SPRITE);
        if (level === 'captured' || level === 'mastered') fillRect(frame, panel.x + 36, panel.bodyTop + 2, 6, 6, swatchColor(card.hue));
      },
    });
  const items: MenuItem[] = env.species.map(card => {
    const { level, value } = levelOf(state, card.id);
    return {
      label: rowLabel(card, level),
      detail: level === 'unmet' ? t('index.notMet') : t('index.levelDetail', { level: t(`level.${level}`), percent: Math.round(value * 100) }),
      onConfirm: () => (level === 'unmet' ? STAY : push(detailScreen(card, level, value))),
    };
  });
  if (items.length === 0) items.push({ label: t('index.none'), enabled: false, onConfirm: () => STAY });
  return createScreen({
    title: t('index.title'),
    items,
    rows: 6,
    draw: (frame, panel, s) => {
      for (let row = 0; row < s.rows; row++) {
        const card = env.species[s.scroll + row];
        if (!card) continue;
        const now = env.state();
        const { level, value } = levelOf(now, card.id);
        const at = rowSpriteAt(panel, panel.listTop + row * LINE_HEIGHT);
        drawSpecies(frame, now.map, card, level, value, at.x, at.y, ROW_SPRITE);
      }
    },
  });
}

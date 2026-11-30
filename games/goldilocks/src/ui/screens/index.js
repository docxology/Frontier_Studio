// The index: every species of the project in its order, gray until met. What is shown
// follows what is known (seen, captured, mastered) through the same reveal ramp as
// everything else, via `drawSprite`. A species with a sprite of its own is drawn from it; any other is drawn as a
// placeholder blob (blob.ts). The ramp acting on either is the real one.

import { LINE_HEIGHT } from '../../render/font.js';
import { drawSprite } from '../../render/sprite.js';
import { fillRect } from '../../render/text.js';
                                                    
import { createScreen, POP, push, STAY,                                                } from '../menu.js';
import { t } from '../strings.js';
import { speciesPicture } from './blob.js';
import { swatchColor } from './party.js';

/** What the index shows of a species. The studio builds it from the project. */
                              
                      
                        
                              
                                                                                                                    
                                           
                                    
 

                           
                                  
                                               
                                           
 

                                                     
const levelOf = (state           , id        )                                  => state.knowledge[id] ?? { level: 'unmet', value: 0 };

/** The text a row shows: an unmet species has no name. */
export const rowLabel = (card             , level       )         =>
  level === 'unmet' ? '???' : (card.name.length > 9 ? card.name.slice(0, 8) + '.' : card.name) + (level === 'captured' ? ' +' : level === 'mastered' ? ' ++' : '');

const ROW_SPRITE = 8;
const BIG_SPRITE = 24;

/** The picture of a species at its knowledge: its own sprite, else the placeholder. An unmet species is built without its hue, so none can show. */
export function drawSpecies(frame                                  , map                  , card             , level       , value        , x        , y        , size        )       {
  const known = level !== 'unmet';
  drawSprite(frame, speciesPicture(map, card.id, card.hue, size, known), x, y, known ? value : 0, known ? (card.hue ?? 0) : 0);
}

/** Where a row's small picture is drawn, given the panel and the row's top. */
export const rowSpriteAt = (panel           , rowTop        )                           => ({ x: panel.x + panel.width - 12 - ROW_SPRITE, y: rowTop });

function describe(card             , level       , value        )         {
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
export function createIndexScreen(env          )             {
  const state = env.state();
  const detailScreen = (card             , level       , value        )             =>
    createScreen({
      title: card.name,
      body: describe(card, level, value),
      items: [{ label: t('common.back'), onConfirm: () => POP }],
      draw: (frame, panel) => {
        drawSpecies(frame, state.map, card, level, value, panel.x + 6, panel.bodyTop, BIG_SPRITE);
        if (level === 'captured' || level === 'mastered') fillRect(frame, panel.x + 36, panel.bodyTop + 2, 6, 6, swatchColor(card.hue));
      },
    });
  const items             = env.species.map(card => {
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

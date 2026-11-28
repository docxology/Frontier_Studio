// The party screen: the creatures the player carries, one row each with a vigor bar
// and a hue swatch. Confirm opens a page with the creature's stats and moves and the
// actions that change the party. The rules (src/rules/party.ts) are reached through
// `PartyEnv`, because this layer may not import them.

import { hslToRgb,          } from '../../core/color.js';
import { LINE_HEIGHT } from '../../render/font.js';
import { fillRect } from '../../render/text.js';
                                                    
import { createScreen, POP, push, STAY,                                                                 } from '../menu.js';
import { t } from '../strings.js';

                                                  

/** What the screens show of a creature. The studio builds it from the rules and the project's species. */
                               
                        
                                          
                              
                         
                         
                            
                                                                                                                    
                                                                                                        
 

/** Each returns null when done, or the reason it was refused. Positions are in the party. */
                           
                                    
                                      
                                       
                                     
 

                           
                                                                   
                                  
                                                      
                         
 

const GRAY      = [0.5, 0.5, 0.52];
const BAR_BACK      = [0.16, 0.17, 0.22];
const SWATCH_EDGE      = [0.85, 0.87, 0.92];

export const swatchColor = (hue               )      => (hue === null ? GRAY : hslToRgb([hue, 0.7, 0.5]));

const BAR_W = 28;
const SWATCH = 6;

/** The color of a vigor bar: green while healthy, amber when low, red when nearly gone. */
export const barColor = (fraction        )      => (fraction > 0.5 ? [0.4, 0.8, 0.45] : fraction > 0.25 ? [0.9, 0.7, 0.25] : [0.85, 0.3, 0.28]);

/** Draws a swatch and a vigor bar for the row at `y`, ending 12 pixels from the panel's right edge. */
export function drawRowGauge(frame                                , panel           , y        , card              )       {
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

const short = (name        )         => (name.length > 9 ? name.slice(0, 8) + '.' : name);

/** The text of a creature's page: level, stats and each move with its uses. */
export function cardText(card              )         {
  const s = card.stats;
  return [
    `${card.name}  ${t('party.level')} ${card.level}`,
    `${t('stat.vigor')} ${card.vigor}/${card.maxVigor}  ${t('stat.pace')} ${s.pace}`,
    `${t('stat.force')} ${s.force}  ${t('stat.guard')} ${s.guard}`,
    ...card.moves.map(m => `${m.name} ${m.uses}/${m.maxUses}`),
  ].join('\n');
}

const notice = (title        , text        )             => createScreen({ title, body: text, items: [{ label: t('common.back'), onConfirm: () => POP }] });

export function createPartyScreen(env          )             {
  const items             = [];

  const detailScreen = (at        )             => {
    const creature = env.state().party[at] ;
    const card = env.card(creature);
    let asking = false;
    const rows             = [];
    const settle = (reason               , landOn        )             => {
      if (reason !== null) return push(notice(t('party.notPossible'), t('party.stays', { name: card.name, reason })));
      refresh(landOn);
      return POP;
    };
    const build = () => {
      rows.length = 0;
      const last = env.state().party.length - 1;
      rows.push(
        { label: t('party.moveUp'), detail: t('party.moveUpDetail'), enabled: at > 0, onConfirm: () => settle(env.ops.moveUp(at), at - 1) },
        { label: t('party.moveDown'), detail: t('party.moveDownDetail'), enabled: at < last, onConfirm: () => settle(env.ops.moveDown(at), at + 1) },
        { label: t('party.toStorage'), detail: t('party.toStorageDetail'), onConfirm: () => settle(env.ops.toStorage(at), Math.max(0, at - 1)) },
        asking
          ? { label: t('party.reallyRelease'), detail: t('party.reallyReleaseDetail', { name: card.name }), onConfirm: () => settle(env.ops.release(at), Math.max(0, at - 1)) }
          : { label: t('party.release'), detail: t('party.releaseDetail'), onConfirm: () => { asking = true; build(); return STAY; } },
        { label: t('common.back'), onConfirm: () => POP },
      );
    };
    build();
    return createScreen({ title: card.name, body: cardText(card), items: rows, rows: 5 });
  };

  const refresh = (cursor = 0)       => {
    const state = env.state();
    items.length = 0;
    state.party.forEach((creature, at) => {
      const card = env.card(creature);
      items.push({
        label: `${short(card.name)} ${t('party.levelShort')}${card.level}`,
        detail: t('party.rowDetail', { vigor: card.vigor, max: card.maxVigor, stored: state.storage.length }),
        onConfirm: () => push(detailScreen(at)),
      });
    });
    if (items.length === 0) items.push({ label: t('party.none'), enabled: false, onConfirm: () => STAY });
    screen.cursor = Math.max(0, Math.min(cursor, items.length - 1));
  };

  const screen = createScreen({
    title: t('party.title'),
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

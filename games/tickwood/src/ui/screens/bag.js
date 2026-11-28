// The bag: the items the player holds, with counts. Confirm opens an item's page with its
// description and, for an item that can be used on a creature outside battle, one row for each
// party member. The rules (src/rules/items.ts) are reached through `BagEnv`, because this layer
// may not import them.

import { LINE_HEIGHT } from '../../render/font.js';
                                                    
import { createScreen, POP, push, STAY,                                } from '../menu.js';
import { drawRowGauge,                                  } from './party.js';

/** An item the player holds, as the screen shows it. */
                           
                      
                        
                               
                         
                                                                 
                           
 

                         
                                                                   
                                  
                                                      
                                                                          
                                              
                                                                                                                       
                                                                                               
 

const notice = (title        , text        )             => createScreen({ title, body: text, items: [{ label: 'Back', onConfirm: () => POP }] });

export function createBagScreen(env        )             {
  const items             = [];

  const page = (id        )             => {
    const entryOf = ()                       => env.entries().find(e => e.id === id);
    const first = entryOf() ;
    const rows             = [];
    const build = ()       => {
      rows.length = 0;
      const held = entryOf()?.count ?? 0;
      const party = env.state().party;
      if (first.usable && party.length > 0) {
        party.forEach((creature, at) => {
          const card = env.card(creature);
          rows.push({
            label: `Use on ${card.name} L${card.level}`,
            detail: `Vigor ${card.vigor}/${card.maxVigor}. ${held} held.`,
            enabled: held > 0,
            onConfirm: () => {
              const result = env.use(id, at);
              refresh(bag.cursor);
              build();
              return push(notice(result.ok ? 'Used' : 'Not possible', result.message));
            },
          });
        });
      } else rows.push({ label: first.usable ? '(no creatures)' : 'Cannot be used here', detail: first.usable ? 'Nobody to use it on.' : 'It is used elsewhere.', enabled: false, onConfirm: () => STAY });
      rows.push({ label: 'Back', onConfirm: () => POP });
    };
    build();
    return createScreen({
      title: first.name,
      body: first.description,
      items: rows,
      rows: 5,
      draw: (frame, panel, s) => {
        const party = env.state().party;
        if (!first.usable) return;
        for (let row = 0; row < s.rows; row++) {
          const creature = party[s.scroll + row];
          if (creature) drawRowGauge(frame, panel, panel.listTop + row * LINE_HEIGHT, env.card(creature));
        }
      },
    });
  };

  const refresh = (cursor = 0)       => {
    items.length = 0;
    for (const e of env.entries()) items.push({ label: `${e.name} x${e.count}`, detail: e.description, onConfirm: () => push(page(e.id)) });
    if (items.length === 0) items.push({ label: '(empty)', detail: 'Nothing is carried yet.', enabled: false, onConfirm: () => STAY });
    bag.cursor = Math.max(0, Math.min(cursor, items.length - 1));
  };

  const bag = createScreen({ title: 'Bag', items, rows: 6 });
  refresh();
  return bag;
}

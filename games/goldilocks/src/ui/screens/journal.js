// The journal: the tasks of the game. The ones still to do come first, each with its hint (one line, when the project gives
// one) under the list; the finished ones are below. A task is open from the start of the game until its condition holds, so a
// player who returns after a day finds every goal and what to do next. The words come from the project, translated, through
// `JournalEnv`, because this layer may not import the content.

                                                    
import { createScreen, POP, push, STAY,                                } from '../menu.js';
import { t } from '../strings.js';

/** A task as the journal shows it, in the language in use. */
                               
                      
                        
                                                                           
                               
                                    
                         
 

                             
                                                                   
                                  
                                                                                        
                                                  
 

/** The open tasks, then the finished ones, each in the project's order. */
export const journalOrder = (entries                         )                 => [...entries.filter(e => !e.done), ...entries.filter(e => e.done)];

export function createJournalScreen(env            )             {
  const entries = journalOrder(env.entries());
  const open = entries.filter(e => !e.done).length;
  const page = (entry              )             =>
    createScreen({
      title: entry.name,
      body: entry.done ? t('journal.finishedDetail') : entry.hint ?? t('journal.noHint'),
      items: [{ label: t('common.back'), onConfirm: () => POP }],
    });
  const items             = entries.map(entry => ({
    label: entry.done ? t('journal.finished', { name: entry.name }) : entry.name,
    detail: entry.done ? t('journal.finishedDetail') : entry.hint ?? t('journal.noHint'),
    onConfirm: () => push(page(entry)),
  }));
  if (items.length === 0) items.push({ label: t('journal.none'), enabled: false, onConfirm: () => STAY });
  return createScreen({ title: t('journal.title'), body: t('journal.summary', { open, done: entries.length - open }), items, rows: 6 });
}

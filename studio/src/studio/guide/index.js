// The guide's page (Q-20): a card in the rail that follows the tutorial step by step. It shows every step with whether
// its check passes, the step the person is on with the words of the tutorial, a button that opens the workshop to use and says which
// control, and what is still missing. It checks again whenever the project changes and, while the Playtest might be lit, every second.
// The checks are steps.ts; this file only draws them.

                                                
import { GUIDE_STEPS } from './all.js';
import {                                                 contextOf, progress } from './steps.js';

                               
                               
                                   
                                 
                                                               
                          
                                                              
                                          
                                        
                                                       
                                   
 

                        
                                
                  
               
 

const el =                                        (tag   , className = '', text         )                           => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** Fill `host` with the guide and keep it up to date. */
export function mountGuide(host             , options              )        {
  const steps = options.steps ?? GUIDE_STEPS;
  const title = options.title ?? ((id        )         => id);
  let shown = '';
  let stopped = false;
  let manual                = null; // a step the person chose to read instead of the current one

  const context = ()               => contextOf(options.store, options.played());

  const draw = (force = false)       => {
    if (stopped) return;
    const c = context();
    const { results, current } = progress(steps, c);
    const open = manual ?? current ?? steps.length - 1;
    const signature = JSON.stringify([results, current, open, c.valid, steps[open]?.action?.available(c) ?? false]);
    if (!force && signature === shown) return;
    shown = signature;

    const box = el('section', 'guide');
    box.setAttribute('aria-label', 'Guide: the tutorial');
    box.append(el('h2', '', 'Guide'));
    const done = results.filter(r => r.done).length;
    box.append(el('p', 'guide-count dim', current === null ? `All ${steps.length} steps are done. The tutorial is finished and the game is yours.` : `The tutorial: ${done} of ${steps.length} steps done.`));
    const ol = el('ol', 'guide-steps');
    steps.forEach((s, i) => {
      const li = el('li', `guide-step${results[i] .done ? ' guide-done' : ''}${i === current ? ' guide-now' : ''}`);
      const b = el('button', 'guide-pick', `${s.number}. ${s.title}`);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(i === open));
      b.setAttribute('aria-label', `Step ${s.number}, ${s.title}${results[i] .done ? ', done' : i === current ? ', where you are' : ''}`);
      b.addEventListener('click', () => { manual = i; draw(true); });
      li.append(b, el('span', 'guide-mark', results[i] .done ? ' done' : i === current ? ' now' : ''));
      ol.append(li);
    });
    box.append(ol);

    const step = steps[open] ;
    const r = results[open] ;
    const card = el('div', 'guide-card');
    card.append(el('h3', '', `Step ${step.number}: ${step.title}`), el('p', '', step.text));
    const go = el('button', '', `Open ${title(step.workshop)}`);
    go.type = 'button';
    go.addEventListener('click', () => options.select(step.workshop));
    card.append(go, el('p', 'guide-control dim', `Use: ${step.control}.`));
    if (r.done) card.append(el('p', 'guide-ok', 'This step is done.'));
    else {
      const missing = el('ul', 'guide-missing');
      for (const m of r.missing) missing.append(el('li', '', m));
      card.append(el('h4', '', 'Still to do'), missing);
    }
    const action = step.action;
    if (action && action.available(c)) {
      const b = el('button', 'guide-action', action.label);
      b.type = 'button';
      b.addEventListener('click', () => { action.run(options.store); draw(true); });
      card.append(b, el('p', 'guide-why dim', action.why));
    }
    if (manual !== null && manual !== current && current !== null) {
      const back = el('button', 'guide-back', `Back to step ${steps[current] .number}`);
      back.type = 'button';
      back.addEventListener('click', () => { manual = null; draw(true); });
      card.append(back);
    }
    box.append(card);
    host.replaceChildren(box);
  };

  const stop = options.store.subscribe(() => draw());
  options.every(() => draw(), 1000);
  draw(true);
  return { refresh: () => draw(true), stop: () => { stopped = true; stop(); } };
}

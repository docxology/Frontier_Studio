// The battle screen as a presentation state machine. It holds no rules: the simulation resolves a
// turn at once (src/sim/battles.ts) and queues a `battle-turn` event with what happened; this module
// plays those events back one at a time, with pacing, changing what is shown (vigor, levels, who is
// in play) as each is told and never before. When the queue is empty it opens the choice of what to
// do next, with the same edge-detected `MenuInput` the pause menu uses, and hands the choice back as
// a `BattleAction` for the next step's intent. `battleScene` turns the state of the machine into the
// plain scene that src/render/battle.ts draws.

import { battleLayout, MENU_ROWS, MESSAGE_LINES,                                                                      } from '../render/battle.js';
                                                  
import { wrapText } from '../render/text.js';
import { battleBag } from '../sim/battle-bag.js';
import { viewBattle,                                    } from '../sim/battles.js';
                                                                                         
import { TYPE_RATE } from './dialogue.js';
import { t } from './strings.js';
import { CLOSE, createScreen, menuOpen, MENU_BUTTONS, openMenu, topScreen, push, stepMenu,                                                                } from './menu.js';
import { speciesPicture } from './screens/blob.js';

/** Seconds a finished line stays before the next one comes on its own; a confirm moves on sooner. */
export const LINE_HOLD = 0.7;
/** Seconds the screen waits, after a choice, for the events of the turn it caused before it shows a menu again. */
export const AWAIT_LIMIT = 1;
/** A creature in front of the player is drawn at least this known, so an unmet one shows as a gray shape rather than as nothing. */
export const SIGHT_FLOOR = 0.2;

/** What the screen asks the simulation for this step. Empty most steps. */
                               
                                         
                                 
                                             
                          
 

/** An event to play, the opening line of a battle, or a further line an event earned; the last two are not events the resolver raised. */
                                                                                                            

                
                        
                                                      
                
                                                
               
 

                               
                                                                 
                      
                                  
                             
                    
                         
                                                                
                  
                              
                                                                   
                   
                                               
                
                       
                                     
                 
                                                                                                  
                                                
                                            
                
                 
                                                 
                                         
                                        
 

                              
                          
                           
                                                 
 

function kitOf(state           ) {
  if (!state.battle || !state.battleData) throw new Error('The battle screen opens only while a battle is on.');
  return { battle: state.battle, kit: state.battleData };
}

/** Open the screen on the battle that is on. A battle already finished tells its outcome and waits to be left; one at its first turn opens on its first line. */
export function openBattleScreen(state           , options              = {})               {
  const { battle, kit } = kitOf(state);
  const screen               = {
    display: viewBattle(battle, kit), queue: [], line: null, menu: null, menuKey: '', chosen: null, awaiting: 0, left: false,
    confirmHeld: true, played: 0, onPlay: options.onPlay ?? null, width: options.width ?? 240, height: options.height ?? 160,
    rights: new Map(), sprites: new Map(),
  };
  if (battle.phase === 'ended' && battle.outcome !== null) screen.queue.push({ type: 'end', outcome: battle.outcome });
  else if (battle.turn === 1) screen.queue.push({ type: 'intro' });
  return screen;
}

/**
 * Take in one `battle-turn` event: its events join the queue. A screen with nothing on show starts from the
 * battle as it stood before the turn, so bars move only as the events are told.
 */
export function feedBattle(screen              , state           , from             , events                        )       {
  const kit = state.battleData;
  if (!kit) return;
  if (screen.queue.length === 0 && screen.line === null) screen.display = viewBattle(from, kit);
  screen.queue.push(...events);
  screen.awaiting = 0;
  screen.menu = null;
}

// ---- Telling an event --------------------------------------------------------------

const known = (state           , species        )          => (state.knowledge[species]?.level ?? 'unmet') !== 'unmet';

/** How the text names a creature: its own name, the foe's name once met, and "the unknown creature" before. */
function label(screen              , state           , side       , index         )         {
  const s = screen.display.sides[side];
  const c = s.party[index ?? s.active] ;
  if (side === 0) return c.name;
  return known(state, c.species) ? `Wild ${c.name}` : 'The unknown creature';
}

/**
 * Tell one event: change what is shown the way the event says, and return the lines of text it earns (none
 * for an event that is only bookkeeping). Every number shown comes from the event.
 */
function tell(screen              , state           , event          )           {
  const d = screen.display;
  const creature = (side       , index         )               => d.sides[side].party[index ?? d.sides[side].active] ;
  switch (event.type) {
    case 'text':
      return [event.text];
    case 'intro': {
      const foe = creature(1);
      return [known(state, foe.species) ? `A wild ${foe.name} appears!` : 'Something unknown appears!'];
    }
    case 'turn':
    case 'needs-replacement':
      return [];
    case 'switch':
      d.sides[event.side].active = event.to;
      return [event.side === 0 ? `Go, ${creature(0).name}!` : `${label(screen, state, 1)} steps in.`];
    case 'run':
      return [event.success ? 'You slipped away.' : 'You could not get away.'];
    case 'move': {
      const c = creature(event.side, event.index);
      const used = c.moves.find(m => m.id === event.move);
      if (used && event.usesLeft !== null) used.uses = event.usesLeft;
      const name = used?.name ?? (event.move === 'scramble' ? 'Scramble' : event.move);
      return [`${label(screen, state, event.side, event.index)} used ${name}.`];
    }
    case 'miss':
      return ['It missed.'];
    case 'hit': {
      creature(event.target).vigor = event.vigor;
      const hit = event.advantage === 'strong' ? 'A strong hit!' : event.advantage === 'weak' ? 'A weak hit.' : '';
      return [`${hit} ${event.damage} damage.`.trim()];
    }
    case 'stage': {
      const who = `${label(screen, state, event.side)}'s`;
      if (event.change === 0) return [`${who} ${event.stat} would not change.`];
      const size = Math.abs(event.change) > 1 ? ' sharply' : '';
      return [`${who} ${event.stat} ${event.change > 0 ? 'rose' : 'fell'}${size}.`];
    }
    case 'mend':
      creature(event.side).vigor = event.vigor;
      return [`${label(screen, state, event.side)} regained ${event.amount} vigor.`];
    case 'recoil':
      creature(event.side).vigor = event.vigor;
      return [`${label(screen, state, event.side)} took ${event.amount} in recoil.`];
    case 'faint':
      creature(event.side, event.index).vigor = 0;
      return [`${label(screen, state, event.side, event.index)} fainted.`];
    case 'experience': {
      const c = creature(0, event.index);
      const lines = [`${c.name} gained ${event.amount} experience.`];
      if (event.levelsGained > 0) {
        c.level = event.level;
        lines.push(`${c.name} reached level ${event.level}!`);
      }
      const nameOf = (id        )         => c.moves.find(m => m.id === id)?.name ?? state.battleData?.moveNames[id] ?? id;
      for (const id of event.learned) lines.push(`${c.name} learned ${nameOf(id)}.`);
      for (const id of event.pending) lines.push(`${c.name} could learn ${nameOf(id)}, but knows four moves. Choose in the Party page.`);
      return lines;
    }
    case 'item': {
      const name = state.battleData?.items?.find(i => i.id === event.item)?.name ?? event.item;
      return event.effect === 'lens' ? [t('battle.itemUsed', { name }), t('battle.lensSteadier')] : [t('battle.itemUsed', { name })];
    }
    case 'capture-attempt':
      return event.success ? ['The lens finds its hue.', `${label(screen, state, 1)} is attuned, and comes with you.`] : ['The lens searches for its hue... and the light slips away.'];
    case 'end':
      return event.outcome === 'won' ? ['You won the battle!'] : event.outcome === 'lost' ? ['Your party has no strength left.'] : [];
    default: {
      const never        = event;
      throw new Error(`The battle screen cannot tell ${JSON.stringify(never)}.`);
    }
  }
}

// ---- Text layout -------------------------------------------------------------------

const PADDING = 4;

/** A line's text as pages of at most MESSAGE_LINES wrapped lines for a message box `boxWidth` pixels wide. */
export function pagesOf(text        , boxWidth        )             {
  const lines = wrapText(text, boxWidth - 2 * PADDING);
  const pages             = [];
  for (let i = 0; i < lines.length; i += MESSAGE_LINES) pages.push(lines.slice(i, i + MESSAGE_LINES));
  return pages.length > 0 ? pages : [['']];
}

const charsOf = (page                   )         => page.reduce((n, l) => n + l.length, 0);

const pagesFor = (screen              , text        )             => pagesOf(text, battleLayout(screen.width, screen.height).message.width);
const totalChars = (screen              , text        )         => pagesFor(screen, text).reduce((n, p) => n + charsOf(p), 0);

/** The page of the line on show, for the box of the screen's current size, with how much of it is typed. */
function pageNow(screen              , line      )                                             {
  const pages = pagesFor(screen, line.text);
  let left = line.shown;
  for (let i = 0; i < pages.length; i++) {
    const n = charsOf(pages[i] );
    if (left < n || i === pages.length - 1) return { page: pages[i] , shown: Math.min(left, n) };
    left -= n;
  }
  return { page: pages[0] , shown: 0 };
}

// ---- Stepping ----------------------------------------------------------------------

/** The player may leave a finished battle: true once everything has been told and the text is fully typed. */
export function waitingToLeave(screen              , state           )          {
  const line = screen.line;
  return state.battle?.phase === 'ended' && screen.queue.length === 0 && (line === null || line.shown >= totalChars(screen, line.text));
}

function leave(screen              , pressed         )               {
  if (screen.left || !pressed) return {};
  screen.left = true;
  return { confirm: true };
}

/** Start the next event that has something to say, applying every event on the way. */
function nextLine(screen              , state           )       {
  while (screen.queue.length > 0 && screen.line === null) {
    const event = screen.queue.shift() ;
    if (event.type !== 'intro' && event.type !== 'text') {
      screen.played++;
      screen.onPlay?.(event);
    }
    const texts = tell(screen, state, event);
    if (texts.length === 0) continue;
    // One event can earn several lines: they are told in turn, ahead of what is queued.
    screen.line = { text: texts[0] , shown: 0, held: 0 };
    screen.queue.unshift(...texts.slice(1).map((text)           => ({ type: 'text', text })));
  }
}

const menuKeyOf = (battle             )         => `${battle.phase}:${battle.turn}:${battle.pending.join(',')}`;

/** Build the menu for the choice the battle is waiting on. */
function buildMenu(screen              , state           , input           )       {
  const { battle, kit } = kitOf(state);
  const view = viewBattle(battle, kit);
  const own = view.sides[0].party[view.sides[0].active] ;
  const choose = (action              ) => () => {
    screen.chosen = action;
    return CLOSE;
  };
  screen.rights.clear();
  const row = (item          , right         )           => {
    if (right !== undefined) screen.rights.set(item, right);
    return item;
  };
  const switchItems = ()             =>
    view.sides[0].party.map((c, to) => row({
      label: c.name,
      detail: `Level ${c.level}. Vigor ${c.vigor}/${c.maxVigor}.`,
      enabled: view.legal.some(a => a.kind === 'switch' && a.to === to),
      onConfirm: choose({ kind: 'switch', to }),
    }, `${c.vigor}/${c.maxVigor}`));
  const bag = battleBag(state);
  const bagScreen = ()             => createScreen({
    title: t('battle.bag'),
    rows: MENU_ROWS,
    items: bag.map(b => row({ label: b.name, detail: b.reason === null ? b.description : b.reason, enabled: b.usable, onConfirm: choose(b.action) }, `x${b.count}`)),
  });
  const switchScreen = (title        )             => createScreen({ title, items: switchItems(), rows: MENU_ROWS });
  const fightScreen = ()             => {
    if (view.legal.some(a => a.kind === 'scramble')) {
      return createScreen({ title: 'Fight', items: [{ label: 'Scramble', detail: 'Out of uses: a last strike that hurts you too.', onConfirm: choose({ kind: 'scramble' }) }], rows: MENU_ROWS });
    }
    const slots = new Set(view.legal.flatMap(a => (a.kind === 'move' ? [a.slot] : [])));
    return createScreen({
      title: 'Fight',
      rows: MENU_ROWS,
      items: own.moves.map((m, slot) => row({
        label: m.name,
        detail: `Power ${m.power}  Acc ${m.accuracy}  Uses ${m.uses}/${m.maxUses}`,
        enabled: slots.has(slot),
        onConfirm: choose({ kind: 'move', slot }),
      }, String(m.uses))),
    });
  };
  // After a faint the choice of who comes next is the whole menu, and it cannot be put off.
  const root = battle.phase === 'replace'
    ? switchScreen('Next')
    : createScreen({
      title: 'Battle',
      rows: MENU_ROWS,
      items: [
        { label: 'Fight', detail: 'Use one of its moves.', enabled: view.legal.some(a => a.kind === 'move' || a.kind === 'scramble'), onConfirm: () => push(fightScreen()) },
        { label: 'Switch', detail: 'Send in another creature.', enabled: view.legal.some(a => a.kind === 'switch'), onConfirm: () => push(switchScreen('Switch')) },
        { label: 'Run', detail: 'Try to get away.', enabled: view.legal.some(a => a.kind === 'run'), onConfirm: choose({ kind: 'run' }) },
        { label: 'Attune', detail: 'Try to attune the lens to it.', enabled: view.legal.some(a => a.kind === 'capture'), onConfirm: choose({ kind: 'capture' }) },
        { label: t('battle.bag'), detail: bag.length === 0 ? t('battle.bagEmpty') : t('battle.bagDetail'), enabled: bag.some(b => b.usable), onConfirm: () => push(bagScreen()) },
      ],
    });
  const stack = openMenu(root);
  // Buttons already down when the menu opens must not count as presses on it.
  for (const b of MENU_BUTTONS) stack.heldFor[b] = input[b] ? 0 : -1;
  screen.menu = stack;
  screen.menuKey = menuKeyOf(battle);
}

/**
 * Advance the screen by `dt` seconds with the buttons as held now. Returns what the simulation should be
 * asked for on the next step. `state` is read, never changed.
 */
export function stepBattleScreen(screen              , state           , input           , dt        )               {
  const battle = state.battle;
  if (!battle || !state.battleData) return {};
  const pressed = input.confirm && !screen.confirmHeld;
  screen.confirmHeld = input.confirm;

  nextLine(screen, state);
  const line = screen.line;
  if (line !== null) {
    const total = totalChars(screen, line.text);
    if (pressed && line.shown < total) line.shown = total;
    else if (line.shown < total) line.shown = Math.min(total, line.shown + TYPE_RATE * dt);
    else {
      line.held += dt;
      // The last line of a finished battle stays until the player moves on.
      if (screen.queue.length === 0 && battle.phase === 'ended') return leave(screen, pressed);
      if (pressed || line.held >= LINE_HOLD) screen.line = null;
    }
    return {};
  }

  if (screen.awaiting > 0) {
    screen.awaiting -= dt;
    return {};
  }

  // Nothing more to tell of a finished battle: the screen waits for the player to move on.
  if (battle.phase === 'ended') return leave(screen, pressed);

  screen.display = viewBattle(battle, state.battleData);
  if (screen.menu === null || screen.menuKey !== menuKeyOf(battle)) buildMenu(screen, state, input);
  const stack = screen.menu ;
  stepMenu(stack, input, dt);
  if (screen.chosen !== null) {
    const action = screen.chosen;
    screen.chosen = null;
    screen.menu = null;
    screen.awaiting = AWAIT_LIMIT;
    return { battle: action };
  }
  // Cancel on the first screen would close the menu; it stays open.
  if (!menuOpen(stack)) buildMenu(screen, state, input);
  return {};
}

// ---- The scene ---------------------------------------------------------------------

/** The picture of a creature: its species' own sprite (the front for a foe, the back for the player's creature) or the placeholder. */
function spriteFor(screen              , state           , species        , hue               , size        , met         , side       )         {
  const key = `${species}:${hue ?? 'gray'}:${size}:${met}:${side}`;
  let sprite = screen.sprites.get(key);
  if (!sprite) {
    sprite = speciesPicture(state.map, species, hue, size, met, side === 0 ? 'back' : 'front');
    screen.sprites.set(key, sprite);
  }
  return sprite;
}

function plateOf(screen              , state           , side       , layout              )                    {
  const s = screen.display.sides[side];
  const c = s.party[s.active];
  if (!c) return null;
  const k = state.knowledge[c.species];
  const met = k !== undefined && k.level !== 'unmet';
  // Not yet met: no name, no hue, a gray shape.
  return {
    name: side === 1 && !met ? '???' : c.name,
    level: c.level,
    vigor: c.vigor,
    maxVigor: c.maxVigor,
    numbers: side === 0,
    sprite: spriteFor(screen, state, c.species, c.hue, layout.spriteSize, met, side),
    value: met ? Math.max(SIGHT_FLOOR, k.value) : SIGHT_FLOOR,
    hue: met ? (c.hue ?? 0) : 0,
  };
}

function menuSceneOf(screen              )                   {
  const top = screen.menu ? topScreen(screen.menu) : null;
  if (!top) return null;
  const rows = top.items.slice(top.scroll, top.scroll + top.rows).map(item => {
    const right = screen.rights.get(item);
    return { label: item.label, enabled: item.enabled !== false, ...(right === undefined ? {} : { right }) };
  });
  return { rows, cursor: top.cursor - top.scroll, moreAbove: top.scroll > 0, moreBelow: top.scroll + top.rows < top.items.length };
}

/** What to draw now, for a frame of this size. Reads the machine and the state; changes only the size the text is wrapped for. */
export function battleScene(screen              , state           , width        , height        )              {
  screen.width = width;
  screen.height = height;
  const layout = battleLayout(width, height);
  const boxWidth = layout.message.width;
  let message                         = null;
  if (screen.line !== null) {
    const now = pageNow(screen, screen.line);
    const done = screen.line.shown >= totalChars(screen, screen.line.text);
    message = { lines: now.page, limit: Math.floor(now.shown), prompt: done && Math.floor(screen.line.held * 2) % 2 === 0 };
  } else if (state.battle?.phase === 'ended') {
    message = { lines: pagesOf('The battle is over.', boxWidth)[0] , limit: Infinity, prompt: true };
  } else if (screen.menu !== null) {
    const top = topScreen(screen.menu);
    const text = top?.items[top.cursor]?.detail ?? `What will ${screen.display.sides[0].party[screen.display.sides[0].active] .name} do?`;
    message = { lines: pagesOf(text, boxWidth)[0] , limit: Infinity, prompt: false };
  }
  return { foe: plateOf(screen, state, 1, layout), own: plateOf(screen, state, 0, layout), message, menu: screen.line === null ? menuSceneOf(screen) : null };
}

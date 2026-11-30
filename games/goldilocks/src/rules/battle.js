// The battle resolver: a pure, seeded state machine. A battle is plain data (serialisable
// as it stands, generator state included); `choose` takes the two sides' actions for one
// turn and returns the next battle and the events that describe, in order and with their
// numbers, everything that happened. It never changes the battle it is given. The formulas
// and the reasons for them are in docs/RULES.md.

import { createRng } from '../core/rng.js';
import { effectiveness } from './elements.js';
import { attemptCapture } from './capture.js';
import { itemRefusal, useBattleItem } from './battle-items.js';
                                           
                                          
// One line: the export tool follows single-line imports only.
import { gainExperience, experienceAward, DEFAULT_YIELD, moveDetails, statsOf,                                                                  } from './creature.js';

                           
                                            
                                                           
                                                    
                                                          

/** Temporary stat stages run from -MAX_STAGE to MAX_STAGE. */
export const MAX_STAGE = 6;
export const MAX_PARTY = 6;
/** The fallback strike for a creature with no uses left in any move. */
export const SCRAMBLE = { id: 'scramble', power: 30, accuracy: 100, recoilPercent: 25 }         ;
/** Chance to flee gains this many percent for each earlier failed attempt. */
export const RUN_BONUS = 15;

/** A species as the resolver needs it: the creature rules' shape plus its hue. */
                                                    
                              
 

/** What the resolver reads from a project. */
                             
                                                            
                                                     
                                                                                                                                      
                                                        
                                   
                                                                                                                                           
                                       
                                                                                                                                                                                
                                                                                                       
 

                             
                                      
                                                     
                          
                                                                   
                          
                                                                  
                               
 

                         
                            
                                             
                        
                                                                                                              
                                                 
                                      
                                   
                                                       
                                                    
                                                                                         
                                     
                                                                               
                                                                  
                                                                                                                     
                              
 

                    
                                                    
                                 
                                                    
                            
                                
                                                      

                         
                                                    
                                                                                                                                                      
                                                                                                                              
                                                                                                                                                       
                                                                                                                                           
                                                                                                                                                               
                                                                                                                             
     
                                                                                                                         
                                      
                                                                                
                                                
                                                                               
   
                                                                                                                                 
                                                                                                                                
                                                                                                                                  
                                                                                                       
     
                                                                                                                                      
                                                                                                            
   
                                                                             
                                                        

                         
                         
                                          
 

                              
                            
                                       
                                    
                        
 

const NO_STAGES         = { force: 0, guard: 0, pace: 0 };
const isAlive = (c          )          => c.vigor > 0;
const other = (side        )         => (side === 0 ? 1 : 0);

function speciesOf(data            , id        )                {
  const s = data.species[id];
  if (!s) throw new Error(`battle: no species has the id '${id}'`);
  return s;
}

function moveOf(data            , id        )              {
  const m = data.moves[id];
  if (!m) throw new Error(`battle: no move has the id '${id}'`);
  return moveDetails(m);
}

/** A stat after its stage: each step up adds a quarter, each step down divides by one more quarter-step, never below 1. */
export function stagedStat(stat        , stage        )         {
  const s = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, stage));
  return Math.max(1, s >= 0 ? Math.floor((stat * (4 + s)) / 4) : Math.floor((stat * 4) / (4 - s)));
}

/** The damage of a hit before the hue chart and the spread; see docs/RULES.md. */
export const baseDamage = (power        , level        , attack        , defence        )         =>
  Math.floor((power * (level + 9) * attack) / (defence * 36));

/** The percent chance that an attempt to run succeeds. */
export const runChance = (ownPace        , foePace        , attempts        )         =>
  Math.min(100, Math.floor((100 * ownPace) / (ownPace + foePace)) + RUN_BONUS * attempts);

/** Moves that carry a `raise` or `lower` effect with no `stat`. Takes a project's `moves` value as it comes, so malformed entries are tolerated. */
export function checkMoves(moves                    )                                                        {
  const problems                                      = [];
  moves.forEach((move, i) => {
    const effects = typeof move === 'object' && move !== null ? (move                         ).effects : undefined;
    if (!Array.isArray(effects)) return;
    effects.forEach((effect, j) => {
      if (typeof effect !== 'object' || effect === null) return;
      const e = effect                                      ;
      if ((e.kind === 'raise' || e.kind === 'lower') && e.stat === undefined) {
        problems.push({ path: `moves[${i}].effects[${j}].stat`, message: `a '${e.kind}' effect needs a stat to change (force, guard or pace)` });
      }
    });
  });
  return problems;
}

const sideOf = (party                     , what        )             => {
  if (party.length < 1 || party.length > MAX_PARTY) throw new Error(`battle: the ${what} party needs 1 to ${MAX_PARTY} creatures`);
  const active = party.findIndex(isAlive);
  if (active < 0) throw new Error(`battle: every creature in the ${what} party has fainted`);
  return { party: party.map(c => ({ ...c, moves: c.moves.map(m => ({ ...m })) })), active, stages: NO_STAGES, runAttempts: 0 };
};

/** A new battle: each side's first creature that can fight is in play. */
export function startBattle(setup             , data            )         {
  const problems = checkMoves(Object.values(data.moves));
  if (problems.length > 0) throw new Error(`battle: ${problems[0] .path}: ${problems[0] .message}`);
  if (!Number.isInteger(setup.seed)) throw new Error('battle: the seed must be an integer');
  if (setup.kind === 'wild' && setup.foe.length !== 1) throw new Error('battle: a wild battle has exactly one opposing creature');
  for (const c of [...setup.player, ...setup.foe]) speciesOf(data, c.species);
  const player = sideOf(setup.player, 'player');
  return {
    kind: setup.kind, turn: 1, phase: 'choose', pending: [], outcome: null,
    sides: [player, sideOf(setup.foe, 'opposing')], fought: [player.active], rng: { seed: setup.seed, draws: 0 },
  };
}

/** Every action `side` may submit now. A creature with no uses left in any move may only scramble. */
export function legalActions(state        , side        )           {
  if (state.phase === 'ended') return [];
  const s = state.sides[side];
  const switches           = s.party.flatMap((c, i) => (i !== s.active && isAlive(c) ? [{ kind: 'switch', to: i }          ] : []));
  if (state.phase === 'replace') return state.pending.includes(side) ? switches : [];
  const usable           = s.party[s.active] .moves.flatMap((m, slot) => (m.uses > 0 ? [{ kind: 'move', slot }          ] : []));
  const out           = usable.length > 0 ? usable : [{ kind: 'scramble' }];
  out.push(...switches);
  if (side === 0 && state.kind === 'wild') out.push({ kind: 'run' });
  return out;
}

/** True when `side` may attune the lens now: the player, in a wild battle, choosing a turn. Kept apart from `legalActions`, whose lists existing callers compare exactly. */
export const canCapture = (state        , side        )          => side === 0 && state.kind === 'wild' && state.phase === 'choose';

/** Why the item at `index` of the project's items cannot be used by `side` now, or null when it can. See src/rules/battle-items.ts. */
export function itemProblem(state        , side        , index        , data            )                {
  const creature = state.sides[side].party[state.sides[side].active] ;
  const species = data.species[creature.species];
  if (!species) return `no species has the id '${creature.species}'`;
  const item = Number.isInteger(index) && index >= 0 ? data.items?.[index] : undefined;
  return itemRefusal(item, { side, phase: state.phase, kind: state.kind, creature, species, lensShift: state.lensShift ?? 0 });
}

function check(state        , side        , action                           , data            )         {
  if (!action) throw new Error(`battle: side ${side} submitted no action`);
  if (action.kind === 'item') {
    const why = itemProblem(state, side, action.index, data);
    if (why !== null) throw new Error(`battle: side ${side} may not use item ${action.index} now: ${why}`);
    return action;
  }
  const ok = legalActions(state, side).some(a => a.kind === action.kind
    && (a.kind !== 'move' || (action.kind === 'move' && a.slot === action.slot))
    && (a.kind !== 'switch' || (action.kind === 'switch' && a.to === action.to)));
  if (!ok && !(action.kind === 'capture' && canCapture(state, side))) throw new Error(`battle: side ${side} may not ${JSON.stringify(action)} now`);
  return action;
}

/** The working copy one call to `choose` edits; the caller's battle is never touched. */
                
                            
                                 
                            
                                 
                                    
                                    
                                      
                   
                    
                          
                                 
                              
                
 

const roll = (w      )         => { w.draws++; return w.next(); };
const creatureOf = (w      , side        )           => w.parties[side] [w.active[side]] ;
const maxVigor = (w      , side        )         => statsOf(creatureOf(w, side), speciesOf(w.data, creatureOf(w, side).species)).vigor;
const setCreature = (w      , side        , c          )       => { w.parties[side] [w.active[side]] = c; };
const paceOf = (w      , side        )         => stagedStat(statsOf(creatureOf(w, side), speciesOf(w.data, creatureOf(w, side).species)).pace, w.stages[side].pace);

function work(state        , data            )       {
  const next = createRng(state.rng.seed);
  for (let i = 0; i < state.rng.draws; i++) next();
  return {
    data, events: [], kind: state.kind, parties: state.sides.map(s => s.party.map(c => c)), active: [state.sides[0].active, state.sides[1].active],
    stages: [state.sides[0].stages, state.sides[1].stages], attempts: [state.sides[0].runAttempts, state.sides[1].runAttempts],
    fought: [...state.fought], lensShift: state.lensShift ?? 0, outcome: null, reported: new Set(), next, draws: state.rng.draws,
  };
}

function finish(state        , w      , phase                 , pending                   , turn        )         {
  const side = (i        )             => ({ party: w.parties[i] , active: w.active[i], stages: w.stages[i], runAttempts: w.attempts[i] });
  // The lens shift is saved only while it is above none, so a battle that never uses a bag item stays as it always was.
  const base                                               = { ...state };
  delete base.lensShift;
  return {
    state: { ...base, turn, phase, pending, outcome: w.outcome, sides: [side(0), side(1)], fought: w.fought, rng: { seed: state.rng.seed, draws: w.draws }, ...(w.lensShift > 0 ? { lensShift: w.lensShift } : {}) },
    events: w.events,
  };
}

function bring(w      , side        , to        , forced         )       {
  const from = w.active[side];
  w.active[side] = to;
  w.stages[side] = NO_STAGES;
  w.events.push({ type: 'switch', side, from, to, species: creatureOf(w, side).species, forced });
  if (side === 0) { if (!w.fought.includes(to)) w.fought.push(to); } else w.fought = [w.active[0]];
}

function applyStage(w      , side        , stat            , amount        )       {
  const before = w.stages[side][stat];
  const after = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, before + amount));
  w.stages[side] = { ...w.stages[side], [stat]: after };
  w.events.push({ type: 'stage', side, stat, change: after - before, stage: after });
}

/** Reports faints (the opponent's first), shares experience when the opponent's creature fell, and decides whether the battle is over. */
function settle(w      , actor        )       {
  for (const side of [other(actor), actor]            ) {
    const c = creatureOf(w, side);
    const key = `${side}:${w.active[side]}`;
    if (isAlive(c) || w.reported.has(key)) continue;
    w.reported.add(key);
    w.events.push({ type: 'faint', side, index: w.active[side], species: c.species });
    if (side === 1) award(w, c);
  }
  const dead = ([0, 1]            ).map(s => !w.parties[s] .some(isAlive));
  if (dead[0] || dead[1]) {
    // When one blow empties both parties (through recoil), the side that struck it wins.
    w.outcome = dead[0] && dead[1] ? (actor === 0 ? 'won' : 'lost') : dead[1] ? 'won' : 'lost';
    w.events.push({ type: 'end', outcome: w.outcome });
  }
}

/** Experience for a fallen opponent's creature, split evenly (at least 1 each) among the standing creatures that faced it. */
function award(w      , fallen          )       {
  const base = experienceAward(speciesOf(w.data, fallen.species).yield ?? DEFAULT_YIELD, fallen.level);
  const total = Math.floor((base * (w.data.rules?.experienceGain ?? 100)) / 100);
  const sharers = w.fought.filter(i => isAlive(w.parties[0] [i] ));
  if (sharers.length === 0) return;
  const each = Math.max(1, Math.floor(total / sharers.length));
  for (const i of sharers) {
    const c = w.parties[0] [i] ;
    const gain = gainExperience(c, speciesOf(w.data, c.species), each, w.data.moves, w.data.rules);
    w.parties[0] [i] = gain.creature;
    w.events.push({
      type: 'experience', index: i, amount: each, experience: gain.creature.experience, level: gain.creature.level,
      levelsGained: gain.levelsGained, learned: gain.learned, pending: gain.pending,
    });
  }
}

function attemptRun(w      )       {
  const chance = runChance(paceOf(w, 0), paceOf(w, 1), w.attempts[0]);
  const r = Math.floor(roll(w) * 100);
  const success = r < chance;
  w.attempts[0]++;
  w.events.push({ type: 'run', side: 0, chance, roll: r, success });
  if (success) {
    w.outcome = 'fled';
    w.events.push({ type: 'end', outcome: 'fled' });
  }
}

function tryCapture(w      )       {
  const foe = creatureOf(w, 1);
  const species = speciesOf(w.data, foe.species);
  const a = attemptCapture({
    vigor: foe.vigor, maxVigor: maxVigor(w, 1), creatureHue: species.hue, lensHue: w.data.lensHue ?? null, familiarity: w.data.knowledge?.[foe.species] ?? 0, shift: w.lensShift,
  }, () => roll(w), w.data.rules?.capture);
  w.lensShift = 0;
  w.events.push({ type: 'capture-attempt', species: foe.species, odds: a.odds, roll: a.roll, success: a.success });
  if (a.success) {
    w.outcome = 'captured';
    w.events.push({ type: 'end', outcome: 'captured' });
  }
}

/** The player's bag item: heals the creature in play, steadies the lens for the next attempt, or raises a stage. The caller has already checked it with `itemProblem`. */
function useBagItem(w      , index        )       {
  const item = w.data.items [index] ;
  const creature = creatureOf(w, 0);
  const used = useBattleItem(item, { side: 0, phase: 'choose', kind: w.kind, creature, species: speciesOf(w.data, creature.species), lensShift: w.lensShift });
  if (!used.ok) throw new Error(`battle: ${used.reason}`);
  w.lensShift = used.lensShift;
  w.events.push({ type: 'item', side: 0, item: item.id, effect: used.effect, lensShift: used.lensShift });
  if (used.healed > 0) {
    setCreature(w, 0, used.creature);
    w.events.push({ type: 'mend', side: 0, amount: used.healed, vigor: used.creature.vigor, maxVigor: maxVigor(w, 0) });
  }
  if (used.boost) applyStage(w, 0, used.boost.stat, used.boost.steps);
}

function useMove(w      , side        , action        )       {
  const foe = other(side);
  const user = creatureOf(w, side);
  let move                                                                                                                                                ;
  let usesLeft                = null;
  if (action.kind === 'scramble') {
    move = { id: SCRAMBLE.id, hue: null, power: SCRAMBLE.power, accuracy: SCRAMBLE.accuracy, category: 'strike', effects: [{ kind: 'recoil', amount: SCRAMBLE.recoilPercent, target: 'self' }] };
  } else if (action.kind === 'move') {
    move = moveOf(w.data, user.moves[action.slot] .id);
    usesLeft = user.moves[action.slot] .uses - 1;
    setCreature(w, side, { ...user, moves: user.moves.map((m, i) => (i === action.slot ? { ...m, uses: usesLeft  } : m)) });
  } else return;
  w.events.push({ type: 'move', side, index: w.active[side], species: user.species, move: move.id, usesLeft });

  if (move.accuracy < 100) {
    const r = Math.floor(roll(w) * 100);
    if (r >= move.accuracy) { w.events.push({ type: 'miss', side, move: move.id, accuracy: move.accuracy, roll: r }); return; }
  }

  let dealt = 0;
  if (move.category !== 'support' && move.power > 0) {
    const attacker = statsOf(creatureOf(w, side), speciesOf(w.data, user.species));
    const target = creatureOf(w, foe);
    const defender = statsOf(target, speciesOf(w.data, target.species));
    const attack = stagedStat(move.category === 'strike' ? attacker.force : attacker.pace, w.stages[side][move.category === 'strike' ? 'force' : 'pace']);
    const defence = stagedStat(defender.guard, w.stages[foe].guard);
    const multiplier100 = Math.round(effectiveness(move.hue, speciesOf(w.data, target.species).hue) * 100);
    const spread = 90 + Math.floor(roll(w) * 11);
    const plain = Math.max(1, Math.floor((baseDamage(move.power, user.level, attack, defence) * spread * multiplier100) / 10000));
    // The opposing side's hits are scaled by the game's rule (100 percent leaves them as they are).
    const raw = side === 1 && w.data.rules !== undefined ? Math.max(1, Math.floor((plain * w.data.rules.foeDamage) / 100)) : plain;
    dealt = Math.min(raw, target.vigor);
    setCreature(w, foe, { ...target, vigor: target.vigor - dealt });
    w.events.push({
      type: 'hit', side, target: foe, move: move.id, damage: dealt, multiplier: multiplier100 / 100,
      advantage: multiplier100 > 100 ? 'strong' : multiplier100 < 100 ? 'weak' : 'even', spread,
      vigor: target.vigor - dealt, maxVigor: maxVigor(w, foe),
    });
  }

  for (const effect of move.effects) {
    const at         = effect.target === 'foe' ? foe : side;
    if (!isAlive(creatureOf(w, at))) continue;
    if (effect.kind === 'raise' || effect.kind === 'lower') {
      if (!effect.stat) throw new Error(`battle: move '${move.id}' has a '${effect.kind}' effect without a stat`);
      applyStage(w, at, effect.stat, effect.kind === 'raise' ? effect.amount : -effect.amount);
    } else if (effect.kind === 'mend') {
      const c = creatureOf(w, at);
      const max = maxVigor(w, at);
      const amount = Math.min(max - c.vigor, Math.max(1, Math.floor((max * effect.amount) / 100)));
      setCreature(w, at, { ...c, vigor: c.vigor + amount });
      w.events.push({ type: 'mend', side: at, amount, vigor: c.vigor + amount, maxVigor: max });
    } else if (dealt > 0) {
      const c = creatureOf(w, at);
      const amount = Math.min(c.vigor, Math.max(1, Math.floor((dealt * effect.amount) / 100)));
      setCreature(w, at, { ...c, vigor: c.vigor - amount });
      w.events.push({ type: 'recoil', side: at, amount, vigor: c.vigor - amount, maxVigor: maxVigor(w, at) });
    }
  }
  settle(w, side);
}

/**
 * Resolves one step. In the `choose` phase both actions are needed and one turn is played;
 * in the `replace` phase only the pending sides' switches are read and no turn passes.
 * An action that is not in `legalActions` throws a sentence.
 */
export function choose(state        , actions                                         , data            )         {
  if (state.phase === 'ended') throw new Error('battle: the battle is over');
  const w = work(state, data);

  if (state.phase === 'replace') {
    for (const side of state.pending) {
      const action = check(state, side, actions[side], data);
      if (action.kind === 'switch') bring(w, side, action.to, true);
    }
    return finish(state, w, 'choose', [], state.turn);
  }

  const chosen = [check(state, 0, actions[0], data), check(state, 1, actions[1], data)]         ;
  w.events.push({ type: 'turn', turn: state.turn });
  const prio = (a        )         => (a.kind === 'switch' || a.kind === 'run' || a.kind === 'capture' || a.kind === 'item' ? 1 : 0);
  const paces = [paceOf(w, 0), paceOf(w, 1)]         ;
  const first         = prio(chosen[0]) !== prio(chosen[1]) ? (prio(chosen[0]) > prio(chosen[1]) ? 0 : 1)
    : paces[0] !== paces[1] ? (paces[0] > paces[1] ? 0 : 1)
      : roll(w) < 0.5 ? 0 : 1;

  for (const side of [first, other(first)]            ) {
    if (w.outcome) break;
    if (!isAlive(creatureOf(w, side))) continue;
    const action = chosen[side];
    if (action.kind === 'switch') bring(w, side, action.to, false);
    else if (action.kind === 'run') attemptRun(w);
    else if (action.kind === 'capture') tryCapture(w);
    else if (action.kind === 'item') useBagItem(w, action.index);
    else useMove(w, side, action);
  }

  if (w.outcome) return finish(state, w, 'ended', [], state.turn);
  const pending = ([0, 1]            ).filter(s => !isAlive(creatureOf(w, s)));
  if (pending.length > 0) {
    w.events.push({ type: 'needs-replacement', sides: pending });
    return finish(state, w, 'replace', pending, state.turn + 1);
  }
  return finish(state, w, 'choose', [], state.turn + 1);
}

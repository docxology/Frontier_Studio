// The moment a place changes stage: a short spreading pulse from the tile that crossed. This module
// is the pure state of those pulses (a small list, each lasting about a second of presentation time)
// and the rules that decide when a crossing earns one. src/render/moments.ts draws them.
//
// Many tiles cross a stage in the same step (a beacon blooming, or just walking), so crossings are
// collected and settled together: per settling, the highest stage reached makes ONE pulse at the
// centroid of the tiles that reached it. Walking earns at most one pulse a second. Lighting a beacon
// or completing a task always gets its own pulse at once, larger, and the crossings its bloom causes
// for the next moments are absorbed into it, so the bloom shows one pulse, not a stream.
//
// Presentation only: nothing here touches the simulation, and the clock is the caller's frame time.

import { REVEAL_STAGES,                  } from './reveal.js';

/** How long a pulse lasts, in seconds of presentation time. */
export const PULSE_SECONDS = 1.2;
/** The fewest seconds between two pulses caused by walking. */
export const WALK_INTERVAL = 1;
/** After a beacon or a task pulse, crossings (its bloom) are absorbed for this long, in seconds... */
export const BLOOM_HOLD = 3;
/** ...and for as long as they keep arriving within this gap of one another, up to BLOOM_MAX seconds in all. */
export const BLOOM_GAP = 1;
export const BLOOM_MAX = 12;
/** Radius in world tiles a walking pulse reaches, and a beacon or task pulse. */
export const WALK_RADIUS = 3.5;
export const STRONG_RADIUS = 9;
/** At most this many pulses are kept at once; the oldest go first. */
export const MAX_PULSES = 6;

                                                   

                        
                      
                                            
                     
                     
                              
                                                                                           
                       
                                                     
                         
                                                  
                          
                           
                                                                                            
                       
 

                           
                     
                     
                              
 

                          
                                     
              
                  
                      
                   
                    
                                                    
                     
                 
 

export const createMoments = ()          => ({ now: 0, pulses: [], pending: [], lastWalk: -Infinity, holdUntil: -Infinity, bloomStart: -Infinity, nextId: 1 });

const stageRank = (stage             )         => REVEAL_STAGES.findIndex(s => s.name === stage);

/** True from the Mono stage on: the first colour has arrived, so the pulse may carry the region's hue. */
export const carriesColour = (stage             )          => stageRank(stage) >= stageRank('mono');

/** How bright a pulse of this stage is, 0 to 1: a gray sketch is faint, a gleam is full. */
export const stageStrength = (stage             )         => [0.25, 0.4, 0.6, 0.8, 1][stageRank(stage)] ?? 0.4;

/** 0 at the start of a pulse's life, 1 at its end; outside it, clamped. */
export const progress = (p       , now        )         => Math.min(1, Math.max(0, (now - p.start) / PULSE_SECONDS));

/** The ring's world radius at this moment: it grows quickly, then eases out. */
export const ringRadius = (p       , now        )         => p.radius * (1 - (1 - progress(p, now)) ** 2);

/** The pulses still alive. */
export const activePulses = (m         )          => m.pulses.filter(p => m.now - p.start < PULSE_SECONDS);

/** Move the presentation clock on and forget pulses that have ended. */
export function advanceMoments(m         , dt        )       {
  if (!(dt > 0)) return;
  m.now += dt;
  m.pulses = m.pulses.filter(p => m.now - p.start < PULSE_SECONDS);
}

/** A tile reached a later stage. It waits for the next `settleMoments`. */
export function noteCrossing(m         , crossing          )       {
  m.pending.push(crossing);
}

function add(m         , p                             )        {
  const pulse        = { ...p, id: m.nextId++, start: m.now };
  m.pulses.push(pulse);
  if (m.pulses.length > MAX_PULSES) m.pulses.splice(0, m.pulses.length - MAX_PULSES);
  return pulse;
}

/** A beacon was lit or a task completed: a larger pulse at once, and the crossings that follow join it. */
export function noteStrong(m         , at                                                                                     )        {
  m.holdUntil = m.now + BLOOM_HOLD;
  m.bloomStart = m.now;
  m.pending = [];
  // A beacon and the task it completes arrive in the same step: one pulse, not two on top of each other.
  const same = m.pulses.find(p => p.kind !== 'walk' && p.start === m.now);
  if (same) return same;
  const beacon = at.kind === 'beacon';
  return add(m, { x: at.x, y: at.y, stage: at.stage ?? (beacon ? 'spectrum' : 'metallic'), hue: at.hue, radius: STRONG_RADIUS, kind: at.kind, cue: beacon ? 'beacon-lit' : 'task-completed' });
}

/**
 * Turn the crossings collected since the last call into at most one walking pulse: the highest stage
 * reached, at the centroid of the tiles that reached it. Crossings are dropped (not saved) while a
 * bloom is being absorbed or a walking pulse is too recent. `hueAt` gives a world position's region hue.
 */
export function settleMoments(m         , hueAt                                  )               {
  const crossings = m.pending;
  m.pending = [];
  if (crossings.length === 0) return null;
  if (m.now < m.holdUntil) {
    // A bloom is being absorbed, and it is still raising tiles: keep absorbing while they keep coming.
    m.holdUntil = Math.max(m.holdUntil, Math.min(m.now + BLOOM_GAP, m.bloomStart + BLOOM_MAX));
    return null;
  }
  if (m.now - m.lastWalk < WALK_INTERVAL) return null;
  let best = 0;
  for (const c of crossings) best = Math.max(best, stageRank(c.stage));
  const group = crossings.filter(c => stageRank(c.stage) === best);
  let x = 0;
  let y = 0;
  for (const c of group) {
    x += c.x + 0.5;
    y += c.y + 0.5;
  }
  x /= group.length;
  y /= group.length;
  const stage = group[0] .stage;
  m.lastWalk = m.now;
  return add(m, { x, y, stage, hue: hueAt(x, y), radius: WALK_RADIUS, kind: 'walk', cue: `stage-${stage}` });
}

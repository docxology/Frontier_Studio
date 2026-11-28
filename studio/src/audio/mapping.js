// Which sound each simulation event makes, and how often a sound may repeat. Pure.

import { assertNever } from '../sim/events.js';
                                                

/** The cue an event plays, or null when the event is silent on purpose. */
export function cueForEvent(event          )                {
  switch (event.type) {
    case 'view-changed':
      return 'view-switch';
    case 'beacon-lit':
      return 'beacon-lit';
    case 'region-entered':
      return 'region-enter';
    case 'stage-reached':
      return event.stage === 'unseen' ? null : `stage-${event.stage}`;
    case 'encounter':
      // Something stirring is announced with the same cue as crossing into a new region.
      return 'region-enter';
    case 'dialogue-requested':
      // Reading or talking: each time a script speaks, the soft tick the dialogue uses.
      return 'dialogue-tick';
    case 'entity-interacted':
      // The tick comes with what the entity says (dialogue-requested), so a press that says nothing is silent.
    case 'battle-requested':
    case 'battle-started':
    case 'battle-turn':
    case 'battle-ended':
    case 'deed-requested':
    case 'task-completed':
      // No cue yet: the battle (asked for, begun, played, ended), the deed and the task have no sound of their own.
      return null;
    case 'map-entered':
      // A new place is announced with the same cue as crossing into a new region.
      return 'region-enter';
    case 'creature-changed':
      // A creature growing into its next form is a small arrival, the same bright cue as a beacon.
      return 'beacon-lit';
    case 'party-recovered':
      // Silent: the map-entered cue of the return to the rest point already sounds.
      return null;
    case 'map-left':
      // The cue is the arrival's; leaving is silent so the two do not sound together.
      return null;
    case 'tile-entered':
      // Walking is silent: a step per tile would drown everything else.
      return null;
    default:
      return assertNever(event);
  }
}

/** Seconds a cue's family must wait before it may sound again. Walking reveals many tiles at once, so stage cues are held back. */
export function cueGap(cue        )         {
  return cue.startsWith('stage-') ? 0.35 : 0.03;
}

/** The family a cue belongs to for rate limiting: all stage cues share one. */
export function cueFamily(cue        )         {
  return cue.startsWith('stage-') ? 'stage' : cue;
}

                              
                                                                                                
                                           
 

export function createRateLimiter(gap                          = cueGap)              {
  const last = new Map                ();
  return {
    allow(cue, now) {
      const family = cueFamily(cue);
      const before = last.get(family);
      if (before !== undefined && now >= before && now - before < gap(cue)) return false;
      last.set(family, now);
      return true;
    },
  };
}

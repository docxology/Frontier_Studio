// Which sound each simulation event makes, and how often a sound may repeat. Pure.

import { assertNever } from '../sim/events.ts';
import type { SimEvent } from '../sim/state.ts';

/** The cue an event plays, or null when the event is silent on purpose. */
export function cueForEvent(event: SimEvent): string | null {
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
    case 'entity-interacted':
      // Reading or talking opens with the same soft tick the dialogue uses.
      return 'dialogue-tick';
    case 'tile-entered':
      // Walking is silent: a step per tile would drown everything else.
      return null;
    default:
      return assertNever(event);
  }
}

/** Seconds a cue's family must wait before it may sound again. Walking reveals many tiles at once, so stage cues are held back. */
export function cueGap(cue: string): number {
  return cue.startsWith('stage-') ? 0.35 : 0.03;
}

/** The family a cue belongs to for rate limiting: all stage cues share one. */
export function cueFamily(cue: string): string {
  return cue.startsWith('stage-') ? 'stage' : cue;
}

export interface RateLimiter {
  /** True when `cue` may sound at `now` (seconds); the call counts as a sounding when it is. */
  allow(cue: string, now: number): boolean;
}

export function createRateLimiter(gap: (cue: string) => number = cueGap): RateLimiter {
  const last = new Map<string, number>();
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

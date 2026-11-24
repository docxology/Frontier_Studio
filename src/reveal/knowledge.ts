// Knowledge: the second source of the reveal number.
//
// Exploration belongs to a place. Knowledge belongs to a thing, such as a
// species: 0 is never met, 1 is mastered. Both feed the same reveal() ramp;
// this file only decides which number a thing is drawn with.

import { clamp } from '../core/math.ts';

/** Knowledge of one thing, from 0 (never met) to 1 (mastered). */
export type Knowledge = number;

/**
 * The reveal value for a thing standing on a tile: the lower of what is known
 * of the thing and how explored its tile is. A mastered creature in unseen
 * ground is still a gray shape, and an unmet creature in mastered ground is too.
 */
export const revealValue = (knowledge: Knowledge, tileExploration: number): number => Math.min(clamp(knowledge, 0, 1), clamp(tileExploration, 0, 1));

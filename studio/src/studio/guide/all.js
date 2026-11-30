// The whole guide: the steps of the tutorial in order, part one (steps.ts), part two (bigger.ts) and part three (ship.ts).

import { BIGGER_GAME_STEPS } from './bigger.js';
import { SHIP_STEPS } from './ship.js';
import { FIRST_ROUTE_STEPS,                } from './steps.js';

export const GUIDE_STEPS                       = [...FIRST_ROUTE_STEPS, ...BIGGER_GAME_STEPS, ...SHIP_STEPS];

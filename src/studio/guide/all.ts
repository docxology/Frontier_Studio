// The whole guide: the steps of the tutorial in order, part one (steps.ts), part two (bigger.ts) and part three (ship.ts).

import { BIGGER_GAME_STEPS } from './bigger.ts';
import { SHIP_STEPS } from './ship.ts';
import { FIRST_ROUTE_STEPS, type GuideStep } from './steps.ts';

export const GUIDE_STEPS: readonly GuideStep[] = [...FIRST_ROUTE_STEPS, ...BIGGER_GAME_STEPS, ...SHIP_STEPS];

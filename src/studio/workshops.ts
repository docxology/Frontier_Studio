// The workshops the studio is made of. Each one edits one part of a project.
// To add one: write its file (see playtest/index.ts) and add one line here. A planned
// workshop is just a line: planned(id, title, blurb, backlog key).

import { creatures } from './creatures/index.ts';
import { encounters } from './encounters/index.ts';
import { moves } from './moves/index.ts';
import { mapWorkshop } from './map/index.ts';
import { exportWorkshop } from './export/index.ts';
import { planned } from './planned.ts';
import { art } from './art/index.ts';
import { revealWorkshop } from './reveal/index.ts';
import { playtest } from './playtest/index.ts';
import { story } from './story/index.ts';
import { sound } from './sound/index.ts';
import { rules } from './rules/index.ts';
import type { Workshop } from './workshop.ts';

export type { Workshop } from './workshop.ts';

export const WORKSHOPS: readonly Workshop[] = [
  playtest,
  mapWorkshop,
  revealWorkshop,
  creatures,
  moves,
  story,
  encounters,
  art,
  sound,
  rules,
  exportWorkshop,
];

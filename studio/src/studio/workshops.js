// The workshops the studio is made of. Each one edits one part of a project.
// To add one: write its file (see playtest/index.ts) and add one line here. A planned
// workshop is just a line: planned(id, title, blurb, backlog key).

import { creatures } from './creatures/index.js';
import { encounters } from './encounters/index.js';
import { moves } from './moves/index.js';
import { mapWorkshop } from './map/index.js';
import { exportWorkshop } from './export/index.js';
import { planned } from './planned.js';
import { art } from './art/index.js';
import { revealWorkshop } from './reveal/index.js';
import { playtest } from './playtest/index.js';
import { story } from './story/index.js';
import { sound } from './sound/index.js';
import { rules } from './rules/index.js';
                                              

                                              

export const WORKSHOPS                      = [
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

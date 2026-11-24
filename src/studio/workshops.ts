// The workshops the studio is made of. Each one edits one part of a project.
// To add one: write its file (see playtest/index.ts) and add one line here. A planned
// workshop is just a line: planned(id, title, blurb, backlog key).

import { planned } from './planned.ts';
import { playtest } from './playtest/index.ts';
import type { Workshop } from './workshop.ts';

export type { Workshop } from './workshop.ts';

export const WORKSHOPS: readonly Workshop[] = [
  playtest,
  planned('map', 'Maps', 'Paint tiles, regions and collisions.', 'S-02'),
  planned('palette', 'Regions and reveal', 'Signature hues and the reveal curves.', 'S-03'),
  planned('creatures', 'Creatures', 'Species, hues, stats and move lists.', 'S-04'),
  planned('moves', 'Moves', 'Moves and the hue chart.', 'S-05'),
  planned('story', 'Dialogue and events', 'People, signs, scripts and flags.', 'S-06'),
  planned('encounters', 'Encounters', 'What lives where.', 'S-07'),
  planned('art', 'Art', 'Tiles and sprites, with a provenance record.', 'S-08'),
  planned('export', 'Export', 'Build a standalone game.', 'X-02'),
];

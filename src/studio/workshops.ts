// The workshops the studio is made of. Each one edits one part of a project.
// 'planned' entries name the backlog key (docs/BACKLOG.md) that builds them.

export interface Workshop {
  readonly id: string;
  readonly title: string;
  readonly blurb: string;
  readonly status: 'live' | 'planned';
  readonly backlog?: string;
}

export const WORKSHOPS: readonly Workshop[] = [
  { id: 'playtest', title: 'Playtest', blurb: 'Walk the world in either view.', status: 'live' },
  { id: 'map', title: 'Maps', blurb: 'Paint tiles, regions and collisions.', status: 'planned', backlog: 'S-02' },
  { id: 'palette', title: 'Regions and reveal', blurb: 'Signature hues and the reveal curves.', status: 'planned', backlog: 'S-03' },
  { id: 'creatures', title: 'Creatures', blurb: 'Species, hues, stats and move lists.', status: 'planned', backlog: 'S-04' },
  { id: 'moves', title: 'Moves', blurb: 'Moves and the hue chart.', status: 'planned', backlog: 'S-05' },
  { id: 'story', title: 'Dialogue and events', blurb: 'People, signs, scripts and flags.', status: 'planned', backlog: 'S-06' },
  { id: 'encounters', title: 'Encounters', blurb: 'What lives where.', status: 'planned', backlog: 'S-07' },
  { id: 'art', title: 'Art', blurb: 'Tiles and sprites, with a provenance record.', status: 'planned', backlog: 'S-08' },
  { id: 'export', title: 'Export', blurb: 'Build a standalone game.', status: 'planned', backlog: 'X-02' },
];

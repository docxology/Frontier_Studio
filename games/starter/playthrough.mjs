// The starter's plan for the whole-game playthrough (tools/playthrough/index.mjs): everything the game asks, in
// the order a player would do it. The helpers that walk, talk, fight and rest are the studio's and are handed
// to `goals`; this file is only the list of goals and where to rest, so it imports nothing from the studio.

import { DISCS } from './build/content.mjs';
import { CINDERSTAIR, GLASSWELL, LANTERNFORD, MEADOW, REEDWAY } from './build/layout.mjs';

/** The recordings the plan makes, by view. */
export const recordings = { topdown: 'playthrough.json', chase: 'playthrough-chase.json', firstperson: 'playthrough-firstperson.json' };

/** Where to rest on each map that has somewhere to. */
export const rest = { hut: 'hearth-note', reedway: 'wayside-bench', lanternford: 'innkeeper', cinderstair: 'kiln-bench' };

/** The goals, in order. `ctx` holds the game's `maps` and `project`, and the studio's goal builders. */
export function goals(ctx) {
  const { challenge, flagSet, go, level, talk } = ctx;
  const M = MEADOW;
  return [
    talk('hut', 'hearth-note', flagSet('hearth-tended')),
    talk('meadow', 'keeper', flagSet('met-keeper')),
    go('meadow', M.fernBeacon),
    challenge('meadow', 'tarn-angler', ctx, 6),
    go('meadow', M.tarnBeacon),
    go('meadow', M.emberBeacon),
    // The route west: the marsh, its lamp, its hedge maze and the town.
    go('reedway', REEDWAY.eastWarp.map((v, i) => (i === 0 ? v - 1 : v))),
    challenge('reedway', 'heron-keeper', ctx, 8),
    talk('reedway', 'bank-tonic'),
    go('reedway', REEDWAY.beacon),
    level(9, 'reedway'),
    go('reedway', REEDWAY.mazeBeacon, { goal: { fights: true } }),
    go('lanternford', [LANTERNFORD.eastWarp[0] - 1, LANTERNFORD.eastWarp[1]]),
    challenge('lanternford', 'hawker', ctx, 10),
    talk('lanternford', 'innkeeper'),
    talk('lanternford', 'lamplighter', flagSet('lamps-lit')),
    ...DISCS.map(({ disc }) => go('lanternford', disc, { walk: { avoid: new Set(DISCS.map(x => x.disc[1] * 4096 + x.disc[0]).filter(k => k !== disc[1] * 4096 + disc[0])) } })),
    talk('lanternford', 'garden-tonic'),
    go('lanternford', LANTERNFORD.beacon),
    // The route east: the gate, the stair and the glasswell.
    talk('cinderstair', 'gate-warden', flagSet('gate-open')),
    challenge('cinderstair', 'cinder-scout', ctx, 11),
    go('cinderstair', CINDERSTAIR.beacon),
    talk('cinderstair', 'kiln-bench'),
    challenge('cinderstair', 'kiln-warden', ctx, 13),
    go('glasswell', [GLASSWELL.westWarp[0] + 1, GLASSWELL.westWarp[1]]),
    talk('glasswell', 'great-lens', flagSet('journey-complete')),
  ];
}


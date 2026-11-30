// The plan for the scripted playthrough of Cairnpost (tools/playthrough/index.mjs). It is a list of goals in the
// order a player would meet them; the studio's player walks and talks to reach each one. There is nothing to fight and
// nothing to rest for, so the plan has no challenge and no rest point. Every coordinate below is a tile of the map
// named beside it. Run it with
//   node tools/frontier.mjs playthrough cairnpost

import { getFlag } from '../../src/sim/flags.ts';

/** The recording each view's playthrough is written to, under recordings/. */
export const recordings = { topdown: 'playthrough.json', chase: 'playthrough-chase.json', firstperson: 'playthrough-firstperson.json' };

/** No place to rest: nobody in this game has anything to heal. */
export const rest = {};

/** A goal that holds when a counter has reached `value`. */
const counterIs = (id, value) => d => getFlag(d.state, id) === value;

export function goals(ctx) {
  const { flagSet, go, talk } = ctx;
  return [
    talk('lowpost', 'haldis', flagSet('bag-given')), // the bag, the letter and the parcel
    talk('lowpost', 'wenn', flagSet('wenn-served')),
    talk('lowpost', 'odd', flagSet('odd-served')),
    go('lowpost', [5, 5]), // the heart of the ring: the keeper's page
    go('lowpost', [17, 4]), // the lamp on the east track; the ridge gate opens
    go('terraces', [10, 6]), // in front of the star plate
    talk('terraces', 'plate-star', counterIs('seq', 1)),
    talk('terraces', 'plate-bell', counterIs('seq', 2)),
    talk('terraces', 'plate-leaf', flagSet('murals-done')),
    go('terraces', [19, 4]), // the terrace lamp
    go('stair', [10, 9]), // in front of the three lamps
    talk('stair', 'lamp-c', counterIs('lamps', 1)), // one bar
    talk('stair', 'lamp-a', counterIs('lamps', 2)), // two bars
    talk('stair', 'lamp-b', counterIs('lamps', 3)), // three bars
    go('stair', [11, 2]), // the summit lamp
  ];
}

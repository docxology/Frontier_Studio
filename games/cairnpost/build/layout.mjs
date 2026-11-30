// Where things stand on Cairnpost's three maps: one place, so the painter, the story (which names beacons and
// tiles), the scripted playthrough and the checks agree. A tile is [x, y]. Every map is 22 tiles wide and 16 tall.

export const WIDTH = 22;
export const HEIGHT = 16;

/** Lowpost, the start: a post office, a ring of stones that reads from above, a lamp and the gate up the ridge. */
export const LOWPOST = {
  start: [2, 13],
  haldis: [10, 11],
  wenn: [14, 5],
  odd: [13, 12],
  postSign: [3, 12],
  ringSign: [5, 10],
  /** The ring is the tiles whose distance from the heart rounds to `radius`, but for one gap on its south side. */
  heart: [5, 5],
  radius: 3,
  gap: [5, 8],
  lamp: [17, 4],
  gate: [20, 8],
  /** The opening in the east edge, and where it comes out on the terraces. */
  warp: [21, 8],
};

/** The Terraces: a hall of three painted walls, each with a plate in front, and a gate that opens when the plates have been struck in order. */
export const TERRACES = {
  hall: { x0: 4, y0: 5, x1: 16, y1: 9 },
  /** The painted walls and the plates in front of them: [x, y of the wall], in west to east order. */
  murals: [{ id: 'bell', x: 6 }, { id: 'star', x: 10 }, { id: 'leaf', x: 14 }],
  wallY: 4,
  plateY: 5,
  hallSign: [4, 6],
  gate: [17, 8],
  lamp: [19, 4],
  warp: [0, 8],
  /** The opening in the east edge, to the Stair. */
  eastWarp: [21, 12],
  /** The order the plates are struck in. */
  order: ['star', 'bell', 'leaf'],
};

/** The Lamp Stair: three lamps in front of a low parapet, three posts behind it cut with bars, a gate to the summit. */
export const STAIR = {
  parapetY: 7,
  postY: 5,
  /** The posts stand two tiles tall (in quarters), so their bars show above the figure the chase camera draws on the player. */
  postHeight: 8,
  lampY: 8,
  /** West to east: the lamp, and the number of bars cut in the post behind it. */
  lamps: [{ id: 'lamp-a', x: 5, bars: 2 }, { id: 'lamp-b', x: 11, bars: 3 }, { id: 'lamp-c', x: 17, bars: 1 }],
  sign: [2, 10],
  gate: [20, 7],
  summit: [11, 2],
  warp: [0, 12],
};

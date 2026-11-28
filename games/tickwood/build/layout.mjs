// Where things stand on Tickwood's maps: one place, so the painter, the story (which names beacons and tiles), the
// scripted playthrough and the checks agree. A tile is [x, y].

/** The hub: three regions side by side, a spine road, a plateau, and a door to each shrine and to the Escapement. */
export const HOLLOW = {
  width: 56,
  height: 34,
  roadY: 24,
  start: [6, 24],
  /** Region borders: Mossgear to x 18, Brassfall 19 to 37, Oilmere from 38. */
  brassX: 19,
  oilX: 38,
  elder: [8, 22],
  cot: [11, 22],
  roadSign: [10, 25],
  lens: [3, 19],
  mossBeacon: [14, 6],
  ferrier: [13, 14],
  planDoor: [6, 4],
  plateau: { x0: 24, y0: 10, x1: 31, y1: 15, level: 2 },
  crown: { x0: 26, y0: 8, x1: 28, y1: 9, level: 5 },
  gantryBeacon: [27, 12],
  ladder: [27, 17],
  ladderTop: [27, 14],
  reader: [25, 13],
  stirPlate: [24, 24],
  tallyman: [33, 22],
  shoulderDoor: [28, 31],
  stove: [45, 23],
  drover: [47, 22],
  mereBeacon: [46, 12],
  eyeDoor: [50, 5],
  gatekeeper: [52, 24],
  gateAside: [52, 22],
  gateLamp: [53, 21],
  escapeDoor: [53, 24],
};

/** The Plan Court: three sealed rooms of tall bramble in a row, with cairns inside, dials in front. */
export const PLAN = {
  width: 30,
  height: 22,
  hatch: [15, 20],
  arrive: [15, 19],
  /** The only way out of the arrival tile: walling its sides makes every route cross this tile, where the rooms are opened to the eye. */
  doorway: [15, 18],
  /** The block of walls: x 8 to 20, y 6 to 9; the rooms' walls stand at x 8, 12, 16, 20. */
  block: { x0: 8, y0: 6, x1: 20, y1: 9 },
  rooms: [{ x0: 9, x1: 11 }, { x0: 13, x1: 15 }, { x0: 17, x1: 19 }],
  roomRows: [7, 8],
  /** The cairns in each room, west to east. The counts are the code. */
  cairns: [[[9, 7], [11, 8]], [[13, 7], [14, 8], [15, 7]], [[18, 8]]],
  dials: [[10, 10], [14, 10], [18, 10]],
  gong: [14, 13],
  walkY: 11,
  plaque: [6, 10],
  code: [2, 3, 1],
};

/** The Shoulder Garden: a ring of three-quarter-tile rail round three tall tablets, and a plate to stand on outside it. */
export const SHOULDER = {
  width: 34,
  height: 22,
  hatch: [16, 20],
  arrive: [16, 19],
  ring: { x0: 11, y0: 2, x1: 23, y1: 11 },
  /** The tablets, west to east, as [x, y, bars cut in the face]. The bars are the code. */
  tablets: [[14, 3, 3], [18, 3, 1], [22, 3, 2]],
  /** Where the player stands to look over the rail; the tablets lie at least two tiles to either side of the line ahead, clear of the player's own figure. */
  stone: [16, 12],
  plaque: [14, 12],
  dials: [[13, 17], [15, 17], [19, 17]],
  gong: [22, 17],
  code: [3, 1, 2],
};

/** The Eye Halls: a roofed rotunda with three halls, each ending in a stone with notches cut low on its face. */
export const EYE = {
  width: 28,
  height: 24,
  hatch: [13, 22],
  arrive: [13, 21],
  rotunda: { x0: 9, y0: 8, x1: 17, y1: 15 },
  stem: { x: 13, y0: 16, y1: 21 },
  /** West, north and east, in the order of the dials; each hall's end stone and the notches on it. */
  halls: [{ name: 'west', end: [2, 11], notches: 2 }, { name: 'north', end: [13, 1], notches: 1 }, { name: 'east', end: [24, 11], notches: 3 }],
  dials: [[11, 14], [13, 14], [15, 14]],
  gong: [14, 10],
  plaque: [10, 15],
  code: [2, 1, 3],
};

export const ESCAPEMENT = {
  width: 24,
  height: 16,
  hatch: [1, 8],
  arrive: [2, 8],
  beacon: [11, 8],
  machine: [19, 8],
  plaque: [4, 6],
  cable: [3, 10],
};

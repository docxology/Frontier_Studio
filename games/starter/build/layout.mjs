// Where things stand on the starter's maps. One place, so the map painter, the story (which names
// beacons and tiles) and the checks agree. A tile is [x, y].

/** The hand-made maps, as they were: the hut and the meadow. Their beacons are fixed by their files. */
export const MEADOW = {
  width: 60,
  height: 36,
  keeper: [9, 8],
  fernBeacon: [10, 3],
  tarnBeacon: [30, 30],
  emberBeacon: [50, 4],
  /** Road ends, already walkable: the first tile of the road on each side. */
  westWarp: [1, 18],
  eastWarp: [58, 18],
};

export const REEDWAY = {
  width: 56,
  height: 34,
  /** The road runs along this row, from the meadow gate (east) to Lanternford (west). */
  roadY: 14,
  eastWarp: [54, 14],
  westWarp: [1, 14],
  beacon: [24, 5],
  heron: [33, 13],
  bench: [46, 13],
  sign: [53, 13],
  causewaySign: [23, 12],
  mazeSign: [27, 18],
  tonic: [12, 16],
  /** The maze: its corner (a wall tile), its size in cells, the seed it is carved from, and the cell the way in leads to. */
  maze: { x: 9, y: 20, cols: 18, rows: 6, seed: 20261127, entranceCol: 8, centreCol: 9, centreRow: 3 },
};
/** The tile of a maze cell. */
export const mazeTile = (m, col, row) => [m.x + 1 + 2 * col, m.y + 1 + 2 * row];
REEDWAY.mazeBeacon = mazeTile(REEDWAY.maze, REEDWAY.maze.centreCol, REEDWAY.maze.centreRow);

export const LANTERNFORD = {
  width: 40,
  height: 28,
  roadY: 14,
  eastWarp: [38, 14],
  beacon: [19, 14],
  sign: [36, 13],
  hawker: [33, 12],
  innkeeper: [6, 12],
  lamplighter: [22, 12],
  lampRowSign: [31, 9],
  gardenTonic: [13, 24],
  /** Lamp Row: three pillars with a worn stone at the foot of each. Heights are in quarter tiles. */
  pillars: [
    { id: 'mid', x: 27, y: 4, height: 3 },
    { id: 'tall', x: 30, y: 4, height: 4 },
    { id: 'low', x: 33, y: 4, height: 2 },
  ],
  /** The order the row wakes in: lowest first. */
  pillarOrder: ['low', 'mid', 'tall'],
};

export const CINDERSTAIR = {
  width: 52,
  height: 26,
  westWarp: [1, 12],
  eastWarp: [50, 16],
  warden: [6, 12],
  sign: [3, 13],
  scout: [24, 5],
  bench: [30, 7],
  beacon: [34, 11],
  kilnWarden: [42, 15],
  /** The road, corner to corner. */
  road: [[1, 12], [16, 12], [16, 6], [34, 6], [34, 16], [50, 16]],
};

export const GLASSWELL = {
  width: 24,
  height: 18,
  westWarp: [1, 9],
  sign: [3, 8],
  beacon: [8, 9],
  lens: [12, 9],
};

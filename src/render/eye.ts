// Where a ground view looks from. First person looks from the player's own eyes; the chase view
// (src/render/chase.ts) looks from a point behind and above them. Both are drawn by the one
// column raycaster in firstperson.ts, which is given an `Eye`.

import { HEIGHTS } from '../world/heights.ts';

/** A point of view for the column raycaster. */
export interface Eye {
  /** Position on the map, in tiles. */
  readonly x: number;
  readonly y: number;
  /** Where it looks, in radians; 0 is east and a quarter turn is south. */
  readonly angle: number;
  /** Height of the eye above the ground of the tile it stands on, in tiles. A one-tile wall is 1 tall; the player's own eye is `HEIGHTS.eye`. */
  readonly height: number;
}

/** True for the player's own eye height: the drawing code then takes exactly the arithmetic first person always used. */
export const isOwnHeight = (eye: Eye): boolean => eye.height === HEIGHTS.eye;

/** The eye of someone standing at (x, y) looking along `angle`. */
export const eyeAt = (x: number, y: number, angle: number): Eye => ({ x, y, angle, height: HEIGHTS.eye });

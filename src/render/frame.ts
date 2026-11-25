import type { Rgb } from '../core/color.ts';
import type { AccessOptions } from '../reveal/access.ts';
import type { MistOptions } from '../reveal/mist.ts';
import type { GameState } from '../sim/state.ts';

/** A pixel buffer shaped like the browser's ImageData, so views can be drawn and checked without a browser. */
export interface Frame {
  readonly width: number;
  readonly height: number;
  /** Red, green, blue, alpha bytes, row-major. */
  readonly data: Uint8ClampedArray;
}

export const createFrame = (width: number, height: number): Frame => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

export function put(frame: Frame, x: number, y: number, c: Rgb): void {
  const i = (y * frame.width + x) * 4;
  frame.data[i] = c[0] * 255;
  frame.data[i + 1] = c[1] * 255;
  frame.data[i + 2] = c[2] * 255;
  frame.data[i + 3] = 255;
}

/** A view draws one simulation state into a frame. It reads the state and never changes it. */
export type ViewOptions = MistOptions & {
  /** A view that stands things up (first person) writes each screen column's wall distance here, for the entity pass. */
  readonly wallDepth?: Float32Array;
  /** First person only: the camera plane length (src/render/comfort.ts, field of view). Absent means the default. */
  readonly plane?: number;
  /** First person only: rows the horizon moves down (head bob). Absent means 0. */
  readonly horizonShift?: number;
  /** Colour-independent stage cues and thinner mist (src/reveal/access.ts); absent means the plain picture. */
  readonly access?: AccessOptions;
};

/** The options are presentation only; a view without them draws with the defaults. */
export type View = (state: GameState, frame: Frame, options?: ViewOptions) => void;

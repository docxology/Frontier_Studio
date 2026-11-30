export { decodePng, encodePng } from '../tests/support/png.ts';

/** Decoded pixels: 8-bit red, green, blue, alpha bytes, row-major. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** An animated PNG of frames of one size: each frame is shown for `delayMs`, and it plays `plays` times (0 for ever). */
export function encodeApng(frames: readonly Pixels[], options?: { readonly delayMs?: number; readonly plays?: number }): Buffer;

/** What `decodeApng` reads back: each frame is the whole picture at that point. */
export function decodeApng(png: Buffer): { readonly width: number; readonly height: number; readonly plays: number; readonly frames: readonly { readonly data: Uint8ClampedArray; readonly delayMs: number }[] };

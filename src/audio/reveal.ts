// Sound that follows the reveal: a pure mapping from the exploration under the player to
// the parameters the engine applies. The same one-direction rule as the picture holds:
// as e rises the cutoff, the voice count and the shimmer never fall. docs/REVEAL.md has the
// table; tests/audio.reveal.test.ts checks it against these constants.

import { clamp, smoothstep } from '../core/math.ts';
import { DEFAULT_TUNING, reveal, type RevealStage, type RevealTuning } from '../reveal/reveal.ts';

/** Low-pass cutoff in unknown ground: muffled, as if heard through fog. */
export const CUTOFF_FOG = 600;
/** Low-pass cutoff once the mist has cleared: out of the audible way. */
export const CUTOFF_OPEN = 18000;
/** Cues sit behind a gentler filter: their cutoff is the music's times this, capped at CUTOFF_OPEN. */
export const CUE_REACH = 3;
/** A voice count that means every voice of any tune. */
export const ALL_VOICES = 8;
/** Music voices playing in each stage. */
export const STAGE_VOICES: Readonly<Record<RevealStage, number>> = { unseen: 1, sketch: 2, mono: 3, spectrum: ALL_VOICES, metallic: ALL_VOICES };
/** Seconds the engine takes to move to a new setting, so walking across tiles does not zipper. */
export const RAMP_SECONDS = 0.5;

export interface RevealSound {
  /** Low-pass cutoff of the music, in hertz. */
  readonly cutoff: number;
  /** Low-pass cutoff of the cues, in hertz. */
  readonly cueCutoff: number;
  /** How many of the music's voices play. */
  readonly voices: number;
  /** 0 to 1: how loud the shimmer is. Zero until the Metallic stage. */
  readonly shimmer: number;
}

/** The sound of exploration value `e`. The cutoff is fully open at the Mono start. */
export function soundFor(e: number, tuning: RevealTuning = DEFAULT_TUNING): RevealSound {
  const x = clamp(e, 0, 1);
  const p = reveal(x, tuning);
  const open = smoothstep(0, tuning.stages.mono, x);
  const cutoff = open >= 1 ? CUTOFF_OPEN : Math.min(CUTOFF_OPEN, CUTOFF_FOG * (CUTOFF_OPEN / CUTOFF_FOG) ** open);
  return {
    cutoff,
    cueCutoff: Math.min(CUTOFF_OPEN, cutoff * CUE_REACH),
    voices: STAGE_VOICES[p.stage],
    shimmer: p.stage === 'metallic' ? p.metallic : 0,
  };
}

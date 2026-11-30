# src/audio

Sound and music as data, the pure functions that expand them into scheduled notes, a mapping from simulation events to cues, a sound that follows the reveal, and a Web Audio engine that plays all of it. The sound table that follows the reveal is in [docs/REVEAL.md](../../docs/REVEAL.md). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `world`, `sim`. Not headless in the gate's sense, but no file names a browser global: the audio context is passed in (a real one in the browser, an offline one for checks, a recording fake in tests).

| File | What it holds |
|------|---------------|
| `score.ts` | `Voice`, `Cue` and `Tune` as data; note names to hertz; `expandCue`, `expandTune`; the built-in `CUES` and `TUNES`; `tuneForRegion`; `tuneFromMusic`, which turns a region's own `music` into a `Tune` (and `tuneForRegionMusic`, which falls back to the built-in tune when a region has none). Pure. |
| `mapping.ts` | `cueForEvent`: which cue each simulation event plays (or none, on purpose), and a `RateLimiter` for how often a sound may repeat. |
| `reveal.ts` | `soundFor`: the exploration under the player becomes a low-pass cutoff, a voice count and a shimmer that never fall as exploration rises. |
| `engine.ts` | `createAudioEngine`: plays cues and music on a context through volume, mute and cross-fade buses. The tune of a region comes from its `tuneFor` option, the built-in `tuneForRegion` by default. |
| `hookup.ts` | `installAudio`: makes the engine on the first key or pointer input, subscribes it to the event bus, follows the volume and mute settings and the region, keeps the music scheduled, asks the page for the music of the region being entered (`regionMusic`) and offers an offline check of any cue. |
| `render.ts` | `renderTunePcm`, `encodeWav`, `decodeWav`: a tune at an exploration value as mono samples and as a WAV file's bytes with no audio context (the engine's notes, envelopes, level and noise, the reveal's voices and shimmer, a one-pole low-pass at its cutoff), so music can be checked in Node and written to a file for checking without speakers. The same input gives the same bytes. |
| `check.ts` | `renderCue`, `renderTune` and `measure`: render a cue, or the first pass of a tune (a region's music), offline and measure the samples, to check it without hearing it. |

## Region music

A region may carry its own `music` in the project (the field and every rule: [docs/PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md#music-for-a-region); the plain types and checks: `src/core/music.ts`). The page hands `installAudio` a `regionMusic(region)` that reads the music from the current map's region table, because a region number means a different region on each map. On entering a region the engine asks for its tune, `tuneForRegionMusic(region, music)`: the region's own, built from its data in the score's own notation, else the built-in tune for its place in the list, so a region without music plays what it always has. The cross-fade, the loop and the voice limit are the engine's and apply to any tune, which is why a region's music follows the reveal exactly as the built-in tunes do: the first voice always plays, later ones join with the stage, and the low-pass opens with exploration. Nothing in the simulation reads the music, so recordings do not depend on it. `tests/region-music.test.ts` holds all of this.

## Before you change it

- Everything an author or a test needs to reason about is data and pure; only `engine.ts` and `hookup.ts` touch a context, and only through the `env` they are given.
- Sound obeys the same one-direction rule as the picture: as exploration rises the cutoff, the voice count and the shimmer never fall. `tests/audio.reveal.test.ts` checks it against the constants in `reveal.ts`.
- Sound reacts to events from the bus and never reaches into the step. A new event that should be heard needs a line in `mapping.ts`.

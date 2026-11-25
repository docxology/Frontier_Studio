# src/audio

Sound and music as data, the pure functions that expand them into scheduled notes, a mapping from simulation events to cues, a sound that follows the reveal, and a Web Audio engine that plays all of it. The sound table that follows the reveal is in [docs/REVEAL.md](../../docs/REVEAL.md). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `world`, `sim`. Not headless in the gate's sense, but no file names a browser global: the audio context is passed in (a real one in the browser, an offline one for checks, a recording fake in tests).

| File | What it holds |
|------|---------------|
| `score.ts` | `Voice`, `Cue` and `Tune` as data; note names to hertz; `expandCue`, `expandTune`; the built-in `CUES` and `TUNES`; `tuneForRegion`. Pure. |
| `mapping.ts` | `cueForEvent`: which cue each simulation event plays (or none, on purpose), and a `RateLimiter` for how often a sound may repeat. |
| `reveal.ts` | `soundFor`: the exploration under the player becomes a low-pass cutoff, a voice count and a shimmer that never fall as exploration rises. |
| `engine.ts` | `createAudioEngine`: plays cues and music on a context through volume, mute and cross-fade buses. |
| `hookup.ts` | `installAudio`: makes the engine on the first key or pointer input, subscribes it to the event bus, follows the volume and mute settings and the region, keeps the music scheduled, and offers an offline check of any cue. |
| `check.ts` | `renderCue` and `measure`: render a cue offline and measure the samples, to check a cue without hearing it. |

## Before you change it

- Everything an author or a test needs to reason about is data and pure; only `engine.ts` and `hookup.ts` touch a context, and only through the `env` they are given.
- Sound obeys the same one-direction rule as the picture: as exploration rises the cutoff, the voice count and the shimmer never fall. `tests/audio.reveal.test.ts` checks it against the constants in `reveal.ts`.
- Sound reacts to events from the bus and never reaches into the step. A new event that should be heard needs a line in `mapping.ts`.

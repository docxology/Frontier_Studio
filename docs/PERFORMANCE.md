# Performance

Every pixel of all three views passes through `applyReveal`, so the cost of a frame is the cost of the CPU renderer. This page states what a frame may cost, how it is measured, what the measurement does not cover, and why the renderers are fast.

**This page covers** the frame budget, the bench tool and its fixed scenes, the measurements, and the techniques that keep the views fast. **It does not cover** the arithmetic of the reveal ([REVEAL.md](REVEAL.md)), the choice to keep a CPU reference renderer ([DECISIONS.md](DECISIONS.md)), or the gate that runs the tests ([AGENTS.md](../AGENTS.md)). The renderers are written to be fast without changing a byte of any picture (see [How it is fast](#how-it-is-fast)).

## Budget

**8 ms per frame at a shipped size** (top-down, chase and first person, at the sizes in the `VIEWS` tables of `src/player/main.ts` and `src/studio/playtest/index.ts`), which is half of a 60 Hz frame (16.7 ms) and leaves the other half for the simulation step, `putImageData` and the browser. A frame twice as wide and tall has four times the pixels, so its budget is **32 ms**.

`node tools/bench.mjs` (or `npm run bench`) exits non-zero when the median frame exceeds its budget by half: 12 ms at shipped sizes, 48 ms at double. The constants are `BUDGET_MS` (8) and `FAIL_FACTOR` (1.5) in `tools/bench.mjs`; change them and this page together. The chase view draws at the first-person size and has the first-person budget. The shipped sizes are those of the playtest and the player, and `SIZES` in the bench repeats them.

## Method

- Both scenes boot the default game (`studio.json`, the starter, `games/starter/`) at its spawn point. The full scene sets every tile's exploration to 1. The ragged scene sets half of each row's tiles to positive exploration, with shifted boundaries and partial exploration near the edges.
- Each case draws 20 frames to warm up, then times 100 draws with `performance.now()` and reports the median and the worst, in milliseconds.
- The two scenes are paired for each view and frame size, for twelve timings. An `OVER BUDGET` row exceeded the nominal frame budget. It also shows `(FAIL)` when a median exceeds the failure threshold.
- The bench is not part of `npm run check`: timing depends on the machine and would make the gate flaky.

### What the scenes cover

All three views, the whole colour path (`applyReveal` on every pixel, with the hue window fully open and the metallic sheen on), tile art and textures, the figures and entities of the starter's start map, and the ground views' walls, ground, sky, haze and ceilings where the map has them (the chase view adds the player's own figure and a measurement of its boom).

### Why the ragged edge costs more

The ragged scene exercises three paths that are idle when every tile is fully explored.

- **Mist and its noise.** Mist is 0, so the extra mist is exactly 0 and the noise is never evaluated (the ground views still add distance haze).
- **Detail blending and dither.** Every tile is at a whole level of detail.
- **Smoothing between tiles.** Every tile and its neighbours hold one value, so no pixel samples the field.

`node tools/manuscripts/measure.mjs` times a separate exploration gradient, `x / (width - 1)`, using the same method. It records the gradient and full-scene results in `tools/manuscripts/measurements.json` for the manuscripts. On the machine and Node version recorded in that file (Apple M4 Pro, Node v26.15.1, measured 2026-12-26) it gave shipped-size medians of 7.5 to 7.6 ms for top-down, 9.7 ms for first person and 10.1 ms for chase. Those medians show why the output marks nominal budget overruns below the 12 ms failure threshold: the first-person and chase gradients exceed the 8 ms budget, while the top-down gradient stays within it.

### Cutting the work at a ragged edge

A profile of the ragged scene (V8's CPU profiler over 600 frames, with inlining off so each function shows its own share; first person and top-down) put the cost where the three paths above say: at a partly known pixel the view samples the field, finds the reveal parameters for the sampled value, and, while there is mist, evaluates the drifting noise. Colour conversion (`hslToRgbInto`, `applyRevealInto`) is the same in both scenes and is where a full frame spends most of its time. Three pieces of repeated work were found and removed, none of which changes a byte of any frame:

- **Parameters for a sampled value.** `smoothReveal` memoised the parameters of each (level, texel count) pair in a `Map` keyed by a number, a hash lookup per pixel, and a ragged edge asks for a new level at nearly every pixel. The parameters are now found by index into a table of 1025 levels by four texel counts (`src/render/sample.ts`); a texel count that is not a power of two falls back to the map. The one parameter object for a pair is still built once, so every pixel of the same quantized level and texel count shares it, and the first-person and chase renderers (which share `drawFromEye`) and top-down all get it through the one function.
- **Corner values of the mist noise.** Each of the three noise layers hashed the four corners of its lattice cell for every pixel. The cells are 3, 1.1 and 0.43 tiles across, so neighbouring pixels almost always share one; each layer now keeps the corners of the cell it last read (`src/reveal/mist.ts`). The noise function and its output are the same; `tests/mist.test.ts` compares it with a reference that remembers nothing, over reads that stay in a cell and reads that jump.
- **Nothing else was worth reusing.** Detail blending samples two levels only for a tile between levels, and `withPalette` returns its argument for a region without an order or a tint, so neither showed in the profile on the starter's start map.

`tests/field.test.ts` holds `smoothReveal` to the lookup it wraps for every level and texel count. The golden frames, the reveal sampling tests and the render parity tests pass with the expectations they had.

### What it does not cover

Both scenes time only `drawTopDown`, `drawFirstPerson` and `drawChase`. The simulation step, heads-up display, menus, battles, transition overlays, `putImageData`, accessibility options (stage marks and thinned mist) and stage-change pulses are outside these timings.

## Measured

Apple M4 Pro, macOS 27.2.1, with other work running on the machine (other sessions were building and testing while these ran, so a run in which one case jumps far above its neighbours is contention, not the renderer: it is shown, not dropped). Each cell is the range of the medians of three consecutive runs of `node tools/bench.mjs`, in milliseconds, under Node v24.0.0 (the floor the gate also runs) and under Node v26.13.1. "Before" is the tree before the ragged-edge work below, "after" is this tree.

| View | Frame | Budget ms | Fails above ms | Full, before | Full, after | Ragged, before | Ragged, after |
|---|---|---|---|---|---|---|---|
| top-down | 240x160 | 8 | 12 | 3.5 to 3.6 | 3.4 to 3.5 | 6.5 to 6.8 | 5.2 to 5.3 |
| top-down | 480x320 | 32 | 48 | 18.6 to 19.3 | 18.6 to 18.8 | 24.8 to 25.8 | 21.7 to 21.9 |
| first person | 320x200 | 8 | 12 | 4.9 to 5.2 | 4.9 to 5.0 | 7.1 to 7.5 | 6.2 |
| first person | 640x400 | 32 | 48 | 19.4 to 20.1 | 18.7 to 18.8 | 27.5 to 30.4 | 23.3 to 23.4 |
| chase | 320x200 | 8 | 12 | 5.4 to 5.7 | 5.2 to 5.3 | 8.0 to 8.4 | 6.6 to 6.95 |
| chase | 640x400 | 32 | 48 | 20.2 to 24.6 | 19.7 to 20.3 | 29.3 to 39.6 | 24.9 (one run 57.8, contended) |

(These rows are the Node v24.0.0 runs. Under Node v26.13.1 the same cases were: ragged before 6.2 to 6.3, 24.5 to 25.1, 7.2 to 7.4, 27.4 to 28.0, 7.8 to 7.9 and 28.9 to 29.8 ms; after, 4.9 to 5.3, 20.6 to 22.5, 6.1 to 7.2, 22.8 to 24.4 (one run 49.4, contended), 6.7 to 8.2 and 24.6 to 27.0 ms; full-scene medians held at 3.4 to 3.7, 17.4 to 19.2, 4.8 to 5.4, 18.3 to 20.5 (the contended run gave 27.6), 5.0 to 5.8 and 19.0 to 21.6 ms.)

Every ragged and full median is inside its budget on this machine except the contended samples named above, at the shipped sizes and at twice that. Before the work the chase view's ragged medians at the shipped size were over the nominal budget under Node v24.0.0 (8.0 to 8.4 ms) and 7.8 ms under v26; they are now 6.6 to 6.95 ms. The chase view costs a fraction of a millisecond more than first person at the shipped size: the player's board, the measurement of the boom along the lines of its fan, and the entities cut to the sight set. See [Why the ragged edge costs more](#why-the-ragged-edge-costs-more) for the work engaged by partial exploration, and [Cutting the work at a ragged edge](#cutting-the-work-at-a-ragged-edge) for what was done about it.

### What the bench does not time in the chase view

The bench scene does not move, so it times the memoised sight set of the chase view (`chaseSight` in `src/render/chase.ts`, which decides which entities the view shows). Entering a new tile computes that set once, out to `CHASE.sightDepth` tiles, and only when some entity lies within that reach of the player (`chaseEntities`); a frame that follows is as cheap as the bench says. Computing the set costs a few milliseconds, once per tile entered (measured on the starter and on generated worlds before the chase view shipped, not re-measured on every change); walking enters a tile only a few times a second, which a median chase frame absorbs inside the budget, but a frame in which the player enters a tile can run over it. Reducing `sightDepth` shortens the set quadratically.

## How it is fast

The CPU views stay the reference renderer: every pixel is still `applyReveal(tileColor(...), reveal(e), hue, spec, mist)`, in the same order of arithmetic, so the golden frames and the replay are unchanged. Speed comes from where the work happens.

- **No allocation per pixel.** `rgbToHslInto` and `hslToRgbInto` (`src/core/color.ts`), `applyRevealInto` (`src/reveal/reveal.ts`), `tileColorInto` (`src/render/textures.ts`) and `sampleArtInto` (`src/render/atlas.ts`) write into scratch arrays. The public `rgbToHsl`, `hslToRgb`, `applyReveal`, `tileColor` and `sampleArt` are thin wrappers around them, so there is one copy of each formula.
- **Float remainders only where needed.** `x % 360` is slow; `wrap360` and the sextant selection in `hslToRgbInto` take an exact shortcut when the value is in range (the subtraction is exact) and fall back to the plain expression otherwise.
- **Per-tile work once per tile.** `revealCache` memoises `reveal(e, tuning)`; the views keep the kind, reveal and region hue (`steadyHue`) of the tile they last visited, along a row (top-down) or down a column (first person). `smoothReveal` rounds a sampled exploration to 1/1024 so a frame reuses a few thousand parameter objects, found by index, and `flatAround` lets a tile whose neighbours match skip sampling. The mist noise keeps the corners of the lattice cell it last read.
- **Per-row work once per frame.** First person (and chase, which draws with the same raycaster) tables, for each screen row, the sky colour (the whole sky is one colour per row unless a roof hides it), the ground distance, the haze ramp (`hazeRampAt`) and the mist body (`mistBody`).
- **`hueAt`** skips its edge handling for positions inside the map and reuses typed scratch instead of a `Map` near region borders.
- **Cached sight.** The set of tiles in sight is cached while the player stays in one tile (`cachedVisible`), so the step does not recompute it every frame.

`tests/render-fast.test.ts` keeps the original, allocating code as references and compares exactly: the colour functions and `applyReveal` on random inputs, `hueAt` and `steadyHue` on the starter map, and whole frames of top-down and first person at several sizes, angles and explorations against a per-pixel reference loop.

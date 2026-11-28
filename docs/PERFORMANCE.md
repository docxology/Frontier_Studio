# Performance

Every pixel of all three views passes through `applyReveal`, so the cost of a frame is the cost of the CPU renderer. This page states what a frame may cost, how it is measured, what the measurement does not cover, and why the renderers are fast.

**This page covers** the frame budget, the bench tool and its fixed scene, the current numbers, and the techniques that keep the views fast. **It does not cover** the arithmetic of the reveal ([REVEAL.md](REVEAL.md)), the choice to keep a CPU reference renderer ([DECISIONS.md](DECISIONS.md)), or the gate that runs the tests ([AGENTS.md](../AGENTS.md)). The renderers are written to be fast without changing a byte of any picture (see [How it is fast](#how-it-is-fast)).

## Budget

**8 ms per frame at a shipped size** (top-down, chase and first person, at the sizes in the `VIEWS` tables of `src/player/main.ts` and `src/studio/playtest/index.ts`), which is half of a 60 Hz frame (16.7 ms) and leaves the other half for the simulation step, `putImageData` and the browser. A frame twice as wide and tall has four times the pixels, so its budget is **32 ms**.

`node tools/bench.mjs` (or `npm run bench`) exits non-zero when the median frame exceeds its budget by half: 12 ms at shipped sizes, 48 ms at double. The constants are `BUDGET_MS` (8) and `FAIL_FACTOR` (1.5) in `tools/bench.mjs`; change them and this page together. The chase view draws at the first-person size and has the first-person budget. The shipped sizes are those of the playtest and the player, and `SIZES` in the bench repeats them.

## Method

- The scene is fixed: the default game (`studio.json`, the starter, `games/starter/`) booted at its spawn point, with every tile's exploration set to 1.
- Each case draws 20 frames to warm up, then times 100 draws with `performance.now()` and reports the median and the worst, in milliseconds.
- There are six cases: each of the three views at its shipped size and at twice that in each dimension.
- The bench is not part of `npm run check`: timing depends on the machine and would make the gate flaky.

### What the scene covers

All three views, the whole colour path (`applyReveal` on every pixel, with the hue window fully open and the metallic sheen on), tile art and textures, the figures and entities of the starter's start map, and the ground views' walls, ground, sky, haze and ceilings where the map has them (the chase view adds the player's own figure and a measurement of its boom).

### What it does not cover

Because every tile is at exploration 1, the scene is the cheapest field the views meet. Skipped or idle in it:

- **Mist and its noise.** Mist is 0, so the extra mist is exactly 0 and the noise is never evaluated (the ground views still add distance haze).
- **Detail blending and dither.** Every tile is at a whole level of detail.
- **Smoothing between tiles.** Every tile and its neighbours hold one value, so no pixel samples the field.
- **Stage marks and thinned mist** (the accessibility options), and **stage-change pulses**: neither is on in the bench.
- **The simulation step**, the heads-up display, menus, battles, the transition overlays and `putImageData`: only `drawTopDown`, `drawFirstPerson` and `drawChase` are timed.

A field in which exploration varies from tile to tile engages all of the first three at once. `node tools/manuscripts/measure.mjs` times the same scene with exploration set to `x / (width - 1)` across the map (a gradient), with the bench's own method, and records the result with the bench's in `tools/manuscripts/measurements.json` (the manuscripts read it; it is data, not a gate). On the machine recorded in that file (the same class of machine as below) it gave medians of about 9.4 ms for top-down, 10.1 to 10.2 ms for first person and 10.6 ms for chase, each at its shipped size. That is over the 8 ms budget and under the 12 ms line at which the bench fails, so real play in partly explored ground can exceed the budget at shipped sizes while the bench passes. The bench itself has no such case.

## Measured

Apple M4 Pro, macOS 27.2.1, Node v26.13.1, other work running on the machine. Each row is the range of the medians of three consecutive runs of `node tools/bench.mjs`. Worst frames vary from run to run (garbage collection and scheduling) and are not tabulated.

| View | Frame | Median ms | Budget ms | Fails above ms |
|---|---|---|---|---|
| top-down | 240x160 | 3.4 to 3.5 | 8 | 12 |
| top-down | 480x320 | 17.9 | 32 | 48 |
| first person | 320x200 | 5.0 | 8 | 12 |
| first person | 640x400 | 19.2 to 19.3 | 32 | 48 |
| chase | 320x200 | 5.3 | 8 | 12 |
| chase | 640x400 | 19.6 to 19.8 | 32 | 48 |

Every case meets its budget on this scene, at the shipped sizes and at twice that. The chase view costs a fraction of a millisecond more than first person at the shipped size: the player's board, the measurement of the boom along the lines of its fan, and the entities cut to the sight set. See [What it does not cover](#what-it-does-not-cover) for why that is not the whole story.

### What the bench does not time in the chase view

The bench scene does not move, so it times the memoised sight set of the chase view (`chaseSight` in `src/render/chase.ts`, which decides which entities the view shows). Entering a new tile computes that set once, out to `CHASE.sightDepth` tiles, and only when some entity lies within that reach of the player (`chaseEntities`); a frame that follows is as cheap as the bench says. Computing the set costs a few milliseconds, once per tile entered (measured on the starter and on generated worlds before the chase view shipped, not re-measured on every change); walking enters a tile only a few times a second, which a median chase frame absorbs inside the budget, but a frame in which the player enters a tile can run over it. Reducing `sightDepth` shortens the set quadratically.

## How it is fast

The CPU views stay the reference renderer: every pixel is still `applyReveal(tileColor(...), reveal(e), hue, spec, mist)`, in the same order of arithmetic, so the golden frames and the replay are unchanged. Speed comes from where the work happens.

- **No allocation per pixel.** `rgbToHslInto` and `hslToRgbInto` (`src/core/color.ts`), `applyRevealInto` (`src/reveal/reveal.ts`), `tileColorInto` (`src/render/textures.ts`) and `sampleArtInto` (`src/render/atlas.ts`) write into scratch arrays. The public `rgbToHsl`, `hslToRgb`, `applyReveal`, `tileColor` and `sampleArt` are thin wrappers around them, so there is one copy of each formula.
- **Float remainders only where needed.** `x % 360` is slow; `wrap360` and the sextant selection in `hslToRgbInto` take an exact shortcut when the value is in range (the subtraction is exact) and fall back to the plain expression otherwise.
- **Per-tile work once per tile.** `revealCache` memoises `reveal(e, tuning)`; the views keep the kind, reveal and region hue (`steadyHue`) of the tile they last visited, along a row (top-down) or down a column (first person). `smoothReveal` rounds a sampled exploration to 1/1024 so a frame reuses a few thousand parameter objects, and `flatAround` lets a tile whose neighbours match skip sampling.
- **Per-row work once per frame.** First person (and chase, which draws with the same raycaster) tables, for each screen row, the sky colour (the whole sky is one colour per row unless a roof hides it), the ground distance, the haze ramp (`hazeRampAt`) and the mist body (`mistBody`).
- **`hueAt`** skips its edge handling for positions inside the map and reuses typed scratch instead of a `Map` near region borders.
- **Cached sight.** The set of tiles in sight is cached while the player stays in one tile (`cachedVisible`), so the step does not recompute it every frame.

`tests/render-fast.test.ts` keeps the original, allocating code as references and compares exactly: the colour functions and `applyReveal` on random inputs, `hueAt` and `steadyHue` on the starter map, and whole frames of top-down and first person at several sizes, angles and explorations against a per-pixel reference loop.

# Performance

Every pixel of both views passes through `applyReveal`, so the cost of a frame is the cost of the CPU renderer. This page states what a frame may cost and how it is measured. The renderers are written to be fast without changing a byte of any picture (see "How it is fast").

## Budget

**8 ms per frame at a shipped size** (top-down 240x160, first person 320x200), which is half of a 60 Hz frame (16.7 ms) and leaves the other half for the simulation step, `putImageData` and the browser. A frame twice as wide and tall has four times the pixels, so its budget is **32 ms**.

`node tools/bench.mjs` (or `npm run bench`) exits non-zero when the median frame exceeds its budget by half (12 ms at shipped sizes, 48 ms at double). The constants are `BUDGET_MS` and `FAIL_FACTOR` in `tools/bench.mjs`; change them and this page together.

## Method

- The scene is fixed: the starter project booted at its spawn point, with every tile's exploration set to 1 so the whole reveal (texels, mist, saturation, hues, sheen) is active.
- Each case draws 20 frames to warm up, then times 100 draws with `performance.now()` and reports the median and the worst.
- Frame sizes are those in `src/app/main.ts`, and twice that in each dimension.
- The bench is not part of `npm run check`: timing depends on the machine and would make the gate flaky.

## Measured

Apple M4 Pro, macOS 27.2.1, Node v26.13.1, with other work running on the machine. Each row is the range of the medians from three runs of `node tools/bench.mjs`, taken alternately: a run of the code before Q-06 (an untouched export of the previous commit), then a run of the code after it, three times, so both saw the same load. Worst frames vary widely run to run (garbage collection and scheduling) and are not tabulated.

| View | Frame | Before ms | After ms | Budget ms |
|---|---|---|---|---|
| top-down | 240x160 | 7.7 to 8.5 | 4.1 to 4.3 | 8 |
| top-down | 480x320 | 37.9 to 39.8 | 22.2 to 23.5 | 32 |
| first person | 320x200 | 11.0 to 11.9 | 4.7 to 5.1 | 8 |
| first person | 640x400 | 42.1 to 43.5 | 18.9 to 19.0 | 32 |

Every case now meets its budget, at the shipped sizes and at twice that, with roughly a quarter of the budget to spare at double size. Before, only the shipped top-down frame fitted. The bench itself still fails only above 1.5 times the budget.

## How it is fast

The CPU views stay the reference renderer: every pixel is still `applyReveal(tileColor(...), reveal(e), hue, spec, mist)`, in the same order of arithmetic, so the golden frames and the replay are unchanged. What changed is where the work happens.

- **No allocation per pixel.** `rgbToHslInto`, `hslToRgbInto` (src/core/color.ts), `applyRevealInto` (reveal.ts), `tileColorInto` (textures.ts) and `sampleArtInto` (atlas.ts) write into scratch arrays; the public `rgbToHsl`, `hslToRgb`, `applyReveal`, `tileColor` and `sampleArt` are thin wrappers around them, so there is one copy of each formula. The largest single saving was `hslToRgb`, which built three arrays per call.
- **Float remainders only where needed.** `x % 360` and `x % 2` are slow; `wrap360` and the sextant selection in `hslToRgbInto` take the exact shortcut when the value is in range (the result is identical because the subtraction is exact) and fall back to the plain expression otherwise.
- **Per-tile work once per tile.** `revealCache` memoises `reveal(e, tuning)`; the views keep the kind, reveal and region hue (`steadyHue`) of the tile they last visited, along a row (top-down) or down a column (first person).
- **Per-row work once per frame.** First person tables the sky row (the whole sky is one colour per row unless a roof hides it), the ground distance, the haze ramp (`hazeRampAt`) and the mist body (`mistBody`) of each row.
- **`hueAt`** skips its edge handling for positions inside the map and reuses typed scratch instead of a `Map` near region borders.

`tests/render-fast.test.ts` keeps the original, allocating code as references and compares exactly: the colour functions and `applyReveal` on random inputs, `hueAt` and `steadyHue` on the starter map, and whole frames of both views at several sizes, angles and explorations against a per-pixel reference loop.

# Performance

Every pixel of both views passes through `applyReveal`, so the cost of a frame is the cost of the CPU renderer. This page states what a frame may cost and how it is measured. Making frames faster is a separate issue (Q-06).

## Budget

**8 ms per frame at a shipped size** (top-down 240x160, first person 320x200), which is half of a 60 Hz frame (16.7 ms) and leaves the other half for the simulation step, `putImageData` and the browser. A frame twice as wide and tall has four times the pixels, so its budget is **32 ms**.

`node tools/bench.mjs` (or `npm run bench`) exits non-zero when the median frame exceeds its budget by half (12 ms at shipped sizes, 48 ms at double). The constants are `BUDGET_MS` and `FAIL_FACTOR` in `tools/bench.mjs`; change them and this page together.

## Method

- The scene is fixed: the starter project booted at its spawn point, with every tile's exploration set to 1 so the whole reveal (texels, mist, saturation, hues, sheen) is active.
- Each case draws 20 frames to warm up, then times 100 draws with `performance.now()` and reports the median and the worst.
- Frame sizes are those in `src/app/main.ts`, and twice that in each dimension.
- The bench is not part of `npm run check`: timing depends on the machine and would make the gate flaky.

## Measured

Apple M4 Pro, macOS 27.2.1, Node v26.13.1, with the drifting mist in place, while other work was running on the machine. Medians of three runs differ by up to about 10%; worst frames vary widely run to run (garbage collection and scheduling).

| View | Frame | Median ms | Worst ms | Budget ms |
|---|---|---|---|---|
| top-down | 240x160 | 5.0 | 6 to 7 | 8 |
| top-down | 480x320 | 22.6 | 26 to 42 | 32 |
| first person | 320x200 | 7.2 | 12 to 14 | 8 |
| first person | 640x400 | 27.9 | 41 to 84 | 32 |

Shipped sizes sit at 62% (top-down) and 81% (first person) of budget, so the budget has little headroom on first person: a slower machine, or a change that adds work per pixel, will be caught by the bench before it is felt. Medians are the figures the bench enforces; worst frames are shown for information only.

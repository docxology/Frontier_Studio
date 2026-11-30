# src/reveal

The reveal contract: how much a place has been explored decides how it looks, and the functions that carry that decision. This guide lists the files. The curves, stages and invariants are in [docs/REVEAL.md](../../docs/REVEAL.md), which owns them. Layer map: [src/README.md](../README.md).

**Imports:** `core`. Headless.

| File | What it holds |
|------|---------------|
| `reveal.ts` | The contract: `RevealTuning` and its defaults, the stages (unseen, sketch, mono, spectrum, metallic), the sight cap, `reveal(e)`, `checkTuning`, `applyReveal` and its allocation-free form, `revealCache`, a memoised `reveal`. |
| `knowledge.ts` | `Knowledge` (0 never met to 1 mastered, per species) and `revealValue`, which says which number a thing is drawn with. |
| `order.ts` | The order in which a region's hues open (`PalettePlan`, `PaletteRegion`, `withPalette`, `snapHue`) and the tint of its mist. |
| `detail.ts` | Changes of detail without popping: a continuous level, `blend` (the default) or ordered `dither`, `blendDetail`, and `blendCoverage` for things with see-through parts (sprites, boards). |
| `mist.ts` | Drifting layered noise that modulates the mist already applied. It never adds mist where the air is clear and never changes colour. It remembers the lattice cell each layer last read, so neighbouring pixels hash its corners once. |
| `metal.ts` | Where the highlight of the metallic stage falls: `metalTop`, a band sweeping over tiles seen from above, and `metalGround`, the highlight on ground in first person, which moves as the camera turns. It only adds light. |
| `moments.ts` | The pure state of the pulse where a place changes stage: when a crossing earns one, how long it lasts. `render/moments.ts` draws it. |
| `access.ts` | Reveal without colour vision: stage marks laid over the picture, thinned mist, colour-vision simulations, and `adjacentHueClashes`, which finds touching regions whose hues are too close under some way of seeing (the studio shows each as a warning). |

## Before you change it

- Every view and every drawn thing passes colour through `reveal()` and `applyReveal()`. Do not write a second ramp; extend these files, their tests and `docs/REVEAL.md` together.
- A change to a curve fails `tests/reveal.golden.json` and the golden frames until they are re-recorded on purpose (`node tools/reveal-golden.mjs --record`, `node tools/golden.mjs --record`).
- Sight alone never lifts a tile past the sight cap, which sits just short of Spectrum. Only a deed (see [world](../world/README.md)) goes further.
- The curves move one way as exploration rises (`tests/reveal.test.ts` holds the invariants), and `checkTuning` refuses a project's tuning that would break them.

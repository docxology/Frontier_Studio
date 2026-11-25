# The reveal contract

The reveal turns how well a place is known into how it looks. It lives in `src/reveal/reveal.ts`. This page is its prose form; `tests/reveal.test.ts` and `tests/views.test.ts` hold it in code. Change all three together.

## Input

One number per tile, the exploration value `e`, from 0 (never seen) to 1 (mastered). It is stored in the exploration field (`src/world/exploration.ts`) and only ever rises.

Two things raise it:

- **Sight.** Each step, tiles near the player gain exploration, most at the player's own tile and less toward the edge of sight. Sight stops at the sight cap, which sits just short of where the Spectrum stage begins. Walls block sight: only tiles the player can see in a straight line past walls gain exploration (the walls that stop the view are seen), so the far side of a forest stays unknown until the player goes around.
- **Deeds.** A deed raises tiles past the cap, up to 1. Only the beacon is built so far; W-04 builds the rest on one mechanism.

| Deed | Where | Radius in tiles | Amount |
|---|---|---|---|
| Standing on a lit beacon | Around the beacon | 8 | Rises to 1 while the player stays |
| First capture of a species | Around where it happened | 3 | 0.25, once |
| Finishing a region's task | Every tile of the region | whole region | Set to 1 |

## Output

`reveal(e)` returns five parameters and a stage name.

| Parameter | Range | Meaning | Changes while `e` is in |
|---|---|---|---|
| `texels` | 2, 4, 8, 16 | Blocks along one tile edge; 16 is full detail | 0 to 0.4 |
| `mist` | 1 to 0 | How veiled the tile is | 0 to 0.45 |
| `saturation` | 0 to 1 | Gray to full strength | 0.3 to 0.55 |
| `hueSpan` | 0 to 360 | Degrees of the wheel open around the signature hue | 0.6 to 0.85 |
| `metallic` | 0 to 1 | Strength of the sheen | 0.85 to 1 |

The stage is a name for where `e` sits, for interfaces and for design talk. The parameters, not the stage, drive the picture.

| Stage | Starts at |
|---|---|
| unseen | 0 |
| sketch | 0.15 |
| mono | 0.4 |
| spectrum | 0.6 |
| metallic | 0.85 |

## Applying it

`applyReveal(source, params, signatureHue, spec, extraMist)` takes the full colour a thing would have when mastered and returns the colour to draw.

1. **Hue.** The source hue is pulled toward the region's signature hue until it is within half of `hueSpan`. With a span of 0 everything is the signature hue; with 360 nothing moves.
2. **Saturation.** Multiplied by `saturation`. While few hues are open, grays are given a little of the signature hue so the single colour reads on stone and paths too.
3. **Metal.** Contrast rises with `metallic`, and the view's highlight term `spec` adds light. Each view supplies its own `spec`: a moving band from above, a view-dependent glint on the ground.
4. **Mist.** The result is mixed toward the mist colour by `mist` plus the view's own `extraMist`, such as distance haze in first person.

**Mist.** The extra mist a view hands in may carry drifting noise from `src/reveal/mist.ts`: layered value noise over world position and the clock, the same in both views, scaled by the tile's own `mist` so a clear tile gets exactly nothing and a fully veiled tile, being gray, stays gray. On ground seen in perspective it is stronger with distance and near the floor. With `reducedMotion` set in the view options, the noise keeps its shape but stops drifting.

A view also uses `texels` itself: it snaps its texture coordinates with `quantize()` before sampling, so coarse stages are drawn from a coarse picture.

## Invariants

These hold for every view and are tested.

- Every parameter moves in one direction only as `e` grows.
- The order is fixed: detail and clear air first, then one colour, then all colours, then metal. No hue opens before saturation is full; no metal appears before the wheel is open.
- A tile whose exploration is below the start of the saturation ramp is exactly gray, whatever its source colour. That covers Unseen and most of Sketch; the first tint arrives late in Sketch.
- In the Mono stage, every coloured pixel carries the region's signature hue.
- Sight alone ends at one full colour: at the sight cap, saturation is 1 and `hueSpan` is 0.
- At `e` of 1 with no highlight, a colour passes through unchanged apart from the metallic contrast.
- An unexplored world drawn in either view contains no coloured pixel.

## Extending it

- New things to draw (sprites, text, particles) call the same two functions with the exploration of the tile they stand on.
- A new parameter gets a range in `RevealTuning`, a value in `DEFAULT_TUNING`, a line in `checkTuning` for every invariant it takes part in, a row in the golden table (`node tools/reveal-golden.mjs --record`) and a row in the tables above, all in one change. Views read the tuning from `state.tuning`; none reads a constant.
- Sound follows the same value through its own mapping, in [Sound](#sound) below.

## Tuning

The numbers that shape the curves are one plain value, `RevealTuning` in `src/reveal/reveal.ts`: the stage starts (`stages`), the smoothstep edges of texels, mist, saturation, hue span and metallic (`from` and `to` each), and `sightCapOffset`, the distance of the sight cap below the Spectrum start. `DEFAULT_TUNING` holds the numbers in the tables above. `reveal(e, tuning)` and `stageOf(e, tuning)` take one and default to it; `sightCap(tuning)` gives its sight cap.

A project may carry its own under `reveal` (see [PROJECT_FORMAT.md](PROJECT_FORMAT.md)); the whole object is given, not single fields. `bootProject` puts the active tuning on the game state as `state.tuning`, and the views, the sight cap in the step and the stage events read it from there. The validator checks shapes and ranges; `checkTuning(tuning)` then checks every invariant above by sampling the curves (a fine grid and the neighbourhood of every edge) and returns one sentence per broken invariant, naming it. `bootProject` refuses a project whose tuning breaks any, reporting each under the path `reveal`.

`tests/reveal.golden.json` stores `reveal(e)` at e = 0, 0.01, ... 1, `applyReveal` on a fixed set of colours, and the sight cap. `tests/reveal.test.ts` compares the code with it and shows that nudging any one constant of the default tuning is noticed. To change the default look on purpose, change `DEFAULT_TUNING`, run `node tools/reveal-golden.mjs --record`, then re-record the golden frames (`node tools/golden.mjs --record`) and commit both.

## Things: knowledge and sprites

A creature or other thing has its own number, knowledge `k`, from 0 (never met) to 1 (mastered), kept per species. It goes through the same `reveal()` and `applyReveal()` as a tile; there is no second ramp.

A thing standing on the map is drawn with `revealValue(k, e)` in `src/reveal/knowledge.ts`: the lower of its knowledge and the exploration `e` of the tile under it. A mastered creature in unseen ground is still a gray shape, and a creature never met stays gray on mastered ground. Menus and index entries have no tile and use `k` alone.

`drawSprite` in `src/render/sprite.ts` samples a sprite through `quantize()` at the stage's `texels`, so coarse stages draw it in blocks. Transparent pixels stay transparent; the veil changes colour only, never the outline.

## Sound

Sound reads the same exploration value under the player and the same tuning, through `soundFor(e, tuning)` in `src/audio/reveal.ts` (a pure function; `reveal(e, tuning)` supplies the stage and the metallic ramp). The one-direction rule holds: as `e` grows, no row below ever falls. The engine moves to each new setting over `RAMP_SECONDS` (0.5 s) so walking across tiles does not zipper, and it applies nothing audible when sound is muted or the volume is 0.

| Parameter | Range | Changes while e is in |
|-----------|-------|-----------------------|
| Music low-pass cutoff | 600 Hz (`CUTOFF_FOG`) to 18000 Hz (`CUTOFF_OPEN`), a smoothstep on a log scale | 0 to the Mono start; fully open from Mono on |
| Cue low-pass cutoff | the music cutoff times 3 (`CUE_REACH`), at most `CUTOFF_OPEN` | the same span, gentler |
| Music voices | 1 in Unseen, 2 in Sketch, 3 in Mono, all (`ALL_VOICES`, 8) from Spectrum | stage starts: Sketch, Mono, Spectrum |
| Shimmer level | 0 until the Metallic start, then the `metallic` ramp, 0 to 1 | the Metallic stage |

Voices join in a tune's own order (foundation first); the count takes effect from the next pass of the loop. The shimmer is a high, quiet arpeggio over a detuned pair of held tones (`SHIMMER` in `src/audio/score.ts`), belonging to no region. `__frontier.audioState()` returns the cutoff, cue cutoff, voices and shimmer last asked for, so the mapping can be checked without hearing it. No reverb or stereo width is applied.
## Region palettes and soft borders

A region is a name and a signature hue, plus two optional fields, in a generated world's `world.regions` and in a map file's `regions` (validation in `src/core/palette.ts`; no migration, since absent fields mean today's behaviour).

- **`order`**: how the other hues open once the signature shows. `{ "mode": "both" }` (the default) opens evenly both ways. `"clockwise"` opens hues above the signature first and runs round upward; `"counter"` the same downward. `{ "mode": "bands", "bands": [{ "from": 350, "to": 20 }, ...] }` opens named arcs of the wheel one after another in the order listed (1 to 12 arcs; an arc runs from `from` upward to `to`, wrapping past 360, and `from` may not equal `to`), each growing upward from its `from`; whatever hue no band names opens last, clockwise from the end of the last band, and a part of the wheel an earlier band already holds is skipped. The reveal's `hueSpan` is how many degrees have opened in all, so a longer band takes proportionally longer. In every mode the open set always holds the signature hue, only grows as `hueSpan` grows, and is the whole wheel at 360 degrees. A source hue outside the open set is drawn as the nearest open hue. Logic: `src/reveal/order.ts` (`buildPlan`, `openArcs`, `snapHue`, `withPalette`); views call `withPalette(reveal, region)` once per tile, which returns the same object for a region with the default order and no tint, so such a region draws as it always did. `tests/reveal-order.test.ts` shows nesting and the full wheel for every mode.
- **`mist`**: `{ "hue", "strength" }`, a tint for the region's mist, `strength` from 0 to 0.3. The mist colour a tile mixes toward moves from the shared gray toward a colour of that hue (the same lightness as the gray) by `strength` times the tile's `saturation`. So a tile below the start of the saturation ramp is exactly gray whatever its region says, and the tint arrives with the first colour. Note this is the one place a Mono-stage pixel can carry a hue other than the signature; the pull is at most 0.3 of the way and only on the veil.

The top-down view, the first-person view and the roofs use the plan; sprites, the prompt and the studio previews still draw with the symmetric window and the plain mist.

**Soft borders.** `hueAt(map, wx, wy)` in `src/world/regions.ts` gives the signature hue at a continuous position. A region's own hue shows exactly from `BLEND_TILES` (2) tiles away from any other region; closer in, it moves toward each neighbouring region's hue by a smoothstep of the distance to that region, reaching the halfway point on the border itself, so the hue is continuous across it. Blending always takes the short way round the wheel, and where several regions meet the result is a running weighted mean of them. A per-tile "near a border" flag is computed once per map, so the interior costs a lookup. Both views draw with `hueAt`; the world map and heads-up display keep per-tile hues. `region-entered` still follows the tile's region, unblended.

## Reveal without colour vision

Colour is the main signal of the reveal, so `src/reveal/access.ts` gives it a second channel that works in gray. It is off by default; with it off every view draws exactly what it drew before (the golden frames, the replay digest and the reveal table do not move).

**Stage marks.** A pattern is laid over each tile (and each wall face in first person) on an 8 by 8 grid of cells across the tile, a different one per stage, so a player who cannot tell hues apart still reads how well a place is known:

| Stage | Mark | Share of cells |
|-------|------|----------------|
| Unseen | none | 0 |
| Sketch | sparse dots | 1/8 |
| Mono | horizontal bars | 1/4 |
| Spectrum | diagonal lines | about 1/3 |
| Metallic | crosshatch | 3/8 |

Detail (`texels`) and mist still do their work; the marks add to them and take nothing away. A marked pixel moves 92 percent of the way to ink on light ground or to paper on dark ground, so it ends below 0.1 or above 0.88 in luminance whatever lay under it, and the marks are luminance, not hue: simulating protanopia, deuteranopia or tritanopia on the drawn frame leaves them readable. `readStage` reads a tile's stage back from its marks alone; the test and `node tools/access-check.mjs` use it on frames in gray and under each simulated deficiency. So that nothing else can pass for a mark, unmarked ground is held just inside those thresholds while the marks are shown: a pale tile or the metallic glint is dimmed, a near-black tile lifted, its hue kept.

**Thinner mist.** The high-contrast setting multiplies the mist by `THIN_MIST` (0.45) for every stage, in both views: the same ramps, a thinner veil. Detail and saturation are untouched.

**Options.** Both ride on the existing view options as `options.access = { cues, thinMist }` (`AccessOptions`, `src/render/frame.ts`). The settings screen has "High contrast" (thin mist) and "Stage marks" (the cues); `accessOptions(settings)` turns the settings into the options and gives `undefined` when neither is on. The studio's playtest passes it to the main view; the small side preview does not carry it.

**Region hues.** `hueSeparation(a, b)` shows two signature hues as a mid-light, strong colour each, passes both through the simulation (full-severity matrices on linear light) and gives the least CIE76 distance over normal vision, protanopia, deuteranopia and tritanopia. The validator's warnings (`warnings` in `src/studio/problems.ts`) flag every pair of regions that touch in a map file whose least distance is under `MIN_HUE_DELTA_E` (25), naming both regions and the way of seeing, and the path of the second region. The simulation and the distance are used only by the validator, tests and the check tool, never by a view. The starter's touching regions stay clear (Fernreach and Tarnwater at 31 under tritanopia).

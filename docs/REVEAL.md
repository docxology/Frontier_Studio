# The reveal contract

The reveal turns how well a place is known into how it looks and sounds. This page is the contract in prose: every number in `src/reveal/*.ts` and `src/render/sample.ts` that shapes the picture is stated here once. `tests/reveal.test.ts` and `tests/views.test.ts` hold the core in code; the section for each part names its own test.

**This page covers** the input (exploration, sight and deeds), the five output parameters and the stages, the tuning, how a colour is drawn (hue, saturation, metal, mist, detail), smoothing between tiles, region palettes and soft borders, creatures and sprites, stage-change pulses, reveal without colour vision, sound, and the invariants.

**This page does not cover**

- why the reveal is one function and why sight is capped: [DECISIONS.md](DECISIONS.md);
- the shape of the `reveal` and `regions` fields in a project file: [PROJECT_FORMAT.md](PROJECT_FORMAT.md);
- the script steps that ask for deeds, and tasks: [SCRIPTS.md](SCRIPTS.md);
- species knowledge, mastery and growth: [RULES.md](RULES.md);
- how to make art and regions that work with the reveal: [Designing for the reveal](handbook/designing-for-the-reveal.md);
- what a frame costs: [PERFORMANCE.md](PERFORMANCE.md);
- where the reveal sits among the layers: [ARCHITECTURE.md](ARCHITECTURE.md).

## Input

One number per tile, the exploration value `e`, from 0 (never seen) to 1 (mastered). It is stored in the exploration field (`src/world/exploration.ts`) and only ever rises. The simulation is the only writer; a view reads it.

Two things raise it, **sight** and **deeds**.

### Sight

Each step the player's surroundings gain exploration (`observeSight`, called from `src/sim/step.ts`):

| Setting | Value | Where |
|---|---|---|
| Sight radius | 4.5 tiles | `TUNING.sightRadius` in `src/sim/step.ts` |
| Rate | 0.55 per second at the player's position, falling in a straight line to 0 at the radius | `TUNING.sightRate` |

The distance is measured from the player to the centre of each tile. Sight lifts a tile no higher than the **sight cap**, `stages.spectrum - sightCapOffset`: 0.598046875 with the default tuning, just short of the Spectrum start, so a tile known only by sight is Mono. A tile already above the cap is left alone. Standing still, the player's own tile reaches the cap in about a second, and the tiles next to it in a second or two.

Which tiles are in sight is the **eye-wide sight set** (`eyeVisibleTiles` in `src/world/sight.ts`): a tile counts when an eye standing anywhere in the player's own tile could see any part of it. It is the symmetric shadow-casting set from the tile's centre, plus rays fanned from a grid of nine eye positions across the tile (corners, edges and middle). It is a sampled bound, and it is what first person can draw from that tile. The chase camera may look at ground outside it, which draws as its exploration says, but shows an entity only inside it ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)). Walls that stop the view are in the set (they are seen) but nothing behind them is, so the far side of a forest stays unknown until the player goes around. The set is cached while the player stays in one tile.

Heights ([PROJECT_FORMAT.md](PROJECT_FORMAT.md#heights)) change what stops the view: on a map with heights, a tile stops sight when its top is above the observer's eye, half a tile above the ground the observer stands on. A fence half a tile tall is seen over, a one-tile wall is not, and a rise of two ground steps is a cliff. A map without heights uses its wall kinds.

### Deeds

A deed is plain data (`src/world/deeds.ts`) and `applyDeed` is the only code that writes the field for one. Deeds reach past the sight cap, up to 1, and never lower a tile.

| Deed | Where | Radius in tiles | Amount | Asked for by |
|---|---|---|---|---|
| Standing on a beacon tile | Around the beacon, from the tile's centre | 8 (`TUNING.beaconRadius`) | 0.6 per second at the centre, falling in a straight line to 0 at the radius, for as long as the player stays | The step, every step the player's tile is a `beacon` kind. The first time also lights it: the `beacon-lit` event and the flag `beacon:x,y`. |
| First capture of a species | Around the player's position at the capture | 3 (`CAPTURE_RADIUS`) | 0.25 at the centre, falling in a straight line to 0 at the radius, once | `applyCapture` in `src/sim/capture.ts`, only when the species was not yet captured or mastered. |
| Finishing a region's task | Every tile of one region | the whole region | Set to 1 | A `deed` script step of kind `task`; the region is the one the step's place lies in. Completing a task fills nothing by itself: its `done` steps must contain the step ([SCRIPTS.md](SCRIPTS.md)). |

A `deed` step of kind `capture` opens the standard capture circle at its place. Any other kind opens the circle the step describes (its radius and amount, falling in a straight line), once. A requested deed is applied once, by the step's deed pass. A beacon asks for its deed before that pass, so it acts in the same step; a deed asked for later in the step (by a script or a capture) acts in the next. A held deed (a beacon) is requested again each step. Deeds are saved with the game while pending.

A stage change is announced as a `stage-reached` event for tiles in the square of 9 tiles either side of the player's tile (`ceil(max(sight radius, beacon radius)) + 1`). Tiles farther away, such as the far tiles of a region fill, are announced when the player comes within that distance.

## Output

`reveal(e)` returns five parameters and a stage name.

| Parameter | Range | Meaning | Changes while `e` is in |
|---|---|---|---|
| `texels` | 2, 4, 8, 16 | Blocks along one tile edge; 16 is full detail | 0 to 0.4 |
| `mist` | 1 to 0 | How veiled the tile is | 0 to 0.45 |
| `saturation` | 0 to 1 | Gray to full strength | 0.3 to 0.55 |
| `hueSpan` | 0 to 360 | Degrees of the wheel open around the signature hue | 0.6 to 0.85 |
| `metallic` | 0 to 1 | Strength of the sheen | 0.85 to 1 |

Each parameter follows a smoothstep between the two numbers of its row (`mist` as 1 minus it, `hueSpan` times 360). `texels` is `2 ** round(1 + 3 s)` for the smoothstep value `s`, so it steps at about `e` of 0.104, 0.2 and 0.296; between steps the picture is blended (see [Detail](#detail)).

The stage is a name for where `e` sits, for interfaces and for design talk. The parameters, not the stage, drive the picture. The stage also picks the stage marks and the number of music voices.

| Stage | Starts at |
|---|---|
| unseen | 0 |
| sketch | 0.15 |
| mono | 0.4 |
| spectrum | 0.6 |
| metallic | 0.85 |

## Tuning

The numbers that shape the curves are one plain value, `RevealTuning` in `src/reveal/reveal.ts`:

- `stages`: the starts of sketch, mono, spectrum and metallic;
- `texels`, `mist`, `saturation`, `hue`, `metallic`: a smoothstep ramp each, with `from` and `to`;
- `sightCapOffset`: the distance of the sight cap below the Spectrum start (1/512 by default);
- `detail`, optional: `'blend'` (the default) or `'dither'`, see [Detail](#detail).

`DEFAULT_TUNING` holds the numbers in the tables above. `reveal(e, tuning)` and `stageOf(e, tuning)` take one and default to it; `sightCap(tuning)` gives its sight cap.

A project may carry its own under `reveal` ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)); the whole object is given, not single fields. `bootProject` puts the active tuning on the game state as `state.tuning`, and the views, the sight cap in the step, the stage events and sound read it from there; none reads a constant. The validator checks shapes and ranges; `checkTuning(tuning)` then checks every invariant below by sampling the curves (a grid of 2001 points and the neighbourhood of every edge) and returns one sentence per broken invariant, naming it. `bootProject` refuses a project whose tuning breaks any, reporting each under the path `reveal`; `frontier validate` does the same ([CLI.md](CLI.md)). The Regions and reveal workshop has a control for every number and shows the same sentences live, with a scrubber that draws all three views at one exploration value.

## Drawing a colour

`applyReveal(source, params, signatureHue, spec, extraMist)` takes the full colour a thing would have when mastered and returns the colour to draw. `applyRevealInto` is the same arithmetic without allocation; one copy of the formula, in this order.

1. **Hue.** The source hue is pulled toward the signature hue until it is within half of `hueSpan` of it. With a span of 0 everything is the signature hue; with 360 nothing moves. A region with its own order uses its [palette plan](#region-palettes-and-soft-borders) instead of the symmetric window.
2. **Saturation.** `max(s, floor) * saturation`, where `floor` is `0.3 * (1 - hueSpan / 360)`. While few hues are open, grays are thereby given a little of the signature hue so the single colour reads on stone and paths too. At a span of 360 the floor is 0.
3. **Metal.** Lightness `l` becomes `0.5 + (l - 0.5) * (1 + 0.35 * metallic)`, plus `0.22 * metallic * spec * spec`. See [Metallic](#metallic).
4. **Mist.** The result is mixed toward the mist colour (gray 0.79, or its tint) by `clamp(0.82 * mist + extraMist, 0, 1)`. `extraMist` is the view's own veil.

A view also uses `texels` itself: it snaps its texture coordinates with `quantize(u, texels)` (`(floor(u * texels) + 0.5) / texels`) before sampling, so coarse stages are drawn from a coarse picture.

### Mist

The extra mist a view hands in may carry drifting noise (`src/reveal/mist.ts`): three layers of value noise over world position and the clock, the same in all three views, with scales of 0.35, 0.9 and 2.3 per tile, weights 0.55, 0.3 and 0.15, and each layer drifting at its own velocity. The extra mist is `mist * (noise - 0.5) * 0.7 * body`, so it swings the veil around its mean (zero on average) and is scaled by the tile's own `mist`: a clear tile gets exactly nothing and a fully veiled tile, being gray, stays gray. `body` is `1 + 0.6 * smoothstep(2, 14, distance) + 0.4 * floor`: on ground seen in perspective the swing is stronger with distance (tiles) and near the floor (`floor` is 1 at floor level, 0 up in the air); from above both are 0.

The ground views, first person and chase, add their distance haze to the extra mist: `smoothstep(3, 16, distance) * lerp(0.9, 0.3, e)`, so haze is heavier on unknown ground. The sky goes through the reveal with the exploration of the tile the player stands on, with an extra veil that grows from 0 at the top of the view to 0.35 at the horizon, and a roof with the exploration of the tile it covers.

With `reducedMotion` set in the view options, the noise keeps its shape but time is held at 0.

### Metallic

Below the Metallic stage nothing here is called. `spec`, in 0 to 1, is the highlight term; it only ever adds light. Each view supplies its own (`src/reveal/metal.ts`):

- **From above** (`metalTop`): a glint sweeps across the ground along the diagonal: the band position is `(tx + ty) * 0.12 - time / 8`, so one sweep takes `SWEEP_SECONDS` (8) and the whole tile glints together. One wavelength is about 8.3 tiles when walking along a row or a column (the band moves with the sum of the tile's two coordinates), and the band reaches 0.14 of a wavelength either side of its centre.
- **On the ground in first person and chase** (`metalGround`; the chase view takes it from its own eye): a Blinn-style term. The light is a low sun (0.25 radians above the horizon, azimuth -0.9 radians) and the eye is half a tile above the ground; the highlight peaks where the sun is mirrored toward the eye, as `smoothstep(0.96, 0.998, cos)` of the angle between the half-way direction and straight up. It depends on the view direction, so turning moves it across the floor, and it does not use the clock.
- **On walls in first person and chase**: `0.5 + 0.5 * sin((along + v) * 5 - time * 2.2)`, a moving band along the face. It follows the clock whatever `reducedMotion` says.

Top and ground highlights are scaled by what the ground takes: `0.15 + 0.85 * band`, times a gain per tile kind (`MATERIAL_GAIN`): water 1, beacon 0.9, rock 0.85, path 0.4, sand 0.3, tree 0.2, grass 0.12, tallgrass 0.1. A kind the table does not know (a project's own) takes `DEFAULT_GAIN`, 0.3. Sprites and ceilings have no highlight.

### Detail

`texels` alone changes in one frame from one picture to the next. `src/reveal/detail.ts` keeps the level continuous: `detailLevel(e) = 1 + 3 * smoothstep(texels ramp)`, from 1 (2 texels) to 4 (16). Between whole levels a tile is drawn from the two neighbouring powers of two (`a` and twice that, `b`), mixed by the fractional part `w`:

- `blend` (the default): the colours of both quantized samples are mixed by `w`.
- `dither`: each pixel takes the finer level when `w` beats a threshold from an ordered 4 by 4 pattern read over a 16 by 16 lattice across the tile, the coarser otherwise: a hard-pixel look with the same weights.

At a whole level `w` is 0 and the result is the plain quantized sample. All three views call `blendDetail`, for ground, walls and tiles alike. Sprites and boards blend too: `blendCoverage` (same file) takes the two levels and the weight of the tile under the thing, and where one level has a see-through texel and the other a solid one, the thing covers that share of the pixel, so its outline grows in or out with the weight instead of snapping. A thing drawn `sharp` is always at full detail and does not blend. Tests: `tests/detail.test.ts`, and for things `tests/knowledge.test.ts` and `tests/billboard.test.ts`.

### Smoothing between tiles

The field stores one value per tile, and the simulation sees nothing else. The views read it smoothly (`src/render/sample.ts`): `sampleField` interpolates bilinearly between the centres of the four nearest tiles, so mist, saturation and hue fade across a tile edge instead of stepping. At a tile centre it is exactly the stored value; at the map's edge the nearest tile continues outward, so the border does not fade; positions off the map read as 0.

Texels are not smoothed: they stay per tile, so blocks stay aligned to the grid. `smoothReveal` turns the sampled value into parameters rounded to 1/1024 (a frame reuses a few thousand parameter objects) through the view's own reveal lookup, so thinned mist and palettes apply to a smoothed pixel exactly as to a tile of that value. `flatAround` says when a tile and its eight neighbours hold the same value; such a tile skips sampling. First person samples the field at the point a wall is hit and at each ground pixel.

## Region palettes and soft borders

A region is a name and a signature hue, plus optional fields, in a generated world's `world.regions` and in a map file's `regions` (validated in `src/core/palette.ts`; absent fields mean the plain behaviour).

- **`order`**: how the other hues open once the signature shows.
  - `{ "mode": "both" }` (the default) opens evenly both ways.
  - `"clockwise"` opens hues above the signature first and runs round upward; `"counter"` the same downward.
  - `{ "mode": "bands", "bands": [{ "from": 350, "to": 20 }, ...] }` opens named arcs of the wheel one after another in the order listed: 1 to 12 arcs; an arc runs from `from` upward to `to`, wrapping past 360; `from` may not equal `to`. Each grows upward from its `from`; whatever hue no band names opens last, clockwise from the end of the last band; a part of the wheel an earlier band already holds is skipped.

  `hueSpan` is how many degrees have opened in all, so a longer band takes proportionally longer. In every mode the open set always holds the signature hue, only grows as `hueSpan` grows, and is the whole wheel at 360. A source hue outside the open set is drawn as the nearest open hue.
- **`mist`**: `{ "hue", "strength" }`, a tint for the region's mist, `strength` from 0 to `MAX_MIST_TINT` (0.3). The mist colour a tile mixes toward moves from the shared gray toward a colour of that hue (HSL saturation 0.55, the lightness of the gray) by `strength * saturation`. A tile below the start of the saturation ramp is exactly gray whatever its region says, and the tint arrives with the first colour. This is the one place a Mono-stage pixel can carry a hue other than the signature; the pull is at most 0.3 of the way and only on the veil.

Logic: `src/reveal/order.ts` (`buildPlan`, `openArcs`, `snapHue`, `withPalette`). Views call `withPalette(reveal, region)` once per tile; it returns the same object for a region with the default order and no tint, so such a region draws as the symmetric window with the plain mist. The three views, the roofs, the sprites and figures of top-down, the boards of first person and chase, the entity markers, the prompt and the art workshop's strip (`regionPalette` finds the region by its signature hue) all use the plan, so a person standing in a region with an order shows the colours the ground under them does. Tests: `tests/reveal-order.test.ts` (nesting, and the full wheel in every mode).

**Soft borders.** `hueAt(map, wx, wy)` in `src/world/regions.ts` gives the signature hue at a continuous position. A region's own hue shows exactly from `BLEND_TILES` (2) tiles away from any other region; closer in, it moves toward each neighbouring region's hue by a smoothstep of the distance to that region, reaching the halfway point on the border itself, so the hue is continuous across it. Blending takes the short way round the wheel, and where several regions meet the result is a running weighted mean of them, in ascending region order. A per-tile "near a border" flag is computed once per map, so the interior costs a lookup (`steadyHue`). All three views draw with `hueAt`; the world map and the heads-up display keep per-tile hues. `region-entered` follows the tile's region, unblended.

## Things: knowledge and sprites

A creature or other thing has its own number, knowledge `k`, from 0 (never met) to 1 (mastered), kept per species ([RULES.md](RULES.md)). It goes through the same `reveal()` and `applyReveal()` as a tile; there is no second ramp.

A thing standing on the map is drawn with `revealValue(k, e)` in `src/reveal/knowledge.ts`: the lower of its knowledge and the exploration `e` of the tile under it. A mastered creature in unseen ground is still a gray shape, and a creature never met stays gray on mastered ground. Menus and index entries have no tile and use `k` alone.

`drawSprite` in `src/render/sprite.ts` samples a sprite through `quantize()` at the stage's `texels`, so coarse stages draw it in blocks; between two stages it is drawn from the two neighbouring levels with the weight tiles use ([Detail](#detail)), so a thing does not pop while the ground under it does not. It takes the colour order and tinted mist of the region it stands in ([Region palettes](#region-palettes-and-soft-borders)). A board in first person and chase does the same. Transparent pixels stay transparent; the veil changes colour only, never the outline. The player's figure is drawn `sharp`: full detail and no mist, with its colour still following the reveal, so a figure on unexplored ground is gray. A player without art is a plain ink-and-paper marker from above, outside the reveal.

## Moments

When a place changes stage, a short pulse spreads from where it happened. `src/reveal/moments.ts` holds the pure state and the rules; `src/render/moments.ts` draws the pulses onto a finished frame, before the heads-up display. Nothing here touches the simulation; the clock is the frame time (advanced at most 0.25 seconds per frame). The studio's playtest runs it.

- **Sources.** `stage-reached` events are collected and settled together each frame. A `beacon-lit` or `task-completed` event earns a pulse at once.
- **Walking pulses.** Per settling, the highest stage reached makes one pulse at the centre of the tiles that reached it, radius `WALK_RADIUS` (3.5 tiles), at most one a second (`WALK_INTERVAL`). Crossings that arrive while a pulse is too recent are dropped.
- **Beacon and task pulses.** Radius `STRONG_RADIUS` (9), always shown, with a stage of Spectrum for a beacon and Metallic for a task. The crossings their bloom causes are absorbed for `BLOOM_HOLD` (3) seconds, and for as long as they keep coming within `BLOOM_GAP` (1) second of each other, up to `BLOOM_MAX` (12) seconds in all, so a bloom shows one pulse, not a stream. A beacon and a task in the same step share one pulse.
- **Life.** A pulse lasts `PULSE_SECONDS` (1.2). At most `MAX_PULSES` (6) live at once; the oldest go first. Each carries the name of the sound cue the audio layer plays for the moment.
- **Look.** The glow is white, so gray ground stays exactly gray. Its strength rises with the stage (0.25, 0.4, 0.6, 0.8, 1 from Unseen to Metallic) and is 1.25 times that for a beacon or task; no pixel moves more than 0.55 of the way. It is tinted with the region's hue only where both the pulse (Mono or later) and the tile it passes over (Mono or later) carry colour. From above it is a spreading ring (band half-width 0.9 tile) that grows quickly and eases out; in the ground views (first person and chase) it is the same ring laid on the ground in front of the camera, with a soft lift of the whole frame scaled by nearness.
- **Reduced motion.** The ring is replaced by a gentle change of brightness over the same area: the same pixels at every moment, only the amount rises and falls.

`__frontier.moments()` lists the live pulses in the playtest. Tests: `tests/moments.test.ts`.

## Reveal without colour vision

Colour is the main signal of the reveal, so `src/reveal/access.ts` gives it a second channel that works in gray. It is off by default; with it off every view draws exactly what it drew without it (the golden frames, the replay digest and the reveal table do not move).

**Stage marks.** A pattern is laid over each tile (and each wall face in the ground views) on an 8 by 8 grid of cells across the tile, a different one per stage, so a player who cannot tell hues apart still reads how well a place is known:

| Stage | Mark | Share of cells |
|-------|------|----------------|
| Unseen | none | 0 |
| Sketch | sparse dots | 8 of 64 |
| Mono | horizontal bars | 16 of 64 |
| Spectrum | diagonal lines | 21 of 64 |
| Metallic | crosshatch | 24 of 64 |

Detail (`texels`) and mist still do their work; the marks add to them and take nothing away. A marked pixel moves 92 percent of the way to ink (on ground lighter than 0.45 in luminance) or to paper (on darker ground), so it ends below `DARK_MARK` (0.1) or above `LIGHT_MARK` (0.88) in luminance whatever lay under it, and the marks are luminance, not hue: simulating protanopia, deuteranopia or tritanopia on the drawn frame leaves them readable. `readStage` reads a tile's stage back from its marks alone; `tests/access.test.ts` and `node tools/access-check.mjs [project folder]` use it on frames in gray and under each simulated deficiency. So that nothing else can pass for a mark, unmarked ground is held just inside those thresholds while the marks are shown: a pale tile or the metallic glint is dimmed, a near-black tile lifted, its hue kept.

**Thinner mist.** The high-contrast setting multiplies the mist by `THIN_MIST` (0.45) for every stage, in all three views: the same ramps, a thinner veil. Detail and saturation are untouched.

**Options.** Both ride on the view options as `options.access = { cues, thinMist }` (`AccessOptions`, `src/render/frame.ts`). The settings screen has "High contrast" (thin mist) and "Stage marks" (the cues); `accessOptions(settings)` turns the settings into the options and gives `undefined` when neither is on. The playtest passes it to the main view; the small side preview does not carry it.

**Region hues.** `hueSeparation(a, b)` shows two signature hues as a strong mid-light colour each (HSL 0.7, 0.5), passes both through the simulation (full-severity matrices on linear light) and gives the least CIE76 distance over normal vision, protanopia, deuteranopia and tritanopia. The validator's warnings (`warnings` in `src/studio/problems.ts`) flag every pair of regions that touch in a map file whose least distance is under `MIN_HUE_DELTA_E` (25), naming both regions and the way of seeing, at the path of the second region. `node tools/access-check.mjs` lists every touching pair with its distance. It also reads the stage back from the marks on sampled tiles in gray and under each simulated deficiency, and exits 1 on a clash or when fewer than 90 percent of tiles read right in any of those ways. The simulation and the distance are used only by the validator, tests and the check tool, never by a view.

## Sound

Sound reads the same exploration value under the player and the same tuning, through `soundFor(e, tuning)` in `src/audio/reveal.ts` (a pure function; `reveal(e, tuning)` supplies the stage and the metallic ramp). The one-direction rule holds: as `e` grows, no row below ever falls. A region's own music (`music` in the project, [PROJECT_FORMAT.md](PROJECT_FORMAT.md#music-for-a-region)) plays through the same filter and voice count as the built-in tunes: its first voice always plays and later voices join with the stage, so it follows the reveal with no rule of its own. The engine moves to each new setting over `RAMP_SECONDS` (0.5 s) so walking across tiles does not zipper, and applies nothing audible when sound is muted or the volume is 0.

| Parameter | Range | Changes while `e` is in |
|-----------|-------|-------------------------|
| Music low-pass cutoff | 600 Hz (`CUTOFF_FOG`) to 18000 Hz (`CUTOFF_OPEN`), a smoothstep on a log scale | 0 to the Mono start; fully open from Mono on |
| Cue low-pass cutoff | the music cutoff times 3 (`CUE_REACH`), at most `CUTOFF_OPEN` | the same span, gentler |
| Music voices | 1 in Unseen, 2 in Sketch, 3 in Mono, all (`ALL_VOICES`, 8) from Spectrum | stage starts: Sketch, Mono, Spectrum |
| Shimmer level | 0 until the Metallic stage, then the `metallic` ramp, 0 to 1 | the Metallic stage |

Voices join in a tune's own order (foundation first); the count takes effect from the next pass of the loop. The shimmer is a high, quiet arpeggio over held pairs of tones a few hertz apart (`SHIMMER` in `src/audio/score.ts`), belonging to no region. `__frontier.audioState()` returns the cutoff, cue cutoff, voices and shimmer last asked for, so the mapping can be checked without hearing it. Tests: `tests/audio.reveal.test.ts`.

## Invariants

These hold for every view and for every tuning `bootProject` accepts. `checkTuning` tests each by sampling, and the views and tests hold them on drawn frames.

- **The ends are fixed.** At 0 the reveal is 2 texels, full mist, gray, one hue, matte; at 1 it is 16 texels, no mist, full colour, the whole wheel, full sheen.
- **Stages come in order**, rising strictly inside 0 to 1, and each ramp runs from a smaller number to a larger one inside 0 to 1.
- **Every parameter moves in one direction only** as `e` grows.
- **The order is fixed:** detail comes before colour (no saturation while texels are below 8), no hue opens before saturation is full, clear air comes before more hues (none while mist remains), and no metal appears before the whole wheel is open.
- **A tile at or below the Sketch start is exactly gray**, whatever its source colour. That covers Unseen and the start of Sketch; the first tint arrives late in Sketch, where the saturation ramp starts.
- **Mono shows only the signature hue:** no second hue opens before the Spectrum start, so in the Mono stage every coloured pixel carries the region's signature hue (apart from the mist tint above).
- **Sight alone ends at one full colour:** the sight cap sits between 0 and the Spectrum start, and at the cap saturation is 1 and `hueSpan` is 0.
- **At `e` of 1 with no highlight**, a colour passes through unchanged apart from the metallic contrast.
- **An unexplored world drawn in any of the three views contains no coloured pixel.**

## Extending it

- New things to draw (sprites, text, particles) call the same two functions with the exploration of the tile they stand on.
- A new parameter gets a range in `RevealTuning`, a value in `DEFAULT_TUNING`, a line in `checkTuning` for every invariant it takes part in, a row in the golden table and a row in the tables above, all in one change.
- Sound follows the same value through its own mapping, in [Sound](#sound).

### The golden table

`tests/reveal.golden.json` stores `reveal(e)` at e = 0, 0.01, ... 1, `applyReveal` on a fixed set of colours, levels, hues and light terms, and the sight cap. `node tools/reveal-golden.mjs` compares the code with it; `tests/reveal.test.ts` does the same and shows that nudging any one constant of the default tuning is noticed. To change the default look on purpose, change `DEFAULT_TUNING`, run `node tools/reveal-golden.mjs --record`, then re-record the golden frames (`node tools/golden.mjs --record`) and commit both, with this page.

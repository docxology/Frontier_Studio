# Backlog

Every planned piece of work. This file is the source of the GitHub issues: `node tools/issues.mjs --apply` creates an issue for each entry that does not have one, and [ISSUES.md](ISSUES.md) maps keys to issue numbers.

Entries are listed so that anything an entry is blocked by comes before it. Each entry gives the milestone, labels, what blocks it, whether it can be worked on alongside other issues, and the paths it owns.

## Milestones

- **M0 Foundations**: Decisions, determinism, saving, and the test and tooling base everything else stands on.
- **M1 World**: Maps, regions, things on the map, and how exploration is earned.
- **M2 Reveal**: The exploration-to-appearance pipeline in full: mist, detail, colour, metal, sound.
- **M3 Top-down view**: The view from above: tiles, sprites, camera, text and menus.
- **M4 First-person view**: The view from the ground: controls, textures, heads-up display, comfort.
- **M5 Creatures and battles**: Species, moves, battles, capture, progression and scripted events.
- **M6 Studio**: The workshops that edit a project, and the command line that does the same.
- **M7 Format and export**: The project format, saved games, and standalone export.
- **M8 Polish and first game**: Sound, settings, touch, performance, the handbook, and a complete starter game.
- **M9 A studio others build on**: Stronger seams, a fuller player, rules and look as data, more ways to create, and a clearer way in.

## Labels

- `area:core` (c5def5): Maths, randomness, colour, shared utilities.
- `area:world` (bfe5bf): Maps, regions, entities, the exploration field.
- `area:reveal` (d4c5f9): The exploration-to-appearance contract.
- `area:sim` (fef2c0): Game state, the step, events, saving.
- `area:topdown` (c2e0c6): The view from above.
- `area:firstperson` (f9d0c4): The view from the ground.
- `area:rules` (fad8c7): Creatures, moves, battles, progression.
- `area:content` (e6e6e6): The project format, validation, export.
- `area:studio` (bfd4f2): Editors, the studio shell, the command line.
- `area:audio` (d1bcf9): Music and sound.
- `area:tooling` (ededed): The gate, CI, benchmarks, development tools.
- `area:docs` (0075ca): Documentation.
- `type:feature` (0e8a16): New behaviour.
- `type:infra` (5319e7): Foundations other work depends on.
- `type:design` (fbca04): Needs design choices as well as code.
- `type:decision` (b60205): An open question with a recommended default.
- `size:S` (c2e0c6): Up to about a day.
- `size:M` (fef2c0): A few days.
- `size:L` (f9d0c4): A week or more; split it if it grows.
- `ready` (0e8a16): Nothing blocks it.

## Issues

### D-01: Decide the licence

- milestone: M0
- labels: type:decision, area:docs, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `LICENSE`, `README.md`, `docs/DECISIONS.md`

**Why.** Whether the engine and the games made with it are licensed together or apart affects the export format and what a creator may do with a game.

**Do.**
- Settled: the whole repository is under the Apache License 2.0, and an exported game carries the engine files' licence and notice. `LICENSE`, `NOTICE` and the README state it, and `docs/DECISIONS.md` gives the reasons.

**Done when.**
- `LICENSE` exists and the README states the terms in one paragraph.

**Not in this issue.** This is the one decision an agent must not take by default.

### D-02: Decide the screen renderer: CPU only, or WebGL2 beside it

- milestone: M0
- labels: type:decision, area:reveal, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `docs/DECISIONS.md`

**Why.** Both views draw on the CPU into a byte buffer. That is testable and exact but caps resolution and effects.

**Do.**
- Recommended default: add a WebGL2 renderer for the screen with the reveal as a shader, and keep the CPU views as the tested reference.
- Measure first with F-05 if it exists; otherwise time `drawFirstPerson` at 640 by 400 in a browser and record the result here.
- Record the choice and the tolerance a GPU frame must meet against the CPU frame.

**Done when.**
- `docs/DECISIONS.md` lists the choice under Settled with the measured numbers.

### D-03: Decide how the player moves when seen from above

- milestone: M0
- labels: type:decision, area:sim, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `docs/DECISIONS.md`

**Why.** The genre moves tile by tile from above; first person needs free movement. The simulation must serve both without two sets of rules.

**Do.**
- Recommended default: positions stay continuous in the simulation. The top-down controller turns a key press into a walk to the next tile centre; first person moves freely. Both emit the same `Intent`.
- Write down what happens on a view switch mid-step (the walk finishes, or control passes at once).

**Done when.**
- The choice and the mid-step rule are in `docs/DECISIONS.md` under Settled.

### D-04: Decide what a battle is in first person

- milestone: M0
- labels: type:decision, area:rules, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `docs/DECISIONS.md`, `docs/VISION.md`

**Why.** A battle must be the same contest in both views, or the views stop being one game.

**Do.**
- Recommended default: the same turn-based battle, staged at eye level in the world where the encounter happened, with the camera framing both sides. No separate real-time combat.
- State what switching views during a battle does.

**Done when.**
- The choice is in `docs/DECISIONS.md` under Settled and `docs/VISION.md` describes a first-person battle in two or three sentences.

### D-05: Decide whether elements are hues

- milestone: M0
- labels: type:decision, area:rules, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `docs/DECISIONS.md`, `src/rules/elements.ts`

**Why.** `src/rules/elements.ts` already treats advantage as a function of hue angle. Battles are built on this, so it should be confirmed or replaced before they are.

**Do.**
- Recommended default: adopt it. Decide the peak multiplier, whether moves and creatures both carry hues (they do now), and how achromatic creatures fare.
- If rejected, replace the function and its test with a named-element chart in the project format.

**Done when.**
- The choice is under Settled, and `effectiveness` and its test match it.

### D-06: Decide how games are distributed

- milestone: M0
- labels: type:decision, area:content, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `docs/DECISIONS.md`

**Why.** Export targets shape the runtime: what storage a saved game uses, how assets are packed, and whether anything outside the browser is needed.

**Do.**
- Recommended default: static web export first (a folder any web server can host, playable offline once loaded). A desktop wrapper only if a game needs it.

**Done when.**
- The choice is under Settled with the list of supported targets.

### D-07: Decide which deeds raise exploration past the sight cap

- milestone: M0
- labels: type:decision, type:design, area:world, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `docs/DECISIONS.md`, `docs/REVEAL.md`

**Why.** Sight stops at one colour. What earns the rest is the game's reward loop and must be designed, not left to whichever system is built first.

**Do.**
- Recommended default: a beacon opens a wide area; the first capture of a species opens the tiles around it; finishing a region's task sets the whole region to 1.
- Give each deed a radius and an amount, and say whether a region can reach Metallic before its task is done.

**Done when.**
- The table of deeds is in `docs/REVEAL.md` under Input, and the decision is under Settled.

### F-01: Record and replay a play session exactly

- milestone: M0
- labels: type:infra, area:sim, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/sim/replay.ts`, `tests/replay.test.ts`

**Why.** The step is deterministic, but nothing records a session. Replays make bugs reproducible, give tests real play to run, and are how agents will show that a change did not alter behaviour.

**Do.**
- Add a replay: the project id and seed, then one intent per step, in a compact JSON form.
- Add `record(state)` and `replay(project, recording)`, and a digest of the state (player, field, flags) for comparison.
- Commit one short recording made in the starter world.

**Done when.**
- A test replays the committed recording and matches its stored digest.
- A test shows that two replays of the same recording produce equal digests at every hundredth step.
- `__frontier` gains `startRecording()` and `stopRecording()` returning the JSON.

### F-02: Give events a typed bus with subscribers

- milestone: M0
- labels: type:infra, area:sim, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/sim/events.ts`, `src/sim/state.ts`, `tests/events.test.ts`

**Why.** The simulation appends events to an array that the page clears each frame. Sound, effects, quests and the interface all need to react to events without reaching into the step.

**Do.**
- Add a small dispatcher: subscribe by event type, drain once per frame, deliver in order.
- Keep `SimEvent` a discriminated union; adding an event type must be a compile error wherever a switch over it is not updated.
- Add events for entering a tile, entering a region, and a tile crossing into a new reveal stage.

**Done when.**
- Tests cover order of delivery, unsubscribe, and that the new events fire exactly once per crossing.
- `src/app/main.ts` uses the dispatcher instead of clearing the array.

### F-03: Save and load a game

- milestone: M0
- labels: type:infra, area:sim, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/sim/save.ts`, `tests/save.test.ts`

**Why.** Exploration is the player's progress and is lost on reload.

**Do.**
- Serialise the game state to a versioned plain object: player, view, clock, lit beacons, and the exploration field packed compactly (one byte per tile is enough).
- Load it back against a project, refusing a save made for a different project id or world size with a clear message.
- Keep storage (where the bytes go) out of this module; it takes and returns values.

**Done when.**
- A test saves, loads and compares a played state; the field survives within one part in 255.
- A test shows a mismatched save is refused with a message naming the mismatch.

### F-04: Golden frames for both views

- milestone: M0
- labels: type:infra, area:tooling, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tests/golden/`, `tests/golden.test.ts`, `tools/golden.mjs`

**Why.** The view tests check properties (gray, one hue, many hues). They would not notice a wall drawn in the wrong place. Stored frames would.

**Do.**
- Add `tools/golden.mjs` to render a fixed set of scenes (both views, five exploration levels, three positions) and store each as a digest plus a small PNG for people to look at. Write the PNG encoder with `node:zlib`; add no dependency.
- Add a test comparing fresh renders with the stored digests, and a flag to re-record on purpose.

**Done when.**
- The test fails when a wall, a texture or a reveal curve changes, and names the scene.
- Re-recording is one documented command, and the PNGs are tracked.

### F-05: Benchmark the render paths

- milestone: M0
- labels: type:infra, area:tooling, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/bench.mjs`, `docs/PERFORMANCE.md`

**Why.** Every pixel passes through `applyReveal`, which converts colour spaces and allocates. There is no measurement of what a frame costs.

**Do.**
- Add `tools/bench.mjs`: time both views at their shipped sizes and at twice that, over a fixed scene, and print milliseconds per frame.
- State a budget in `docs/PERFORMANCE.md` and how the numbers were taken.

**Done when.**
- `node tools/bench.mjs` prints a table and exits non-zero when a frame exceeds the stated budget by half.

**Not in this issue.** Making anything faster; that is Q-06.

### F-06: Show failures in the page

- milestone: M0
- labels: type:infra, area:studio, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/app/diagnostics.ts`, `index.html`

**Why.** A failure during boot is shown in a banner; a failure after boot goes only to the console. An agent or creator must be able to see what broke.

**Do.**
- Catch errors and unhandled rejections for the whole page and list them in a panel with the message, the stack and the time.
- Stop the loop on an error in the step or a view and say so, instead of failing every frame.
- Expose the list as `__frontier.errors()`.

**Done when.**
- Throwing inside `step` from the console shows one entry in the panel and stops the loop.

### F-07: Pin the toolchain

- milestone: M0
- labels: type:infra, area:tooling, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `.node-version`, `package.json`, `tools/check.mjs`

**Why.** The source relies on Node's type stripping, which changed across recent versions. A wrong Node should fail with a sentence, not a syntax error.

**Do.**
- Add `.node-version`, and make every tool check the running version first and exit with a message naming the required one.
- Have the gate confirm that `package-lock.json` matches `package.json`.

**Done when.**
- Running a tool under an older Node prints the requirement and exits non-zero.

### W-01: Map format with layers

- milestone: M1
- labels: type:infra, type:design, area:world, size:L, ready
- blocked-by: none
- parallel-safe: no
- owns: `src/world/map.ts`, `src/world/tiles.ts`, `src/content/map.ts`, `games/starter/maps/`, `docs/PROJECT_FORMAT.md`

**Why.** The only world is a generated one. The map editor, authored games, warps, people and encounters all need a stored map.

**Do.**
- Define a map file: size, a tileset reference, and layers for ground, objects above ground, collision, region ids and encounter zones. Keep it plain JSON with run-length rows so files stay small and comparable.
- Move tile kinds out of code into a tileset definition in the project, keeping `solid` and `wall`.
- Load maps into `WorldMap`; keep the sample generator as a way to produce a map file.
- Add `world.maps` and a start map to the project, with a migration from the generator-only form.

**Done when.**
- The starter project ships its world as a map file and boots from it with the same picture as before (compare with F-04 if present).
- `validateProject` reports a bad map with paths into the map file.
- `docs/PROJECT_FORMAT.md` describes the map file.

**Not in this issue.** Editing maps (S-02), entities (W-07), more than one height (W-09).

### W-02: Regions with palettes and soft borders

- milestone: M1
- labels: type:feature, type:design, area:world, size:M
- blocked-by: W-01
- parallel-safe: yes
- owns: `src/world/regions.ts`, `src/content/project.ts`, `tests/regions.test.ts`

**Why.** A region is a name and a hue, and its border is a hard line where the signature hue jumps.

**Do.**
- Give a region a palette: signature hue, the order in which other hues open, and a mist tint.
- Blend the signature hue across a few tiles at a border, taking the short way round the wheel.
- Raise an event when the player crosses into a region.

**Done when.**
- A test shows the hue along a line across a border changes by small steps and never the long way round.
- Entering a region is reported once per crossing.

### W-03: Sight that walls block

- milestone: M1
- labels: type:feature, area:world, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/world/sight.ts`, `src/world/exploration.ts`, `tests/sight.test.ts`

**Why.** `observe` raises every tile within a radius, so the player explores the far side of a forest by walking past it.

**Do.**
- Compute the visible set from the player's tile with a symmetric shadow-casting pass over `wall` tiles, and raise only those tiles (the walls that stop the view are seen).
- Keep the cost bounded: cache the visible set while the player stays in one tile.

**Done when.**
- A test with a wall between the player and a tile shows the tile stays unseen.
- Visibility is symmetric: if A sees B then B sees A.
- The replay test, if present, is re-recorded on purpose and the change noted.

### W-04: Deeds that raise exploration past the cap

- milestone: M1
- labels: type:feature, area:world, size:M
- blocked-by: D-07, F-02
- parallel-safe: yes
- owns: `src/world/deeds.ts`, `src/sim/step.ts`, `tests/deeds.test.ts`

**Why.** Beacons are wired straight into the step. Deeds need one mechanism that captures, tasks and region mastery can all use.

**Do.**
- Add a deed record (kind, place, radius, amount, whether it fills a whole region) and one function that applies it over time.
- Move the beacon onto it. Drive deeds from events, so rules code never touches the field directly.
- Track per-region attunement: the share of a region at each stage.

**Done when.**
- Beacons behave as before through the new path.
- A region-filling deed brings every tile of that region, and no other, to 1.
- Attunement is available to the interface and tested.

### W-05: Smooth the exploration field

- milestone: M1
- labels: type:feature, area:world, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/world/exploration.ts`, `src/render/sample.ts`, `tests/field.test.ts`

**Why.** Each tile has one value, so the edge of the known world is a staircase of squares.

**Do.**
- Add a sampler that interpolates the field between tile centres, and use it in both views for mist, saturation and hue.
- Keep `texels` per tile, so blocks stay aligned to the grid.

**Done when.**
- A test shows the sampled value is continuous across tile edges and equals the stored value at tile centres.
- Both views use the sampler and the view tests still pass.

### W-06: Warps, doors and interiors

- milestone: M1
- labels: type:feature, area:world, size:M
- blocked-by: W-01
- parallel-safe: yes
- owns: `src/world/warps.ts`, `src/sim/step.ts`, `tests/warps.test.ts`

**Why.** A game is many maps: routes, towns, buildings, caves.

**Do.**
- Add warps to the map format: a source tile, a target map, a target tile and a facing.
- Keep one exploration field per map in the game state, and switch maps in the step with an event before and after.
- Both views must handle the change without special cases.

**Done when.**
- A test walks through a warp and back, and each map keeps its own exploration.
- The starter project has one building interior.

### W-07: Things on the map

- milestone: M1
- labels: type:infra, type:design, area:world, size:L
- blocked-by: W-01
- parallel-safe: no
- owns: `src/world/entities.ts`, `src/sim/state.ts`, `src/sim/step.ts`, `tests/entities.test.ts`

**Why.** The world holds only the player. People, signs, items, creatures in the open and doors are all things at a place with a facing and a behaviour.

**Do.**
- Define an entity: id, kind, position, facing, whether it blocks, its sprite reference and its interaction.
- Store entities in the map file, hold live ones in the game state, and include them in collision.
- Add an `interact` intent and resolve it against the entity the player faces, the same in both views.
- Give both views a stub drawing (a marker from above, a flat board on the ground) through the reveal.

**Done when.**
- A sign in the starter map blocks movement, appears in both views, and raises an event when interacted with from either.
- Entity positions are part of the save and the replay digest if those exist.

### W-08: Encounter zones and spawn tables

- milestone: M1
- labels: type:feature, area:world, size:M
- blocked-by: W-01
- parallel-safe: yes
- owns: `src/world/encounters.ts`, `src/content/project.ts`, `tests/encounters.test.ts`

**Why.** Tall grass is only a tile kind. The genre's core loop is meeting creatures while crossing certain ground.

**Do.**
- Add encounter tables to the project: species, weights, level ranges, keyed by zone id on the map's encounter layer.
- Roll for an encounter per tile entered, with the seeded generator in the state, and raise an event carrying the species and level.
- Let exploration matter: an unseen zone yields unknown (gray) creatures.

**Done when.**
- Over many seeded steps the species frequencies match the weights within a stated tolerance.
- The same seed and path give the same encounters.

### W-09: Heights

- milestone: M1
- labels: type:feature, type:design, area:world, size:L
- blocked-by: W-01
- parallel-safe: no
- owns: `src/world/map.ts`, `src/render/firstperson.ts`, `src/render/topdown.ts`

**Why.** Every wall is one unit high and the ground is flat. Ledges, cliffs, tall trees and low fences are part of how these worlds read, above all on the ground.

**Do.**
- Add a height per tile for walls and a ground level for ledges.
- First person: walls of different heights, and seeing over low ones. Top-down: ledge edges and a shadow hint.
- One-way ledges as a collision rule.

**Done when.**
- A low fence blocks walking but not sight in both the sight pass and the first-person view.
- A ledge can be jumped down and not climbed.

### W-10: Generators as plug-ins

- milestone: M1
- labels: type:feature, area:world, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/world/generate.ts`, `src/world/generators/`

**Why.** `world.generator` accepts one value. Generators are useful for drafting maps and for agents building worlds.

**Do.**
- Turn the generator into a registry keyed by name, each taking a seed and options and returning a `WorldMap`.
- Add a second generator (for example a cave system) to prove the seam.

**Done when.**
- The validator accepts any registered generator name and rejects others, listing the valid ones.
- Each generator is deterministic for a seed and always leaves the spawn on open ground connected to every beacon.

### R-01: Freeze the reveal contract and make it tunable

- milestone: M2
- labels: type:infra, area:reveal, size:M, ready
- blocked-by: none
- parallel-safe: no
- owns: `src/reveal/reveal.ts`, `tests/reveal.test.ts`, `tests/reveal.golden.json`, `docs/REVEAL.md`

**Why.** The curves are constants in code. Much is about to be built on them, and games will want to tune them.

**Do.**
- Store a golden table of `reveal(e)` at 101 points and of `applyReveal` on a fixed colour set, and test against it.
- Move the curve constants into a `RevealTuning` value with the current numbers as the default, read from the project.
- Validate a tuning: every invariant in `docs/REVEAL.md` must hold or the project is rejected with the invariant named.

**Done when.**
- Changing any curve constant fails the golden test.
- A project can override the tuning; a tuning that opens hues before saturation is full is rejected.

### R-02: Mist that moves

- milestone: M2
- labels: type:feature, area:reveal, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/reveal/mist.ts`, `src/render/topdown.ts`, `src/render/firstperson.ts`

**Why.** Mist is a flat mix toward gray. Unknown ground should look veiled and drifting.

**Do.**
- Add layered drifting noise that modulates the mist amount, from the clock and world position, the same in both views.
- On the ground, make it volumetric in feel: thicker with distance and near the floor.
- Honour reduced motion: the noise stays but stops drifting.

**Done when.**
- A tile with `mist` of 0 is untouched; a tile with `mist` of 1 stays exactly gray.
- With reduced motion set, two frames at different times are identical where nothing else moved.

### R-03: Changes of detail without popping

- milestone: M2
- labels: type:feature, area:reveal, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/reveal/detail.ts`, `src/render/topdown.ts`, `src/render/firstperson.ts`

**Why.** `texels` jumps between powers of two, so a tile snaps from coarse to fine in one frame.

**Do.**
- Blend between the two neighbouring levels of detail by the fractional part of the ramp.
- Offer an ordered-dither alternative that keeps a hard-pixel look, selectable per project.

**Done when.**
- A test shows the drawn colour of a tile is continuous in `e` across each level boundary.
- Both views use the same blend.

### R-04: The order in which colours arrive

- milestone: M2
- labels: type:feature, type:design, area:reveal, size:M
- blocked-by: W-02
- parallel-safe: yes
- owns: `src/reveal/reveal.ts`, `tests/reveal.test.ts`, `docs/REVEAL.md`

**Why.** Hues open evenly both ways from the signature. The brief is one colour, then on through the rainbow: the order should be authored.

**Do.**
- Let a region's palette set the direction and pacing of the opening (both ways, clockwise, or stepped through named bands).
- Keep the invariant that the open set always contains the signature hue and only grows.

**Done when.**
- For each mode a test shows the open set at increasing `e` is nested and ends at the full wheel.
- `docs/REVEAL.md` describes the modes.

### R-05: The metallic stage

- milestone: M2
- labels: type:feature, type:design, area:reveal, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/reveal/metal.ts`, `src/render/topdown.ts`, `src/render/firstperson.ts`

**Why.** Metal is a contrast boost and a sine band. It should read as polished, lit material and reward mastery.

**Do.**
- Give tile kinds a material response (how much they take a sheen; water and stone more than grass).
- On the ground, base the highlight on the view direction and a light direction, so it moves as the player turns.
- From above, sweep a glint across mastered ground on a slow period, in step across tiles.
- Honour reduced motion.

**Done when.**
- Metal never darkens a highlight and never appears below the Metallic stage.
- Turning in first person moves the highlight; a test compares two angles.

### R-06: Reveal for sprites, text and menus

- milestone: M2
- labels: type:feature, area:reveal, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/reveal/knowledge.ts`, `src/render/sprite.ts`, `tests/knowledge.test.ts`

**Why.** Only tiles pass through the reveal. Creatures should be gray shapes until known, and their index entries should fill with colour.

**Do.**
- Add a second source of the same number: knowledge of a species, from 0 (never met) to 1 (mastered).
- Add a sprite drawing routine that takes a sprite, a knowledge or exploration value and a signature hue, and uses `reveal` and `applyReveal` unchanged.
- Decide and document how a thing's own knowledge combines with the exploration of the tile it stands on (recommended: the lower of the two).

**Done when.**
- A test draws one sprite at five values and shows gray, then one hue, then full colour.
- No second ramp exists: the routine imports the reveal functions.

### R-08: A WebGL2 renderer that matches the reference

- milestone: M2
- labels: type:feature, area:reveal, size:L
- blocked-by: D-02, R-01, F-04
- parallel-safe: yes
- owns: `src/gl/`, `tools/boundaries.mjs`, `docs/ARCHITECTURE.md`

**Why.** The CPU views cap resolution and effects. A shader can apply the reveal per pixel at any size.

**Do.**
- Add a `gl` layer: the exploration field as a texture, the reveal as a fragment shader generated from the same tuning.
- Draw both views with it, switchable with the CPU views at run time.
- Compare against the CPU frames in a browser and report the largest difference.

**Done when.**
- For the golden scenes the largest channel difference is within the tolerance set in D-02.
- The layer table in `tools/boundaries.mjs` and `docs/ARCHITECTURE.md` includes `gl`.

### R-09: Reveal that does not depend on colour vision

- milestone: M2
- labels: type:feature, type:design, area:reveal, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/reveal/access.ts`, `docs/REVEAL.md`

**Why.** The game's main signal is colour. A player who cannot tell the hues apart must still read how well a place is known and which region it is.

**Do.**
- Add a second channel for stage (detail, mist and an optional pattern or outline) that works in gray.
- Check signature hues of neighbouring regions for separation under the common colour-vision deficiencies, and warn in validation.
- Add a high-contrast option that thins the mist.

**Done when.**
- With colour removed from a frame, a test can still tell the five stages apart by measurable features.
- The validator warns about two adjacent regions whose hues are too close.

### R-10: Mark the moment a place changes stage

- milestone: M2
- labels: type:feature, type:design, area:reveal, size:S
- blocked-by: F-02
- parallel-safe: yes
- owns: `src/reveal/moments.ts`, `src/app/main.ts`

**Why.** The first colour arriving, and the first gleam, are the game's rewards and should land.

**Do.**
- On the stage-crossing event, play a short spreading pulse from the tile in both views and name a sound cue for the audio work to pick up.
- Rate-limit, so walking does not fire a pulse per tile.

**Done when.**
- Lighting a beacon shows one pulse spreading with the bloom; walking shows at most one per second.
- Reduced motion replaces the pulse with a brief change of brightness.

### X-01: Project format with schema and migrations

- milestone: M7
- labels: type:infra, area:content, size:M, ready
- blocked-by: none
- parallel-safe: no
- owns: `src/content/project.ts`, `src/content/migrate.ts`, `docs/project.schema.json`, `tests/project.test.ts`

**Why.** The format will change with almost every milestone. Projects must keep opening, and editors and agents need a schema to write against.

**Do.**
- Describe the format once as data and derive both the validator and a JSON Schema file from it, so they cannot disagree.
- Add migrations: a chain of functions from each version to the next, run on load, with the original left untouched.
- Keep reporting every problem with its path.

**Done when.**
- The schema file is generated, tracked and checked for freshness by the gate.
- A test opens a stored version-1 project after a version-2 change and gets a valid version-2 project.

### X-02: Export a standalone game

- milestone: M7
- labels: type:feature, area:content, size:M
- blocked-by: X-01
- parallel-safe: yes
- owns: `tools/export.mjs`, `src/runtime/`, `player.html`

**Why.** The studio's product is a game someone else can play without the studio.

**Do.**
- Add a player page that boots one project with `src/runtime` and no studio code.
- Add `tools/export.mjs`: write the player, the engine modules it needs and the project into a folder.
- Have the gate confirm the export contains nothing from `src/studio`.

**Done when.**
- The exported folder of the starter project runs from any static server and from a second machine.
- The export is a pure function of the commit and the project: two runs give identical files.

### X-03: Saved games in the browser

- milestone: M7
- labels: type:feature, area:content, size:M
- blocked-by: F-03, X-01
- parallel-safe: yes
- owns: `src/runtime/storage.ts`, `tests/storage.test.ts`

**Why.** F-03 produces a save value; a player needs slots that survive a reload and a project update.

**Do.**
- Store saves by project id with a few slots, an autosave, and export and import as a file.
- Version saves and migrate them when the project format moves; refuse what cannot be migrated and keep the original.
- Handle storage being unavailable or full with a visible message.

**Done when.**
- Reloading the page resumes the autosave.
- A test migrates an old save; a corrupted save is reported and left in place.

### X-04: Templates and new projects

- milestone: M7
- labels: type:feature, area:content, size:S
- blocked-by: X-01
- parallel-safe: yes
- owns: `games/`, `tools/new-game.mjs`

**Why.** A creator starts from something. The starter is the only project and doubles as the test fixture.

**Do.**
- Separate the test fixture from templates. Add a blank template and keep the starter as the worked example.
- Add a tool that copies a template under a new id and name.

**Done when.**
- A new project made from each template validates and boots.

### T-01: Tilesets and sprites

- milestone: M3
- labels: type:infra, type:design, area:topdown, size:L, ready
- blocked-by: none
- parallel-safe: no
- owns: `src/render/atlas.ts`, `src/render/textures.ts`, `assets/`, `assets/PROVENANCE.json`

**Why.** All art is procedural stand-in. Games need drawn tiles and sprites, and both views must draw from the same ones.

**Do.**
- Define an atlas: an image plus a description of its cells (sixteen pixels square for tiles) and their names.
- Load atlases headlessly (decode PNG with `node:zlib` in tests, the browser's decoder on the page) into a sampler that both views call in place of `tileColor`.
- Add edge-aware tile selection (auto-tiling) for ground kinds.
- Draw a first original tileset for the starter kinds and record it in `assets/PROVENANCE.json`.

**Done when.**
- Both views draw the starter world from the atlas, through the reveal, and the view tests pass.
- The procedural textures remain as the fallback when a project has no atlas.

### X-05: Carry provenance into exports

- milestone: M7
- labels: type:feature, area:content, size:S
- blocked-by: X-02, T-01
- parallel-safe: yes
- owns: `tools/export.mjs`, `docs/ORIGINALITY.md`

**Why.** A game's art needs the same record the repository keeps, and a creator needs a credits list.

**Do.**
- Give projects their own provenance file, validated like the repository's.
- Refuse to export a project with an unrecorded asset, naming it.
- Write a credits file into the export from the records.

**Done when.**
- Export fails on an unrecorded asset and succeeds with a generated credits file otherwise.

### X-06: Desktop packaging

- milestone: M7
- labels: type:feature, area:content, size:M
- blocked-by: D-06, X-02
- parallel-safe: yes
- owns: `tools/package/`, `docs/EXPORT.md`

**Why.** Some games will want to ship as an application.

**Do.**
- Follow D-06. If a wrapper is in scope, wrap the static export without changing it, and document the steps.
- If it is out of scope, close this issue with the reason recorded in `docs/DECISIONS.md`.

**Done when.**
- Either a documented, repeatable desktop build of the starter exists, or the decision not to build one is recorded.

### T-02: Walking tile to tile

- milestone: M3
- labels: type:feature, area:topdown, size:M
- blocked-by: D-03
- parallel-safe: yes
- owns: `src/input/topdown.ts`, `src/sim/step.ts`, `tests/walk.test.ts`

**Why.** From above the genre walks one tile at a time, turning before stepping. The skeleton slides freely.

**Do.**
- Implement the controller D-03 settles on. A tap turns; a hold walks; the player always comes to rest on a tile centre.
- Add a run speed and a walk cycle phase in the state for the sprite to use.

**Done when.**
- After any sequence of top-down input the player rests on a tile centre.
- Switching to first person mid-step follows the rule in D-03, and a test covers it.

### T-03: The top-down camera

- milestone: M3
- labels: type:feature, area:topdown, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/camera.ts`, `src/render/topdown.ts`, `src/app/main.ts`

**Why.** The camera is pinned to the player and the canvas is scaled by CSS to any size, which blurs or distorts pixels.

**Do.**
- Scale by whole numbers only, letterboxing the rest.
- Stop the camera at map edges, and follow smoothly without sub-pixel shimmer.

**Done when.**
- At any window size each game pixel covers a whole number of screen pixels.
- At a map edge no out-of-map area is shown unless the map is smaller than the view.

### T-04: Sprites for things on the map

- milestone: M3
- labels: type:feature, area:topdown, size:M
- blocked-by: W-07, T-01
- parallel-safe: yes
- owns: `src/render/topdown.ts`, `src/render/sprite.ts`

**Why.** Entities are drawn as markers. They need sprites with four facings and a walk cycle, sorted so that things lower on screen overlap things higher.

**Do.**
- Draw entity sprites from the atlas with facing and animation frame from the state.
- Sort by position, and let tall tiles (tree tops) overlap things behind them.
- Draw the player the same way, replacing the dot.

**Done when.**
- A person walking behind a tree is hidden by its top and in front of it covers its trunk.
- Sprites pass through the reveal with the exploration of their tile.

### T-05: Text and the dialogue box

- milestone: M3
- labels: type:feature, type:design, area:topdown, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/text.ts`, `src/ui/dialogue.ts`, `assets/fonts/`, `tools/boundaries.mjs`

**Why.** The game cannot say anything. Signs, people and battles all need text drawn into the frame, the same in both views.

**Do.**
- Add an original bitmap font (recorded in the provenance file) and a text routine that draws into a frame with wrapping.
- Add a dialogue box: pages, a typing reveal, a prompt to continue, driven by intents.
- Add a headless `ui` layer for in-game interface that both views overlay.

**Done when.**
- A test draws a wrapped paragraph and checks its bounds.
- Interacting with a sign (once W-07 exists) or a console hook opens a box in either view.

### T-06: The in-game menu framework

- milestone: M3
- labels: type:feature, area:topdown, size:M
- blocked-by: T-05
- parallel-safe: yes
- owns: `src/ui/menu.ts`, `src/ui/screens/`, `tests/menu.test.ts`

**Why.** Party, bag, index, save and settings are all lists and panels with a cursor. They need one framework, usable in both views.

**Do.**
- Add a screen stack with focus, cursor movement, confirm and cancel, driven by intents.
- Pause the world step while a blocking screen is open.
- Build the pause menu with placeholders for each destination.

**Done when.**
- A test drives the stack with intents: open, move, confirm, cancel, close.
- The pause menu opens in both views and the world does not advance behind it.

### T-07: The world map

- milestone: M3
- labels: type:feature, area:topdown, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/worldmap.ts`, `src/app/main.ts`

**Why.** The exploration field is itself a map of where the player has been. Showing all of it is the simplest reward and a useful studio tool.

**Do.**
- Draw the whole map at one or two pixels per tile through the reveal, with the player and lit beacons marked.
- Show it in the studio inspector and reserve it as a screen for the pause menu.

**Done when.**
- An unexplored map draws entirely gray; explored areas show their stage.
- It updates as the player walks.

### P-01: First-person controls

- milestone: M4
- labels: type:feature, area:firstperson, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/input/pointer.ts`, `src/input/gamepad.ts`, `src/input/keyboard.ts`

**Why.** First person turns with keys only. The view is meant to handle like a modern first-person game: mouse look, strafing, sprint, a pad.

**Do.**
- Add pointer lock and mouse look with adjustable sensitivity; release on Escape and on switching to top-down.
- Add gamepad input with dead zones for both views.
- Add sprint. Merge all devices into one intent.

**Done when.**
- Mouse movement turns the player only while the pointer is locked.
- A pad drives both views. No input device reaches the simulation except as an intent.

### P-02: Tile art and things in first person

- milestone: M4
- labels: type:feature, area:firstperson, size:L
- blocked-by: T-01, W-07
- parallel-safe: yes
- owns: `src/render/firstperson.ts`, `src/render/billboard.ts`

**Why.** On the ground the world should be made of the same art as from above, and the things in it must be there.

**Do.**
- Texture walls, ground and a ceiling (for interiors) from the atlas, with a wall art slot per tile kind.
- Draw entities as boards facing the camera, sorted against walls with a depth buffer per column, through the reveal.
- Add a sky per region that follows the reveal.

**Done when.**
- An entity half behind a wall is clipped at the wall's edge.
- Every entity visible from above within sight is drawn on the ground when it is in front of the camera and unobstructed.

### P-03: Looking up and down, doors and tall walls

- milestone: M4
- labels: type:feature, area:firstperson, size:M
- blocked-by: W-09
- parallel-safe: yes
- owns: `src/render/firstperson.ts`, `src/sim/state.ts`

**Why.** The camera cannot pitch and every wall is one height.

**Do.**
- Add pitch by shifting the horizon, within limits.
- Draw walls at their height from W-09, and doors that open.

**Done when.**
- Looking up at a tall tree shows more of it; a low fence can be seen over.
- Pitch is view state: it is not part of the simulation digest.

### P-04: The held tool and the heads-up display

- milestone: M4
- labels: type:feature, type:design, area:firstperson, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/hud.ts`, `src/render/firstperson.ts`

**Why.** The framing of a first-person game comes from what is held and what is on the glass: a tool in hand, a reticle, a compass, a small map.

**Do.**
- Design the tool the player holds (it is the device for the game's verbs: look closer, capture, light a beacon) and draw it with a sway while walking.
- Add a reticle that shows what it rests on, a compass strip, a corner map from the exploration field, and the region name with its attunement.
- Let the display itself follow the reveal: sparse and gray in unknown ground.

**Done when.**
- The display shows the same region, facing and position as the top-down view for the same state.
- Reduced motion removes the sway.

**Not in this issue.** Weapons. The tool does not harm.

### P-05: The switch between views

- milestone: M4
- labels: type:feature, type:design, area:firstperson, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/transition.ts`, `src/app/main.ts`

**Why.** The switch is the signature moment of the game and is a hard cut.

**Do.**
- Animate it: from above, the camera drops and tilts into the player's eyes; back, it lifts out. Draw it by blending or by a dedicated in-between projection.
- Keep the simulation running and input live throughout; the transition is presentation only.
- Reduced motion gets a short cross-fade.

**Done when.**
- Switching mid-walk loses no steps: a replay with and without the animation gives the same digest.
- The facing direction on arrival matches the facing from above.

### P-06: Interacting on the ground

- milestone: M4
- labels: type:feature, area:firstperson, size:M
- blocked-by: W-07
- parallel-safe: yes
- owns: `src/sim/interact.ts`, `src/render/firstperson.ts`, `tests/interact.test.ts`

**Why.** From above you interact with the tile you face. On the ground you interact with what the reticle is on. Both must pick the same thing.

**Do.**
- Define the target once in the simulation: the nearest interactable along the facing direction within reach.
- Show a prompt on the reticle when there is a target.

**Done when.**
- For any state, both views agree on the interaction target; a test sweeps positions and facings.

### P-07: Comfort settings for first person

- milestone: M4
- labels: type:feature, area:firstperson, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/firstperson.ts`, `src/app/settings.ts`

**Why.** First-person views make some players unwell. The camera plane width is fixed and there is no control over motion.

**Do.**
- Add field of view, turn speed, head bob (off by default), and a fixed-horizon option as settings.
- Default to the operating system's reduced-motion preference.

**Done when.**
- Each setting changes the view at once and persists across reloads.

### P-08: A test that the two views show the same world

- milestone: M4
- labels: type:infra, area:firstperson, size:M
- blocked-by: W-07
- parallel-safe: yes
- owns: `tests/parity.test.ts`, `src/render/visible.ts`

**Why.** The rule that the views never disagree is stated but only lightly tested.

**Do.**
- Add a function per view that lists what it drew: tiles and entities with their reveal stage.
- Test, over many seeded states, that everything first person draws is within the sight set, that every drawn thing has the same stage in both, and that collision and interaction do not depend on the view.

**Done when.**
- The test covers at least a thousand seeded states and runs in a few seconds.

### C-01: Creatures, moves and stats

- milestone: M5
- labels: type:infra, type:design, area:rules, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/rules/creature.ts`, `src/content/project.ts`, `tests/creature.test.ts`, `docs/RULES.md`

**Why.** A species is four base stats and a move list. Battles need levels, derived stats, individual variation and move details.

**Do.**
- Define an individual creature: species, level, experience, current vigor, known moves, a seeded individual variation.
- Write the formulas for derived stats and experience in `docs/RULES.md` and implement them as pure functions.
- Extend moves: accuracy, a category, uses, and simple effects. Keep everything original; do not reproduce another game's formulas or numbers.

**Done when.**
- Stats rise with level and never decrease; tests cover the formulas at level 1, the middle and the cap.
- The starter species validate under the extended format.

### C-02: The battle resolver

- milestone: M5
- labels: type:feature, area:rules, size:L
- blocked-by: C-01, D-05
- parallel-safe: yes
- owns: `src/rules/battle.ts`, `tests/battle.test.ts`, `docs/RULES.md`

**Why.** Battles are the genre's second core loop. They must be a pure, seeded state machine so both views, the interface, tests and computer opponents share one implementation.

**Do.**
- Model a battle as state plus `choose(state, action) => state and events`: turn order by pace, hits, damage with the hue chart, fainting, switching, running, the end.
- All randomness from a seeded generator in the battle state.
- Emit events (who acted, what happened, numbers) for the interface to play back.

**Done when.**
- The same seed and choices give the same battle, event for event.
- Tests cover order, hue advantage, a faint, a switch, running and both outcomes.

### C-03: The battle screen

- milestone: M5
- labels: type:feature, type:design, area:rules, size:L
- blocked-by: C-02, T-06
- parallel-safe: yes
- owns: `src/ui/battle.ts`, `src/render/battle.ts`

**Why.** The resolver needs a face: two creatures, their bars, a menu of actions, and the text of what happened.

**Do.**
- Build the screen on the menu framework, playing back resolver events in order with pacing.
- Draw creatures through the reveal by species knowledge: unknown ones are gray.
- Enter from an encounter event and return to the world afterward.

**Done when.**
- A full battle from the starter project can be played to either outcome from the top-down view.
- The screen holds no rules: removing it leaves the resolver tests passing.

### C-04: Battles on the ground

- milestone: M5
- labels: type:feature, type:design, area:rules, size:L
- blocked-by: C-03, D-04, P-02
- parallel-safe: yes
- owns: `src/render/battle3d.ts`, `src/render/firstperson.ts`

**Why.** A battle begun in first person should not throw the player into a flat screen.

**Do.**
- Stage the battle in the world per D-04: the creatures as boards at the encounter spot, the camera framing them, the same menu and text over it.
- Allow switching views during a battle; the battle state is untouched.

**Done when.**
- The same battle, replayed in each presentation, produces the same event list.

### C-05: Capture

- milestone: M5
- labels: type:feature, type:design, area:rules, size:M
- blocked-by: C-02
- parallel-safe: yes
- owns: `src/rules/capture.ts`, `tests/capture.test.ts`, `docs/RULES.md`

**Why.** Collecting is the point of the genre, and a first capture is one of the deeds that opens colour.

**Do.**
- Design an original capture rule and write it in `docs/RULES.md`: what improves the odds, and how the held tool is involved.
- Implement it as a battle action with a seeded outcome and events.
- Raise the event that W-04 turns into a deed.

**Done when.**
- Odds rise as the target weakens, are monotonic, and stay within 0 and 1; tests cover the ends.
- A capture adds the creature to the party or storage.

### C-06: Party, storage and the index

- milestone: M5
- labels: type:feature, area:rules, size:M
- blocked-by: C-01, T-06, R-06
- parallel-safe: yes
- owns: `src/rules/party.ts`, `src/ui/screens/party.ts`, `src/ui/screens/index.ts`

**Why.** The player needs to see and order what they carry, and the index of species is where knowledge shows.

**Do.**
- Party of limited size with storage beyond it; reorder, inspect, release.
- The index: every species as a gray shape until met, gaining detail and colour with knowledge (seen, captured, mastered), using R-06.

**Done when.**
- Party rules are tested headlessly.
- An unmet species shows no name and no colour in the index.

### C-07: People who battle

- milestone: M5
- labels: type:feature, area:rules, size:M
- blocked-by: C-02, W-07
- parallel-safe: yes
- owns: `src/rules/opponent.ts`, `src/world/entities.ts`, `tests/opponent.test.ts`

**Why.** Wild encounters are half the genre; people who challenge you on sight are the other half.

**Do.**
- Add a challenger entity: a line of sight, a party, text before and after, and a defeated flag.
- Add an opponent policy for choosing actions, seeded, with a few levels of skill.

**Done when.**
- Walking into a challenger's line of sight starts a battle once; afterward they only talk.
- The policy never chooses an illegal action; a test plays many seeded battles to the end.

### C-08: Growth, change and items

- milestone: M5
- labels: type:feature, type:design, area:rules, size:L
- blocked-by: C-02
- parallel-safe: yes
- owns: `src/rules/growth.ts`, `src/rules/items.ts`, `tests/growth.test.ts`

**Why.** Progress over a whole game: experience, new moves, creatures that change form, and a bag of items.

**Do.**
- Experience from battles, levels, moves learned at levels.
- An original change-of-form mechanic. Recommended: a creature changes when the player's attunement to a region of its hue reaches a threshold, tying growth to exploration.
- Items with effects in and out of battle, and a bag.

**Done when.**
- Tests cover levelling across several levels in one award, a form change, and each item effect.

### C-09: Flags, tasks and scripted events

- milestone: M5
- labels: type:infra, type:design, area:rules, size:L
- blocked-by: W-07, F-02
- parallel-safe: no
- owns: `src/sim/script.ts`, `src/sim/flags.ts`, `src/content/project.ts`, `tests/script.test.ts`

**Why.** A game is more than a map: a person who gives you something once, a door that opens after a task, a region's task whose completion fills it with colour.

**Do.**
- Add flags and counters to the game state and the save.
- Add events as data, never code: a trigger (interact, enter tile, flag set), conditions, and a list of steps (say, give, set flag, move entity, start battle, warp, apply deed).
- Run steps across frames, pausing for text and battles.
- Add tasks: a named goal over flags, with completion raising a deed.

**Done when.**
- A scripted exchange in the starter project runs the same in both views and from a replay.
- The validator rejects a script that refers to a missing flag, entity or map.

### S-01: The studio shell

- milestone: M6
- labels: type:infra, type:design, area:studio, size:L, ready
- blocked-by: none
- parallel-safe: no
- owns: `src/studio/shell.ts`, `src/studio/workshops.ts`, `src/app/main.ts`, `index.html`

**Why.** The page is a fixed layout with a list of planned workshops. Every editor needs somewhere to mount, and a project to edit.

**Do.**
- Make workshops real: each registers a title, a panel and an optional inspector, and the shell switches between them with the playtest always available.
- Hold the open project in one store. Open and save a project folder (the File System Access API where available, import and export of a single file elsewhere).
- Show the project's validation state at all times.
- Give the shell a considered visual identity: a workshop that starts gray and gains the project's colours.

**Done when.**
- A project can be opened, changed through the store, saved, and reopened unchanged.
- Adding a workshop is one file and one registry entry.

### S-11: Undo and redo

- milestone: M6
- labels: type:infra, area:studio, size:M
- blocked-by: S-01
- parallel-safe: yes
- owns: `src/studio/commands.ts`, `tests/commands.test.ts`

**Why.** Every editor changes the project. They must all be undoable the same way.

**Do.**
- All edits go through commands with `apply` and `revert` on the project store, grouped (one brush stroke is one undo).
- Keep the stack headless and tested; bind the usual keys in the shell.

**Done when.**
- Any sequence of commands followed by the same number of undos restores the project exactly; a test does this with random commands.

### S-02: The map workshop

- milestone: M6
- labels: type:feature, area:studio, size:L
- blocked-by: S-11, W-01
- parallel-safe: yes
- owns: `src/studio/map/`

**Why.** Maps are the largest part of a game and the first thing a creator makes.

**Do.**
- Paint tiles with brush, fill, rectangle and picker, per layer, with zoom and pan.
- Paint collision, regions and encounter zones as overlays.
- Create, resize and delete maps; set the start position.
- Preview the map at any exploration level, and jump into the playtest at a clicked tile.

**Done when.**
- A new map can be painted, saved and walked in both views without leaving the studio.
- Every action is one undo step.

### S-03: The regions and reveal workshop

- milestone: M6
- labels: type:feature, type:design, area:studio, size:M
- blocked-by: S-11, W-02, R-01
- parallel-safe: yes
- owns: `src/studio/reveal/`

**Why.** The reveal is the game's look. A creator must see and tune it directly.

**Do.**
- Edit region names, hues, palettes and opening order.
- Edit the reveal tuning as curves, with the five parameters plotted against exploration and the invariants checked live.
- A scrubber that sets the whole playtest to one exploration value, in both views side by side.

**Done when.**
- Dragging the scrubber from 0 to 1 shows the whole ramp in both views at once.
- A tuning that breaks an invariant cannot be saved and says which one.

### S-04: The creature workshop

- milestone: M6
- labels: type:feature, area:studio, size:M
- blocked-by: S-11, C-01
- parallel-safe: yes
- owns: `src/studio/creatures/`

**Why.** Creators need to make and balance species.

**Do.**
- List, create, duplicate and delete species; edit name, hue, stats, moves by level, and sprite slots.
- Show the creature at several knowledge levels, and its derived stats across levels as a chart.
- Show where it sits on the hue wheel against the rest of the roster.

**Done when.**
- A new species can be added and met in the playtest.
- Deleting a species still referenced elsewhere is refused with the references listed.

### S-05: The moves workshop

- milestone: M6
- labels: type:feature, area:studio, size:S
- blocked-by: S-11, C-01
- parallel-safe: yes
- owns: `src/studio/moves/`

**Why.** Moves and the hue chart are the levers of battle balance.

**Do.**
- Edit moves and their effects.
- Show the hue chart as a wheel: pick an attack hue and see the multiplier against every defender hue.

**Done when.**
- Editing a move changes the next battle in the playtest.

### S-06: The dialogue and events workshop

- milestone: M6
- labels: type:feature, type:design, area:studio, size:L
- blocked-by: S-11, C-09
- parallel-safe: yes
- owns: `src/studio/story/`

**Why.** Scripts are data, but nobody should have to write that data by hand.

**Do.**
- Edit an entity's event as a list of steps with forms per step type.
- List flags and tasks, where each is set and read, and warn about ones never set.
- Run an event from the editor in the playtest.

**Done when.**
- The starter's scripted exchange can be rebuilt from nothing in the workshop.

### S-07: The encounters workshop

- milestone: M6
- labels: type:feature, area:studio, size:S
- blocked-by: S-11, W-08
- parallel-safe: yes
- owns: `src/studio/encounters/`

**Why.** What lives where decides the feel of each route.

**Do.**
- Edit encounter tables per zone: species, weights, levels.
- Show the resulting odds as percentages, and simulate a walk of a chosen length to list what would be met.

**Done when.**
- The simulated frequencies match the shown odds.

### S-08: The art workshop

- milestone: M6
- labels: type:feature, type:design, area:studio, size:L
- blocked-by: S-11, T-01
- parallel-safe: yes
- owns: `src/studio/art/`

**Why.** A creator needs to make and bring in tiles and sprites, and each one needs a provenance record.

**Do.**
- A small pixel editor for sixteen-pixel tiles and sprites: pencil, fill, palette, frames, mirror.
- Import an image as an atlas, and require origin, author and terms before it is saved.
- Preview any tile or sprite across the reveal ramp, since art must read in gray, in one hue and in full colour.

**Done when.**
- A tile drawn in the workshop appears in the map workshop and in both views.
- An import without a complete record cannot be saved.

### S-09: Playtest tools

- milestone: M6
- labels: type:feature, area:studio, size:M
- blocked-by: S-01
- parallel-safe: yes
- owns: `src/studio/playtest/`

**Why.** Testing a game means getting to a place and a state quickly.

**Do.**
- Reload the playtest when the project changes, keeping position where possible.
- Overlays: collision, regions, exploration values, the sight set, entity ids.
- Tools: teleport by click, set exploration by brush, set flags, start a chosen battle, both views side by side.
- Record and load replays if F-01 exists.

**Done when.**
- Editing a tile in the map workshop shows in the running playtest within a second.

### S-10: The validation panel

- milestone: M6
- labels: type:feature, area:studio, size:S
- blocked-by: S-01
- parallel-safe: yes
- owns: `src/studio/problems.ts`

**Why.** `validateProject` returns paths. A creator needs to click a problem and land on the thing that is wrong.

**Do.**
- List problems and warnings, grouped by workshop, each linking to the item.
- Add warnings that are not errors: unreachable maps, species never encountered, unused moves.

**Done when.**
- Each problem in a deliberately broken project opens the right workshop at the right item.

### S-12: A command line for agents

- milestone: M6
- labels: type:feature, area:studio, size:M
- blocked-by: X-01
- parallel-safe: yes
- owns: `tools/frontier.mjs`, `docs/CLI.md`

**Why.** Agents will author games. They need to do everything the studio does without a browser.

**Do.**
- Add `tools/frontier.mjs` with `new`, `validate`, `render` (write a frame of either view at a position and exploration level as PNG), `play` (run a replay and print the digest), and `export`.
- Print machine-readable output with `--json`, and exit non-zero on any problem.

**Done when.**
- An agent can create a project, validate it, render both views and export it using only the command line; `docs/CLI.md` shows the session.

### Q-02: The audio engine

- milestone: M8
- labels: type:feature, type:design, area:audio, size:L
- blocked-by: F-02
- parallel-safe: yes
- owns: `src/audio/`, `tools/boundaries.mjs`, `docs/ARCHITECTURE.md`

**Why.** The game is silent.

**Do.**
- Add an `audio` layer on Web Audio: a small synthesiser for original chip-style music and effects described as data, so games ship no audio files unless they choose to.
- Play cues from simulation events; music per region.
- Unlock on first input, and offer volume and mute.

**Done when.**
- An offline render of each cue is checked for level and length in a browser test hook.
- The layer is in the boundary table and reacts only to events.

### R-07: Sound that follows the reveal

- milestone: M2
- labels: type:feature, type:design, area:reveal, area:audio, size:M
- blocked-by: Q-02
- parallel-safe: yes
- owns: `src/audio/reveal.ts`, `docs/REVEAL.md`

**Why.** The reveal should be heard as well as seen: fog sounds distant and thin, a mastered region sounds full.

**Do.**
- Map the exploration under the player to sound: a low-pass that opens, voices of the region's music joining stage by stage, and a shimmer at Metallic.
- Document the mapping in `docs/REVEAL.md` with the same one-direction rule as the picture.

**Done when.**
- The number of music voices and the filter cutoff never decrease as exploration rises; a test checks the mapping function.

### Q-03: Settings and key remapping

- milestone: M8
- labels: type:feature, area:studio, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/app/settings.ts`, `src/input/bindings.ts`

**Why.** Keys are fixed in code and there is nowhere to keep a preference.

**Do.**
- Move bindings to data with defaults per view, and let the player remap them.
- One settings store, kept in the browser, for input, comfort, sound and accessibility options.
- Read the operating system's preferences for reduced motion and contrast as defaults.

**Done when.**
- Remapped keys work in both views and survive a reload.
- Storage being unavailable falls back to defaults with a visible note.

### Q-04: Text in more than one language

- milestone: M8
- labels: type:feature, area:content, size:M
- blocked-by: T-05
- parallel-safe: yes
- owns: `src/content/strings.ts`, `src/render/text.ts`

**Why.** Game text is embedded in the project in one language.

**Do.**
- Keep every player-visible string in tables by language, referred to by key.
- Extend the font and text routine for accented Latin text at least, and state what is not yet supported.
- The validator reports keys missing in a language.

**Done when.**
- The starter project runs in a second language chosen in settings.

### Q-05: The creator's handbook

- milestone: M8
- labels: type:feature, area:docs, size:M
- blocked-by: S-02
- parallel-safe: yes
- owns: `docs/handbook/`

**Why.** A studio is only as useful as its first hour.

**Do.**
- Write a tutorial that takes a creator from a blank project to a small game with one route, three creatures and a beacon.
- Write a reference page per workshop, and a page on designing for the reveal: art that reads in gray, choosing signature hues, pacing deeds.

**Done when.**
- Someone following the tutorial, with no other help, ends with a game that exports.

### Q-06: Make it fast

- milestone: M8
- labels: type:feature, area:tooling, size:M
- blocked-by: F-05
- parallel-safe: yes
- owns: `src/render/`, `src/reveal/reveal.ts`, `docs/PERFORMANCE.md`

**Why.** The reference renderers allocate per pixel and convert colour spaces for every sample.

**Do.**
- Using the benchmark, remove per-pixel allocation, cache reveal parameters per tile per frame, and precompute revealed tile art per level of detail and stage.
- Keep the pictures identical: the golden frames must not change.

**Done when.**
- Both views meet the budget in `docs/PERFORMANCE.md` at twice the shipped resolution, with unchanged golden frames.

### Q-07: Touch controls

- milestone: M8
- labels: type:feature, area:studio, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/input/touch.ts`, `index.html`

**Why.** A web game will be opened on phones.

**Do.**
- Add an on-screen pad and buttons from above, and twin sticks on the ground, producing the same intents.
- Lay the page out for a narrow screen with the playtest first.

**Done when.**
- The starter can be walked and switched between views on a phone-sized touch screen.

### Q-01: A complete starter game

- milestone: M8
- labels: type:feature, type:design, area:content, size:L
- blocked-by: S-02, C-05, W-08, W-04, C-09
- parallel-safe: no
- owns: `games/starter/`, `assets/`

**Why.** The studio is proven by a game made in it. The starter is also the example every creator opens first.

**Do.**
- Build a short, complete game in the studio: a home, two routes, a town, three regions with their beacons and tasks, a dozen original creatures spread round the hue wheel, a handful of people to battle, and an ending that leaves the whole map gleaming.
- Use both views deliberately: at least one thing easier from above and one that only reads on the ground.
- Record every asset.

**Done when.**
- The game can be played from start to end in either view, and a recorded full playthrough replays to the same digest.
- Every problem found in the studio while making it is filed as an issue.

### C-10: Fit the battle screen at the smallest frame

- milestone: M5
- labels: type:feature, area:rules, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/battle.ts`, `src/ui/battle.ts`

**Why.** The battle menu shows `MENU_ROWS` rows, so Bag and the rows after the fourth are reached by scrolling. In the staged first-person battle at the smallest frame, the player's creature stands partly under the message box. Neither has been judged by eye.

**Do.**
- Render the battle at the smallest supported frame in every view and read the frames.
- Show every row of a short menu without scrolling, or say in `docs/RULES.md` why the count is fixed.
- Move the staged creature clear of the message box at the smallest frame.

**Done when.**
- A test reads the boxes the battle draws at the smallest frame and shows that none overlaps a creature.
- A menu of up to five entries shows all of them at once, or the reason for the limit is written down.

### C-11: A sprite slot for species

- milestone: M5
- labels: type:feature, type:design, area:content, size:L, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/content/schema.ts`, `src/ui/screens/blob.ts`, `src/studio/creatures/`

**Why.** Species have no art. The index, the party screen, the battle screen and the creature workshop draw a placeholder shape generated from the species' id, so every game's creatures look alike and a game cannot show its own.

**Do.**
- Add an optional sprite reference to a species, drawn from the game's atlas like a person's, and validate it.
- Draw it through the reveal with the species' own knowledge, as the placeholder is drawn now.
- Keep the placeholder for a species with no sprite.
- Let the art workshop and the creature workshop show and pick it.

**Done when.**
- A species with a sprite shows it in the index, the party screen, the battle and the creature workshop; one without still shows the placeholder.
- `docs/handbook/creatures.md` and `docs/PROJECT_FORMAT.md` describe the field.

### F-08: Golden frames for what no frame shows yet

- milestone: M0
- labels: type:infra, area:tooling, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tests/golden/`, `tools/golden.mjs`

**Why.** The golden scenes draw one place on a uniform field. No frame shows a smoothed edge between explored and unexplored ground, a region with an `order` or `mist`, a map with heights, or the stage marks, so nothing pins how those look.

**Do.**
- Add scenes, each with a line saying what it would catch: a half-explored edge, a region with a colour order and a tinted mist, a map with wall heights and ground levels, and stage marks switched on.
- Draw them from a small fixed project in `tests/support/project.ts`, not from a game's maps, so a game can change without breaking them.
- Record the frames and look at each.

**Done when.**
- `sceneCount()` includes the new scenes and `node tools/golden.mjs` compares every one.
- `docs/TESTING.md` says what the new scenes guard.

### F-09: Benchmark a half-explored frontier

- milestone: M0
- labels: type:infra, area:tooling, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/bench.mjs`

**Why.** `node tools/bench.mjs` draws a fully explored scene. Smoothing and detail blending cost more where the field is ragged, so the numbers it prints may understate the worst case.

**Do.**
- Add a scene whose field is half explored along a ragged edge, drawn in all three views.
- Print it beside the full scene and compare both with the budget.

**Done when.**
- The bench prints both scenes for each view and says which are over budget.
- If the ragged scene is over budget, a new entry says what to cut.

### F-10: Record menu input

- milestone: M0
- labels: type:feature, area:sim, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/sim/replay.ts`, `docs/TESTING.md`

**Why.** A recording carries movement, interaction, confirmation, view switches and battle choices, but not menu input or anything done with the Playtest tools. A session that used the bag or the party screen cannot be replayed to its digest.

**Do.**
- Decide which menu actions change the state (using an item, switching the lead creature) and record those as part of the intent stream.
- Replay them through the same code the menus call.
- Keep presentation-only actions (opening a screen, moving a cursor) out of the recording.

**Done when.**
- A session that uses an item from the bag replays to the digest it recorded.
- Recordings made before the change still replay, or the format is versioned and migrated.
- `docs/TESTING.md` says what a recording carries.

### F-11: Check the documented Node floor and the test index

- milestone: M0
- labels: type:infra, area:tooling, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/check.mjs`, `tools/lib.mjs`, `tests/README.md`

**Why.** The minimum Node version in `.node-version` is tested only on a newer one, so a feature newer than the floor could pass the gate. Separately, `tests/README.md` needs a hand-written row for each test file and nothing checks that it has one.

**Do.**
- Run the gate under the minimum Node version, in the clean-export run, and report a missing runtime as a failure.
- Add a check that every `tests/*.test.ts` file has a row in `tests/README.md` and that no row names a missing file.

**Done when.**
- The gate fails if a test file has no row, and names the file.
- The gate was run once on the floor version and the result is recorded in `docs/TESTING.md`.

### F-12: Cut repeated reveal work at ragged exploration edges

- milestone: M8
- labels: type:infra, area:reveal, size:M, ready
- blocked-by: none
- parallel-safe: no
- owns: `src/render/sample.ts`, `docs/PERFORMANCE.md`

**Why.** The paired benchmark exposes a budget overrun near ragged exploration edges. On Linux with Node v24.0.0, the half-explored scene exceeds the nominal budget in all three views at shipped and double sizes. First person at its shipped size and chase at both sizes also exceed the failure threshold on that host.

**Do.**
- Profile both benchmark scenes in each view on the same machine. Measure the cost of `sampleField` and `smoothReveal` separately from mist, detail blending and drawing.
- Cut repeated reveal-parameter construction and lookups for sampled pixels that share a quantized exploration level and tile texel count. Use the profile to choose where to reuse values within each frame, including the shared ground renderer used by chase.
- Keep the existing interpolation, quantization, appearance options and texel selection. Record repeatable before and after timings in `docs/PERFORMANCE.md`.

**Done when.**
- On the documented reference machine, repeat the paired benchmark at both sizes and bring the ragged medians within the existing frame budgets while holding the full-scene baseline.
- The golden, reveal sampling and render parity checks pass with their existing expectations.

### P-09: Hide boards behind a low fence

- milestone: M4
- labels: type:feature, area:firstperson, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/billboard.ts`, `src/render/lowwall.ts`

**Why.** In the ground views the boards (people, signs, items) are drawn after the walls and tested only against the depth of the tall wall in each column. A board behind a low fence is drawn over the fence strip, as if the fence were not there.

**Do.**
- Record the depth of the nearest low strip in each column and test boards against it, while the board's top above the fence stays visible.
- Cover first person and chase, which share the column code.

**Done when.**
- A test places a person behind a half-tile fence and shows the fence covers the person's lower rows and not their head, in both ground views.
- `docs/TRIPLE_VIEW.md` states the rule.

### P-10: Let the player step up one ground level

- milestone: M4
- labels: type:feature, type:design, area:world, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/world/heights.ts`, `docs/PROJECT_FORMAT.md`

**Why.** A step to a higher ground level is refused and a step down of up to two levels is allowed, so a climb can be made only with a warp. A game with stairs or ledges has to fake them.

**Do.**
- Allow a step up of one level (a half tile), keeping two or more levels a cliff, in `canStepTo`.
- Decide whether the view follows the player up smoothly, and record the choice.
- Re-record the recordings that change on purpose.

**Done when.**
- A test walks up a one-level ledge and is refused at a two-level one.
- The rule is in `docs/PROJECT_FORMAT.md`, Heights.

### Q-08: Interface text in more languages

- milestone: M8
- labels: type:feature, area:content, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/ui/strings.ts`, `docs/handbook/settings.md`

**Why.** The engine's own words (menus, the party and index pages, growth text) exist only in English and Spanish, and a language without a table shows English. A game that ships a third language, as one of the example games does in French, shows English menus.

**Do.**
- Let a project supply interface tables for any language it declares, in its strings folder, and have them override the built-in ones key by key.
- Report keys a declared language lacks, in the validator and the studio's problems list.
- Add French as a built-in table, since a shipped example needs it.

**Done when.**
- A project can translate every interface key without changing `src/`.
- A game in a language with no table shows English only for the keys it did not translate, and the problems list names them.

### Q-09: More letters in the built-in font

- milestone: M8
- labels: type:feature, area:content, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/font.ts`, `assets/fonts/frontier-5x8.json`, `assets/PROVENANCE.json`

**Why.** The font draws ASCII and the accented Latin letters of Spanish, French, German and Portuguese, but not the ligatures that common French words need, such as the one in the words for heart and eye.

**Do.**
- Draw the oe and ae ligatures in both cases, in the 5 by 8 grid, and any other letter a supported language needs that is missing.
- Keep the JSON record identical to the module, and state what is still unsupported in the header of the module.

**Done when.**
- Text that uses the new letters draws without the missing-glyph mark.
- The font test and the provenance record pass.

### Q-10: Music for a region in the project format

- milestone: M8
- labels: type:feature, type:design, area:audio, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/content/schema.ts`, `src/audio/score.ts`, `src/audio/hookup.ts`

**Why.** The format has no music. The engine's region-enter cue and score come from the region's hue alone, so a game cannot give a place its own tune.

**Do.**
- Add an optional music description to a region (a few voices of notes, a tempo and a scale), written as data in the same notation the score uses.
- Play it on entering the region, with the existing cross-fade, and fall back to the hue-derived score when it is absent.
- Keep it following the reveal as the score does.

**Done when.**
- A region with music plays it and a region without plays what it plays today.
- The format, `docs/PROJECT_FORMAT.md` and `src/audio/README.md` agree on the field.

### Q-11: Look at the player and the studio in real browsers

- milestone: M8
- labels: type:infra, area:tooling, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `docs/TESTING.md`

**Why.** Every test runs in Node. Sound has never been heard, and the gamepad, pointer lock, touch on a real phone, the studio's file pickers, the staged battles and the maps added to the starter have not been tried in a real browser.

**Do.**
- Work through a written checklist in a desktop browser and on a phone: start card, pause menu, settings, sound after the first tap, gamepad, pointer lock, touch controls and scaling, Open, Open folder and Save.
- Write what was seen in `docs/TESTING.md`, and file each defect as its own entry.

**Done when.**
- The checklist is in `docs/TESTING.md` with the browsers and devices used, and each defect is an entry in this file.

### R-11: Blend sprites and figures between levels of detail

- milestone: M2
- labels: type:feature, area:reveal, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/render/sprite.ts`, `src/render/billboard.ts`, `src/reveal/detail.ts`

**Why.** Tiles blend between levels of detail, so detail rises smoothly with exploration. Sprites and figures change detail in steps, so a person or an item can pop while the ground under them does not.

**Do.**
- Blend a sprite between the two nearest detail levels with the weights tiles use.
- Apply it to the top-down sprites and to the boards in the ground views.

**Done when.**
- A test moves a sprite's knowledge through a stage boundary and shows no frame-to-frame jump larger than the tile's.
- `docs/REVEAL.md` lists sprites among the things that blend.

### R-12: Colour order and tinted mist for sprites, figures and previews

- milestone: M2
- labels: type:feature, area:reveal, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/reveal/order.ts`, `src/render/sprite.ts`, `src/studio/art/`

**Why.** A region's colour order and its tinted mist apply to tiles only. Sprites, figures, the prompt and the studio previews use the symmetric window and the plain mist, so a person standing in a region with an order shows colours the ground under them does not.

**Do.**
- Pass a region's palette to sprites, figures and boards, as `withPalette` does for tiles.
- Use it in the art and region workshop previews.

**Done when.**
- A sprite in a region with an order and a tint is drawn with that order and tint in all three views.
- `docs/REVEAL.md` no longer lists sprites among the exceptions.

### S-13: Settings in the Playtest pause menu

- milestone: M8
- labels: type:feature, area:studio, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/studio/playtest/pause-env.ts`, `src/studio/playtest/index.ts`

**Why.** The exported player opens a real settings screen from its pause menu, but the Playtest's pause menu still opens a placeholder for Settings, so the studio cannot show a creator what a player will see.

**Do.**
- Give the Playtest's pause menu the same settings screen the player uses (`src/ui/screens/settings.ts`), reading and writing the studio's settings store.
- Remove the Settings line from the placeholder list in `docs/handbook/playtest.md`.

**Done when.**
- Settings in the Playtest pause menu opens the real screen, and a change made there is the one the studio header shows.

### S-14: A map for a task in the Story workshop

- milestone: M6
- labels: type:feature, area:studio, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/studio/story/model.ts`, `src/studio/story/index.ts`

**Why.** A task, a deed step and a beacon condition may name a map, but the Story workshop has a field only for a task's name and region. A task that lives on another map has to be written in the file by hand.

**Do.**
- Add the map field to tasks, to deed steps and to the beacon condition editor, offering the project's maps.
- Report a map that does not exist.

**Done when.**
- A task, a deed step and a beacon condition can name a map from the workshop, and the model tests show the file written.
- `docs/handbook/story.md` describes the field.

### S-15: Heights in the map workshop and the baker

- milestone: M6
- labels: type:feature, area:studio, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/studio/map/`, `tools/bake-map.mjs`

**Why.** Maps may have wall heights and ground levels, but the map workshop cannot paint them and `tools/bake-map.mjs` neither writes nor keeps them. A creator has to edit the file by hand, and baking a map again drops them.

**Do.**
- Add two paint modes to the map workshop, wall height and ground level, with a view of each over the map.
- Keep the `heights` of an existing file when `bake-map` rewrites it.
- Show heights in the workshop's preview.

**Done when.**
- A height painted in the workshop is saved and drawn by the views.
- Baking over a map that has heights keeps them.
- `docs/handbook/maps.md` describes both.

### Q-12: Balance the starter's first hours

- milestone: M8
- labels: type:design, area:content, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `games/starter/build/`, `games/starter/playthrough.mjs`, `games/starter/README.md`

**Why.** The starter's party begins at level 3, and its recorded playthrough loses many of its battles (`node tools/frontier.mjs playthrough starter --check` prints the counts). A new creator who plays it meets setbacks the plan has to work around.

**Do.**
- Adjust the opening party, the first challengers' parties or the first encounter tables so a plain playthrough loses rarely and a lost battle is still possible.
- Regenerate the recordings and say what the balance is in the README.

**Done when.**
- The recorded playthrough in each view loses at most a few battles.
- `node tools/frontier.mjs test starter` passes.

### F-13: The layer gate reads imports that span lines

- milestone: M9
- labels: type:infra, area:tooling, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/boundaries.mjs`, `tools/check.mjs`, `tools/export.mjs`, `tests/toolchain.test.ts`

**Why.** The gate and the export walk match an import only when its `from` clause is on the line of the keyword. A few imports span lines, so the gate does not see them, and only a convention keeps a layer violation out.

**Do.**
- Parse import and re-export statements across lines (a small tokenizer over the stripped source, not a line pattern), in one function that the gate and the export walk share.
- Either accept multi-line imports everywhere or refuse them with a sentence naming the file; pick one and hold it with a test.
- Add a negative control: a fixture file with a forbidden import split over lines must fail the gate.

**Done when.**
- The count of imports the gate cannot see is zero, and the fixture fails the gate.
- The export walk and the gate use the same parser.

### F-14: Hold the single-writer rule with a frozen state

- milestone: M9
- labels: type:infra, area:sim, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tests/single-writer.test.ts`, `tests/support/freeze.ts`, `src/render/`, `src/ui/`

**Why.** Only the simulation may write the game state, but nothing enforces it: a view could assign a field and no test would notice unless a digest happened to move.

**Do.**
- Add a test helper that deep-freezes a game state (typed arrays through a read-only proxy) and draw every view, overlay, menu and heads-up display with it, for each shipped game, in each view.
- Fix whatever throws: move any write a view makes into the step or into presentation state the view owns.
- List the named exceptions (the playtest tools, the start-view choice) in `docs/ARCHITECTURE.md`.

**Done when.**
- Drawing any view of any game from a frozen state throws nothing.
- A fixture view that writes the state makes the test fail.

### F-15: A digest that covers the whole state

- milestone: M9
- labels: type:infra, area:sim, size:M, ready
- blocked-by: none
- parallel-safe: no
- owns: `src/sim/replay.ts`, `src/sim/save.ts`, `tools/rerecord.mjs`, `games/*/recordings/`

**Why.** The state digest leaves out the party, storage, knowledge and the rest point, so two games that differ only there replay to the same digest and a regression in battles or growth can pass.

**Do.**
- Add the missing components to the digest under a new recording format number; older formats keep their old digest so stored recordings still replay.
- Re-record every game's recordings in the new format with `node tools/frontier.mjs playthrough <game>` and re-stamp the rest.
- State in `docs/TESTING.md` exactly what the digest covers.

**Done when.**
- A change to a party member's level, a stored creature, a knowledge value or the rest point changes the digest.
- Every stored recording replays, old and new.

### F-16: The same game on every JavaScript engine

- milestone: M9
- labels: type:infra, area:sim, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/core/`, `src/sim/walk.ts`, `src/render/chase.ts`, `tests/determinism.test.ts`

**Why.** The step uses `Math.sin`, `Math.cos` and `Math.hypot`, which the language does not fix to the last bit, so determinism is established for one engine only and a recording may not replay in another browser.

**Do.**
- Give `src/core` its own sine, cosine and length (a table or a polynomial with stated error) and use them wherever the step computes with angles or distances; views may keep the built-ins.
- Add a test that replays a whole-game recording with the built-ins swapped for slightly different ones and still reaches the stored digest.
- Record the decision in `docs/DECISIONS.md`.

**Done when.**
- No file under `src/sim`, `src/world` or `src/rules` calls a transcendental `Math` function, held by a gate check.
- Recordings replay to their digests with perturbed built-ins.

### X-07: A registry for views

- milestone: M9
- labels: type:feature, type:design, area:sim, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/sim/view.ts`, `src/render/`, `src/player/main.ts`, `src/studio/playtest/`, `docs/COMPOSING.md`

**Why.** Adding a fourth view means editing the view list in the simulation, the player, the playtest, the recorder and the figures. A view should be one module that registers itself.

**Do.**
- Define a view descriptor (name, frame size, draw function, how it steers: by tile or freely, its key) and one registry the simulation, the player, the playtest and the tools read.
- Move the three shipped views onto it with no change to any golden frame or recording.
- Add a fourth view as a proof in a test fixture only (for example a side-on view), registered without editing any shipped file.

**Done when.**
- The words topdown, chase and firstperson appear in one registry file and in tests, not in the player or the playtest.
- The fixture view draws, switches and records without a change outside its own file.

### X-08: The engine as one file other programs import

- milestone: M9
- labels: type:feature, area:content, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/engine-bundle.mjs`, `src/engine/index.ts`, `tools/frontier.mjs`, `docs/COMPOSING.md`

**Why.** The engine can be used without the studio only from inside this repository. A program elsewhere needs one file it can import and a statement of which names are stable.

**Do.**
- Add `node tools/frontier.mjs engine [outDir]`: the modules reachable from `src/engine/index.ts`, type-stripped and joined into one ES module with a generated `.d.ts`, deterministic.
- Mark each export stable or experimental in `docs/COMPOSING.md`, and fail the gate when a stable export disappears.
- Ship the bundle on the public site beside the studio.

**Done when.**
- A script outside the repository boots a game folder, steps it and draws a frame from the one file.
- Two builds are byte for byte the same.

### X-09: Rules a game can tune without code

- milestone: M9
- labels: type:feature, type:design, area:rules, size:M, ready
- blocked-by: none
- parallel-safe: no
- owns: `src/content/project.ts`, `src/content/schema.ts`, `src/rules/`, `src/world/sight.ts`, `src/world/deeds.ts`, `docs/PROJECT_FORMAT.md`

**Why.** Sight radius, beacon radius, capture weights, the level cap, party size and the experience curve are constants in source. A game that wants a harder or gentler country must fork the engine.

**Do.**
- Add an optional `rules` block to the project with validated ranges and the present values as defaults; thread it through the game state as the reveal tuning is.
- Every constant that moves keeps its name as the default and its test.
- Bump the project format and add the migration.

**Done when.**
- A game that sets no `rules` plays exactly as before: every recording replays.
- A fixture game with a different sight radius and capture floor behaves accordingly, in a test.

### X-10: Frame sizes and interface look from the project

- milestone: M9
- labels: type:feature, area:content, size:M
- blocked-by: X-07
- parallel-safe: yes
- owns: `src/content/project.ts`, `src/player/main.ts`, `src/ui/`, `src/studio/playtest/`

**Why.** The frame sizes of the three views and the colours of menus and dialogue are fixed in the player and the interface layer, so every game looks the same around its world.

**Do.**
- Add an optional `presentation` block: frame size for each view (within validated bounds), interface palette (panel, ink, accent) and the starting view.
- Read it in the player and the playtest; keep the present values as defaults.
- Check contrast of a chosen palette in the validator and warn below a stated ratio.

**Done when.**
- A game with its own frame size and palette shows them in the player and the playtest.
- A game that sets nothing draws byte for byte as before.

### S-16: A Rules and Look workshop

- milestone: M9
- labels: type:feature, area:studio, size:M
- blocked-by: X-09, X-10
- parallel-safe: yes
- owns: `src/studio/rules/`, `src/studio/workshops.ts`, `docs/handbook/`

**Why.** The tunable rules and the look of a game are editable only as JSON once they exist.

**Do.**
- Add a workshop with sliders for each rule and presentation value, the validated range shown, a reset to default, and a live preview in the Playtest.
- Add a handbook page and its entry in the page-list test.

**Done when.**
- Every field of `rules` and `presentation` can be set, undone and saved from the studio.

### Q-13: Difficulty a player can choose

- milestone: M9
- labels: type:feature, area:rules, size:S
- blocked-by: X-09
- parallel-safe: yes
- owns: `src/settings/store.ts`, `src/ui/screens/settings.ts`, `src/rules/`

**Why.** A player who finds the battles too hard or too easy has no recourse.

**Do.**
- Let a project declare named difficulty presets as overrides of its `rules`, and add a Difficulty row to Settings when it declares any.
- Difficulty is part of the game state and of a recording, because it changes outcomes.

**Done when.**
- Choosing a preset changes battle outcomes and is stored in recordings and saves.

### X-11: Saved games in a game played from a link

- milestone: M9
- labels: type:feature, area:content, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/player/main.ts`, `src/player/page.ts`, `src/sim/save.ts`, `player.html`

**Why.** A game played from a link forgets everything when the page closes, so the long game cannot be finished in more than one sitting.

**Do.**
- Autosave to the browser's storage under a key of the game's own, on a timer and when the page is hidden, with the same save format the Playtest uses.
- On the start card offer Continue and New game when a save exists; refuse a save from an incompatible version with a sentence.
- Add Save and a way to clear the save to the pause menu.

**Done when.**
- Closing and reopening the page resumes at the same place, party and progress, in a test against the stand-in page.
- Two games on one origin keep separate saves.

### T-08: The heads-up display, prompt and screens in the exported player

- milestone: M9
- labels: type:feature, area:topdown, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/player/main.ts`, `src/player/pause.ts`, `src/ui/screens/`, `src/render/hud.ts`

**Why.** A game played from a link shows no interact prompt, no region name, no compass, and its pause menu has no party, bag or index, so a player cannot see their creatures or use an item outside a battle.

**Do.**
- Wire the prompt and the ground-view display into the player, each behind a Settings row.
- Add the party, bag and index screens to the player's pause menu.
- Keep the export small: measure the added modules and state the size in `docs/EXPORT.md`.

**Done when.**
- In an exported game the prompt appears at a sign, and Party, Bag and Index open from the pause menu with touch, pad and keys.

### C-12: Choosing a move to forget and fetching from storage

- milestone: M9
- labels: type:feature, area:rules, size:M
- blocked-by: F-10
- parallel-safe: yes
- owns: `src/ui/screens/`, `src/sim/battles.ts`, `src/rules/party.ts`

**Why.** When a creature could learn a move and already knows the limit, it keeps what it had with no choice, and no screen brings a stored creature back to the party.

**Do.**
- Add a learn-a-move screen that offers each known move to replace, or to skip.
- Add a storage screen: list, withdraw, deposit, with the rule that the party never becomes unable to fight.
- Record both choices in recordings.

**Done when.**
- Both screens work in the Playtest and the exported player, and a recording that uses them replays.

### C-13: A journal of tasks

- milestone: M9
- labels: type:feature, area:topdown, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/ui/screens/journal.ts`, `src/ui/screens/pause.ts`, `src/content/strings.ts`

**Why.** No screen lists the tasks a player has taken up or finished, so a player who returns after a day does not know what to do next.

**Do.**
- Add a Journal entry to the pause menu: open tasks with their one-line description, finished ones below.
- Let a task carry an optional hint line in the project, translated like other text.

**Done when.**
- The journal lists every started task of each shipped game, in each of its languages.

### Q-14: Choosing a view directly on a pad and on touch

- milestone: M9
- labels: type:feature, area:topdown, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/input/gamepad.ts`, `src/input/touch.ts`, `src/input/interface.ts`

**Why.** A gamepad and a touch screen can only step through the views; the keys that choose one belong to the keyboard.

**Do.**
- Give the pad a direct choice (for example the shoulder buttons with the view button held) and the Switch view button a long press that opens three choices.
- State both in the controls page of the handbook manuscript and the site's how-to-play table, which read the engine's tables.

**Done when.**
- Each view can be chosen in one gesture on each device, in a Node test of the input layer.

### Q-15: A first minute that teaches itself

- milestone: M9
- labels: type:feature, type:design, area:topdown, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/ui/notices.ts`, `src/player/main.ts`, `src/ui/strings.ts`

**Why.** A first-time player from a link is told nothing after the start card: not how to walk, how to switch view, or that standing still wakes the ground.

**Do.**
- Show at most four short hints, each once, when its moment comes (walk, switch view, interact, the pause menu), in the device's own terms.
- Remember dismissed hints in the game's settings; add a Settings row to show them again.

**Done when.**
- A new player on keyboard, pad and touch sees the right four hints once each; a returning player sees none.

### Q-16: The site installs and plays offline

- milestone: M9
- labels: type:feature, area:content, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/site.mjs`, `player.html`, `docs/EXPORT.md`

**Why.** The public site needs a connection for every visit, and a phone cannot keep a game on its home screen.

**Do.**
- Write a web manifest and a small service worker for each game on the site that caches exactly the files the build lists, versioned by the build's digest.
- Add a share picture and description to each game page so a pasted link shows the game.
- Keep the site free of outside requests; the check proves it.

**Done when.**
- After one visit a game starts with the network off.
- `site --check` verifies the cached list equals the built files.

### Q-17: A player's page a screen reader can follow

- milestone: M9
- labels: type:feature, area:content, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/player/main.ts`, `player.html`, `src/ui/`, `src/settings/store.ts`

**Why.** Everything the game says is drawn as pixels, so a screen reader hears nothing, and the exported player has no high-contrast choice or key rebinding.

**Do.**
- Mirror dialogue, menu rows, battle messages and notices into a live text region of the page.
- Add High contrast and the key list to the player's Settings.
- Write what was checked and how in `docs/EXPORT.md`.

**Done when.**
- With the picture hidden, the live region alone lets a player read a sign, choose a battle action and change a setting, in a test.

### S-17: The Export workshop

- milestone: M9
- labels: type:feature, area:studio, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/studio/export/`, `src/studio/workshops.ts`, `tools/serve.mjs`, `docs/handbook/`

**Why.** Export is a placeholder in the studio, so a creator must leave it for the command line to ship a game.

**Do.**
- Add a workshop that validates, shows the export's contents and size, and writes a standalone game, a desktop folder or a site through the local server's own tools.
- Show the credits it will write and refuse with the validator's sentences.

**Done when.**
- A creator exports a playable folder without leaving the studio, and the bytes equal the command line's.

### S-18: A new-game wizard

- milestone: M9
- labels: type:feature, area:studio, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/app/`, `src/studio/shell.ts`, `tools/new-game.mjs`, `tools/serve.mjs`

**Why.** A new game starts on the command line; the studio can only open what exists.

**Do.**
- Add New game to the game picker: a name, a skeleton or a game to fork, its languages and a signature hue, then open it.
- Use `tools/new-game.mjs` through the local server so the result is the same.

**Done when.**
- A valid new game folder exists and is open in the studio after four choices.

### S-19: A creature art workshop

- milestone: M9
- labels: type:feature, area:studio, size:M
- blocked-by: C-11
- parallel-safe: yes
- owns: `src/studio/creatures/`, `src/studio/art/`

**Why.** Once a species can carry a sprite, drawing one should not need another program.

**Do.**
- Extend the creature workshop with a pixel editor for the sprite slot: front and back, two frames, the reveal previewed at each level of knowledge.
- Write a provenance record for each sprite saved.

**Done when.**
- A creature drawn in the studio appears in the index, the party, a battle and the three views.

### S-20: A sound workshop

- milestone: M9
- labels: type:feature, area:studio, size:M
- blocked-by: Q-10
- parallel-safe: yes
- owns: `src/studio/sound/`, `src/audio/`

**Why.** When a region can carry music, a creator needs to hear and shape it in the studio.

**Do.**
- Add a workshop that plays a region's music at any exploration value, edits its voices as data, and previews each cue.
- Offer an offline render to a file for checking without speakers.

**Done when.**
- A region's music can be authored, heard and saved without editing JSON.

### W-11: More kinds of generated world

- milestone: M9
- labels: type:feature, type:design, area:world, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/world/generate/`, `src/studio/map/`, `docs/PROJECT_FORMAT.md`

**Why.** One generator exists. A creator who wants caves, islands or a walled town must paint every tile.

**Do.**
- Add at least three seeded generators (islands, cave, town) behind the generator name the format already has, each guaranteed connected and each placing regions, a beacon for each and a start.
- Offer them in the map workshop with a seed field and a redo.

**Done when.**
- Each generator gives the same map for the same seed, passes validation, and every beacon is reachable, over a thousand seeds in a test.

### X-12: Staged moments in a script

- milestone: M9
- labels: type:feature, area:sim, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/content/script.ts`, `src/sim/script.ts`, `src/render/`, `docs/SCRIPTS.md`

**Why.** A script can speak, give and warp, but cannot stage a moment: turn a person, walk them, hold a beat, fade, or point the camera.

**Do.**
- Add steps: face, walk-to, wait, fade, look-at (a presentation hint the views honour), each deterministic and recorded.
- Show each in the Story workshop's step list.

**Done when.**
- A fixture scene with each new step replays to its digest in the three views, and coverage lists the steps.

### F-17: Prove a game can be finished

- milestone: M9
- labels: type:infra, area:tooling, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/playthrough/`, `tools/frontier.mjs`, `src/studio/problems.ts`

**Why.** A creator learns that a task is unreachable or a door needs a key nobody gives only by playing. The scripted player already knows how to walk, talk and fight.

**Do.**
- Add `node tools/frontier.mjs doctor <game>`: without a hand-written plan, search for an order of goals that lights every beacon and finishes every task, and report what cannot be reached and why.
- Show the same findings as warnings in the studio's validation panel.

**Done when.**
- On each shipped game the doctor finds a full order; on a fixture with a locked-in key it names the task and the missing item.

### S-21: See the story as a graph

- milestone: M9
- labels: type:feature, area:studio, size:M
- blocked-by: F-17
- parallel-safe: yes
- owns: `src/studio/story/`

**Why.** Flags, tasks and events refer to each other by name in lists, so the shape of a story is invisible.

**Do.**
- Draw flags, tasks, events and the things that set them as a graph in the Story workshop, with what the doctor found unreachable marked.
- Selecting a node opens its editor.

**Done when.**
- Every flag, task and event of each shipped game appears once, with its edges, and an unreachable one is marked.

### Q-18: A game with no battles

- milestone: M9
- labels: type:feature, type:design, area:content, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `games/`, `templates/`, `docs/handbook/`

**Why.** All three games are creature-collecting adventures, so nothing shows that the reveal and the three views carry a different kind of game.

**Do.**
- Write a fourth small game that is exploration and puzzles only: no species, no encounters, an ending reached by lighting places in an order the views reveal.
- Fix whatever the engine wrongly assumes (a starting party, a battle table) and add a matching skeleton under `templates/`.

**Done when.**
- The game validates, has a whole-game recording in each view, and `coverage` shows the battle features unused without a warning.

### P-11: Film a recording

- milestone: M9
- labels: type:feature, area:tooling, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/film.mjs`, `tools/frontier.mjs`, `tools/png.mjs`

**Why.** A recording replays only in the engine. A creator who wants to show their game has no moving picture to share.

**Do.**
- Add `node tools/frontier.mjs film <game> <recording> [--view] [--from --to]`: replay and write an animated PNG (and a strip of stills), deterministic, with the repository's own encoder.
- Use it for the site's game cards.

**Done when.**
- The same recording gives the same file twice, and each game card on the site moves.

### F-18: A generated reference for the engine

- milestone: M9
- labels: type:infra, area:docs, size:S
- blocked-by: X-08
- parallel-safe: yes
- owns: `tools/api-docs.mjs`, `docs/API.md`, `tools/check.mjs`

**Why.** What the engine exports is described by hand in one table; signatures and stability live nowhere a reader can find them.

**Do.**
- Generate `docs/API.md` from `src/engine/index.ts`: each export, its signature, its one-line comment, stable or experimental.
- Add a gate check that the file matches the source.

**Done when.**
- `docs/API.md` lists every export and the gate fails when it is stale.

### Q-19: Every problem says how to fix it

- milestone: M9
- labels: type:feature, area:content, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/content/project.ts`, `src/studio/problems.ts`, `docs/PROJECT_FORMAT.md`

**Why.** The validator reports what is wrong and where, but not what to do, and the studio's panel does not lead to the place to fix it.

**Do.**
- Give each kind of problem a code, a one-sentence remedy and a link into the format document; print them in the command line and the panel.
- Make a problem in the panel open the workshop and the field it names.

**Done when.**
- Every problem kind has a remedy, held by a test that enumerates them, and clicking one in the studio lands on its field.

### Q-20: A guided first game inside the studio

- milestone: M9
- labels: type:feature, area:studio, size:M
- blocked-by: S-18
- parallel-safe: yes
- owns: `src/studio/guide/`, `docs/handbook/tutorial.md`

**Why.** The tutorial is a page to read beside the studio. A newcomer should be walked through it in place.

**Do.**
- Add a guide panel that follows the tutorial step by step, checks each step against the project (a map painted, a creature added, a task finished in the Playtest) and points at the control to use.
- Keep the handbook page as the same text.

**Done when.**
- A newcomer finishes the first-route tutorial without leaving the studio, and each step's check is a tested function.

### F-19: A faster gate

- milestone: M9
- labels: type:infra, area:tooling, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/check.mjs`, `tests/manuscripts.test.ts`, `tools/manuscripts/figures.mjs`

**Why.** The gate takes several minutes, much of it drawing the manuscripts' figures more than once and replaying whole games one at a time.

**Do.**
- Draw the figures once per run and share them between the tests that need them; run independent checks in parallel worker processes.
- Print the time of each check and keep the total in `docs/TESTING.md` as a budget.

**Done when.**
- The gate reports per-check times and its total falls by at least half on the same machine.

### Q-21: Polish the handbook's pictures

- milestone: M9
- labels: type:design, area:docs, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/manuscripts/art-handbook*.mjs`, `docs/manuscript/Frontier_Studio_Handbook/`

**Why.** The three-ways plate is the plainest opening page, several chapter vignettes are lightly detailed, and the cast's faces read only as silhouettes.

**Do.**
- Rework the three-ways plate and the vignettes for the stair, the ferry deck, the wall of maps and the card; give each creature a second pose.
- Look at every page of the rendered book at full size and note what was changed.

**Done when.**
- Each named picture has been redrawn and the book re-rendered, with no page overflowing.

### Q-22: A contributor's way in

- milestone: M9
- labels: type:infra, area:docs, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `docs/CONTRIBUTING.md`, `AGENTS.md`, `docs/README.md`

**Why.** The rules for working here are written for an agent that already knows the repository. A person arriving has no short path from clone to first merged change.

**Do.**
- Write `docs/CONTRIBUTING.md`: clone to gate in five commands, how to pick an issue, the shape of a change, how to record golden frames and recordings, how to render the manuscripts.
- Link it from the README and keep `AGENTS.md` as the owner of the rules.

**Done when.**
- A fresh clone reaches a green gate by following the page alone, tried on a clean checkout.

### F-20: Doors in the digest

- milestone: M9
- labels: type:infra, area:sim, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/sim/replay.ts`, `src/sim/state.ts`, `docs/TESTING.md`

**Why.** Whether a door on the current map is open is saved and drawn, but the state digest leaves it out, so two games that differ only in an open door replay to the same digest and a regression in doors could pass every recording.

**Do.**
- Add the open doors of the current map to the digest for a new recording format, as F-15 did for the party, keeping older formats' digests unchanged.
- Say in `docs/TESTING.md` what the digest covers.

**Done when.**
- A test shows two states that differ only in one open door give different digests in the new format and the same digest in every older one.
- Every stored recording still replays to its stored digest.

### S-22: The Playtest reads its own Settings rows

- milestone: M9
- labels: type:feature, area:studio, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/studio/playtest/`, `docs/handbook/playtest.md`, `docs/handbook/settings.md`

**Why.** The Playtest's Settings screen shows Prompt, Ground display and Hints rows, and changing them does nothing in the Playtest, so a creator cannot preview what a player turning them off will see.

**Do.**
- Make the Playtest draw the prompt and the ground display (compass, corner map, region name) by the studio's settings, as the exported player does, and show the first minute's hints when Hints asks for them.
- Correct the handbook pages that say the rows change nothing.

**Done when.**
- A stand-in page test turns each row off and on in the Playtest and sees the frame change accordingly, and the default frame is byte for byte what it was.

### P-12: Looking up and down on touch and from the keys

- milestone: M9
- labels: type:feature, area:firstperson, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/input/touch.ts`, `src/input/keyboard.ts`, `src/input/bindings.ts`, `docs/handbook/controls.md`

**Why.** First person looks up and down with the mouse and a pad's right stick, but a phone has no way to look up or down and no key does it, so a player without a mouse or pad cannot see the top of a tall wall.

**Do.**
- Give touch a vertical look (the right half of the screen dragged up and down, as it is dragged sideways to turn), and give the keyboard two bindable keys that tilt the view, listed in the key list.
- Keep pitch out of recordings, saves and the digest, as it is today.

**Done when.**
- Tests drive a touch drag and the two keys and see the pitch change within its limits, and a recording made with them replays to the same digest as one made without.

### W-12: Heights in the Playtest's overlays and in a challenger's sight

- milestone: M9
- labels: type:feature, area:world, size:M, ready
- blocked-by: none
- parallel-safe: yes
- owns: `src/studio/playtest/`, `src/sim/challengers.ts`, `docs/PROJECT_FORMAT.md`

**Why.** The Playtest's collision and sight overlays draw a map as if it were flat, and a challenger sees the player across a wall that blocks the player's own sight, so a creator cannot trust either on a map with heights.

**Do.**
- Draw ground levels and wall heights in the Playtest's overlays as the map workshop does.
- Make a challenger's line of sight stop where the player's would, using the same height rule; record the choice in `docs/DECISIONS.md`.

**Done when.**
- A test shows a challenger behind a two-tile wall does not see the player, and one with a clear line does.
- Every stored recording still replays to its stored digest (no shipped challenger stands behind a wall), or the ones that change are regenerated and named.

### F-21: The gate inside its budget

- milestone: M9
- labels: type:infra, area:tooling, size:S, ready
- blocked-by: none
- parallel-safe: yes
- owns: `tools/check.mjs`, `tests/single-writer.test.ts`, `docs/TESTING.md`

**Why.** The gate's budget is sixty seconds and it now takes from seventy seconds on an idle machine to several minutes on a busy one, mostly in a few slow test files, so it is run less often than it should be.

**Do.**
- Measure each test file's time, and speed up or split the slowest (the frozen-state drawing, the manuscripts' figures, the playthrough replays) without dropping what they prove.

**Done when.**
- The gate's `total` line is under its budget on an idle machine of the kind `docs/TESTING.md` names, with the measured times of the slowest files before and after in the change.

# Decisions

This document owns the choices that shape Frontier Studio and the reason for each. It does not describe how the parts work: [ARCHITECTURE.md](ARCHITECTURE.md) gives the structure, [REVEAL.md](REVEAL.md) and [RULES.md](RULES.md) give the numbers, and [../AGENTS.md](../AGENTS.md) gives the working rules that follow from these choices. Keys such as D-02 are backlog entries ([BACKLOG.md](BACKLOG.md)).

## Settled

### One simulation, three views

The game is simulated once. Top-down, chase and first person are three functions that draw the same state ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)). The alternative, a mode for each with its own movement and rules, would let the views drift apart and would multiply every feature. Consequences: positions are continuous numbers on a tile grid; a view may never change the state; anything true in one view is true in the others. `tests/parity.test.ts` holds the views to this.

### The reveal is a single pure function

Exploration is one number per tile, and one function maps it to appearance for every view, sprite, menu and sound. The alternative, per-view effects, would make the central idea of the game inconsistent. Consequences: views cannot add their own ramps; the curves are tested for order and direction; tuning happens in one place.

### Sight is capped; colour beyond one hue is earned

Walking past a place brings it to full detail and its signature colour and no further. The rest is reached by deeds. This keeps the full spectrum meaningful through a whole game instead of being used up by walking around.

### Presentation settings are not part of the game state

Comfort (field of view, turn speed, head bob, a fixed horizon), reduced motion, high contrast and stage marks change what a view draws, or scale input before it becomes an intent. None is stored in the state, a save or the replay digest, and the defaults leave the picture exactly as it is, so the golden frames do not depend on them. Turn speed is the one that reaches the simulation, through the turn in the intent, so a recording made at another speed stores the scaled turns ([AGENTS.md](../AGENTS.md)).

### Text is translated when it is shown

Player-visible text lives in the project in its default language, and string tables for other languages override it by key. Translation happens at the moment text is displayed, never in the simulation, so recordings and digests are the same in every language. The engine's own interface words follow the same rule: the engine ships English and Spanish, and a game supplies them for any other language in that language's string table under the interface keys, overriding the built-in ones key by key (Q-08). The alternative, a built-in table for every language an example game happens to ship, would put each game's languages into the engine; the studio names no game, so a game carries its own words and the validator names what it lacks.

### Music is data in the region, in the score's own notation (Q-10)

A region's optional `music` sits in the region itself (a map file's `regions[n]` and a generated world's `world.regions[n]`), next to the hue and the palette it belongs with. It is written in the notation the engine's own score uses (voices of notes in beats, a wave, a volume, an envelope), so the audio layer needs no second path for it, and it carries a tempo and an optional scale that the validator checks every pitched note against. It is presentation, as the hue-and-palette fields are not: nothing in the simulation, a recording or a save reads it, so it needs no format number and no recording changes. The alternatives were a separate music file for each game, which would put a place and its tune in two files, and a hue-derived generator of tunes, which would give authors no say. Playing it reuses the engine as it is: the region's tune replaces the built-in one at the point the engine chooses a tune, so the cross-fade, the loop and the reveal's voice limit and filter apply to any music with no new rule. A region with no `music` plays the built-in tune for its place in the list, as before; the built-in tune is chosen by the region's number, not by its hue, and that stays so. Regions are looked up in the map the player is in when a region is entered, because a region number means a different region on each map.

### A species' sprite is an atlas sprite (C-11)

A species may name one sprite of a tileset's atlas, `species[].sprite`, and the sprite's `south` cells are its front and its `north` cells its back, one cell for each frame. It is the sprite a person on a map already is: the same atlas, the same cell lists, the same checks, the same tools, so the Art workshop, the exporter, the provenance gate and every loader already handle it, and the one new rule is that the id must be a sprite an atlas describes. The alternatives were a separate art file for each species, which would add a file to the loaders, the exporter, the provenance records and the folder a game ships, and an image field on the species, which would have to be a second atlas format with its own cells. The consequences are that a creature's picture shares its atlas with the tiles of its game (the creature workshop adds rows of cells when the image is full, up to the largest an atlas may be, `blankImage` in `src/studio/art/model.ts`), that the species' sprite and a map entity may be the same sprite, so a creature standing on a map is drawn by the three views from the picture that is drawn in a battle, and that a creature draws at the atlas' cell size, scaled to the size each screen asks for (`src/render/creature.ts`). The art is found through the maps the project loads, all of them, so it does not depend on where the player stands. A species with no sprite keeps the generated placeholder exactly as before, and a species not yet met is drawn in gray whatever its art. Nothing in the simulation, a recording or a save reads the field, so it needs no format number and no recording or golden frame changes. A species' frames are not played: the screens draw its first frame, and a second frame is there for a map entity and for a creator who draws a step.

### TypeScript with no build step and no runtime dependencies

Source is TypeScript restricted to syntax Node can strip. Node runs the tests directly and the development server strips types on the way to the browser. The engine imports nothing from outside. The alternative, a bundler and a framework, buys little for a canvas game and adds an install step to every agent run. Consequences: no `enum`, `namespace` or parameter properties; imports carry the `.ts` ending; the only installed packages are development-only: the type checker, Node's type declarations, and `pako` with its types, which `tests/support/png.ts` uses to encode PNGs so that the bytes of the stored golden frames and art do not change between Node builds (`package.json`).

### The step's own maths

The step used `Math.sin`, `Math.cos`, `Math.atan2` and `Math.hypot`, which the language allows to differ in the last bit between engines, so a recording was certain to replay only where it was made. `src/core/trig.ts` holds a sine, cosine, arctangent and length built from operations the language fixes exactly (addition, multiplication, division, square root, rounding), with their error stated in the file (within 2e-16 for sine and cosine, 2e-15 for arctangent), exact on the four axes and at zero turn, and `src/sim`, `src/world` and `src/rules` call those. The alternative, a lookup table, was not taken: a polynomial after a range reduction is smaller and has no step size to choose. Views may keep the built-ins, since a picture is not compared across engines to the last bit; `tests/render-fast.test.ts` holds any copy of a simulation function a view keeps to the same functions. A gate check (`tests/determinism.test.ts`) fails on any transcendental `Math` call or fractional power in those layers, and replays every game's whole-game recordings with the built-ins swapped for slightly wrong ones. Recordings of format 1 and 2 were made with the built-ins and keep replaying with them (`withBuiltinMath`), on the engine that made them ([TESTING.md](TESTING.md#recordings)); format 3 is the first with the promise.

### The CPU renderers are the reference

All three views are plain code drawing into a byte buffer. They run in Node, so tests can look at real frames. A faster renderer may replace them on screen but must match them.

### Local CI only

The gate runs on a clean export of a commit, from a push hook. Nothing depends on hosted runners, and no GitHub Actions workflow is added.

### Allow-list for assets

Originality of assets is enforced by requiring a provenance record for every asset, not by scanning for forbidden names. The manuscripts' text, which has no records, is checked against a list of digests of such names instead. See [ORIGINALITY.md](ORIGINALITY.md).

### The screen may use WebGL2; the CPU views stay the reference (D-02)

A WebGL2 renderer may draw the screen, with the reveal as a shader generated from the same tuning. One exists for the top-down ground, opt-in through the "GPU ground" Settings row, off by default ([GL.md](GL.md)); chase and first person have none. The CPU views remain the tested reference and the fallback. On the bench scene they meet their frame budgets at the shipped sizes and at twice that, but that scene is the cheapest field the views meet, and partly explored ground can cost more than the budget at shipped sizes ([PERFORMANCE.md](PERFORMANCE.md)), which leaves little room for larger frames or heavier effects. A GPU frame matches the reference when, on every golden scene, at least 99.5% of pixels differ by no more than 2 in 255 on each channel and no pixel differs by more than 16.

### Tile steps from above, free movement on the ground (D-03)

Positions stay continuous in the simulation. The top-down controller turns a key press into a walk to the next tile centre; the two ground views, chase and first person, move freely. All produce the same intents. Switching to a ground view mid-step hands over control at once, from wherever the player is. Switching to top-down first walks the player to the nearest open tile centre, then takes input.

### A step up is one level, and the eye does not glide (P-10)

A walker can step up one ground level (half a tile) and down two; two or more up is a cliff (`canStepTo`, `HEIGHTS.maxRise` and `HEIGHTS.maxDrop` in `src/world/heights.ts`). Stairs and ledges of one level need no warp. The view does not follow the player up smoothly: the eye height comes from the tile the player stands on, so it moves half a tile when the centre crosses the tile edge. A glide would need the views to remember the previous height, which is state a view must not keep and would make the three views, the replay and the golden frames depend on how long the player took to climb. Reading the height from the tile keeps the eye a pure function of the state, as the chase camera is. The rule is in [PROJECT_FORMAT.md](PROJECT_FORMAT.md), "Heights".

### A challenger's eye is the player's eye (W-12)

A challenger's line of sight stops at a solid tile or a blocking entity, as it did, and now also where `stopsSight` (`src/world/heights.ts`) says an eye on the challenger's own ground would be stopped, the rule the player's sight uses. The alternative, a separate rule for challengers, would let a creator build a wall that hides the player from their own view yet not from a person who battles on sight, so the two could not both be trusted on a map with heights. The eye is the challenger's, not the player's: a challenger on low ground cannot see a player past a ledge the player's view would clear, and the reverse for one standing high, which is what standing there means. A map with neither height layer is untouched, and so are the recordings: no shipped challenger stands behind a wall or a cliff.

### A battle is the same battle in every view (D-04)

Battles are turn-based and resolved by one set of rules. From above they use a flat screen; on the ground they are staged where the encounter happened, with the camera framing both sides: the player's eyes in first person, the chase camera in chase. There is no separate real-time combat. Switching views during a battle changes only the staging; the battle state is untouched.

### The chase camera is a pure function of the player's state

The chase view's camera is computed from the player's position and facing alone, with a boom that stops short of walls, and keeps no state of its own: no lag, no sway, no smoothing over time. Consequences: a replay and a live game draw the same picture for the same state, and a golden frame is named by a place and a facing; smoothness comes from measuring the boom along a fan of lines rather than from history; the camera comes all the way in to first person's when backed against a wall; a test draws both and compares ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)).

### A game is a folder, and the studio names none

A game is a folder under `games/` and nothing in `src/` or `tools/` names one; a tool takes a game on its command line and the one default is `studio.json`. Consequences: one command line operates any folder; a game can be forked, tested, exported and played on its own; `tests/games.test.ts` fails a tool that names a game ([COMPOSING.md](COMPOSING.md), [../games/README.md](../games/README.md)).

### Elements are hues (D-05)

Creatures and moves carry a hue, or none. Advantage is the function `effectiveness` in `src/rules/elements.ts`: the strongest blow is against a hue a quarter of the wheel behind the attack's own, the weakest against one a quarter ahead, and an achromatic creature or move is always even. The multipliers are in [RULES.md](RULES.md).

### Static web export first (D-06)

A game is exported as a folder of static files that any web server can host and that plays offline once loaded. That is the only supported target. No browser engine is bundled: `tools/package/` turns an export into a folder that opens by double-click in the browser already installed, and [EXPORT.md](EXPORT.md) says how a creator wraps the same folder in a third-party shell. Exports of every game can also be put together as one public static site that plays from a link ([EXPORT.md](EXPORT.md)).

### Deeds (D-07)

Three deeds raise exploration past the sight cap. Standing on a beacon raises a wide circle around it toward full for as long as the player stays. The first capture of a species opens a small circle where it happened by a quarter. Finishing a region's task sets the whole region to full. So a region gleams around its beacons early, and gleams everywhere only when its task is done. The radii and amounts are in [REVEAL.md](REVEAL.md).

### Publishing is an ordinary push of static files

The public site is plain static files built by `frontier site` ([EXPORT.md](EXPORT.md), "A public site"), and publishing it is an ordinary, never forced, push of one more commit to a `gh-pages` branch. The tool never contacts GitHub, and nothing here depends on a hosted runner (see Local CI only).

### One permissive licence for everything (D-01)

The whole repository is under the Apache License 2.0: the studio, the engine, the tools, the documents, and the games, art, text and data under `games/` and `templates/` ([LICENSE](../LICENSE), [NOTICE](../NOTICE)). The owner asked for the terms that best allow forks, including proprietary ones. A permissive licence does that; this one also grants patent rights explicitly and asks only that the licence and notice travel with what is passed on and that changes are stated. One licence for code and content means a forked game has no second set of terms to reconcile. A game made with the studio belongs to its maker: only the engine files it ships carry these terms, and the exporter writes them into the game's credits.

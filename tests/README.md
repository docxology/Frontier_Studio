# tests

The test suite, run by `npm test` (`node --test "tests/*.test.ts"`) and as one check of the gate. Node runs the TypeScript directly. What each kind of test protects, the golden frames and the recordings are explained in [docs/TESTING.md](../docs/TESTING.md); the tools that record them are in [docs/CLI.md](../docs/CLI.md). Only files named `*.test.ts` directly in this folder run; the folders below hold what they share.

| File | What it checks |
|------|----------------|
| `access.test.ts` | Reveal without colour vision: stage marks, thinned mist, colour-vision simulations, hue separation. |
| `art-folder.test.ts` | Art in a project folder: the files a project needs, opening them, what Save writes, a round trip. |
| `art.test.ts` | The art workshop's model: cell-limited pixel operations, palettes, atlases, the reveal preview. |
| `atlas.test.ts` | Drawn tile art: PNG reading and writing, auto-tiling, the sampler, the starter tileset. |
| `audio.reveal.test.ts` | Sound never falls as exploration rises; the ends of the sound ramp. |
| `audio.test.ts` | Notes and cues expand to scheduled notes; the engine on a fake context (mute, region cross-fade, rate limits); offline cue measurement; the hookup. |
| `battle-items.test.ts` | Bag items as a battle action: the rule, the resolver, spending the item, the recording code, the Bag entry. |
| `battle-screen.test.ts` | The battle screen's presentation machine, its menus, layout and picture. |
| `battle.test.ts` | The pure battle resolver: determinism, turn order, damage and hue advantage, stage changes, misses, uses running out, experience. |
| `battle3d.test.ts` | A battle staged on the ground in first person: same events and digest, the staged frame. |
| `battles.test.ts` | Battles inside the simulation: how one begins, the world standing still, each outcome, saves and recordings. |
| `billboard.test.ts` | First-person boards, ceilings over roofed tiles, a sky per region, on real frames. |
| `camera.test.ts` | The top-down camera: clamped at map edges, centred on a small map, whole-number window scale. |
| `capture.test.ts` | Attune odds and outcomes: monotone in weakness, hue accord and knowledge; seeded; refused in a challenger battle. |
| `challengers.test.ts` | Challengers: sight line, the before text, the battle request, the defeat flag, the after text. |
| `cli.test.ts` | `tools/frontier.mjs` run as a child process against the starter. |
| `comfort.test.ts` | First-person comfort settings: field of view, turn speed, head bob, fixed horizon; defaults change nothing. |
| `commands.test.ts` | The undo and redo stack, its builders and keys. |
| `completions.test.ts` | Challenger and item text in string tables, strings through Open and Save, the player's language choice, species references in maps. |
| `creature.test.ts` | The creature fields of the project format, derived stats, experience and levelling, variation from the seed. |
| `creatures.test.ts` | The Creatures workshop's model and placeholder picture. |
| `deeds.test.ts` | Deeds: a beacon, a capture and a task through the one path that raises exploration. |
| `detail.test.ts` | Detail without popping: neighbouring levels, continuous across a boundary in both views, blend or dither by project. |
| `diagnostics.test.ts` | The bounded error list and the global handlers that fill it. |
| `encounters-workshop.test.ts` | The Encounters workshop's model: commands, odds, coverage, warnings, the seeded walk. |
| `encounters.test.ts` | Encounter rolls: frequencies match weights, step chance, determinism. |
| `entities.test.ts` | Entities in map files: validation paths, interaction, drawing through the reveal, saves. |
| `events.test.ts` | The event bus: order, subscriptions, and stage crossings once per tile and stage. |
| `export.test.ts` | The export: reachable modules, no studio or app code, provenance, determinism, the exported game boots. |
| `field.test.ts` | The exploration sampler: exact at tile centres, continuous between, used by both views. |
| `figures.test.ts` | Figure sprites: facing, walk frame, the reveal, sorting by the feet, tall tiles. |
| `generators.test.ts` | The generator registry and its validation. |
| `golden.test.ts` | Stored frames and digests in `tests/golden/` against fresh renders. |
| `growth.test.ts` | Levelling across levels, change of form, items, the bag screen. |
| `handbook.test.ts` | The handbook against the code: the tutorial project, its steps, the pages it promises. |
| `heights.test.ts` | Wall heights and ground levels: sight over fences, ledges and cliffs, walking, relief from above. |
| `hud.test.ts` | The first-person heads-up display: gray in unknown ground, read-only. |
| `input.test.ts` | Dead zones, merging devices, mouse look, the gamepad, sprint. |
| `interact.test.ts` | One definition of the target: both views agree, reach, blockers, the reticle and prompt. |
| `interface-input.test.ts` | Interface actions from keyboard, gamepad and touch, pulses, and `routeUi`. |
| `knowledge.test.ts` | A sprite from gray to one hue to full colour with knowledge. |
| `map-model.test.ts` | The map editor's model: every action is a command and undoes exactly. |
| `map-view.test.ts` | Where the map sits on the canvas and what the editor draws. |
| `map-workshop.test.ts` | The map workshop's page code driven through a stand-in page. |
| `map.test.ts` | The map file: run-length rows, decode and encode, validation. |
| `meetable.test.ts` | The warning for species no one can meet. |
| `menu.test.ts` | The menu stack, cursor, held keys and overlay on both views. |
| `metal.test.ts` | The metallic stage: sheen by kind, highlights only add light. |
| `mist.test.ts` | Drifting mist: none where clear, deterministic, bounded. |
| `moments.test.ts` | Stage-change pulses: earned by crossings, rate-limited, drawn only over their own pixels. |
| `moves-workshop.test.ts` | The Moves workshop's model: edits as commands, the hue chart, boot. |
| `new-project.test.ts` | `tools/new-project.mjs` and its templates. |
| `opponent.test.ts` | The opponent policy: never illegal, every skill pairing finishes, each skill's habits. |
| `package.test.ts` | The desktop folder: the bundler and the single-file game run in Node against a stand-in for the browser. |
| `parity.test.ts` | The two views show one world: sight set, reveal stages, pixels, collision, targeting, digest, over seeded random states. |
| `party.test.ts` | Party, storage, species knowledge, their screens, saving, the starting party. |
| `playtest-story.test.ts` | The playtest's Story and Battle tools. |
| `playtest-tools.test.ts` | The playtest's overlays and tools on real frames and games. |
| `problems.test.ts` | The validation panel's routing, warnings and grouping. |
| `project-folder.test.ts` | Opening a project folder: needed files, assembling, what Save writes. |
| `project.test.ts` | Migration of older project formats. |
| `regions.test.ts` | Soft region borders on the hue wheel. |
| `render-fast.test.ts` | Fast render paths equal slow reference copies, byte for byte, on random input. |
| `replay.test.ts` | Committed recordings replay to their stored digests. |
| `rest.test.ts` | The rest point, the `rest` step, recovery after a lost battle, saves carrying it. |
| `reveal-order.test.ts` | The order in which a region's hues open and the mist tint. |
| `reveal-project.test.ts` | The optional `reveal` field of a project. |
| `reveal-workshop.test.ts` | The Regions and reveal workshop: edits, refused tunings, curves, the scrubber's game. |
| `reveal.test.ts` | The reveal contract's invariants: monotone ramps, fixed ends. |
| `save.test.ts` | Saving and loading a game as plain values. |
| `script.test.ts` | Conditions, steps, triggers and the running of scripts. |
| `settings.test.ts` | Key bindings and the settings store with a fake storage. |
| `sight.test.ts` | Symmetric sight: walls block, water does not. |
| `storage.test.ts` | Saved games in storage: slots, autosave, export and import, migration, every failure. |
| `story-workshop.test.ts` | The Dialogue and events workshop's model, cross-references and step forms. |
| `strings.test.ts` | Languages: keys, tables, stale and missing keys, interface words, accented letters, a Spanish game. |
| `studio.test.ts` | The project store, its file round trip and the workshop registry. |
| `text.test.ts` | The font, word wrapping and the dialogue box without a browser. |
| `toolchain.test.ts` | The Node version and toolchain pin checks. |
| `touch.test.ts` | Touch zones, floating pad, look drag. |
| `transition.test.ts` | The switch between views: deterministic, presentation only, never invents a pixel. |
| `views.test.ts` | Both views, drawn without a browser, held to the same promises. |
| `walk.test.ts` | Tile-to-tile walking from above. |
| `warps.test.ts` | Several maps joined by warps: each map keeps its exploration, only walking onto a warp switches maps. |
| `world.test.ts` | The sight cap, monotone exploration, booting and determinism. |
| `worldmap.test.ts` | The world map through the reveal: gray when unexplored. |
| `reveal.golden.json` | Stored `reveal(e)` at 101 points and `applyReveal` on fixed colours; `node tools/reveal-golden.mjs --record` rewrites it. |
| `golden/digests.json`, `golden/*.png` | The digests and PNGs of the fixed golden frames of both views. |
| `golden/scenes.ts`, `golden/reveal-table.ts` | The fixed scenes and how a frame becomes a digest and PNG; the table behind `reveal.golden.json`. |
| `support/project.ts` | Reading and booting a project from disk for tests and tools. |
| `support/png.ts` | PNG reading and writing with `node:zlib` alone. |
| `support/fakedom.ts` | Just enough of a page for a workshop's `mount` to run in Node. |
| `support/starter-v1.json` | A stored version-1 starter project, for the migration tests. |

## Before you change it

- Tests use real frames, real games booted from `projects/starter/` and real files; the layers under test are headless, so nothing needs a browser. Browser-only code is reached through stand-ins from `support/`.
- A change to behaviour on purpose fails `replay.test.ts` until `node tools/rerecord.mjs` re-stamps the recordings; a change to a view or the reveal fails `golden.test.ts` and the reveal table until they are re-recorded.

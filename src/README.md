# src

The engine and the studio, as one folder per layer. This guide says how the layers fit together and where each one is documented. It does not explain the design (that is [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md)), the reveal ([docs/REVEAL.md](../docs/REVEAL.md)) or the project format ([docs/PROJECT_FORMAT.md](../docs/PROJECT_FORMAT.md)).

## The layers

Each folder is a layer, and each has its own guide with a table of its files. The import rule for every layer is in `tools/boundaries.mjs`; each guide repeats its own line of it.

| Layer | What it is for |
|-------|----------------|
| [core](core/README.md) | Maths, seeded randomness, colour conversion, text-key grammar. |
| [reveal](reveal/README.md) | The contract that turns exploration into appearance, and what hangs off it (mist, detail, sheen, colour order, accessibility). |
| [world](world/README.md) | Tiles, maps, regions, the exploration field, sight, heights, warps, deeds, generators. |
| [rules](rules/README.md) | Creatures, battles, capture, growth, items, parties as pure functions. |
| [content](content/README.md) | The project and map formats, scripts as data, string tables, validation, migration. |
| [sim](sim/README.md) | Game state, intents, the fixed step, events, scripts, battles, saves, recordings. |
| [render](render/README.md) | The three views (top-down, chase, first person), the battle picture, text, the heads-up display, camera and overlays. |
| [gl](gl/README.md) | An opt-in WebGL2 drawing of the top-down ground that falls back to the reference, and the measure it is held to. |
| [ui](ui/README.md) | Dialogue, menus, the battle screen's presentation and the interface words. |
| [input](input/README.md) | Keyboard, pointer, gamepad and touch reduced to an intent and interface actions. |
| [settings](settings/README.md) | The settings store the studio page and the exported player both use. |
| [audio](audio/README.md) | Sound and music as data, and the engine that plays them from events. |
| [runtime](runtime/README.md) | Booting a project into a game; saved games in storage. |
| [engine](engine/README.md) | The supported surface for using the engine without the studio: one module that re-exports boot, step, draw, record and replay. |
| [web](web/README.md) | Image decoding and fetching that only a browser can do. |
| [player](player/README.md) | The page an exported game runs. |
| [studio](studio/README.md) | The workshops that edit a project, and the open-project store. |
| [app](app/README.md) | The studio page: settings, diagnostics, and the wiring. |

## Rules that hold in every layer

- Layers import only what `tools/boundaries.mjs` lists for them. The layers marked headless there (`core`, `reveal`, `world`, `rules`, `content`, `sim`, `render`, `gl`, `ui`, `settings`, `runtime`, `engine`) must not name a browser global, so the tests can drive them in Node. The other layers take the browser objects they need as parameters or are the browser-facing edge.
- No outside dependencies. Every import is relative and names its file with the `.ts` ending.
- Only erasable TypeScript: no `enum`, no `namespace`, no constructor parameter properties. Node and `tools/build.mjs` strip types and nothing else.
- Write each `import` and `export ... from` statement on one line. The layer gate (`tools/boundaries.mjs`) and the export walk (`tools/export.mjs`) read imports line by line, so a statement split across lines is invisible to both: the gate does not check it and the export may leave its target out. The desktop bundler (`tools/package/bundle.mjs`) wants each `import` to start its line. Modules the exported game reaches must follow this strictly.
- Game outcomes use `createRng` from `src/core/rng.ts`. `Math.random` is never called here.
- Failures are loud: no empty `catch`, no silent fallback.

## Where a change goes

A fact about the world belongs in `sim`, `world` or `rules`, never in one view. Anything drawn goes through `reveal()` and `applyReveal()`. A change to how the simulation behaves makes the committed recordings fail, and a change to a view or the reveal makes the golden frames fail; [tests/README.md](../tests/README.md) and [tools/README.md](../tools/README.md) say how each is re-recorded.

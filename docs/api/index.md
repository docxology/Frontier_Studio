# API index — Frontier Studio

| Area | Source | Reference |
| --- | --- | --- |
| Core engine and rules | `src/core/`, `src/engine/`, `src/rules/` | [../API.md](../API.md) |
| Simulation and world generation | `src/sim/`, `src/world/` | [../API.md](../API.md) |
| Rendering and views | `src/render/`, `src/ui/`, `src/web/` | [../API.md](../API.md) |
| Studio and player | `src/studio/`, `src/player/`, `src/audio/`, `src/settings/` | [../API.md](../API.md) |
| Content and data | `src/content/`, `src/gl/`, `src/input/`, `src/runtime/`, `src/app/` | [../project.schema.json](../project.schema.json) |
| Command line tools | `tools/` (`build.mjs`, `check.mjs`, `ci.mjs`, `export.mjs`, `new-game.mjs`, `serve.mjs`, `bench.mjs`) | [../SCRIPTS.md](../SCRIPTS.md) |

All modules are plain TypeScript served directly; no transpile step is required.
The test suite under `tests/*.test.ts` exercises the engine and studio flows with
`npm test`.

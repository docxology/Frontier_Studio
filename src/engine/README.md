# src/engine

The engine's supported surface: one module, `index.ts`, that re-exports what a program needs to run a game without the studio. How to use it, with examples a test runs, and where the engine is extended, is [docs/COMPOSING.md](../../docs/COMPOSING.md); the layers it draws on are listed in [src/README.md](../README.md) and the design is in [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

**Imports:** `core`, `reveal`, `world`, `rules`, `content`, `sim`, `render`, `runtime`. Headless. Nothing imports it: the studio and the player use the layers directly, and a program of your own imports this one module.

| File | What it holds |
|------|---------------|
| `index.ts` | Re-exports only: reading and checking a project, booting a game, stepping it with intents, drawing it with a view, recording and replaying it, the reveal, and the world generators. |

## Before you change it

- Add no code here. A function belongs to the layer that owns it; this file only names the ones that are supported, one `export ... from` per line. `tests/composing.test.ts` requires that every export is listed in the table of [docs/COMPOSING.md](../../docs/COMPOSING.md) and that every example there runs.
- A new view, step or generator is exported here when it is meant for programs outside the studio.

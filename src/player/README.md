# src/player

The page an exported game runs: it fetches `./project.json`, the map files, the string tables and the atlas images the project names, boots the project and runs the fixed-step loop. There is no studio and no inspector. What an export contains, and how it is packaged, is in [docs/EXPORT.md](../../docs/EXPORT.md). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `world`, `rules`, `content`, `sim`, `render`, `ui`, `input`, `settings`, `audio`, `runtime`, `web` (everything except `studio` and `app`). Not headless.

| File | What it holds |
|------|---------------|
| `main.ts` | The loop and the wiring: keyboard, pointer look and gamepad merged into one intent; the pause menu and the game's settings (comfort and stage marks read by the views, sound through `audio/hookup.ts`); dialogue boxes for scripts and for recovery after a lost battle; the battle session; the stage-change overlay; the view transition; whole-pixel scaling to the window; any failure shown in the page. |
| `language.ts` | `chooseLanguage`: which language the game starts in. The address `?lang=` wins, then a stored choice, then the browser's languages in order (`es-MX` matches a project's `es`), then the project's default; `languageFromSettings` reads the choice the studio's settings stored. `chooseStart` adds the view and the game's own settings record to that order. |
| `pause.ts` | The pause menu as a controller a Node test can drive: Tab or P opens it, keys and pad levels step it, a blocking screen stops the world, it draws over a finished frame. |
| `settings-env.ts` | What the Settings screen reads and writes: the settings store, and the language in use. |

## Before you change it

- `tools/export.mjs` writes only the modules reachable from `src/player/main.ts`, so nothing from `studio` or `app` can ship, and the gate fails if one does. Every import this file's closure makes must be on one line and name its `.ts` file.
- The player is deliberately smaller than the studio's playtest: it wires no saved games, touch controls, party, bag or index screens or heads-up display, which the playtest wires from `studio/playtest/index.ts`. Adding one here means it ships in every exported game. Its settings are the game's own record, one per game, never the studio's.
- `player.html` at the repository root is the page; the export copies it as `index.html` and points it at `src/player/main.js`.

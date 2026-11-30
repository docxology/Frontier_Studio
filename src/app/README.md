# src/app

The studio page: it picks the game, creates the project store, loads that game's files, mounts the studio shell and holds the settings panel (the store is in [settings](../settings/README.md)) and wires the settings into the page, because `studio` may not import `app`. It is the top layer and the only one that imports everything. Settings and the workshops it mounts are described in [src/studio/README.md](../studio/README.md); the design is in [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md). Layer map: [src/README.md](../README.md).

**Imports:** every other layer. Not headless.

| File | What it holds |
|------|---------------|
| `main.ts` | Fetches `games/index.json` (the list of games the server knows and the default named by `studio.json`, made by `tools/games.mjs`), opens the game named by `?game=<id>` or the index's default, fills the game picker in the header, fetches that game's folder (project, maps, art records when it has an atlas, string tables, atlas images), creates the store, the settings store and the diagnostics, applies reduced motion, contrast and language from settings, and mounts the shell with the workshop list. It also mounts the guide ([studio](../studio/README.md)) in the rail, giving it the Playtest's `__frontier.played()` for the walk. |
| `games.ts` | Which game the page address names (`chooseGame`): the game, or for an id that is not listed a plain sentence and the games there are as links (`gameLinks`, `gameHref`, `gameLabel`). Pure, so it is tested in Node. |
| `newGame.ts`, `newGamePanel.ts` | The new-game wizard behind the picker's last entry: the form, what is wrong with it, the request it makes and its calls to the studio's local server (pure, tested in Node), and the panel that shows it. |
| `settingsPanel.ts` | The settings panel: click an action and press a key to rebind it, toggles for comfort, sound and accessibility. |
| `diagnostics.ts` | A bounded list of what went wrong after boot, the global error and rejection handlers that fill it, and the panel that shows it; `window.__frontierErrors()` returns the list. |

## Before you change it

- A setting that changes the picture or the controls is read by the view or input through options; it never enters the simulation state, the digest or a save.
- The settings store must not throw: blocked or damaged storage falls back to defaults and adds a note the panel shows.
- Keep this layer to wiring. Anything a workshop or a game needs belongs in the layer it fits.

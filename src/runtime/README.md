# src/runtime

Turning a project into a running game, and keeping saved games in browser storage. What the exported game ships is [docs/EXPORT.md](../../docs/EXPORT.md); what a save contains is `sim/save.ts` ([sim](../sim/README.md)). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `world`, `rules`, `content`, `sim`. Headless: files and storage objects are passed in.

| File | What it holds |
|------|---------------|
| `boot.ts` | `bootProject(stored, files)`: migrate, validate everything (project, maps, string tables, reveal tuning), bind art, build the world and the game; throws a `ProjectError` listing every problem. Also `mapNames`, `atlasNames` and the page's atlas hook. |
| `storage.ts` | Saved games: slots per project (`auto`, `1`, `2`, `3`), an autosave every `AUTOSAVE_SECONDS`, export and import as text, migration of old saves. Every failure is a `SaveStorageError` with a sentence a player can read. |
| `pause-env.ts` | `pauseEnv(project, state, tr, act)`: the environments the pause menu's party, bag and index screens are handed (`ui` may not import the rules), reading the live state on every use; every change is a `MenuAction` handed to `act`, so a recording page can record it; `bagEntries`. The Playtest and the exported player both build their menu from it. Also the journal, the storage page, the learn-a-move choice and the Settings Difficulty row (`difficultyChoices`). |
| `start.ts` | Re-exports `applyStart` and `startSeed` from `sim/start.ts` for callers that import them from here. |

## Before you change it

- Booting is the one path from a project to a game: the studio's playtest, the player and the command line (`tools/frontier.mjs`) all call `bootProject`, and booting and replaying both build the world with `sim/load.ts`, so they cannot build different worlds.
- Storage is passed in as an object with `getItem`, `setItem` and `removeItem`, so Node tests drive it with an in-memory one. Keep browser names out of this layer.
- A saved game of an older format must still open: add a step to `SAVE_STEPS` rather than changing what an old save means.

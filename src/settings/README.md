# src/settings

The one settings store that both pages use: the studio page (`app`) and the exported player (`player`). Settings are presentation only, so they never enter the simulation state, a save or the replay digest; the one exception is the turn speed, which scales the turn in the intent before the step (`scaleTurn` in `src/render/comfort.ts`). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `content`, `sim`, `render`, `input`. Headless: storage and the media-query reader are passed in, so Node tests drive it.

| File | What it holds |
|------|---------------|
| `store.ts` | `createSettingsStore`: key bindings, reduced motion, high contrast, stage marks, volume and mute, language, the view a new game starts in, the comfort values (field of view, turn speed, head bob, fixed horizon), the prompt and the ground display, the opt-in GPU ground (`gpuGround`, off), and which of the first minute's hints were shown. Where the record is kept is a parameter: `STORAGE_KEY` is the studio's, one record for every game it opens; `playerSettingsKey(projectId)` is an exported game's, one record for each game. The difficulty a new game starts on (`difficulty`, a preset id or null). |

## Before you change it

- The store must not throw: blocked or damaged storage falls back to defaults and adds a note that the panel (studio) and the Settings screen (player) show.
- A setting that changes the picture or the controls is read by the view or the input through options; it never enters the state, a save or the digest.
- The studio's record is shared by every game it opens; an exported game's is its own. Do not make the player read the studio's key for anything but a first visit's language and view ([EXPORT.md](../../docs/EXPORT.md)).

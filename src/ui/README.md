# src/ui

The in-game interface, drawn over a finished frame and the same in all three views: the dialogue box, the menu stack and its screens, the battle screen's presentation, and the interface's own words in more than one language. It holds no rules; the simulation decides and this layer tells. Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `sim`, `render`. Headless.

| File | What it holds |
|------|---------------|
| `look.ts` | The colours of the dialogue box, the menus and the hints: `DEFAULT_LOOK`, `setLook` (a host calls it with a game's `presentation.palette` when the game opens) and `look()`. |
| `dialogue.ts` | The dialogue box: pages typed out one character at a time, `stepDialogue`, `drawDialogue`. |
| `speech.ts` | A script's `say` as a dialogue box: pages wrapped to the frame and split to fit; `createSpeaker`. |
| `menu.ts` | The menu framework: a stack of screens, each a titled list with a cursor, `stepMenu`, `drawMenu`, held-key repeat. |
| `battle.ts` | The battle screen as a presentation state machine: plays the `battle-turn` events back one at a time, opens the menus for the next choice, builds the `BattleScene` that `render/battle.ts` draws. |
| `battle-session.ts` | The glue between a page's keys and loop and that machine: key handling, device buttons, `shape` (replaces the intent while a battle is on) and `draw` (flat, or staged on the ground in first person). |
| `notices.ts` | `createNotices`: what the game says on its own account (a creature changed form, a lost battle's return, a page's own message) waits in a queue and is shown one box at a time, only when nothing else is being said. Also the first minute's hints: `HINTS`, `createHints` (when each comes and that it is remembered once), `hintText` and `drawHint`, and `createHintWatch` (counts what the hints watch, for the exported player and the Playtest). |
| `device.ts` | `createDeviceTracker`: which device was used last, and `hintWords` / `interactLabel`: what to call its buttons, from the input layer's tables and the page's key bindings; the exported player and the Playtest share it. |
| `announce.ts` | What the game shows, as text for a screen reader: `createAnnouncer` (a source is said when it changes), `describeScreen` and `describeBattle`. The page writes what it returns into its live region. |
| `growth.ts` | The lines told when a creature changes form (`growthLines`): the change and the moves the new form knew at once. |
| `strings.ts` | The interface's own words: built-in English and Spanish tables, `t(key)`, the active language, project string tables (which also supply and override the interface words of any language; `missingInterfaceStrings` names what a declared language lacks), `tr` and `localizeSpeech`, which translate text as it is about to be shown. |
| `screens/journal.ts` | The journal: every task of the game, the open ones first with their hint under the list, the finished ones below. |
| `screens/storage.ts` | The storage screen: a summary of party and storage, a deposit page, and a withdraw page for each stored creature. |
| `screens/pause.ts` | The pause menu (`PAUSE_DESTINATIONS`, `createPauseMenu`). Party, Bag, Index, Journal, Storage, Save and Settings open their screens when the `PauseEnv` supplies them, and a placeholder naming the backlog issue otherwise; World map always opens the placeholder. With `onlyReal` (the exported player) a destination with no real screen is left out. |
| `screens/settings.ts` | The settings screen of the pause menu: view at start, comfort, stage marks, contrast, the prompt and ground display, the GPU ground, the hints, a Keys row (when the page can change keys), language and sound, read and written through a `SettingsEnv` (the player's is built by `player/settings-env.ts`); the step rules for its stepped rows. |
| `screens/save.ts` | The Save screen: save now, and clear the saved game after a second confirm, through a `SaveEnv` (the player's is `player/saves.ts`). |
| `screens/party.ts` | The party screen: one row each with a vigor bar and hue swatch, and a page of stats, moves and party actions. |
| `screens/bag.ts` | The bag: held items with counts, an item page, and use on a party member outside battle. |
| `screens/index.ts` | The index of every species of the project, gray until met, through the reveal. |
| `screens/blob.ts` | `speciesPicture`: a species' own sprite when the project gave it one, else `placeholderBlob`, a deterministic picture grown from the species id; used wherever a species is drawn. |

## Before you change it

- This layer may not import `rules`, `content` or `world`. Screens receive what they need through an `Env` object the page builds (`PartyEnv`, `BagEnv`, `IndexEnv`, `SettingsEnv`, `PauseEnv`); `runtime/pause-env.ts` builds the first three for the studio's playtest (through `studio/playtest/pause-env.ts`) and the exported player alike, and the player builds the settings one in `player/settings-env.ts`.
- Input is a small type of its own (`MenuInput`, `DialogueInput`), edge-detected here. Gamepad and touch reach it as interface actions from [input](../input/README.md).
- The language is a presentation concern: text is translated by key when shown, so recordings and digests never depend on it. A new piece of interface text needs a line in each built-in table, and its first word must be a namespace in `INTERFACE_NAMESPACES` (`src/core/textkeys.ts`), so a project's table may translate it.
- A species with a sprite is drawn from it; any other is drawn as the blob, which stands in. The reveal acts on both, and a species not yet met is drawn in gray.

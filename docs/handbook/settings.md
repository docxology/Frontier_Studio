# Settings

The Settings drawer holds the choices that belong to the person using the studio and to the player of a game, not to the project: keys, comfort in first person, accessibility, the language of the game's text, and sound. This page covers each control, what it changes, where it is kept and which parts of the studio and of an exported game it reaches. It does not cover the project's own text and string tables ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md)), what the reveal does at each stage ([REVEAL.md](../REVEAL.md)) or how to play the Playtest ([playtest.md](playtest.md)).

Settings are not a workshop. The **Settings** button at the right of the header opens a drawer over the page, so opening it moves nothing. **Close** at the top of the drawer, or Escape, shuts it. The drawer opens by itself at start-up when the store has something to tell you (see "Where settings are kept"). The code is `src/settings/store.ts` (the store, shared with the exported player) and `src/app/settingsPanel.ts` (the drawer); the key table is `src/input/bindings.ts`; the first-person comfort numbers are in `src/render/comfort.ts`.

## Keys

Two lists, **Top-down keys** and **First person keys**, one row per action. Each row shows the action's name and a button with its keys.

| View | Actions |
|---|---|
| Top-down | Walk north, Walk south, Walk west, Walk east, Interact |
| First person | Walk forward, Walk back, Strafe left, Strafe right, Turn left, Turn right, Interact |

The defaults are `DEFAULT_BINDINGS` in `src/input/bindings.ts`: W, A, S, D and the arrow keys from above; W and S (and Up and Down) to walk, A and D to strafe, the Left and Right arrows or Q and E to turn in first person; F to interact in both.

To change a key, click the action's button. It reads **Press a key (Esc to cancel)**; press the key you want. The new key replaces all of that action's keys. A line at the top of the drawer reports what happened:

- A key another action of the same view already uses is taken from it, and the line says so. If that would leave the other action with no key, nothing changes and the line says to bind the other action elsewhere first.
- V (switch view) and Escape are reserved and cannot be bound.

**Restore default keys** puts every binding back. Two views can use the same key for different actions, because only one view is on screen at a time.

Some keys are fixed:

| Keys | Do |
|---|---|
| V | Switch between the two views. |
| Shift (left or right) | Sprint. |
| Tab or P | Open the pause menu, and go back one screen inside it. |
| Arrow keys or W, A, S, D | Move in the pause menu and in a battle. |
| Enter, Space or E | Confirm in a menu or a battle, and turn the page of a dialogue box. |
| Escape or Backspace | Go back in a menu or a battle. |

A gamepad and touch controls work without any setting and cannot be remapped. On a standard-mapping pad the left stick and the d-pad walk, the right stick's horizontal axis turns in first person, pressing the left stick or the left bumper sprints, the top face button switches view, A confirms or interacts, B goes back and Start opens the pause menu. The touch controls are a floating pad on the left half of the picture, a look area on the right half in first person (pushing the pad to its edge sprints), a button that switches view, and the buttons **OK**, **Back** and **Menu**. Their code is `src/input/gamepad.ts`, `src/input/touch.ts` and `src/input/interface.ts`.

## Language

The **Language** heading with a **Game language** list appears only when the open project offers more than one language (its `languages` field, with a string table for each other language). The list names each language in its own words, and the code where the studio has no name for it. Choosing one redraws the game's text at once: the open dialogue box, the pause menu, names, region names and the words of the engine's own screens. Nothing in the simulation depends on the language, so recordings and saved games are the same in every language.

The choice is the game's text, not the studio's: the studio's workshops, buttons and this drawer are in English only. The first entry is the project's default language, the one its own text is written in. With no choice made, the game uses the default.

An exported game has no settings drawer; it has a **Settings** screen in its pause menu (Tab or P), described in [EXPORT.md](../EXPORT.md). It chooses its language when it starts, in this order: the `lang` value of the page address (`index.html?lang=es`; kept in the game's settings for later visits when the project has that language), then the language chosen in the game's Settings screen, then one an earlier version remembered, then the studio's saved **Game language** when the page shares the studio's browser storage, then the first of the browser's preferred languages that the project has (`es-MX` matches `es`), then the project's default. The code is `src/player/language.ts`. [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) says how string tables are written and which characters the font can draw.

## First-person comfort

These apply to the first-person view only, and change how it is drawn and how fast the player turns; they never enter the simulation, a recording's digest or a saved game's state.

| Control | Range and default | What it does |
|---|---|---|
| **Field of view** | `FOV_MIN` to `FOV_MAX` degrees (50 to 100), in steps of 1. The default is `DEFAULT_FOV`, about 66.8 degrees, which gives the original picture exactly. | How wide the view is. |
| **Turn speed** | `TURN_MIN` to `TURN_MAX` times (0.25 to 2), in steps of 0.05. Default 1. | Multiplies turning by keys, gamepad and mouse look. A recording stores the turns as they were scaled. |
| **Head bob while walking** | Off. | Lifts and drops the horizon a little with each step, by at most `BOB_HEIGHT` of the frame's height. |
| **Fixed horizon (no bob)** | Off, except that it starts on when the system asks for reduced motion. | Keeps the horizon still, and wins over head bob. |

## Comfort, accessibility and sound

| Control | Default | What it does |
|---|---|---|
| **Reduce motion** | The system's `prefers-reduced-motion`. | The mist keeps its shape but stops drifting, the metallic glint holds still, the move between views is a short cross-fade instead of a tilt, and the pulse that marks a place changing stage becomes a gentle change of brightness. It also stops the studio page's own animations and transitions. |
| **High contrast** | The system's `prefers-contrast: more`. | Thins the mist to 0.45 of its strength at every stage in both views (`THIN_MIST` in `src/reveal/access.ts`), and gives the studio's panels black grounds with white lines. |
| **Stage marks (a pattern for each stage, readable without colour)** | Off. | Lays a pattern over each tile, and each wall face in first person, that differs by stage, so how well a place is known can be read without telling hues apart. The patterns and the way they are checked are in [REVEAL.md](../REVEAL.md). |
| **Master volume** | 1, from 0 to 1 in steps of 0.05. | Volume of the game's sound in the Playtest. |
| **Mute** | Off. | Silences it. |

Sound starts on the first key or pointer input in the page, because a browser allows nothing sooner. Volume and mute follow the setting at once.

Reduce motion, High contrast and Stage marks are accessibility and comfort choices a player should be able to make; a creator should also see the project with them on. The check that does not depend on a setting is the validation panel's warning for neighbouring regions whose hues are hard to tell apart under some ways of seeing, described in [regions.md](regions.md).

## Where settings are kept

All of them are one object in the browser's local storage under the key `frontier-studio.settings.v1`, per browser and per address. The first visit takes **Reduce motion** and **High contrast** from the system and everything else from the defaults.

The store never fails silently. When storage cannot be opened, saved settings are not valid, or a value is out of range, the drawer shows a note at its top, the defaults (or the valid parts) are used, and the drawer opens at start-up so the note is seen. A key that was missing or bound twice in the saved bindings falls back to its default and says which.

## What settings do not reach

- **The exported game.** It keeps its own settings, one record for each game, apart from the studio's: the view at start, comfort, stage marks, language and sound, changed in the Settings screen of its pause menu (Tab or P). It does not read the studio's key bindings, and it has no settings drawer and no saved games (`src/player/main.ts`).
- **The studio's pause menu's Settings entry** (in the Playtest) opens a placeholder. The drawer in the header is the place to change the studio's settings; the exported game's screen is its own.
- **Pictures other than the Playtest's main view.** The Playtest's second view (**Both views side by side**), the Maps workshop's preview, the Regions workshop's scrubber and the Art workshop's strip do not carry comfort or accessibility options, so they show the plain look.

For how the settings are used while playing, see [playtest.md](playtest.md).

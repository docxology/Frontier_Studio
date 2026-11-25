# Playtest

The Playtest workshop runs the open project as a game, in the studio, so you can walk what you have made and watch it reveal itself. It edits nothing in the project. Its code is `src/studio/playtest/`.

Everything on this page was read from that code. None of it was walked through in a browser; `TODO.md` ("Known gaps") lists what nobody has yet tried there.

## What is on the screen

The stage on the left holds the picture, a button that switches the view, and a line naming the view and its keys. The inspector on the right holds, from the top:

- **Reveal here.** The five stage names (unseen, sketch, mono, spectrum, metallic, from `REVEAL_STAGES` in `src/reveal/reveal.ts`), with the current one marked, then seven readings for the tile under the player: the region's name, the exploration value, resolution (texels per tile), mist, saturation, hues open (in degrees of 360) and metallic. These are the five reveal parameters of [REVEAL.md](../REVEAL.md) for the player's tile, so you can see how the exploration value turns into a look.
- **World.** The share of tiles seen to the sketch stage or better, and **Beacons lit** as a count out of the number of regions of the map.
- **The world map.** Every tile of the map in one picture, drawn through the reveal like everything else. It is redrawn a few times a second.
- **Tools.** A collapsed panel, described below.

If the open project has problems the stage says so and shows no game; the list is under the validation button in the header. If the project is valid but cannot be booted, the notice says so and the error is in the banner above the page.

## Walking

| Action | Top-down | First person |
|---|---|---|
| Move | W A S D or the arrow keys | W and S (or Up and Down) walk forward and back, A and D strafe |
| Turn | not used | the arrow keys Left and Right, or Q and E; with the mouse after you click the picture |
| Switch view | V or the button | V or the button |
| Interact | F | F |

These are `DEFAULT_BINDINGS` in `src/input/bindings.ts`. The Settings drawer in the header can remap them. V and Escape cannot be remapped. In first person, clicking the picture asks the browser to capture the pointer for looking around, and Escape releases it. The page also reads a gamepad and has touch controls. The gamepad cannot interact or drive the pause menu, and neither the gamepad nor the touch controls have been used on a real device.

Enter, Space or E closes a dialogue box, or moves it on a page. A sign or person you interact with raises one. When the player enters a tile of an encounter zone and the table's roll succeeds, a wild battle begins when the party has a creature that can fight: Fight, Switch, Run, Attune (capture) and Bag, with the keyboard, a gamepad or the touch buttons. In first person the battle is staged on the ground in front of you; from above it is a flat screen. A lost battle heals the party and returns you to where you last rested. A project with no party gets a line of text, "Something stirs in the grass", instead.

Tab or P opens the pause menu, which stops the world while a blocking screen is open. Its entries are Party, Bag, Index, World map, Save and Settings. Party and Index are real screens; the others open a placeholder that names the work still to do. Tab, P, Escape or Backspace go back. The pause menu does not open while a recording is in progress.

## The game follows your edits

The Playtest watches the open project. When you edit it, in any workshop, it boots again. If the edit leaves the player's tile open, the player stays where they stood, with the same facing, view, clock, exploration and lit beacons. If it cannot (the map changed size, or the player's tile is now solid or held by something that blocks), the game starts from the start tile. A recording or dialogue in progress is dropped. Switching to another workshop leaves the game running but deaf to the keyboard; switching back shows the same game.

A game that is stopped by an error shows a notice with a **Resume** button, and the error goes to the Errors list at the top of the page.

## Saves

The game autosaves every `AUTOSAVE_SECONDS` of play (`src/runtime/storage.ts`) and when the page is hidden, and the autosave is offered back when you open the same project again. There are slots named in `SLOTS` in the same file. There is no on-screen list of saves. They are reached from the browser console:

| Call | Does |
|---|---|
| `__frontier.save(slot)` | Writes the game into a slot. |
| `__frontier.load(slot)` | Replaces the game with a slot's. It throws a sentence when the slot is empty, corrupt or from another world. |
| `__frontier.saves()` | What each slot holds. |
| `__frontier.deleteSave(slot)`, `exportSave(slot)`, `importSave(slot, text)` | Remove, export as text and import a slot. |

## The Tools panel

The Tools panel is for testing, and what it does is not part of the game. Every tool changes the game in a way a recording could not repeat, so while a recording is in progress the tools are switched off, with a sentence saying why.

- **Overlays (top-down only).** Tick any of the names in `OVERLAY_NAMES` in `src/studio/playtest/overlays.ts`:
  - *Collision* tints tiles the player cannot enter red, and tiles opened by a collision override green.
  - *Regions* draws a border in the region's hue where one region meets another, and writes each region's name.
  - *Exploration* writes the exploration value of each tile as two digits, from blue to red.
  - *Sight* tints the tiles sight is raising now.
  - *Entities* outlines each person, sign or item with its id and a line for its facing.
  - *Encounters* tints each zone and writes its number.
  Overlays are drawn after the view and are never part of a saved picture. In first person nothing is drawn.
- **Click on the top-down view to.** Choose what a click on the picture does: nothing; **Teleport there** (refused on a tile the player cannot stand on); **Paint exploration**, with a value from 0 to 1 and a radius in tiles, which you can drag; **Light a beacon**; or **Clear a beacon** (only a beacon tile can be lit or cleared).
- **Whole map.** **Known everywhere** and **Unknown everywhere** set every tile's exploration to 1 or 0. **Light all beacons** and **Clear all beacons**.
- **Views.** **Both views side by side** draws the other view beside the main one. Keys go to the left one.
- **Time.** **Pause**, **1x**, **2x**, **4x** (from `TIME_SCALES` in `tools.ts`), and **Step**, which runs one fixed step while paused.
- **Recording.** **Record** restarts the game from its start and records every step. **Stop** ends it. **Download recording** saves it as `<project id>-recording.json`. **Load and replay** takes a recording file, runs it in the open project and says whether it ended in the digest the file stores. A recording holds the player's movement and interactions. It does not hold menu input or anything you did with the tools, which is why tools are refused while one runs. A recording runs at 1x.
- **Story.** Every flag and counter the project declares, with its value in the running game; change one and the events and tasks waiting on it react as if a script had set it.
- **Battle.** Pick a species and a level and **Start a battle** begins a wild battle at once. Both are off while recording.

`node tools/frontier.mjs play <project> <recording.json>` replays a downloaded recording without the studio ([CLI.md](../CLI.md)).

## The console hooks

The Playtest installs `window.__frontier` so the game can be driven without a visible tab, which matters because a hidden tab stops `requestAnimationFrame`. `step(seconds, intent)`, `toggle()`, `teleport(x, y, angle)`, `info()` and `state` are described in [AGENTS.md](../../AGENTS.md). The tools add `overlay`, `brush`, `timeScale`, `singleStep`, `sideBySide`, `beacon` and `known`. Others are `startRecording`, `stopRecording`, `menu`, `say`, `advance`, `errors`, `audioCheck` and `audioState`. They throw a sentence when the open project has problems, because there is then no game.

## Sound

Sound starts on the first key or pointer input, and follows the exploration under the player through the same reveal tuning: muffled when little is known, open from the Mono stage, with a shimmer at the Metallic stage. [REVEAL.md](../REVEAL.md), "Sound", has the table. No sound has been heard by the people who built it; it has tests only. The Settings drawer (the **Settings** button in the header) has **Master volume** and **Mute**, next to **Reduce motion**, **High contrast** and the key remapping.

## Using it well

- To see the finished look of any place, use **Known everywhere**. To see what a player sees on arrival, use **Unknown everywhere** and walk.
- To audit pacing, turn on the **Exploration** overlay, walk the route, and read off what sight alone gives against what a beacon gives. [Designing for the reveal](designing-for-the-reveal.md) explains why they differ.
- To check a map edit, use **Playtest here** in the [Maps workshop](maps.md); it opens the Playtest with the player standing on the tile you clicked.

# Playtest

The Playtest workshop runs the open project as a game, in the studio, so you can walk what you have made, watch it reveal itself and test it with tools no player has. It edits nothing in the project. This page covers the screen, how the game is played in it, what survives your edits and a reload, saves, and every tool. It does not cover keys and comfort choices ([settings.md](settings.md)), the rules of battles and growth ([RULES.md](../RULES.md)) or the reveal ([REVEAL.md](../REVEAL.md)). The code is `src/studio/playtest/`; the logic of the tools is in `tools.ts` and `overlays.ts` and is tested in Node.

If the open project has problems, the stage says so and shows no game; the list is under the validation button in the header. If the project is valid but cannot be started, the notice says so and the error is in the banner above the page. A game stopped by an error in a step or a view shows a notice with a **Resume** button, and the error goes to the Errors list at the top of the page.

## What is on the screen

The stage on the left holds a notice line, a button that switches the view (it names the next view in the cycle, as in "Switch to chase (V)"), the picture, and a line naming the view and its keys. Each view has its own picture size (`VIEWS` in `src/studio/playtest/index.ts`), drawn at the largest whole-number scale that fits the stage, so pixels stay square.

The inspector on the right holds, from the top:

- **Reveal here.** The five stage names from `REVEAL_STAGES` in `src/reveal/reveal.ts` (unseen, sketch, mono, spectrum, metallic) with the current one marked, then seven readings for the tile under the player: **Region**, **Exploration**, **Resolution** (texels per tile), **Mist**, **Saturation**, **Hues open** (degrees of 360) and **Metallic**. They are the reveal's five parameters for that tile, so you can see how an exploration value becomes a look ([REVEAL.md](../REVEAL.md)).
- **World.** **Tiles seen**, the share of the map's tiles explored to the sketch stage or better, and **Beacons lit**, a count out of the number of regions of the map.
- **The world map.** Every tile of the current map in one picture, drawn through the reveal like everything else and redrawn a few times a second.
- **Tools.** A collapsed panel, described below.

## Playing it

**Moving.** The keys are in [settings.md](settings.md); the defaults are `DEFAULT_BINDINGS` in `src/input/bindings.ts`. The game has three views and two ways of steering: from above, the player walks tile to tile: a press toward a direction the player is not facing turns to face it and does not move, holding it a moment then starts walking, a tap only turns, a held key walks on without stopping between tiles, and releasing finishes the tile. A blocked tile (a wall, a blocking entity, a step up a ledge) is faced and not entered. In the chase view (the camera behind and above the player) and in first person the player moves freely, strafes and turns, with the same keys in both; clicking the picture asks the browser to capture the mouse for looking around, and Escape gives it back. Shift sprints. A gamepad and touch controls work too. The top-down camera follows the player, stops at the map's edges, and shows a smaller map centred.

**Switching view.** There are three views: top-down, chase and first person ([TRIPLE_VIEW.md](../TRIPLE_VIEW.md) draws the difference). V or the button steps through them in that order and back to the start; the number keys 1, 2 and 3 choose top-down, chase and first person directly. A gamepad's switch button and the touch Switch view button step through them. A game that has not begun starts in the view chosen as **Starting view** in the Settings drawer ([settings.md](settings.md)); a game that is resumed keeps the view it was saved in. The move between views is a short tilt, or a cross-fade with **Reduce motion** on. All three views show the same game, and a view never changes the game: a recording made in one view replays the same wherever it is watched. Which view reads a puzzle best is a design choice, and the three games that ship each use it on purpose ([games/README.md](../../games/README.md)).

**Talking and reading.** F (or **OK** on a pad or touch) interacts with what the player faces within about a tile and a half. A person's or sign's words, or what a script says, appear in a dialogue box over the view; Enter, Space or E (or **OK**) closes it, or moves on a page. A prompt names the key and the verb for what is faced (in the chase and first-person views it sits under the reticle); the **Prompt** row of the pause menu's Settings screen turns it off, as it does for a player.

**Meeting creatures.** Entering a tile of an encounter zone rolls that zone's table once ([encounters.md](encounters.md)). A meeting starts a wild battle when some creature in the party can fight. When none can (a project with no starting party, say) no battle starts, and the game shows the line "Something stirs in the grass" followed by the species instead, at most once every 8 seconds of play. The species is named once its tile is known to the Mono stage, and is "an unknown shape" before. A challenger, a person who battles on sight, starts a battle when the player steps into their line of sight.

**Battles.** A battle is part of the simulation and is the same in all three views. From above it is a flat screen; in the chase view and in first person it is staged on the ground in front of you, seen from behind the player or from their eyes. V and the number keys switch view during one. The player chooses **Fight** (one of the creature's moves, or **Scramble** when it has no uses left), **Switch**, **Run** (wild battles only), **Attune** (try to attune the lens to the creature, wild battles only) or **Bag** (use an item). The menu shows all five of those rows at once; a longer list (a party, a bag) scrolls. The keys are the menu keys: arrows or W, A, S, D move, Enter, Space or E confirm, and Escape, Backspace, Tab or P go back; a gamepad's d-pad, A and B and touch's **OK** and **Back** do the same. Winning earns experience, possibly growth; a lost battle heals the party and puts the player on the last place rested, with the line "You come to at the last place you rested. Your party is whole again." ([RULES.md](../RULES.md)).

**The pause menu.** Tab or P (Start on a pad, **Menu** on touch) opens it, and a blocking screen stops the world. It is not available during a battle. While recording it opens, and what it changes in the game (using an item, rearranging the party) is recorded; opening screens and moving the cursor are not. Its entries:

| Entry | Does |
|---|---|
| Party | The creatures held, with level, vigor and stats; **Move up**, **Move down**, **To storage** and **Release** (which asks again). |
| Bag | The items held with counts and descriptions; a usable one is used on a chosen party member. |
| Index | Each species with how well it is known: unmet, seen, captured or mastered, and the percentage. A game with no species says so on one line. |
| Settings | The same screen the exported game's pause menu opens ([EXPORT.md](../EXPORT.md)): view at start, field of view, turn speed, head bob, fixed horizon, reduced motion, stage marks, prompt, ground display, hints, language, volume and mute. It reads and writes the studio's own settings, the ones the header's drawer shows ([settings.md](settings.md)), so a change made in either shows in the other, and the Playtest draws by the rows as the exported game does: **Prompt** off takes the prompt off the picture, **Ground display** off takes the compass, corner map and region name off the chase and first-person views, and **Hints** shows the first minute's hints (each once, over the picture, not while a box, the menu or a battle is open) until all four are seen, and again after the row is confirmed ([settings.md](settings.md)). |
| World map, Save | Open a placeholder that names the work still to do. Saves are below. |
| Resume | Back to the game. |

The pause menu's words, like the dialogue box's and the battle's, are in the game's language ([settings.md](settings.md)).

## The game follows your edits

The Playtest watches the open project. When you edit it in any workshop, or open another project, it starts the game again from the changed project.

- After an edit of the project that was running, the player stays where they stood when the tile is still open and the map the same size, with the same facing, view, clock, exploration and lit beacons. When that cannot be, the game starts at the start tile.
- Everything else starts again from the project: the party, items, flags, tasks and any battle. A recording or dialogue in progress is dropped.
- Opening another project, or reloading the page, resumes that project's autosave if it has one ([Saves](#saves)).

Switching to another workshop leaves the game running but deaf to the keyboard; switching back shows the same game.

## Saves

While the Playtest is showing, the game autosaves every `AUTOSAVE_SECONDS` (30) seconds of play, and also when the page is hidden or closed or the game is about to be replaced by an edit, into the slot `auto`. A game that is started, whether by opening a project or reloading the page, resumes that project's autosave when it has one; an autosave that cannot be used (the project has changed too much under it) is reported in the notice, kept until the next autosave replaces it, and the game starts fresh. Saves live in the browser's storage, per project id, so they stay when you edit the project.

There is no on-screen list of saves, and the pause menu's Save is a placeholder. The slots are named in `SLOTS` in `src/runtime/storage.ts`: `auto`, `1`, `2` and `3`. They are reached from the browser console:

| Call | Does |
|---|---|
| `__frontier.save(slot)` | Writes the game into a slot. |
| `__frontier.load(slot)` | Replaces the game with a slot's. It throws a sentence when the slot is empty, corrupt or from another world. |
| `__frontier.saves()` | What each slot holds. |
| `__frontier.deleteSave(slot)`, `exportSave(slot)`, `importSave(slot, text)` | Remove, export as text and import a slot. |

## The Tools panel

The Tools panel is for testing, and what it does is not part of the game. Every tool but the overlays and the second view changes the game in a way a recording could not repeat, so while a recording is in progress those tools are switched off, with a sentence saying why.

- **Overlays (top-down only).** Tick any of the names in `OVERLAY_NAMES` in `src/studio/playtest/overlays.ts`. Overlays are drawn after the view, are never part of a saved picture and draw nothing in the chase view or in first person. Tile numbers appear on tiles 16 pixels wide or more. On a map with heights the Collision and Sight overlays also tint the ground levels and wall heights as the map workshop's height view does, and on large tiles write `L` and the level, `W` and the wall's height in quarter tiles.
  - *Collision* tints tiles the player cannot enter red, more strongly where the collision layer forces it, and green where the layer opens a tile whose kind would block.
  - *Regions* draws a border in the region's hue where one region meets another and writes each region's name.
  - *Exploration* writes each tile's exploration value as two digits, coloured from blue to red.
  - *Sight* tints the tiles sight is raising now: those within sight range that an eye anywhere in the player's tile could see, which is everything first person can draw from there. Walls that stop the view are seen but hide what is behind them.
  - *Entities* outlines each person, sign or item with its facing as a line and its id.
  - *Encounters* tints each zone and writes its number.
- **Click on the top-down view to.** What a click on the picture does: nothing; **Teleport there** (refused on a tile the player cannot stand on); **Paint exploration**, with a **Value** from 0 to 1 and a **Radius** from 0 to 12 tiles, which you can drag; **Light a beacon**; or **Clear a beacon** (only a beacon tile can be lit or cleared).
- **Whole map.** **Known everywhere** and **Unknown everywhere** set every tile's exploration to 1 or 0. **Light all beacons** and **Clear all beacons** say how many they changed.
- **Views.** **Two views side by side** draws a second view of the same game beside the main one; keys go to the left one. **Second view** chooses which: the next in the cycle (the default) or any of the three, and choosing the one already in the main picture shows the next instead. The second picture carries the overlays when it is the top-down one, and the **Reduce motion** setting, and none of the other comfort and accessibility settings.
- **Time.** **Pause**, **1x**, **2x**, **4x** (from `TIME_SCALES` in `src/studio/playtest/tools.ts`) and **Step**, which runs one fixed step of a sixtieth of a second while paused. A scale changes how many steps run per frame, never the size of a step. A recording runs at 1x.
- **Recording.** **Record** restarts the game from its start and records every step; **Stop** ends it; **Download recording** saves it as `<project id>-recording.json`; **Load and replay** takes a recording file, runs it in the open project and says whether it ended in the digest the file stores, then leaves the game where the replay ended. A recording holds movement, interactions, confirms and battle choices. It does not hold menu input or anything done with the tools, which is why the tools are refused while one runs and the pause menu does not open. Turning is stored as it was scaled by the turn-speed setting. `node tools/frontier.mjs play <project> <recording.json>` replays a downloaded recording without the studio ([CLI.md](../CLI.md)).
- **Story.** Every flag and counter the project declares, with its value in the running game, as a checkbox or a number. Changing one sets it as a script's `set` step would: events and tasks waiting on it react at once ([story.md](story.md)). A project with none says so. To test a task, set the flags it waits on and watch it finish and its region fill; to test an event, set the flag it is triggered by.
- **Battle.** Pick a species and a **Level** (1 to `MAX_LEVEL` in `src/rules/creature.ts`) and **Start a battle** begins a wild battle at once. It is refused with a sentence when a battle is already on or no creature in the party can fight.

## The console hooks

The Playtest installs `window.__frontier` so the game can be driven without a visible tab, which matters because a hidden tab stops `requestAnimationFrame`. The hooks throw a sentence when the open project has problems, because there is then no game. The first row is described in [AGENTS.md](../../AGENTS.md).

| Hooks | Do |
|---|---|
| `state`, `info()`, `step(seconds, intent)`, `toggle()`, `setView(name)`, `teleport(x, y, angle)` | The live state, a summary, and driving the game. `toggle()` is the V key; `setView('topdown' \| 'chase' \| 'firstperson')` is a number key and throws a sentence for any other name. While recording, a view change is one recorded step. |
| `say(text)`, `advance()` | Open the dialogue box with text, and turn its page. |
| `menu(name)` | Drive the pause menu: `open`, `close`, or one press of `up`, `down`, `left`, `right`, `confirm`, `cancel`. |
| `battle()`, `battleAction(action)` | The battle on as a summary (phase, outcome, turn, both creatures, the open choices), and a choice in it: `{ kind: 'move', slot: 0 }`, `{ kind: 'scramble' }`, `{ kind: 'switch', to: 1 }`, `{ kind: 'run' }`, or `'leave'` to leave a finished battle. |
| `runEvent(id)`, `runEntityScript(entityId)` | Start an event, or what talking to an entity does. |
| `startRecording()`, `stopRecording()` | Record, and get the recording as JSON text. |
| `save`, `load`, `saves`, `deleteSave`, `exportSave`, `importSave` | The save slots (above). |
| `overlay(name, on)`, `brush(x, y, radius, value)`, `timeScale(n)`, `singleStep()`, `sideBySide(on, view)`, `beacon(x, y, lit)`, `known(known)`, `flag(id, value)`, `startBattle(species, level)` | The tools, each refused while recording. |
| `language(code)` | Show the game in another language for this session ([settings.md](settings.md)). |
| `played()` | What the studio's guide reads: the beacons lit on every map of the running game and the tasks done, or null before a game runs. |
| `errors()`, `transition()`, `moments()`, `audioCheck(cue)`, `audioCheckRegion(region)`, `audioState()` | What went wrong; the view move or the stage pulses now alive; and the sound. |

## Sound

Sound starts on the first key or pointer input and follows the exploration under the player through the same reveal tuning: muffled when little is known, open from the Mono stage, with a shimmer at the Metallic stage ([REVEAL.md](../REVEAL.md) has the table). Volume and mute are in [settings.md](settings.md).

A region may carry music of its own ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md#music-for-a-region)); it plays on entering the region, cross-fading from the last, and follows the same reveal. In the browser, `await __frontier.audioCheckRegion(0)` renders the first pass of what region 0 of the open map plays, offline and silently, and returns its `peak` (above 1 would clip), `rms`, audible `seconds` and the `scored` length the music promises; a region with no music of its own reports the built-in tune it plays. `__frontier.audioCheck('beacon-lit')` does the same for a cue.

## Using it well

- To see the finished look of any place, use **Known everywhere**. To see what a player sees on arrival, use **Unknown everywhere** and walk.
- To audit pacing, turn on the **Exploration** overlay, walk the route, and read off what sight alone gives against what a beacon gives. [Designing for the reveal](designing-for-the-reveal.md) explains why they differ.
- To check a map edit, use **Playtest here** in the [Maps workshop](maps.md); it opens the Playtest with the player standing on the tile you clicked.
- To try a conversation or a trigger, use **Run in the playtest** in the [Dialogue and events workshop](story.md), or set the flag it waits on with the Story tool.

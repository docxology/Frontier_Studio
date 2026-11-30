# Flags, tasks and scripted events

This document describes the story of a game: the flags and counters it declares, the conditions over them, the steps a script is made of, the triggers that start scripts, tasks, and challengers. All of it is data in `project.json` and in map files, never code.

It does not describe the other fields of a project or a map file; those are in [PROJECT_FORMAT.md](PROJECT_FORMAT.md). The numbers behind battles, items and resting, which some steps start, are in [RULES.md](RULES.md). How the Playtest lets you set flags and watch a story run is in [the Playtest page](handbook/playtest.md).

The types and the checks are in `src/content/script.ts` and `src/content/challenger.ts`; the runtime is `src/sim/flags.ts`, `src/sim/script.ts`, `src/sim/challengers.ts` and `src/sim/challenge-scripts.ts`. [project.schema.json](project.schema.json) describes the project-level fields (`flags`, `tasks`, `events`) and the shapes of a step, a condition and a trigger.

## Flags and counters

`flags` in `project.json` declares each name:

| Declaration | Meaning |
|---|---|
| `{ "id": "met-keeper", "kind": "flag" }` | True or false. It starts false. |
| `{ "id": "talks", "kind": "counter", "initial": 0 }` | A whole number, from -1,000,000 to 1,000,000. It starts at `initial`, or 0. |

`initial` is true or false for a flag and a whole number for a counter. Ids are unique. A script may set only declared names. A flag is set to true or false and a counter to a whole number; validation refuses the other kind of value.

The game also provides read-only names, usable in any condition or flag trigger without a declaration. A step may not set them.

| Name | Value |
|---|---|
| `beacon:<x>,<y>` | True once the beacon at that tile is lit, on the map the condition speaks of ([below](#which-map-a-script-speaks-of)). A beacon is not a flag; this is how a script or task asks about one. |
| `beacon:<x>,<y>@<map>` | The same, on the map `<map>` names (a map listed in `world.maps`), wherever the player is. |
| `task:<id>` | True once that task is done. |
| `item:<id>` | How many of that item the player holds. The inventory is counts by item id. It is changed by `give` and `take`, and declared in the project's `items` ([RULES.md](RULES.md#items)). |

## Conditions

`{ "flag": "talks", "op": ">=", "value": 2 }` compares a name with a value. `op` is one of `==`, `!=`, `<`, `<=`, `>` and `>=`, and defaults to `==`. `value` defaults to `true`, so `{ "flag": "met-keeper" }` means "is true". A flag, `beacon:<x>,<y>` and `task:<id>` compare with true or false and only with `==` or `!=`. A counter, and `item:<id>`, compare with a whole number from -1,000,000 to 1,000,000.

`{ "all": [...] }`, `{ "any": [...] }` and `{ "not": c }` combine conditions. `all` and `any` need at least one. A condition has exactly one of `all`, `any`, `not` and `flag`, and nests at most 8 deep.

## Steps

Every step is `{ "do": ..., ... }`. A script is a list of 1 to 64 steps. Any step may carry `"when": <condition>`: the step is skipped when the condition does not hold at the moment it would run. With `end`, that makes an early exit.

| `do` | Fields | What it does |
|---|---|---|
| `say` | `pages` (1 to 32 non-empty texts), `speaker?` | Raises `dialogue-requested` and waits for the player to close the box. |
| `set` | `flag`, `value?` | Sets a flag (default true) or a counter (a whole number). |
| `add` | `flag`, `amount` | Adds `amount` to a counter. `amount` is a whole number from -1,000,000 to 1,000,000 other than 0, and may be negative. |
| `give`, `take` | `item`, `count?` | Changes the inventory by `count` (1 to 999, default 1), never below none. Raises no event, but a change of the count sets off flag triggers on `item:<id>`. |
| `move` | `entity`, `x`, `y` | Puts an entity of the script's map on a tile. |
| `face` | `entity`, `facing` | `north`, `east`, `south`, `west`, or `player` to turn toward the player. |
| `show`, `hide` | `entity` | `hide` takes an entity off the map. `show` puts it back in file order. |
| `warp` | `x`, `y`, `facing?`, `map?` | Moves the player to a tile of this map, or of the map `map` names (a map listed in `world.maps`). A move to another map raises `map-left` and `map-entered`, and the script goes on there. The tile is checked against the map warped to. |
| `rest` | | Heals the whole party and makes the tile and map the player stands on the rest point ([RULES.md](RULES.md#resting-and-recovering)). It raises no event of its own, so say what happened in a `say` after it. |
| `battle` | `opponent: { species, level }`, `wait?` | Raises `battle-requested`, which starts a wild battle against one creature. `level` is 1 to 100 in the check, but a battle begins only with a level from 1 to 50. With `wait` the script pauses until the battle ends. A battle that cannot begin (no species, nothing in the party able to fight) does not leave the script waiting. |
| `deed` | `kind`, `place: { x, y }`, `radius`, `amount`, `map?` | Raises `deed-requested` and opens exploration, on the map the script acts on or on `map` when it names one, even when the player is elsewhere (the place is a tile of that map). `kind` is an id, `radius` is 0.5 to 64 tiles, `amount` is 0 to 1. With kind `task`, every tile of the region the place lies in is set to fully explored. With kind `capture`, the standard small circle opens at the place. Any other kind opens a circle of `radius` and `amount` once. See [REVEAL.md](REVEAL.md). |
| `wait` | `seconds` | Pauses for 0 to 60 seconds of simulated time. |
| `walk-to` | `entity`, `x`, `y`, `speed?` | Walks an entity of the script's map in a straight line to the middle of a tile at `speed` tiles a second (0.25 to 12, default 2.5), turning it toward the tile as it goes, and waits until it arrives. Nothing in the way stops it; keep the line clear. An entity already on the tile does not wait. See [Staging](#staging). |
| `fade` | `to` (`black` or `clear`), `seconds` (0 to 20) | Darkens the picture to black or brings it back, linearly, and waits for it; 0 seconds is at once and waits for nothing. A black picture stays black until a script clears it. See [Staging](#staging). |
| `look-at` | `entity?` or `x?`, `y?` | Points the views at the place an entity stands now, or at a tile; with neither, back at the player. A fixed point, not a follow, and it waits for nothing. See [Staging](#staging). |
| `end` | | Stops the script. |

A step with a field it does not take is refused. `give`, `take` and `item:<id>` must name a declared item when the project declares any. Tiles are 0 to 254 and must lie inside the map they refer to.

### Staging

`face` and `wait` turn a person and hold a beat; `walk-to`, `fade` and `look-at` complete the set for a staged moment. Their results are simulation state, because a script waits on them and a recording must replay them: an entity's place and facing are the entity's own, and what a fade and a look leave is `state.staging` (`src/sim/staging.ts`), `{ fade?, look? }`, which is absent until a script sets it and absent again once the picture is clear and the camera is back on the player. A game that stages nothing therefore saves, digests and draws exactly as it did.

The views honour it without writing to it (`src/render/staging.ts`): the three views darken the finished picture by the fade (each colour channel is scaled by one minus the level, which is not a second reveal ramp but the absence of picture); the top-down camera centres on the look point instead of the player; first person and chase face it, taking their facing from the place's bearing from the player while the player's own heading, the compass and the figure stay as they are. A map change drops the look point. A fade that ends black is the author's to clear.

## Where a script lives

- **On an entity** in a map file: `"script": [ { "when": ..., "steps": [...] }, ... ]`, one to 32 cases. The first case whose `when` holds runs when the player interacts. A case with no `when` always holds. An entity with only `interact.text` and no script behaves as a one-step `say`; it is also what an entity says when no case and no event answers.
- **In the project**: `events`: `{ "id", "map?", "trigger", "when?", "steps" }`. All events whose trigger fired and whose `when` holds run, in list order.
- **In a task**: the `done` steps below.

### Triggers

| Trigger | Fires |
|---|---|
| `{ "kind": "start" }` | When the game begins. |
| `{ "kind": "interact", "entity": id }` | When the player interacts with that entity, in addition to the entity's own script. |
| `{ "kind": "enter", "x", "y" }` | When the player's tile changes to that tile. |
| `{ "kind": "flag", "flag": name, "is?": value }` | When the name becomes that value (default true). It works for the read-only names too, so a beacon being lit, a task finishing or an item count changing can set an event off. |

`map` names the map an event speaks of; the default is the start map. Entity ids and tiles are checked against that map, and the event is part of that map's story, so it runs only while that map is the one being played. A game begins on the start map, so a `start` trigger of an event that names another map does not run. A `flag` trigger on `beacon:<x>,<y>@<map>` is set off when that beacon is lit, so its map must be the event's own: an event that runs only on one map cannot be set off by a beacon of another (read that beacon in its `when` instead).

## Tasks

`tasks`: `{ "id", "name", "hint?", "region": "Fernreach" or null, "map?", "when": <condition>, "done?": [steps] }`. When `when` first holds, the task is done, `task-completed` is raised, and `done` runs. A `deed` step of kind `task` is how completing a task fills its region with colour. A task is done once. `region`, when it is not null, names a region of the world or of a map file. Its `name` has a string key, and its optional `hint` (one line saying what to do next, shown by the pause menu's Journal while the task is open) has `tasks.<id>.hint` ([PROJECT_FORMAT.md](PROJECT_FORMAT.md#text-in-more-than-one-language)). A task with no `map` has its `done` steps checked against the start map and run on whichever map is being played when it completes, so a step that names an entity fails with a sentence if that map has no such entity. A task with a `map` acts on that map instead: see below.

## Which map a script speaks of

A script is written for one map, and what it names (an entity id, a tile, a beacon) is looked for there.

- **An entity's script and an event** speak of the map they belong to (an event's `map`, default the start map). They run only while that map is being played, so a bare `beacon:<x>,<y>` in them is a beacon of that map.
- **A task** may carry `map`. A task that names a map is a story of that map even when the player is somewhere else: a bare `beacon:<x>,<y>` in its `when` is that map's beacon, and its `done` steps act on that map. A `hide`, `show`, `move` or `face` finds the entity among that map's things, a `deed` opens that map's exploration (and its place is a tile of that map), and entity ids and tiles are checked against it. A task with no `map` keeps acting on the map being played when it completes, and is checked against the start map.
- **A `deed` step** may carry `map` too. It then applies to that map, whichever map is being played; a bare one acts on the map its script acts on.
- **A beacon condition** may carry its map as `beacon:<x>,<y>@<map>`, which reads that map's beacon from any script. A map that is not listed, or a tile outside it, is a problem the check reports.

A `warp` already names its map; a bare `warp` in a task that names a map goes to a tile of that map, so it is never a tile of a map the player is not on.

*Why:* tasks are listed in the project, not on a map, and a game of several maps completes them wherever the player happens to be. Without the field, a `hide` meant for the hut failed or hid the wrong thing when the task finished in the meadow, and a beacon at a tile of one map was mistaken for one at the same tile of another.

## Challengers

An entity with a `challenger` block ([PROJECT_FORMAT.md](PROJECT_FORMAT.md#challengers)) battles on sight. When the story is compiled it gets two scripts, put first among the entity's cases:

- `challenge:<id>`, which holds while its defeat flag is false: it says `before`, then starts a battle with a `battle` step against the first creature of its party, waiting for it.
- `after:<id>`, which holds once the flag is true: it says `after`.

Because these two come first, one of them always holds, so the entity's own cases never run.

**Noticing.** When the player enters a new tile, and no script is running or queued, the first undefeated challenger (in file order) whose line of sight covers the tile queues its challenge. It sees along its current facing, tile by tile, up to `sight` tiles, and a wall, a solid tile, a blocking entity or a height that would stop the player's own view from there (a wall taller than the eye, a cliff; [PROJECT_FORMAT.md](PROJECT_FORMAT.md#heights)) stops the line. The player stops while the script runs, as for any script.

**The battle.** The `battle-requested` event the challenge raises carries the whole party, the skill and the entity's id, so the battle is a trainer battle with all the party's creatures, played at the challenger's skill ([RULES.md](RULES.md#opponents)). A trainer battle cannot be run from or captured in.

**The result.** When the player wins, the defeat flag is set (which sets off flag triggers on it), and the `after` line is said at once. When the challenger wins, the flag stays as it was, and the challenger notices the player again when they next enter a tile it sees. Interacting with an undefeated challenger challenges the player as well.

## Running

One script runs at a time; others a trigger starts meanwhile queue behind it. While one runs or waits, the player does not move, and the view can still be switched. A script runs one step after another until something waits:

- A `say` waits for the `confirm` intent, which the dialogue box sends when the player closes it.
- A `battle` with `wait` waits until the battle ends. While a battle is on, the world stands still and no script advances.
- A `wait` counts down simulated time.
- A `walk-to` moves its entity each step until it is on its tile, and a `fade` closes the picture each step until it has reached its end; both are recorded because the entity's place and the fade level are state, and a save taken meanwhile resumes them (the saved runner says `walk` or `fade`, the step it is on and the time left).

Because the progress of a script is simulation, and the box only raises `confirm`, a recording replays it. Tasks are checked after scripts run. A step that would start more than 64 scripts, or a task chain that runs more than 64 rounds, fails with a sentence naming the script, which is how two events that set each other off are caught.

Each map has its own story: the scripts of its entities, and the events that speak of it. When a script warps to another map and goes on, the steps it still needs are carried across. Flags, the inventory and finished tasks belong to the game, not to a map.

`startScript` and `runEntityScript` in `src/sim/script.ts` start a script by its id (`event:<id>`, `task:<id>` for a task's `done`, `<entity>#<n>` for a case, `<entity>#text` for a sign's text, `challenge:<id>`, `after:<id>`) or run what interacting with an entity does, without walking up to it. The Playtest uses them.

## Saves and recordings

A save carries a `story`: the flag and counter values, the inventory, the tasks done and the running script (which script, which step, what it waits for, its timer and its queue). Entities a script has hidden are saved too. A save without a story loads with the story at its start, and a game saved while a script waited for a box asks for it again on loading.

A recording carries `interact` and `confirm` as two entries of a run, and a battle choice as a further one (the format is in `src/sim/replay.ts`). The replay digest includes the story only once it has moved off its start.

## Validation

`validateProject` reports a script that names a flag, counter, entity, task, species, item, region or map that is not there (with a path such as `events[0].steps[2].entity` or `maps/meadow.json#entities[1].script[0].steps[1].flag`), a built-in name that is set, a value of the wrong kind or an operator a flag cannot use, a step with fields it does not take, a challenger whose species or flag is missing or whose flag is a counter, and duplicate ids. `validateMap` checks the shape of an entity's script and challenger without the project. `checkStory` in `src/content/script.ts` does the rest.

# Flags, tasks and scripted events

A game is more than a map: a person who gives you something once, a door that opens after a
task, a region whose task fills it with colour. All of it is data in the project and in map
files, never code. The types and the checks are in `src/content/script.ts`; the runtime is
`src/sim/flags.ts` and `src/sim/script.ts`. `docs/project.schema.json` describes the fields.

## Flags and counters

`flags` in `project.json` declares each name: `{ "id": "met-keeper", "kind": "flag" }` is true
or false (it starts false), `{ "id": "talks", "kind": "counter", "initial": 0 }` is a whole
number. Scripts may only set declared names.

The game also provides read-only names, usable in any condition or flag trigger without a
declaration:

- `beacon:<x>,<y>` is 1 once the beacon at that tile is lit (a beacon is not a flag; this is
  how a script or task asks about one).
- `task:<id>` is 1 once that task is done.
- `item:<id>` is how many of that item the player holds (an inventory of counts by id; there
  is no item system beyond counts yet).

## Conditions

`{ "flag": "talks", "op": ">=", "value": 2 }` compares a name with a value. `op` is one of
`== != < <= > >=` and defaults to `==`; `value` defaults to `true`, so `{ "flag": "met-keeper" }`
means "is true". A flag compares with true or false (and only `==` or `!=`), a counter with a
whole number. `{ "all": [...] }`, `{ "any": [...] }` and `{ "not": c }` combine them.

## Steps

Every step is `{ "do": ..., ... }` and may carry `"when": <condition>`: the step is skipped when
the condition does not hold as it would run. (With `end`, that is an early exit.)

| `do` | fields | what it does |
|---|---|---|
| `say` | `pages` (1 to 32 texts), `speaker?` | raises `dialogue-requested` and waits for the player to close the box |
| `set` | `flag`, `value?` | sets a flag (default true) or a counter (a number) |
| `add` | `flag`, `amount` | adds to a counter |
| `give`, `take` | `item`, `count?` | changes the inventory (never below none) |
| `move` | `entity`, `x`, `y` | puts an entity on a tile |
| `face` | `entity`, `facing` | north, east, south, west, or `player` |
| `show`, `hide` | `entity` | takes an entity off the map, or puts it back in file order |
| `warp` | `x`, `y`, `facing?`, `map?` | moves the player to a tile of this map, or of the map `map` names (`map-left` and `map-entered` are raised and the script goes on there) |
| `rest` | | heals the whole party (vigor and move uses) and makes the tile and map the player stands on the rest point (docs/RULES.md, "Resting and recovering"); raises no event of its own, so say what happened in a `say` after it |
| `battle` | `opponent: { species, level }`, `wait?` | raises `battle-requested`; with `wait` the script pauses until a `confirm` |
| `deed` | `kind`, `place: { x, y }`, `radius`, `amount` | raises `deed-requested` (the deed system answers) |
| `wait` | `seconds` | pauses for simulated time |
| `end` | | stops the script |

## Where a script lives

- **On an entity** in a map file: `"script": [ { "when": ..., "steps": [...] }, ... ]`. The first
  case whose `when` holds runs when the player interacts. A case with no `when` always holds.
  An entity with only `interact.text` and no script behaves as a one-step `say`; it is also
  what an entity says when no case and no event answers.
- **In the project**: `events`: `{ "id", "map?", "trigger", "when?", "steps" }`. All events whose
  trigger fired and whose `when` holds run, in list order.

Triggers: `{ "kind": "start" }` (when the game begins), `{ "kind": "interact", "entity": id }`
(in addition to the entity's own script), `{ "kind": "enter", "x", "y" }` (the player's tile
changes to it), `{ "kind": "flag", "flag": name, "is?": value }` (the name becomes that value;
works for the read-only names too, so a beacon being lit can set an event off).
`map` names the map the event speaks of (default the start map); entity ids and tiles are
checked against it.

## Tasks

`tasks`: `{ "id", "name", "region": "Fernreach" or null, "when": <condition>, "done?": [steps] }`.
When `when` first holds the task is done, `task-completed` is raised and `done` runs (a `deed`
step is how completing a task fills its region with colour). A task is done once.

## Running

One script runs at a time; others a trigger starts meanwhile queue behind it. While one runs
or waits, the player does not move (the view can still be switched). A `say` waits for the
`confirm` intent, which the dialogue box sends when the player closes it, so the script's
progress is simulation and a recording replays it. Two events that set each other off in one
step fail with a sentence after 64 starts.

Recordings carry `interact` and `confirm` as entries eight and nine of a run; runs of five and
seven entries replay as before; a battle choice is a tenth entry (src/sim/battles.ts `encodeBattleAction`), and
a replay starts from the project's starting party. The replay digest includes the story only once it has moved off
its start. Saves carry a `story` (flags, inventory, tasks done, the running script) and hidden
entities; saves without one load with the story at its start, and a game saved while a script
waited asks for its box again on loading.

## Validation

`validateProject` reports a script that names a flag, counter, entity, task, species, region
or map that is not there (with a path such as `events[0].steps[2].entity` or
`maps/meadow.json#entities[1].script[0].steps[1].flag`), a built-in name that is set, a value of
the wrong kind, a step with fields it does not take, and duplicate ids. `validateMap` checks the
shape of an entity's script without the project.

# Dialogue and events

The Dialogue and events workshop edits what happens in a game besides walking and battling: what people and signs say, what a conversation changes, what happens when the player steps somewhere or a flag changes, and which tasks a region is waiting on. It edits the project's flags, tasks and events and the scripts attached to entities in map files, as lists of steps with a form for each kind of step. This page covers the workshop's screen, every kind of step, trigger and condition it offers, and what it leaves to be done by hand. It does not define how scripts run, which is in [SCRIPTS.md](../SCRIPTS.md), or the fields of an entity in a map file ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md)). The code is `src/studio/story/`; the edits are in `model.ts` and are tested in Node.

## The parts of a story

| Part | Where it lives | What it is |
|---|---|---|
| **Flag** or **counter** | `flags` in `project.json` | A name that is true or false (a flag, starts false) or a whole number (a counter, starts at 0). Scripts may only set names declared here. |
| **Event** | `events` in `project.json` | A script with a trigger and, optionally, a condition. When the trigger fires and the condition holds, its steps run. |
| **Task** | `tasks` in `project.json` | A named goal tied to a region. It is done once, the first time its condition holds; then its steps run. A deed step is how finishing a task fills its region with colour. A task may also name the map it is a story of (`map`), so its condition and its steps act on that map whichever map the player is on. |
| **Entity script** | `entities[].script` in a map file | The cases tried when the player talks to a person or sign: the first case whose condition holds runs. |

A condition compares a name with a value. Besides declared flags and counters, scripts can read `beacon:<x>,<y>` (1 once the beacon at that tile is lit), `task:<id>` (1 once the task is done) and `item:<id>` (how many of that item the player holds). Those three are read-only and need no declaration. A `beacon:` or `task:` name can say which map it speaks of, as in `beacon:12,4@meadow` ([SCRIPTS.md](../SCRIPTS.md#which-map-a-script-speaks-of)), so a condition can read a beacon of a map the player is not on.

## The screen

Three columns: a list on the left, the selected item in the middle, and flags and warnings on the right. Every edit is one undo step, and the Playtest starts the game again with the changed project.

### The list

- **Entities**, grouped by map, each with its kind and how many cases its script has (or "no script"). Choose one to edit its script.
- **Events**, each with its trigger kind and number of steps, and **Add an event**, which asks for a name and makes an event that starts with the game and says one line.
- **Tasks**, each with its region, and **Add a task**, which asks for a name. A task's condition starts as the first declared flag being true, so a project with no flags must declare one first.

An id is made from the name: lowercase letters, digits and hyphens, starting with a letter, with a number added when the id is taken.

### An event

**Id** (renaming changes only the event, and must be unused). **Map** names the map whose entities and tiles the event speaks of, and defaults to the start map. **Runs** chooses the trigger, and each trigger has its own fields:

| Trigger | Fields | Fires |
|---|---|---|
| When the game begins | none | When a game starts. |
| When the player talks to | **Entity** | When the player interacts with that entity, in addition to the entity's own script. |
| When the player steps on | **Column**, **Row** | When the player's tile changes to that tile. |
| When a flag changes | **Flag**, **Becomes** | When that name takes that value (true when blank). It works for `beacon:`, `task:` and `item:` names too, so lighting a beacon can set an event off. |

Choosing another trigger kind replaces the trigger with that kind's default. Under it, **Runs only when** holds an optional condition; then the **Steps**. Two buttons end the panel: **Run in the playtest** and **Delete event**.

### A task

**Name**, **Region** (a text box that offers the regions of the open map files; blank for none), **Map** (a choice of the project's maps; blank for the map being played), **Done when** (a condition, required) and **When done, run** (steps). **Delete task** is refused while anything reads `task:<id>`, and the refusal lists where. A task's **Map** is the one its condition's bare beacons belong to and its steps act on ([SCRIPTS.md](../SCRIPTS.md#which-map-a-script-speaks-of)); the `deed` and `warp` steps inside it can name another map in their own **Map** field. A condition that reads a beacon (`beacon:<x>,<y>` with or without `@<map>`) shows three more fields under its comparison, **Column**, **Row** and **Map**, which rewrite the name; **Add a beacon condition** adds one. A map that is not in the project's `world.maps` stays in the choice marked "(no such map)", the step or condition shows validation's sentence under it, and the Warnings list names the task, step or condition that uses it.

### An entity's script

For an entity with no script the panel says what it says now: its own `interact` text, or nothing. **Give it a script** makes a script of one case that says one line. A script is a list of **cases**, each with an optional **Runs when** condition and its own steps. When the player talks to the entity, the first case whose condition holds runs, so put the most specific case first; **Up**, **Down** and **Remove** order the cases, **Add a case** puts a new one at the top, and **Remove the script** takes them all away (the entity says its own `interact` text again). **Run in the playtest** does what talking to the entity does, wherever the player stands, and says when no case held.

### A flag or counter

Choosing a name in the table on the right opens its panel: **Id** (renaming rewrites every place that sets or reads it, as one undo step), **Kind**, **Starts as**, and the lists **Set by** and **Read by**, each place a button that goes to it. **Delete flag** is refused while any script sets or reads it, naming each place. Changing a name's kind is refused while it is used, because the values would no longer fit.

### Flags and warnings

The table on the right lists every declared name with its kind, starting value and how many places set and read it; a zero is marked. **Declare** adds a new flag or counter under the id and kind you type. Under it, **Tasks, items and built-in names** lists every task, item and beacon the scripts mention, with how many places set and read each, a **Go** button to the first, and "not declared" for a name no declaration backs.

**Warnings** are things that are legal but probably not meant: a name that is never set (so it keeps its starting value), a name that is never read, a task whose condition reads a name that is not declared (so it can never be done), and an event with no steps. Each goes to its place when chosen. Errors are reported by the validation panel in the header; the selected item also lists the ones that belong to it, under each step and under a heading such as **2 problems here**.

## The graph

The buttons **Editor** and **Graph** above the middle of the page choose what it shows. The graph draws the whole story at once: a box for every flag, counter, task and event of the project, and for the items, beacons and people or things with scripts that set or read them, with an arrow for each place a name is set or read. An arrow runs from what sets a name to the name, and from the name to what reads it, so a chain of causes reads from left to right: boxes are placed in columns by the longest chain of causes behind them. A task is also the name `task:<id>`, so one box is both. Each flag, task and event appears once, however many places use it.

A box drawn with a dashed outline and a `!` is something the story doctor found can never happen: a task that waits for an item nothing gives, an event that waits for a person no route reaches, a flag nothing sets ([CLI.md](../CLI.md), "doctor", says how it reasons; `frontier doctor` says why for each). Choosing a box, by click or with Enter or Space after Tab has brought it into focus, opens its editor and switches back to the editor; an item or a beacon has no editor of its own and opens the first place it is used. The graph is read from the project, so an edit shows the next time it is opened. It is a picture of what is there; it cannot be dragged or edited.

## Steps

A script is a list of steps, run in order. Each step has a kind chosen from a list, a short description, its fields (a star marks a required one) and an optional **Only when…** condition that skips the step unless it holds. **Up**, **Down** and **Remove** move and delete a step; **Add a step**, with a kind beside it, adds one at the end. The fifteen kinds, in the order the list offers them:

| Kind | Fields | Does |
|---|---|---|
| Say | **Pages** (1 to 32 texts, **Add a page**, **Remove**), **Speaker** | Shows text in the dialogue box and waits for it to be closed. |
| Set a flag | **Flag**, **Value** | Makes a flag true or false (true when blank), or gives a counter a number. |
| Add to a counter | **Counter**, **Amount** | Adds a whole number, not 0; negative subtracts. |
| Give an item | **Item**, **How many** | Puts items in the inventory (1 when blank). |
| Take an item | **Item**, **How many** | Removes items, never below none. |
| Move an entity | **Entity**, **Column**, **Row** | Puts an entity on a tile. |
| Turn an entity | **Entity**, **Facing** | North, east, south, west, or toward the player. |
| Show an entity, Hide an entity | **Entity** | Takes an entity off the map, or puts it back. |
| Move the player | **Column**, **Row**, **Facing**, **Map** | Puts the player on a tile of this map, or, with a **Map**, of that map, which then becomes the current one. |
| Rest here | none | Heals the whole party and makes this tile the place the player comes back to after a lost battle. |
| Start a battle | **Species**, **Level** (1 to 100), **Wait for it** | Asks for a battle against a creature; with **Wait for it**, the script pauses until the battle ends. |
| Do a deed | **Kind**, **Column**, **Row**, **Radius** (0.5 to 64 tiles), **Amount** (0 to 1), **Map** | Raises exploration past what sight gives. A **Kind** of `task` sets every tile of the region the place lies in to full; `capture` opens the standard small circle round the place and ignores the radius and amount; any other kind opens a circle of that radius, once, by that amount. |
| Wait | **Seconds** (0 to 60) | Pauses the script. |
| End | none | Stops the script here; with a condition, it is an early exit. |

The fields offer what the project has: the entities on the map the script speaks of, the species, the maps, the declared flags and counters, and the items scripts already name. The Level of a started battle runs to 100 in a script, while a creature can be at most `MAX_LEVEL` (50, `src/rules/creature.ts`). Ranges that the form does not clamp are checked by validation, and a mistake shows with its path under the step. A `say` page can carry the characters the font draws ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md)); a character it lacks is drawn as a hollow box in the Playtest.

## Conditions

Wherever the form says **Runs only when**, **Done when**, **Runs when** or **Only when…**, a condition is built from rows. A row has a name (typed, with the declared names, `task:` names and `item:` names offered), a comparison (`==`, `!=`, `<`, `<=`, `>`, `>=`) and a value (true when blank). A flag compares with true or false and only with `==` or `!=`; a counter compares with a whole number.

Each row has **all of**, **any of** and **not** buttons that wrap it. A group reads **All of these** or **Any of these** and holds more rows through **Add a condition**; a **Not** holds one. **Unwrap** takes a group or a not away and keeps what is inside, and **Remove** deletes it. The top condition of an optional place can be removed entirely, which means it always holds; a task's **Done when** cannot.

## Running a script to try it

**Run in the playtest** on an event or an entity switches to the [Playtest](playtest.md) and starts that script in the running game, whatever the player's place. The result is told in the message under the panel when you come back. A script that needs the game as it stands (an item given, a flag set) sees the game as it stands. To set up a state first, use the Playtest's Story tool, which sets any declared flag.

## A story with no battles

A game does not have to fight. A project with no species, no moves, no encounter table, no starting party and no challenger has nothing that can start a battle: `species` and `moves` are required fields of the project but may be empty lists, and the party stays empty (the pause menu's party screen says so). What moves such a game along is the story above: tasks that ask for flags and lit beacons, `give` and `take` for things carried, counters for an order (a wrong step sets the counter back to 0), `hide` for a gate, and `deed` steps that open ground on any map. [`cairnpost`](../../games/cairnpost/README.md) is a whole game made this way, and `node tools/frontier.mjs new no-battles my-game` starts one from the skeleton. `node tools/frontier.mjs coverage my-game` lists the battle features as unused, with no warning, which is the check that nothing in the game can fight.

## What is not edited here

- **Placing entities.** No workshop adds, moves or removes the people, signs and items standing on a map. The Maps workshop shows them but does not edit them. Add them to the `entities` of a map file by hand ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md)).
- **Challengers and warps.** A challenger (a person who battles on sight) and the warps that join maps are fields of a map file. This workshop lists a challenger's flag among the names it tracks, and a **Move the player** step with a **Map** crosses maps, but the rest is written by hand.
- **Items.** The `items` list that gives each item a name and a use is written by hand ([RULES.md](../RULES.md)); a project that declares any requires every item a script names to be in it.
- **Text in other languages.** A `say` step's pages and speaker, a task's name and an entity's text have string-table keys derived from where they are; the tables are files beside `project.json` ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md)). Open folder reads them and Save writes them back, but no workshop edits them.
- **Deeds beyond tasks.** A deed step raises exploration where you say; a beacon and a first capture raise it without any script ([designing-for-the-reveal.md](designing-for-the-reveal.md)).

## By hand

Flags, events and tasks are plain JSON in `project.json`, and an entity's script is in its map file. The shape of every field is in [SCRIPTS.md](../SCRIPTS.md). `node tools/frontier.mjs validate <game>` reports a script that names a flag, entity, task, species or map that is not there, with a path such as `events[0].steps[2].entity`.

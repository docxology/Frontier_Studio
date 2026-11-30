# Creatures

The Creatures workshop edits the project's species: each one's name, hue, stats, the moves it starts with and the moves it learns as it grows. Beside the form it draws how the species' stats grow, where its hue sits among the others, and how the species looks at several levels of knowledge. This page covers the screen, what each edit writes and the warnings the studio gives about species. It does not cover the numbers behind stats, levels and battles ([RULES.md](../RULES.md)), the moves themselves ([moves.md](moves.md)) or where a species is met ([encounters.md](encounters.md)). The code is `src/studio/creatures/`; the edits are in `model.ts` and `sprite.ts` and are tested in Node.

## What a species is

A species is an entry of `species` in `project.json`; [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) lists the fields. It has an `id` that the rest of the project uses to name it, a `name`, a `hue` or none, four base stats called `vigor`, `force`, `guard` and `pace`, the moves it starts with and, optionally, a `learnset` and a `yield`. A creature is a species at a level from 1 to `MAX_LEVEL` (50, `src/rules/creature.ts`), so the stats you set are the base from which a level-1 and a level-50 creature are worked out, with a little variation added for each individual.

The hue decides how the species fares in a fight: attacks on and by a creature with no hue are always even, and otherwise the attack's hue against the defender's hue is looked up in the hue chart ([moves.md](moves.md)). A species' hue is its own and is not a region's ([designing-for-the-reveal.md](designing-for-the-reveal.md)).

A species can also have a **sprite** of its own, the picture the index, the party list and the battle draw for it; without one it is drawn as a shape generated from its id. The sprite is a sprite of a tileset's atlas ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md), "Species"; [art.md](art.md)), so it sits beside the game's tiles and the people on its maps.

A species can also name a form it changes into (`becomes`) once it has reached a level and the player knows a region of its hue well enough ([RULES.md](../RULES.md)). The form has no editor; it is written by hand in the project file. Growth is applied in play: when a battle is left, a tile reaches a new stage or a deed is applied, the game asks the rule, and a ready creature changes in place, keeping its level, experience and moves, with a line in the game's language that waits until nothing else is being said (`src/sim/growth.ts`, `src/ui/notices.ts`; the rule and its timing are in [RULES.md](../RULES.md), "Change of form"). To try it in the studio, give the species a low `level` and use the Playtest's **Known everywhere** tool, then win a battle with it from the **Battle** tool; the games that ship have species that grow ([games/README.md](../../games/README.md)).

## The screen

### The list

Every species, each with a swatch of its hue (gray when it has none) and its name, with a search box above that filters by name or id.

- **New species** makes one named "New species" and a number, achromatic, with 40 in every stat and the project's first move as its starting move. Its id is built from the name. It is refused with a sentence when the project has no move, because every species starts with at least one: add a move in the [Moves workshop](moves.md) first.
- **Duplicate** copies the selected species, named `<name> copy` (with a number when that is taken), with a new id, placed after it.
- **Delete** removes the selected species unless something still refers to it. The places that can are the encounter tables, the starting party, battle steps in events and tasks, and a challenger's party in a map file. The refusal lists each path; change those first.

### The form

- **Name.** The id is shown beside it and does not change when you rename, because other parts of the project use it.
- **Hue.** A number of degrees, 0 up to but not including 360, or the **Achromatic (no hue)** box for no hue. Switching it off again brings back the hue you had before.
- **The four stats and `yield`.** Whole numbers from 1 to `MAX_STAT` (255, `src/studio/creatures/model.ts`). `yield` is the experience weight; left blank, it takes `DEFAULT_YIELD` (`src/rules/creature.ts`).
- **Starting moves.** A list of the project's moves, each with **Remove**, and **Add move**. At least one is required, each must exist and none may be listed twice.
- **Sprite.** Which atlas sprite draws the species: a list of every sprite the project's atlases describe, and **(generated placeholder)** for none. **Draw a sprite** starts one: it adds four cells to the first atlas whose image is open (making room first when the image is full, up to the largest an atlas may be), a sprite named after the species (with `-sprite` added when that id is taken), and the species' `sprite` field, and it starts each cell from the species' generated shape so the creature is not invisible while you redraw it. It is one undo step. Under the list the sprite is drawn with the Art workshop's tools: **Front 1**, **Front 2**, **Back 1** and **Back 2** pick the cell (the front faces the player, as a foe does in battle and the species does on its pages; the back is the player's own creature in battle; a second frame is for a step or a blink), the grid takes the pencil, eraser, fill and colour picker, and the buttons mirror, shift, clear, copy to the other frame and copy to the other side, mirrored. The four frames are shown together under the grid. The image the cells lie in needs its own provenance record before it can be saved; the workshop writes how the sprite was made into the record's `origin` and leaves the `author` and `terms` to you, with the three fields shown under the grid. When the sprite's image is not open in the studio, or no tileset has an atlas, the workshop says so and what to do (open the folder, or start an atlas in the [Art workshop](art.md)) instead of drawing.
- **Moves learned by level.** Rows of a level and a move, with **Remove** and **Add row**. The level runs from `MIN_LEARN_LEVEL` (2) up to `MAX_LEVEL`, and a species holds up to `MAX_LEARNSET` (32) rows. A creature knows at most `MAX_KNOWN_MOVES` (4) moves at once; when its starting moves and learned moves come to more, it keeps the latest ones ([RULES.md](../RULES.md)).

Each edit is checked first. One that cannot be made is refused with a sentence and changes nothing, and each edit that is made is one undo step. Changes reach the Playtest as soon as they are made, because it starts the game again with the changed project ([playtest.md](playtest.md)). When the workshop is opened from a problem in the validation panel, the field named by the problem's path comes into focus.

### The three pictures under the form

- **Derived stats by level.** A chart of each stat from level 1 to `MAX_LEVEL` for an individual with no variation, with dotted lines at the levels where a move is learned. Its text description gives the first and last level in words. An individual adds up to 5 to each stat.
- **Place on the hue wheel.** Every species placed on the wheel, with the selected one outlined and a click on another dot selecting it. Under it is the nearest coloured species and how many degrees away it is (or a note that an achromatic species meets every attack evenly), and a list of what each other species does to the selected one and takes from it, as damage multipliers from `effectiveness` in `src/rules/elements.ts`. Use it to notice two species whose hues are too close to tell apart.
- **At several levels of knowledge.** The species at each value in `PREVIEW_KNOWLEDGE` (`src/studio/creatures/index.ts`), each labelled with its stage name. A creature is drawn through the same reveal as the world, but with its own knowledge in place of a tile's exploration, so a species never met is a gray, blocky shape and a mastered one has its hue and is sharp ([REVEAL.md](../REVEAL.md)). The picture is the side and frame of the sprite the editor is on, or, for a species with no sprite, a placeholder shape generated from its id. The index and the battle draw their own placeholder for a species with no sprite (the party list draws a picture only for a species that has a sprite), grown by a different rule, so such a species looks different there; neither is art. The ramp acting on the picture is the real one, with the project's own `reveal` tuning when it has one.

## Warnings

The studio warns, without refusing, when it sees something legal that is probably not meant. The warnings that concern species appear in the validation panel under the header, which sends you to this workshop:

- **No species knows a move.** The warning is on the move; see [moves.md](moves.md).
- **A species has no move of its own hue.** A species with a hue and no starting move of that hue draws "has no move of its own hue".
- **No one can meet a species.** A species that no encounter table, starting party, challenger's party or `battle` step names, and that nothing grows into by `becomes`, can never be seen in the game. The warning names the species. Add it to a zone in the [Encounters workshop](encounters.md), give it to the player in `start.party`, or put it in a battle.

## What it does not do

- It does not play a species' frames: the screens draw the first frame of a side. The second frame is there for a map entity that names the same sprite, and for you.
- It does not place a creature on a map. A person or sign on a map names a sprite (`entities[].sprite`, [PROJECT_FORMAT.md](../PROJECT_FORMAT.md)), and may name a species' sprite, so a creature stands in the world drawn as it is drawn in a battle.
- It does not edit `becomes` or the starting party. Both are fields of `project.json` ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md)); this workshop only reads the party, with the encounter tables and every battle, to refuse a delete that would leave a name dangling.

## By hand

A species is a few lines of JSON, as in step 4 of [the tutorial](tutorial.md). `node tools/frontier.mjs validate <game>` reports a mistake with its path, such as `species[1].moves[0]`.

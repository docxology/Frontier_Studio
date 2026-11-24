# Creatures

The Creatures workshop edits the project's species: each one's name, hue, stats, the moves it starts with and the moves it learns as it grows. Beside the form it draws how the species' stats grow, where its hue sits among the others, and how it looks at several levels of knowledge. Its code is `src/studio/creatures/`; the edits are in `model.ts` and are tested in Node.

Everything on this page was read from that code. None of it was walked through in a browser.

## What a species is

A species is an entry of `species` in `project.json`. The fields are in [PROJECT_FORMAT.md](../PROJECT_FORMAT.md); how stats turn into the numbers a battle uses is in [RULES.md](../RULES.md). In short, a species has an `id` that other parts of the project use, a `name`, a `hue` (or none), four base stats named `vigor`, `force`, `guard` and `pace`, the moves it starts with, and optionally a `learnset` and a `yield`. A creature is a species at a level, so the stats you set are the base from which a level-1 and a level-50 creature are worked out.

## The screen

**The list.** Every species with a swatch of its hue (gray when it has none). A search box above it filters by name or id. **New species** makes one that is achromatic, has 40 in every stat and starts with the project's first move; it is refused with a sentence when the project has no move, because every species starts with at least one (add one in the [Moves workshop](moves.md) first). The new species is named "New species" and a number, and its id is built from that name. **Duplicate** copies the selected species, named "<name> copy", with a new id. **Delete** removes it unless something still refers to it. Places that refer to a species are encounter tables, the starting party and scripted battles in events and tasks; the refusal lists each path, so change those first.

**The form.**

- *Name.* The id is shown beside it and does not change when you rename, because other parts of the project use it.
- *Hue.* A number of degrees, 0 up to but not including 360, or the **Achromatic** box for no hue. Switching it off again brings back the hue you had before. A species with no hue takes and gives even damage ([DECISIONS.md](../DECISIONS.md), D-05).
- *The four stats and `yield`.* Whole numbers from 1 to `MAX_STAT` in `model.ts`. `yield` is the experience weight; leave it blank and the default, `DEFAULT_YIELD` in `src/rules/creature.ts`, is used.
- *Starting moves.* A list of the project's moves with **Remove** and **Add move**. At least one is required, each must exist, and none may appear twice.
- *Moves learned by level.* Rows of a level and a move, with **Remove** and **Add row**. The level runs from `MIN_LEARN_LEVEL` up to `MAX_LEVEL`, and there is room for `MAX_LEARNSET` rows. A creature knows at most `MAX_KNOWN_MOVES` moves at once (`src/rules/creature.ts`); when its starting and learned moves come to more, it keeps the latest ones (RULES.md, "Moves").
- A note that species have no art yet.

Each edit is checked first. One that cannot be made is refused with a sentence instead of changing anything, and each edit that is made is one undo step.

**The three pictures under the form.**

- *Derived stats by level.* A chart of each stat from level 1 to `MAX_LEVEL` for an individual with no variation, so you can see how the base stats you chose grow. Its text description gives the first and last level in words.
- *Place on the hue wheel.* Every species placed on the colour wheel, with the selected one outlined, and a list of what each other species does to it and takes from it as damage multipliers. It also names the nearest coloured species and how many degrees away it is. This is the place to notice two species whose hues are too close to tell apart. The multipliers are `effectiveness` in `src/rules/elements.ts`.
- *At several levels of knowledge.* The species' picture at the values in `PREVIEW_KNOWLEDGE` (`index.ts`), each labelled with its stage name. A species is drawn through the same reveal as the world, with its own knowledge value instead of the exploration of a tile ([REVEAL.md](../REVEAL.md), "Things: knowledge and sprites"). At low knowledge it is gray and blocky; at full knowledge it has its hue and is sharp. The picture is a placeholder shape made from the species' id, because creatures have no art yet. The ramp acting on it is the real one.

When the workshop is opened from a problem in the validation panel, the field named by the problem path comes into focus.

## What it does not do yet

- There is no sprite slot. Creature art waits on the art workshop (see [art.md](art.md), which says what that workshop can and cannot save).
- The encounter tables that decide where a species is met, and the starting party, are in `project.json`. The workshop does not edit them, but it reads them, so a species they name cannot be deleted by accident. The tutorial's step 5 shows both.
- The page says meeting a new species in the tall grass needs encounter tables that are not built. That is out of date: tables are in the format and the game rolls them (the tutorial's step 5 does it). What is missing is a workshop for them.

## By hand

A species is a few lines of JSON, as in the tutorial's step 4. `node tools/frontier.mjs validate <project>` reports a mistake with its path, such as `species[1].moves[0]`. The studio's validation panel also warns, without refusing, when no species knows a move, and when a species with a hue has no move of its own hue.

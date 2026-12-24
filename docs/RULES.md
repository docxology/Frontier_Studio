# Rules

This document gives the numbers behind creatures, battles, capture, items, resting and meetings in the wild: every formula and constant, and the reason for it. The rules are pure functions in `src/rules/` (`creature.ts`, `party.ts`, `battle.ts`, `battle-items.ts`, `capture.ts`, `opponent.ts`, `items.ts`, `growth.ts`, `elements.ts`), and the simulation puts them to work in `src/sim/` (`battles.ts`, `capture.ts`, `rest.ts`, `challengers.ts`, `encounters.ts`). Tests in `tests/` pin them. They were designed for this game; change the code and this document together.

It does not describe how a project declares moves, species and items; the fields and their ranges are in [PROJECT_FORMAT.md](PROJECT_FORMAT.md). The steps that start battles and rests, and the challengers that start battles on their own, are in [SCRIPTS.md](SCRIPTS.md). How exploration and the reveal work, which knowledge and attunement feed, is in [REVEAL.md](REVEAL.md).

Terms: **base** is a species' stat from the project (1 to 255), **level** runs from 1 to 50 (`MAX_LEVEL`), a **quirk** is an individual's small flat bonus (0 to 5, `MAX_QUIRK`) per stat, and a stat is one of `vigor`, `force`, `guard`, `pace`. A **hue** is a number of degrees on the colour wheel, or `null` for an achromatic creature or move. All divisions round down unless a formula says otherwise.

## Individual creature

A creature is: its species id, level, total experience, current vigor, known moves (each with the uses it has left, at most `MAX_KNOWN_MOVES` = 4), and its variation (four quirks). Level follows from experience and is stored beside it for convenience.

**Variation.** `rollVariation(seed)` draws four integers from 0 to 5, in the order vigor, force, guard, pace, from `createRng(seed)`. It is fixed for life. *Why:* a small flat bonus separates two creatures of one species without ever making one a different creature; the same seed always gives the same individual, so captures and tests replay.

Seeds come from the game's seeded generators: a creature met in the wild or sent out by a challenger takes its variation from the encounter generator (below), and a creature of the starting party takes it from its position in the list (`0x5747 + index`).

## Derived stats

For force, guard and pace:

    stat = floor(base * (level + 9) / 20) + quirk + 2

For vigor, which is how much a creature can take:

    vigor = floor(base * (level + 9) / 14) + 2 * level + 6 + quirk

For a vigor base of 40 at levels 1, 25 and 50 with no quirk, vigor is 36, 153 and 274; for a force base of 35, force is 19, 61 and 105.

*Why:* the factor `(level + 9)` runs from 10 to 59, so a stat is half its base at level 1 and nearly three times it at the cap: early creatures are small, late ones are grown, and base values still decide who is stronger at any level. Every term is non-decreasing in level, so a stat never falls; the `2 * level` in vigor makes vigor rise at every level, so a level-up is always felt. Vigor divides by 14 instead of 20 and adds a floor so it stays several times larger than the other stats, which keeps fights lasting more than one hit. Levels outside 1 to 50 are clamped.

## Experience and levels

Experience is a running total. Reaching level `L` needs

    experienceForLevel(L) = 6 * (L - 1)^2 + 4 * (L - 1)

which is 0 at level 1, 10 at level 2, 3,552 at level 25 and 14,602 at level 50. *Why:* a quadratic is gentle at the start (a first win can level a new creature) and steepens so each late level asks for visibly more, without the cap being out of reach. Experience stops at the level-50 total.

When a creature is defeated, the winner earns

    experienceAward(yield, foeLevel) = floor(yield * foeLevel / 4) + 1

where `yield` is the defeated species' optional `yield` field (default 40, `DEFAULT_YIELD`). *Why:* worth scales with the foe's level and with how rare or strong its species is, and the `+ 1` means even the weakest win is progress. Who shares the award is decided under Battles below.

**Levelling up.** When experience crosses a threshold the level rises (several at once if enough). Current vigor rises by the gain in maximum vigor over those levels, so a hurt creature is not healed by growing but is never made weaker; a fainted creature (vigor 0) stays at 0. *Why:* growth is a reward, not a free heal.

## Moves

A species' `moves` are what it knows when created. Its optional `learnset` lists `{ level, move }` pairs (levels 2 to 50). A creature created at level `L` knows the starting moves followed by every learnset move at or below `L` (earlier levels first), and when that is more than four, the latest four. On a level-up each newly reached learnset move is learned if there is room; otherwise it is reported as pending and kept on the creature as `pending` (oldest first, absent when none), where it waits until the player settles it: `learnPending` forgets the move at a position the player chooses and learns the oldest offer in its place, or lets the offer go and keeps all four. A change of form that has no room for a move teaches it the same way. The pause menu's Party page offers each (a recording carries the choice, [Menu changes](TESTING.md#recordings)). A move already known is not learned twice. *Why:* a creature should be the same whether it grew to a level or was met there, and the player, not the rules, decides what to give up.

The optional move fields, with their ranges and defaults, are in [PROJECT_FORMAT.md](PROJECT_FORMAT.md#moves); the defaults are `DEFAULT_ACCURACY` and `DEFAULT_USES` in `src/rules/creature.ts`. What they mean:

| Field | Meaning |
|---|---|
| `accuracy` | Chance to hit, as a percentage |
| `category` | `strike` damages using force, `surge` damages using pace, `support` does no damage |
| `uses` | Uses before the move must be restored; a creature starts with all of them |
| `effects` | Side effects, applied in order |

Two attacking categories exist so that pace can matter beyond turn order; both are defended by guard. The damage formula is under Battles below.

An effect is `{ kind, amount, stat?, target? }`:

| Kind | Meaning of `amount` | Needs `stat` | Default target |
|---|---|---|---|
| `raise` | Steps up for `stat`; 1 to 6 are meaningful | yes | `self` |
| `lower` | Steps down for `stat` | yes | `foe` |
| `mend` | Percent of the user's maximum vigor restored | no | `self` |
| `recoil` | Percent of the damage dealt that the user takes back | no | `self` |

The format checks each field's range and spelling but not which fields go with which kind; `checkMoves` in `src/rules/battle.ts` reports a `raise` or `lower` without a `stat`, and `validateProject` includes its findings. `moveDetails` fills in the defaults and the resolved target.

### The hue chart

A move has a hue and a species has one, and the chart is the colour wheel itself (`effectiveness` in `src/rules/elements.ts`):

    multiplier = 1 + 0.5 * sin(attackHue - defendHue)

An attack is strongest (1.5) against a hue a quarter of the wheel behind its own and weakest (0.5) against one a quarter ahead; equal and opposite hues are even (1). The two directions of any pairing sum to 2. If either hue is `null` the multiplier is 1. *Why:* a creature's colour is already its identity in a game about colour, so the chart needs no list of types to learn, and no hue is strong against everything.

## Party and storage

The player carries at most `PARTY_SIZE` = 6 creatures, in an order they choose. Creatures beyond that wait in storage, which holds at most `STORAGE_SIZE` = 60. *Why:* six is few enough that every member matters and the order means something, and storage is large enough that it is a place to keep things rather than a limit to fight. All of the functions in `src/rules/party.ts` return new values and never change their input; a refusal is a `{ ok: false, reason }` with a sentence, never an exception.

| Change | Rule |
|---|---|
| Add | A new creature joins the party if there is room, otherwise storage, and the result says which (`placed`). It is refused only when both are full. |
| Reorder | Moves one member to another position; those between shift by one. |
| To storage | Refused when storage is full, or when it would leave the party with no creature able to act. |
| To party | Refused when the party is full (`state.rules.partySize`, [Rules a game can tune](#rules-a-game-can-tune)). The pause menu's Storage page lists stored creatures, withdraws one (the `withdraw` menu action) and deposits a party member (`store`), and says why a refusal was one. |
| Release | Refused for the last creature in the party, and when it would leave nobody able to act. A stored creature can always be released. |

A creature is *able to act* while its vigor is above 0. *Why:* a party of only fainted creatures could not do anything, so the rules never let the player arrange one by hand.

A saved party, storage list or knowledge book is checked against the project when it is loaded: a species or move id the project no longer defines is a `SaveError` reason (`rosterReferenceProblems` in `src/sim/save.ts`), the same way a saved battle's are (`battleProblems` in `src/sim/battles.ts`), so a save made before a species or move was removed is refused with a sentence instead of failing when a screen opens it.

A project may name a starting party with the optional top-level `start` ([PROJECT_FORMAT.md](PROJECT_FORMAT.md#starting-party)). Each entry is created with `createCreature` at its level, and its species starts out captured. Without `start` the player begins with no creatures.

## Knowledge of species

Each species has a level of knowledge and a number from 0 to 1 that the index draws it with (through the reveal). A species the player has not met is `unmet`, value 0, and has no entry.

| Level | Value | How it is reached |
|---|---|---|
| `unmet` | 0 | the start |
| `seen` | 0.2 (`SEEN_VALUE`), rising by 0.05 (`SEEN_STEP`) per further sighting to at most 0.45 (`SEEN_CEILING`) | `recordSighting` |
| `captured` | 0.5 | `recordCapture`, or holding a creature of the species |
| `mastered` | 1 | `recordMastery` |

Levels only rise: a sighting of a captured species, or a capture of a mastered one, changes nothing. **Mastery** means a captured species has had a creature of it reach level `MASTERY_LEVEL` = 20 (`recordMastery(book, species, creatureLevel)` ignores a lower level and a species not yet captured; `noteHeld` applies capture and mastery for every creature held). *Why:* reaching a level is something the player did with the species, not something that happened to them, and 20 is partway up the 50 levels so it takes real play. The values sit in the bands of the reveal ramp: seen is still gray but clearing, captured has colour, mastered is fully revealed.

The simulation records a sighting of every creature of the opposing side when a battle is left, and applies `noteHeld` to the party and storage then and when a game begins with a starting party.

## Change of form

A species may name a form it becomes, with the optional `becomes` ([PROJECT_FORMAT.md](PROJECT_FORMAT.md#species)). A creature of it is **ready to change** when it has reached `level` (if given) and the player is attuned to a region of the creature's own hue: at least `share` of that region's tiles are at `stage` (`sketch`, `mono`, `spectrum` or `metallic`) or later. A region is of the creature's hue when its hue is within `HUE_REACH` = 30 degrees of the species' hue, around the circle. *Why:* growth is tied to exploration, the game's one subject. A creature does not change because it fought more but because the player has come to know the place it belongs to, and the reveal's stages already measure exactly that. The tolerance lets a region painted a little off the species' hue still count, and an achromatic species, which belongs to no hue, cannot have a form (the format reports it).

The rules cannot read the world, so `readyToChange(creature, species, regions)` takes the figures as plain values: for each region its `hue` and `shares`, the share of its tiles at each reveal stage in `REVEAL_STAGES` order, which is what `attunement()` in `src/world/attunement.ts` returns. It answers `{ ready: true, into }` or a sentence saying what is missing, such as how far the attunement has come.

`change(creature, from, to, moves)` returns the creature as the new form and never changes its input: the same level, experience, variation and known moves with their uses, and the same share of its maximum vigor (rounded, at least 1 for a living creature; a fainted one stays at 0). Moves the new form's learnset teaches at or below the level are added when fewer than four are known, and the rest are listed as `pending`. *Why:* a change should feel like growing, not starting over, so nothing is lost, and the new form's own moves arrive straight away because it has by definition been at that level a while.

The format checks that the target exists, that no species becomes itself, and that the chain of forms never loops (`checkForms`).

**In play** (`src/sim/growth.ts`, `applyGrowth`, pinned by `tests/growth-play.test.ts`). The simulation asks the rule at the three moments something that feeds it can have changed: when a battle is left (after `battle-ended`, because a level may have been gained), in a step in which a tile reached a new reveal stage (because a region's attunement may have risen), and when a one-shot deed has been applied (a finished task, a capture, a script's `deed` step, which may open another map or a whole region with no tile near the player reaching a stage). A creature below the level its form asks for costs no look at the maps. The figures are those of every region of every map of the game, in map order, so a region of the creature's hue on any map counts. Creatures of the party are asked first, then those in storage, each in list order. A creature that is ready is replaced by `change`'s result in the same place, and a `creature-changed` event is raised (`from`, `into`, `level`, `where`, `index`, the moves `learned` and the `pending` ones the new form had no room for); a form that is itself ready changes again in the same pass, which `checkForms` keeps finite. Pending moves are not offered: the creature keeps the four it knew. The new form is noted in the knowledge book as held, so the index shows it as captured and a high enough level as mastered. The change draws no random number and the result lives in the party and storage, so it is the same on every run, in every view and in a recording, and it is saved. The presentation says it in the active language with the interface strings `growth.changed` and `growth.learned` (`src/ui/growth.ts`), through the box a script's lines use but never over one: the line waits in a queue (`src/ui/notices.ts`) until no box is open, no script is running or waiting and no battle is on, and one box is shown for each creature that changed. The cue is the one of a lit beacon. *Why:* the rule was only worth having if play can reach it, and these are the moments at which its inputs move; asking at no other time keeps a step that changes nothing free. A box replaces the one open, so a line shown the moment it happened could cover a page of a script the player had not read, and closing it would confirm that page unseen.

## Items

A project may declare an optional top-level `items` list: `{ id, name, kind, description?, amount?, stat? }`. The inventory is counts by item id in the story's progress (`give` and `take` steps, `item:<id>` conditions; [SCRIPTS.md](SCRIPTS.md)); the list gives each id a name, a description and a use.

| Kind | Fields | Effect |
|---|---|---|
| `tonic` | `amount` 1 to 999 | Restores that much vigor, never past the maximum, in or out of battle. Refused when the creature has fainted or is at full vigor. |
| `whetstone` | `stat` (force, guard or pace), `amount` 1 to 3 | In battle only: the result carries a `boost` of that many steps in the stat for the rest of the battle, and the creature is unchanged. Refused outside battle and for a fainted creature. |
| `key` | none | Has no use of its own; scripts test for it with `item:<id>`. Always refused with a sentence. |
| `lens-filter` | `amount` 1 to 50 | Not used on a creature. It shifts capture odds by `amount` percentage points; `captureShift(item)` returns the number for the capture rule to read. |

`checkItems` reports a missing or forbidden `amount` or `stat` for each kind and an `amount` outside the ranges above. `useItem(item, target, { where, species, name? })` returns `{ ok: true, creature, message, boost? }` or `{ ok: false, reason }`, and never changes its input. Only a tonic can be used outside battle (`usableInField`). *Why:* a tonic restores a flat amount rather than a share so that a stronger tonic stays worth carrying as creatures grow; a whetstone is a stage step rather than a stat change because the battle already has stages that reset when a creature leaves play, which is the "temporary" the item promises; keys and lens filters are plain data so that stories and the capture rule can read them without this file knowing about either.

The pause menu's Bag (`src/ui/screens/bag.ts`) lists what is held with counts, shows an item's description, and uses a tonic on a chosen party member, spending one when it works. Using an item in battle as a turn action is under Battles below.

## Meeting creatures

A project's `encounters` tables belong to zone ids painted on a map's `encounters` layer (`src/world/encounters.ts`, `src/sim/encounters.ts`). Each tile the player enters by walking, in a tile with a zone that has a table, makes one roll from the game's encounter generator:

1. A draw is compared with the table's `chance`; at or above it, nothing is met.
2. Otherwise a second draw picks an entry, each with the share `weight` over the table's total weight.
3. A third draw picks the level, evenly from the entry's `min` to `max`.

The generator's start is derived from the project's id, so each project has its own luck, and its state is saved with the game and replayed with a recording. An `encounter` event carries the species, level, tile and zone, and `known`: whether the tile has reached the Mono stage, which tells a screen whether to name the creature or say that something stirs.

An encounter begins a wild battle in the same step. Its foe's variation and the battle's own seed are drawn from the same generator, so a roll and the battle after it are one deterministic sequence. A game with no encounter tables rolls nothing.

## Battles

Implemented as pure functions in `src/rules/battle.ts`, pinned by `tests/battle.test.ts`. A battle has two sides, the player's (side 0) and the opponent's (side 1), each a party of one to six creatures (`MAX_PARTY`) with one in play. A battle is plain data, including its seeded generator (a seed and a count of draws made), so a whole battle can be saved, resumed and replayed. `choose(battle, [action0, action1], data)` returns the next battle and the list of events that tell, in order and with their numbers, what happened; it never changes the battle it is given, and an action that is not allowed throws a sentence. A battle begins with each side's first creature that can fight in play.

Kinds: `wild` (exactly one opposing creature; running and capture are allowed) and `trainer` (a party; neither is allowed). A battle ends with an outcome of `won`, `lost`, `fled` or `captured`.

**Actions.** Each side submits one action: use a move (by position, one to four), switch to another standing creature, or the scramble (below). The player's side may also run (wild battles only), attune the lens to capture (wild battles only, below), or use an item from the bag (below). `legalActions` lists the moves, scramble, switches and run; capture and items have their own checks (`canCapture`, `itemProblem`) so callers that compare `legalActions` lists are unaffected.

**Turn.** Actions that are not moves (a switch, a run, a capture, an item) come before moves. Among actions of the same kind the higher staged pace goes first, and an exact tie is settled by one seeded draw. *Why:* leaving is quicker than any attack, so a switch is a real escape; pace decides everything else, and a draw keeps ties fair and replayable. Order is fixed at the start of the turn from the paces then. A creature that faints before its action does not act, and nothing more happens once the battle has an outcome.

**Stages.** Each creature in play has a stage from -6 to 6 (`MAX_STAGE`) for force, guard and pace, reset to 0 when it leaves play. A staged stat is `floor(stat * (4 + s) / 4)` for `s >= 0` and `floor(stat * 4 / (4 - s))` for `s < 0`, never below 1. *Why:* each step up adds a quarter of the stat (2.5 times at the top) and each step down divides by one more quarter (0.4 times at the bottom), so raising and lowering are not mirror images that cancel into nothing, and a step is felt at any level.

**Accuracy.** A move with accuracy below 100 draws a whole number from 0 to 99 and hits if it is below the accuracy; moves at 100 draw nothing. A used move spends one use whether it hits or not. *Why:* a missed attempt still costs; certain moves leave the generator untouched so they cannot disturb replays.

**Damage.** A `strike` or `surge` move with power above 0 that hits does

    base = floor(power * (level + 9) * attack / (guard * 36))
    damage = max(1, floor(base * spread * hue / 10000))

where `attack` is the user's staged force (`strike`) or staged pace (`surge`), `guard` is the target's staged guard, `level` is the user's level, `spread` is a whole number from 90 to 100 drawn once, and `hue` is the hue chart's multiplier (`effectiveness` of the move's hue against the target species' hue) as a whole percent. The damage actually dealt is capped at the target's remaining vigor. The event says whether the hit was strong (above 100), weak (below) or even. *Why:* the `(level + 9)` factor tracks how vigor grows, so a move of power 45 takes roughly a quarter to a third of an equal creature's vigor at every level, and a fight lasts a few hits; dividing by 36 sets that scale; the spread keeps two equal hits from being identical; and a hit always does at least 1 so no hit is wasted.

**Effects.** After a hit (or after any move that does not miss, for a `support` move) effects apply in order to their targets, skipping a target that has fainted. `raise` and `lower` change the stat's stage by `amount`, clamped to the bounds; the event reports the change actually made. `mend` restores `floor(max vigor * amount / 100)` (at least 1) up to the maximum. `recoil` takes back `floor(damage dealt * amount / 100)` (at least 1, at most the target's vigor) from its target, normally the user, and does nothing if no damage was dealt. *Why:* clamping and reporting the real change lets a screen say "cannot go higher"; a 1 minimum makes small percentages still count.

**Uses and the scramble.** A creature that has no uses left in any move may attack only with the scramble (`SCRAMBLE`; it may still switch): a typeless strike of power 30 and accuracy 100, whose hue multiplier is therefore 1, that costs no use and hurts the user by 25 percent of the damage dealt. *Why:* a battle can never stall with no legal action, and the recoil makes a spent creature's last resort costly, so restoring uses matters.

**Running.** A run succeeds if a draw from 0 to 99 is below `min(100, floor(100 * ownPace / (ownPace + foePace)) + 15 * failedAttempts)`, with staged paces and `RUN_BONUS` = 15. *Why:* faster creatures slip away more easily, and every failure makes the next try likelier, so running always works eventually.

**Fainting and ending.** A creature at 0 vigor faints. When the opponent's creature faints, the experience award (see above) is split evenly, at least 1 each, among the standing creatures of side 0 that have been in play since that opponent's creature appeared, and each gain is reported with any level-ups and moves learned. If a side still has standing creatures, it must send one in before the next turn (a `replace` step in which only that side submits a switch); the stages of the new creature start at 0. When a side has none left the battle ends: `won` if the opponent's party is out, `lost` if the player's is, `fled` after a successful run, `captured` after a capture. If one blow empties both parties through recoil, the side that struck wins. *Why:* sharing keeps a substitute's brief appearance from earning a full award, and the tie rule gives mutual knockouts a single answer.

### Capture

Capture is *attuning* the lantern-lens to a creature in a wild battle (`src/rules/capture.ts`, pinned by `tests/capture.test.ts`). It is a battle action, `{ kind: 'capture' }`, legal only for the player's side, only in a wild battle and only while a turn is being chosen (`canCapture(battle, side)`). It comes before moves in the turn, like a switch or a run, so a failed attempt costs the turn: the opponent then acts. One draw is made from the battle's own generator.

    weakness = 1 - vigor / maxVigor
    accord   = (1 + cos(lensHue - creatureHue)) / 2      (0.5 when either hue is missing)
    pull     = 0.5 * weakness + 0.3 * accord + 0.2 * familiarity
    odds     = round(min(0.95, 0.05 + 0.90 * pull + shift / 100) * 100) / 100
    success  = draw < odds

- **Weakness** is the share of the creature's vigor already lost. *Why:* a creature worn down has little left to resist the lens, and it is the one ingredient the player changes during the fight, so fighting and collecting pull against each other (strike too hard and it faints, which ends the chance).
- **Accord** is how near the lens's setting is to the creature's signature hue: 1 when equal, 0.5 a quarter of the wheel apart, 0 when opposite. The lens is set to the signature hue of the region the player stands in when the battle is played (`BattleData.lensHue`). *Why:* the lens shows each region in its own colour, so a creature that matches the colour it is seen in is easy to hold in the glass, and travelling to the creature's own region (or the one across from a rival's) matters. A creature without a hue, or a battle without a lens hue, takes the middle value (`NEUTRAL_ACCORD`), so neither helps nor hinders.
- **Familiarity** is the species' knowledge value from the index (0 unmet, 0.2 to 0.45 seen, 0.5 captured, 1 mastered; `BattleData.knowledge`, absent means 0). *Why:* the lens is easier to attune to what the player already understands, and it rewards looking before reaching.
- **Shift** is the percentage points a lens filter has added (below); it is 0 otherwise.
- **Floor and ceiling.** The weights sum to 1 (`WEAKNESS_WEIGHT`, `ACCORD_WEIGHT`, `FAMILIARITY_WEIGHT`) and every ingredient is clamped to 0..1, so before the shift the odds lie between `CAPTURE_FLOOR` = 0.05 and `CAPTURE_CEILING` = 0.95, and the shift cannot lift them past the ceiling. *Why:* no attempt is hopeless (a patient player always has a chance) and none is certain (a failure is always possible, so the turn always costs something). The odds are non-decreasing in each ingredient.

The resolver adds the action `capture`, the event `capture-attempt` (`species`, `odds`, `roll`, `success`) and the end state `captured` (an `end` event follows a success). On success the battle ends without experience, and the simulation keeps the opposing creature when the battle is left: it joins the party or, when the party is full, storage (`addCreature`), its species becomes `captured`, and the first capture of a species asks for a capture deed, a small circle of exploration (`CAPTURE_RADIUS` = 3 tiles, `CAPTURE_AMOUNT` = 0.25) opened once at the player (`src/sim/capture.ts`).

### Items in battle

`src/rules/battle-items.ts`, pinned by `tests/battle-items.test.ts`. The player's turn action `{ kind: 'item', index }` uses one item from the bag. `index` is the item's position in the project's `items` list (so only the first `MAX_BATTLE_ITEMS` = 40 can be used in battle); the opponent never uses one. It is legal only for the player's side while a turn is being chosen. The simulation spends one of the item from the inventory when the action resolves, and refuses it without spending anything when none is held. The battle's Bag (`battleBag` in `src/sim/battle-bag.ts`) lists the held items that a battle could use, each with whether it can be used now and why not; a `key` is left out.

- A `tonic` restores its `amount` of vigor to the creature in play, capped at its maximum, with the same refusals as outside battle (fainted, already full). The events are `item` (`effect: 'heal'`) and then `mend` with the amount.
- A `lens-filter` raises the odds of the *next* capture attempt of this battle by `captureShift(item)` percentage points. The shift is held in the battle (`Battle.lensShift`, present only while above none), several filters add up to at most `MAX_LENS_SHIFT` = 50, a filter that would add nothing is refused, and the next attempt spends the whole shift whether it succeeds or not. It is refused in a trainer battle.
- A `whetstone` raises its stat by its steps for the creature in play (an `item` event, then the `stage` event); the stage resets when the creature leaves, as every stage does.
- A `key` is refused with a sentence.

Using an item costs the turn. It comes before moves, like a switch, a run or a capture, so the opponent's action follows it in the same turn. *Why:* an item that cost nothing would make the bag a free second action every turn; ranking it with the other non-move actions keeps one rule for "things that are not an attack", and letting the lens filter carry over to the next attempt makes it a plan (spend a turn now, win the attempt later) instead of a coin flip with extra steps.

### Opponents

`src/rules/opponent.ts`, pinned by `tests/opponent.test.ts`. A creature in the wild picks among what it may do, evenly, from a generator fixed by the battle's seed and where the battle stands (`src/sim/battles.ts`). A challenger plays at its `skill`, and `chooseOpponentAction(battle, side, data, skill)` always returns one of `legalActions(battle, side)`, so `choose` never refuses it. Without a generator passed in, the choice is a fixed function of the battle (its seed, draws so far, turn and the side), so a recorded session replays exactly. No opponent uses an item, runs or attunes the lens.

| Skill | How it chooses |
|---|---|
| `novice` | Evenly among the legal actions, switches included. |
| `steady` | Attacks. It leaves out a support move that could change nothing (a mend at full vigor, a boost or drop already at its limit). Among the striking moves it ranks by a score in which the hue multiplier counts most (a million points for each whole unit, against at most 25,000 for `power * accuracy`), then `power * accuracy`, then the move with more uses left, and follows the best one 85 percent of the time (`STEADY_FOCUS`); otherwise it tries any sensible move. With no striking move it picks among the sensible ones, then scrambles, then switches. It never switches of its own accord. |
| `keen` | Scores every move by the damage it is expected to do. |

A keen opponent's reading:

- The expected damage of a move is its damage at a spread of 95, after the hue chart and the stages, capped at the foe's remaining vigor, times its accuracy. A move's score is that damage as a share of the foe's maximum vigor, plus 0.5 times its accuracy when the blow would fell the foe outright. Recoil subtracts the share of the user's vigor it costs.
- A mend counts for nothing when the foe's best blow is at least 90 percent of what it heals. Otherwise it is worth `1.5 * share + 0.5` when the user is below 40 percent of its vigor (`LOW_VIGOR` = 0.4) and `0.1 * share` when it is not, where `share` is the fraction of maximum vigor restored.
- A raise or a drop of a stage that has room to move is worth `0.06` for each step that fits, while the foe would last more than two turns.
- It breaks a near tie in favour of the move with more uses left, sparing the one running low, and chooses evenly among exact ties.
- It switches only out of a matchup it is losing: when the turns it needs to fell the foe exceed the turns the foe needs to fell it. It then goes to a creature whose margin, counting one free hit taken on the way in, is positive and better than the present one by at least `SWITCH_MARGIN` = 0.75 turns.

When a fallen creature must be replaced, a `novice` sends in any standing creature, a `steady` opponent the one whose best move is strongest against the foe by the hue chart, and a `keen` one the one with the highest sum of its turn margin against the foe (the turns the foe needs to fell it less the turns it needs to fell the foe) and its share of full vigor. An opponent reads only the battle and the project's data; it never sees what the other side has chosen this turn.

### Trainer battles

A challenger's battle is a `trainer` battle with the whole party in the order given. The foe's creatures are made with `createCreature` from the encounter generator, like a wild creature. Fainted creatures are replaced at once from the party; the player has nothing to decide for them. Experience is awarded for every creature that falls, and the battle ends `won` when the party is out.

### In the simulation

`src/sim/battles.ts` holds a battle in the game state, feeds it the player's choice and the opponent's, and carries the result back to the party. Because the battle is part of the state, every view, saves and replays agree on it, and while one is on the world stands still: the player cannot move, no script advances and no time passes. Every view draws the battle from the same state ([ARCHITECTURE.md](ARCHITECTURE.md), [TRIPLE_VIEW.md](TRIPLE_VIEW.md)).

- **Begin.** An `encounter` event, or a `battle-requested` event from a script or a challenger, starts a battle in the same step, if no battle is on, some creature in the party has vigor above 0, and the opponent's species and level (1 to 50) exist. Otherwise `beginBattle` returns false and changes nothing. The first opponent that can begin does. A script that waits for a battle that cannot begin is released.
- **Play.** Each step takes the `battle` choice of the intent, asks the opponent's policy for the other side, resolves the turn, and queues a `battle-turn` event with the events of what happened. A replacement owed only by the opponent is made at once.
- **Leave.** A finished battle stays in the state, so a presentation can still tell its last events, until a `confirm` arrives. Then the surviving party goes back, a captured creature is kept, the opposing creatures are noted as seen, a challenger who lost has its flag set, the script waiting on the battle goes on, and `battle-ended` is raised. After a `lost` battle the party recovers (below).

**Recorded choices.** A battle choice is one whole number in a recording: 0 none, 1 to 4 a move by position, 5 scramble, 6 run, 7 capture, 11 to 16 a switch to a party position, and 20 to 59 a bag item by its position in the project's items (`ITEM_CODE_BASE` = 20). *Why a position, not an id:* a recording stores one whole number for each choice, and a project's own item list is the one place that gives a position a meaning.

## Resting and recovering

The game remembers one **rest point**: a map and a tile. A new game's rest point is the tile the start map begins the player on, so a game that has never rested still has somewhere to come back to (`src/sim/rest.ts`, pinned by `tests/rest.test.ts`).

**Resting.** The script step `rest` ([SCRIPTS.md](SCRIPTS.md)) heals every creature in the party to full vigor and full uses of each move, and makes the map and tile the player stands on the rest point. A later rest replaces the earlier one. Creatures in storage are not carried and are not healed.

**A lost battle.** When the player leaves a battle that was `lost`, the party is healed in the same way, the player is put on the rest point (on another map if that is where it is; `map-left` and `map-entered` are raised as for a warp), and a `party-recovered` event is raised with the place. A walk in progress is dropped. The presentation says one line (the interface string `rest.recovered`). Nothing else changes: flags, items, exploration, captures, what was learned of the species met, and the rest point itself stay as they were. *Why:* losing should cost the walk back and the fight, not the game, and a rule with no penalty beyond that is simple to tell the player.

**No battle without a fighter.** A battle begins only if some creature in the party has vigor above 0; `beginBattle` returns false and changes nothing otherwise, whether an encounter, a script or a challenger asked. With recovery after a loss this is a guard, not a state the game can stay in.

*Saves.* The rest point is saved only once one has been set (`rest: { map, x, y }`); a save without it loads with the start as the rest point. It is not part of the replay digest: what it moves, the player, is.

## Rules a game can tune

Every number named above as a constant is the default of a rule a project may tune without code. `src/rules/ruleset.ts` holds `Rules`, `DEFAULT_RULES` (each default is the constant of the file that owns it, so a game that sets nothing plays as it always did) and the ranges the validator checks; the project's fields are in [PROJECT_FORMAT.md](PROJECT_FORMAT.md#rules). The game state carries the rules in force (`state.rules`), and a battle reads the same object through its data (`BattleData.rules`), so the resolver stays a pure function of what it is given.

| Rule | What it changes | Default is |
|------|-----------------|------------|
| `sightRadius`, `beaconRadius` | The reach of walking and of a lit beacon (`TUNING.sightRadius` and `TUNING.beaconRadius` in `src/sim/step.ts` read the defaults). | the constants in `DEFAULT_RULES` |
| `capture` | The floor and ceiling of the odds and the weights of weakness, accord and familiarity ([Capture](#capture)). | `CAPTURE_FLOOR`, `CAPTURE_CEILING`, `WEAKNESS_WEIGHT`, `ACCORD_WEIGHT`, `FAMILIARITY_WEIGHT` |
| `levelCap` | The highest level experience gives. A creature above a lowered cap keeps its level and its experience. | `MAX_LEVEL` |
| `partySize` | How many creatures the party holds; a capture, a withdrawal and a starting party go to storage or are refused beyond it. | `PARTY_SIZE` |
| `experience` | `quadratic * n * n + linear * n` for reaching level `n + 1`, so the curve of [Experience and levels](#experience-and-levels) is the default `6` and `4`. | `DEFAULT_EXPERIENCE_CURVE` |
| `foeDamage` | A percent of every hit the opposing side lands, at least 1 damage still. | 100 |
| `experienceGain` | A percent of the experience a won fight gives, before it is shared. | 100 |

*Why a battle's rules are not saved with it:* a battle is plain data that must replay from its seed; the rules come from the project and the difficulty, which are fixed for the game or chosen through a recorded menu change.

### Difficulty

A project may list named presets (`difficulties` in the project). A preset changes only `sightRadius`, `beaconRadius`, `capture`, `foeDamage` and `experienceGain`, because a change to the level cap, the party size or the curve in the middle of a game could leave a saved creature illegal. Choosing one (Settings, Difficulty) is the menu action `difficulty` ([TESTING.md](TESTING.md#recordings)): it replaces `state.rules` and the rules a battle reads at once, is refused while a battle is on, is saved with the game when it is not the standard and is part of the replay digest from then on. A new game starts on the difficulty chosen last (`difficulty` in the settings), and a game that is resumed keeps the one it was saved on.

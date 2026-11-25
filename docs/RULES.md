# Rules

The numbers behind creatures. Every formula here is implemented as a pure function in `src/rules/creature.ts` and pinned by `tests/creature.test.ts`. They were designed for this game; change them there and here together.

Terms: **base** is a species' stat from the project (1 to 255), **level** runs from 1 to 50 (`MAX_LEVEL`), a **quirk** is an individual's small flat bonus (0 to 5) per stat, and a stat is one of `vigor`, `force`, `guard`, `pace`. All divisions round down.

## Individual creature

A creature is: its species id, level, total experience, current vigor, known moves (each with the uses it has left, at most four), and its variation (four quirks). Level follows from experience and is stored beside it for convenience.

**Variation.** `rollVariation(seed)` draws four integers from 0 to 5, in the order vigor, force, guard, pace, from `createRng(seed)`. It is fixed for life. *Why:* a small flat bonus separates two creatures of one species without ever making one a different creature; the same seed always gives the same individual, so captures and tests replay.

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

where `yield` is the defeated species' optional `yield` field (default 40). *Why:* worth scales with the foe's level and with how rare or strong its species is, and the `+ 1` means even the weakest win is progress. Who shares the award is for the battle rules to decide.

**Levelling up.** When experience crosses a threshold the level rises (several at once if enough). Current vigor rises by the gain in maximum vigor over those levels, so a hurt creature is not healed by growing but is never made weaker; a fainted creature (vigor 0) stays at 0. *Why:* growth is a reward, not a free heal.

## Moves

A species' `moves` are what it knows when created. Its optional `learnset` lists `{ level, move }` pairs (levels 2 to 50). A creature created at level `L` knows the starting moves followed by every learnset move at or below `L` (earlier levels first), and when that is more than four, the latest four. On a level-up each newly reached learnset move is learned if there is room; otherwise it is reported as pending and the player chooses a move to forget (`learnMove` with a position). *Why:* a creature should be the same whether it grew to a level or was met there, and the player, not the rules, decides what to give up.

Optional move fields, with the defaults used when they are absent:

| Field | Meaning | Default |
|---|---|---|
| `accuracy` | Chance to hit, 1 to 100 | 100 |
| `category` | `strike` damages using force, `surge` damages using pace, `support` does no damage | `strike` |
| `uses` | Uses before the move must be restored, 1 to 99; a creature starts with all of them | 20 |
| `effects` | Up to four side effects | none |

Two attacking categories exist so that pace can matter beyond turn order; both are defended by guard. The damage formula belongs to the battle resolver and is defined under Battles below.

An effect is `{ kind, amount, stat?, target? }`:

| Kind | Meaning of `amount` | Needs `stat` | Default target |
|---|---|---|---|
| `raise` | Steps up for `stat`; 1 to 6 are meaningful | yes | `self` |
| `lower` | Steps down for `stat` | yes | `foe` |
| `mend` | Percent of the user's maximum vigor restored | no | `self` |
| `recoil` | Percent of the damage dealt that the user takes back | no | `self` |

The format checks each field's range and spelling but not which fields go with which kind; `checkMoves` in `src/rules/battle.ts` reports a `raise` or `lower` without a `stat`, and `validateProject` includes its findings. `moveDetails` fills in the defaults and the resolved target.

## Party and storage

The player carries at most `PARTY_SIZE` = 6 creatures, in an order they choose. Creatures beyond that wait in storage, which holds at most `STORAGE_SIZE` = 60. *Why:* six is few enough that every member matters and the order means something, and storage is large enough that it is a place to keep things rather than a limit to fight. All of the functions in `src/rules/party.ts` return new values and never change their input; a refusal is a `{ ok: false, reason }` with a sentence, never an exception.

| Change | Rule |
|---|---|
| Add | A new creature joins the party if there is room, otherwise storage, and the result says which (`placed`). It is refused only when both are full. |
| Reorder | Moves one member to another position; those between shift by one. |
| To storage | Refused when storage is full, or when it would leave the party with no creature able to act. |
| To party | Refused when the party is full. |
| Release | Refused for the last creature in the party, and when it would leave nobody able to act. A stored creature can always be released. |

A creature is *able to act* while its vigor is above 0. *Why:* a party of only fainted creatures could not do anything, so the rules never let the player arrange one by hand.

A project may name a starting party with the optional top-level `start`: `{ "party": [{ "species", "level" }] }`, up to six entries in order. Each is created with `createCreature`, its variation seeded from its position in the list, and its species starts out captured. Without `start` the player begins with no creatures.

## Change of form

A species may name a form it becomes, with the optional `becomes`: `{ "species", "level"?, "attunement": { "stage", "share" } }`. A creature of it is **ready to change** when it has reached `level` (if given) and the player is attuned to a region of the creature's own hue: at least `share` of that region's tiles are at `stage` (`sketch`, `mono`, `spectrum` or `metallic`) or later. A region is of the creature's hue when its hue is within `HUE_REACH` = 30 degrees of the species' hue, around the circle. *Why:* growth is tied to exploration, the game's one subject. A creature does not change because it fought more but because the player has come to know the place it belongs to, and the reveal's stages already measure exactly that. The tolerance lets a region painted a little off the species' hue still count, and an achromatic species, which belongs to no hue, cannot have a form (the format reports it).

The rules cannot read the world, so `readyToChange(creature, species, regions)` takes the figures as plain values: for each region its `hue` and `shares`, the share of its tiles at each reveal stage in `REVEAL_STAGES` order, which is what `attunement()` in `src/world/attunement.ts` returns. It answers `{ ready: true, into }` or a sentence saying what is missing, such as how far the attunement has come.

`change(creature, from, to, moves)` returns the creature as the new form and never changes its input: the same level, experience, variation and known moves with their uses, and the same share of its maximum vigor (rounded, at least 1 for a living creature; a fainted one stays at 0). Moves the new form's learnset teaches at or below the level are added when fewer than four are known, and the rest are listed as `pending`. *Why:* a change should feel like growing, not starting over, so nothing is lost, and the new form's own moves arrive straight away because it has by definition been at that level a while. Changing is a choice offered to the player when the creature is ready; nothing in these rules changes a creature by itself.

The format checks that the target exists, that no species becomes itself, and that the chain of forms never loops (`checkForms`). Optional, so no migration.

## Items

A project may declare an optional top-level `items` list: `{ id, name, kind, description?, amount?, stat? }`. The inventory is counts by item id in the story's progress (`give` and `take` steps, `item:<id>` conditions); the list gives each id a name, a description and a use. When a project declares any items, validation requires every `give`, `take` and `item:<id>` condition in its scripts to name a declared one; a project with no list accepts any id.

| Kind | Fields | Effect |
|---|---|---|
| `tonic` | `amount` 1 to 999 | Restores that much vigor, never past the maximum, in or out of battle. Refused when the creature has fainted or is at full vigor. |
| `whetstone` | `stat` (force, guard or pace), `amount` 1 to 3 | In battle only: the result carries a `boost` of that many steps in the stat for the rest of the battle, and the creature is unchanged. Refused outside battle and for a fainted creature. |
| `key` | none | Has no use of its own; scripts test for it with `item:<id>`. Always refused with a sentence. |
| `lens-filter` | `amount` 1 to 50 | Not used on a creature. It shifts capture odds by `amount` percentage points; `captureShift(item)` returns the number for the capture rule to read. |

`useItem(item, target, { where, species, name? })` returns `{ ok: true, creature, message, boost? }` or `{ ok: false, reason }`, and never changes its input. *Why:* a tonic restores a flat amount rather than a share so that a stronger tonic stays worth carrying as creatures grow; a whetstone is a stage step rather than a stat change because the battle already has stages that reset when a creature leaves play, which is the "temporary" the item promises; keys and lens filters are plain data so that stories and the capture rule can read them without this file knowing about either. Using an item in battle as a turn action is the next section.

The pause menu's Bag (`src/ui/screens/bag.ts`) lists what is held with counts, shows an item's description, and uses a tonic on a chosen party member, spending one when it works.

### Items in battle

`src/rules/battle-items.ts`, pinned by `tests/battle-items.test.ts`. The player's turn action `{ kind: 'item', index }` uses one item from the bag. `index` is the item's position in the project's `items` list (so only the first `MAX_BATTLE_ITEMS` = 40 can be used in battle); the opponent never uses one, and `legalActions` does not list it, as with capture. It is legal only for the player's side while a turn is being chosen. The simulation spends one of the item from the inventory when the action resolves, and refuses it without spending anything when none is held.

- A `tonic` restores its `amount` of vigor to the creature in play, capped at its maximum, with the same refusals as outside battle (fainted, already full). The events are `item` (`effect: 'heal'`) and then `mend` with the amount.
- A `lens-filter` raises the odds of the *next* capture attempt of this battle by `captureShift(item)` percentage points. The shift is held in the battle (`Battle.lensShift`, present only while above none), several filters add up to at most `MAX_LENS_SHIFT` = 50, a filter that would add nothing is refused, and the next attempt spends the whole shift whether it succeeds or not. It is refused in a trainer battle. In `captureOdds` the shift is added after the three ingredients and the sum still stops at `CAPTURE_CEILING`.
- A `whetstone` raises its stat by its steps for the creature in play (an `item` event, then the `stage` event); the stage resets when the creature leaves, as every stage does.
- A `key` is refused with a sentence.

Using an item costs the turn. It comes before moves, like a switch, a run or a capture, so the opponent's action follows it in the same turn. *Why:* an item that cost nothing would make the bag a free second action every turn; ranking it with the other non-move actions keeps one rule for "things that are not an attack", and letting the lens filter carry over to the next attempt makes it a plan (spend a turn now, win the attempt later) instead of a coin flip with extra steps. *Why a position, not an id:* a recording stores one whole number per choice (code `20 + index`, 20 to 59, beside the existing 1 to 7 and 11 to 16, which do not change), and a project's own item list is the one place that gives a position a meaning.

## Knowledge of species

Each species has a level of knowledge and a number from 0 to 1 that the index draws it with (through the reveal). A species the player has not met is `unmet`, value 0, and has no entry.

| Level | Value | How it is reached |
|---|---|---|
| `unmet` | 0 | the start |
| `seen` | 0.2, rising by 0.05 per further sighting to at most 0.45 | `recordSighting` |
| `captured` | 0.5 | `recordCapture`, or holding a creature of the species |
| `mastered` | 1 | `recordMastery` |

Levels only rise: a sighting of a captured species, or a capture of a mastered one, changes nothing. **Mastery** means a captured species has had a creature of it reach level `MASTERY_LEVEL` = 20 (`recordMastery(book, species, creatureLevel)` ignores a lower level and a species not yet captured; `noteHeld` applies capture and mastery for every creature held). *Why:* reaching a level is something the player did with the species, not something that happened to them, and 20 is partway up the 50 levels so it takes real play. The values sit in the bands of the reveal ramp: seen is still gray but clearing, captured has colour, mastered is fully revealed.

## Battles

Implemented as pure functions in `src/rules/battle.ts` and pinned by `tests/battle.test.ts`. A battle has two sides, the player's (side 0) and the opponent's (side 1), each a party of one to six creatures with one in play. A battle is plain data, including its seeded generator (a seed and a count of draws made), so a whole battle can be saved, resumed and replayed. `choose(battle, [action0, action1], data)` returns the next battle and the list of events that tell, in order and with their numbers, what happened; it never changes the battle it is given, and an action that is not allowed throws a sentence. Kinds: `wild` (one opposing creature, running allowed) and `trainer`.

**Turn.** Each side submits one action: use a move (by position), switch to another standing creature, or run (side 0, wild battles only). Switches and runs come before moves. Among actions of the same kind the higher staged pace goes first, and an exact tie is settled by one seeded draw. *Why:* leaving is quicker than any attack, so a switch is a real escape; pace decides everything else, and a draw keeps ties fair and replayable. Order is fixed at the start of the turn from the paces then. A creature that faints before its action does not act.

**Stages.** Each creature in play has a stage from -6 to 6 for force, guard and pace, reset to 0 when it leaves play. A staged stat is `floor(stat * (4 + s) / 4)` for `s >= 0` and `floor(stat * 4 / (4 - s))` for `s < 0`, never below 1. *Why:* each step up adds a quarter of the stat (2.5 times at the top) and each step down divides by one more quarter (0.4 times at the bottom), so raising and lowering are not mirror images that cancel into nothing, and a step is felt at any level.

**Accuracy.** A move with accuracy below 100 draws a whole number from 0 to 99 and hits if it is below the accuracy; moves at 100 draw nothing. A used move spends one use whether it hits or not. *Why:* a missed attempt still costs; certain moves leave the generator untouched so they cannot disturb replays.

**Damage.** A `strike` or `surge` move with power above 0 that hits does

    base = floor(power * (level + 9) * attack / (guard * 36))
    damage = max(1, floor(base * spread * hue / 10000))

where `attack` is the user's staged force (`strike`) or staged pace (`surge`), `guard` is the target's staged guard, `level` is the user's level, `spread` is a whole number from 90 to 100 drawn once, and `hue` is the hue chart's multiplier (`effectiveness` of the move's hue against the target species' hue) as a whole percent. The damage actually dealt is capped at the target's remaining vigor. The event says whether the hit was strong (above 100), weak (below) or even. *Why:* the `(level + 9)` factor tracks how vigor grows, so a move of power 45 takes roughly a quarter to a third of an equal creature's vigor at every level, and a fight lasts a few hits; dividing by 36 sets that scale; the spread keeps two equal hits from being identical; and a hit always does at least 1 so no hit is wasted.

**Effects.** After a hit (or after any move that does not miss, for a `support` move) effects apply in order to their targets, skipping a target that has fainted. `raise` and `lower` change the stat's stage by `amount`, clamped to the bounds; the event reports the change actually made. `mend` restores `floor(max vigor * amount / 100)` (at least 1) up to the maximum. `recoil` takes back `floor(damage dealt * amount / 100)` (at least 1) from its target, normally the user, and does nothing if no damage was dealt. *Why:* clamping and reporting the real change lets a screen say "cannot go higher"; a 1 minimum makes small percentages still count.

**Uses and the scramble.** A creature that has no uses left in any move may only scramble: a typeless strike of power 30 and accuracy 100 that costs no use and hurts the user by 25 percent of the damage dealt. *Why:* a battle can never stall with no legal action, and the recoil makes a spent creature's last resort costly, so restoring uses matters.

**Running.** A run succeeds if a draw from 0 to 99 is below `min(100, floor(100 * ownPace / (ownPace + foePace)) + 15 * failedAttempts)`, with staged paces. *Why:* faster creatures slip away more easily, and every failure makes the next try likelier, so running always works eventually.

**Fainting and ending.** A creature at 0 vigor faints. When the opponent's creature faints, the experience award (see above) is split evenly, at least 1 each, among the standing creatures of side 0 that have been in play since that opponent's creature appeared, and each gain is reported with any level-ups and moves learned. If a side still has standing creatures, it must send one in before the next turn (a `replace` step in which only that side submits a switch); the stages of the new creature start at 0. When a side has none left the battle ends: `won` if the opponent's party is out, `lost` if the player's is, `fled` after a successful run. If one blow empties both parties through recoil, the side that struck wins. *Why:* sharing keeps a substitute's brief appearance from earning a full award, and the tie rule gives mutual knockouts a single answer.

## Resting and recovering

The game remembers one **rest point**: a map and a tile. A new game's rest point is the tile the start map begins the player on, so a game that has never rested still has somewhere to come back to (`src/sim/rest.ts`, pinned by `tests/rest.test.ts`).

**Resting.** The script step `rest` (docs/SCRIPTS.md) heals every creature in the party to full vigor and full uses of each move, and makes the map and tile the player stands on the rest point. A later rest replaces the earlier one. Creatures in storage are not carried and are not healed. The starter's `hearth-note` in the hut rests the party (its script says the note, rests, then says so).

**A lost battle.** When the player leaves a battle that was `lost`, the party is healed in the same way, the player is put on the rest point (on another map if that is where it is; `map-left` and `map-entered` are raised as for a warp), and a `party-recovered` event is raised with the place. The presentation says one line (the interface string `rest.recovered`). Nothing else changes: flags, items, exploration, captures, what was learned of the species met, and the rest point itself stay as they were. *Why:* losing should cost the walk back and the fight, not the game, and a rule with no penalty beyond that is simple to tell the player.

**No battle without a fighter.** A battle begins only if some creature in the party has vigor above 0; `beginBattle` returns false and changes nothing otherwise, whether an encounter, a script or a challenger asked. With recovery after a loss this is a guard, not a state the game can stay in.

*Saves.* The rest point is saved only once one has been set (`rest: { map, x, y }`); a save without it loads with the start as the rest point. It is not part of the replay digest: what it moves, the player, is.

## Capture

Capture is *attuning* the lantern-lens to a creature in a wild battle (`src/rules/capture.ts`, pinned by `tests/capture.test.ts`). It is a battle action, `{ kind: 'capture' }`, legal only for the player's side and only in a wild battle (`canCapture(battle, side)`; `legalActions` does not list it, so callers that compare its lists are unaffected). It comes before moves in the turn, like a switch or a run, so a failed attempt costs the turn: the opponent then acts. One draw is made from the battle's own generator.

    weakness = 1 - vigor / maxVigor
    accord   = (1 + cos(lensHue - creatureHue)) / 2      (0.5 when either hue is missing)
    pull     = 0.5 * weakness + 0.3 * accord + 0.2 * familiarity
    odds     = round((0.05 + 0.90 * pull) * 100) / 100
    success  = draw < odds

- **Weakness** is the share of the creature's vigor already lost. *Why:* a creature worn down has little left to resist the lens, and it is the one ingredient the player changes during the fight, so fighting and collecting pull against each other (strike too hard and it faints, which ends the chance).
- **Accord** is how near the lens's setting is to the creature's signature hue: 1 when equal, 0.5 a quarter of the wheel apart, 0 when opposite. The lens is set to the signature hue of the region the battle is in (`BattleData.lensHue`). *Why:* the lens shows each region in its own colour, so a creature that matches the colour it is seen in is easy to hold in the glass, and travelling to the creature's own region (or the one across from a rival's) matters. A creature without a hue, or a battle without a lens hue, takes the middle value, so neither helps nor hinders.
- **Familiarity** is the species' knowledge value from the index (0 unmet, 0.2 to 0.45 seen, 0.5 captured, 1 mastered; `BattleData.knowledge`, absent means 0). *Why:* the lens is easier to attune to what the player already understands, and it rewards looking before reaching.
- **Floor and ceiling.** The weights sum to 1 and every ingredient is clamped to 0..1, so the odds lie between 0.05 and 0.95 and never fall or rise outside it. *Why:* no attempt is hopeless (a patient player always has a chance) and none is certain (a failure is always possible, so the turn always costs something). The odds are non-decreasing in each ingredient and strictly rising before rounding.

The resolver adds the action `capture`, the event `capture-attempt` (`species`, `odds`, `roll`, `success`) and the end state `captured` (an `end` event follows a success). On success the battle ends without experience, and the caller keeps the opposing creature: it joins the party or, when the party is full, storage (`addCreature`), its species becomes `captured`, and the first capture of a species asks for a capture deed (`src/sim/capture.ts`).

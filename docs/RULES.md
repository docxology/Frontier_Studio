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

Two attacking categories exist so that pace can matter beyond turn order; both are defended by guard. The damage formula itself belongs to the battle resolver and is not defined here.

An effect is `{ kind, amount, stat?, target? }`:

| Kind | Meaning of `amount` | Needs `stat` | Default target |
|---|---|---|---|
| `raise` | Steps up for `stat`; 1 to 6 are meaningful | yes | `self` |
| `lower` | Steps down for `stat` | yes | `foe` |
| `mend` | Percent of the user's maximum vigor restored | no | `self` |
| `recoil` | Percent of the damage dealt that the user takes back | no | `self` |

The format checks each field's range and spelling but not which fields go with which kind; the battle resolver reports a `raise` or `lower` without a `stat`. `moveDetails` fills in the defaults and the resolved target.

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

## Knowledge of species

Each species has a level of knowledge and a number from 0 to 1 that the index draws it with (through the reveal). A species the player has not met is `unmet`, value 0, and has no entry.

| Level | Value | How it is reached |
|---|---|---|
| `unmet` | 0 | the start |
| `seen` | 0.2, rising by 0.05 per further sighting to at most 0.45 | `recordSighting` |
| `captured` | 0.5 | `recordCapture`, or holding a creature of the species |
| `mastered` | 1 | `recordMastery` |

Levels only rise: a sighting of a captured species, or a capture of a mastered one, changes nothing. **Mastery** means a captured species has had a creature of it reach level `MASTERY_LEVEL` = 20 (`recordMastery(book, species, creatureLevel)` ignores a lower level and a species not yet captured; `noteHeld` applies capture and mastery for every creature held). *Why:* reaching a level is something the player did with the species, not something that happened to them, and 20 is partway up the 50 levels so it takes real play. The values sit in the bands of the reveal ramp: seen is still gray but clearing, captured has colour, mastered is fully revealed.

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

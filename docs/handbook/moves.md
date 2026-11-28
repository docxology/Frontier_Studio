# Moves

The Moves workshop edits the project's moves: each one's name, hue, power, accuracy, category, uses and side effects. Beside the form it draws a hue chart that shows how a move of any hue fares against every species. This page covers the screen and what each field writes. It does not cover how a move is resolved in a battle ([RULES.md](../RULES.md)) or which species know it ([creatures.md](creatures.md)). The code is `src/studio/moves/`; the edits are in `model.ts` and are tested in Node.

## What a move is

A move is an entry of `moves` in `project.json`; [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) lists the fields. In short: an `id` that species use to name it, a `name`, a `hue` or none, a `power`, and optionally an `accuracy`, a `category`, a number of `uses` and a list of `effects`. A species lists the moves it starts with and the moves it learns. In a battle a move's hue against the target species' hue gives a damage multiplier, which is what the chart draws.

## The screen

Three columns: the list, the form and the chart. On a narrow window the chart moves under the others.

### The list

Every move with its category and power, a search box, and **Add a move**. A new move is named "New move", has no hue and a power of 40, and its id is built from the name (`new-move`, then `new-move-2` and so on). Rename it in the form; the id does not change, because species refer to it.

### The form

| Field | Meaning |
|---|---|
| **Name** | What the player sees. |
| **Hue (degrees)** | A number from 0 up to but not including 360, or blank for none (achromatic). |
| **Power** | How hard it hits, 0 to 250. A `support` move does no damage whatever its power. |
| **Accuracy** | The chance to hit, 1 to 100. Blank means 100. |
| **Category** | `strike` damages using force, `surge` damages using pace, `support` does no damage. Blank means `strike`. |
| **Uses** | How many times a creature can use it before it must be restored, 1 to 99. Blank means 20. |
| **Effects** | Up to `MAX_EFFECTS` (4) side effects, headed "Effects (n of 4)". Each has a **Kind**, a **Stat**, an **Amount** and a **Target**, and a **Remove** button; **Add an effect** adds one. |

The kinds are `raise`, `lower`, `mend` and `recoil`. `raise` and `lower` move one of the stats `force`, `guard` or `pace`; `mend` and `recoil` take a percentage and need no stat. Changing a kind keeps the effect coherent: a `raise` or `lower` with no stat is given `force`, and a `mend` or `recoil` loses its stat. The **Target** is `self` or `foe`, or "default", which leaves the field out so the kind's own default applies. A new effect is a `lower` of `guard` by 1. [RULES.md](../RULES.md) has the table with each kind's amount and default target. Leaving a field that has a default blank removes it from the file, so the default applies again.

The workshop does not clamp what you type. The ranges (power, accuracy, uses, amount) belong to the validator: a value outside its range appears in the validation list in the header with its path, such as `moves[1].power`, and the project will not start until you fix it.

Under the form, a line says which species know or learn the move. **Duplicate** copies the move, named `<name> copy`, with its own id. **Delete** removes it unless a species still knows or learns it; then nothing changes and the species are named, so take it off them first. Each change is one undo step. When the workshop is opened from a problem in the validation panel, the field named by the path comes into focus.

### The hue chart

A wheel of every hue showing, for an attack of the chart's hue, the damage multiplier against a defender of each hue in steps of `WHEEL_STEP` (10) degrees. Green is an advantage and red a disadvantage. Under it is the list of the project's species, each with its hue and the multiplier of this attack against it.

The chart follows the selected move. Click the wheel or type a hue under **Attack hue (degrees)** to try another attack, press **Achromatic** to try one with no hue, and **Follow the selected move** to go back to the move's own hue.

The multipliers are `effectiveness` in `src/rules/elements.ts`: an attack is strongest, at one and a half times, against a hue a quarter of the wheel behind its own; weakest, at half, against one a quarter ahead; even against its own hue and its opposite; and always even against or from an achromatic creature. The two directions of any pairing sum to two ([DECISIONS.md](../DECISIONS.md)).

## Using the chart

- To find which hue beats a species, type attack hues into the chart until that species' row shows the largest multiplier. By the rule above it is a quarter of the wheel ahead of the species' own hue.
- An achromatic move is always even. It is a safe default and never an advantage.
- The Playtest's **Battle** tool starts a battle against any species at any level, so a move can be tried at once ([playtest.md](playtest.md)).

## Warnings

A move that no species knows or learns appears in the validation panel as "No species knows or learns 'name'". It is legal, and usually means a species is missing the move. The matching warning for species with no move of their own hue is in [creatures.md](creatures.md).

## By hand

A move is a few lines of JSON, as in step 4 of [the tutorial](tutorial.md). `node tools/frontier.mjs validate <game>` reports a mistake with its path.

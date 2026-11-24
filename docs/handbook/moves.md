# Moves

The Moves workshop edits the project's moves: each one's name, hue, power, accuracy, category, uses and effects. Beside the form it draws a hue chart that shows how a move of any hue fares against every species. Its code is `src/studio/moves/`; the edits are in `model.ts` and are tested in Node.

Everything on this page was read from that code. None of it was walked through in a browser.

## What a move is

A move is an entry of `moves` in `project.json`. Its fields are in [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) and what each means in a battle is in [RULES.md](../RULES.md). In short: an `id` that species use to name it, a `name`, a `hue` (or none), a `power`, and optionally an `accuracy`, a `category`, a number of `uses` and a list of `effects`. A species lists the moves it starts with and the moves it learns; see [creatures.md](creatures.md).

## The screen

Three columns: the list, the form and the chart. On a narrow window the chart moves under the others.

**The list.** Every move with its category and power, a search box, and **Add a move**. A new move is named "New move", has no hue and a power of 40, and its id is built from that name (`new-move`, then `new-move-2` and so on). Rename it in the form; the id does not change, because species refer to it.

**The form** for the selected move.

| Field | Meaning |
|---|---|
| Name | What the player sees. |
| Hue (degrees) | A number from 0 up to but not including 360, or blank for none. |
| Power | How hard it hits. A `support` move does no damage whatever its power. |
| Accuracy | Blank means the default in PROJECT_FORMAT.md. |
| Category | `strike` damages using force, `surge` damages using pace, `support` does no damage. Blank means `strike`. |
| Uses | How many times a creature can use it before it must be restored. Blank means the default in PROJECT_FORMAT.md. |
| Effects | Up to `MAX_EFFECTS` (`model.ts`) side effects. Each has a **Kind**, a **Stat**, an **Amount** and a **Target**, and a **Remove** button; **Add an effect** adds one. |

The kinds are `raise`, `lower`, `mend` and `recoil`. `raise` and `lower` move one of the stats `force`, `guard` or `pace` and need a stat; `mend` and `recoil` take a percentage and need none. RULES.md, "Moves", has the table with each kind's amount and default target. Leaving a field with a default blank removes it from the file, so the default applies again.

The workshop does not clamp what you type. The ranges (power, accuracy, uses and so on) belong to the validator: a value outside its range appears in the validation list in the header with its path, such as `moves[1].power`, and the project will not boot until you fix it.

Under the form, a line says which species know or learn the move. **Duplicate** copies the move, named "<name> copy" with its own id. **Delete** removes it, unless a species still knows or learns it; then nothing changes and the species are named, so take it off them first. Each change is one undo step.

**The hue chart.** A wheel of the whole range of hues showing, for an attack of the chart's hue, the multiplier against a defender of every hue in steps of `WHEEL_STEP` degrees (`model.ts`). Green is an advantage and red a disadvantage. Under it is the list of the project's species, each with its hue and the multiplier of this attack against it. The chart follows the selected move. Click the wheel or type a hue to try a different attack, press **Achromatic** to try one with no hue, and **Follow the selected move** to go back.

The multipliers are `effectiveness` in `src/rules/elements.ts`: an attack is strongest against a hue a quarter of the wheel behind its own, weakest against one a quarter ahead, even against its own hue and its opposite, and always even against or from an achromatic creature. The two directions of any pairing sum to two ([DECISIONS.md](../DECISIONS.md), D-05).

When the workshop is opened from a problem in the validation panel, the field named by the path comes into focus.

## Using the chart

- To find which hue beats a species, type attack hues into the chart until that species' row shows the largest multiplier. By the rule above it is a quarter of the wheel ahead of the species' own hue.
- A species with a hue and no move of that hue draws a warning in the validation panel. It is allowed; it is usually a mistake.
- An achromatic move is always even. It is a safe default and never an advantage.

## What it does not do yet

Battles have no screen yet, so a move cannot be used in the Playtest. The resolver that uses moves is built and tested (`src/rules/battle.ts`).

## By hand

A move is a few lines of JSON, as in the tutorial's step 4. `node tools/frontier.mjs validate <project>` reports a mistake with its path.

# Rules and Look

The Rules and Look workshop tunes what a game plays like and looks like without code: the numbers of its `rules` (how far the player sees, how far a beacon reaches, the odds of an attunement, the level cap, the party size, the experience curve, how hard foes hit, how much experience a fight gives), its named `difficulties` presets, and its `presentation` (the frame each view draws at, the palette of menus and dialogue, and the view a new game starts in). This page covers the screen, what each edit writes and what only a player can judge. It does not cover why the numbers are what they are ([RULES.md](../RULES.md#rules-a-game-can-tune)), the fields as the format defines them ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md#rules), [difficulty presets](../PROJECT_FORMAT.md#difficulty-presets), [presentation](../PROJECT_FORMAT.md#presentation)), the Difficulty row the player sees in Settings ([settings.md](settings.md)) or the colours of the world, which the reveal makes ([regions.md](regions.md)). The code is `src/studio/rules/`; the edits are in `model.ts` and are tested in Node.

## What is written

A project that sets nothing here plays as the engine always has: every field of `rules` is optional and absent means the engine's own value, and so is `presentation`. The workshop writes only what you change. **Reset** removes the key, so a project that goes back to every default carries no `rules`, no `difficulties` and no `presentation` at all, and an undone step puts back exactly what was there, the key or its absence. A rule a game changes changes what its recordings replay to, so a game's stored recordings are checked again after a change ([TESTING.md](../TESTING.md#recordings)).

Every edit is checked by the project's own validator before it is made: the edit is tried on a copy of the project, and one that would make any problem the project did not already have is refused with that problem's sentence, shown under the list on the left, and the form shows the stored value again. A refusal changes nothing and leaves no undo step. That covers the ranges, the rules between numbers (the capture floor below the ceiling, the three capture weights adding up to 1, an experience curve that asks for something) and what the rest of the project says about them (a level cap under a creature the player starts with, or an encounter above it). A palette that is legal but hard to read is not refused; it is warned about, as the validation panel warns ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md#presentation)).

## The screen

Three columns: what to tune, its rules, and the look.

**What to tune.** **The game** is the project's own `rules`. Each difficulty preset the project lists follows it, with how many of its rules differ. **Add a difficulty** adds a preset with no changes (named Easy, then Hard, then numbered); a game lists up to six, and Settings shows a Difficulty row when it lists any, with the game's own rules as the first choice. When the workshop is opened from a row of the validation panel, the preset or the rule the row names is selected and the field is focused.

**Rules.** One row for each number: a slider and a box that set it, the range the validator holds it to (the same numbers as the format's table), where it falls back to, and **Reset**, which is enabled only when the rule is set. Dragging the slider moves the box; the edit is made when you let go. **Sight radius** and **Beacon radius** are in tiles; **Capture floor** and **Capture ceiling** bound the chance of an attunement (the floor stays below the ceiling); **Foe damage** and **Experience gained** are percentages, 100 being the plain rule; **Level cap** and **Party size** are whole numbers up to the engine's own limits; the experience to reach a level is the **quadratic** term times n squared plus the **linear** term times n, with n the level minus one. The three **Capture weights** (how much a foe's weakness, the accord of hues and familiarity count) are set together with **Apply weights**, because they must add up to 1 and so cannot change one at a time; the line beside them shows their sum as you type. **Reset every rule** takes the whole block back.

A **difficulty** shows its **Name** (what Settings shows; translated under `difficulties.<id>.name`, [PROJECT_FORMAT.md](../PROJECT_FORMAT.md#text-in-more-than-one-language)) and its **Id** (which a save and a recording carry, so rename it before a game is played, not after), and only the rules a preset may change: the level cap, the party size and the experience curve shape a party that is already saved and stay with the game. A rule a preset does not set is inherited from the game's, and the row says so. **Remove this difficulty** takes the preset out; removing the last takes the `difficulties` key out with it.

**Playtest it** switches to the Playtest, which reboots by itself whenever the project changes, so what is set here is what plays there. A player chooses a difficulty in Settings ([settings.md](settings.md)).

**Frame sizes.** A row for each registered view with its width and height, from 160 by 100 to 640 by 400 pixels. A view with no frame draws at its own size, shown beside it; setting one dimension sets the frame with the other at the view's own. **Reset** removes the frame.

**Starting view.** The view a new game begins in. The player's own choice in Settings still wins. The first choice leaves it to the engine's first view.

**Palette.** Three colours: the **panel** (the fill of menus and dialogue), the **ink** (the writing) and the **accent** (the edge and the title). The first colour you set starts the palette from the engine's own look, so the other two stay as they were. **Use the engine's look** removes the palette. The **sample** under them is a menu drawn in the colours the palette makes, including the dimmed writing and the cursor bar, which are mixed from the three; it is not drawn by the game's own menu code. The line under the sample gives the contrast of the writing and of the edge and title against the panel, and a warning appears when the writing is under 4.5 to 1 or the accent under 3 to 1 (WCAG 2.1 AA). A deliberate low-contrast look is allowed, and it says so.

## What only a player can judge

The workshop and its tests check that every number is within what the validator allows, that every edit undoes and saves exactly and that the warning is the validation panel's own. They cannot say whether the game is fun at these numbers or whether the look is pleasing. Play it:

- Whether a difficulty is distinct: the same fight at each setting, with the Playtest's recording and replay ([playtest.md](playtest.md)).
- Whether the attunement odds feel fair at the floor and ceiling you chose, and whether the three weights ask the player to do what the game teaches.
- Whether the beacon and sight radii leave something for the player to find: the reveal depends on them ([designing-for-the-reveal.md](designing-for-the-reveal.md)).
- Whether a frame size fits the art and the text at the sizes you chose, in each view, and on the screens the player will use.
- Whether the palette reads in the dark room and the bright one, beyond the contrast ratio, and whether a dimmed line is still readable.

## By hand

The three blocks are plain JSON in `project.json`; the validator reports a mistake with its path, such as `rules.capture.weights`, `difficulties[1].rules.foeDamage` or `presentation.palette.ink`, and `node tools/frontier.mjs validate <game>` runs it ([CLI.md](../CLI.md)). A colour is three numbers from 0 to 1 in the file; the workshop shows it as a hex colour.

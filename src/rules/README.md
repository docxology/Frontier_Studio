# src/rules

Creatures and battles as pure, seeded functions: derived stats, experience and levelling, the battle resolver, capture ("attune"), the opponent policy, change of form, items, the party and what the player knows of each species. The formulas and the reasons for the numbers are in [docs/RULES.md](../../docs/RULES.md), which owns them. Layer map: [src/README.md](../README.md).

**Imports:** `core`. Headless.

| File | What it holds |
|------|---------------|
| `creature.ts` | `Creature`, species and move data shapes, derived stats, `rollVariation`, experience, levelling and learning moves; the level and move limits. |
| `elements.ts` | `effectiveness`: the combat chart is the colour wheel, a creature carrying a hue instead of an element. |
| `battle.ts` | The resolver: a battle is plain data, `startBattle` builds one, `choose` takes both sides' actions for a turn and returns the next battle and the events; `legalActions`. An action is a move (or the fallback `scramble`), a switch, a run, an attempt to attune (`capture`) or a bag item. |
| `capture.ts` | `captureOdds` and `attemptCapture`: odds from the target's remaining vigor, the accord between the lens hue and the creature's hue, how well the species is known and any lens-filter shift; one draw from the caller's generator. |
| `battle-items.ts` | Using a bag item in battle: `useBattleItem`, `itemRefusal`, and the lens shift that steadies the next attempt. |
| `opponent.ts` | `chooseOpponentAction`: how a challenger picks one of `legalActions` at skill `novice`, `steady` or `keen`. |
| `items.ts` | Item kinds and what using one on a creature does or refuses (`useItem`, `usableInField`, `captureShift`, `checkItems`). |
| `growth.ts` | Change of form: a species' `becomes`, ready once the player is attuned enough to a region of the creature's hue (`readyToChange`, `change`, `checkForms`). |
| `ruleset.ts` | The numbers a game may tune without code (`Rules`, `DEFAULT_RULES`, `RULE_RANGES`), a project's `rules` laid over them, and the difficulty presets (`Rulebook`, `rulesFor`). |
| `party.ts` | The party and storage (`Roster`), adding, reordering, moving and releasing, `summarize`, and `KnowledgeBook` (seen, captured, mastered per species). |

## Before you change it

- Nothing here changes its input and nothing reads the world. Attunement figures, items and species come in as parameters, which is why `growth.ts` and `items.ts` define their own data shapes.
- The only randomness is a generator the caller owns (`rollVariation`, `attemptCapture`, the opponent policy, `choose`). A battle, generator state included, must stay serialisable as it is.
- `battle.ts` keeps one import on one line on purpose: the export walk reads single-line imports only. `opponent.ts` still has a multi-line import from `battle.ts`, which the walk and the layer gate cannot see; it is exported only because other modules also reach `battle.ts` and `creature.ts` by single-line imports, so keep it that way or put it on one line.
- A changed formula changes recordings; re-stamp them with `node tools/rerecord.mjs` and change `docs/RULES.md` in the same commit.

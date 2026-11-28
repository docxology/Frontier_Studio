# Design goals and constraints {#sec:goals}

This section states what the design must achieve, the mechanism that holds each goal, and what each choice costs
([@tbl:goals]). Later sections show the mechanisms; the tests named in the table are the ones that notice a break.

**One world, three views.** The game is simulated once and every view draws the same state; modes with their own movement
and rules would drift apart and multiply the cost of every feature. **One reveal.** One pure function maps exploration to
appearance for every view, sprite, menu and sound, so the look is tuned in one place. **Colour beyond one hue is earned.**
Walking brings a place to full detail and its signature colour and no further, so the rest of the spectrum stays meaningful
through a whole game. **Determinism.** Given a project, a seed and a list of intents, the game reaches the same state.
**No build step and no runtime dependency.** Source is TypeScript restricted to syntax that Node can strip, the engine
imports nothing from outside, and the minimum Node major version is {{NODE_MINIMUM}}. **Originality.** The genre is the
starting point and everything else is made here, enforced by an allow-list of provenance records and not a scan for names.
**The studio names no game.** A game is a folder; nothing under `src/` names a game, a map or a species, and no tool
defaults to one except through a single setting. **Agents are authors.** Everything the studio does to a project, a
command-line tool can do too. **Fail loudly.** No empty handler and no silent fallback; the validator reports every problem
with a path.

| Goal | Mechanism | What notices a break |
|----------------------|---------------------------------------------|-----------------------------------|
| One world, three views | `GameState`; a view is `(state, frame) => void` | the parity and views tests |
| One reveal | `reveal()` and `applyReveal()` | the reveal test and the golden table |
| Earned colour | the sight cap | `checkTuning` and the reveal test |
| Determinism | a fixed step and seeded generators | the replay test and the recordings |
| No build step | erasable TypeScript, `.ts` imports | the gate's layer and type checks |
| Originality | provenance records | the gate's provenance checks |
| The studio names no game | `resolveGame` and `studio.json` in `tools/games.mjs` | the games test |
| Agents as authors | commands and a command line over one project value | the command-line and commands tests |
| Fail loudly | the validator reports every problem | the project test |

: The goals, the mechanism that holds each, and the tests that notice a break; test names omit the `tests/` folder and the `.test.ts` ending. {#tbl:goals}

Three constraints shape the work, and each has a price. The CPU renderers are the reference, which keeps pictures testable
in Node and fixes their cost: frames stay small and a partly explored scene runs over its budget ([@sec:performance]). Export
is a static folder that plays offline, and a public site is a static folder too, so the exported player is smaller than the
playtest ([@sec:export]). Continuous integration is local, so no hosted runner is needed and the gate runs only where
someone runs it ([@sec:gate]).

# Design goals and constraints {#sec:goals}

Each goal below has a mechanism that holds it and a test or check that notices when it breaks ([@tbl:goals]).

**One world, three views.** The game is simulated once and every view draws the same state; modes with their own movement
and rules would drift apart and multiply the cost of every feature. **One reveal.** One pure function maps exploration to
appearance for every view, sprite, menu and sound, so the look is tuned in one place. **Colour beyond one hue is earned.**
Walking brings a place to full detail and its signature colour and no further, so the rest of the spectrum stays meaningful
through a whole game. **Determinism.** Given a project, a seed and a list of intents, the game reaches the same state.
**No build step and no runtime dependency.** Source is TypeScript restricted to syntax that Node can strip, the engine
imports nothing from outside, and the minimum Node major version is {{NODE_MINIMUM}}. **Originality.** The genre is the
starting point and everything else is made here, enforced by an allow-list of provenance records and not a scan for names.
**The studio names no game.** A game is a folder; nothing under `src/` names a game, a map or a species, and no tool
defaults to one except through a single setting. **Agents are authors.** Everything the studio does to a project, a command-line tool can do too. **Fail loudly.** No empty
handler and no silent fallback; the validator reports every problem with a path.

| Goal | Mechanism | Noticed by |
|----------------------|-------------------------------------------|-----------------------------------|
| One world, three views | `GameState`; views are `(state, frame) => void` | `tests/parity.test.ts`, `tests/views.test.ts` |
| One reveal | `reveal()` and `applyReveal()` | `tests/reveal.test.ts`, the golden table |
| Earned colour | the sight cap | `checkTuning`, `tests/reveal.test.ts` |
| Determinism | fixed step, seeded generators | `tests/replay.test.ts`, recordings |
| No build step | erasable TypeScript, `.ts` imports | the gate's layers and types checks |
| Originality | provenance records | the gate's provenance checks |
| The studio names no game | `resolveGame` and `studio.json` in `tools/games.mjs` | `tests/games.test.ts` |
| Agents as authors | commands and a CLI over one project value | `tests/cli.test.ts`, `tests/commands.test.ts` |
| Fail loudly | the validator reports every problem | `tests/project.test.ts` |

: The goals, the mechanism that holds each, and what notices a break. {#tbl:goals}

Three constraints shape the work: the CPU renderers are the reference, which keeps pictures testable in Node and caps frame
size ([@sec:performance]); export is a static folder that plays offline, and a public site is a static folder too ([@sec:export]); and continuous integration is
local ([@sec:verification]).

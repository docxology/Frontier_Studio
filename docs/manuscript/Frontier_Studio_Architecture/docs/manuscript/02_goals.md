# Design goals and constraints {#sec:goals}

This section establishes what the design must achieve, the mechanism that holds each goal, and what each choice costs
([@tbl:goals]). Later sections state each mechanism as a numbered statement, which the last column of the table names, and the tests named in
the table are the ones that notice a break.

**One world, three views.** The game is simulated once and every view draws the same state; modes with their own movement
and rules would drift apart and multiply the cost of every feature. **One reveal.** One pure function maps exploration to
appearance for every view, sprite, menu and sound, so the look is tuned in one place. **Color beyond one hue is earned.**
Walking brings a place to full detail and its signature color and no further, so the rest of the spectrum stays meaningful
through a whole game. **Determinism.** Given a project, a seed and a list of intents, the game reaches the same state.
**No build step and no runtime dependency.** Source is TypeScript restricted to syntax that Node can strip, the engine
imports nothing from outside, and the minimum Node major version is {{NODE_MINIMUM}}. **Originality.** The genre is the
starting point and everything else is made here, enforced by an allow-list of provenance records and not a scan for names.
**The studio names no game.** A game is a folder; nothing under `src/` names a game, a map or a species, and no tool
defaults to one except through a single setting. **Agents are authors.** Everything the studio does to a project, a
command-line tool can do too. **Fail loudly.** No empty handler and no silent fallback; the validator reports every problem
with a path.

| Goal | Mechanism | What notices a break | Stated |
|------------------|-------------------------------|---------------------------|-----------------|
| One world, three views | `GameState`; a view is `(state, frame) => void` | the parity and views tests | \ref{def:view}, \ref{ppt:single-writer}, \ref{ppt:parity} |
| One reveal | `reveal()` and `applyReveal()` | the reveal test and the golden table | \ref{def:reveal}, \ref{def:colour} |
| Earned color | the sight cap | `checkTuning` and the reveal test | \ref{inv:sight-cap} |
| Determinism | a fixed step, seeded generators and the step's own sine, cosine and arctangent | the replay test, the recordings and the determinism test | \ref{prop:determinism} |
| No build step | erasable TypeScript, `.ts` imports | the gate's layer and type checks | \ref{def:layers}, \ref{prop:gate} |
| Originality | provenance records | the gate's provenance checks | none |
| The studio names no game | `resolveGame` and `studio.json` in `tools/games.mjs` | the games test | none |
| Agents as authors | commands and a command line over one project value | the command-line and commands tests | \ref{def:project} |
| Fail loudly | the validator reports every problem | the project test | \ref{prop:boot} |

: The goals, the mechanism that holds each, and the tests that notice a break; test names omit the `tests/` folder and the `.test.ts` ending. {#tbl:goals}

Three constraints shape the work, and each has a price. The CPU renderers are the reference, which keeps pictures testable
in Node and fixes their cost: frames stay small, and on a partly explored gradient the first-person and chase views run over
their budgets while the top-down view stays within it ([@sec:performance]). Export
is a static folder that plays offline, and a public site is a static folder too, so the exported player carries the
playtest's interface but none of its tools, and everything it imports ships in every exported game ([@sec:export]). Continuous integration is local, so no hosted runner is needed and the gate runs only where
someone runs it ([@sec:gate]).

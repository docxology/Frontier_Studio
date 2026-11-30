# Determinism and verification {#sec:verification}

This section establishes what evidence backs the claims of the earlier sections, and how strong each piece is. It states determinism
as a proposition with a proof sketch and a list of what would break it, defines the two digests and the recording, and then
describes the stored evidence, the independent descriptions and the gate that runs them. The evidence forms a pyramid
([@fig:ar_evidence]): cheap checks at its base that run on every change, and expensive stored artifacts above it that pin the look
and the behavior. A claim is only as strong as the layer that backs it, and the sections above say which layer that is.

![The verification pyramid, with the counts read from disk. At the base, the checks that run on every change; above them the stored artifacts that pin the look and the behavior; at the top, what the evidence does not cover. Note that each layer is stronger on one kind of claim and silent on others, and that benchmarks are outside the gate.](../../output/figures/fig_ar_evidence.png){#fig:ar_evidence width=100%}

## A seeded, stepped simulation {#sec:determinism}

\begin{proposition}[Determinism]\label{prop:determinism}
Let \(\Pi\) be a valid project with its map files (\defref{def:project}), let \(a_{1}, \dots, a_{n}\) be intents, and let every step advance by the
same \(\Delta t\). Let \(G_{0}\) be the game that \texttt{newGame} builds from \(\Pi\) and \(G_{i} = \operatorname{step}(G_{i-1}, a_{i}, \Delta t)\). On every
implementation of JavaScript that gives addition, subtraction, multiplication, division, square root and rounding the results the language fixes, the states \(G_{1}, \dots, G_{n}\), and so the digests \(D(G_{i})\) of \defref{def:digest}, are the same on every run,
whatever views are drawn between the steps and however the calls are scheduled.
\end{proposition}

\begin{proof}[Proof sketch]
By induction on \(i\). The step reads only the state, the intent, the duration and constants of the source (\defref{def:step}). Every random choice
comes from a generator carried in the state, the encounter generator and the battle generator, each a seeded function of plain
data; the seed of the encounter generator is a hash of the project identifier, a starting creature's variation is seeded by its
place in the list, and a battle's seed is drawn from the encounter generator. The source of the step, the world, the rules, the
reveal and the content layers names no clock and no unseeded random function, and the layers that decide what happens, \texttt{core}, \texttt{sim}, \texttt{world} and \texttt{rules}, call no function that the language leaves to the engine: their sine, cosine, arctangent and length are those of \texttt{src/core/trig.ts}, built from the operations the language fixes. The state is plain data, including the progress of the story (\defref{def:story}), so a copy of it at any moment is the
same state, and the resolver of a battle is a function of the battle and its generator (\propref{prop:battle-machine}), as is a capture attempt (\propref{prop:capture}). A view that only reads does not change it (\propertyref{ppt:single-writer}). So \(G_{i}\) is a function of \(G_{i-1}\), \(a_{i}\) and
\(\Delta t\), and \(G_{0}\) is a function of \(\Pi\).
\end{proof}

The proof is a sketch because four of its premises are checked and not proved. That no clock and no unseeded random function is named is a
search of the source, which finds none in the layers the step reaches; no gate check enforces it. That a view does not write the state is the property above. That no
function the language leaves to the engine is called is a check of the source, described below. And that an engine rounds the operations the language fixes as the language says is
assumed: one Node version has run every recording. **Held in** `src/core/rng.ts` (the generator, `mulberry32`), `src/core/trig.ts`, `src/sim/replay.ts`
and the step. **Checked by** `tests/replay.test.ts`: two replays give equal digests at every {{CHECKPOINT_EVERY}}th step, a replayed checkpoint
matches a live session stepped by hand, and a changed step is caught by a stored digest; by the whole-game recordings below; and by `tests/determinism.test.ts`, which
states the error of each of the four functions of `trig.ts` against the engine's own and checks it on random angles, fails on any call of a `Math` function outside a short list of exact ones, or of a
power whose exponent is not a whole-number literal, in the four layers, and replays every whole-game recording of every game with the engine's own functions swapped for
ones that are wrong in the ninth digit, requiring each to reach its stored digest. The swap shows that no digest of a recording of format {{RECORDING_FORMAT}} depends on the built-in functions, and every whole-game recording of every game is of that format; it is not a second engine. The source check covers four layers, and the step also reaches two small functions of the reveal layer and the checks of the content layer, which a search made for this paper finds free of such calls and which nothing holds.

What would break it, and what notices:

- **A clock or an unseeded random function in the step.** Nothing in the gate looks for one; a recording fails on the run that uses it.
- **Iteration whose order is not fixed.** The digest sorts the lit beacons and the keys of the story; a new unordered structure in the state would not be sorted
  by anything but a review, and a recording would notice only if the order changed.
- **A view or a presentation that writes the state** (\propertyref{ppt:single-writer}). A test draws every view and screen from a state that throws on any write, and notices it.
- **A function the language leaves to the engine, called in the step.** `Math.sin`, `Math.cos`, `Math.atan2` and `Math.hypot` are allowed to differ in the last bit between engines, and a digest
  hashes the bits of the player's position. A new call of one in `core`, `sim`, `world` or `rules` fails the test of the source above; a call in a view does not, because a view's picture is not compared across engines to the last bit, which means that the stored frame digests may differ on another engine.
- **An engine that rounds a fixed operation differently.** Nothing checks that: every recording in the repository was made and replayed on one Node version, and no second engine has replayed one. A recording of format
  one or two was made with the engine's own functions and the shorter digest, replays with them (`withBuiltinMath`), and carries no promise for another engine.
- **A change to the step.** It changes digests on purpose or by accident, and the recordings fail until they are regenerated, which is how an accident is found.

The step takes its time as an argument, and every caller advances it by the same fixed amount ({{STEP_RATE}} steps per second). Every random
choice comes from a seeded generator, `mulberry32` in `src/core/rng.ts`, whose state is part of the game state; a battle carries its seed and
the number of draws it has made, and the encounter generator starts from a hash of the project identifier. Text is translated only when shown.

## Two kinds of digest {#sec:digests}

\begin{definition}[State digest and frame digest]\label{def:digest}
The \emph{state digest} \(D(G)\) is a hash in the style of FNV, computed in two lanes over the bytes of these parts in this order: the player's
position and facing, the clock and the view bit; the exploration field; the lit beacons, sorted; the encounter generator, when the project has
tables or it has moved; the pending deeds, when there are any; the story, once it has moved off its start; the other maps, once one has changed or
the player stands on another; the battle, while one is on; from format {{RECORDING_FORMAT}} on, the party, the storage, the book of what is known of
each species and the rest point, in an order that does not depend on how their keys were written; what a script's fade and look-at left, while something is staged; and, from format {{RECORDING_FORMAT}} on, the difficulty, when one is chosen. It is not cryptographic. The \emph{frame digest} of a frame is a cryptographic hash over its size and bytes.
\end{definition}

The state digest compares simulation states and covers a stated subset of the state, so equal digests are necessary and not sufficient for equal states:
the party, the storage, the book of knowledge and the rest point are inside it for a recording of format {{RECORDING_FORMAT}}, so a change in battles or growth that moves only them is seen, but presentation state (the camera's pitch, how far a door has swung) is outside it by design; from format {{RECORDING_FORMAT}} the digest also holds which doors of the map being played stand open. The parts that
are joined only when present are what keeps a game that never uses them digesting as it always did, and a recording of an older format digests without the parts that format {{RECORDING_FORMAT}} added. The frame digest, a `SHA-256` of the size and the bytes, compares pictures. **Held in**
`src/sim/replay.ts`, `src/sim/script.ts` (`storyDigest`) and `src/sim/worldsave.ts` (`worldDigest`). **Checked by** the test that the digest sees the player, the
view, the field and the lit beacons (`tests/replay.test.ts`) and the tests of the other joined parts. **Not shown:** that the digest sees every part that matters; that is why
the digest is paired with the golden frames and the playthroughs, which look at other things.

## Recordings {#sec:recordings}

\begin{definition}[Recording]\label{def:recording}
A \emph{recording} is a record of the project identifier; the seed of a generated world or the name of the start map of an authored one; the
intents in run-length form, each run a count and the fields of an intent, among them a change made in the pause menu, expanded to exactly one intent per step; the format version, currently
{{RECORDING_FORMAT}}; and the state digest after the last step.
\end{definition}

\begin{procedure}[Replaying a recording]\label{alg:replay}
Given a project and a recording:
\begin{enumerate}
\item Refuse a recording (\defref{def:recording}) that is not well formed: a format other than the current or the oldest that still replays, a run with the wrong
  number of fields or a field out of its range, or a battle or view choice that no code stands for.
\item Refuse a recording made in another project, with another world seed, or from another start map.
\item Build the game from the project and its map files.
\item For each run and each of its steps, step the game by the fixed duration with the run's intent; after every {{CHECKPOINT_EVERY}}th step,
  record the state digest as a checkpoint.
\item Return the final digest and the checkpoints; the caller compares them with the stored ones.
\end{enumerate}
\end{procedure}

The loop of recording, replaying and comparing is drawn in [@fig:ar_replay].

![The replay loop. A live game is recorded, as a file of the project identifier, the seed or start map, the run-length intents and a digest; the file is replayed against the project to a digest and checkpoints; and the two digests are compared. Note that a mismatch is placed by the checkpoint it first appears at, and that a deliberate change to the step is answered by regenerating, not by re-stamping, the whole-game recordings.](../../output/figures/fig_ar_replay.png){#fig:ar_replay width=100%}

\begin{corollary}[A replay reproduces a recording]\label{cor:replay}
On the engine that made it, replaying a recording of a valid project reproduces the stored digest, and the digest at every {{CHECKPOINT_EVERY}}th step
that a replay reports is the same on every replay. A recording that does not fit its project or its format is refused with a sentence.
\end{corollary}

\begin{proof}
By \propref{prop:determinism} the states of two replays of the same intents are equal step for step, so are their digests; the recording's own digest was
taken from the game that made it, with the intents that \algref{alg:replay} feeds back.
\end{proof}

The tests require that the committed recordings replay to their stored digests, that two replays and a live game stepped by hand agree at every
checkpoint, and that a recording that does not fit its project or format is refused (`tests/replay.test.ts`). The view toggle of format
{{RECORDING_FORMAT}} cycles the three views; the older formats still replay: format one with the toggle as the old flip between top-down and first person, and formats one and two with the engine's own functions and the shorter digest. A deliberate change to
the simulation makes the recordings fail, and a tool re-stamps their digests while keeping their inputs. **Not shown:** that a recording says anything about
play that it does not contain: it carries the changes the pause menu makes to the party, the bag and the difficulty, but it omits the playtest's tools and the camera's pitch, which is view state, and one made with a turn speed other than the default stores the scaled turns.

A recording of a whole game is made differently. A scripted player plays a game from a plan that the game supplies, a list of
goals such as talking to a person, beating a challenger, resting and walking to a tile, and it can play in any of the three
views; a test plays a small plan in each and requires the recording to replay to its digest in the view it was made in. The
repository holds {{PLAYTHROUGH_RECORDINGS}} such recordings, one in each of the three views for each of its {{GAME_COUNT}}
games ({{PLAYTHROUGH_TOPDOWN}} from above, {{PLAYTHROUGH_CHASE}} in the chase view and {{PLAYTHROUGH_FIRSTPERSON}} on the
ground). The gate's check of a game replays every recording of it and plays the plan again to require the stored recordings
byte for byte, so a rule change that makes the recorded choices stop winning fails there and the recordings are
regenerated, not re-stamped. What a whole-game recording shows is that the scripted player plays the game from its start to its ending and replays
exactly; it does not show that the game is balanced, and the starter's plan loses many of its battles on the way ([@sec:unfinished]).

## Golden frames and the reveal table {#sec:golden}

Stored frames catch what property tests cannot: a wall in the wrong place, a changed texture, a moved curve. There are
{{GOLDEN_FRAMES}} golden scenes: every combination of a view, one of {{GOLDEN_LEVELS}} exploration levels spread across
the stages, and one of {{GOLDEN_PLACES}} places on the starter's road, with {{GOLDEN_CHASE_EXTRAS}} further chase scenes
for its boom, its framing of a person and its held horizon, and {{GOLDEN_FIXTURE_WORLDS}} small fixed worlds, each drawn in every view ({{GOLDEN_FIXTURE_SCENES}}
scenes), for what a uniform field never shows: a ragged edge between known and unknown ground, two regions with a color order and a tinted mist side by side,
wall heights and ground levels with a person behind a low fence, and the stage marks switched on. The ground views are drawn at {{GOLDEN_FIRSTPERSON_WIDTH}} by
{{GOLDEN_FIRSTPERSON_HEIGHT}} and the clock is fixed at {{GOLDEN_CLOCK}} hours; each scene is set by explicit inputs, so nothing depends on how sight or the simulation behaves. The
test compares each frame digest with the stored one and the stored image with it. The scenes of the grid use a uniform field and the
default drawing options, and the fixed worlds carry what they do not; no golden frame shows the heads-up display, a battle, a view
tipped up or down, a door standing open or a script's fade ([@sec:evidence-gaps]).

The reveal has its own stored table: `reveal()` at {{REVEAL_GOLDEN_POINTS}} points, the sight cap, and `applyReveal` on
{{REVEAL_GOLDEN_APPLY}} fixed combinations of color, level, hue, highlight and extra mist. The test requires the code to
match it, and that nudging any one constant of the default tuning breaks the match.

## Independent descriptions {#sec:independent}

Some tests hold the code to something it does not share with itself. The parity test ([@sec:parity]) holds every view to a
description that draws nothing. The render-reference test keeps the slow, obvious code that the fast paths replaced and
requires the real code to give the same results on random inputs and the same bytes for whole frames. The layer test holds the
gate's reader of imports to the imports that TypeScript's own pre-processor finds in every file of the source and the tests, and
the determinism test holds the step to the engine's own functions made slightly wrong. The reveal also
checks itself: for each invariant a test supplies a tuning that breaks it and requires a sentence that names it.

## The gate and local continuous integration {#sec:gate}

One command runs the gate, {{GATE_CHECKS}} checks, and prints one line for each: the toolchain files, the index of the tests, the layer rule, the
provenance of assets and of each game's art, the backlog, the project schema, the string tables, the manuscripts, the
links between documents, the generated API reference, the skeletons, every game, the test suite, the static build, the export and the type check.
The checks that do not depend on each other run at the same time, the slow ones each in a process of its own, and the lines
come out in a fixed order. The
check of the games runs the command-line test on each folder under `games/`, and the export check exports every game and
every skeleton twice and requires the two to be identical and to hold no studio code. A check that cannot run prints a
skip, and a skip is never a pass.
The suite declares {{TEST_CASES}} tests in {{TEST_FILES}} files, a static count of declarations; the runner's count is
higher.

Continuous integration is local, a recorded decision. A second command exports the committed tree of one revision into a
temporary folder, runs the gate there and prints a verdict bound to that commit and tree, refusing a skip; a push hook runs
it for each ref pushed. The manuscripts are inside the same discipline: a typed number, an unknown token, an uncited
entry or an undrawn figure fails the gate, and a separate command reports whether a rendered PDF is older than its sources.

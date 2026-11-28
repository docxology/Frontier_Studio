# Determinism and verification {#sec:verification}

This section shows what evidence backs the claims of the earlier sections and how each piece is checked. The claims are
checkable because the game is deterministic and the evidence is stored next to the code: digests, recordings, golden
frames, two independent descriptions, and a gate that runs them all.

## A seeded, stepped simulation {#sec:determinism}

Given a project, a seed and a list of intents, the game reaches the same state. The step takes its time as an argument,
and every caller advances it by the same fixed amount ({{STEP_RATE}} steps per second). Every random choice comes from a
seeded generator, `mulberry32` in `src/core/rng.ts`, whose state is part of the game state; a battle carries its seed and
the number of draws it has made, and the encounter generator starts from a hash of the project identifier. Text is
translated only when shown.

## Two kinds of digest {#sec:digests}

A **state digest** compares simulation states. It is an FNV-style hash computed in two lanes, not cryptographic, and it
covers a stated subset of the state: the player, the view, the clock, the exploration field and the
lit beacons, and, when they are present or have moved off their start, the pending deeds, the encounter generator, the
story, the other maps and a battle in progress. A **frame digest** is a `SHA-256` over a frame's size and bytes and
compares pictures.

## Recordings {#sec:recordings}

A recording is the project identifier, the seed or start map, the intents in run-length form and the state digest after the
last step. Replaying reproduces the digest exactly, and a replay reports a digest every {{CHECKPOINT_EVERY}}th step so a
mismatch can be placed. The view toggle of format {{RECORDING_FORMAT}} cycles the three views; the older format still
replays, with the toggle as the old flip between top-down and first person. The tests require that the committed recordings
replay to their stored digests, that two replays and a live game stepped by hand agree at every checkpoint, and that a
recording that does not fit its project or format is refused. A deliberate change to the simulation makes the recordings
fail, and a tool re-stamps their digests while keeping their inputs.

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
the stages, and one of {{GOLDEN_PLACES}} places on the starter's road, and {{GOLDEN_EXTRA_SCENES}} further chase scenes
for its boom, its framing of a person and its held horizon. The ground views are drawn at {{GOLDEN_FIRSTPERSON_WIDTH}} by
{{GOLDEN_FIRSTPERSON_HEIGHT}} and the clock is fixed at {{GOLDEN_CLOCK}} hours; each scene is set by explicit inputs, so nothing depends on how sight or the simulation behaves. The
test compares each frame digest with the stored one and the stored image with it. The scenes use a uniform field and the
default drawing options, so none shows smoothing between tiles of different value, a region with its own order or mist,
heights, or the stage marks ([@sec:evidence-gaps]).

The reveal has its own stored table: `reveal()` at {{REVEAL_GOLDEN_POINTS}} points, the sight cap, and `applyReveal` on
{{REVEAL_GOLDEN_APPLY}} fixed combinations of colour, level, hue, highlight and extra mist. The test requires the code to
match it, and that nudging any one constant of the default tuning breaks the match.

## Independent descriptions {#sec:independent}

Two tests hold the code to something it does not share with itself. The parity test ([@sec:parity]) holds every view to a
description that draws nothing. The render-reference test keeps the slow, obvious code that the fast paths replaced and
requires the real code to give the same results on random inputs and the same bytes for whole frames. The reveal also
checks itself: for each invariant a test supplies a tuning that breaks it and requires a sentence that names it.

## The gate and local continuous integration {#sec:gate}

One command runs the gate, {{GATE_CHECKS}} checks, and prints one line for each: the toolchain files, the layer rule, the
provenance of assets and of each game's art, the backlog, the project schema, the string tables, the manuscripts, the
links between documents, the skeletons, every game, the test suite, the static build, the export and the type check. The
check of the games runs the command-line test on each folder under `games/`, and the export check exports every game and
every skeleton twice and requires the two to be identical and to hold no studio code. A check that cannot run prints a
skip, and a skip is never a pass.
The suite declares {{TEST_CASES}} tests in {{TEST_FILES}} files, a static count of declarations; the runner's count is
higher.

Continuous integration is local, a recorded decision. A second command exports the committed tree of one revision into a
temporary folder, runs the gate there and prints a verdict bound to that commit and tree, refusing a skip; a push hook runs
it for each ref pushed. The manuscripts are inside the same discipline: a typed number, an unknown token, an uncited
entry or an undrawn figure fails the gate, and a separate command reports whether a rendered PDF is older than its sources.

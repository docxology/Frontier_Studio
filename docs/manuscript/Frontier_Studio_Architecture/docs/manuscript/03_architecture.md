# Architecture {#sec:architecture}

This section establishes how the source is cut and why the cut can be trusted. It gives the path a frame takes, then the layers
as a partial order with an import rule a gate checks, the three seams where new work plugs in, and the project as validated
plain data. Each claim says which file enforces it and what the check does not see.

## The shape of a frame and a step {#sec:shape}

A project is loaded into a game state. Input becomes an intent. The simulation advances the state in fixed steps and
appends events to a queue. A view draws the state into a pixel frame, passing every color through the reveal. Interface
layers draw over the finished frame, and sound and the stage-change pulses listen to the events. The studio wraps this loop
with editors that change the project, and the loop reboots from the new project value ([@fig:frame]).

Three properties carry the paper. Everything a player changes is plain data, so it can be saved, digested and rebuilt. A
view is a function from that state to a frame, so it cannot reach into the step. And exploration is written only by the
simulation.

![The path of a frame and a step. Each box on the left reads from the one above it; the one writer, the step, has the orange outline. The boxes on the right are what meets the path: a recording replaces input, events leave the step for sound and pulses, a project boots the state, the reveal supplies every color, and a frame digest compares pictures.](../../output/figures/fig_frame.png){#fig:frame width=80%}

## Layers and their import rules {#sec:layers}

The source under `src/` is {{SRC_FILES}} files, about {{SRC_LINES}} lines, in {{LAYER_COUNT}} layers, one for each
folder. The layers and the imports each may make are the data of one table, and the claim about structure is a claim about
that table ([@tbl:layers]; [@fig:layers]).

| Layer | Files | May import | Headless | Holds |
|----------|------|------------------------------------|---------|---------------------------------------|
| `core` | {{LAYER_FILES_CORE}} | nothing | yes | maths, randomness, color |
| `reveal` | {{LAYER_FILES_REVEAL}} | `core` | yes | the reveal contract |
| `world` | {{LAYER_FILES_WORLD}} | `core`, `reveal` | yes | tiles, maps, exploration, sight |
| `rules` | {{LAYER_FILES_RULES}} | `core` | yes | creature, battle and growth rules |
| `content` | {{LAYER_FILES_CONTENT}} | `core`, `rules` | yes | project and map formats |
| `sim` | {{LAYER_FILES_SIM}} | `core`, `reveal`, `world`, `rules`, `content` | yes | state, step, scripts, replay |
| `render` | {{LAYER_FILES_RENDER}} | `core`, `reveal`, `world`, `sim` | yes | frames, the three views |
| `gl` | {{LAYER_FILES_GL}} | `core`, `reveal`, `world`, `sim`, `render` | yes | an opt-in GPU drawing of the top-down ground |
| `ui` | {{LAYER_FILES_UI}} | `core`, `reveal`, `sim`, `render` | yes | menus, dialogue, battle screen |
| `input` | {{LAYER_FILES_INPUT}} | `sim` | no | devices into intents |
| `settings` | {{LAYER_FILES_SETTINGS}} | `core`, `content`, `sim`, `render`, `input` | yes | the shared settings store |
| `audio` | {{LAYER_FILES_AUDIO}} | `core`, `reveal`, `world`, `sim` | no | sound as data, an engine |
| `runtime` | {{LAYER_FILES_RUNTIME}} | `core`, `reveal`, `world`, `rules`, `content`, `sim` | yes | booting, saved games |
| `engine` | {{LAYER_FILES_ENGINE}} | `core`, `reveal`, `world`, `rules`, `content`, `sim`, `render`, `runtime` | yes | the surface for outside programs |
| `web` | {{LAYER_FILES_WEB}} | `core`, `world`, `content`, `runtime` | no | loading and codecs |
| `player` | {{LAYER_FILES_PLAYER}} | every layer but `studio` and `app` | no | the exported game's page |
| `studio` | {{LAYER_FILES_STUDIO}} | every layer but `player` and `app` | no | the workshops |
| `app` | {{LAYER_FILES_APP}} | every layer but `player` | no | the studio's page |

: The layers of `src/`, their size in files, the layers each may import, and whether each is headless. {#tbl:layers}

The same table is drawn as a diagram, with every arrow that another path already implies removed.

![The layers and the imports each may make, drawn from the rule the gate enforces. An arrow points from a layer to a layer it may import from, and an arrow that another path already implies is left out. Note that every path leads down to `core`, and that the orange layers, which may use the browser, lie on the outer right-hand side.](../../output/figures/fig_layers.png){#fig:layers width=100%}

\begin{definition}[Layers and the import order]\label{def:layers}
Let \(L\) be the set of the {{LAYER_COUNT}} folders of \texttt{src/} listed in \texttt{tools/boundaries.mjs}. For a layer
\(\ell \in L\) let \(\operatorname{imp}(\ell) \subseteq L\) be the layers it may import; the table has {{ALLOWED_IMPORTS}} pairs
\(\ell \to k\) with \(k \in \operatorname{imp}(\ell)\). A file of layer \(\ell\) \emph{keeps the import rule} when each relative
import in it names a file of layer \(\ell\) itself or of a layer in \(\operatorname{imp}(\ell)\), names the file with the
\texttt{.ts} ending, and no import names a package. Write \(k \preceq \ell\) when \(k = \ell\) or a chain
\(\ell \to \cdots \to k\) of permitted imports leads from \(\ell\) to \(k\): layer \(k\) lies below layer \(\ell\).
\end{definition}

\begin{proposition}[The layers are partially ordered]\label{prop:layer-order}
The relation \(\to\) has no cycle, so \(\preceq\) is a partial order on \(L\). The layer \texttt{core} is its least element. The
maximal elements are {{MAXIMAL_LAYER_COUNT}} layers, \texttt{engine}, \texttt{player} and \texttt{app}. The order is not the
relation: \(\to\) is not transitive, and {{LAYER_INDIRECT_PAIRS}} pairs \(k \prec \ell\) are not direct imports. For example
\texttt{ui} may import \texttt{sim} and \texttt{render} but not \texttt{world}, which lies below it through
\texttt{sim}.
\end{proposition}

\begin{proof}[Proof sketch]
Give each layer a rank \(r(\ell) = 0\) when \(\operatorname{imp}(\ell)\) is empty and \(r(\ell) = 1 + \max_{k \in
\operatorname{imp}(\ell)} r(k)\) otherwise. The recursion terminates exactly when \(\to\) is acyclic, and it does: the ranks
take {{LAYER_RANK_COUNT}} values, \texttt{core} alone has rank zero, and a layer's rank exceeds that of every layer it may
import. Reflexivity and transitivity of \(\preceq\) hold by construction, antisymmetry by acyclicity, and every layer reaches
\texttt{core} by a chain of imports.
\end{proof}

The proposition is a computation over the table and is not itself a check of the gate: the gate tests files against the
table, and a cycle in the table would pass it. The paper's layer figure ranks layers by this very recursion, so it could not
be drawn from a table with a cycle, and the manuscript test draws it. What the order buys is the sentence that no layer can
depend on a layer above it: the reveal, which decides every picture, lies below the world, the rules, the views and every
page, and cannot come to depend on one. The same order is what keeps the studio out of a shipped game (\propref{prop:export}).

\begin{invariant}[Headless layers name no browser global]\label{inv:headless}
Of the layers, {{HEADLESS_LAYER_COUNT}} are headless: after comments are removed, no file of a headless layer names
\texttt{document}, \texttt{window}, \texttt{navigator}, \texttt{localStorage}, \texttt{requestAnimationFrame} or a type
whose name begins with \texttt{HTML} and ends in \texttt{Element}. The other {{BROWSER_LAYER_COUNT}} layers may touch the page.
\end{invariant}

The invariant is a lexical property of the files of a layer and not of what the layer imports. The settings layer is headless
and may import the input layer, which is not, because the settings store takes the storage it writes to as an argument. That a
headless layer runs in Node is therefore shown by the tests that load and run it, which are most of the suite, and not by the
invariant alone.

\begin{proposition}[What the gate decides]\label{prop:gate}
Let \(M(f)\) be the set of specifiers that the gate's import reader finds in file \(f\): every import and re-export, on one line
or over many, every import of a module for its effects, and every dynamic import with a literal specifier. The \texttt{layers}
check of \texttt{tools/check.mjs} reports no problem if and only if every file under \texttt{src/} lies in a listed layer, no
dynamic import has a specifier that is not a literal, every specifier in every \(M(f)\) is relative, ends in \texttt{.ts} and
respects \defref{def:layers}, and every file of a headless layer satisfies \invref{inv:headless}.
\end{proposition}

The statement is exactly as strong as the reader. The gate and the exporter, which follows imports to find the files a game
needs, share one reader, a small tokenizer in `tools/imports.mjs` that skips comments, strings and templates and does not
mistake a property named `import` for a statement. The tree has {{IMPORT_STATEMENTS}} import and re-export statements, and the
gate reads every one of them wherever its clause falls. **Held in** `tools/boundaries.mjs` and `tools/imports.mjs`. **Checked
by** `tests/layers.test.ts`, which compares the reader with the imports that TypeScript's own pre-processor finds in every file
of `src/` and `tests/`, and which shows that a forbidden import, a forbidden re-export, an outside package, a missing ending and
a dynamic import with no literal file each fail the gate, split over lines or not. **Not shown:** that the tokenizer is a parser.
It would mistake a regular expression it took for division, and the comparison with TypeScript holds only for the files that
exist; and a file read at run time by a computed path, with no import, is outside the reader.

The rule is a decision about what each layer may know, in the sense of Parnas [@parnas1972]. The reveal imports only the
base, so the contract that decides every picture cannot depend on a map or a view; the rules layer imports only the base, so
battles are pure functions that cannot read the world. The rule has a visible cost: the content layer may not import the
world, so the limits on wall height that a map file may state are written in both places and a test keeps them equal.
Because the headless layers run in Node, tests can draw all three views and compare pixels. Two layers exist for reuse.
The `engine` layer is one file of re-exports that nothing under `src/` imports: a program of its own boots a game, steps it,
draws it with any of the three views and replays it through that one module, and a test requires every export to be listed
in the composing guide and every example in it to run. The same module can be joined, type-stripped and unminified, into one
importable file with one declaration file, built the same bytes twice, and a generated reference lists every export with its
signature and whether it is stable or experimental; the gate fails when the reference differs from what the module says. The `settings` layer is the one store that the studio page and the exported player share;
settings are presentation only, so they never enter the state, a save or a digest, with the single exception of turn speed,
which scales the turn in the intent before the step.

## The three seams {#sec:seams}

Each seam is a small typed interface with tests, where new work plugs in ([@tbl:seams]).

| Seam | Where | Promise | Held by |
|--------------|------------------------------|------------------------------|-----------------|
| Simulation and view | `GameState`; `View` in `src/render/frame.ts` | A view maps state to frame and never changes the state. | the parity and views tests |
| Exploration and appearance | `reveal()` and `applyReveal()` | One number per tile decides every look and sound, the same in every view. | the reveal test and the golden table |
| Project and runtime | `validateProject()`; `bootProject()` | A project is plain data, fully validated before anything runs. | the project test |

: The three seams, where each lives, what it promises and which tests hold it. {#tbl:seams}

The first is developed in [@sec:views], the second in [@sec:reveal], and the third below. The runtime sees a project
value and nothing of the editor that made it.

## The project format {#sec:project}

A game is a project: plain JSON in a game folder ([@sec:games]). It carries a format version, currently {{PROJECT_FORMAT}}, an
identifier and a name; the identifier is stored in recordings and the seed of the project's encounter rolls is a hash of it. The
other fields are these, and [@fig:ar_project] shows them as the folder a game is.

- **World and maps.** Authored, a list of map names with a start tile, or generated, a named generator (one of {{GENERATOR_COUNT}}) with a seed. A map
  file has its own version, currently {{MAP_FORMAT}}, with run-length coded layers named ground, objects, collision,
  regions and encounters, and entities, warps and optional heights.
- **Regions and tilesets.** A map file lists its regions, each a name and a signature hue in degrees with an optional color
  order, mist tint, sky and music ([@sec:regions]). A tileset is tile kinds with flags for solid, wall, roofed and tall, optionally
  bound to a drawn atlas.
- **Rules, story and reveal.** Species, each with an optional sprite, moves, items of {{ITEM_KIND_COUNT}} kinds, encounter tables and a starting party
  ([@sec:simulation]); flags, counters, tasks and events with scripts ([@sec:story]); an optional tuning
  ([@sec:tuning]); and the languages that have string tables.
- **Rules as data, difficulty and presentation.** An optional `rules` block sets any of the {{RULE_COUNT}} rules a game may tune
  (how far the player sees and how far a beacon reaches, the odds of an attunement, the level cap, the size of the party, the
  experience curve, how hard the foe hits and how much a win gives), each with a validated range, and a list of at most
  {{DIFFICULTY_MAX}} named difficulty presets that change those that are safe to change in the middle of a game. An optional
  `presentation` block sets the frame size of each view, the colors of the menus and the dialogue, and the view a new game
  starts in. A game that sets none of it plays and draws as it always did.

![A game is a folder. Left, the files of the starter game as they are on disk: the project, its maps, string tables, art with its provenance record, and recordings. Right, what booting does with them, in order: migrate, validate, check strings, check the reveal tuning, load the world. Note that the studio, the command line and the export all open the same folder, and that a problem stops the boot at the stage that found it.](../../output/figures/fig_ar_project.png){#fig:ar_project width=100%}

\begin{definition}[Project and validity]\label{def:project}
A \emph{project} is a JSON value \(\Pi\) together with the map files \(\mathcal{M}\) that \(\Pi\) lists, each also a JSON value. A project is
\emph{valid} when \(\operatorname{validate}(\Pi, \mathcal{M})\), the function \texttt{validateProject} of
\texttt{src/content/project.ts}, returns the empty list. Its result is always a list of problems, each a path into the file
and a sentence; it does not stop at the first problem. Every field of \(\Pi\) is plain data, with no function or reference to the
runtime, so a project can be stored, compared, digested and rebuilt.
\end{definition}

\begin{proposition}[Booting refuses a project with a problem]\label{prop:boot}
\texttt{bootProject} returns a game only if four stages all succeed on the value given, in this order: migration to the newest
format, validation of the project and its map files, the check of the string tables (or, for a project with no tables of its own,
of its list of languages), and, when the project carries a reveal tuning, \texttt{checkTuning} on it. A stage that finds
problems stops the boot and reports all of its own problems together; the later stages do not run.
\end{proposition}

The two statements are what the validator test and the project test pin: that the validator reports the same paths and messages as
before, that the generated schema mirrors its rules and that a stored older project opens as the newest format with the original
left untouched (`tests/project.test.ts`). They do not show that `validateProject` returns a list for every possible JSON
value. A value that is not an object gets a problem, and the tests exercise malformed projects of many shapes, but nothing
fuzzes the validator, so totality is a design aim that the tests support and do not establish. A reader who needs the problems
of two stages at once must fix the first and boot again. An older format is migrated as it is opened. A saved game and a recording
each carry a version, currently {{SAVE_FORMAT}} and {{RECORDING_FORMAT}}. The starter project, the one the figures draw, is
{{STARTER_MAPS}} maps joined by warps, {{STARTER_REGIONS}} regions, {{STARTER_SPECIES}} species and {{STARTER_MOVES}} moves.

## Games and skeletons {#sec:games}

A game is a folder, `games/<id>/`, that is complete and operates on its own: it holds the project, its maps, the art the
project binds with a provenance record for each file, a table of strings for each other language, recordings that
`frontier test` replays against their digests, and a README. A game that is generated from a description keeps its generator
in its own `build/` folder, and a game may declare checks of its own and the plan of a scripted playthrough; the studio never
reads those, and an export carries none of them. The studio opens whichever game the page address names, and the one default
is a setting at the repository root; every tool takes a game as an identifier or a folder, through one resolver. A test
requires that nothing under `src/` and no tool names a game.

{{SKELETON_COUNT}} skeletons under `templates/`, `blank`, `first-route` and `no-battles`, are only ever copied: the command that makes a game from a
skeleton or forks another game writes the new folder only when its project validates. `frontier coverage` reads a game
folder and lists the {{COVERAGE_FEATURES}} features of the format as used or unused, with where the first use is; the list is
derived from the schema, the step definitions and the runtime enumerations of entity and deed kinds, so it follows the format
without a hand-kept table. The {{GAME_COUNT}} games that ship are chosen to demonstrate different things ([@tbl:games]).

| Game | Maps | Species | Tasks | Languages | Features |
|------------|--------|----------|--------|------------|-----------|
| `starter` | {{GAME_STARTER_MAPS}} | {{GAME_STARTER_SPECIES}} | {{GAME_STARTER_TASKS}} | {{GAME_STARTER_LANGUAGES}} | {{GAME_STARTER_FEATURES}} |
| `saltwrack` | {{GAME_SALTWRACK_MAPS}} | {{GAME_SALTWRACK_SPECIES}} | {{GAME_SALTWRACK_TASKS}} | {{GAME_SALTWRACK_LANGUAGES}} | {{GAME_SALTWRACK_FEATURES}} |
| `tickwood` | {{GAME_TICKWOOD_MAPS}} | {{GAME_TICKWOOD_SPECIES}} | {{GAME_TICKWOOD_TASKS}} | {{GAME_TICKWOOD_LANGUAGES}} | {{GAME_TICKWOOD_FEATURES}} |
| `cairnpost` | {{GAME_CAIRNPOST_MAPS}} | {{GAME_CAIRNPOST_SPECIES}} | {{GAME_CAIRNPOST_TASKS}} | {{GAME_CAIRNPOST_LANGUAGES}} | {{GAME_CAIRNPOST_FEATURES}} |

: The games that ship, counted from their folders. Languages include the default; features are of the {{COVERAGE_FEATURES}} that the coverage command lists. {#tbl:games}

The starter is the long worked example, generated from a description kept beside it, and is the default game. Saltwrack is the
short game written by hand with no build step; it touches each core system once and is the one to fork first. Tickwood is the
feature showcase, with its own tileset art. Cairnpost has no battles: its species and moves are empty lists, it has no encounter
and no challenger, and its verbs are walking, reading, delivering, striking and lighting. It shows that the reveal and the three
views carry a game that is not a creature-collecting adventure, and it needed no change to the engine.

Tickwood is where the three views meet the content: each of its shrines keeps its answer where only one view can read
it, and the game's own checks hold that claim against the data, for instance that a first-person eye cannot see a rail that
the chase camera sees over. A skeleton or a game is complete when it passes the same tests, whichever it is.

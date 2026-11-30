# The studio {#sec:studio}

This section establishes how the studio edits a project without owning one. The studio is a shell around one open project. It
names no game: the page address picks a game among the folders under `games/`, a picker in the header lists them, and the
default is the one setting at the repository root. A game is a project, and the studio is a set of {{WORKSHOP_COUNT}} workshops
around a live playtest that updates as the project is edited, with a guide card beside them that leads a new creator through a
first route. A panel in the game list makes a new game from a skeleton or a fork, writing the folder only when its project
validates.

## Workshops {#sec:workshops}

A workshop is a value with an identifier, a title, a status of live or planned, and a function that mounts it into a
page and returns the function that takes it out again. The registry is one list, and each of its {{WORKSHOPS_LIVE}} entries is
live ([@tbl:workshops]); a workshop that is planned is one line that mounts a placeholder naming the backlog entry that builds it.

| Workshop | Edits |
|----------------------------|------------------------------------------------------------------------|
| Playtest | nothing: it runs the open project |
| Maps | tiles, collision, regions, encounter zones, the start, and the heights of walls and ground; a map's terrain can be replaced from a seeded generator as one undo step |
| Regions and reveal | regions (hue, colour order, mist tint, sky) and the reveal tuning |
| Creatures | species, and each species' sprite: its front and back, two frames each, and the image's provenance fields |
| Moves | moves and their effects |
| Dialogue and events | flags, tasks with their hints, events and entity scripts, in an editor and as a graph of the names each sets and reads |
| Encounters | encounter tables |
| Art | tile art and its provenance records |
| Sound | a region's music as data: its notes as text, a piano roll, the cues, and a render to a WAV file |
| Rules and Look | the `rules` block, the difficulty presets and the `presentation` block |
| Export | nothing: it asks the local server to check the game, size its export and write it |

: The workshops. {#tbl:workshops}

Every workshop that edits keeps its edits in a headless model and its page in a separate file, so tests drive every edit in
Node.

## The store and the command stack {#sec:store}

The store holds the open project value, its map files, art and validation problems, and an unsaved-changes flag. An update
takes the current value and returns the next, and revalidates. A project that fails validation still opens, its problems
are listed in the header, and the playtest shows a message instead of a game.

\begin{definition}[Command and stack]\label{def:command}
A \emph{command} is a label and a pair of pure functions, \(\mathit{apply}\) and \(\mathit{revert}\), each taking the target value and returning the next; the
target is the project, one map file, one art image or one provenance record. A \emph{stack} runs commands on the store, groups several into one undo step,
keeps at most {{HISTORY_LIMIT}} steps, drops the oldest first, clears the redo history when a new command runs, and forgets everything when another project is
opened.
\end{definition}

\begin{property}[Undo restores]\label{ppt:undo}
For commands (\defref{def:command}) whose \(\mathit{revert}\) inverts \(\mathit{apply}\), running any sequence of commands, grouped or not, and then undoing every step
restores the start value exactly, and redoing every step restores the end.
\end{property}

**Held in** `src/studio/commands.ts`. **Checked by** `tests/commands.test.ts`, which runs random commands and compares the start and end values, and which tests the
builders (`set`, `insert`, `remove`) that make the commands the workshops use. **Not shown:** the stack does not check that a command's revert inverts its apply,
so a hand-written command that does not would break \propertyref{ppt:undo} without failing anything in the stack itself; the property is for the builders and the tested
commands.

## Validation and the playtest {#sec:validation}

A validation panel lists errors, which stop a game from booting, and warnings, which do not: a species no one can meet, a
map no warp reaches, touching regions whose hues are too close under common color-vision deficiencies
([@sec:things]), text a declared language lacks, and what the story doctor finds. Every problem and every warning carries a code
of the form area and rule, one sentence on how to fix it and the document that describes the part; the two lists of areas and
of kinds are closed, and a test holds each kind to a remedy and a link that resolves. Each row of the panel is a button that
opens the workshop at the field its path names.

The doctor answers whether a game can be finished without playing it. It grows to a fixed point what a player could ever reach:
the tiles walkable from the start, with one-way drops and blocking things, the warps and warp steps, the scripts that can run, the
flags, counters and items they can change, the tasks that can be done and the beacons that can be lit. Each round only adds. It
returns an order that lights every beacon and finishes every task, or each task, event, beacon and map that can never happen,
with what is missing named, and the same findings mark the Story workshop's graph. The doctor over-reads the player: a task,
event, beacon or map that it calls unreachable cannot happen in any play of the game, while one that it calls reachable may still
need a fight or a puzzle it does not judge. **Held in**
`src/studio/doctor.ts`, which `frontier doctor` prints and which exits non-zero when something can never happen. **Checked by**
`tests/doctor.test.ts`, which takes a key out of a shipped game's giver and requires the doctor to name what that locks, and by the
recordings, which show that every shipped game is won. **Not shown:** that a game is easy or balanced, or that every condition the doctor reads as satisfiable is
satisfiable together with the others; a clean report says that no blocker was found.

The playtest owns the canvas, the loop, input, a reveal inspector, the pause menu, saves and sound. Its pause menu holds the
party, bag, index, journal, storage and settings screens that the exported player has ([@sec:player]); its world map and Save
entries are notes, because the playtest saves itself and keeps no list of saves. The playtest's session is kept, so switching workshops and
back shows the same game; a new project value boots a new game that keeps the player's place when
it can. Its tools add overlays, a time scale, a second view of the same game beside the first in any of the three, recording and story and
battle tools; because they change the game in ways a recording could not repeat, they are refused while one is
recording.

## Agents as authors {#sec:agents}

A command-line tool does without a browser what the studio does with one: it validates a project exactly as booting does,
renders a frame of any of the three views to an image, replays a recording to its digest, films a recording as an animated
picture and a strip of stills, runs the doctor, and makes, exports and packages a game. Every command can print one JSON object, and every problem exits non-zero with all problems listed. The same tool
lists the games, reports which features of the format a game uses, makes a game from a skeleton or forks one, plays a whole
game from the plan the game supplies and records it ([@sec:recordings]), and builds the public site ([@sec:site]). An agent
can therefore author a game with the same checks a person has.

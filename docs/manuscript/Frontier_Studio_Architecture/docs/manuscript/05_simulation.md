# The simulation {#sec:simulation}

This section establishes what the simulation holds and what it does. It defines the state and the intent, the step as a transition
with an ordered procedure, and the story and the battle as data and as a state machine. The simulation is the one place where a
fact of the world lives; it knows which view is active only to interpret the controls.

## State, intents and the fixed step {#sec:step}

\begin{definition}[Game state]\label{def:state}
A \emph{game state} \(G\) is one record of plain data. Its components are the map being played and its exploration field
(\defref{def:field}); the player, a position and a facing, with the walk memory the top-down view needs; the active view, one of
\texttt{topdown}, \texttt{chase} and \texttt{firstperson}; the clock, in simulated seconds; the lit beacons; the deeds
requested and not yet applied (\defref{def:deed}); the things on the map; the event queue; the bookkeeping that tells a crossing
from a position held; the reveal tuning; the encounter tables with the generator that rolls them; the party, the storage and the
book of what is known of each species; the story, which is fixed when the world is loaded, and its progress (flags, inventory,
tasks done and the script that runs); the maps of the world with the state of each; the battle in progress, or none; the
species and moves a battle reads, from the project; the rules in force, the project's own and, once one is chosen, the difficulty preset over them; what a script has staged, how dark the picture is and the place the camera points at; and, once set, the place the player last rested.
\end{definition}

The components and the module that writes each are drawn in [@fig:ar_state].

![The game state as a structure. Each box is a component of the state and its color says which module writes it; the components that are fixed once the game is built are gray. Note that every component is written from the simulation layer, and that the event queue is the one component another layer, the presentation, empties.](../../output/figures/fig_ar_state.png){#fig:ar_state width=100%}

\begin{definition}[Intent]\label{def:intent}
An \emph{intent} \(a\) is what the player wants in one step: two movement axes and a turn, each in \([-1, 1]\); a request to step
through the views and, optionally, a direct choice of one; optionally a mouse-look angle, a sprint, an interaction and a
confirmation that a dialogue box or a finished battle was closed; optionally a battle choice; optionally a look up or down, which only the first-person view uses and only the view reads; and, optionally, a change made in the pause menu, to the party, the bag or the difficulty. The idle intent has every axis
zero and every request false. From above the axes are compass directions; in the chase and first-person views they are strafe
and forward, and that is the only thing about the active view that the step reads for movement.
\end{definition}

The toggle steps through the views in a fixed order, top-down, chase, first person, and back to the start; the direct
choice names one. Both go through one function that the step and the battle step call, so a switch means the same during a
battle. A state is plain data: a walk over the object graph of a freshly booted game of each shipped game, made for this
paper, finds no function-valued component and no handle to the browser. The sight cache of the field is derived from the map and
rebuilt on demand, so it is not part of what a state means.

\begin{definition}[Step]\label{def:step}
The \emph{step} is the transition \(G' = \operatorname{step}(G, a, \Delta t)\) from a state, an intent and a duration to the next state,
together with the events it appends to the queue of \(G'\). While a battle is on, only the battle step runs: it reads the view
switch, the battle choice and the confirmation, and neither the clock nor the world advances. Otherwise the phases of
\algref{alg:step} run in order and the clock advances by \(\Delta t\). The step never removes an event from the queue.
\end{definition}

The step is `step(state, intent, dt)` in `src/sim/step.ts`, and the time it advances is an argument. The fixed step is the
convention of its callers, the playtest, the player and the replay, which all advance by the same time, {{STEP_RATE}} steps per
second. The code mutates the state it is given and returns nothing; the transition of \defref{def:step} is the map from the state
before the call to the state after it, and where this paper writes $G'$ it means the state after the call.

\begin{procedure}[The step]\label{alg:step}
For a state \(G\), an intent \(a\) and a duration \(\Delta t\), when no battle is on:
\begin{enumerate}
\item Apply the change \(a\) carries from the pause menu, if any; a change that is refused changes nothing, so a replay agrees with the live game.
\item If a script is running, set the movement part of \(a\) to nothing: the player stands still, and the view may still be switched.
\item Switch the view if \(a\) asks, and queue a view-changed event.
\item Move the player: from above by the tile-walk rule, on the ground by turning and then moving along the facing and the strafe,
  trying each axis on its own against solid tiles, blocking things (a door that opens blocks only while it is shut) and the step of the ground, so that walls are slid along.
\item Raise exploration by sight (\defref{def:sight}).
\item If the player's tile is a beacon, light it once and set its flag; request the beacon deed.
\item Apply every requested deed (\defref{def:deed}), and if any was a one-shot deed ask the growth rule.
\item Compare the player's tile, region and the stages of the tiles near the player with the bookkeeping, and queue the
  crossing events: a tile entered, a region entered, a stage reached.
\item Roll the encounter table of a zone just entered, drawing from the game's generator.
\item If a stage was reached in this step, ask the growth rule.
\item If the tile changed, start the scripts of the tile entered and take a warp that was walked onto.
\item If \(a\) asks, interact with the target.
\item Run the running script for \(\Delta t\) and let challengers notice the player.
\item Advance the clock by \(\Delta t\).
\item Begin a battle that an encounter or a script asked for in this step.
\end{enumerate}
\end{procedure}

The same order is drawn as a numbered flow in [@fig:ar_step].

![The step in order, drawn from the order of the calls in `src/sim/step.ts`. A step that finds a battle on takes only the first branch. Note that exploration is written in two phases only, sight and deeds, and that a battle that is asked for begins in the same step.](../../output/figures/fig_ar_step.png){#fig:ar_step width=100%}

The procedure is the body of `step` read from top to bottom; the order of the calls is checked when the diagram is drawn, which
stops if the calls in the file change order, and recordings pin the behavior, because any change to a phase changes a digest
([@sec:recordings]). **Held in** `src/sim/step.ts`, `src/sim/view.ts`, `src/sim/walk.ts` and `src/sim/battles.ts`. **Checked by**
`tests/replay.test.ts`, `tests/walk.test.ts`, `tests/triple-view.test.ts` and `tests/battles.test.ts`. **Not shown:** that a phase
touches nothing outside its own components; the single-writer claim of [@sec:views] is about layers, not about phases within one.

**Tile steps from above, free movement on the ground.** Positions are continuous in every view. From above, the rule
that turns a press into a walk to the next tile center lives in the simulation, so a recording replays the same walk; a
press toward a direction the player is not facing only turns, until {{TURN_DELAY}} seconds of holding it start the walk.
The player walks at {{WALK_SPEED}} tiles per second, {{SPRINT_FACTOR}} times that when sprinting, with a body of radius
{{BODY_RADIUS}} tiles; on the ground, in the chase and first-person views, the turn rate is {{TURN_SPEED}} radians per second and each axis is tried on its own
so walls are slid along. A solid tile or a blocking entity is refused; a step up of at most {{HEIGHT_MAX_RISE}} level and a step
down of at most {{HEIGHT_MAX_DROP}} levels are allowed, and a higher climb is refused.

**Target and events.** What the player points at is one function of the state, the nearest interactable thing along the
facing within {{INTERACT_REACH}} tiles, or, when nothing is faced, an item that does not block on the player's own tile, so the interaction, reticle and prompt cannot disagree. Events are facts the
presentation may react to, queued by the step and drained once a frame; the handler type has one handler for each event
type, so adding a type breaks every place that handles all of them.

## Maps, warps and story {#sec:story}

A game is several maps joined by warps, taken by walking onto a warp tile or by a script's warp step. Each map keeps its
own exploration, beacons, entities and scripts in a slot, and the state's current-map fields are the same objects as the
slot's, so a view never needs to know there are others.

**Story** is data. A project declares flags, which are true or false, and counters, which are whole numbers; the game
adds read-only names for a lit beacon, a finished task and an item count. A script is a list of at most {{MAX_STEPS}}
steps drawn from {{STEP_TYPE_COUNT}} kinds, among them saying text, setting flags, giving items, warping, resting,
starting a battle and opening a deed. Scripts live on entities, in events with a trigger, and in tasks, which finish once
when their condition first holds. A script speaks of one map at a time. A task and an event may name the map they speak of, a warp step and a deed step may
name the map they act on, and a condition on a beacon may name the map it asks about. A task with a map acts on that map
when it finishes, even while the player is elsewhere, and a deed step can open ground on another map; the rule is in the
scripts reference, and a test holds it to the validator and the step. One script runs at a time, and a line of dialogue waits for the confirmation intent, so
a recording that carries intents carries the script as well.

\begin{definition}[Story]\label{def:story}
A \emph{story} is the data of a world's scripts and the state they change. A \emph{flag} is true or false and a \emph{counter} is a
whole number; the game adds read-only names for a lit beacon, a finished task and an item count. A \emph{condition} is a
comparison of one of these names with a value, or a conjunction, a disjunction or a negation of conditions. A \emph{script} is a
list of steps, each of a fixed set of kinds and each optionally guarded by a condition. A \emph{trigger} starts a script: the game
beginning, an interaction with a named thing, a tile entered, or a flag taking a value. A \emph{task} is a name, an optional
region and map, and a condition; the first time its condition holds it is done once, a task-completed event is raised and its
own script runs. A \emph{beacon} is a tile that lights once when the player stands on it and then holds a deed (\defref{def:deed}).
Progress is the values of flags and counters, the inventory, the tasks done and the one script that runs, with where it has
reached and what it waits for.
\end{definition}

The model is drawn in [@fig:ar_story].

![The model of scripts, tasks, deeds and beacons. Triggers start scripts; a script's steps set flags, give items, warp, start a battle or request a deed; flags and beacons feed the conditions of tasks; a finished task runs its own script, and a deed raises the exploration field. Note that the field is raised only by deeds and sight, never by a script directly.](../../output/figures/fig_ar_story.png){#fig:ar_story width=100%}

One script runs at a time and the others a trigger starts meanwhile queue behind it. Three kinds of step stage a moment: one walks a person to a tile at a speed, one fades the picture to black or back over some seconds, and one points the camera at a place or a person; the script waits until each is done. What a fade and a look leave is simulation state, held in a component that is absent until a script uses it, so a recording replays them, a save keeps them and a game that stages nothing digests as it always did; the views only honor it. A script runs one step after another until a
step waits: a line of dialogue waits for the confirmation intent, a battle with a wait flag waits until the battle ends, and a pause
counts down simulated time. Because the progress of a script is part of the state and the dialogue box only raises the
confirmation, a recording that carries intents carries the script as well. A step that would start more than {{MAX_STEPS}}
scripts, or a task chain that runs more than that many rounds, fails with a sentence naming the script, which is how two events that
set each other off are caught. **Held in** `src/sim/script.ts`, `src/sim/flags.ts` and `src/content/script.ts`. **Checked by**
`tests/script.test.ts`, `tests/script-maps.test.ts` and the playthrough tests, which replay whole games ([@sec:recordings]).
**Not shown:** that a script cannot loop for ever in a way the limit does not catch; the limit counts scripts started and rounds
of tasks, not the steps of one script, which the length bound of a script limits instead.

## Creatures and the rules of play {#sec:rules}

The rules are pure functions in a layer that imports only the base. Creatures carry a hue instead of a named element,
so the combat chart is the color wheel itself ([@fig:hues]). An attack of hue $h_{a}$ against a defender of hue $h_{d}$, in
degrees, is scaled by a multiplier $m$ ([@eq:effectiveness]),

$$ m(h_{a}, h_{d}) = 1 + \tfrac{1}{2}\sin(h_{a} - h_{d}) $$ {#eq:effectiveness}

which ranges from {{EFFECTIVENESS_MIN}} to {{EFFECTIVENESS_MAX}}. An attack is strongest against a hue a quarter of the
wheel behind its own and weakest against one a quarter ahead, and an achromatic creature or move is always even. The
chart a player learns is the wheel the world is painted with.

\begin{lemma}[The chart is balanced]\label{lem:effectiveness}
For hues \(h_{a}\) and \(h_{d}\) the multiplier \(m\) lies between {{EFFECTIVENESS_MIN}} and {{EFFECTIVENESS_MAX}}, and the two directions of a
pairing sum to two: \(m(h_{a}, h_{d}) + m(h_{d}, h_{a}) = 2\). When either hue is missing the multiplier is one, and the sum is two too.
\end{lemma}

\begin{proof}
\(\sin\) is odd, so \(\sin(h_{a} - h_{d}) + \sin(h_{d} - h_{a}) = 0\) and the sum is \(2 + \tfrac{1}{2}\cdot 0\); and \(\lvert \sin \rvert \le 1\) bounds
\(m\) between one half and three halves.
\end{proof}

The lemma is the balance of the chart: what one side gains by hue the other loses. **Held in** `src/rules/elements.ts`; **checked by**
`tests/battle.test.ts` (hue advantage multiplies damage, and the two directions of a pairing sum to two).

![The hue wheel with the starter project's species and region signature hues placed on it. Achromatic species sit in the center. Note that the species are spread all the way round the wheel.](../../output/figures/fig_hues.png){#fig:hues width=75%}

A creature is a species, a level up to {{MAX_LEVEL}}, experience, vigor, at most {{MAX_KNOWN_MOVES}} known moves, the moves it has been offered and has no room for, and a
variation of {{STAT_COUNT}} small flat bonuses; a party holds up to {{PARTY_SIZE}} creatures and storage {{STORAGE_SIZE}}. Knowledge of a species feeds the reveal for things ([@sec:things]): seen starts at
{{SEEN_VALUE}} and rises to {{SEEN_CEILING}}, captured is {{CAPTURED_VALUE}}, and mastered, reached at a creature of level
{{MASTERY_LEVEL}}, is {{MASTERED_VALUE}}.

**Battles.** A battle is plain data with its seeded generator inside, and the resolver takes both sides' actions for a
turn and returns the next battle and the events that happened, without changing the battle it was given. A side is a
party of up to {{MAX_BATTLE_PARTY}} creatures with one in play. An action is a move, a scramble when no move has uses
left, a switch, a run in a wild battle, a capture (attunement, in the interface), or a bag item. Actions that are
not moves come first; among equals the higher staged pace goes first, and a tie is one seeded draw. Stats take stages
from minus to plus {{MAX_BATTLE_STAGE}}. A hit does the damage given by [@eq:damage],

$$ b = \Big\lfloor \frac{p\,(n + {{DAMAGE_LEVEL_OFFSET}})\,A}{K \cdot {{DAMAGE_DIVISOR}}} \Big\rfloor, \qquad \text{damage} = \max\big(1,\ \lfloor b\, r\, m \rfloor\big) $$ {#eq:damage}

where $p$ is the move's power, $n$ the user's level, $A$ the user's staged force or pace, $K$ the target's staged
guard, $m$ the hue multiplier (\lemref{lem:effectiveness}) rounded to hundredths and $r$ a spread drawn once from {{SPREAD_MIN}} to {{SPREAD_MAX}}
percent, written as a fraction; the damage never exceeds the target's remaining vigor. The scramble has power
{{SCRAMBLE_POWER}}, no hue and a recoil of {{SCRAMBLE_RECOIL}} percent of the damage dealt. A run gains {{RUN_BONUS}}
percentage points for each earlier failure.

\begin{definition}[Battle and resolver]\label{def:battle}
A \emph{battle} is a record of plain data: its kind, wild or trainer; the number of the turn about to be chosen; a phase, one of
\texttt{choose}, \texttt{replace} and \texttt{ended}; the sides that owe a switch; an outcome, won, lost, fled or captured, or none;
two sides, each a party with the creature in play, the stat stages of that creature and the failed attempts to run; the positions
that have fought the creature in play; the lens shift a bag item has added; and its generator as a seed and a count of draws. The
\emph{resolver} is the function \texttt{choose} of \texttt{src/rules/battle.ts}: from a battle, one action for each side and the
project's species and moves, it returns the next battle and the list of events that happened.
\end{definition}

\begin{proposition}[The battle is a state machine]\label{prop:battle-machine}
Let \(B\) be a battle whose phase is not \texttt{ended}, and let \((B', \varepsilon)\) be the resolver's result for legal actions. From
\texttt{choose}, \(B'\) is \texttt{ended} with an outcome, or \texttt{replace} with the sides whose creature fell and the turn
advanced by one, or \texttt{choose} with the turn advanced by one. From \texttt{replace}, \(B'\) is \texttt{choose} with the same turn. The phase
\texttt{ended} has no successor: the resolver refuses it. The result is a function of \(B\), the actions and the data, and \(B\)
itself is not changed.
\end{proposition}

\begin{proof}[Proof sketch]
The resolver builds a working copy of \(B\) and replays the generator from its seed by the number of draws already made, so
every draw it takes is the next one of the sequence \(B\) names; it returns a new record carrying the generator's new count. The
three exits from \texttt{choose} are the three ways the code finishes a turn, and the exit from \texttt{replace} is the only one
it has.
\end{proof}

The two layers of the machine are drawn in [@fig:ar_battle].

![The battle as a state machine, in two layers. Inside, the resolver's phases: choose, replace and ended, with what moves a battle between them. Outside, what the simulation adds: a battle begins from an encounter or a script, the world stands still while it is on, and a confirmation after it has ended hands the party back. Note that ended is left only by the confirmation, and never by another turn.](../../output/figures/fig_ar_battle.png){#fig:ar_battle width=100%}

In the simulation the battle is one more component of the state. It begins when an encounter or a script asks and the project has
battle data, a creature able to act and a valid opponent; the opponent's choice is a seeded function of the battle's own seed and
where it stands, so the same battle always gets the same choice; a replacement the opponent alone owes is made at once; and a
finished battle stays in the state until a confirmation leaves it. **Held in** `src/rules/battle.ts` and `src/sim/battles.ts`.
**Checked by** `tests/battle.test.ts`, which holds that the same seed and choices give the same battle event for event, that the
input is never changed, and that many seeded random battles between the starter's species terminate without reaching an illegal
state; and by `tests/battles.test.ts` for the simulation's side. **Not shown:** that every battle terminates. The test samples
seeded battles, and the uses of moves and the recoil of the scramble make a stalemate unlikely, but no argument is given for all.

**Capture.** Attuning the lens to a creature in a wild battle comes before moves, so a failed attempt costs the turn.
The odds $P$ are a plain function of what is known ([@eq:capture]):

$$ \theta = {{WEAKNESS_WEIGHT}}\,\omega + {{ACCORD_WEIGHT}}\,\alpha + {{FAMILIARITY_WEIGHT}}\,\phi, \qquad P = \min\big(P_{\max},\ P_{\min} + (P_{\max} - P_{\min})\,\theta + \delta\big) $$ {#eq:capture}

where $\omega = 1 - v / v_{\max}$ is the share of vigor lost ($v$ is the target's current vigor and $v_{\max}$ its greatest), $\alpha = \tfrac{1}{2}(1 + \cos(h_{\mathrm{l}} - h_{\mathrm{c}}))$ is how near the
lens hue $h_{\mathrm{l}}$, the signature hue of the region the player stands in, is to the creature's hue $h_{\mathrm{c}}$
({{NEUTRAL_ACCORD}} when either is missing), $\phi$ is the species' knowledge, $\delta$ is the shift of a lens filter, at most
{{MAX_LENS_SHIFT}} percentage points, $P_{\min}$ is {{CAPTURE_FLOOR}} and $P_{\max}$ is {{CAPTURE_CEILING}}, by default: no attempt is
hopeless and none is certain. The code also reads each of $\omega$, $\alpha$ and $\phi$ and the shift as a share clamped to zero and one,
treats a number that is not finite as zero, and rounds the result to hundredths.

\begin{proposition}[Capture odds]\label{prop:capture}
For every input the odds \(P\) of (\ref{eq:capture}), as the code computes them, are a multiple of one hundredth between \(P_{\min}\) and
\(P_{\max}\). They do not fall as the share of vigor lost grows, as the two hues come nearer, as the species is better known or as the
lens shift grows. One attempt draws one number \(\xi\) from the battle's generator and succeeds exactly when \(\xi < P\).
\end{proposition}

\begin{proof}
The three weights sum to one and each share is in \([0,1]\), so \(\theta \in [0,1]\) and the lifted value lies between \(P_{\min}\) and
\(P_{\min} + (P_{\max} - P_{\min}) + \delta\); the cap at \(P_{\max}\) and then the floor \(P_{\min}\) bring it inside, and both are
multiples of one hundredth, so rounding to hundredths keeps it inside. Each share is a non-decreasing function of the quantity named,
and minimum, sum and rounding preserve that.
\end{proof}

**Held in** `src/rules/capture.ts`; **checked by** `tests/capture.test.ts` (odds rise with weakness, accord and familiarity; they stay
within the floor and the ceiling at every end and survive bad numbers; the same seed gives the same outcome). **Not shown:** the
draw is uniform only if the generator is; the generator's distribution is not tested, and the odds describe the draw and not any
rate of success a player will see.

**Opponents and rest.** A challenger is a map entity that battles with its whole party, at one of {{SKILL_COUNT}} skills,
with randomness that is a function of the battle, so a recorded session replays exactly. A script's rest step heals the
party and sets the one rest point a lost battle returns the player to.

**Rules as data.** The numbers of this section are defaults. A project's optional `rules` block sets any of {{RULE_COUNT}} rules, with a validated range
for each: how far the player sees and how far a beacon reaches, the floor, the ceiling and the three weights of the capture odds (which must sum to one), the level cap, the size
of the party, the experience curve, the percentage of its damage a foe's hit deals and the percentage of the experience a won fight gives. Up to {{DIFFICULTY_MAX}} named difficulty presets
change those that are safe to change in the middle of a game, which leaves out the level cap, the party size and the curve, because they shape a saved party. The rules in force are
components of the state, and the chosen preset is a menu change, so a replay starts with the standard rules and a recording that chose a preset carries its first step as a change of difficulty; a save keeps it. A game that sets none of this plays as it always did.
**Held in** `src/rules/ruleset.ts`, whose ranges the validator and the JSON schema share. **Checked by** `tests/rules.test.ts` (that the defaults are the constants of the files that own them, that a block overrides only what it names, that a value out of range is refused with its path, that a preset may not change what shapes a saved party, that each rule changes play, and that a game with rules and a game with a chosen difficulty replay to the digest they recorded). **Not shown:** that any tuned game is balanced, or that the capture odds keep their order under a tuned weight, since \propref{prop:capture} is stated for the default weights.

## Growth in play {#sec:growth}

A species may name a form it becomes. A creature is **ready** to change when it has reached the level that form asks for, if
one is given, and the player is **attuned** to a region of the creature's own hue: at least a stated share of that region's
tiles are at a stated stage or later, where a region counts as of the creature's hue within {{HUE_REACH}} degrees. Growth is
therefore tied to exploration, the game's one subject, and a creature changes because the player has come to know the place
it belongs to.

The rule is a pure function in the rules layer, and the simulation asks it at the three moments something that feeds it can
have changed: when a battle is left, because a level may have been gained; in a step in which a tile reached a new stage,
because a region's attunement may have risen; and when a one-shot deed has been applied, because a finished task, a capture
or a script's deed can open a whole region, or another map, with no tile near the player reaching a stage. It reads every
region of every map of the game. A creature that is ready is replaced in its place, in the party first and then in storage,
and a creature-changed event is raised; a form that is itself ready changes again in the same pass. A move that a level or a change of form would teach to a creature that knows its full set is not lost and
not dropped: it waits on the creature as an offer, oldest first, until the player settles it from the party screen by forgetting a known move or letting the offer go, and that
choice is a menu change like any other. The change draws no
random number and lives in the party and storage, so it is the same in every view, in a recording and in a save. The
interface says it in the active language through the box a script's lines use, but never over one: the line waits in a queue
until no box is open, no script is running and no battle is on.

## Saves {#sec:saves}

A save turns a state into a versioned plain object and back. The storage layer keeps {{SAVE_SLOTS}} slots for each project,
one of them the autosave, written every {{AUTOSAVE_SECONDS}} seconds, and refuses to overwrite a save it cannot read.
Recordings, which store intents rather than state, are in [@sec:recordings].

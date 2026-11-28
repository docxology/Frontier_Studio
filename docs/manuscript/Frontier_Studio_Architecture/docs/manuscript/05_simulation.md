# The simulation {#sec:simulation}

The simulation advances the game. It is the one place where a fact of the world lives, and it knows which view is
active only to interpret the controls.

## State, intents and the fixed step {#sec:step}

The state, `GameState`, is one plain object: the current map and its exploration field, the player, the active view,
the clock, beacons, deeds, entities, the event queue, the reveal tuning, encounter generators, the party, the story, the
world of maps and the battle in progress. Everything the player changes is plain data, so it can be saved, digested and
rebuilt.

An **intent** is what the player wants this step: two axes, a turn, a view toggle, and optionally a direct choice of view,
a mouse turn, a sprint, an interaction, a confirmation that a dialogue box or a finished battle was closed, and a battle
choice. The toggle steps through the views in a fixed order, top-down, chase, first person, and back to the start; the direct
choice names one. Both go through one function that the step and the battle step call, so a switch means the same during a
battle. From above the axes are compass directions; in the chase and first-person views they are strafe and forward, and
that is the only thing about the active view that the simulation reads.

The step is `step(state, intent, dt)`, and the time it advances is an argument. The fixed step is the convention of its
callers, the playtest, the player and the replay, which all advance by the same time, {{STEP_RATE}} steps per second.
In order, a step does only battle work while a battle is on; freezes movement while a script runs; switches the view if
asked; moves the player; raises exploration ([@sec:sight]); lights a beacon and applies deeds ([@sec:deeds]); queues
crossing events and rolls the encounter table of a zone entered; on entering a tile starts its scripts and takes a warp;
interacts with the target; runs the running script; lets challengers notice the player and advances the clock; and begins
a battle that was asked for, in the same step. When a tile reaches a new stage in a step, and when a battle is left or a
one-shot deed has been applied, the step also asks the growth rule, described below.

**Tile steps from above, free movement on the ground.** Positions are continuous in every view. From above, the rule
that turns a press into a walk to the next tile centre lives in the simulation, so a recording replays the same walk; a
press toward a direction the player is not facing only turns, until {{TURN_DELAY}} seconds of holding it start the walk.
The player walks at {{WALK_SPEED}} tiles per second, {{SPRINT_FACTOR}} times that when sprinting, with a body of radius
{{BODY_RADIUS}} tiles; on the ground, in the chase and first-person views, the turn rate is {{TURN_SPEED}} radians per second and each axis is tried on its own
so walls are slid along. A solid tile, a blocking entity or a climb is refused, and a step down of at most
{{HEIGHT_MAX_DROP}} levels is allowed.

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
when their condition first holds. A task or an event may name the map it speaks of, so that its steps are checked against that map and a task acts there
when it finishes ([@sec:project]). One script runs at a time, and a line of dialogue waits for the confirmation intent, so
a recording that carries intents carries the script as well.

## Creatures and the rules of play {#sec:rules}

The rules are pure functions in a layer that imports only the base. Creatures carry a hue instead of a named element,
so the combat chart is the colour wheel itself ([@fig:hues]). An attack of hue $a$ against a defender of hue $d$, in
degrees, is scaled by

$$ m(a, d) = 1 + \tfrac{1}{2}\sin(a - d) $$ {#eq:effectiveness}

which ranges from {{EFFECTIVENESS_MIN}} to {{EFFECTIVENESS_MAX}}. An attack is strongest against a hue a quarter of the
wheel behind its own and weakest against one a quarter ahead, and an achromatic creature or move is always even. The
chart a player learns is the wheel the world is painted with.

![The hue wheel with the starter project's species and region signature hues placed on it. Achromatic species sit in the centre.](../../output/figures/fig_hues.png){#fig:hues width=75%}

A creature is a species, a level up to {{MAX_LEVEL}}, experience, vigor, at most {{MAX_KNOWN_MOVES}} known moves and a
variation of {{STAT_COUNT}} small flat bonuses; a party holds up to {{PARTY_SIZE}} creatures and storage {{STORAGE_SIZE}}. Knowledge of a species feeds the reveal for things ([@sec:things]): seen starts at
{{SEEN_VALUE}} and rises to {{SEEN_CEILING}}, captured is {{CAPTURED_VALUE}}, and mastered, reached at a creature of level
{{MASTERY_LEVEL}}, is {{MASTERED_VALUE}}.

**Battles.** A battle is plain data with its seeded generator inside, and the resolver takes both sides' actions for a
turn and returns the next battle and the events that happened, without changing the battle it was given. A side is a
party of up to {{MAX_BATTLE_PARTY}} creatures with one in play. An action is a move, a scramble when no move has uses
left, a switch, a run in a wild battle, a capture (attunement, in the interface), or a bag item. Actions that are
not moves come first; among equals the higher staged pace goes first, and a tie is one seeded draw. Stats take stages
from minus to plus {{MAX_BATTLE_STAGE}}. A hit does

$$ b = \Big\lfloor \frac{p\,(\ell + {{DAMAGE_LEVEL_OFFSET}})\,A}{G \cdot {{DAMAGE_DIVISOR}}} \Big\rfloor, \qquad \text{damage} = \max\big(1,\ \lfloor b\, s\, m \rfloor\big) $$ {#eq:damage}

where $p$ is the move's power, $\ell$ the user's level, $A$ the user's staged force or pace, $G$ the target's staged
guard, $m$ the hue multiplier rounded to hundredths and $s$ a spread drawn once from {{SPREAD_MIN}} to {{SPREAD_MAX}}
percent, written as a fraction; the damage never exceeds the target's remaining vigor. The scramble has power
{{SCRAMBLE_POWER}}, no hue and a recoil of {{SCRAMBLE_RECOIL}} percent of the damage dealt. A run gains {{RUN_BONUS}}
percentage points for each earlier failure.

**Capture.** Attuning the lens to a creature in a wild battle comes before moves, so a failed attempt costs the turn.
The odds are a plain function of what is known:

$$ \pi = {{WEAKNESS_WEIGHT}}\,w + {{ACCORD_WEIGHT}}\,\alpha + {{FAMILIARITY_WEIGHT}}\,\phi, \qquad P = \min\big(P_{\max},\ P_{\min} + (P_{\max} - P_{\min})\,\pi + \delta\big) $$ {#eq:capture}

where $w = 1 - v / v_{\max}$ is the share of vigor lost, $\alpha = \tfrac{1}{2}(1 + \cos(\lambda - \kappa))$ is how near the
lens hue $\lambda$, the signature hue of the region the player stands in, is to the creature's hue $\kappa$
({{NEUTRAL_ACCORD}} when either is missing), $\phi$ is the species' knowledge, $\delta$ is the shift of a lens filter, at most
{{MAX_LENS_SHIFT}} percentage points, $P_{\min}$ is {{CAPTURE_FLOOR}} and $P_{\max}$ is {{CAPTURE_CEILING}}: no attempt is
hopeless and none is certain.

**Opponents and rest.** A challenger is a map entity that battles with its whole party, at one of {{SKILL_COUNT}} skills,
with randomness that is a function of the battle, so a recorded session replays exactly. A script's rest step heals the
party and sets the one rest point a lost battle returns the player to.

## Growth in play {#sec:growth}

The rule is pure, and the simulation asks it at the three moments something that feeds it can have changed: when a battle is
left, because a level may have been gained; in a step in which a tile reached a new stage, because a region's attunement
may have risen; and when a one-shot deed has been applied, because a finished task, a capture or a script's deed can open a
whole region, or another map, with no tile near the player reaching a stage. It reads every region of every map of the
game, so a region of the creature's hue on any map counts. A creature that is ready is replaced in its place, in the party
first and then in storage, and a creature-changed event is raised; a form that is itself ready changes again in the same
pass. The change draws no random number and lives in the party and storage, so it is the same in every view, in a recording
and in a save. The interface says it in the active language through the box a script's lines use, but never over one: the
line waits in a queue until no box is open, no script is running and no battle is on.

## Saves and recordings {#sec:saves}

A save turns a state into a versioned plain object and back. The storage layer keeps {{SAVE_SLOTS}} slots for each
project, one of them the autosave, written every {{AUTOSAVE_SECONDS}} seconds, and refuses to overwrite a save it cannot
read.

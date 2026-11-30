# src/sim

The one simulation. It holds the game state as plain data and advances it in fixed steps from an intent: walking, sight, beacons, encounters, scripts, challengers, battles, resting, warps, saving and replaying. A view reads the state and never changes it. The scripts it runs are described in [docs/SCRIPTS.md](../../docs/SCRIPTS.md), the battle numbers in [docs/RULES.md](../../docs/RULES.md). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `world`, `rules`, `content`. Headless.

| File | What it holds |
|------|---------------|
| `state.ts` | `GameState`, `Intent` and `IDLE`, `SimEvent` (every kind of event), `Watch`, `Player` (with `pitch`, view state), `PITCH_LIMIT`, and `ViewMode`, a view's name, with `VIEW_ORDER`, `nextView`, `viewNamed` and `walksOnGround` re-exported from `view.ts`. |
| `view.ts` | The registry of views and the switch between them. `ViewFacts` is what the simulation and the inputs need to know of a view (name, label, steering, family, nearness, the recording code and digest number, the pad button); the shipped three are the first entries and the only place their names are written; `defineView`, `removeView`, `viewInfo`, `viewNamed`, `nextView`, `walksOnGround`, `tileView`, `legacyMate`. `requestedView` and `switchView` are used by the step and the battle step: a direct choice (`setView`, the number keys) wins over the cycle (`toggleView`, in registry order, wrapping); choosing the view already showing changes nothing and raises no event. The drawing half is `src/render/views.ts`. |
| `step.ts` | `createGame` and `step(state, intent, dt)`, with the walk, sight and beacon constants in `TUNING`, and `DOOR_SECONDS`, how long a door takes to swing. |
| `walk.ts` | Tile-to-tile walking from above: a turn press faces without moving, a held press steps to the next tile centre. |
| `events.ts` | The typed event bus, the `Watch` bookkeeping that detects crossings (`trackCrossings`), `describeEvent`. |
| `interact.ts` | `target(state)`, the one definition of what the player is pointing at, `interact`, and `toggleDoor`, which opens and shuts a door that opens (`Entity.opens`). |
| `deeds.ts` | `requestDeed` and `applyDeeds`: deeds asked for during a step are applied in one place. |
| `encounters.ts` | Rolling the zone's table on each tile entered, with the game's own generator; queues an `encounter` event. |
| `flags.ts` | Story progress as plain data: flags, counters, inventory, finished tasks, hidden entities, the running script. |
| `script.ts` | Compiles a project's events, tasks and entity scripts into a `Story`, and runs their steps across frames (the steps and triggers are listed in [docs/SCRIPTS.md](../../docs/SCRIPTS.md)); the story is saved and restored with the game. |
| `challengers.ts` | People who battle on sight: the straight-line sight test and queuing the `challenge:<id>` script. |
| `challenge-scripts.ts` | The scripts a challenger entity gets when the story is compiled: `challenge:<id>` before the defeat, `after:<id>` once the defeat flag is set. |
| `battles.ts` | A battle held in the state: beginning it, the player's choice and the opponent's, ending it, the `battle-turn` events, and the action codes a recording stores. |
| `battle-bag.ts` | What the battle's Bag shows: usable items and, for the rest, why not. |
| `capture.ts` | What a successful attune does: the creature joins the party or storage, the species is captured, a first capture is a deed. |
| `growth.ts` | Change of form in play: after a battle and after a step that reveals a new stage, creatures ready to become their next form do, and `creature-changed` is raised. |
| `rest.ts` | The rest point, the `rest` step, and recovery after a lost battle: back to the rest point, party healed. |
| `maps.ts` | Many maps in one game: each map's own `MapSlot`, `switchMap`, and walking onto a warp. |
| `load.ts` | `loadWorld`: the world a project describes, generated from its seed or decoded from its map files. |
| `start.ts` | The project's starting party and the knowledge holding it brings (`applyStart`). |
| `save.ts` | `saveGame` and `loadGame`: a game as a versioned plain object and back. |
| `worldsave.ts` | What a save and the digest keep of the other maps. |
| `staging.ts` | What a script's `fade` and `look-at` steps leave for the views: `state.staging`, absent until used (`setFade`, `setLook`, `loadStaging`, `stagingDigest`). |
| `menu-actions.ts` | The pause menu's changes to the game as data (`MenuAction`: use an item on a party member, move up, move down, to storage, release, withdraw, learn a move or let it go, choose a difficulty): `planMenuAction`, `applyMenuAction` and the numbers a recording stores. The menu and the replay go through the same function. |
| `replay.ts` | Recording intents, replaying them exactly, and the state `digest` (for a given format) with a checkpoint every 100 steps. |

## Before you change it

- The step is deterministic: the same state and intents give the same result. Randomness comes from generators carried in the state, never from `Math.random`.
- While a battle is on the world stands still: no walking, no scripts, no time. A script that is running also holds the player.
- A change to how the game behaves on purpose makes the committed recordings fail. Re-stamp them with `node tools/rerecord.mjs` and say so in the commit. A new part of the state joins `digest` only once it differs from its default, so older recordings keep their digests.
- A new fact about the world belongs here, never in one view; all three views must agree (`tests/parity.test.ts`). A new event type needs a case in `describeEvent`, and sound or interface that reacts to it subscribes through the bus.

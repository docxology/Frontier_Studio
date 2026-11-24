# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number.

## Do next

Nothing blocks any of these.

1. **Recovery after a lost battle** (no issue yet; see Known gaps). Without it a lost battle ends the game in all but name.
2. **C-04** Battles on the ground. Battles run in the simulation and draw as a flat screen in both views.
3. **R-04** the order colours arrive, **R-05** the metallic stage, **R-03** changes of detail without popping, **R-09** reveal without colour vision, **W-05** a smoother exploration field. All five change the picture: merge them one at a time and re-record the golden frames on main after each.
4. **W-09** Heights, which unblocks **P-03**.
5. **T-03** the top-down camera, **P-07** comfort settings, **X-06** desktop packaging.

## Hold for later

- **R-08** the WebGL2 renderer: it must match the reference renderer, so it waits until the reveal work above has stopped moving the reference.
- **Q-01** a complete starter game: unblocked, but it owns `projects/starter/` outright and should run alone, after the systems above land.
- **P-03** looking up and down: blocked by W-09.

Check each issue's "Shares files with" line before running two together, and expect more overlap than it shows: issues that each need a few lines in a shared file (the Playtest workshop, the game state, the project schema, the two views, the reveal functions) still merge by hand. Integrate one branch at a time and run the gate after each. A test that loads the starter and then swaps part of it (its world, its species) can break when another issue gives the starter something that refers to the swapped part; `generatedStarter()` and stripping `tasks`, `events`, `encounters` and `start` are the usual fixes.

## Known gaps

- A lost battle leaves the whole party at zero vigor and nothing heals it. No battle begins after that, so the game cannot go on.
- First person can draw tiles and entities that are not in the sight set, because sight is taken from the middle of the tile. Two tests in `tests/` are marked `todo` for this; widening the sight set is the likely fix.
- Battles have no `item` action, and the lens item (`captureShift`) does not change capture odds.
- The gamepad and touch controls cannot drive battles, dialogue or the pause menu.
- Text outside the string tables: challenger lines and item names. The studio's Open folder and Save do not carry `strings/`. An exported game picks its language only from `?lang=`.
- The creature workshop's reference search does not look inside challenger parties in map files, and validation problems on flags, tasks and events do not open the story workshop.
- Stale words in the studio: the creature workshop's footer says encounters are not built, and Settings says sound is not in the game.
- Region `order` and `mist` are stored and validated but change nothing until R-04.
- Recordings carry movement, interact, confirm and battle choices, but not menu input or anything done with the playtest tools.
- Creatures have no art: the index, the party screen, the battle screen and the creature workshop draw a generated placeholder shape.
- Not yet exercised in a browser: choosing Attune and fighting a challenger through to the end, editing in the dialogue, encounter and region workshops, playing an exported game past its first screen, pointer lock, the gamepad, touch controls, sound, and the Open, Open folder and Save pickers. All have Node tests; no sound has been heard.
- The minimum Node version (24) is the documented floor, tested only on Node 26.

## Waiting on a decision

Only D-01, the licence, which is the owner's.

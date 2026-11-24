# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number.

## Do next

Nothing blocks any of these. The first group turns the pieces into a game you can play through.

1. **C-03** The battle screen, then **C-05** capture. Encounters already fire in the grass and the resolver is done; nothing yet starts a battle from one.
2. **C-07** People who battle and **C-08** growth and items, both on the resolver.
3. **S-06** Dialogue and events, **S-07** encounters and **S-03** regions and reveal: the three workshops still planned. Their data and rules exist.
4. **Q-06** Make it fast. First person sits close to its frame budget.
5. **W-06** Warps and interiors, then **W-09** heights.

## Also ready

W-05, R-03, R-04, R-05, R-08, R-09, R-10, X-06, T-02, T-03, P-05, P-07, P-08, Q-04, Q-05.

Check each issue's "Shares files with" line before running two together, and expect more overlap than it shows: issues that each need a few lines in a shared file (the Playtest workshop, the game state, the project schema, the registry of workshops) still merge by hand. Integrate one branch at a time and run the gate after each. A test that loads the starter and then swaps part of it (its world, its species) can break when another issue gives the starter something that refers to the swapped part; `generatedStarter()` and stripping `tasks`, `events`, `encounters` and `start` are the usual fixes.

## Known gaps

- Saving art from the studio is not wired: the art workshop knows which image and provenance files changed (`artFilesToSave`), and folder Save writes `project.json` and map files, but nothing writes the PNGs or `art/PROVENANCE.json` yet. Opening a folder does not hand its art to the art workshop either; it loads the starter's.
- An encounter only shows a line of text. A scripted `battle` step only raises an event. Both wait on C-03.
- Region `order` and `mist` are stored and validated but change nothing until R-04.
- Recordings carry interact and confirm, but not menu input or anything done with the playtest tools.
- The gamepad cannot interact or drive the pause menu; saves have no on-screen list, only console hooks and the autosave.
- Creatures have no art: the index, the party screen and the creature workshop draw a generated placeholder shape.
- Pointer lock, the gamepad, touch controls, sound, and the Open, Open folder and Save pickers have tests against fakes only. Nobody has used them in a browser or on a phone, and no sound has been heard.
- First person at its shipped size sits close to the frame budget in `docs/PERFORMANCE.md`. Q-06 is the fix.
- The minimum Node version (24) is the documented floor, tested only on Node 26.

## Waiting on a decision

Only D-01, the licence, which is the owner's.

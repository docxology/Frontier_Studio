# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number.

## Do next

Nothing blocks any of these. The first group opens the most further work.

1. **W-07** Things on the map. People, signs, items and creatures in the open all wait on it; land it on its own.
2. **T-01** Tilesets and sprites. Both views and the art workshop wait on it; land it on its own.
3. **C-01** Creatures, moves and stats, the base of the whole battle milestone.
4. **S-11** Undo and redo, which every editor needs before it is built.

## Also ready

F-06, W-02, W-05, W-06, W-08, W-09, R-03, R-05, R-09, R-10, X-02, X-03, X-04, T-03, T-06, T-07, P-04, P-05, P-07, S-09, S-10, S-12, Q-02, Q-04, Q-06, Q-07.

Check each issue's "Shares files with" line before running two together. The first wave showed that the line understates it: issues that both need a small edit to a shared file (the page entry, the game state, the project schema) still merge by hand, so integrate one branch at a time and run the gate after each.

## Known gaps left by the first wave

- Open in the studio reads a single `project.json`. An authored project also needs its map files, so opening one from disk shows it as invalid until folder opening exists (S-02 needs this).
- Pointer lock, the gamepad and the Open and Save file pickers have tests against fakes only; nobody has used them in a browser.
- The minimum Node version (24) is the documented floor, tested only on Node 26.

## Waiting on a decision

Each open decision in [docs/DECISIONS.md](docs/DECISIONS.md) has a recommended default. An agent may take the default, record that in the decision's issue, and proceed; only D-01 (the licence) is left to the owner.

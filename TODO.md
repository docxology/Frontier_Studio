# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number.

## Do next

Nothing blocks any of these. The first group opens the most further work.

1. **C-02** The battle resolver. Five battle issues wait on it.
2. **S-02** The map workshop, the first real editor. It needs folder opening (see the gaps below), and the handbook and the starter game wait on it.
3. **W-02** Regions with palettes and soft borders, which the colour-order work and the reveal workshop wait on.
4. **C-09** Flags, tasks and scripted events, and **W-04** deeds, which together make a region's task possible.
5. **W-08** Encounter zones, then **W-09** heights.

## Also ready

W-05, W-06, R-03, R-05, R-07, R-08, R-09, R-10, X-05, X-06, T-02, T-03, T-04, P-02, P-05, P-06, P-07, P-08, C-06, S-04, S-05, S-08, S-09, Q-04, Q-06.

Check each issue's "Shares files with" line before running two together, and expect more overlap than it shows: issues that each need a few lines in a shared file (the Playtest workshop, the game state, the project schema) still merge by hand. Integrate one branch at a time and run the gate after each.

## Known gaps

- Open in the studio reads a single `project.json`. An authored project also needs its map files and art, so opening one from disk shows it as invalid until folder opening exists (S-02 needs this).
- Recordings do not carry the interact input. Nothing that interaction does changes the game yet; the first thing that does (C-09) must add it to the recording format.
- The gamepad cannot interact or drive the pause menu, and there is no on-screen way to save or load; saves are console hooks only.
- The heads-up display finds what the reticle rests on with its own lookup (`targetAhead`), separate from the simulation's interaction target. P-06 should make it use the simulation's.
- Pointer lock, the gamepad, touch controls, sound, and the Open and Save file pickers have tests against fakes only; nobody has used them in a browser or on a phone, and no sound has been heard.
- First person at its shipped size sits close to the frame budget in `docs/PERFORMANCE.md`; atlas sampling made it slightly slower. Q-06 is the fix.
- The minimum Node version (24) is the documented floor, tested only on Node 26.

## Waiting on a decision

Only D-01, the licence, which is the owner's.

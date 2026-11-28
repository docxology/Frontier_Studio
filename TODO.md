# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number. Run issues one at a time, or in pairs that share no files; each entry's `owns` line says which.

## Do next

In the order that most improves a game someone forks.

1. **Q-08** Interface text in more languages. A game with a third language shows English menus and growth text today.
2. **C-11** A sprite slot for species. Creatures are drawn as generated placeholder shapes in every screen, so no game can show its own.
3. **S-15** Heights in the map workshop and `tools/bake-map.mjs`. A creator can use wall heights and ground levels only by editing the map file.
4. **S-14** A map field for tasks, deed steps and beacon conditions in the Story workshop.
5. **Q-12** Balance the starter's first hours: it begins at level 3 and its recorded playthrough loses many battles.
6. **P-10** Let the player step up one ground level, so stairs and ledges need no warp.
7. **P-09** Boards behind a low fence are drawn over it in the ground views.
8. **P-03** Looking up and down in first person, and doors that open.
9. **Q-10** Music for a region in the project format.
10. **S-13** The Playtest pause menu's Settings opens a placeholder; the exported player has a real screen.
11. **R-11** and **R-12** Sprites and figures blend between levels of detail and take a region's colour order and tinted mist, as tiles do.
12. **Q-09** The oe and ae ligatures in the built-in font.
13. **C-10** The battle menu and the staged first-person battle at the smallest frame.
14. **F-10** Recordings that carry menu input.
15. **Q-11** A written look at the player and the studio in real browsers.
16. **F-08**, **F-09** and **F-11** Golden frames for what none shows yet, a benchmark scene with a ragged frontier, and gate checks for the Node floor and the test index.
17. **R-08** A WebGL2 renderer that matches the reference. It needs a real browser to verify.

A test that loads the starter and then swaps part of it (its world, its species) can break when the starter gains something that refers to the swapped part; `coreStarter()` and `generatedStarter()` in `tests/support/project.ts` are the usual fixes. Changes to the picture need the golden frames re-recorded on main (`node tools/golden.mjs --record`) and looked at.

## Known gaps

- Interface strings exist only in English and Spanish ([Q-08](docs/BACKLOG.md)), and the font lacks the oe and ae ligatures ([Q-09](docs/BACKLOG.md)).
- Region music is not in the project format ([Q-10](docs/BACKLOG.md)).
- Species have no art ([C-11](docs/BACKLOG.md)).
- The map workshop and `tools/bake-map.mjs` do not know heights, and a step up a ground level is refused ([S-15](docs/BACKLOG.md), [P-10](docs/BACKLOG.md)).
- The Story workshop has no map field for a task ([S-14](docs/BACKLOG.md)).
- The Playtest's pause-menu Settings is a placeholder ([S-13](docs/BACKLOG.md)).
- Boards behind a low fence are not hidden by it in the ground views ([P-09](docs/BACKLOG.md)).
- Sprites and figures change detail in steps, and colour order and tinted mist apply to tiles only ([R-11](docs/BACKLOG.md), [R-12](docs/BACKLOG.md)).
- The battle menu shows four rows, so Bag is reached by scrolling, and the staged first-person battle has not been looked at by eye ([C-10](docs/BACKLOG.md)).
- Recordings carry movement, interaction, confirmation, view switches and battle choices, but not menu input or anything done with the playtest tools ([F-10](docs/BACKLOG.md)).
- No golden frame shows a smoothed edge, a region with an `order` or `mist`, a map with heights, or the stage marks; the bench draws only a fully explored scene ([F-08](docs/BACKLOG.md), [F-09](docs/BACKLOG.md)).
- The starter's recorded playthrough loses many battles ([Q-12](docs/BACKLOG.md)).
- Sound has never been heard, and the gamepad, pointer lock, touch on a phone and the file pickers have not been tried in a real browser ([Q-11](docs/BACKLOG.md)).
- The minimum Node version is tested only on a newer one, and nothing checks that `tests/README.md` lists every test file ([F-11](docs/BACKLOG.md)).

## Waiting on a decision

Nothing blocks work. [C-11](docs/BACKLOG.md), [P-10](docs/BACKLOG.md) and [Q-10](docs/BACKLOG.md) each carry a design choice to record in [docs/DECISIONS.md](docs/DECISIONS.md) when it is made.

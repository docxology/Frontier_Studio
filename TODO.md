# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number.

## Do next

Three issues are open, and Q-01 waits to be reviewed. Run them one at a time or in pairs that share no files.

1. **Q-01** A complete starter game is built ([the starter game](docs/handbook/starter-game.md)): six maps, twelve creatures, six people to battle, eight tasks, an ending, and two recordings of a whole game, one from above and one on the ground. It needs a look in a browser in both views, and the problems found making it filed as issues.
2. **P-03** Looking up and down, doors and tall walls. Heights (W-09) are in: walls draw at their height and low fences are seen over; the floor is still flat in first person and the camera cannot pitch.
3. **R-08** A WebGL2 renderer that matches the reference. The reference picture has stopped moving (detail blending, colour order, metallic, stage marks and field smoothing are all in), so this can start. It needs a real browser to verify.
4. **D-01** The licence, which is the owner's decision.

A test that loads the starter and then swaps part of it (its world, its species) can break when the starter gains something that refers to the swapped part; `coreStarter()` (the hut and the meadow, five creatures, one task) and `generatedStarter()` (its story cut to what one generated map holds) in `tests/support/project.ts` are the usual fixes. Changes to the picture need the golden frames re-recorded on main (`node tools/golden.mjs --record`) and looked at.

## Known gaps

- Field smoothing and detail blending cost more at a frontier of half-explored tiles than the bench shows: `node tools/bench.mjs` draws a fully explored scene, where every view is within budget. A bench scene with a ragged field, and a look at the worst case, are owed.
- No golden frame shows a smoothed edge, a region with an `order` or `mist`, a map with heights, or the stage marks; the 30 scenes use a uniform field on the starter. Tests cover each, but nothing pins their look.
- Heights: the map workshop, `tools/bake-map.mjs` and the playtest overlays do not know about them and challenger sight ignores them. The starter's new maps use wall heights (the hedge maze, Lamp Row, low walls) and ground levels (the Cinderstair's cliffs), and walking up a ledge is refused, so a climb can only be made with a warp.
- Colour order and tinted mist apply to tiles only; sprites, figures and the studio previews still use the plain window.
- Sprites and figures still change detail in steps; only tiles blend.
- The pause menu's Settings screen is a placeholder, and an exported game has no settings at all, so comfort settings and stage marks are reachable only from the studio's Settings.
- The staged first-person battle has not been looked at by eye; at the smallest frame the player's creature stands partly under the message box.
- The battle menu shows four rows, so Bag is reached by scrolling.
- Recordings carry movement, interact, confirm and battle choices, but not menu input or anything done with the playtest tools. A recording made with a turn-speed setting other than 1 stores the scaled turns.
- Creatures have no art: the index, the party screen, the battle screen and the creature workshop draw a generated placeholder shape.
- Not yet exercised in a browser: the starter's four new maps in either view (the hedge maze, Lamp Row's three pillars, the cliffs and sky of the Cinderstair, the sky and mist of the new regions) and its two recordings played on screen; the fifth wave's work (staged battles, items in battle, rest and recovery, gamepad and touch in menus, the camera at map edges, comfort settings, stage marks, metallic glint, the Story and Battle playtest tools, the desktop folder and its launchers), and from before it pointer lock, sound, and the Open, Open folder and Save pickers. All have Node tests; no sound has been heard.
- The minimum Node version (24) is the documented floor, tested only on Node 26.

## Waiting on a decision

Only D-01, the licence, which is the owner's.

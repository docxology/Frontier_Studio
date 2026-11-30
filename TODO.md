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
16. **F-08** Golden frames for what none shows yet.
17. **R-08** A WebGL2 renderer that matches the reference. It needs a real browser to verify.

A test that loads the starter and then swaps part of it (its world, its species) can break when the starter gains something that refers to the swapped part; `coreStarter()` and `generatedStarter()` in `tests/support/project.ts` are the usual fixes. Changes to the picture need the golden frames re-recorded on main (`node tools/golden.mjs --record`) and looked at.

## Scoped next: milestone M9

Thirty-four entries toward the most modular, playable, configurable, creative and clear studio. Within each aim they are in the order to do them; an entry in italics waits on the one named.

**More playable: a whole game from a link**

- **X-11** Saved games in a game played from a link. A game played from a link forgets everything when the page closes, so the long game cannot be finished in more than one sitting.
- **T-08** The heads-up display, prompt and screens in the exported player. A game played from a link shows no interact prompt, no region name, no compass, and its pause menu has no party, bag or index, so a player cannot see their creatures or use an item outside a battle.
- **C-12** Choosing a move to forget and fetching from storage. When a creature could learn a move and already knows the limit, it keeps what it had with no choice, and no screen brings a stored creature back to the party. *Waits on F-10.*
- **C-13** A journal of tasks. No screen lists the tasks a player has taken up or finished, so a player who returns after a day does not know what to do next.
- **Q-14** Choosing a view directly on a pad and on touch. A gamepad and a touch screen can only step through the views; the keys that choose one belong to the keyboard.
- **Q-15** A first minute that teaches itself. A first-time player from a link is told nothing after the start card: not how to walk, how to switch view, or that standing still wakes the ground.
- **Q-16** The site installs and plays offline. The public site needs a connection for every visit, and a phone cannot keep a game on its home screen.
- **Q-17** A player's page a screen reader can follow. Everything the game says is drawn as pixels, so a screen reader hears nothing, and the exported player has no high-contrast choice or key rebinding.

**More modular: seams a stranger can build on**

- **F-13** The layer gate reads imports that span lines. The gate and the export walk match an import only when its `from` clause is on the line of the keyword.
- **F-14** Hold the single-writer rule with a frozen state. Only the simulation may write the game state, but nothing enforces it: a view could assign a field and no test would notice unless a digest happened to move.
- **F-15** A digest that covers the whole state. The state digest leaves out the party, storage, knowledge and the rest point, so two games that differ only there replay to the same digest and a regression in battles or growth can pass.
- **F-16** The same game on every JavaScript engine. The step uses `Math.sin`, `Math.cos` and `Math.hypot`, which the language does not fix to the last bit, so determinism is established for one engine only and a recording may not replay in another browser.
- **X-07** A registry for views. Adding a fourth view means editing the view list in the simulation, the player, the playtest, the recorder and the figures.
- **X-08** The engine as one file other programs import. The engine can be used without the studio only from inside this repository.

**More configurable: rules and look as data**

- **X-09** Rules a game can tune without code. Sight radius, beacon radius, capture weights, the level cap, party size and the experience curve are constants in source.
- **X-10** Frame sizes and interface look from the project. The frame sizes of the three views and the colours of menus and dialogue are fixed in the player and the interface layer, so every game looks the same around its world. *Waits on X-07.*
- **S-16** A Rules and Look workshop. The tunable rules and the look of a game are editable only as JSON once they exist. *Waits on X-09, X-10.*
- **Q-13** Difficulty a player can choose. A player who finds the battles too hard or too easy has no recourse. *Waits on X-09.*

**More creative: more ways to make**

- **S-17** The Export workshop. Export is a placeholder in the studio, so a creator must leave it for the command line to ship a game.
- **S-18** A new-game wizard. A new game starts on the command line; the studio can only open what exists.
- **S-19** A creature art workshop. Once a species can carry a sprite, drawing one should not need another program. *Waits on C-11.*
- **S-20** A sound workshop. When a region can carry music, a creator needs to hear and shape it in the studio. *Waits on Q-10.*
- **W-11** More kinds of generated world. One generator exists.
- **X-12** Staged moments in a script. A script can speak, give and warp, but cannot stage a moment: turn a person, walk them, hold a beat, fade, or point the camera.
- **F-17** Prove a game can be finished. A creator learns that a task is unreachable or a door needs a key nobody gives only by playing.
- **S-21** See the story as a graph. Flags, tasks and events refer to each other by name in lists, so the shape of a story is invisible. *Waits on F-17.*
- **Q-18** A game with no battles. All three games are creature-collecting adventures, so nothing shows that the reveal and the three views carry a different kind of game.
- **P-11** Film a recording. A recording replays only in the engine.

**Clearer: a way in for people**

- **F-18** A generated reference for the engine. What the engine exports is described by hand in one table; signatures and stability live nowhere a reader can find them. *Waits on X-08.*
- **Q-19** Every problem says how to fix it. The validator reports what is wrong and where, but not what to do, and the studio's panel does not lead to the place to fix it.
- **Q-20** A guided first game inside the studio. The tutorial is a page to read beside the studio. *Waits on S-18.*
- **F-19** A faster gate. The gate takes several minutes, much of it drawing the manuscripts' figures more than once and replaying whole games one at a time.
- **Q-21** Polish the handbook's pictures. The three-ways plate is the plainest opening page, several chapter vignettes are lightly detailed, and the cast's faces read only as silhouettes.
- **Q-22** A contributor's way in. The rules for working here are written for an agent that already knows the repository.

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
- No golden frame shows a smoothed edge, a region with an `order` or `mist`, a map with heights, or the stage marks ([F-08](docs/BACKLOG.md)).
- The ragged benchmark can exceed its frame budget. Profile the exploration sampling and reveal work at the boundary ([F-12](docs/BACKLOG.md)).
- The starter's recorded playthrough loses many battles ([Q-12](docs/BACKLOG.md)).
- Sound has never been heard, and the gamepad, pointer lock, touch on a phone and the file pickers have not been tried in a real browser ([Q-11](docs/BACKLOG.md)).

## Waiting on a decision

Nothing blocks work. [C-11](docs/BACKLOG.md), [P-10](docs/BACKLOG.md) and [Q-10](docs/BACKLOG.md) each carry a design choice to record in [docs/DECISIONS.md](docs/DECISIONS.md) when it is made.

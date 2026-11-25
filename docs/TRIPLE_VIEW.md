# Triple View

The game is drawn three ways from one simulation: **top-down**, **chase** and **first person**. This page is the complete account of the third view and of how the three fit together. It is written so that the other documents (the architecture, the decisions, the reveal contract, the performance page, the handbook and the README) can be brought up to date from it; it says at the end which sentences of those documents it changes.

| | Top-down | Chase | First person |
|---|---|---|---|
| Name in code | `topdown` | `chase` | `firstperson` |
| Picture | the world from above, 16 pixels to a tile | the world from a camera behind and above the player, looking the way they face; the player is in the picture | the world from the player's own eyes |
| Drawn by | `drawTopDown` (`src/render/topdown.ts`) | `drawChase` (`src/render/chase.ts`) | `drawFirstPerson` (`src/render/firstperson.ts`) |
| Frame size as shipped | 240 x 160 | 320 x 200 | 320 x 200 |
| Steered by | tile steps (D-03) | turn and walk forward, strafe | turn and walk forward, strafe |
| Heads-up display | the prompt only | compass, corner map, region and attunement, prompt; no tool, no reticle | the whole display (`drawHud`) |
| Staged battle | the flat screen | the staging seen from the chase camera | the staging seen from the player's eyes |
| Comfort settings | none | field of view, turn speed, fixed horizon (no head bob) | field of view, turn speed, head bob, fixed horizon |
| Playtest overlays | drawn | not drawn | not drawn |

`ViewMode` in `src/sim/state.ts` is `'topdown' | 'chase' | 'firstperson'`. `VIEW_ORDER` lists them from far to near. Nothing in the simulation depends on which is showing except how the player is steered: `walksOnGround(view)` is true for chase and first person.

## Switching

**One step along the order, then round.** The switch moves one step closer in, and from first person goes back out to the start: top-down, chase, first person, top-down. `nextView(view)` is the rule; `switchView` in `src/sim/view.ts` applies it, and both the step and the battle step call that one function, so the switch means the same during a battle.

| Device | One step along the order | Direct choice |
|---|---|---|
| Keyboard | `V` | `1` top-down, `2` chase, `3` first person (the number row and the keypad) |
| Gamepad | the toggle button (button 3, `PAD.toggle`) | none |
| Touch | the on-screen "Switch view" button | none |
| Console in the playtest | `__frontier.toggle()` | `__frontier.setView('chase')` (also `'topdown'`, `'firstperson'`; throws a sentence for any other name) |
| Exported player | `V` and the pad's toggle button (the player has no touch controls, as before) | the number keys; `?view=chase` in the address starts there |

`1`, `2`, `3` (and the keypad digits) and `V` are reserved: they cannot be bound to an action in the settings. Saved key bindings that used a digit were valid before and are not now: `parseBindings` replaces such an action's keys with its default and says so in a note (none of the default bindings uses a digit).

**Intent.** `Intent.toggleView` is the cycle. `Intent.setView?: ViewMode` is the direct choice, an optional field: it is absent unless a key was pressed, so nothing about an ordinary intent changed. Both set, `setView` wins. Choosing the view already showing does nothing and raises no event. `mergeIntents` and the battle session carry `setView` through.

**Event.** `view-changed` now carries `from` (the view it was) beside `view`. `from` is optional on the type so events made before there were three views still mean something; the transition falls back to the old pair for those.

## The chase camera

`chaseCamera(state, options, frameHeight)` in `src/render/chase.ts` is the whole camera. It is a pure function of the player's position and facing (and of two presentation preferences): there is no camera state anywhere, so a live game and a replay draw the same picture for the same state, and drawing never writes to the game.

**Constants** (`CHASE` in `src/render/chase.ts`; a test pins their relations):

| Constant | Value | What it is and why |
|---|---|---|
| `back` | 2.2 tiles | how far behind the player the camera sits at full boom, along their facing. The player's board is one tile tall, so at this distance it fills about 45 percent of the frame's height |
| `height` | 0.9 tiles | the camera's height above the ground at full boom. Above the player's own eye (0.5, `HEIGHTS.eye`), so the view is over their shoulder; below the top of a one-tile wall (1), so a wall still hides what is behind it, which is what lets the column raycaster occlude correctly |
| `pitch` | 0.08 of the frame height | how far the horizon is raised at full boom (8 rows of 100, 16 of 200). The view tips down, and the player, who stands on the ground ahead of the camera, ends in the lower middle |
| `margin` | 0.3 tiles | the gap the boom keeps from the first tile that stops it |
| `hideFigure` | 1 tile | at this distance and closer the player's figure is not drawn: the camera is in their shoulders |
| `showFigure` | 1.6 tiles | from this distance out the figure is drawn whole. Between `hideFigure` and here it is thinned (see The player). At 1.6 and beyond its feet are inside the frame at every height and tilt the camera takes, fixed ones included (the lowest row is 0.95 of the frame's height with the tilt fading, 0.98 with it held) |
| `fadeNear` | 1.6 tiles | a board nearer the camera than this is thinned (see Entities and the camera) |
| `sightDepth` | 24 tiles | the reach of the sight set that decides which entities the view shows |
| field of view | the first-person plane, 0.66 (about 66.8 degrees), or the comfort setting | `PLANE` |

At full boom and a 320 x 200 frame: horizon at row 84 (100 for first person), the player's feet at row 166 and the top of their head at row 75. At 160 x 100: horizon 42, feet 83, head 37. The sky takes the top 42 percent of the frame.

**The boom.** From the player, a line runs straight behind them. It stops at the first tile that the camera may not be on: outside the map, `solid` (the collision layer first, then the kind), a wall kind, any cell with a wall height above 0 (a low fence stops it too, though the player can see over one), ground at another level than the player's, or a tile that an entity which blocks stands on and that is in the player's sight set (a sign, a person: so the camera never flies through one; an entity that does not block is no obstacle, and one outside the sight set is not looked at, so it cannot give itself away by holding the camera in). The straight line and the fan both stop there. `boomClearance` is the exact walk over the grid, so the clearance changes continuously as the player moves along the line and jumps only where the line crosses a tile corner. The camera sits `back` tiles along the line, where `back = min(2.2, max(0, eased - 0.3))` and `eased` is the clearance of the straight line, never more than it, brought in a little by the lines around it (see Easing). It can come all the way in to the player (`back` 0, the player's own place), never past the margin of a tile on the straight line, never off the map, never in a wall. A property test checks this over thousands of random states on the starter, generated worlds and random worlds with heights and levels.

**Easing.** The state holds no history, so a camera that lags behind a turn cannot exist. What this camera has is a smoothness that is a function of the position and the facing alone. `eased` measures the boom along 33 lines around the straight one (0.05 radian apart, out to 0.8) and holds the camera to the least of "that line's clearance plus 3 tiles for each radian it lies from the straight line" (`FAN`, `EASE_GAIN`). The straight line has no allowance, so the camera still stops short of the first tile on it. A wall beside the boom holds the camera in only a little, and a wall that swings across it as the player turns is met over the width of the fan, not all at once: on the starter, turning through a full circle in 0.0016 radian steps beside walls, the largest change of the boom between neighbouring facings is about 0.13 tiles; the straight line alone jumps by up to 1.8. There is no walk sway and no head bob in the chase view; the camera does not move with the walk cycle.

**Coming in.** As the boom shortens, the eye's height and the tilt fade smoothly to first person's: height = 0.5 + 0.4 x smoothstep(back / 2.2), tilt = full pitch x the same. At `back` 0 the camera is at the player's eye with a level horizon and no figure, and the frame is first person's, byte for byte when no entity lies outside the player's sight set (a test draws both and compares; the entity cut is the one difference the two views can have). So a player backed against a wall is in the first-person view, and moving off it the camera rises and the view tips as it goes out.

**Reduced motion and fixed horizon.** With reduced motion (the system preference) or the "fixed horizon" comfort setting, the height and the tilt are held at their full-boom values while the boom itself still has to stop short of walls. Nothing about the picture then moves except by the player's own movement. (The setting arrives in the options as `fixedHorizon`; `reducedMotion` is the existing option.)

## What it draws

The chase view is not a copy of the first-person renderer; it is the same code with a different eye. `drawFromEye(state, frame, options, eye, figures?)` in `src/render/firstperson.ts` is the column raycaster; `drawFirstPerson` is it with `eyeAt(player)`; `drawChase` is it with the chase eye and the player's figure. An `Eye` (`src/render/eye.ts`) is a position, a facing and a height above the ground of its tile. At the player's own eye height every operand is the one first person always used, so first person is byte for byte the picture it was: the 30 golden frames recorded before this change, the render-fast reference comparisons, the parity tests and the replay all pass unchanged.

What takes the eye and not the player: the wall search, the floor and ceiling casting, the heights spans and the low-wall strips, the haze and the mist distances, the sheen on metal ground, the entity boards, the sprite facing a board shows (`shownFacing(state, entity, from)`), and the stage pulse. What stays the player's because it is a fact about where the player stands: the sky (the colour of their region's sky, revealed by the exploration of their tile) and everything about exploration and sight.

**Walls, ground, sky.** A one-tile wall is drawn from the ground to one tile, as the eye at 0.9 sees it; the ground beyond the horizon is cast with the eye's height; a roof is drawn as a ceiling 0.1 tile above the eye. On maps with wall heights and ground levels the spans are taken relative to the camera's eye, and a wall the camera sees over (below 0.9) is drawn as a strip, as in first person.

**The reveal.** Every colour goes through `reveal()` and `applyReveal()` with the exploration of the tile it shows, as in first person. The camera can look at ground the player has not seen: such ground draws as its exploration value says, so unexplored ground is coarse, misty and gray from this camera too, and ground the player has not seen but knows from elsewhere is as known as it is. The whole picture, including the player's figure, has no coloured pixel in an unexplored world (a test checks it).

**Entities.** Boards stood on the ground, one tile wide and tall, far to near, clipped against the camera's per-column wall depth, with the same picture function as first person (`boardTexel`), seen from the camera. An entity is drawn only if its tile is in the player's sight set: `eyeVisibleTiles` of the player's tile out to `sightDepth`, memoised on the render side (`chaseSight`, a `WeakMap` per map and tile, never written into the exploration field). So the chase view never shows something the player's tile could not see, however the camera is placed; and past 24 tiles nothing is drawn (the mist has long taken it). The entity the player faces has the paper outline, as in the other views.

**Entities and the camera.** Two things keep a board from filling the frame as the camera passes it. An entity that blocks (and is in the sight set) holds the boom short like a solid tile (see The boom), so the camera stops in front of a sign or a person standing behind the player and never reaches it. One that does not block (an item, a walk-through person) the camera can pass, and the board is thinned as it nears: a board nearer than `fadeNear` (1.6 tiles of depth) draws only a share of its pixels, the square of how far its depth is along from the nearest a board is drawn (0.1) to `fadeNear`, by the same ordered pattern as the figure (`BoardOptions.fadeNear`; first person sets none, so it is untouched). The square keeps the share of the frame the board covers small while it grows. Walking straight away from a signpost with the camera running through it, the old camera had the board cover 51 percent of the frame at depth 0.6 and 32 percent one step before the board was culled at depth 0.1; now it covers at most about 15 percent of it (the starter's signpost art, or the marker a person gets) at any distance, and from depth 0.3 in it is all but gone, so there is nothing left to vanish at the cull. A hundredth of a tile of walking changes at most 6 percent of the frame, which is a texel of the art moving across a magnified board, not a cut. The same fade is on every entity in chase, the player's figure excepted (it has its own, above).

**The player.** One more board, at the player's position, facing the way they face, in order of depth with the entities (an entity between the camera and the player covers part of them; the player covers one behind), and drawn sharp: full detail and no mist, though its colour still follows the reveal, as the top-down view draws the player. With art bound (`spritesFor(map).player`) it is the art's figure for the facing the camera sees (`shownFacing`, which is the back) in its walk frame (`walkFrame(player.walk, ...)`, the same cycle as the top-down figure). With no art bound it is `playerMarker`: an original hooded figure from behind on a 16 x 16 grid, a pale head over a teal cloak that widens to the hem, with a white chevron on its back pointing the way they face, outlined in ink; see-through elsewhere. **The figure coming in.** The figure is not a switch. At `hideFigure` (1 tile) and closer it is not drawn; from `showFigure` (1.6 tiles) out it is whole; between, only a share of its pixels is drawn, `(back - 1) / 0.6`, chosen by a fixed 4 x 4 ordered pattern that fills in as the share grows (`thinned` in `src/render/billboard.ts`; no randomness, the same frame every time). `ChaseCamera.figureShare` is that share and `figure` is true when it is above 0. Why: with the camera between 1 and about 1.5 tiles behind, the figure's feet land below the bottom of the frame (at 1 tile they are 0.14 of the frame's height below it, and with the tilt held, as reduced motion and the fixed horizon do, until 1.55 tiles), so the figure filled the whole height and about three quarters of the width. A hard threshold made that appear in one step (a 0.02 tile move changed 44 percent of the pixels). Now a 0.02 tile move changes under 3 percent of them anywhere in the range, and past 1.6 tiles the whole figure, feet included, is in the frame. A test measures both.

## Sight and parity

Sight is taken from the player's tile and never from the camera: exploration is observed there (`observeSight`), the sight set is that tile's, and `target(state)` (what the player points at, the prompt, interaction) is the simulation's and the same in all three views.

`tests/parity.test.ts` holds, over a thousand random states in the starter and six generated worlds:

1. what first person shows is in the sight set of the player's tile (unchanged);
2. **new, chase:** every entity the chase view lists is in the same sight set; the walls and floors it lists may lie outside it (the camera looks at ground the player cannot see: hundreds of such tiles over the run, so the check is not empty), and are judged by their exploration;
3. what the views list has one reveal stage: a tile in the chase list and in the top-down or first-person list has the same stage and exploration, and the real pixels of the chase frame agree with it (gray where the tile and its neighbours are barely seen, coloured where they are known) over tens of thousands of tiles;
4. every entity chase shows is in a top-down frame large enough to hold it;
5. an entity changes the chase frame exactly when it is on the list (a board hidden entirely behind the player's own figure excepted), and one outside the sight set that the chase eye could otherwise see never changes it;
6. movement, targeting and the digest do not depend on the view; three presses of the switch go all the way round and leave the digest as it was.

`src/render/visible.ts` describes what each view should show without drawing: `visibleFirstPerson` now takes an optional camera, and `visibleChase` is it from the chase eye with the entities cut to the sight set and the player's figure box.

## Steering and comfort

Chase uses the first-person control scheme: forward and back, strafe, turn (keys, pad right stick, touch right half, mouse look with the pointer locked by a click on the canvas). `ControlScheme` (`'topdown' | 'firstperson'`) is what the bindings are keyed by; `schemeOf(view)` maps a view to it, so one table of keys serves both ground views, the settings panel lists "Chase and first person keys", and settings saved before this change need no migration. `axesFor`, the gamepad's turn, the touch stick's sprint and look all use `walksOnGround`.

Comfort (`src/render/comfort.ts`, `comfortViewOptions`): the field of view applies to both ground views; turn speed scales every view's intent (`scaleTurn`); head bob is first person only and never reaches the chase view; the fixed-horizon setting reaches the chase view as `fixedHorizon` (see Reduced motion above).

## Over and between the pictures

**Heads-up display.** `drawChaseHud` (`src/render/hud.ts`): the corner map, the compass strip, the region's name and attunement, and the interaction prompt at the bottom centre. No held tool and no reticle (the player is in the picture; the thing they face is outlined on its board). The colours go through the reveal like the first-person display's, so in unknown ground the display is exactly gray. `drawHud` is as it was. From above only the prompt is drawn.

**Stage pulse** (`src/render/moments.ts`). From above, the ring; from the ground views, the band on the ground, which in the chase view is projected from the chase camera (and drawn only for an origin in front of it). White and neutral, so gray stays gray.

**Access marks.** The stage cues and thinner mist ride the view options and reach the chase view through the shared raycaster: wall faces and ground carry the same marks as in first person, with the marks off the picture is byte for byte the plain one (a test). The player's figure is not marked, as boards are not marked in first person.

**Staged battles** (`src/render/battle3d.ts`). `drawStagedBattle` stages the battle in the world where the player stands. From first person the camera is the player's eyes (as before); from the chase view it is the chase camera: the creatures stand where `stageOf` puts them: with the camera given, their feet clear the message box from the higher eye and the boom's distance, and they stand as near the player as the staging allows (first person's 2.2 tiles from the eye, so about 1.2 tiles from the player when the camera is 2.2 tiles behind them), which is what makes them as large in the picture as in first person's staging, the player's own figure is left out so the two creatures are the cast, and the plates, message and menu are drawn over it. The battle state and its event list are the same in all three presentations, and switching views during a battle changes nothing but the staging (tests: the same events and end state from above, in chase and in first person, with the views switched through all three mid-battle). The battle session draws the staging for any view but top-down, and is given the motion preferences (`reducedMotion`, `fixedHorizon`) so the staged camera holds the same height and tilt as the view it replaces.

**Transitions** (`src/render/transition.ts`). Every pair, in either direction, has a move:

- top-down to chase, and top-down to first person: the overhead picture turns until the facing points up, tilts toward the horizon, and cross-fades into the ground view's frame (the tilt ends at the chase picture's own horizon, row 42 of 100 rather than 50);
- chase to first person (and back): the chase picture zooms in about its horizon, by 1.6 times at the end, while the first-person frame fades in over it;
- with reduced motion every pair is a cross-fade.

The blend runs from the farther view (0) to the nearer (1); `retarget` reverses a move that heads back to where it started from where it stands, so there is no jump. A move toward a third view starts a new move from the view the old one was heading for, so the picture jumps to that view first (a rapid second press). Times are as before: 0.6 seconds, 0.2 reduced. The presentation hands the comfort setting `fixedHorizon` to the move as well, so the chase picture inside it keeps the height and tilt the view has. Every pixel is taken from a frame a view drew, so the reveal's guarantees hold at every instant (a test: no colour at any step of any move in an unexplored world).

## Saves, recordings, digests

**Saves.** The format is unchanged (`view` is one of the three names). A save made before the chase view holds `topdown` or `firstperson` and loads; any other name is refused with a sentence.

**Digest.** The view's number in the digest is top-down 0 and first person 1, as they always were, and chase 2, a new value, so no existing digest moved because of it (`viewBit`).

**Recordings.** The format number is now 2 (`RECORDING_FORMAT`); 1 still replays (`OLDEST_FORMAT`). Why: `toggleView` changed meaning. In format 1 it flipped between top-down and first person; in format 2 it cycles top-down, chase, first person. A recording that toggles, replayed with the new meaning, goes to a different game (a second toggle ends in first person instead of top-down, and from the first toggle on the walk switches between tile steps and free movement differently), and an unchanged format number gave no way to tell. So `replay` reads a format-1 recording's toggle as the old flip, whatever view is showing, and never reaches chase; its stored digest still holds. A recording made now is format 2. In both formats runs of five, seven, nine and ten entries are read as before, and a run that chooses a view directly carries an eleventh entry, `view`: 1 top-down, 2 chase, 3 first person (the tenth is then the battle choice, 0 when there is none); a run that does not stays as short as it was.

**What this does to a stored recording.** Nothing: the committed `projects/starter/recordings/walk.json` is format 1 and is unchanged, byte for byte, with its stored digest `b8de562e12414ea4`; it toggles into first person and back to top-down as it always did, and a test replays it to that digest and checks that format 2 would read the same inputs as a different game. No file under `projects/starter/` is touched by this change, and `node tools/rerecord.mjs` leaves every committed recording as it was (it writes the digest back without changing the format number). Anyone recording in the studio from now on gets format 2.

**Replay in the three views.** A recorded walk replays to the same simulation digest in chase and first person apart from the view bits (a test replays the same walk in each, with the view chosen by a direct choice in the first step). Top-down is steered by tile steps (D-03), so a walk is not the same walk from above; a recording that only waits replays to the same digest in all three views apart from the view bits (a test), and three presses of the switch from any state go all the way round and leave the digest as it was (the parity test).

## Settings, the player, words

**Default view.** `Settings.defaultView` (any of the three, default `topdown`, kept with the other settings under `frontier-studio.settings.v1`) is the view a new game starts in. The playtest applies it to a game that has not begun (time 0); a resumed or carried game keeps its own view. The exported player starts in `?view=` if the address names one, else the stored `defaultView` if the studio's settings share its origin, else from above (`viewFromSettings`). The settings panel has a "Starting view" menu, labelled in the game's language.

**Words.** `src/ui/strings.ts` has `view.topdown`, `view.chase`, `view.firstperson` and `view.switchTo` in English and Spanish ("Top-down", "Chase", "First person", "Switch to {view}"; "Desde arriba", "Cámara trasera", "Primera persona", "Cambiar a {view}"), with `viewLabel(view)` and `switchViewLabel(view)`. The studio's own buttons (the playtest's switch button, the tools panel) stay in English as before.

## The studio

- **Playtest.** The button reads "Switch to <next view> (V)". The caption names the view and its keys and says that V steps through and 1, 2, 3 choose. The display, the prompt and the click-to-lock rule follow the table at the top. Overlays (exploration, regions and the rest) are top-down only and stay so.
- **Two views side by side.** The tools panel's "Two views side by side" has a "Second view" menu: next in the cycle (the default; from first person that is top-down, from top-down it is chase), or any of the three (a choice equal to the main view shows the next instead). The second view gets its own display (the chase display for chase, the first-person one for first person, the overlays for top-down).
- **Reveal workshop.** The scrubber draws the three views (`drawBoth` in `src/studio/reveal/model.ts` returns `topdown`, `chase`, `firstperson`; the chase canvas is 320 x 200, the first-person size), every tile explored to the scrubber's value, so the workshop that checks that every view obeys the reveal checks chase too. At 0 all three are exactly gray.
- **Console.** `__frontier.setView(name)`, `__frontier.toggle()` (the cycle), `__frontier.info()` (the view among the rest), and `__frontier.sideBySide(on, view)`; while recording, a view choice or a toggle is one recorded step.
- **CLI.** `node tools/frontier.mjs render <project> --view chase` renders the chase view (default 160 x 100).

## Performance

`node tools/bench.mjs` times the three views over the fixed scene (the starter at its spawn, everything explored). The chase view draws at the first-person size and has the first-person budget: 8 ms a frame at 320 x 200 (4x at double size), failing above 1.5x. Apple M4 Pro, macOS, Node v26.13.1; the median of 100 frames after 20, taken alternately from an untouched export of the code before the chase view (before) and this change (after), three runs each.

| View | Frame | Before ms | After ms | Budget ms |
|---|---|---|---|---|
| top-down | 240x160 | 3.37 to 3.54 | 3.39 to 3.58 | 8 |
| top-down | 480x320 | 17.61 to 18.43 | 17.98 to 18.32 | 32 |
| first person | 320x200 | 4.95 to 5.19 | 5.00 to 5.15 | 8 |
| first person | 640x400 | 18.77 to 19.61 | 19.20 to 19.43 | 32 |
| chase | 320x200 | n/a | 5.18 to 5.31 | 8 |
| chase | 640x400 | n/a | 19.62 to 20.15 | 32 |

The existing views did not regress beyond noise.

**The cost the bench does not time.** The bench scene does not move, so it times the memoised sight set. Entering a new tile computes the set once (`eyeVisibleTiles` out to 24 tiles): measured on the starter and on generated worlds, 1.6 to 2.2 ms for the median tile and up to 5 ms for the worst, once per tile entered and only when some entity lies within 25 tiles of the player (otherwise the set is not computed at all, `chaseEntities`). Walking at 4.2 tiles a second that is about four frames in a second carrying up to 2 ms more, which a median chase frame (5.3 ms) absorbs inside the 8 ms budget; the worst tile costs one frame about 10 ms. Reducing `sightDepth` shortens it quadratically. The chase view costs about a quarter of a millisecond over first person at the shipped size (and under a millisecond at double size): the player's board, a 33-line boom measurement, and the entity cut to the sight set (memoised per tile).

## Golden frames

`tools/golden.mjs` and `tests/golden/scenes.ts` now hold 48 frames: every view (top-down, first person, chase) at five exploration levels from three places (45), and three chase scenes of their own (`chase-pulled-e100`: a wall behind pulls the boom in to 1.7 tiles; `chase-keeper-e070`: the keeper ahead and to the left, clear of the figure; `chase-fixed-e100`: two tiles from the west wall, the boom in to 0.7 tile, the held horizon keeping the full height and tilt). The count is derived (`sceneCount()` and a test), not typed. The 30 frames recorded before are byte for byte as they were: their digests in `tests/golden/digests.json` are unchanged and their PNGs are not rewritten; the chase frames are added after them. The chase PNGs are read back and measured by `tests/golden.test.ts` (the figure's ink outline in the lower middle, plain sky on top and lighter toward the horizon, the ground at the bottom another colour, gray from top to bottom at exploration 0).

## Tests

| Claim | Where |
|---|---|
| The switch cycles; a direct choice works from every view to every view; a choice wins; digests tell the views apart | `tests/triple-view.test.ts` |
| Chase and first person walk alike; a recorded walk replays to the same digest in both and a waiting recording in all three, apart from the view bits | `tests/triple-view.test.ts` |
| A choice is recorded only when used; old recordings (five, seven, nine, ten entries) and old saves load; bad choices are refused | `tests/triple-view.test.ts` |
| A format-1 toggle is the old two-view flip, so a stored digest holds; format 2 is the cycle; a new recording is format 2; the committed starter walk replays to its stored digest | `tests/triple-view.test.ts`, `tests/replay.test.ts` |
| An entity that blocks holds the boom short, one that does not fades without filling the frame or vanishing in a step, the figure grows into view and its feet are in the frame once it is whole | `tests/chase.test.ts` |
| An entity the chase eye could see but the player's tile cannot is never drawn, placed on every such tile from 400 random positions; the random check requires such cases | `tests/parity.test.ts` |
| The Reveal workshop's scrubber draws all three views, gray at 0, coloured at 1 | `tests/reveal-workshop.test.ts` |
| A staged battle in chase gives the same events and end state; the chase staging; the boards clear the message box | `tests/triple-view.test.ts` |
| Number keys, `setView` through merge, bindings, gamepad, touch, settings, comfort, words in Spanish, the display, the stage pulse, access marks | `tests/triple-view.test.ts` |
| Camera geometry, the camera never enters a wall or leaves the map (property test over random states, heights and levels), the easing, the picture is deterministic, where the figure, sky and ground are, unexplored stays unexplored, entities and walls, the marker | `tests/chase.test.ts` |
| Parity of the chase view with the other two over a thousand random states | `tests/parity.test.ts` |
| Every pair of views has a move, no colour in an unexplored move, retargeting | `tests/transition.test.ts` |
| The 30 old frames, the chase frames, the count, the measurements of the chase PNGs | `tests/golden.test.ts` |
| First person is byte for byte as before | `tests/golden.test.ts`, `tests/render-fast.test.ts`, `tests/views.test.ts` |
| The CLI renders chase and matches its golden frame | `tests/cli.test.ts` |

## What to change in the other documents

- **AGENTS.md** is already updated in this change (three views, the derived golden count, the intent with `setView?`, `__frontier.setView`). Nothing more for it.
- **docs/ARCHITECTURE.md.** The diagram gains the third view. The simulation section: the intent has `setView`, and the simulation reads the view only to interpret the axes (compass steps from above, forward and strafe in chase and first person). The views section: three views, one raycaster for the two on the ground (`drawFromEye`, an `Eye`), `visible.ts` has `visibleChase`. The `render` layer's description names three views; the `ui` layer's "the same in both views" is "the same in all three".
- **docs/DECISIONS.md.** "One simulation, two views" becomes three. "The CPU renderers are the reference" is "all three views". D-03 (tile steps from above, free movement on the ground) covers chase. D-04 (a battle is the same battle in both views) is "in every view", and the chase staging is the camera behind. Add a decision for this page: the chase camera is a pure function of the player's state, so a replay and a live game draw the same; the camera has no state of its own and no lag.
- **docs/REVEAL.md.** "Both views" in the Applying-it and Mist sections is "all three"; the access-marks section's "in both views" likewise; the sight sentence says the chase camera may look at ground the player has not seen, which draws as its exploration says, and that entities are drawn there only inside the player's sight set. Nothing about the curves changes.
- **docs/PERFORMANCE.md.** The table above replaces the first-person row's company with three views; the method paragraph names the three; "Frame sizes are those in `src/app/main.ts`" is the playtest and the player.
- **docs/CLI.md and the handbook.** `render --view topdown|firstperson|chase`. The playtest page: the third view, the keys (`V` steps, `1`, `2`, `3` choose), the starting view in settings, the second-view menu in the tools panel. The settings page: "Starting view", "Chase and first person keys", the comfort settings that apply to chase. A recording page, if there is one: the cycle, the eleventh entry.
- **docs/PROJECT_FORMAT.md.** The recording format's run entries (the eleventh), the format number (now 2; 1 still replays with the old two-view toggle) and the settings' `defaultView` if settings are described there.
- **docs/VISION.md.** The section "One world, two views" (and its sentences "One button switches to a first-person camera" and "The two views suit different things") becomes three views: top-down for the map and planning, chase for seeing yourself in the world while you walk it, first person for being in it; the switch steps through all three and the number keys choose.
- **docs/EXPORT.md.** The exported player's `V` steps through the three views (top-down, chase, first person); `1`, `2`, `3` choose directly, and `?view=topdown|chase|firstperson` picks the starting view (line 16 says only that `V` "switches views").
- **README.md.** Besides "Two views" becoming "three views", line 13's "in either view" becomes "in any of the three views".

## Not done, not exercised

- **Run in a browser** (the built-in browser, against `node tools/serve.mjs` and against an export of the starter): the playtest loads with no error; the real keys `1`, `2`, `3` and `V` change the view; the button label follows the cycle; `__frontier.setView` and `toggle` work and `setView('sideways')` throws its sentence; the second-view menu lists the four choices and the second canvas draws chase beside top-down; the transition hook reports top-down to chase and chase to first person; a staged battle in chase draws both creatures between the plates and the box; the settings panel has the "Starting view" menu; the exported player starts in chase with `?view=chase` and `1` takes it to top-down. All of that was with the keyboard and the console hooks.
- **Not exercised in a browser:** the gamepad, touch and pointer lock with mouse look (the pure parts under them are tested in Node), changing the starting view and the second-view menu by clicking, Spanish in the page, reduced-motion preference and high contrast on the page. The page's frame loop ran slowly in the browser pane, so keys took a moment to show.
- No direct choice of view on the pad or on touch (V's equivalent only).
- The studio's own labels are not translated, as before.
- The chase view has no heads-up held tool by design, and no reticle.
- A rapid second press mid-move starts the next move from the finished one (the picture jumps), as described under Transitions.
- The camera has no lag and no sway (above); `reducedMotion` and `fixedHorizon` therefore change only the height and tilt fade.

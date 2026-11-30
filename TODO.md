# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number, and an issue's open or closed state is on GitHub. Run issues one at a time, or in pairs that share no files; each entry's `owns` line says which.

## Do next

1. **Q-11** A written look at the player and the studio in real browsers and on real devices. Most of what the code now does has been proved in Node and never seen; the list below is what only a person with a browser, a pad, a phone, a screen reader and speakers can check.
2. **F-20**, **S-22**, **P-12**, **W-12** and **F-21**: small gaps found while finishing M9, each a few files.
3. **R-08** The WebGL2 drawing covers the top-down ground only (`src/gl/`, [docs/GL.md](docs/GL.md)). Left: compare it on a real GPU with `tools/gl-compare.html` and its checklist, draw the chase and first-person views, and give the player and the Playtest a switch that falls back to the CPU views.

## To see in a real browser (Q-11)

- **The exported player:** saved games across a page closed and reopened, and on `file://`; the pause menu's Party, Bag, Index, Journal, Storage, Save, Keys and Settings; the first minute's hints; high contrast; rebinding a key; the live text region with VoiceOver, NVDA or TalkBack; choosing a view on a pad (Y with LB, RB or RT) and on a phone (hold Switch view and slide); looking up and down; doors.
- **The site:** installing a game and playing it offline; the update path (publish a changed build, reload twice, the new worker active and the old cache gone); the moving pictures on the game cards; link previews.
- **The studio:** the Playtest's Settings beside the header's drawer; the Export workshop through the local server; the new-game wizard; heights in the map workshop; the story graph; the guide card through all fifteen steps; the Rules and Look workshop; the creature sprite editor; the Sound workshop heard through speakers; the Playtest with a game's own frame sizes, palette and difficulty.
- **Sound:** region music, the cross-fade between regions, and the reveal's filter, by ear.

## Known gaps

- The GPU drawing is top-down only and has not run on a GPU ([R-08](docs/BACKLOG.md)).
- The eye moves to a new ground level at once rather than gliding (a decision, [docs/DECISIONS.md](docs/DECISIONS.md)); the playtest overlays and challenger sight ignore heights ([W-12](docs/BACKLOG.md)).
- Whether a door on the current map is open is saved but not part of the state digest ([F-20](docs/BACKLOG.md)).
- In the Playtest, the Prompt, Ground display and Hints rows of Settings change nothing ([S-22](docs/BACKLOG.md)).
- Touch has no way to look up and down, and no key looks up and down ([P-12](docs/BACKLOG.md)).
- The gate takes two minutes or more on a busy machine, against its 60-second budget line ([F-21](docs/BACKLOG.md)).
- The frame times in the architecture paper were measured before the view registry. A run of `node tools/manuscripts/measure.mjs` on a loaded machine (load average above ten) gave times up to a fifth higher, which would break a bound the paper states, so it was not kept; measure again on a quiet machine.

## Waiting on a decision

Nothing blocks work.

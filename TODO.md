# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number, and an issue's open or closed state is on GitHub. Run issues one at a time, or in pairs that share no files; each entry's `owns` line says which.

## Do next

No backlog entry is claimed as open here. What remains is work that needs a person or hardware: the real-browser checks below, the GPU comparison and the chase/first-person ground of [R-08](docs/BACKLOG.md), and the sound checks. Add an entry to [docs/BACKLOG.md](docs/BACKLOG.md) if one of them is to be tracked on its own.

The desktop part of the real-browser checklist is done ([docs/TESTING.md](docs/TESTING.md), "In a real browser"); left are sound by ear, a gamepad, a phone, a screen reader speaking the live region, and the WebGL2 ground on a GPU. The WebGL2 drawing covers the top-down ground only (`src/gl/`, [docs/GL.md](docs/GL.md)); a Settings row turns it on in the player and the Playtest, falling back to the CPU view with a reason. Left: compare it on a real GPU with `tools/gl-compare.html` and its checklist, and draw the chase and first-person ground.

## To see in a real browser (Q-11)

- **The exported player:** saved games across a page closed and reopened, and on `file://`; the pause menu's Party, Bag, Index, Journal, Storage, Save, Keys and Settings; the first minute's hints; high contrast; rebinding a key; the live text region with VoiceOver, NVDA or TalkBack; choosing a view on a pad (Y with LB, RB or RT) and on a phone (hold Switch view and slide); looking up and down; doors.
- **The site:** installing a game and playing it offline; the update path (publish a changed build, reload twice, the new worker active and the old cache gone); the moving pictures on the game cards; link previews.
- **The studio:** the Playtest's Settings beside the header's drawer; the Export workshop through the local server; the new-game wizard; heights in the map workshop; the story graph; the guide card through all fifteen steps; the Rules and Look workshop; the creature sprite editor; the Sound workshop heard through speakers; the Playtest with a game's own frame sizes, palette and difficulty.
- **Sound:** region music, the cross-fade between regions, and the reveal's filter, by ear.

## Known gaps

- The GPU drawing is top-down only and has not run on a GPU; a Settings row turns it on ([R-08](docs/BACKLOG.md)).
- The eye moves to a new ground level at once rather than gliding (a decision, [docs/DECISIONS.md](docs/DECISIONS.md)).
- Touch looks up and down with the turn's sensitivity, which may be too quick on a phone.
- The gate prints an `OVER BUDGET` report when a machine is busy, but it never fails on time ([F-21](docs/BACKLOG.md), done).
- The frame times in the architecture paper were measured before the view registry. A run of `node tools/manuscripts/measure.mjs` on a loaded machine (load average above ten) gave times up to a fifth higher, which would break a bound the paper states, so it was not kept; measure again on a quiet machine.

## Waiting on a decision

Nothing blocks work.

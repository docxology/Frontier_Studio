# Next actions

Keys refer to [docs/BACKLOG.md](docs/BACKLOG.md); [docs/ISSUES.md](docs/ISSUES.md) gives each key's issue number.

## Do next, in this order

1. **F-01** Deterministic replay. It turns "the same inputs give the same game" into a recorded, checkable artefact that every later system relies on.
2. **R-01** Freeze the reveal contract with a golden table, before more code is built on it.
3. **W-01** Map format. It unblocks the map editor, authored content and most of the world milestone.
4. **X-01** Project format and migrations, so the studio has something stable to save.
5. **S-01** Studio shell, the frame every editor mounts into.

## Can start at once, alongside the above

F-02, F-03, F-04, F-05, F-07, W-03, W-10, R-02, R-06, T-05, P-01, Q-03.

No two issues in this list or the one above own the same file, so each can go to its own agent. Every issue names the issues it shares files with; check that line before starting anything else in parallel.

## Waiting on a decision

Each open decision in [docs/DECISIONS.md](docs/DECISIONS.md) has a recommended default. An agent may take the default, record that in the decision's issue, and proceed; only D-01 (the licence) is left to the owner.

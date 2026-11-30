# Contributing

This page is the short path from a clone to a first change that passes the gate: five commands to a green gate, how to pick an issue, the shape of a change, how to record the golden frames and recordings, and how to render the manuscripts. It does not hold the rules of the repository (those are in [../AGENTS.md](../AGENTS.md), which owns them), the design ([ARCHITECTURE.md](ARCHITECTURE.md)), the tools in full ([CLI.md](CLI.md)) or how the tests are organised ([TESTING.md](TESTING.md)).

## From a clone to a green gate

You need Node 24.0.0 or newer (the floor is pinned in [`.node-version`](../.node-version)) and Git. Nothing else is needed to run the studio, the tools and the tests; Python and LaTeX are needed only to render the manuscripts, below.

```bash
git clone https://github.com/docxology/Frontier_Studio.git
cd Frontier_Studio
node --version        # v24.0.0 or newer
npm ci                # installs the locked type checker and PNG tools; the only network step
npm run check         # the gate: every line must say ok, and none may say FAIL or skip
```

`npm run check` prints one line per check, then the time of each and the total (it takes about a minute on a development machine, [TESTING.md](TESTING.md) holds the budget). A line that says `FAIL` lists what is wrong under it; `skip` means a tool is missing (usually `npm ci` was not run) and is never a pass. To run one check while you work, `node tools/check.mjs --only layers`; `node tools/check.mjs --list` names them all. Each check and what makes it fail is in [CLI.md](CLI.md), "The gate".

Then, once per clone, you may turn on the pre-push hook, which runs the same gate on a clean export of every commit you push:

```bash
git config core.hooksPath .githooks
```

The hook (and `npm run ci`) runs that clean export with exactly the floor version, so it needs Node 24.0.0 itself: put it first on your `PATH`, or name it with `FRONTIER_NODE_FLOOR=/path/to/node`. With any other Node, `npm run ci` stops and says so, and so does a push; leave the hook off until you have it, and run `npm run check` yourself before you push.

To look at the studio, `node tools/serve.mjs` and open <http://127.0.0.1:5173/>; to play a game from a shell, [CLI.md](CLI.md) lists every `frontier` command.

## Picking an issue

- [../TODO.md](../TODO.md) names the next issues in order. Take the first one nobody else has.
- [BACKLOG.md](BACKLOG.md) is the source of the GitHub issues. Each entry says why it matters (**Why**), what to do (**Do**) and how to tell it is done (**Done when**), and an `owns` line names the files it changes. [ISSUES.md](ISSUES.md) maps each key to its issue number.
- Two issues whose `owns` lines share a file are never worked on at the same time; the issue's page lists the ones it shares files with. An issue marked `blocked-by` waits for the one it names.
- A small thing you noticed that is not in the backlog: add an entry to [BACKLOG.md](BACKLOG.md) (`npm run backlog` checks the file), so the next person finds it.

## The shape of a change

1. Read [ARCHITECTURE.md](ARCHITECTURE.md) and [REVEAL.md](REVEAL.md), then the code you will change. The rules that hold everywhere (one simulation and three views, the reveal is one contract, the studio names no game, the layers, seeded randomness, originality) are in [../AGENTS.md](../AGENTS.md).
2. Write the test first. A test is `tests/<area>.test.ts` using only `node:test` and `node:assert/strict`, with real data and real files, no mocks ([TESTING.md](TESTING.md)). A new test file gets a row in [../tests/README.md](../tests/README.md), which the gate checks, and a place in the area table of [TESTING.md](TESTING.md), which `tests/gate.test.ts` checks.
3. Change the code. Types are erasable TypeScript, imports name their `.ts` file, nothing in `src/` names a game, and a new folder under `src/` is added to the table in [../tools/boundaries.mjs](../tools/boundaries.mjs) and to [ARCHITECTURE.md](ARCHITECTURE.md) in the same change.
4. Change the documents. Each fact lives in one document ([README.md](README.md) says which); change its owner, the `README.md` of every `src/` folder you touched, and [CLI.md](CLI.md) for any new command or option. Documents are Markdown in the present tense.
5. Run `npm run check` until it is green, then, with Node 24.0.0 as above, `npm run ci`, which runs the same gate on a clean export of your commit (it is what the pre-push hook runs).
6. Commit with a message that says what changed and why, and name the issue key. Say so in the message when you re-record anything (below).

## Golden frames and recordings

Two kinds of stored reference fail on purpose when the picture or the simulation changes. Re-record only what you changed on purpose, and look at the result before you commit it.

- **Golden frames** guard the three views. After a deliberate change to a view, a texture or the reveal: `node tools/golden.mjs --record`, then look at the PNGs that changed under `tests/golden/`. The reveal curves have their own table: `node tools/reveal-golden.mjs --record` ([TESTING.md](TESTING.md), "Golden frames" and "The reveal table").
- **Recordings** guard the simulation. After a deliberate change to how the game behaves, `node tools/rerecord.mjs` keeps each recording's inputs and moves its digest. A game's whole-game recordings are regenerated, not re-stamped, because the recorded choices may no longer win: `node tools/frontier.mjs playthrough <game>`. A recording that fails for a reason you did not intend is a regression, not something to re-record ([TESTING.md](TESTING.md), "Recordings").
- Never replace the starter's own art with a PNG saved from the studio ([../AGENTS.md](../AGENTS.md)).

## Rendering the manuscripts

The two manuscripts under `docs/manuscript/` are prose written by hand over numbers and figures that the code supplies; the gate checks the prose and the figures without LaTeX. To render a PDF you also need Python 3, a LaTeX distribution and a checkout of [docxology/template](https://github.com/docxology/template):

```bash
node tools/manuscripts/facts.mjs --check all                       # what the gate runs; no LaTeX needed
python3 tools/manuscripts/build.py architecture --template-root ../template
python3 tools/manuscripts/build.py --check all                     # exits 2 when a PDF is missing or stale
```

`handbook` is the other name. A typed number in the prose fails the check; write the token instead (`{{NAME}}`, listed by `node tools/manuscripts/facts.mjs --table`). A change that alters a figure's source makes `tests/manuscripts.test.ts` fail until the diagram module under `tools/manuscripts/` draws the new truth. The details are in [CLI.md](CLI.md), "The manuscripts", and [manuscript/README.md](manuscript/README.md).

## Where to ask

Open an issue on the repository, or comment on the issue you are working on. A change that needs a decision (a new format number, a new layer, a change to the licence) is a decision in [DECISIONS.md](DECISIONS.md) first.

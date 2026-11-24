# The command line

`tools/frontier.mjs` does what the studio does without a browser, so an agent can author a
game from a shell. Run it as `node tools/frontier.mjs <command> ...` or `npm run frontier -- <command> ...`.

Every command takes `--json`: stdout is then one JSON object and nothing else. Every problem
exits non-zero; with `--json` the object is `{ "ok": false, "problems": [{ "path", "message" }] }`
and lists all problems found, not just the first. Without `--json` the same problems go to stderr.

| Command | What it does |
|---------|--------------|
| `validate <projectDir>` | Reads `project.json` and the map files it names, migrates it, validates it against the registered generators and the maps, and runs the reveal tuning check, exactly as booting does. |
| `render <projectDir> --view topdown\|firstperson --out file.png` | Boots the project and writes one frame as a PNG. Options: `--x --y --angle` (player place, radians; default the start), `--explore 0..1` (fill the whole exploration field) or `--explore sight` with `--steps N` (default 600; idle that many steps so sight explores around the player), `--time HOURS` (the clock), `--size WxH` (default 240x160 top-down, 160x100 first person). |
| `play <projectDir> <recording.json>` | Replays a recording with `src/sim/replay.ts`; prints the final digest, the stored one, whether they match, and the checkpoint digests. Exits non-zero on a mismatch. |
| `info <projectDir>` | Name, format, maps with sizes, regions with hues, and the number of species and moves. |
| `new ...` | Delegates to `tools/new-project.mjs`. |
| `export ...` | Delegates to `tools/export.mjs`. |
| `package <exportDir> <outDir>` | Delegates to `tools/package/package.mjs`: turns an exported game into a desktop folder (see [EXPORT.md](EXPORT.md)). |

`new`, `export` and `package` pass their remaining arguments to those tools and return their exit code. In a
checkout that does not have the tool file, they print "not available in this checkout" and exit 1.

A render at `--explore 0.3 --time 12.5 --x 10.5 --y 18.5 --angle 0` is byte for byte the golden
frame `tests/golden/topdown-e030-west.png`; `tests/cli.test.ts` checks that.

## A session

Captured by running the commands from a scratch folder holding a copy of `projects/`.

```text
$ node tools/frontier.mjs validate projects/starter
projects/starter is a valid project (starter).
(exit 0)

$ node tools/frontier.mjs info projects/starter
Starter Frontier (starter), format 2, authored world
map meadow: 60x36
region Fernreach: hue 128
region Tarnwater: hue 208
region Emberlow: hue 24
4 species, 4 moves
(exit 0)

$ node tools/frontier.mjs render projects/starter --view topdown --explore 0 --out renders/topdown-0.png
wrote renders/topdown-0.png (topdown, 240x160, player at 10.5, 18.5, angle 0, explore 0)
(exit 0)

$ node tools/frontier.mjs render projects/starter --view topdown --explore 1 --out renders/topdown-1.png
wrote renders/topdown-1.png (topdown, 240x160, player at 10.5, 18.5, angle 0, explore 1)
(exit 0)

$ node tools/frontier.mjs render projects/starter --view firstperson --x 30.5 --y 18.5 --angle 1.5707963267948966 --explore 0 --out renders/firstperson-0.png
wrote renders/firstperson-0.png (firstperson, 160x100, player at 30.5, 18.5, angle 1.5707963267948966, explore 0)
(exit 0)

$ node tools/frontier.mjs render projects/starter --view firstperson --x 30.5 --y 18.5 --angle 1.5707963267948966 --explore 1 --out renders/firstperson-1.png
wrote renders/firstperson-1.png (firstperson, 160x100, player at 30.5, 18.5, angle 1.5707963267948966, explore 1)
(exit 0)

$ node tools/frontier.mjs render projects/starter --view topdown --explore sight --steps 300 --json --out renders/topdown-sight.png
{"command":"render","ok":true,"view":"topdown","out":"./renders/topdown-sight.png","width":240,"height":160,"bytes":29656,"player":{"x":10.5,"y":18.5,"angle":0},"explore":{"mode":"sight","steps":300}}
(exit 0)

$ node tools/frontier.mjs play projects/starter projects/starter/recordings/walk.json
replay matches: final digest 1264da85408f3722, stored 1264da85408f3722, 552 steps
checkpoints: 5c4d6aa57a18b877 6e2b7a876a423499 366eb8cae37fc21c 0eb78b562e5a83c6 03d5f2a8f5c27386
(exit 0)

$ node tools/frontier.mjs play projects/starter projects/starter/recordings/walk.json --json
{"command":"play","ok":true,"project":"starter","steps":552,"digest":"1264da85408f3722","stored":"1264da85408f3722","matches":true,"checkpoints":["5c4d6aa57a18b877","6e2b7a876a423499","366eb8cae37fc21c","0eb78b562e5a83c6","03d5f2a8f5c27386"]}
(exit 0)

$ node tools/frontier.mjs validate projects/starter --json
{"command":"validate","ok":true,"project":"starter","name":"Starter Frontier","format":2}
(exit 0)

$ node tools/frontier.mjs validate projects/nowhere --json
{"ok":false,"problems":[{"path":"project.json","message":"cannot read ./projects/nowhere/project.json: ENOENT"}]}
(exit 1)

$ node tools/frontier.mjs export projects/starter
error: 'export' is not available in this checkout (export.mjs does not exist).
(exit 1)

```

The four PNGs are the starter at the start of the road (top-down, west) and in the middle of it
(first person, looking south), unexplored and fully explored. Exploration level 0 is the veiled
world; 1 is the world at full colour and sharpness (see `docs/REVEAL.md`).

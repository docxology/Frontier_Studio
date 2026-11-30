# The engine API

This page lists every export of the engine, `src/engine/index.ts`: its signature, one line on what it is, and whether it is stable or experimental. It does not explain how to use them (that is [COMPOSING.md](COMPOSING.md), which also says what stable and experimental mean) or how a game is described ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)). It is written from the source by `node tools/api-docs.mjs`; do not edit it, and the gate fails when it is stale. The same names are exported by the one-file bundle `node tools/frontier.mjs engine` writes.

40 exports: 30 stable, 10 experimental.

| Export | Kind | Stability |
|---|---|---|
| [`createRng`](#createrng) | function | stable |
| [`validateProject`](#validateproject) | function | stable |
| [`Project`](#project) | interface | stable |
| [`migrate`](#migrate) | function | experimental |
| [`checkStrings`](#checkstrings) | function | experimental |
| [`atlasNames`](#atlasnames) | function | stable |
| [`bootProject`](#bootproject) | function | stable |
| [`mapNames`](#mapnames) | function | stable |
| [`ProjectError`](#projecterror) | class | stable |
| [`ProjectFiles`](#projectfiles) | interface | stable |
| [`generateWorld`](#generateworld) | function | experimental |
| [`generatorNames`](#generatornames) | constant | experimental |
| [`DEFAULT_TUNING`](#default_tuning) | constant | experimental |
| [`REVEAL_STAGES`](#reveal_stages) | constant | experimental |
| [`reveal`](#reveal) | function | stable |
| [`stageOf`](#stageof) | function | experimental |
| [`IDLE`](#idle) | constant | stable |
| [`GameState`](#gamestate) | interface | stable |
| [`Intent`](#intent) | interface | stable |
| [`ViewMode`](#viewmode) | type | stable |
| [`step`](#step) | function | stable |
| [`checkRecording`](#checkrecording) | function | experimental |
| [`digest`](#digest) | function | stable |
| [`newGame`](#newgame) | function | stable |
| [`record`](#record) | function | stable |
| [`REPLAY_DT`](#replay_dt) | constant | stable |
| [`replay`](#replay) | function | stable |
| [`ReplayError`](#replayerror) | class | stable |
| [`restart`](#restart) | function | experimental |
| [`stepCount`](#stepcount) | constant | experimental |
| [`Recorder`](#recorder) | interface | stable |
| [`Recording`](#recording) | interface | stable |
| [`ReplayResult`](#replayresult) | interface | stable |
| [`createFrame`](#createframe) | constant | stable |
| [`Frame`](#frame) | interface | stable |
| [`View`](#view) | type | stable |
| [`ViewOptions`](#viewoptions) | type | stable |
| [`drawChase`](#drawchase) | constant | stable |
| [`drawFirstPerson`](#drawfirstperson) | constant | stable |
| [`drawTopDown`](#drawtopdown) | constant | stable |

## createRng

Seeded generator (mulberry32). (stable)

```ts
function createRng(seed: number): () => number
```

## validateProject

Every problem found, never just the first. (stable)

```ts
function validateProject(value: unknown, generators?: readonly string[], maps?: Readonly<Record<string, unknown>>): Problem[]
```

## Project

No comment in the source. (stable)

```ts
interface Project { format, id, name, world, reveal, presentation, rules, difficulties, tilesets, player, moves, species, items, encounters, … (19 members) }
```

## migrate

A copy of `value` upgraded to the newest version. (experimental)

```ts
function migrate(value: unknown, steps?: readonly Step[]): unknown
```

## checkStrings

Problems with the string tables a caller supplies, each with a path such as `strings/es.json#species.x.name`: a listed language with no table, a table for a language the project does not list (or fo … (experimental)

```ts
function checkStrings(project: Project, maps: Readonly<Record<string, unknown>>, tables: Readonly<Record<string, unknown>>, interfaceKeys?: ReadonlySet<string>): Problem[]
```

## atlasNames

The atlas file names a stored project's tilesets list, without repeats, so the caller can fetch and decode them. (stable)

```ts
function atlasNames(stored: unknown): string[]
```

## bootProject

No comment in the source. (stable)

```ts
function bootProject(stored: unknown, files?: ProjectFiles): { project: Project; state: GameState; }
```

## mapNames

The names of the map files a stored project lists, in order, so the caller can fetch them. (stable)

```ts
function mapNames(stored: unknown): string[]
```

## ProjectError

No comment in the source. (stable)

```ts
class ProjectError extends Error {
  constructor(problems: readonly Problem[])
}
```

## ProjectFiles

What a project needs besides `project.json`: its map files, already read, because headless code cannot read files. (stable)

```ts
interface ProjectFiles { maps, atlases, strings }
```

## generateWorld

Runs a registered generator; an unknown name throws and lists the valid ones. (experimental)

```ts
function generateWorld(name: string, seed: number, options: GeneratorOptions): WorldMap
```

## generatorNames

Every registered generator name, in registration order. (experimental)

```ts
const generatorNames: () => string[]
```

## DEFAULT_TUNING

No comment in the source. (experimental)

```ts
const DEFAULT_TUNING: RevealTuning
```

## REVEAL_STAGES

Stage names and the default exploration value each one starts at, in order. (experimental)

```ts
const REVEAL_STAGES: readonly [{ readonly name: "unseen"; readonly from: 0; }, { readonly name: "sketch"; readonly from: 0.15; }, { readonly name: "mono"; readonly from: 0.4; }, { readonly name: "spectrum"; readonly fr …
```

## reveal

No comment in the source. (stable)

```ts
function reveal(exploration: number, tuning?: RevealTuning): RevealParams
```

## stageOf

No comment in the source. (experimental)

```ts
function stageOf(e: number, tuning?: RevealTuning): RevealStage
```

## IDLE

No comment in the source. (stable)

```ts
const IDLE: Intent
```

## GameState

No comment in the source. (stable)

```ts
interface GameState { map, field, player, view, time, litBeacons, deeds, entities, events, watch, tuning, rules, rulebook, difficulty, … (25 members) }
```

## Intent

What the player asks for this step, already translated from keys, pad or touch. (stable)

```ts
interface Intent { axisX, axisY, turn, toggleView, setView, look, pitch, sprint, interact, confirm, battle, menu }
```

## ViewMode

A way of looking at the one world, by name (Triple View, docs/TRIPLE_VIEW.md): the three shipped views are from above, from a camera behind and above the player (`chase`), and from the player's own … (stable)

```ts
type ViewMode = string
```

## step

No comment in the source. (stable)

```ts
function step(state: GameState, intent: Intent, dt: number): void
```

## checkRecording

Check a parsed recording and say everything wrong with it. (experimental)

```ts
function checkRecording(value: unknown): string[]
```

## digest

A digest of what play changes: player, view, clock, exploration field and lit beacons, and then the parts that join only once they have moved off their start. (stable)

```ts
function digest(state: GameState, format?: number): string
```

## newGame

A fresh game for a project, validated first. (stable)

```ts
function newGame(project: Project, maps?: MapFiles): GameState
```

## record

Start recording a game that has not yet taken a step. (stable)

```ts
function record(project: Project, state: GameState): Recorder
```

## REPLAY_DT

Every recorded step advances the game by this many seconds. (stable)

```ts
const REPLAY_DT: number
```

## replay

Play a recording from the start of its project. (stable)

```ts
function replay(project: Project, recording: Recording, maps?: MapFiles): ReplayResult
```

## ReplayError

No comment in the source. (stable)

```ts
class ReplayError extends Error {
  constructor(message: string)
}
```

## restart

Put a live state back to the start of its game, keeping the same object. (experimental)

```ts
function restart(state: GameState, project?: Project): void
```

## stepCount

How many steps a recording holds. (experimental)

```ts
const stepCount: (recording: Recording) => number
```

## Recorder

No comment in the source. (stable)

```ts
interface Recorder { step, stop }
```

## Recording

No comment in the source. (stable)

```ts
interface Recording { format, project, seed, map, runs, digest }
```

## ReplayResult

No comment in the source. (stable)

```ts
interface ReplayResult { state, digest, checkpoints }
```

## createFrame

No comment in the source. (stable)

```ts
const createFrame: (width: number, height: number) => Frame
```

## Frame

A pixel buffer shaped like the browser's ImageData, so views can be drawn and checked without a browser. (stable)

```ts
interface Frame { width, height, data }
```

## View

The options are presentation only; a view without them draws with the defaults. (stable)

```ts
type View = View
```

## ViewOptions

A view draws one simulation state into a frame. (stable)

```ts
type ViewOptions = ViewOptions
```

## drawChase

The chase view. (stable)

```ts
const drawChase: View
```

## drawFirstPerson

The reference renderer for the first-person view. (stable)

```ts
const drawFirstPerson: View
```

## drawTopDown

The top-down view: the scene, then the fade a script may have set. (stable)

```ts
const drawTopDown: View
```

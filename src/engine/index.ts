// The engine's supported surface: everything a program needs to use Frontier Studio without the studio.
// Boot a game from its files, step it with intents, draw it, record and replay it. Nothing here is new
// code; each line re-exports a function from the layer that owns it, so a program imports one module
// and the layers stay where they are. docs/COMPOSING.md explains each export with examples that a test runs.

export { createRng } from '../core/rng.ts';
export { validateProject } from '../content/project.ts';
export type { Project } from '../content/project.ts';
export { migrate } from '../content/migrate.ts';
export { checkStrings } from '../content/strings.ts';
export { atlasNames, bootProject, mapNames, ProjectError } from '../runtime/boot.ts';
export type { ProjectFiles } from '../runtime/boot.ts';
export { generateWorld, generatorNames } from '../world/generators/index.ts';
export { DEFAULT_TUNING, REVEAL_STAGES, reveal, stageOf } from '../reveal/reveal.ts';
export { IDLE } from '../sim/state.ts';
export type { GameState, Intent, ViewMode } from '../sim/state.ts';
export { step } from '../sim/step.ts';
export { checkRecording, digest, newGame, record, REPLAY_DT, replay, ReplayError, restart, stepCount } from '../sim/replay.ts';
export type { Recorder, Recording, ReplayResult } from '../sim/replay.ts';
export { createFrame } from '../render/frame.ts';
export type { Frame, View, ViewOptions } from '../render/frame.ts';
export { drawChase } from '../render/chase.ts';
export { drawFirstPerson } from '../render/firstperson.ts';
export { drawTopDown } from '../render/topdown.ts';

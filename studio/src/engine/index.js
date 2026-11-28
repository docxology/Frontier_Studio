// The engine's supported surface: everything a program needs to use Frontier Studio without the studio.
// Boot a game from its files, step it with intents, draw it, record and replay it. Nothing here is new
// code; each line re-exports a function from the layer that owns it, so a program imports one module
// and the layers stay where they are. docs/COMPOSING.md explains each export with examples that a test runs.

export { createRng } from '../core/rng.js';
export { validateProject } from '../content/project.js';
                                                     
export { migrate } from '../content/migrate.js';
export { checkStrings } from '../content/strings.js';
export { atlasNames, bootProject, mapNames, ProjectError } from '../runtime/boot.js';
                                                       
export { generateWorld, generatorNames } from '../world/generators/index.js';
export { DEFAULT_TUNING, REVEAL_STAGES, reveal, stageOf } from '../reveal/reveal.js';
export { IDLE } from '../sim/state.js';
                                                                   
export { step } from '../sim/step.js';
export { checkRecording, digest, newGame, record, REPLAY_DT, replay, ReplayError, restart, stepCount } from '../sim/replay.js';
                                                                          
export { createFrame } from '../render/frame.js';
                                                                   
export { drawChase } from '../render/chase.js';
export { drawFirstPerson } from '../render/firstperson.js';
export { drawTopDown } from '../render/topdown.js';

// The party, bag and index screens of the pause menu are wired to the rules in src/runtime/pause-env.ts, which the
// exported player uses too; the Playtest binds its words (`tr`) here and imports them through this file.

import type { Project } from '../../content/project.ts';
import { bagEntries, pauseEnv as build } from '../../runtime/pause-env.ts';
import type { GameState } from '../../sim/state.ts';
import type { PauseEnv } from '../../ui/screens/pause.ts';
import { tr } from '../../ui/strings.ts';

export { bagEntries };

/** The party, bag and index screens for a game. `state` is read on every use, because loading a save replaces it. */
export const pauseEnv = (project: Project, state: () => GameState): PauseEnv => build(project, state, tr);

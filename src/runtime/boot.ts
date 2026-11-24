// Turns a project into a running game. Shipped games use this without the studio.

import { MigrationError, migrate } from '../content/migrate.ts';
import { type Problem, type Project, validateProject } from '../content/project.ts';
import { checkTuning } from '../reveal/reveal.ts';
import type { GameState } from '../sim/state.ts';
import { type MapFiles, loadWorld } from '../sim/load.ts';
import { createGame } from '../sim/step.ts';
import { generatorNames } from '../world/generators/index.ts';

export class ProjectError extends Error {
  readonly problems: readonly Problem[];
  constructor(problems: readonly Problem[]) {
    super(`The project has ${problems.length} problem(s):\n` + problems.map(p => `  ${p.path || '(root)'}: ${p.message}`).join('\n'));
    this.name = 'ProjectError';
    this.problems = problems;
  }
}

/** What a project needs besides `project.json`: its map files, already read, because headless code cannot read files. */
export interface ProjectFiles {
  readonly maps: MapFiles;
}

/** The names of the map files a stored project lists, in order, so the caller can fetch them. Empty for a generated world or anything unreadable. */
export function mapNames(stored: unknown): string[] {
  const world = typeof stored === 'object' && stored !== null ? (stored as { world?: unknown }).world : undefined;
  const maps = typeof world === 'object' && world !== null ? (world as { maps?: unknown }).maps : undefined;
  return Array.isArray(maps) ? maps.filter((m): m is string => typeof m === 'string') : [];
}

export function bootProject(stored: unknown, files: ProjectFiles = { maps: {} }): { project: Project; state: GameState } {
  let value: unknown;
  try {
    value = migrate(stored);
  } catch (error) {
    if (error instanceof MigrationError) throw new ProjectError([{ path: 'format', message: error.message }]);
    throw error;
  }
  const problems = validateProject(value, generatorNames(), files.maps);
  if (problems.length > 0) throw new ProjectError(problems);
  const project = value as Project;
  if (project.reveal) {
    const broken = checkTuning(project.reveal);
    if (broken.length > 0) throw new ProjectError(broken.map(message => ({ path: 'reveal', message })));
  }
  return { project, state: createGame(loadWorld(project, files.maps), project.reveal) };
}

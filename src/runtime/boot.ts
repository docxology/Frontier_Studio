// Turns a project into a running game. Shipped games use this without the studio.

import { type Problem, type Project, validateProject } from '../content/project.ts';
import type { GameState } from '../sim/state.ts';
import { createGame } from '../sim/step.ts';
import { generateSampleWorld } from '../world/generate.ts';

export class ProjectError extends Error {
  readonly problems: readonly Problem[];
  constructor(problems: readonly Problem[]) {
    super(`The project has ${problems.length} problem(s):\n` + problems.map(p => `  ${p.path || '(root)'}: ${p.message}`).join('\n'));
    this.name = 'ProjectError';
    this.problems = problems;
  }
}

export function bootProject(value: unknown): { project: Project; state: GameState } {
  const problems = validateProject(value);
  if (problems.length > 0) throw new ProjectError(problems);
  const project = value as Project;
  return { project, state: createGame(generateSampleWorld(project.world)) };
}

// Reading a project and its map files from disk, for tests and tools. Headless code
// cannot read files, so whoever boots a project from disk goes through here.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootProject, mapNames } from '../../src/runtime/boot.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** The folder of a project under projects/. */
export const projectDir = (id = 'starter'): string => join(ROOT, 'projects', id);

export interface DiskProject {
  /** `project.json` exactly as stored (any format version). */
  readonly stored: Record<string, any>;
  /** The map files the project lists, parsed, by name. */
  readonly maps: Record<string, unknown>;
}

/** A project's `project.json` and the map files it lists, read from `projects/<id>/`. */
export function readProject(id = 'starter'): DiskProject {
  const dir = projectDir(id);
  const stored = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
  const maps: Record<string, unknown> = {};
  for (const name of mapNames(stored)) maps[name] = JSON.parse(readFileSync(join(dir, 'maps', `${name}.json`), 'utf8'));
  return { stored, maps };
}

/** Boots a project from disk, map files included. */
export function bootFromDisk(id = 'starter'): ReturnType<typeof bootProject> {
  const { stored, maps } = readProject(id);
  return bootProject(stored, { maps });
}

/** The world the starter map was baked from, in the form a project states it. */
export const STARTER_GENERATOR = {
  generator: 'sample',
  seed: 20261124,
  width: 60,
  height: 36,
  regions: [
    { name: 'Fernreach', hue: 128 },
    { name: 'Tarnwater', hue: 208 },
    { name: 'Emberlow', hue: 24 },
  ],
} as const;

/** The starter project with its authored world swapped for the generated one it was baked from. */
export function generatedStarter(): Record<string, any> {
  const { stored } = readProject();
  return { ...stored, world: structuredClone(STARTER_GENERATOR) };
}

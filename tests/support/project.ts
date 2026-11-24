// Reading a project and its map files from disk, for tests and tools. Headless code
// cannot read files, so whoever boots a project from disk goes through here.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readProjectDir } from '../../tools/project.mjs';
import { bootProject } from '../../src/runtime/boot.ts';
import type { AtlasImage } from '../../src/world/art.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** The folder of a project under projects/. */
export const projectDir = (id = 'starter'): string => join(ROOT, 'projects', id);

export interface DiskProject {
  /** `project.json` exactly as stored (any format version). */
  readonly stored: Record<string, any>;
  /** The map files the project lists, parsed, by name. */
  readonly maps: Record<string, unknown>;
  /** The atlas images the tilesets name, decoded, by file name (from `art/`). */
  readonly atlases: Record<string, AtlasImage>;
  /**
   * The string tables of the languages the project lists, parsed, by code (from `strings/`). Deliberately not
   * called `strings`: many tests pass a DiskProject straight to `bootProject` as its files after swapping part of
   * the project, and tables checked against a swapped project would be stale. `bootFromDisk` passes them.
   */
  readonly stringTables: Record<string, unknown>;
}

/** A project's `project.json` and the map files it lists, read from `projects/<id>/`. */
export function readProject(id = 'starter'): DiskProject {
  const { strings, ...files } = readProjectDir(projectDir(id));
  return { ...files, stringTables: strings };
}

/** Boots a project from disk, map files included. */
export function bootFromDisk(id = 'starter'): ReturnType<typeof bootProject> {
  const { stored, maps, atlases, stringTables } = readProject(id);
  return bootProject(stored, { maps, atlases, strings: stringTables });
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

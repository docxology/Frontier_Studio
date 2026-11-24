// A project folder as plain data: which files a project needs, how to assemble the project and its
// map files from the texts read out of a folder, and which files a Save has to write. Headless on
// purpose (no browser globals); src/studio/folder.ts does the reading and writing.

import { atlasNames, mapNames } from '../runtime/boot.ts';
import { parseProject, serialiseProject } from './store.ts';

export interface FileText {
  /** Relative to the project folder, with forward slashes: `project.json`, `maps/meadow.json`. */
  readonly path: string;
  readonly text: string;
}

export const PROJECT_FILE = 'project.json';
export const mapFilePath = (name: string): string => `maps/${name}.json`;
export const artFilePath = (file: string): string => `art/${file}`;

/** A directory input names every file with the folder first (`my-game/project.json`); this drops that first part. */
export function stripRoot(path: string): string {
  const slash = path.indexOf('/');
  return slash < 0 ? path : path.slice(slash + 1);
}

/** The map files and art images a stored project refers to, beside its `project.json`. */
export function neededPaths(stored: unknown): { readonly maps: readonly string[]; readonly art: readonly string[] } {
  return { maps: mapNames(stored).map(mapFilePath), art: atlasNames(stored).map(artFilePath) };
}

export interface Assembled {
  /** `project.json` as parsed. */
  readonly stored: unknown;
  /** The listed map files that were found, parsed, by name. */
  readonly maps: Record<string, unknown>;
  /** Paths of listed map files the folder did not hold. They are left out so validation names them. */
  readonly missing: readonly string[];
}

/** The project and its map files from the texts of a folder. Throws a sentence when `project.json` is missing or any file is not JSON. */
export function assembleProject(files: readonly FileText[]): Assembled {
  const byPath = new Map(files.map(f => [f.path, f.text]));
  const projectText = byPath.get(PROJECT_FILE);
  if (projectText === undefined) throw new Error(`The folder has no ${PROJECT_FILE} at its top level. Choose the folder that contains it.`);
  let stored: unknown;
  try {
    stored = parseProject(projectText);
  } catch (error) {
    throw new Error(`${PROJECT_FILE}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const maps: Record<string, unknown> = {};
  const missing: string[] = [];
  for (const name of mapNames(stored)) {
    const path = mapFilePath(name);
    const text = byPath.get(path);
    if (text === undefined) {
      missing.push(path);
      continue;
    }
    try {
      maps[name] = JSON.parse(text);
    } catch (error) {
      throw new Error(`${path} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { stored, maps, missing };
}

/** What a project's files said when they were opened or last saved, in the text form Save writes. */
export interface Snapshot {
  readonly project: string;
  readonly maps: Readonly<Record<string, string>>;
}

export function snapshotOf(value: unknown, maps: Readonly<Record<string, unknown>>): Snapshot {
  return { project: serialiseProject(value), maps: Object.fromEntries(Object.entries(maps).map(([name, file]) => [name, serialiseProject(file)])) };
}

export interface SavePlan {
  /** The files that differ from the snapshot, map files first and `project.json` last. */
  readonly writes: readonly FileText[];
  /** Map files the snapshot had that the project no longer lists. Their files stay where they are. */
  readonly left: readonly string[];
}

/** Which files a Save has to write: only those that differ from what was opened or last saved. Formatting alone never counts. */
export function planSave(base: Snapshot, value: unknown, maps: Readonly<Record<string, unknown>>): SavePlan {
  const listed = mapNames(value);
  const writes: FileText[] = [];
  for (const name of listed) {
    if (!Object.hasOwn(maps, name)) continue;
    const text = serialiseProject(maps[name]);
    if (base.maps[name] !== text) writes.push({ path: mapFilePath(name), text });
  }
  const project = serialiseProject(value);
  if (project !== base.project) writes.push({ path: PROJECT_FILE, text: project });
  return { writes, left: Object.keys(base.maps).filter(name => !listed.includes(name)).map(mapFilePath) };
}

import type { AtlasImage } from '../src/world/art.ts';

export interface FolderProblem {
  readonly path: string;
  readonly message: string;
}

export interface FolderRead {
  readonly stored: Record<string, any> | null;
  readonly maps: Record<string, unknown>;
  readonly atlases: Record<string, AtlasImage>;
  /** The string tables of the languages the project lists, by code (`strings/<code>.json`). */
  readonly strings: Record<string, unknown>;
  readonly problems: FolderProblem[];
}

export function readProjectFolder(dir: string): FolderRead;
export function readProjectDir(dir: string): { stored: Record<string, any>; maps: Record<string, unknown>; atlases: Record<string, AtlasImage>; strings: Record<string, unknown> };

// The open project: one value, its validation problems, a dirty flag, and subscribers.
// Headless on purpose (no browser globals) so tests can drive it in Node. A project is
// held as plain data and treated as immutable: change it by handing `update` a new value.

import { MigrationError, migrate } from '../content/migrate.ts';
import { type Problem, type Project, validateProject } from '../content/project.ts';
import { setPageAtlases } from '../runtime/boot.ts';
import { type ArtImages, type ProvenanceRecords, changedArtFiles } from './art/files.ts';

/** Text form of a project file. Two-space JSON with a final newline, so diffs stay small. */
export function serialiseProject(value: unknown): string {
  const text = JSON.stringify(value, null, 2);
  if (text === undefined) throw new Error('This value cannot be written as a project: it has no JSON form.');
  return `${text}\n`;
}

/** Read project text. Throws a sentence when the text is not JSON; validation is the store's job. */
export function parseProject(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`The file is not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** The name to show for a project, even when it is invalid. */
export function projectName(value: unknown): string {
  const name = typeof value === 'object' && value !== null ? (value as { name?: unknown }).name : undefined;
  return typeof name === 'string' && name !== '' ? name : '(unnamed project)';
}

export interface ProjectStore {
  /** The open project exactly as held; a Project when `valid`. Replaced, never mutated. */
  readonly value: unknown;
  readonly problems: readonly Problem[];
  readonly valid: boolean;
  /** True when the value differs from what was last opened or saved. */
  readonly dirty: boolean;
  readonly name: string;
  /** The open project when it is valid, otherwise null. */
  project(): Project | null;
  /** The map files the project names, by name, as loaded. An authored project is only valid with them. */
  readonly maps: Readonly<Record<string, unknown>>;
  /** Open another project, with its map files if it has any. Older formats are migrated. The store is clean afterwards. */
  replace(value: unknown, maps?: Readonly<Record<string, unknown>>, strings?: Readonly<Record<string, unknown>>): void;
  /** The project's string tables by language code (`strings/<code>.json`, parsed), carried so Save writes them back; replaced with the project. */
  readonly strings: Readonly<Record<string, unknown>>;
  /** Change the project: `fn` gets the current value and returns the next one (never edit in place). */
  update(fn: (current: unknown) => unknown): void;
  /** Change the string tables (`strings/<code>.json`, by language code): `fn` gets the current record and returns the next one (never edit in place). Unsaved until Save writes them. */
  updateStrings(fn: (current: Readonly<Record<string, unknown>>) => Readonly<Record<string, unknown>>): void;
  /** Change the map files: `fn` gets the current record and returns the next one (never edit in place). The project is revalidated against it. */
  updateMaps(fn: (current: Readonly<Record<string, unknown>>) => Readonly<Record<string, unknown>>): void;
  /** Decoded atlas images by file name (`art/<file>`), as edited. Replaced, never mutated. */
  readonly art: ArtImages;
  /** Provenance records by art file name, as edited. */
  readonly provenance: ProvenanceRecords;
  /** The art and records as last opened or saved; `art/files.ts` compares against it. */
  readonly artBaseline: { readonly art: ArtImages; readonly provenance: ProvenanceRecords };
  /** Open art from disk: replaces images and records and makes them the clean baseline. History is forgotten. */
  setArt(art: ArtImages, provenance?: ProvenanceRecords): void;
  /** Change the images (never edit in place). The playtest is told: it reboots with the new pixels. */
  updateArt(fn: (current: ArtImages) => ArtImages): void;
  /** Change the provenance records (never edit in place). */
  updateProvenance(fn: (current: ProvenanceRecords) => ProvenanceRecords): void;
  /** Record that the current value is on disk. */
  markSaved(): void;
  serialise(): string;
  /** Called after every change. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void;
}

export function createProjectStore(initial: unknown, generators?: readonly string[], initialMaps: Readonly<Record<string, unknown>> = {}): ProjectStore {
  let maps = initialMaps;
  let strings: Readonly<Record<string, unknown>> = {};
  let art: ArtImages = {};
  let provenance: ProvenanceRecords = {};
  let artBaseline = { art, provenance };
  let value: unknown;
  let problems: Problem[] = [];
  // A project stored in an older format is brought up to date as it is opened.
  const open = (stored: unknown) => {
    try {
      set(migrate(stored));
    } catch (error) {
      if (!(error instanceof MigrationError)) throw error;
      value = stored;
      problems = [{ path: 'format', message: error.message }];
    }
  };
  const listeners = new Set<() => void>();

  const notify = () => {
    const errors: unknown[] = [];
    for (const l of [...listeners]) {
      try {
        l();
      } catch (e) {
        errors.push(e);
      }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, `${errors.length} project listeners failed`);
  };
  // Art is not part of the project value, but a change to it must read as a new value: the playtest
  // reboots when `value` changes, and the command stack counts it as its own change while it runs.
  const artChanged = () => {
    setPageAtlases(art);
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) value = { ...value };
  };
  const set = (next: unknown) => {
    problems = validateProject(next, generators, maps);
    value = next;
  };
  open(initial);
  let saved = serialiseProject(value);
  // Map files count as part of what is saved, so painting a tile marks the project unsaved.
  const mapsText = () => serialiseProject(maps);
  let savedMaps = mapsText();
  const stringsText = () => serialiseProject(strings);
  let savedStrings = stringsText();

  return {
    get value() { return value; },
    get problems() { return problems; },
    get valid() { return problems.length === 0; },
    get dirty() { return serialiseProject(value) !== saved || mapsText() !== savedMaps || stringsText() !== savedStrings || changedArtFiles(art, provenance, artBaseline.art, artBaseline.provenance).length > 0; },
    get name() { return projectName(value); },
    project: () => (problems.length === 0 ? (value as Project) : null),
    get maps() { return maps; },
    get strings() { return strings; },
    replace(next, nextMaps = {}, nextStrings = {}) {
      maps = nextMaps;
      strings = nextStrings;
      art = {};
      provenance = {};
      artBaseline = { art, provenance };
      open(next);
      saved = serialiseProject(value);
      savedMaps = mapsText();
      savedStrings = stringsText();
      notify();
    },
    update(fn) {
      set(fn(value));
      notify();
    },
    updateStrings(fn) {
      strings = fn(strings);
      notify();
    },
    updateMaps(fn) {
      maps = fn(maps);
      set(value);
      notify();
    },
    get art() { return art; },
    get provenance() { return provenance; },
    get artBaseline() { return artBaseline; },
    setArt(next, nextProvenance = {}) {
      art = next;
      provenance = nextProvenance;
      artBaseline = { art, provenance };
      artChanged();
      notify();
    },
    updateArt(fn) {
      art = fn(art);
      artChanged();
      notify();
    },
    updateProvenance(fn) {
      provenance = fn(provenance);
      notify();
    },
    markSaved() {
      artBaseline = { art, provenance };
      saved = serialiseProject(value);
      savedMaps = mapsText();
      savedStrings = stringsText();
      notify();
    },
    serialise: () => serialiseProject(value),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

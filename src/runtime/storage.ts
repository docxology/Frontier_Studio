// Saved games in browser storage: slots per project, an autosave, export and import as text.
// Headless on purpose: the storage object (getItem, setItem, removeItem) is passed in, as
// src/settings/store.ts does, so Node tests can drive it. This module decides where saves live
// and what is wrong with them; src/sim/save.ts decides what a save is.
//
// Every failure is a SaveStorageError with a sentence a player can read, or a note passed to
// the caller. A save that cannot be read is never overwritten or removed on its own.

import type { Project } from '../content/project.ts';
import { REVEAL_STAGES } from '../reveal/reveal.ts';
import { SAVE_FORMAT, type SaveData, SaveError, loadGame, saveGame } from '../sim/save.ts';
import type { GameState } from '../sim/state.ts';
import { coverage } from '../world/exploration.ts';

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The slots a project has: an autosave and three the player fills by hand. */
export const SLOTS = ['auto', '1', '2', '3'] as const;
export type SlotId = (typeof SLOTS)[number];

export const KEY_PREFIX = 'frontier-studio.saves.v1.';
/** Version of the stored wrapper around a save (not of the save itself, which is SAVE_FORMAT). */
export const ENVELOPE = 1;
const KIND = 'frontier-studio-save';

export type StorageProblem = 'unavailable' | 'full' | 'corrupt' | 'refused' | 'bad-slot';

export class SaveStorageError extends Error {
  readonly problem: StorageProblem;
  constructor(problem: StorageProblem, message: string) {
    super(message);
    this.name = 'SaveStorageError';
    this.problem = problem;
  }
}

/** Takes a save of version n and returns the same save as version n + 1 (the version field is set by `migrateSave`). */
export type SaveStep = (save: Record<string, unknown>) => Record<string, unknown>;

/** `SAVE_STEPS[i]` upgrades save version `i + 1` to `i + 2`. Empty while SAVE_FORMAT is 1; add one with each change to the save. */
export const SAVE_STEPS: readonly SaveStep[] = [];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const describe = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * A copy of `value` upgraded to `target` (the format the game reads). A value without a usable
 * version is corrupt; a version above `target` or without a step is refused. The original is untouched.
 */
export function migrateSave(value: unknown, steps: readonly SaveStep[] = SAVE_STEPS, target: number = SAVE_FORMAT): Record<string, unknown> {
  const copy: unknown = structuredClone(value);
  if (!isObject(copy)) throw new SaveStorageError('corrupt', 'The save is not an object.');
  const version = copy.format;
  if (!Number.isInteger(version) || (version as number) < 1) throw new SaveStorageError('corrupt', `The save has no usable format number (found ${String(version)}).`);
  if ((version as number) > target) {
    throw new SaveStorageError('refused', `This save is format ${String(version)} but this build reads formats up to ${target}; open it with a newer Frontier Studio. The save is kept as it is.`);
  }
  let current: Record<string, unknown> = copy;
  for (let v = version as number; v < target; v++) {
    const step = steps[v - 1];
    if (!step) throw new SaveStorageError('refused', `No migration from save format ${v} to ${v + 1}, so this save cannot be opened. It is kept as it is.`);
    try {
      current = { ...step(current), format: v + 1 };
    } catch (e) {
      throw new SaveStorageError('refused', `Migrating the save from format ${v} to ${v + 1} failed (${describe(e)}). It is kept as it is.`);
    }
  }
  return current;
}

/** What the slot list shows about one slot. */
export type SlotSummary =
  | { readonly slot: SlotId; readonly state: 'empty' }
  | { readonly slot: SlotId; readonly state: 'saved'; readonly savedAt: number; readonly time: number; readonly coverage: number }
  | { readonly slot: SlotId; readonly state: 'unreadable'; readonly problem: string };

export interface SaveStore {
  /** Why saving is not possible at all; null when it is. */
  unavailable(): string | null;
  list(projectId: string): SlotSummary[];
  /** Save the game into a slot, replacing what is there. A full store keeps the old save and throws. */
  write(slot: SlotId, state: GameState, project: Pick<Project, 'id'>): void;
  /** The save in a slot, migrated to the current format; null when the slot is empty. Throws for a corrupt or unmigratable save and leaves it in place. */
  read(projectId: string, slot: SlotId): SaveData | null;
  remove(projectId: string, slot: SlotId): void;
  /** The slot as text a player can keep in a file. */
  exportSlot(projectId: string, slot: SlotId): string;
  /** Put exported text into a slot. Everything is checked first; on any problem nothing is written. */
  importSlot(projectId: string, slot: SlotId, text: string): void;
}

export interface SaveStoreOptions {
  readonly now?: () => number;
  readonly steps?: readonly SaveStep[];
  readonly target?: number;
}

const keyOf = (projectId: string, slot: SlotId): string => `${KEY_PREFIX}${projectId}.${slot}`;

function checkSlot(slot: string): asserts slot is SlotId {
  if (!(SLOTS as readonly string[]).includes(slot)) throw new SaveStorageError('bad-slot', `'${slot}' is not a save slot; the slots are ${SLOTS.join(', ')}.`);
}

interface Envelope {
  readonly savedAt: number;
  readonly time: number;
  readonly coverage: number;
  readonly save: unknown;
}

/** Parse stored or imported text into its parts, or throw a 'corrupt' error saying what is wrong. */
function parseEnvelope(text: string): Envelope {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new SaveStorageError('corrupt', `The saved text is not valid JSON (${describe(e)}).`);
  }
  if (!isObject(raw) || raw.kind !== KIND) throw new SaveStorageError('corrupt', 'The saved text is not a Frontier Studio save.');
  if (raw.envelope !== ENVELOPE) throw new SaveStorageError('refused', `The save file wrapper is version ${String(raw.envelope)}, but this build reads version ${ENVELOPE}. It is kept as it is.`);
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!num(raw.savedAt) || !num(raw.time) || !num(raw.coverage)) throw new SaveStorageError('corrupt', 'The save lacks its summary (when it was saved, time played, coverage).');
  if (!isObject(raw.save)) throw new SaveStorageError('corrupt', 'The save holds no game data.');
  return { savedAt: raw.savedAt, time: raw.time, coverage: raw.coverage, save: raw.save };
}

/**
 * Open the saves. `open` is called once and may throw (blocked storage); the store then
 * reports itself unavailable and every operation throws a SaveStorageError saying so.
 */
export function createSaveStore(open: () => SaveStorage, options: SaveStoreOptions = {}): SaveStore {
  const now = options.now ?? (() => Date.now());
  const steps = options.steps ?? SAVE_STEPS;
  const target = options.target ?? SAVE_FORMAT;
  let storage: SaveStorage | null = null;
  let why: string | null = null;
  try {
    storage = open();
  } catch (e) {
    why = `Saved games cannot be kept in this browser (${describe(e)}).`;
  }
  const usable = (): SaveStorage => {
    if (!storage) throw new SaveStorageError('unavailable', why ?? 'Saved games cannot be kept in this browser.');
    return storage;
  };
  const fetch = (projectId: string, slot: SlotId): string | null => {
    try {
      return usable().getItem(keyOf(projectId, slot));
    } catch (e) {
      if (e instanceof SaveStorageError) throw e;
      throw new SaveStorageError('unavailable', `Slot ${slot} could not be read (${describe(e)}).`);
    }
  };
  const put = (projectId: string, slot: SlotId, text: string): void => {
    try {
      usable().setItem(keyOf(projectId, slot), text);
    } catch (e) {
      if (e instanceof SaveStorageError) throw e;
      const full = isQuota(e);
      throw new SaveStorageError(
        full ? 'full' : 'unavailable',
        full
          ? `Browser storage is full, so slot ${slot} was not saved. The earlier save in it is untouched. Delete a slot or export one to a file, then try again.`
          : `Slot ${slot} could not be saved (${describe(e)}). The earlier save in it is untouched.`,
      );
    }
  };
  /** Wrap a parse failure with the slot it came from. */
  const parse = (slot: SlotId, text: string): Envelope => {
    try {
      return parseEnvelope(text);
    } catch (e) {
      if (e instanceof SaveStorageError) throw new SaveStorageError(e.problem, `Slot ${slot}: ${e.message}`);
      throw e;
    }
  };
  const migrated = (slot: SlotId, env: Envelope): SaveData => {
    try {
      return migrateSave(env.save, steps, target) as unknown as SaveData;
    } catch (e) {
      if (e instanceof SaveStorageError) throw new SaveStorageError(e.problem, `Slot ${slot}: ${e.message}`);
      throw e;
    }
  };

  return {
    unavailable: () => why,
    list(projectId) {
      usable();
      return SLOTS.map((slot): SlotSummary => {
        const text = fetch(projectId, slot);
        if (text === null) return { slot, state: 'empty' };
        try {
          const env = parse(slot, text);
          return { slot, state: 'saved', savedAt: env.savedAt, time: env.time, coverage: env.coverage };
        } catch (e) {
          if (e instanceof SaveStorageError) return { slot, state: 'unreadable', problem: e.message };
          throw e;
        }
      });
    },
    write(slot, state, project) {
      checkSlot(slot);
      const env = {
        kind: KIND,
        envelope: ENVELOPE,
        savedAt: now(),
        time: state.time,
        coverage: coverage(state.field, REVEAL_STAGES[1].from),
        save: saveGame(state, project),
      };
      put(project.id, slot, JSON.stringify(env));
    },
    read(projectId, slot) {
      checkSlot(slot);
      const text = fetch(projectId, slot);
      if (text === null) return null;
      return migrated(slot, parse(slot, text));
    },
    remove(projectId, slot) {
      checkSlot(slot);
      try {
        usable().removeItem(keyOf(projectId, slot));
      } catch (e) {
        if (e instanceof SaveStorageError) throw e;
        throw new SaveStorageError('unavailable', `Slot ${slot} could not be deleted (${describe(e)}).`);
      }
    },
    exportSlot(projectId, slot) {
      checkSlot(slot);
      const text = fetch(projectId, slot);
      if (text === null) throw new SaveStorageError('corrupt', `Slot ${slot} is empty, so there is nothing to export.`);
      parse(slot, text);
      return text;
    },
    importSlot(projectId, slot, text) {
      checkSlot(slot);
      const env = parse(slot, text);
      const save = migrated(slot, env);
      if (save.projectId !== projectId) {
        throw new SaveStorageError('refused', `This save was made for project '${String(save.projectId)}', but the open project is '${projectId}'. Nothing was imported.`);
      }
      put(projectId, slot, text);
    },
  };
}

function isQuota(e: unknown): boolean {
  if (!(e instanceof Error)) return false;
  const code = (e as { code?: unknown }).code;
  return /quota/i.test(e.name) || code === 22 || code === 1014;
}

// Autosave ---------------------------------------------------------------------------------

/** Seconds of play between autosaves. */
export const AUTOSAVE_SECONDS = 30;

export interface Autosave {
  /** Count `dt` seconds of play; saves when the interval has passed. */
  tick(game: { project: Project; state: GameState }, dt: number): void;
  /** Save now (the page is being hidden, or the game is about to be replaced). Skips when nothing changed. */
  flush(game: { project: Project; state: GameState } | null): void;
  /** A game rebuilt from the autosave for this project; the given one when there is none or it cannot be used (a note is reported). */
  resume(game: { project: Project; state: GameState }): GameState;
}

/**
 * Autosave into the 'auto' slot. `report` receives each distinct problem once, so a full store
 * or a refused autosave is shown to the player and does not repeat every thirty seconds.
 */
export function createAutosave(store: SaveStore, report: (message: string) => void, interval: number = AUTOSAVE_SECONDS): Autosave {
  const told = new Set<string>();
  const tell = (message: string) => {
    if (told.has(message)) return;
    told.add(message);
    report(message);
  };
  let owed = 0;
  let lastTime = -1;
  let lastState: GameState | null = null;
  // An autosave that could not be read is kept: autosaving pauses until it is deleted or readable.
  let held = false;
  const save = (game: { project: Project; state: GameState }) => {
    if (held) {
      try {
        store.read(game.project.id, 'auto');
        held = false;
      } catch {
        return; // still unreadable; the player was told when it was found

      }
    }
    if (game.state === lastState && game.state.time === lastTime) return;
    try {
      store.write('auto', game.state, game.project);
      lastState = game.state;
      lastTime = game.state.time;
    } catch (e) {
      tell(e instanceof Error ? e.message : String(e));
    }
  };
  return {
    tick(game, dt) {
      owed += dt;
      if (owed < interval) return;
      owed = 0;
      save(game);
    },
    flush(game) {
      if (game) save(game);
    },
    resume(game) {
      owed = 0;
      const blocked = store.unavailable();
      if (blocked) {
        tell(blocked + ' Progress will not be autosaved.');
        return game.state;
      }
      let data: SaveData | null;
      try {
        data = store.read(game.project.id, 'auto');
      } catch (e) {
        held = true;
        tell(`The autosave was not used and is kept as it is; autosaving is paused until it is deleted. ${describe(e)}`);
        return game.state;
      }
      if (data === null) return game.state;
      try {
        const state = loadGame(data, game.project, game.state.map, game.state.tuning);
        lastState = state;
        lastTime = state.time;
        return state;
      } catch (e) {
        if (e instanceof SaveError) tell(`The autosave was not used. ${e.message} It is kept; the next autosave will replace it.`);
        else throw e;
        return game.state;
      }
    },
  };
}

// Undo and redo for the studio. Every editor changes the project through a command: a label
// and a pair of pure functions, `apply` and `revert`, each taking the target value and
// returning the next one (never editing in place). The stack runs commands on the project
// store, groups several into one undo step, bounds its history, and forgets everything when
// another project is opened. Headless on purpose (no browser globals).

import type { ProjectStore } from './store.ts';

/** What a command changes: the project value (the default), one named map file, one art image or one art provenance record (by file name; a missing one is `undefined`). */
export type CommandTarget = 'project' | { readonly map: string } | { readonly art: string } | { readonly provenance: string };

export interface Command {
  /** Shown on the Undo and Redo buttons, e.g. "Paint 12 tiles". */
  readonly label: string;
  readonly target?: CommandTarget;
  apply(value: unknown): unknown;
  revert(value: unknown): unknown;
}

export interface CommandStack {
  /** Apply a command to the store and remember it. Clears the redo history. */
  run(command: Command): void;
  undo(): boolean;
  redo(): boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Label of the step `undo` would take back, or null. */
  readonly undoLabel: string | null;
  /** Label of the step `redo` would apply again, or null. */
  readonly redoLabel: string | null;
  /** Start a group: commands run until the matching `end` are one undo step. Groups may nest. */
  begin(label: string): void;
  end(): void;
  /** Run `body` as one group, closing the group even when it throws. */
  group<T>(label: string, body: () => T): T;
  /** Forget all history. */
  clear(): void;
  /** Called when the history or its labels change. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void;
}

export interface CommandStackOptions {
  /** Most undo steps kept; the oldest is dropped first. Default 200. */
  readonly limit?: number;
}

export const DEFAULT_HISTORY_LIMIT = 200;

interface Step {
  readonly label: string;
  readonly commands: readonly Command[];
}

export function createCommandStack(store: ProjectStore, options: CommandStackOptions = {}): CommandStack {
  const limit = options.limit ?? DEFAULT_HISTORY_LIMIT;
  if (!Number.isInteger(limit) || limit < 1) throw new Error(`The history limit must be a whole number of at least 1, not ${String(limit)}.`);

  let undos: Step[] = [];
  let redos: Step[] = [];
  const open: { label: string; commands: Command[] }[] = [];
  const listeners = new Set<() => void>();
  // The value and maps this stack last left in the store; any other change is another
  // project being opened, which empties the history.
  let seenValue = store.value;
  let seenMaps = store.maps;
  let busy = false;

  const tell = () => {
    for (const l of [...listeners]) l();
  };

  const change = (command: Command, direction: 'apply' | 'revert') => {
    const target = command.target ?? 'project';
    busy = true;
    try {
      if (target === 'project') {
        store.update(current => command[direction](current));
      } else if ('art' in target) {
        store.updateArt(current => keyed(current, target.art, command[direction](current[target.art])));
      } else if ('provenance' in target) {
        store.updateProvenance(current => keyed(current, target.provenance, command[direction](current[target.provenance])));
      } else {
        store.updateMaps(current => {
          if (!Object.hasOwn(current, target.map)) throw new Error(`"${command.label}" targets the map file '${target.map}', which is not open.`);
          return { ...current, [target.map]: command[direction](current[target.map]) };
        });
      }
    } finally {
      busy = false;
      seenValue = store.value;
      seenMaps = store.maps;
    }
  };

  const forget = () => {
    const had = undos.length > 0 || redos.length > 0 || open.length > 0;
    undos = [];
    redos = [];
    open.length = 0;
    if (had) tell();
  };

  store.subscribe(() => {
    if (busy) return;
    if (store.value !== seenValue || store.maps !== seenMaps) {
      seenValue = store.value;
      seenMaps = store.maps;
      forget();
    }
  });

  const push = (step: Step) => {
    undos.push(step);
    if (undos.length > limit) undos.splice(0, undos.length - limit);
    redos = [];
  };

  const stack: CommandStack = {
    run(command) {
      change(command, 'apply');
      const group = open[open.length - 1];
      if (group) group.commands.push(command);
      else push({ label: command.label, commands: [command] });
      tell();
    },
    undo() {
      if (open.length > 0) throw new Error(`Cannot undo inside the open group "${open[open.length - 1]!.label}"; end it first.`);
      const step = undos[undos.length - 1];
      if (!step) return false;
      for (let i = step.commands.length - 1; i >= 0; i--) change(step.commands[i]!, 'revert');
      undos.pop();
      redos.push(step);
      tell();
      return true;
    },
    redo() {
      if (open.length > 0) throw new Error(`Cannot redo inside the open group "${open[open.length - 1]!.label}"; end it first.`);
      const step = redos[redos.length - 1];
      if (!step) return false;
      for (const command of step.commands) change(command, 'apply');
      redos.pop();
      undos.push(step);
      tell();
      return true;
    },
    get canUndo() { return undos.length > 0; },
    get canRedo() { return redos.length > 0; },
    get undoLabel() { return undos[undos.length - 1]?.label ?? null; },
    get redoLabel() { return redos[redos.length - 1]?.label ?? null; },
    begin(label) {
      open.push({ label, commands: [] });
    },
    end() {
      const group = open.pop();
      if (!group) throw new Error('end() was called with no open group.');
      if (group.commands.length === 0) return;
      const outer = open[open.length - 1];
      if (outer) outer.commands.push(...group.commands);
      else {
        push({ label: group.label, commands: group.commands });
        tell();
      }
    },
    group(label, body) {
      stack.begin(label);
      try {
        return body();
      } finally {
        stack.end();
      }
    },
    clear: forget,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  return stack;
}

/** A copy of `record` with `key` set to `next`, or without it when `next` is undefined. */
function keyed<V>(record: Readonly<Record<string, V>>, key: string, next: unknown): Readonly<Record<string, V>> {
  const out = { ...record };
  if (next === undefined) delete out[key];
  else out[key] = next as V;
  return out;
}

const stacks = new WeakMap<ProjectStore, CommandStack>();

/** The one command stack of a store, created on first use. Editors and the shell share it this way. */
export function commandsFor(store: ProjectStore): CommandStack {
  let stack = stacks.get(store);
  if (!stack) {
    stack = createCommandStack(store);
    stacks.set(store, stack);
  }
  return stack;
}

// Generic builders ---------------------------------------------------------------------

export type Path = readonly (string | number)[];

const show = (path: Path) => (path.length === 0 ? '(root)' : path.map(String).join('.'));

const isContainer = (v: unknown): v is Record<string, unknown> | unknown[] => typeof v === 'object' && v !== null;

/** Read the value at `path`; throws a sentence naming the first missing step. */
export function getAt(root: unknown, path: Path): unknown {
  let at = root;
  for (let i = 0; i < path.length; i++) {
    if (!isContainer(at) || !Object.hasOwn(at, path[i]!)) throw new Error(`There is nothing at '${show(path.slice(0, i + 1))}'.`);
    at = (at as Record<string | number, unknown>)[path[i]!];
  }
  return at;
}

const has = (root: unknown, path: Path): boolean => {
  try {
    getAt(root, path);
    return true;
  } catch {
    return false;
  }
};

const copy = (v: Record<string, unknown> | unknown[]) => (Array.isArray(v) ? v.slice() : { ...v });

/**
 * A copy of `root` with `next` at `path` (`remove` deletes the key or list item instead).
 * Only the objects along the path are copied; the rest is shared. The parent must exist.
 */
export function updateAt(root: unknown, path: Path, next: unknown, remove = false): unknown {
  if (path.length === 0) {
    if (remove) throw new Error('The root cannot be removed.');
    return next;
  }
  if (!isContainer(root)) throw new Error(`There is nothing at '${show(path)}' to change: its parent is not an object or a list.`);
  const key = path[0]!;
  const rest = path.slice(1);
  const out = copy(root) as Record<string | number, unknown>;
  if (rest.length === 0) {
    if (remove) delete out[key];
    else out[key] = next;
    return out;
  }
  if (!Object.hasOwn(root, key)) throw new Error(`There is nothing at '${key}' on the way to '${show(path)}'.`);
  out[key] = updateAt(out[key], rest, next, remove);
  return out;
}

/** Set the value at `path`. Setting a key that did not exist adds it; undo removes it again. */
export function setValueCommand(label: string, path: Path, value: unknown, target?: CommandTarget): Command {
  // What apply replaced, noted each time it runs so redo after undo stays right.
  let before: { had: boolean; value: unknown } = { had: false, value: undefined };
  return {
    label,
    ...(target ? { target } : {}),
    apply(current) {
      const had = has(current, path);
      before = { had, value: had ? getAt(current, path) : undefined };
      return updateAt(current, path, value);
    },
    revert(current) {
      return before.had ? updateAt(current, path, before.value) : updateAt(current, path, undefined, true);
    },
  };
}

function listAt(root: unknown, path: Path): unknown[] {
  const list = getAt(root, path);
  if (!Array.isArray(list)) throw new Error(`'${show(path)}' is not a list.`);
  return list;
}

/** Insert `item` into the list at `path`, before position `index` (default: the end). */
export function insertItemCommand(label: string, path: Path, item: unknown, index?: number, target?: CommandTarget): Command {
  let at = -1;
  return {
    label,
    ...(target ? { target } : {}),
    apply(current) {
      const list = listAt(current, path);
      at = index ?? list.length;
      if (!Number.isInteger(at) || at < 0 || at > list.length) throw new Error(`Cannot insert at position ${String(at)} of '${show(path)}', which has ${list.length} items.`);
      return updateAt(current, path, [...list.slice(0, at), item, ...list.slice(at)]);
    },
    revert(current) {
      const list = listAt(current, path);
      return updateAt(current, path, [...list.slice(0, at), ...list.slice(at + 1)]);
    },
  };
}

/** Remove the item at position `index` of the list at `path`. */
export function removeItemCommand(label: string, path: Path, index: number, target?: CommandTarget): Command {
  let removed: unknown;
  return {
    label,
    ...(target ? { target } : {}),
    apply(current) {
      const list = listAt(current, path);
      if (!Number.isInteger(index) || index < 0 || index >= list.length) throw new Error(`Cannot remove position ${String(index)} of '${show(path)}', which has ${list.length} items.`);
      removed = list[index];
      return updateAt(current, path, [...list.slice(0, index), ...list.slice(index + 1)]);
    },
    revert(current) {
      const list = listAt(current, path);
      return updateAt(current, path, [...list.slice(0, index), removed, ...list.slice(index)]);
    },
  };
}

// Keys ---------------------------------------------------------------------------------

export interface KeyLike {
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

/** Which history action a key press asks for: Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z or Ctrl+Y redo. */
export function historyKey(e: KeyLike): 'undo' | 'redo' | null {
  if (e.altKey) return null;
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return null;
  if (e.code === 'KeyZ') return e.shiftKey ? 'redo' : 'undo';
  if (e.code === 'KeyY' && e.ctrlKey && !e.metaKey && !e.shiftKey) return 'redo';
  return null;
}

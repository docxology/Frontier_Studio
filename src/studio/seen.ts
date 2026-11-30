// What the workshops have seen happen in this page, for the guide to read: a walk recorded and replayed in the Playtest, and the kinds of
// export written from the Export workshop. These are events, not parts of the project, so no project value holds them; a small log keyed
// by the store carries them. Headless on purpose (no browser globals), so the guide's checks and their tests run in Node.

import type { ProjectStore } from './store.ts';

/** A walk the Playtest recorded and replayed: how many steps it had and whether the replay ended in the digest the recording stores. */
export interface RecordedWalk {
  readonly steps: number;
  readonly matched: boolean;
}

/** What has been seen so far in this page. */
export interface Seen {
  /** The last recording replayed, or null before any. */
  readonly recording: RecordedWalk | null;
  /** The kinds of export written from the saved project (`standalone`, `desktop`, `site`), in the order written. */
  readonly exported: readonly string[];
}

export interface SeenLog {
  /** The Playtest replayed a recording it just made, or one the person loaded. */
  recorded(walk: RecordedWalk): void;
  /** The Export workshop wrote a kind of export from the saved project. */
  exportWritten(kind: string): void;
  snapshot(): Seen;
}

const logs = new WeakMap<ProjectStore, SeenLog>();

/** The one log of a store, created on first use. A change to the project after an export clears the exports, because the written files no longer match it. */
export function seenFor(store: ProjectStore): SeenLog {
  let log = logs.get(store);
  if (!log) {
    let recording: RecordedWalk | null = null;
    let exported: string[] = [];
    let saved = !store.dirty;
    store.subscribe(() => {
      if (store.dirty && saved) exported = [];
      saved = !store.dirty;
    });
    log = {
      recorded(walk) { recording = walk; },
      exportWritten(kind) { if (!exported.includes(kind)) exported = [...exported, kind]; },
      snapshot: () => ({ recording, exported }),
    };
    logs.set(store, log);
  }
  return log;
}

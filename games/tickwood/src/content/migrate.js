// Opening an older project: a chain of steps, each taking a project from one
// format version to the next. The original value is never changed.

import { PROJECT_FORMAT } from './project.js';

/** Takes a project of version n and returns the same project as version n + 1 (the version field is set by `migrate`). */
                                                                                 

/**
 * Version 1 to 2: worlds may be authored from map files, and projects list tilesets.
 * A version-1 world is a generated one and stays exactly that; the project gains an empty
 * tileset list (generated worlds use the built-in tile kinds).
 */
const toFormat2       = project => ({ ...project, tilesets: [] });

/** `STEPS[i]` upgrades version `i + 1` to `i + 2`. Add a step with each format change, and raise PROJECT_FORMAT. */
export const STEPS                  = [toFormat2];

export class MigrationError extends Error {
  constructor(message        ) {
    super(message);
    this.name = 'MigrationError';
  }
}

/** The newest version a chain reaches. */
export const latestVersion = (steps                  = STEPS)         => 1 + steps.length;

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * A copy of `value` upgraded to the newest version. Values that are not projects, or
 * that carry no usable version, come back as an unchanged copy for `validateProject`
 * to describe. A version newer than the chain knows throws a `MigrationError`.
 */
export function migrate(value         , steps                  = STEPS)          {
  const copy          = structuredClone(value);
  if (!isObject(copy)) return copy;
  const latest = latestVersion(steps);
  let version = copy.format;
  if (!Number.isInteger(version) || (version          ) < 1) return copy;
  if ((version          ) > latest) {
    throw new MigrationError(`this project is format ${String(version)} but this build understands formats up to ${latest}; open it with a newer Frontier Studio`);
  }
  let current                          = copy;
  for (let v = version          ; v < latest; v++) {
    const step = steps[v - 1];
    if (!step) throw new MigrationError(`no migration from format ${v} to ${v + 1}`);
    current = { ...step(current), format: v + 1 };
  }
  return current;
}

// The shipped chain must end at the format the validator expects.
if (latestVersion() !== PROJECT_FORMAT) throw new Error(`src/content/migrate.ts: the chain ends at format ${latestVersion()} but PROJECT_FORMAT is ${PROJECT_FORMAT}`);

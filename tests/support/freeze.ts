// A read-only view of a game state, for the test that holds the single-writer rule (tests/single-writer.test.ts):
// only the simulation writes the state, so a view, an overlay, a menu or the heads-up display drawn from this
// value must never throw. Every object reached through it is wrapped the same way, so a write at any depth
// (an assignment, a delete, an array push, a typed array element or `fill`, a Set or Map change) throws a
// TypeError that names the property. `Object.freeze` cannot do this: it leaves typed arrays writable.

const MUTATORS: ReadonlySet<string | symbol> = new Set([
  // Array and typed array
  'push', 'pop', 'shift', 'unshift', 'splice', 'sort', 'reverse', 'fill', 'copyWithin', 'set',
  // Set and Map
  'add', 'delete', 'clear',
]);

/** Typed arrays, Sets and Maps need their own object as `this`, so their methods are bound to it. */
const needsOwnThis = (value: object): boolean => ArrayBuffer.isView(value) || value instanceof Set || value instanceof Map || value instanceof Date;

export class FrozenWriteError extends TypeError {
  constructor(what: string) {
    super(`the game state is frozen and a view wrote to it: ${what}`);
    this.name = 'FrozenWriteError';
  }
}

const wrapped = new WeakMap<object, object>();

const refuse = (what: string): never => {
  throw new FrozenWriteError(what);
};

/**
 * `value` seen through a proxy that refuses every write at every depth. The same input always gives the same proxy, so
 * identity comparisons and caches keyed by object behave as they do on the real state. A typed array's `buffer` is
 * handed out as it is, because a typed array cannot be built over a proxy of one.
 */
export function frozen<T extends object>(value: T): T {
  const seen = wrapped.get(value);
  if (seen) return seen as T;
  const proxy = new Proxy(value, {
    get(target, prop) {
      const got = Reflect.get(target, prop, target);
      const own = Reflect.getOwnPropertyDescriptor(target, prop);
      // A property that is neither writable nor configurable must be answered with its own value.
      if (own && own.configurable === false && own.writable === false) return got;
      if (typeof got === 'function') {
        if (MUTATORS.has(prop)) {
          if (Array.isArray(target) || needsOwnThis(target)) return (..._args: unknown[]) => refuse(`${String(prop)}() on ${Array.isArray(target) ? 'an array' : target.constructor.name}`);
        }
        return needsOwnThis(target) ? got.bind(target) : got;
      }
      if (got !== null && typeof got === 'object' && !(got instanceof ArrayBuffer) && !(got instanceof SharedArrayBuffer)) return frozen(got);
      return got;
    },
    set: (_target, prop) => refuse(`assignment to ${String(prop)}`),
    defineProperty: (_target, prop) => refuse(`defineProperty ${String(prop)}`),
    deleteProperty: (_target, prop) => refuse(`delete ${String(prop)}`),
    setPrototypeOf: () => refuse('setPrototypeOf'),
  });
  wrapped.set(value, proxy);
  return proxy as T;
}

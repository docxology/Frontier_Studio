// Runs one tick of the loop so that an error stops the loop once instead of every frame.

export interface LoopGuard {
  readonly stopped: boolean;
  /** Run the tick unless stopped. A throw stops the guard and goes to onError exactly once. */
  run(tick: () => void): void;
  resume(): void;
}

export function createLoopGuard(onError: (error: unknown) => void): LoopGuard {
  let stopped = false;
  return {
    get stopped() { return stopped; },
    run(tick) {
      if (stopped) return;
      try {
        tick();
      } catch (error) {
        stopped = true;
        onError(error);
      }
    },
    resume() { stopped = false; },
  };
}

// Runs one tick of the loop so that an error stops the loop once instead of every frame.

                            
                            
                                                                                               
                              
                 
 

export function createLoopGuard(onError                          )            {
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

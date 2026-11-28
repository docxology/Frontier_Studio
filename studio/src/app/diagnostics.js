// Diagnostics: a bounded list of everything that went wrong in the page after boot, the
// global handlers that fill it, and the panel that shows it. The store and the handlers
// are plain code (testable in Node); only mountDiagnosticsPanel touches the DOM.

                                                              

                             
                        
                           
                         
                                    
 

                              
                                                               
                                               
                                
                
                                                                                    
                                              
 

function describe(error         )                                     {
  if (error instanceof Error) return { message: error.message, stack: error.stack ?? '' };
  return { message: String(error), stack: '' };
}

export function createDiagnostics(limit = 50, now               = Date.now)              {
  if (!Number.isInteger(limit) || limit < 1) throw new Error('The diagnostics limit must be a positive whole number.');
  let items               = [];
  const listeners = new Set            ();
  const notify = () => { for (const l of [...listeners]) l(); };
  return {
    record(error, source) {
      const entry             = { time: now(), ...describe(error), source };
      items = [...items, entry].slice(-limit);
      notify();
      return entry;
    },
    list: () => items,
    clear() { items = []; notify(); },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** The part of `window` the handlers need. */
                              
                                                                                                      
                                                                                                  
 

/** Record every uncaught error and unhandled rejection; `onRecord` runs after each. */
export function installGlobalHandlers(target             , diagnostics             , onRecord                              = () => {})       {
  target.addEventListener('error', (e) => onRecord(diagnostics.record(e.error ?? e.message ?? 'Unknown error', 'error')));
  target.addEventListener('unhandledrejection', (e) => onRecord(diagnostics.record(e.reason, 'unhandledrejection')));
}

/** Fill `host` with a live list of the diagnostics: time, message and stack. */
export function mountDiagnosticsPanel(host             , diagnostics             )       {
  const title = document.createElement('h2');
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.textContent = 'Clear';
  clear.addEventListener('click', () => diagnostics.clear());
  const list = document.createElement('ol');
  host.append(title, clear, list);
  const render = () => {
    const items = diagnostics.list();
    host.hidden = items.length === 0;
    title.textContent = `Errors (${items.length})`;
    list.replaceChildren(...items.map((d) => {
      const li = document.createElement('li');
      const head = document.createElement('strong');
      head.textContent = `${new Date(d.time).toLocaleTimeString()} (${d.source}) ${d.message}`;
      const stack = document.createElement('pre');
      stack.textContent = d.stack;
      li.append(head, stack);
      return li;
    }));
  };
  diagnostics.subscribe(render);
  render();
}

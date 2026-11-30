// What the workshops have seen happen in this page, for the guide to read: a walk recorded and replayed in the Playtest, and the kinds of
// export written from the Export workshop. These are events, not parts of the project, so no project value holds them; a small log keyed
// by the store carries them. Headless on purpose (no browser globals), so the guide's checks and their tests run in Node.

                                               

/** A walk the Playtest recorded and replayed: how many steps it had and whether the replay ended in the digest the recording stores. */
                               
                         
                            
 

/** What has been seen so far in this page. */
                       
                                                         
                                          
                                                                                                                    
                                       
 

                          
                                                                                  
                                     
                                                                           
                                    
                   
 

const logs = new WeakMap                       ();

/** The one log of a store, created on first use. A change to the project after an export clears the exports, because the written files no longer match it. */
export function seenFor(store              )          {
  let log = logs.get(store);
  if (!log) {
    let recording                      = null;
    let exported           = [];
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

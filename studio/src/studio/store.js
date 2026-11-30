// The open project: one value, its validation problems, a dirty flag, and subscribers.
// Headless on purpose (no browser globals) so tests can drive it in Node. A project is
// held as plain data and treated as immutable: change it by handing `update` a new value.

import { MigrationError, migrate } from '../content/migrate.js';
import {                             validateProject } from '../content/project.js';
import { setPageAtlases } from '../runtime/boot.js';
import {                                         changedArtFiles } from './art/files.js';

/** Text form of a project file. Two-space JSON with a final newline, so diffs stay small. */
export function serialiseProject(value         )         {
  const text = JSON.stringify(value, null, 2);
  if (text === undefined) throw new Error('This value cannot be written as a project: it has no JSON form.');
  return `${text}\n`;
}

/** Read project text. Throws a sentence when the text is not JSON; validation is the store's job. */
export function parseProject(text        )          {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`The file is not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** The name to show for a project, even when it is invalid. */
export function projectName(value         )         {
  const name = typeof value === 'object' && value !== null ? (value                      ).name : undefined;
  return typeof name === 'string' && name !== '' ? name : '(unnamed project)';
}

                               
                                                                                           
                          
                                        
                          
                                                                        
                          
                        
                                                           
                            
                                                                                                          
                                                   
                                                                                                                           
                                                                                                                       
                                                                                                                                                   
                                                      
                                                                                                        
                                                  
                                                                                                                                                                                         
                                                                                                             
                                                                                                                                                  
                                                                                                          
                                                                                              
                          
                                                        
                                         
                                                                                         
                                                                                            
                                                                                                                 
                                                               
                                                                                                       
                                                         
                                                             
                                                                                
                                                  
                    
                      
                                                                            
                                              
 

export function createProjectStore(initial         , generators                    , initialMaps                                    = {})               {
  let maps = initialMaps;
  let strings                                    = {};
  let art            = {};
  let provenance                    = {};
  let artBaseline = { art, provenance };
  let value         ;
  let problems            = [];
  // A project stored in an older format is brought up to date as it is opened.
  const open = (stored         ) => {
    try {
      set(migrate(stored));
    } catch (error) {
      if (!(error instanceof MigrationError)) throw error;
      value = stored;
      problems = [{ path: 'format', message: error.message }];
    }
  };
  const listeners = new Set            ();

  const notify = () => {
    const errors            = [];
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
  const set = (next         ) => {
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
    project: () => (problems.length === 0 ? (value           ) : null),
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

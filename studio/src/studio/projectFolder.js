// A project folder as plain data: which files a project needs, how to assemble the project and its
// map files from the texts read out of a folder, and which files a Save has to write. Headless on
// purpose (no browser globals); src/studio/folder.ts does the reading and writing.

import { languageNames } from '../content/strings.js';
import { atlasNames, mapNames } from '../runtime/boot.js';
                                                  
import {                         PROVENANCE_FIELDS, artFilesToSave } from './art/files.js';
import { parseProject, serialiseProject } from './store.js';

                           
                                                                                                  
                        
                        
 

export const PROJECT_FILE = 'project.json';
export const mapFilePath = (name        )         => `maps/${name}.json`;
export const artFilePath = (file        )         => `art/${file}`;
export const stringFilePath = (code        )         => `strings/${code}.json`;

/** The string tables a stored project lists (`languages.others`), as the files to read beside `project.json`. */
export const neededStringPaths = (stored         )           => languageNames(stored).map(stringFilePath);

/** The string tables of a folder by language code, parsed, from the texts read: a listed table that was not found is left out (validation says so); one that is not JSON throws a sentence. */
export function assembleStrings(stored         , files                     )                          {
  const byPath = new Map(files.map(f => [f.path, f.text]));
  const tables                          = {};
  for (const code of languageNames(stored)) {
    const path = stringFilePath(code);
    const text = byPath.get(path);
    if (text === undefined) continue;
    try {
      tables[code] = JSON.parse(text);
    } catch (error) {
      throw new Error(`${path} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return tables;
}

/** A directory input names every file with the folder first (`my-game/project.json`); this drops that first part. */
export function stripRoot(path        )         {
  const slash = path.indexOf('/');
  return slash < 0 ? path : path.slice(slash + 1);
}

/** The map files and art images a stored project refers to, beside its `project.json`. */
export function neededPaths(stored         )                                                                        {
  return { maps: mapNames(stored).map(mapFilePath), art: atlasNames(stored).map(artFilePath) };
}

                            
                                  
                           
                                                               
                                         
                                                                                                       
                                      
 

/** The project and its map files from the texts of a folder. Throws a sentence when `project.json` is missing or any file is not JSON. */
export function assembleProject(files                     )            {
  const byPath = new Map(files.map(f => [f.path, f.text]));
  const projectText = byPath.get(PROJECT_FILE);
  if (projectText === undefined) throw new Error(`The folder has no ${PROJECT_FILE} at its top level. Choose the folder that contains it.`);
  let stored         ;
  try {
    stored = parseProject(projectText);
  } catch (error) {
    throw new Error(`${PROJECT_FILE}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const maps                          = {};
  const missing           = [];
  for (const name of mapNames(stored)) {
    const path = mapFilePath(name);
    const text = byPath.get(path);
    if (text === undefined) {
      missing.push(path);
      continue;
    }
    try {
      maps[name] = JSON.parse(text);
    } catch (error) {
      throw new Error(`${path} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { stored, maps, missing };
}

/** What a project's files said when they were opened or last saved, in the text form Save writes. */
                           
                           
                                                  
                                                                                      
                                                      
 

export function snapshotOf(value         , maps                                   , strings                                    = {})           {
  const text = (files                                   ) => Object.fromEntries(Object.entries(files).map(([name, file]) => [name, serialiseProject(file)]));
  return { project: serialiseProject(value), maps: text(maps), strings: text(strings) };
}

                           
                                                                                          
                                       
                                                                                                      
                                   
 

/** Which files a Save has to write: only those that differ from what was opened or last saved. Formatting alone never counts. */
export function planSave(base          , value         , maps                                   , strings                                    = {})           {
  const listed = mapNames(value);
  const writes             = [];
  for (const name of listed) {
    if (!Object.hasOwn(maps, name)) continue;
    const text = serialiseProject(maps[name]);
    if (base.maps[name] !== text) writes.push({ path: mapFilePath(name), text });
  }
  // A string table the project carries is written back as it is; it only differs from the snapshot when something changed it.
  for (const code of Object.keys(strings)) {
    const text = serialiseProject(strings[code]);
    if (base.strings?.[code] !== text) writes.push({ path: stringFilePath(code), text });
  }
  const project = serialiseProject(value);
  if (project !== base.project) writes.push({ path: PROJECT_FILE, text: project });
  return { writes, left: Object.keys(base.maps).filter(name => !listed.includes(name)).map(mapFilePath) };
}

// ---- Art: the images a project's tilesets name and art/PROVENANCE.json ----

export const PROVENANCE_PATH = artFilePath('PROVENANCE.json');

/** A file of a project folder that may hold bytes (a PNG) or text (JSON). Exactly one of the two is set. */
                             
                        
                         
                              
 

/** Every art path a project needs: `art/<file>` for each tileset atlas, then `art/PROVENANCE.json`. */
export function neededArtPaths(stored         )           {
  return [...atlasNames(stored).map(artFilePath), PROVENANCE_PATH];
}

/** The records of an `art/PROVENANCE.json` text, by file name. Throws a sentence when the text is not that format. Fields that are not text are read as empty, so the art workshop names them. */
export function parseProvenance(text        )                    {
  let parsed         ;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${PROVENANCE_PATH} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const files = typeof parsed === 'object' && parsed !== null ? (parsed                       ).files : undefined;
  if (typeof files !== 'object' || files === null || Array.isArray(files)) throw new Error(`${PROVENANCE_PATH} has no "files" object listing each image with its origin, author and terms.`);
  const out                                                                    = {};
  for (const [file, record] of Object.entries(files)) {
    const r = typeof record === 'object' && record !== null ? (record                           ) : {};
    const text = (field                                    ) => (typeof r[field] === 'string' ? (r[field]          ) : '');
    out[file] = { origin: text('origin'), author: text('author'), terms: text('terms') };
  }
  return out;
}

                            
                                              
                                         
                                                                                      
                                    
 

/** The art of a project folder: each atlas image decoded by `decode` and the provenance records. Anything missing or unreadable is a note and the project still opens, drawn with procedural textures where an image is absent. */
export async function assembleArt(stored         , files                       , decode                                            )                     {
  const byPath = new Map(files.map(f => [f.path, f]));
  const images                             = {};
  const notes           = [];
  for (const file of atlasNames(stored)) {
    const path = artFilePath(file);
    const found = byPath.get(path);
    if (found?.bytes === undefined) {
      notes.push(`${path} is not in the folder`);
      continue;
    }
    try {
      images[file] = await decode(found.bytes);
    } catch (error) {
      notes.push(`${path} could not be decoded (${error instanceof Error ? error.message : String(error)})`);
    }
  }
  let provenance                    = {};
  const record = byPath.get(PROVENANCE_PATH);
  if (record?.text === undefined) notes.push(`${PROVENANCE_PATH} is not in the folder`);
  else {
    try {
      provenance = parseProvenance(record.text);
    } catch (error) {
      notes.push(error instanceof Error ? error.message : String(error));
    }
    for (const file of Object.keys(images)) if (!Object.hasOwn(provenance, file)) notes.push(`${PROVENANCE_PATH} has no record for ${file}`);
  }
  return { images, provenance, notes };
}

/** Partly transparent pixels (alpha neither 0 nor 255) in an image: a canvas stores colour premultiplied, so writing them as PNG could shift their colour. Returns how many, with the first position. */
export function partialAlpha(image            )                                                            {
  let count = 0;
  let first                                  = null;
  for (let i = 3; i < image.data.length; i += 4) {
    const a = image.data[i] ;
    if (a === 0 || a === 255) continue;
    count++;
    first ??= { x: ((i - 3) / 4) % image.width, y: Math.floor((i - 3) / 4 / image.width) };
  }
  return { count, first };
}

                              
                                                                                                                                           
                                         
                                                                                                                                  
                                  
 

/** What a Save writes for art. `encode` turns an image into PNG bytes (the browser's canvas in the page). The art is refused as a whole when any changed file lacks origin, author or terms, or holds partly transparent pixels, so a PNG is never written without its record or in altered colours. */
export async function planArtSave(store                                      , encode                                            )                       {
  const plan = artFilesToSave(store);
  if (plan.files.length === 0) return { writes: [], refused: null };
  const reasons           = [];
  for (const f of plan.files) if (f.missing.length > 0) reasons.push(`${f.file} lacks ${f.missing.join(', ')}`);
  for (const f of plan.files) {
    if (!f.image) continue;
    const { count, first } = partialAlpha(f.image);
    if (count > 0) reasons.push(`${f.file} has ${count} partly transparent pixel${count === 1 ? '' : 's'} (the first at ${first .x},${first .y}); the PNG writer would change their colour, so make each pixel fully opaque or fully clear`);
  }
  if (reasons.length > 0) return { writes: [], refused: `The art was not saved: ${reasons.join('; ')}.` };
  const writes               = [];
  for (const f of plan.files) if (f.image) writes.push({ path: artFilePath(f.file), bytes: await encode(f.image) });
  writes.push({ path: PROVENANCE_PATH, text: plan.provenanceText });
  return { writes, refused: null };
}

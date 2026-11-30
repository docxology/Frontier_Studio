// The Export workshop's model: what the studio's local server (tools/studio-api.mjs) is asked, what it answers, and how the
// answer is shown. Headless on purpose (the page passes in `fetch`), so a Node test wires it to the real routes. The server
// does the exporting with the command line's own tools; nothing here builds a byte of an export.

import {             NO_SERVER, callStudio } from '../local.js';

/** The kinds of export, in the order the page offers them. */
export const EXPORT_KINDS = ['standalone', 'desktop', 'site']         ;
                                                       

                           
                         
                          
                         
 

/** What each kind is, in the words the page uses. The folders they go to come from the server (`Check.destinations`). */
export const KIND_INFO                                         = {
  standalone: { label: 'A standalone game', button: 'Write the standalone game', blurb: 'Plain files any web server can host: open index.html from a server, or upload the folder.' },
  desktop: { label: 'A desktop folder', button: 'Write the desktop folder', blurb: 'One game.html that opens by double-click, with launchers for a local server. It needs no web server.' },
  site: { label: 'A site', button: 'Write the site', blurb: 'This game alone as a small public site: a front page, the game, its credits and the licence. No studio, no other game.' },
};

                            
                        
                         
 

/** What `GET /_studio/export/check` answers. */
                        
                        
                                                                                                       
                          
                                                          
                                       
                                       
                         
                                                                                              
                                  
                                                                
                                                              
 

/** What `POST /_studio/export/write` answers. */
                          
                        
                            
                       
                            
                         
                         
 

export { NO_SERVER };

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);

const count = (v         , what        )         => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) throw new Error(`The studio's local server sent ${what} that is not a count.`);
  return v;
};

/** Read the answer of the check route, refusing one that is not shaped as agreed. */
export function parseCheck(answer                         )        {
  const { game, valid, problems, files, bytes, credits, destinations } = answer;
  if (typeof game !== 'string' || typeof valid !== 'boolean' || !Array.isArray(problems) || !problems.every(p => typeof p === 'string') || !Array.isArray(files) || !isObject(destinations)) throw new Error("The studio's local server sent an answer the Export workshop does not understand.");
  if (credits !== null && typeof credits !== 'string') throw new Error("The studio's local server sent credits that are not text.");
  const list = files.map(f => {
    if (!isObject(f) || typeof f.path !== 'string') throw new Error("The studio's local server sent a file with no path.");
    return { path: f.path, bytes: count(f.bytes, `the size of ${f.path}`) };
  });
  const places = Object.fromEntries(EXPORT_KINDS.map(kind => {
    const at = destinations[kind];
    if (typeof at !== 'string') throw new Error(`The studio's local server named no folder for ${kind}.`);
    return [kind, at];
  }))                              ;
  return { game, valid, problems: problems            , files: list, bytes: count(bytes, 'a total size'), credits, destinations: places };
}

                               
                                                                       
                                      
                                                                                                       
                                                          
                                                                         
                                 
 

export function createExportClient(fetchFn       )               {
  return {
    async check(game) {
      return parseCheck(await callStudio(fetchFn, `/_studio/export/check?game=${encodeURIComponent(game)}`));
    },
    async write(game, kind) {
      if (!EXPORT_KINDS.includes(kind)) throw new Error(`There is no kind of export '${String(kind)}'.`);
      const a = await callStudio(fetchFn, '/_studio/export/write', { game, kind });
      if (typeof a.out !== 'string' || typeof a.relative !== 'string') throw new Error("The studio's local server did not say where the export went.");
      return { game, kind, out: a.out, relative: a.relative, files: count(a.files, 'a file count'), bytes: count(a.bytes, 'a total size') };
    },
    async defaultGame() {
      const a = await callStudio(fetchFn, '/_studio/status');
      if (typeof a.defaultGame !== 'string') throw new Error("The studio's local server named no default game.");
      return a.defaultGame;
    },
  };
}

/** The game folder the page address names (`?game=<id>`), or `fallback` (the studio's default) when it names none. */
export const gameOfAddress = (search        , fallback        )         => new URLSearchParams(search).get('game') ?? fallback;

/** A size the way a person reads it: `812 bytes`, `41.3 KB`, `2.4 MB`. */
export function formatBytes(bytes        )         {
  if (bytes < 1024) return `${bytes} byte${bytes === 1 ? '' : 's'}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

                            
                                                                                                            
                        
                         
                         
 

/** The files of an export counted by the folder they sit in at the top, folders first by name and the top-level files last. */
export function groupFiles(files                      )              {
  const groups = new Map                                          ();
  for (const f of files) {
    const slash = f.path.indexOf('/');
    const name = slash < 0 ? '(top level)' : `${f.path.slice(0, slash)}/`;
    const g = groups.get(name) ?? { files: 0, bytes: 0 };
    groups.set(name, { files: g.files + 1, bytes: g.bytes + f.bytes });
  }
  return [...groups].map(([name, g]) => ({ name, ...g })).sort((a, b) => (a.name === '(top level)' ? 1 : b.name === '(top level)' ? -1 : a.name.localeCompare(b.name)));
}

/** One line on what a check found: `Ready: 212 files, 1.4 MB.` or how many problems stop it. */
export function summary(check       )         {
  if (!check.valid) return `${check.problems.length} problem${check.problems.length === 1 ? '' : 's'} stop${check.problems.length === 1 ? 's' : ''} the export. Nothing can be written until they are fixed.`;
  return `Ready: ${check.files.length} file${check.files.length === 1 ? '' : 's'}, ${formatBytes(check.bytes)}.`;
}

/** What to tell a creator after a write: where it went and how to open it. */
export function writtenText(w         )         {
  const how                             = {
    standalone: 'Serve that folder with any web server and open index.html; node tools/frontier.mjs serve <game> does it for one game.',
    desktop: 'Open game.html in that folder by double-click, or run play.command, play.sh or play.bat.',
    site: 'Upload that folder to any static host; open index.html to look at it.',
  };
  return `Wrote ${w.files} file${w.files === 1 ? '' : 's'} (${formatBytes(w.bytes)}) into ${w.relative}. ${how[w.kind]}`;
}

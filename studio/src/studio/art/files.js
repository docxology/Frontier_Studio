// Which art files a project has changed, and whether each may be saved. Headless and pure:
// the store calls `changedArtFiles` for its dirty flag, the Save button calls `artFilesToSave`.
// Every file under a project's art/ folder needs an origin, an author and terms (the gate checks).

                                                     
                                                

                                   
                          
                          
                         
 

export const PROVENANCE_FIELDS = ['origin', 'author', 'terms']         ;
                                                                 

export const EMPTY_PROVENANCE                   = { origin: '', author: '', terms: '' };

                                                             
                                                                           

/** The fields a record still lacks (blank counts as missing). Empty means the file may be saved. */
export function canSave(record                                                       )                    {
  return PROVENANCE_FIELDS.filter(f => typeof record?.[f] !== 'string' || (record[f]          ).trim() === '');
}

export function sameImage(a                        , b                        )          {
  if (a === b) return true;
  if (!a || !b || a.width !== b.width || a.height !== b.height || a.data.length !== b.data.length) return false;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false;
  return true;
}

const sameRecord = (a                              , b                              )          =>
  a === b || (a !== undefined && b !== undefined && PROVENANCE_FIELDS.every(f => a[f] === b[f]));

/** The files whose pixels or record differ from the baseline (what was last opened or saved), sorted. */
export function changedArtFiles(art           , provenance                   , baseArt           , baseProvenance                   )           {
  const out           = [];
  for (const file of new Set([...Object.keys(art), ...Object.keys(provenance)])) {
    if (!sameImage(art[file], baseArt[file]) || !sameRecord(provenance[file], baseProvenance[file])) out.push(file);
  }
  return out.sort();
}

                            
                        
                                                               
                                         
                                                                                    
                                               
 

/** The text of `art/PROVENANCE.json` for these records, in the format the gate reads. */
export function provenanceText(provenance                   , note = "Every file under this project's art/ folder must be listed here with where it came from and the terms it is used under. tools/check.mjs fails on any file that is not listed. See docs/ORIGINALITY.md.")         {
  const files                                   = {};
  for (const file of Object.keys(provenance).sort()) {
    const r = provenance[file] ;
    files[file] = { origin: r.origin, author: r.author, terms: r.terms };
  }
  return `${JSON.stringify({ note, files }, null, 2)}\n`;
}

/**
 * What a Save should write for art: the changed files, each with the provenance fields it still
 * lacks, and the text of PROVENANCE.json. `ready` is false while any changed file is blocked.
 * Writing is the shell's job: a PNG per file (canvas.toBlob in the browser) and the text.
 */
export function artFilesToSave(store                                                          )                                                                 {
  const files = changedArtFiles(store.art, store.provenance, store.artBaseline.art, store.artBaseline.provenance).map(file => ({
    file,
    image: sameImage(store.art[file], store.artBaseline.art[file]) ? undefined : store.art[file],
    missing: canSave(store.provenance[file]),
  }));
  return { files, ready: files.every(f => f.missing.length === 0), provenanceText: provenanceText(store.provenance) };
}

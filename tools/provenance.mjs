// The provenance record, checked one way everywhere: the gate reads it for assets/ and
// projects/*/art/, and the exporter reads it for every asset folder a game ships.
// A record is PROVENANCE.json: { note, files: { "<file>": { origin, author, terms } } }.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { walk } from './lib.mjs';

export const FIELDS = ['origin', 'author', 'terms'];
export const RECORD = 'PROVENANCE.json';

/** The `files` table of the record in `dir`, or null with a sentence when it is missing or unreadable. */
function readRecord(dir, label) {
  const file = join(dir, RECORD);
  if (!existsSync(file)) return { files: null, problem: `${label}/${RECORD} is missing` };
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return { files: null, problem: `${label}/${RECORD} is not valid JSON (${error.message})` };
  }
  const files = parsed?.files;
  if (!files || typeof files !== 'object' || Array.isArray(files)) return { files: null, problem: `${label}/${RECORD} needs a 'files' object` };
  return { files, problem: null };
}

/**
 * Problems with the record of folder `dir`, as sentences naming the file: a file with no record,
 * a record missing 'origin', 'author' or 'terms' (or holding it empty), and a record with no file.
 * `label` is how the folder is named in the sentences (for example 'assets' or 'projects/starter/art').
 */
export function checkProvenance(dir, { label }) {
  const { files: listed, problem } = readRecord(dir, label);
  const problems = problem ? [problem] : [];
  for (const rel of walk(dir)) {
    if (rel === RECORD) continue;
    const entry = listed?.[rel];
    if (!entry) {
      if (listed) problems.push(`${label}/${rel} is not listed in ${label}/${RECORD}`);
      else problems.push(`${label}/${rel} has no provenance record`);
    } else for (const field of FIELDS) if (typeof entry[field] !== 'string' || !entry[field].trim()) problems.push(`${label}/${rel}: the record needs '${field}'`);
  }
  for (const rel of Object.keys(listed ?? {})) if (!existsSync(join(dir, rel))) problems.push(`${label}/${RECORD} lists ${rel}, which does not exist`);
  return problems;
}

/** The records of folder `dir` as sorted `{ file, origin, author, terms }` rows. Call after checkProvenance found nothing. */
export function readEntries(dir) {
  const { files } = readRecord(dir, '');
  return Object.keys(files ?? {}).sort().map(file => ({ file, origin: files[file].origin, author: files[file].author, terms: files[file].terms }));
}

// Writes docs/project.schema.json from src/content/schema.ts.
//
//   node tools/schema.mjs          write the file
//   node tools/schema.mjs --check  fail if the tracked file is out of date

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_FORMAT } from '../src/content/project.ts';
import { jsonSchema } from '../src/content/schema.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { ROOT, isMain, requireNode } from './lib.mjs';

export const SCHEMA_FILE = join(ROOT, 'docs', 'project.schema.json');

/** The exact text the schema file should hold. */
export const schemaText = () => JSON.stringify(jsonSchema(PROJECT_FORMAT, generatorNames()), null, 2) + '\n';

/** Problems with the tracked schema file, as sentences. */
export function checkSchema() {
  if (!existsSync(SCHEMA_FILE)) return ['docs/project.schema.json is missing; run node tools/schema.mjs'];
  return readFileSync(SCHEMA_FILE, 'utf8') === schemaText() ? [] : ['docs/project.schema.json is out of date with src/content/schema.ts; run node tools/schema.mjs'];
}

if (isMain(import.meta.url)) {
  requireNode();
  if (process.argv.includes('--check')) {
    const problems = checkSchema();
    for (const p of problems) console.error(p);
    process.exit(problems.length ? 1 : 0);
  }
  writeFileSync(SCHEMA_FILE, schemaText());
  console.log('wrote docs/project.schema.json');
}

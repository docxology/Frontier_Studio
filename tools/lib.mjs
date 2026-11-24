// Shared by the tools: where the repository is, and how to walk it.

import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The repository these tools belong to, wherever they are run from. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** True when `metaUrl` is the script Node was started with. Symlinked temp folders are resolved first. */
export function isMain(metaUrl) {
  // Under `node -e` or stdin there is no script file, so nothing here is the main module.
  if (!process.argv[1] || !existsSync(process.argv[1])) return false;
  return realpathSync(fileURLToPath(metaUrl)) === realpathSync(process.argv[1]);
}

/** Every file under `dir`, as paths relative to it, sorted. */
export function walk(dir, prefix = '') {
  const out = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(dir, rel));
    else out.push(rel);
  }
  return out.sort();
}

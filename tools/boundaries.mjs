// The layering of src/, as a rule the gate enforces. docs/ARCHITECTURE.md
// explains each layer; change the two together.

import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { scanImports } from './imports.mjs';
import { ROOT, walk } from './lib.mjs';

/** Each layer and the layers it may import from. */
export const LAYERS = {
  core: [],
  reveal: ['core'],
  world: ['core', 'reveal'],
  rules: ['core'],
  content: ['core', 'rules'],
  sim: ['core', 'reveal', 'world', 'rules', 'content'],
  render: ['core', 'reveal', 'world', 'sim'],
  gl: ['core', 'reveal', 'world', 'sim', 'render'],
  ui: ['core', 'reveal', 'sim', 'render', 'input'],
  input: ['sim'],
  settings: ['core', 'content', 'sim', 'render', 'input'],
  audio: ['core', 'reveal', 'world', 'sim'],
  web: ['core', 'world', 'content', 'runtime'],
  runtime: ['core', 'reveal', 'world', 'rules', 'content', 'sim'],
  engine: ['core', 'reveal', 'world', 'rules', 'content', 'sim', 'render', 'runtime'],
  player: ['core', 'reveal', 'world', 'rules', 'content', 'sim', 'render', 'gl', 'ui', 'input', 'settings', 'audio', 'runtime', 'web'],
  studio: ['core', 'reveal', 'world', 'rules', 'content', 'sim', 'render', 'gl', 'ui', 'input', 'settings', 'audio', 'runtime', 'web'],
  app: ['core', 'reveal', 'world', 'rules', 'content', 'sim', 'render', 'gl', 'ui', 'input', 'settings', 'audio', 'runtime', 'web', 'studio'],
};

/** Layers that must run without a browser, so they can be tested and reused headless. */
export const HEADLESS = ['core', 'reveal', 'world', 'rules', 'content', 'sim', 'render', 'gl', 'ui', 'settings', 'runtime', 'engine'];

const BROWSER_ONLY = /\b(document|window|navigator|localStorage|requestAnimationFrame|HTML[A-Za-z]*Element)\b/;

/** Every violation found, as readable sentences. */
export function checkBoundaries(root = ROOT) {
  const problems = [];
  const src = join(root, 'src');
  for (const rel of walk(src)) {
    if (!rel.endsWith('.ts')) continue;
    const layer = rel.split('/')[0];
    if (!(layer in LAYERS)) {
      problems.push(`src/${rel}: '${layer}' is not a layer listed in tools/boundaries.mjs`);
      continue;
    }
    const text = readFileSync(join(src, rel), 'utf8');
    const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    if (HEADLESS.includes(layer) && BROWSER_ONLY.test(code)) problems.push(`src/${rel}: the ${layer} layer must not touch the browser (${code.match(BROWSER_ONLY)[0]})`);
    // The same reader the export walk uses (tools/imports.mjs): an import split over lines is seen like any other.
    for (const { spec, line } of scanImports(text)) {
      if (spec === null) {
        problems.push(`src/${rel}:${line}: a dynamic import names no literal file, so the layer rules cannot follow it`);
        continue;
      }
      if (!spec.startsWith('.')) {
        problems.push(`src/${rel}: imports '${spec}'; src/ has no outside dependencies`);
        continue;
      }
      if (!spec.endsWith('.ts')) problems.push(`src/${rel}: '${spec}' must name its file with the .ts ending`);
      const target = posix.normalize(posix.join(dirname(rel), spec)).split('/')[0];
      if (target !== layer && !LAYERS[layer].includes(target)) problems.push(`src/${rel}: the ${layer} layer may not import from ${target}`);
    }
  }
  return problems;
}

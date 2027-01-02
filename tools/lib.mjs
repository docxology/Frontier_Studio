// Shared by the tools: where the repository is, and how to walk it.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The repository these tools belong to, wherever they are run from. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** True when `metaUrl` is the script Node was started with. Symlinked temp folders are resolved first. */
export function isMain(metaUrl) {
  // Under `node -e` or stdin there is no script file, so nothing here is the main module.
  if (!process.argv[1] || !existsSync(process.argv[1])) return false;
  return realpathSync(fileURLToPath(metaUrl)) === realpathSync(process.argv[1]);
}

/** The value after an option in `argv`, or undefined when it is absent or is another option token. */
export function optionValue(argv, index) {
  const value = argv[index + 1];
  return value === undefined || value.startsWith('--') ? undefined : value;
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

// ---- Loopback requests ---------------------------------------------------------------------

const LOOPBACK_ADDRESS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOOPBACK_HOST = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/;

/**
 * Why a request to a local server is refused, or null when it is a request from this machine to this address. A page
 * on another site cannot reach the server through a name that resolves to 127.0.0.1, and a page the server did not
 * serve cannot send a write.
 */
export function refusal(req) {
  const remote = req.socket?.remoteAddress;
  if (remote !== undefined && !LOOPBACK_ADDRESS.has(remote)) return 'The studio answers only this machine.';
  const host = req.headers?.host;
  if (host === undefined ? req.socket !== undefined : !LOOPBACK_HOST.test(host)) return 'The studio answers only a request addressed to 127.0.0.1 or localhost.';
  const origin = req.headers?.origin;
  if (origin !== undefined && host !== undefined && origin !== `http://${host}`) return 'The studio answers only the page it served.';
  return null;
}

// ---- Toolchain pin ----------------------------------------------------------

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)$/;

/** `[major, minor, patch]` of a version such as `22.18.0` or `v22.18.0`, or null when it is not one. */
export function parseVersion(text) {
  const m = VERSION.exec(String(text).trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True when version `a` is at least version `b` (both `[major, minor, patch]`). */
export function atLeast(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

/** The Node version this repository requires, read from `.node-version`. */
export function requiredNode(root = ROOT) {
  return readFileSync(join(root, '.node-version'), 'utf8').trim();
}

/**
 * A sentence naming the requirement when `version` is too old, otherwise null.
 * Both arguments are parameters so a test can pass an old version without an old Node.
 */
export function nodeProblem(version = process.versions.node, required = requiredNode()) {
  const have = parseVersion(version);
  const need = parseVersion(required);
  if (!need) return `.node-version holds '${required}', which is not a version like 22.18.0.`;
  if (have && atLeast(have, need)) return null;
  return `Frontier Studio needs Node ${required} or newer (native TypeScript type stripping and module.stripTypeScriptTypes), but this is Node ${version}. Install Node ${required}+ (see .node-version) and run again.`;
}

/** Every tool calls this first: prints the requirement and exits non-zero when Node is too old. */
export function requireNode(version = process.versions.node, required = requiredNode()) {
  const problem = nodeProblem(version, required);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
}

/** Resolve and check the exact Node executable for a clean-export run. */
export function floorRuntime(required, { executable = process.env.FRONTIER_NODE_FLOOR || process.execPath, cwd } = {}) {
  const path = resolve(executable);
  const probe = spawnSync(path, ['--print', 'process.version + "\\n" + process.execPath'], { cwd, encoding: 'utf8' });
  const hint = `Run with Node ${required} or set FRONTIER_NODE_FLOOR to its executable path.`;
  if (probe.status !== 0) {
    return { problem: `Could not run Node at '${path}' (${probe.error?.code ?? `exit ${probe.status}`}). ${hint}` };
  }
  const [version, node] = probe.stdout.split(/\r?\n/);
  if (version !== `v${required}`) {
    return { problem: `Node at '${path}' reports '${version}', expected v${required}. ${hint}` };
  }
  if (!isAbsolute(node ?? '')) {
    return { problem: `Node at '${path}' did not report its executable path. ${hint}` };
  }
  return { executable: node, version };
}

/** The Markdown index covers exactly the test files the gate runs directly. */
export function checkTestIndex(root = ROOT) {
  const dir = join(root, 'tests');
  const files = new Set(readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.test.ts'))
    .map(entry => entry.name));
  const index = readFileSync(join(dir, 'README.md'), 'utf8');
  const rows = new Set([...index.matchAll(/^[ \t]*\|[ \t]*`([^`\n]+\.test\.ts)`[ \t]*\|/gm)]
    .map(row => row[1]));
  return [
    ...[...files].sort().filter(file => !rows.has(file)).map(file => `tests/README.md needs a row for ${file}.`),
    ...[...rows].sort().filter(file => !files.has(file)).map(file => `tests/README.md lists missing top-level test file ${file}.`),
  ];
}

/**
 * Problems with the pinned toolchain, as sentences. Offline: compares
 * `.node-version` with `engines.node`, and the devDependencies and engines of
 * `package.json` with the root entry of `package-lock.json`.
 */
export function checkToolchain(root = ROOT) {
  const problems = [];
  const read = name => JSON.parse(readFileSync(join(root, name), 'utf8'));
  const pkg = read('package.json');
  const lock = read('package-lock.json');
  const pin = requiredNode(root);
  if (!parseVersion(pin)) problems.push(`.node-version holds '${pin}', which is not a version like 22.18.0.`);
  const engine = pkg.engines?.node;
  if (engine !== `>=${pin}`) problems.push(`package.json engines.node is '${engine}' but .node-version says '${pin}'; they must agree as '>=${pin}'.`);
  const entry = lock.packages?.[''];
  if (!entry) return [...problems, "package-lock.json has no root entry (packages['']); run npm install."];
  if (entry.engines?.node !== engine) problems.push(`package-lock.json records engines.node '${entry.engines?.node}' but package.json says '${engine}'; run npm install.`);
  const want = pkg.devDependencies ?? {};
  const have = entry.devDependencies ?? {};
  for (const name of new Set([...Object.keys(want), ...Object.keys(have)])) {
    if (want[name] !== have[name]) problems.push(`package-lock.json is out of date for ${name}: package.json asks '${want[name] ?? 'nothing'}', the lockfile has '${have[name] ?? 'nothing'}'; run npm install.`);
  }
  for (const name of Object.keys(pkg.dependencies ?? {})) if (pkg.dependencies[name] !== entry.dependencies?.[name]) problems.push(`package-lock.json is out of date for dependency ${name}; run npm install.`);
  return problems;
}

/** The gate's time budget in seconds, as docs/TESTING.md states it on a line `Gate budget: N seconds.` */
export function gateBudgetSeconds(root = ROOT) {
  const m = /^Gate budget: (\d+) seconds\./m.exec(readFileSync(join(root, 'docs', 'TESTING.md'), 'utf8'));
  if (!m) throw new Error('docs/TESTING.md has no line "Gate budget: N seconds." for the gate to compare its total with.');
  return Number(m[1]);
}

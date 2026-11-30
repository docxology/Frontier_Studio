// The public site: every game under games/ as a page that plays from a link, a landing page that lists them,
// the studio's static build, the license, and (when they have been rendered) the two manuscripts.
// Plain static files, all links relative, so the folder works from the root of a host or from a sub-path such
// as https://<user>.github.io/<repo>/. Deterministic: sorted, no times, so two builds are byte for byte the same.
//
//   node tools/site.mjs [outDir]                  default dist/site
//   node tools/site.mjs --check                   build into a temporary folder and verify it
//   node tools/site.mjs --url <address>           the address the site will be served at, for the share pictures' absolute addresses
//   node tools/site.mjs --branch-tree <dir>       build into <dir> as the root of a gh-pages branch, and print how to publish it
//
// `node tools/frontier.mjs site ...` is the same command. This tool never contacts GitHub and never publishes anything.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, posix, resolve, sep } from 'node:path';
import { ROOT, isMain, requireNode, walk } from './lib.mjs';
import { build } from './build.mjs';
import { buildEngine } from './engine-bundle.mjs';
import { credits, exportGame } from './export.mjs';
import { filmFiles, filmRecording } from './film.mjs';
import { GAMES, defaultGame, gameIds, presentGameIds, recordingFiles } from './games.mjs';
import { names as manuscriptNames, MANUSCRIPTS, pdfFile } from './manuscripts/paths.mjs';
import { readProjectFolder } from './project.mjs';
import { catalog, coverageOf } from './coverage.mjs';
import { decodePng, encodePng } from './png.mjs';
import { atlasNames, bootProject, mapNames } from '../src/runtime/boot.ts';
import { languageNames } from '../src/content/strings.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { ACTIONS, DEFAULT_BINDINGS } from '../src/input/bindings.ts';
import { viewKeys } from '../src/input/keyboard.ts';
import { LONG_PRESS_SECONDS, TOUCH_UI_BUTTONS, touchViewChoices } from '../src/input/touch.ts';
import { PAD, PAD_NAMES, padViewChoice } from '../src/input/gamepad.ts';
import { PAD_UI } from '../src/input/interface.ts';
import { MENU_KEYS, MENU_OPEN_KEYS } from '../src/ui/menu.ts';
import { VIEW_ORDER, viewInfo } from '../src/sim/view.ts';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

export const DEFAULT_OUT = 'dist/site';
/** The file that says a folder is a site this tool built, so that a later build may empty it. */
export const MARKER = '.frontier-site.json';
const MARKER_TEXT = JSON.stringify({ generator: 'frontier-studio site', format: 1 }, null, 2) + '\n';
/** Where the picture of each game is written, relative to the site root. */
const PICTURES = 'pictures';
const PICTURE_SIZE = [240, 160];
/** The picture a pasted link shows, as the 1.91 to 1 picture link previews are drawn for, and the icons of the installed game. */
const SHARE_SIZE = [600, 315];
const ICON_SIZES = [192, 512];
/**
 * The film on each game's card (P-11): the first CARD_FILM.steps steps of the game's own playthrough, a frame every
 * CARD_FILM.every steps, drawn small (a film of noise-like reveal detail is heavy, and the card shows it at a third of the page).
 */
export const CARD_FILM = { steps: 1440, every: 30, size: [144, 96] };

/** Raised when the site cannot be built; `problems` are sentences, and nothing was written unless the message says so. */
export class SiteError extends Error {
  constructor(problems) {
    super((Array.isArray(problems) ? problems : [problems]).join('\n'));
    this.problems = Array.isArray(problems) ? problems : [problems];
  }
}

// ---- The output folder ---------------------------------------------------------------------------------------------

/** `path` with every symlink resolved as far as the path exists, then the rest appended (macOS temporary folders are links). */
function realish(path) {
  let head = resolve(path);
  const tail = [];
  while (!existsSync(head)) {
    tail.unshift(basename(head));
    const up = dirname(head);
    if (up === head) break;
    head = up;
  }
  return join(realpathSync(head), ...tail);
}

const inside = (child, parent) => child === parent || child.startsWith(parent + sep);

/**
 * The top-level folders of the repository whose content is tracked: from git when the root is a git checkout,
 * otherwise (a clean export of a commit has no .git) every top-level folder except the ones git ignores.
 */
export function trackedFolders(root = ROOT) {
  const always = ['.git', 'node_modules'];
  if (existsSync(join(root, '.git'))) {
    const listed = execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const tops = new Set(listed.split('\0').filter(f => f.includes('/')).map(f => f.split('/')[0]));
    return [...new Set([...always, ...tops])].sort();
  }
  const ignored = ['dist', 'out'];
  const dirs = readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory() && !ignored.includes(e.name)).map(e => e.name);
  return [...new Set([...always, ...dirs])].sort();
}

/** The reasons `outDir` cannot be emptied and written to, as sentences; none when it can. */
export function outDirProblems(outDir, root = ROOT) {
  const out = realish(outDir);
  const base = realpathSync(root);
  const problems = [];
  if (inside(base, out)) problems.push(`${outDir} is the repository or a folder that holds it; the output folder is emptied first, so name a folder of its own (the default is ${DEFAULT_OUT}).`);
  for (const folder of trackedFolders(root)) {
    const tracked = join(base, folder);
    if (inside(out, tracked) || inside(tracked, out)) problems.push(`${outDir} overlaps ${folder}/, a tracked folder of the repository; the output folder is emptied first, so name a folder of its own.`);
  }
  if (existsSync(out)) {
    if (!statSync(out).isDirectory()) problems.push(`${outDir} is a file, not a folder.`);
    else if (readdirSync(out).length > 0 && !existsSync(join(out, MARKER))) problems.push(`${outDir} is not empty and is not a previous site build (it has no ${MARKER}); the output folder is emptied first, so name an empty folder or one this tool built.`);
  }
  return problems;
}

/** Empties `outDir` (making it when it is not there) and writes the marker; refuses with a SiteError, writing nothing, when it should not. */
function prepareOutDir(outDir, root = ROOT) {
  const problems = outDirProblems(outDir, root);
  if (problems.length > 0) throw new SiteError(problems);
  const out = resolve(outDir);
  mkdirSync(out, { recursive: true });
  for (const entry of readdirSync(out)) rmSync(join(out, entry), { recursive: true, force: true });
  writeFileSync(join(out, MARKER), MARKER_TEXT);
  return out;
}

// ---- The repository link -------------------------------------------------------------------------------------------

/** An https address for a git remote (`git@host:owner/repo.git` or `https://user:token@host/owner/repo.git`) with no credentials and no `.git`, or null. */
export function publicAddress(remote) {
  const text = String(remote ?? '').trim();
  const scp = /^[\w.-]+@([\w.-]+):(.+?)(?:\.git)?\/?$/.exec(text);
  if (scp) return `https://${scp[1]}/${scp[2]}`;
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return `${url.protocol}//${url.host}${url.pathname.replace(/\.git$/, '').replace(/\/$/, '')}`;
  } catch {
    return null;
  }
}

/** The address of the source repository: `package.json`'s repository field, else the `origin` remote of a git checkout, else null. */
export function repositoryAddress(root = ROOT) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const field = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  const fromPackage = field ? publicAddress(field.replace(/^git\+/, '')) : null;
  if (fromPackage) return fromPackage;
  if (!existsSync(join(root, '.git'))) return null;
  let remote;
  try {
    remote = execFileSync('git', ['-C', root, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    return null; // a checkout with no origin has no address to link to; the page then has no source link
  }
  return publicAddress(remote);
}

// ---- What each game says about itself ------------------------------------------------------------------------------

/** The folder of a game: the one the caller names (a game kept in another place, pressed out), else games/<id>. */
const folderOf = (id, dir) => (dir === undefined ? join(ROOT, GAMES, id) : resolve(dir));

const MARKDOWN_LINK = /\[([^\]]+)\]\([^)]*\)/g;
/** Sentences that point elsewhere (in the README, or at a path or a file) are no use on a landing page. */
const POINTS_ELSEWHERE = /\b(this page|below|here|operate|folder)\b|\.md\b|\(see\b|\b\w+\/\w+\//i;
/** How many sentences of a README's first paragraph the landing page keeps. */
const SENTENCES = 3;

/** Plain text from a Markdown paragraph: links become their words, emphasis and code marks go. */
const plain = text => text.replace(MARKDOWN_LINK, '$1').replace(/`|\*\*|(?<![\w])\*|\*(?![\w])/g, '').replace(/\s+/g, ' ').trim();

/**
 * The first paragraph after the title of a README, as plain text, cut to its first few sentences that stand alone:
 * the ones that point elsewhere ("below", "this page", a file or a path) are left out. Null when it has none.
 */
export function firstParagraph(markdown) {
  const blocks = markdown.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  const first = blocks.find(b => !/^(#|\||[-*] |\d+\. |```|>|<)/.test(b));
  if (!first) return null;
  const sentences = plain(first).split(/(?<=[.!?])\s+(?=[A-Z])/);
  const kept = sentences.filter(s => !POINTS_ELSEWHERE.test(s));
  return (kept.length > 0 ? kept : sentences.slice(0, 1)).slice(0, SENTENCES).join(' ');
}

const languageName = code => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch (error) {
    if (error instanceof RangeError) return code;
    throw error;
  }
};

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const listOf = items => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/**
 * What the landing page says of a game: its name, its description (the first paragraph of its README, else a sentence
 * made of its data), and what it shows, all read from the game's own folder; nothing here knows a game by name.
 */
export function gameInfo(id, folderDir) {
  const dir = folderOf(id, folderDir);
  const folder = readProjectFolder(dir);
  if (folder.stored === null) throw new SiteError(folder.problems.map(p => `${GAMES}/${id}: ${p}`));
  const { project } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
  const readme = existsSync(join(dir, 'README.md')) ? firstParagraph(readFileSync(join(dir, 'README.md'), 'utf8')) : null;
  const mapCount = mapNames(folder.stored).length || 1;
  const regions = Array.isArray(project.world.maps) ? project.world.maps.flatMap(m => folder.maps[m]?.regions ?? []) : (project.world.regions ?? []);
  const features = coverageOf(dir, catalog());
  const used = features.filter(f => f.count > 0).length;
  const others = folder.stored.languages?.others ?? [];
  const facts = [
    `${count(mapCount, 'map')} and ${count(regions.length, 'region')}, each coming back in its own color as you explore`,
    `${count(project.species.length, 'creature species', 'creature species')} and ${count(project.moves.length, 'move')}`,
    ...(others.length > 0 ? [`Playable in ${listOf([folder.stored.languages.default, ...others].map(languageName))}`] : []),
    `Uses ${used} of ${features.length} features of the project format`,
  ];
  return {
    id,
    name: String(project.name),
    description: readme ?? `${project.name} is a game made with Frontier Studio.`,
    facts,
    picture: `${PICTURES}/${id}.png`,
    unseen: `${PICTURES}/${id}-unseen.png`,
    share: `${PICTURES}/${id}-share.png`,
    // A game with no recording has no film, and its card shows the two still pictures instead.
    film: filmRecordingOf(dir) === null ? null : `${PICTURES}/${id}-film.png`,
    play: `${GAMES}/${id}/index.html`,
    studio: `studio/index.html?game=${id}`,
  };
}

/** The recording a game's card is filmed from: its `playthrough.json`, else the first recording it has (by name), else null. */
function filmRecordingOf(dir) {
  const names = recordingFiles(dir);
  return names.includes('playthrough.json') ? 'playthrough.json' : (names[0] ?? null);
}

/** A game booted from its folder, as `{ project, maps, atlases, state }`; a game with a problem is a SiteError. */
function bootGame(id, dir) {
  const folder = readProjectFolder(folderOf(id, dir));
  if (folder.stored === null) throw new SiteError(folder.problems.map(p => `${GAMES}/${id}: ${p}`));
  const { project, state } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
  return { project, maps: folder.maps, atlases: folder.atlases, state };
}

/**
 * The film of a game's card as animated PNG bytes (tools/film.mjs): its playthrough replayed from the start, drawn from above.
 * Null when the game has no recording. A recording that no longer replays to its digest is a SiteError, not a film of something else.
 */
export function filmOf(id) {
  const dir = join(ROOT, GAMES, id);
  const name = filmRecordingOf(dir);
  if (name === null) return null;
  const game = bootGame(id);
  const recording = JSON.parse(readFileSync(join(dir, 'recordings', name), 'utf8'));
  const film = filmRecording(game, recording, { view: 'topdown', from: 0, to: Math.min(CARD_FILM.steps, recording.runs.reduce((n, run) => n + run[0], 0)), every: CARD_FILM.every, size: CARD_FILM.size });
  if (!film.matches) throw new SiteError(`${GAMES}/${id}/recordings/${name} does not replay to its stored digest, so its film would show something else; \`node tools/frontier.mjs test ${id}\` says more.`);
  return filmFiles(film, { stills: 0 }).film;
}

/** The picture a pasted link shows, as PNG bytes: the top-down view from the start, every place explored, as wide as link previews are drawn. */
export function shareOf(id, dir) {
  const { state } = bootGame(id, dir);
  state.field.values.fill(1);
  state.view = 'topdown';
  const frame = createFrame(SHARE_SIZE[0], SHARE_SIZE[1]);
  drawTopDown(state, frame);
  return encodePng(frame);
}

/** The icon of an installed game, `size` pixels square, as PNG bytes: the middle of its explored top-down picture, enlarged without smoothing. */
export function iconOf(id, size, dir) {
  const { state } = bootGame(id, dir);
  state.field.values.fill(1);
  state.view = 'topdown';
  const side = 160;
  const frame = createFrame(side, side);
  drawTopDown(state, frame);
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(frame.data.subarray(((Math.floor((y * side) / size)) * side + Math.floor((x * side) / size)) * 4, ((Math.floor((y * side) / size)) * side + Math.floor((x * side) / size)) * 4 + 4), (y * size + x) * 4);
  return encodePng({ width: size, height: size, data });
}

/** The picture of a game as PNG bytes: the top-down view from the start, drawn by the real view, with every place explored (`explored` 1) or none (0). */
export function pictureOf(id, explored, dir) {
  const folder = readProjectFolder(folderOf(id, dir));
  if (folder.stored === null) throw new SiteError(folder.problems.map(p => `${GAMES}/${id}: ${p}`));
  const { state } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
  state.field.values.fill(explored);
  state.view = 'topdown';
  const frame = createFrame(PICTURE_SIZE[0], PICTURE_SIZE[1]);
  drawTopDown(state, frame);
  return encodePng(frame);
}

// ---- Words for the keys --------------------------------------------------------------------------------------------

const KEY_NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Enter: 'Enter', Tab: 'Tab', Escape: 'Esc', Backspace: 'Backspace' };
const keyLabel = code => KEY_NAMES[code] ?? code.replace(/^Key/, '').replace(/^Digit/, '');
const keys = codes => codes.map(keyLabel);

/** The key groups that make `ids` together, one group per binding slot: A, D and then the arrow pair, for example. A slot some action lacks makes no group. */
function keyGroups(scheme, ids) {
  const slots = Math.max(...ids.map(id => (DEFAULT_BINDINGS[scheme][id] ?? []).length));
  const groups = [];
  for (let i = 0; i < slots; i++) {
    const group = ids.map(id => DEFAULT_BINDINGS[scheme][id]?.[i]);
    if (group.every(code => code !== undefined)) groups.push(keys(group));
  }
  return groups;
}

/** The controls the page states, read from the engine's own tables so the page cannot disagree with the game: each row is `{ what, groups }`, the groups being alternatives. */
export function controls() {
  const codesOf = button => Object.entries(MENU_KEYS).filter(([code, b]) => b === button && !MENU_OPEN_KEYS.includes(code)).map(([code]) => code);
  const rows = [
    { what: 'Walk, seen from above', groups: keyGroups('topdown', ['up', 'left', 'down', 'right']) },
    { what: 'Walk forward and back, on the ground', groups: keyGroups('firstperson', ['forward', 'back']) },
    { what: 'Step left and right, on the ground', groups: keyGroups('firstperson', ['strafeLeft', 'strafeRight']) },
    { what: 'Turn left and right, on the ground', groups: keyGroups('firstperson', ['turnLeft', 'turnRight']) },
    { what: 'Look up and down, on the ground', groups: keyGroups('firstperson', ['lookUp', 'lookDown']) },
    { what: 'Look around, on the ground (click the picture first; Esc lets go)', groups: [['Mouse']] },
    { what: 'Run', groups: [['Shift']] },
    { what: 'Interact', groups: keyGroups('topdown', ['interact']) },
    { what: 'Switch view', groups: [['V']] },
    ...VIEW_ORDER.map((view, n) => ({ what: `Go to the ${viewWords(view)} view`, groups: [Object.entries(viewKeys()).filter(([code, v]) => v === view && code.startsWith('Digit')).map(([code]) => keyLabel(code))], n })),
    { what: 'Pause menu and settings', groups: MENU_OPEN_KEYS.map(code => [keyLabel(code)]) },
    { what: 'Confirm, in a battle or a text box', groups: codesOf('confirm').map(code => [keyLabel(code)]) },
    { what: 'Go back, in a battle', groups: codesOf('cancel').map(code => [keyLabel(code)]) },
  ];
  // The pad and touch sentences are made from the same tables the input layer reads, so they change when the game's controls do.
  const padName = index => PAD_NAMES[index];
  const touch = { buttons: TOUCH_UI_BUTTONS.map(b => b.label), holdSeconds: LONG_PRESS_SECONDS, views: touchViewChoices().map(c => c.label) };
  const pad = {
    accept: padName(PAD_UI.accept), back: padName(PAD_UI.back), menu: padName(PAD_UI.menu), switchView: padName(PAD.toggle),
    run: PAD.sprint.map(padName),
    choose: Object.entries(padViewChoice()).map(([index, view]) => ({ button: padName(Number(index)), view: viewWords(view) })),
  };
  return { rows, touchButtons: touch.buttons, touch, pad };
}

// ---- Pages ---------------------------------------------------------------------------------------------------------

const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kbd = list => list.map(k => `<kbd>${esc(k)}</kbd>`).join(' ');
const viewWords = view => viewInfo(view).label.toLowerCase(); // the registry's own words for each view

/** A small, deterministic hash of two integers, 0 to 255. */
const cell = (x, y) => (Math.imul(x * 73856093 ^ y * 19349663, 2654435761) >>> 24) & 255;

/** The decorative band: coarse gray squares that turn to color from left to right, the reveal as a picture. Hidden from assistive technology. */
function banner() {
  const cols = 48;
  const rows = 5;
  const rects = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const h = cell(x, y) / 255;
      const seen = h < (x + 1) / cols;
      const fill = seen ? `hsl(${(x * 7 + y * 31) % 360} 62% ${48 + Math.round(h * 14)}%)` : `hsl(0 0% ${52 + Math.round(h * 26)}%)`;
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`);
    }
  }
  return `<svg class="band" viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" shape-rendering="crispEdges">${rects.join('')}</svg>`;
}

const STYLE = `
:root{color-scheme:light dark;--bg:#f5f3ee;--card:#fff;--ink:#1c1d21;--dim:#555861;--line:#d5d2c9;--link:#0a58a8;--focus:#b35a00;--button:#1c1d21;--button-ink:#fff;--unseen:#8f9196;--g1:#6a6c72;--g2:#a85f12;--g3:#1f7a6a;--g4:#3f5fc8;--shadow:0 1px 2px rgba(0,0,0,.08);--sans:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",sans-serif;--serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root{--bg:#141519;--card:#1d1f25;--ink:#ecebe6;--dim:#a6a8b0;--line:#33363e;--link:#80bbf2;--focus:#f3b45a;--button:#ecebe6;--button-ink:#141519;--unseen:#6d6f75;--g1:#9a9ca3;--g2:#e0974a;--g3:#4cc2ab;--g4:#86a3ff;--shadow:none}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:1rem/1.6 var(--sans)}
a{color:var(--link);text-underline-offset:.18em}
a:focus-visible,summary:focus-visible{outline:3px solid var(--focus);outline-offset:3px;border-radius:2px}
.skip{position:absolute;left:.5rem;top:-4rem;background:var(--button);color:var(--button-ink);padding:.6rem 1rem;border-radius:.4rem;z-index:10}
.skip:focus{top:.5rem}
.wrap{max-width:62rem;margin:0 auto;padding:0 1rem}
.band{display:block;width:100%;height:2.6rem}
header.top{border-bottom:1px solid var(--line)}
header.top .bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.25rem 1.5rem;padding:.7rem 0}
.mark{font:700 1.05rem/1.2 var(--serif);letter-spacing:.02em;color:var(--ink);text-decoration:none}
nav ul{display:flex;flex-wrap:wrap;gap:.1rem 1.1rem;list-style:none;margin:0;padding:0}
nav a{display:inline-block;padding:.5rem 0;color:var(--ink)}
.hero{padding:2.5rem 0 1.5rem}
.hero h1{font:700 clamp(2rem,6.5vw,3.6rem)/1.08 var(--serif);margin:0 0 1rem;max-width:18ch;letter-spacing:-.01em}
.hero h1 span{background:linear-gradient(90deg,var(--g1) 0,var(--g2) 45%,var(--g3) 70%,var(--g4) 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
.hero p{max-width:40rem;margin:0 0 1rem;font-size:1.1rem}
.actions{display:flex;flex-wrap:wrap;gap:.7rem;margin-top:1.2rem}
.button{display:inline-flex;align-items:center;justify-content:center;min-height:2.9rem;padding:.55rem 1.3rem;border-radius:.5rem;background:var(--button);color:var(--button-ink);font-weight:650;text-decoration:none;border:2px solid var(--button)}
.button.plain{background:transparent;color:var(--ink);border-color:var(--ink)}
h2{font:700 1.7rem/1.2 var(--serif);margin:0 0 1rem}
h2::after{content:"";display:block;width:6rem;height:4px;margin-top:.5rem;background:linear-gradient(90deg,var(--unseen),#c47a2c,#2a8f7d,#4b6bd6)}
section{padding:2.2rem 0;border-top:1px solid var(--line)}
.games{display:grid;gap:1.2rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));list-style:none;margin:0;padding:0}
.card{display:flex;flex-direction:column;background:var(--card);border:1px solid var(--line);border-radius:.7rem;overflow:hidden;box-shadow:var(--shadow);height:100%}
.shot{position:relative;aspect-ratio:3/2;background:var(--unseen);margin:0}
.shot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;image-rendering:pixelated}
.shot picture{display:contents}
.shot .seen{-webkit-mask-image:linear-gradient(100deg,transparent 18%,#000 62%);mask-image:linear-gradient(100deg,transparent 18%,#000 62%)}
.card .body{display:flex;flex-direction:column;gap:.7rem;padding:1rem 1.1rem 1.2rem;flex:1}
.card h3{font:700 1.3rem/1.2 var(--serif);margin:0}
.card p{margin:0}
.card ul{margin:0;padding-left:1.1rem;color:var(--dim);font-size:.95rem}
.card .actions{margin-top:auto;padding-top:.4rem}
.cols{display:grid;gap:1.5rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr))}
dl.keys{display:grid;grid-template-columns:minmax(6.5rem,max-content) 1fr;gap:.45rem 1rem;margin:0}
dl.keys dt{color:var(--dim)}
dl.keys dd{margin:0}
h3.sub{font:700 1.1rem/1.3 var(--sans);margin:0 0 .6rem}
.grp{white-space:nowrap}
kbd{font:600 .85rem/1 var(--mono);padding:.2rem .4rem;border:1px solid var(--line);border-bottom-width:2px;border-radius:.3rem;background:var(--card);white-space:nowrap}
.note{color:var(--dim);max-width:44rem}
footer{border-top:1px solid var(--line);padding:1.6rem 0 2.4rem;color:var(--dim);font-size:.95rem}
footer ul{list-style:none;padding:0;margin:0 0 .8rem;display:flex;flex-wrap:wrap;gap:.2rem 1.2rem}
footer a{display:inline-block;padding:.3rem 0}
@media (prefers-reduced-motion:no-preference){.button{transition:transform .12s}.button:hover{transform:translateY(-1px)}}
@media (forced-colors:active){.hero h1 span{color:CanvasText;background:none}h2::after{background:CanvasText}}
`;

/** One page of the site: head, banner, header with the main links, `main` content and the footer. `up` is the path from this page back to the site root, `''` at the root. */
function page({ title, description, main, up = '', repo, note = '', studio = true }) {
  const nav = [['index.html#games', 'Games'], ['index.html#how', 'How to play'], ...(studio ? [['studio/index.html', 'The studio']] : []), ['about.html', 'About and license']].map(([href, label]) => `<li><a href="${up}${href}">${label}</a></li>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="description" content="${esc(description)}">
<title>${esc(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
${banner()}
<header class="top"><div class="wrap bar"><a class="mark" href="${up}index.html">Frontier Studio</a><nav aria-label="Main"><ul>${nav}</ul></nav></div></header>
<main id="main">
${main}
</main>
<footer><div class="wrap"><ul><li><a href="${up}LICENSE">License (Apache 2.0)</a></li><li><a href="${up}NOTICE">Notice</a></li><li><a href="${up}about.html">About</a></li>${repo ? `<li><a href="${esc(repo)}">Source repository</a></li>` : ''}</ul><p>Frontier Studio is free software. Its games are original, and every file carries its credit.${note}</p></div></footer>
</body>
</html>
`;
}

function controlsHtml() {
  const c = controls();
  const row = r => `<dt>${esc(r.what)}</dt><dd>${r.groups.map(g => `<span class="grp">${kbd(g)}</span>`).join(' or ')}</dd>`;
  return `<div class="cols">
<div>
<h3 class="sub">Keyboard and mouse</h3>
<dl class="keys">
${c.rows.map(row).join('\n')}
</dl>
</div>
<div>
<h3 class="sub">Touch</h3>
<p class="note">On a phone or tablet the controls appear by themselves. Drag on the left half of the screen to walk. On the ground, drag on the right half to look around (sideways turns, up and down looks up and down), and push the stick to its edge to run. The buttons: ${c.touchButtons.map(b => `<strong>${esc(b)}</strong>`).join(', ')} and <strong>Switch view</strong>. <strong>Menu</strong> pauses the game. A tap on <strong>Switch view</strong> steps to the next view; hold it for ${c.touch.holdSeconds} seconds to open ${c.touch.views.length} buttons, ${c.touch.views.map(v => `<strong>${esc(v)}</strong>`).join(', ')}, then slide onto one and lift, or tap one.</p>
<h3 class="sub">Gamepad</h3>
<p class="note">Plug in or pair a standard gamepad: the left stick or the directional pad walks, the right stick turns on the ground, <strong>${esc(c.pad.accept)}</strong> interacts and confirms, <strong>${esc(c.pad.back)}</strong> goes back, <strong>${esc(c.pad.menu)}</strong> pauses, <strong>${esc(c.pad.switchView)}</strong> switches view, and ${c.pad.run.map(b => `<strong>${esc(b)}</strong>`).join(' or ')} runs (L3 is a click of the left stick). To choose a view directly, hold <strong>${esc(c.pad.switchView)}</strong> and press ${c.pad.choose.map(x => `<strong>${esc(x.button)}</strong> for ${esc(x.view)}`).join(', ')}.</p>
</div>
</div>`;
}

/** The landing page for the games described by `infos` (see `gameInfo`). `studio` says whether the studio is part of the site. */
export function landingPage(infos, { repo = null, manuscripts = [], studio = true } = {}) {
  const first = infos.find(i => i.id === defaultGame()) ?? infos[0];
  const cards = infos.map(i => `<li class="card">
${i.film === null
    ? `<figure class="shot"><img src="${i.unseen}" alt="" width="240" height="160" loading="lazy"><img class="seen" src="${i.picture}" alt="The opening area of ${esc(i.name)} from above, fully explored: coarse and gray at the left, sharp and in color at the right." width="240" height="160" loading="lazy"></figure>`
    : `<figure class="shot"><picture><source media="(prefers-reduced-motion: reduce)" srcset="${i.picture}"><img class="film" src="${i.film}" alt="A short film of ${esc(i.name)} being played, from above: the ground starts gray and coarse and sharpens into color where the player walks." width="${CARD_FILM.size[0]}" height="${CARD_FILM.size[1]}" loading="lazy"></picture></figure>`}
<div class="body">
<h3>${esc(i.name)}</h3>
<p>${esc(i.description)}</p>
<ul>${i.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
<div class="actions"><a class="button" href="${i.play}">Play ${esc(i.name)}</a>${studio ? `<a class="button plain" href="${i.studio}">Open in the studio</a>` : ''}</div>
</div>
</li>`).join('\n');
  const main = `<div class="wrap">
<div class="hero">
<h1><span>Worlds</span> that sharpen and color as you explore.</h1>
<p>Frontier Studio is a free workshop for making exploration games, creature-collecting adventures among them, and the engine that runs them. In every game made with it, a place is gray and coarse until you have been there. Explore it and it sharpens, clears and takes on color.</p>
<p>The games below play right here, in your browser, from this page. There is nothing to install, no account and no download.</p>
<div class="actions">${first ? `<a class="button" href="${first.play}">Play ${esc(first.name)}</a>` : ''}<a class="button plain" href="#games">See all the games</a></div>
</div>
</div>
<section id="games" aria-labelledby="games-h"><div class="wrap">
<h2 id="games-h">The games</h2>
<ul class="games">
${cards}
</ul>
</div></section>
<section id="how" aria-labelledby="how-h"><div class="wrap">
<h2 id="how-h">How to play</h2>
<p class="note">Each game opens with a card over its first picture. Tap it, or press any key, to begin. Walk up to people and things and interact with them; a place you have been to is sharper and more colorful than one you have not. You can see the same world three ways, and switching changes only the camera: from above (top-down), from behind your character (chase) and through their eyes (first person).</p>
${controlsHtml()}
</div></section>
<section id="studio" aria-labelledby="studio-h"><div class="wrap">
<h2 id="studio-h">${studio ? 'The studio' : 'More'}</h2>
${studio ? '<p class="note">The workshop that made these games is on this site too. It opens on the default game, with a picker in its header for the others; it lets you change a game\'s maps, creatures, moves, dialogue and art, and plays your changes at once. Changes stay in your browser until you save them to a file. <a href="studio/index.html">Open the studio</a>.</p>' : ''}
${manuscripts.length > 0 ? `<p class="note">${['', 'A manuscript describes', 'Two manuscripts describe'][manuscripts.length] ?? `${manuscripts.length} manuscripts describe`} how it is built and how to use it: ${manuscripts.map(m => `<a href="${m.path}">${esc(m.title)} (PDF)</a>`).join(' and ')}.</p>` : ''}
${repo ? `<p class="note">The source, the documents and the tools are in the <a href="${esc(repo)}">source repository</a>.</p>` : ''}
</div></section>`;
  return page({ title: 'Frontier Studio: play the games', description: 'Frontier Studio is a free workshop and engine for exploration games whose worlds sharpen and color as you explore. Play the games in your browser.', main, repo, studio });
}

/** The license page. */
export function aboutPage({ repo = null, studio = true } = {}) {
  const main = `<div class="wrap">
<div class="hero">
<h1>About and license</h1>
<p>Frontier Studio is licensed under the <strong>Apache License 2.0</strong>. That covers the studio, the engine, the tools, the documents, and the games, art, text and data that come with it. You may use, copy, change and share all of it, and you may fork it and build on it, including into a proprietary product: the license asks only that you keep the license and the notice with what you pass on and say what you changed, and it grants the patent rights that go with the code. A game you make with the studio is yours; only the engine files it ships carry these terms, and the game's credits say so.</p>
<p>Read the full <a href="LICENSE">license</a> and the <a href="NOTICE">notice</a>. Each game's folder holds a copy of both, and a credits page that names the origin, author and terms of every file it ships.</p>
<p>This site is public: anyone with the link can read and play it.${repo ? ` The <a href="${esc(repo)}">source repository</a> has everything it was built from.` : ''}</p>
</div>
</div>`;
  return page({ title: 'About and license: Frontier Studio', description: 'Frontier Studio is free software under the Apache License 2.0; forks, including proprietary ones, are welcome.', main, repo, studio });
}

const CREDITS_STYLE = 'body{margin:0;padding:1.2rem;background:#111;color:#e6e4de;font:16px/1.6 ui-sans-serif,system-ui,sans-serif}a{color:#8cc4f5}code{font:14px ui-monospace,monospace}main{max-width:46rem;margin:0 auto}ul{padding-left:1.2rem}li{margin:.5rem 0}a:focus-visible{outline:3px solid #f3b45a}';

/** A game's credits as a page: the same words as CREDITS.md, which a browser would offer to download instead of showing. */
export function creditsPage(c, back, note = '') {
  const entry = e => `<li><code>${esc(e.file)}</code><br>Origin: ${esc(e.origin)}<br>Author: ${esc(e.author)}<br>Terms: ${esc(e.terms)}</li>`;
  const body = [
    ...c.folders.map(f => `<h2><code>${esc(f.folder)}/</code></h2><ul>${f.files.map(entry).join('')}</ul>`),
    `<h2>Engine</h2><p>Bundled with the Frontier Studio engine.</p><ul>${c.engine.map(entry).join('')}</ul>`,
    ...(note === '' ? [] : [note]),
  ].join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Credits: ${esc(c.game)}</title>
<style>${CREDITS_STYLE}</style>
</head>
<body>
<main>
<p><a href="${back}">Back to the game</a></p>
<h1>${esc(c.game || 'Credits')}</h1>
<p>Credits for the assets this game ships, from the provenance records kept with them. The game and the engine are under the Apache License 2.0: see <a href="LICENSE">LICENSE</a> and <a href="NOTICE">NOTICE</a>.</p>
${body}
</main>
</body>
</html>
`;
}

// ---- The pieces of a build -----------------------------------------------------------------------------------------

/** The worker's file name, in the game's folder. */
export const WORKER = 'sw.js';
const BAR_MARKER = '<!-- site-bar -->';
const LINK_MARKER = '<!-- site-link -->';
const BAR_STYLE = '#site-bar{position:fixed;top:0;left:0;right:0;height:var(--bar);display:flex;align-items:center;gap:1rem;padding:0 12px;background:#101114;color:#e6e4de;font:15px/1 ui-sans-serif,system-ui,sans-serif;z-index:5}#site-bar a{display:inline-flex;align-items:center;min-height:44px;color:#f3d58a}#site-bar a:focus-visible{outline:3px solid #fff;outline-offset:-3px}#site-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#b9b9c0}:root{--bar:44px}';

/** Replaces `marker` (which must be in `html` exactly once) with `text`; a page that lost its marker is a failure, not a quiet no-op. */
function insertAt(html, marker, text, where) {
  if (html.split(marker).length !== 2) throw new SiteError(`${where} does not hold ${marker} exactly once; the site cannot place its link there.`);
  return html.replace(marker, () => text);
}

const HEAD_MARKER = '<!-- site-head -->';
const WORKER_MARKER = '<!-- site-worker -->';

/** The tags that let a game be installed, shown when its link is pasted, and have a home-screen icon. `siteUrl` (with its closing slash) is the address the whole site is served at, or null when it is not known. */
export function headTags(info, siteUrl, { share: sharePath, pageUrl } = {}) {
  const share = sharePath ?? (siteUrl === null ? `../../${info.share}` : `${siteUrl}${info.share}`);
  const tags = [
    '<link rel="manifest" href="./manifest.webmanifest">',
    `<link rel="icon" href="./icons/icon-${ICON_SIZES[0]}.png" type="image/png">`,
    `<link rel="apple-touch-icon" href="./icons/icon-${ICON_SIZES[0]}.png">`,
    `<meta name="description" content="${esc(info.description)}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${esc(info.name)}">`,
    `<meta property="og:description" content="${esc(info.description)}">`,
    ...(pageUrl !== undefined ? [`<meta property="og:url" content="${pageUrl}">`] : siteUrl === null ? [] : [`<meta property="og:url" content="${siteUrl}${GAMES}/${info.id}/">`]),
    `<meta property="og:image" content="${share}">`,
    `<meta property="og:image:width" content="${SHARE_SIZE[0]}">`,
    `<meta property="og:image:height" content="${SHARE_SIZE[1]}">`,
    `<meta property="og:image:alt" content="The opening area of ${esc(info.name)} from above, fully explored.">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ];
  return tags.join('\n');
}

/** The script that registers the game's worker, where the browser has workers (a secure address); a failure is said in the console, and the game plays as before. */
const WORKER_SCRIPT = `<script>
// Keep the game on this device, so that it starts with no connection after one visit (sw.js lists exactly the files it keeps).
if ('serviceWorker' in navigator) addEventListener('load', function () {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function (error) { console.error('The game could not be kept for offline play: ' + error); });
});
</script>
`;

/** The game's own page, with the bar that links back to the site above it (never over the game), its name as the title, the credits page for its credits link, the tags that make it installable and shareable, and the worker. */
export function sitePlayerPage(html, info, siteUrl, { bar = true, share, pageUrl } = {}) {
  const name = info.name;
  let out = bar ? insertAt(html, BAR_MARKER, `<nav id="site-bar" aria-label="Site"><a href="../../index.html">&larr; All games</a><span>${esc(name)}</span></nav>`, 'player.html') : html;
  out = insertAt(out, HEAD_MARKER, headTags(info, siteUrl, { share, pageUrl }), 'player.html');
  out = insertAt(out, WORKER_MARKER, WORKER_SCRIPT, 'player.html');
  if (!out.includes('</style>')) throw new SiteError('player.html has no style element for the site bar.');
  if (bar) out = out.replace('</style>', () => `${BAR_STYLE}\n</style>`);
  if (!out.includes('<title>Game</title>')) throw new SiteError("player.html's title is not 'Game'; the site sets the title of each game's page.");
  out = out.replace('<title>Game</title>', () => `<title>${esc(name)}</title>`);
  if (!out.includes('href="./CREDITS.md"')) throw new SiteError("player.html's credits link is not ./CREDITS.md; the site points it at the credits page.");
  return out.replace('href="./CREDITS.md"', 'href="./credits.html"');
}

/** The web app manifest of a game: what a phone needs to put it on the home screen and start it full screen from there, inside the game's own folder. */
export function manifestOf(info) {
  const short = info.name.length <= 12 ? info.name : info.name.slice(0, 12).trim();
  return JSON.stringify({
    name: info.name,
    short_name: short,
    description: info.description,
    id: './',
    start_url: './index.html',
    scope: './',
    display: 'fullscreen',
    display_override: ['fullscreen', 'standalone'],
    orientation: 'any',
    background_color: '#000000',
    theme_color: '#000000',
    icons: ICON_SIZES.map(size => ({ src: `icons/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
  }, null, 2) + '\n';
}

/** The version of a game's files: a digest of their names and bytes, so any change to any file is a new version. `files` are paths under `root`, without the worker itself. */
export function versionOf(root, files) {
  const hash = createHash('sha256');
  for (const file of [...files].sort()) {
    const bytes = readFileSync(join(root, file));
    hash.update(`${file}\0${bytes.length}\0`);
    hash.update(bytes);
  }
  return hash.digest('hex').slice(0, 16);
}

/** The prefix of every cache the worker of game `id` makes, so it can tell its own old caches from anything else's. */
export const cachePrefix = id => `frontier:${id}:`;

/**
 * The worker of a game, a file of its own folder. It keeps exactly `files` (paths relative to the game's folder, so relative to its
 * scope), in a cache named for the game and `version`; serves a same-origin GET inside the scope from that cache, else from the
 * network without keeping it; never keeps anything else; and on activating deletes the caches of the game's earlier versions.
 */
export function workerOf(id, version, files) {
  return `// The worker of the game ${id}, written by tools/site.mjs. It keeps exactly the files listed below, so the game starts with no
// connection after one visit. The version is a digest of those files: a new build of the site with any file changed is a new
// version, which fills a cache of its own, takes over, and deletes the old one. Nothing outside this folder is ever kept.
'use strict';
const GAME = ${JSON.stringify(id)};
const VERSION = ${JSON.stringify(version)};
const PREFIX = ${JSON.stringify(cachePrefix(id))};
const CACHE = PREFIX + VERSION;
const FILES = ${JSON.stringify(files)};

const scope = self.registration.scope;
const inScope = (url) => url.origin === new URL(scope).origin && url.href.startsWith(scope);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const requests = FILES.map((file) => new Request(new URL(file, scope), { cache: 'reload' }));
    for (const request of requests) if (!inScope(new URL(request.url))) throw new Error('the game ' + GAME + ' lists ' + request.url + ', which is outside its folder');
    const cache = await caches.open(CACHE);
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !inScope(new URL(request.url))) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(request, { ignoreSearch: true });
    return kept || fetch(request);
  })());
});
`;
}

/** The address the site is served at when the repository is on GitHub: its project page, with a closing slash; null for any other repository or none. */
export function pagesAddress(repo) {
  const m = repo === null ? null : /^https:\/\/github\.com\/([^/]+)\/([^/]+)$/.exec(repo);
  if (!m) return null;
  const owner = m[1].toLowerCase();
  return m[2].toLowerCase() === `${owner}.github.io` ? `https://${owner}.github.io/` : `https://${owner}.github.io/${m[2]}/`;
}

function writeFile(root, rel, data) {
  const target = join(root, rel);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
}

/**
 * What turns an exported game into a page that plays from a link and installs: its own page (title, tags, worker script, the credits page for
 * its credits link), the licence and notice, the manifest and the icons, written into `gameOut` over the export. `bar` is the strip that links
 * back to a site above it; a game served from the root of a branch has none. `share` and `pageUrl` are the share picture's and the page's own
 * address when they are not where a site puts them. `creditsNote` is extra HTML for the credits page. The worker is written by `writeWorkerFile`, last.
 */
export function dressGame(gameOut, info, { siteUrl = null, dir, bar = true, share, pageUrl, creditsNote = '' } = {}) {
  writeFileSync(join(gameOut, 'index.html'), sitePlayerPage(readFileSync(join(gameOut, 'index.html'), 'utf8'), info, siteUrl, { bar, share, pageUrl }));
  writeFileSync(join(gameOut, 'credits.html'), creditsPage(credits(folderOf(info.id, dir)), 'index.html', creditsNote));
  for (const file of ['LICENSE', 'NOTICE']) writeFileSync(join(gameOut, file), readFileSync(join(ROOT, file)));
  // The game on a phone's home screen and with no connection: a manifest and icons, in the game's own folder.
  writeFile(gameOut, 'manifest.webmanifest', manifestOf(info));
  for (const size of ICON_SIZES) writeFile(gameOut, `icons/icon-${size}.png`, iconOf(info.id, size, dir));
}

/** The game's worker, written last: it lists every file of the folder but `leave` (paths or folders under it) and is versioned by their digest. */
export function writeWorkerFile(gameOut, id, leave = []) {
  const kept = walk(gameOut).filter(f => !leave.some(l => f === l || f.startsWith(`${l}/`)));
  writeFile(gameOut, WORKER, workerOf(id, versionOf(gameOut, kept), ['./', ...kept]));
}

/** Every file under the output folder but the marker, sorted. */
const siteFiles = out => walk(out);

/**
 * Builds the site into `outDir` (emptied first; refused when it is not empty and not a previous site build, or overlaps
 * the repository). Returns `{ out, files, bytes, games, repo }`. Options: `repo` (an address, or null for none; default
 * the repository's own), `url` (the address the site is served at, with a closing slash, which the share pictures are named by; default the project page of a GitHub repository, else none), `games` (ids to include; default every game), `studio` (default true), `manuscripts` (default true).
 */
export function buildSite(outDir, options = {}) {
  const repo = options.repo === undefined ? repositoryAddress() : options.repo;
  const siteUrl = options.url === undefined ? pagesAddress(repo) : options.url;
  // The games tracked here, and, when asked, the incubated games whose files are present (a game kept in a repository of its own).
  const known = options.incubated ? presentGameIds() : gameIds();
  const ids = options.games ?? known;
  const unknown = ids.filter(id => !known.includes(id));
  if (unknown.length > 0) throw new SiteError(`no such game: ${unknown.join(', ')}. The games are: ${known.join(', ') || 'none'}.`);
  if (ids.length === 0) throw new SiteError('there is no game to put on the site.');
  const infos = ids.map(id => gameInfo(id)); // reads every game first, so a game with a problem stops the build before the folder is emptied
  const out = prepareOutDir(outDir);

  for (const info of infos) {
    const gameOut = join(out, GAMES, info.id);
    exportGame(join(ROOT, GAMES, info.id), gameOut);
    dressGame(gameOut, info, { siteUrl, dir: join(ROOT, GAMES, info.id) });
    writeFile(out, info.picture, pictureOf(info.id, 1));
    writeFile(out, info.unseen, pictureOf(info.id, 0));
    writeFile(out, info.share, shareOf(info.id));
    const film = filmOf(info.id);
    if (film !== null) writeFile(out, info.film, film);
    writeWorkerFile(gameOut, info.id);
  }

  if (options.studio !== false) {
    const studioOut = join(out, 'studio');
    build(studioOut);
    // The studio's copy holds the games tracked here (an incubated game is played from its own page of the site, not opened in the site's studio).
    // The studio's copy of games/ is data; a game's own scripts (checks.mjs, playthrough.mjs) import the repository's tools and belong nowhere on a site.
    for (const id of gameIds()) for (const entry of readdirSync(join(studioOut, GAMES, id))) if (entry.endsWith('.mjs')) rmSync(join(studioOut, GAMES, id, entry));
    const studioPage = join(studioOut, 'index.html');
    writeFileSync(studioPage, insertAt(readFileSync(studioPage, 'utf8'), LINK_MARKER, '<a href="../index.html" class="dim">All games</a>', 'index.html'));
    buildEngine(join(out, 'engine')); // the engine as one module and its types, beside the studio, for programs that import it
  }

  const manuscripts = [];
  if (options.manuscripts !== false) {
    for (const name of manuscriptNames()) {
      const pdf = pdfFile(name);
      if (!existsSync(pdf)) continue;
      writeFile(out, `manuscripts/${name}.pdf`, readFileSync(pdf));
      manuscripts.push({ path: `manuscripts/${name}.pdf`, title: MANUSCRIPTS[name].title });
    }
  }

  writeFile(out, 'index.html', landingPage(infos, { repo, manuscripts, studio: options.studio !== false }));
  writeFile(out, 'about.html', aboutPage({ repo, studio: options.studio !== false }));
  writeFile(out, '.nojekyll', '');
  for (const file of ['LICENSE', 'NOTICE']) writeFile(out, file, readFileSync(join(ROOT, file)));

  const files = siteFiles(out);
  const bytes = files.reduce((n, f) => n + statSync(join(out, f)).size, 0);
  return { out, files, bytes, games: ids, repo, url: siteUrl };
}

// ---- The check -----------------------------------------------------------------------------------------------------

const TAG = /<(\w+)\b([^>]*)>/g;
const ATTRIBUTE = /\s(href|src|srcset|action|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const ID_ATTRIBUTE = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const NETWORK_API = /\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/;
const stripComments = code => code.replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`\\])\/\/[^\n]*/g, '$1');

/** `target` as a path inside `root`, relative to the folder of `fromFile` (itself relative to `root`), or a reason it is not one. */
function resolveInside(root, fromFile, target) {
  const clean = target.split('#')[0].split('?')[0];
  if (clean === '') return { path: fromFile };
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean) || clean.startsWith('//')) return { reason: 'is an absolute or external address' };
  if (clean.startsWith('/')) return { reason: 'is an absolute path, which breaks when the site is served from a sub-path' };
  const joined = posix.normalize(posix.join(posix.dirname(fromFile), decodeURI(clean)));
  if (joined.startsWith('..')) return { reason: 'leaves the site folder' };
  return { path: joined };
}

const existsAs = (root, rel) => {
  const full = join(root, rel);
  if (!existsSync(full)) return null;
  if (statSync(full).isDirectory()) return existsSync(join(full, 'index.html')) ? posix.join(rel, 'index.html').replace(/^\.\//, '') : null;
  return rel;
};

/** Every link and fetch target in the HTML and JS files of the folder `out`, as sentences for each one that does not resolve inside it, or reaches an outside address. */
export function linkProblems(out, { repo = null } = {}) {
  const problems = [];
  const files = walk(out);
  const idsOf = new Map();
  const readIds = rel => {
    if (!idsOf.has(rel)) idsOf.set(rel, new Set([...readFileSync(join(out, rel), 'utf8').matchAll(ID_ATTRIBUTE)].map(m => m[1] ?? m[2])));
    return idsOf.get(rel);
  };
  for (const file of files.filter(f => f.endsWith('.html'))) {
    const html = readFileSync(join(out, file), 'utf8');
    const references = [...html.matchAll(TAG)].flatMap(t => [...t[2].matchAll(ATTRIBUTE)].map(a => [t[1], a[1], a[2] ?? a[3]]));
    for (const [tag, attr, value] of references) {
      const target = value.trim();
      if (target === '' || /^(mailto|tel|data|javascript):/i.test(target)) {
        if (/^javascript:/i.test(target)) problems.push(`${file}: <${tag} ${attr}="${target}"> runs script from an address`);
        continue;
      }
      // A link a person follows may go to the source repository; nothing is fetched when the page loads for an anchor.
      if (tag.toLowerCase() === 'a' && attr.toLowerCase() === 'href' && repo !== null && target === repo) continue;
      const hash = target.includes('#') ? target.split('#')[1] : null;
      const r = resolveInside(out, file, target);
      if (r.reason) {
        problems.push(`${file}: <${tag} ${attr}="${target}"> ${r.reason}`);
        continue;
      }
      const found = existsAs(out, r.path);
      if (found === null) {
        problems.push(`${file}: <${tag} ${attr}="${target}"> points at ${r.path}, which is not in the site`);
        continue;
      }
      if (hash && found.endsWith('.html') && !readIds(found).has(hash)) problems.push(`${file}: <${tag} ${attr}="${target}"> names #${hash}, which ${found} does not have`);
    }
    for (const style of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>|\sstyle\s*=\s*"([^"]*)"/gi)) {
      const css = style[1] ?? style[2] ?? '';
      for (const u of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)|@import\s+['"]?([^'";\s]+)/gi)) {
        const target = (u[1] ?? u[2]).trim();
        if (!target.startsWith('data:')) problems.push(`${file}: a stylesheet loads ${target}`);
      }
    }
    if (/<script\b[^>]*\ssrc\s*=/i.test(html)) {
      for (const s of html.matchAll(/<script\b[^>]*\ssrc\s*=\s*"([^"]*)"/gi)) {
        const r = resolveInside(out, file, s[1]);
        if (r.reason) problems.push(`${file}: <script src="${s[1]}"> ${r.reason}`);
      }
    }
  }
  const IMPORT = /(?:^|[\s;}])(?:import|export)\b[^'"\n;]*?\bfrom\s*['"]([^'"]+)['"]|(?:^|[\s;}])import\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  const LITERAL_CALL = /\b(?:fetch|new URL|new Worker|new Image|importScripts)\s*\(\s*(['"`])([^'"`]*)\1|\.(?:src|href)\s*=\s*(['"`])([^'"`]*)\3/g;
  for (const file of files.filter(f => f.endsWith('.js'))) {
    const code = stripComments(readFileSync(join(out, file), 'utf8'));
    if (NETWORK_API.test(code)) problems.push(`${file}: uses ${code.match(NETWORK_API)[1]}, which reaches the network; the site loads nothing but its own files by fetch`);
    for (const m of code.matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec.startsWith('./') && !spec.startsWith('../')) {
        problems.push(`${file}: imports '${spec}', which is not a relative path`);
        continue;
      }
      const r = resolveInside(out, file, spec);
      if (r.reason || !existsSync(join(out, r.path))) problems.push(`${file}: imports '${spec}', which ${r.reason ?? `is not in the site (${r.path})`}`);
    }
    for (const m of code.matchAll(LITERAL_CALL)) {
      const target = m[2] ?? m[4];
      if (target === undefined || target.includes('${') || target === '') continue; // a computed address is checked by running the game
      const r = resolveInside(out, file, target);
      if (r.reason) problems.push(`${file}: reaches for '${target}', which ${r.reason}`);
      else if (!/^[A-Za-z]+:/.test(target) && !target.startsWith('data:') && existsAs(out, r.path) === null) problems.push(`${file}: reaches for '${target}', which is not in the site (${r.path})`);
    }
  }
  return problems;
}

/** Whether two folders hold the same files with the same bytes. */
export function sameFolder(a, b) {
  const x = walk(a);
  const y = walk(b);
  if (JSON.stringify(x) !== JSON.stringify(y)) return [`the two builds wrote different lists of files`];
  return x.filter(f => !readFileSync(join(a, f)).equals(readFileSync(join(b, f)))).map(f => `the two builds differ in ${f}`);
}

/** The files a game's worker keeps, as its own text lists them (relative to the game's folder), or null when the text has no such list. */
export function keptFiles(workerText) {
  const m = /^const FILES = (\[.*\]);$/m.exec(workerText);
  if (!m) return null;
  const list = JSON.parse(m[1]);
  return Array.isArray(list) && list.every(f => typeof f === 'string') ? list : null;
}

/**
 * What a game's offline play and installation must hold (Q-16), as sentences for each thing that does not: the worker keeps exactly the
 * files the build wrote to the game's folder (and the folder's own address, which the browser asks for when the game is opened), is
 * versioned by their digest, and reaches for nothing outside the site; the manifest starts the game inside its folder with icons that
 * exist and are the size they say; the page links the manifest and registers the worker; the share picture exists, and an absolute
 * address in the page's tags is under the address the site is built for. `url` is that address, or null when none was given.
 */
export function offlineProblems(out, ids, { url = null } = {}) {
  const problems = [];
  for (const id of ids) {
    const dir = join(out, GAMES, id);
    const at = `${GAMES}/${id}`;
    if (!existsSync(join(dir, WORKER))) {
      problems.push(`${at}/${WORKER} is not there; the game cannot start with no connection`);
      continue;
    }
    const text = readFileSync(join(dir, WORKER), 'utf8');
    const files = walk(dir).filter(f => f !== WORKER);
    const kept = keptFiles(text);
    if (kept === null) problems.push(`${at}/${WORKER} does not list the files it keeps`);
    else {
      const want = ['./', ...files];
      for (const f of want) if (!kept.includes(f)) problems.push(`${at}/${WORKER} does not keep ${f}, which the build wrote, so it would be missing with no connection`);
      for (const f of kept) if (!want.includes(f)) problems.push(`${at}/${WORKER} keeps ${f}, which the build did not write`);
      if (new Set(kept).size !== kept.length) problems.push(`${at}/${WORKER} lists a file twice`);
    }
    const version = /^const VERSION = "([0-9a-f]+)";$/m.exec(text)?.[1];
    if (version !== versionOf(dir, files)) problems.push(`${at}/${WORKER}: its version is not the digest of the files it keeps (${versionOf(dir, files)}), so a changed file would not replace the cached copy`);
    if (!text.includes(`const PREFIX = ${JSON.stringify(cachePrefix(id))};`)) problems.push(`${at}/${WORKER}: its caches are not named ${cachePrefix(id)}<version>, so it could not tell its own old ones`);
    const outside = stripComments(text).match(/importScripts|XMLHttpRequest|WebSocket|EventSource|sendBeacon|https?:\/\//);
    if (outside) problems.push(`${at}/${WORKER} mentions ${outside[0]}, which reaches outside the game's folder`);
    // The manifest.
    try {
      const manifest = JSON.parse(readFileSync(join(dir, 'manifest.webmanifest'), 'utf8'));
      if (manifest.scope !== './' || manifest.start_url !== './index.html' || !files.includes('index.html')) problems.push(`${at}/manifest.webmanifest does not start the game inside its own folder (scope './', start_url './index.html')`);
      for (const k of ['name', 'short_name', 'background_color', 'theme_color', 'display']) if (typeof manifest[k] !== 'string' || manifest[k] === '') problems.push(`${at}/manifest.webmanifest has no ${k}`);
      for (const icon of manifest.icons ?? []) {
        if (!files.includes(icon.src)) problems.push(`${at}/manifest.webmanifest names the icon ${icon.src}, which is not in the folder`);
        else {
          const png = decodePng(readFileSync(join(dir, icon.src)));
          if (icon.sizes !== `${png.width}x${png.height}`) problems.push(`${at}/manifest.webmanifest says ${icon.src} is ${icon.sizes}, and it is ${png.width}x${png.height}`);
        }
      }
      const sizes = (manifest.icons ?? []).map(i => i.sizes);
      for (const size of ICON_SIZES) if (!sizes.includes(`${size}x${size}`)) problems.push(`${at}/manifest.webmanifest has no ${size}x${size} icon, which a phone needs to install the game`);
    } catch (error) {
      if (!(error instanceof SyntaxError) && error.code !== 'ENOENT') throw error;
      problems.push(`${at}/manifest.webmanifest ${error.code === 'ENOENT' ? 'is not there' : 'is not valid JSON'}`);
    }
    // The page.
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    if (!html.includes('<link rel="manifest" href="./manifest.webmanifest">')) problems.push(`${at}/index.html does not link its manifest`);
    if (!html.includes(`register('./${WORKER}'`)) problems.push(`${at}/index.html does not register ${WORKER}`);
    const tag = name => new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`).exec(html)?.[1];
    for (const k of ['og:title', 'og:description', 'og:image', 'description']) if (!tag(k)) problems.push(`${at}/index.html has no ${k} tag, so a pasted link would not show the game`);
    const image = tag('og:image');
    if (image) {
      const rel = /^https?:\/\//.test(image) ? (url !== null && image.startsWith(url) ? image.slice(url.length) : null) : posix.normalize(posix.join(at, image));
      if (rel === null) problems.push(`${at}/index.html: og:image ${image} is not under the address the site is built for${url === null ? ' (none was given)' : ` (${url})`}`);
      else if (!existsSync(join(out, rel))) problems.push(`${at}/index.html: og:image ${image} is not in the site (${rel})`);
    }
    for (const m of html.matchAll(/<meta [^>]*content="(https?:\/\/[^"]*)"/g)) if (url === null || !m[1].startsWith(url)) problems.push(`${at}/index.html has an absolute address ${m[1]} that is not under the address the site is built for`);
  }
  return problems;
}

/**
 * Boots the entry page of each game of the site folder `out` in Node, against stand-ins for the browser, at the
 * address a sub-path host would give it (tests/support/player-page.ts), and reports what stops it: a failure shown
 * in the page, an address outside the folder, no first frame, a card that does not say how to start, a game that
 * does not step once started.
 */
export async function bootProblems(out, ids) {
  const { withPlayerPage } = await import('../tests/support/player-page.ts');
  const problems = [];
  for (const id of ids) {
    const gameDir = join(out, GAMES, id);
    const page = `${GAMES}/${id}/index.html`;
    // Node reads a .js file as a module only beside a package.json that says so; the temporary copy is given one.
    const marker = join(gameDir, 'package.json');
    writeFileSync(marker, '{"type":"module"}\n');
    try {
      await withPlayerPage({
        files: path => (existsSync(join(out, path)) && statSync(join(out, path)).isFile() ? readFileSync(join(out, path)) : null),
        page,
        entry: { module: join(gameDir, 'src/player/main.js') },
      }, p => {
        const at = `${page}`;
        if (p.failure.textContent !== '') problems.push(`${at}: the page showed a failure: ${p.failure.textContent}`);
        problems.push(...p.escapes.map(e => `${at}: ${e}`));
        const first = p.canvas.drawn[0];
        if (!first || first.lit === 0) problems.push(`${at}: the game drew no first frame`);
        else if (p.start.hidden || !/start/i.test(p.start.textContent)) problems.push(`${at}: the first frame has no visible "tap to start"`);
        // Everything the page asked for while it booted must be a file the worker keeps, or the game would not start with no connection.
        const kept = existsSync(join(gameDir, WORKER)) ? keptFiles(readFileSync(join(gameDir, WORKER), 'utf8')) : null;
        if (kept !== null) {
          for (const raw of p.fetched) {
            const file = posix.normalize(posix.join(posix.dirname(page), decodeURI(raw.split('?')[0].split('#')[0]))).slice(`${GAMES}/${id}/`.length);
            if (!kept.includes(file)) problems.push(`${at}: the game asked for ${raw} (${file}), which its worker does not keep, so it would not start with no connection`);
          }
        }
        p.start.dispatch('click', {});
        const drawn = p.canvas.drawn.length;
        p.run(30);
        if (p.failure.textContent !== '') problems.push(`${at}: the page showed a failure after the start: ${p.failure.textContent}`);
        if (p.canvas.drawn.length <= drawn) problems.push(`${at}: the game drew nothing after the start`);
        if (!p.start.hidden) problems.push(`${at}: the card stayed up after the start`);
      });
    } catch (error) {
      problems.push(`${page}: the game did not boot: ${error?.message ?? error}`);
    } finally {
      rmSync(marker, { force: true });
    }
  }
  return problems;
}

/** Everything the site must hold at its root. */
const ROOT_FILES = ['index.html', 'about.html', 'LICENSE', 'NOTICE', '.nojekyll', MARKER, 'studio/index.html'];

/** Builds the whole site into a temporary folder, twice, and returns `{ problems, files, bytes }` for what is wrong with it. */
export async function checkSite(options = {}) {
  const a = mkdtempSync(join(tmpdir(), 'frontier-site-'));
  const b = mkdtempSync(join(tmpdir(), 'frontier-site-'));
  try {
    const built = buildSite(a, options);
    buildSite(b, options);
    const problems = [];
    const have = new Set(built.files);
    for (const f of options.studio === false ? ROOT_FILES.filter(f => !f.startsWith('studio/')) : ROOT_FILES) if (!have.has(f) && !(f === MARKER && existsSync(join(a, MARKER)))) problems.push(`the site has no ${f}`);
    for (const id of built.games) for (const f of [`${GAMES}/${id}/index.html`, `${GAMES}/${id}/${WORKER}`, `${GAMES}/${id}/manifest.webmanifest`, `${GAMES}/${id}/LICENSE`, `${GAMES}/${id}/NOTICE`, `${GAMES}/${id}/credits.html`, `${GAMES}/${id}/CREDITS.md`, `${GAMES}/${id}/project.json`, built.files.includes(`${PICTURES}/${id}.png`) ? '' : `${PICTURES}/${id}.png`]) if (f && !have.has(f)) problems.push(`the site has no ${f}`);
    problems.push(...sameFolder(a, b));
    problems.push(...linkProblems(a, { repo: built.repo }));
    const landing = readFileSync(join(a, 'index.html'), 'utf8');
    for (const id of built.games) if (!landing.includes(`href="${GAMES}/${id}/index.html"`)) problems.push(`the landing page does not link to ${id}`);
    if (options.studio !== false) {
      const index = JSON.parse(readFileSync(join(a, 'studio', GAMES, 'index.json'), 'utf8'));
      for (const g of index.games) {
        const project = join(a, 'studio', g.path, 'project.json');
        if (!existsSync(project)) {
          problems.push(`studio/${GAMES}/index.json lists ${g.id}, but studio/${g.path}project.json is not there`);
          continue;
        }
        // The studio fetches these by computed address, so each is looked for where the page will ask.
        const stored = JSON.parse(readFileSync(project, 'utf8'));
        const wanted = [...mapNames(stored).map(n => `maps/${n}.json`), ...languageNames(stored).map(c => `strings/${c}.json`), ...atlasNames(stored).map(f => `art/${f}`)];
        for (const f of wanted) if (!existsSync(join(a, 'studio', g.path, f))) problems.push(`studio/${g.path}${f} is not there, and the studio asks for it when it opens ${g.id}`);
      }
      if (!index.games.some(g => g.id === index.default)) problems.push(`studio/${GAMES}/index.json names the default game ${index.default}, which it does not list`);
    }
    problems.push(...offlineProblems(a, built.games, { url: built.url }));
    problems.push(...(await bootProblems(a, built.games)));
    return { problems, files: built.files.length, bytes: built.bytes };
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
}

// ---- Publishing, without touching GitHub ---------------------------------------------------------------------------

const quote = text => `'${String(text).replace(/'/g, `'\\''`)}'`;

/**
 * The commands a person would run to publish the folder `tree` as the newest commit of a gh-pages branch from a clean temporary
 * clone, and what to set in the repository's Pages settings, as lines of text. Nothing here is run by this tool.
 */
export function publishInstructions(tree, repo) {
  const remote = repo === null ? '<the repository address>' : `${repo}.git`;
  return [
    `The folder ${tree} is the root of the site as it should appear on a gh-pages branch. This tool has not published anything and never contacts GitHub.`,
    '',
    'To publish it, run these commands yourself. They work in a new temporary clone, so your working copy is not touched. The first publish makes the gh-pages branch; each later one adds a commit on top of it, so nothing is ever forced:',
    '',
    `  site=${quote(tree)}`,
    `  work="$(mktemp -d)"`,
    `  git clone --no-checkout ${quote(remote)} "$work/pages"`,
    `  cd "$work/pages"`,
    '  git switch gh-pages 2>/dev/null || git switch --orphan gh-pages',
    '  git rm -r -q --ignore-unmatch .',
    '  cp -R "$site"/. .',
    '  git add --all',
    `  git commit -m 'Publish the site'`,
    '  git push origin gh-pages',
    '',
    "Then, on GitHub, open the repository's Settings, then Pages, and set Build and deployment: Source to \"Deploy from a branch\", Branch to gh-pages and the folder to / (root). The site appears at https://<user>.github.io/<repository>/ after a minute.",
    '',
    'This site is public: anyone with the address can read and play it, even when the repository is private. Whether a private repository can publish Pages at all depends on the plan of its owner. docs/EXPORT.md, "A public site", says more.',
  ];
}

// ---- Command line --------------------------------------------------------------------------------------------------

const mb = bytes => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/**
 * The `site` command: `{ ok, ..., text, problems? }`. Options: `{ check, branchTree, repo }`; `outDir` is the folder to build into.
 * Used by `frontier site`, which wraps a failure in its own error type, and by this file's own command line.
 */
export async function siteCommand({ outDir, check = false, branchTree, repo, url, incubated = false }) {
  // An address typed here goes into public pages: credentials in it are dropped, and a value that is no address is refused.
  const address = repo === undefined || repo === 'none' ? null : publicAddress(repo);
  if (repo !== undefined && repo !== 'none' && address === null) throw new SiteError(`--repo ${repo} is not an http(s) or git address; pass an address, or "none" for no source link.`);
  let siteUrl;
  if (url !== undefined) {
    // The address the site is served at, with a closing slash, goes into the share tags of the game pages; it is an address, not a credential.
    const parsed = /^https?:\/\/[^\s/?#@]+(\/[^\s?#]*)?$/.test(url) ? url : null;
    if (parsed === null) throw new SiteError(`--url ${url} is not an http(s) address; pass the address the site will be served at, such as https://example.github.io/frontier/`);
    siteUrl = parsed.endsWith('/') ? parsed : `${parsed}/`;
  }
  const options = { ...(repo === undefined ? {} : { repo: address }), ...(siteUrl === undefined ? {} : { url: siteUrl }), ...(incubated ? { incubated: true } : {}) };
  if (check) {
    const result = await checkSite(options);
    if (result.problems.length > 0) return { ok: false, problems: result.problems.map(message => ({ path: '', message })), text: `the site has ${count(result.problems.length, 'problem')}` };
    return { ok: true, files: result.files, bytes: result.bytes, text: `ok: the site builds twice identically, every link and fetch resolves inside it, every game boots and draws a first frame, and the studio's data is all there (its page code is not run); ${result.files} files, ${mb(result.bytes)}` };
  }
  const target = branchTree ?? outDir ?? DEFAULT_OUT;
  const built = buildSite(target, options);
  const lines = [`built ${built.files.length} files (${mb(built.bytes)}) into ${built.out}: ${built.games.length === 1 ? '1 game' : `${built.games.length} games`}${built.repo ? `, source link ${built.repo}` : ', no source link (pass --repo <address>)'}`];
  if (branchTree !== undefined) lines.push('', ...publishInstructions(built.out, built.repo));
  return { ok: true, out: built.out, files: built.files.length, bytes: built.bytes, text: lines.join('\n') };
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const value = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const flagValues = new Set(['--branch-tree', '--repo', '--url']);
  const positional = args.filter((a, i) => !a.startsWith('--') && !flagValues.has(args[i - 1]));
  let code = 0;
  try {
    const result = await siteCommand({ outDir: positional[0], check: args.includes('--check'), branchTree: value('--branch-tree'), repo: value('--repo'), url: value('--url') });
    console.log(result.text);
    for (const p of result.problems ?? []) console.error(p.message);
    code = result.ok ? 0 : 1;
  } catch (error) {
    if (!(error instanceof SiteError)) throw error;
    for (const p of error.problems) console.error(p);
    code = 1;
  }
  process.exitCode = code;
}

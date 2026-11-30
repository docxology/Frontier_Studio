// The page script of tools/gl-compare.html: boots a game in the browser, draws each comparison scene with the software view and with the
// WebGL2 view, and shows both, their difference and D-02's verdict. It is glue: what is compared, and how, is src/gl/compare.ts, which
// tests/gl-compare.test.ts runs on the shader's text in Node; only what a GPU does differently can show here.
//
//   node tools/frontier.mjs studio   (or: node tools/serve.mjs)   then open   /tools/gl-compare.html   (?game=<id> for another game)

import { languageNames } from '../src/content/strings.ts';
import { D02, compareFrames, compareScenes, differenceFrame, meetsD02, runScene } from '../src/gl/compare.ts';
import { createGlTopDownFor } from '../src/gl/webgl.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { bootProject, mapNames } from '../src/runtime/boot.ts';
import { step } from '../src/sim/step.ts';
import { IDLE } from '../src/sim/state.ts';
import { loadAtlases } from '../src/web/atlasLoader.ts';

const $ = id => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element '${id}'.`);
  return el;
};

function fail(error) {
  const box = $('failure');
  box.hidden = false;
  box.textContent = error instanceof Error ? error.stack ?? error.message : String(error);
  throw error;
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} could not be loaded (HTTP ${response.status}).`);
  return response.json();
}

/** Fetches a game once and returns a function that boots a fresh state of it each call. */
async function loadGame(id) {
  const base = `/games/${encodeURIComponent(id)}/`;
  const stored = await fetchJson(`${base}project.json`);
  const maps = {};
  for (const name of mapNames(stored)) maps[name] = await fetchJson(`${base}maps/${name}.json`);
  const strings = {};
  for (const code of languageNames(stored)) strings[code] = await fetchJson(`${base}strings/${code}.json`);
  const atlases = await loadAtlases(stored, base);
  return () => bootProject(structuredClone(stored), { maps: structuredClone(maps), atlases, strings }).state;
}

const gpuCanvas = document.createElement('canvas'); // never shown: its pixels are read back
let reportNow = null;
const gpu = createGlTopDownFor(gpuCanvas, report => {
  reportNow = report;
  showReport();
});

function describeGpu() {
  const gl = gpuCanvas.getContext('webgl2');
  if (!gl) return 'WebGL2: not available in this browser. The GPU view falls back to the reference on every frame, so every row below reads as software.';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return `WebGL2: available. ${gl.getParameter(gl.VERSION)}; ${name}. Highest float precision in fragment shaders: ${gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision} bits (the shader needs 23).`;
}

function showReport() {
  const el = $('fallback');
  if (!reportNow) { el.textContent = ''; return; }
  el.textContent = reportNow.renderer === 'gpu' ? '' : `The middle picture is the reference's, not the GPU's, because: ${reportNow.reasons.join(' ')}`;
}

function paint(canvas, frame, scale) {
  canvas.width = frame.width;
  canvas.height = frame.height;
  canvas.style.width = `${frame.width * scale}px`;
  canvas.style.height = `${frame.height * scale}px`;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(frame.data), frame.width, frame.height), 0, 0);
}

const percent = v => `${(v * 100).toFixed(3)}%`;

function showStats(stats, report) {
  const verdict = $('verdict');
  const meets = meetsD02(stats);
  const software = report && report.renderer === 'software';
  verdict.textContent = software ? 'Not compared (the GPU did not draw it).' : meets ? 'Meets D-02.' : 'Does NOT meet D-02.';
  verdict.className = software ? '' : meets ? 'good' : 'bad';
  $('stats').textContent = `Largest channel difference ${stats.max}${stats.at ? ` at (${stats.at.x}, ${stats.at.y})` : ''}; ${percent(stats.within)} of ${stats.pixels} pixels within ${D02.near}. Limits: ${percent(D02.share)} within ${D02.near}, none above ${D02.worst}.`;
}

let boot = null;
const scenes = compareScenes();
const select = $('scene');
for (const s of scenes) select.append(new Option(`${s.id}: ${s.label}`, s.id));

function drawOne() {
  const scene = scenes.find(s => s.id === select.value);
  const scale = Number($('scale').value);
  $('scene-text').textContent = `${scene.label} Where to look: ${scene.why}`;
  const r = runScene(scene, boot, gpu);
  paint($('ref'), r.reference, scale);
  paint($('gpu'), r.drawn, scale);
  paint($('diff'), differenceFrame(r.reference, r.drawn), scale);
  showStats(r.stats, r.report);
  return r;
}

const results = [];
window.__glCompare = { results, scenes: scenes.map(s => s.id) };

function runAll() {
  const body = $('table').querySelector('tbody');
  body.replaceChildren();
  results.length = 0;
  for (const scene of scenes) {
    const r = runScene(scene, boot, gpu);
    const row = {
      scene: scene.id,
      renderer: r.report ? r.report.renderer : 'none',
      reasons: r.report ? r.report.reasons : [],
      largestDifference: r.stats.max,
      within2: r.stats.within,
      meetsD02: r.meets,
    };
    results.push(row);
    const tr = body.insertRow();
    for (const [text, cls] of [[row.scene, ''], [row.renderer === 'gpu' ? 'GPU' : `software (${row.reasons.join(' ')})`, ''], [String(row.largestDifference), 'num'], [percent(row.within2), 'num'], [row.renderer === 'gpu' ? (row.meetsD02 ? 'meets' : 'FAILS') : 'not compared', '']]) {
      const td = tr.insertCell();
      td.textContent = text;
      if (cls) td.className = cls;
    }
  }
  $('json').textContent = JSON.stringify(results, null, 2);
  const gpuRows = results.filter(r => r.renderer === 'gpu');
  const worst = Math.max(0, ...gpuRows.map(r => r.largestDifference));
  $('timing').textContent = `${gpuRows.length} of ${results.length} scenes drawn by the GPU; the largest channel difference over them is ${worst} of 255; ${gpuRows.filter(r => !r.meetsD02).length} fail D-02.`;
}

/**
 * The context-loss path the player and the Playtest rely on (src/gl/webgl.ts): lose the context with WEBGL_lose_context, draw (the
 * picture must be the reference's, with the reason 'context was lost'), restore it, draw again (the GPU's picture, drawn from a program
 * and textures made again). The result is written under the table and into window.__glCompare.contextLoss.
 */
async function loseAndRestore() {
  const gl = gpuCanvas.getContext('webgl2');
  const ext = gl && gl.getExtension('WEBGL_lose_context');
  const out = $('timing');
  if (!ext) { out.textContent = 'This browser gives no WEBGL_lose_context, so the loss cannot be staged here.'; return; }
  const scene = scenes.find(s => s.id === select.value);
  const steps = [];
  const note = (what, r) => steps.push({ step: what, renderer: r.report ? r.report.renderer : 'none', reasons: r.report ? r.report.reasons : [], meetsD02: r.meets });
  note('before', runScene(scene, boot, gpu));
  ext.loseContext();
  note('lost', runScene(scene, boot, gpu));
  ext.restoreContext();
  for (let i = 0; i < 100 && gl.isContextLost(); i++) await new Promise(resolve => setTimeout(resolve, 20));
  note(gl.isContextLost() ? 'restore requested; still lost after 2 s' : 'restored', runScene(scene, boot, gpu));
  window.__glCompare.contextLoss = steps;
  out.textContent = steps.map(s => `${s.step}: ${s.renderer}${s.reasons.length ? ` (${s.reasons.join(' ')})` : ''}${s.renderer === 'gpu' ? (s.meetsD02 ? ', meets D-02' : ', FAILS D-02') : ''}`).join(' | ');
}

function timeFrames() {
  const scene = scenes.find(s => s.id === select.value);
  const state = boot();
  const options = scene.setup(state);
  const frame = createFrame(scene.width, scene.height);
  const time = view => {
    for (let i = 0; i < 10; i++) view(state, frame, options); // warm up: compile, first upload, the engine's caches
    const t0 = performance.now();
    for (let i = 0; i < 120; i++) view(state, frame, options);
    return (performance.now() - t0) / 120;
  };
  const soft = time(drawTopDown);
  const hard = time(gpu.view);
  $('timing').textContent = `${scene.id}, ${scene.width} by ${scene.height}: software ${soft.toFixed(2)} ms a frame; WebGL2 (with the pixels read back and the figures drawn over them) ${hard.toFixed(2)} ms a frame. Informational: D-02 sets no speed.`;
}

// Live: walk the real game, drawing both views each frame.
const held = new Set();
window.addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) { held.add(e.key); if ($('live').checked) e.preventDefault(); } });
window.addEventListener('keyup', e => held.delete(e.key));
let liveState = null;
let liveWorst = 0;
function liveFrame(last) {
  if (!$('live').checked) { liveState = null; return; }
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  if (liveState.battle !== null) { liveState = boot(); liveWorst = 0; } // this page has no battle screen: an encounter starts the walk again
  step(liveState, { ...IDLE, axisX: (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0), axisY: (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0) }, dt);
  const scale = Number($('scale').value);
  const { width, height } = scenes[0];
  const a = createFrame(width, height);
  const b = createFrame(width, height);
  drawTopDown(liveState, a);
  gpu.view(liveState, b);
  const stats = compareFrames(a, b);
  liveWorst = Math.max(liveWorst, stats.max);
  paint($('ref'), a, scale);
  paint($('gpu'), b, scale);
  paint($('diff'), differenceFrame(a, b), scale);
  showStats(stats, gpu.last());
  $('timing').textContent = `Live: the largest difference since you switched it on is ${liveWorst}. Walk onto unexplored ground and watch the veil lift; the two should stay together.`;
  requestAnimationFrame(() => liveFrame(now));
}

async function start() {
  $('gpu-info').textContent = describeGpu();
  if ($('game').value.trim() === '') $('game').value = (await fetchJson('/games/index.json')).default; // the studio's own default game
  boot = await loadGame($('game').value.trim());
  drawOne();
}

$('draw').addEventListener('click', () => { try { drawOne(); } catch (e) { fail(e); } });
$('scene').addEventListener('change', () => { try { drawOne(); } catch (e) { fail(e); } });
$('scale').addEventListener('change', () => { try { drawOne(); } catch (e) { fail(e); } });
$('all').addEventListener('click', () => { try { runAll(); } catch (e) { fail(e); } });
$('lose').addEventListener('click', () => loseAndRestore().catch(fail));
$('time').addEventListener('click', () => { try { timeFrames(); } catch (e) { fail(e); } });
$('game').addEventListener('change', () => { start().catch(fail); });
$('live').addEventListener('change', () => {
  if (!$('live').checked) return;
  liveState = boot();
  liveWorst = 0;
  requestAnimationFrame(t => liveFrame(t));
});

const wanted = new URLSearchParams(window.location.search).get('game');
if (wanted) $('game').value = wanted;
start().catch(fail);

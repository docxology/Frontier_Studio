// The playtest's "Tools" panel: overlays, click tools, the time scale, the second view and the
// recording buttons. Browser-only glue; every decision it makes is a pure function in tools.ts
// or overlays.ts. The playtest page (index.ts) hands in a port and hooks four calls into its loop.

                                                        
import { createFrame,            } from '../../render/frame.js';
                                                      
import { REPLAY_DT } from '../../sim/replay.js';
                                                              
import { VIEW_ORDER, nextView, tileView, viewInfo, viewNamed } from '../../sim/view.js';
import { drawOverlays, isOverlayName, OVERLAY_LABELS, OVERLAY_NAMES,                  } from './overlays.js';
import {
  brushTiles, checkRecordingText, checkTimeScale, clientToFrame, fillExploration, framePixelToTile, lineTiles, orThrow,
  paintExploration, refusedWhileRecording, scaledSeconds, setAllBeacons, setBeacon, teleportTo, TIME_SCALES,                                                
} from './tools.js';
import { flagRows, setFlagValue, startTestBattle } from './tools.js';
import { MAX_LEVEL } from '../../rules/creature.js';

/** What the panel needs from the playtest page. */
                               
                                                        
                                            
                 
                       
                         
                                                       
                          
                                                                                    
                                       
                            
                                 
                           
                                                                                                                         
                                                                               
 

                                                                          

                             
                                
                                                                                                              
                                              
                                                                                          
                                      
                                                                       
                                              
                                                                           
                                
                                                     
                   
                                                  
                                                                       
                                 
                       
                                                                                                                                                                                                                                    
                                                     
                                                      
                                 
                                                              
                                          
                                                    
                                                      
    
 

function el                                       (tag   , text         , className         )                           {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
}

const button = (text        , onClick            )                    => {
  const b = el('button', text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

export function createToolsPanel(port              )             {
  const overlays = new Set             ();
  let clickMode            = 'none';
  let brushValue = 1;
  let brushRadius = 1;
  let scale            = 1;
  let pendingSteps = 0;
  let side = false;
  let lastRecording                = null;

  const element = el('details', undefined, 'tools');
  element.id = 'playtest-tools';
  element.append(el('summary', 'Tools'));
  const status = el('p', '', 'tools-status');
  status.setAttribute('role', 'status');
  const say = (text        ) => { status.textContent = text; };
  /** Controls that a recording in progress turns off, with the tool that decides it. */
  const guarded                                                                                                                  = [];
  const guard =                                                                     (control   , tool          , forScale            )    => {
    guarded.push({ control, tool, ...(forScale === undefined ? {} : { scale: forScale }) });
    return control;
  };
  const need = () => {
    const g = port.game();
    if (!g) throw new Error('No valid project is open, so there is no game to use a tool on.');
    return g;
  };
  const refuse = (tool          , forScale            )       => {
    const why = refusedWhileRecording(tool, port.recording(), forScale);
    if (why) throw new Error(why);
  };
  const section = (title        ) => {
    const s = el('section', undefined, 'tools-section');
    s.append(el('h3', title));
    element.append(s);
    return s;
  };

  // Overlays
  const overlayBoxes = new Map                               ();
  const overlayBox = section('Overlays (top-down only)');
  for (const name of OVERLAY_NAMES) {
    const label = el('label');
    const box = el('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => setOverlay(name, box.checked));
    overlayBoxes.set(name, box);
    label.append(box, ` ${OVERLAY_LABELS[name]}`);
    overlayBox.append(label);
  }
  const setOverlay = (name             , on         ) => {
    if (on) overlays.add(name);
    else overlays.delete(name);
    overlayBoxes.get(name) .checked = on;
    port.redraw();
  };

  // Click tools
  const clicks = section('Click on the top-down view to');
  const modeSelect = el('select');
  modeSelect.setAttribute('aria-label', 'What a click on the view does');
  const MODES                                              = [['none', 'Nothing'], ['teleport', 'Teleport there'], ['brush', 'Paint exploration'], ['light', 'Light a beacon'], ['clear', 'Clear a beacon']];
  for (const [value, text] of MODES) {
    const o = el('option', text);
    o.value = value;
    modeSelect.append(o);
  }
  modeSelect.addEventListener('change', () => { clickMode = modeSelect.value             ; say(''); });
  const valueInput = guard(el('input'), 'brush');
  Object.assign(valueInput, { type: 'number', min: '0', max: '1', step: '0.05', value: '1' });
  valueInput.setAttribute('aria-label', 'Exploration value to paint, 0 to 1');
  valueInput.addEventListener('input', () => { const n = Number(valueInput.value); if (Number.isFinite(n)) brushValue = Math.min(1, Math.max(0, n)); });
  const radiusInput = guard(el('input'), 'brush');
  Object.assign(radiusInput, { type: 'number', min: '0', max: '12', step: '1', value: '1' });
  radiusInput.setAttribute('aria-label', 'Brush radius in tiles');
  radiusInput.addEventListener('input', () => { const n = Number(radiusInput.value); if (Number.isFinite(n)) brushRadius = Math.min(12, Math.max(0, n)); });
  const valueLabel = el('label', 'Value ');
  valueLabel.append(valueInput);
  const radiusLabel = el('label', 'Radius ');
  radiusLabel.append(radiusInput);
  clicks.append(modeSelect, valueLabel, radiusLabel);
  guard(modeSelect, 'teleport');

  const fills = section('Whole map');
  fills.append(
    guard(button('Known everywhere', () => run('exploration', () => fillExploration(need().state, 1))), 'exploration'),
    guard(button('Unknown everywhere', () => run('exploration', () => fillExploration(need().state, 0))), 'exploration'),
    guard(button('Light all beacons', () => run('beacons', () => say(`${setAllBeacons(need().state, true)} beacons lit.`))), 'beacons'),
    guard(button('Clear all beacons', () => run('beacons', () => say(`${setAllBeacons(need().state, false)} beacons cleared.`))), 'beacons'),
  );

  // Views
  const views = section('Views');
  const sideLabel = el('label');
  const sideBox = el('input');
  sideBox.type = 'checkbox';
  sideBox.addEventListener('change', () => setSide(sideBox.checked));
  sideLabel.append(sideBox, ' Two views side by side (keys go to the left one)');
  // Which view the second canvas shows: the next one in the cycle, or any one chosen. A choice equal to the main view shows the next instead.
  let sideChoice                    = 'next';
  const sidePick = el('select');
  sidePick.setAttribute('aria-label', 'The second view');
  for (const [value, text] of [['next', 'Next in the cycle'], ...VIEW_ORDER.map(v => [v, viewInfo(v).label]         )]         ) {
    const option = el('option');
    option.value = value;
    option.textContent = text;
    sidePick.append(option);
  }
  sidePick.addEventListener('change', () => setSideView(sidePick.value));
  const pickLabel = el('label');
  pickLabel.append('Second view ', sidePick);
  views.append(sideLabel, pickLabel);

  // Time
  const time = section('Time');
  const timeButtons = new Map                              ();
  const TIME_LABELS                                      = { 0: 'Pause', 1: '1x', 2: '2x', 4: '4x' };
  for (const s of TIME_SCALES) {
    const b = guard(button(TIME_LABELS[s], () => run('time', () => setScale(s), s)), 'time', s);
    timeButtons.set(s, b);
    time.append(b);
  }
  const stepButton = guard(button('Step', () => run('time', () => hooks.singleStep(), 0)), 'time', 0);
  time.append(stepButton);

  // Recording
  const recording = section('Recording');
  const recordButton = button('Record', () => { try { port.startRecording(); say('Recording from the start of the game. Walk, then stop.'); } catch (e) { say(e instanceof Error ? e.message : String(e)); } port.redraw(); });
  const stopButton = button('Stop', () => { try { lastRecording = port.stopRecording(); const check = checkRecordingText(need().project, port.maps(), lastRecording); port.recorded?.({ steps: check.steps, matched: check.matched }); say(`Recording stopped. ${check.message} Download it below.`); } catch (e) { say(e instanceof Error ? e.message : String(e)); } port.redraw(); });
  const downloadButton = button('Download recording', () => {
    if (lastRecording === null) return;
    const url = URL.createObjectURL(new Blob([lastRecording], { type: 'application/json' }));
    const a = el('a');
    a.href = url;
    a.download = `${need().project.id}-recording.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
  const fileInput = el('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,application/json';
  fileInput.setAttribute('aria-label', 'Load a recording file and replay it');
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    void file.text().then(text => {
      const g = need();
      if (port.recording()) return say('Stop the recording before loading another.');
      const result = checkRecordingText(g.project, port.maps(), text);
      say(result.message);
      if (result.ran) port.recorded?.({ steps: result.steps, matched: result.matched });
      if (result.state) { port.replaceState(result.state); port.redraw(); }
    }).catch(error => say(error instanceof Error ? error.message : String(error)));
  });
  const fileLabel = el('label', 'Load and replay ');
  fileLabel.append(fileInput);
  recording.append(recordButton, stopButton, downloadButton, fileLabel);

  // Story: every declared flag and counter, showing its value in the running game.
  const story = section('Story');
  const flagList = el('div', undefined, 'tools-flags');
  story.append(flagList);
  const flagInputs = new Map                          ();
  let flagsFor                 = null;
  const buildFlags = (project         , state           )       => {
    flagsFor = project;
    flagList.replaceChildren();
    flagInputs.clear();
    for (let i = guarded.length - 1; i >= 0; i--) if (!guarded[i] .control.isConnected && guarded[i] .tool === 'flags') guarded.splice(i, 1);
    const rows = flagRows(project, state);
    if (rows.length === 0) flagList.append(el('p', 'This project declares no flags or counters.', 'tools-note'));
    for (const row of rows) {
      const label = el('label');
      const input = el('input');
      if (row.kind === 'flag') input.type = 'checkbox';
      else {
        input.type = 'number';
        input.min = '0';
        input.step = '1';
        input.style.width = '5em';
      }
      input.addEventListener('change', () => run('flags', () => {
        const g = need();
        const value = row.kind === 'flag' ? (input.checked ? 1 : 0) : Number(input.value);
        orThrow(setFlagValue(g.project, g.state, row.id, value));
        say(`${row.id} is now ${value}.`);
      }));
      flagInputs.set(row.id, guard(input, 'flags'));
      label.append(input, ` ${row.id}${row.kind === 'counter' ? ' (counter)' : ''}`);
      flagList.append(label);
    }
  };

  // Battle: a wild battle against any species of the project, at any level.
  const battleBox = section('Battle');
  const speciesSelect = guard(el('select'), 'battle');
  speciesSelect.setAttribute('aria-label', 'Species');
  const levelInput = guard(el('input'), 'battle');
  levelInput.type = 'number';
  levelInput.min = '1';
  levelInput.max = String(MAX_LEVEL);
  levelInput.value = '5';
  levelInput.style.width = '4em';
  const levelLabel = el('label', 'Level ');
  levelLabel.append(levelInput);
  const startBattle = guard(button('Start a battle', () => run('battle', () => {
    orThrow(startTestBattle(need().state, speciesSelect.value, Number(levelInput.value)));
    say(`A battle against ${speciesSelect.selectedOptions[0]?.textContent ?? speciesSelect.value} begins.`);
  })), 'battle');
  battleBox.append(speciesSelect, ' ', levelLabel, ' ', startBattle);
  let speciesFor                 = null;
  const buildSpecies = (project         )       => {
    speciesFor = project;
    speciesSelect.replaceChildren(...project.species.map(sp => {
      const o = el('option', sp.name);
      o.value = sp.id;
      return o;
    }));
  };
  element.append(status);

  // Every tool but the overlays and views goes through here so a recording refuses it with a sentence.
  function run(tool          , work            , forScale            )       {
    try {
      refuse(tool, forScale);
      work();
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    }
    port.redraw();
  }

  function setScale(s           )       {
    scale = s;
    say(s === 0 ? 'Paused. Step runs one fixed step.' : `Running at ${s}x.`);
  }

  // The second view
  let box                     = null;
  const sideCanvas = el('canvas', undefined, 'side-view');
  sideCanvas.hidden = true;
  sideCanvas.setAttribute('aria-label', 'The other view of the same game');
  const sideCtx = sideCanvas.getContext('2d');
  if (!sideCtx) throw new Error('This browser gave no 2D canvas context for the second view.');
  let sideFrame               = null;
  function setSideView(name        )       {
    const chosen = name === 'next' ? 'next' : viewNamed(name);
    if (chosen === null) throw new Error(`'${name}' is not a view; use next, ${VIEW_ORDER.join(', ')}.`);
    sideChoice = chosen;
    sidePick.value = chosen;
    port.redraw();
  }
  function setSide(on         )       {
    side = on;
    sideBox.checked = on;
    sideCanvas.hidden = !on;
    port.redraw();
  }

  // Clicks on the main canvas. Mouse and pen only: touch is the walking pad's.
  const tileAt = (e              )                                  => {
    const g = port.game();
    const tiles = tileView();
    if (!g || tiles === null || g.state.view !== tiles) return null;
    const frame = port.view(tiles).frame;
    const p = clientToFrame(port.canvas.getBoundingClientRect(), frame, e.clientX, e.clientY);
    return p && framePixelToTile(g.state, frame, p.x, p.y);
  };
  let last                                  = null;
  const apply = (t                          , first         ) => {
    const { state } = need();
    let result             = { ok: true };
    if (clickMode === 'teleport') {
      if (!first) return;
      result = teleportTo(state, t.x, t.y);
      if (result.ok) say(`Teleported to (${t.x}, ${t.y}).`);
    } else if (clickMode === 'brush') {
      paintExploration(state, t.x, t.y, brushRadius, brushValue);
      say(`Painted ${brushTiles(state, t.x, t.y, brushRadius).length} tiles around (${t.x}, ${t.y}) to ${brushValue}.`);
    } else if (clickMode === 'light' || clickMode === 'clear') {
      if (!first) return;
      result = setBeacon(state, t.x, t.y, clickMode === 'light');
      if (result.ok) say(`Beacon at (${t.x}, ${t.y}) ${clickMode === 'light' ? 'lit' : 'cleared'}.`);
    }
    if (!result.ok) say(result.reason);
  };
  const toolOf = ()           => (clickMode === 'teleport' ? 'teleport' : clickMode === 'brush' ? 'brush' : 'beacons');
  port.canvas.addEventListener('pointerdown', e => {
    if (clickMode === 'none' || e.pointerType === 'touch' || e.button !== 0) return;
    const t = tileAt(e);
    if (!t) return;
    const why = refusedWhileRecording(toolOf(), port.recording());
    if (why) return say(why);
    last = t;
    port.canvas.setPointerCapture(e.pointerId);
    run(toolOf(), () => apply(t, true));
  });
  port.canvas.addEventListener('pointermove', e => {
    if (!last || clickMode !== 'brush' || !(e.buttons & 1)) return;
    const t = tileAt(e);
    if (!t) return;
    const from = last;
    run('brush', () => { for (const p of lineTiles(from.x, from.y, t.x, t.y).slice(1)) apply(p, false); });
    last = t;
  });
  const stop = () => { last = null; };
  port.canvas.addEventListener('pointerup', stop);
  port.canvas.addEventListener('pointercancel', stop);

  const hooks                      = {
    overlay(name, on = true) {
      if (!isOverlayName(name)) throw new Error(`'${name}' is not an overlay; use ${OVERLAY_NAMES.join(', ')}.`);
      setOverlay(name, on);
      return [...overlays];
    },
    brush(x, y, radius, value) {
      refuse('brush');
      const n = paintExploration(need().state, x, y, radius, value);
      port.redraw();
      return n;
    },
    timeScale(n) {
      const s = checkTimeScale(n);
      refuse('time', s);
      setScale(s);
      return scale;
    },
    singleStep() {
      refuse('time', 0);
      if (scale === 0) pendingSteps++;
    },
    sideBySide(on = true, view = 'next') {
      setSideView(view);
      setSide(on);
      return side;
    },
    beacon(x, y, lit = true) {
      refuse('beacons');
      orThrow(setBeacon(need().state, x, y, lit));
      port.redraw();
    },
    known(known = true) {
      refuse('exploration');
      fillExploration(need().state, known ? 1 : 0);
      port.redraw();
    },
    flag(id, value) {
      refuse('flags');
      const g = need();
      orThrow(setFlagValue(g.project, g.state, id, value));
      port.redraw();
    },
    startBattle(species, level) {
      refuse('battle');
      orThrow(startTestBattle(need().state, species, level));
      port.redraw();
    },
  };

  return {
    element,
    wrapCanvas(canvas) {
      if (box) return;
      box = el('div', undefined, 'views');
      canvas.before(box);
      box.append(canvas, sideCanvas);
    },
    scaled(realSeconds) {
      const owed = scaledSeconds(realSeconds, scale, pendingSteps, REPLAY_DT);
      pendingSteps = 0;
      return owed;
    },
    paint(frame, state) {
      drawOverlays(frame, state, overlays, { view: state.view });
    },
    after(state) {
      // A recording runs at 1x.
      if (port.recording() && scale !== 1) { scale = 1; pendingSteps = 0; }
      const locked = port.recording();
      for (const g of guarded) {
        const why = refusedWhileRecording(g.tool, locked, g.scale);
        g.control.disabled = why !== null;
        g.control.title = why ?? '';
      }
      for (const [s, b] of timeButtons) b.setAttribute('aria-pressed', String(s === scale));
      recordButton.disabled = locked;
      stopButton.disabled = !locked;
      downloadButton.disabled = lastRecording === null;
      fileInput.disabled = locked;
      const g = port.game();
      if (g) {
        if (g.project !== flagsFor) buildFlags(g.project, state);
        if (g.project !== speciesFor) buildSpecies(g.project);
        for (const row of flagRows(g.project, state)) {
          const input = flagInputs.get(row.id);
          if (!input || input === document.activeElement) continue;
          if (input.type === 'checkbox') input.checked = row.value === 1;
          else if (input.value !== String(row.value)) input.value = String(row.value);
        }
      }
      if (!side) return;
      const other           = sideChoice === 'next' || sideChoice === state.view ? nextView(state.view) : sideChoice;
      const v = port.view(other);
      if (!sideFrame || sideFrame.width !== v.frame.width || sideFrame.height !== v.frame.height) sideFrame = createFrame(v.frame.width, v.frame.height);
      const options = { reducedMotion: port.reducedMotion() };
      v.draw(state, sideFrame, options);
      if (viewInfo(other).family === 'map') drawOverlays(sideFrame, state, overlays, { view: other });
      else v.hud?.(sideFrame, state, options);
      if (sideCanvas.width !== sideFrame.width || sideCanvas.height !== sideFrame.height) {
        sideCanvas.width = sideFrame.width;
        sideCanvas.height = sideFrame.height;
      }
      sideCtx.putImageData(new ImageData(sideFrame.data                                  , sideFrame.width, sideFrame.height), 0, 0);
    },
    hooks,
  };
}

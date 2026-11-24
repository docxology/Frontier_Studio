// The studio shell: boots the starter project into the playtest workshop.

import { createGamepad } from '../input/gamepad.ts';
import { createKeyboard } from '../input/keyboard.ts';
import { mergeIntents } from '../input/merge.ts';
import { createPointerLook } from '../input/pointer.ts';
import { createSettingsStore } from './settings.ts';
import { mountSettingsPanel } from './settingsPanel.ts';
import { drawFirstPerson } from '../render/firstperson.ts';
import { createFrame, type Frame, type View } from '../render/frame.ts';
import { drawTopDown } from '../render/topdown.ts';
import { type Dialogue, drawDialogue, openDialogue, stepDialogue } from '../ui/dialogue.ts';
import { REVEAL_STAGES, reveal } from '../reveal/reveal.ts';
import { bootProject } from '../runtime/boot.ts';
import { createEventBus } from '../sim/events.ts';
import { record, restart, type Recorder } from '../sim/replay.ts';
import { IDLE, type GameState, type Intent, type ViewMode } from '../sim/state.ts';
import { step } from '../sim/step.ts';
import { WORKSHOPS } from '../studio/workshops.ts';
import { coverage, valueAt } from '../world/exploration.ts';
import { regionAt } from '../world/map.ts';

const STEP = 1 / 60;
const VIEWS: Record<ViewMode, { draw: View; frame: Frame; label: string; keys: string }> = {
  topdown: { draw: drawTopDown, frame: createFrame(240, 160), label: 'Top-down', keys: 'WASD or arrows to walk' },
  firstperson: { draw: drawFirstPerson, frame: createFrame(320, 200), label: 'First person', keys: 'W S to walk, A D to strafe, arrows or Q E to turn' },
};

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html has no element with the id '${id}'`);
  return el as T;
};

function showFailure(error: unknown): void {
  const box = $('failure');
  box.hidden = false;
  box.textContent = error instanceof Error ? error.message : String(error);
}

async function main(): Promise<void> {
  const response = await fetch('./projects/starter/project.json');
  if (!response.ok) throw new Error(`The starter project could not be loaded (HTTP ${response.status}).`);
  const { project, state } = bootProject(await response.json());

  $('project-name').textContent = project.name;
  const rail = $('workshops');
  for (const w of WORKSHOPS) {
    const item = document.createElement('li');
    item.className = w.status;
    const title = document.createElement('strong');
    title.textContent = w.title;
    const blurb = document.createElement('span');
    blurb.textContent = w.status === 'planned' ? `${w.blurb} Planned: ${w.backlog}.` : w.blurb;
    item.append(title, blurb);
    rail.append(item);
  }
  const ramp = $('ramp');
  for (const s of REVEAL_STAGES) {
    const li = document.createElement('li');
    li.dataset.stage = s.name;
    li.textContent = s.name;
    ramp.append(li);
  }

  // Everything that reacts to the simulation subscribes here; nothing reaches into the step.
  const bus = createEventBus();

  const canvas = $<HTMLCanvasElement>('view');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser gave no 2D canvas context.');
  const settings = createSettingsStore(() => window.localStorage, (q) => window.matchMedia(q).matches);
  const panel = $('settings-panel');
  const openSettings = $<HTMLButtonElement>('open-settings');
  mountSettingsPanel(panel, settings, window);
  const applySettings = () => {
    document.documentElement.dataset.reducedMotion = String(settings.get().reducedMotion);
    document.documentElement.dataset.contrast = settings.get().highContrast ? 'high' : 'normal';
    panel.hidden = panel.hidden && settings.notes().length === 0;
  };
  openSettings.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    openSettings.setAttribute('aria-expanded', String(!panel.hidden));
    openSettings.blur();
  });
  settings.onChange(applySettings);
  applySettings();
  const keyboard = createKeyboard(window, () => settings.get().bindings);
  const pointer = createPointerLook(canvas, document);
  const gamepad = createGamepad(() => navigator.getGamepads());
  canvas.addEventListener('click', () => {
    if (state.view === 'firstperson') pointer.request();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') pointer.release();
  });
  const toggle = $<HTMLButtonElement>('toggle-view');
  toggle.addEventListener('click', () => {
    keyboard.requestToggle();
    toggle.blur();
  });

  // The dialogue box overlays whichever view is showing; Enter, Space or E advances it.
  let dialogue: Dialogue | null = null;
  let advanceHeld = false;
  window.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') advanceHeld = true; });
  window.addEventListener('keyup', e => { if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') advanceHeld = false; });
  const stepBox = (advance: boolean, dt: number) => {
    if (!dialogue) return;
    stepDialogue(dialogue, { advance }, dt);
    if (dialogue.closed) dialogue = null;
  };

  const draw = () => {
    const v = VIEWS[state.view];
    if (canvas.width !== v.frame.width || canvas.height !== v.frame.height) {
      canvas.width = v.frame.width;
      canvas.height = v.frame.height;
    }
    v.draw(state, v.frame, { reducedMotion: settings.get().reducedMotion });
    if (dialogue) drawDialogue(v.frame, dialogue);
    ctx.putImageData(new ImageData(v.frame.data as Uint8ClampedArray<ArrayBuffer>, v.frame.width, v.frame.height), 0, 0);
    const tx = Math.floor(state.player.x);
    const ty = Math.floor(state.player.y);
    const e = valueAt(state.field, tx, ty);
    const p = reveal(e);
    toggle.textContent = `Switch to ${VIEWS[state.view === 'topdown' ? 'firstperson' : 'topdown'].label.toLowerCase()} (V)`;
    $('view-name').textContent = v.label;
    $('keys').textContent = v.keys;
    $('region').textContent = regionAt(state.map, tx, ty).name;
    $('exploration').textContent = e.toFixed(2);
    $('texels').textContent = `${p.texels} per tile`;
    $('mist').textContent = p.mist.toFixed(2);
    $('saturation').textContent = p.saturation.toFixed(2);
    $('hue-span').textContent = `${Math.round(p.hueSpan)} of 360 degrees`;
    $('metallic').textContent = p.metallic.toFixed(2);
    $('seen').textContent = `${Math.round(coverage(state.field, REVEAL_STAGES[1].from) * 100)}%`;
    $('lit').textContent = `${state.litBeacons.size} of ${state.map.regionTable.length}`;
    for (const li of ramp.children) (li as HTMLElement).classList.toggle('current', (li as HTMLElement).dataset.stage === p.stage);
    bus.drain(state.events);
  };

  // Every step goes through here, so a recording in progress sees all of them.
  let recorder: Recorder | null = null;
  const advance = (intent: Intent) => (recorder ? recorder.step(intent) : step(state, intent, STEP));

  let last = performance.now();
  let owed = 0;
  const tick = (now: number) => {
    owed = Math.min(0.25, owed + (now - last) / 1000);
    last = now;
    while (owed >= STEP) {
      if (state.view === 'topdown') pointer.release();
      advance(mergeIntents(keyboard.read(state.view), gamepad.read(state.view), pointer.read()));
      stepBox(advanceHeld, STEP);
      owed -= STEP;
    }
    draw();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  // Console hooks for driving the game without a visible tab; see AGENTS.md.
  const hooks = {
    state,
    step(seconds: number, intent = IDLE) {
      for (let t = 0; t < seconds; t += STEP) {
        advance(intent);
        stepBox(false, STEP);
      }
      draw();
    },
    toggle() {
      // While recording, the switch is one recorded step; otherwise it takes no time.
      if (recorder) recorder.step({ ...IDLE, toggleView: true });
      else step(state, { ...IDLE, toggleView: true }, 0);
      draw();
    },
    teleport(x: number, y: number, angle = state.player.angle) {
      if (recorder) throw new Error('A teleport cannot be replayed; stop the recording first.');
      Object.assign(state.player, { x, y, angle });
      draw();
    },
    /** Restart the game and record every step from here until stopRecording(). */
    startRecording() {
      if (recorder) throw new Error('A recording is already in progress.');
      restart(state, project);
      recorder = record(project, state);
      draw();
    },
    /** Finish the recording and return it as JSON text. */
    stopRecording(): string {
      if (!recorder) throw new Error('No recording is in progress.');
      const json = JSON.stringify(recorder.stop());
      recorder = null;
      return json;
    },
    say(text: string | string[]) {
      dialogue = openDialogue(text, VIEWS[state.view].frame.width);
      draw();
    },
    advance() {
      stepBox(true, 0);
      stepBox(false, 0);
      draw();
    },
    info: () => ({ view: state.view, player: { ...state.player }, exploration: valueAt(state.field, Math.floor(state.player.x), Math.floor(state.player.y)), lit: state.litBeacons.size }),
  };
  (window as unknown as { __frontier: typeof hooks & { state: GameState } }).__frontier = hooks;
  draw();
}

main().catch(showFailure);

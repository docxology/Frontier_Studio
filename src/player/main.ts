// The player: the page an exported game runs. It fetches ./project.json and the map files
// it names, boots the project, and runs the fixed-step loop. No studio, no inspector.

import { fitFrame } from '../render/camera.ts';
import { createGamepad } from '../input/gamepad.ts';
import { routeUi } from '../input/interface.ts';
import { createKeyboard } from '../input/keyboard.ts';
import { mergeIntents } from '../input/merge.ts';
import { createPointerLook } from '../input/pointer.ts';
import { drawChase } from '../render/chase.ts';
import { drawFirstPerson } from '../render/firstperson.ts';
import { createFrame, type Frame, type View } from '../render/frame.ts';
import { createMomentsOverlay } from '../render/moments.ts';
import { drawTopDown } from '../render/topdown.ts';
import { createTransitionController, drawTransition } from '../render/transition.ts';
import { languageNames } from '../content/strings.ts';
import { PLAYER_LANGUAGE_KEY, SETTINGS_KEY, chooseLanguage, languageFromSettings, viewFromSettings } from './language.ts';
import { bootProject, mapNames } from '../runtime/boot.ts';
import { loadAtlases } from '../web/atlasLoader.ts';
import { createEventBus } from '../sim/events.ts';
import { createBattleSession } from '../ui/battle-session.ts';
import { createSpeaker } from '../ui/speech.ts';
import { localizeSpeech, setLanguage, setProjectStrings, t } from '../ui/strings.ts';
import { IDLE, viewNamed, walksOnGround, type ViewMode } from '../sim/state.ts';
import { step } from '../sim/step.ts';

const STEP = 1 / 60;
const VIEWS: Record<ViewMode, { draw: View; frame: Frame }> = {
  topdown: { draw: drawTopDown, frame: createFrame(240, 160) },
  chase: { draw: drawChase, frame: createFrame(320, 200) },
  firstperson: { draw: drawFirstPerson, frame: createFrame(320, 200) },
};

function showFailure(error: unknown): void {
  const box = document.getElementById('failure');
  if (!box) throw error;
  box.hidden = false;
  box.textContent = error instanceof Error ? error.message : String(error);
}

async function fetchJson(url: string, what: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${what} could not be loaded (HTTP ${response.status}).`);
  return response.json();
}

/** A value kept in this browser's storage, or null when there is none or storage cannot be read (said once in the console). */
function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.warn('Stored settings could not be read:', error);
    return null;
  }
}

/** The language to start in: `?lang=` (remembered when the project has it), else a stored choice, else the browser's languages, else the default. */
function startLanguage(stored: unknown): string {
  const read = readStored;
  const query = new URLSearchParams(window.location.search).get('lang');
  const project = stored as Parameters<typeof chooseLanguage>[1];
  const chosen = chooseLanguage({ query, stored: read(PLAYER_LANGUAGE_KEY) ?? languageFromSettings(read(SETTINGS_KEY)), preferred: navigator.languages ?? [] }, project);
  if (query !== null && query.trim().toLowerCase() === chosen.toLowerCase()) {
    try {
      window.localStorage.setItem(PLAYER_LANGUAGE_KEY, chosen);
    } catch (error) {
      console.warn('The language choice could not be remembered:', error);
    }
  }
  return chosen;
}

async function main(): Promise<void> {
  const stored = await fetchJson('./project.json', 'The game (project.json)');
  const maps: Record<string, unknown> = {};
  for (const name of mapNames(stored)) maps[name] = await fetchJson(`./maps/${name}.json`, `The map file maps/${name}.json`);
  const strings: Record<string, Record<string, string>> = {};
  for (const code of languageNames(stored)) strings[code] = (await fetchJson(`./strings/${code}.json`, `The string table strings/${code}.json`)) as Record<string, string>;
  const { state } = bootProject(stored, { maps, atlases: await loadAtlases(stored, './'), strings });
  // The language is the project's default unless the page address asks for another it has: index.html?lang=es
  setProjectStrings(strings);
  setLanguage(startLanguage(stored));

  // The view to start in: `?view=topdown|chase|firstperson`, else the studio's stored `defaultView`, else from above.
  state.view = viewNamed(new URLSearchParams(window.location.search).get('view')) ?? viewFromSettings(readStored(SETTINGS_KEY)) ?? state.view;

  const canvas = document.getElementById('view');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("The page has no canvas with the id 'view'.");
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser gave no 2D canvas context.');

  const keyboard = createKeyboard(window);
  const pointer = createPointerLook(canvas, document);
  const gamepad = createGamepad(() => navigator.getGamepads());
  const bus = createEventBus();
  const moments = createMomentsOverlay(); // R-10: the pulse where a place changes stage
  moments.attach(bus, () => state);
  // A script that says something opens a box; closing it puts `confirm` on the next step's intent.
  const speaker = createSpeaker();
  let advanceHeld = false;
  const advanceKey = (code: string) => code === 'Enter' || code === 'Space' || code === 'KeyE';
  window.addEventListener('keydown', e => { if (advanceKey(e.code)) advanceHeld = true; });
  window.addEventListener('keyup', e => { if (advanceKey(e.code)) advanceHeld = false; });
  bus.on('dialogue-requested', e => {
    const said = localizeSpeech(e);
    speaker.say(said.pages, VIEWS[state.view].frame.width, said.speaker);
  });
  bus.on('party-recovered', () => speaker.say([t('rest.recovered')], VIEWS[state.view].frame.width, null)); // src/sim/rest.ts
  // A battle takes the keys, replaces the intent and is drawn over the view (src/ui/battle.ts).
  const battle = createBattleSession(() => state);
  bus.on('battle-turn', e => battle.feed(e));
  window.addEventListener('keydown', e => { if (!e.repeat && battle.key(e.code, true)) e.preventDefault(); });
  window.addEventListener('keyup', e => { battle.key(e.code, false); });
  canvas.addEventListener('click', () => {
    if (walksOnGround(state.view)) pointer.request();
  });
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape') pointer.release();
  });

  const transitions = createTransitionController();
  const draw = () => {
    const v = VIEWS[state.view];
    if (canvas.width !== v.frame.width || canvas.height !== v.frame.height) {
      canvas.width = v.frame.width;
      canvas.height = v.frame.height;
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    transitions.observe(state.events, reducedMotion);
    const moving = transitions.active();
    if (moving) drawTransition(state, v.frame, moving, { reducedMotion });
    else v.draw(state, v.frame, { reducedMotion });
    moments.draw(state, v.frame, { reducedMotion }); // R-10
    battle.draw(v.frame, { reducedMotion });
    speaker.draw(v.frame);
    ctx.putImageData(new ImageData(v.frame.data as Uint8ClampedArray<ArrayBuffer>, v.frame.width, v.frame.height), 0, 0);
    // Whole-number scaling keeps every pixel square.
    const fit = fitFrame(v.frame.width, v.frame.height, window.innerWidth, window.innerHeight);
    canvas.style.width = `${fit.width}px`;
    canvas.style.height = `${fit.height}px`;
    bus.drain(state.events);
  };

  let last = performance.now();
  let owed = 0;
  const tick = (now: number) => {
    try {
      transitions.advance(Math.min(0.25, (now - last) / 1000));
      owed = Math.min(0.25, owed + (now - last) / 1000);
      moments.advance((now - last) / 1000); // R-10
      last = now;
      while (owed >= STEP) {
        const view = state.view;
        const ui = routeUi(gamepad.readUi(STEP), { battle: battle.active, menu: false, dialogue: speaker.open });
        battle.device(ui.battle);
        const intent = mergeIntents(keyboard.read(view), gamepad.read(view), pointer.read(), { ...IDLE, interact: ui.interact });
        if (view === 'topdown') pointer.release();
        step(state, battle.shape(speaker.takeConfirm() ? { ...intent, confirm: true } : intent, STEP), STEP);
        speaker.step(advanceHeld || ui.advance, STEP);
        owed -= STEP;
      }
      draw();
    } catch (error) {
      showFailure(error);
      return;
    }
    requestAnimationFrame(tick);
  };
  draw();
  requestAnimationFrame(tick);
}

main().catch(showFailure);

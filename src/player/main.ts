// The player: the page an exported game runs. It fetches ./project.json and the map files
// it names, boots the project, and runs the fixed-step loop. No studio, no inspector. Tab or P opens
// the pause menu, whose Settings screen (view at start, comfort, stage marks, language, sound) is kept
// for this game in the browser's storage (src/settings/store.ts). The logic around the page lives in
// language.ts, settings-env.ts and pause.ts, which Node tests drive; this file only wires the browser to them.

import { fitFrame } from '../render/camera.ts';
import { createGamepad } from '../input/gamepad.ts';
import { routeUi } from '../input/interface.ts';
import { createKeyboard } from '../input/keyboard.ts';
import { mergeIntents } from '../input/merge.ts';
import { createPointerLook } from '../input/pointer.ts';
import { installAudio } from '../audio/hookup.ts';
import { drawChase } from '../render/chase.ts';
import { drawFirstPerson } from '../render/firstperson.ts';
import { createFrame, type Frame, type View } from '../render/frame.ts';
import { createMomentsOverlay } from '../render/moments.ts';
import { drawTopDown } from '../render/topdown.ts';
import { comfortViewOptions, scaleTurn } from '../render/comfort.ts';
import { createTransitionController, drawTransition } from '../render/transition.ts';
import { languageNames } from '../content/strings.ts';
import { accessOptions } from '../reveal/access.ts';
import { PLAYER_LANGUAGE_KEY, SETTINGS_KEY, chooseStart } from './language.ts';
import { createPauseController } from './pause.ts';
import { playerSettingsEnv } from './settings-env.ts';
import { createSettingsStore, playerSettingsKey } from '../settings/store.ts';
import { valueAt } from '../world/exploration.ts';
import { bootProject, mapNames } from '../runtime/boot.ts';
import { loadAtlases } from '../web/atlasLoader.ts';
import { createEventBus } from '../sim/events.ts';
import { createBattleSession } from '../ui/battle-session.ts';
import { createNotices } from '../ui/notices.ts';
import { createSpeaker } from '../ui/speech.ts';
import { createPauseMenu } from '../ui/screens/pause.ts';
import { localizeSpeech, onLanguage, setLanguage, setProjectStrings } from '../ui/strings.ts';
import { IDLE, walksOnGround, type ViewMode } from '../sim/state.ts';
import { isBusy } from '../sim/script.ts';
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

async function main(): Promise<void> {
  const stored = await fetchJson('./project.json', 'The game (project.json)');
  const maps: Record<string, unknown> = {};
  for (const name of mapNames(stored)) maps[name] = await fetchJson(`./maps/${name}.json`, `The map file maps/${name}.json`);
  const strings: Record<string, Record<string, string>> = {};
  for (const code of languageNames(stored)) strings[code] = (await fetchJson(`./strings/${code}.json`, `The string table strings/${code}.json`)) as Record<string, string>;
  const { project, state } = bootProject(stored, { maps, atlases: await loadAtlases(stored, './'), strings });
  setProjectStrings(strings);

  // This game's settings, kept in this browser under its own key, so two games on one origin do not share them.
  const settingsKey = playerSettingsKey(project.id);
  const settings = createSettingsStore(() => window.localStorage, query => window.matchMedia(query).matches, settingsKey);
  // The language and the view to start in (src/player/language.ts): the address (`?lang=es`, `?view=chase`), else what was chosen in Settings.
  const address = new URLSearchParams(window.location.search);
  const start = chooseStart({ query: { lang: address.get('lang'), view: address.get('view') }, gameSettings: readStored(settingsKey), rememberedLanguage: readStored(PLAYER_LANGUAGE_KEY), studioSettings: readStored(SETTINGS_KEY), preferred: navigator.languages ?? [] }, project);
  setLanguage(start.language);
  if (start.remember !== null) settings.update({ language: start.remember });
  state.view = start.view ?? state.view;

  const canvas = document.getElementById('view');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("The page has no canvas with the id 'view'.");
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser gave no 2D canvas context.');

  const keyboard = createKeyboard(window, () => settings.get().bindings);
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
  // What the game says on its own account (a lost battle's return, a creature changing form) waits until nothing else is being said (src/ui/notices.ts).
  const notices = createNotices(bus, () => state, { recovery: true });
  // A battle takes the keys, replaces the intent and is drawn over the view (src/ui/battle.ts).
  const battle = createBattleSession(() => state);
  bus.on('battle-turn', e => battle.feed(e));
  window.addEventListener('keydown', e => { if (!e.repeat && battle.key(e.code, true)) e.preventDefault(); });
  window.addEventListener('keyup', e => { battle.key(e.code, false); });
  // The pause menu (src/player/pause.ts): Tab or P opens it, and a blocking screen stops the world.
  const pause = createPauseController(() => createPauseMenu({ onlyReal: true, settings: playerSettingsEnv(settings, project) }), () => !battle.active && !speaker.open);
  onLanguage(() => pause.rebuild());
  window.addEventListener('keydown', e => { if (!e.repeat && pause.key(e.code, true)) { e.preventDefault(); pointer.release(); } });
  window.addEventListener('keyup', e => { pause.key(e.code, false); });
  // Sound: made on the first key or pointer input, then follows the bus and the settings (src/audio/hookup.ts).
  installAudio({
    bus, settings, region: () => state.watch.region,
    reveal: () => ({ exploration: valueAt(state.field, Math.floor(state.player.x), Math.floor(state.player.y)), tuning: state.tuning }),
    listen: (type, handler) => window.addEventListener(type, handler),
    createContext: () => new AudioContext(),
    createOffline: (channels, length, rate) => new OfflineAudioContext(channels, length, rate),
    every: (fn, ms) => void setInterval(fn, ms),
  });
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
    const { reducedMotion, fixedHorizon } = settings.get(); // the system's preference until the player chooses (src/settings/store.ts)
    transitions.observe(state.events, reducedMotion);
    const moving = transitions.active();
    if (moving) drawTransition(state, v.frame, moving, { reducedMotion, fixedHorizon });
    else v.draw(state, v.frame, { ...comfortViewOptions(settings.get(), state, v.frame), access: accessOptions(settings.get()) });
    moments.draw(state, v.frame, comfortViewOptions(settings.get(), state, v.frame)); // R-10
    battle.draw(v.frame, { reducedMotion, fixedHorizon });
    speaker.draw(v.frame);
    pause.draw(v.frame);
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
        const ui = routeUi(gamepad.readUi(STEP), { battle: battle.active, menu: pause.open, dialogue: speaker.open });
        if (ui.openMenu) pause.show();
        battle.device(ui.battle);
        const intent = scaleTurn(mergeIntents(keyboard.read(view), gamepad.read(view), pointer.read(), { ...IDLE, interact: ui.interact }), settings.get());
        if (pause.tick(STEP, ui.menu)) {
          owed -= STEP;
          continue;
        }
        if (view === 'topdown') pointer.release();
        step(state, battle.shape(speaker.takeConfirm() ? { ...intent, confirm: true } : intent, STEP), STEP);
        speaker.step(advanceHeld || ui.advance, STEP);
        notices.release(!speaker.open && !pause.open && !isBusy(state) && state.battle === null, lines => speaker.say(lines, VIEWS[state.view].frame.width, null));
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

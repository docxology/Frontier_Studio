// The player: the page an exported game runs. It fetches ./project.json and the map files
// it names, boots the project, and runs the fixed-step loop. No studio, no inspector. Tab or P opens
// the pause menu, whose Settings screen (view at start, comfort, stage marks, language, sound) is kept
// for this game in the browser's storage (src/settings/store.ts). The game waits for a first tap or key, and
// for another after its page was hidden. The logic around the page lives in language.ts, settings-env.ts,
// pause.ts and page.ts, which Node tests drive; this file only wires the browser to them.

import { createGamepad } from '../input/gamepad.js';
import { anyUi, mergeUi, routeUi } from '../input/interface.js';
import { createKeyboard } from '../input/keyboard.js';
import { createTouchControls } from '../input/touch.js';
import { mergeIntents } from '../input/merge.js';
import { createPointerLook } from '../input/pointer.js';
import { installAudio } from '../audio/hookup.js';
import { drawChase } from '../render/chase.js';
import { drawFirstPerson } from '../render/firstperson.js';
import { createFrame,                       } from '../render/frame.js';
import { createMomentsOverlay } from '../render/moments.js';
import { drawTopDown } from '../render/topdown.js';
import { comfortViewOptions, scaleTurn } from '../render/comfort.js';
import { createTransitionController, drawTransition } from '../render/transition.js';
import { languageNames } from '../content/strings.js';
import { accessOptions } from '../reveal/access.js';
import { PLAYER_LANGUAGE_KEY, SETTINGS_KEY, chooseStart } from './language.js';
import { createGate, fitCanvas, isStartKey, wantsPointerLock } from './page.js';
import { createPauseController } from './pause.js';
import { playerSettingsEnv } from './settings-env.js';
import { createSettingsStore, playerSettingsKey } from '../settings/store.js';
import { valueAt } from '../world/exploration.js';
import { bootProject, mapNames } from '../runtime/boot.js';
import { loadAtlases } from '../web/atlasLoader.js';
import { createEventBus } from '../sim/events.js';
import { createBattleSession } from '../ui/battle-session.js';
import { createNotices } from '../ui/notices.js';
import { createSpeaker } from '../ui/speech.js';
import { createPauseMenu } from '../ui/screens/pause.js';
import { localizeSpeech, onLanguage, setLanguage, setProjectStrings, t } from '../ui/strings.js';
import { IDLE, walksOnGround,               } from '../sim/state.js';
import { isBusy } from '../sim/script.js';
import { step } from '../sim/step.js';

const STEP = 1 / 60;
const VIEWS                                                 = {
  topdown: { draw: drawTopDown, frame: createFrame(240, 160) },
  chase: { draw: drawChase, frame: createFrame(320, 200) },
  firstperson: { draw: drawFirstPerson, frame: createFrame(320, 200) },
};

function showFailure(error         )       {
  const box = document.getElementById('failure');
  if (!box) throw error;
  const card = document.getElementById('start');
  if (card) card.hidden = true; // the failure, not "tap to start", is what the page has to say
  box.hidden = false;
  box.textContent = error instanceof Error ? error.message : String(error);
}

async function fetchJson(url        , what        )                   {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${what} could not be loaded (HTTP ${response.status}).`);
  return response.json();
}

/** A value kept in this browser's storage, or null when there is none or storage cannot be read (said once in the console). */
function readStored(key        )                {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.warn('Stored settings could not be read:', error);
    return null;
  }
}

/** An element the page must have; a page without it is not the player's page. */
function pageElement(id        )              {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no element with the id '${id}'.`);
  return found;
}

async function main()                {
  const stored = await fetchJson('./project.json', 'The game (project.json)');
  const maps                          = {};
  for (const name of mapNames(stored)) maps[name] = await fetchJson(`./maps/${name}.json`, `The map file maps/${name}.json`);
  const strings                                         = {};
  for (const code of languageNames(stored)) strings[code] = (await fetchJson(`./strings/${code}.json`, `The string table strings/${code}.json`))                          ;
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

  const stage = pageElement('stage');
  const pad = pageElement('pad'); // the touch surface: the whole stage, so a thumb never has to land on the small canvas
  const card = pageElement('start'); // "tap to start" before the first frame of play, and the pause card
  const keyboard = createKeyboard(window, () => settings.get().bindings);
  const pointer = createPointerLook(canvas, document);
  const gamepad = createGamepad(() => navigator.getGamepads());
  const touch = createTouchControls(pad, stage);
  if (window.matchMedia('(pointer: coarse)').matches) touch.show(); // a phone sees the controls before the first touch; a desktop never does
  stage.addEventListener('contextmenu', e => e.preventDefault()); // a long press is a look drag, not a menu
  document.addEventListener('gesturestart', e => e.preventDefault()); // iOS Safari pinches the page even when the viewport forbids it
  const bus = createEventBus();
  const moments = createMomentsOverlay(); // R-10: the pulse where a place changes stage
  moments.attach(bus, () => state);
  // The game waits for a first tap or key (a browser lets a page lock the pointer only after one), and stands still while its page is hidden.
  const gate = createGate();
  let last = performance.now();
  let owed = 0;
  const showCard = () => {
    card.hidden = gate.running;
    if (!gate.running) card.textContent = gate.phase === 'ready' ? t('player.start') : `${t('pause.title')}\n${t('player.continue')}`;
  };
  /** The loop's clock and the devices start afresh, so the key or tap that began or resumed the game is not also a step of play. */
  const resumed = () => {
    last = performance.now();
    owed = 0;
    keyboard.read(state.view);
    touch.read(state.view);
    pointer.read();
    showCard();
  };
  const paused = () => {
    pointer.release();
    showCard();
  };
  const begin = () => { if (gate.start() || gate.resume()) resumed(); };
  card.addEventListener('click', begin);
  // The key that begins or resumes the game is not also the game's: the listeners below skip it.
  let began                       = null;
  window.addEventListener('keydown', e => {
    if (e.repeat || gate.running || !isStartKey(e.code)) return;
    began = e;
    begin();
    e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && gate.pause()) paused(); });
  // A script that says something opens a box; closing it puts `confirm` on the next step's intent.
  const speaker = createSpeaker();
  let advanceHeld = false;
  const advanceKey = (code        ) => code === 'Enter' || code === 'Space' || code === 'KeyE';
  window.addEventListener('keydown', e => { if (gate.running && e !== began && advanceKey(e.code)) advanceHeld = true; });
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
  window.addEventListener('keydown', e => { if (gate.running && e !== began && !e.repeat && battle.key(e.code, true)) e.preventDefault(); });
  window.addEventListener('keyup', e => { battle.key(e.code, false); });
  // The pause menu (src/player/pause.ts): Tab or P opens it, and a blocking screen stops the world.
  const pause = createPauseController(() => createPauseMenu({ onlyReal: true, settings: playerSettingsEnv(settings, project) }), () => !battle.active && !speaker.open);
  onLanguage(() => { pause.rebuild(); showCard(); });
  window.addEventListener('keydown', e => { if (gate.running && e !== began && !e.repeat && pause.key(e.code, true)) { e.preventDefault(); pointer.release(); } });
  window.addEventListener('keyup', e => { pause.key(e.code, false); });
  // Sound: made on the first key or pointer input, then follows the bus and the settings (src/audio/hookup.ts).
  // A browser with no Web Audio plays in silence, and says so once in the console.
  if (typeof AudioContext === 'undefined') console.warn('This browser has no Web Audio, so the game plays without sound.');
  else installAudio({
    bus, settings, region: () => state.watch.region,
    reveal: () => ({ exploration: valueAt(state.field, Math.floor(state.player.x), Math.floor(state.player.y)), tuning: state.tuning }),
    listen: (type, handler) => window.addEventListener(type, handler),
    createContext: () => new AudioContext(),
    createOffline: (channels, length, rate) => new OfflineAudioContext(channels, length, rate),
    every: (fn, ms) => void setInterval(fn, ms),
  });
  pad.addEventListener('click', e => {
    if (gate.running && walksOnGround(state.view) && wantsPointerLock((e                ).pointerType)) pointer.request();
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
    ctx.putImageData(new ImageData(v.frame.data                                  , v.frame.width, v.frame.height), 0, 0);
    // Whole-number scaling keeps every pixel square: whole device pixels, so a phone's screen is filled as far as it can be.
    const fit = fitCanvas(v.frame.width, v.frame.height, stage.clientWidth, stage.clientHeight, window.devicePixelRatio);
    canvas.style.width = `${fit.width}px`;
    canvas.style.height = `${fit.height}px`;
    bus.drain(state.events);
  };

  const tick = (now        ) => {
    try {
      if (!gate.running) {
        // Not playing: the clock stands still, the picture stays (and follows a turned phone), and the devices that can start or resume are read.
        const held = mergeUi(gamepad.readUi(STEP), touch.readUi(STEP));
        last = now;
        if (anyUi(held)) begin();
        draw();
        requestAnimationFrame(tick);
        return;
      }
      transitions.advance(Math.min(0.25, (now - last) / 1000));
      owed = Math.min(0.25, owed + (now - last) / 1000);
      moments.advance((now - last) / 1000); // R-10
      last = now;
      while (owed >= STEP) {
        const view = state.view;
        const ui = routeUi(mergeUi(gamepad.readUi(STEP), touch.readUi(STEP)), { battle: battle.active, menu: pause.open, dialogue: speaker.open });
        if (ui.openMenu) { // the Menu button or the pad's Start: the pause menu
          pause.show();
          pointer.release();
        }
        battle.device(ui.battle);
        const intent = scaleTurn(mergeIntents(keyboard.read(view), gamepad.read(view), pointer.read(), touch.read(view), { ...IDLE, interact: ui.interact }), settings.get());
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
  showCard();
  draw();
  requestAnimationFrame(tick);
}

main().catch(showFailure);

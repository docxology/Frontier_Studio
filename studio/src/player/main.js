// The player: the page an exported game runs. It fetches ./project.json and the map files
// it names, boots the project, and runs the fixed-step loop. No studio, no inspector. Tab or P opens
// the pause menu: Party, Bag, Index, Save and Settings (view at start, comfort, stage marks, contrast, the
// prompt and the ground display, the hints, the keys, language, sound), the last kept for this game in the
// browser's storage (src/settings/store.ts). The game waits for a first tap or key (a card that offers
// Continue and New game when this browser holds a save), and for another after its page was hidden, and is
// autosaved while it is played. What the game shows is also said as text into the page's live region.
// The logic around the page lives in language.ts, settings-env.ts, pause.ts, page.ts, saves.ts, device.ts and
// keys-screen.ts, which Node tests drive; this file only wires the browser to them.

import { createGamepad } from '../input/gamepad.js';
import { anyUi, mergeUi, routeUi } from '../input/interface.js';
import { createKeyboard } from '../input/keyboard.js';
import { createTouchControls } from '../input/touch.js';
import { mergeIntents } from '../input/merge.js';
import { createPointerLook } from '../input/pointer.js';
import { installAudio } from '../audio/hookup.js';
import { createGroundSwitch } from '../gl/switch.js';
import { createGlTopDownFor } from '../gl/webgl.js';
import { createViewSet } from '../render/views.js';
import { createMomentsOverlay } from '../render/moments.js';
import { promptText } from '../render/prompt.js';
import { comfortViewOptions, scaleTurn } from '../render/comfort.js';
import { createTransitionController, drawTransition } from '../render/transition.js';
import { languageNames } from '../content/strings.js';
import { regionKey } from '../core/textkeys.js';
import { accessOptions } from '../reveal/access.js';
import { PLAYER_LANGUAGE_KEY, SETTINGS_KEY, chooseStart } from './language.js';
import { createGate, fitCanvas, isStartKey, wantsPointerLock } from './page.js';
import { createDeviceTracker, hintWords, interactLabel } from '../ui/device.js';
import { createKeyCapture, createKeysScreen } from './keys-screen.js';
import { createPauseController } from './pause.js';
import { createPlayerSaves } from './saves.js';
import { playerSettingsEnv } from './settings-env.js';
import { createSettingsStore, playerSettingsKey } from '../settings/store.js';
import { valueAt } from '../world/exploration.js';
import { bootProject, mapNames } from '../runtime/boot.js';
import { loadAtlases } from '../web/atlasLoader.js';
import { createEventBus } from '../sim/events.js';
import { target } from '../sim/interact.js';
import { pauseEnv } from '../runtime/pause-env.js';
import { applyMenuAction, difficultyPosition } from '../sim/menu-actions.js';
import { createBattleSession } from '../ui/battle-session.js';
                                                
import { createAnnouncer, describeBattle, describeScreen } from '../ui/announce.js';
import { HINTS, createHintWatch, createHints, drawHint, hintText, createNotices } from '../ui/notices.js';
import { createSpeaker } from '../ui/speech.js';
import { createPauseMenu } from '../ui/screens/pause.js';
import { getLanguage, localizeSpeech, onLanguage, setLanguage, setProjectStrings, t, tr, viewLabel } from '../ui/strings.js';
import { IDLE,                               } from '../sim/state.js';
import { TOPDOWN, VIEW_ORDER, walksOnGround } from '../sim/view.js';
import { setLook } from '../ui/look.js';
import { isBusy } from '../sim/script.js';
import { step } from '../sim/step.js';

const STEP = 1 / 60;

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
  const booted = bootProject(stored, { maps, atlases: await loadAtlases(stored, './'), strings });
  const { project } = booted;
  // The game being played. Continuing a saved game replaces `game.state`, so everything reads it through here.
  const game                                                         = { project, state: booted.state };
  setProjectStrings(strings);
  setLook(project.presentation?.palette); // X-10: the game's own menu and dialogue colours, if it has them

  // This game's settings, kept in this browser under its own key, so two games on one origin do not share them.
  const settingsKey = playerSettingsKey(project.id);
  const settings = createSettingsStore(() => window.localStorage, query => window.matchMedia(query).matches, settingsKey);
  // The frame and drawing of each view, at the size the game sets or the view's own. The top-down ground is the GPU's only when the player turned that on (R-08).
  const ground = createGroundSwitch(() => settings.get().gpuGround, () => createGlTopDownFor(document.createElement('canvas')));
  const views = createViewSet(project.presentation?.frames, { [TOPDOWN]: ground.view });
  // The language and the view to start in (src/player/language.ts): the address (`?lang=es`, `?view=chase`), else what was chosen in Settings.
  const address = new URLSearchParams(window.location.search);
  const start = chooseStart({ query: { lang: address.get('lang'), view: address.get('view') }, gameSettings: readStored(settingsKey), rememberedLanguage: readStored(PLAYER_LANGUAGE_KEY), studioSettings: readStored(SETTINGS_KEY), preferred: navigator.languages ?? [] }, project);
  setLanguage(start.language);
  if (start.remember !== null) settings.update({ language: start.remember });
  game.state.view = start.view ?? game.state.view;
  const applyLanguage = () => document.documentElement.setAttribute('lang', getLanguage());
  applyLanguage();
  const applyContrast = () => document.documentElement.setAttribute('data-contrast', settings.get().highContrast ? 'high' : 'normal');
  applyContrast();
  settings.onChange(applyContrast);

  const canvas = document.getElementById('view');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("The page has no canvas with the id 'view'.");
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser gave no 2D canvas context.');

  const stage = pageElement('stage');
  const pad = pageElement('pad'); // the touch surface: the whole stage, so a thumb never has to land on the small canvas
  const card = pageElement('start'); // "tap to start" before the first frame of play, and the pause card
  const newGame = pageElement('newgame'); // "New game", beside the card, when this browser holds a saved game
  const live = pageElement('live'); // the text the game says, for a screen reader
  const keyboard = createKeyboard(window, () => settings.get().bindings);
  const pointer = createPointerLook(canvas, document);
  const gamepad = createGamepad(() => navigator.getGamepads());
  const touch = createTouchControls(pad, stage);
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (coarse) touch.show(); // a phone sees the controls before the first touch; a desktop never does
  const device = createDeviceTracker(coarse ? 'touch' : 'keys'); // whose terms the hints and the prompt speak in: whatever was used last
  stage.addEventListener('contextmenu', e => e.preventDefault()); // a long press is a look drag, not a menu
  document.addEventListener('gesturestart', e => e.preventDefault()); // iOS Safari pinches the page even when the viewport forbids it
  stage.addEventListener('pointerdown', e => { if ((e                ).pointerType === 'touch') device.see('touch'); });
  window.addEventListener('keydown', () => device.see('keys'));
  const bus = createEventBus();
  const moments = createMomentsOverlay(); // R-10: the pulse where a place changes stage
  moments.attach(bus, () => game.state);
  // What the game says on its own account (a lost battle's return, a creature changing form, a save that could not be written) waits until nothing else is being said (src/ui/notices.ts).
  const notices = createNotices(bus, () => game.state, { recovery: true });
  // Saved games (src/player/saves.ts): what this browser holds decides what the start card offers; nothing is written before the player has chosen.
  const saves = createPlayerSaves(() => window.localStorage, game, message => notices.post([message]));
  // The game waits for a first tap or key (a browser lets a page lock the pointer only after one), and stands still while its page is hidden.
  const gate = createGate();
  let last = performance.now();
  let owed = 0;
  const readyText = ()         => {
    const offer = saves.offer;
    if (saves.confirming) return t('player.confirmNew');
    if (offer.kind === 'saved') return t('player.startSaved');
    if (offer.kind === 'blocked') return t('player.blocked', { reason: offer.reason });
    return t('player.start');
  };
  const showCard = () => {
    card.hidden = gate.running;
    newGame.hidden = gate.phase !== 'ready' || saves.offer.kind === 'fresh';
    newGame.textContent = t('player.newGame');
    if (!gate.running) card.textContent = gate.phase === 'ready' ? readyText() : `${t('pause.title')}\n${t('player.continue')}`;
  };
  /** The loop's clock and the devices start afresh, so the key or tap that began or resumed the game is not also a step of play. */
  const resumed = () => {
    last = performance.now();
    owed = 0;
    keyboard.read(game.state.view);
    touch.read(game.state.view);
    pointer.read();
    showCard();
  };
  const paused = () => {
    pointer.release();
    showCard();
  };
  /** Begin from the card (continuing a saved game, or a new one; a second choice of New game erases the save) or leave a pause. */
  const begin = (choice                     = 'continue') => {
    if (gate.phase === 'ready') {
      if (saves.begin(choice) === 'confirm') return showCard();
      // A game that has not begun starts on the difficulty chosen last; a resumed one keeps the one it was saved on.
      if (game.state.time === 0) {
        const position = difficultyPosition(game.state, settings.get().difficulty);
        if (position > 0) applyMenuAction(game.state, { kind: 'difficulty', at: position });
      }
      gate.start();
      return resumed();
    }
    if (gate.resume()) resumed();
  };
  card.addEventListener('click', () => begin('continue'));
  newGame.addEventListener('click', () => begin('new'));
  // The key that begins or resumes the game is not also the game's: the listeners below skip it.
  let began                       = null;
  window.addEventListener('keydown', e => {
    if (e.repeat || gate.running || !isStartKey(e.code)) return;
    begin(e.code === 'KeyN' && gate.phase === 'ready' && saves.offer.kind !== 'fresh' ? 'new' : 'continue');
    if (gate.running) began = e;
    e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saves.flush();
    if (document.hidden && gate.pause()) paused();
  });
  window.addEventListener('pagehide', () => saves.flush());
  // A script that says something opens a box; closing it puts `confirm` on the next step's intent.
  const speaker = createSpeaker();
  let advanceHeld = false;
  let advanceTapped = false; // a press shorter than a frame is still a press: it is kept until one step has seen it
  const advanceKey = (code        ) => code === 'Enter' || code === 'Space' || code === 'KeyE';
  window.addEventListener('keydown', e => { if (gate.running && e !== began && advanceKey(e.code)) { advanceHeld = true; advanceTapped = true; } });
  window.addEventListener('keyup', e => { if (advanceKey(e.code)) advanceHeld = false; });
  bus.on('dialogue-requested', e => {
    const said = localizeSpeech(e);
    speaker.say(said.pages, views.slot(game.state.view).frame.width, said.speaker);
  });
  // A battle takes the keys, replaces the intent and is drawn over the view (src/ui/battle.ts).
  const battle = createBattleSession(() => game.state);
  bus.on('battle-turn', e => battle.feed(e));
  window.addEventListener('keydown', e => { if (gate.running && e !== began && !e.repeat && battle.key(e.code, true)) e.preventDefault(); });
  window.addEventListener('keyup', e => { battle.key(e.code, false); });
  // The pause menu (src/player/pause.ts): Tab or P opens it, and a blocking screen stops the world. Its screens: the party, bag and index
  // (src/runtime/pause-env.ts, the same ones the Playtest has), Save, and Settings with its key list.
  const capture = createKeyCapture();
  const keysScreen = () => createKeysScreen({ bindings: () => settings.get().bindings, rebind: (scheme, action, code) => settings.rebind(scheme, action, code), reset: () => settings.resetBindings(), capture });
  const pause = createPauseController(
    () => createPauseMenu({ ...pauseEnv(project, () => game.state, tr), onlyReal: true, settings: playerSettingsEnv(settings, project, keysScreen, { state: () => game.state, act: action => applyMenuAction(game.state, action) }, ground.status), save: saves }),
    () => !battle.active && !speaker.open,
    code => capture.take(code, pause.screen),
  );
  const labelTouch = () => touch.label({ switchView: t('touch.switchView'), views: Object.fromEntries(VIEW_ORDER.map(v => [v, viewLabel(v)]))                             });
  labelTouch();
  onLanguage(() => { pause.rebuild(); showCard(); labelTouch(); applyLanguage(); });
  window.addEventListener('keydown', e => { if (gate.running && e !== began && !e.repeat && pause.key(e.code, true)) { e.preventDefault(); pointer.release(); } });
  window.addEventListener('keyup', e => { pause.key(e.code, false); });
  // Sound: made on the first key or pointer input, then follows the bus and the settings (src/audio/hookup.ts).
  // A browser with no Web Audio plays in silence, and says so once in the console.
  if (typeof AudioContext === 'undefined') console.warn('This browser has no Web Audio, so the game plays without sound.');
  else installAudio({
    bus, settings, region: () => game.state.watch.region,
    regionMusic: region => game.state.map.regionTable[region]?.music,
    reveal: () => ({ exploration: valueAt(game.state.field, Math.floor(game.state.player.x), Math.floor(game.state.player.y)), tuning: game.state.tuning }),
    listen: (type, handler) => window.addEventListener(type, handler),
    createContext: () => new AudioContext(),
    createOffline: (channels, length, rate) => new OfflineAudioContext(channels, length, rate),
    every: (fn, ms) => void setInterval(fn, ms),
  });
  pad.addEventListener('click', e => {
    if (gate.running && walksOnGround(game.state.view) && wantsPointerLock((e                ).pointerType)) pointer.request();
  });
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape') pointer.release();
  });

  // The first minute's hints (src/ui/notices.ts): each once, when its moment comes, in the terms of the device in use.
  const hints = createHints(() => settings.get().hintsSeen, id => settings.update({ hintsSeen: [...settings.get().hintsSeen, id] }));
  const watch = createHintWatch(game.state, hints, () => HINTS.every(id => settings.get().hintsSeen.includes(id)));
  const hintWordsNow = ()                => {
    const shown = hints.current;
    return shown === null ? null : hintText(shown, device.device, hintWords(device.device, settings.get().bindings, game.state.view, t('touch.switchView')));
  };
  /** The hint to draw: not while a box, a menu or a battle holds the picture. */
  const hintNow = ()                => (speaker.open || pause.open || battle.active ? null : hintWordsNow());
  // Everything the game shows is also said as text (src/ui/announce.ts), into the page's live region, a few lines at a time.
  const announcer = createAnnouncer();
  const liveLines                = [];
  let readScreen                    = null; // the screen whose body was read already
  const speak = () => {
    const { state } = game;
    const facing = !speaker.open && !pause.open && !battle.active ? target(state) : null;
    announcer.watch('dialogue', speaker.text);
    const onScreen = pause.screen;
    announcer.watch('menu', onScreen === null ? null : describeScreen(onScreen, false), onScreen === null ? '' : describeScreen(onScreen, onScreen !== readScreen));
    readScreen = onScreen;
    announcer.watch('battle', describeBattle(battle.screen));
    announcer.watch('prompt', facing === null ? null : t('live.prompt', { prompt: promptText(facing, interactLabel(device.device, settings.get().bindings, state.view)) ?? '' }));
    announcer.watch('hint', hintWordsNow()); // said once when it begins, not again each time a box closes over it
    for (const line of announcer.take()) {
      const entry = document.createElement('p');
      entry.textContent = line;
      live.append(entry);
      liveLines.push(entry);
      if (liveLines.length > 12) liveLines.shift() .remove();
    }
  };

  const transitions = createTransitionController();
  const draw = () => {
    const state = game.state;
    const v = views.slot(state.view);
    if (canvas.width !== v.frame.width || canvas.height !== v.frame.height) {
      canvas.width = v.frame.width;
      canvas.height = v.frame.height;
    }
    const chosen = settings.get();
    const { reducedMotion, fixedHorizon } = chosen; // the system's preference until the player chooses (src/settings/store.ts)
    transitions.observe(state.events, reducedMotion);
    const moving = transitions.active();
    if (moving) drawTransition(state, v.frame, moving, { reducedMotion, fixedHorizon });
    else v.draw(state, v.frame, { ...comfortViewOptions(chosen, state, v.frame), access: accessOptions(chosen) });
    moments.draw(state, v.frame, comfortViewOptions(chosen, state, v.frame)); // R-10
    // The heads-up display and the prompt, each behind its Settings row (src/render/hud.ts); the prompt names the button of the device in use.
    const hudOptions = { reducedMotion, regionName: (id        , name        ) => tr(regionKey(state.story.map, id), name), prompt: chosen.prompt, display: chosen.groundDisplay, interactKey: interactLabel(device.device, chosen.bindings, state.view) };
    v.hud?.(v.frame, state, hudOptions);
    battle.draw(v.frame, { reducedMotion, fixedHorizon });
    const hint = hintNow();
    if (hint !== null && gate.running) drawHint(v.frame, hint);
    speaker.draw(v.frame);
    pause.draw(v.frame);
    ctx.putImageData(new ImageData(v.frame.data                                  , v.frame.width, v.frame.height), 0, 0);
    // Whole-number scaling keeps every pixel square: whole device pixels, so a phone's screen is filled as far as it can be.
    const fit = fitCanvas(v.frame.width, v.frame.height, stage.clientWidth, stage.clientHeight, window.devicePixelRatio);
    canvas.style.width = `${fit.width}px`;
    canvas.style.height = `${fit.height}px`;
    bus.drain(state.events);
    speak();
  };

  const tick = (now        ) => {
    try {
      if (!gate.running) {
        // Not playing: the clock stands still, the picture stays (and follows a turned phone), and the devices that can start or resume are read.
        const padHeld = gamepad.readUi(STEP);
        const held = mergeUi(padHeld, touch.readUi(STEP));
        last = now;
        if (anyUi(held)) {
          device.see(anyUi(padHeld) ? 'pad' : 'touch');
          begin(held.back && gate.phase === 'ready' && saves.offer.kind !== 'fresh' ? 'new' : 'continue');
        }
        draw();
        requestAnimationFrame(tick);
        return;
      }
      transitions.advance(Math.min(0.25, (now - last) / 1000));
      owed = Math.min(0.25, owed + (now - last) / 1000);
      moments.advance((now - last) / 1000); // R-10
      last = now;
      while (owed >= STEP) {
        const state = game.state;
        const view = state.view;
        const padHeld = gamepad.readUi(STEP);
        if (anyUi(padHeld)) device.see('pad');
        const ui = routeUi(mergeUi(padHeld, touch.readUi(STEP)), { battle: battle.active, menu: pause.open, dialogue: speaker.open });
        if (ui.openMenu) { // the Menu button or the pad's Start: the pause menu
          pause.show();
          pointer.release();
        }
        battle.device(ui.battle);
        const padIntent = gamepad.read(view);
        if (padIntent.axisX !== 0 || padIntent.axisY !== 0 || padIntent.turn !== 0 || padIntent.sprint === true || padIntent.toggleView || padIntent.setView !== undefined) device.see('pad');
        const intent = scaleTurn(mergeIntents(keyboard.read(view), padIntent, pointer.read(), touch.read(view), { ...IDLE, interact: ui.interact }), settings.get());
        if (pause.tick(STEP, ui.menu)) {
          watch.menu(true);
          owed -= STEP;
          continue;
        }
        watch.menu(pause.open);
        if (!walksOnGround(view)) pointer.release();
        const faced = target(state) !== null;
        step(state, battle.shape(speaker.takeConfirm() ? { ...intent, confirm: true } : intent, STEP), STEP);
        speaker.step(advanceHeld || advanceTapped || ui.advance, STEP);
        advanceTapped = false;
        notices.release(!speaker.open && !pause.open && !isBusy(state) && state.battle === null, lines => speaker.say(lines, views.slot(state.view).frame.width, null));
        saves.tick(STEP);
        // What the hints watch: time played, tiles walked, view changes, things used and the pause menu.
        watch.step(state, STEP, speaker.open || pause.open || isBusy(state) || state.battle !== null, intent.interact === true && faced);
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

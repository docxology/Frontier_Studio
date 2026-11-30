// The Playtest workshop: the canvas, the loop, input and the reveal inspector.
// The session is created once and kept (context.keep), so switching to another workshop
// detaches its page but leaves the game running (it ignores the keyboard while hidden),
// and switching back shows the same game.

import { seenFor } from '../seen.ts';
import { createLoopGuard } from './guard.ts';
import { createToolsPanel } from './panel.ts'; // S-09
import { bootCarrying, needsReboot } from './tools.ts'; // S-09
import { installAudio } from '../../audio/hookup.ts';
import { regionKey, speciesNameKey } from '../../core/textkeys.ts';
import { createGamepad } from '../../input/gamepad.ts';
import { createKeyboard } from '../../input/keyboard.ts';
import { mergeIntents } from '../../input/merge.ts';
import { createPointerLook } from '../../input/pointer.ts';
import { createTouchControls } from '../../input/touch.ts';
import { anyUi, mergeUi, routeUi, type MenuLevels } from '../../input/interface.ts';
import { createFrame } from '../../render/frame.ts';
import { createViewSet } from '../../render/views.ts';
import { setLook } from '../../ui/look.ts';
import { TOPDOWN, startView } from '../../sim/view.ts';
import { createGroundSwitch } from '../../gl/switch.ts';
import { createGlTopDownFor } from '../../gl/webgl.ts';
import { fitCanvas } from './fit.ts';
import { createMomentsOverlay } from '../../render/moments.ts';
import { setMissingGlyphHandler } from '../../render/text.ts';
import { createTransitionController, drawTransition } from '../../render/transition.ts'; // P-05
import { drawWorldMap } from '../../render/worldmap.ts';
import { REVEAL_STAGES, reveal } from '../../reveal/reveal.ts';
import { bootProject } from '../../runtime/boot.ts';
import { SaveStorageError, SLOTS, type SlotId, createAutosave, createSaveStore } from '../../runtime/storage.ts';
import { summarizeBattle } from '../../sim/battles.ts';
import { loadGame } from '../../sim/save.ts';
import { isBusy, runEntityScript, startScript } from '../../sim/script.ts'; // S-06
import { createEventBus } from '../../sim/events.ts';
import { record, restart, type Recorder } from '../../sim/replay.ts';
import { IDLE, nextView, viewNamed, walksOnGround, VIEW_ORDER, type BattleAction, type GameState, type Intent, type ViewMode } from '../../sim/state.ts';
import { step } from '../../sim/step.ts';
import { createBattleSession } from '../../ui/battle-session.ts';
import { type Dialogue, drawDialogue, openDialogue, stepDialogue } from '../../ui/dialogue.ts';
import { HINTS, createHintWatch, createHints, createNotices, drawHint, type HintWatch } from '../../ui/notices.ts';
import { createDeviceTracker } from '../../ui/device.ts';
import { target } from '../../sim/interact.ts';
import { playtestHintText, playtestHudOptions } from './display.ts';
import { openSpeech } from '../../ui/speech.ts';
import { localizeSpeech, onLanguage, reopenDialogue, setLanguage, t as words, tr } from '../../ui/strings.ts';
import { drawMenu, MENU_BUTTONS, MENU_KEYS, MENU_OPEN_KEYS, menuOpen, type MenuButton, type MenuInput, type MenuStack, NO_MENU_INPUT, openMenu, pausesWorld, stepMenu, topScreen } from '../../ui/menu.ts';
import { createPauseMenu } from '../../ui/screens/pause.ts';
import { type MenuAction, type MenuPlan, applyMenuAction, difficultyPosition, planMenuAction } from '../../sim/menu-actions.ts';
import { pauseEnv, rebuildPauseMenu } from './pause-env.ts';
import { coverage, valueAt } from '../../world/exploration.ts';
import { regionAt } from '../../world/map.ts';
import type { Project } from '../../content/project.ts';
import type { Workshop, WorkshopContext } from '../workshop.ts';
import { comfortViewOptions, scaleTurn } from '../../render/comfort.ts'; // P-07
import { accessOptions } from '../../reveal/access.ts';

const STEP = 1 / 60;

const INSPECTOR_ROWS: ReadonlyArray<readonly [string, string]> = [
  ['Region', 'region'], ['Exploration', 'exploration'], ['Resolution', 'texels'], ['Mist', 'mist'],
  ['Saturation', 'saturation'], ['Hues open', 'hue-span'], ['Metallic', 'metallic'],
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: { id?: string; className?: string; text?: string } = {}): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.id) e.id = props.id;
  if (props.className) e.className = props.className;
  if (props.text !== undefined) e.textContent = props.text;
  return e;
}

interface Session {
  attach(host: HTMLElement): void;
  detach(): void;
}

function createSession(ctx: WorkshopContext): Session {
  const { store, settings } = ctx;

  // The page. It is built once and moved in and out of the shell's host.
  const root = el('div', { className: 'playtest' });
  const notice = el('p', { id: 'playtest-notice', className: 'notice' });
  notice.setAttribute('role', 'status');
  const canvas = el('canvas', { id: 'view' });
  canvas.width = 240;
  canvas.height = 160;
  const toggle = el('button', { id: 'toggle-view' });
  toggle.type = 'button';
  const stage = el('section', { className: 'stage' });
  stage.setAttribute('aria-label', 'Playtest');
  const caption = el('p');
  const viewName = el('span', { id: 'view-name' });
  const keysText = el('span', { id: 'keys' });
  caption.append(viewName, '. ', keysText, '. V steps through the views and 1, 2, 3 choose one. Stand on a beacon to open a region’s full colour.');
  stage.append(notice, toggle, canvas, caption);

  const inspector = el('aside', { className: 'inspector' });
  inspector.setAttribute('aria-label', 'Reveal inspector');
  const ramp = el('ul', { id: 'ramp' });
  for (const s of REVEAL_STAGES) {
    const li = el('li', { text: s.name });
    li.dataset.stage = s.name;
    ramp.append(li);
  }
  const rows = (list: ReadonlyArray<readonly [string, string]>) => {
    const dl = el('dl');
    for (const [label, id] of list) dl.append(el('dt', { text: label }), el('dd', { id }));
    return dl;
  };
  inspector.append(el('h2', { text: 'Reveal here' }), ramp, rows(INSPECTOR_ROWS), el('h2', { text: 'World' }), rows([['Tiles seen', 'seen'], ['Beacons lit', 'lit']]));
  // The world map under the World figures, redrawn a few times a second rather than every frame.
  const mapCanvas = el('canvas', { className: 'worldmap' });
  mapCanvas.setAttribute('aria-label', 'World map');
  inspector.append(mapCanvas);
  const mapCtx = mapCanvas.getContext('2d');
  if (!mapCtx) throw new Error('This browser gave no 2D canvas context for the world map.');
  setInterval(() => {
    if (!attached || !game) return;
    const { map } = game.state;
    const frame = createFrame(map.width * (map.width * 2 <= 220 ? 2 : 1), map.height * (map.width * 2 <= 220 ? 2 : 1));
    drawWorldMap(frame, game.state);
    mapCanvas.width = frame.width;
    mapCanvas.height = frame.height;
    mapCtx.putImageData(new ImageData(frame.data as Uint8ClampedArray<ArrayBuffer>, frame.width, frame.height), 0, 0);
  }, 250);
  root.append(stage, inspector);
  const out = (id: string, text: string) => {
    const target = root.querySelector(`#${id}`);
    if (!target) throw new Error(`The playtest page has no element with the id '${id}'`);
    target.textContent = text;
  };

  // Everything that reacts to the simulation subscribes here; nothing reaches into the step.
  const bus = createEventBus();
  const transitions = createTransitionController(); // P-05: the move between views, advanced with real time
  const moments = createMomentsOverlay(); // R-10: the pulse where a place changes stage
  moments.attach(bus, () => game?.state ?? null);

  // The game, booted from whatever valid project the store holds.
  let game: { project: Project; state: GameState } | null = null;
  const ground = createGroundSwitch(() => settings.get().gpuGround, () => createGlTopDownFor(document.createElement('canvas'))); // R-08: the top-down ground by WebGL2 when the Settings row is on
  let views = createViewSet({}, { [TOPDOWN]: ground.view }); // the frame and drawing of each view, rebuilt for each game's own frame sizes (X-10)
  let booted: unknown = Symbol('nothing booted yet');
  let bootedMaps: unknown = null; // S-09: the map files the running game was booted from
  let held: { project: Project; state: GameState } | null = null; // S-09: the last game, kept through a stretch of invalid edits
  let dialogue: Dialogue | null = null;
  // C-03: the battle screen (src/ui/battle.ts). While a battle is on it takes the keys, replaces the intent and is drawn over the view.
  const battle = createBattleSession(() => game?.state ?? null);
  bus.on('battle-turn', e => battle.feed(e));
  let remake: (() => Dialogue) | null = null; // Q-04: builds the open box again, so a change of language re-renders it
  setMissingGlyphHandler(ch => console.warn(`The font has no glyph for ${JSON.stringify(ch)}; a box is drawn in its place (docs/PROJECT_FORMAT.md lists what is supported).`));
  let recorder: Recorder | null = null;
  let attached = false;
  // Saved games: autosave every 30 s of play and when the page is hidden; resume on boot.
  const saves = createSaveStore(() => window.localStorage);
  const autosave = createAutosave(saves, (m) => queueMicrotask(() => { notice.textContent = m; notice.hidden = false; }));
  const slotOf = (slot: number | string): SlotId => { const s = String(slot); if ((SLOTS as readonly string[]).includes(s)) return s as SlotId; throw new SaveStorageError('bad-slot', `'${s}' is not a save slot; use ${SLOTS.join(', ')}.`); };
  // A script that says something opens the box. Closing it acknowledges through the simulation (a `confirm` on the next step), so a recording carries it.
  let scripted = false;
  let confirmNext = false;
  bus.on('dialogue-requested', e => {
    if (!game) return;
    remake = () => { const s = localizeSpeech(e); return openSpeech(s.pages, views.slot(need().state.view).frame.width, s.speaker); };
    dialogue = remake();
    scripted = true;
  });

  // A lost battle brought the player back to the rest point (src/sim/rest.ts): one line in the box, no confirm owed.
  bus.on('party-recovered', () => { if (!game) return; remake = () => openDialogue(words('rest.recovered'), views.slot(need().state.view).frame.width); dialogue = remake(); });

  // A creature changed form (src/sim/growth.ts): what it became, said once nothing else is being said (src/ui/notices.ts), so it never covers a script's page.
  const notices = createNotices(bus, () => need().state);

  // Something stirring in the grass: a line of dialogue, at most once every 8 seconds of play.
  let lastStir = -Infinity;
  bus.on('encounter', e => {
    if (!game || dialogue || game.state.battle) return;
    const t = game.state.time;
    if (t >= lastStir && t - lastStir < 8) return;
    lastStir = t;
    const written = game.project.species.find(s => s.id === e.species)?.name ?? e.species;
    remake = () => openDialogue(words('playtest.stirs', { name: e.known ? tr(speciesNameKey(e.species), written) : words('playtest.unknownShape') }), views.slot(need().state.view).frame.width);
    dialogue = remake();
  });

  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) throw new Error('This browser gave no 2D canvas context.');
  const keyboard = createKeyboard(window, () => settings.get().bindings);
  const pointer = createPointerLook(canvas, document);
  const gamepad = createGamepad(() => navigator.getGamepads());
  const touch = createTouchControls(canvas, stage);
  // S-22: the prompt and the hints speak in the terms of the device used last, as the exported player's do.
  const device = createDeviceTracker('keys');
  window.addEventListener('keydown', () => device.see('keys'));
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') device.see('touch'); });
  const hints = createHints(() => settings.get().hintsSeen, id => settings.update({ hintsSeen: [...settings.get().hintsSeen, id] }));
  let watch: HintWatch | null = null; // made again for each game booted
  const hintsDone = () => HINTS.every(id => settings.get().hintsSeen.includes(id));
  const need = () => {
    if (!game) throw new Error('No valid project is open, so there is no game to drive. Fix the problems listed in the header.');
    return game;
  };

  // S-09: the playtest tools (panel.ts); the logic is in tools.ts and overlays.ts.
  const tools = createToolsPanel({
    game: () => game, maps: () => store.maps, redraw: () => draw(), recording: () => recorder !== null,
    startRecording: () => hooks.startRecording(), stopRecording: () => hooks.stopRecording(),
    replaceState: (state) => { need().state = state; recorder = null; }, canvas,
    view: (mode) => views.slot(mode), reducedMotion: () => settings.get().reducedMotion,
    recorded: (walk) => seenFor(store).recorded(walk), // Q-20: the guide reads it
  });
  inspector.append(tools.element);
  tools.wrapCanvas(canvas);

  canvas.addEventListener('click', () => {
    if (game && walksOnGround(game.state.view)) pointer.request();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') pointer.release();
  });
  toggle.addEventListener('click', () => {
    keyboard.requestToggle();
    toggle.blur();
  });

  // The dialogue box overlays whichever view is showing; Enter, Space or E advances it.
  let advanceHeld = false;
  let advanceTapped = false; // a press shorter than a frame is still a press: it is kept until one step has seen it
  window.addEventListener('keydown', e => { if (attached && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE')) { advanceHeld = true; advanceTapped = true; } });
  window.addEventListener('keyup', e => { if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') advanceHeld = false; });
  const stepBox = (advance: boolean, dt: number) => {
    if (!dialogue) return;
    stepDialogue(dialogue, { advance }, dt);
    if (dialogue.closed) {
      dialogue = null;
      confirmNext = scripted;
      scripted = false;
    }
  };

  // The pause menu (T-06). Tab or P opens it (not while recording: a recording stays a pure
  // replay). While it is open the keys go to it and a blocking screen stops the world.
  let menu: MenuStack | null = null;
  const menuHeld = new Set<string>();
  // A change the menu makes (using an item, rearranging the party): while recording it is one recorded step, so a replay reproduces it; otherwise it is done at once. A refusal changes nothing and is not recorded.
  const menuChange = (action: MenuAction): MenuPlan => {
    const plan = planMenuAction(need().state, action);
    if (!plan.ok) return plan;
    if (recorder) recorder.step({ ...IDLE, menu: action });
    else plan.commit();
    return plan;
  };
  const buildPause = () => createPauseMenu(pauseEnv(need().project, () => need().state, menuChange, settings, ground.status));
  const openPause = () => {
    if (battle.active) return;
    menu = openMenu(buildPause());
    pointer.release();
  };
  // Q-04: a change of language rebuilds what was baked in the language it was made in: the open box and the pause menu.
  onLanguage(() => { if (dialogue && remake) dialogue = reopenDialogue(dialogue, remake()); if (menu) menu = rebuildPauseMenu(menu, buildPause); draw(); });
  window.addEventListener('keydown', e => {
    if (!attached || !game || e.repeat) return;
    if (menu) {
      if (MENU_KEYS[e.code]) { menuHeld.add(e.code); e.preventDefault(); }
    } else if (MENU_OPEN_KEYS.includes(e.code)) { openPause(); e.preventDefault(); }
  });
  window.addEventListener('keyup', e => { menuHeld.delete(e.code); battle.key(e.code, false); });
  window.addEventListener('keydown', e => { if (attached && !e.repeat && battle.key(e.code, true)) e.preventDefault(); });
  /** Step the menu; true while the world should wait. */
  const menuTick = (dt: number, device: MenuLevels): boolean => {
    if (!menu) return false;
    const held = { ...device } as Record<MenuButton, boolean>; // the pad's and touch's buttons count with the keys
    for (const code of menuHeld) held[MENU_KEYS[code]!] = true;
    stepMenu(menu, held as MenuInput, dt);
    if (!menuOpen(menu)) { menu = null; menuHeld.clear(); return false; }
    return pausesWorld(menu);
  };

  const draw = () => {
    if (!game) return;
    const { state } = game;
    const v = views.slot(state.view);
    if (canvas.width !== v.frame.width || canvas.height !== v.frame.height) {
      canvas.width = v.frame.width;
      canvas.height = v.frame.height;
    }
    transitions.observe(state.events, settings.get().reducedMotion); const moving = transitions.active(); // P-05
    if (moving) drawTransition(state, v.frame, moving, { reducedMotion: settings.get().reducedMotion, fixedHorizon: settings.get().fixedHorizon }); else
    v.draw(state, v.frame, { ...comfortViewOptions(settings.get(), state, v.frame), access: accessOptions(settings.get()) }); // P-07, R-09
    moments.draw(state, v.frame, comfortViewOptions(settings.get(), state, v.frame)); // R-10, P-07
    v.hud?.(v.frame, state, playtestHudOptions(settings.get(), state, device.device, (id, name) => tr(regionKey(state.story.map, id), name))); // S-22: the prompt and the ground display by their rows
    battle.draw(v.frame, { reducedMotion: settings.get().reducedMotion, fixedHorizon: settings.get().fixedHorizon });
    tools.paint(v.frame, state); // S-09: overlays, never part of a golden frame
    const hint = dialogue || menu || battle.active ? null : playtestHintText(hints.current, device.device, settings.get(), state.view); // S-22
    if (hint !== null && attached) drawHint(v.frame, hint);
    if (dialogue) drawDialogue(v.frame, dialogue);
    if (menu) drawMenu(v.frame, menu);
    ctx2d.putImageData(new ImageData(v.frame.data as Uint8ClampedArray<ArrayBuffer>, v.frame.width, v.frame.height), 0, 0);
    tools.after(state); // S-09
    fitCanvas(canvas, stage); // T-03
    const tx = Math.floor(state.player.x);
    const ty = Math.floor(state.player.y);
    const e = valueAt(state.field, tx, ty);
    const p = reveal(e, state.tuning);
    toggle.textContent = `Switch to ${views.slot(nextView(state.view)).facts.label.toLowerCase()} (V)`;
    viewName.textContent = v.facts.label;
    keysText.textContent = v.facts.keys;
    out('region', regionAt(state.map, tx, ty).name);
    out('exploration', e.toFixed(2));
    out('texels', `${p.texels} per tile`);
    out('mist', p.mist.toFixed(2));
    out('saturation', p.saturation.toFixed(2));
    out('hue-span', `${Math.round(p.hueSpan)} of 360 degrees`);
    out('metallic', p.metallic.toFixed(2));
    out('seen', `${Math.round(coverage(state.field, REVEAL_STAGES[1].from) * 100)}%`);
    out('lit', `${state.litBeacons.size} of ${state.map.regionTable.length}`);
    for (const li of ramp.children) (li as HTMLElement).classList.toggle('current', (li as HTMLElement).dataset.stage === p.stage);
    bus.drain(state.events);
  };

  // Every step goes through here, so a recording in progress sees all of them.
  const advance = (given: Intent) => {
    const g = need();
    const intent = confirmNext ? { ...given, confirm: true } : given;
    confirmNext = false;
    if (recorder) recorder.step(intent);
    else step(g.state, intent, STEP);
  };

  // Follow the store: a new project value means a new game. Edits that leave the value
  // alone (a save) change nothing. A recording or dialogue in progress is dropped.
  const sync = () => {
    if (!needsReboot(store, booted, bootedMaps)) return; // S-09: a change to the map files alone reboots too
    autosave.flush(game);
    booted = store.value;
    bootedMaps = store.maps;
    const previous = game ?? held; // S-09
    held = previous;
    recorder = null;
    dialogue = null;
    scripted = false;
    confirmNext = false;
    menu = null;
    pointer.release();
    game = null;
    if (!store.valid) {
      notice.textContent = `The project has ${store.problems.length} problem${store.problems.length === 1 ? '' : 's'}, so the playtest has no game to run. Open the list in the header to see them.`;
    } else {
      try {
        // S-09: an edit of the same project keeps the player where they stand when it can; another project resumes its autosave.
        game = bootCarrying(store, previous, g => autosave.resume(g));
        // A game that has not begun starts in the view the player chose in settings; a resumed or carried one keeps its own.
        // The game's own look and frame sizes (X-10); a game that sets none gets the engine's.
        views = createViewSet(game.project.presentation?.frames, { [TOPDOWN]: ground.view });
        setLook(game.project.presentation?.palette);
        if (game.state.time === 0) {
          const chosen = settings.get().defaultView;
          game.state.view = chosen !== startView() ? chosen : game.project.presentation?.startView ?? chosen; // a view the player picked wins over the game's starting view
          const position = difficultyPosition(game.state, settings.get().difficulty);
          if (position > 0) applyMenuAction(game.state, { kind: 'difficulty', at: position });
        }
        held = null;
        watch = createHintWatch(game.state, hints, hintsDone);
        notice.textContent = '';
      } catch (error) {
        notice.textContent = 'The project is valid but could not be booted. The error is in the banner above.';
        ctx.fail(error);
      }
    }
    root.classList.toggle('idle', game === null);
    notice.hidden = game !== null;
    draw();
  };
  store.subscribe(sync);

  // An error in a step or a view stops the loop once, reports it, and offers Resume.
  const resume = el('button', { text: 'Resume' });
  resume.type = 'button';
  const guard = createLoopGuard((error) => {
    notice.textContent = 'The game stopped because of an error (see the Errors list). ';
    notice.append(resume);
    notice.hidden = false;
    reportError(error);
  });
  resume.addEventListener('click', () => { guard.resume(); notice.textContent = ''; notice.hidden = true; });

  let last = performance.now();
  let owed = 0;
  const frame = (now: number) => {
    transitions.advance(Math.min(0.25, (now - last) / 1000)); // P-05
    owed = Math.min(0.25, owed + tools.scaled((now - last) / 1000)); // S-09: time scale
    moments.advance((now - last) / 1000); // R-10
    last = now;
    while (owed >= STEP) {
      const view = game?.state.view ?? startView();
      // Always read, so a toggle or tap made while hidden is not replayed later.
      const padHeld = gamepad.readUi(STEP);
      if (anyUi(padHeld)) device.see('pad');
      const ui = routeUi(mergeUi(padHeld, touch.readUi(STEP)), { battle: battle.active, menu: menu !== null, dialogue: dialogue !== null });
      if (ui.openMenu && attached && game) openPause();
      battle.device(ui.battle);
      const padIntent = gamepad.read(view);
      if (padIntent.axisX !== 0 || padIntent.axisY !== 0 || padIntent.turn !== 0 || padIntent.sprint === true || padIntent.toggleView || padIntent.setView !== undefined) device.see('pad');
      const intent = scaleTurn(mergeIntents(keyboard.read(view), padIntent, pointer.read(), touch.read(view), { ...IDLE, interact: ui.interact }), settings.get()); // P-07
      if (menuTick(STEP, ui.menu)) { watch?.menu(true); owed -= STEP; continue; }
      watch?.menu(menu !== null);
      if (game) {
        if (!walksOnGround(view) || !attached) pointer.release();
        const faced = target(game.state) !== null;
        advance(battle.shape(attached ? intent : IDLE, STEP));
        if (attached) watch?.step(game.state, STEP, dialogue !== null || menu !== null || isBusy(game.state) || game.state.battle !== null, intent.interact === true && faced);
        if (attached) autosave.tick(game, STEP);
        stepBox(attached && (advanceHeld || advanceTapped || ui.advance), STEP);
        advanceTapped = false;
        notices.release(attached && !dialogue && !menu && !isBusy(game.state) && game.state.battle === null, lines => { remake = () => openDialogue(lines, views.slot(need().state.view).frame.width); dialogue = remake(); });
      }
      owed -= STEP;
    }
    draw();
  };
  const tick = (now: number) => {
    guard.run(() => frame(now));
    requestAnimationFrame(tick);
  };

  // Sound: made on the first key or pointer input, then follows the bus and the settings (src/audio/hookup.ts).
  const sound = installAudio({
    bus, settings, region: () => game?.state.watch.region ?? null,
    regionMusic: region => game?.state.map.regionTable[region]?.music,
    reveal: () => (game ? { exploration: valueAt(game.state.field, Math.floor(game.state.player.x), Math.floor(game.state.player.y)), tuning: game.state.tuning } : null),
    listen: (type, handler) => window.addEventListener(type, handler),
    createContext: () => new AudioContext(),
    createOffline: (channels, length, rate) => new OfflineAudioContext(channels, length, rate),
    every: (fn, ms) => void setInterval(fn, ms),
  });

  // Console hooks for driving the game without a visible tab; see AGENTS.md.
  const hooks = {
    get state(): GameState { return need().state; },
    /** P-05: the move between views in progress, `{ from, to, t }`, or null. */
    transition() { const t = transitions.active(); return t ? { from: t.from, to: t.to, t: t.t } : null; },
    step(seconds: number, intent = IDLE) {
      for (let t = 0; t < seconds; t += STEP) {
        advance(intent);
        stepBox(false, STEP);
      }
      transitions.observe(need().state.events, settings.get().reducedMotion); transitions.advance(seconds); // P-05
      draw();
    },
    toggle() {
      // The same switch as the V key: one step along top-down, chase, first person, top-down. While recording, the switch is one recorded step; otherwise it takes no time.
      if (recorder) recorder.step({ ...IDLE, toggleView: true });
      else step(need().state, { ...IDLE, toggleView: true }, 0);
      draw();
    },
    /** Triple View: go straight to a view by name, `__frontier.setView('chase')`: one of the registered views (`VIEW_ORDER`). One recorded step while recording. Returns the view. */
    setView(name: string): ViewMode {
      const view = viewNamed(name);
      if (view === null) throw new Error(`'${name}' is not a view; use ${VIEW_ORDER.join(', ')}.`);
      if (recorder) recorder.step({ ...IDLE, setView: view });
      else step(need().state, { ...IDLE, setView: view }, 0);
      draw();
      return view;
    },
    teleport(x: number, y: number, angle?: number) {
      if (recorder) throw new Error('A teleport cannot be replayed; stop the recording first.');
      const { state } = need();
      Object.assign(state.player, { x, y, angle: angle ?? state.player.angle });
      draw();
    },
    /** Restart the game and record every step from here until stopRecording(). */
    startRecording() {
      if (recorder) throw new Error('A recording is already in progress.');
      const g = need();
      restart(g.state, g.project);
      recorder = record(g.project, g.state);
      draw();
    },
    /** Finish the recording and return it as JSON text. */
    stopRecording(): string {
      if (!recorder) throw new Error('No recording is in progress.');
      const json = JSON.stringify(recorder.stop());
      recorder = null;
      return json;
    },
    /** Save the game into slot 1, 2, 3 or 'auto'. */
    save(slot: number | string) { const g = need(); saves.write(slotOf(slot), g.state, g.project); },
    /** Replace the game with the one in a slot; throws a sentence when the slot is empty, corrupt or from another world. */
    load(slot: number | string) {
      const g = need();
      const data = saves.read(g.project.id, slotOf(slot));
      if (!data) throw new Error(`Slot ${slot} is empty.`);
      g.state = loadGame(data, g.project, g.state.map, g.state.tuning);
      recorder = null;
      dialogue = null;
      scripted = false;
      confirmNext = false;
      draw();
    },
    /** What each slot of the open project holds. */
    saves() { return saves.list(need().project.id); },
    deleteSave(slot: number | string) { saves.remove(need().project.id, slotOf(slot)); },
    exportSave(slot: number | string): string { return saves.exportSlot(need().project.id, slotOf(slot)); },
    importSave(slot: number | string, text: string) { saves.importSlot(need().project.id, slotOf(slot), text); },
    /** Drive the pause menu: 'open', 'close', or one press of up, down, left, right, confirm, cancel. Returns where it stands. */
    menu(name: string) {
      need();
      if (name === 'open') { if (!menu) openPause(); }
      else if (name === 'close') menu = null;
      else {
        if (!menu) throw new Error(`The menu is not open; call menu('open') first.`);
        if (!(MENU_BUTTONS as readonly string[]).includes(name)) throw new Error(`'${name}' is not a menu input; use open, close, ${MENU_BUTTONS.join(', ')}.`);
        stepMenu(menu, { ...NO_MENU_INPUT, [name]: true }, 0);
        stepMenu(menu, NO_MENU_INPUT, 0);
        if (!menuOpen(menu)) menu = null;
      }
      draw();
      const top = menu ? topScreen(menu) : null;
      return top ? { title: top.title, cursor: top.cursor, items: top.items.map(i => i.label), depth: menu!.screens.length } : null;
    },
    /** S-06: run an event of the project from the story workshop: `__frontier.runEvent('<event id>')`. */
    runEvent(id: string) { const g = need(); startScript(g.state, `event:${id}`); bus.drain(g.state.events); draw(); },
    /** S-06: do what talking to an entity does, whatever the player's place: true when something ran. */
    runEntityScript(entityId: string): boolean { const g = need(); const ran = runEntityScript(g.state, entityId); bus.drain(g.state.events); draw(); return ran; },
    /** The battle on, as a summary (phase, outcome, turn, both creatures in play with vigor, the choices open to the player), or null. */
    battle() { return summarizeBattle(need().state); },
    /** Make a choice in the battle on: `{kind: 'move', slot: 0}`, `{kind: 'scramble'}`, `{kind: 'switch', to: 1}`, `{kind: 'run'}`; or 'leave' to leave a finished one. A step like any other, so a recording carries it. */
    battleAction(action: BattleAction | 'leave') {
      advance(action === 'leave' ? { ...IDLE, confirm: true } : { ...IDLE, battle: action });
      draw();
      return summarizeBattle(need().state);
    },
    say(text: string | string[]) {
      remake = null;
      dialogue = openDialogue(text, views.slot(need().state.view).frame.width);
      draw();
    },
    advance() {
      need();
      stepBox(true, 0);
      stepBox(false, 0);
      draw();
    },
    /** Q-04: show the game in another language for this session: `__frontier.language('es')`. The settings panel's choice is kept in settings; this is not. */
    language(code: string) { setLanguage(code); return code; },
    /** Everything that went wrong in the page since it loaded (installed by the app). */
    errors: () => (window as unknown as { __frontierErrors?: () => unknown[] }).__frontierErrors?.() ?? [],
    /** Render a sound cue offline and return its peak, RMS and length: `await __frontier.audioCheck('beacon-lit')`. */
    audioCheck: (cue: string) => sound.audioCheck(cue),
    /** Render the music a region of the open map plays, offline, and return its peak, RMS and length: `await __frontier.audioCheckRegion(0)`. */
    audioCheckRegion: (region: number) => sound.audioCheckRegion(region),
    /** The sound the reveal asks for now: `__frontier.audioState()` gives cutoff, voices and shimmer (null before the first key or click). */
    audioState: () => sound.state(),
    /** The stage-change pulses alive now (R-10): `__frontier.moments()`. */
    moments: () => moments.active(),
    /** Q-20: what the guide reads, `__frontier.played()`: the beacons lit on every map of the running game and the tasks done; null before a game is running. */
    played() {
      const state = game?.state;
      return state ? { lit: Object.values(state.world.maps).reduce((n, slot) => n + slot.litBeacons.size, 0), tasks: [...state.progress.done] } : null;
    },
    info() {
      const { state } = need();
      return { view: state.view, player: { ...state.player }, exploration: valueAt(state.field, Math.floor(state.player.x), Math.floor(state.player.y)), lit: state.litBeacons.size };
    },
  };
  (window as unknown as { __frontier: typeof hooks }).__frontier = hooks;
  Object.assign(hooks, tools.hooks); // S-09: overlay, brush, timeScale, sideBySide, beacon, known, singleStep
  document.addEventListener('visibilitychange', () => { if (document.hidden) autosave.flush(game); });
  window.addEventListener('pagehide', () => autosave.flush(game));

  sync();
  requestAnimationFrame(tick);

  return {
    attach(host) {
      host.append(root);
      attached = true;
      draw();
    },
    detach() {
      attached = false;
      advanceHeld = false;
      menuHeld.clear();
      pointer.release();
      root.remove();
    },
  };
}

export const playtest: Workshop = {
  id: 'playtest',
  title: 'Playtest',
  blurb: 'Walk the world in any view.',
  status: 'live',
  mount(host, context) {
    const session = context.keep('playtest', () => createSession(context));
    session.attach(host);
    return () => session.detach();
  },
};

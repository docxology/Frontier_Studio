// The page: pick the game (?game=<id>, or the default of games/index.json), create the project store, load the game, mount the studio shell.
// The settings panel lives here because the studio layer may not import the app; the store it shows is src/settings.

import { createProjectStore } from '../studio/store.js';
import { mountShell, showFailure } from '../studio/shell.js';
import { WORKSHOPS } from '../studio/workshops.js';
import {                 languageNames, resolveLanguage } from '../content/strings.js';
import { atlasNames, mapNames } from '../runtime/boot.js';
import { parseProvenance } from '../studio/projectFolder.js';
import { setLanguage, setProjectStrings } from '../ui/strings.js';
import { generatorNames } from '../world/generators/index.js';
import { loadAtlases } from '../web/atlasLoader.js';
import { createDiagnostics, installGlobalHandlers, mountDiagnosticsPanel } from './diagnostics.js';
import {                                chooseGame, gameHref, gameLabel } from './games.js';
import { createSettingsStore } from '../settings/store.js';
import { mountSettingsPanel } from './settingsPanel.js';
import { NEW_GAME_VALUE } from './newGame.js';
import { mountNewGame } from './newGamePanel.js';
import { mountGuide } from '../studio/guide/index.js';

const diagnostics = createDiagnostics();
installGlobalHandlers(window, diagnostics, (entry) => showFailure(entry.message));
(window                                                    ).__frontierErrors = () => [...diagnostics.list()];


async function fetchChecked(url        , what        )                    {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${what} could not be loaded (HTTP ${response.status}).`);
  return response;
}

async function loadIndex()                     {
  const index = (await (await fetchChecked('./games/index.json', 'The list of games (games/index.json)')).json())                      ;
  if (typeof index.default !== 'string' || !Array.isArray(index.games)) throw new Error('games/index.json is not a list of games: it needs a "default" and a "games" array.');
  return index             ;
}

/** Fills the picker in the header with the games the server knows; choosing one reloads the page on that game (?game=<id>). `current` is null when the address names no game there is, and the picker then asks to choose one. */
function mountGamePicker(index           , current               )       {
  const select = document.getElementById('game-picker');
  if (!(select instanceof HTMLSelectElement)) throw new Error("index.html has no select with the id 'game-picker'");
  if (current === null) {
    const none = document.createElement('option');
    none.value = '';
    none.textContent = 'Choose…';
    none.disabled = true;
    select.append(none);
  }
  for (const game of index.games) {
    const option = document.createElement('option');
    option.value = game.id;
    option.textContent = gameLabel(game);
    select.append(option);
  }
  // The last entry makes a game instead of opening one; the list goes back to the game that is open.
  select.append(new Option('New game…', NEW_GAME_VALUE));
  select.value = current ?? '';
  const panel = document.getElementById('new-game-panel');
  if (!panel) throw new Error("index.html has no element with the id 'new-game-panel'");
  const wizard = mountNewGame(panel);
  select.addEventListener('change', () => {
    if (select.value === NEW_GAME_VALUE) {
      select.value = current ?? '';
      wizard.open();
      return;
    }
    window.location.href = gameHref(select.value);
  });
}

/** The address names a game that is not here: say so, plainly, in the main area, with the games there are as links. Nothing else of the studio is started. */
function showUnknownGame(message        , links                     )       {
  const area = document.getElementById('workshop');
  if (!area) throw new Error("index.html has no element with the id 'workshop'");
  document.getElementById('workshops')?.replaceChildren();
  const box = document.createElement('div');
  box.className = 'unknown-game';
  const title = document.createElement('h2');
  title.textContent = 'No such game';
  const text = document.createElement('p');
  text.textContent = message;
  const list = document.createElement('ul');
  for (const link of links) {
    const item = document.createElement('li');
    const anchor = document.createElement('a');
    anchor.href = link.href;
    anchor.textContent = link.label;
    item.append(anchor);
    list.append(item);
  }
  box.append(title, text, list);
  area.replaceChildren(box);
  document.body.classList.add('no-game'); // the rail and the project's buttons have nothing to act on
}

async function main()                {
  const index = await loadIndex();
  const choice = chooseGame(window.location.search, index);
  if (choice.kind === 'unknown') {
    mountGamePicker(index, null);
    return showUnknownGame(choice.message, choice.links);
  }
  const id = choice.id;
  mountGamePicker(index, id);
  const base = `./${choice.path}`;
  const stored          = await (await fetchChecked(`${base}project.json`, `The project of the game '${id}'`)).json();
  const maps                          = {};
  for (const name of mapNames(stored)) maps[name] = await (await fetchChecked(`${base}maps/${name}.json`, `The map file maps/${name}.json`)).json();
  // A game with no atlas image has no art folder to read; one that names an image must come with its records.
  const provenance = atlasNames(stored).length === 0 ? {} : parseProvenance(await (await fetchChecked(`${base}art/PROVENANCE.json`, 'The art records art/PROVENANCE.json')).text());
  const strings                                         = {};
  for (const code of languageNames(stored)) strings[code] = (await (await fetchChecked(`${base}strings/${code}.json`, `The string table strings/${code}.json`)).json())                          ;
  setProjectStrings(strings);
  const store = createProjectStore(stored, generatorNames(), maps);
  // The art workshop reads the store, so it needs no fetch of its own; setArt also hands the page the images.
  store.setArt(await loadAtlases(stored, base), provenance);

  const settings = createSettingsStore(() => window.localStorage, (q) => window.matchMedia(q).matches);
  const applySettings = () => {
    document.documentElement.dataset.reducedMotion = String(settings.get().reducedMotion);
    document.documentElement.dataset.contrast = settings.get().highContrast ? 'high' : 'normal';
  };
  settings.onChange(applySettings);
  applySettings();
  // The game's language follows the settings choice (or the project's default) when that choice changes.
  let chosen                           ;
  const applyLanguage = () => {
    if (settings.get().language === chosen) return;
    chosen = settings.get().language;
    setLanguage(resolveLanguage(chosen, store.value                             ));
  };
  settings.onChange(applyLanguage);
  applyLanguage();

  mountDiagnosticsPanel(document.getElementById('diagnostics') ?? (() => { throw new Error("index.html has no element with the id 'diagnostics'"); })(), diagnostics);
  const shell = mountShell({ store, workshops: WORKSHOPS, settings, mountSettings: (host) => mountSettingsPanel(host, settings, window, () => store.value                             ) });
  // Q-20: the guide follows the first-route tutorial in the rail; what the Playtest has seen comes through its console hooks.
  const titles = new Map(WORKSHOPS.map(w => [w.id, w.title]));
  mountGuide(document.getElementById('guide') ?? (() => { throw new Error("index.html has no element with the id 'guide'"); })(), {
    store,
    select: (id) => shell.select(id),
    played: () => (window                                                                                          ).__frontier?.played?.() ?? null,
    every: (fn, ms) => void window.setInterval(fn, ms),
    title: (id) => titles.get(id) ?? id,
  });
}

main().catch(showFailure);

// The page: pick the game (?game=<id>, or the default of games/index.json), create the project store, load the game, mount the studio shell.
// The settings store and its panel live here because the studio layer may not import the app.

import { createProjectStore } from '../studio/store.ts';
import { mountShell, showFailure } from '../studio/shell.ts';
import { WORKSHOPS } from '../studio/workshops.ts';
import { type Languages, languageNames, resolveLanguage } from '../content/strings.ts';
import { atlasNames, mapNames } from '../runtime/boot.ts';
import { parseProvenance } from '../studio/projectFolder.ts';
import { setLanguage, setProjectStrings } from '../ui/strings.ts';
import { generatorNames } from '../world/generators/index.ts';
import { loadAtlases } from '../web/atlasLoader.ts';
import { createDiagnostics, installGlobalHandlers, mountDiagnosticsPanel } from './diagnostics.ts';
import { createSettingsStore } from './settings.ts';
import { mountSettingsPanel } from './settingsPanel.ts';

const diagnostics = createDiagnostics();
installGlobalHandlers(window, diagnostics, (entry) => showFailure(entry.message));
(window as unknown as { __frontierErrors: () => unknown[] }).__frontierErrors = () => [...diagnostics.list()];

/** What the server lists under games/: the index tools/games.mjs makes, served live by the development server and written by the static build. */
interface GameIndex {
  readonly default: string;
  readonly games: readonly { readonly id: string; readonly name: string; readonly path: string }[];
}

async function fetchChecked(url: string, what: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${what} could not be loaded (HTTP ${response.status}).`);
  return response;
}

async function loadIndex(): Promise<GameIndex> {
  const index = (await (await fetchChecked('./games/index.json', 'The list of games (games/index.json)')).json()) as Partial<GameIndex>;
  if (typeof index.default !== 'string' || !Array.isArray(index.games)) throw new Error('games/index.json is not a list of games: it needs a "default" and a "games" array.');
  return index as GameIndex;
}

/** Fills the picker in the header with the games the server knows; choosing one reloads the page on that game (?game=<id>). */
function mountGamePicker(index: GameIndex, current: string): void {
  const select = document.getElementById('game-picker');
  if (!(select instanceof HTMLSelectElement)) throw new Error("index.html has no select with the id 'game-picker'");
  for (const game of index.games) {
    const option = document.createElement('option');
    option.value = game.id;
    option.textContent = game.name === game.id ? game.id : `${game.name} (${game.id})`;
    select.append(option);
  }
  select.value = current;
  select.addEventListener('change', () => {
    window.location.search = `?game=${encodeURIComponent(select.value)}`;
  });
}

async function main(): Promise<void> {
  const index = await loadIndex();
  const id = new URLSearchParams(window.location.search).get('game') ?? index.default;
  const entry = index.games.find((g) => g.id === id);
  if (!entry) throw new Error(`There is no game '${id}'. The games here are: ${index.games.map((g) => g.id).join(', ') || 'none'}.`);
  mountGamePicker(index, entry.id);
  const base = `./${entry.path}`;
  const stored: unknown = await (await fetchChecked(`${base}project.json`, `The project of the game '${id}'`)).json();
  const maps: Record<string, unknown> = {};
  for (const name of mapNames(stored)) maps[name] = await (await fetchChecked(`${base}maps/${name}.json`, `The map file maps/${name}.json`)).json();
  // A game with no atlas image has no art folder to read; one that names an image must come with its records.
  const provenance = atlasNames(stored).length === 0 ? {} : parseProvenance(await (await fetchChecked(`${base}art/PROVENANCE.json`, 'The art records art/PROVENANCE.json')).text());
  const strings: Record<string, Record<string, string>> = {};
  for (const code of languageNames(stored)) strings[code] = (await (await fetchChecked(`${base}strings/${code}.json`, `The string table strings/${code}.json`)).json()) as Record<string, string>;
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
  let chosen: string | null | undefined;
  const applyLanguage = () => {
    if (settings.get().language === chosen) return;
    chosen = settings.get().language;
    setLanguage(resolveLanguage(chosen, store.value as { languages?: Languages }));
  };
  settings.onChange(applyLanguage);
  applyLanguage();

  mountDiagnosticsPanel(document.getElementById('diagnostics') ?? (() => { throw new Error("index.html has no element with the id 'diagnostics'"); })(), diagnostics);
  mountShell({ store, workshops: WORKSHOPS, settings, mountSettings: (host) => mountSettingsPanel(host, settings, window, () => store.value as { languages?: Languages }) });
}

main().catch(showFailure);

// The page: create the project store, load the starter project, mount the studio shell.
// The settings store and its panel live here because the studio layer may not import the app.

import { createProjectStore } from '../studio/store.ts';
import { mountShell, showFailure } from '../studio/shell.ts';
import { WORKSHOPS } from '../studio/workshops.ts';
import { type Languages, languageNames, resolveLanguage } from '../content/strings.ts';
import { mapNames } from '../runtime/boot.ts';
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

async function main(): Promise<void> {
  const response = await fetch('./projects/starter/project.json');
  if (!response.ok) throw new Error(`The starter project could not be loaded (HTTP ${response.status}).`);
  const stored: unknown = await response.json();
  const maps: Record<string, unknown> = {};
  for (const name of mapNames(stored)) {
    const file = await fetch(`./projects/starter/maps/${name}.json`);
    if (!file.ok) throw new Error(`The map file maps/${name}.json could not be loaded (HTTP ${file.status}).`);
    maps[name] = await file.json();
  }
  const provenanceResponse = await fetch('./projects/starter/art/PROVENANCE.json');
  if (!provenanceResponse.ok) throw new Error(`The art records art/PROVENANCE.json could not be loaded (HTTP ${provenanceResponse.status}).`);
  const provenance = parseProvenance(await provenanceResponse.text());
  const strings: Record<string, Record<string, string>> = {};
  for (const code of languageNames(stored)) {
    const file = await fetch(`./projects/starter/strings/${code}.json`);
    if (!file.ok) throw new Error(`The string table strings/${code}.json could not be loaded (HTTP ${file.status}).`);
    strings[code] = await file.json();
  }
  setProjectStrings(strings);
  const store = createProjectStore(stored, generatorNames(), maps);
  // The art workshop reads the store, so it needs no fetch of its own; setArt also hands the page the images.
  store.setArt(await loadAtlases(stored, './projects/starter/'), provenance);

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

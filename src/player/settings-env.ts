// What the exported player's Settings screen reads and writes: the settings store, and the language in use. The screen
// itself is src/ui/screens/settings.ts, which holds no storage; this is the one place the two meet, kept pure so a Node
// test drives it (the page only builds the store and passes it in).

import { allLanguages, resolveLanguage } from '../content/strings.ts';
import type { Settings, SettingsStore } from '../settings/store.ts';
import type { MenuScreen } from '../ui/menu.ts';
import type { SettingsEnv, SettingsValues } from '../ui/screens/settings.ts';
import { getLanguage, setLanguage, t, tr } from '../ui/strings.ts';
import type { Project } from '../content/project.ts';
import { difficultyChoices } from '../runtime/pause-env.ts';
import type { MenuAction, MenuPlan } from '../sim/menu-actions.ts';
import type { GameState } from '../sim/state.ts';

/** The values the screen shows, taken from the store's settings. */
export const settingsValues = (s: Settings): SettingsValues => ({
  defaultView: s.defaultView, reducedMotion: s.reducedMotion, stageCues: s.stageCues, volume: s.volume, muted: s.muted,
  fov: s.fov, turnSpeed: s.turnSpeed, headBob: s.headBob, fixedHorizon: s.fixedHorizon,
  highContrast: s.highContrast, prompt: s.prompt, groundDisplay: s.groundDisplay, gpuGround: s.gpuGround, hintsSeen: s.hintsSeen,
});

/**
 * The environment of the Settings screen for `store` and a project that offers `project.languages`. A choice of
 * language is kept in the store (so the next visit starts in it) and shown at once; the other rows go through
 * `store.update`, which clamps them and keeps them.
 */
export function playerSettingsEnv(store: SettingsStore, project: Pick<Project, 'languages' | 'difficulties'>, keys?: () => MenuScreen, game?: { readonly state: () => GameState; readonly act: (action: MenuAction) => MenuPlan }, gpuStatus?: () => string | null): SettingsEnv {
  return {
    values: () => settingsValues(store.get()),
    change: patch => store.update(patch),
    languages: allLanguages(project),
    language: getLanguage,
    chooseLanguage: code => {
      store.update({ language: code });
      setLanguage(resolveLanguage(code, project));
    },
    notes: () => store.notes(),
    ...(gpuStatus === undefined ? {} : { gpuStatus }),
    ...(keys === undefined ? {} : { keys }),
    ...(game ? difficultyChoices(project, game.state, tr, () => t('settings.difficultyStandard'), game.act, id => store.update({ difficulty: id })) ?? {} : {}),
  };
}

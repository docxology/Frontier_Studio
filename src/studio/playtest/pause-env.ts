// The party, bag and index screens of the pause menu are wired to the rules in src/runtime/pause-env.ts, which the
// exported player uses too; the Playtest binds its words (`tr`) here and imports them through this file. Its Settings
// screen is wired to the studio's own settings store.

import type { Project } from '../../content/project.ts';
import { allLanguages, resolveLanguage } from '../../content/strings.ts';
import { bagEntries, difficultyChoices, pauseEnv as build } from '../../runtime/pause-env.ts';
import { applyMenuAction, type MenuAction, type MenuPlan } from '../../sim/menu-actions.ts';
import type { GameState } from '../../sim/state.ts';
import { openMenu, type MenuScreen, type MenuStack } from '../../ui/menu.ts';
import type { PauseEnv } from '../../ui/screens/pause.ts';
import type { SettingsEnv, SettingsValues } from '../../ui/screens/settings.ts';
import { getLanguage, setLanguage, t, tr } from '../../ui/strings.ts';
import type { StudioSettings } from '../workshop.ts';

export { bagEntries };

/**
 * The Settings screen of the pause menu, wired to the studio's settings store: the same store the header's drawer shows,
 * so a change made in either is the one the other shows. A choice of language is kept in the store and shown at once.
 */
export function studioSettingsEnv(settings: StudioSettings, project: Pick<Project, 'languages' | 'difficulties'>, state?: () => GameState, act?: (action: MenuAction) => MenuPlan, gpuStatus?: () => string | null): SettingsEnv {
  const values = (): SettingsValues => {
    const s = settings.get();
    return {
      defaultView: s.defaultView, reducedMotion: s.reducedMotion, stageCues: s.stageCues, volume: s.volume, muted: s.muted, fov: s.fov, turnSpeed: s.turnSpeed,
      headBob: s.headBob, fixedHorizon: s.fixedHorizon, highContrast: s.highContrast, prompt: s.prompt, groundDisplay: s.groundDisplay, gpuGround: s.gpuGround, hintsSeen: s.hintsSeen,
    };
  };
  return {
    values,
    change: patch => settings.update(patch),
    languages: allLanguages(project),
    language: getLanguage,
    chooseLanguage: code => {
      settings.update({ language: code });
      setLanguage(resolveLanguage(code, project));
    },
    notes: () => settings.notes(),
    ...(gpuStatus === undefined ? {} : { gpuStatus }),
    ...(state && act ? difficultyChoices(project, state, tr, () => t('settings.difficultyStandard'), act, id => settings.update({ difficulty: id })) ?? {} : {}),
  };
}

/**
 * The party, bag, index and (given the studio's settings) settings screens for a game. `state` is read on every use, because
 * loading a save replaces it. Every change the screens make is a `MenuAction` handed to `act` (by default done to the state);
 * the Playtest, while recording, hands in one that also records it.
 */
export function pauseEnv(project: Project, state: () => GameState, act?: (action: MenuAction) => MenuPlan, settings?: StudioSettings, gpuStatus?: () => string | null): PauseEnv {
  return { ...build(project, state, tr, act), ...(settings ? { settings: studioSettingsEnv(settings, project, state, act ?? (action => applyMenuAction(state(), action)), gpuStatus) } : {}) };
}

/**
 * The pause menu made again in the words of now (the language changed): build the root and open the same destination as
 * before (Party, Bag, Index or Settings) with each cursor where it was. Only the root's entry is followed. A deeper screen is
 * not rebuilt, because opening it means confirming a row, and a row of the bag's item page uses the item: replaying it would
 * use it again. So a change of language made on a screen below a destination shows that destination. (The exported player's
 * `rebuild` in src/player/pause.ts has only Settings to follow, which has nothing below it.)
 */
export function rebuildPauseMenu(menu: MenuStack, build: () => MenuScreen): MenuStack {
  const was = menu.screens.slice(0, 2).map(s => ({ cursor: s.cursor, scroll: s.scroll }));
  const fresh = openMenu(build());
  for (let depth = 0; depth < was.length; depth++) {
    const screen = fresh.screens[depth]!;
    screen.cursor = was[depth]!.cursor;
    screen.scroll = was[depth]!.scroll;
    if (depth === was.length - 1) break;
    const action = screen.items[screen.cursor]?.onConfirm();
    if (action?.kind !== 'push') break;
    fresh.screens.push(action.screen);
  }
  return fresh;
}

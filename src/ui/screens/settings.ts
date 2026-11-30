// The settings screen of the pause menu: the view a new game starts in, the difficulty (when the game has presets), comfort, stage marks, contrast, the prompt and the ground display, the hints, the keys (when the page can change them), language and sound. It
// holds no storage and no rule: the page hands it a `SettingsEnv` (the exported player builds one from its settings
// store, src/player/settings-env.ts), and every row reads and writes through it. Rows are drawn from the live values, so a
// change shows at once. Left and right change a row; confirm toggles or steps it on.

import { FOV_MAX, FOV_MIN, TURN_MAX, TURN_MIN, clampFov, clampTurnSpeed } from '../../render/comfort.ts';
import { VIEW_ORDER, type ViewMode } from '../../sim/state.ts';
import { createScreen, POP, push, STAY, type MenuItem, type MenuScreen } from '../menu.ts';
import { HINTS } from '../notices.ts';
import { languageLabel, t, viewLabel } from '../strings.ts';

/** The settings this screen changes, as plain values. */
export interface SettingsValues {
  readonly defaultView: ViewMode;
  readonly reducedMotion: boolean;
  readonly stageCues: boolean;
  /** 0 to 1. */
  readonly volume: number;
  readonly muted: boolean;
  /** Field of view in degrees and the turn-speed multiplier of the views that stand on the ground. */
  readonly fov: number;
  readonly turnSpeed: number;
  readonly headBob: boolean;
  readonly fixedHorizon: boolean;
  /** Thinner mist, so shapes read more clearly (src/reveal/access.ts). */
  readonly highContrast: boolean;
  /** The interaction prompt, and the ground-view display (compass, corner map, region name). */
  readonly prompt: boolean;
  readonly groundDisplay: boolean;
  /** Draw the top-down ground with WebGL2 (off unless turned on; the CPU view is the fallback). */
  readonly gpuGround: boolean;
  /** The hints already shown (`HINTS` in src/ui/notices.ts); an empty list shows them again. */
  readonly hintsSeen: readonly string[];
}

export interface SettingsEnv {
  /** The values now, read on every draw. */
  readonly values: () => SettingsValues;
  /** Change some of them and keep the change. */
  readonly change: (patch: Partial<SettingsValues>) => void;
  /** The language codes the game offers. With fewer than two there is nothing to choose and no row. */
  readonly languages: readonly string[];
  /** The code in use now, and a choice of another. */
  readonly language: () => string;
  readonly chooseLanguage: (code: string) => void;
  /**
   * The difficulties the game offers, as the words to show, the standard first. Absent, or with fewer than two, there is nothing to choose and no row.
   * `difficulty` is the position of the one in force and `chooseDifficulty` makes another one count (a change to the state, which the page records).
   */
  readonly difficulties?: () => readonly string[];
  readonly difficulty?: () => number;
  readonly chooseDifficulty?: (position: number) => void;
  /** Why the ground the GPU was asked for is drawn by the CPU view right now, or null (the row says the reason in its detail). Absent on a page with no GPU view. */
  readonly gpuStatus?: () => string | null;
  /** Why settings are not behaving normally (storage blocked, saved data damaged); shown above the rows when there is something to say. */
  readonly notes?: () => readonly string[];
  /** Builds the screen that lists the keys and changes them. Without it there is no Keys row (a page whose keys cannot be changed). */
  readonly keys?: () => MenuScreen;
}

/** How far one press moves a stepped row. */
export const FOV_STEP = 5;
export const TURN_STEP = 0.25;
export const VOLUME_STEP = 0.1;

/** The field of view one step from `fov` (negative `direction` narrows), kept in range. */
export const stepFov = (fov: number, direction: -1 | 1): number => clampFov(Math.round(fov / FOV_STEP) * FOV_STEP + direction * FOV_STEP);
/** The turn speed one step from `speed`, kept in range and on a quarter. */
export const stepTurn = (speed: number, direction: -1 | 1): number => clampTurnSpeed(Math.round(speed / TURN_STEP) * TURN_STEP + direction * TURN_STEP);
/** The volume one step from `volume`, kept from 0 to 1 and on a tenth. */
export const stepVolume = (volume: number, direction: -1 | 1): number => Math.min(1, Math.max(0, Math.round((volume + direction * VOLUME_STEP) * 10) / 10));

const onOff = (on: boolean): string => t(on ? 'settings.on' : 'settings.off');

/** The settings screen for `env`. Its rows are the live values; nothing is cached. */
export function createSettingsScreen(env: SettingsEnv): MenuScreen {
  const row = (name: string, value: () => string, detail: string, adjust: (direction: -1 | 1) => void): MenuItem => ({
    get label() { return `${t(name)}: ${value()}`; },
    get detail() { return t(detail); },
    onConfirm: () => { adjust(1); return STAY; },
    onAdjust: adjust,
  });
  const toggle = (name: string, detail: string, key: 'reducedMotion' | 'stageCues' | 'muted' | 'headBob' | 'fixedHorizon' | 'highContrast' | 'prompt' | 'groundDisplay' | 'gpuGround'): MenuItem =>
    row(name, () => onOff(env.values()[key]), detail, () => env.change({ [key]: !env.values()[key] }));
  const cycle = <T,>(list: readonly T[], current: T, direction: -1 | 1): T => list[(list.indexOf(current) + direction + list.length) % list.length]!;

  const items: MenuItem[] = [
    row('settings.view', () => viewLabel(env.values().defaultView), 'settings.viewDetail', d => env.change({ defaultView: cycle(VIEW_ORDER, env.values().defaultView, d) })),
    row('settings.fov', () => `${Math.round(env.values().fov)}`, 'settings.fovDetail', d => env.change({ fov: stepFov(env.values().fov, d) })),
    row('settings.turn', () => `${env.values().turnSpeed.toFixed(2)}`, 'settings.turnDetail', d => env.change({ turnSpeed: stepTurn(env.values().turnSpeed, d) })),
    toggle('settings.bob', 'settings.bobDetail', 'headBob'),
    toggle('settings.horizon', 'settings.horizonDetail', 'fixedHorizon'),
    toggle('settings.motion', 'settings.motionDetail', 'reducedMotion'),
    toggle('settings.cues', 'settings.cuesDetail', 'stageCues'),
    toggle('settings.contrast', 'settings.contrastDetail', 'highContrast'),
    toggle('settings.prompt', 'settings.promptDetail', 'prompt'),
    toggle('settings.display', 'settings.displayDetail', 'groundDisplay'),
    { // the one row whose detail can be a reason: why the CPU view is drawing the ground the player asked the GPU for
      get label() { return `${t('settings.gpu')}: ${onOff(env.values().gpuGround)}`; },
      get detail() { const why = env.values().gpuGround ? env.gpuStatus?.() ?? null : null; return why === null ? t('settings.gpuDetail') : t('settings.gpuFallback', { reason: why }); },
      onConfirm: () => { env.change({ gpuGround: !env.values().gpuGround }); return STAY; },
      onAdjust: () => env.change({ gpuGround: !env.values().gpuGround }),
    },
    { // confirm shows the hints again; left and right do nothing, so a stray press cannot
      get label() { return `${t('settings.hints')}: ${t('settings.hintsValue', { seen: HINTS.filter(h => env.values().hintsSeen.includes(h)).length, total: HINTS.length })}`; },
      get detail() { return t('settings.hintsDetail'); },
      onConfirm: () => {
        env.change({ hintsSeen: [] });
        return STAY;
      },
    },
  ];
  const keys = env.keys;
  if (keys) items.push({ get label() { return t('settings.keys'); }, get detail() { return t('settings.keysDetail'); }, onConfirm: () => push(keys()) });
  const choices = env.difficulties?.() ?? [];
  if (choices.length >= 2 && env.difficulty && env.chooseDifficulty) {
    const at = (): number => env.difficulty!();
    items.push(row('settings.difficulty', () => (env.difficulties!()[at()] ?? t('settings.difficultyStandard')), 'settings.difficultyDetail', d => env.chooseDifficulty!((at() + d + choices.length) % choices.length)));
  }
  if (env.languages.length >= 2) items.push(row('settings.language', () => languageLabel(env.language()), 'settings.languageDetail', d => env.chooseLanguage(cycle(env.languages, env.language(), d))));
  items.push(
    row('settings.volume', () => `${Math.round(env.values().volume * 100)}%`, 'settings.volumeDetail', d => env.change({ volume: stepVolume(env.values().volume, d) })),
    toggle('settings.muted', 'settings.mutedDetail', 'muted'),
    { label: t('common.back'), onConfirm: () => POP },
  );
  const notes = env.notes?.() ?? [];
  return createScreen({ title: t('settings.title'), ...(notes.length > 0 ? { body: notes.join(' ') } : {}), items, rows: 8 });
}

/** The ranges the stepped rows keep to, for a page that shows them. */
export const SETTINGS_RANGES = { fov: [FOV_MIN, FOV_MAX], turnSpeed: [TURN_MIN, TURN_MAX], volume: [0, 1] } as const;

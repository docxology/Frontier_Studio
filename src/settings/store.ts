// The one settings store: input, comfort, sound and accessibility options kept in browser storage.
// Pure on purpose: storage and the media-query reader are passed in, so Node tests can drive it. It lives
// below both pages that use it, the studio (`app`) and the exported player (`player`), which keep their
// own copy under their own key: the studio's is shared by every game it opens, the player's is one per game.

import { DEFAULT_BINDINGS, type ActionId, type Bindings, type ControlScheme, parseBindings, rebind } from '../input/bindings.ts';
import { LANGUAGE_CODE } from '../content/strings.ts';
import { viewNamed, type ViewMode } from '../sim/state.ts';
import { startView } from '../sim/view.ts';
import { clampFov, clampTurnSpeed, DEFAULT_FOV, FOV_MAX, FOV_MIN, TURN_MAX, TURN_MIN } from '../render/comfort.ts';

export interface Settings {
  readonly bindings: Bindings;
  readonly reducedMotion: boolean;
  readonly highContrast: boolean;
  /** Marks that show how well a place is known without colour (src/reveal/access.ts). */
  readonly stageCues: boolean;
  /** 0 to 1. Stored only; there is no audio yet. */
  readonly volume: number;
  readonly muted: boolean;
  /** The language the player chose for the game's text, or null for the project's default (src/content/strings.ts `resolveLanguage`). */
  readonly language: string | null;
  /** The view a new game starts in: any of the three (top-down, chase, first person). A resumed game keeps the view it was saved in. */
  readonly defaultView: ViewMode;
  /** Comfort for the views that stand on the ground (src/render/comfort.ts; head bob is first person only): field of view in degrees, a turn-speed multiplier, head bob (off by default) and a fixed horizon (on when the system asks for reduced motion). */
  readonly fov: number;
  readonly turnSpeed: number;
  readonly headBob: boolean;
  readonly fixedHorizon: boolean;
  /** The interaction prompt ("F  Read") the exported player draws when something can be used; on unless turned off. */
  readonly prompt: boolean;
  /** The ground-view display the exported player draws: compass, corner map and the region's name (the held tool and reticle belong to the picture and are not switched off); on unless turned off. */
  readonly groundDisplay: boolean;
  /** Draw the top-down ground with WebGL2 instead of the CPU view (src/gl/switch.ts). Off unless turned on; the CPU view stays the reference and the fallback. */
  readonly gpuGround: boolean;
  /** The first-minute hints already shown (`HINTS` in src/ui/notices.ts), so each is shown once. Kept with the game's settings, so "show them again" is an empty list. */
  readonly hintsSeen: readonly string[];
  /** The difficulty a new game starts on: the id of one of the project's presets, or null for the project's own rules. An id the game does not have means the standard. A game in progress keeps its own choice. */
  readonly difficulty: string | null;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The key the studio keeps its settings under: one record for every game it opens. */
export const STORAGE_KEY = 'frontier-studio.settings.v1';
/** The key an exported game keeps its settings under: one record for each game (`projectId`), so two games on one origin do not share them. */
export const playerSettingsKey = (projectId: string): string => `frontier-player.settings.v1.${projectId}`;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const HIGH_CONTRAST_QUERY = '(prefers-contrast: more)';

export interface SettingsStore {
  get(): Settings;
  /** Why the store is not behaving normally; empty when it is. Shown to the player. */
  notes(): readonly string[];
  /** Change plain settings and save. */
  update(patch: Partial<Omit<Settings, 'bindings'>>): void;
  /** Bind a key to an action and save. */
  rebind(view: ControlScheme, action: ActionId, code: string): void;
  resetBindings(): void;
  onChange(listener: () => void): void;
}

/**
 * Open the store. `openStorage` is called once and may throw (blocked storage); `prefers` answers
 * a media query; `key` is where the record is kept (default `STORAGE_KEY`). Missing or bad saved data
 * falls back to defaults and adds a note; nothing throws.
 */
export function createSettingsStore(openStorage: () => KeyValueStorage, prefers: (query: string) => boolean, key: string = STORAGE_KEY): SettingsStore {
  const notes: string[] = [];
  const listeners: Array<() => void> = [];
  const asked = (query: string): boolean => {
    try {
      return prefers(query);
    } catch (e) {
      notes.push(`The system preference ${query} could not be read (${describe(e)}); assuming it is off.`);
      return false;
    }
  };
  let storage: KeyValueStorage | null = null;
  try {
    storage = openStorage();
  } catch (e) {
    notes.push(`Settings cannot be kept in this browser (${describe(e)}). Defaults are in use and changes will be lost on reload.`);
  }

  let settings: Settings = {
    bindings: DEFAULT_BINDINGS,
    reducedMotion: asked(REDUCED_MOTION_QUERY),
    highContrast: asked(HIGH_CONTRAST_QUERY),
    stageCues: false,
    volume: 1,
    muted: false,
    language: null,
    defaultView: startView(),
    fov: DEFAULT_FOV,
    turnSpeed: 1,
    headBob: false,
    fixedHorizon: false,
    prompt: true,
    groundDisplay: true,
    gpuGround: false,
    hintsSeen: [],
    difficulty: null,
  };
  settings = { ...settings, fixedHorizon: settings.reducedMotion };

  if (storage) {
    let text: string | null = null;
    try {
      text = storage.getItem(key);
    } catch (e) {
      notes.push(`Saved settings could not be read (${describe(e)}). Defaults are in use.`);
    }
    if (text !== null) settings = merge(settings, text, notes);
  }

  const save = () => {
    if (!storage) return;
    try {
      storage.setItem(key, JSON.stringify(settings));
    } catch (e) {
      const note = `Settings could not be saved (${describe(e)}). They will be lost on reload.`;
      if (!notes.includes(note)) notes.push(note);
    }
  };
  const changed = () => {
    save();
    for (const l of listeners) l();
  };

  return {
    get: () => settings,
    notes: () => notes,
    update(patch) {
      const volume = patch.volume === undefined ? settings.volume : clamp01(patch.volume);
      const fov = patch.fov === undefined ? settings.fov : clampFov(patch.fov);
      const turnSpeed = patch.turnSpeed === undefined ? settings.turnSpeed : clampTurnSpeed(patch.turnSpeed);
      const hintsSeen = patch.hintsSeen === undefined ? settings.hintsSeen : [...new Set(patch.hintsSeen)];
      settings = { ...settings, ...patch, volume, fov, turnSpeed, hintsSeen };
      changed();
    },
    rebind(view, action, code) {
      const result = rebind(settings.bindings, view, action, code);
      settings = { ...settings, bindings: result.bindings };
      const old = notes.findIndex((n) => n.startsWith(BIND_PREFIX));
      if (old >= 0) notes.splice(old, 1);
      if (result.note) notes.push(BIND_PREFIX + result.note);
      changed();
    },
    resetBindings() {
      settings = { ...settings, bindings: DEFAULT_BINDINGS };
      changed();
    },
    onChange: (listener) => void listeners.push(listener),
  };
}

const BIND_PREFIX = 'Keys: ';

function describe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
}

function merge(base: Settings, text: string, notes: string[]): Settings {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    notes.push(`Saved settings were not valid JSON (${describe(e)}). Defaults are in use.`);
    return base;
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    notes.push('Saved settings were not an object. Defaults are in use.');
    return base;
  }
  const r = raw as Record<string, unknown>;
  const flag = (name: 'reducedMotion' | 'highContrast' | 'stageCues' | 'muted' | 'headBob' | 'fixedHorizon' | 'prompt' | 'groundDisplay' | 'gpuGround', fallback: boolean): boolean => {
    if (r[name] === undefined) return fallback;
    if (typeof r[name] === 'boolean') return r[name] as boolean;
    notes.push(`Saved '${name}' was not true or false; using the default.`);
    return fallback;
  };
  let volume = base.volume;
  if (r.volume !== undefined) {
    if (typeof r.volume === 'number' && Number.isFinite(r.volume) && r.volume >= 0 && r.volume <= 1) volume = r.volume;
    else notes.push("Saved 'volume' was not a number from 0 to 1; using the default.");
  }
  let language = base.language;
  if (r.language !== undefined) {
    if (r.language === null || (typeof r.language === 'string' && LANGUAGE_CODE.test(r.language))) language = r.language;
    else notes.push("Saved 'language' was not a language code such as en or es; using the project's default.");
  }
  let defaultView = base.defaultView;
  if (r.defaultView !== undefined) {
    const named = viewNamed(r.defaultView);
    if (named !== null) defaultView = named;
    else notes.push("Saved 'defaultView' was not topdown, chase or firstperson; using the default.");
  }
  const ranged = (name: 'fov' | 'turnSpeed', lo: number, hi: number, fallback: number): number => {
    if (r[name] === undefined) return fallback;
    const v = r[name];
    if (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi) return v;
    notes.push(`Saved '${name}' was not a number from ${lo} to ${hi}; using the default.`);
    return fallback;
  };
  let hintsSeen = base.hintsSeen;
  if (r.hintsSeen !== undefined) {
    if (Array.isArray(r.hintsSeen) && r.hintsSeen.every(h => typeof h === 'string')) hintsSeen = [...new Set(r.hintsSeen as string[])];
    else notes.push("Saved 'hintsSeen' was not a list of names; the hints will show again.");
  }
  let difficulty = base.difficulty;
  if (r.difficulty !== undefined) {
    if (r.difficulty === null || (typeof r.difficulty === 'string' && /^[a-z][a-z0-9-]*$/.test(r.difficulty))) difficulty = r.difficulty;
    else notes.push("Saved 'difficulty' was not a difficulty id; using the standard.");
  }
  const parsed = parseBindings(r.bindings);
  notes.push(...parsed.notes);
  return {
    bindings: parsed.bindings,
    reducedMotion: flag('reducedMotion', base.reducedMotion),
    highContrast: flag('highContrast', base.highContrast),
    stageCues: flag('stageCues', base.stageCues),
    volume,
    muted: flag('muted', base.muted),
    language,
    defaultView,
    fov: ranged('fov', FOV_MIN, FOV_MAX, base.fov),
    turnSpeed: ranged('turnSpeed', TURN_MIN, TURN_MAX, base.turnSpeed),
    headBob: flag('headBob', base.headBob),
    fixedHorizon: flag('fixedHorizon', base.fixedHorizon),
    prompt: flag('prompt', base.prompt),
    groundDisplay: flag('groundDisplay', base.groundDisplay),
    gpuGround: flag('gpuGround', base.gpuGround),
    hintsSeen,
    difficulty,
  };
}

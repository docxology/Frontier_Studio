// Which language the exported player starts in. Pure: the page hands it what it found (the
// address, the stored choice, the browser's preferred languages) and the project, and gets a
// language the project has. Order: `?lang=` wins, then a stored choice, then the browser's
// preferred languages in its order (`es-MX` matches a project's `es`), then the project's default.

import { allLanguages, type Languages } from '../content/strings.ts';
import { viewNamed, type ViewMode } from '../sim/state.ts';

/** What the page found. Each is null or empty when it found nothing. */
export interface LanguageSources {
  /** The `lang` value of the page address. */
  readonly query: string | null;
  /** The choice stored from an earlier visit. */
  readonly stored: string | null;
  /** `navigator.languages`, most preferred first. */
  readonly preferred: readonly string[];
}

/** Where the player remembers a language chosen with `?lang=`. */
export const PLAYER_LANGUAGE_KEY = 'frontier-player.language';
/** The studio's settings, whose `language` field is honoured too when the player shares its origin (the same key as the app layer's settings store, which the player may not import). */
export const SETTINGS_KEY = 'frontier-studio.settings.v1';

/** The project's language that `code` names exactly (ignoring case) or by its base (`es-MX` names `es`); null when it has none. */
function match(code: string, offered: readonly string[]): string | null {
  const wanted = code.trim().toLowerCase();
  if (wanted === '') return null;
  const exact = offered.find(o => o.toLowerCase() === wanted);
  if (exact !== undefined) return exact;
  const base = wanted.split('-')[0]!;
  return offered.find(o => o.toLowerCase() === base) ?? null;
}

/** The language to start in; always one of `allLanguages(project)`. */
export function chooseLanguage(sources: LanguageSources, project: { readonly languages?: Languages }): string {
  const offered = allLanguages(project);
  const exact = (code: string | null): string | null => (code === null ? null : (offered.find(o => o.toLowerCase() === code.trim().toLowerCase()) ?? null));
  const asked = exact(sources.query) ?? exact(sources.stored);
  if (asked !== null) return asked;
  for (const code of sources.preferred) {
    const found = match(code, offered);
    if (found !== null) return found;
  }
  return offered[0]!;
}

/** The `language` of a saved settings text, or null when the text is missing, not JSON or holds no language. */
export function languageFromSettings(text: string | null): string | null {
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  const language = typeof parsed === 'object' && parsed !== null ? (parsed as { language?: unknown }).language : undefined;
  return typeof language === 'string' ? language : null;
}

/** Where the exported player reads the view to start in, besides `?view=`: the studio's settings text (`defaultView`). */
export function viewFromSettings(text: string | null): ViewMode | null {
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  return typeof parsed === 'object' && parsed !== null ? viewNamed((parsed as { defaultView?: unknown }).defaultView) : null;
}

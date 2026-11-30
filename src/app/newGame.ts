// The new-game wizard's logic, pure so Node tests drive it: the form, what is wrong with it, the request it makes and the
// calls to the studio's local server (tools/studio-api.mjs, which uses tools/new-game.mjs, so a game made here is the one
// `node tools/frontier.mjs new` makes). The page that shows it is newGamePanel.ts.

import { LANGUAGE_CODE } from '../content/strings.ts';
import { type Fetch, callStudio } from '../studio/local.ts';

/** What the form holds. `start` is `template:<name>` for a skeleton or `game:<id>` for a fork. `hue` is null to keep what the skeleton or game has. */
export interface WizardForm {
  readonly name: string;
  /** Empty means "from the name". */
  readonly id: string;
  readonly start: string;
  /** The other languages, as typed: codes separated by commas or spaces. Blank leaves the skeleton's or the game's own. */
  readonly languages: string;
  readonly hue: number | null;
}

/** What the server offers to start from. */
export interface StartOptions {
  readonly templates: readonly string[];
  readonly games: readonly { readonly id: string; readonly name: string }[];
}

/** The most an id may be, so a long name still makes a folder name that fits. */
export const MAX_ID = 40;
export const ID_PATTERN = /^[a-z0-9-]+$/;
export const MAX_LANGUAGES = 8;

/** A folder name from a name: lowercase letters and digits, runs of anything else become one hyphen, none at the ends. */
export function idFromName(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_ID).replace(/-+$/, '');
}

/** The id the form will use: the one typed, else the one the name gives. */
export const idOf = (form: WizardForm): string => (form.id.trim() !== '' ? form.id.trim() : idFromName(form.name));

/** The language codes typed, in order, lowercase. Blank text is no list (null: leave the languages as they are). */
export function parseLanguages(text: string): string[] | null {
  const codes = text.split(/[\s,;]+/).map(c => c.trim().toLowerCase()).filter(c => c !== '');
  return codes.length === 0 ? null : codes;
}

/** Skeletons first, then games to fork, each as a value for `WizardForm.start` and the words to show for it. */
export function startChoices(options: StartOptions): { value: string; label: string }[] {
  return [
    ...options.templates.map(t => ({ value: `template:${t}`, label: `A new game from the ${t} skeleton` })),
    ...options.games.map(g => ({ value: `game:${g.id}`, label: `A fork of ${g.name === g.id ? g.id : `${g.name} (${g.id})`}` })),
  ];
}

/** What is wrong with the form, as sentences; none when it can be sent. `taken` are the ids of the games there already are. */
export function formProblems(form: WizardForm, options: StartOptions): string[] {
  const problems: string[] = [];
  const id = idOf(form);
  if (form.name.trim() === '') problems.push('The game needs a name.');
  else if (form.name.trim().length > 80) problems.push('A name is at most 80 characters.');
  if (id === '') problems.push('The name has no letters or digits to make a folder name from; type an id.');
  else if (!ID_PATTERN.test(id)) problems.push(`'${id}' is not a valid id: use lowercase letters, digits and hyphens.`);
  else if (options.games.some(g => g.id === id)) problems.push(`There is already a game '${id}'; choose another id.`);
  const valid = startChoices(options).some(c => c.value === form.start);
  if (!valid) problems.push('Choose a skeleton or a game to start from.');
  const languages = parseLanguages(form.languages);
  if (languages !== null) {
    const bad = languages.filter(c => !LANGUAGE_CODE.test(c));
    if (bad.length > 0) problems.push(`${bad.map(c => `'${c}'`).join(', ')} ${bad.length === 1 ? 'is not a language code' : 'are not language codes'}: use two or three letters, with a region if you like, such as es or pt-br.`);
    if (languages.length > MAX_LANGUAGES) problems.push(`A game offers at most ${MAX_LANGUAGES} other languages.`);
    if (new Set(languages).size !== languages.length) problems.push('A language is listed twice.');
    if (languages.includes('en')) problems.push('English is the default language, whose text is written in the game itself; list the others.');
  }
  if (form.hue !== null && (!Number.isFinite(form.hue) || form.hue < 0 || form.hue >= 360)) problems.push('The hue is a number of degrees from 0 up to, not including, 360.');
  return problems;
}

/** The request body for a form that has no problems. */
export function requestOf(form: WizardForm): Record<string, unknown> {
  const [kind, which] = [form.start.slice(0, form.start.indexOf(':')), form.start.slice(form.start.indexOf(':') + 1)];
  const languages = parseLanguages(form.languages);
  return {
    id: idOf(form),
    name: form.name.trim(),
    ...(kind === 'template' ? { template: which } : { from: which }),
    ...(languages === null ? {} : { languages }),
    ...(form.hue === null ? {} : { hue: form.hue }),
  };
}

export interface NewGameClient {
  options(): Promise<StartOptions>;
  /** Make the game; resolves with its id. Throws the server's sentences (a name that is taken, a game that would not validate). */
  create(request: Record<string, unknown>): Promise<{ readonly id: string; readonly relative: string }>;
}

/** Read the answer of the options route, refusing one that is not shaped as agreed. */
export function parseOptions(answer: Record<string, unknown>): StartOptions {
  const { templates, games } = answer;
  if (!Array.isArray(templates) || !templates.every(t => typeof t === 'string') || !Array.isArray(games) || !games.every(g => typeof g === 'object' && g !== null && typeof (g as { id?: unknown }).id === 'string' && typeof (g as { name?: unknown }).name === 'string')) {
    throw new Error("The studio's local server sent a list of skeletons and games the wizard does not understand.");
  }
  return { templates: templates as string[], games: games as { id: string; name: string }[] };
}

export function createNewGameClient(fetchFn: Fetch): NewGameClient {
  return {
    async options() {
      return parseOptions(await callStudio(fetchFn, '/_studio/new-game/options'));
    },
    async create(request) {
      const a = await callStudio(fetchFn, '/_studio/new-game', request);
      if (typeof a.id !== 'string' || typeof a.relative !== 'string') throw new Error("The studio's local server did not say which game it made.");
      return { id: a.id, relative: a.relative };
    },
  };
}

/** The value of the picker's last entry, which opens the wizard instead of a game. */
export const NEW_GAME_VALUE = '__new-game__';

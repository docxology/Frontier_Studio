// Text in more than one language. Pure and headless: it lists every piece of player-visible
// text a project holds with the key that names its place, checks the string tables a caller
// supplies, and translates by key. Nothing here changes the project or the simulation; the
// presentation translates when text is about to be shown (src/ui/strings.ts), so recordings
// and digests do not depend on the language.
//
// The text written in the project IS the default language. A table for another language
// maps keys to text and overrides by key; a key it lacks falls back to the default text.
// Which keys exist is derived from where the text lives (src/core/textkeys.ts), so authors
// invent no ids. Missing keys are information (`missingStrings`); keys that match nothing
// are problems (`checkStrings`), because they are translations of text that is gone.

import { challengerLineKey, difficultyNameKey, entityTextKey, isInterfaceKey, itemDescriptionKey, itemNameKey, lookup, moveNameKey, regionKey, speciesNameKey,                   taskHintKey, taskNameKey } from '../core/textkeys.js';
                                                     

                                                       

/** One piece of player-visible text: its key and the default-language text written in the project. */
                              
                       
                        
 

/** The string tables of a game by language code. */
                                                                 

/** The languages a project declares. `default` is the language its own text is written in. */
                            
                           
                                     
 

/** The shape of a language code: two or three lowercase letters, optionally a region (`es`, `pt-br`). */
export const LANGUAGE_CODE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/;

/** The default language of a project with no `languages` field. */
export const DEFAULT_LANGUAGE = 'en';

/** What a project says about its languages; a project with no `languages` field has only English. */
export function languagesOf(project                                    )            {
  return project.languages ?? { default: DEFAULT_LANGUAGE, others: [] };
}

/** Every language the game can be played in, the default first. */
export const allLanguages = (project                                    )                    => {
  const l = languagesOf(project);
  return [l.default, ...l.others];
};

/**
 * The language to show: the player's choice when the project offers it, else the project's default.
 * `choice` is null when the player has not chosen.
 */
export function resolveLanguage(choice               , project                                    )         {
  return choice !== null && allLanguages(project).includes(choice) ? choice : languagesOf(project).default;
}

/** The names of the string files a stored project asks for (`strings/<language>.json`), without reading anything; empty for anything unreadable. */
export function languageNames(stored         )           {
  const languages = typeof stored === 'object' && stored !== null ? (stored                           ).languages : undefined;
  const others = typeof languages === 'object' && languages !== null ? (languages                        ).others : undefined;
  return Array.isArray(others) ? others.filter((l)              => typeof l === 'string') : [];
}

// ---- Which text there is -------------------------------------------------------------

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The `say` steps of a list of steps: their pages and speaker under `base[n]`. */
function sayEntries(steps         , base        , out               )       {
  if (!Array.isArray(steps)) return;
  steps.forEach((step, n) => {
    if (!isObject(step) || step.do !== 'say') return;
    if (typeof step.speaker === 'string') out.push({ key: `${base}[${n}].speaker`, text: step.speaker });
    if (Array.isArray(step.pages)) step.pages.forEach((page, m) => typeof page === 'string' && out.push({ key: `${base}[${n}].pages[${m}]`, text: page }));
  });
}

/**
 * Every piece of player-visible text in a project and its map files, with its key, in a fixed order:
 * species and move names, task names and what a finished task says, spoken lines of events, the
 * names of regions, and for each map entity the text of a sign and what its script says. `maps` are
 * the parsed map files by name; a map not supplied contributes nothing. Item names and descriptions come
 * from the project's item list, and a challenger's `before` and `after` lines from its map entity.
 */
export function stringKeys(project         , maps                                    = {})                {
  const out                = [];
  for (const s of project.species) out.push({ key: speciesNameKey(s.id), text: s.name });
  for (const m of project.moves) out.push({ key: moveNameKey(m.id), text: m.name });
  for (const i of project.items ?? []) {
    out.push({ key: itemNameKey(i.id), text: i.name });
    if (typeof i.description === 'string' && i.description !== '') out.push({ key: itemDescriptionKey(i.id), text: i.description });
  }
  for (const d of project.difficulties ?? []) out.push({ key: difficultyNameKey(d.id), text: d.name });
  for (const t of project.tasks ?? []) {
    out.push({ key: taskNameKey(t.id), text: t.name });
    if (typeof t.hint === 'string' && t.hint !== '') out.push({ key: taskHintKey(t.id), text: t.hint });
    sayEntries(t.done, `tasks.${t.id}.done`, out);
  }
  for (const e of project.events ?? []) sayEntries(e.steps, `events.${e.id}.steps`, out);
  if ('generator' in project.world) project.world.regions.forEach((r, i) => out.push({ key: regionKey(null, i), text: r.name }));
  else {
    for (const name of project.world.maps) {
      const map = maps[name];
      if (!isObject(map)) continue;
      if (Array.isArray(map.regions)) map.regions.forEach((r, i) => isObject(r) && typeof r.name === 'string' && out.push({ key: regionKey(name, i), text: r.name }));
      if (!Array.isArray(map.entities)) continue;
      for (const entity of map.entities) {
        if (!isObject(entity) || typeof entity.id !== 'string') continue;
        if (isObject(entity.interact) && typeof entity.interact.text === 'string') out.push({ key: entityTextKey(name, entity.id), text: entity.interact.text });
        if (isObject(entity.challenger)) {
          for (const which of ['before', 'after']         ) {
            const line = entity.challenger[which];
            if (typeof line === 'string') out.push({ key: challengerLineKey(name, entity.id, which), text: line });
          }
        }
        if (Array.isArray(entity.script)) {
          entity.script.forEach((c, i) => isObject(c) && sayEntries(c.steps, `maps.${name}.entities.${entity.id}.script[${i}].steps`, out));
        }
      }
    }
  }
  return out;
}

/** The text for `key` in a language's table, else `fallback`, the default text written in the project. */
export const translate = (key        , fallback        , table              )         => lookup(table, key, fallback);

// ---- Checking tables -----------------------------------------------------------------

/** The keys a language's table lacks, with the default text each would replace. */
                                 
                            
                                           
 

/**
 * For each other language the project lists, the keys its table does not translate (a table that is
 * absent lacks every key). This is information, not a validation problem: the project stays valid
 * and the default text is shown for each such key. An empty string counts as not translated.
 */
export function missingStrings(project         , maps                                   , tables              )                   {
  const entries = stringKeys(project, maps);
  return languagesOf(project).others.map(language => {
    const table = tables[language];
    return { language, missing: entries.filter(e => lookup(table, e.key, '') === '') };
  });
}

/**
 * The keys in each supplied table that match no text in the project and are not words of the engine's
 * interface: stale translations. A table may hold interface keys (Q-08); with `interfaceKeys` (the exact
 * list, `interfaceKeys()` of src/ui/strings.ts) a misspelt one is stale, and without it any key in an
 * interface namespace (`isInterfaceKey`) is let through.
 */
export function staleStrings(project         , maps                                   , tables              , interfaceKeys                      )                                                        {
  const known = new Set(stringKeys(project, maps).map(e => e.key));
  const out                                      = [];
  for (const [language, table] of Object.entries(tables)) for (const key of Object.keys(table)) if (!known.has(key) && !isInterface(key, interfaceKeys)) out.push({ language, key });
  return out;
}

const isInterface = (key        , exact                                 )          => (exact === undefined ? isInterfaceKey(key) : exact.has(key));

/** Problems with the `languages` field that the schema's shape check cannot see. */
export function languageProblems(project                                    )            {
  const l = project.languages;
  if (!l) return [];
  const problems            = [];
  l.others.forEach((code, i) => {
    if (code === l.default) problems.push({ path: `languages.others[${i}]`, message: `'${code}' is the default language, whose text is written in the project itself` });
  });
  return problems;
}

/**
 * Problems with the string tables a caller supplies, each with a path such as `strings/es.json#species.x.name`:
 * a listed language with no table, a table for a language the project does not list (or for its default),
 * a value that is not text, and every key that matches nothing (a stale translation). A table may also hold
 * words of the engine's interface (`pause.title`; see `interfaceKeys`). Missing keys are not problems; see
 * `missingStrings` and `missingInterfaceStrings` (src/ui/strings.ts).
 */
export function checkStrings(project         , maps                                   , tables                                   , interfaceKeys                      )            {
  const problems            = [...languageProblems(project)];
  const { default: main, others } = languagesOf(project);
  for (const language of others) if (!isObject(tables[language])) problems.push({ path: `strings/${language}.json`, message: `the project lists the language '${language}' but supplies no table for it` });
  const known = new Set(stringKeys(project, maps).map(e => e.key));
  for (const [language, table] of Object.entries(tables)) {
    const file = `strings/${language}.json`;
    if (language === main) problems.push({ path: file, message: `'${language}' is the default language; its text is written in the project, so it takes no table` });
    else if (!others.includes(language)) problems.push({ path: file, message: `'${language}' is not a language the project lists in languages.others` });
    if (!isObject(table)) {
      if (others.includes(language) || language === main) continue;
      problems.push({ path: file, message: 'a table is an object of keys to text' });
      continue;
    }
    for (const [key, value] of Object.entries(table)) {
      if (typeof value !== 'string') problems.push({ path: `${file}#${key}`, message: 'a translation is text' });
      if (!known.has(key) && !isInterface(key, interfaceKeys)) problems.push({ path: `${file}#${key}`, message: 'stale translation: no text in the project, and no word of the interface, has this key' });
    }
  }
  return problems;
}

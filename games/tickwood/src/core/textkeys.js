// The grammar of text keys. A key says where a piece of player-visible text lives in a
// project, so an author never invents ids: `species.<id>.name`, `events.<id>.steps[0].pages[1]`.
// The text written in the project itself is the default language; a string table for another
// language overrides it by key (docs/PROJECT_FORMAT.md, "Text in more than one language").
// These helpers are shared by the content layer (which lists and checks keys), the simulation
// (which says which key a spoken line came from) and the interface (which translates at the
// moment text is shown), so they live in core.

/** A language's strings: keys to text. */
                                                           

/** The text for a key in a table, or `fallback` (the default language's text) when the table has no usable entry. */
export function lookup(table                         , key        , fallback        )         {
  const found = table !== undefined && Object.hasOwn(table, key) ? table[key] : undefined;
  return typeof found === 'string' && found !== '' ? found : fallback;
}

export const speciesNameKey = (id        )         => `species.${id}.name`;
export const moveNameKey = (id        )         => `moves.${id}.name`;
export const taskNameKey = (id        )         => `tasks.${id}.name`;
export const taskHintKey = (id        )         => `tasks.${id}.hint`;
export const difficultyNameKey = (id        )         => `difficulties.${id}.name`;
export const itemNameKey = (id        )         => `items.${id}.name`;
export const itemDescriptionKey = (id        )         => `items.${id}.description`;

/** What a challenger says before its battle (`which` 'before') or after the player wins (`which` 'after'): one string, like a sign's text. */
export const challengerLineKey = (map        , entity        , which                    )         => `maps.${map}.entities.${entity}.challenger.${which}`;

/** A region's name: in a map file for an authored world (`map` is its name), in the project for a generated one (`map` null). */
export const regionKey = (map               , index        )         => (map === null ? `world.regions[${index}].name` : `maps.${map}.regions[${index}].name`);

/** The text an entity says when interacted with and has no script of its own. */
export const entityTextKey = (map        , entity        )         => `maps.${map}.entities.${entity}.text`;

/**
 * The key of the step a running script is on, from the script's id (as `compileStory` names it:
 * `<entity>#<case>`, `<entity>#text`, `event:<id>`, `task:<id>`) and the step's position. Null when
 * the script has no place in the project to point at (an entity script of a generated world).
 */
export function stepKey(scriptId        , step        , map               )                {
  if (scriptId.startsWith('event:')) return `events.${scriptId.slice(6)}.steps[${step}]`;
  if (scriptId.startsWith('task:')) return `tasks.${scriptId.slice(5)}.done[${step}]`;
  if (map !== null && (scriptId.startsWith('challenge:') || scriptId.startsWith('after:'))) {
    const before = scriptId.startsWith('challenge:');
    return challengerLineKey(map, scriptId.slice(before ? 10 : 6), before ? 'before' : 'after');
  }
  const hash = scriptId.indexOf('#');
  if (hash < 0 || map === null) return null;
  const entity = scriptId.slice(0, hash);
  const part = scriptId.slice(hash + 1);
  return part === 'text' ? entityTextKey(map, entity) : `maps.${map}.entities.${entity}.script[${part}].steps[${step}]`;
}

/** A sign's text and a challenger's line are each one string under their own key; every other `say` step keeps its pages and speaker under the step's key. */
const isText = (key        )          => key.endsWith('.text') || key.endsWith('.challenger.before') || key.endsWith('.challenger.after');

/** The key of page `index` of the line a `dialogue-requested` event came from. */
export const pageKey = (key        , index        )         => (isText(key) ? key : `${key}.pages[${index}]`);

/** The key of the speaker's name, or null when that line has none (a sign). */
export const speakerKey = (key        )                => (isText(key) ? null : `${key}.speaker`);

/**
 * The first word of every key of the engine's own interface text (`pause.title`, `settings.volume`; the
 * built-in tables are in src/ui/strings.ts). A project's own text starts with `species`, `moves`, `items`,
 * `tasks`, `difficulties`, `events`, `maps` or `world`, so the two never meet. A project's string table may hold keys of
 * both kinds: the interface ones override the built-in words of that language, key by key.
 */
export const INTERFACE_NAMESPACES                    = ['common', 'view', 'pause', 'party', 'storage', 'learn', 'journal', 'stat', 'index', 'level', 'verb', 'battle', 'playtest', 'rest', 'settings', 'growth', 'player', 'keys', 'action', 'save', 'hint', 'touch', 'live'];

/** True when `key` is in a namespace of the engine's interface text (whether or not the interface has that exact key). */
export function isInterfaceKey(key        )          {
  const dot = key.indexOf('.');
  return dot > 0 && INTERFACE_NAMESPACES.includes(key.slice(0, dot));
}

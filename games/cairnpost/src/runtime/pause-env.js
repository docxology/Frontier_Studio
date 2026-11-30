// Connects the pause menu's party, bag and index screens to the rules and the open project.
// The ui layer may not import rules or content, so the page hands it these, built here for the studio's Playtest and the
// exported player alike. This layer may not import ui either, so the project's own words come in as `tr`
// (src/ui/strings.ts) and the shapes handed back are the ones the screens ask for by structure (`PauseEnv`,
// `BagEntry`, `CreatureCard` in src/ui/screens/), checked where a page passes them on.

                                                     
import { difficultyNameKey, taskHintKey, taskNameKey, itemDescriptionKey, itemNameKey, moveNameKey, speciesNameKey } from '../core/textkeys.js';
import { moveDetails, statsOf,               } from '../rules/creature.js';
import { usableInField,               } from '../rules/items.js';
import { applyMenuAction, difficultyPosition,                                } from '../sim/menu-actions.js';
import { STORAGE_SIZE } from '../rules/party.js';
                                                 

/** The project's own text for a key in the language in use, else the fallback (`tr` of src/ui/strings.ts). */
                                                                  

/**
 * The party and index screens for a game. `state` is read on every use, because loading a save replaces it. Every change the
 * screens make is a `MenuAction` (src/sim/menu-actions.ts) handed to `act`, which by default does it to the state; a page that
 * is recording hands in one that also puts it into the recording, so a replay reproduces it.
 */
export function pauseEnv(project         , state                 , tr           , act                                   = action => applyMenuAction(state(), action)) {
  const moves                           = Object.fromEntries(project.moves.map(m => [m.id, m]));
  const speciesOf = (id        ) => {
    const found = project.species.find(s => s.id === id);
    if (!found) throw new Error(`the party holds a creature of '${id}', which this project does not have`);
    return found;
  };
  const moveName = (id        )         => {
    const found = project.moves.find(m => m.id === id);
    return found ? tr(moveNameKey(id), found.name) : id;
  };
  const card = (c                            ) => {
    const species = speciesOf(c.species);
    const stats = statsOf(c, species);
    return {
      name: tr(speciesNameKey(species.id), species.name),
      hue: species.hue,
      level: c.level,
      vigor: c.vigor,
      maxVigor: stats.vigor,
      stats,
      moves: c.moves.map(m => ({ name: moveName(m.id), uses: m.uses, maxUses: moveDetails(moves[m.id] ?? { id: m.id, hue: null, power: 0 }).uses })),
      ...(c.pending === undefined ? {} : { pending: c.pending.map(moveName) }),
    };
  };
  /** A change to the party: null when done, or the reason it was refused. */
  const change = (action            )                => {
    const result = act(action);
    return result.ok ? null : result.message;
  };
  return {
    party: {
      state,
      card,
      ops: {
        moveUp: (at        ) => change({ kind: 'up', at }),
        moveDown: (at        ) => change({ kind: 'down', at }),
        toStorage: (at        ) => change({ kind: 'store', at }),
        release: (at        ) => change({ kind: 'release', at }),
        learn: (at        , replace               ) => change({ kind: 'learn', at, replace }),
      },
    },
    journal: {
      state,
      entries: () => (project.tasks ?? []).map(t => ({ id: t.id, name: tr(taskNameKey(t.id), t.name), hint: t.hint === undefined ? null : tr(taskHintKey(t.id), t.hint), done: state().progress.done.includes(t.id) })),
    },
    storage: {
      state,
      card,
      capacity: STORAGE_SIZE,
      ops: {
        withdraw: (at        ) => change({ kind: 'withdraw', at }),
        deposit: (at        ) => change({ kind: 'store', at }),
      },
    },
    bag: {
      state,
      card,
      entries: () => bagEntries((project.items ?? []).map(i => ({ ...i, name: tr(itemNameKey(i.id), i.name), ...(i.description === undefined ? {} : { description: tr(itemDescriptionKey(i.id), i.description) }) })), state().progress.inventory),
      use: (id        , at        ) => {
        const item = (project.items ?? []).findIndex(i => i.id === id);
        if (item < 0) return { ok: false, message: 'There is nothing to use.' };
        const result = act({ kind: 'use', item, at });
        return { ok: result.ok, message: result.message };
      },
    },
    index: {
      state,
      species: project.species.map(s => ({
        id: s.id,
        name: tr(speciesNameKey(s.id), s.name),
        hue: s.hue,
        stats: s.stats,
        moves: s.moves.map(moveName),
      })),
    },
  };
}

/** What the bag lists: the declared items held, in the project's order, then any held item the project does not declare, by id. */
export function bagEntries(declared                     , inventory                                  ) {
  const held = (id        )         => inventory[id] ?? 0;
  const known = declared.filter(i => held(i.id) > 0).map(i => ({ id: i.id, name: i.name, description: i.description ?? '', count: held(i.id), usable: usableInField(i) }));
  const rest = Object.keys(inventory).filter(id => held(id) > 0 && !declared.some(i => i.id === id)).sort().map(id => ({ id, name: id, description: '', count: held(id), usable: false }));
  return [...known, ...rest];
}

/**
 * What the Settings screen's Difficulty row reads and does (src/ui/screens/settings.ts), or null when the project lists no presets.
 * The labels are the standard's (`standard`, the interface's word) and then each preset's name in the language in use; the position
 * in force is the state's own, so a loaded game shows the difficulty it was saved on. A choice is a `difficulty` menu action handed to
 * `act` (a recording carries it) and, once made, handed to `remember` as the preset's id (or null for the standard) so the next new game starts on it.
 */
export function difficultyChoices(project                               , state                 , tr           , standard              , act                                  , remember                             ) {
  const presets = project.difficulties ?? [];
  if (presets.length === 0) return null;
  return {
    difficulties: ()           => [standard(), ...presets.map(d => tr(difficultyNameKey(d.id), d.name))],
    difficulty: ()         => difficultyPosition(state(), state().difficulty),
    chooseDifficulty: (position        )       => {
      if (act({ kind: 'difficulty', at: position }).ok) remember(position === 0 ? null : presets[position - 1] .id);
    },
  };
}

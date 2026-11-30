// Connects the pause menu's party, bag and index screens to the rules and the open project.
// The ui layer may not import rules or content, so the page hands it these, built here for the studio's Playtest and the
// exported player alike. This layer may not import ui either, so the project's own words come in as `tr`
// (src/ui/strings.ts) and the shapes handed back are the ones the screens ask for by structure (`PauseEnv`,
// `BagEntry`, `CreatureCard` in src/ui/screens/), checked where a page passes them on.

import type { Project } from '../content/project.ts';
import { itemDescriptionKey, itemNameKey, moveNameKey, speciesNameKey } from '../core/textkeys.ts';
import { moveDetails, statsOf, type MoveData } from '../rules/creature.ts';
import { useItem, usableInField, type ItemData } from '../rules/items.ts';
import { changeItem } from '../sim/flags.ts';
import { noteFlag } from '../sim/script.ts';
import { type Change, moveToStorage, release, reorder, type Roster } from '../rules/party.ts';
import type { GameState } from '../sim/state.ts';

/** The project's own text for a key in the language in use, else the fallback (`tr` of src/ui/strings.ts). */
export type Translate = (key: string, fallback: string) => string;

/** The party and index screens for a game. `state` is read on every use, because loading a save replaces it. */
export function pauseEnv(project: Project, state: () => GameState, tr: Translate) {
  const moves: Record<string, MoveData> = Object.fromEntries(project.moves.map(m => [m.id, m]));
  const speciesOf = (id: string) => {
    const found = project.species.find(s => s.id === id);
    if (!found) throw new Error(`the party holds a creature of '${id}', which this project does not have`);
    return found;
  };
  const moveName = (id: string): string => {
    const found = project.moves.find(m => m.id === id);
    return found ? tr(moveNameKey(id), found.name) : id;
  };
  const card = (c: GameState['party'][number]) => {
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
    };
  };
  const apply = (change: (r: Roster) => Change): string | null => {
    const s = state();
    const result = change({ party: s.party, storage: s.storage });
    if (!result.ok) return result.reason;
    s.party = result.roster.party;
    s.storage = result.roster.storage;
    return null;
  };
  return {
    party: {
      state,
      card,
      ops: {
        moveUp: (at: number) => apply(r => reorder(r, at, at - 1)),
        moveDown: (at: number) => apply(r => reorder(r, at, at + 1)),
        toStorage: (at: number) => apply(r => moveToStorage(r, at)),
        release: (at: number) => apply(r => release(r, 'party', at)),
      },
    },
    bag: {
      state,
      card,
      entries: () => bagEntries((project.items ?? []).map(i => ({ ...i, name: tr(itemNameKey(i.id), i.name), ...(i.description === undefined ? {} : { description: tr(itemDescriptionKey(i.id), i.description) }) })), state().progress.inventory),
      use: (id: string, at: number) => {
        const s = state();
        const item = project.items?.find(i => i.id === id);
        const target = s.party[at];
        if (!item || !target || (s.progress.inventory[id] ?? 0) < 1) return { ok: false, message: 'There is nothing to use.' };
        const result = useItem(item, target, { where: 'field', species: speciesOf(target.species), name: speciesOf(target.species).name });
        if (!result.ok) return { ok: false, message: result.reason + '.' };
        s.party = s.party.map((c, i) => (i === at ? result.creature : c));
        if (changeItem(s, id, -1)) noteFlag(s, `item:${id}`);
        return { ok: true, message: result.message };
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
export function bagEntries(declared: readonly ItemData[], inventory: Readonly<Record<string, number>>) {
  const held = (id: string): number => inventory[id] ?? 0;
  const known = declared.filter(i => held(i.id) > 0).map(i => ({ id: i.id, name: i.name, description: i.description ?? '', count: held(i.id), usable: usableInField(i) }));
  const rest = Object.keys(inventory).filter(id => held(id) > 0 && !declared.some(i => i.id === id)).sort().map(id => ({ id, name: id, description: '', count: held(id), usable: false }));
  return [...known, ...rest];
}

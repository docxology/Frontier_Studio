// Connects the pause menu's party and index screens to the rules and the open project.
// The ui layer may not import rules or content, so the studio hands it these.

import type { Project } from '../../content/project.ts';
import { moveDetails, statsOf, type MoveData } from '../../rules/creature.ts';
import { type Change, moveToStorage, release, reorder, type Roster } from '../../rules/party.ts';
import type { GameState } from '../../sim/state.ts';
import type { PauseEnv } from '../../ui/screens/pause.ts';
import type { CreatureCard } from '../../ui/screens/party.ts';

/** The party and index screens for a game. `state` is read on every use, because loading a save replaces it. */
export function pauseEnv(project: Project, state: () => GameState): PauseEnv {
  const moves: Record<string, MoveData> = Object.fromEntries(project.moves.map(m => [m.id, m]));
  const speciesOf = (id: string) => {
    const found = project.species.find(s => s.id === id);
    if (!found) throw new Error(`the party holds a creature of '${id}', which this project does not have`);
    return found;
  };
  const card = (c: GameState['party'][number]): CreatureCard => {
    const species = speciesOf(c.species);
    const stats = statsOf(c, species);
    return {
      name: species.name,
      hue: species.hue,
      level: c.level,
      vigor: c.vigor,
      maxVigor: stats.vigor,
      stats,
      moves: c.moves.map(m => ({ name: project.moves.find(d => d.id === m.id)?.name ?? m.id, uses: m.uses, maxUses: moveDetails(moves[m.id] ?? { id: m.id, hue: null, power: 0 }).uses })),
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
        moveUp: at => apply(r => reorder(r, at, at - 1)),
        moveDown: at => apply(r => reorder(r, at, at + 1)),
        toStorage: at => apply(r => moveToStorage(r, at)),
        release: at => apply(r => release(r, 'party', at)),
      },
    },
    index: {
      state,
      species: project.species.map(s => ({
        id: s.id,
        name: s.name,
        hue: s.hue,
        stats: s.stats,
        moves: s.moves.map(id => project.moves.find(m => m.id === id)?.name ?? id),
      })),
    },
  };
}

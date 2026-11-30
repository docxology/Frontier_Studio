// What a project gives the player at the start: its starting party, and the knowledge that
// holding those creatures brings. It lives with the simulation so a boot, a restart and an
// old save all begin the same way.

import type { Project } from '../content/project.ts';
import { createCreature, type MoveData, type SpeciesData } from '../rules/creature.ts';
import { addCreature, EMPTY_ROSTER, noteHeld } from '../rules/party.ts';
import { battleKitOf } from './battles.ts';
import type { GameState } from './state.ts';
import { viewNamed } from './view.ts';

/** Seed for a starting creature's variation: its place in the list, so the same project always starts the same. */
export const startSeed = (index: number): number => 0x5747 + index;

/** Puts the project's `start.party` into the state, and marks those species captured. A project without one leaves the state as it is. */
export function applyStart(state: GameState, project: Project): GameState {
  // What a battle needs comes from the project, whether or not it starts with creatures.
  state.battleData = battleKitOf(project, state.rules);
  if (project.presentation?.startView !== undefined && viewNamed(project.presentation.startView) !== null) state.view = project.presentation.startView; // X-10; the boot refuses a name that is no view
  const wanted = project.start?.party ?? [];
  if (wanted.length === 0) return state;
  const moves: Record<string, MoveData> = Object.fromEntries(project.moves.map(m => [m.id, m]));
  let roster = EMPTY_ROSTER;
  wanted.forEach((entry, i) => {
    const species: SpeciesData | undefined = project.species.find(s => s.id === entry.species);
    if (!species) throw new Error(`start.party[${i}] names '${entry.species}', which the project does not have`);
    const placed = addCreature(roster, createCreature(species, entry.level, startSeed(i), moves, state.rules.experience), state.rules.partySize);
    if (!placed.ok) throw new Error(`start.party[${i}]: ${placed.reason}`);
    roster = placed.roster;
  });
  state.party = roster.party;
  state.storage = roster.storage;
  state.knowledge = noteHeld(state.knowledge, [...roster.party, ...roster.storage]);
  return state;
}

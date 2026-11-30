// What the pause menu can do to the game, as data. Opening a screen and moving a cursor are presentation and
// are not here; using an item on a creature and rearranging the party change the state, so they are named
// actions that the menus call and a recording carries (`Intent.menu`, src/sim/state.ts). The menu and the
// replay go through the same function, `planMenuAction`, so a replay that opened a menu reproduces it.

import { useItem } from '../rules/items.ts';
import { moveToStorage, PARTY_SIZE, release, reorder, type Change, type Roster } from '../rules/party.ts';
import { changeItem } from './flags.ts';
import { noteFlag } from './script.ts';
import type { GameState } from './state.ts';

/** A change the menus make to the state. `at` is a position in the party; `item` is a position in the project's items. */
export type MenuAction =
  | { readonly kind: 'use'; readonly item: number; readonly at: number }
  | { readonly kind: 'up' | 'down' | 'store' | 'release'; readonly at: number };

/** The kinds in the order their code uses. */
const KINDS = ['use', 'up', 'down', 'store', 'release'] as const;

/** The action as one whole number, for the recording format: the kind in the lowest 3 bits (1 to 5), the party position above it, and for `use` the item's position above that. 0 is no action. */
export function encodeMenuAction(a: MenuAction): number {
  const kind = KINDS.indexOf(a.kind) + 1;
  if (!Number.isInteger(a.at) || a.at < 0 || a.at >= PARTY_SIZE) throw new RangeError(`a menu action names a party position from 0 to ${PARTY_SIZE - 1}, not ${String(a.at)}`);
  if (a.kind === 'use' && (!Number.isInteger(a.item) || a.item < 0)) throw new RangeError(`a menu action names an item position of 0 or more, not ${String(a.item)}`);
  return kind + 8 * (a.at + PARTY_SIZE * (a.kind === 'use' ? a.item : 0));
}

/** Whether `code` is one `encodeMenuAction` can make (or 0, none). */
export function isMenuCode(code: number): boolean {
  if (code === 0) return true;
  if (!Number.isInteger(code) || code < 0) return false;
  const kind = code % 8;
  if (kind < 1 || kind > KINDS.length) return false;
  const rest = Math.floor(code / 8);
  return KINDS[kind - 1] === 'use' || rest < PARTY_SIZE;
}

/** The action a code stands for; undefined for 0 and for anything else. */
export function decodeMenuAction(code: number): MenuAction | undefined {
  if (code === 0 || !isMenuCode(code)) return undefined;
  const kind = KINDS[(code % 8) - 1]!;
  const rest = Math.floor(code / 8);
  return kind === 'use' ? { kind, item: Math.floor(rest / PARTY_SIZE), at: rest % PARTY_SIZE } : { kind, at: rest };
}

/** What an action would do: refused with a sentence, or allowed with the sentence to show (empty for a party change) and the commit that does it. */
export type MenuPlan = { readonly ok: false; readonly message: string } | { readonly ok: true; readonly message: string; readonly commit: () => void };

const refused = (message: string): MenuPlan => ({ ok: false, message });

/** Plans a change to the party with `change`, which is applied to the roster the state holds. */
function party(state: GameState, change: (r: Roster) => Change): MenuPlan {
  const result = change({ party: state.party, storage: state.storage });
  if (!result.ok) return refused(result.reason);
  return { ok: true, message: '', commit: () => { state.party = result.roster.party; state.storage = result.roster.storage; } };
}

/** Works out what `action` would do to the state without doing it. Never changes the state; a battle on or a game without a project's items refuses. */
export function planMenuAction(state: GameState, action: MenuAction): MenuPlan {
  if (state.battle !== null) return refused('The menu cannot change the party during a battle.');
  switch (action.kind) {
    case 'up': return party(state, r => reorder(r, action.at, action.at - 1));
    case 'down': return party(state, r => reorder(r, action.at, action.at + 1));
    case 'store': return party(state, r => moveToStorage(r, action.at));
    case 'release': return party(state, r => release(r, 'party', action.at));
    case 'use': {
      const item = state.battleData?.items?.[action.item];
      const target = state.party[action.at];
      if (!item || !target || (state.progress.inventory[item.id] ?? 0) < 1) return refused('There is nothing to use.');
      const species = state.battleData!.species[target.species];
      if (!species) return refused(`The party holds a creature of '${target.species}', which this game does not have.`);
      const result = useItem(item, target, { where: 'field', species, name: state.battleData!.speciesNames[target.species] ?? species.id });
      if (!result.ok) return refused(result.reason + '.');
      return {
        ok: true,
        message: result.message,
        commit: () => {
          state.party = state.party.map((c, i) => (i === action.at ? result.creature : c));
          if (changeItem(state, item.id, -1)) noteFlag(state, `item:${item.id}`);
        },
      };
    }
  }
}

/** Does what `action` says, if it can; returns the plan, whose `ok` says whether it did. */
export function applyMenuAction(state: GameState, action: MenuAction): MenuPlan {
  const plan = planMenuAction(state, action);
  if (plan.ok) plan.commit();
  return plan;
}

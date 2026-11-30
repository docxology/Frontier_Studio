// What the pause menu can do to the game, as data. Opening a screen and moving a cursor are presentation and
// are not here; using an item on a creature, rearranging the party, bringing a stored creature back, settling
// a move to learn and choosing a difficulty change the state, so they are named actions that the menus call and a
// recording carries (`Intent.menu`, src/sim/state.ts). The menu and the replay go through the same function,
// `planMenuAction`, so a replay that opened a menu reproduces it.

import { MAX_KNOWN_MOVES, learnPending } from '../rules/creature.js';
import { useItem } from '../rules/items.js';
import { moveToParty, moveToStorage, PARTY_SIZE, release, reorder, STORAGE_SIZE,                          } from '../rules/party.js';
import { MAX_DIFFICULTIES, rulesFor } from '../rules/ruleset.js';
import { changeItem } from './flags.js';
import { noteFlag } from './script.js';
                                            


/**
 * A change the menus make to the state. `at` is a position in the party (in `withdraw`, in storage; in `difficulty`, 0 for
 * the standard rules and then 1 for the project's first preset); `item` is a position in the project's items. `learn` settles the
 * oldest move the creature at `at` was offered: `replace` is the position of the move it forgets, or null to keep what it has.
 */
                        
                                                                        
                                                                                                           
                                                                                     

/** The kinds that have a code of their own, in the order their code uses. */
const KINDS = ['use', 'up', 'down', 'store', 'release']         ;
/** The code's lowest 3 bits for the kinds that follow, which share it: the second 3 bits say which. */
const MORE = 6;
const MORE_KINDS = ['difficulty', 'withdraw', 'learn']         ;
/** How many values the argument of each later kind takes. */
const MORE_ARGUMENTS                                                        = { difficulty: MAX_DIFFICULTIES + 1, withdraw: STORAGE_SIZE, learn: PARTY_SIZE * (MAX_KNOWN_MOVES + 1) };

const whole = (n        , below        , what        )       => {
  if (!Number.isInteger(n) || n < 0 || n >= below) throw new RangeError(`a menu action names ${what} from 0 to ${below - 1}, not ${String(n)}`);
};

/**
 * The action as one whole number, for the recording format. The kind sits in the lowest 3 bits: 1 to 5 for `use`, `up`, `down`, `store` and `release`,
 * then the party position above it, and for `use` the item's position above that. 6 begins the later kinds: the next 3 bits say which
 * (`difficulty`, `withdraw`, `learn`) and the argument sits above them. 0 is no action. A number made before the later kinds
 * existed means what it meant.
 */
export function encodeMenuAction(a            )         {
  if (a.kind === 'difficulty' || a.kind === 'withdraw') {
    whole(a.at, MORE_ARGUMENTS[a.kind], a.kind === 'withdraw' ? 'a storage position' : 'a difficulty');
    return MORE + 8 * (MORE_KINDS.indexOf(a.kind) + 8 * a.at);
  }
  if (a.kind === 'learn') {
    whole(a.at, PARTY_SIZE, 'a party position');
    if (a.replace !== null) whole(a.replace, MAX_KNOWN_MOVES, 'the position of a move to forget');
    return MORE + 8 * (MORE_KINDS.indexOf('learn') + 8 * (a.at + PARTY_SIZE * (a.replace === null ? 0 : a.replace + 1)));
  }
  const kind = KINDS.indexOf(a.kind) + 1;
  if (!Number.isInteger(a.at) || a.at < 0 || a.at >= PARTY_SIZE) throw new RangeError(`a menu action names a party position from 0 to ${PARTY_SIZE - 1}, not ${String(a.at)}`);
  if (a.kind === 'use' && (!Number.isInteger(a.item) || a.item < 0)) throw new RangeError(`a menu action names an item position of 0 or more, not ${String(a.item)}`);
  return kind + 8 * (a.at + PARTY_SIZE * (a.kind === 'use' ? a.item : 0));
}

/** Whether `code` is one `encodeMenuAction` can make (or 0, none). */
export function isMenuCode(code        )          {
  if (code === 0) return true;
  if (!Number.isInteger(code) || code < 0) return false;
  const kind = code % 8;
  const rest = Math.floor(code / 8);
  if (kind === MORE) {
    const which = MORE_KINDS[rest % 8];
    return which !== undefined && Math.floor(rest / 8) < MORE_ARGUMENTS[which];
  }
  if (kind < 1 || kind > KINDS.length) return false;
  return KINDS[kind - 1] === 'use' || rest < PARTY_SIZE;
}

/** The action a code stands for; undefined for 0 and for anything else. */
export function decodeMenuAction(code        )                         {
  if (code === 0 || !isMenuCode(code)) return undefined;
  const rest = Math.floor(code / 8);
  if (code % 8 === MORE) {
    const kind = MORE_KINDS[rest % 8] ;
    const arg = Math.floor(rest / 8);
    if (kind === 'learn') return { kind, at: arg % PARTY_SIZE, replace: arg < PARTY_SIZE ? null : Math.floor(arg / PARTY_SIZE) - 1 };
    return { kind, at: arg };
  }
  const kind = KINDS[(code % 8) - 1] ;
  return kind === 'use' ? { kind, item: Math.floor(rest / PARTY_SIZE), at: rest % PARTY_SIZE } : { kind, at: rest };
}

/** The position the `difficulty` action counts for a preset id: 0 for the standard (no id, or one the game does not have), then 1 for the project's first preset. */
export const difficultyPosition = (state                             , id                           )         =>
  id === null || id === undefined ? 0 : state.rulebook.presets.findIndex(p => p.id === id) + 1;

/** What an action would do: refused with a sentence, or allowed with the sentence to show (empty for a party change) and the commit that does it. */
                                                                                                                                                       

const refused = (message        )           => ({ ok: false, message });

/** Plans a change to the party with `change`, which is applied to the roster the state holds. */
function party(state           , change                       )           {
  const result = change({ party: state.party, storage: state.storage });
  if (!result.ok) return refused(result.reason);
  return { ok: true, message: '', commit: () => { state.party = result.roster.party; state.storage = result.roster.storage; } };
}

/** Works out what `action` would do to the state without doing it. Never changes the state; a battle on or a game without a project's items refuses. */
export function planMenuAction(state           , action            )           {
  if (state.battle !== null) return refused('The menu cannot change the party during a battle.');
  switch (action.kind) {
    case 'up': return party(state, r => reorder(r, action.at, action.at - 1));
    case 'down': return party(state, r => reorder(r, action.at, action.at + 1));
    case 'store': return party(state, r => moveToStorage(r, action.at));
    case 'release': return party(state, r => release(r, 'party', action.at));
    case 'withdraw': return party(state, r => moveToParty(r, action.at, state.rules.partySize));
    case 'difficulty': {
      const presets = state.rulebook.presets;
      if (!Number.isInteger(action.at) || action.at < 0 || action.at > presets.length) return refused('This game has no such difficulty.');
      const id = action.at === 0 ? undefined : presets[action.at - 1] .id;
      return {
        ok: true,
        message: '',
        commit: () => {
          if (id === undefined) delete state.difficulty;
          else state.difficulty = id;
          state.rules = rulesFor(state.rulebook, id);
          if (state.battleData) state.battleData = { ...state.battleData, rules: state.rules };
        },
      };
    }
    case 'learn': {
      const target = state.party[action.at];
      const kit = state.battleData;
      if (!target || (target.pending ?? []).length === 0) return refused('Nothing is waiting to be learned.');
      if (!kit) return refused('This game has no moves to learn.');
      if (action.replace !== null && !target.moves[action.replace]) return refused('There is no such move to forget.');
      return { ok: true, message: '', commit: () => { state.party = state.party.map((c, i) => (i === action.at ? learnPending(c, action.replace, kit.moves) : c)); } };
    }
    case 'use': {
      const item = state.battleData?.items?.[action.item];
      const target = state.party[action.at];
      if (!item || !target || (state.progress.inventory[item.id] ?? 0) < 1) return refused('There is nothing to use.');
      const species = state.battleData .species[target.species];
      if (!species) return refused(`The party holds a creature of '${target.species}', which this game does not have.`);
      const result = useItem(item, target, { where: 'field', species, name: state.battleData .speciesNames[target.species] ?? species.id });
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
export function applyMenuAction(state           , action            )           {
  const plan = planMenuAction(state, action);
  if (plan.ok) plan.commit();
  return plan;
}

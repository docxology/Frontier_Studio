// Change of form in play. A species may name a form it becomes (src/rules/growth.ts); here the
// simulation asks the rule, with the attunement of every region of every map, whenever something
// that feeds it has changed: a battle was left (a creature may have gained a level), a step in
// which a tile reached a new reveal stage (a region's attunement rose) and a one-shot deed was
// applied (src/sim/deeds.ts), which can open a region, or another map, with no stage reached near the player. A creature that is
// ready changes in place, keeping its level, experience, variation and moves; a
// `creature-changed` event says so, and the species it becomes is noted in the knowledge book.
// Nothing here draws a number: the rule is deterministic and the result lives in the party and
// storage, which are saved. The rule is in docs/RULES.md, "Change of form".

import {                                    change, readyToChange } from '../rules/growth.js';
                                                     
import { noteHeld } from '../rules/party.js';
import { attunement } from '../world/attunement.js';
                                            

/** The most forms one pass will pass through, a guard beside `checkForms`, which already forbids loops. */
const MAX_CHAIN = 8;

/** The attunement of every region of every map, in map order then region order, as the rules read it. */
export function regionFigures(state           )                  {
  const out                  = [];
  for (const slot of Object.values(state.world.maps)) {
    slot.map.regionTable.forEach((region, index) => out.push({ hue: region.hue, shares: attunement(slot.map, slot.field, state.tuning, index).shares }));
  }
  return out;
}

/**
 * Change every creature of the party and of storage that is ready to, in that order. Returns how many
 * changed. A creature that becomes a form which is itself ready changes again in the same pass, so
 * the result never depends on how many times this is called. Pending moves of the new form are not
 * learned: they are listed in the event and the creature keeps what it knew.
 */
export function applyGrowth(state           )         {
  const kit = state.battleData;
  if (!kit) return 0;
  const form = (id        )                       => kit.species[id]                        ;
  // Cheap first look, so a step that changes nothing costs nothing: is anything held a species with a form to become, at a level that form asks for?
  const candidate = (c          )          => {
    const b = form(c.species)?.becomes;
    return b !== undefined && (b.level === undefined || c.level >= b.level);
  };
  if (![...state.party, ...state.storage].some(candidate)) return 0;
  const regions = regionFigures(state);
  let changed = 0;
  const grow = (list                     , where                     )             =>
    list.map((creature, index) => {
      let now = creature;
      for (let n = 0; n < MAX_CHAIN; n++) {
        const from = form(now.species);
        if (!from?.becomes) break;
        const ready = readyToChange(now, from, regions);
        if (!ready.ready) break;
        const to = form(ready.into);
        if (!to) break;
        const result = change(now, from, to, kit.moves);
        if (!result.ok) break;
        state.events.push({ type: 'creature-changed', from: now.species, into: to.id, level: now.level, where, index, learned: result.learned, pending: result.pending });
        now = result.creature;
        changed++;
      }
      return now;
    });
  state.party = grow(state.party, 'party');
  state.storage = grow(state.storage, 'storage');
  // The new form is held, so the index counts it as captured (and a high enough level as mastered).
  if (changed > 0) state.knowledge = noteHeld(state.knowledge, [...state.party, ...state.storage]);
  return changed;
}

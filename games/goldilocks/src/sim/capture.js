// What the simulation does when a capture succeeds: the creature joins the party (or storage when
// the party is full), its species becomes captured, and the first capture of a species is a deed.
// The battle code calls this once, when a battle ends `captured`, with the opposing creature
// (`battle.sides[1].party[battle.sides[1].active]`) and the player's tile.

                                                     
import { addCreature, knowledgeOf, recordCapture } from '../rules/party.js';
import { captureDeed } from '../world/deeds.js';
import { requestDeed } from './deeds.js';
                                            

                           
                                                                                        
                                                    

/** Keeps `creature`. Changes nothing and says why when the party and storage are both full. */
export function applyCapture(state           , creature          , at                                            )                {
  const placed = addCreature({ party: state.party, storage: state.storage }, creature, state.rules.partySize);
  if (!placed.ok) return { ok: false, reason: placed.reason };
  const first = knowledgeOf(state.knowledge, creature.species).level !== 'captured' && knowledgeOf(state.knowledge, creature.species).level !== 'mastered';
  state.party = placed.roster.party;
  state.storage = placed.roster.storage;
  state.knowledge = recordCapture(state.knowledge, creature.species);
  if (first) requestDeed(state, captureDeed(at.x, at.y));
  return { ok: true, placed: placed.placed, first };
}

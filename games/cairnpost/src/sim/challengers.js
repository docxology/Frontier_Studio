// Challengers: people who battle on sight. A map entity with a `challenger` block (see
// src/content/challenger.ts) notices the player who enters a tile in a straight line along its
// facing, within its sight, with no wall or blocking entity between, while the flag that records
// its defeat is not set. Noticing queues the entity's `challenge:<id>` script (challenge-scripts.ts):
// the player stops, the `before` text goes out as `dialogue-requested`, then `battle-requested`
// is raised, carrying the whole party, the skill and the entity's id besides the lead creature.
//
// What this module does not do is fight: whatever runs the battle (src/sim/battles.ts) calls
// `challengerLost` when the player wins, which sets the flag and queues the `after` text, and
// `challengerWon` when the challenger does. It picks the challenger's moves with
// `chooseOpponentAction(battle, 1, data, skill)` from src/rules/opponent.ts, the skill being the
// one on the event (or from `challengeOf`). Everything here is driven by the step and the state.

import { blockedByEntity,                                                 } from '../world/entities.js';
import { eyeZ, stopsSight } from '../world/heights.js';
import { inBounds, solidAt } from '../world/map.js';
import { getFlag, setFlag } from './flags.js';
import { isBusy, noteFlag } from './script.js';
import { afterScriptId, challengeScriptId } from './challenge-scripts.js';
                                            

const CHALLENGE = 'challenge:';

/** What a challenge asks of the battle. */
                            
                      
                                                                                  
                                         
 

const defOf = (state           , id        )                                                     => {
  const def = state.map.entities?.find(e => e.id === id);
  if (!def || !def.challenger) throw new Error(`There is no challenger '${id}' on this map.`);
  return def                                                      ;
};

/** True once the challenger's defeat flag is set. */
export const isDefeated = (state           , id        )          => getFlag(state, defOf(state, id).challenger.flag) !== 0;

/** The challenge the running script is, or null. For a battle that must be told what it fights after a game is loaded. */
export function challengeOf(state           )                   {
  const script = state.progress.runner.script;
  if (script === null || !script.startsWith(CHALLENGE)) return null;
  const id = script.slice(CHALLENGE.length);
  const c = defOf(state, id).challenger;
  return { id, party: c.party.map(p => ({ species: p.species, level: p.level })), skill: c.skill };
}

/** The player (a creature of theirs) beat the challenger: set the defeat flag and queue what they say afterwards. True when the flag changed. */
export function challengerLost(state           , id        )          {
  const c = defOf(state, id).challenger;
  const changed = setFlag(state, c.flag, true);
  if (changed) noteFlag(state, c.flag);
  state.progress.runner.queue.push(afterScriptId(id));
  return changed;
}

/** The challenger beat the player. The flag stays as it was, so the challenger stands ready to notice the player again. */
export function challengerWon(state           , id        )       {
  defOf(state, id);
}

const DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]]         ;

/** The tile direction an entity faces: east, south, west or north, whichever its angle is nearest. */
function facingTile(facing        )                            {
  const quarter = ((Math.round(facing / (Math.PI / 2)) % 4) + 4) % 4;
  return DIRECTIONS[quarter] ;
}

/**
 * True when the entity sees tile (px, py): in a straight line along its facing, within `sight` tiles, nothing solid between
 * and nothing that would stop the view of an eye on the entity's own ground (`stopsSight`, src/world/heights.ts, the rule the
 * player's sight uses), so a wall taller than the eye and a cliff hide the player from it. A map without heights is as it was.
 */
export function seesTile(state           , entity        , sight        , px        , py        )          {
  const [dx, dy] = facingTile(entity.facing);
  const ex = Math.floor(entity.x);
  const ey = Math.floor(entity.y);
  const eye = eyeZ(state.map, ex, ey);
  for (let d = 1; d <= sight; d++) {
    const x = ex + dx * d;
    const y = ey + dy * d;
    if (!inBounds(state.map, x, y)) return false;
    if (x === px && y === py) return true;
    if (solidAt(state.map, x, y) || stopsSight(state.map, x, y, eye) || blockedByEntity(state.entities, x, y)) return false;
  }
  return false;
}

/** The player has entered tile (x, y): queue the challenge of the first undefeated challenger that sees it. */
function notice(state           , x        , y        )       {
  if (isBusy(state)) return;
  for (const def of state.map.entities ?? []) {
    const c = def.challenger;
    if (!c || getFlag(state, c.flag) !== 0) continue;
    const entity = state.entities.find(e => e.id === def.id);
    if (!entity || !seesTile(state, entity, c.sight, x, y)) continue;
    state.progress.runner.queue.push(challengeScriptId(def.id));
    return;
  }
}

/** The battle a challenge's script just requested gets the party, the skill and the id. */
function decorate(state           , from        )       {
  const challenge = challengeOf(state);
  if (!challenge) return;
  for (let i = from; i < state.events.length; i++) {
    const e = state.events[i] ;
    if (e.type === 'battle-requested' && e.challenger === undefined) state.events[i] = { ...e, party: challenge.party, skill: challenge.skill, challenger: challenge.id };
  }
}

/**
 * Called once a step, after the scripts have run. `tileBefore` is the cell index the player's
 * tile was before the step (`state.watch.tile` has moved on if they entered a new tile) and
 * `eventsBefore` is how many events the queue held before the step's own were raised.
 */
export function challengerStep(state           , tileBefore        , eventsBefore        )       {
  decorate(state, eventsBefore);
  if (state.watch.tile !== tileBefore) notice(state, Math.floor(state.player.x), Math.floor(state.player.y));
}

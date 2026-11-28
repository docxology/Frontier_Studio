// A typed bus for simulation events. The step appends events to the state's
// queue; once per frame the presentation drains the queue through the bus,
// which delivers each event, in the order it happened, to whoever subscribed
// to its type. Sound, effects, quests and the interface subscribe here and
// never reach into the step.

import { DEFAULT_TUNING, REVEAL_STAGES,                    stageOf } from '../reveal/reveal.js';
                                                                
import { regionAt } from '../world/map.js';
                                                
                                                                     

                                         
                                                                          
                                                                       

/**
 * One handler for every event type. Adding a type to `SimEvent` makes every
 * object of this type that lacks it a compile error, which is how a new event
 * gets noticed wherever events are handled as a whole.
 */
                                                                      

                           
                                                                                                 
                                                                    
                                                                                         
                                             
     
                                                                           
                                                                              
                                                                              
                                                                      
     
                                 
 

export function createEventBus()           {
  const subscribers = new Map                                        ();

  const on =                      (type   , handler            )               => {
    let set = subscribers.get(type);
    if (!set) subscribers.set(type, (set = new Set()));
    // Wrap, so subscribing the same function twice is two subscriptions.
    const entry = (event       ) => handler(event);
    set.add(entry);
    return () => {
      set.delete(entry);
    };
  };

  return {
    on,
    onAll(handlers) {
      const stops = (Object.keys(handlers)               ).map(type => on(type, handlers[type]                        ));
      return () => stops.forEach(stop => stop());
    },
    drain(queue) {
      const batch = queue.splice(0, queue.length);
      for (const event of batch) {
        for (const entry of [...(subscribers.get(event.type) ?? [])]) {
          // Skip anything unsubscribed by an earlier handler of this same event.
          if (subscribers.get(event.type) .has(entry)) entry(event         );
        }
      }
    },
  };
}

/** Remembered state for a fresh game: the player's starting tile and region count as already entered. */
export function createWatch(map          , player        , field                   , tuning               = DEFAULT_TUNING)        {
  const x = Math.floor(player.x);
  const y = Math.floor(player.y);
  const stages = new Uint8Array(map.width * map.height);
  // A loaded game has stages already reached; they must not be announced again.
  if (field) for (let i = 0; i < stages.length; i++) stages[i] = REVEAL_STAGES.findIndex(s => s.name === stageOf(field.values[i] , tuning));
  return { tile: y * map.width + x, region: map.regions[y * map.width + x] ?? 0, stages };
}

/**
 * Compare the world with what `state.watch` remembers and queue an event for
 * each new tile entered, region entered and reveal stage reached. Called by
 * the step after exploration has changed. Only tiles within `radius` of the
 * player are checked for stages, since nothing farther can have changed.
 */
export function trackCrossings(state           , radius        )       {
  const { map, player, field, watch, events, tuning } = state;
  const px = Math.floor(player.x);
  const py = Math.floor(player.y);

  const tile = py * map.width + px;
  if (px >= 0 && py >= 0 && px < map.width && py < map.height && tile !== watch.tile) {
    watch.tile = tile;
    events.push({ type: 'tile-entered', x: px, y: py });
    const region = map.regions[tile] ;
    if (region !== watch.region) {
      events.push({ type: 'region-entered', region, from: watch.region });
      watch.region = region;
    }
  }

  const x0 = Math.max(0, px - radius);
  const x1 = Math.min(map.width - 1, px + radius);
  const y0 = Math.max(0, py - radius);
  const y1 = Math.min(map.height - 1, py + radius);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const cell = y * map.width + x;
      const stage = stageOf(field.values[cell] , tuning);
      const index = REVEAL_STAGES.findIndex(s => s.name === stage);
      if (index > watch.stages[cell] ) {
        watch.stages[cell] = index;
        events.push({ type: 'stage-reached', x, y, stage });
      }
    }
  }
}

/** For switches over `SimEvent`: the `default` branch calls this, so a missed type fails to compile. */
export function assertNever(event       )        {
  throw new Error(`Unhandled simulation event: ${JSON.stringify(event)}`);
}

/** A short line for each event, as a model of an exhaustive switch and for logs. */
export function describeEvent(event          )         {
  switch (event.type) {
    case 'view-changed':
      return `view changed to ${event.view}`;
    case 'beacon-lit':
      return `beacon lit at ${event.x},${event.y} in region ${event.region}`;
    case 'tile-entered':
      return `entered tile ${event.x},${event.y}`;
    case 'region-entered':
      return `entered region ${event.region} from ${event.from}`;
    case 'stage-reached':
      return `tile ${event.x},${event.y} reached ${event.stage}`;
    case 'encounter':
      return `met ${event.known ? event.species : 'an unknown creature'} at level ${event.level} on ${event.x},${event.y} (zone ${event.zone})`;
    case 'entity-interacted':
      return `interacted with ${event.kind} '${event.id}' at ${event.x},${event.y}`;
    case 'dialogue-requested':
      return `${event.speaker ?? 'someone'} says ${event.pages.length} page${event.pages.length === 1 ? '' : 's'}`;
    case 'battle-requested':
      return `battle against ${event.opponent.species} at level ${event.opponent.level}`;
    case 'battle-started':
      return `${event.kind} battle began against ${event.species} at level ${event.level}`;
    case 'battle-turn':
      return `battle turn played: ${event.events.length} event${event.events.length === 1 ? '' : 's'}`;
    case 'battle-ended':
      return `battle ${event.outcome}`;
    case 'deed-requested':
      return `deed '${event.kind}' at ${event.place.x},${event.place.y}${event.map === undefined ? '' : ` of map '${event.map}'`}, radius ${event.radius}, amount ${event.amount}`;
    case 'task-completed':
      return `task '${event.id}' done`;
    case 'map-left':
      return `left map '${event.map}' for '${event.to}'`;
    case 'map-entered':
      return `entered map '${event.map}' from '${event.from}' at ${event.x},${event.y} in region ${event.region}`;
    case 'party-recovered':
      return `party recovered at map '${event.map}', ${event.x},${event.y}`;
    case 'creature-changed':
      return `${event.from} at level ${event.level} became ${event.into} (${event.where} ${event.index})`;
    default:
      return assertNever(event);
  }
}

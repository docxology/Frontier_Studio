// The story as a graph (S-21): every flag, counter, task and event of a project once, with the items, beacons and
// entities that set or read them, and an edge for each place one is set or read. Pure data and arithmetic, headless; the
// drawing is graphView.ts. What the story doctor (src/studio/doctor.ts) finds can never happen is marked.
//
// The edges run from cause to effect, left to right: a thing that sets a name points at the name, and a name points at
// what reads it. A task is also the name `task:<id>`, so its node is both.

import { diagnose } from '../doctor.js';
                                                        
import { parseBeacon } from '../../content/script.js';
import {                                  readEvents, readFlags, readTasks, scan } from './model.js';

                                                                                                           

                            
                                                                                                                                   
                      
                          
                         
                                                                                           
                          
                                                                                                           
                                    
                                                                                                
                                
                        
                     
                     
 

                            
                        
                      
                                                                                                        
                                 
                            
                         
 

                             
                                       
                                       
                         
                          
 

export const NODE_SIZE = { width: 168, height: 30, gapX: 72, gapY: 14 }         ;

const isRecord = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v         )            => (Array.isArray(v) ? v : []);

/** The node a name is: a declared flag, a task, an item, a beacon, or something undeclared. */
function nodeOfName(name        , flags                             )                                                {
  if (flags.has(name)) return { id: `flag:${name}`, kind: flags.get(name) === 'counter' ? 'counter' : 'flag', label: name };
  if (name.startsWith('task:')) return { id: `task:${name.slice(5)}`, kind: 'task', label: name.slice(5) };
  if (name.startsWith('item:')) return { id: name, kind: 'item', label: name };
  if (parseBeacon(name)) return { id: name, kind: 'beacon', label: name };
  return { id: `name:${name}`, kind: 'undeclared', label: name };
}

/** The thing a place in the project belongs to: a task, an event or an entity (with its map). */
function ownerOf(value         , maps                                   , o            )                                                       {
  const [head, index] = o.loc.path;
  if (o.loc.map !== undefined) {
    const file = maps[o.loc.map];
    const e = isRecord(file) && head === 'entities' && typeof index === 'number' ? list(file.entities)[index] : undefined;
    return isRecord(e) && typeof e.id === 'string' ? { id: `entity:${o.loc.map}/${e.id}`, kind: 'entity', label: `${e.id} (${o.loc.map})` } : null;
  }
  if (!isRecord(value) || typeof index !== 'number') return null;
  if (head === 'tasks') {
    const t = list(value.tasks)[index];
    return isRecord(t) && typeof t.id === 'string' ? { id: `task:${t.id}`, kind: 'task', label: t.id } : null;
  }
  if (head === 'events') {
    const e = list(value.events)[index];
    return isRecord(e) && typeof e.id === 'string' ? { id: `event:${e.id}`, kind: 'event', label: e.id } : null;
  }
  return null;
}

const KIND_ORDER                      = ['event', 'entity', 'flag', 'counter', 'item', 'beacon', 'task', 'undeclared'];

/**
 * The graph of a project's story. `value` is the project as the store holds it and `maps` its map files. Nodes are
 * placed in columns by how far they are from a cause (the longest chain of edges that reaches them, with loops cut where
 * they close) and ordered within a column to keep edges short; the same project always gives the same drawing.
 */
export function storyGraph(value         , maps                                   )             {
  const flagKinds = new Map(readFlags(value).map(f => [f.id, f.kind]));
  const nodes = new Map                                                                                                       ();
  const add = (n                                               , focus                = null)       => {
    if (nodes.has(n.id)) {
      const old = nodes.get(n.id) ;
      if (old.focus === null && focus !== null) nodes.set(n.id, { ...old, focus });
      return;
    }
    const select                   = n.kind === 'flag' || n.kind === 'counter' ? { kind: 'flag', id: n.label }
      : n.kind === 'task' ? { kind: 'task', id: n.label }
        : n.kind === 'event' ? { kind: 'event', id: n.label }
          : n.kind === 'entity' ? { kind: 'entity', map: n.id.slice(7, n.id.indexOf('/')), id: n.id.slice(n.id.indexOf('/') + 1) }
            : null;
    nodes.set(n.id, { ...n, select, focus });
  };
  for (const f of readFlags(value)) add(nodeOfName(f.id, flagKinds));
  for (const t of readTasks(value)) add({ id: `task:${t.id}`, kind: 'task', label: t.id });
  for (const e of readEvents(value)) add({ id: `event:${e.id}`, kind: 'event', label: e.id });
  const edges = new Map                                                                            ();
  for (const o of scan(value, maps)) {
    const name = nodeOfName(o.name, flagKinds);
    const owner = ownerOf(value, maps, o);
    if (owner === null) continue;
    add(name, o.focus);
    add(owner, o.focus);
    if (name.id === owner.id) continue;
    const from = o.how === 'set' ? owner.id : name.id;
    const to = o.how === 'set' ? name.id : owner.id;
    const key = `${from}>${to}>${o.how}`;
    const e = edges.get(key);
    if (e) e.count++;
    else edges.set(key, { from, to, how: o.how === 'set' ? 'sets' : 'reads', count: 1 });
  }

  // What cannot happen.
  const project = value           ;
  const stuck = isRecord(value) && isRecord(value.world) && Array.isArray(value.world.maps) ? diagnose(project, maps).stuck : new Set        ();
  const isStuck = (n                                               )          => {
    switch (n.kind) {
      case 'flag': case 'counter': return stuck.has(`flag:${n.label}`);
      case 'task': return stuck.has(n.id);
      case 'event': return stuck.has(n.id);
      case 'item': return stuck.has(n.id);
      case 'entity': return stuck.has(n.id);
      case 'beacon': {
        const b = parseBeacon(n.label) ;
        return b.map !== null ? stuck.has(n.id) : [...stuck].some(s => s.startsWith(`beacon:${b.x},${b.y}@`));
      }
      default: return false;
    }
  };

  // Columns: the longest chain from a cause, over the edges that are not back edges of a depth-first walk.
  const ids = [...nodes.keys()].sort((a, b) => KIND_ORDER.indexOf(nodes.get(a) .kind) - KIND_ORDER.indexOf(nodes.get(b) .kind) || a.localeCompare(b));
  const out = new Map                  ();
  for (const e of edges.values()) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  const state = new Map               ();
  const forward = new Map                  ();
  const finished           = [];
  const visit = (id        )       => {
    state.set(id, 1);
    for (const next of out.get(id) ?? []) {
      if (state.get(next) === 1) continue; // a back edge: the loop closes here
      forward.set(id, [...(forward.get(id) ?? []), next]);
      if (!state.has(next)) visit(next);
    }
    state.set(id, 2);
    finished.push(id);
  };
  for (const id of ids) if (!state.has(id)) visit(id);
  const rank = new Map                (ids.map(id => [id, 0]));
  for (const id of [...finished].reverse()) for (const next of forward.get(id) ?? []) rank.set(next, Math.max(rank.get(next) , rank.get(id)  + 1));

  // Rows: each column in order, then two sweeps that move a node toward the middle of its neighbours.
  const columns = new Map                  ();
  for (const id of ids) columns.set(rank.get(id) , [...(columns.get(rank.get(id) ) ?? []), id]);
  const neighbours = new Map                  ();
  for (const e of edges.values()) {
    neighbours.set(e.from, [...(neighbours.get(e.from) ?? []), e.to]);
    neighbours.set(e.to, [...(neighbours.get(e.to) ?? []), e.from]);
  }
  const row = new Map                ();
  for (const col of columns.values()) col.forEach((id, i) => row.set(id, i));
  const ranks = [...columns.keys()].sort((a, b) => a - b);
  for (let sweep = 0; sweep < 2; sweep++) {
    for (const r of sweep === 0 ? ranks : [...ranks].reverse()) {
      const col = columns.get(r) ;
      const middle = (id        )         => {
        const near = (neighbours.get(id) ?? []).filter(n => rank.get(n) !== r);
        return near.length === 0 ? row.get(id)  : near.reduce((sum, n) => sum + row.get(n) , 0) / near.length;
      };
      const keyed = col.map((id, i) => ({ id, at: middle(id), i }));
      keyed.sort((a, b) => a.at - b.at || a.i - b.i);
      keyed.forEach((k, i) => row.set(k.id, i));
      columns.set(r, keyed.map(k => k.id));
    }
  }
  const placed              = ids.map(id => {
    const n = nodes.get(id) ;
    return { ...n, stuck: isStuck(n), rank: rank.get(id) , x: rank.get(id)  * (NODE_SIZE.width + NODE_SIZE.gapX), y: row.get(id)  * (NODE_SIZE.height + NODE_SIZE.gapY) };
  });
  return {
    nodes: placed,
    edges: [...edges.values()],
    width: placed.reduce((m, n) => Math.max(m, n.x + NODE_SIZE.width), 0),
    height: placed.reduce((m, n) => Math.max(m, n.y + NODE_SIZE.height), 0),
  };
}

/** How many nodes of each kind, for a caption. */
export function graphCounts(graph            )                                     {
  const counts                           = { flag: 0, counter: 0, task: 0, event: 0, item: 0, beacon: 0, entity: 0, undeclared: 0 };
  for (const n of graph.nodes) counts[n.kind]++;
  return counts;
}

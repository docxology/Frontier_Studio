// The validation panel. Pure logic first (classify, warnings, rows, group), usable in Node;
// then `renderProblems`, the only part that touches the page. A problem is a path into the
// project (or into one of its map files); the creator wants to click it and land on the thing.

import { decodeMap, validateMap } from '../content/map.js';
import {                             isGenerated } from '../content/project.js';
import { explain } from '../content/remedies.js';
import { contrastWarnings } from '../content/presentation.js';
import { reachableMaps } from '../content/warp-targets.js';
import { adjacentHueClashes, clashMessage } from '../reveal/access.js';
import { missingStrings, languagesOf,                   } from '../content/strings.js';
import { missingInterfaceStrings } from '../ui/strings.js';
import { diagnose } from './doctor.js';

/** Where a problem lives: the workshop that owns it (null when none does) and a name a person can read. */
                            
                                                                                               
                                   
                         
 

                                           

/** One line of the panel. `path` is what a workshop is handed as its focus. */
                                        
                              
                        
                           
                                                                                                                                                              
                        
                          
                       
 

                        
                                                              
                                   
                                
 

const num = (token                    )         => Number(token) + 1;
const tokens = (path        )           => path.split(/[.[\]]+/).filter(t => t !== '');

/** The workshop that owns a problem path, and a label such as "Species 3: pace". */
export function classify(problem         )            {
  const hash = problem.path.indexOf('#');
  if (hash >= 0) return classifyMapFile(problem.path.slice(0, hash), tokens(problem.path.slice(hash + 1)));
  const t = tokens(problem.path);
  const rest = t.slice(2);
  switch (t[0]) {
    case 'species': {
      const head = `Species ${num(t[1])}`;
      if (t.length < 3) return { workshop: 'creatures', label: head };
      const field = rest[0] === 'stats' && rest[1] !== undefined ? rest[1] : rest[0] === 'moves' && rest[1] !== undefined ? `move ${num(rest[1])}` : rest.join('.');
      return { workshop: 'creatures', label: `${head}: ${field}` };
    }
    case 'moves':
      return { workshop: 'moves', label: t.length < 3 ? `Move ${num(t[1])}` : `Move ${num(t[1])}: ${rest.join('.')}` };
    case 'tilesets': {
      const head = `Tileset ${num(t[1])}`;
      if (rest[0] === 'kinds' && rest[1] !== undefined) {
        const kind = `${head}, kind ${num(rest[1])}`;
        return { workshop: 'art', label: rest.length > 2 ? `${kind}: ${rest[2]}` : kind };
      }
      return { workshop: 'art', label: rest.length > 0 ? `${head}: ${rest.join('.')}` : head };
    }
    case 'world':
      if (t[1] === 'start') return { workshop: 'map', label: t[2] ? `Start position: ${t[2]}` : 'Start position' };
      if (t[1] === 'maps') return { workshop: 'map', label: t[2] ? `World: map ${num(t[2])}` : 'World: map list' };
      if (t[1] === 'regions') return { workshop: t[3] === 'music' ? 'sound' : 'palette', label: t[2] ? `World region ${num(t[2])}${t[3] ? `: ${t[3]}` : ''}` : 'World regions' };
      return { workshop: 'map', label: t.length > 1 ? `World: ${t.slice(1).join('.')}` : 'World' };
    case 'flags':
      return { workshop: 'story', label: t.length < 2 ? 'Flags' : t.length < 3 ? `Flag ${num(t[1])}` : `Flag ${num(t[1])}: ${rest.join('.')}` };
    case 'tasks':
      return { workshop: 'story', label: t.length < 2 ? 'Tasks' : t.length < 3 ? `Task ${num(t[1])}` : `Task ${num(t[1])}: ${rest.join('.')}` };
    case 'events':
      return { workshop: 'story', label: t.length < 2 ? 'Events' : t.length < 3 ? `Event ${num(t[1])}` : `Event ${num(t[1])}: ${rest.join('.')}` };
    case 'encounters': {
      const table = `Encounter table ${num(t[1])}`;
      if (t.length < 2) return { workshop: 'encounters', label: 'Encounters' };
      if (rest[0] === 'entries' && rest[1] !== undefined) return { workshop: 'encounters', label: `${table}, entry ${num(rest[1])}${rest.length > 2 ? `: ${rest.slice(2).join('.')}` : ''}` };
      return { workshop: 'encounters', label: rest.length > 0 ? `${table}: ${rest.join('.')}` : table };
    }
    case 'rules':
      return { workshop: 'rules', label: t.length > 1 ? `Rules: ${t.slice(1).join('.')}` : 'Rules' };
    case 'difficulties':
      return { workshop: 'rules', label: t.length < 2 ? 'Difficulties' : t.length < 3 ? `Difficulty ${num(t[1])}` : `Difficulty ${num(t[1])}: ${rest.join('.')}` };
    case 'presentation':
      return { workshop: 'rules', label: t.length > 1 ? `Presentation: ${t.slice(1).join('.')}` : 'Presentation' };
    case 'reveal':
      return { workshop: 'palette', label: t.length > 1 ? `Reveal: ${t.slice(1).join('.')}` : 'Reveal' };
    default:
      return { workshop: null, label: t.length > 0 ? `Project: ${t.join('.')}` : 'Project' };
  }
}

function classifyMapFile(file        , t          )            {
  const name = /^maps\/(.*)\.json$/.exec(file)?.[1] ?? file;
  const head = `Map ${name}`;
  if (t[0] === 'layers') return { workshop: 'map', label: t[2] === undefined ? `${head}: ${t[1] ?? 'layers'}` : `${head}: ${t[1]} row ${num(t[2])}` };
  if (t[0] === 'regions') return { workshop: t[2] === 'music' ? 'sound' : 'palette', label: t[1] === undefined ? `${head}: regions` : `${head}, region ${num(t[1])}${t[2] ? `: ${t.slice(2).join('.')}` : ''}` };
  return { workshop: 'map', label: t.length > 0 ? `${head}: ${t.join('.')}` : head };
}

/**
 * Every species a player can meet or hold: in an encounter table, in the starting party, in a challenger's
 * party or a script's `battle` step (found anywhere in the project's events and tasks and in the map files),
 * and whatever any of those grows into.
 */
export function meetableSpecies(project         , maps                                    = {})              {
  const met = new Set        ();
  for (const t of project.encounters ?? []) for (const e of t.entries) met.add(e.species);
  for (const c of project.start?.party ?? []) met.add(c.species);
  const walk = (v         )       => {
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    if (v === null || typeof v !== 'object') return;
    const o = v                           ;
    const opponent = o.opponent                                     ;
    if (o.do === 'battle' && opponent && typeof opponent.species === 'string') met.add(opponent.species);
    const challenger = o.challenger                                   ;
    if (challenger && Array.isArray(challenger.party)) for (const m of challenger.party) if (m && typeof (m                         ).species === 'string') met.add((m                       ).species);
    for (const x of Object.values(o)) walk(x);
  };
  walk(project.events);
  walk(project.tasks);
  for (const name of Object.keys(maps)) walk(maps[name]);
  const grows = new Map(project.species.map(sp => [sp.id, sp.becomes?.species]));
  for (const id of [...met]) {
    let next = grows.get(id);
    for (let n = 0; next !== undefined && !met.has(next) && n < project.species.length; n++) {
      met.add(next);
      next = grows.get(next);
    }
  }
  return met;
}

/**
 * Things that are legal but probably not meant. Only what the current format can show:
 * moves no species knows or learns, species with no move of their own hue, species no one can meet, maps no one can reach
 * (no warp or warp step leads to them from the start map), tilesets no map uses, and
 * regions no tile belongs to, what the story doctor finds can never happen (a task, an event, a beacon or a map the player can have no
 * route to, F-17: src/studio/doctor.ts), and, for each language the project declares, the project text and the interface
 * words that language has no translation for (they show in the default language, or in English, Q-08). `strings`
 * are the project's string tables by language code; left out, the languages are not checked. Paths follow the same rules as problems.
 */
export function warnings(project         , maps                                    = {}, strings               )            {
  const out            = [];
  const warn = (path        , message        )       => void out.push({ path, message });
  const some = (keys                   )         => `${keys.slice(0, 4).join(', ')}${keys.length > 4 ? `, and ${keys.length - 4} more` : ''}`;

  // Words and text a declared language lacks: information, not an error, because the game still plays.
  if (strings !== undefined) {
    for (const { language, missing } of missingInterfaceStrings(languagesOf(project), strings)) {
      if (missing.length > 0) warn(`strings/${language}.json`, `The interface has no words in '${language}' for ${missing.length} ${missing.length === 1 ? 'key' : 'keys'}, so the menus show English for ${missing.join(', ')}.`);
    }
    for (const { language, missing } of missingStrings(project, maps, strings)) {
      if (missing.length > 0) warn(`strings/${language}.json`, `${missing.length} ${missing.length === 1 ? 'piece of text has' : 'pieces of text have'} no '${language}' translation and show in the default language: ${some(missing.map(m => m.key))}.`);
    }
  }

  // A move counts as known when a species starts with it or learns it at some level.
  const known = new Set(project.species.flatMap(s => [...s.moves, ...(s.learnset ?? []).map(l => l.move)]));
  project.moves.forEach((m, i) => {
    if (!known.has(m.id)) warn(`moves[${i}]`, `No species knows or learns '${m.name}'.`);
  });
  const hueOf = new Map(project.moves.map(m => [m.id, m.hue]));
  project.species.forEach((s, i) => {
    if (s.hue !== null && !s.moves.some(id => hueOf.get(id) === s.hue)) warn(`species[${i}].moves`, `${s.name} has no move of its own hue (${s.hue}).`);
  });
  const met = meetableSpecies(project, maps);
  project.species.forEach((s, i) => {
    if (!met.has(s.id)) warn(`species[${i}]`, `No one can meet ${s.name}: no encounter table, party, challenger or battle step names it, and nothing grows into it.`);
  });

  if (isGenerated(project.world)) return out;
  const { maps: listed, start } = project.world;
  const reachable = reachableMaps(start.map, project.events, maps);
  listed.forEach((name, i) => {
    if (!reachable.has(name)) warn(`world.maps[${i}]`, `The map '${name}' cannot be reached: no warp leads to it from the start map '${start.map}'.`);
  });
  const usedTilesets = new Set        ();
  for (const name of listed) {
    const file = Object.hasOwn(maps, name) ? maps[name] : undefined;
    if (file === undefined || validateMap(file).length > 0) continue;
    const map = decodeMap(file);
    usedTilesets.add(map.tileset);
    const seen = new Set(map.regionIds);
    map.regions.forEach((r, i) => {
      if (!seen.has(i)) warn(`maps/${name}.json#regions[${i}]`, `No tile of '${name}' belongs to the region '${r.name}'.`);
    });
    for (const c of adjacentHueClashes(map.regionIds, map.width, map.regions.map(r => r.hue))) warn(`maps/${name}.json#regions[${c.b}]`, clashMessage(name, map.regions[c.a] .name, map.regions[c.b] .name, c)); // R-09
  }
  project.tilesets.forEach((t, i) => {
    if (!usedTilesets.has(t.id)) warn(`tilesets[${i}]`, `No map uses the tileset '${t.id}'.`);
  });
  // A map no warp leads to is said above; the doctor adds the maps whose way in is shut, and everything that depends on a thing the player cannot reach.
  for (const f of diagnose(project, maps).findings) if (f.kind !== 'map' || reachable.has(f.id)) warn(f.path, f.message);
  for (const p of contrastWarnings(project.presentation)) warn(p.path, p.message); // X-10
  return out;
}

/** Problems and warnings as panel rows, placed. Errors come first. */
export function rows(problems                    , warns                     = [])        {
  const placed = (list                    , severity          )        => list.map(p => { const k = explain(p); return { ...classify(p), severity, path: p.path, message: p.message, code: k.code, remedy: k.remedy, doc: k.doc }; });
  return [...placed(problems, 'error'), ...placed(warns, 'warning')];
}

/** Rows grouped by workshop, in the order each workshop first appears; the rows keep their order. */
export function group(list                )          {
  const groups = new Map                      ();
  for (const row of list) {
    const at = groups.get(row.workshop);
    if (at) at.push(row);
    else groups.set(row.workshop, [row]);
  }
  return [...groups].map(([workshop, items]) => ({ workshop, rows: items }));
}

// ---- The panel ----------------------------------------------------------------

                               
                                        
                                                                               
                                        
                                                      
                                               
                                                                        
                                              
 

/** Fill `host` with the panel: groups by workshop, each row a button that opens its item. */
export function renderProblems(host             , options              )       {
  host.replaceChildren();
  const all = rows(options.problems, options.warnings);
  const el = (tag        , text         )              => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const errors = options.problems.length;
  const heading = errors === 0 ? 'No problems' : `${errors} problem${errors === 1 ? '' : 's'}`;
  const nw = options.warnings.length;
  host.append(el('h2', nw === 0 ? heading : `${heading}, ${nw} warning${nw === 1 ? '' : 's'}`));
  for (const g of group(all)) {
    const title = el('h3', g.workshop === null ? 'Project' : (options.titles.get(g.workshop) ?? g.workshop));
    title.style.cssText = 'margin: 8px 0 4px; font-size: 13px;';
    const list = el('ul');
    for (const row of g.rows) {
      const li = el('li');
      const path = el('code', row.path || '(root)');
      const text = [`${row.severity === 'error' ? 'Problem' : 'Warning'}: ${row.label}. `, path, ` ${row.message}`];
      const fix = el('div');
      fix.style.cssText = 'font-size: 12px; opacity: 0.85; margin: 2px 0 6px;';
      fix.setAttribute('data-code', row.code);
      fix.append(`Fix: ${row.remedy} `, el('code', row.code), ' ', el('code', `docs/${row.doc}`));
      if (row.workshop === null) li.append(...text);
      else {
        const workshop = row.workshop;
        const b = el('button')                     ;
        b.type = 'button';
        b.style.cssText = 'all: inherit; cursor: pointer; text-align: left; text-decoration: underline;';
        b.setAttribute('data-severity', row.severity);
        b.setAttribute('data-workshop', workshop);
        b.setAttribute('data-focus', row.path);
        b.title = `Open ${options.titles.get(workshop) ?? workshop}, at ${row.label}`;
        b.append(...text);
        b.addEventListener('click', () => options.open(workshop, row.path));
        li.append(b);
      }
      li.append(fix);
      list.append(li);
    }
    host.append(title, list);
  }
}

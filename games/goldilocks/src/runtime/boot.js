// Turns a project into a running game. Shipped games use this without the studio.

import { MigrationError, migrate } from '../content/migrate.js';
import {                             isGenerated, validateProject } from '../content/project.js';
import { checkStrings, languageProblems } from '../content/strings.js';
import { checkTuning } from '../reveal/reveal.js';
import { rulebookOf } from '../rules/ruleset.js';
import { encounterSetup } from '../sim/encounters.js';
                                                 
import { VIEW_ORDER, viewNamed } from '../sim/view.js';
import {                loadWorld } from '../sim/load.js';
import { mapsOf } from '../sim/maps.js';
import { createGame } from '../sim/step.js';
import { applyStart } from './start.js';
import {                  bindArt, bindCreatureArt } from '../world/art.js';
import { generatorNames } from '../world/generators/index.js';

export class ProjectError extends Error {
           problems                    ;
  constructor(problems                    ) {
    super(`The project has ${problems.length} problem(s):\n` + problems.map(p => `  ${p.path || '(root)'}: ${p.message}`).join('\n'));
    this.name = 'ProjectError';
    this.problems = problems;
  }
}

/** What a project needs besides `project.json`: its map files, already read, because headless code cannot read files. */
                               
                          
                                                                                                                                                                                      
                                                          
                                                                                                                                                                                                                                                            
                                                       
 

let pageAtlases                                       = {};

/** The page's one hook: it decodes the atlases a project names once and every later boot (the studio's playtest included) uses them. */
export function setPageAtlases(atlases                                      )       {
  pageAtlases = atlases;
}

/** The images given to `setPageAtlases`, by file name, so a tool that draws tiles (the map workshop) can bind the same art. */
export const pageAtlasImages = ()                                       => pageAtlases;

/** The atlas file names a stored project's tilesets list, without repeats, so the caller can fetch and decode them. Empty for anything unreadable. */
export function atlasNames(stored         )           {
  const tilesets = typeof stored === 'object' && stored !== null ? (stored                          ).tilesets : undefined;
  const names = new Set        ();
  if (Array.isArray(tilesets)) for (const t of tilesets) {
    const file = typeof t === 'object' && t !== null ? (t                                  ).atlas?.file : undefined;
    if (typeof file === 'string') names.add(file);
  }
  return [...names];
}

/** The names of the map files a stored project lists, in order, so the caller can fetch them. Empty for a generated world or anything unreadable. */
export function mapNames(stored         )           {
  const world = typeof stored === 'object' && stored !== null ? (stored                       ).world : undefined;
  const maps = typeof world === 'object' && world !== null ? (world                      ).maps : undefined;
  return Array.isArray(maps) ? maps.filter((m)              => typeof m === 'string') : [];
}

/** The names `presentation` gives that no registered view has (the content layer checks the shape and bounds, never the names). */
export function viewProblems(project         )                                      {
  const p = project.presentation;
  if (!p) return [];
  const known = `the views are ${VIEW_ORDER.join(', ')}`;
  return [
    ...Object.keys(p.frames ?? {}).filter(name => viewNamed(name) === null).map(name => ({ path: `presentation.frames.${name}`, message: `no view is named '${name}'; ${known}` })),
    ...(p.startView !== undefined && viewNamed(p.startView) === null ? [{ path: 'presentation.startView', message: `no view is named '${p.startView}'; ${known}` }] : []),
  ];
}

export function bootProject(stored         , files               = { maps: {} })                                         {
  let value         ;
  try {
    value = migrate(stored);
  } catch (error) {
    if (error instanceof MigrationError) throw new ProjectError([{ path: 'format', message: error.message }]);
    throw error;
  }
  const problems = validateProject(value, generatorNames(), files.maps);
  if (problems.length > 0) throw new ProjectError(problems);
  const project = value           ;
  const stringProblems = files.strings ? checkStrings(project, files.maps, files.strings) : languageProblems(project);
  if (stringProblems.length > 0) throw new ProjectError(stringProblems);
  if (project.reveal) {
    const broken = checkTuning(project.reveal);
    if (broken.length > 0) throw new ProjectError(broken.map(message => ({ path: 'reveal', message })));
  }
  const unknownViews = viewProblems(project);
  if (unknownViews.length > 0) throw new ProjectError(unknownViews);
  const map = loadWorld(project, files.maps);
  const images = files.atlases ?? pageAtlases;
  if (!isGenerated(project.world)) {
    // Every map of the game gets the art of its own tileset, so a map reached by a warp draws like the start map.
    for (const { name, map: loaded } of mapsOf(map)) {
      const file = files.maps[name];
      const tileset = project.tilesets.find(t => typeof file === 'object' && file !== null && t.id === (file                         ).tileset);
      const image = tileset?.atlas ? images[tileset.atlas.file] : undefined;
      if (tileset?.atlas && image) {
        try {
          bindArt(loaded, tileset.atlas, image, project.player?.sprite);
        } catch (error) {
          throw new ProjectError([{ path: `tilesets[${project.tilesets.indexOf(tileset)}].atlas`, message: error instanceof Error ? error.message : String(error) }]);
        }
      }
    }
  }
  // Species with a sprite of their own: bound to every map, so a creature is drawn the same wherever the player stands.
  const speciesSprites = Object.fromEntries(project.species.flatMap(s => (s.sprite === undefined ? [] : [[s.id, s.sprite]         ])));
  if (Object.keys(speciesSprites).length > 0) {
    const atlases = project.tilesets.flatMap(t => (t.atlas && images[t.atlas.file] ? [{ spec: t.atlas, image: images[t.atlas.file]  }] : []));
    for (const { map: loaded } of mapsOf(map)) {
      try {
        bindCreatureArt(loaded, speciesSprites, atlases);
      } catch (error) {
        throw new ProjectError([{ path: 'species', message: error instanceof Error ? error.message : String(error) }]);
      }
    }
  }
  return { project, state: applyStart(createGame(map, project.reveal, encounterSetup(project), rulebookOf(project)), project) };
}

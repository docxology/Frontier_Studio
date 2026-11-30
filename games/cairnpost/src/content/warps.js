// The `warps` of a map file: tiles that lead to other maps. docs/PROJECT_FORMAT.md describes
// them. This module holds the stored shape and its check in isolation; that a target map is
// listed, and its tile is inside it and open, needs the whole project (src/content/warp-targets.ts).

/** Where a warp leads, as the map file states it. */
                                
                                          
                       
                                        
                     
                     
                                                                                
                                                        
 

/** A tile that leads to another map (or to another tile of this one). */
                          
                     
                     
                             
 

const FACING_WORDS = ['north', 'east', 'south', 'west'];
const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v         , min        , max        )          => Number.isInteger(v) && (v          ) >= min && (v          ) <= max;

/** Every problem in the shape of a map's `warps`, with a path such as `warps[0].to.x`. `width` and `height` are -1 when the map's own size is unusable. */
export function checkWarpShapes(list         , width        , height        , bad                                         )       {
  if (!Array.isArray(list)) return bad('warps', 'a list of warps is required when the field is present');
  const seen = new Set        ();
  list.forEach((w, i) => {
    const at = `warps[${i}]`;
    if (!isObject(w)) return bad(at, 'an object is required');
    for (const key of Object.keys(w)) if (!['x', 'y', 'to'].includes(key)) bad(`${at}.${key}`, 'not a field of a warp; a warp has x, y and to');
    if (width >= 0 && !isInt(w.x, 0, width - 1)) bad(`${at}.x`, `a tile column from 0 to ${width - 1} is required`);
    if (height >= 0 && !isInt(w.y, 0, height - 1)) bad(`${at}.y`, `a tile row from 0 to ${height - 1} is required`);
    if (isInt(w.x, 0, 254) && isInt(w.y, 0, 254)) {
      const tile = `${w.x},${w.y}`;
      if (seen.has(tile)) bad(at, `another warp already stands on the tile ${tile}; a tile leads to one place`);
      seen.add(tile);
    }
    const to = w.to;
    if (!isObject(to)) return bad(`${at}.to`, 'expected { "map": a map name, "x": a column, "y": a row, "facing": optional }');
    for (const key of Object.keys(to)) if (!['map', 'x', 'y', 'facing'].includes(key)) bad(`${at}.to.${key}`, 'not a field of a warp target; it has map, x, y and facing');
    if (typeof to.map !== 'string' || !/^[a-z][a-z0-9-]*$/.test(to.map)) bad(`${at}.to.map`, 'the lowercase name of a map the project lists is required');
    if (!isInt(to.x, 0, 254)) bad(`${at}.to.x`, 'a tile column from 0 to 254 is required');
    if (!isInt(to.y, 0, 254)) bad(`${at}.to.y`, 'a tile row from 0 to 254 is required');
    if (to.facing !== undefined && !FACING_WORDS.includes(to.facing          )) bad(`${at}.to.facing`, `one of ${FACING_WORDS.join(', ')}`);
  });
}

// The studio's accent colours. It starts gray and takes its colour from the open project:
// the hues of its regions, which a generated world lists in project.world.regions and an
// authored one in its map files. Pure, so it can be tested.

                           
                                                                                     
                          
                                                                                
                        
                                   
 

const GRAY = '#8d8f94';
const GRAY_RULE = '#34373f';
const tone = (hue        , light        ) => `hsl(${Math.round(hue)} 48% ${light}%)`;

const regionsOf = (holder         )            => {
  const regions = typeof holder === 'object' && holder !== null ? (holder                         ).regions : undefined;
  return Array.isArray(regions) ? regions : [];
};

export function regionHues(project         , maps                                    = {})           {
  const world = typeof project === 'object' && project !== null ? (project                       ).world : undefined;
  const hues           = [];
  for (const r of [...regionsOf(world), ...Object.values(maps).flatMap(regionsOf)]) {
    const hue = typeof r === 'object' && r !== null ? (r                     ).hue : undefined;
    if (typeof hue === 'number' && hue >= 0 && hue < 360 && !hues.includes(hue)) hues.push(hue);
  }
  return hues;
}

export function identityFor(project         , maps                                    = {})           {
  const hues = regionHues(project, maps);
  if (hues.length === 0) return { accent: GRAY, rule: GRAY_RULE, hues };
  const stops = hues.map((h, i) => `${tone(h, 58)} ${Math.round(((i + 1) / (hues.length + 1)) * 100)}%`);
  return { accent: tone(hues[0] , 62), rule: `linear-gradient(90deg, ${GRAY_RULE} 0%, ${stops.join(', ')}, ${GRAY_RULE} 100%)`, hues };
}

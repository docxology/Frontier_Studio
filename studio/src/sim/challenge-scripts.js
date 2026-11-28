// The scripts a challenger entity gets when the story is compiled: `challenge:<id>` says its
// `before` text and asks for the battle (and waits for it), `after:<id>` says its `after` text
// once the defeat flag is set. Both are put first among the entity's script cases, so talking
// to a challenger before the defeat challenges the player and afterwards only talks.

                                                            
                                                      

                    
                            
                                  
 

export const challengeScriptId = (entity        )         => `challenge:${entity}`;
export const afterScriptId = (entity        )         => `after:${entity}`;

/** Add the scripts of every challenger among `entities` to `scripts`, and their ids, first, to `cases`. */
export function compileChallengers(entities                      , scripts                          , cases                          )       {
  for (const e of entities) {
    const c = e.challenger;
    if (!c) continue;
    const lead = c.party[0] ;
    scripts[challengeScriptId(e.id)] = {
      when: { flag: c.flag, value: false },
      steps: [{ do: 'say', pages: [c.before] }, { do: 'battle', opponent: { species: lead.species, level: lead.level }, wait: true }],
    };
    scripts[afterScriptId(e.id)] = { when: { flag: c.flag, value: true }, steps: [{ do: 'say', pages: [c.after] }] };
    (cases[e.id] ??= []).unshift(challengeScriptId(e.id), afterScriptId(e.id));
  }
}

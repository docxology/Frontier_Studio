// Which game the page address names. Pure, so it can be tested in Node: `main.ts` reads the address, asks here, and draws
// the answer. The address is `?game=<id>`; with no `game` the index's default opens.

/** What `games/index.json` lists: the games the server knows, and the one that opens when the address names none. */
                            
                           
                                                                                                   
 

/** One game as a link to the studio opened on it. */
                           
                      
                         
                        
 

/** The address that opens the studio on game `id`. */
export const gameHref = (id        )         => `?game=${encodeURIComponent(id)}`;

/** The text a picker or a list shows for a game: its name, and its id beside it when they differ. */
export const gameLabel = (game                                                )         => (game.name === game.id ? game.id : `${game.name} (${game.id})`);

/** Every game of the index as a link. */
export const gameLinks = (index           )             => index.games.map(game => ({ id: game.id, label: gameLabel(game), href: gameHref(game.id) }));

                        
                                                                         
                                                                                                                     

/**
 * The game a page address (`window.location.search`) names. An id the index does not list is not an error to throw
 * but an answer: a plain sentence saying so, and the games there are as links.
 */
export function chooseGame(search        , index           )             {
  const id = new URLSearchParams(search).get('game') ?? index.default;
  const entry = index.games.find(g => g.id === id);
  if (entry) return { kind: 'game', id: entry.id, path: entry.path };
  const names = index.games.map(g => g.id);
  return { kind: 'unknown', id, message: `There is no game '${id}'. ${names.length === 0 ? 'No games are listed here.' : `The games here are: ${names.join(', ')}.`}`, links: gameLinks(index) };
}

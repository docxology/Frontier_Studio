// Which game the page address names. Pure, so it can be tested in Node: `main.ts` reads the address, asks here, and draws
// the answer. The address is `?game=<id>`; with no `game` the index's default opens.

/** What `games/index.json` lists: the games the server knows, and the one that opens when the address names none. */
export interface GameIndex {
  readonly default: string;
  readonly games: readonly { readonly id: string; readonly name: string; readonly path: string }[];
}

/** One game as a link to the studio opened on it. */
export interface GameLink {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

/** The address that opens the studio on game `id`. */
export const gameHref = (id: string): string => `?game=${encodeURIComponent(id)}`;

/** The text a picker or a list shows for a game: its name, and its id beside it when they differ. */
export const gameLabel = (game: { readonly id: string; readonly name: string }): string => (game.name === game.id ? game.id : `${game.name} (${game.id})`);

/** Every game of the index as a link. */
export const gameLinks = (index: GameIndex): GameLink[] => index.games.map(game => ({ id: game.id, label: gameLabel(game), href: gameHref(game.id) }));

export type GameChoice =
  | { readonly kind: 'game'; readonly id: string; readonly path: string }
  | { readonly kind: 'unknown'; readonly id: string; readonly message: string; readonly links: readonly GameLink[] };

/**
 * The game a page address (`window.location.search`) names. An id the index does not list is not an error to throw
 * but an answer: a plain sentence saying so, and the games there are as links.
 */
export function chooseGame(search: string, index: GameIndex): GameChoice {
  const id = new URLSearchParams(search).get('game') ?? index.default;
  const entry = index.games.find(g => g.id === id);
  if (entry) return { kind: 'game', id: entry.id, path: entry.path };
  const names = index.games.map(g => g.id);
  return { kind: 'unknown', id, message: `There is no game '${id}'. ${names.length === 0 ? 'No games are listed here.' : `The games here are: ${names.join(', ')}.`}`, links: gameLinks(index) };
}

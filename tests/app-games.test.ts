// Which game the page address names (src/app/games.ts), and the header rules of index.html that keep the studio's bar on one row.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chooseGame, gameHref, gameLabel, gameLinks, type GameIndex } from '../src/app/games.ts';

const index: GameIndex = {
  default: 'starter',
  games: [
    { id: 'starter', name: 'Starter Frontier', path: 'games/starter/' },
    { id: 'tickwood', name: 'tickwood', path: 'games/tickwood/' },
  ],
};

test('no game in the address opens the default, a listed id opens that game', () => {
  assert.deepEqual(chooseGame('', index), { kind: 'game', id: 'starter', path: 'games/starter/' });
  assert.deepEqual(chooseGame('?game=tickwood', index), { kind: 'game', id: 'tickwood', path: 'games/tickwood/' });
  assert.deepEqual(chooseGame('?other=1&game=tickwood', index), { kind: 'game', id: 'tickwood', path: 'games/tickwood/' });
});

test('an id that is not listed is an answer, not a throw: a plain sentence and every game as a link', () => {
  const choice = chooseGame('?game=nope', index);
  assert.equal(choice.kind, 'unknown');
  if (choice.kind !== 'unknown') return;
  assert.equal(choice.id, 'nope');
  assert.equal(choice.message, "There is no game 'nope'. The games here are: starter, tickwood.");
  assert.deepEqual(choice.links, [
    { id: 'starter', label: 'Starter Frontier (starter)', href: '?game=starter' },
    { id: 'tickwood', label: 'tickwood', href: '?game=tickwood' },
  ]);
  assert.deepEqual(choice.links, gameLinks(index));
  assert.equal(chooseGame('?game=', index).kind, 'unknown', 'an empty id is not a game either');
  const none = chooseGame('', { default: 'x', games: [] });
  assert.ok(none.kind === 'unknown' && /No games are listed here/.test(none.message));
});

test('links and labels escape what they carry', () => {
  assert.equal(gameHref('a b&c'), '?game=a%20b%26c');
  assert.equal(gameLabel({ id: 'a', name: 'a' }), 'a');
  assert.equal(gameLabel({ id: 'a', name: 'A game' }), 'A game (a)');
  const choice = chooseGame('?game=%3Cscript%3E', index);
  assert.ok(choice.kind === 'unknown' && choice.id === '<script>', 'the id is plain text; the page sets it with textContent');
});

test('the studio bar stays on one row down to 720 px and wraps on purpose below it (checked by measuring in a browser; this holds the rules)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /header \{[^}]*flex-wrap: nowrap/, 'one row by default');
  const wrapped = /@media \(max-width: 719px\) \{[^@]*header \{ flex-wrap: wrap; \}[^@]*header \.spacer \{ flex: 1 0 100%/.exec(html);
  assert.ok(wrapped, 'below 720 px the bar wraps, the spacer taking a line of its own');
  assert.doesNotMatch(html, /@media \(max-width: 7[2-9]\d\px\) \{[^}]*header/, 'nothing wraps the bar between 720 px and the wide layout');
  assert.match(html, /#project-name, #file-note \{[^}]*text-overflow: ellipsis/, 'what can be long gives way');
  assert.doesNotMatch(html, /#validation \{[^}]*text-overflow/, 'the validation count is never cut');
});

// The small launcher scripts and the plain-text note written beside game.html. They are
// fixed text (the game's name appears only in the note), so packaging stays deterministic.
// None of them downloads or installs anything: each looks for a browser already on the
// machine, opens game.html in its "app" window (no address bar) when it finds one that
// has that mode, and otherwise opens the file in whatever the system's default is.

const SIZE = '--window-size=960,640';

/** macOS: double-click in Finder. Looks for a Chromium-family browser in /Applications and ~/Applications. */
export const PLAY_MAC = `#!/bin/sh
# Opens the game in a browser window of its own, with no address bar, when Chrome, Edge,
# Brave or Chromium is installed; otherwise in your default browser.
cd "$(dirname "$0")" || exit 1
HERE=$(pwd)
ENCODED=$(printf '%s' "$HERE" | sed -e 's/%/%25/g' -e 's/ /%20/g' -e 's/#/%23/g' -e 's/?/%3F/g')
URL="file://$ENCODED/game.html"
for APP in "Google Chrome" "Microsoft Edge" "Brave Browser" "Chromium"; do
  for DIR in /Applications "$HOME/Applications"; do
    if [ -d "$DIR/$APP.app" ]; then
      exec open -na "$DIR/$APP.app" --args --app="$URL" ${SIZE}
    fi
  done
done
exec open "$URL"
`;

/** Linux and other Unix: run from a file manager or a terminal. */
export const PLAY_SH = `#!/bin/sh
# Opens the game in a browser window of its own, with no address bar, when Chrome, Chromium,
# Edge or Brave is installed; otherwise in your default browser.
cd "$(dirname "$0")" || exit 1
HERE=$(pwd)
ENCODED=$(printf '%s' "$HERE" | sed -e 's/%/%25/g' -e 's/ /%20/g' -e 's/#/%23/g' -e 's/?/%3F/g')
URL="file://$ENCODED/game.html"
for BROWSER in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge microsoft-edge-stable brave-browser; do
  if command -v "$BROWSER" >/dev/null 2>&1; then
    exec "$BROWSER" --app="$URL" ${SIZE}
  fi
done
if command -v xdg-open >/dev/null 2>&1; then
  exec xdg-open "$URL"
fi
echo "No browser was found. Open game.html in a browser yourself: $HERE/game.html" >&2
exit 1
`;

/** Windows batch file, written with CRLF line endings. */
export const PLAY_BAT = [
  '@echo off',
  'rem Opens the game in a browser window of its own, with no address bar, when Edge or Chrome',
  'rem is installed; otherwise in your default browser.',
  'setlocal',
  'set "HERE=%~dp0"',
  'set "URL=file:///%HERE:\\=/%game.html"',
  'for %%B in (',
  '  "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
  '  "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
  '  "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
  '  "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
  '  "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"',
  ') do (',
  '  if exist %%B (',
  `    start "" %%B --app="%URL%" ${SIZE}`,
  '    exit /b 0',
  '  )',
  ')',
  'start "" "%~dp0game.html"',
  '',
].join('\r\n');

/** README.txt for the folder; `name` is the game's name. */
export const readme = name => `${name || 'This game'} - desktop folder
${'='.repeat(`${name || 'This game'} - desktop folder`.length)}

What this is
  The game as one file, game.html, with the engine, the maps and the art inside it.
  Open it by double-clicking: it runs from your disk, offline, in a web browser.
  CREDITS.md and credits.json list who made what. LICENSE and NOTICE hold the Apache
  License 2.0 that covers the engine files in game.html. Keep all four with the game.

Ways to start it
  game.html     Double-click. Works in any current browser.
  play.command  macOS. Opens game.html in its own window when Chrome, Edge, Brave or
                Chromium is installed; otherwise in your default browser.
  play.sh       Linux and other Unix. The same, for Chrome, Chromium, Edge or Brave.
  play.bat      Windows. The same, for Edge or Chrome.
  serve.mjs     For people who have Node installed: run "node serve.mjs" in this folder,
                then open the address it prints. Serves only this folder, only to this
                computer.

What this is not
  It is not an installer and not a signed application. There is no browser inside it:
  it uses the one you already have. The first double-click of a .command or .sh file may
  ask you to allow it (macOS may need a right-click, Open); if a script will not run,
  open game.html directly. Nothing here has been tested on every browser and system.
`;

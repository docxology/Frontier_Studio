// The worker of the game tickwood, written by tools/site.mjs. It keeps exactly the files listed below, so the game starts with no
// connection after one visit. The version is a digest of those files: a new build of the site with any file changed is a new
// version, which fills a cache of its own, takes over, and deletes the old one. Nothing outside this folder is ever kept.
'use strict';
const GAME = "tickwood";
const VERSION = "f9d1fb82b37f5b33";
const PREFIX = "frontier:tickwood:";
const CACHE = PREFIX + VERSION;
const FILES = ["./","CREDITS.md","LICENSE","NOTICE","art/PROVENANCE.json","art/tickwood-tiles.png","credits.html","credits.json","icons/icon-192.png","icons/icon-512.png","index.html","manifest.webmanifest","maps/escapement.json","maps/eye-halls.json","maps/hollow.json","maps/plan-court.json","maps/shoulder-garden.json","project.json","src/audio/check.js","src/audio/engine.js","src/audio/hookup.js","src/audio/mapping.js","src/audio/reveal.js","src/audio/score.js","src/content/challenger.js","src/content/map.js","src/content/migrate.js","src/content/presentation.js","src/content/project.js","src/content/schema.js","src/content/script.js","src/content/strings.js","src/content/warp-targets.js","src/content/warps.js","src/core/color.js","src/core/math.js","src/core/music.js","src/core/palette.js","src/core/rng.js","src/core/textkeys.js","src/core/trig.js","src/gl/data.js","src/gl/shader.js","src/gl/switch.js","src/gl/topdown.js","src/gl/webgl.js","src/input/bindings.js","src/input/gamepad.js","src/input/interface.js","src/input/keyboard.js","src/input/merge.js","src/input/pointer.js","src/input/touch.js","src/player/keys-screen.js","src/player/language.js","src/player/main.js","src/player/page.js","src/player/pause.js","src/player/saves.js","src/player/settings-env.js","src/render/atlas.js","src/render/atmosphere.js","src/render/battle.js","src/render/battle3d.js","src/render/billboard.js","src/render/camera.js","src/render/chase.js","src/render/comfort.js","src/render/creature.js","src/render/entities.js","src/render/eye.js","src/render/figures.js","src/render/firstperson.js","src/render/font.js","src/render/frame.js","src/render/hud.js","src/render/lowwall.js","src/render/moments.js","src/render/prompt.js","src/render/relief.js","src/render/sample.js","src/render/sprite.js","src/render/staging.js","src/render/text.js","src/render/textures.js","src/render/topdown.js","src/render/transition.js","src/render/views.js","src/reveal/access.js","src/reveal/detail.js","src/reveal/metal.js","src/reveal/mist.js","src/reveal/moments.js","src/reveal/order.js","src/reveal/reveal.js","src/rules/battle-items.js","src/rules/battle.js","src/rules/capture.js","src/rules/creature.js","src/rules/elements.js","src/rules/growth.js","src/rules/items.js","src/rules/opponent.js","src/rules/party.js","src/rules/ruleset.js","src/runtime/boot.js","src/runtime/pause-env.js","src/runtime/start.js","src/runtime/storage.js","src/settings/store.js","src/sim/battle-bag.js","src/sim/battles.js","src/sim/capture.js","src/sim/challenge-scripts.js","src/sim/challengers.js","src/sim/deeds.js","src/sim/encounters.js","src/sim/events.js","src/sim/flags.js","src/sim/growth.js","src/sim/interact.js","src/sim/load.js","src/sim/maps.js","src/sim/menu-actions.js","src/sim/rest.js","src/sim/save.js","src/sim/script.js","src/sim/staging.js","src/sim/start.js","src/sim/state.js","src/sim/step.js","src/sim/view.js","src/sim/walk.js","src/sim/worldsave.js","src/ui/announce.js","src/ui/battle-session.js","src/ui/battle.js","src/ui/device.js","src/ui/dialogue.js","src/ui/growth.js","src/ui/look.js","src/ui/menu.js","src/ui/notices.js","src/ui/screens/bag.js","src/ui/screens/blob.js","src/ui/screens/index.js","src/ui/screens/journal.js","src/ui/screens/party.js","src/ui/screens/pause.js","src/ui/screens/save.js","src/ui/screens/settings.js","src/ui/screens/storage.js","src/ui/speech.js","src/ui/strings.js","src/web/atlasLoader.js","src/world/art.js","src/world/attunement.js","src/world/authored.js","src/world/deeds.js","src/world/encounters.js","src/world/entities.js","src/world/exploration.js","src/world/generate.js","src/world/generators/cave.js","src/world/generators/index.js","src/world/generators/islands.js","src/world/generators/shared.js","src/world/generators/town.js","src/world/heights.js","src/world/map.js","src/world/regions.js","src/world/sight.js","src/world/tiles.js","src/world/warps.js","strings/es.json","strings/fr.json"];

const scope = self.registration.scope;
const inScope = (url) => url.origin === new URL(scope).origin && url.href.startsWith(scope);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const requests = FILES.map((file) => new Request(new URL(file, scope), { cache: 'reload' }));
    for (const request of requests) if (!inScope(new URL(request.url))) throw new Error('the game ' + GAME + ' lists ' + request.url + ', which is outside its folder');
    const cache = await caches.open(CACHE);
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !inScope(new URL(request.url))) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(request, { ignoreSearch: true });
    return kept || fetch(request);
  })());
});

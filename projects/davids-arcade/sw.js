/* David's Arcade service worker — assembled package, cache-first for the room itself. */
var CACHE = 'davids-arcade-v28';
var PRECACHE = [
 "./",
 "index.html",
 "assets/davids-arcade-banner.jpg",
 "games/shardstorm.html",
 "games/bughunt.html",
 "games/pingball.html",
 "games/kiss-the-pocket.html",
 "games/air-hockey.html",
 "games/among-the-racks.html",
 "games/asteroids.html",
 "games/tron.html",
 "games/invaders.html",
 "games/defender.html",
 "games/paper-airplane.html",
 "games/primordial-soup.html",
 "games/robot-daemon-scroller.html",
 "games/pinball.html",
 "games/breakout.html",
 "games/tempest.html",
 "games/frogger.html",
 "games/ai-karts.html",
 "games/solitaire.html",
 "games/gin-rummy.html",
 "games/tarot.html",
 "games/bulletin-board.html",
 "games/crossroads.html",
 "games/infinity-complex.html",
 "games/wandering-hub.html",
 "games/gravity-golf.html",
 "games/assets/arcade-banner.webp",
 "games/assets/complex.webp",
 "games/assets/cosmic.webp",
 "games/assets/crossroads-station.webp",
 "games/assets/deepsea.webp",
 "games/assets/haunted.webp",
 "games/assets/hub-valley.webp",
 "games/assets/western.webp"
];
self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(PRECACHE); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ return k === CACHE ? null : caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e){
  if(e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(function(hit){
    if(hit) return hit;
    return fetch(e.request).then(function(res){
      var copy = res.clone();
      caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
      return res;
    });
  }));
});

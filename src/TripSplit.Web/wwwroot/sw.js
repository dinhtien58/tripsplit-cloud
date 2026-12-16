"use strict";
const VERSION = 'tripsplit-shell-v5';
// The new review UI remains a public asset; draft API responses never enter this cache.
const PUBLIC = ['/', '/index.html', '/styles.css', '/app.js', '/budget.js', '/itinerary.js', '/import.js', '/travel.js', '/pwa.js', '/offline.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png'];
PUBLIC.push('/maps.js');
PUBLIC.push('/plan-review.js');
PUBLIC.push('/sync.js');
self.addEventListener('install', event => event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(PUBLIC))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tripsplit-') && k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message', event=>{if(event.data==='ACTIVATE_UPDATE')self.skipWaiting();});
self.addEventListener('fetch', event=>{
  const url=new URL(event.request.url);
  // Exact allowlist. Authenticated APIs, downloads, third-party maps and mutations never enter a cache.
  if(event.request.method!=='GET' || url.origin!==self.location.origin || url.search || !PUBLIC.includes(url.pathname))return;
  event.respondWith(fetch(event.request).catch(async()=>await caches.match(event.request) || await caches.match('/offline.html')));
});

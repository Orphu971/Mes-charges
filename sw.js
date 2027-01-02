// Garde l'application disponible sans connexion. Changer le numéro à chaque mise à jour.
// Les autres applications du même site ont leurs propres caches : on ne touche qu'aux nôtres.
const PREFIXE = 'mes-charges-';
const CACHE = `${PREFIXE}v5`;
const FICHIERS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/outils.js', 'js/confort.js', 'js/ui.js', 'js/logique.js', 'js/stockage.js',
  'polices/bricolage-grotesque-latin-wght-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((c) => c.startsWith(PREFIXE) && c !== CACHE).map((c) => caches.delete(c))))
    .then(() => self.clients.claim()));
});

// Copie locale d'abord : l'application s'ouvre aussitôt, même si la connexion est mauvaise.
// Une mise à jour arrive quand CACHE change de numéro.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((garde) => garde ?? fetch(e.request)));
});

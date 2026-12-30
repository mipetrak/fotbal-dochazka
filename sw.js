// Umožňuje otevřít docházku bez signálu. Data aplikace (záznamy, soupisky) tu nejsou.
const CACHE = 'dochazka-v1';
const FILES = ['./', 'manifest.json', 'icon-192.png', 'icon-512.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const PAGE_TIMEOUT = 4000;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(FILES.map(f => new Request(f, {cache: 'no-cache'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('dochazka-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return; // odesílání do Sheets jde vždy přímo
  const url = new URL(request.url);
  if (request.mode === 'navigate') event.respondWith(page(event));
  else if (url.origin === location.origin || FONT_HOSTS.includes(url.hostname)) event.respondWith(asset(event));
});

// Stránka: nejdřív síť, aby se nová verze projevila hned. Bez signálu uložená kopie.
async function page(event) {
  const cache = await caches.open(CACHE);
  const network = fetch(event.request.url, {cache: 'no-cache'}).then(async res => {
    if (res.ok) await cache.put('./', res.clone());
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  const timeout = new Promise(resolve => setTimeout(resolve, PAGE_TIMEOUT));
  const res = await Promise.race([network, timeout]).catch(() => null);
  if (res && res.ok) return res;
  return await cache.match('./') || network;
}

// Ikony a písma: uložená kopie, na pozadí se obnoví
async function asset(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(event.request);
  const network = fetch(event.request).then(async res => {
    if (res.ok || res.type === 'opaque') await cache.put(event.request, res.clone());
    return res;
  });
  if (!cached) return network;
  event.waitUntil(network.catch(() => {}));
  return cached;
}

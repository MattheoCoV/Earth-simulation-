/**
 * Le jeu sans réseau. La construction du site complète ce fichier (voir vite.config.ts) :
 * la liste de tous les fichiers, et une version qui change dès que l'un d'eux change.
 *
 * Une version du site se garde en entier, ou pas du tout. On n'en change que lorsque plus aucune page
 * n'utilise l'ancienne : une page ouverte ne perd jamais un morceau qu'elle n'a pas encore chargé.
 */
const SITE = 'site-__VERSION__';
/** Les planètes toutes prêtes : lourdes, elles ne se gardent que si on les ouvre, et survivent aux versions. */
const PLANETS = 'planetes';
const FILES = __FILES__;
const KNOWN_PLANETS = __PLANETS__;
/** Sur un réseau trop lent, on ouvre la version gardée. */
const PATIENCE_MS = 4000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SITE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((all) => Promise.all(all.filter((k) => k.startsWith('site-') && k !== SITE).map((k) => caches.delete(k))))
      // Une planète remplacée par une autre ne sert plus à personne.
      .then(() => caches.open(PLANETS))
      .then(async (c) => Promise.all((await c.keys()).filter((r) => !KNOWN_PLANETS.some((f) => r.url.endsWith(f))).map((r) => c.delete(r))))
      .then(() => self.clients.claim()),
  );
});

/** La page : la plus récente si le réseau répond, sinon celle qu'on a gardée. */
async function page(request) {
  const site = await caches.open(SITE);
  // Le jeu a deux pages : la planète, et le mode Conquête (conquete.html).
  const kept = (await site.match(request, { ignoreSearch: true, ignoreVary: true })) ?? (await site.match('./', { ignoreVary: true }));
  const late = new Promise((ok) => setTimeout(ok, kept ? PATIENCE_MS : 60000));
  const fresh = await Promise.race([fetch(request).catch(() => undefined), late]);
  return fresh?.ok ? fresh : (kept ?? fresh ?? Response.error());
}

async function planet(request) {
  const c = await caches.open(PLANETS);
  const kept = await c.match(request, { ignoreSearch: true, ignoreVary: true });
  if (kept) return kept;
  const fresh = await fetch(request);
  if (fresh.ok) await c.put(request, fresh.clone()).catch(() => undefined);
  return fresh;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  // Le reste (l'IA locale, par exemple) ne nous regarde pas.
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') e.respondWith(page(request));
  else if (url.pathname.endsWith('.planete')) e.respondWith(planet(request));
  else e.respondWith(caches.open(SITE).then((c) => c.match(request, { ignoreVary: true })).then((kept) => kept ?? fetch(request)));
});

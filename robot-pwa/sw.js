/* Service Worker בסיסי - שמירת קבצי האפליקציה ב-Cache
   לאחר כל שינוי בקבצים: העלה את VERSION כדי שהדפדפן ימשוך גרסה חדשה. */

const VERSION   = 'v3';
const SHELL     = 'robot-shell-' + VERSION;   // קבצי האפליקציה
const RUNTIME   = 'robot-cdn-'   + VERSION;   // Three.js מה-CDN

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './robot.glb',
  './icon-192.png',
  './icon-512.png',
];

// כתובות CDN שמותר לשמור בזיכרון המטמון
const CDN_HOSTS = ['unpkg.com', 'cdn.jsdelivr.net'];

/* ---------- התקנה: שמירת קבצי האפליקציה ---------- */
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // addAll נכשל כולו אם קובץ אחד חסר - לכן שומרים אחד-אחד
    await Promise.all(SHELL_FILES.map(async url => {
      try { await cache.add(new Request(url, { cache: 'reload' })); }
      catch (err) { console.warn('[sw] לא נשמר:', url, err); }
    }));
    self.skipWaiting();
  })());
});

/* ---------- הפעלה: ניקוי גרסאות ישנות ---------- */
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(k => k !== SHELL && k !== RUNTIME).map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

/* ---------- שליפה ---------- */
self.addEventListener('fetch', event => {
  const req = event.request;

  // רק GET נשמר במטמון. בקשות ה-POST ל-Worker עוברות ישירות לרשת.
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // ניווט: קודם רשת, ואם אין - index.html מהמטמון
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(SHELL);
        cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (_) {
        return (await caches.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  // Three.js מה-CDN: מהמטמון מיד, ורענון ברקע
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith((async () => {
      const cache  = await caches.open(RUNTIME);
      const cached = await cache.match(req);
      const network = fetch(req).then(res => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => null);
      return cached || (await network) || Response.error();
    })());
    return;
  }

  // קבצים של האפליקציה: מהמטמון מיד (גם אופליין), ורענון ברקע.
  // כך החלפת robot.glb או icon נתפסת בטעינה הבאה, בלי להעלות VERSION.
  if (url.origin === location.origin) {
    event.respondWith((async () => {
      const cache  = await caches.open(SHELL);
      const cached = await cache.match(req);
      const network = fetch(req).then(res => {
        if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      }).catch(() => null);

      if (cached) {
        event.waitUntil(network);   // הרענון ממשיך גם אחרי שהתשובה נשלחה
        return cached;
      }
      return (await network) || Response.error();
    })());
  }
});

/* ---------- עדכון מיידי מהדף ---------- */
self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

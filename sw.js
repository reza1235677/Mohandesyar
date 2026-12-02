/* مهندسیار — سرویس‌ورکر آفلاین | نسخهٔ my-v20 */
   کش کردن پوستهٔ برنامه شامل فایل‌های هش‌دار JS/CSS که از index.html استخراج می‌شوند */
const VERSION = 'my-v20';
const SCOPE = self.registration.scope;
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './fonts/Vazirmatn-Regular.woff2',
  './fonts/Vazirmatn-Medium.woff2',
  './fonts/Vazirmatn-Bold.woff2',
];

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

async function addSafe(cache, url) {
  try {
    const abs = new URL(url, SCOPE).href;
    const res = await fetch(new Request(abs, { cache: 'reload' }));
    if (res && (res.ok || res.type === 'opaque')) await cache.put(abs, res);
  } catch (e) { /* یک فایل نباشد، بقیه کش می‌شوند */ }
}

/* پوستهٔ برنامه: فایل‌های ثابت + هر JS/CSS که index.html به آن اشاره دارد */
async function precache() {
  const cache = await caches.open(VERSION);
  await Promise.all(CORE.map((u) => addSafe(cache, u)));
  try {
    const indexUrl = new URL('./index.html', SCOPE).href;
    const res = await fetch(new Request(indexUrl, { cache: 'reload' }));
    if (res && res.ok) {
      const html = await res.text();
      const assets = [];
      const re = /(?:src|href)\s*=\s*["']([^"']+\.(?:js|css))(?:\?[^"']*)?["']/gi;
      let m;
      while ((m = re.exec(html))) assets.push(m[1]);
      await Promise.all(assets.map((u) => addSafe(cache, u)));
      await cache.put(indexUrl, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
    }
  } catch (e) { /* آفلاین نصب شد؛ بعداً از شبکه پر می‌شود */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;background:#0f172a;color:#e2e8f0;padding:2rem;text-align:center"><h2>مهندسیار</h2><p>نسخهٔ آفلاین هنوز کامل ذخیره نشده است.</p><p>یک بار با اینترنت برنامه را باز کنید و چند ثانیه صبر کنید، سپس دوباره امتحان کنید.</p></body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

async function handleNavigate(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await withTimeout(fetch(req), 4000);
    if (res && res.ok) {
      const copy = res.clone();
      cache.put(new URL('./index.html', SCOPE).href, copy).catch(() => {});
      return res;
    }
    throw new Error('bad response');
  } catch (e) {
    const cached =
      (await cache.match(new URL('./index.html', SCOPE).href)) ||
      (await cache.match(new URL('./', SCOPE).href)) ||
      (await caches.match(req));
    return cached || offlinePage();
  }
}

async function handleAsset(req) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.status === 200 && (res.type === 'basic' || res.type === 'default')) {
      const copy = res.clone();
      cache.put(req, copy).catch(() => {});
    }
    return res;
  } catch (e) {
    const fallback = await cache.match(req, { ignoreSearch: true });
    return fallback || new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') { event.respondWith(handleNavigate(req)); return; }
  event.respondWith(handleAsset(req));
});

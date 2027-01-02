/* 丈量大師 Service Worker：讓工地沒訊號也能開啟 App。
 * - 自家檔案（index.html 等）：網路優先，失敗才用快取 → 有網路時永遠拿到最新版。
 * - CDN 函式庫（jsPDF、three.js、字型）：快取優先 → 下載一次後離線可用。
 * 改版時把 VERSION +1，舊快取會在 activate 時清掉。 */
const VERSION = 'v43';
/* 無線電大師（./radio/）和這裡同一個網域，快取是共用的：各自用不同的字首，只清自己的（tools/build-radio.js 會換掉這一行） */
const PRE = '';
const CORE = `${PRE}core-${VERSION}`;
const CDN = `${PRE}cdn-${VERSION}`;
const CORE_FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
const CDN_WARM = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
];
const CDN_HOSTS = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

/* CDN 預熱：工地訊號差時第一次常失敗，失敗就等 2/4/8 秒重試（最多 4 次），
 * 仍失敗就放棄——下次打開 App，或用到 PDF／3D 時（fetch 事件）會再補。逐一下載，不併發，避免瞬間塞爆弱網路。
 * 不可以放進 activate 的 waitUntil：還沒啟用完，瀏覽器會把「打開 App」也擋著。v30 以前就是這樣，剛更新完在訊號差的地方重開，畫面會空白到下載完。
 * 一次最多等 1 分鐘：連上了卻一直沒有回應的網路不會自己結束，還在等的時候下一版接不了手。 */
async function warmCDN() {
  const c = await caches.open(CDN);
  for (const u of CDN_WARM) {
    if (await c.match(u)) continue;
    for (let attempt = 0; attempt < 4; attempt++) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000);
      try { const r = await fetch(u, { mode: 'cors', signal: ctl.signal }); if (r.ok) { await c.put(u, r); break; } if (r.status < 500 && r.status !== 429) break; } catch (err) {} finally { clearTimeout(t); }
      if (attempt < 3) await new Promise(res => setTimeout(res, 2000 * 2 ** attempt)); // backoff 2/4/8 秒
    }
  }
}

/* 在背景下載；同時只跑一個 */
let warming = null;
const warm = () => warming || (warming = warmCDN().catch(() => {}).finally(() => { warming = null; }));

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    await (await caches.open(CORE)).addAll(CORE_FILES);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    /* 上一版下載過的元件先搬過來再清（網址帶版本號，內容不會變）：剛更新完就到沒訊號的現場，PDF 和 3D 一樣能用 */
    try {
      const c = await caches.open(CDN);
      for (const u of CDN_WARM) { const r = await caches.match(u); if (r && r.ok) await c.put(u, r); }
    } catch (err) {} // 空間不夠就算了，下面會再下載；舊快取一樣要清
    for (const k of await caches.keys()) if ((k.startsWith(`${PRE}core-`) || k.startsWith(`${PRE}cdn-`)) && k !== CORE && k !== CDN) await caches.delete(k);
    await self.clients.claim();
    warm(); // 接手以後才在背景下載，這裡不等它
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (CDN_HOSTS.includes(url.hostname)) {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok || r.type === 'opaque') (await caches.open(CDN)).put(req, r.clone());
      return r;
    })());
    return;
  }
  if (url.origin !== location.origin) return;
  /* ./radio/ 是另一個 App，有自己的 Service Worker：這裡不代管，否則離線時會拿丈量大師的畫面頂替 */
  if (!PRE && url.pathname.startsWith(new URL('./radio/', self.registration.scope).pathname)) return;
  /* 地形檔由 radio/cover.js 自己存（內容不會變、換版也不用重抓）：這裡再存一次就多佔一份空間，換版時還會丟掉 */
  if (url.pathname.includes('/geo/')) return;
  if (req.mode === 'navigate') e.waitUntil(warm()); // 上次沒下載完的，每次打開 App 再補；不會拖慢畫面
  e.respondWith((async () => {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 4000); // 訊號差時 4 秒就改用快取，不讓畫面空白等待
      const r = await fetch(req, { signal: ctl.signal });
      clearTimeout(t);
      if (r.ok) (await caches.open(CORE)).put(req, r.clone());
      return r;
    } catch (err) {
      return (await caches.match(req)) || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error());
    }
  })());
});

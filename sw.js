/* 금천 사역서재 — 서비스 워커
 * 앱 껍데기(HTML·CSS·JS·아이콘)만 캐시한다.
 * 서재 목록·책 본문·악보·AI 응답은 구글 드라이브/제미나이에서 매번 새로 받으므로
 * 여기 저장하지 않는다(로그인한 계정의 자료는 기기에 남기지 않는 것이 원칙).
 */
const VERSION = 'seojae-v5';
const SHELL = [
  './',
  './index.html',
  './config.js',
  './js/auth.js',
  './js/data.js',
  './js/ai.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './offline.html'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k.indexOf('seojae') === 0).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isShell(url) {
  return url.origin === self.location.origin;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!isShell(url)) return;                       // 구글 API 요청은 손대지 않는다

  // 화면(HTML)은 네트워크 우선 — 새 판이 올라오면 바로 보이게
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./offline.html')))
    );
    return;
  }

  // 정적 파일은 캐시 먼저, 뒤에서 조용히 갱신
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});

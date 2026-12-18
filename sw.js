/* 금천 사역서재 — 서비스 워커
 * 앱 껍데기(HTML·CSS·JS·아이콘·PDF 뷰어 엔진)만 캐시한다.
 * 서재 목록·책 본문·악보·원본 PDF 바이트·AI 응답은 구글 드라이브/제미나이에서 매번 새로 받으므로
 * 여기 저장하지 않는다(로그인한 계정의 자료는 기기에 남기지 않는 것이 원칙).
 *
 * 판을 올릴 때는 반드시 VERSION을 올린다. 설치가 끝나면 skipWaiting()으로
 * 새 워커를 바로 활성화하고(클라이언트는 index.html의 controllerchange에서 한 번 새로고침),
 * activate에서 옛 캐시를 지우고 clients.claim()으로 열린 화면을 즉시 넘겨받는다.
 */
const VERSION = 'seojae-v7';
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
  './offline.html',
  './vendor/pdfjs/pdf.min.js',
  './vendor/pdfjs/pdf.worker.min.js',
  './vendor/pdfjs/cmaps/Adobe-Korea1-0.bcmap',
  './vendor/pdfjs/cmaps/Adobe-Korea1-1.bcmap',
  './vendor/pdfjs/cmaps/Adobe-Korea1-2.bcmap',
  './vendor/pdfjs/cmaps/Adobe-Korea1-UCS2.bcmap',
  './vendor/pdfjs/cmaps/KSC-EUC-H.bcmap',
  './vendor/pdfjs/cmaps/KSC-EUC-V.bcmap',
  './vendor/pdfjs/cmaps/KSC-H.bcmap',
  './vendor/pdfjs/cmaps/KSC-Johab-H.bcmap',
  './vendor/pdfjs/cmaps/KSC-Johab-V.bcmap',
  './vendor/pdfjs/cmaps/KSC-V.bcmap',
  './vendor/pdfjs/cmaps/KSCms-UHC-H.bcmap',
  './vendor/pdfjs/cmaps/KSCms-UHC-HW-H.bcmap',
  './vendor/pdfjs/cmaps/KSCms-UHC-HW-V.bcmap',
  './vendor/pdfjs/cmaps/KSCms-UHC-V.bcmap',
  './vendor/pdfjs/cmaps/KSCpc-EUC-H.bcmap',
  './vendor/pdfjs/cmaps/KSCpc-EUC-V.bcmap',
  './vendor/pdfjs/cmaps/UniKS-UCS2-H.bcmap',
  './vendor/pdfjs/cmaps/UniKS-UCS2-V.bcmap',
  './vendor/pdfjs/cmaps/UniKS-UTF16-H.bcmap',
  './vendor/pdfjs/cmaps/UniKS-UTF16-V.bcmap',
  './vendor/pdfjs/cmaps/UniKS-UTF32-H.bcmap',
  './vendor/pdfjs/cmaps/UniKS-UTF32-V.bcmap',
  './vendor/pdfjs/cmaps/UniKS-UTF8-H.bcmap',
  './vendor/pdfjs/cmaps/UniKS-UTF8-V.bcmap',
  './vendor/pdfjs/standard_fonts/FoxitDingbats.pfb',
  './vendor/pdfjs/standard_fonts/FoxitFixed.pfb',
  './vendor/pdfjs/standard_fonts/FoxitFixedBold.pfb',
  './vendor/pdfjs/standard_fonts/FoxitFixedBoldItalic.pfb',
  './vendor/pdfjs/standard_fonts/FoxitFixedItalic.pfb',
  './vendor/pdfjs/standard_fonts/FoxitSerif.pfb',
  './vendor/pdfjs/standard_fonts/FoxitSerifBold.pfb',
  './vendor/pdfjs/standard_fonts/FoxitSerifBoldItalic.pfb',
  './vendor/pdfjs/standard_fonts/FoxitSerifItalic.pfb',
  './vendor/pdfjs/standard_fonts/FoxitSymbol.pfb',
  './vendor/pdfjs/standard_fonts/LiberationSans-Bold.ttf',
  './vendor/pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf',
  './vendor/pdfjs/standard_fonts/LiberationSans-Italic.ttf',
  './vendor/pdfjs/standard_fonts/LiberationSans-Regular.ttf'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k !== VERSION && k !== 'seojae-scores' && k.indexOf('seojae-v') === 0)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 페이지가 새 판에게 바로 넘어가 달라고 요청할 때
self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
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

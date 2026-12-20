/* 교회 사역 서재 — 서비스 워커
 * 앱 껍데기(HTML·CSS·JS·아이콘·PDF 뷰어 엔진)만 캐시한다.
 * 서재 목록·책 본문·성경 본문·원본 PDF 바이트는 구글 드라이브에서 매번 새로 받으므로
 * 여기 저장하지 않는다(로그인한 계정의 자료는 기기에 남기지 않는 것이 원칙).
 *
 * 판을 올릴 때는 반드시 VERSION과 index.html의 ?v= 번호를 함께 올린다.
 * - install: 모든 껍데기를 HTTP 캐시를 건너뛰고(cache: 'reload') 새로 받아 캐시한 뒤
 *   skipWaiting()으로 새 워커를 바로 활성화한다.
 * - activate: 옛 판 캐시를 지우고 clients.claim()으로 열린 화면을 즉시 넘겨받는다.
 * - index.html: controllerchange가 오면 한 번 새로고침해 새 판을 바로 보여 준다.
 */
const VERSION = 'seojae-v35';
// v35 (2026-12-20): 성경·원어 탭을 독립 앱 「나의성경」(my-bible)으로 분리 — 디지털 서재 967권 전용
// v34 (2026-12-20): 디지털 서재 목록에서 만화·특강(5권) 제외 (967권)
// v33 (2026-12-20): 디지털 서재 목록에서 찬양·악보 자료(14권) 제외 (찬양 서재로 완전 분리)
// v32 (2026-12-20): 오른쪽 아래 최상단 이동(↑) 버튼 — 메인·리더 스크롤 시 표시
// v31 (2026-12-20): 성경 기능 모음 바텀시트(8기능) · 이전/다음 장 바 · 좌우 스와이프
// v30 (2026-12-20): 🎵 찬양 서재 탭 제거 — 📚 디지털 서재 · 📖 성경·원어 2개 탭
// v29: 현대인의성경·우리말성경 역본 추가
const SHELL = [
  './',
  './index.html',
  './config.js?v=35',
  './js/auth.js?v=35',
  './js/data.js?v=35',
  './js/app.js?v=35',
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
      .then((c) => Promise.all(SHELL.map((u) =>
        fetch(new Request(u, { cache: 'reload' }))
          .then((res) => { if (!res.ok) throw new Error('shell ' + u + ' ' + res.status); return c.put(u, res); })
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k !== VERSION && k.indexOf('seojae-') === 0)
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

  // 화면(HTML)은 네트워크 우선 — HTTP 캐시도 건너뛰어 새 판 HTML을 바로 받는다
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0) {
    e.respondWith(
      fetch(req.url, { cache: 'no-store', credentials: 'same-origin' })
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

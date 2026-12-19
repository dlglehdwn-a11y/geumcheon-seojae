/* 금천 사역서재 — 📖 성경·원어 탭 (v21)
 *  - 성경 본문 역본 6종: 개역개정(기본 최우선) · 표준새번역 · 현대어성경 · 현대인의성경 · 우리말성경 — 드라이브 비공개 / 개역한글 — 내장(공개 도메인)
 *  - 상단 역본 배지 → 역본 선택(6종 자유 전환). 기본 최우선은 개역개정.
 *  - 절 클릭: 선택 하이라이트 + 컴팩트 하단 액션 시트(형광펜 6색·지우개 / 북마크·복사·노트 / 역본비교·원어사전·취소)
 *  - 역본비교: 개역개정 · 표준새번역 · 현대어성경 · 현대인의성경 · 우리말성경 · 개역한글을 한 화면에 비교·복사(불러온 역본만 본문, 나머지는 상태 안내)
 *  - 절 원어 분해: STEPBible TAHOT(히브리어 구약)·TAGNT(헬라어 신약) — CC BY 4.0
 *  - 스트롱 원어사전: OpenScriptures Strong's(CC BY-SA) + STEPBible(CC BY 4.0) + 한국어 뜻·한글 음역
 *  - 목차 검색: 책(3열) · 장 · 절 + 초성 키패드
 */
(function () {
  'use strict';
  var S = (window.SEOJAE = window.SEOJAE || {});
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function LSget(k, d) { try { var v = localStorage.getItem('seojae.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function LSset(k, v) { try { localStorage.setItem('seojae.' + k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var toastT;
  function toast(msg) { var t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 1900); }

  var DATA = './data/';
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function choseong(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO[Math.floor((c - 0xAC00) / 588)];
      else if (c < 0x3131) out += str[i];
    }
    return out;
  }
  function normQ(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').replace(/\s+/g, '');
  }
  function isHat(s) { return /^[ㄱ-ㅎ]+$/.test(s); }

  // ── 역본 6종 ──────────────────────────────────────────────
  //  gkj(개역개정·기본 최우선) · rnksv(표준새번역) · modern(현대어성경) · klb(현대인의성경) · kb(우리말성경) — 드라이브 비공개(로그인 후)
  //  krv(개역한글) — 앱에 내장(공개 도메인)
  var VER_ORDER = ['gkj', 'rnksv', 'modern', 'klb', 'kb', 'krv'];
  var VERS = {
    gkj:    { label: '개역개정',   note: '드라이브 · 최우선', api: 'bibleKrv',    short: '개역개정' },
    rnksv:  { label: '표준새번역', note: '드라이브 · 비공개', api: 'bibleRnksv',  short: '표준새번역' },
    modern: { label: '현대어성경', note: '드라이브 · 비공개', api: 'bibleModern', short: '현대어성경' },
    klb:    { label: '현대인의성경', note: '드라이브 · 비공개', api: 'bibleKlb',    short: '현대인의성경' },
    kb:     { label: '우리말성경', note: '드라이브 · 비공개', api: 'bibleKb',     short: '우리말성경' },
    krv:    { label: '개역한글',   note: '내장 · 공개 도메인', api: null,          short: '개역한글' }
  };
  function newVerState() { return { state: 'idle', data: null, p: null }; }

  var B = {
    meta: null, metaP: null,
    strong: null, smap: null, strongP: null, sidx: null,
    morph: null, morphP: null,
    vs: { gkj: newVerState(), rnksv: newVerState(), modern: newVerState(), klb: newVerState(), kb: newVerState() },
    book: LSget('bib.book', 'Act'), ch: +LSget('bib.ch', 1) || 1,
    ver: (function () { var v = LSget('bib.ver', 'gkj'); return VERS[v] ? v : 'gkj'; })(),
    q: '', results: null,
    cache: {},               // code -> {orig, krv, origP, krvP}
    bm: LSget('bibbm', {}) || {},
    hl: LSget('bibhl', {}) || {},       // code ch:v -> 색 이름(pink…purple)
    notes: LSget('bibnote', {}) || {},  // code ch:v -> 메모 글
    hist: LSget('bibhist', []) || [],   // 최근 읽은 책·장 [{b,c,at}]
    fontSize: Math.max(12, Math.min(26, +LSget('bib.font', 16) || 16)),
    started: false
  };
  var VS = { code: '', ch: 1, v: 1, sel: 0, all: [], tcount: 0 };
  var SD = { id: '' };
  var T = { book: '', ch: 1, filter: '' };
  var ACT = { code: '', ch: 1, v: 1, open: false };
  var CMP = { code: '', ch: 1, v: 1 };
  var NOTE = { code: '', ch: 1, v: 1 };
  var HL_KO = { pink: '분홍', orange: '주황', yellow: '노랑', green: '초록', blue: '파랑', purple: '보라' };

  function fetchJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function ensureMeta() {
    if (B.meta) return Promise.resolve(B.meta);
    if (B.metaP) return B.metaP;
    B.metaP = fetchJSON(DATA + 'meta.json').then(function (m) { B.meta = m; return m; });
    return B.metaP;
  }
  function ensureStrong() {
    if (B.strong) return Promise.resolve(B.strong);
    if (B.strongP) return B.strongP;
    B.strongP = fetchJSON(DATA + 'strongs.json').then(function (arr) {
      B.strong = arr;
      var m = {}, ix = [];
      for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        m[r[0]] = r;
        ix.push({ r: r, id: r[0].toLowerCase(), ln: normQ(r[1]), tl: String(r[2] || '').toLowerCase(), pr: String(r[3] || ''),
          pos: String(r[5] || ''), kol: String(r[6] || ''), kw: (r[7] || []).join('|'), en: String(r[8] || '').toLowerCase() });
      }
      B.smap = m; B.sidx = ix;
      return arr;
    }).catch(function (e) { B.strongP = null; throw e; });
    return B.strongP;
  }
  function ensureMorph() {
    if (B.morph) return Promise.resolve(B.morph);
    if (B.morphP) return B.morphP;
    B.morphP = fetchJSON(DATA + 'morph-ko.json').then(function (m) { B.morph = m; return m; })
      .catch(function (e) { B.morphP = null; throw e; });
    return B.morphP;
  }
  function bookOf(code) {
    if (!B.meta) return null;
    for (var i = 0; i < B.meta.books.length; i++) if (B.meta.books[i].id === code) return B.meta.books[i];
    return null;
  }
  function bookIdx(code) {
    if (!B.meta) return -1;
    for (var i = 0; i < B.meta.books.length; i++) if (B.meta.books[i].id === code) return i;
    return -1;
  }
  function loadBook(code) {
    var c = B.cache[code] || (B.cache[code] = { orig: null, krv: null, origP: null, krvP: null });
    if (!c.origP) c.origP = fetchJSON(DATA + 'orig/' + code + '.json').then(function (o) { c.orig = o; return o; }).catch(function (e) { c.origP = null; throw e; });
    if (!c.krvP) c.krvP = fetchJSON(DATA + 'krv/' + code + '.json').then(function (o) { c.krv = o; return o; }).catch(function (e) { c.krvP = null; throw e; });
    return Promise.all([c.origP, c.krvP]).then(function (a) { return { orig: a[0], krv: a[1] }; });
  }

  // ── 개역개정(드라이브 비공개 파일) ─────────────────
  function resolveBookKey(k) {
    if (!B.meta) return null;
    k = String(k || '').trim(); if (!k) return null;
    var bs = B.meta.books, i, b, kk = k.replace(/\s+/g, '');
    for (i = 0; i < bs.length; i++) { b = bs[i]; if (b.id === k || b.ko === k || b.ab === k || b.en === k) return b.id; }
    for (i = 0; i < bs.length; i++) { b = bs[i]; if (b.ko.replace(/\s+/g, '') === kk || b.ab === kk) return b.id; }
    for (i = 0; i < bs.length; i++) { b = bs[i]; if (b.en.toLowerCase() === k.toLowerCase()) return b.id; }
    return null;
  }
  function normalizeGkj(obj) {
    if (!obj) return null;
    var out = {}, n = 0, i, k;
    // 1) {books:{Code:{c:[["절1",...],...]}}, span:{...}}  (우리 형식)
    if (obj.books && !Array.isArray(obj.books)) {
      var ks = Object.keys(obj.books);
      for (i = 0; i < ks.length; i++) {
        k = ks[i]; var id = resolveBookKey(k); var v = obj.books[k];
        var chs = v && (v.c || v.chapters || (Array.isArray(v) ? v : null));
        if (id && Array.isArray(chs)) { out[id] = { c: chs }; n++; }
      }
      if (n > 10) return { books: out, span: obj.span || {} };
    }
    // 2) [{abbrev/name, chapters:[[...]]}]
    if (Array.isArray(obj.books)) {
      obj.books.forEach(function (x) {
        var id = resolveBookKey(x.id || x.code || x.name || x.ko || x.abbrev || x.ab);
        var chs = x.c || x.chapters;
        if (id && Array.isArray(chs)) {
          out[id] = { c: chs.map(function (ch) { return Array.isArray(ch) ? ch.map(function (t) { return typeof t === 'string' ? t : (t && (t.t || t.text || t.content)) || null; }) : []; }) };
          n++;
        }
      });
      if (n > 10) return { books: out, span: obj.span || {} };
    }
    // 3) [{book,chapter,verse,content/text}]
    if (Array.isArray(obj) && obj.length && obj[0] && (obj[0].book || obj[0].book_code) && obj[0].verse !== undefined) {
      var tmp = {};
      obj.forEach(function (x) {
        var id = resolveBookKey(x.book || x.book_code || x.book_name); if (!id) return;
        var ch = +x.chapter, v = +x.verse, t = x.content || x.text || x.t || '';
        if (!ch || !v) return;
        tmp[id] = tmp[id] || {}; (tmp[id][ch] = tmp[id][ch] || [])[v] = t;
      });
      var ok = Object.keys(tmp); n = 0;
      ok.forEach(function (id) {
        var chs = [], mx = 0; Object.keys(tmp[id]).forEach(function (c) { if (+c > mx) mx = +c; });
        for (var c = 1; c <= mx; c++) chs.push(tmp[id][c] ? tmp[id][c].slice(1) : []);
        out[id] = { c: chs }; n++;
      });
      if (n > 10) return { books: out, span: {} };
    }
    // 4) {"창세기 1:1":"...", ...} / {"창 1:1":"..."}
    if (obj && typeof obj === 'object' && !obj.books) {
      var keys = Object.keys(obj), map = {}, okn = 0;
      keys.forEach(function (kk2) {
        var m = /^([^\d\s]+)\s*(\d+)\s*[:.]\s*(\d+)$/.exec(kk2.trim()); if (!m) return;
        var id = resolveBookKey(m[1]); if (!id) return;
        var ch = +m[2], v = +m[3];
        map[id] = map[id] || {}; (map[id][ch] = map[id][ch] || [])[v] = String(obj[kk2]);
        okn++;
      });
      if (okn > 500) {
        var okids = Object.keys(map); n = 0;
        okids.forEach(function (id) {
          var chs = [], mx = 0; Object.keys(map[id]).forEach(function (c) { if (+c > mx) mx = +c; });
          for (var c = 1; c <= mx; c++) chs.push(map[id][c] ? map[id][c].slice(1) : []);
          out[id] = { c: chs }; n++;
        });
        if (n > 10) return { books: out, span: {} };
      }
    }
    return null;
  }
  // ── 드라이브 역본 불러오기 (개역개정·표준새번역·현대어성경·현대인의성경·우리말성경) ──
  function tryVer(v) {
    if (v === 'krv') return Promise.resolve();
    var s = B.vs[v]; if (!s) return Promise.resolve();
    if (s.state === 'ok') return Promise.resolve();
    if (s.state === 'loading' && s.p) return s.p;
    var authed = !!(S.Auth && S.Auth.valid && S.Auth.valid());
    if (!authed) { s.state = 'none'; return Promise.resolve(); }
    s.state = 'loading';
    s.p = Promise.resolve().then(function () {
      var fn = S.API && S.API[VERS[v].api];
      if (!fn) throw new Error('no api');
      return fn();
    }).then(function (obj) {
      var norm = normalizeGkj(obj);
      s.data = norm;
      s.state = norm ? 'ok' : 'none';
    }).catch(function () { s.data = null; s.state = 'none'; });
    return s.p;
  }
  function verData(v) { var s = B.vs[v]; return (s && s.state === 'ok') ? s.data : null; }
  function verBook(code) {
    var v = effVer(); if (v === 'krv') return null;
    var d = verData(v);
    return (d && d.books) ? d.books[code] : null;
  }
  function effVer() {
    // 골라 둔 역본이 준비됐으면 그것, 아니면 개역개정(최우선), 그래도 없으면 개역한글
    if (B.ver !== 'krv') {
      var s = B.vs[B.ver];
      if (s && s.state === 'ok' && s.data && s.data.books && s.data.books[B.book]) return B.ver;
      var g = B.vs.gkj;
      if (g && g.state === 'ok' && g.data && g.data.books && g.data.books[B.book]) return 'gkj';
    }
    return 'krv';
  }
  function verLabel(v) { return (VERS[v] || VERS.krv).label; }

  function chapterArr(code, ch) {
    if (effVer() !== 'krv') { var g = verBook(code); if (g && g.c[ch - 1]) return g.c[ch - 1]; }
    var c = B.cache[code]; if (c && c.krv && c.krv.c[ch - 1]) return c.krv.c[ch - 1];
    return null;
  }
  function chapterCount(code) {
    var g = effVer() !== 'krv' ? verBook(code) : null;
    if (g) return g.c.length;
    if (B.meta && B.meta.krv && B.meta.krv[code]) return B.meta.krv[code].length;
    var b = bookOf(code); return b ? b.chs.length : 0;
  }
  function verseCount(code, ch) {
    // 목차·절 이동은 지금 눈에 띄는 판본 기준
    var g = effVer() !== 'krv' ? verBook(code) : null;
    if (g) return g.c[ch - 1] ? g.c[ch - 1].length : 0;
    if (B.meta && B.meta.krv && B.meta.krv[code]) return B.meta.krv[code][ch - 1] || 0;
    var b = bookOf(code); return b ? (b.chs[ch - 1] || 0) : 0;
  }
  function spanStart(code, ch, v) {
    var vv = effVer(); if (vv === 'krv') return 0;
    var d = verData(vv); if (!d || !d.span) return 0;
    var s = d.span[code] && d.span[code][ch]; if (!s) return 0;
    var ks = Object.keys(s);
    for (var i = 0; i < ks.length; i++) { var st = +ks[i], en = +s[ks[i]]; if (st < v && v <= en) return st; }
    return 0;
  }
  function verseTextFor(code, ch, v) {
    var arr = chapterArr(code, ch) || [];
    var t = arr[v - 1];
    if (t == null) {
      var sp = spanStart(code, ch, v);
      if (sp) return { text: arr[sp - 1] || '', merged: sp };
      return { text: null, missing: true };
    }
    return { text: t };
  }

  // ══════════ 본문 보기 ══════════
  function renderBar() {
    var b = bookOf(B.book); if (!b) return;
    $('#bibPickTt').innerHTML = esc(b.ko) + ' <b>' + B.ch + '장</b><small>' + esc(b.en) + '</small>';
    var cc = chapterCount(B.book);
    $('#bibPrevCh').disabled = B.ch <= 1;
    $('#bibNextCh').disabled = B.ch >= cc;
    renderVerBar();
    renderChNav();
  }
  // ── 이전/다음 장 바 (v31) — 책 경계를 넘어 이어 간다 ──
  function neighborChapter(dir) {
    if (!B.meta) return null;
    var bs = B.meta.books, idx = bookIdx(B.book), cc = chapterCount(B.book), ch = B.ch;
    if (dir < 0) {
      if (ch > 1) return { b: B.book, c: ch - 1 };
      if (idx > 0) {
        var pb = bs[idx - 1].id, pcc = chapterCount(pb);
        return pcc ? { b: pb, c: pcc } : null;
      }
      return null;
    }
    if (ch < cc) return { b: B.book, c: ch + 1 };
    if (idx >= 0 && idx < bs.length - 1) return { b: bs[idx + 1].id, c: 1 };
    return null;
  }
  function renderChNav() {
    var pv = $('#bibNavPrev'), nx = $('#bibNavNext');
    if (!pv || !nx) return;
    var a = neighborChapter(-1), b = neighborChapter(1);
    pv.disabled = !a; nx.disabled = !b;
    pv.__t = a; nx.__t = b;
    var an = $('#bibNavPrevName'), bn = $('#bibNavNextName');
    if (an) an.textContent = a ? (bookOf(a.b).ko + ' ' + a.c + '장') : '첫 장';
    if (bn) bn.textContent = b ? (bookOf(b.b).ko + ' ' + b.c + '장') : '마지막 장';
    var nav = $('#bibChNav');
    if (nav) nav.hidden = !!B.q.trim();
  }
  // 책을 넘나들며 장 이동 (책이 바뀌면 책 본문을 불러온다)
  function gotoBookChapter(book, ch) {
    if (!bookOf(book)) return;
    var cc = chapterCount(book);
    ch = Math.max(1, Math.min(cc || 1, ch));
    B.book = book; B.ch = ch;
    LSset('bib.book', book); LSset('bib.ch', ch);
    if (B.q.trim()) { var qi = $('#bibQ'); if (qi) qi.value = ''; B.q = ''; var qx = $('#bibQX'); if (qx) qx.hidden = true; }
    renderBar();
    $('#bibVerses').innerHTML = '<div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div>';
    loadBook(book).then(function () { renderAll(); }).catch(function () {});
    window.scrollTo(0, 0);
  }
  function navChapter(dir) {
    var t = neighborChapter(dir);
    if (!t) return;
    if (t.b === B.book) gotoChapter(t.c);
    else gotoBookChapter(t.b, t.c);
  }
  function verNoteText() {
    var ev = effVer();
    if (B.ver !== 'krv') {
      var st = B.vs[B.ver].state;
      if (st === 'loading') return verLabel(B.ver) + ' 불러오는 중…';
      if (st === 'idle' && !(S.Auth && S.Auth.valid && S.Auth.valid())) return '로그인 후 드라이브에서 불러옵니다 · 눌러서 역본 선택';
      if (st === 'none' && ev !== B.ver) return verLabel(B.ver) + '을 불러오지 못해 ' + verLabel(ev) + '으로 보는 중';
    }
    return VERS[ev].note;
  }
  function renderVerBar() {
    var vb = $('#bibVerBtn'); if (!vb) return;
    var ev = effVer();
    vb.textContent = VERS[ev].label + ' ▾';
    vb.classList.toggle('krv', ev === 'krv');
    vb.classList.toggle('alt', ev !== 'gkj' && ev !== 'krv');
    var note = $('#bibVerNote');
    if (note) note.textContent = verNoteText();
    renderVerMenu();
  }
  // ── 역본 선택 메뉴 (v21) ──
  function renderVerMenu() {
    var box = $('#bibVerMenu'); if (!box) return;
    var ev = effVer();
    $$('#bibVerMenu .vopt').forEach(function (b) {
      var v = b.dataset.v;
      var st = v === 'krv' ? 'ok' : B.vs[v].state;
      b.classList.toggle('on', v === ev);
      b.setAttribute('aria-checked', v === ev ? 'true' : 'false');
      var sub = b.querySelector('.sub');
      if (sub) sub.textContent = (st === 'loading') ? '불러오는 중…' : VERS[v].note;
    });
  }
  function openVerMenu() {
    var m = $('#bibVerMenu'); if (!m || !m.hidden) return;
    renderVerMenu(); m.hidden = false; navPushLayer('vver');
  }
  function closeVerMenu() { var m = $('#bibVerMenu'); if (m && !m.hidden) navCloseLayer('vver'); }
  function hideVerMenu() { var m = $('#bibVerMenu'); if (m) m.hidden = true; }
  function chooseVer(v) {
    if (!VERS[v]) return;
    if (v === 'krv') {
      B.ver = 'krv'; LSset('bib.ver', 'krv'); closeVerMenu(); renderAll(); toast('개역한글로 봅니다'); return;
    }
    if (B.vs[v].state === 'none') {
      if (S.Auth && S.Auth.valid && S.Auth.valid()) B.vs[v].state = 'idle';
      else { toast(VERS[v].label + '은 구글 로그인 후 드라이브에서 불러옵니다'); return; }
    }
    if (B.vs[v].state !== 'ok' && !(S.Auth && S.Auth.valid && S.Auth.valid())) {
      toast(VERS[v].label + '은 구글 로그인 후 드라이브에서 불러옵니다'); return;
    }
    B.ver = v; LSset('bib.ver', v); closeVerMenu(); renderAll();
    if (B.vs[v].state !== 'ok') {
      tryVer(v).then(function () {
        renderAll();
        toast(B.vs[v].state === 'ok' ? (VERS[v].label + '으로 봅니다') : (VERS[v].label + '을 불러오지 못했습니다'));
      });
    } else {
      toast(VERS[v].label + '으로 봅니다');
    }
  }
  function renderHint() {
    var items = [['G26', '아가페'], ['H2617', '헤세드'], ['G5485', '은혜'], ['G4102', '믿음'], ['H1285', '언약'], ['G40', '거룩'], ['G3056', '로고스'], ['H430', '엘로힘']];
    $('#bibHint').innerHTML = items.map(function (x) {
      return '<button data-q="' + x[0] + '"><b>' + x[0] + '</b>' + esc(x[1]) + '</button>';
    }).join('');
    $$('#bibHint button').forEach(function (b) {
      b.onclick = function () { $('#bibQ').value = b.dataset.q; B.q = b.dataset.q; $('#bibQX').hidden = false; renderSearchUI(); };
    });
  }
  function verseRowClass(code, ch, v, dim) {
    var k = bmKey(code, ch, v);
    var cls = 'vrow' + (dim ? ' dim' : '');
    if (B.hl[k]) cls += ' hl-' + B.hl[k];
    if (ACT.open && ACT.code === code && ACT.ch === ch && ACT.v === v) cls += ' sel';
    return cls;
  }
  function verseFlagsHtml(code, ch, v) {
    var k = bmKey(code, ch, v);
    var out = '';
    if (B.bm[k]) out += '<span class="vf bm" title="북마크">★</span>';
    if (B.notes[k] && String(B.notes[k]).trim()) out += '<span class="vf note" title="노트">✎</span>';
    return out ? '<span class="vflags">' + out + '</span>' : '';
  }
  function renderVerses() {
    var arr = chapterArr(B.book, B.ch);
    var box = $('#bibVerses');
    if (!arr) {
      box.innerHTML = '<div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div>';
      return;
    }
    var html = '';
    for (var i = 0; i < arr.length; i++) {
      var v = i + 1, t = arr[i];
      if (t == null) {
        var sp = spanStart(B.book, B.ch, v);
        var msg = sp ? (sp + '절과 이어진 본문') : '이 절은 이 판본에 없습니다';
        html += '<button class="' + verseRowClass(B.book, B.ch, v, true) + '" data-v="' + v + '"><span class="vn">' + v + '</span><span class="vt">— ' + esc(msg) + ' —</span>' + verseFlagsHtml(B.book, B.ch, v) + '</button>';
      } else {
        html += '<button class="' + verseRowClass(B.book, B.ch, v, false) + '" data-v="' + v + '"><span class="vn">' + v + '</span><span class="vt">' + esc(t) + '</span>' + verseFlagsHtml(B.book, B.ch, v) + '</button>';
      }
    }
    box.innerHTML = html || '<div class="bib-empty">본문이 없습니다.</div>';
    $$('#bibVerses .vrow').forEach(function (el) {
      el.onclick = function () { openAct(B.book, B.ch, +el.dataset.v); };
    });
  }
  function recordHist(code, ch) {
    if (!code || !ch) return;
    var h = [];
    for (var i = 0; i < B.hist.length; i++) {
      var x = B.hist[i];
      if (!(x.b === code && x.c === ch)) h.push(x);
    }
    h.unshift({ b: code, c: ch, at: Date.now() });
    if (h.length > 40) h = h.slice(0, 40);
    B.hist = h; LSset('bibhist', B.hist);
  }
  function renderAll() {
    if (!B.meta) return;
    if (!bookOf(B.book)) { B.book = B.meta.books[0].id; B.ch = 1; }
    recordHist(B.book, B.ch);
    renderBar();
    renderHint();
    if (B.q.trim()) { renderSearchUI(); } else { $('#bibSearchPanel').hidden = true; $('#bibHint').hidden = false; $('#bibVerses').hidden = false; renderVerses(); }
    renderBmCount();
  }
  function renderBmCount() {
    var n = Object.keys(B.bm).length;
    var el = $('#bibBmCount'); if (el) el.textContent = n;
  }
  function loadCurrentVer() {
    // 로그인돼 있으면 지금 골라 둔 역본(기본 개역개정)을 불러온다. 로그인 전 'none' 이였던 것은 다시 시도.
    if (!(S.Auth && S.Auth.valid && S.Auth.valid())) return;
    var v = B.ver === 'krv' ? null : B.ver;
    if (!v) return;
    if (B.vs[v].state === 'none') B.vs[v].state = 'idle';
    if (B.vs[v].state !== 'ok') tryVer(v).then(function () { renderAll(); });
  }
  function open() {
    if (!B.started) {
      B.started = true;
      ensureMeta().then(function () {
        if (!bookOf(B.book)) { B.book = B.meta.books[0].id; B.ch = 1; }
        renderBar();
        return loadBook(B.book).then(function () { renderAll(); });
      }).catch(function (e) {
        $('#bibVerses').innerHTML = '<div class="bib-empty">성경 자료를 불러오지 못했습니다.<br>' + esc(e && e.message ? e.message : e) + '</div>';
      });
      ensureStrong().catch(function () {});
      ensureMorph().catch(function () {});
      loadCurrentVer();
    } else {
      renderAll();
      loadCurrentVer();
    }
  }
  function gotoChapter(ch) {
    var cc = chapterCount(B.book);
    ch = Math.max(1, Math.min(cc, ch));
    B.ch = ch; LSset('bib.ch', ch);
    recordHist(B.book, B.ch);
    renderBar();
    $('#bibVerses').innerHTML = '<div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div>';
    loadBook(B.book).then(function () { if (!B.q.trim()) renderVerses(); }).catch(function () {});
    window.scrollTo(0, 0);
  }

  // ══════════ 원어사전 검색 ══════════
  function renderSearchUI() {
    var q = B.q.trim();
    var nav0 = $('#bibChNav'); if (nav0) nav0.hidden = !!q;
    if (!q) {
      $('#bibSearchPanel').hidden = true; $('#bibHint').hidden = false; $('#bibVerses').hidden = false;
      renderVerses(); return;
    }
    $('#bibHint').hidden = true; $('#bibVerses').hidden = true;
    var box = $('#bibSearchPanel'); box.hidden = false;
    if (!B.strong) {
      box.innerHTML = '<div class="bib-empty">원어사전을 불러오는 중…</div>';
      ensureStrong().then(function () { if (B.q.trim()) renderSearchUI(); })
        .catch(function (e) { box.innerHTML = '<div class="bib-empty">원어사전을 불러오지 못했습니다.<br>' + esc(e.message || e) + '</div>'; });
      return;
    }
    var res = searchStrong(q);
    var html = '<div class="srch-count">「' + esc(q) + '」 원어 <b>' + res.length + '</b>개</div>';
    if (!res.length) html += '<div class="bib-empty">찾는 원어가 없습니다.<br>스트롱 번호(G26)·원어(ἀγάπη)·음가(agape)·한국어 뜻(사랑)으로 찾아보세요.</div>';
    else html += res.map(function (e) {
      var he = /^H/.test(e[0]);
      return '<button class="sres" data-s="' + esc(e[0]) + '">' +
        '<span class="top"><span class="sid">' + esc(e[0]) + '</span>' +
        '<span class="lm' + (he ? ' he' : '') + '">' + esc(e[1]) + '</span>' +
        '<span class="tr">' + esc(e[2]) + (e[3] ? ' · ' + esc(e[3]) : '') + '</span>' +
        (e[5] ? '<span class="ps">' + esc(e[5]) + '</span>' : '') + '</span>' +
        '<span class="ko">' + esc(e[6] || '') + '</span></button>';
    }).join('');
    box.innerHTML = html;
    $$('#bibSearchPanel .sres').forEach(function (el) { el.onclick = function () { openDetail(el.dataset.s); }; });
  }
  function searchStrong(q) {
    var ql = q.trim().toLowerCase(), qn = normQ(q), isId = /^[gh]\d+$/.test(ql), isHatq = isHat(q.trim());
    if (!B.sidx) return [];
    var out = [];
    for (var i = 0; i < B.sidx.length; i++) {
      var x = B.sidx[i], r = x.r, sc = 0;
      if (isId) {
        if (x.id === ql) sc = 120;
        else if (x.id.indexOf(ql) === 0) sc = 80 - (x.id.length - ql.length) * 0.01;
      } else if (qn) {
        if (x.ln === qn) sc = 100;
        else if (x.ln.indexOf(qn) === 0) sc = 95;
        else if (x.ln.indexOf(qn) >= 0) sc = 88;
        if (x.tl && x.tl.indexOf(ql) === 0) sc = Math.max(sc, 85);
        if (x.pr && x.pr.indexOf(q.trim()) === 0) sc = Math.max(sc, 84);
        if (x.kw) {
          var kws = x.kw.split('|');
          for (var k = 0; k < kws.length; k++) {
            if (!kws[k]) continue;
            if (kws[k] === q.trim()) { sc = Math.max(sc, 80); break; }
            if (kws[k].indexOf(q.trim()) >= 0) sc = Math.max(sc, 70); break;
          }
        }
        if (sc < 70) {
          if (x.kol.indexOf(q.trim()) >= 0) sc = Math.max(sc, 60);
          else if (x.pos.indexOf(q.trim()) >= 0) sc = Math.max(sc, 40);
          else if (x.en.indexOf(ql) >= 0) sc = Math.max(sc, 30);
        }
        if (sc === 0 && isHatq) { /* 초성 검색은 원어사전에서 생략 */ }
      }
      if (sc > 0) out.push([sc, r]);
    }
    out.sort(function (a, b) { return b[0] - a[0] || (a[1][0] < b[1][0] ? -1 : 1); });
    return out.slice(0, 60).map(function (x) { return x[1]; });
  }

  // ══════════ 목차 검색 (3열 + 초성 키패드) ══════════
  function tocFiltered() {
    if (!B.meta) return [];
    var f = T.filter.trim();
    if (!f) return B.meta.books;
    var fl = f.toLowerCase(), fh = isHat(f) ? f.replace(/\s+/g, '') : '';
    return B.meta.books.filter(function (b) {
      if (b.ko.indexOf(f) >= 0) return true;
      if (b.ab.indexOf(f) === 0) return true;
      if (b.en.toLowerCase().indexOf(fl) >= 0) return true;
      if (fh && choseong(b.ko).indexOf(fh) >= 0) return true;
      return false;
    });
  }
  function tocPlaceholder() {
    var b = bookOf(T.book);
    $('#btQ').placeholder = b ? (b.ko + ' ' + T.ch + '장') : '책 · 장 · 절 검색';
  }
  function renderTocBooks() {
    var list = tocFiltered();
    var box = $('#btBooks');
    if (!list.length) {
      box.innerHTML = '<div class="bt-nores">초성 검색 결과가 없습니다.<br>예: ㅅㄷㅎㅈ → 사도행전<br>ㅁㄱ → 마가복음</div>';
      return;
    }
    var html = '', lastCat = '';
    list.forEach(function (b) {
      if (!T.filter.trim() && b.cat !== lastCat) { html += '<div class="bt-cat">' + esc(b.cat) + '</div>'; lastCat = b.cat; }
      html += '<button class="bt-book' + (b.id === T.book ? ' on' : '') + '" data-b="' + b.id + '">' +
        '<span class="ab">' + esc(b.ab) + '</span>' +
        '<span class="nm">' + esc(b.ko) + '<small>' + esc(b.en) + '</small></span></button>';
    });
    box.innerHTML = html;
    $$('#btBooks .bt-book').forEach(function (el) { el.onclick = function () { tocPickBook(el.dataset.b); }; });
    var on = $('#btBooks .bt-book.on');
    if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'center' }); } catch (e) {} }
  }
  function renderTocChaps() {
    var cc = chapterCount(T.book), html = '';
    for (var c = 1; c <= cc; c++) {
      html += '<button class="bt-chap' + (c === T.ch ? ' on' : '') + '" data-c="' + c + '"><b>' + c + '</b> 장</button>';
    }
    $('#btChaps').innerHTML = html || '<div class="bt-nores">—</div>';
    $$('#btChaps .bt-chap').forEach(function (el) {
      el.onclick = function () { T.ch = +el.dataset.c; tocPlaceholder(); renderTocChaps(); renderTocVerses(); };
    });
    var on = $('#btChaps .bt-chap.on'); if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'center' }); } catch (e) {} }
  }
  function renderTocVerses() {
    var vc = verseCount(T.book, T.ch), html = '';
    for (var v = 1; v <= vc; v++) {
      html += '<button class="bt-vs" data-v="' + v + '"><b>' + v + '</b> 절</button>';
    }
    $('#btVerses').innerHTML = html || '<div class="bt-nores">—</div>';
    $('#btVerses').scrollTop = 0;
    $$('#btVerses .bt-vs').forEach(function (el) { el.onclick = function () { tocJump(+el.dataset.v); }; });
  }
  function tocPickBook(id) {
    T.book = id;
    var cc = chapterCount(id);
    if (T.ch > cc) T.ch = 1;
    T.filter = '';
    var inp = $('#btQ'); inp.value = ''; $('#btQX').hidden = true;
    tocPlaceholder(); renderTocBooks(); renderTocChaps(); renderTocVerses();
    $('#btChaps').scrollTop = 0;
  }
  function tocOpen() {
    if (!B.meta) { toast('성경 목록을 아직 불러오지 않았어요'); return; }
    T.book = B.book; T.ch = B.ch; T.filter = '';
    var inp = $('#btQ'); if (inp) { inp.value = ''; }
    $('#btQX').hidden = true;
    tocPlaceholder(); renderTocBooks(); renderTocChaps(); renderTocVerses();
    $('#bibToc').hidden = false;
    navPushLayer('biptoc');
  }
  function tocClose() { navCloseLayer('biptoc'); }
  function tocJump(v) {
    var book = T.book, ch = T.ch;
    navCloseLayer('biptoc');
    B.book = book; B.ch = ch; LSset('bib.book', book); LSset('bib.ch', ch);
    renderBar();
    $('#bibVerses').innerHTML = '<div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div>';
    loadBook(book).then(function () {
      if (B.q.trim()) { $('#bibQ').value = ''; B.q = ''; $('#bibQX').hidden = true; }
      renderAll();
      flashVerse(v);
    });
  }
  function flashVerse(v) {
    setTimeout(function () {
      var el = $('#bibVerses .vrow[data-v="' + v + '"]');
      if (!el) return;
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
      el.classList.add('flash');
      setTimeout(function () { el.classList.remove('flash'); }, 1800);
    }, 60);
  }

  // ══════════ 절 클릭 하단 액션 시트 (v20) ══════════
  function openAct(code, ch, v, noPush) {
    var b = bookOf(code); if (!b) return;
    var wasOpen = ACT.open;
    ACT.code = code; ACT.ch = ch; ACT.v = v; ACT.open = true;
    NOTE.code = code; NOTE.ch = ch; NOTE.v = v;
    $('#actTitle').textContent = b.ko + ' ' + ch + '장 ' + v + '절';
    paintAct();
    var sheet = $('#bibAct'), back = $('#bibActBack');
    if (sheet) sheet.hidden = false;
    if (back) back.hidden = false;
    $$('#bibVerses .vrow.sel').forEach(function (el) { el.classList.remove('sel'); });
    var row = (code === B.book && ch === B.ch) ? $('#bibVerses .vrow[data-v="' + v + '"]') : null;
    if (row) row.classList.add('sel');
    if (!wasOpen && !noPush) navPushLayer('vact');
    if (row) setTimeout(function () { keepRowAboveSheet(row); }, 40);
  }
  function hideAct() {
    ACT.open = false;
    var sheet = $('#bibAct'); if (sheet) sheet.hidden = true;
    var back = $('#bibActBack'); if (back) back.hidden = true;
    $$('#bibVerses .vrow.sel').forEach(function (el) { el.classList.remove('sel'); });
  }
  function closeAct() { navCloseLayer('vact'); }
  // 선택한 절이 하단 시트에 가리지 않게 화면을 살짝 올려 준다
  function keepRowAboveSheet(row) {
    if (!row || !ACT.open) return;
    var sheet = $('#bibAct'); if (!sheet || sheet.hidden) return;
    var r = row.getBoundingClientRect(), s = sheet.getBoundingClientRect();
    if (!r.height || !s.height) return;
    var overlap = r.bottom - (s.top - 10);
    if (overlap > 0) {
      try { window.scrollBy({ top: Math.min(overlap, 240), behavior: 'smooth' }); }
      catch (e) { try { window.scrollBy(0, overlap); } catch (e2) {} }
    }
  }
  function paintAct() {
    if (!ACT.code) return;
    var k = bmKey(ACT.code, ACT.ch, ACT.v);
    var cur = B.hl[k] || '';
    $$('#actHl .hldot[data-c]').forEach(function (bt) {
      var c = bt.dataset.c;
      var on = !!c && c === cur;
      bt.classList.toggle('on', on);
      bt.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var er = $('#actHl .hldot.er');
    if (er) er.classList.toggle('dim', !cur);
    var bm = $('#actBm');
    if (bm) {
      var onBm = isBm(ACT.code, ACT.ch, ACT.v);
      bm.classList.toggle('on', onBm);
      bm.setAttribute('aria-pressed', onBm ? 'true' : 'false');
      var ic = bm.querySelector('.ic'); if (ic) ic.textContent = onBm ? '★' : '☆';
      var lb = bm.querySelector('.lb'); if (lb) lb.textContent = onBm ? '북마크됨' : '북마크';
    }
    var nt = B.notes[k] && String(B.notes[k]).trim();
    var nb = $('#actNote');
    if (nb) {
      nb.classList.toggle('on', !!nt);
      nb.setAttribute('aria-pressed', nt ? 'true' : 'false');
      var nl = nb.querySelector('.lb'); if (nl) nl.textContent = nt ? '노트 있음' : '노트';
    }
  }
  function setHighlight(code, ch, v, color) {
    var k = bmKey(code, ch, v);
    if (!color) {
      if (B.hl[k]) { delete B.hl[k]; toast('형광펜을 지웠습니다'); }
      else toast('지울 형광펜이 없습니다');
    } else {
      B.hl[k] = color;
      toast((HL_KO[color] || '') + ' 형광펜');
    }
    LSset('bibhl', B.hl);
    if (B.book === code && B.ch === ch) renderVerses();
    paintAct();
  }
  function verseCopyPlainText(code, ch, v) {
    var b = bookOf(code);
    var vt = verseTextFor(code, ch, v);
    return '[' + (b ? b.ko : code) + ' ' + ch + ':' + v + ' · ' + verLabel(effVer()) + ']\n' + (vt.text || '');
  }
  // ── 노트 ──
  function openNoteDialog() {
    if (!ACT.open) return;
    NOTE.code = ACT.code; NOTE.ch = ACT.ch; NOTE.v = ACT.v;
    var b = bookOf(NOTE.code);
    var k = bmKey(NOTE.code, NOTE.ch, NOTE.v);
    var cur = B.notes[k] || '';
    $('#noteTitle').textContent = (b ? b.ko : NOTE.code) + ' ' + NOTE.ch + '장 ' + NOTE.v + '절 · 노트';
    $('#noteText').value = cur;
    $('#noteDel').hidden = !cur;
    $('#bibNote').hidden = false;
    navPushLayer('vnote');
    setTimeout(function () { try { $('#noteText').focus(); } catch (e) {} }, 60);
  }
  function hideNoteDialog() {
    var el = $('#bibNote'); if (el) el.hidden = true;
  }
  function saveNote(del) {
    var k = bmKey(NOTE.code, NOTE.ch, NOTE.v);
    var txt = del ? '' : String($('#noteText').value || '').replace(/\s+$/, '');
    if (txt.trim()) { B.notes[k] = txt; toast('노트를 저장했습니다'); }
    else { delete B.notes[k]; toast(del ? '노트를 지웠습니다' : '노트를 비웠습니다'); }
    LSset('bibnote', B.notes);
    navCloseLayer('vnote');
    if (B.book === NOTE.code && B.ch === NOTE.ch) renderVerses();
    paintAct();
  }
  // ── 역본비교 (개역개정 · 표준새번역 · 현대어성경 · 현대인의성경 · 우리말성경 · 개역한글) ──
  var CMP_ID = { gkj: 'cmpGkj', rnksv: 'cmpRnksv', modern: 'cmpModern', klb: 'cmpKlb', kb: 'cmpKb', krv: 'cmpKrv' };
  function verVerseInfo(vkey, code, ch, v) {
    if (vkey === 'krv') return { ok: true, text: krvVerseText(code, ch, v) };
    var st = B.vs[vkey];
    if (!st || st.state !== 'ok' || !st.data || !st.data.books) return { ok: false, state: st ? st.state : 'none' };
    var g = st.data.books[code];
    if (!g || !g.c || !g.c[ch - 1]) return { ok: true, text: null };
    var arr = g.c[ch - 1], t = arr[v - 1];
    if (t != null) return { ok: true, text: String(t) };
    var s = st.data.span && st.data.span[code] && st.data.span[code][ch];
    if (s) {
      var ks = Object.keys(s);
      for (var i = 0; i < ks.length; i++) {
        var stv = +ks[i], en = +s[ks[i]];
        if (stv < v && v <= en) return { ok: true, text: String(arr[stv - 1] || ''), merged: stv + '–' + en };
      }
    }
    return { ok: true, text: null };
  }
  function krvVerseText(code, ch, v) {
    var c = B.cache[code];
    var arr = c && c.krv && c.krv.c && c.krv.c[ch - 1];
    if (!arr) return null;
    return arr[v - 1] == null ? null : String(arr[v - 1]);
  }
  function cmpMaxVerse(code, ch) {
    // 역본마다 절 수가 다른 곳(현대어성경 창세기 15장 등)도 있으니 불러온 역본들의 가장 긴 장을 기준으로 넘긴다
    var mx = 0;
    if (B.meta && B.meta.krv && B.meta.krv[code]) mx = Math.max(mx, B.meta.krv[code][ch - 1] || 0);
    ['gkj', 'rnksv', 'modern', 'klb', 'kb'].forEach(function (vk) {
      var d = verData(vk); var g = d && d.books && d.books[code];
      if (g && g.c && g.c[ch - 1]) mx = Math.max(mx, g.c[ch - 1].length);
    });
    var c = B.cache[code]; if (c && c.krv && c.krv.c && c.krv.c[ch - 1]) mx = Math.max(mx, c.krv.c[ch - 1].length);
    return mx || CMP.v;
  }
  function renderCmp() {
    var b = bookOf(CMP.code); if (!b) return;
    var mx = cmpMaxVerse(CMP.code, CMP.ch);
    $('#cmpRef').textContent = b.ko + ' ' + CMP.ch + '장 ' + CMP.v + '절';
    var sub = $('#cmpNavSub'); if (sub) sub.textContent = CMP.v + ' / ' + mx;
    var pv = $('#cmpPrev'), nx = $('#cmpNext'), pvn = $('#cmpPrevN'), nxn = $('#cmpNextN');
    if (pv) pv.disabled = CMP.v <= 1;
    if (nx) nx.disabled = CMP.v >= mx;
    if (pvn) pvn.textContent = CMP.v > 1 ? String(CMP.v - 1) : '';
    if (nxn) nxn.textContent = CMP.v < mx ? String(CMP.v + 1) : '';
    var cols = $('#cmpCols'); if (!cols) return;
    var loggedIn = !!(S.Auth && S.Auth.valid && S.Auth.valid());
    var html = '';
    VER_ORDER.forEach(function (vk) {
      var info = VERS[vk], body;
      var r = verVerseInfo(vk, CMP.code, CMP.ch, CMP.v);
      if (vk === 'krv') {
        body = r.text != null ? esc(r.text) : '<span class="cmp-miss">(이 절은 개역한글 본문이 없습니다)</span>';
      } else if (!r.ok) {
        if (r.state === 'loading' || r.state === 'idle') body = '<span class="cmp-miss">' + esc(info.label) + '을 불러오는 중…</span>';
        else if (loggedIn) body = '<span class="cmp-miss">' + esc(info.label) + ' 본문을 드라이브에서 불러오지 못했습니다.</span>';
        else body = '<span class="cmp-miss">' + esc(info.label) + '은 구글 로그인 후 드라이브의 비공개 본문에서 불러옵니다.</span>';
      } else if (r.text != null) {
        body = esc(r.text) + (r.merged ? '<div class="cmp-sub">' + esc(r.merged) + '절로 이어진 본문</div>' : '');
      } else {
        body = '<span class="cmp-miss">(이 절은 ' + esc(info.label) + ' 본문이 없습니다)</span>';
      }
      html += '<div class="cmp-card ' + vk + '"><span class="cmp-lab">' + esc(info.label) + '</span>' +
        '<div class="cmp-line"><span class="cmp-vn">' + CMP.v + '</span>' +
        '<div class="cmp-txt" id="' + CMP_ID[vk] + '">' + body + '</div></div></div>';
    });
    cols.innerHTML = html;
  }
  // 역본비교 창을 닫지 않고 앞뒤 절을 넘긴다 — 액션 시트·본문 선택 하이라이트도 함께 올린다
  function cmpStep(d) {
    if (!CMP.code) return;
    var mx = cmpMaxVerse(CMP.code, CMP.ch);
    var nv = CMP.v + d;
    if (nv < 1 || nv > mx) return;
    CMP.v = nv;
    if (ACT.open) {
      ACT.v = nv; NOTE.v = nv;
      var b = bookOf(ACT.code);
      if (b) $('#actTitle').textContent = b.ko + ' ' + ACT.ch + '장 ' + nv + '절';
      if (B.book === ACT.code && B.ch === ACT.ch) {
        $$('#bibVerses .vrow.sel').forEach(function (el) { el.classList.remove('sel'); });
        var row = $('#bibVerses .vrow[data-v="' + nv + '"]');
        if (row) { row.classList.add('sel'); try { row.scrollIntoView({ block: 'center' }); } catch (e) {} }
      }
      paintAct();
    }
    renderCmp();
    var cols = $('#cmpCols'); if (cols) cols.scrollTop = 0;
  }
  function openCmp() {
    if (!ACT.open) return;
    CMP.code = ACT.code; CMP.ch = ACT.ch; CMP.v = ACT.v;
    $('#bibCmp').hidden = false;
    navPushLayer('vcmp');
    renderCmp();
    // 불러오지 않은 드라이브 역본은 이 화면을 열 때 함께 불러온다
    if (S.Auth && S.Auth.valid && S.Auth.valid()) {
      VER_ORDER.forEach(function (vk) {
        if (vk === 'krv') return;
        if (B.vs[vk].state === 'none') B.vs[vk].state = 'idle';
        if (B.vs[vk].state !== 'ok') tryVer(vk).then(function () { if (!$('#bibCmp').hidden) renderCmp(); });
      });
    }
    loadBook(CMP.code).catch(function () {}).then(function () { if (!$('#bibCmp').hidden) renderCmp(); });
  }
  function hideCmp() { var el = $('#bibCmp'); if (el) el.hidden = true; }
  function cmpCopyText() {
    var b = bookOf(CMP.code);
    var lines = ['[' + (b ? b.ko : CMP.code) + ' ' + CMP.ch + ':' + CMP.v + ' · 역본비교]'];
    VER_ORDER.forEach(function (vk) {
      var r = verVerseInfo(vk, CMP.code, CMP.ch, CMP.v);
      if (r.ok && r.text != null) lines.push(VERS[vk].label + ': ' + r.text + (r.merged ? ' (' + r.merged + '절로 이어진 본문)' : ''));
    });
    return lines.join('\n');
  }

  // ══════════ 절 원어 분해 시트 ══════════
  function shortKo(e) {
    if (!e) return '';
    if (e[7] && e[7].length) return e[7][0];
    var k = String(e[6] || '');
    var p = k.split(/[,.;·]/)[0].trim();
    return p.length > 12 ? p.slice(0, 12) : p;
  }
  function morphKo(code) {
    if (!code) return '';
    if (B.morph) { if (B.morph.gr && B.morph.gr[code]) return B.morph.gr[code]; if (B.morph.he && B.morph.he[code]) return B.morph.he[code]; }
    return code;
  }
  function relChips(rels) {
    return '<div class="vd-rels">' + (rels || []).map(function (id) {
      var e = B.smap && B.smap[id]; var he = /^H/.test(id);
      return '<button class="relchip" data-s="' + esc(id) + '"><b>' + esc(id) + '</b>' +
        (e ? '<i class="' + (he ? 'he' : '') + '">' + esc(e[1]) + '</i><small>' + esc(e[3] || e[2] || '') + '</small>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function openVerse(code, ch, v, noPush) {
    var b = bookOf(code); if (!b) return;
    VS.code = code; VS.ch = ch; VS.v = v; VS.sel = 0;
    $('#bibSheet').hidden = false;
    if (!noPush) navPushLayer('vsheet');
    $('#vsTitle').textContent = b.ko + ' ' + ch + '장 ' + v + '절';
    $('#vsVtext').innerHTML = '<div class="skel" style="height:40px"></div>';
    $('#vsBand').innerHTML = '';
    $('#vsDetail').innerHTML = '<div class="vs-empty">원어를 불러오는 중…</div>';
    Promise.all([loadBook(code), ensureStrong().catch(function () { return null; }), ensureMorph().catch(function () { return null; })]).then(function () {
      if (VS.code !== code || VS.ch !== ch || VS.v !== v) return;
      renderSheet();
    }).catch(function (e) {
      $('#vsDetail').innerHTML = '<div class="vs-empty">원어 자료를 불러오지 못했습니다.<br>' + esc(e && e.message ? e.message : e) + '</div>';
    });
  }
  function renderSheet() {
    var b = bookOf(VS.code); if (!b) return;
    var o = B.cache[VS.code] && B.cache[VS.code].orig;
    var words = null;
    if (o && o.c[VS.ch - 1]) words = o.c[VS.ch - 1][VS.v - 1] || null;
    var titleWords = (VS.v === 1 && o && o.t && o.t[VS.ch]) ? o.t[VS.ch] : null;
    var all = (titleWords || []).concat(words || []);
    VS.all = all; VS.tcount = titleWords ? titleWords.length : 0;
    if (VS.sel < 0 || VS.sel >= all.length) VS.sel = 0;

    $('#vsTitle').textContent = b.ko + ' ' + VS.ch + '장 ' + VS.v + '절';
    var vc = verseCount(VS.code, VS.ch);
    $('#vsPrev').disabled = VS.v <= 1;
    $('#vsNext').disabled = VS.v >= vc;

    var vt = verseTextFor(VS.code, VS.ch, VS.v);
    var vtxt = vt.text;
    if (vt.merged) vtxt = '(' + vt.merged + '–' + VS.v + '절) ' + vtxt;
    $('#vsVtext').innerHTML = '<span class="ref">' + VS.v + '절</span>' + (vtxt != null ? esc(vtxt) : '<span style="color:var(--ink3)">(이 절은 본문이 없습니다)</span>');

    // 단어 카드 띠
    var band = '';
    if (!all.length) {
      band = '<div class="wcard" style="pointer-events:none"><span class="wko">원어 자료 없음</span><span class="wpr">이 절은 원어 분해 데이터가 없습니다</span></div>';
    } else {
      for (var i = 0; i < all.length; i++) {
        if (VS.tcount && i === 0) band += '<span class="wlab">표제</span>';
        if (VS.tcount && i === VS.tcount) band += '<span class="wlab">본문</span>';
        var w = all[i], sid = w[2] || '', e = sid ? (B.smap && B.smap[sid]) : null;
        var he = /^H/.test(sid);
        band += '<button class="wcard' + (i === VS.sel ? ' on' : '') + '" data-i="' + i + '">' +
          '<span class="wko">' + esc(e ? shortKo(e) : (w[0] || '')) + '</span>' +
          '<span class="wid">' + esc(sid || '—') + '</span>' +
          '<span class="wlm' + (he ? ' he' : '') + '">' + esc(e ? e[1] : w[0]) + '</span>' +
          '<span class="wpr">' + esc(e ? (e[3] || e[2] || '') : (w[1] || '')) + '</span></button>';
      }
    }
    $('#vsBand').innerHTML = band;
    $$('#vsBand .wcard[data-i]').forEach(function (el) {
      el.onclick = function () { VS.sel = +el.dataset.i; renderSheet(); scrollSelCard(); };
    });
    renderSheetDetail();
    paintStar();
  }
  function scrollSelCard() {
    var on = $('#vsBand .wcard.on');
    if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
  }
  function renderSheetDetail() {
    var box = $('#vsDetail');
    var w = VS.all[VS.sel];
    if (!w) { box.innerHTML = '<div class="vs-empty">이 절의 원어 분해 자료가 없습니다.<br>다른 절을 눌러 보세요.</div>'; return; }
    var sid = w[2] || '', e = sid ? (B.smap && B.smap[sid]) : null;
    var he = /^H/.test(sid);
    var morph = morphKo(w[3]);
    var html = '<div class="vd-top">' +
      '<span class="vd-lemma' + (he ? ' he' : '') + '">' + esc(e ? e[1] : w[0]) + '</span>' +
      (sid ? '<span class="vd-id">' + esc(sid) + '</span>' : '') +
      (sid ? '<button class="vd-open" data-act="open-dict">원어사전 상세 ›</button>' : '') +
      '</div>' +
      '<div class="vd-pron"><b>' + esc(e ? e[2] : w[1]) + '</b> <span>' + esc(e ? (e[3] || '') : '') + '</span>' +
      (e && e[5] ? '<em>' + esc(e[5]) + '</em>' : '') + '</div>' +
      '<div class="vd-sec"><span class="lbl">문법 분해</span><span class="vd-morph">' + esc(morph || '—') + '</span></div>' +
      '<div class="vd-sec"><span class="lbl">한국어 뜻</span><div class="vd-ko">' + esc(e ? (e[6] || '—') : '—') + '</div></div>' +
      (e && e[7] && e[7].length ? '<div class="vd-sec"><span class="lbl">핵심 뜻</span><div class="vd-kws">' + e[7].map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('') + '</div></div>' : '') +
      (e && e[11] && e[11].length ? '<div class="vd-sec"><span class="lbl">관련 어원 스트롱 번호 — 누르면 사전으로</span>' + relChips(e[11]) + '</div>' : '') +
      (e ? '<div class="vd-sec"><span class="lbl">영어 원문(Strong\'s)</span><div class="vd-eng"><b>정의</b>' + esc(e[8] || '') +
        (e[9] ? '<b style="margin-top:6px">KJV 번역</b>' + esc(e[9]) : '') + '</div></div>' : '') +
      '<div class="vd-sec" style="font-size:11px;color:var(--ink3);line-height:1.6">이 절의 표기: <span class="' + (he ? 'orig-he' : 'orig-gr') + '">' + esc(w[0]) + '</span> ' +
      (w[1] ? '(' + esc(w[1]) + ')' : '') + ' · 형태소 ' + esc(w[3] || '') + ' · STEPBible TAHOT/TAGNT</div>';
    box.innerHTML = html;
    var od = box.querySelector('[data-act="open-dict"]');
    if (od) od.onclick = function () { if (sid) openDetail(sid); };
    $$('#vsDetail .relchip').forEach(function (el) { el.onclick = function () { openDetail(el.dataset.s); }; });
  }
  function stepVerse(d) {
    var vc = verseCount(VS.code, VS.ch);
    var nv = VS.v + d;
    if (nv < 1 || nv > vc) return;
    VS.v = nv; VS.sel = 0;
    renderSheet();
    // 아래 액션 시트가 열려 있으면 선택 절도 함께 맞춘다
    if (ACT.open) {
      ACT.v = nv; NOTE.v = nv;
      var b = bookOf(ACT.code);
      if (b) $('#actTitle').textContent = b.ko + ' ' + ACT.ch + '장 ' + nv + '절';
      if (B.book === ACT.code && B.ch === ACT.ch) {
        $$('#bibVerses .vrow.sel').forEach(function (el) { el.classList.remove('sel'); });
        var row = $('#bibVerses .vrow[data-v="' + nv + '"]'); if (row) row.classList.add('sel');
      }
      paintAct();
    }
    var body = $('#vsBody'); if (body) body.scrollTop = 0;
  }
  function bmKey(code, ch, v) { return code + ' ' + ch + ':' + v; }
  function isBm(code, ch, v) { return !!B.bm[bmKey(code, ch, v)]; }
  function toggleBm(code, ch, v) {
    var k = bmKey(code, ch, v);
    if (B.bm[k]) { delete B.bm[k]; toast('북마크를 뺐습니다'); }
    else {
      var vt = verseTextFor(code, ch, v);
      B.bm[k] = { b: code, c: ch, v: v, t: String(vt.text || '').slice(0, 90), at: Date.now() };
      toast('북마크 — ' + bookOf(code).ko + ' ' + ch + ':' + v);
    }
    LSset('bibbm', B.bm); renderBmCount(); paintStar();
    if (!$('#bibBmPanel').hidden) renderBmPanel();
  }
  function paintStar() {
    var on = isBm(VS.code, VS.ch, VS.v);
    var top = $('#vsBm'); if (top) { top.textContent = on ? '★' : '☆'; top.classList.toggle('on', on); }
    var bt = $('#vsBmBtn'); if (bt) bt.textContent = on ? '★ 북마크됨' : '☆ 북마크';
  }
  function verseCopyText() {
    var b = bookOf(VS.code);
    var vt = verseTextFor(VS.code, VS.ch, VS.v);
    var lines = ['[' + (b ? b.ko : VS.code) + ' ' + VS.ch + ':' + VS.v + ' · ' + verLabel(effVer()) + ']'];
    lines.push(vt.text || '');
    lines.push('');
    lines.push('〈원어 분해〉');
    for (var i = 0; i < VS.all.length; i++) {
      var w = VS.all[i], sid = w[2] || '', e = sid ? (B.smap && B.smap[sid]) : null;
      lines.push('· ' + (e ? e[1] : w[0]) + ' (' + (e ? (e[2] + ' · ' + (e[3] || '')) : (w[1] || '')) + ') ' + sid +
        ' [' + morphKo(w[3]) + '] — ' + (e ? (e[6] || '') : ''));
    }
    return lines.join('\n');
  }
  function copyText(t) {
    var done = function () { toast('복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t); });
    } else fallbackCopy(t);
    function fallbackCopy(txt) {
      var ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('복사가 막혔습니다'); }
      document.body.removeChild(ta);
    }
  }

  // ══════════ 원어사전 상세 ══════════
  function openDetail(id, replace) {
    if (!id) return;
    var show = function () {
      renderDetail(id);
      $('#bibDetail').hidden = false;
      if (!replace) navPushLayer('sdetail');
    };
    if (B.smap && B.smap[id]) show();
    else ensureStrong().then(show).catch(function () { toast('원어사전을 불러오지 못했습니다'); });
  }
  function renderDetail(id) {
    SD.id = id;
    var e = B.smap && B.smap[id];
    $('#sdTitle').textContent = '원어사전 · ' + id;
    if (!e) { $('#sdBody').innerHTML = '<div class="vs-empty">사전 항목을 찾지 못했습니다 (' + esc(id) + ').</div>'; return; }
    var he = /^H/.test(id);
    var html = '<div class="sd-lemma' + (he ? ' he' : '') + '">' + esc(e[1]) + '</div>' +
      '<div class="sd-idrow"><span class="sd-id">' + esc(e[0]) + '</span>' +
      '<span class="sd-pron">' + esc(e[2]) + (e[3] ? ' · ' + esc(e[3]) : '') + (e[4] ? '<small>' + esc(e[4]) + '</small>' : '') + '</span>' +
      (e[5] ? '<span class="sd-pos">' + esc(e[5]) + '</span>' : '') + '</div>' +
      '<div class="sd-card"><span class="lbl">한국어 뜻</span><div class="sd-komean">' + esc(e[6] || '—') + '</div>' +
      (e[7] && e[7].length ? '<div class="vd-kws" style="margin-top:9px">' + e[7].map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
      (e[11] && e[11].length ? '<div class="sd-card"><span class="lbl">관련 어원 스트롱 번호 — 누르면 이동</span>' + relChips(e[11]) + '</div>' : '') +
      '<div class="sd-card"><span class="lbl">영어 원문 · Strong\'s 정의</span><div class="sd-eng">' +
      '<p>' + esc(e[8] || '—') + '</p>' +
      (e[9] ? '<p><b>KJV</b>' + esc(e[9]) + '</p>' : '') +
      (e[10] ? '<p><b>어원</b>' + esc(e[10]) + '</p>' : '') + '</div></div>' +
      '<div class="sd-btns"><button id="sdCopy">뜻 복사</button><button class="main" id="sdCloseB">닫기</button></div>';
    $('#sdBody').innerHTML = html;
    $('#sdBody').scrollTop = 0;
    $$('#sdBody .relchip').forEach(function (el) { el.onclick = function () { openDetail(el.dataset.s, true); }; });
    var cp = $('#sdCopy'); if (cp) cp.onclick = function () {
      copyText(e[1] + ' (' + e[2] + ' / ' + (e[3] || '') + ') ' + e[0] + ' — ' + (e[6] || ''));
    };
    var cb = $('#sdCloseB'); if (cb) cb.onclick = function () { navCloseLayer('sdetail'); };
  }

  // ══════════ 히스토리(뒤로가기) 연결 ══════════
  function navPushLayer(l) {
    var n = window.__seojae;
    if (n && n.navPush) n.navPush(l);
  }
  function navCloseLayer(l) {
    var n = window.__seojae;
    if (n && n.navClose) n.navClose(l); else forceClose(l);
  }
  function forceClose(l) {
    if (l === 'biptoc') $('#bibToc').hidden = true;
    else if (l === 'vact') hideAct();
    else if (l === 'vnote') hideNoteDialog();
    else if (l === 'vcmp') hideCmp();
    else if (l === 'vver') hideVerMenu();
    else if (l === 'vsheet') $('#bibSheet').hidden = true;
    else if (l === 'sdetail') $('#bibDetail').hidden = true;
  }
  function focusSearchFromOverlay() {
    var n = window.__seojae;
    // 겹쳐 열린 원어 시트·사전 상세·액션 시트·역본비교를 한번에 닫고 검색창으로 간다
    if (n && n.navClose) {
      if (n.navHas && n.navHas('vact')) n.navClose('vact');
      else if (n.navHas && n.navHas('vsheet')) n.navClose('vsheet');
      else if (n.navHas && n.navHas('sdetail')) n.navClose('sdetail');
    }
    setTimeout(function () {
      var el = $('#bibQ'); if (!el) return;
      try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
      try { el.focus(); } catch (e2) {}
    }, 170);
  }

  // ══════════ 북마크 패널 ══════════
  function renderBmPanel() {
    var keys = Object.keys(B.bm).sort(function (a, b) { return (B.bm[b].at || 0) - (B.bm[a].at || 0); });
    var html = '<h4>★ 북마크한 절 ' + keys.length + '개</h4>';
    if (!keys.length) html += '<div style="font-size:12px;color:var(--ink3)">절을 눌러 시트에서 ☆ 북마크를 누르면 여기에 모입니다.</div>';
    html += keys.map(function (k) {
      var x = B.bm[k], b = bookOf(x.b);
      return '<button class="bm-item" data-b="' + esc(x.b) + '" data-c="' + x.c + '" data-v="' + x.v + '">' +
        '<b>' + esc(b ? b.ko : x.b) + ' ' + x.c + ':' + x.v + '</b>' + esc(x.t || '') + '</button>';
    }).join('');
    $('#bibBmPanel').innerHTML = html;
    $$('#bibBmPanel .bm-item').forEach(function (el) {
      el.onclick = function () {
        var code = el.dataset.b, ch = +el.dataset.c, v = +el.dataset.v;
        $('#bibBmPanel').hidden = true;
        B.book = code; B.ch = ch; LSset('bib.book', code); LSset('bib.ch', ch);
        renderBar();
        loadBook(code).then(function () { renderAll(); flashVerse(v); openAct(code, ch, v); });
      };
    });
  }

  // ══════════ 이벤트 연결 ══════════
  function applyBibFont() {
    var el = $('#bibVerses');
    if (el) el.style.setProperty('--bib-fs', B.fontSize + 'px');
  }
  function bind() {
    applyBibFont();
    $('#bibFontDown').onclick = function () {
      B.fontSize = Math.max(12, B.fontSize - 1);
      LSset('bib.font', B.fontSize);
      applyBibFont();
      toast('글자 크기 ' + B.fontSize + 'px');
    };
    $('#bibFontUp').onclick = function () {
      B.fontSize = Math.min(26, B.fontSize + 1);
      LSset('bib.font', B.fontSize);
      applyBibFont();
      toast('글자 크기 ' + B.fontSize + 'px');
    };
    $('#bibPick').onclick = tocOpen;
    $('#bibPrevCh').onclick = function () { gotoChapter(B.ch - 1); };
    $('#bibNextCh').onclick = function () { gotoChapter(B.ch + 1); };
    // 이전/다음 장 바 (v31)
    var navP = $('#bibNavPrev'), navN = $('#bibNavNext');
    if (navP) navP.onclick = function () { if (this.__t) navChapter(-1); };
    if (navN) navN.onclick = function () { if (this.__t) navChapter(1); };
    bindSwipe();
    // 역본 배지 → 역본 선택 메뉴 (v21: 개역개정·표준새번역·현대어성경·개역한글)
    $('#bibVerBtn').onclick = function () {
      if ($('#bibVerMenu').hidden) openVerMenu(); else closeVerMenu();
    };
    $$('#bibVerMenu .vopt').forEach(function (b) {
      b.onclick = function () { chooseVer(b.dataset.v); };
    });
    $('#bibVerMenuClose').onclick = function () { closeVerMenu(); };
    $('#bibBmBtn').onclick = function () {
      var p = $('#bibBmPanel');
      p.hidden = !p.hidden;
      if (!p.hidden) renderBmPanel();
    };
    $('#bibQ').oninput = function () {
      B.q = this.value;
      $('#bibQX').hidden = !this.value;
      renderSearchUI();
    };
    $('#bibQX').onclick = function () { $('#bibQ').value = ''; B.q = ''; this.hidden = true; renderSearchUI(); };

    // 목차 검색
    $('#btClose').onclick = tocClose;
    $('#btQ').oninput = function () {
      T.filter = this.value;
      $('#btQX').hidden = !this.value;
      renderTocBooks();
    };
    $('#btQ').onkeydown = function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var l = tocFiltered();
        if (l.length === 1) tocPickBook(l[0].id);
        else if (l.length > 1) { this.blur(); }
      }
    };
    $('#btQX').onclick = function () {
      T.filter = ''; $('#btQ').value = ''; this.hidden = true; renderTocBooks();
    };
    $('#btKb').onclick = function () { $('#btQ').focus(); };
    $$('#btKeys button').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.k;
        if (k === 'back') T.filter = T.filter.slice(0, -1);
        else T.filter += k;
        var inp = $('#btQ'); inp.value = T.filter;
        $('#btQX').hidden = !T.filter;
        renderTocBooks();
      };
    });

    // 절 시트
    $('#vsClose').onclick = function () { navCloseLayer('vsheet'); };
    $('#vsPrev').onclick = function () { stepVerse(-1); };
    $('#vsNext').onclick = function () { stepVerse(1); };
    $('#vsSearch').onclick = focusSearchFromOverlay;
    $('#vsBm').onclick = function () { toggleBm(VS.code, VS.ch, VS.v); };
    $('#vsBmBtn').onclick = function () { toggleBm(VS.code, VS.ch, VS.v); };
    $('#vsCopy').onclick = function () { copyText(verseCopyText()); };
    $('#vsDictBtn').onclick = function () {
      var w = VS.all[VS.sel]; var sid = w && w[2];
      if (!sid) { toast('이 단어는 사전 항목이 없습니다'); return; }
      openDetail(sid);
    };

    // 하단 액션 시트 (v20)
    $('#bibActBack').onclick = function () { closeAct(); };
    $('#actCancel').onclick = function () { closeAct(); };
    $$('#actHl .hldot').forEach(function (bt) {
      bt.onclick = function () { if (ACT.code) setHighlight(ACT.code, ACT.ch, ACT.v, bt.dataset.c || ''); };
    });
    $('#actBm').onclick = function () {
      if (!ACT.open) return;
      toggleBm(ACT.code, ACT.ch, ACT.v);
      if (B.book === ACT.code && B.ch === ACT.ch && !B.q.trim()) renderVerses();
      paintAct();
    };
    $('#actCopy').onclick = function () { if (ACT.open) copyText(verseCopyPlainText(ACT.code, ACT.ch, ACT.v)); };
    $('#actNote').onclick = openNoteDialog;
    $('#actCmp').onclick = openCmp;
    $('#actStrong').onclick = function () { if (ACT.open) openVerse(ACT.code, ACT.ch, ACT.v); };

    // 노트 팝업
    $('#noteSave').onclick = function () { saveNote(false); };
    $('#noteDel').onclick = function () { saveNote(true); };
    $('#noteCancel').onclick = function () { navCloseLayer('vnote'); };
    $('#bibNote').onclick = function (e) { if (e.target === this) navCloseLayer('vnote'); };

    // 역본비교 시트 (v21 — 절 이동 바·모두복사)
    $('#cmpClose').onclick = function () { navCloseLayer('vcmp'); };
    $('#cmpPrev').onclick = function () { cmpStep(-1); };
    $('#cmpNext').onclick = function () { cmpStep(1); };
    $('#cmpCopy').onclick = function () { copyText(cmpCopyText()); };
    $('#bibCmp').onclick = function (e) { if (e.target === this) navCloseLayer('vcmp'); };

    // 사전 상세
    $('#sdClose').onclick = function () { navCloseLayer('sdetail'); };
    $('#sdSearch').onclick = focusSearchFromOverlay;
  }

  // ── 좌우 스와이프로 이전/다음 장 (v31) ──
  //   세로 스크롤·시트/모달 열림·글자 선택은 무시한다.
  //   dx > 70px && |dx| > |dy| * 1.8, 40ms < 걸린 시간 < 900ms, 손가락 하나만.
  function swipeBlocked() {
    var ids = ['bibAct', 'bibNote', 'bibCmp', 'bibSheet', 'bibDetail', 'bibToc', 'bibVerMenu', 'bibTools', 'reader', 'tocBack'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && !el.hidden) return true;
    }
    return false;
  }
  function bindSwipe() {
    var pane = document.getElementById('pane-bible');
    if (!pane) return;
    var SW = { x: 0, y: 0, t: 0, on: false };
    pane.addEventListener('touchstart', function (e) {
      SW.on = false;
      if (!e.touches || e.touches.length !== 1) return;
      if (swipeBlocked()) return;
      if (pane.hidden) return;
      var t = e.touches[0];
      SW.x = t.clientX; SW.y = t.clientY; SW.t = Date.now(); SW.on = true;
    }, { passive: true });
    pane.addEventListener('touchend', function (e) {
      if (!SW.on) return;
      SW.on = false;
      if (!e.changedTouches || e.changedTouches.length !== 1) return;
      if (swipeBlocked()) return;
      var dt = Date.now() - SW.t;
      if (dt < 40 || dt > 900) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - SW.x, dy = t.clientY - SW.y;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      // 스와이프 직후 같은 자리의 절 클릭(액션 시트)이 열리지 않게 잠깐 막는다
      SW.suppressUntil = Date.now() + 450;
      navChapter(dx < 0 ? 1 : -1);
    }, { passive: true });
    pane.addEventListener('touchcancel', function () { SW.on = false; }, { passive: true });
    pane.addEventListener('click', function (e) {
      if (SW.suppressUntil && Date.now() < SW.suppressUntil) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
  }

  S.Bible = {
    open: open,
    openVerse: openVerse,
    openAct: openAct,
    openCompare: openCmp,
    closeAct: closeAct,
    openToc: tocOpen,
    openDetail: openDetail,
    search: function (q) { if (q != null) { $('#bibQ').value = q; B.q = q; $('#bibQX').hidden = !q; } renderSearchUI(); },
    goto: function (book, ch, v) { tocJumpBook(book, ch, v); },
    gotoVerse: function (book, ch, v) { tocJumpBook(book, ch, v); },
    navChapter: navChapter,
    load: function (code) { return loadBook(code); },
    verseText: function (code, ch, v) { var t = verseTextFor(code, ch, v); return (t && t.text != null) ? String(t.text) : ''; },
    history: function () { return B.hist.slice(); },
    openNoteFor: function (book, ch, v) {
      if (!bookOf(book)) return;
      B.book = book; B.ch = ch; LSset('bib.book', book); LSset('bib.ch', ch);
      renderBar();
      loadBook(book).then(function () {
        renderAll();
        openAct(book, ch, v);
        openNoteDialog();
      }).catch(function () {});
    },
    _forceCloseToc: function () { forceClose('biptoc'); },
    _forceCloseAct: function () { forceClose('vact'); },
    _forceCloseNote: function () { forceClose('vnote'); },
    _forceCloseCmp: function () { forceClose('vcmp'); },
    _forceCloseSheet: function () { forceClose('vsheet'); },
    _forceCloseDetail: function () { forceClose('sdetail'); },
    _forceCloseVer: function () { hideVerMenu(); },
    setVer: function (v) { chooseVer(v); },
    state: function () {
      return { book: B.book, ch: B.ch, ver: effVer(), verWant: B.ver, gkj: B.vs.gkj.state, rnksv: B.vs.rnksv.state, modern: B.vs.modern.state, klb: B.vs.klb.state, kb: B.vs.kb.state,
        vmenu: !$('#bibVerMenu').hidden, strong: !!B.strong, morph: !!B.morph,
        q: B.q, act: !$('#bibAct').hidden, actV: ACT.v, actTitle: $('#actTitle') ? $('#actTitle').textContent : '',
        cmp: !$('#bibCmp').hidden, cmpV: CMP.v, noteDlg: !$('#bibNote').hidden,
        hl: Object.keys(B.hl).length, notes: Object.keys(B.notes).length,
        sheet: !$('#bibSheet').hidden, vs: VS.v, sel: VS.sel, detail: !$('#bibDetail').hidden, sd: SD.id,
        toc: !$('#bibToc').hidden, bm: Object.keys(B.bm).length };
    },
    _LS: B
  };

  function tocJumpBook(book, ch, v) {
    if (!bookOf(book)) return;
    B.book = book; B.ch = ch || 1; LSset('bib.book', book); LSset('bib.ch', B.ch);
    renderBar();
    loadBook(book).then(function () { renderAll(); if (v) { flashVerse(v); openAct(book, B.ch, v); } });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();

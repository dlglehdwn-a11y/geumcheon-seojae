/* 금천 사역서재 — 📖 성경 기능 모음 바텀시트 (v31)
 *  성경·원어 탭 메타 바의 [☰ 기능 모음] 버튼 → 4열 아이콘 그리드
 *   히스토리 · 북마크 · 형광펜만 · 마이노트 · 이어읽기 · 성경읽기표 · 주기도문 · 사도신경
 *  기존 형광펜(bibhl)·노트(bibnote)·북마크(bibbm)·읽던 위치(bib.book/bib.ch)와 그대로 연동한다.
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
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.add('on'); clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('on'); }, 1900);
  }
  function B() { return S.Bible._LS; }
  function History() { return S.Bible.history(); }

  var HL_KO = { pink: '분홍', orange: '주황', yellow: '노랑', green: '초록', blue: '파랑', purple: '보라' };

  // 개역개정 본문 — 주기도문(마태복음 6:9-13) / 사도신경(전통 개역개정 예배용)
  var PRAYER = '하늘에 계신 우리 아버지여\n이름이 거룩히 여김을 받으시오며\n나라가 임하시오며\n뜻이 하늘에서 이루어진 것 같이 땅에서도 이루어지이다\n오늘 우리에게 일용할 양식을 주시옵고\n우리가 우리에게 죄 지은 자를 사하여 준 것 같이\n우리 죄를 사하여 주시옵고\n우리를 시험에 들게 하지 마시옵고\n다만 악에서 구하시옵소서\n(나라와 권세와 영광이 아버지께 영원히 있사옵나이다. 아멘)';
  var CREED = '전능하사 천지를 만드신 하나님 아버지를 내가 믿사오며,\n그 외아들 우리 주 예수 그리스도를 믿사오니,\n이는 성령으로 잉태하사 동정녀 마리아에게 나시고,\n본디오 빌라도에게 고난을 받으사\n십자가에 못 박혀 죽으시고,\n장사한 지 사흘 만에 죽은 자 가운데서 다시 살아나시며,\n하늘에 오르사 전능하신 하나님 우편에 앉아 계시다가,\n저리로서 산 자와 죽은 자를 심판하러 오시리라.\n성령을 믿사오며,\n거룩한 공회와 성도가 서로 교통하는 것과\n죄를 사하여 주시는 것과\n몸이 다시 사는 것과\n영원히 사는 것을 믿사옵나이다. 아멘.';

  function plan() { var p = LSget('bibplan', {}); return (p && typeof p === 'object' && !Array.isArray(p)) ? p : {}; }
  function planHas(p, code, ch) { return !!p[code + ':' + ch]; }
  function planTotal() {
    var b = B().meta ? B().meta.books : [], n = 0;
    for (var i = 0; i < b.length; i++) n += b[i].chs.length;
    return n;
  }

  function timeAgo(at) {
    if (!at) return '';
    var d = Date.now() - at;
    if (d < 60000) return '방금 전';
    var m = Math.floor(d / 60000);
    if (m < 60) return m + '분 전';
    var h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    var dd = Math.floor(h / 24);
    if (dd < 30) return dd + '일 전';
    var t = new Date(at);
    return (t.getMonth() + 1) + '/' + t.getDate();
  }

  function canonOrder() {
    var o = {}, bs = B().meta ? B().meta.books : [];
    for (var i = 0; i < bs.length; i++) o[bs[i].id] = i;
    return o;
  }
  function byCanon(keys) {
    var ord = canonOrder();
    return keys.slice().sort(function (a, b) {
      var pa = a.split(' '), pb = b.split(' ');
      var ca = pa[1].split(':'), cb = pb[1].split(':');
      return ((ord[pa[0]] == null ? 999 : ord[pa[0]]) - (ord[pb[0]] == null ? 999 : ord[pb[0]]))
        || (+ca[0] - +cb[0]) || (+ca[1] - +cb[1]);
    });
  }

  /* ── 시트 열기/닫기 ───────────────────────────────────── */
  function hideTools() {
    var s = $('#bibTools'); if (s) s.hidden = true;
    var bk = $('#bibToolsBack'); if (bk) bk.hidden = true;
  }
  function closeTools() {
    var n = window.__seojae;
    if (n && n.navClose) n.navClose('vtools'); else hideTools();
  }
  // 시트를 닫고(뒤로가기 기록 정리 포함) 다음 동작을 이어 간다.
  //   navClose 의 history.back() 이 끝난 뒤에 이동해야 액션 시트 층이 꼬이지 않는다.
  function closeThen(fn) {
    var n = window.__seojae;
    if (n && n.navHas && n.navHas('vtools')) {
      var done = false;
      var run = function () {
        if (done) return; done = true;
        window.removeEventListener('popstate', run);
        fn();
      };
      window.addEventListener('popstate', run);
      closeTools();
      setTimeout(run, 350);
    } else {
      hideTools();
      fn();
    }
  }
  function showGrid() {
    var g = $('#btoolsGrid'), p = $('#btoolsPanel');
    if (!g || !p) return;
    g.hidden = false; p.hidden = true;
    var body = $('#btoolsPBody'); if (body) body.innerHTML = '';
    refreshContinue();
  }
  function refreshContinue() {
    var el = $('#btileContBadge'); if (!el) return;
    var h = History();
    var cur = (h && h.length) ? h[0] : { b: B().book, c: B().ch };
    var bm = S.Bible && S.Bible._LS && B().meta ? (function () {
      var bs = B().meta.books;
      for (var i = 0; i < bs.length; i++) if (bs[i].id === cur.b) return bs[i];
      return null;
    })() : null;
    el.textContent = bm ? (bm.ab + cur.c) : '—';
    el.title = bm ? (bm.ko + ' ' + cur.c + '장') : '';
  }
  function setPanel(title, sub, html) {
    $('#btoolsGrid').hidden = true;
    $('#btoolsPanel').hidden = false;
    $('#btoolsPTitle').textContent = title;
    $('#btoolsPSub').textContent = sub || '';
    var body = $('#btoolsPBody');
    body.innerHTML = html;
    body.scrollTop = 0;
  }
  function openTools() {
    var s = $('#bibTools'), bk = $('#bibToolsBack');
    if (!s || !s.hidden) return;
    showGrid();
    s.hidden = false; bk.hidden = false;
    var n = window.__seojae; if (n && n.navPush) n.navPush('vtools');
  }

  /* ── 기능별 패널 ──────────────────────────────────────── */
  function renderHistory() {
    var h = History(), html = '';
    if (!h.length) html = '<div class="btools-empty">아직 읽은 기록이 없습니다.<br>성경을 읽으면 여기에 차례로 쌓입니다.</div>';
    else {
      html = h.map(function (x) {
        var b = S.Bible._LS && B().meta ? (function () { var bs = B().meta.books; for (var i = 0; i < bs.length; i++) if (bs[i].id === x.b) return bs[i]; return null; })() : null;
        if (!b) return '';
        return '<button class="titem" type="button" data-go-book="' + esc(x.b) + '" data-go-ch="' + x.c + '">'
          + '<span class="titem-main"><b>' + esc(b.ko) + ' ' + x.c + '장</b>'
          + '<span class="titem-sub">' + esc(b.ab) + ' · ' + esc(b.cat || '') + '</span></span>'
          + '<span class="titem-meta">' + esc(timeAgo(x.at)) + '</span>'
          + '<span class="titem-go">›</span></button>';
      }).join('');
    }
    setPanel('히스토리', h.length + '개 기록', html);
  }

  function renderBookmarks() {
    var bm = B().bm || {};
    var keys = Object.keys(bm).sort(function (a, b) { return (bm[b].at || 0) - (bm[a].at || 0); });
    var html = '';
    if (!keys.length) html = '<div class="btools-empty">북마크한 절이 없습니다.<br>절을 눌러 시트에서 ☆ 북마크를 누르면 여기에 모입니다.</div>';
    else {
      html = keys.map(function (k) {
        var x = bm[k]; var b = null, bs = B().meta.books;
        for (var i = 0; i < bs.length; i++) if (bs[i].id === x.b) b = bs[i];
        if (!b) return '';
        return '<button class="titem" type="button" data-go-book="' + esc(x.b) + '" data-go-ch="' + x.c + '" data-go-v="' + x.v + '">'
          + '<span class="thl-star">★</span>'
          + '<span class="titem-main"><b>' + esc(b.ko) + ' ' + x.c + ':' + x.v + '</b>'
          + '<span class="titem-sub">' + esc(x.t || '') + '</span></span>'
          + '<span class="titem-go">›</span></button>';
      }).join('');
    }
    setPanel('북마크', keys.length + '개 절', html);
  }

  function renderHighlights() {
    var hl = B().hl || {};
    var keys = byCanon(Object.keys(hl));
    if (!keys.length) {
      setPanel('형광펜만', '0개 절', '<div class="btools-empty">형광펜을 칠한 절이 없습니다.<br>절을 눌러 시트에서 색을 고르면 여기에 모입니다.</div>');
      return;
    }
    setPanel('형광펜만', keys.length + '개 절', '<div class="btools-empty">불러오는 중…</div>');
    var need = {}, done = 0;
    keys.forEach(function (k) { need[k.split(' ')[0]] = 1; });
    var list = Object.keys(need);
    if (!list.length) return paintHighlights(keys);
    Promise.all(list.map(function (code) { return S.Bible.load(code).catch(function () { return null; }); })).then(function () {
      paintHighlights(keys);
    }, function () { paintHighlights(keys); });
  }
  function paintHighlights(keys) {
    var hl = B().hl || {};
    var bs = B().meta.books, byId = {};
    for (var i = 0; i < bs.length; i++) byId[bs[i].id] = bs[i];
    var html = keys.map(function (k) {
      var p = k.split(' '), cv = p[1].split(':');
      var code = p[0], ch = +cv[0], v = +cv[1], b = byId[code];
      if (!b) return '';
      var txt = S.Bible.verseText(code, ch, v);
      if (txt.length > 110) txt = txt.slice(0, 110) + '…';
      var c = hl[k] || '';
      return '<button class="titem" type="button" data-go-book="' + esc(code) + '" data-go-ch="' + ch + '" data-go-v="' + v + '">'
        + '<span class="thl-dot c-' + esc(c) + '" title="' + esc(HL_KO[c] || c) + ' 형광펜"></span>'
        + '<span class="titem-main"><b>' + esc(b.ko) + ' ' + ch + ':' + v + '</b>'
        + '<span class="titem-sub">' + esc(txt) + '</span></span>'
        + '<span class="titem-go">›</span></button>';
    }).join('');
    $('#btoolsPBody').innerHTML = html || '<div class="btools-empty">형광펜을 칠한 절이 없습니다.</div>';
  }

  function renderNotes() {
    var notes = B().notes || {};
    var keys = byCanon(Object.keys(notes));
    var bs = B().meta.books, byId = {};
    for (var i = 0; i < bs.length; i++) byId[bs[i].id] = bs[i];
    var html = '';
    if (!keys.length) html = '<div class="btools-empty">쓰신 노트가 없습니다.<br>절을 눌러 시트에서 ✎ 노트를 누르면 여기에 모입니다.</div>';
    else {
      html = keys.map(function (k) {
        var p = k.split(' '), cv = p[1].split(':');
        var code = p[0], ch = +cv[0], v = +cv[1], b = byId[code];
        if (!b) return '';
        return '<button class="titem" type="button" data-note-book="' + esc(code) + '" data-note-ch="' + ch + '" data-note-v="' + v + '">'
          + '<span class="thl-note">✎</span>'
          + '<span class="titem-main"><b>' + esc(b.ko) + ' ' + ch + ':' + v + '</b>'
          + '<span class="titem-sub">' + esc(String(notes[k] || '')) + '</span></span>'
          + '<span class="titem-meta">편집</span><span class="titem-go">›</span></button>';
      }).join('');
    }
    setPanel('마이노트', keys.length + '개 노트', html);
  }

  function renderPlan() {
    var p = plan(), books = B().meta.books;
    var total = 0, read = 0;
    var html = '<div class="bplan-top">'
      + '<div class="bplan-line"><b>성경읽기표</b><span id="bplanCount">—</span></div>'
      + '<div class="bplan-bar"><i id="bplanBar" style="width:0%"></i></div>'
      + '<p class="bplan-note">읽은 장을 누르면 체크됩니다. 이 기기에 저장됩니다.</p></div><div class="bplan-books">';
    var blocks = [];
    books.forEach(function (b) {
      var chs = b.chs.length, done = 0, chips = '';
      for (var c = 1; c <= chs; c++) {
        var on = planHas(p, b.id, c); if (on) done++;
        chips += '<button type="button" class="chapchip' + (on ? ' on' : '') + '" data-plan-book="' + esc(b.id) + '" data-plan-ch="' + c + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + c + '</button>';
      }
      total += chs; read += done;
      blocks.push('<section class="bplan-book" data-plan-sec="' + esc(b.id) + '">'
        + '<div class="bplan-bhd"><b>' + esc(b.ko) + '</b><small>' + esc(b.ab) + '</small><span class="bplan-bcnt" data-plan-cnt="' + esc(b.id) + '">' + done + '/' + chs + '</span></div>'
        + '<div class="bplan-chs">' + chips + '</div></section>');
    });
    html += blocks.join('') + '</div>';
    setPanel('성경읽기표', books.length + '권 · ' + total + '장', html);
    paintPlanProgress(read, total);
  }
  function paintPlanProgress(read, total) {
    if (total == null) { total = planTotal(); read = 0; var p = plan(), bs = B().meta.books;
      bs.forEach(function (b) { for (var c = 1; c <= b.chs.length; c++) if (planHas(p, b.id, c)) read++; }); }
    var pct = total ? Math.round(read / total * 1000) / 10 : 0;
    var c = $('#bplanCount'); if (c) c.textContent = read.toLocaleString('ko-KR') + ' / ' + total.toLocaleString('ko-KR') + '장 (' + pct + '%)';
    var bar = $('#bplanBar'); if (bar) bar.style.width = pct + '%';
    return pct;
  }

  function renderPrayer() {
    var html = '<div class="bprayer"><p class="bprayer-src">개역개정 · 마태복음 6:9-13</p>'
      + '<div class="bprayer-text" id="btoolsPrayer">' + esc(PRAYER).replace(/\n/g, '<br>') + '</div>'
      + '<button type="button" class="btools-copy" data-copy-text="prayer">주기도문 전문 복사</button></div>';
    setPanel('주기도문', '개역개정', html);
  }
  function renderCreed() {
    var html = '<div class="bprayer"><p class="bprayer-src">개역개정 · 사도신경</p>'
      + '<div class="bprayer-text" id="btoolsCreed">' + esc(CREED).replace(/\n/g, '<br>') + '</div>'
      + '<button type="button" class="btools-copy" data-copy-text="creed">사도신경 전문 복사</button></div>';
    setPanel('사도신경', '개역개정', html);
  }

  function copyText(t) {
    var done = function () { toast('복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t); });
    } else fallbackCopy(t);
    function fallbackCopy(txt) {
      var ta = document.createElement('textarea'); ta.value = txt;
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('복사가 막혔습니다'); }
      document.body.removeChild(ta);
    }
  }

  /* ── 패널 안 클릭(이동·편집·읽기표) ───────────────────── */
  function onPanelClick(e) {
    var t = e.target;
    var chip = t.closest ? t.closest('.chapchip') : null;
    if (chip) {
      var code = chip.getAttribute('data-plan-book'), ch = +chip.getAttribute('data-plan-ch');
      var p = plan();
      var on = !planHas(p, code, ch);
      if (on) p[code + ':' + ch] = 1; else delete p[code + ':' + ch];
      LSset('bibplan', p);
      chip.classList.toggle('on', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      // 책별 진행
      var bs = B().meta.books, sec = null;
      for (var i = 0; i < bs.length; i++) if (bs[i].id === code) sec = bs[i];
      if (sec) {
        var done = 0;
        for (var c = 1; c <= sec.chs.length; c++) if (planHas(p, code, c)) done++;
        var cnt = document.querySelector('[data-plan-cnt="' + code + '"]'); if (cnt) cnt.textContent = done + '/' + sec.chs.length;
      }
      paintPlanProgress();
      return;
    }
    var cp = t.closest ? t.closest('[data-copy-text]') : null;
    if (cp) { copyText(cp.getAttribute('data-copy-text') === 'creed' ? CREED : PRAYER); return; }
    var note = t.closest ? t.closest('[data-note-book]') : null;
    if (note) {
      var nb = note.getAttribute('data-note-book'), nc = +note.getAttribute('data-note-ch'), nv = +note.getAttribute('data-note-v');
      closeThen(function () { S.Bible.openNoteFor(nb, nc, nv); });
      return;
    }
    var go = t.closest ? t.closest('[data-go-book]') : null;
    if (go) {
      var gb = go.getAttribute('data-go-book'), gc = +go.getAttribute('data-go-ch'), gv = +go.getAttribute('data-go-v') || 0;
      closeThen(function () { S.Bible.gotoVerse(gb, gc, gv > 0 ? gv : undefined); });
      return;
    }
  }

  function onGridClick(e) {
    var t = e.target.closest ? e.target.closest('[data-tool]') : null;
    if (!t) return;
    var tool = t.getAttribute('data-tool');
    if (tool === 'continue') {
      var h = History();
      var cur = (h && h.length) ? h[0] : { b: B().book, c: B().ch };
      closeThen(function () { S.Bible.gotoVerse(cur.b, cur.c); });
      return;
    }
    if (tool === 'history') return renderHistory();
    if (tool === 'bookmarks') return renderBookmarks();
    if (tool === 'highlight') return renderHighlights();
    if (tool === 'notes') return renderNotes();
    if (tool === 'plan') return renderPlan();
    if (tool === 'prayer') return renderPrayer();
    if (tool === 'creed') return renderCreed();
  }

  function bind() {
    var btn = $('#bibToolsBtn'); if (btn) btn.onclick = openTools;
    var grid = $('#btoolsGrid'); if (grid) grid.addEventListener('click', onGridClick);
    var body = $('#btoolsPBody'); if (body) body.addEventListener('click', onPanelClick);
    var close = $('#btoolsClose'); if (close) close.onclick = closeTools;
    var backdrop = $('#bibToolsBack'); if (backdrop) backdrop.onclick = closeTools;
    var pback = $('#btoolsBack'); if (pback) pback.onclick = function () { showGrid(); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('#bibTools') && !$('#bibTools').hidden) closeTools();
    });
    S.Bible._forceCloseTools = function () { hideTools(); };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();

/* 금천 사역서재 — 드라이브 자료층
 * 서재 목록·책 본문·악보는 오직 로그인한 구글 계정의 드라이브 REST API로만 받는다.
 * 저장소(공개 코드)에는 목록도, 파일 ID도, 키도 두지 않는다 — 이름으로 찾아 쓴다.
 */
(function () {
  'use strict';
  var S = (window.SEOJAE = window.SEOJAE || {});
  var CONF = window.SEOJAE_CONF;
  var API_ROOT = 'https://www.googleapis.com/drive/v3';
  var ID_KEY = 'seojae.ids';
  var SCORE_CACHE = 'seojae-scores';

  var ids = LSget(ID_KEY) || {};
  var bookCat = null, songCat = null, checklist = null;
  var TXT = {};                       // id -> { pages:[{n,t}], at }
  var TXT_ORDER = [];                 // 최근 사용 순 (최대 3권 유지)
  var SCOREMAP = {};                  // id -> objectURL
  var inflight = {};                  // 같은 파일 동시 요청 합치기

  function LSget(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function LSset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function authError(cause) {
    var e = new Error('구글 로그인이 만료됐어요');
    e.code = 'AUTH';
    if (cause) e.cause = cause;
    return e;
  }

  // 요청 전에 쓸 토큰 확보 — 만료됐으면 무음 갱신(requestAccessToken({prompt:''}))을 1회 시도한다
  function ensureToken() {
    var t = '';
    try { t = S.Auth.token(); } catch (e) { t = ''; }
    if (t) return Promise.resolve(t);
    return S.Auth.refresh().catch(function (e) {
      if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
      throw authError(e);
    });
  }

  // Authorization 를 붙여 fetch 하고, 401 이면 무음 갱신을 강제로 한 번 더 받아 같은 요청을 그대로 재시도한다.
  // 갱신까지 실패하면 code:'AUTH' 오류 → 화면이 "구글 로그인이 만료됐어요" + [다시 로그인하기]를 띄운다.
  function authedFetch(url, opts, forced) {
    opts = opts || {};
    return ensureToken().then(function (t) {
      var o = {}, h = {};
      for (var k in opts) o[k] = opts[k];
      for (var hk in (opts.headers || {})) h[hk] = opts.headers[hk];
      h.Authorization = 'Bearer ' + t;
      o.headers = h;
      return fetch(url, o);
    }).then(function (r) {
      if (r.status !== 401) return r;
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {}
      if (forced) throw authError('401');
      return S.Auth.refresh(true).catch(function (e) {
        if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
        throw authError(e);
      }).then(function () {
        return authedFetch(url, opts, true);
      });
    });
  }

  function drive(path, params) {
    var qs = params ? ('?' + new URLSearchParams(params).toString()) : '';
    return authedFetch(API_ROOT + path + qs).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) {
          var msg = '드라이브 응답 ' + r.status;
          try { var j = JSON.parse(t); if (j.error && j.error.message) msg += ' — ' + j.error.message; } catch (e) {}
          throw new Error(msg);
        });
      }
      return r;
    });
  }

  function findId(name, force) {
    var hit = ids[name];
    if (hit && !force) return Promise.resolve(hit);
    var q = "name = '" + String(name).replace(/'/g, "\\'") + "' and trashed = false";
    return drive('/files', {
      q: q, fields: 'files(id,name,modifiedTime,size)', orderBy: 'modifiedTime desc', pageSize: 10,
      supportsAllDrives: true, includeItemsFromAllDrives: true
    }).then(function (r) { return r.json(); }).then(function (j) {
      var f = (j.files || [])[0];
      if (!f) throw new Error('드라이브에서 「' + name + '」 파일을 찾지 못했습니다');
      ids[name] = f.id; LSset(ID_KEY, ids);
      return f.id;
    });
  }

  function getText(name, force) {
    var key = 'file:' + name;
    if (inflight[key]) return inflight[key];
    inflight[key] = findId(name, force).then(function (id) {
      return drive('/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: true });
    }).then(function (r) { return r.text(); }).then(function (t) {
      delete inflight[key];
      return t;
    }).catch(function (e) {
      delete inflight[key];
      // 저장해 둔 ID가 낡았으면 이름으로 다시 찾아 한 번 더
      if (/ 404 /.test(' ' + e.message + ' ') || /404/.test(e.message)) {
        delete ids[name]; LSset(ID_KEY, ids);
        return findId(name, true).then(function (id) {
          return drive('/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: true });
        }).then(function (r) { return r.text(); });
      }
      throw e;
    });
    return inflight[key];
  }

  // ── 목록 ──────────────────────────────────────────────────
  function books() {
    if (bookCat) return Promise.resolve(bookCat);
    return getText(CONF.FILES.books).then(function (t) {
      var j = JSON.parse(t);
      bookCat = { count: j.count, pages: j.pages, notebooks: j.notebooks, v: j.v, list: j.books };
      return bookCat;
    });
  }
  function songs() {
    if (songCat) return Promise.resolve(songCat);
    return getText(CONF.FILES.songs).then(function (t) {
      var j = JSON.parse(t);
      songCat = { count: j.count, scores: j.scores, paces: j.paces, tags: j.tags, list: j.songs };
      return songCat;
    });
  }
  function checklistText() {
    if (checklist !== null) return Promise.resolve(checklist);
    return getText(CONF.FILES.checklist).then(function (t) { checklist = t; return t; })
      .catch(function (e) { if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e; checklist = ''; return ''; });
  }

  /** 앱 설정(제미나이 키·역본 파일 ID) — 동주 님 드라이브의 비공개 파일에서 읽는다(한 번 읽고 기억) */
  var settingsP = null;
  function appSettings() {
    if (settingsP) return settingsP;
    settingsP = getText(CONF.FILES.settings).then(function (t) { return JSON.parse(t) || {}; })
      .catch(function (e) {
        settingsP = null;
        if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
        return {};
      });
    return settingsP;
  }

  /** 드라이브 비공개 성경(개역개정·표준새번역·현대어성경) — 사역서재_찾기/웹앱/ 폴더.
   *  설정 파일(사역서재_설정.json)의 ID(예: bibleKrvId·bibleModernId·bibleRnksvId)가 있으면 그 ID로 바로 받고,
   *  없거나 낡았으면 이름(개역개정.json…)으로 찾는다. 본문은 저장소에 절대 넣지 않는다. */
  function bibleFile(settingsIdKey, fileName) {
    function byId(id) {
      return drive('/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: true })
        .then(function (r) { return r.text(); });
    }
    return appSettings().then(function (st) {
      if (st && st[settingsIdKey]) {
        return byId(st[settingsIdKey]).catch(function (e) {
          if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
          delete ids[fileName]; LSset(ID_KEY, ids);
          return getText(fileName, true);
        });
      }
      return getText(fileName);
    }).then(function (t) { return JSON.parse(t); });
  }
  function bibleKrv() { return bibleFile('bibleKrvId', CONF.FILES.bibleKrv); }
  function bibleModern() { return bibleFile('bibleModernId', CONF.FILES.bibleModern); }
  function bibleRnksv() { return bibleFile('bibleRnksvId', CONF.FILES.bibleRnksv); }
  function bibleKlb() { return bibleFile('bibleKlbId', CONF.FILES.bibleKlb); }
  function bibleKb() { return bibleFile('bibleKbId', CONF.FILES.bibleKb); }

  // ── 책 본문 ────────────────────────────────────────────────
  var PAGE_RE = /---\s*\[p\.(\d+)\]\s*---/g;

  function parsePages(txt) {
    var re = /---\s*\[p\.(\d+)\]\s*---/g, m, marks = [];
    while ((m = re.exec(txt))) marks.push([m.index, m[0].length, parseInt(m[1], 10)]);
    var arr = [];
    if (!marks.length) return [{ n: 1, t: txt }];
    for (var i = 0; i < marks.length; i++) {
      var s = marks[i][0] + marks[i][1];
      var e = (i + 1 < marks.length) ? marks[i + 1][0] : txt.length;
      arr.push({ n: marks[i][2], t: txt.slice(s, e).replace(/^\s*\n/, '') });
    }
    return arr;
  }

  function keepTxt(id, pages) {
    TXT[id] = { pages: pages, at: Date.now() };
    TXT_ORDER = TXT_ORDER.filter(function (x) { return x !== id; });
    TXT_ORDER.push(id);
    while (TXT_ORDER.length > 3) { delete TXT[TXT_ORDER.shift()]; }
  }

  // 책 한 권의 본문 쪽들. 동주 님 드라이브의 _OCR.txt / _TXT.txt 파일 하나를 받아 쪼갠다.
  function bookPages(id) {
    if (TXT[id]) return Promise.resolve(TXT[id].pages);
    if (inflight['b' + id]) return inflight['b' + id];
    inflight['b' + id] = drive('/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: true })
      .then(function (r) {
        var cl = parseInt(r.headers.get('content-length') || '0', 10);
        if (cl > 40 * 1024 * 1024) throw new Error('책 파일이 너무 큽니다');
        return r.text();
      })
      .then(function (t) {
        var pages = parsePages(t);
        keepTxt(id, pages);
        delete inflight['b' + id];
        return pages;
      })
      .catch(function (e) { delete inflight['b' + id]; throw e; });
    return inflight['b' + id];
  }

  function bookMeta(id) {
    return books().then(function (c) {
      for (var i = 0; i < c.list.length; i++) if (c.list[i].i === id) return c.list[i];
      return null;
    });
  }

  function slim(p) { return [p.n, p.t.length > 9000 ? p.t.slice(0, 9000) : p.t]; }

  // ── 원본 PDF (쪽 단위 부분 읽기) ─────────────────────────────
  // 사역서재_목록.json 의 각 책 x 필드(= 원본 PDF 파일 ID)를 쓴다.
  // 큰 PDF(200~400MB)를 통째로 받지 않고, 필요한 바이트 구간만 Range 요청으로 읽는다.
  function pdfInfo(id) {
    return drive('/files/' + encodeURIComponent(id), { fields: 'id,name,size,mimeType', supportsAllDrives: true })
      .then(function (r) { return r.json(); });
  }

  function pdfRange(id, start, end) {          // [start, end] 포함 (byte)
    var url = API_ROOT + '/files/' + encodeURIComponent(id) + '?alt=media&supportsAllDrives=true';
    return authedFetch(url, { headers: { Range: 'bytes=' + start + '-' + end } }).then(function (r) {
      if (r.status === 206) return r.arrayBuffer().then(function (b) { return new Uint8Array(b); });
      if (r.status === 200) {                  // 서버가 Range를 무시하고 전체를 보내려는 경우 — 바로 끊는다
        try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {}
        var e1 = new Error('부분 읽기(Range)가 지원되지 않습니다'); e1.code = 'NORANGE'; throw e1;
      }
      if (r.status === 416) { var e2 = new Error('쪽 범위를 넘었습니다'); e2.code = 'RANGE416'; throw e2; }
      return r.text().then(function (t) {
        var msg = '드라이브 응답 ' + r.status;
        try { var j = JSON.parse(t); if (j.error && j.error.message) msg += ' — ' + j.error.message; } catch (e) {}
        var e3 = new Error(msg); e3.code = 'HTTP' + r.status; throw e3;
      });
    });
  }

  // ── 악보 그림 ──────────────────────────────────────────────
  function score(id) {
    if (SCOREMAP[id]) return Promise.resolve({ url: SCOREMAP[id] });
    var key = 'https://seojae.local/score/' + id;
    return caches.open(SCORE_CACHE).then(function (c) {
      return c.match(key).then(function (hit) { return hit; }).catch(function () { return null; });
    }).then(function (hit) {
      if (hit) return hit;
      return drive('/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: true }).then(function (r) {
        return r.blob().then(function (b) {
          var res = new Response(b, { headers: { 'Content-Type': r.headers.get('content-type') || 'image/png', 'Content-Length': b.size } });
          return caches.open(SCORE_CACHE).then(function (c) {
            return c.put(key, res.clone()).catch(function () {}).then(function () { return res; });
          });
        });
      });
    }).then(function (res) {
      return res.blob().then(function (b) {
        var url = URL.createObjectURL(b);
        SCOREMAP[id] = url;
        return { url: url };
      });
    });
  }

  // ── UI가 부르는 함수들 (예전 서버 api와 같은 이름) ────────────
  var API = {
    boot: function () {
      return books().then(function (c) {
        return {
          count: c.count, pages: c.pages, notebooks: c.notebooks, v: c.v,
          books: c.list.map(function (x) { return [x.i, x.t, x.p, x.n, x.f, x.g]; })
        };
      });
    },

    bookOpen: function (id) {
      return Promise.all([bookPages(id), bookMeta(id)]).then(function (a) {
        var pg = a[0], meta = a[1];
        return {
          id: id, total: pg.length, last: pg.length ? pg[pg.length - 1].n : 0,
          title: meta ? meta.t : '', pdfId: (meta && meta.x) || '',
          pages: pg.slice(0, 30).map(slim)
        };
      });
    },

    bookChunk: function (id, fromIdx, count) {
      return bookPages(id).then(function (pg) {
        var a = Math.max(0, fromIdx | 0), b = Math.min(pg.length, a + (count || 40));
        return { pages: pg.slice(a, b).map(slim), total: pg.length };
      });
    },

    bookSearch: function (id, q) {
      if (!q) return Promise.resolve({ hits: [] });
      return bookPages(id).then(function (pg) {
        var hits = [], needle = String(q).toLowerCase();
        for (var i = 0; i < pg.length && hits.length < 60; i++) {
          var t = pg[i].t || '', pos = t.toLowerCase().indexOf(needle);
          if (pos >= 0) hits.push({ n: pg[i].n, i: i, s: t.slice(Math.max(0, pos - 40), pos + 80).replace(/\s+/g, ' ') });
        }
        return { hits: hits };
      });
    },

    bookToc: function (id) {
      var TOC_RE = /^(?:제\s*\d+\s*[장부편절강과](?:[^가-힣].*)?|[1-9]\d?\s*장(?:\s+.*|:.*|$)|(?:서론|머리말|들어가는\s*말|추천사|일러두기|차례|목차|결론|참고문헌|색인)(?:\s.*)?|(?:PART|CHAPTER|Chapter)\s+[0-9IVX]+.*|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.\s+\S.*|(?:[1-9]|[1-4]\d)\.\s+[가-힣A-Za-z"'‘“].{2,45})$/;
      return bookPages(id).then(function (pg) {
        var items = [], seen = {}, tocPages = [];
        for (var i = 0; i < pg.length; i++) {
          var txt = String(pg[i].t || ''), n = pg[i].n;
          if (i < 25 && tocPages.length < 4 && /목차|차례|목 차|차 례|CONTENTS|Contents/.test(txt)) tocPages.push({ i: i, n: n });
          if (items.length >= 120) continue;
          var lines = txt.split(/\r?\n/);
          for (var j = 0; j < lines.length; j++) {
            var s = lines[j].trim();
            if (s.length < 2 || s.length > 60) continue;
            if (!TOC_RE.test(s)) continue;
            var key = n + '|' + s.slice(0, 20);
            if (seen[key]) continue;
            seen[key] = 1;
            items.push({ i: i, n: n, t: s });
            break;
          }
        }
        if (items.length < 5 && pg.length) {
          var step = Math.max(10, Math.floor(pg.length / 12));
          for (var k = 0; k < pg.length; k += step) {
            var ls = String(pg[k].t || '').split(/\r?\n/), first = '';
            for (var q = 0; q < ls.length; q++) { var l = ls[q].trim(); if (l.length >= 4) { first = l.slice(0, 48); break; } }
            if (first) items.push({ i: k, n: pg[k].n, t: first });
          }
          items.sort(function (a, b) { return a.i - b.i; });
        }
        return { id: id, total: pg.length, tocPages: tocPages, items: items };
      });
    },

    songs: function () {
      return songs().then(function (c) {
        return {
          count: c.count, scores: c.scores, paces: c.paces, tags: c.tags,
          songs: c.list.map(function (x) {
            return [x.n, x.c, x.h, x.a, (x.k || []).join(','), x.p, (x.t || []).join(','), x.hc, x.hs, (x.sc || []).length];
          })
        };
      });
    },

    songDetail: function (idx) {
      return songs().then(function (c) {
        var s = c.list[idx];
        if (!s) throw new Error('곡을 찾지 못했습니다');
        return { n: s.n, c: s.c, h: s.h, a: s.a, p: s.p, t: s.t, hc: s.hc, hs: s.hs, sc: s.sc, i: idx };
      });
    },

    score: score,
    pdfInfo: pdfInfo,
    pdfRange: pdfRange,

    bibleKrv: function () { return bibleKrv(); },
    bibleModern: function () { return bibleModern(); },
    bibleRnksv: function () { return bibleRnksv(); },
    bibleKlb: function () { return bibleKlb(); },
    bibleKb: function () { return bibleKb(); }
  };

  S.API = API;
  S.Data = {
    books: books, songs: songs, bookPages: bookPages, bookMeta: bookMeta,
    checklist: checklistText, appSettings: appSettings, findId: findId, getText: getText,
    pdfInfo: pdfInfo, pdfRange: pdfRange, bibleKrv: bibleKrv,
    bibleModern: bibleModern, bibleRnksv: bibleRnksv, bibleKlb: bibleKlb, bibleKb: bibleKb
  };
})();

/* 금천 사역서재 — 성경 연구·설교 AI
 * 1) 본문 표기에서 책·장·절을 읽고
 * 2) 드라이브 서재 주석에서 그 본문이 실제로 실린 쪽을 골라 발췌하고
 * 3) 동주 님 기준(개역개정·[p.N] 근거·지어내기 금지) 프롬프트로 제미나이를 부른다.
 * 키는 드라이브 비공개 설정 파일(사역서재_설정.json)이나 이 기기에서만 읽는다.
 */
(function () {
  'use strict';
  var S = (window.SEOJAE = window.SEOJAE || {});
  var CONF = window.SEOJAE_CONF;
  var GEN = 'https://generativelanguage.googleapis.com/v1beta/models/';
  var LS_KEY = 'seojae.gkey';
  var keyCache = null;

  function LSget(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }

  // 진단용 기록(화면에는 안 보이고, 문제 생길 때만 읽는다)
  var LOG = (S.aiLog = S.aiLog || []);
  function log(m) { LOG.push(Math.round(performance.now() / 1000) + 's ' + m); if (LOG.length > 60) LOG.shift(); }

  function modelsFor() {
    return LSget('seojae.speed') === 'fast'
      ? ['gemini-3.1-flash-lite', 'gemini-3.5-flash']
      : (CONF.GEMINI_MODELS || ['gemini-3.7-flash', 'gemini-3.5-flash']).slice();
  }

  // ── 성경 이름 사전 ───────────────────────────────────────────
  var BIBLE = [
    ['창세기', ['창세', '창']], ['출애굽기', ['출애굽', '출']], ['레위기', ['레위', '레']],
    ['민수기', ['민수', '민']], ['신명기', ['신명', '신']], ['여호수아', ['여호수아', '수']],
    ['사사기', ['사사', '삿']], ['룻기', ['룻']], ['사무엘상', ['삼상']], ['사무엘하', ['삼하']],
    ['열왕기상', ['왕상']], ['열왕기하', ['왕하']], ['역대상', ['대상']], ['역대하', ['대하']],
    ['에스라', ['스']], ['느헤미야', ['느']], ['에스더', ['에']], ['욥기', ['욥']],
    ['시편', ['시']], ['잠언', ['잠']], ['전도서', ['전']], ['아가', ['아']], ['이사야', ['사']],
    ['예레미야애가', ['애가', '애']], ['예레미야', ['렘']], ['에스겔', ['겔']], ['다니엘', ['단']],
    ['호세아', ['호']], ['요엘', ['욜']], ['아모스', ['암']], ['오바댜', ['옵']], ['요나', ['욘']],
    ['미가', ['미']], ['나훔', ['나']], ['하박국', ['합']], ['스바냐', ['습']], ['학개', ['학']],
    ['스가랴', ['슥']], ['말라기', ['말']],
    ['마태복음', ['마태', '마']], ['마가복음', ['마가', '막']], ['누가복음', ['누가', '눅']],
    ['요한복음', ['요한', '요']], ['사도행전', ['행']], ['로마서', ['롬']], ['고린도전서', ['고전']],
    ['고린도후서', ['고후']], ['갈라디아서', ['갈']], ['에베소서', ['엡']], ['빌립보서', ['빌']],
    ['골로새서', ['골']], ['데살로니가전서', ['살전']], ['데살로니가후서', ['살후']],
    ['디모데전서', ['딤전']], ['디모데후서', ['딤후']], ['디도서', ['딛']], ['빌레몬서', ['몬']],
    ['히브리서', ['히']], ['야고보서', ['약']], ['베드로전서', ['벧전']], ['베드로후서', ['벧후']],
    ['요한일서', ['요일']], ['요한이서', ['요이']], ['요한삼서', ['요삼']], ['유다서', ['유']],
    ['요한계시록', ['계시록', '계']]
  ];

  function aliases(book) {
    for (var i = 0; i < BIBLE.length; i++) if (BIBLE[i][0] === book) return BIBLE[i][1];
    return [];
  }

  function parsePassage(s) {
    s = String(s || '').trim();
    var m = s.match(/([1-3]?\s*[가-힣]{1,6})\s*(\d{1,3})\s*[:：장]\s*(\d{1,3})?\s*(?:[-–~]\s*(\d{1,3}))?/);
    if (!m) return null;
    var raw = m[1].replace(/\s+/g, ''), book = null;
    for (var i = 0; i < BIBLE.length; i++) {
      var b = BIBLE[i];
      if (raw === b[0]) { book = b[0]; break; }
      for (var j = 0; j < b[1].length; j++) {
        var a = b[1][j];
        if (raw === a || (a.length >= 2 && raw.indexOf(a) === 0)) { book = b[0]; break; }
      }
      if (book) break;
    }
    if (!book) return null;
    return { book: book, ch: +m[2], v1: +(m[3] || 1), v2: +(m[4] || m[3] || 0) || +(m[3] || 1), raw: s };
  }

  // ── 관련 주석 고르기 ─────────────────────────────────────────
  function candidates(pas, list) {
    var al = aliases(pas.book), out = [];
    for (var i = 0; i < list.length; i++) {
      var b = list[i], t = b.t, score = 0;
      if (t.indexOf(pas.book) >= 0) score = 3;
      else {
        for (var k = 0; k < al.length; k++) {
          if (al[k].length >= 2 && t.indexOf(al[k]) >= 0) { score = 2; break; }
        }
      }
      if (score && /주석|강해|WBC|HOW|BST|옥스퍼드|옥스포트|NIV|LAB|100주년|메인아이디어|Main/.test(t)) score += 1;
      if (score) out.push({ s: score + (b.g || 1) * 0.1 + (b.y === 'TXT' ? 0.3 : 0), b: b });
    }
    out.sort(function (x, y) { return (y.s - x.s) || (x.b.p - y.b.p); });
    return out.map(function (o) { return o.b; });
  }

  function pageHits(pages, pas) {
    var ch = pas.ch, v1 = pas.v1, v2 = pas.v2;
    var pats = [
      new RegExp('(^|[^0-9])' + ch + '\\s*[:：]\\s*' + v1 + '([^0-9]|$)'),
      new RegExp('(^|[^0-9])' + ch + '\\s*장\\s*' + v1 + '([^0-9]|$)')
    ];
    var titlePat = new RegExp('(^|[^0-9])' + pas.book + '\\s*' + ch + '\\s*[:：]\\s*' + v1 + '([^0-9]|$)');
    var rangePat = new RegExp('(^|[^0-9])' + ch + '\\s*[:：]\\s*' + v1 + '\\s*[-–~]\\s*' + v2 + '([^0-9]|$)');
    var hits = [];
    for (var i = 0; i < pages.length; i++) {
      var t = String(pages[i].t || '').replace(/(\d)\s+(?=\d)/g, '$1');
      var head = t.slice(0, 170), s = 0;
      if (titlePat.test(head)) s += 12;
      else {
        for (var p = 0; p < pats.length; p++) { if (pats[p].test(head)) { s += 6; break; } }
      }
      if (s === 0) continue;
      for (var q = 0; q < pats.length; q++) {
        var g = pats[q], m, c = 0;
        while ((m = g.exec(t)) && c < 3) { c++; g.lastIndex = m.index + 1; }
        s += c;
      }
      if (rangePat.test(t)) s += 3;
      var refs = (t.match(/\((?:19|20)\d\d\)/g) || []).length + (t.match(/\b(?:SBT|JBL|NovT|RSR|ZNW|NTS|TDNT)\b/g) || []).length;
      if (refs > 6) s -= 8;
      if (s > 0) hits.push([s, pages[i].n]);
    }
    hits.sort(function (a, b) { return (b[0] - a[0]) || (a[1] - b[1]); });
    return hits;
  }

  function buildExcerpt(pas, onStage) {
    var started = Date.now();
    return S.Data.books().then(function (cat) {
      var cands = candidates(pas, cat.list).slice(0, 6);
      if (!cands.length) return { picked: [], chars: 0 };
      var scored = [], i = 0;

      function step() {
        if (i >= cands.length || scored.length >= 4) return Promise.resolve();
        var b = cands[i++];
        if (onStage) onStage('주석 ' + i + '/' + cands.length + ' — ' + String(b.t).slice(0, 24));
        return S.Data.bookPages(b.i).then(function (pg) {
          var hits = pageHits(pg, pas);
          if (hits.length && hits[0][0] >= 6) scored.push({ hits: hits, b: b, pg: pg });
        }).catch(function (e) {
          // 로그인이 만료됐으면 건너뛰지 말고 그대로 알린다(화면이 다시 로그인 안내를 띄운다)
          if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
          /* 못 받은 책은 건너뛴다 */
        })
          .then(function () {
            if (Date.now() - started > 45000) return;   // 너무 오래 걸리면 지금까지 것으로
            return step();
          });
      }

      return step().then(function () {
        scored.sort(function (x, y) { return (y.hits[0][0] - x.hits[0][0]) || (x.b.p - y.b.p); });
        var picked = [], folder = {}, seenFp = {}, chars = 0;
        for (var j = 0; j < scored.length && picked.length < 4 && chars < 12000; j++) {
          var it = scored[j];
          if (folder[it.b.f]) continue;
          var best = it.hits[0][1], byN = {}, chunk = [];
          for (var q = 0; q < it.pg.length; q++) byN[it.pg[q].n] = it.pg[q].t;
          for (var k = 0; k <= 4; k++) {
            var n = best + k;
            if (byN[n] !== undefined) chunk.push('[p.' + n + '] ' + String(byN[n]).replace(/\n{2,}/g, '\n'));
          }
          var piece = chunk.join('\n');
          if (piece.length > 3600) piece = piece.slice(0, 3600);
          var fp = piece.replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 160);
          if (seenFp[fp]) continue;
          seenFp[fp] = 1; folder[it.b.f] = 1;
          picked.push({ title: it.b.t, pages: [], text: piece });
          chars += piece.length;
        }
        picked.forEach(function (p) {
          var mm = p.text.match(/\[p\.(\d+)\]/g) || [];
          p.pages = mm.map(function (x) { return parseInt(x.replace(/[^0-9]/g, ''), 10); });
        });
        return { picked: picked, chars: chars };
      });
    });
  }

  // ── 프롬프트 (예전 서버와 같은 문안) ──────────────────────────
  var COMMON = [
    '너는 서동주 목사(금천중앙교회)의 설교 준비 조수다. 노선은 장로교 개혁신학이다.',
    '아래 [발췌]는 목사님 드라이브 사역서재에 있는 실제 주석·강해 본문을 그대로 옮긴 것이다. 쪽 표시 [p.N]은 그 파일 안의 실제 쪽수다.',
    '',
    '[절대 규칙 — 어기면 답을 쓰지 않는다]',
    '1. 발췌에 실제로 적힌 내용만 근거로 쓴다. 발췌에 없는 책·쪽수·인용문·수치·인명·연도를 만들지 않는다.',
    '2. 근거를 댈 때는 [책이름 p.N] 형식으로, 발췌에 실제로 있는 쪽수만 쓴다. 다른 쪽수를 상상해 적지 않는다.',
    '3. 성경 구절 인용은 개역개정으로 쓴다. 낱말이 확실하지 않으면 인용하지 말고 "개역개정 확인 필요"라고 적는다.',
    '4. 본문이 명시하는 것과 해석자의 추론을 갈라 적는다. 추론에는 〔추론〕 표시를 붙인다.',
    '5. 어근주의, 억지 키아즘·알레고리, 무리한 직접 예언 해석을 하지 않는다. 그리스도 연결은 유형론·언약 성취·점진적 계시로 구분한다.',
    '6. 문장은 짧게 끊는다(한 문장에 생각 하나, 중앙값 20~24자). 번역투("~하는 것은 중요합니다", "결론적으로 말하자면", "다음과 같은 세 가지 측면에서")와 상투어("오늘 이 시간을 통해", "우리 모두 ~합시다")를 쓰지 않는다.',
    '7. 발췌로 확인되지 않는 항목은 "발췌에 없음"이라고 정직하게 적는다. "일반적으로", "주석들이 대개"로 빈칸을 채우지 않는다.',
    '8. AI가 쓴 티가 나는 문체를 피한다. 강단에서 사람이 말하듯 쓴다.'
  ].join('\n');

  var ROUTINE = {
    '본문 분석해 줘': {
      tokens: 4200,
      body: [
        '[요청] 위 본문을 10단계 다층위로 분석해 줘. 각 단계는 소제목을 달고, 근거가 있는 곳에는 [책이름 p.N]을 붙여.',
        '① 원어(핵심 단어 2~3개의 원어·의미·문법) ② 문맥(앞뒤 단락과의 흐름) ③ 구조(단락 나눔과 각 부분의 역할)',
        '④ 수사학(반복·대조·강조) ⑤ 평행 본문(복음서·구약 인용) ⑥ 장로교 개혁신학 관점의 논점',
        '⑦ 문학적 이미지(장면·인물·공간) ⑧ 역사·문화 배경 ⑨ 잘못된 해석 주의 2~3개(왜 틀렸는지)',
        '⑩ 설교 핵심 명제(한 문장)',
        '맨 끝에 "### [근거 각주]"를 달고, 본문에서 근거로 쓴 문장마다 출처 책이름·쪽수·원문 일부를 적어.'
      ].join('\n')
    },
    '설교 준비하자': {
      tokens: 4096,
      body: [
        '[요청] 위 본문으로 설교 한 편의 골격을 잡아 줘. 형식은 이렇게.',
        '1. 제목 — 부제 없이 한 단어나 한 구로 간결하게.',
        '2. 본문 — 마가복음 2:1-12 처럼 범위만 적기.',
        '3. 서론 — 회중이 바로 들어오는 아이스브레이킹 한 단락(4~6문장).',
        '4. 대지 2~3개 — 대지 이름은 평이체 완전한 선포 문장으로("그분은 우리의 형편을 이름으로 부르셨다"처럼). 각 대지마다 3~4문단, 본문 주해 → 적용 순서로. 예화는 꼭 필요한 자리에만 한 줄 후보로.',
        '5. 결론 — 세 가지로 짧게 요약한 뒤 축원으로 닫기.',
        '6. "### [근거 각주]" — 대지별로 근거 문장마다 책이름 p.N과 원문 일부.',
        '문체는 해요체 기본, 선포하는 자리에서만 ~습니다. 도덕주의로 닫지 말고 은혜와 구속에서 순종으로 향하게 써.',
        '아래에 목사님 설교 체크리스트의 일부를 함께 붙인다. 문체·분량·금지 표현 규칙으로 삼아.'
      ].join('\n')
    },
    '구속사로 분석해 줘': {
      tokens: 3200,
      body: [
        '[요청] 위 본문을 구속사(창조 → 타락 → 구속 → 완성) 흐름 안에 놓고 분석해 줘.',
        '① 이 본문이 창조 때의 무엇을 전제하는가 ② 타락이 만든 자리(죄·죽음·분열) ③ 그리스도 안에서 어떻게 성취되는가',
        '④ 완성(새 하늘과 새 땅)에서 어떻게 드러나는가 ⑤ 언약 성취·유형론·점진적 계시 중 어느 연결인지 밝히기',
        '⑥ 이 흐름으로 잡은 설교 명제 한 문장. 근거마다 [책이름 p.N].'
      ].join('\n')
    },
    '배경 연구해 줘': {
      tokens: 3200,
      body: [
        '[요청] 위 본문의 역사·지리·문화·사회 배경을 정리해 줘.',
        '① 장소와 지리 ② 시대의 정치·사회 상황 ③ 유대 관습·법(정결례·안식일 등 쟁점) ④ 등장 인물 집단의 성격',
        '⑤ 이 배경이 본문 해석을 어떻게 바꾸는가 3~4가지. 근거마다 [책이름 p.N]. 발췌에 없는 항목은 "발췌에 없음".'
      ].join('\n')
    }
  };

  function promptFor(kind, passage, ex, check) {
    var r = ROUTINE[kind] || ROUTINE['본문 분석해 줘'];
    var parts = [COMMON, '', '[본문] ' + passage, '', r.body];
    if (kind === '설교 준비하자' && check) parts.push('', '[목사님 체크리스트 발췌]', check.slice(0, 3000));
    parts.push('', '[발췌 시작]');
    for (var i = 0; i < ex.picked.length; i++) parts.push('■ ' + ex.picked[i].title + '\n' + ex.picked[i].text);
    parts.push('[발췌 끝]');
    return parts.join('\n');
  }

  // ── 제미나이 키 ──────────────────────────────────────────────
  function getKey(force) {
    if (keyCache && !force) return Promise.resolve(keyCache);
    var local = LSget(LS_KEY);
    return S.Data.appSettings().then(function (s) {
      var k = (s && s.geminiKey) || local || '';
      if (k) keyCache = k;
      return k;
    }).catch(function (e) {
      if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
      return local || '';
    });
  }

  function setLocalKey(k) {
    keyCache = k || '';
    try { localStorage.setItem(LS_KEY, JSON.stringify(k || '')); } catch (e) {}
  }

  function gem(prompt, maxTokens) {
    return getKey().then(function (key) {
      if (!key) { var e = new Error('제미나이 키가 없습니다'); e.code = 'NOKEY'; throw e; }
      var models = modelsFor(), t0 = Date.now(), last = null;
      log('gem start ' + models[0] + ' prompt=' + prompt.length + ' tok=' + maxTokens);
      function tryAt(i) {
        if (i >= models.length) return Promise.reject(new Error(last || '알 수 없는 오류'));
        var body = JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: maxTokens || 4000, temperature: 0.35, thinkingConfig: { thinkingBudget: 0 } }
        });
        var ac = ('AbortController' in window) ? new AbortController() : null;
        var timer = ac ? setTimeout(function () { ac.abort(); }, 200000) : null;
        return fetch(GEN + models[i] + ':generateContent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: body,
          signal: ac ? ac.signal : undefined
        }).then(function (r) {
          if (timer) clearTimeout(timer);
          log('gem response ' + r.status + ' ' + models[i]);
          return r.text().then(function (txt) {
            var j = null;
            try { j = JSON.parse(txt); } catch (e) {}
            if (r.ok && j && j.candidates && j.candidates[0]) {
              var ans = '', cp = (j.candidates[0].content && j.candidates[0].content.parts) || [];
              for (var p = 0; p < cp.length; p++) ans += (cp[p].text || '');
              return {
                answer: ans, model: models[i], usage: j.usageMetadata, ms: Date.now() - t0,
                finish: j.candidates[0].finishReason
              };
            }
            last = 'HTTP ' + r.status + ' ' + (j && j.error ? j.error.message : String(txt).slice(0, 200));
            if (r.status === 503 || r.status === 429) return tryAt(i + 1);
            if (r.status === 400 && /API key/i.test(last)) { var e2 = new Error('제미나이 키가 올바르지 않습니다'); e2.code = 'NOKEY'; throw e2; }
            throw new Error(last);
          });
        }).catch(function (err) {
          if (timer) clearTimeout(timer);
          if (err && err.code === 'NOKEY') throw err;
          last = (err && err.message) || String(err);
          log('gem fail ' + models[i] + ' — ' + last);
          if (i + 1 < models.length) return tryAt(i + 1);
          throw new Error(last);
        });
      }
      return tryAt(0);
    });
  }

  // ── 실행 ────────────────────────────────────────────────────
  var AI = {
    progress: null,        // UI가 넣는 진행 표시 함수

    hasLocalKey: function () { return !!LSget(LS_KEY); },
    setLocalKey: setLocalKey,
    getKey: getKey,

    run: function (kind, passage) {
      var t0 = Date.now();
      var pas = parsePassage(passage);
      if (!pas) return Promise.reject(new Error('본문을 알아보지 못했습니다. 예: 마가복음 2:1-12'));
      log('run ' + kind + ' / ' + passage);
      return getKey().then(function (key) {
        if (!key) { var e = new Error('제미나이 키가 없습니다'); e.code = 'NOKEY'; throw e; }
        var stage = AI.progress || function () {};
        stage('서재에서 관련 주석을 고르는 중');
        var p1 = kind === '설교 준비하자' ? S.Data.checklist() : Promise.resolve('');
        return Promise.all([buildExcerpt(pas, stage), p1]);
      }).then(function (a) {
        var ex = a[0], check = a[1];
        log('excerpt ' + ex.picked.length + '권 ' + ex.chars + '자');
        if (!ex.picked.length) throw new Error(pas.book + ' ' + pas.ch + '장에 해당하는 주석 쪽을 찾지 못했습니다. 본문 표기를 조금 다르게 적어 보세요.');
        if (AI.progress) AI.progress('AI가 쓰는 중 — 30초 안팎 걸립니다');
        var prompt = promptFor(kind, passage, ex, check);
        return gem(prompt, (ROUTINE[kind] || {}).tokens || 4000).then(function (r) {
          log('gem ok len=' + (r.answer || '').length);
          return {
            answer: r.answer || '', model: r.model || '', usage: r.usage || null,
            finish: r.finish || '', ms: Date.now() - t0, genMs: r.ms || 0,
            parsed: { book: pas.book, ch: pas.ch, v1: pas.v1, v2: pas.v2 },
            sources: ex.picked.map(function (p) { return { t: p.title, pages: p.pages }; }),
            promptChars: prompt.length, excerptChars: ex.chars
          };
        });
      });
    },

    follow: function (passage, question, prevAnswer) {
      var t0 = Date.now();
      var pas = parsePassage(passage);
      if (!pas) return Promise.reject(new Error('본문 표기를 알아보지 못했습니다.'));
      if (!question) return Promise.reject(new Error('질문을 적어 주세요.'));
      var stage = AI.progress || function () {};
      return buildExcerpt(pas, stage).then(function (ex) {
        if (!ex.picked.length) throw new Error('발췌할 주석을 찾지 못했습니다.');
        if (AI.progress) AI.progress('이어서 쓰는 중');
        var parts = [COMMON, '', '[본문] ' + passage, '',
          '[앞서 낸 결과]', String(prevAnswer || '').slice(0, 6000), '',
          '[추가 질문] ' + question, '',
          '앞선 결과를 이어서, 질문에만 답해 줘. 같은 설명을 반복하지 말고 새로 필요한 부분만 써. 근거는 [책이름 p.N].',
          '', '[발췌 시작]'];
        for (var i = 0; i < ex.picked.length; i++) parts.push('■ ' + ex.picked[i].title + '\n' + ex.picked[i].text);
        parts.push('[발췌 끝]');
        return gem(parts.join('\n'), 3600).then(function (r) {
          return {
            answer: r.answer || '', model: r.model || '', ms: Date.now() - t0, usage: r.usage || null,
            sources: ex.picked.map(function (p) { return { t: p.title, pages: p.pages }; })
          };
        });
      });
    }
  };

  S.AI = AI;
})();
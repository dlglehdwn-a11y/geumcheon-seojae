(function(){
  'use strict';
  var $ = function(s){ return document.querySelector(s); };
  var $$ = function(s){ return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var LS = {
    get: function(k, d){ try{ var v = localStorage.getItem('seojae.'+k); return v===null? d : JSON.parse(v); }catch(e){ return d; } },
    set: function(k, v){ try{ localStorage.setItem('seojae.'+k, JSON.stringify(v)); }catch(e){} }
  };
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  var toastT;
  function toast(msg){ var t=$('#toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toastT); toastT=setTimeout(function(){t.classList.remove('on');},1800); }

  // ══════════ 로그인 만료 안내 (v12) ══════════
  // 1시간 토큰이 만료되면 data.js 가 먼저 무음 갱신(requestAccessToken({prompt:''}))을 시도한다.
  // 그것도 막히면 code:'AUTH' 오류가 올라오고, 화면의 그 자리에
  //   "구글 로그인이 만료됐어요" + [다시 로그인하기] 버튼을 띄워 뒤로 나갔다 오지 않아도 되게 한다.
  // 버튼을 누르면 Auth.reauth() 로 토큰을 다시 받고 retry() 로 하던 일을 바로 이어 간다.
  function isAuthErr(e){ return !!(e && (e.code === 'AUTH' || e.code === 'ACCOUNT')); }
  function authExpiredHtml(msg){
    var sub = (msg && msg !== '구글 로그인이 만료됐어요')
      ? esc(msg)
      : '1시간이 지나 구글 로그인이 풀렸어요.<br>아래 버튼을 누르면 이어서 바로 열어 드립니다.';
    return '<div class="auth-exp">'+
      '<div class="auth-ic">🔒</div>'+
      '<b>구글 로그인이 만료됐어요</b>'+
      '<p>'+sub+'</p>'+
      '<button type="button" class="auth-btn">다시 로그인하기</button>'+
      '<p class="auth-sub" hidden></p>'+
    '</div>';
  }
  function showAuthExpired(el, retry, msg){
    if(!el) return;
    if(el.hidden) el.hidden = false;
    el.innerHTML = authExpiredHtml(msg);
    var btn = el.querySelector('.auth-btn');
    var sub = el.querySelector('.auth-sub');
    if(!btn) return;
    btn.onclick = function(){
      btn.disabled = true; btn.textContent = '구글 로그인 확인 중…';
      if(sub){ sub.hidden = true; sub.textContent = ''; }
      var p = (window.SEOJAE && SEOJAE.Auth && SEOJAE.Auth.reauth)
        ? SEOJAE.Auth.reauth()
        : Promise.reject(new Error('로그인 모듈이 없습니다'));
      Promise.resolve(p).then(function(){
        btn.textContent = '여는 중…';
        try { retry(); } catch(e){}
      }).catch(function(err){
        btn.disabled = false; btn.textContent = '다시 로그인하기';
        var m = (err && (err.type || err.message || err.error)) || '로그인하지 못했습니다';
        if(/popup|blocked/i.test(String(m))) m = '로그인 창이 막혔어요. 팝업을 허용한 뒤 다시 눌러 주세요.';
        if(sub){ sub.hidden = false; sub.textContent = '다시 로그인하지 못했어요 — ' + m; }
      });
    };
  }

  // ══════════ 폰 뒤로가기(히스토리) ══════════
  // 겹쳐 열린 화면(서재 → 리더 → 목차/책 안 검색, 찬양 → 악보)을 뒤로가기로 한 겹씩 닫는다.
  // Apps Script 샌드박스 iframe에서는 pushState(state, url)처럼 경로를 넘기면 SecurityError가 나므로
  // URL 인자 없이(state만) 넘기고, 그것도 막히는 환경에서는 해시(#svN)로 대신한다.
  var NAV = { mode: 'none', stack: [] };
  (function(){
    try {
      window.history.replaceState({ sv: 0 }, '');
      NAV.mode = 'state';
    } catch(e){
      try {
        if(window.location.hash) window.location.replace(String(window.location.href).replace(/#.*$/, ''));
        NAV.mode = 'hash';
      } catch(e2){ NAV.mode = 'none'; }
    }
  })();
  function navHashDepth(){
    var m = /^#sv(\d+)$/.exec(String((window.location && window.location.hash) || ''));
    return m ? parseInt(m[1], 10) : 0;
  }
  function navPush(layer){
    if(NAV.stack.indexOf(layer) >= 0) return;          // 이미 쌓인 겹은 다시 쌓지 않는다
    NAV.stack.push(layer);
    if(NAV.mode === 'state'){
      try { window.history.pushState({ sv: NAV.stack.length }, ''); }
      catch(e){ NAV.mode = 'hash'; }
    }
    if(NAV.mode === 'hash'){
      try { window.location.hash = 'sv' + NAV.stack.length; }
      catch(e){ NAV.mode = 'none'; }
    }
  }
  function navApply(layer){                            // 겹 하나를 화면에서 닫기
    if(layer === 'toc') $('#tocBack').hidden = true;
    else if(layer === 'find') $('#rdFind').hidden = true;
    else if(layer === 'reader'){ $('#tocBack').hidden = true; $('#rdFind').hidden = true; $('#reader').hidden = true; srcDestroyDoc(); }
    else if(layer === 'srcpdf') hideSrcModal();
    else if(layer === 'viewer') $('#viewer').hidden = true;
    else if(layer === 'biptoc') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseToc(); }
    else if(layer === 'vact') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseAct(); }
    else if(layer === 'vnote') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseNote(); }
    else if(layer === 'vcmp') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseCmp(); }
    else if(layer === 'vver') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseVer(); }
    else if(layer === 'vsheet') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseSheet(); }
    else if(layer === 'sdetail') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseDetail(); }
    else if(layer === 'tab') showTab('lib', true);
  }
  function navCloseTo(depth){
    while(NAV.stack.length > depth) navApply(NAV.stack.pop());
  }
  function navStepBack(steps){                         // 쌓아 둔 히스토리 엔트리 되돌리기(유령 엔트리 방지)
    if(NAV.mode === 'none' || steps <= 0) return;
    var left = steps;
    (function step(){
      if(left-- <= 0) return;
      try { window.history.back(); } catch(e){ return; }
      if(left > 0) setTimeout(step, 70);
    })();
  }
  function navClose(layer){                            // UI 버튼(‹, 닫기)으로 닫을 때
    var i = NAV.stack.lastIndexOf(layer);
    if(i < 0){ navApply(layer); return; }
    var steps = NAV.stack.length - i;
    navCloseTo(i);
    navStepBack(steps);
  }
  function navPop(e){                                  // 폰·브라우저 뒤로가기에서 돌아올 때
    if(NAV.mode === 'none') return;
    var target = (NAV.mode === 'state') ? (((e && e.state && e.state.sv) | 0)) : navHashDepth();
    if(target > NAV.stack.length) return;              // 앞으로 가기 — 되살릴 자료가 없어 화면은 그대로 둔다
    navCloseTo(target);
  }

  // ── 자료 연결 ──
  // 예전 Apps Script 서버 함수와 같은 이름·같은 인자를 브라우저 안에서 직접 실행한다.
  // 자료는 로그인한 구글 계정의 드라이브 API에서만 받는다(js/data.js).
  function call(name, args){
    return new Promise(function(res, rej){
      var api = (window.SEOJAE && SEOJAE.API) || null;
      if(!api || !api[name]){ rej(new Error('앱 자료 연결이 준비되지 않았습니다')); return; }
      try {
        Promise.resolve(api[name].apply(null, args || [])).then(res, rej);
      } catch(err){ rej(err); }
    });
  }

  // ── 테마 ──
  var theme = LS.get('theme','auto');
  function applyTheme(){
    if(theme==='auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
    $('#themeBtn').textContent = theme==='dark' ? '☾' : (theme==='light' ? '☀' : '◐');
  }
  $('#themeBtn').onclick = function(){
    theme = theme==='auto' ? 'light' : (theme==='light' ? 'dark' : 'auto');
    LS.set('theme', theme); applyTheme(); toast(theme==='auto'?'기기 설정 따름':(theme==='light'?'밝게':'어둡게'));
  };
  applyTheme();

  // ── 탭 ──
  var TABS = { lib: '#pane-lib', song: '#pane-song', ai: '#pane-ai', bible: '#pane-bible' };
  function showTab(k, silent){
    Object.keys(TABS).forEach(function(x){ $(TABS[x]).hidden = (x!==k); });
    $$('.tab').forEach(function(b){ b.classList.toggle('is-on', b.dataset.tab===k); });
    window.scrollTo(0,0);
    if(k==='song' && !S.loaded) loadSongs();
    if(k==='bible' && window.SEOJAE && SEOJAE.Bible) { try { SEOJAE.Bible.open(); } catch(e){} }
    if(silent) return;
    // 다른 탭으로 이동도 히스토리에 쌓아 두어, 폰 뒤로가기로 첫 탭(디지털 서재)에 돌아오게 한다
    var has = NAV.stack.indexOf('tab') >= 0;
    if(k !== 'lib' && !has) navPush('tab');
    else if(k === 'lib' && has) navClose('tab');
  }
  $$('.tab').forEach(function(b){ b.onclick = function(){ showTab(b.dataset.tab); }; });

  // ══════════ 서재 (v22 — 주석·전집 시리즈 자동 묶음 · 대분류 탭 + 시리즈 콤보박스 + 접기 카드) ══════════
  // 986권을 한 줄로 늘어놓지 않고, 목록의 분류(f)·제목(t)을 읽어 시리즈별로 묶는다.
  // 예: WBC 주석은 WBC 주석끼리, HOW(하우) 주석은 HOW 주석끼리 — 시리즈 안은 성경 순서.
  var LIBCATS = [
    { k:'commentary', n:'주석 시리즈' },
    { k:'theology',   n:'신학·교리' },
    { k:'preach',     n:'설교·강해' },
    { k:'study',      n:'성경연구·참고' },
    { k:'history',    n:'역사·인물·일반' },
    { k:'ministry',   n:'목회·예배·교육' },
    { k:'etc',        n:'기타 자료' }
  ];

  // 대분류·시리즈 판별 — 실제 986권 목록의 분류(f)와 제목(t)을 기준으로 하며,
  // 아직 목록에 없는 시리즈(호크마·그랜드·카리스·아가페 등)도 들어오면 제목으로 바로 잡히게 예비 규칙을 둔다.
  function classifyBook(t, f, n){
    var T = t || '', F = f || '', N = n || '';
    // ── 기타 자료(찬양·만화) — 제목의 다른 낱말에 먼저 걸리지 않게 맨 앞에서 ──
    if(F === '찬양') return ['etc', '찬양·악보 자료'];
    if(F === '만화') return ['etc', '만화·특강'];
    // ── 주석 시리즈 ──
    if(F === 'HOW주석' || /HOW\s*주석|HOW\s*\d{2}/i.test(T)) return ['commentary', 'HOW 주석 (하우)'];
    if(F === 'WBC 주석' || /WBC/.test(T)) return ['commentary', 'WBC 주석'];
    if(F === '100주년주석' || /100주년\s*주석/.test(T)) return ['commentary', '100주년 주석'];
    if(F === '옥스포드구약1' || F === '옥스포트구약2') return ['commentary', '옥스퍼드 구약 주석'];
    if(F === '옥스포트신약') return ['commentary', '옥스퍼드 신약 주석'];
    if(F === '메튜헨리 성경주석HWP' || /메[튜츄]\s*헨리/.test(T)) return ['commentary', '메튜 헨리 주석'];
    if(F === 'CALVIN주석' || /^CAL_|칼빈\s*주석/.test(T)) return ['commentary', '칼빈 주석'];
    if(F === '엑스포지멘터리' || /엑스포지멘터리/.test(T)) return ['commentary', '엑스포지멘터리'];
    if(F === 'LAB주석' || /\bLAB\s*\d/.test(T)) return ['commentary', 'LAB 주석'];
    if(F === 'NIV적용주석' || /NIV\s*적용\s*주석/.test(T)) return ['commentary', 'NIV 적용주석'];
    if(F === 'BST강해집' || /\bBST\b/.test(T)) return ['commentary', 'BST 강해 시리즈'];
    if(F === 'IVP배경주석' || /^IVP\s*성경/.test(T)) return ['commentary', 'IVP 성경주석·배경주석·사전'];
    if(F === '매일성경전집' || /매일성경\s*전집/.test(T)) return ['commentary', '매일성경 전집'];
    if(F === '신약의 구약인용 주석 시리즈' || /신약의\s*구약인용/.test(T)) return ['commentary', '신약의 구약인용 주석'];
    if(/호크마\s*주석|호크마/.test(T)) return ['commentary', '호크마 주석'];
    if(/그랜드\s*종합\s*주석/.test(T)) return ['commentary', '그랜드 종합주석'];
    if(/카리스\s*주석/.test(T)) return ['commentary', '카리스 주석'];
    if(/아가페\s*주석|비전\s*주석/.test(T)) return ['commentary', '아가페·비전 주석'];
    if(/NICNT|NICOT/.test(T)) return ['commentary', 'NICNT·NICOT 주석'];
    if(/틴델\s*주석|TOTC|TNTC/.test(T)) return ['commentary', '틴델 주석 (TOTC·TNTC)'];
    if(/국제성서주석/.test(T)) return ['commentary', '국제성서주석'];
    if(F === '단행본주석 - 신약') return ['commentary', '단행본 주석 · 신약'];
    if(F === '단행본주석 - 구약') return ['commentary', '단행본 주석 · 구약'];
    // ── 신학·교리 ──
    if(F === '바빙크 개혁교의학' || /개혁교의학/.test(T)) return ['theology', '헤르만 바빙크 개혁교의학'];
    if(F === '웨스트민스터 신앙고백서 해설(R.C 스르로울)' || /웨스트민스터\s*신앙고백/.test(T)) return ['theology', '웨스트민스터 신앙고백'];
    if(/기독교\s*강요/.test(T)) return ['theology', '기독교 강요 (칼빈)'];
    if(F === '조직신학') return ['theology', '조직신학·교리 일반'];
    if(F === '저자별시리즈모음') {
      if(/데이비드\s*웰스/.test(T)) return ['theology', '데이비드 웰스 4부작'];
      if(/조나단\s*에드워즈|에드워드/.test(T)) return ['theology', '조나단 에드워즈'];
      if(/존\s*오웬/.test(T)) return ['theology', '존 오웬 전집'];
      if(/루이스/.test(T)) return ['history', 'C.S. 루이스'];
      if(/쉐퍼/.test(T)) return ['theology', '프란시스 쉐퍼 전집'];
      if(/로이드\s*존스/.test(T) || /로이드존스/.test(N)) return ['preach', '로이드존스 강해 시리즈'];
      if(/피터슨/.test(T)) return ['history', '유진 피터슨'];
      if(/스토트/.test(T)) return ['history', '존 스토트'];
      if(/토저/.test(T)) return ['history', 'AW 토저'];
      if(/얀시/.test(T)) return ['history', '필립 얀시'];
      if(/IVP\s*모던/.test(T)) return ['history', 'IVP 모던 클래식스'];
      if(/부흥과개혁사/.test(T)) return ['history', '부흥과개혁사 시리즈'];
      if(/김홍전/.test(T)) return ['history', '김홍전 시리즈'];
      if(/이슬람/.test(T)) return ['history', '이슬람 이해'];
      if(/요세푸스|요새푸스/.test(T)) return ['study', '요세푸스 (유대사)'];
      return ['history', '기타 단행본'];
    }
    // ── 설교·강해 ──
    if(F === '설교학') return ['preach', '설교학'];
    if(F === 'Main Idea') return ['preach', 'Main Idea'];
    // ── 역사·인물·일반 ──
    if(F === '교회사') return ['history', /샤프/.test(T) ? '필립 샤프 교회사전집' : '교회사'];
    if(F === '경건서적') return ['history', '경건서적'];
    // ── 성경연구·참고 ──
    if(F === '성서신학') return ['study', /성서유니온|성경이해/.test(T) ? '성서유니온 성경이해' : '성서신학'];
    if(F === '지도') return ['study', '성경 지도·아틀라스'];
    if(F === '요새푸스1권-4권') return ['study', '요세푸스 (유대사)'];
    // ── 목회·예배·교육 ──
    if(F === '예배학') return ['ministry', '예배학'];
    if(F === '목회학') return ['ministry', '목회학'];
    if(F === '교육학') return ['ministry', /제자훈련/.test(T) ? '제자훈련 시리즈' : '교육학'];
    // ── 기타 자료 ──
    return ['etc', F || '분류 없음'];
  }

  // 성경 66권 순서 — 시리즈 안에서 창세기 → 요한계시록 순으로 세우는 데 쓴다.
  var LIB_BB = [
    [1,['창세기','창세']], [2,['출애굽기','출애굽']], [3,['레위기']], [4,['민수기']], [5,['신명기']],
    [6,['여호수아']], [7,['사사기','사사']], [8,['룻기']], [9,['사무엘상','삼상']], [10,['사무엘하','삼하']],
    [11,['열왕기상','열황기상','왕상']], [12,['열왕기하','열황기하','왕하']], [13,['역대상','대상']], [14,['역대하','대하']],
    [15,['에스라']], [16,['느헤미야']], [17,['에스더']], [18,['욥기']], [19,['시편']], [20,['잠언']],
    [21,['전도서','전도']], [22,['아가']], [23,['이사야']], [24,['예레미야']], [25,['예레미야애가','예레미야 애가','애가']],
    [26,['에스겔']], [27,['다니엘']], [28,['호세아']], [29,['요엘']], [30,['아모스']], [31,['오바댜']],
    [32,['요나']], [33,['미가']], [34,['나훔']], [35,['하박국']], [36,['스바냐']], [37,['학개']], [38,['스가랴']],
    [39,['말라기']], [40,['마태복음']], [41,['마가복음']], [42,['누가복음']], [43,['요한복음']], [44,['사도행전','행전']],
    [45,['로마서']], [46,['고린도전서','고린도전','고전']], [47,['고린도후서','고린도후','고후']], [48,['갈라디아서','갈라디아']],
    [49,['에베소서','에베소']], [50,['빌립보서','빌립보']], [51,['골로새서','골로새']],
    [52,['데살로니가전서','데살전']], [53,['데살로니가후서','데살후']], [54,['디모데전서','디모전']], [55,['디모데후서','디모후']],
    [56,['디도서']], [57,['빌레몬서','빌레몬']], [58,['히브리서']], [59,['야고보서','야고보']],
    [60,['베드로전서','베드로전','배드로전서','벧전']], [61,['베드로후서','베드로후','배드로후서','벧후']], [62,['요한일서','요한일','요일']], [63,['요한이서','요한이','요이']],
    [64,['요한삼서','요한삼','요삼']], [65,['유다서','유다']], [66,['요한계시록','계시록']]
  ];
  // 한 글자 약어는 제목 맨 앞에서 숫자와 붙을 때만(예: 메튜헨리 '창1') 성경 권으로 본다.
  var LIB_ABBR1 = { '창':1,'출':2,'레':3,'민':4,'신':5,'수':6,'삿':7,'룻':8,'스':15,'느':16,'에':17,'욥':18,'시':19,'잠':20,'전':21,'아':22,'사':23,'렘':24,'애':25,'겔':26,'단':27,'호':28,'욜':29,'암':30,'옵':31,'욘':32,'미':33,'나':34,'합':35,'습':36,'학':37,'슥':38,'말':39,'마':40,'막':41,'눅':42,'요':43,'행':44,'롬':45,'갈':48,'엡':49,'빌':50,'골':51,'히':58,'약':59,'유':65,'계':66 };
  // 칼빈 주석(CAL_1COR 등) 영문 약어
  var LIB_CAL = { GEN:1, EXO:2, LEV:3, NUM:4, DEU:5, JOS:6, JDG:7, RUT:8, '1SA':9, '1SAM':9, '2SA':10, '2SAM':10, '1KI':11, '1KGS':11, '2KI':12, '2KGS':12, '1CH':13, '2CH':14, EZR:15, NEH:16, EST:17, JOB:18, PSA:19, PRO:20, ECC:21, SNG:22, ISA:23, JER:24, LAM:25, EZK:26, DAN:27, HOS:28, JOL:29, AMO:30, AMOS:30, OBA:31, JON:32, MIC:33, NAM:34, HAB:35, ZEP:36, HAG:37, ZEC:38, MAL:39, MAT:40, MRK:41, LUK:42, JHN:43, ACT:44, ACTS:44, ROM:45, '1COR':46, '2COR':47, GAL:48, EPH:49, PHP:50, COL:51, COLO:51, '1THS':52, '1TH':52, '2THS':53, '2TH':53, '1TIM':54, '2TIM':55, TIT:56, PHM:57, HEB:58, JAS:59, '1PET':60, '2PET':61, '1JOH':62, '2JOH':63, '3JOH':64, JUD:65, REV:66 };
  function libBookMatch(title){
    var t = String(title || '');
    var c = t.replace(/\s+/g, '');
    // 합본 표기
    if(/고린도전후서|고전[·.\/,]?고후/.test(c)) return { bk:46, pos:0, len:0 };
    if(/요한[1일][·.,\/]*[2이][·.,\/]*[3삼]서?|요한서신|요한일이삼/.test(c)) return { bk:62, pos:0, len:0 };
    if(/베드로전후서|벧전[·.\/,]?벧후/.test(c)) return { bk:60, pos:0, len:0 };
    if(/데살로니가전후서|살전[·.\/,]?살후/.test(c)) return { bk:52, pos:0, len:0 };
    if(/디모데전후서|딤전[·.\/,]?딤후/.test(c)) return { bk:54, pos:0, len:0 };
    if(/사무엘상하/.test(c)) return { bk:9, pos:0, len:0 };
    if(/열왕기상하/.test(c)) return { bk:11, pos:0, len:0 };
    if(/역대상하/.test(c)) return { bk:13, pos:0, len:0 };
    if(/목회서신/.test(c)) return { bk:54, pos:0, len:0 };
    var cm = /^CAL[_ ]?([0-9A-Z]+)/i.exec(t);
    if(cm){ var code = cm[1].toUpperCase(); if(LIB_CAL[code]) return { bk:LIB_CAL[code], pos:0, len:0 }; }
    var best = null;
    for(var i = 0; i < LIB_BB.length; i++){
      var names = LIB_BB[i][1];
      for(var j = 0; j < names.length; j++){
        var nm = names[j].replace(/\s+/g, '');
        var pos = c.indexOf(nm);
        if(pos >= 0 && (!best || pos < best.pos || (pos === best.pos && nm.length > best.len))){
          best = { bk: LIB_BB[i][0], pos: pos, len: nm.length };
        }
      }
    }
    if(best) return best;
    var am = /^([가-힣])\s*\.?\s*\d/.exec(t.trim());
    if(am && LIB_ABBR1[am[1]]) return { bk: LIB_ABBR1[am[1]], pos: 0, len: 1 };
    return null;
  }
  function libVolOf(t, m){
    var c = String(t || '').replace(/\s+/g, '');
    var suf = m ? c.slice(m.pos + m.len) : c;
    var nm = /(\d+)/.exec(suf);
    if(nm) return parseInt(nm[1], 10);
    var pre = m ? c.slice(0, m.pos) : '';
    var ns = pre.match(/\d+/g);
    if(ns && ns.length) return parseInt(ns[ns.length - 1], 10);
    if(/상/.test(suf)) return 1; if(/중/.test(suf)) return 2; if(/하/.test(suf)) return 3;
    return 0;
  }
  function libCmp(x, y){
    if(x._bk !== y._bk) return x._bk - y._bk;
    if(x._vol !== y._vol) return x._vol - y._vol;
    return x.t.localeCompare(y.t, 'ko');
  }

  // 제목 끝 인코딩 꼬리표(-ç, -c 등) 표시 단계에서만 정리한다(원본 데이터 불변)
  function cleanTitle(t){ return String(t||'').replace(/\s*[-–—]\s*[çcÇ]$/, '').replace(/\s+$/, ''); }
  function bookCard(b){
    return '<button class="book" data-id="'+esc(b.i)+'">'+
      '<span class="t">'+esc(cleanTitle(b.t))+'</span>'+
      '<span class="n">'+esc(b.n)+'</span>'+
      '<span class="m"><i class="tag'+(b.g>=2?' g':'')+'" title="'+esc(b.f)+'">'+esc(b.ser)+'</i><span>'+b.p+'쪽</span></span>'+
    '</button>';
  }

  // 초성 검색: 검색어가 자음만이면 제목 초성열과 대조한다(예: ㅁㄱㅂㅇ -> 마가복음)
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function choseong(str){
    var out = '';
    for(var i=0;i<str.length;i++){
      var c = str.charCodeAt(i);
      if(c>=0xAC00 && c<=0xD7A3) out += CHO[Math.floor((c-0xAC00)/588)];
      else out += str[i];
    }
    return out;
  }
  function matchQ(title, q){
    title = String(title == null ? '' : title);
    if(title.toLowerCase().indexOf(q) >= 0) return true;
    if(/^[ㄱ-ㅎ\s]+$/.test(q)) return choseong(title).indexOf(q.replace(/\s+/g,'')) >= 0;
    return false;
  }

  var B = { all: [], q: '', sort: 'b', cat: 'commentary', series: '__all', open: '', shown: 60, ready: false, cats: {} };

  function libInitCat(){
    var saved = LS.get('libcat', '');
    var ok = (saved === 'all') || LIBCATS.some(function(c){ return c.k === saved; });
    B.cat = ok ? saved : 'commentary';
  }
  function buildLibIndex(){
    B.cats = {};
    LIBCATS.forEach(function(c){ B.cats[c.k] = { key:c.k, name:c.n, books:[], smap:{} }; });
    B.all.forEach(function(b){
      var r = classifyBook(b.t, b.f, b.n);
      b.cat = r[0]; b.ser = r[1];
      var C = B.cats[b.cat] || B.cats.etc;
      C.books.push(b);
      (C.smap[b.ser] = C.smap[b.ser] || []).push(b);
    });
    LIBCATS.forEach(function(c){
      var C = B.cats[c.k];
      function seriesWeight(name, len){
        if(name === '옥스퍼드 구약 주석' || name === '옥스퍼드 신약 주석'){
          var m1 = Math.max((C.smap['옥스퍼드 구약 주석']||[]).length, (C.smap['옥스퍼드 신약 주석']||[]).length);
          return [m1, name === '옥스퍼드 구약 주석' ? 0 : 1];
        }
        if(name === '단행본 주석 (구약)' || name === '단행본 주석 (신약)'){
          var m2 = Math.max((C.smap['단행본 주석 (구약)']||[]).length, (C.smap['단행본 주석 (신약)']||[]).length);
          return [m2, name === '단행본 주석 (구약)' ? 0 : 1];
        }
        return [len, 0];
      }
      C.series = Object.keys(C.smap).map(function(name){
        return { name:name, cat:c.k, books: C.smap[name].slice().sort(libCmp), _w: seriesWeight(name, C.smap[name].length) };
      }).sort(function(a,b){
        return (b._w[0] - a._w[0]) || (a._w[1] - b._w[1]) || a.name.localeCompare(b.name, 'ko');
      });
      C.count = C.books.length;
    });
  }
  function libSeriesOf(catKey, name){
    var C = B.cats[catKey]; if(!C) return null;
    for(var i=0;i<C.series.length;i++) if(C.series[i].name === name) return C.series[i];
    return null;
  }
  function sortLibList(list, mode){
    var out = list.slice();
    if(mode === 'p') out.sort(function(x,y){ return (y.p - x.p) || x.t.localeCompare(y.t, 'ko'); });
    else if(mode === 't') out.sort(function(x,y){ return x.t.localeCompare(y.t, 'ko'); });
    else if(mode === 'n') out.sort(function(x,y){ return String(x.n||'').localeCompare(String(y.n||''), 'ko') || libCmp(x, y); });
    else out.sort(libCmp);
    return out;
  }
  function libBindBooks(root){
    $$(root + ' .book').forEach(function(el){
      el.onclick = function(){ var bm = BM[el.dataset.id]; openBook(el.dataset.id, bm ? bm.i : 0); };
    });
  }
  function paintLibGrid(list, emptyHtml){
    var slice = list.slice(0, B.shown);
    $('#libGrid').innerHTML = slice.map(bookCard).join('') ||
      '<div class="empty" style="grid-column:1/-1">'+(emptyHtml || '찾는 책이 없습니다.')+'</div>';
    $('#libMoreWrap').hidden = list.length <= B.shown;
    libBindBooks('#libGrid');
  }
  function libSeriesBody(s){
    var list = sortLibList(s.books, B.sort);
    var slice = list.slice(0, B.shown);
    var html = '<div class="sacc-body"><div class="grid">' + slice.map(bookCard).join('') + '</div>';
    if(list.length > B.shown) html += '<button class="sacc-more" id="saccMore" type="button">더 보기 ('+(list.length - B.shown)+'권 남음)</button>';
    return html + '</div>';
  }
  function libClearSearch(){
    if(!B.q) return;
    var el = $('#libQ'); if(el) el.value = '';
    var x = $('#libQX'); if(x) x.hidden = true;
    B.q = '';
  }
  function renderLibChips(){
    var box = $('#libChips'); if(!box) return;
    var bmN = Object.keys(BM).length;
    var html = '<button class="chip'+(B.cat==='all'?' is-on':'')+'" data-c="all" role="tab">전체<b>'+B.all.length+'</b></button>';
    LIBCATS.forEach(function(c){
      var C = B.cats[c.k]; if(!C || !C.count) return;
      html += '<button class="chip'+(B.cat===c.k?' is-on':'')+'" data-c="'+c.k+'" role="tab">'+esc(c.n)+'<b>'+C.count+'</b></button>';
    });
    html += '<button class="chip'+(B.cat==='bm'?' is-on':'')+'" data-c="bm" role="tab">★ 북마크<b>'+bmN+'</b></button>';
    box.innerHTML = html;
    $$('#libChips .chip').forEach(function(c){ c.onclick = function(){ setLibCat(c.dataset.c); }; });
  }
  function renderLibSelect(){
    var sel = $('#libSeries'); if(!sel) return;
    var html = '', val = B.series;
    if(B.cat === 'all'){
      html = '<option value="__all">대분류별로 보기 — 전체 '+B.all.length+'권</option>';
      LIBCATS.forEach(function(c){
        var C = B.cats[c.k]; if(!C || !C.count) return;
        html += '<optgroup label="'+esc(c.n)+'">';
        C.series.forEach(function(s){
          html += '<option value="'+esc(c.k+'|'+s.name)+'">'+esc(s.name)+' ('+s.books.length+'권)</option>';
        });
        html += '</optgroup>';
      });
    } else if(B.cat === 'bm'){
      html = '<option value="__all">★ 북마크 ('+Object.keys(BM).length+'권)</option>';
      val = '__all';
    } else {
      var C2 = B.cats[B.cat];
      if(C2){
        html = '<option value="__all">모든 시리즈 — '+C2.count+'권 · '+C2.series.length+'개</option>';
        C2.series.forEach(function(s){
          html += '<option value="'+esc(s.name)+'">'+esc(s.name)+' ('+s.books.length+'권)</option>';
        });
      }
    }
    sel.innerHTML = html;
    sel.value = val;
    if(sel.value !== val) sel.value = '__all';
  }
  function setLibCat(k){
    libClearSearch();
    B.cat = k; B.series = '__all'; B.open = ''; B.shown = 60;
    if(k !== 'bm') LS.set('libcat', k);
    renderLibChips(); renderLibSelect(); renderLib();
    window.scrollTo(0, 0);
  }
  function renderLib(){
    if(!B.ready) return;
    var q = B.q.trim();
    var acc = $('#libSeriesList'), grid = $('#libGrid'), more = $('#libMoreWrap');
    var where = $('#libWhere'), back = $('#libBackSeries'), countEl = $('#libCount');
    back.hidden = true;

    // ── 검색: 분류·시리즈와 무관하게 전체 986권에서 ──
    if(q){
      var found = B.all.filter(function(b){
        return matchQ(b.t, q) || matchQ(b.ser, q) || matchQ(b.f, q) || matchQ(b.n, q);
      });
      found = sortLibList(found, B.sort === 'b' ? 't' : B.sort);
      acc.hidden = true; acc.innerHTML = ''; grid.hidden = false;
      paintLibGrid(found);
      countEl.textContent = found.length;
      where.textContent = '· 전체 '+B.all.length+'권에서 ‘'+q+'’ 검색';
      return;
    }

    // ── 북마크 ──
    if(B.cat === 'bm'){
      var bmList = sortLibList(B.all.filter(function(b){ return !!BM[b.i]; }), B.sort === 'b' ? 't' : B.sort);
      acc.hidden = true; acc.innerHTML = ''; grid.hidden = false;
      paintLibGrid(bmList, '북마크한 책이 없습니다.<br>책을 읽다가 ☆를 누르면 여기에 모입니다.');
      countEl.textContent = bmList.length;
      where.textContent = '· ★ 북마크';
      return;
    }

    // ── 전체: 대분류 카드 ──
    if(B.cat === 'all' && B.series === '__all'){
      acc.hidden = false; grid.hidden = true; grid.innerHTML = ''; more.hidden = true;
      var h = '';
      LIBCATS.forEach(function(c){
        var C = B.cats[c.k]; if(!C || !C.count) return;
        var top = C.series.slice(0, 4).map(function(s){ return s.name; }).join(' · ');
        h += '<button class="sacc catcard" type="button" data-cat="'+c.k+'">'+
          '<span class="sacc-h"><span class="car">›</span><span class="snm">'+esc(c.n)+'</span><span class="scnt">'+C.count+'권</span></span>'+
          '<span class="sacc-sub">'+C.series.length+'개 시리즈 · '+esc(top)+(C.series.length>4?' …':'')+'</span>'+
        '</button>';
      });
      acc.innerHTML = h;
      $$('#libSeriesList .catcard').forEach(function(el){ el.onclick = function(){ setLibCat(el.dataset.cat); }; });
      countEl.textContent = B.all.length;
      where.textContent = '· '+LIBCATS.filter(function(c){ return B.cats[c.k] && B.cats[c.k].count; }).length+'개 대분류';
      return;
    }

    // ── 콤보박스로 시리즈 하나 선택됨 → 그 시리즈 책만 바로 ──
    if(B.series !== '__all'){
      var sObj = libSeriesOf(B.cat, B.series);
      if(sObj){
        acc.hidden = true; acc.innerHTML = ''; grid.hidden = false;
        paintLibGrid(sortLibList(sObj.books, B.sort));
        countEl.textContent = sObj.books.length;
        where.textContent = '· '+sObj.name;
        back.hidden = false;
        return;
      }
      B.series = '__all';
    }

    // ── 대분류 안: 시리즈 카드 접기/펼치기 ──
    var Cc = B.cats[B.cat];
    if(!Cc || !Cc.series.length){
      acc.hidden = true; grid.hidden = false;
      paintLibGrid([]); countEl.textContent = 0; where.textContent = '';
      return;
    }
    acc.hidden = false; grid.hidden = true; grid.innerHTML = ''; more.hidden = true;
    var hh = '';
    Cc.series.forEach(function(s){
      var open = (B.open === s.name);
      var sample = s.books.slice(0, 3).map(function(b){ return cleanTitle(b.t); }).join(' · ');
      hh += '<div class="sacc'+(open?' open':'')+'" data-ser="'+esc(s.name)+'">'+
        '<button class="sacc-h" type="button"><span class="car">▸</span><span class="snm">'+esc(s.name)+'</span><span class="scnt">'+s.books.length+'권</span></button>'+
        '<div class="sacc-sub">'+esc(sample)+'</div>'+
        (open ? libSeriesBody(s) : '')+
      '</div>';
    });
    acc.innerHTML = hh;
    $$('#libSeriesList .sacc').forEach(function(el){
      var head = el.querySelector('.sacc-h');
      if(head) head.onclick = function(){
        var nm = el.dataset.ser;
        if(B.open === nm){ B.open = ''; }
        else { B.open = nm; B.shown = 60; }
        renderLib();
        // 펼친 카드가 화면 밖으로 밀리지 않게 그 자리를 보여 준다
        if(B.open){
          var now = null;
          $$('#libSeriesList .sacc').forEach(function(x){ if(x.dataset.ser === B.open) now = x; });
          if(now && now.scrollIntoView) try { now.scrollIntoView({ block:'nearest' }); } catch(e){}
        }
      };
    });
    libBindBooks('#libSeriesList');
    var m2 = $('#saccMore');
    if(m2) m2.onclick = function(){ B.shown += 60; renderLib(); };
    countEl.textContent = Cc.count;
    where.textContent = '· '+Cc.series.length+'개 시리즈';
  }
  var qT;
  $('#libQ').oninput = function(){
    B.q = this.value; $('#libQX').hidden = !this.value;
    clearTimeout(qT); qT = setTimeout(function(){ B.shown = 60; renderLib(); }, 120);
  };
  $('#libQX').onclick = function(){ $('#libQ').value=''; B.q=''; this.hidden=true; B.shown=60; renderLib(); };
  $('#libSort').onchange = function(){ B.sort = this.value; B.shown = 60; renderLib(); };
  $('#libMore').onclick = function(){ B.shown += 60; renderLib(); };
  $('#libSeries').onchange = function(){
    var v = this.value;
    libClearSearch();
    if(B.cat === 'all' && v !== '__all'){
      var p = v.split('|');
      B.cat = p[0]; B.series = p[1]; B.open = ''; B.shown = 60;
      LS.set('libcat', B.cat);
      renderLibChips(); renderLibSelect(); renderLib(); window.scrollTo(0, 0); return;
    }
    B.series = v; B.open = ''; B.shown = 60; renderLib(); window.scrollTo(0, 0);
  };
  $('#libBackSeries').onclick = function(){ B.series = '__all'; B.open = ''; B.shown = 60; renderLibSelect(); renderLib(); };

  // ── 북마크 ──
  var BM = LS.get('bm', {});          // { bookId: {t:제목, i:쪽인덱스, p:쪽번호} }
  function isBM(id){ return !!BM[id]; }
  function paintStar(){
    var on = R.id && isBM(R.id);
    $('#rdStar').textContent = on ? '★' : '☆';
    $('#rdStar').style.color = on ? 'var(--gold)' : '';
  }
  function toggleBM(){
    if(!R.id) return;
    if(isBM(R.id)){ delete BM[R.id]; toast('북마크를 뺐습니다'); }
    else {
      var cur = R.pages[R.idx] || [];
      BM[R.id] = { t: R.title, i: R.idx, p: cur[0] || (R.idx+1) };
      toast('북마크 — ' + (cur[0] ? 'p.' + cur[0] : (R.idx+1) + '쪽'));
    }
    LS.set('bm', BM); paintStar();
    renderLibChips();
    if(B.cat === 'bm' || B.q) renderLib();
  }

  // ── 리더 ──
  var R = { id:'', idx:0, total:0, pages:{}, nums:[], title:'', pdfId:'', fontSize: LS.get('font', 17), loading:false, raw: LS.get('raw', false) };
  function openBook(id, startIdx){
    if(!$('#srcModal').hidden) navClose('srcpdf');
    if(R.id !== id) srcDestroyDoc();
    R.id = id; R.idx = startIdx || 0; R.pages = {}; R.nums = []; R.total = 0; R.pdfId = '';
    closeToc();
    $('#reader').hidden = false;
    navPush('reader');
    $('#rdTitle').textContent = '여는 중…'; $('#rdSub').textContent='';
    $('#rdBody').innerHTML = '<div class="ld" style="text-align:center;padding:40px 0;color:var(--ink3)">책을 불러오는 중…</div>';
    call('bookOpen', [id]).then(function(r){
      R.title = r.title; R.total = r.total; R.pdfId = r.pdfId || '';
      r.pages.forEach(function(p,i){ R.pages[i] = p; });
      $('#rdTitle').textContent = cleanTitle(r.title);
      $('#rdSub').textContent = Number(r.total).toLocaleString('ko-KR') + '쪽';
      $('#rdTotal').textContent = r.total;
      $('#rdJump').max = r.total;
      paintStar();
      if(R.idx > 0) ensure(Math.max(0, R.idx - 5)); else renderPage();
    }).catch(function(e){
      if(isAuthErr(e)){
        $('#rdTitle').textContent = '로그인이 만료됐어요';
        $('#rdSub').textContent = '';
        showAuthExpired($('#rdBody'), function(){ openBook(id, startIdx || 0); }, e.code === 'ACCOUNT' ? e.message : '');
        return;
      }
      $('#rdBody').innerHTML = '<div style="padding:30px;color:var(--ink2)">'+esc(e.message)+'</div>';
    });
  }

  // ── 원어·OCR 본문 보정 (v16) ──
  // 드라이브 _TXT/_OCR 텍스트는 OCR 변환본이라 전각 문장부호, 장절 표기 사이 공백,
  // 줄 끝 하이픈, 소프트 하이픈이 섞여 있다. 원문을 바꾸지 않는 범위에서만 다듬는다.
  // ── OCR 오독 보정 (v17, v18 전수 검사 986권 반영) ──
  // 표본 6권(526만 자) 실측: 영단어 속 한글·헬라 문자 삽입(Classi때, μbrary),
  // 한글 단어 끊김(요세 푸스, 하 나는, 사용 하는), 붙음(복음서와사도행전)이 반복된다.
  // 확실한 것만 표시 단계에서 고친다. 원문 토글(R.raw)에서는 적용하지 않는다.
  var OCR_DICT = ('Classical Library edition Introduction Commentary Testament History Gospel Gospels Jesus Christ Paul Judaism Jewish Greek Roman World Studies Press University Cambridge Oxford London Theology Theological Biblical Bible Scripture Scriptures Church Ancient Israel Jerusalem Temple Kingdom Covenant Prophet Prophets Wisdom Literature Narrative Letters Epistle Epistles Romans Genesis Exodus Psalms Isaiah Jeremiah Ezekiel Daniel Matthew Mark Luke John Acts Revelation Apostle Apostles Christian Christianity Religion Religious Culture Cultural Social Political Economic Philosophy Philosophical Ethics Ethical Moral Spiritual Mission Ministry Pastor Pastoral Sermon Preaching Worship Prayer Faith Grace Salvation Redemption Resurrection Incarnation Trinity Doctrine Systematic Historical Critical Method Methods Interpretation Hermeneutics Exegesis Analysis Research Scholar Scholars Academic Journal Volume Volumes Series Revised Expanded Translation Translated Translator Editor Editors Author Authors Publisher Publishing Publications Book Books Text Texts Manuscript Manuscripts Scroll Scrolls Qumran Josephus Philo Tacitus Suetonius Whiston Loeb Hendrickson Eerdmans Zondervan Baker InterVarsity Fortress Westminster Rapids Grand Lord York David Jehovah Jehov Then Spirit They Yahweh This Peter Dios Calvin Moses Philadelphia Leipzig When Study Thomas Hebrew Word Theologie Judah Holy James What Ibid Sheffield Berlin Hebrews Leiden Bruce Augustine Egypt Idem Edinburgh Kirche Paris Therefore Corinthians Jacob Dogmatik Father Jews Studien William From Abraham Brown Geschichte King Society Life Samuel Martin Charles First There Summa That Freiburg Knox Clark Smith Porque Solomon Robert Early Rome American Murray Joseph Bavinck Neuen Chicago Stuttgart Marshall Alten Review Grove Thus Barrett Luther Tradition Lehre English Augustinus Dunn Some Version Aquinas Dictionary Theologia Harper Richard Hiphil Babylon House Zeitschrift Behold Ezra George Theologische Saul Amos Downers Jeremias Essays Nashville City Christi Main Amsterdam Ruprecht Psalm Entonces Brill Near Aaron These Prophecy Second Lehrbuch Jesu Deuteronomy Gentiles Minneapolis Mohr Cranfield Bultmann Wright Robinson Thou Ephesians Taylor Letter Kings Korea Black Green Vandenhoeck Driver Doubleday Carson Great Song Satan Israelites Block Barth Institutiones Beth Truth Christianae Enoch Univ Judges Timothy Davies Esther Verlag Hence Works Opera Evangelical Cross Adam Lewis Tell Literary Hebr Abingdon Idea Alexander Levites Testaments Apocalypse Fitzmyer Meaning Michel Simon Morris Because Philip Dodd Andr Structure Problem Piel Joshua Notes Schweizer Pharaoh Your Apoc Galatians Reformed Scott Gordon NovT Wenham Michael Macc Johannes Numbers System Niphal Atlanta Against Gottes Moab Anderson Death Jones Century Kampen Proverbs Today Light Loci International Divine Clarendon Keil After Neue Tyndale Background Walter Bauckham Mois Jonathan Ephraim People Criticism East Henry Karl Theol Their Eine Howard Message Miller Zimmerli According Pesch Edwards Paulus Land Form Zion Trans Princeton Latin Isaac France Philistines Gereformeerde With Meyer Pauline Aune Lake Institute Jordan Kaiser Thompson Macmillan Targum Fourth Revue Parables Here Grammar Ruth Schnackenburg Songs Metzger Eusebius Seminary Young Allen Leviticus Schmidt Leicester Story Catholic Benjamin Chrysostom Spicq Garden Weiss Dibelius Hodder Come Joab Titus Sanders Calvijn Commentaries Gnilka Hosea Presbyterian Delitzsch Other Israelite Noth Moule Christus Hughes America Hodge Hanson Herder Harvard Women Childs Collins Nelson Corpus Samaria Waco Werke Wolff Williams Neukirchen Edited Stephen Wilson Stott Irenaeus Robertson Leben Kelly Beasley Murphy Christians PauJ Stoughton Rudolph Baal Dogmengeschichte Mass Westcott Hist Lightfoot Friedrich Levi Chronicles Glaube Colossians Time Utrecht Schmid Gray Kuyper Biblica Good Philippians Jerome Power Beale Louisville Zechariah Love Council Migne Vitringa Neukirchener Banner Exegetical Egipto Theo Sententiarum Bernard Take Doctrina Saint Modern Johnson Manson Evans Yale Exposition Gerhard Handbuch Plummer Reading Glaubenslehre Watts Wherefore Schlier Even Moody Mount Joel Churches people because').split(' ');
  function isSubseq(a, b){
    var i = 0;
    for(var j = 0; j < b.length && i < a.length; j++) if(b[j] === a[i]) i++;
    return i === a.length;
  }
  // 영단어 토큰 속 한글·헬라 오독 복원: 오독 문자를 뺀 라틴 문자열이 사전 단어의
  // 앞부분/뒷부분이거나(60% 이상) 부분수열(70% 이상)이고 후보가 하나뿐일 때만 바꾼다.
  function repairLatinToken(tok){
    if(!/[가-힣\u0370-\u03FF]/.test(tok)) return tok;
    // 라틴 이름 + 한글 조사(Philo를, Tacitu에는)는 건드리지 않는다
    if(/^[A-Za-z]{3,}[가-힣]+$/.test(tok) &&
       /(을|를|이|가|은|는|의|에|와|과|도|만|로|으로|에서|에게)$/.test(tok)) return tok;
    var stripped = tok.replace(/[^A-Za-z]/g, '');
    if(stripped.length < 4) return tok;
    var garble = (tok.match(/[가-힣\u0370-\u03FF]/g) || []).length;
    if(garble > 2) return tok;
    var sl = stripped.toLowerCase(), pref = [], sub = [], i, w, wl;
    for(i = 0; i < OCR_DICT.length; i++){
      w = OCR_DICT[i]; wl = w.toLowerCase();
      if(wl === sl){
        // 사전 단어 그대로 + 헬라 문자 꼬리(Markω)만 떼어낸다. 한글 꼬리는 조사일 수 있어 유지.
        return /[가-힣]/.test(tok) ? tok : w;
      }
      if(sl.length > wl.length) continue;
      if((wl.indexOf(sl) === 0 || wl.lastIndexOf(sl) === wl.length - sl.length) &&
         sl.length >= 0.6 * wl.length) pref.push(w);
      else if(isSubseq(sl, wl) && sl.length >= 0.7 * wl.length) sub.push(w);
    }
    var matches = pref.length ? pref : sub;
    if(matches.length !== 1) return tok;
    w = matches[0];
    // 고유명사(사전 표기가 대문자 시작)는 사전 표기대로, 일반어는 원래 대소문자 유지
    if(/^[A-Z]/.test(w) && !/^(Classical|Library|Introduction|Commentary|Testament|History|Gospel|Gospels|Judaism|Jewish|Greek|Roman|World|Studies|Press|University|Theology|Theological|Biblical|Bible|Scripture|Scriptures|Church|Ancient|Temple|Kingdom|Covenant|Prophet|Prophets|Wisdom|Literature|Narrative|Letters|Epistle|Epistles|Christian|Christianity|Religion|Religious|Culture|Cultural|Social|Political|Economic|Philosophy|Philosophical|Ethics|Ethical|Moral|Spiritual|Mission|Ministry|Pastor|Pastoral|Sermon|Preaching|Worship|Prayer|Faith|Grace|Salvation|Redemption|Resurrection|Incarnation|Trinity|Doctrine|Systematic|Historical|Critical|Method|Methods|Interpretation|Hermeneutics|Exegesis|Analysis|Research|Scholar|Scholars|Academic|Journal|Volume|Volumes|Series|Revised|Expanded|Translation|Translated|Translator|Editor|Editors|Author|Authors|Publisher|Publishing|Publications|Book|Books|Text|Texts|Manuscript|Manuscripts|Scroll|Scrolls)$/.test(w)) return w;
    return /^[A-Z]/.test(tok) ? w : w.charAt(0).toLowerCase() + w.slice(1);
  }
  function repairOcr(s){
    s = String(s || '');
    // 알려진 구(句) 복원 — Loeb Classical Library edition 계열 오독
    s = s.replace(/Loeb\s+Classi\S*\s+lib\S*\s+edi\S*on/gi, 'Loeb Classical Library edition')
         .replace(/Loeb\s+Classical\s+\S*brary\s+edition/gi, 'Loeb Classical Library edition')
         .replace(/Loeb\s+Classical\s+Library\s+edi\S*on/gi, 'Loeb Classical Library edition');
    // 전수 검사 빈출 오독(영어 구간): 야ople=people, 야cause=because
    s = s.replace(/야ople/g, 'people').replace(/야cause/g, 'because')
         .replace(/Commentaη/g,'Commentary').replace(/Testameηt/g,'Testament')
         .replace(/Testameη(?![A-Za-z])/g,'Testament').replace(/Christiaη/g,'Christian');
    // 영단어 토큰 복원
    s = s.replace(/[A-Za-z\u0370-\u03FF][A-Za-z가-힣\u0370-\u03FF]*/g, repairLatinToken);
    // 한글 끊김 결합 — 고유명사·신학 용어(조사 앞일 때만)
    s = s.replace(/요세 푸스/g, '요세푸스').replace(/타키 투스/g, '타키투스')
         .replace(/(복음 서|사도 행전|신 약|구 약|성 경|예 수|그리스 도|예루 살렘|알렉산 드리아|아리스토 텔레스|수에토 니우스)(?=[는를이가의와과도만로에서에게])/g,
           function(m){ return m.replace(' ', ''); })
         .replace(/(다른|또|단|오직) 하 나(?=[는의를가씩뿐만])/g, '$1 하나')
         .replace(/하 나(씩|뿐)/g, '하나$1');
    // 동사 어간 + 하는/한다/함으로써 등 결합 (사용 하는 -> 사용하는)
    s = s.replace(/(사용|존재|의미|해당|포함|설명|언급|참조|인용|제시|제공|연구|조사|분석|비교|검토|논의|주장|강조|지적|소개|기록|묘사|표현|이해|해석|적용|인식|판단|결정|선택|준비|시작|계속|진행|완성|형성|구성|발전|변화|성장|회복|구원|심판|축복|기도|예배|찬양|설교|교육|훈련|봉사|헌신|순종|회개|용서|사랑) (하는|한다|했다|하며|하면|하고|하여|해서|하는데|하는지|함으로써|함으로|하기|함이|함은|함을)/g, '$1$2');
    // 붙음 분리 — 성경 책 이름 + 와/과 + 한글 (복음서와사도행전 -> 복음서와 사도행전)
    s = s.replace(/(예레미야애가|데살로니가전서|데살로니가후서|고린도전서|고린도후서|디모데전서|디모데후서|베드로전서|베드로후서|요한계시록|갈라디아서|에베소서|빌립보서|골로새서|빌레몬서|히브리서|야고보서|마태복음|마가복음|누가복음|요한복음|사도행전|요한일서|요한이서|요한삼서|사무엘상|사무엘하|열왕기상|열왕기하|역대상|역대하|출애굽기|신명기|여호수아|느헤미야|예레미야|에스겔|다니엘|창세기|레위기|민수기|사사기|에스라|에스더|전도서|이사야|호세아|아모스|오바댜|하박국|스바냐|스가랴|말라기|로마서|디도서|유다서|복음서|선지서|룻기|욥기|시편|잠언|아가|요엘|요나|미가|나훔|학개|구약|신약|율법|성경)(와|과)(?=[가-힣])(?!학|과학)/g, '$1$2 ');
    return s;
  }
  function normalizeText(s){
    s = String(s || '')
      .replace(/\u00AD/g, '')                       // 소프트 하이픈 제거
      .replace(/[，]/g, ',').replace(/[。]/g, '.')   // 전각 쉼표·마침표
      .replace(/[：]/g, ':').replace(/[；]/g, ';')
      .replace(/[（]/g, '(').replace(/[）]/g, ')')
      .replace(/\s+([,.?!;:%」』)\]])/g, '$1')      // 문장부호 앞 공백 제거
      .replace(/([(\[「『])\s+/g, '$1')             // 여는 괄호 뒤 공백 제거
      .replace(/(\d)\s*:\s*(\d)/g, '$1:$2')         // 장절 표기 2 : 1 -> 2:1
      .replace(/(\d)\s+-\s*(\d)/g, '$1-$2')         // 절 범위 1 -12 -> 1-12
      .replace(/(\d)-\s+(\d)/g, '$1-$2');         // 쪽 범위 91- 92 -> 91-92
    return repairOcr(s);
  }
  // 헬라어·히브리어 연속 구간을 전용 폰트 span으로 감싼다. 히브리어는 dir=rtl 격리.
  // esc()를 거친 HTML 문자열에 적용한다(원어 문자는 이스케이프 대상이 아니다).
  function wrapOrig(html){
    return String(html)
      // 추출 단계에서 깨진 원어 구간(괄호 안 기호 혼합) 표시 — 누르면 원본 PDF 쪽으로
      .replace(/\((?![\d\s:.,~\-절장편과부하상중]*\))[^()<>]{1,40}[~^`\\|{}][^()<>]{0,40}\)/g,
        '<span class="orig-broken" title="추출 과정에서 깨진 원어입니다. 눌러서 원본 PDF로 확인하세요">$&</span>')
      .replace(/([\u0590-\u05FF][\u0590-\u05FF\s\u05B0-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]*[\u0590-\u05FF]|[\u0590-\u05FF])/g,
        '<span class="orig-he" lang="he" dir="rtl">$1</span>')
      .replace(/([\u0370-\u03FF\u1F00-\u1FFF][\u0370-\u03FF\u1F00-\u1FFF\u0300-\u036F]*)/g,
        '<span class="orig-gr" lang="grc">$1</span>');
  }

  function reflowText(raw){
    var s = normalizeText(String(raw || '').replace(/\r\n?/g, '\n'));
    var lines = s.split('\n');
    var out = [], buf = '';
    var headRe = /^(제\s*\d+\s*[장절편과부]|PART\s+\d|CHAPTER\s+\d|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.|[0-9]{1,3}\.\s|[가-힣]\.\s|[①-⑳•·▪▫▶▷\-*]\s|\(?\d+\)\s|서론|머리말|목차|차례|결론|참고문헌|각주|주석)/i;
    var endRe = /[.?!。…”’"')\]]:]$/;
    function flush(){ if(buf){ out.push(buf); buf = ''; } }
    for(var i=0; i<lines.length; i++){
      var line = lines[i].replace(/\s+/g, ' ').trim();
      if(!line){ flush(); continue; }
      if(!buf){ buf = line; if(line.length < 36 && headRe.test(line)) flush(); continue; }
      if(headRe.test(line)){
        flush(); buf = line; continue;
      }
      if(endRe.test(buf) && buf.length < 28){
        flush(); buf = line; continue;
      }
      // 줄 이음: 하이픈으로 끊긴 영단어는 붙이고, 조사·어미로 시작하는 줄은
      // 앞말과 한 단어일 가능성이 커서 공백 없이 잇는다(OCR 줄바꿈 보정).
      if(/[A-Za-z]-$/.test(buf) && /^[a-z]/.test(line)) buf = buf.slice(0,-1) + line;
      else if(/[가-힣]$/.test(buf) && !/[.?!…]$/.test(buf) && /^(다|는|을|를|이|가|에|의|로|으로|도|만|은|과|와|든|던|한|할|함|됨|된|될|인|일|적|성|화|들|씩|쯤|께|보다|부터|까지|에게|에서|라고|이며|이고|이라|한지|는지|는데|지만|면서|거나|든지|라도|조차|마저|밖에|뿐|대로|만큼|처럼|같이|위해|통해|대해|관해|따라|의해|인해|때문|경우|정도|이상|이하|이전|이후|동안|사이|가운데|속에|위에|아래|앞에|뒤에|옆에|안에)/.test(line)) buf += line;
      else buf += ' ' + line;
    }
    flush();
    return out.join('\n\n');
  }
  function fmtPage(t){ if(R.raw) return wrapOrig(esc(String(t||''))); return wrapOrig(esc(reflowText(t)).replace(/\[p\.(\d+)\]/g, '<span class="cite">[p.$1]</span>')); }
  function renderPage(){
    var p = R.pages[R.idx];
    if(!p){ ensure(R.idx); $('#rdBody').innerHTML = '<div style="padding:40px;text-align:center;color:var(--ink3)">쪽을 불러오는 중…</div>'; return; }
    $('#rdBody').innerHTML = '<div class="pnum"><span>p.'+p[0]+'</span><button type="button" class="src-link" id="rdSrcLink">📄 이 쪽 원본 보기</button></div><div class="ptext" style="font-size:'+R.fontSize+'px">'+fmtPage(p[1])+'</div>';
    var sl = $('#rdSrcLink'); if(sl) sl.onclick = function(){ openSource(); };
    $$('#rdBody .orig-broken').forEach(function(el){ el.onclick = function(){ openSource(); }; });
    $('#rdBody').scrollTop = 0;
    var chips = '';
    for(var i=R.idx-2; i<=R.idx+2; i++){
      if(i<0 || i>=R.total) { chips += '<button disabled style="opacity:.25">·</button>'; continue; }
      var pg = R.pages[i];
      chips += '<button class="'+(i===R.idx?'on':'')+'" data-go="'+i+'">'+(pg?pg[0]:(i+1))+'</button>';
    }
    $('#rdChips').innerHTML = chips;
    $$('#rdChips button[data-go]').forEach(function(b){ b.onclick = function(){ gotoIdx(+b.dataset.go); }; });
    $('#rdJump').value = p[0];
    if(R.idx > R.total - 12) ensure(R.idx+20);
  }
  function ensure(from){
    if(R.loading || from >= R.total) return;
    R.loading = true;
    call('bookChunk', [R.id, from, 60]).then(function(r){
      r.pages.forEach(function(p,i){ R.pages[from+i] = p; });
      R.loading = false;
      if(!R.pages[R.idx]) { R.idx = from; }
      renderPage();
    }).catch(function(e){
      R.loading = false;
      if(isAuthErr(e)){
        showAuthExpired($('#rdBody'), function(){ ensure(from); }, e.code === 'ACCOUNT' ? e.message : '');
      }
    });
  }
  function gotoIdx(i){
    if(i<0) i=0; if(i>R.total-1) i=R.total-1;
    R.idx = i;
    if(!R.pages[i]) ensure(Math.max(0,i-5)); else renderPage();
  }
  $$('.rd-foot [data-step]').forEach(function(b){
    b.onclick = function(){ gotoIdx(R.idx + (+b.dataset.step)); };
  });
  $('#rdStar').onclick = toggleBM;
  $('#rdClose').onclick = function(){ navClose('reader'); };
  $('#rdGoBtn').onclick = function(){
    var v = parseInt($('#rdJump').value, 10);
    if(!v) return;
    for(var i=0;i<R.total;i++){ if(R.pages[i] && R.pages[i][0]===v){ gotoIdx(i); return; } }
    // 쪽 번호를 모르면 대략 위치로
    gotoIdx(Math.min(R.total-1, Math.max(0, v-1)));
  };
  function syncRawBtn(){ var b=$('#rdRawBtn'); if(b){ b.textContent = R.raw ? '보정 보기' : '원문'; b.title = R.raw ? '띄어쓰기·줄바꿈을 다듬어 보기' : '보정 없이 원문 텍스트 그대로 보기'; } }
  $('#rdRawBtn').onclick = function(){ R.raw = !R.raw; LS.set('raw', R.raw); syncRawBtn(); renderPage(); };
  syncRawBtn();
  $('#rdFontUp').onclick = function(){ R.fontSize = Math.min(26, R.fontSize+1); LS.set('font', R.fontSize); renderPage(); };
  $('#rdFontDown').onclick = function(){ R.fontSize = Math.max(12, R.fontSize-1); LS.set('font', R.fontSize); renderPage(); };
  $('#rdFindBtn').onclick = function(){
    var f = $('#rdFind');
    if(f.hidden){ f.hidden = false; navPush('find'); setTimeout(function(){ $('#rdFindQ').focus(); }, 60); }
    else navClose('find');
  };
  // ── 목차 서랍 ──
  var TOC = {};
  function closeToc(){ navClose('toc'); }
  function renderToc(d){
    var chips = $('#tocChips');
    if(d.tocPages && d.tocPages.length){
      chips.hidden = false;
      chips.innerHTML = d.tocPages.map(function(x){
        return '<button type="button" class="toc-chip" data-i="'+x.i+'">📑 차례 원문 p.'+x.n+'</button>';
      }).join('');
      $$('#tocChips .toc-chip').forEach(function(b){ b.onclick = function(){ tocJump(+b.dataset.i); }; });
    } else { chips.hidden = true; chips.innerHTML = ''; }
    if(!d.items || !d.items.length){
      $('#tocList').innerHTML = '<div class="toc-empty">자동 추출된 장·절 제목이 없습니다.<br>위쪽 차례 원문 버튼이나 쪽 점프로 찾아보세요.</div>';
      return;
    }
    $('#tocList').innerHTML = d.items.map(function(it){
      var now = Math.abs(it.i - R.idx) <= 2 ? ' now' : '';
      return '<button type="button" class="toc-item'+now+'" data-i="'+it.i+'"><span>'+esc(it.t)+'</span><span class="pg">p.'+it.n+'</span></button>';
    }).join('');
    $$('#tocList .toc-item').forEach(function(b){ b.onclick = function(){ tocJump(+b.dataset.i); }; });
  }
  function openToc(){
    if(!R.id) return;
    $('#tocTitle').textContent = (R.title || '책') + ' · 목차';
    $('#tocBack').hidden = false;
    navPush('toc');
    var c = TOC[R.id];
    if(c){ renderToc(c); return; }
    loadToc();
  }
  function loadToc(){
    if(!R.id) return;
    $('#tocChips').hidden = true; $('#tocChips').innerHTML = '';
    $('#tocList').innerHTML = '<div class="toc-empty">책에서 목차와 장 제목을 찾고 있습니다…</div>';
    var id = R.id;
    call('bookToc', [id]).then(function(d){
      TOC[id] = d;
      if(!$('#tocBack').hidden && R.id === id) renderToc(d);
    }).catch(function(e){
      if(isAuthErr(e)){ showAuthExpired($('#tocList'), loadToc, e.code === 'ACCOUNT' ? e.message : ''); return; }
      $('#tocList').innerHTML = '<div class="toc-empty">목차를 불러오지 못했습니다 ('+esc(e.message||e)+').</div>';
    });
  }
  function tocJump(i){
    closeToc();
    gotoIdx(+i || 0);
  }
  $('#rdTocBtn').onclick = function(){ if($('#tocBack').hidden) openToc(); else closeToc(); };
  $('#tocClose').onclick = closeToc;
  $('#tocBack').onclick = function(e){ if(e && e.target === this) closeToc(); };
  // ══════════ 원본 PDF 뷰어 — 이 쪽 원본 이미지로 보기 ══════════
  // 책 텍스트의 쪽(p.N)은 원본 PDF의 물리 쪽 N과 같다(추출기가 PDF를 1쪽부터 순서대로 읽었다).
  // 200~400MB짜리 PDF를 통째로 받지 않고, PDF.js가 필요한 바이트 구간만
  // 드라이브 API의 Range 요청(부분 다운로드)으로 읽어 canvas에 그린다.
  // 한 번 연 책의 PDF 문서는 모달을 닫아도 기억해 두어, 다시 열 때는 바로 뜬다.
  var SRC = { openId:0, renderId:0, pdfId:'', size:0, page:1, numPages:0, doc:null,
              renderTask:null, zoom:1, title:'', lastW:0, rzT:0 };
  var SRCDOC = { key:'', doc:null, task:null, transport:null, numPages:0, size:0 };
  var pdfjsLoad = null;

  function ensurePdfJs(){
    if(window.pdfjsLib) return Promise.resolve();
    if(pdfjsLoad) return pdfjsLoad;
    pdfjsLoad = new Promise(function(res, rej){
      var s = document.createElement('script');
      s.src = './vendor/pdfjs/pdf.min.js';
      s.onload = function(){
        if(!window.pdfjsLib){ pdfjsLoad = null; rej(new Error('PDF 엔진을 불러오지 못했습니다')); return; }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.js', document.baseURI).href;
        res();
      };
      s.onerror = function(){ pdfjsLoad = null; rej(new Error('PDF 엔진을 불러오지 못했습니다')); };
      document.head.appendChild(s);
    });
    return pdfjsLoad;
  }

  function makePdfTransport(pdfId, size, onErr){
    class DriveRangeTransport extends window.pdfjsLib.PDFDataRangeTransport {
      constructor(){
        super(size, null, false, null);
        this._aborted = false;
      }
      requestDataRange(begin, end){
        if(this._aborted) return;
        var self = this;
        var last = Math.min(size - 1, end - 1);
        if(last < begin){ self.onDataRange(begin, new Uint8Array(0)); return; }
        var t0 = Date.now();
        SEOJAE.Data.pdfRange(pdfId, begin, last).then(function(u8){
          if(self._aborted) return;
          (window.__seojaeRangeLog = window.__seojaeRangeLog || []).push([begin, last - begin + 1, Date.now() - t0]);
          self.onDataRange(begin, u8);
        }).catch(function(err){
          if(self._aborted) return;
          if(onErr) onErr(err);
        });
      }
      abort(){ this._aborted = true; }
    }
    return new DriveRangeTransport();
  }

  function srcMsg(kind, text, extraHtml){
    var el = $('#srcMsg');
    if(kind === 'none'){ el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    if(kind === 'loading') el.innerHTML = '<div class="spin"></div>' + esc(text || '불러오는 중…');
    else if(kind === 'fallback') el.innerHTML = text + (extraHtml || '');
    else el.innerHTML = esc(text || '');
  }

  function updateSrcUi(){
    var has = !!SRC.doc && SRC.numPages > 0;
    var inp = $('#srcPageInput');
    if(document.activeElement !== inp) inp.value = SRC.page || '';
    if(has) inp.max = SRC.numPages;
    $('#srcPageTotal').textContent = has ? SRC.numPages : '—';
    $('#srcPrev').disabled = !has || SRC.page <= 1;
    $('#srcNext').disabled = !has || SRC.page >= SRC.numPages;
    $('#srcZoom').textContent = SRC.zoom + '×';
    var dl = $('#srcDrive');
    dl.href = SRC.pdfId ? ('https://drive.google.com/file/d/' + encodeURIComponent(SRC.pdfId) + '/view') : '#';
    dl.style.display = SRC.pdfId ? '' : 'none';
  }

  function srcDestroyDoc(){
    try { if(SRCDOC.task) SRCDOC.task.destroy(); } catch(e){}
    SRCDOC.key = ''; SRCDOC.doc = null; SRCDOC.task = null; SRCDOC.transport = null; SRCDOC.numPages = 0; SRCDOC.size = 0;
    SRC.doc = null; SRC.numPages = 0;
  }

  function srcFallback(msg){
    SRC.openId++; SRC.renderId++;
    try { if(SRC.renderTask) SRC.renderTask.cancel(); } catch(e){}
    SRC.renderTask = null;
    srcDestroyDoc();
    $('#srcCanvas').style.display = 'none';
    $('#srcPageTotal').textContent = '—';
    $('#srcPrev').disabled = true; $('#srcNext').disabled = true;
    $('#srcSub').textContent = '원본을 앱 안에서 바로 띄우지 못했습니다';
    var link = SRC.pdfId ? ('https://drive.google.com/file/d/' + encodeURIComponent(SRC.pdfId) + '/view') : '';
    var extra = '';
    if(link){
      extra = '<br><a class="fallback-btn" target="_blank" rel="noopener" href="' + esc(link) + '">Google 드라이브에서 원본 열기 ↗</a>' +
              '<p class="src-note">드라이브에서 열린 뒤 책 쪽 번호(p.' + SRC.page + ')로 옮겨 보세요.</p>';
    }
    srcMsg('fallback', '<b>원본 PDF를 바로 띄우지 못했습니다.</b>' + (msg ? '<br>' + esc(msg) : ''), extra);
  }

  // 원본 PDF 뷰어 안에서 로그인이 만료됐을 때 — 같은 자리에 [다시 로그인하기]를 띄우고 누르면 그 쪽을 다시 연다
  function srcAuthExpired(retry, msg){
    SRC.openId++; SRC.renderId++;
    try { if(SRC.renderTask) SRC.renderTask.cancel(); } catch(e){}
    SRC.renderTask = null;
    srcDestroyDoc();
    $('#srcCanvas').style.display = 'none';
    $('#srcPageTotal').textContent = '—';
    $('#srcPrev').disabled = true; $('#srcNext').disabled = true;
    $('#srcSub').textContent = '구글 로그인이 만료됐어요';
    srcMsg('none');
    var el = $('#srcMsg');
    el.hidden = false;
    showAuthExpired(el, retry, msg);
  }

  function hideSrcModal(){
    SRC.openId++; SRC.renderId++;
    try { if(SRC.renderTask) SRC.renderTask.cancel(); } catch(e){}
    SRC.renderTask = null;
    SRC.doc = null; SRC.numPages = 0;      // 문서는 SRCDOC에 남아 있어 다시 열면 바로 뜬다
    var el = $('#srcMsg'); if(el){ el.hidden = true; el.innerHTML = ''; }
    $('#srcModal').hidden = true;
  }

  function showSrcShell(want){
    SRC.page = SRC.numPages ? Math.min(Math.max(1, want), SRC.numPages) : Math.max(1, want);
    SRC.zoom = 1; SRC.renderTask = null; SRC.lastW = 0;
    $('#srcModal').hidden = false;
    navPush('srcpdf');
    $('#srcTitle').textContent = SRC.title + ' · 원본';
    var inp = $('#srcPageInput'); inp.value = SRC.page; inp.max = SRC.numPages || '';
    $('#srcCanvas').style.width = '';
    updateSrcUi();
  }

  function openSource(pageNo){
    if(!R.id || !$('#srcModal').hidden) return;
    var cur = R.pages[R.idx];
    var want = Math.max(1, pageNo || (cur ? cur[0] : (R.idx + 1)) || 1);
    var pdfId = R.pdfId || '';
    var key = (R.id || '') + '|' + pdfId;
    SRC.title = R.title || '책';

    // 이미 열어 둔 책이면 문서를 다시 받지 않고 바로 그린다
    if(pdfId && SRCDOC.doc && SRCDOC.key === key){
      SRC.pdfId = pdfId; SRC.size = SRCDOC.size; SRC.doc = SRCDOC.doc; SRC.numPages = SRCDOC.numPages;
      ++SRC.openId; SRC.renderId++;
      showSrcShell(want);
      srcMsg('none');
      $('#srcSub').textContent = 'p.' + SRC.page + ' / ' + SRC.numPages;
      renderSrcPage(SRC.page);
      return;
    }
    if(SRCDOC.key && SRCDOC.key !== key) srcDestroyDoc();

    SRC.pdfId = pdfId; SRC.size = 0; SRC.doc = null; SRC.numPages = 0;
    var oid = ++SRC.openId; SRC.renderId++;
    showSrcShell(want);
    srcMsg('loading', '원본 PDF를 여는 중…');
    $('#srcSub').textContent = '원본 PDF 여는 중…';
    $('#srcPageTotal').textContent = '—';
    var cv = $('#srcCanvas'); cv.style.display = 'none';
    var idp = pdfId ? Promise.resolve(pdfId) : SEOJAE.Data.findId(SRC.title + '.pdf');
    idp.then(function(pid){
      if(oid !== SRC.openId) return null;
      SRC.pdfId = pid; updateSrcUi();
      return Promise.all([ensurePdfJs(), SEOJAE.Data.pdfInfo(pid), SEOJAE.Data.pdfRange(pid, 0, 0)]).then(function(a){
        if(oid !== SRC.openId) return null;
        SRC.size = parseInt((a[1] && a[1].size) || '0', 10);
        if(!SRC.size) throw new Error('원본 PDF 크기를 확인하지 못했습니다');
        return srcLoadDoc(pid, SRC.size, oid, R.id);
      });
    }).catch(function(e){
      if(oid !== SRC.openId) return;
      if(isAuthErr(e)){
        // 잠시 뒤 캡처한 페이지 번호로 그대로 다시 연다
        srcAuthExpired(function(){ hideSrcModal(); openSource(SRC.page || want); }, e.code === 'ACCOUNT' ? e.message : '');
        return;
      }
      if(e && e.code === 'NORANGE') return srcFallback('이 환경의 드라이브 응답이 부분 읽기(Range)를 허용하지 않습니다.');
      srcFallback(e && e.message ? e.message : String(e || '알 수 없는 오류'));
    });
  }

  function srcLoadDoc(pdfId, size, oid, bookId){
    var transport = makePdfTransport(pdfId, size, function(err){
      if(oid !== SRC.openId) return;
      if(isAuthErr(err)){
        srcAuthExpired(function(){ hideSrcModal(); openSource(SRC.page || 1); }, err.code === 'ACCOUNT' ? err.message : '');
        return;
      }
      srcFallback(err && err.message ? err.message : '원본을 읽지 못했습니다');
    });
    SRCDOC.transport = transport;
    var task = window.pdfjsLib.getDocument({
      range: transport,
      disableRange: false,
      disableStream: true,
      disableAutoFetch: true,
      rangeChunkSize: 524288,
      cMapUrl: new URL('./vendor/pdfjs/cmaps/', document.baseURI).href,
      cMapPacked: true,
      standardFontDataUrl: new URL('./vendor/pdfjs/standard_fonts/', document.baseURI).href
    });
    SRCDOC.task = task;
    return task.promise.then(function(doc){
      if(oid !== SRC.openId){ try { doc.destroy(); } catch(e){} return; }
      SRCDOC.key = (bookId || '') + '|' + pdfId;
      SRCDOC.doc = doc; SRCDOC.numPages = doc.numPages || 0; SRCDOC.size = size;
      SRC.doc = doc; SRC.numPages = SRCDOC.numPages;
      SRC.page = Math.min(Math.max(1, SRC.page), SRC.numPages || 1);
      updateSrcUi();
      renderSrcPage(SRC.page);
    });
  }

  function renderSrcPage(n){
    if(!SRC.doc) return;
    n = Math.min(Math.max(1, n | 0), SRC.numPages || 1);
    SRC.page = n;
    updateSrcUi();
    $('#srcSub').textContent = 'p.' + n + ' / ' + SRC.numPages + ' · 그리는 중…';
    var rid = ++SRC.renderId;
    if(SRC.renderTask){ try{ SRC.renderTask.cancel(); }catch(e){} SRC.renderTask = null; }
    SRC.doc.getPage(n).then(function(pg){
      if(rid !== SRC.renderId) return;
      var stage = $('#srcStage');
      var w = stage.clientWidth || $('#srcBody').clientWidth || document.documentElement.clientWidth || 360;
      SRC.lastW = w;
      var dpr = Math.min(3, window.devicePixelRatio || 1);
      var base = pg.getViewport({ scale: 1 });
      var target = Math.min(2200, Math.max(1200, Math.round(w * dpr * Math.max(1, SRC.zoom) * 1.25)));
      var vp = pg.getViewport({ scale: target / base.width });
      var canvas = $('#srcCanvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      canvas.style.width = (SRC.zoom * 100) + '%';
      canvas.style.display = 'block';
      var ctx = canvas.getContext('2d', { alpha: false });
      if(ctx){ ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      var rt = pg.render({ canvasContext: ctx, viewport: vp });
      SRC.renderTask = rt;
      rt.promise.then(function(){
        if(rid !== SRC.renderId) return;
        SRC.renderTask = null;
        srcMsg('none');
        $('#srcBody').scrollTop = 0;
        $('#srcSub').textContent = 'p.' + n + ' / ' + SRC.numPages;
      }).catch(function(err){
        if(err && err.name === 'RenderingCancelledException') return;
        if(rid !== SRC.renderId) return;
        if(isAuthErr(err)){ srcAuthExpired(function(){ hideSrcModal(); openSource(SRC.page || 1); }); return; }
        srcFallback(err && err.message ? err.message : '쪽을 그리지 못했습니다');
      });
    }).catch(function(err){
      if(rid !== SRC.renderId) return;
      if(isAuthErr(err)){ srcAuthExpired(function(){ hideSrcModal(); openSource(SRC.page || 1); }); return; }
      srcFallback(err && err.message ? err.message : '쪽을 불러오지 못했습니다');
    });
  }

  function srcStep(d){
    if(!SRC.doc) return;
    var n = SRC.page + d;
    if(n < 1 || n > SRC.numPages) return;
    renderSrcPage(n);
  }

  function srcCycleZoom(){
    SRC.zoom = SRC.zoom === 1 ? 1.5 : (SRC.zoom === 1.5 ? 2 : 1);
    updateSrcUi();
    if(SRC.doc) renderSrcPage(SRC.page);
  }

  $('#rdSrcBtn').onclick = function(){ openSource(); };
  $('#srcClose').onclick = function(){ navClose('srcpdf'); };
  $('#srcPrev').onclick = function(){ srcStep(-1); };
  $('#srcNext').onclick = function(){ srcStep(1); };
  $('#srcZoom').onclick = srcCycleZoom;
  $('#srcPageInput').addEventListener('change', function(){
    var v = parseInt(this.value, 10);
    if(!v || !SRC.doc){ this.value = SRC.page || ''; return; }
    renderSrcPage(v);
  });
  $('#srcPageInput').addEventListener('keydown', function(e){
    if(e.key === 'Enter'){ e.preventDefault(); this.blur(); }
  });
  document.addEventListener('keydown', function(e){
    if($('#srcModal').hidden) return;
    var tag = (e.target && e.target.tagName) || '';
    if(tag === 'INPUT' || tag === 'TEXTAREA') return;
    if(e.key === 'ArrowLeft'){ srcStep(-1); e.preventDefault(); }
    else if(e.key === 'ArrowRight'){ srcStep(1); e.preventDefault(); }
    else if(e.key === 'Escape'){ navClose('srcpdf'); }
  });
  window.addEventListener('resize', function(){
    if($('#srcModal').hidden || !SRC.doc) return;
    clearTimeout(SRC.rzT);
    SRC.rzT = setTimeout(function(){
      if($('#srcModal').hidden || !SRC.doc) return;
      var w = $('#srcStage').clientWidth || 0;
      if(Math.abs(w - SRC.lastW) > 24) renderSrcPage(SRC.page);
    }, 260);
  });


  function doFind(q){
    $('#rdHits').innerHTML = '<div style="padding:8px;color:var(--ink3)">찾는 중…</div>';
    call('bookSearch', [R.id, q]).then(function(r){
      if(!r.hits.length){ $('#rdHits').innerHTML = '<div style="padding:8px;color:var(--ink3)">찾는 말이 없습니다.</div>'; return; }
      $('#rdHits').innerHTML = r.hits.map(function(h){
        return '<button class="hit" data-i="'+h.i+'"><b>p.'+h.n+'</b>'+esc(h.s)+'</button>';
      }).join('');
      $$('#rdHits .hit').forEach(function(b){ b.onclick = function(){ gotoIdx(+b.dataset.i); navClose('find'); }; });
    }).catch(function(e){
      if(isAuthErr(e)){ showAuthExpired($('#rdHits'), function(){ doFind(q); }, e.code === 'ACCOUNT' ? e.message : ''); return; }
      $('#rdHits').innerHTML = '<div style="padding:8px">'+esc(e.message)+'</div>';
    });
  }
  $('#rdFindGo').onclick = function(){
    var q = $('#rdFindQ').value.trim();
    if(!q) return;
    doFind(q);
  };

  // ══════════ 찬양 (v22 — 대분류 탭 + 키·정렬 콤보박스 + 묶음 접기) ══════════
  var S = { all: [], loaded:false, loading:false, q:'', key:'', cat:'', open:'', shown:30, sort:'h', keys:[], autoOpen:true };
  var SONG_ORDER = ['C','D','E','F','G','A','Bb','B','Eb','Ab','F#','Db','Am','Em','Dm','Bm','Gm','Cm','Fm'];
  var SONG_INIT = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function loadSongs(){
    if(S.loading) return; S.loading = true;
    $('#sgGroups').hidden = true; $('#sgGroups').innerHTML = '';
    $('#sgList').hidden = false;
    $('#sgList').innerHTML = '<div class="skel" style="height:52px"></div><div class="skel" style="height:52px"></div><div class="skel" style="height:52px"></div>';
    call('songs').then(function(r){
      S.all = r.songs.map(function(x){
        return { n:x[0], c:x[1], h:x[2], a:x[3], ks:x[4]?x[4].split(','):[], p:x[5], t:x[6]?x[6].split(','):[], hc:x[7], hs:x[8], nSc:x[9] };
      });
      S.loaded = true; S.loading = false;
      var cnt = {};
      S.all.forEach(function(s){ s.ks.forEach(function(k){ cnt[k]=(cnt[k]||0)+1; }); });
      S.keys = Object.keys(cnt).map(function(k){ return [k,cnt[k]]; });
      S.keys.sort(function(a,b){ var ia=SONG_ORDER.indexOf(a[0]), ib=SONG_ORDER.indexOf(b[0]); if(ia<0)ia=99; if(ib<0)ib=99; return (ia-ib)||(b[1]-a[1]); });
      S.autoOpen = true;
      renderSongChips(); renderSongKeySelect(); renderSongs();
    }).catch(function(e){
      S.loading = false;
      if(isAuthErr(e)){ showAuthExpired($('#sgList'), loadSongs, e.code === 'ACCOUNT' ? e.message : ''); return; }
      $('#sgList').innerHTML = '<div class="empty">'+esc(e.message)+'</div>';
    });
  }
  function renderSongChips(){
    var box = $('#sgChips'); if(!box) return;
    var hN = 0, cN = 0;
    S.all.forEach(function(s){ if(s.c === 'h') hN++; else cN++; });
    var cats = [['', '전체', S.all.length], ['h', '찬송가', hN], ['c', 'CCM', cN]];
    box.innerHTML = cats.map(function(c){
      return '<button class="chip'+(S.cat===c[0]?' is-on':'')+'" data-c="'+c[0]+'" role="tab">'+c[1]+'<b>'+c[2].toLocaleString('ko-KR')+'</b></button>';
    }).join('');
    $$('#sgChips .chip').forEach(function(b){ b.onclick = function(){ setSongCat(b.dataset.c); }; });
  }
  function renderSongKeySelect(){
    var sel = $('#sgKey'); if(!sel) return;
    var html = '<option value="">모든 키 ('+S.all.length.toLocaleString('ko-KR')+'곡)</option>';
    S.keys.forEach(function(x){ html += '<option value="'+esc(x[0])+'">키 '+esc(x[0])+' ('+x[1].toLocaleString('ko-KR')+'곡)</option>'; });
    sel.innerHTML = html;
    sel.value = S.key;
    if(sel.value !== S.key) sel.value = '';
  }
  function songClearSearch(){
    if(!S.q) return;
    var el = $('#sgQ'); if(el) el.value = '';
    var x = $('#sgQX'); if(x) x.hidden = true;
    S.q = '';
  }
  function setSongCat(k){
    songClearSearch();
    S.cat = k; S.open = ''; S.shown = 30; S.autoOpen = true;
    renderSongChips(); renderSongs();
    window.scrollTo(0, 0);
  }
  function songMatch(s, q){
    var hay = s.n + ' ' + (s.h ? ('찬송가 ' + s.h + ' ' + s.h) : '') + ' ' + (s.a||'') + ' ' + s.ks.join(' ') + ' ' + (s.t||[]).join(' ');
    return hay.toLowerCase().indexOf(q) >= 0;
  }
  function songFiltered(){
    var q = S.q.trim().toLowerCase();
    var out;
    if(q){
      out = S.all.filter(function(s){ return songMatch(s, q); });
    } else {
      out = S.all.filter(function(s){
        if(S.cat && s.c !== S.cat) return false;
        if(S.key && s.ks.indexOf(S.key) < 0) return false;
        return true;
      });
    }
    return out.sort(function(x,y){
      if(S.sort === 'g') return x.n.localeCompare(y.n, 'ko');
      var hx = x.c==='h' && /^\d+$/.test(x.h) ? +x.h : 9999;
      var hy = y.c==='h' && /^\d+$/.test(y.h) ? +y.h : 9999;
      return (hx-hy) || x.n.localeCompare(y.n, 'ko');
    });
  }
  function songInitial(s){
    var ch = (s.n || '').charAt(0);
    var o = ch.charCodeAt(0);
    if(o >= 0xAC00 && o <= 0xD7A3) return SONG_INIT[Math.floor((o - 0xAC00) / 588)];
    if(/[A-Za-z]/.test(ch)) return 'A–Z';
    if(/[0-9]/.test(ch)) return '0–9';
    return '기타';
  }
  function songGroups(list){
    var map = {}, order = [];
    function add(key, label, s){
      if(!map[key]){ map[key] = { key:key, label:label, items:[] }; order.push(key); }
      map[key].items.push(s);
    }
    if(S.cat === ''){
      list.forEach(function(s){ if(s.c === 'h') add('h', '찬송가', s); else add('c', 'CCM', s); });
    } else if(S.cat === 'h'){
      list.forEach(function(s){
        var h = /^\d+$/.test(s.h) ? +s.h : 0;
        if(!h){ add('h0', '번호 없음', s); return; }
        var b = Math.floor((h - 1) / 100) * 100 + 1;
        add('h' + b, '찬송가 ' + b + '–' + (b + 99), s);
      });
    } else {
      var rank = {};
      SONG_INIT.split('').forEach(function(ch, i){ rank[ch] = i; });
      list.forEach(function(s){ var ini = songInitial(s); add('i' + ini, ini, s); });
      var srank = function(x){ if(x === 'A–Z') return 100; if(x === '0–9') return 101; if(x === '기타') return 102; return rank[x] == null ? 99 : rank[x]; };
      order.sort(function(a, b){ return srank(map[a].label) - srank(map[b].label); });
    }
    return order.map(function(k){ return map[k]; });
  }
  function songItemHtml(s){
    var idx = S.all.indexOf(s);
    var keys = s.ks.slice(0, 4).map(function(k){ return '<i class="tag">'+esc(k)+'</i>'; }).join('');
    var meta = [];
    if(s.h) meta.push('찬송가 '+s.h);
    if(s.p) meta.push(s.p);
    if(s.t && s.t.length) meta.push(s.t.join('·'));
    return '<button class="song" data-i="'+idx+'">'+
      '<span class="no">'+(s.h?('찬'+s.h):'')+'</span>'+
      '<span class="nm"><b>'+esc(s.n)+'</b><i>'+esc(meta.join(' · ') || (s.c==='h'?'찬송가':'CCM'))+'</i></span>'+
      '<span class="ks">'+keys+'</span></button>';
  }
  function songBind(root){
    $$(root + ' .song').forEach(function(b){ b.onclick = function(){ openSong(+b.dataset.i); }; });
  }
  function renderSongs(){
    if(!S.loaded) return;
    var q = S.q.trim();
    var grpBox = $('#sgGroups'), listBox = $('#sgList'), more = $('#sgMoreWrap');
    var countEl = $('#sgCount'), where = $('#sgWhere');
    var list = songFiltered();
    countEl.textContent = list.length.toLocaleString('ko-KR');

    // ── 검색: 분류·키와 무관하게 전체 1,753곡에서 ──
    if(q){
      grpBox.hidden = true; grpBox.innerHTML = '';
      listBox.hidden = false;
      var slice = list.slice(0, S.shown);
      listBox.innerHTML = slice.map(songItemHtml).join('') || '<div class="empty">찾는 곡이 없습니다.</div>';
      more.hidden = list.length <= S.shown;
      songBind('#sgList');
      where.textContent = '· 전체 '+S.all.length.toLocaleString('ko-KR')+'곡에서 ‘'+q+'’ 검색';
      return;
    }

    var groups = songGroups(list);
    if(S.autoOpen){ S.autoOpen = false; if(groups.length === 1) S.open = groups[0].key; }
    more.hidden = true;
    listBox.hidden = true; listBox.innerHTML = '';
    grpBox.hidden = false;
    var html = '';
    groups.forEach(function(g){
      var open = (S.open === g.key);
      var sample = g.items.slice(0, 3).map(function(s){ return s.n; }).join(' · ');
      html += '<div class="sacc'+(open?' open':'')+'" data-g="'+esc(g.key)+'">'+
        '<button class="sacc-h" type="button"><span class="car">▸</span><span class="snm">'+esc(g.label)+'</span><span class="scnt">'+g.items.length.toLocaleString('ko-KR')+'곡</span></button>'+
        '<div class="sacc-sub">'+esc(sample)+'</div>'+
      (open ? ('<div class="sacc-body"><div class="list">'+g.items.slice(0, S.shown).map(songItemHtml).join('')+'</div>'+
        (g.items.length > S.shown ? '<button class="sacc-more" id="sgMore2" type="button">더 보기 ('+(g.items.length - S.shown).toLocaleString('ko-KR')+'곡 남음)</button>' : '')+
        '</div>') : '')+
      '</div>';
    });
    grpBox.innerHTML = html;
    $$('#sgGroups .sacc').forEach(function(el){
      var head = el.querySelector('.sacc-h');
      head.onclick = function(){
        var k = el.dataset.g;
        if(S.open === k){ S.open = ''; } else { S.open = k; S.shown = 30; }
        renderSongs();
      };
    });
    songBind('#sgGroups');
    var m2 = $('#sgMore2');
    if(m2) m2.onclick = function(){ S.shown += 30; renderSongs(); };
    if(S.cat === ''){
      var hN = 0, cN = 0;
      groups.forEach(function(g){ if(g.key === 'h') hN = g.items.length; else if(g.key === 'c') cN = g.items.length; });
      where.textContent = '· 찬송가 '+hN.toLocaleString('ko-KR')+'곡 · CCM '+cN.toLocaleString('ko-KR')+'곡';
    } else if(S.cat === 'h'){
      where.textContent = '· '+groups.length+'개 번호대';
    } else {
      where.textContent = '· '+groups.length+'개 초성';
    }
  }
  var sqT;
  $('#sgQ').oninput = function(){ S.q = this.value; $('#sgQX').hidden = !this.value; clearTimeout(sqT); sqT = setTimeout(function(){ S.shown=30; renderSongs(); }, 120); };
  $('#sgQX').onclick = function(){ $('#sgQ').value=''; S.q=''; this.hidden=true; S.shown=30; renderSongs(); };
  $('#sgKey').onchange = function(){ songClearSearch(); S.key = this.value; S.open=''; S.shown=30; S.autoOpen = true; renderSongs(); };
  $('#sgSort').onchange = function(){ S.sort = this.value; S.shown=30; renderSongs(); };
  $('#sgMore').onclick = function(){ S.shown += 30; renderSongs(); };

  // ── 악보 뷰어 ──
  var V = { idx:-1, detail:null, key:'', cache:{} };
  function openSong(idx){
    V.idx = idx; V.detail = null; V.key = '';
    $('#viewer').hidden = false;
    navPush('viewer');
    $('#vwTitle').textContent = S.all[idx].n;
    $('#vwSub').textContent = '불러오는 중…';
    $('#vwKeys').innerHTML = '';
    $('#vwBody').innerHTML = '<div class="ld">악보를 불러오는 중…</div>';
    call('songDetail', [idx]).then(function(d){
      V.detail = d;
      var keys = d.sc.map(function(x){ return x[0]; });
      V.key = keys[0] || '';
      var meta = [];
      if(d.h) meta.push('찬송가 '+d.h);
      if(d.p) meta.push(d.p);
      if(d.t && d.t.length) meta.push(d.t.join('·'));
      if(d.hc) meta.push(d.hc + (d.hs? ' · '+d.hs : ''));
      $('#vwSub').textContent = meta.join(' · ') || '찬양';
      renderKeys(); renderScore();
    }).catch(function(e){
      if(isAuthErr(e)){ showAuthExpired($('#vwBody'), function(){ openSong(idx); }, e.code === 'ACCOUNT' ? e.message : ''); return; }
      $('#vwBody').innerHTML = '<div class="ld">'+esc(e.message)+'</div>';
    });
  }
  function renderKeys(){
    if(!V.detail) return;
    $('#vwKeys').innerHTML = V.detail.sc.map(function(x){
      return '<button class="'+(x[0]===V.key?'on':'')+'" data-k="'+esc(x[0])+'">'+esc(x[0]||'원본')+'</button>';
    }).join('') || '<span style="font-size:12px;color:var(--ink3)">키 정보 없음</span>';
    $$('#vwKeys button').forEach(function(b){
      b.onclick = function(){ V.key = b.dataset.k; renderKeys(); renderScore(); };
    });
  }
  function renderScore(){
    var row = (V.detail.sc || []).filter(function(x){ return x[0]===V.key; })[0];
    if(!row){ $('#vwBody').innerHTML = '<div class="ld">악보가 없습니다.</div>'; return; }
    var ids = row[1];
    $('#vwBody').innerHTML = ids.map(function(id,i){
      var c = V.cache[id];
      if(c) return '<img src="'+c+'" alt="악보">';
      return '<img data-id="'+esc(id)+'" data-i="'+i+'" alt="악보" style="min-height:220px;background:var(--card2)">';
    }).join('');
    $$('#vwBody img[data-id]').forEach(function(img){
      var id = img.dataset.id;
      if(V.cache[id]){ img.src = V.cache[id]; return; }
      call('score', [id]).then(function(r){
        V.cache[id] = r.url; img.src = r.url;
      }).catch(function(e){
        if(isAuthErr(e)){ showAuthExpired($('#vwBody'), renderScore, e.code === 'ACCOUNT' ? e.message : ''); return; }
        img.alt = '악보를 불러오지 못했습니다';
        img.style.minHeight = '0'; img.style.padding = '30px'; img.style.fontSize='13px';
      });
    });
  }
  $('#vwClose').onclick = function(){ navClose('viewer'); };
  $('#vwPrev').onclick = function(){ if(V.idx>0) openSong(V.idx-1); };
  $('#vwNext').onclick = function(){ if(V.idx < S.all.length-1) openSong(V.idx+1); };

  // ══════════ AI ══════════
  var A = { busy:false, kind:'', passage:'', last:'', timer:null, t0:0 };
  var RECENT = LS.get('recent', []);
  function renderQuick(){
    var items = RECENT.length ? RECENT.slice(0,6) : ['마가복음 2:1-12','로마서 5:1-11','요한복음 3:16','시편 23:1-6'];
    $('#aiQuick').innerHTML = items.map(function(p){ return '<button data-p="'+esc(p)+'">'+esc(p)+'</button>'; }).join('');
    $$('#aiQuick button').forEach(function(b){ b.onclick = function(){ $('#aiPassage').value = b.dataset.p; LS.set('passage', b.dataset.p); }; });
  }
  renderQuick();
  $('#aiPassage').value = LS.get('passage','마가복음 2:1-12');
  $('#aiPassage').onchange = function(){ LS.set('passage', this.value); };

  function rememberPassage(p){
    RECENT = [p].concat(RECENT.filter(function(x){ return x!==p; })).slice(0,8);
    LS.set('recent', RECENT); renderQuick();
  }
  function setBusy(on, stage){
    A.busy = on;
    $('#aiStatus').hidden = !on;
    $('#aiErr').hidden = true;
    if(on){
      $('#aiStage').textContent = stage || '주석을 찾는 중';
      A.t0 = Date.now();
      clearInterval(A.timer);
      A.timer = setInterval(function(){
        var s = Math.round((Date.now()-A.t0)/1000);
        $('#aiElapsed').textContent = s + '초';
        if(s>4 && s<12) $('#aiStage').textContent = '주석 쪽을 고르는 중';
        else if(s>=12 && s<40) $('#aiStage').textContent = 'AI가 쓰는 중 — 30초 안팎 걸립니다';
        else if(s>=40) $('#aiStage').textContent = 'AI가 쓰는 중 — 조금 더 걸립니다';
        else $('#aiElapsed').textContent = s + '초';
      }, 500);
      $$('#aiRoutines button').forEach(function(b){ b.classList.toggle('on', b.dataset.kind===A.kind); });
      $('#aiEmpty').hidden = true;
    } else {
      clearInterval(A.timer);
      $$('#aiRoutines button').forEach(function(b){ b.classList.remove('on'); });
    }
  }
  function showErr(msg){ $('#aiErr').hidden=false; $('#aiErr').textContent = msg; }

  // ── 마크다운 렌더 ──
  function mdToHtml(src){
    var lines = String(src||'').replace(/\r/g,'').split('\n');
    var html = '', listStack = [], i = 0, para = [];
    function closeLists(to){ while(listStack.length>to){ html += '</'+listStack.pop()+'>'; } }
    function flushPara(){ if(para.length){ html += '<p>'+inline(para.join(' '))+'</p>'; para=[]; } }
    function inline(t){
      t = esc(t);
      t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
      t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      t = t.replace(/\[([^\[\]]{2,60}?)\s+p\.(\d+(?:-\d+)?)\]/g, '<span class="cite">[$1 p.$2]</span>');
      t = t.replace(/\[p\.(\d+)\]/g, '<span class="cite">[p.$1]</span>');
      return wrapOrig(t);
    }
    while(i < lines.length){
      var ln = lines[i];
      if(/^\s*$/.test(ln)){ flushPara(); closeLists(0); i++; continue; }
      var m;
      if((m = ln.match(/^(#{1,4})\s+(.*)$/))){
        flushPara(); closeLists(0);
        var lv = Math.min(4, m[1].length);
        html += '<h'+lv+'>'+inline(m[2])+'</h'+lv+'>'; i++; continue;
      }
      if(/^\s*([-*_])\1{2,}\s*$/.test(ln)){ flushPara(); closeLists(0); html += '<hr>'; i++; continue; }
      if(/^\s*>/.test(ln)){
        flushPara(); closeLists(0);
        var q = [];
        while(i<lines.length && /^\s*>/.test(lines[i])){ q.push(lines[i].replace(/^\s*>\s?/,'')); i++; }
        html += '<blockquote>'+inline(q.join(' '))+'</blockquote>'; continue;
      }
      if(/^\s*\|.*\|\s*$/.test(ln) && i+1<lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i+1])){
        flushPara(); closeLists(0);
        var head = ln.trim().replace(/^\||\|$/g,'').split('|').map(function(x){ return x.trim(); });
        i += 2;
        var rows = [];
        while(i<lines.length && /^\s*\|.*\|\s*$/.test(lines[i])){
          rows.push(lines[i].trim().replace(/^\||\|$/g,'').split('|').map(function(x){ return x.trim(); })); i++;
        }
        html += '<table><thead><tr>'+head.map(function(h){ return '<th>'+inline(h)+'</th>'; }).join('')+'</tr></thead><tbody>'+
          rows.map(function(r){ return '<tr>'+r.map(function(c){ return '<td>'+inline(c)+'</td>'; }).join('')+'</tr>'; }).join('')+'</tbody></table>';
        continue;
      }
      if((m = ln.match(/^(\s*)([-*•]|\d+[.)])\s+(.*)$/))){
        flushPara();
        var indent = Math.floor(m[1].replace(/\t/g,'  ').length/2);
        var type = /\d/.test(m[2]) ? 'ol' : 'ul';
        if(listStack.length > indent+1) closeLists(indent+1);
        if(listStack.length === indent+1 && listStack[listStack.length-1] !== type) closeLists(indent);
        if(listStack.length <= indent){ listStack.push(type); html += '<'+type+'>'; }
        html += '<li>'+inline(m[3])+'</li>'; i++; continue;
      }
      para.push(ln.trim()); i++;
    }
    flushPara(); closeLists(0);
    return html;
  }

  function renderResult(r, kind, passage){
    A.last = r.answer || '';
    var meta = [];
    if(r.model) meta.push(r.model.replace('gemini-',''));
    if(r.ms) meta.push((r.ms/1000).toFixed(1)+'초');
    if(r.usage && r.usage.promptTokenCount) meta.push('입력 '+r.usage.promptTokenCount.toLocaleString()+'토큰');
    if(r.usage && r.usage.candidatesTokenCount) meta.push('출력 '+r.usage.candidatesTokenCount.toLocaleString()+'토큰');
    if(r.parsed) meta.push(r.parsed.book+' '+r.parsed.ch+':'+r.parsed.v1+(r.parsed.v2&&r.parsed.v2!==r.parsed.v1?'-'+r.parsed.v2:''));
    meta.push(esc(kind));
    $('#aiMeta').innerHTML = meta.map(function(x){ return '<span>'+x+'</span>'; }).join('');
    $('#aiSrcs').innerHTML = (r.sources||[]).map(function(s){
      var ps = s.pages && s.pages.length ? ' p.'+s.pages[0]+(s.pages.length>1?'–'+s.pages[s.pages.length-1]:'') : '';
      return '<span class="src">'+esc(s.t)+ps+'</span>';
    }).join('');
    $('#aiMd').innerHTML = mdToHtml(r.answer || '(빈 응답)');
    $('#aiOut').hidden = false;
    $('#aiEmpty').hidden = true;
  }

  function runRoutine(kind, passage){
    if(A.busy) { toast('지금 만들고 있습니다'); return; }
    if(!passage){ toast('본문을 적어 주세요'); $('#aiPassage').focus(); return; }
    LS.set('passage', passage);
    A.kind = kind;
    A.passage = passage;
    rememberPassage(passage);
    setBusy(true, '주석을 찾는 중');
    $('#aiOut').hidden = true;
    call('aiRun', [kind, passage]).then(function(r){
      setBusy(false);
      renderResult(r, A.kind, passage);
    }).catch(function(e){
      setBusy(false);
      if(e && e.code === 'NOKEY'){ showErr('제미나이 키가 없습니다. 오른쪽 위 ⚙ 설정에서 넣어 주세요.'); openSettings(); $('#aiEmpty').hidden = false; return; }
      if(isAuthErr(e)){
        $('#aiErr').hidden = false;
        showAuthExpired($('#aiErr'), function(){ runRoutine(kind, passage); }, e.code === 'ACCOUNT' ? e.message : '');
        $('#aiEmpty').hidden = false; return;
      }
      showErr('만들지 못했습니다 — ' + (e && e.message ? e.message : e));
      $('#aiEmpty').hidden = false;
    });
  }
  $$('#aiRoutines button').forEach(function(b){
    b.onclick = function(){ runRoutine(b.dataset.kind, $('#aiPassage').value.trim()); };
  });
  $('#aiAgain').onclick = function(){
    if(!A.kind) return;
    var el = $$('#aiRoutines button').filter(function(b){ return b.dataset.kind===A.kind; })[0];
    if(el) el.click();
  };
  $('#aiCopy').onclick = function(){
    var t = A.last || '';
    if(!t) return;
    var done = function(){ toast('복사했습니다'); };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(t).then(done).catch(function(){ fallbackCopy(t); });
    } else fallbackCopy(t);
    function fallbackCopy(txt){
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.position='fixed'; ta.style.left='-9999px';
      document.body.appendChild(ta); ta.select();
      try{ document.execCommand('copy'); done(); }catch(e){ toast('복사가 막혔습니다'); }
      document.body.removeChild(ta);
    }
  };
  $('#aiAsk').onclick = function(){
    if(A.busy){ toast('지금 만들고 있습니다'); return; }
    var q = $('#aiQ').value.trim();
    if(!q){ toast('질문을 적어 주세요'); $('#aiQ').focus(); return; }
    if(!A.last){ toast('먼저 루틴을 실행해 주세요'); return; }
    setBusy(true, '이어서 쓰는 중');
    call('aiFollow', [A.passage, q, A.last]).then(function(r){
      setBusy(false);
      var merged = { answer: A.last + '\n\n---\n\n### 이어서 — ' + q + '\n\n' + r.answer,
                     model:r.model, ms:r.ms, usage:r.usage, sources:r.sources, parsed:null };
      renderResult(merged, A.kind + ' · 이어서', A.passage);
      $('#aiQ').value = '';
    }).catch(function(e){
      setBusy(false);
      if(e && e.code === 'NOKEY'){ openSettings(); return; }
      if(isAuthErr(e)){
        $('#aiErr').hidden = false;
        showAuthExpired($('#aiErr'), function(){ $('#aiAsk').click(); }, e.code === 'ACCOUNT' ? e.message : '');
        return;
      }
      showErr('이어서 쓰지 못했습니다 — ' + (e && e.message ? e.message : e));
    });
  };

  // ══════════ 설정 ══════════
  function openSettings(){
    $('#setBack').hidden = false;
    var who = $('#who');
    if(who) who.textContent = SEOJAE.Auth.email() || '—';
    $('#keyInput').value = '';
    $('#keyState').textContent = SEOJAE.AI.hasLocalKey() ? '이 기기에 키가 저장돼 있습니다.' : '';
    $('#speedSel').value = LS.get('speed', 'std');
    $('#appVer').textContent = '교회 사역 서재 · GitHub Pages 판 · ' + (window.__APP_BUILD || '');
  }
  function closeSettings(){ $('#setBack').hidden = true; }
  $('#setBtn').onclick = function(){ if($('#setBack').hidden) openSettings(); else closeSettings(); };
  $('#setClose').onclick = closeSettings;
  $('#setBack').onclick = function(e){ if(e && e.target === this) closeSettings(); };
  $('#signOut').onclick = function(){ closeSettings(); SEOJAE.Auth.signOut(); };
  $('#keySave').onclick = function(){
    var k = $('#keyInput').value.trim();
    if(!k){ $('#keyState').textContent = '키를 적어 주세요.'; return; }
    SEOJAE.AI.setLocalKey(k);
    $('#keyInput').value = '';
    $('#keyState').textContent = '이 기기에 저장했습니다. 이제 AI가 작동합니다.';
    toast('제미나이 키를 저장했습니다');
  };
  $('#speedSel').onchange = function(){ LS.set('speed', this.value); toast(this.value==='fast'?'빠른 방식으로 둡니다':'표준 방식으로 둡니다'); };
  $('#swUpdate').onclick = function(){
    if(!('serviceWorker' in navigator)){ toast('이 브라우저는 지원하지 않습니다'); return; }
    navigator.serviceWorker.getRegistration().then(function(r){
      if(r){ r.update(); toast('새 판을 확인했습니다'); } else toast('등록된 앱이 없습니다');
    });
  };

  // AI 진행 표시를 상태줄에 연결
  SEOJAE.AI.progress = function(msg){
    var el = $('#aiStage');
    if(el) el.textContent = msg;
  };

  // ══════════ 시작 ══════════
  window.__seojae = { md: mdToHtml, open: openBook, songs: loadSongs, song: openSong, tab: showTab,
                      toc: openToc, tocClose: closeToc, tocJump: tocJump, goto: gotoIdx,
                      navPush: navPush, navClose: navClose, navHas: function(l){ return NAV.stack.indexOf(l) >= 0; },
                      find: function(){ $('#rdFindBtn').onclick(); },
                      source: openSource, srcStep: srcStep, srcZoom: srcCycleZoom, srcClose: hideSrcModal,
                      srcState: function(){ return { open: !$('#srcModal').hidden, page: SRC.page, numPages: SRC.numPages,
                        zoom: SRC.zoom, hasDoc: !!SRC.doc, pdfId: SRC.pdfId, size: SRC.size,
                        msg: $('#srcMsg') ? ($('#srcMsg').hidden ? '' : $('#srcMsg').textContent.slice(0,120)) : '' }; },
                      nav: function(){ return { mode: NAV.mode, stack: NAV.stack.slice() }; },
                      state: function(){ return { books: B.all.length, songs: S.all.length, ready: B.ready }; },
                      libState: function(){ return { cat: B.cat, series: B.series, open: B.open, q: B.q, shown: B.shown, sort: B.sort,
                        cats: LIBCATS.map(function(c){ var C = B.cats[c.k] || {}; return { key: c.k, name: c.n, count: C.count || 0,
                          series: (C.series || []).map(function(s){ return { name: s.name, count: s.books.length, first: s.books.slice(0,3).map(function(b){ return cleanTitle(b.t); }) }; }) }; }) }; },
                      songState: function(){ return { cat: S.cat, key: S.key, open: S.open, q: S.q, shown: S.shown, sort: S.sort, loaded: S.loaded }; } };
  $('#libSort').value = B.sort;

  // 폰·브라우저 뒤로가기 연결
  try { window.addEventListener('popstate', navPop); } catch(e){}
  try { window.addEventListener('hashchange', function(){ if(NAV.mode === 'hash') navPop(null); }); } catch(e){}

  function startApp(){
  $('#hdSub').textContent = '불러오는 중…';
  call('boot').then(function(r){
    B.all = r.books.map(function(a){
      var b = { i:a[0], t:a[1], p:a[2], n:a[3], f:a[4], g:a[5] };
      var m = libBookMatch(b.t);
      b._bk = m ? m.bk : 999; b._vol = m ? libVolOf(b.t, m) : 0;
      return b;
    });
    libInitCat(); buildLibIndex(); B.ready = true;
    $('#hdSub').textContent = r.count.toLocaleString()+'권 · '+r.pages.toLocaleString()+'쪽 · 찬양 1,753곡';
    $('#libSort').value = B.sort;
    renderLibChips(); renderLibSelect(); renderLib();
  }).catch(function(e){
    if(isAuthErr(e)){
      $('#hdSub').textContent = '로그인 만료';
      $('#libSeriesList').hidden = true; $('#libGrid').hidden = false; $('#libMoreWrap').hidden = true;
      showAuthExpired($('#libGrid'), startApp, e.code === 'ACCOUNT' ? e.message : '');
      return;
    }
    $('#libSeriesList').hidden = true; $('#libGrid').hidden = false;
    $('#libGrid').innerHTML = '<div class="empty" style="grid-column:1/-1">목록을 불러오지 못했습니다.<br>'+esc(e && e.message ? e.message : e)+'<br>잠시 뒤 새로고침해 주세요.</div>';
    $('#hdSub').textContent = '연결 오류';
  });
  }

  // 조용히 멈추는 일이 없도록 오류를 화면에 남긴다
  window.addEventListener('unhandledrejection', function(e){
    var m = (e && e.reason && (e.reason.message || e.reason)) || '알 수 없는 오류';
    if(!$('#pane-ai').hidden) showErr('오류 — ' + m);
  });
  window.addEventListener('error', function(e){
    if(e && e.message) console.warn(e.message);
  });

  window.__APP_BUILD = '2026-12-19.6';

  // 설치된 PWA를 열자마자 백그라운드에서 새 판을 확인해 자동 갱신한다 (v12)
  (function checkForAppUpdate(){
    try {
      if(!navigator.serviceWorker || !navigator.serviceWorker.getRegistration) return;
      var upd = function(){
        navigator.serviceWorker.getRegistration().then(function(r){ if(r && r.update) r.update(); }).catch(function(){});
      };
      upd();
      document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') upd(); });
    } catch(e){}
  })();

  SEOJAE.Auth.init(startApp);
})();

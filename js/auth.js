/* 금천 사역서재 — 구글 로그인 (Google Identity Services, 토큰 방식)
 * 서버가 없다. 로그인한 계정의 드라이브 자료를 브라우저에서 직접 읽는다.
 * 토큰은 이 기기에만(1시간) 저장되고, 코드·저장소에는 아무 비밀도 없다.
 */
(function () {
  'use strict';
  var S = (window.SEOJAE = window.SEOJAE || {});
  var CONF = window.SEOJAE_CONF;
  var LS_KEY = 'seojae.tok';
  var LS_EMAIL = 'seojae.email';

  var tokenClient = null;
  var gisLoading = null;
  var state = { at: '', exp: 0, email: LSget('seojae.email') || '' };
  var readyCb = null;
  var signingIn = false;

  function LSget(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function LSset(k, v) { try { v == null ? localStorage.setItem(k, '') : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function loadGis() {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) return Promise.resolve();
    if (gisLoading) return gisLoading;
    gisLoading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true; s.defer = true;
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error('구글 로그인 모듈을 불러오지 못했습니다')); };
      document.head.appendChild(s);
    });
    return gisLoading;
  }

  function ui(sel) { return document.querySelector(sel); }

  function showGate(msg) {
    var g = ui('#gate');
    if (!g) return;
    g.hidden = false;
    var e = ui('#gateMsg');
    if (e && msg) e.textContent = msg;
  }
  function hideGate() { var g = ui('#gate'); if (g) g.hidden = true; }

  function saveToken(tok, email) {
    state.at = tok.access_token || '';
    state.exp = Date.now() + ((tok.expires_in ? tok.expires_in : 3600) - 90) * 1000;
    if (email) { state.email = email; LSset(LS_EMAIL, email); }
    LSset(LS_KEY, { at: state.at, exp: state.exp, email: state.email });
  }

  function restore() {
    var t = LSget(LS_KEY);
    if (t && t.at && t.exp && t.exp > Date.now() + 30000) {
      state.at = t.at; state.exp = t.exp; if (t.email) state.email = t.email;
      return true;
    }
    return false;
  }

  // 계정을 확인하지 못했을 때는 막지 않는다(자료 접근은 드라이브 권한이 결정한다)
  function allowed(email) {
    if (!email) return true;
    var list = (CONF.ALLOWED_EMAILS || []).map(function (x) { return String(x).toLowerCase(); });
    return !list.length || list.indexOf(String(email).toLowerCase()) >= 0;
  }

  // 로그인한 계정 확인 — 드라이브 about API(같은 드라이브 스코프)로 이메일을 읽는다
  function fetchEmail(at) {
    return fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: 'Bearer ' + at }
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      return (j && j.user && j.user.emailAddress) || '';
    }).catch(function () { return ''; });
  }

  function ensureClient() {
    return loadGis().then(function () {
      if (tokenClient) return;
      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: CONF.CLIENT_ID,
        scope: CONF.SCOPES,
        callback: function () {},
        error_callback: function (err) { if (state._rej) state._rej(err || { type: 'popup_failed_to_open' }); }
      });
    });
  }

  function request(prompt) {
    return ensureClient().then(function () {
      return new Promise(function (res, rej) {
        tokenClient.callback = function (tok) {
          if (!tok || tok.error) { rej(new Error(tok && tok.error ? tok.error : '로그인이 취소되었습니다')); return; }
          res(tok);
        };
        state._rej = rej;
        try {
          tokenClient.requestAccessToken(prompt ? { prompt: prompt } : {});
        } catch (e) {
          rej(e);
        }
      });
    });
  }

  function signIn(prompt) {
    if (signingIn) return Promise.resolve(false);
    signingIn = true;
    var btn = ui('#gateBtn');
    if (btn) { btn.disabled = true; btn.textContent = '구글 계정 확인 중…'; }
    return request(prompt === undefined ? '' : prompt).then(function (tok) {
      return fetchEmail(tok.access_token).then(function (email) {
        if (!allowed(email)) {
          var msg = '이 계정(' + (email || '알 수 없음') + ')에는 서재가 열리지 않습니다.\n동주 님 계정으로 다시 시도해 주세요.';
          showGate(msg);
          try { window.google.accounts.oauth2.revoke(tok.access_token, function () {}); } catch (e) {}
          throw new Error(msg);
        }
        saveToken(tok, email);
        hideGate();
        var who = ui('#who');
        if (who) who.textContent = email;
        signingIn = false;
        if (btn) { btn.disabled = false; btn.textContent = '구글 계정으로 열기'; }
        if (readyCb) { var cb = readyCb; readyCb = null; cb(); }
        return true;
      });
    }).catch(function (err) {
      signingIn = false;
      if (btn) { btn.disabled = false; btn.textContent = '구글 계정으로 열기'; }
      var m = (err && err.message) || '로그인하지 못했습니다';
      if (/popup/i.test(m)) m = '로그인 창이 막혔습니다. 다시 눌러 주세요.';
      if (ui('#gate').hidden) return false;
      var e2 = ui('#gateMsg');
      if (e2) e2.textContent = m;
      return false;
    });
  }

  var Auth = {
    /** 앱 시작: 저장된 토큰이 살아 있으면 바로 cb, 아니면 로그인 화면을 띄운다 */
    init: function (cb) {
      readyCb = cb;
      var who = ui('#who');
      if (restore()) {
        if (who) who.textContent = state.email;
        hideGate();
        readyCb = null;
        cb();
        // 곧 만료되면 조용히 새 토큰을 받아 둔다
        if (state.exp - Date.now() < 6 * 60 * 1000) Auth.refresh().catch(function () {});
        return;
      }
      var g = ui('#gate');
      if (g) g.hidden = false;
      var b = ui('#gateBtn');
      if (b) { b.disabled = false; b.textContent = '구글 계정으로 열기'; }
    },

    /** 요청에 쓸 토큰. 없으면 로그인 화면을 띄우고 AUTH 오류를 던진다 */
    token: function () {
      if (state.at && state.exp > Date.now()) return state.at;
      showGate('로그인이 만료되었습니다. 다시 열어 주세요.');
      var e = { code: 'AUTH', message: '로그인이 필요합니다' };
      throw e;
    },

    /** 조용히 새 토큰 받기(사용자 손 안 대고) */
    refresh: function () {
      return request('').then(function (tok) {
        return fetchEmail(tok.access_token).then(function (email) {
          saveToken(tok, email || state.email);
          return state.at;
        });
      });
    },

    signIn: signIn,

    signOut: function () {
      var at = state.at;
      state.at = ''; state.exp = 0;
      LSset(LS_KEY, null);
      try { if (at && window.google) window.google.accounts.oauth2.revoke(at, function () {}); } catch (e) {}
      var g = ui('#gate');
      if (g) g.hidden = false;
      var e = ui('#gateMsg');
      if (e) e.textContent = '구글 계정으로 열면 서재가 열립니다.';
    },

    email: function () { return state.email; }
  };

  S.Auth = Auth;

  document.addEventListener('DOMContentLoaded', function () {
    var b = document.querySelector('#gateBtn');
    if (b) b.addEventListener('click', function () { signIn(''); });
    var out = document.querySelector('#signOut');
    if (out) out.addEventListener('click', function () { Auth.signOut(); });
  });
})();

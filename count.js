/* 脳汁ゲー案内所 — プレイ数カウンター
 *
 * ページ表示時に1回「view-<slug>」、最初のユーザー操作（pointerdown / keydown /
 * touchstart のいずれか）で1回だけ「play-<slug>」を数える。
 * 同じブラウザセッションでは各キー1回だけ。sessionStorage が使えない環境では送らない。
 * 送るのはスラッグのみ（個人情報・リファラ・UAなし）。失敗しても何も起きず、
 * ゲームの動作・表示には一切影響しない。
 */
(function () {
  'use strict';

  var ENDPOINT = 'https://abacus.jasoncameron.dev/hit/noujiru-game/';
  var PREFIX = 'noujiru-nc-';

  function currentSlug() {
    var path = location.pathname.replace(/\/+$/, '');
    var parts = path.split('/');
    var last = parts.pop() || '';
    if (last.indexOf('.') !== -1) last = parts.pop() || '';
    if (!last || last === 'limit-break-999') return 'limit-break';
    return last.toLowerCase().replace(/[^a-z0-9_.-]+/g, '');
  }

  var slug = currentSlug();
  if (!slug) return;

  var store;
  try {
    store = window.sessionStorage;
    var probe = PREFIX + 'probe';
    store.setItem(probe, '1');
    store.removeItem(probe);
  } catch (e) {
    return; // セッション保存が使えない環境ではカウントしない
  }

  function firstInSession(name) {
    var k = PREFIX + name + '-' + slug;
    try {
      if (store.getItem(k)) return false;
      store.setItem(k, '1');
      return true;
    } catch (e) {
      return false;
    }
  }

  function send(name) {
    if (!firstInSession(name)) return;
    if (typeof window.fetch !== 'function') return;
    try {
      var req = window.fetch(ENDPOINT + encodeURIComponent(name + '-' + slug), {
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        keepalive: true
      });
      if (req && typeof req.then === 'function') {
        req.then(function () {}, function () {});
      }
    } catch (e) {
      /* 広告ブロッカー等で失敗しても無視 */
    }
  }

  send('view');

  var fired = false;
  function onFirstPlay() {
    if (fired) return;
    fired = true;
    window.removeEventListener('pointerdown', onFirstPlay, true);
    window.removeEventListener('keydown', onFirstPlay, true);
    window.removeEventListener('touchstart', onFirstPlay, true);
    send('play');
  }

  try {
    window.addEventListener('pointerdown', onFirstPlay, true);
    window.addEventListener('keydown', onFirstPlay, true);
    window.addEventListener('touchstart', onFirstPlay, { capture: true, passive: true });
  } catch (e) {
    /* 古い環境では操作カウントをあきらめる */
  }
})();

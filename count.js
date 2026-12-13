/* 脳汁ゲー案内所 — プレイ数カウンター
 *
 * ページ表示時に1回「view-<slug>」、最初のユーザー操作（pointerdown / keydown /
 * touchstart のいずれか）で1回だけ「play-<slug>」を数える。
 * 結果画面に到達したら「res-<slug>」、共有ボタンが押されたら「share-<slug>」。
 * URLに ?p=<post_id> が付いていれば、その流入元も「view-<slug>-p<post_id>」で数える
 * （どのX投稿から何人遊ばれたかが分かる）。
 *
 * 同じブラウザセッションでは各キー1回だけ。sessionStorage が使えない環境では送らない。
 * 送るのはスラッグ・結果種別・投稿タグのみ（個人情報・リファラ・UAなし）。
 * 失敗しても何も起きず、ゲームの動作・表示には一切影響しない。
 *
 * ゲーム側からは window.NC.res() / NC.share() を呼ぶ。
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

  function postId() {
    var p = '';
    try {
      p = (new URLSearchParams(location.search)).get('p') || '';
    } catch (e) {
      var m = /[?&]p=([^&#]*)/.exec(location.search || '');
      p = m ? m[1] : '';
    }
    /* キーは英数とハイフンだけ（abacusの制約）。投稿IDの想定は数字や短い英数。 */
    p = String(p).toLowerCase().replace(/[^a-z0-9]+/g, '');
    return p.slice(0, 16);
  }

  var slug = currentSlug();
  if (!slug) return;

  var src = postId();

  var store;
  try {
    store = window.sessionStorage;
    var probe = PREFIX + 'probe';
    store.setItem(probe, '1');
    store.removeItem(probe);
  } catch (e) {
    return; // セッション保存が使えない環境ではカウントしない
  }

  function firstInSession(key) {
    var k = PREFIX + key;
    try {
      if (store.getItem(k)) return false;
      store.setItem(k, '1');
      return true;
    } catch (e) {
      return false;
    }
  }

  /* key は完成形（<種別>-<slug>[-p<post_id>]）で渡す */
  function ping(key) {
    if (!firstInSession(key)) return;
    if (typeof window.fetch !== 'function') return;
    try {
      var req = window.fetch(ENDPOINT + encodeURIComponent(key), {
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

  /* 既存の view / play はそのまま（ダッシュボード継続用）
   * キー: view-<slug> / play-<slug> / res-<slug> / share-<slug>
   *       view-<slug>-p<post_id>（流入元。合算時は view-<slug> 側だけを見る） */
  function send(name) {
    ping(name + '-' + slug);
    if (src) ping(name + '-' + slug + '-p' + src);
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

  window.NC = {
    slug: slug,
    src: src,
    res: function () { send('res'); },
    share: function () { send('share'); },
    view: function () { send('view'); },
    play: function () { send('play'); }
  };
})();

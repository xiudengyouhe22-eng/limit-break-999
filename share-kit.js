/* 脳汁ゲー案内所 — リザルト共有キット (share-kit.js)
 *
 * 全13本で「結果文」と「リザルト画像」の形をそろえるための共通モジュール。
 *
 *   1) 結果文テンプレ（Xで伸びている型に合わせる）
 *        ゲーム名で「称号」になった。総合◯◯・母数人中◯位【ティア】 一言
 *        サブ情報（1〜2行）
 *        #ゲーム固有タグ #脳汁ゲー案内所
 *        URL
 *        （ここに本人が一言足せる余白）
 *
 *   2) 1080×1350 のリザルト画像（下端にゲーム名・URL・タグを焼き込む）
 *      canvas を持っているゲームは canvas を渡せば、その画像をそのまま使う。
 *
 *   3) 画像つき共有：navigator.share({files}) → 非対応なら
 *      「画像を保存 → Xの投稿画面」にフォールバック。
 *
 * 使い方:
 *   <script src="../share-kit.js" defer></script>
 *   var url = ShareKit.gameUrl("https://xiudengyouhe22-eng.github.io/limit-break-999/5-shachiku-gacha/");
 *   var txt = ShareKit.text({ game:"令和の社畜ガチャ", title:"社畜の上位種",
 *                            big:"約12万分の1", bigLabel:"総合", tier:"S",
 *                            rank:"同世代100万人中 8,210位", comment:"残業 月100時間",
 *                            subs:["生涯年収 1億2,400万円"], tag:"社畜ガチャ", url:url });
 *   ShareKit.mount({ target:"#shareKit", text:txt, url:url, file:"shachiku",
 *                    card:function(){ return ShareKit.card({...}); } });
 *
 * 共有押下は count.js の share-<slug> に、画像保存は数えない（押下＝拡散の意思だけ）。
 */
window.ShareKit = (function () {
  'use strict';

  var COMMON_TAG = '脳汁ゲー案内所';
  var FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
  var MONO = '"SF Mono",Menlo,Consolas,"Noto Sans Mono CJK JP",monospace';

  /* ---------------- url ---------------- */
  function gameUrl(fallback) {
    try {
      if (/^https?:/.test(location.protocol)) {
        return location.href.split('#')[0].split('?')[0];
      }
    } catch (e) {}
    return fallback || '';
  }

  function count(kind) {
    try {
      if (window.NC && typeof window.NC[kind] === 'function') window.NC[kind]();
    } catch (e) {}
  }

  /* ---------------- 結果文 ---------------- */
  /* o = {game, title, big, bigLabel, unit, rank, tier, comment, subs:[], tag, url, tail, quoteGame} */
  function text(o) {
    o = o || {};
    var gname = o.quoteGame ? '「' + (o.game || '') + '」' : (o.game || '');
    var head = gname + 'で「' + (o.title || '') + '」になった。';
    var bits = [];
    if (o.big) bits.push((o.bigLabel ? o.bigLabel + ' ' : '') + o.big + (o.unit || ''));
    if (o.rank) bits.push(o.rank);
    var line1 = head + (bits.length ? ' ' + bits.join('・') : '');
    if (o.tier) line1 += '【' + o.tier + '】';
    if (o.comment) line1 += ' ' + o.comment;

    var lines = [line1];
    (o.subs || []).forEach(function (s) { if (s) lines.push(s); });
    if (o.tail) lines.push(o.tail);

    var tags = [];
    if (o.tag) tags.push(o.tag.charAt(0) === '#' ? o.tag : '#' + o.tag);
    tags.push('#' + COMMON_TAG);
    lines.push(tags.join(' '));
    if (o.url) lines.push(o.url);
    /* 本人が一言足せる余白（実例はみんな一言足している） */
    return lines.join('\n') + '\n\n';
  }

  /* ---------------- 画像 ---------------- */
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function spaced(g, str, x, y, sp) {
    var total = 0, i;
    for (i = 0; i < str.length; i++) total += g.measureText(str[i]).width + sp;
    total -= sp;
    var cx = x - total / 2;
    var align = g.textAlign;
    g.textAlign = 'left';
    for (i = 0; i < str.length; i++) {
      g.fillText(str[i], cx, y);
      cx += g.measureText(str[i]).width + sp;
    }
    g.textAlign = align;
  }

  function wrap(g, str, maxW) {
    var out = [], line = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (ch === '\n') { out.push(line); line = ''; continue; }
      if (g.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; }
      else line += ch;
    }
    if (line) out.push(line);
    return out;
  }

  /* o = {game, kicker, title, tier, big, bigLabel, unit, rank, rows:[[k,v]], comment,
   *      tag, url, accent:[c1,c2], note}
   * 1080×1350 の canvas を返す。 */
  function card(o) {
    o = o || {};
    var W = 1080, H = 1350;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    var acc = o.accent || ['#8ef4ff', '#ff86dd'];

    /* 背景 */
    var bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#120a24'); bg.addColorStop(.5, '#0a0616'); bg.addColorStop(1, '#05030c');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    function radial(x, y, r, col) {
      var gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    radial(140, 90, 560, 'rgba(120,80,255,.34)');
    radial(980, 220, 520, 'rgba(255,80,190,.20)');
    radial(540, 1200, 640, 'rgba(0,200,255,.16)');

    g.strokeStyle = 'rgba(150,175,255,.06)'; g.lineWidth = 1;
    for (var gx = 0; gx <= W; gx += 54) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, H); g.stroke(); }
    for (var gy = 0; gy <= H; gy += 54) { g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke(); }

    var vg = g.createRadialGradient(W / 2, H * .45, 280, W / 2, H * .45, 900);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.75)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2;
    g.strokeRect(34, 34, W - 68, H - 68);
    var top = g.createLinearGradient(0, 0, W, 0);
    top.addColorStop(0, acc[0]); top.addColorStop(.5, '#b9a6ff'); top.addColorStop(1, acc[1]);
    g.fillStyle = top; g.fillRect(34, 34, W - 68, 6);

    g.textAlign = 'center'; g.textBaseline = 'alphabetic';

    /* ヘッダー：ゲーム名 */
    g.fillStyle = 'rgba(185,170,255,.85)'; g.font = '800 20px ' + FONT;
    spaced(g, (o.kicker || 'NOUJIRU ARCADE / RESULT').toUpperCase(), W / 2, 108, 5);
    var nmGrad = g.createLinearGradient(0, 132, 0, 190);
    nmGrad.addColorStop(0, '#ffffff'); nmGrad.addColorStop(1, acc[0]);
    g.fillStyle = nmGrad; g.font = '900 40px ' + FONT;
    var name = o.game || '';
    var nfs = 40;
    while (g.measureText(name).width > 900 && nfs > 22) { nfs -= 2; g.font = '900 ' + nfs + 'px ' + FONT; }
    g.fillText(name, W / 2, 184);

    /* --- 先に寸法を測って、余白が偏らないように配置する --- */
    var titleTxt = '「' + (o.title || '') + '」';
    var tfs = 64;
    g.font = '900 ' + tfs + 'px ' + FONT;
    while (g.measureText(titleTxt).width > 920 && tfs > 28) { tfs -= 2; g.font = '900 ' + tfs + 'px ' + FONT; }

    var bigTxt = o.big ? String(o.big) : '';
    var bfs = 0;
    if (bigTxt) {
      bfs = bigTxt.length >= 12 ? 78 : bigTxt.length >= 9 ? 96 : 128;
      g.font = '900 ' + bfs + 'px ' + MONO;
      while (g.measureText(bigTxt).width > 900 && bfs > 40) { bfs -= 4; g.font = '900 ' + bfs + 'px ' + MONO; }
    }

    var rows = o.rows || [];
    var rh = 58;
    var rfs = 0;
    if (o.rank) {
      rfs = 34;
      g.font = '900 ' + rfs + 'px ' + FONT;
      while (g.measureText(o.rank).width > 880 && rfs > 20) { rfs -= 2; g.font = '900 ' + rfs + 'px ' + FONT; }
    }

    g.font = '800 26px ' + FONT;
    var cl = o.comment ? wrap(g, o.comment, 880).slice(0, 2) : [];

    function contentH(rhh) {
      return (o.tier ? 82 : 0) + tfs + 34
        + (bigTxt ? (32 + bfs + 32) : 0)
        + (rfs ? (rfs + 26) : 0)
        + (rows.length ? (rows.length * rhh + 20 + 34) : 0)
        + (cl.length ? (cl.length * 34 + 18) : 0);
    }
    var top = 236, bottom = 1176;
    var ch = contentH(rh);
    var spare = bottom - top - ch;
    if (rows.length && spare > 130) {
      rh += Math.min(16, Math.floor((spare - 90) / rows.length));
      ch = contentH(rh);
      spare = bottom - top - ch;
    }
    var y = top + Math.max(0, Math.min(64, Math.floor(spare / 3)));

    /* ティア pill */
    if (o.tier) {
      g.font = '900 30px ' + FONT;
      var tw = g.measureText(o.tier).width + 64;
      g.fillStyle = 'rgba(255,214,102,.14)';
      roundRect(g, W / 2 - tw / 2, y, tw, 62, 31); g.fill();
      g.strokeStyle = 'rgba(255,214,102,.6)'; g.lineWidth = 2;
      roundRect(g, W / 2 - tw / 2, y, tw, 62, 31); g.stroke();
      g.fillStyle = '#ffe08a';
      g.fillText(o.tier, W / 2, y + 44);
      y += 82;
    }

    /* 称号 */
    g.font = '900 ' + tfs + 'px ' + FONT;
    var tGrad = g.createLinearGradient(0, y + 10, 0, y + tfs);
    tGrad.addColorStop(0, '#fff'); tGrad.addColorStop(1, '#ffd76a');
    g.fillStyle = tGrad;
    g.fillText(titleTxt, W / 2, y + tfs);
    y += tfs + 44;

    /* 大数字 */
    if (bigTxt) {
      if (o.bigLabel) {
        g.fillStyle = 'rgba(160,148,210,.9)'; g.font = '800 22px ' + FONT;
        spaced(g, o.bigLabel, W / 2, y + 22, 6);
        y += 32;
      }
      g.font = '900 ' + bfs + 'px ' + MONO;
      var bGrad = g.createLinearGradient(0, y, 0, y + bfs);
      bGrad.addColorStop(0, '#ffffff'); bGrad.addColorStop(1, acc[0]);
      g.fillStyle = bGrad;
      g.fillText(bigTxt, W / 2, y + bfs);
      var bw = g.measureText(bigTxt).width;
      if (o.unit) {
        g.font = '900 40px ' + FONT;
        g.fillStyle = 'rgba(255,255,255,.85)';
        g.fillText(o.unit, W / 2 + bw / 2 + g.measureText(o.unit).width / 2 + 12, y + bfs - 6);
      }
      y += bfs + 32;
    }

    /* 順位 */
    if (o.rank) {
      g.font = '900 ' + rfs + 'px ' + FONT;
      g.fillStyle = '#ffffff';
      g.fillText(o.rank, W / 2, y + rfs * .8);
      y += rfs + 26;
    }

    /* 行（表） */
    if (rows.length) {
      y += 6;
      var boxH = rows.length * rh + 20, bx = 96, bw2 = W - 192;
      g.fillStyle = 'rgba(255,255,255,.05)';
      roundRect(g, bx, y, bw2, boxH, 18); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1.5;
      roundRect(g, bx, y, bw2, boxH, 18); g.stroke();
      rows.forEach(function (r, i) {
        var ry = y + 10 + i * rh + Math.round(rh * 0.62);
        if (i) {
          g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
          g.beginPath(); g.moveTo(bx + 26, y + 10 + i * rh); g.lineTo(bx + bw2 - 26, y + 10 + i * rh); g.stroke();
        }
        g.textAlign = 'left';
        g.fillStyle = 'rgba(170,158,215,.95)'; g.font = '800 23px ' + FONT;
        g.fillText(String(r[0]), bx + 30, ry);
        g.textAlign = 'right';
        g.fillStyle = '#ffffff'; g.font = '900 25px ' + FONT;
        var vt = String(r[1]);
        while (g.measureText(vt).width > bw2 - 300 && vt.length > 4) {
          vt = vt.slice(0, -2) + '…';
        }
        g.fillText(vt, bx + bw2 - 30, ry);
        g.textAlign = 'center';
      });
      y += boxH + 34;
    }

    /* コメント */
    if (cl.length) {
      g.font = '800 26px ' + FONT;
      g.fillStyle = 'rgba(226,216,255,.9)';
      cl.forEach(function (ln, i) { g.fillText(ln, W / 2, y + 26 + i * 34); });
      y += cl.length * 34 + 18;
    }

    /* 下端：ゲーム名・URL・タグを焼く（スクショが一人歩きしても出典が残る） */
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(96, 1200); g.lineTo(W - 96, 1200); g.stroke();
    g.font = '900 24px ' + FONT; g.fillStyle = 'rgba(255,255,255,.9)';
    g.fillText(o.game || '', W / 2, 1238);
    g.font = '700 18px ' + MONO; g.fillStyle = 'rgba(160,180,220,.85)';
    var host = (o.url || '').replace(/^https?:\/\//, '');
    var hfs = 18;
    while (g.measureText(host).width > 900 && hfs > 10) { hfs -= 1; g.font = '700 ' + hfs + 'px ' + MONO; }
    g.fillText(host, W / 2, 1268);
    var tags = [];
    if (o.tag) tags.push(o.tag.charAt(0) === '#' ? o.tag : '#' + o.tag);
    tags.push('#' + COMMON_TAG);
    g.font = '800 18px ' + FONT; g.fillStyle = 'rgba(255,214,102,.8)';
    g.fillText(tags.join('  '), W / 2, 1296);
    if (o.note) {
      g.font = '700 13px ' + FONT; g.fillStyle = 'rgba(150,160,190,.75)';
      var nfs2 = 13;
      while (g.measureText(o.note).width > 940 && nfs2 > 9) { nfs2 -= 1; g.font = '700 ' + nfs2 + 'px ' + FONT; }
      g.fillText(o.note, W / 2, 1318);
    }
    return c;
  }

  /* ---------------- 保存・共有 ---------------- */
  function toBlob(cv, cb) {
    try {
      if (cv.toBlob) { cv.toBlob(function (b) { cb(b); }, 'image/png'); return; }
    } catch (e) {}
    try {
      var url = cv.toDataURL('image/png');
      var bin = atob(url.split(',')[1]);
      var arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      cb(new Blob([arr], { type: 'image/png' }));
    } catch (e) { cb(null); }
  }

  function download(blob, name) {
    try {
      var u = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = u; a.download = (name || 'result') + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      return true;
    } catch (e) { return false; }
  }

  function intent(textStr, url, hashtags) {
    var u = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(textStr);
    /* 結果文にURLが入っていれば &url は足さない（同じリンクが2つ並ぶのを防ぐ） */
    if (url && textStr.indexOf(url) === -1) u += '&url=' + encodeURIComponent(url);
    if (hashtags) u += '&hashtags=' + encodeURIComponent(hashtags);
    try { window.open(u, '_blank', 'noopener'); } catch (e) { location.href = u; }
  }

  /* o = {card: canvas | function -> canvas | null, text: string, url, file, hashtags} */
  function doSave(o) {
    var cv = null;
    try { cv = typeof o.card === 'function' ? o.card() : o.card; } catch (e) { cv = null; }
    if (!cv) return false;
    toBlob(cv, function (b) {
      if (!b) return;
      var ok = download(b, o.file);
      if (ok && o.onSave) o.onSave();
    });
    return true;
  }

  function doShare(o) {
    count('share');
    var textStr = typeof o.text === 'function' ? o.text() : o.text;
    var cv = null;
    try { cv = typeof o.card === 'function' ? o.card() : o.card; } catch (e) { cv = null; }
    if (cv && navigator.canShare && window.File) {
      toBlob(cv, function (b) {
        if (!b) { intent(textStr, o.url, o.hashtags); return; }
        var f;
        try { f = new File([b], (o.file || 'result') + '.png', { type: 'image/png' }); } catch (e) { intent(textStr, o.url, o.hashtags); return; }
        var ok = false;
        try { ok = navigator.canShare({ files: [f] }); } catch (e) { ok = false; }
        if (!ok) { intent(textStr, o.url, o.hashtags); return; }
        try {
          navigator.share({ files: [f], text: textStr }).catch(function () {
            /* 共有シートを閉じただけのこともあるので、二重に投稿画面は開かない */
          });
        } catch (e) { intent(textStr, o.url, o.hashtags); }
      });
      return;
    }
    intent(textStr, o.url, o.hashtags);
  }

  /* ---------------- ボタンを差し込む ---------------- */
  /* o = {target, text, url, file, card, hashtags, saveLabel, shareLabel, compact} */
  function mount(o) {
    var host = typeof o.target === 'string' ? document.querySelector(o.target) : o.target;
    if (!host) return null;
    var wrap = document.createElement('div');
    wrap.className = 'sharekit';
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;width:100%;margin-top:10px;';

    function mkBtn(label, cls) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = [
        'display:flex;align-items:center;justify-content:center;gap:8px',
        o.compact ? 'min-height:44px' : 'min-height:50px',
        'width:100%;border-radius:14px;font:900 ' + (o.compact ? 13 : 14) + 'px ' + FONT,
        'letter-spacing:.03em;cursor:pointer;touch-action:manipulation;padding:8px 10px',
        cls === 'x'
          ? 'background:linear-gradient(135deg,#2b2d33,#0d0f13);color:#fff;border:1px solid rgba(255,255,255,.26)'
          : 'background:rgba(255,255,255,.06);color:#e6d8f7;border:1px solid rgba(200,160,255,.28)'
      ].join(';');
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); });
      return b;
    }

    var saveBtn = mkBtn(o.saveLabel || '🖼 画像を保存', 'save');
    var shareBtn = mkBtn(o.shareLabel || '𝕏 画像ごとシェア', 'x');
    saveBtn.addEventListener('click', function () {
      var ok = doSave({ card: o.card, file: o.file, onSave: o.onSave });
      if (!ok && o.toast) o.toast('画像の生成に失敗しました');
    });
    shareBtn.addEventListener('click', function () { doShare(o); });

    wrap.appendChild(saveBtn);
    wrap.appendChild(shareBtn);
    host.appendChild(wrap);
    return { save: saveBtn, share: shareBtn, el: wrap };
  }

  return {
    text: text,
    card: card,
    mount: mount,
    save: doSave,
    share: doShare,
    intent: intent,
    gameUrl: gameUrl,
    download: download,
    toBlob: toBlob,
    count: count,
    COMMON_TAG: COMMON_TAG
  };
})();

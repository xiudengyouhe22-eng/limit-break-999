/* 就活フィーバー6 — ゲーム本体
   27マス・6ドラム・48演出・96社。外部素材なし、効果音はWeb Audio APIで合成。 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var KEYS = ['logic', 'eq', 'iq', 'company', 'self', 'luck'];
  var META = {
    logic:   { n: 'ロジカル',  full: 'ロジカルシンキング', icon: '🧠', c: '#4a8fff' },
    eq:      { n: 'EQ',        full: 'EQ',                 icon: '💗', c: '#ff5f9e' },
    iq:      { n: 'IQ',        full: 'IQ',                 icon: '💡', c: '#ffd45e' },
    company: { n: '会社・業界', full: '会社・業界理解',    icon: '🏢', c: '#5ff5a8' },
    self:    { n: '自己分析',  full: '自己分析',           icon: '🧭', c: '#b98cff' },
    luck:    { n: '運',        full: '運',                 icon: '🍀', c: '#7fe0ff' }
  };
  var RANKS = ['G', 'F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
  var RANK_MIN = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270];
  var TIER_COL = [
    { fg: '#22344e', bg: 'rgba(240,246,255,.94)', glow: 'rgba(200,225,255,.85)' },
    { fg: '#ffffff', bg: 'rgba(24,110,255,.94)',  glow: 'rgba(80,160,255,.95)' },
    { fg: '#04281a', bg: 'rgba(36,214,128,.94)',  glow: 'rgba(60,255,170,.95)' },
    { fg: '#ffffff', bg: 'rgba(228,28,62,.95)',   glow: 'rgba(255,70,90,1)' },
    { fg: '#3a2500', bg: 'linear-gradient(90deg,#b98a00,#ffe066 30%,#fff6b0 50%,#ffe066 70%,#b98a00)', glow: 'rgba(255,215,70,1)' },
    { fg: '#14082a', bg: 'linear-gradient(90deg,#6ff0ff,#ff6ad5,#ffe066,#6ff0ff)', glow: 'rgba(255,140,230,1)' }
  ];
  var BONUS = [0, 2, 4, 6, 10, 20];
  var GOALS = [55, 60, 65, 70, 75, 80, 85, 90, 95, 100];
  var SITE = 'https://xiudengyouhe22-eng.github.io/limit-break-999/17-shukatsu-fever/';

  /* ================= 永続化 ================= */
  function load(k, dv) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : dv; } catch (e) { return dv; }
  }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var state = {
    step: 0, dev: 50.0, finished: false,
    stats: { logic: 0, eq: 0, iq: 0, company: 0, self: 0, luck: 0 },
    bias: { logic: 0, eq: 0, iq: 0, company: 0, self: 0, luck: 0 },
    madeChoice: {},
    busy: false, spinning: false, awaitingPush: false, frz: false,
    seen: new Set(load('nf6seen', [])),
    companies: new Set(load('nf6comp', [])),
    sound: load('nf6sound', true) !== false,
    best: load('nf6best', 0) || 0,
    lastResult: null
  };

  /* ================= サウンド ================= */
  var Snd = (function () {
    var ctx = null, master = null, enabled = true, tickTimer = null;
    function ac() {
      if (!enabled) return null;
      try {
        if (!ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.42;
          master.connect(ctx.destination);
        }
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
        return ctx;
      } catch (e) { return null; }
    }
    function tone(freq, dur, type, vol, to) {
      var c = ac(); if (!c) return;
      try {
        var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
        o.type = type || 'square';
        o.frequency.setValueAtTime(freq, t);
        if (to) o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol || 0.06, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + dur + 0.03);
      } catch (e) {}
    }
    function seq(list) {
      var i = 0;
      (function next() {
        if (i >= list.length) return;
        var n = list[i++];
        tone(n[0], n[1], n[2], n[3], n[4]);
        setTimeout(next, n[5] || 0);
      })();
    }
    return {
      setEnabled: function (v) { enabled = !!v; if (!v) this.stopRoll(); if (v) ac(); },
      resume: function () { ac(); },
      tick: function () { tone(1500 + Math.random() * 300, 0.022, 'square', 0.018); },
      startRoll: function () {
        var self = this; this.stopRoll();
        tickTimer = setInterval(function () { self.tick(); }, 68);
      },
      stopRoll: function () { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } },
      stop: function (i) { tone(720 + i * 40, 0.09, 'triangle', 0.09, 380); },
      stepup: function (tier) {
        var base = [660, 740, 880, 1040, 1240, 1390][Math.min(5, tier)];
        seq([[base, 0.09, 'square', 0.07], [base * 1.26, 0.09, 'square', 0.07, 0, 60], [base * 1.5, 0.16, 'triangle', 0.08, 0, 70], [base * 2, 0.3, 'sine', 0.07]]);
      },
      freeze: function () {
        tone(52, 1.1, 'sine', 0.16, 38);
        tone(880, 0.16, 'square', 0.07);
        setTimeout(function () { tone(880, 0.16, 'square', 0.07); }, 260);
        setTimeout(function () { tone(1140, 0.3, 'square', 0.08); }, 560);
      },
      push: function () {
        tone(180, 0.42, 'triangle', 0.12, 1200);
        setTimeout(function () { tone(1500, 0.12, 'square', 0.07); }, 200);
        setTimeout(function () { tone(1900, 0.2, 'square', 0.06); }, 330);
      },
      dodo: function () { tone(90, 0.18, 'square', 0.12, 60); },
      win: function () {
        seq([[523, .12, 'triangle', .08], [659, .12, 'triangle', .08, 0, 100], [784, .12, 'triangle', .08, 0, 100],
             [1046, .3, 'sine', .1, 0, 120], [1318, .4, 'sine', .08]]);
      },
      final: function () {
        seq([[392, .18, 'triangle', .09], [523, .18, 'triangle', .09, 0, 140], [659, .18, 'triangle', .09, 0, 140],
             [784, .22, 'triangle', .1, 0, 140], [1046, .6, 'sine', .11, 0, 160], [1318, .7, 'sine', .09]]);
      },
      bad: function () { tone(160, 0.22, 'sawtooth', 0.07, 90); }
    };
  })();

  /* ================= 空・街 ================= */
  function drawSky() {
    var c = $('#sky'); if (!c) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = window.innerWidth, h = window.innerHeight;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    var g = c.getContext('2d'); if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    var sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#04060f');
    sky.addColorStop(0.42, '#0a1330');
    sky.addColorStop(0.72, '#161a42');
    sky.addColorStop(1, '#25143a');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);

    /* 星 */
    for (var i = 0; i < 150; i++) {
      var sx = Math.random() * w, sy = Math.random() * h * 0.62;
      var a = 0.18 + Math.random() * 0.6;
      g.fillStyle = 'rgba(210,230,255,' + a.toFixed(2) + ')';
      g.fillRect(sx, sy, Math.random() < 0.12 ? 2 : 1, Math.random() < 0.12 ? 2 : 1);
    }

    /* 地平の光 */
    var hz = g.createRadialGradient(w * 0.5, h * 0.78, 10, w * 0.5, h * 0.78, Math.max(w, h) * 0.62);
    hz.addColorStop(0, 'rgba(120,80,255,.22)');
    hz.addColorStop(0.45, 'rgba(60,100,220,.10)');
    hz.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hz; g.fillRect(0, 0, w, h);

    function buildings(baseY, minH, maxH, color, winCol, count) {
      var x = -20;
      while (x < w + 20) {
        var bw = 22 + Math.random() * 52;
        var bh = minH + Math.random() * (maxH - minH);
        var y = baseY - bh;
        g.fillStyle = color;
        g.fillRect(x, y, bw, bh);
        /* 屋根のアンテナ */
        if (Math.random() < 0.22) {
          g.fillRect(x + bw * 0.5, y - 10 - Math.random() * 14, 1.5, 10 + Math.random() * 14);
        }
        /* 窓 */
        var cols = Math.max(1, Math.floor(bw / 9));
        var rows = Math.max(1, Math.floor(bh / 12));
        for (var r = 0; r < rows; r++) {
          for (var q = 0; q < cols; q++) {
            if (Math.random() < 0.42) {
              g.fillStyle = winCol;
              g.globalAlpha = 0.28 + Math.random() * 0.62;
              g.fillRect(x + 4 + q * 9, y + 6 + r * 12, 3.4, 4.2);
            }
          }
        }
        g.globalAlpha = 1;
        x += bw + 4 + Math.random() * 8;
      }
    }

    buildings(h * 0.93, 40, h * 0.28, '#080e22', '#8fb6ff');
    buildings(h * 0.98, 50, h * 0.42, '#050a19', '#ffd98a');

    /* 塔（オリジナルの鉄塔シルエット） */
    var tx = w * 0.79, ty = h * 0.19, tw = Math.min(90, w * 0.16), th = h * 0.5;
    g.strokeStyle = 'rgba(255,170,90,.5)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(tx - tw * 0.28, ty + th); g.lineTo(tx - tw * 0.06, ty + th * 0.28); g.lineTo(tx, ty);
    g.lineTo(tx + tw * 0.06, ty + th * 0.28); g.lineTo(tx + tw * 0.28, ty + th);
    g.stroke();
    g.strokeStyle = 'rgba(255,180,100,.28)'; g.lineWidth = 1;
    for (var k = 1; k < 7; k++) {
      var yy = ty + th * (0.28 + k * 0.1);
      var half = tw * (0.08 + k * 0.028);
      g.beginPath(); g.moveTo(tx - half, yy); g.lineTo(tx + half, yy); g.stroke();
    }
    g.fillStyle = 'rgba(255,120,80,.9)';
    g.beginPath(); g.arc(tx, ty - 3, 2.4, 0, Math.PI * 2); g.fill();

    /* 手前の靄 */
    var mist = g.createLinearGradient(0, h * 0.7, 0, h);
    mist.addColorStop(0, 'rgba(6,9,22,0)');
    mist.addColorStop(1, 'rgba(4,6,16,.86)');
    g.fillStyle = mist; g.fillRect(0, h * 0.7, w, h * 0.3);
  }

  /* ================= リール ================= */
  var reels = [];
  var rafId = null, lastT = 0;

  function buildReels() {
    var wrap = $('#reels');
    wrap.innerHTML = '';
    reels = [];
    KEYS.forEach(function (k, i) {
      var el = document.createElement('div');
      el.className = 'reel';
      el.dataset.k = k;
      el.style.setProperty('--c', META[k].c);
      el.innerHTML =
        '<div class="rcap"><span class="rkn">' + (i + 1) + '</span><span class="rnm" title="' + META[k].full + '">' + META[k].n + '</span>' +
        '<span class="rrk" data-rk>G</span></div>' +
        '<div class="rwin"><div class="rstrip" data-strip></div><div class="rline"></div></div>' +
        '<div class="rfoot"><span class="rcum" data-cum>0</span><span class="rdlt zero" data-dlt></span></div>';
      wrap.appendChild(el);
      reels.push({
        k: k, el: el, strip: $('[data-strip]', el), cum: $('[data-cum]', el),
        dlt: $('[data-dlt]', el), rk: $('[data-rk]', el),
        y: 0, ch: 60, total: 0, state: 'idle', speed: 0,
        fromY: 0, toY: 0, t0: 0, dur: 0, target: 7, onStop: null, idx: i
      });
    });
    measureReels();
  }

  function measureReels() {
    reels.forEach(function (r) {
      var win = $('.rwin', r.el);
      var ch = Math.max(26, Math.floor(win.clientHeight));
      r.ch = ch;
      r.el.style.setProperty('--ch', ch + 'px');
      r.el.style.setProperty('--fs', Math.max(20, Math.min(104, Math.round(ch * 0.74))) + 'px');
      var html = '';
      for (var i = 0; i < 45; i++) {
        var v = (i % 9) + 1;
        html += '<div class="cell v' + v + '">' + v + '</div>';
      }
      r.strip.innerHTML = html;
      r.total = 45 * ch;
      if (r.state === 'idle') { r.y = 6 * ch; renderStrip(r); }
    });
  }

  function renderStrip(r) {
    var y = r.y % r.total;
    if (y < 0) y += r.total;
    r.strip.style.transform = 'translateY(' + (-y) + 'px)';
  }

  function tickLoop(t) {
    var dt = Math.min(64, t - (lastT || t)) / 1000;
    lastT = t;
    var active = false;
    for (var i = 0; i < reels.length; i++) {
      var r = reels[i];
      if (r.state === 'rolling') {
        active = true;
        r.y += r.speed * dt;
        if (r.y > r.total) r.y -= r.total;
        if (r.y < 0) r.y += r.total;
        renderStrip(r);
      } else if (r.state === 'stopping') {
        active = true;
        var p = Math.min(1, (t - r.t0) / r.dur);
        var e = 1 - Math.pow(1 - p, 3);
        r.y = r.fromY + (r.toY - r.fromY) * e;
        renderStrip(r);
        if (p >= 1) {
          r.state = 'stopped';
          r.y = r.toY;
          renderStrip(r);
          var cb = r.onStop; r.onStop = null;
          if (cb) cb();
        }
      }
    }
    rafId = active ? requestAnimationFrame(tickLoop) : null;
  }
  function startLoop() { if (!rafId) { lastT = 0; rafId = requestAnimationFrame(tickLoop); } }

  function startRoll(i, speed) {
    var r = reels[i];
    r.state = 'rolling';
    r.speed = speed || (2100 + Math.random() * 700);
    r.el.classList.add('rolling');
    r.el.classList.remove('land');
  }

  function stopRoll(i, digit, dur) {
    var r = reels[i];
    if (r.state !== 'rolling') startRoll(i);
    r.target = digit;
    /* 終端付近でその数字になる index を選ぶ */
    var idx = 36 + ((digit - 1) % 9);
    var want = idx * r.ch;
    var cur = r.y % r.total;
    var toY = r.y + ((want - cur) + r.total) % r.total + r.total;
    r.fromY = r.y;
    r.toY = toY;
    r.t0 = performance.now();
    r.dur = dur || 360;
    r.state = 'stopping';
    r.onStop = function () {
      r.el.classList.remove('rolling');
      r.el.classList.add('land');
      highlightCell(r, digit);
      Snd.stop(i);
    };
  }

  function highlightCell(r, digit) {
    var cells = r.strip.children;
    for (var i = 0; i < cells.length; i++) cells[i].classList.remove('hot');
    if (digit >= 7) {
      var idx = 36 + ((digit - 1) % 9);
      if (cells[idx]) cells[idx].classList.add('hot');
    }
  }

  function resetReels() {
    reels.forEach(function (r) {
      r.state = 'idle'; r.y = 6 * r.ch; renderStrip(r);
      r.el.classList.remove('rolling', 'land', 'hot', 'rain', 'shake', 'spot', 'dim');
      highlightCell(r, 0);
    });
  }

  /* ================= 計算 ================= */
  function rankOf(v) {
    var r = 0;
    for (var i = 0; i < RANK_MIN.length; i++) if (v >= RANK_MIN[i]) r = i;
    return RANKS[r];
  }
  function rankClass(v) {
    var r = rankOf(v);
    if (r <= 1) return '';
    if (r <= 3) return 'r1';
    if (r <= 5) return 'r2';
    if (r === 6) return 'r5';
    if (r <= 8) return 'r3';
    return 'r6';
  }
  function tierOf() {
    var r = Math.random();
    var t = 0;
    if (r < 0.52) t = 0;
    else if (r < 0.78) t = 1;
    else if (r < 0.92) t = 2;
    else if (r < 0.977) t = 3;
    else if (r < 0.995) t = 4;
    else t = 5;
    /* 終盤は熱くなる */
    if (state.step >= 22 && Math.random() < 0.34) t = Math.min(5, t + 1);
    else if (state.step >= 14 && Math.random() < 0.2) t = Math.min(5, t + 1);
    return t;
  }
  function rollDigit(tier) {
    if (tier >= 4) return 6 + Math.floor(Math.random() * 4);
    if (tier === 3) return 4 + Math.floor(Math.random() * 6);
    if (tier === 2) return 3 + Math.floor(Math.random() * 7);
    if (tier === 1) return 2 + Math.floor(Math.random() * 8);
    return 1 + Math.floor(Math.random() * 9);
  }
  function pick(array, filter) {
    var a = array.filter(filter || function () { return true; });
    return a.length ? a[Math.floor(Math.random() * a.length)] : null;
  }
  function nextGoal(dev) {
    for (var i = 0; i < GOALS.length; i++) if (GOALS[i] > dev + 0.001) return GOALS[i];
    return 100;
  }
  function fmt(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  /* ================= 映像 ================= */
  function markSeen(p) {
    if (!p) return false;
    if (state.seen.has(p.id)) return false;
    state.seen.add(p.id);
    save('nf6seen', Array.from(state.seen));
    updateCounters();
    return true;
  }

  var BAND_FG = ['#eaf4ff', '#7fc4ff', '#5ff5a8', '#ff8d99', '#ffe066', '#ffb3f5'];
  var BAND_GLOW = ['rgba(200,225,255,.85)', 'rgba(80,160,255,.95)', 'rgba(60,255,170,.95)', 'rgba(255,70,90,1)', 'rgba(255,215,70,1)', 'rgba(255,140,230,1)'];
  var BAND_BG = ['rgba(6,10,22,.96)', 'rgba(8,30,80,.96)', 'rgba(4,50,34,.96)', 'rgba(72,6,16,.96)', 'rgba(58,38,0,.97)', 'rgba(40,8,50,.97)'];

  function showBand(text, tier) {
    var t = tier || 0;
    var el = document.createElement('div');
    el.className = 'band';
    el.textContent = text;
    el.style.setProperty('--fg', BAND_FG[t]);
    el.style.setProperty('--glow', BAND_GLOW[t]);
    el.style.background = BAND_BG[t];
    el.style.top = (26 + Math.random() * 10) + '%';
    $('#bandLayer').appendChild(el);
    requestAnimationFrame(function () { el.classList.add('go'); });
    setTimeout(function () { el.remove(); }, 1150);
  }

  function showStepBig(text, tier) {
    var t = tier || 0;
    var fl = document.createElement('div');
    fl.className = 'flash'; $('#fxLayer').appendChild(fl);
    setTimeout(function () { fl.remove(); }, 520);
    var el = document.createElement('div');
    el.className = 'stepbig t' + t;
    el.textContent = text;
    $('#fxLayer').appendChild(el);
    setTimeout(function () { el.remove(); }, 1000);
  }

  function showCutin(icon, title, text, tier) {
    var col = TIER_COL[tier] || TIER_COL[0];
    var el = $('#cutin');
    el.style.setProperty('--fg', col.glow);
    el.style.setProperty('--glow', col.glow);
    $('#ciIcon').textContent = icon;
    $('#ciTitle').textContent = title;
    $('#ciText').textContent = text || '';
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('on'); }, 2000);
  }

  /* ================= 演出 ================= */
  function pickProduction(tier, kindFilter) {
    var pool = PRODUCTIONS.filter(function (p) {
      if (p.kind === 'freeze' || p.kind === 'reverse') return false;
      if (kindFilter && p.kind !== kindFilter) return false;
      return true;
    });
    var cap = Math.max(tier + 1, 3);
    var ok = pool.filter(function (p) { return p.tier <= cap; });
    if (Math.random() < 0.3) ok = pool.slice();
    if (!ok.length) ok = pool;
    var unseen = ok.filter(function (p) { return !state.seen.has(p.id); });
    var src = (unseen.length && Math.random() < 0.95) ? unseen : ok;
    return src[Math.floor(Math.random() * src.length)];
  }

  function bonusSpread(tier, prof) {
    var amt = BONUS[tier] || 0;
    if (!amt) return {};
    var out = {};
    var keys = KEYS.slice().sort(function () { return Math.random() - 0.5; }).slice(0, Math.random() < 0.4 ? 3 : 2);
    var each = Math.floor(amt / keys.length);
    var rest = amt - each * keys.length;
    keys.forEach(function (k, i) {
      out[k] = each + (i === 0 ? rest : 0);
    });
    return out;
  }

  function runProduction(p, opts) {
    if (!p) return;
    var isNew = (opts && opts.demo) ? false : markSeen(p);
    var tier = p.tier;
    if (p.kind === 'band') {
      showBand(p.text, tier);
      Snd.stepup(tier);
    } else if (p.kind === 'stepup') {
      showStepBig(p.text, tier);
      Snd.stepup(tier);
    } else if (p.kind === 'reel') {
      showCutin('🎰', p.text, isNew ? 'NEW 演出を図鑑に登録' : p.name, tier);
      if (p.id === 'reel_quake') reels.forEach(function (r) { r.el.classList.add('shake'); });
      if (p.id === 'reel_spot' && opts && opts.spot != null) {
        reels.forEach(function (r, i) { r.el.classList.toggle('spot', i === opts.spot); });
      }
      if (p.id === 'reel_fast' && opts && opts.spot != null) startRoll(opts.spot, 4200);
      if (p.id === 'reel_reverse' && opts && opts.spot != null) {
        reels[opts.spot].speed = -2200;
      }
      Snd.stepup(Math.max(1, tier - 1));
    } else {
      showCutin('✨', p.text, p.name, tier);
      Snd.stepup(tier);
    }
    if (isNew && p.kind !== 'reel') {
      setTimeout(function () { showCutin('📖', 'NEW 演出', p.name + ' を図鑑に登録', tier); }, 950);
    }
  }

  /* ================= スピン本体 ================= */
  var pushResolver = null;

  function chooseDigits(tier, prod) {
    var d = KEYS.map(function () { return rollDigit(tier); });
    if (prod) {
      if (prod.id === 'reel_seven') d = [7, 7, 7, 7, 7, 7];
      if (prod.id === 'reel_zoro') {
        var v = 3 + Math.floor(Math.random() * 6);
        var idxs = [0, 1, 2, 3, 4, 5].sort(function () { return Math.random() - 0.5; }).slice(0, 4);
        idxs.forEach(function (i) { d[i] = v; });
      }
      if (prod.id === 'reel_same') {
        var v2 = 2 + Math.floor(Math.random() * 8);
        d = [v2, v2, v2, v2, v2, v2];
      }
      if (prod.id === 'reel_jump') d[Math.floor(Math.random() * 6)] = 9;
    }
    return d;
  }

  async function doSpin() {
    if (state.busy || state.finished) return;
    if (state.step >= STEPS.length) return;
    var idx = state.step;
    var step = STEPS[idx];
    if (step.choice && !state.madeChoice[idx]) { openChoice(step.choice, idx); return; }

    state.busy = true;
    state.spinning = true;
    setButton('spin');
    reels.forEach(function (r) { r.dlt.classList.add('zero'); r.el.classList.remove('hot', 'rain', 'land'); });
    Snd.startRoll();
    startLoop();

    var tier = tierOf();
    var kind = null;
    var r = Math.random();
    if (tier >= 3 && r < 0.34) kind = 'stepup';
    else if (r < 0.2) kind = 'reel';
    else if (r < 0.3) kind = 'special';
    else kind = 'band';
    var prod = pickProduction(tier, kind) || pickProduction(tier, 'band');
    var spot = Math.floor(Math.random() * 6);
    var digits = chooseDigits(tier, prod);

    runProduction(prod, { spot: spot });

    for (var i = 0; i < 6; i++) {
      var sp = (prod.id === 'reel_fast' && i === spot) ? 4300 : (2000 + Math.random() * 900);
      startRoll(i, sp);
    }
    var syncStop = prod.id === 'reel_sync';
    await sleep(480);

    if (syncStop) {
      for (var s = 0; s < 6; s++) stopRoll(s, digits[s], 360);
      await sleep(760);
    } else {
      for (var j = 0; j < 6; j++) {
        await sleep(j === 0 ? 420 : 225);
        stopRoll(j, digits[j], 330 + (prod.id === 'reel_delay' && j === 5 ? 420 : 0));
      }
      await sleep(470);
    }
    Snd.stopRoll();
    reels.forEach(function (rr) { rr.el.classList.remove('spot'); });

    var total = digits.reduce(function (a, b) { return a + b; }, 0);

    /* 逆転・再始動 */
    if (!state.awaitingPush && total < 24 && Math.random() < 0.5 && !state.finished) {
      var rev = pick(PRODUCTIONS.filter(function (p) { return p.kind === 'reverse'; })) || PRODUCTIONS[26];
      markSeen(rev);
      state.frz = false;
      $('#game').classList.add('frz');
      showStepBig(rev.text, 4);
      Snd.bad();
      $('#game').classList.add('shakeGame');
      await sleep(420);
      $('#game').classList.remove('shakeGame');
      showBand(rev.text, 4);
      /* 高い出目で回し直す */
      digits = KEYS.map(function () { return 5 + Math.floor(Math.random() * 5); });
      if (rev.id === 'rev_mracle') digits = KEYS.map(function () { return 7 + Math.floor(Math.random() * 3); });
      Snd.startRoll();
      startLoop();
      for (var m = 0; m < 6; m++) startRoll(m, 3200);
      await sleep(420);
      for (var n = 0; n < 6; n++) { await sleep(150); stopRoll(n, digits[n], 300); }
      await sleep(520);
      Snd.stopRoll();
      $('#game').classList.remove('frz');
      total = digits.reduce(function (a, b) { return a + b; }, 0);
      state.lastRev = rev.id;
    }

    /* フリーズ */
    var forceFreeze = (idx === STEPS.length - 1);
    var freeze = forceFreeze || (tier >= 4 && Math.random() < 0.45) || Math.random() < 0.022;
    if (freeze) {
      var fpool = PRODUCTIONS.filter(function (p) { return p.kind === 'freeze'; });
      var fp = forceFreeze ? (fpool.filter(function (p) { return p.id === 'freeze_rainbow'; })[0] || fpool[1])
        : pick(fpool);
      if (Math.random() < 0.12) fp = fpool[2];
      markSeen(fp);
      state.awaitingPush = true;
      state.busy = false;
      state.frz = true;
      state.pending = { digits: digits.slice(), tier: tier, prod: prod, spot: spot, freeze: fp };
      showFreeze(fp, spot, tier);
      Snd.freeze();
      setButton('push');
      return;
    }

    await finishSpin(digits, tier, prod, total);
  }

  function showFreeze(fp, spot, tier) {
    var col = TIER_COL[tier] || TIER_COL[0];
    $('#game').classList.add('frz');
    reels.forEach(function (r, i) {
      r.el.classList.toggle('spot', i === spot);
      r.el.classList.toggle('dim', i !== spot);
    });
    $('#freezeSub').textContent = tier >= 5 ? '虹か、金か' : '金か、虹か';
    var fz = $('#freeze');
    fz.classList.add('on');
    var w = $('.fword', fz);
    w.textContent = 'フリーズ';
    w.style.textShadow = '0 0 18px ' + col.glow + ',0 0 44px ' + col.glow + ',0 6px 0 rgba(0,0,0,.5)';
  }

  function hideFreeze() {
    $('#freeze').classList.remove('on');
    $('#game').classList.remove('frz');
    reels.forEach(function (r) { r.el.classList.remove('spot', 'dim'); });
  }

  async function doPush() {
    if (!state.awaitingPush || !state.pending) return;
    state.awaitingPush = false;
    state.busy = true;
    state.frz = false;
    hideFreeze();
    var p = state.pending;
    var isRainbow = p.tier >= 5 || p.freeze.id === 'freeze_rainbow' || Math.random() < 0.18;
    var val = isRainbow ? 19 + Math.floor(Math.random() * 7) : 12 + Math.floor(Math.random() * 7);
    Snd.push();
    showStepBig(isRainbow ? '虹 PUSH！' : '金 PUSH！', isRainbow ? 5 : 4);

    /* ドドドド */
    var spotEl = reels[p.spot].el;
    spotEl.classList.add('hot');
    for (var d = 0; d < 4; d++) {
      Snd.dodo();
      showStepBig('ド'.repeat(d + 1), 4);
      await sleep(120);
    }

    /* 数字が上乗せされて止まる */
    var r = reels[p.spot];
    r.strip.innerHTML = '';
    for (var i = 0; i < 45; i++) {
      var v = (i % 9) + 1;
      r.strip.innerHTML += '<div class="cell v' + v + '">' + v + '</div>';
    }
    r.y = 36 * r.ch; renderStrip(r);
    await sleep(80);
    var idxCell = 36 + ((val - 1) % 9);
    r.strip.children[idxCell].classList.remove('v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9');
    r.strip.children[idxCell].classList.add('hot');
    r.el.classList.add('rain');
    p.digits[p.spot] = val;
    var total = p.digits.reduce(function (a, b) { return a + b; }, 0);
    state.pending = null;
    if (isRainbow) Snd.win(); else Snd.final();
    await sleep(520);
    r.el.classList.remove('rain');
    await finishSpin(p.digits, p.tier, p.prod, total, { pushed: true, pushVal: val, spot: p.spot, rainbow: isRainbow });
  }

  async function finishSpin(digits, tier, prod, total, extra) {
    extra = extra || {};
    var bonus = bonusSpread(tier, prod);
    KEYS.forEach(function (k, i) {
      state.stats[k] += digits[i] + (bonus[k] || 0);
    });
    var gain = 0.5 + Math.max(0, total - 24) * 0.05 + [0, 0.2, 0.4, 0.7, 1.2, 2][tier];
    if (extra.pushed) gain += 0.6;
    gain = Math.round(gain * 10) / 10;
    state.dev = Math.round((state.dev + gain) * 10) / 10;

    var step = STEPS[state.step];
    var idx = state.step;
    state.step++;
    updateReelsAfter(digits, bonus, extra);
    updateScore(gain);
    updateDots();

    var hi = total >= 30;
    setStory(step, hi ? step.hi : step.lo, total, extra);
    state.busy = false;
    state.spinning = false;

    if (state.step >= STEPS.length) {
      await sleep(520);
      finishGame();
      return;
    }
    var nxt = STEPS[state.step];
    setButton('ready');
    $('#mapNext').textContent = '次: ' + nxt.date + ' ' + nxt.title;
    if (nxt.choice && !state.madeChoice[state.step]) {
      $('#btnSub').textContent = '選択あり';
    }  }

  function updateReelsAfter(digits, bonus, extra) {
    reels.forEach(function (r, i) {
      var v = digits[i];
      var cell = r.strip.children[36 + ((v - 1) % 9)];
      if (cell) {
        cell.classList.remove('v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9');
        cell.classList.add('v' + v);
        if (v >= 7) cell.classList.add('hot');
      }
      r.cum.textContent = state.stats[r.k];
      var dlt = v + (bonus[r.k] || 0);
      r.dlt.textContent = '+' + dlt;
      r.dlt.classList.remove('zero');
      r.rk.textContent = rankOf(state.stats[r.k]);
      r.rk.className = 'rrk ' + rankClass(state.stats[r.k]);
      if (v >= 8) r.el.classList.add('hot');
      if (v === 9) r.el.classList.add('rain');
      if (extra.pushed && extra.spot === i) {
        r.el.classList.add('hot');
        var chip = document.createElement('span');
        chip.className = 'rbuff';
        chip.textContent = '+' + extra.pushVal;
        r.el.appendChild(chip);
        setTimeout(function () { chip.remove(); }, 2600);
      } else if (bonus[r.k]) {
        var bchip = document.createElement('span');
        bchip.className = 'rbuff';
        bchip.textContent = '+' + bonus[r.k];
        r.el.appendChild(bchip);
        setTimeout(function () { bchip.remove(); }, 2400);
      }
    });
  }

  function updateScore(gain) {
    $('#devVal').textContent = fmt(state.dev);
    var d = $('#devDelta');
    d.textContent = '+' + fmt(gain);
    d.classList.toggle('down', gain < 0);
    var ng = nextGoal(state.dev);
    $('#goalVal').textContent = ng;
    var prev = 50;
    for (var i = 0; i < GOALS.length; i++) { if (GOALS[i] <= state.dev) prev = GOALS[i]; }
    if (ng <= state.dev) ng = 100;
    var pct = Math.max(0, Math.min(100, (state.dev - prev) / (ng - prev) * 100));
    $('#goalFill').style.width = pct + '%';
    var rem = Math.max(0, ng - state.dev);
    $('#goalRem').textContent = 'あと' + fmt(rem);
  }

  function setStory(step, text, total, extra) {
    $('#storyIcon').textContent = step.sec === 6 ? '🎓' : step.sec === 5 ? '🏢' : step.sec >= 2 ? '📱' : '🏠';
    $('#storyTitle').textContent = step.date + ' ・ ' + step.title;
    var t = text;
    if (extra && extra.pushed) t += ' ／ PUSHで一気に押し込んだ。';
    $('#storyBody').innerHTML = t.replace(/(内定です|書類通過|最終決戦|逆転|フリーズ)/g, '<span class="hl">$1</span>');
    var s = $('#story');
    s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop');
  }

  function updateCounters() {
    $('#zcComp').textContent = state.companies.size + '/96';
    $('#zcProd').textContent = state.seen.size + '/48';
    var zc = $('#zukanCount');
    if (zc) zc.textContent = (state.companies.size + state.seen.size) + ' / 144';
  }

  function updateDots() {
    var dots = $('#dots'); dots.innerHTML = '';
    for (var i = 0; i < STEPS.length; i++) {
      var sec = SECS.filter(function (s) { return i >= s.from && i <= s.to; })[0] || SECS[0];
      var d = document.createElement('i');
      d.className = 'd' + (i < state.step ? ' on' : '') + (i === state.step && !state.finished ? ' cur' : '');
      d.style.setProperty('--c', sec.color);
      dots.appendChild(d);
    }
    var curIdx = state.step === 0 ? 0 : Math.min(state.step - 1, STEPS.length - 1);
    var nxt = STEPS[Math.min(state.step, STEPS.length - 1)];
    var cur = STEPS[curIdx];
    $('#mapTitle').textContent = state.finished ? '内定' : (state.step === 0 ? 'スタート地点' : cur.date + ' ' + cur.title);
    $('#mapCount').textContent = state.step + '/27';
    if (state.finished) $('#mapNext').textContent = '全27マス完走 ── 内定おめでとう';
    else $('#mapNext').textContent = '次: ' + nxt.date + ' ' + nxt.title;
  }

  function setButton(mode) {
    var b = $('#mainBtn');
    b.classList.remove('ready', 'spin', 'push');
    b.disabled = false;
    if (mode === 'ready') {
      b.classList.add('ready');
      var done = state.step === 0;
      $('#btnMain').textContent = done ? 'スタート' : (state.step >= STEPS.length ? '結果' : '回せ！');
      $('#btnSub').textContent = done ? 'TAP' : (state.finished ? 'RESULT' : 'TAP');
    } else if (mode === 'spin') {
      b.classList.add('spin'); b.disabled = true;
      $('#btnMain').textContent = '回転中';
      $('#btnSub').textContent = '…';
    } else if (mode === 'push') {
      b.classList.add('push');
      $('#btnMain').textContent = 'PUSH';
      $('#btnSub').textContent = '金か、虹か';
    }
  }

  /* ================= 選択 ================= */
  var choiceCtx = null;
  function openChoice(key, stepIdx) {
    var c = CHOICES[key]; if (!c) return;
    choiceCtx = { key: key, stepIdx: stepIdx };
    $('#choiceSub').textContent = c.sub;
    $('#choiceTitle').textContent = c.title;
    $('#choiceDesc').textContent = STEPS[stepIdx].hi;
    var box = $('#choiceOpts'); box.innerHTML = '';
    c.opts.forEach(function (o, i) {
      var btn = document.createElement('button');
      btn.className = 'opt';
      var addTxt = Object.keys(o.add).map(function (k) { return META[k].full + ' +' + o.add[k]; }).join(' ／ ');
      btn.innerHTML = '<b>' + (i + 1) + '. ' + o.label + '</b><span>' + addTxt + '</span>';
      btn.addEventListener('click', function () { applyChoice(o); });
      box.appendChild(btn);
    });
    $('#choiceModal').classList.add('on');
  }

  function applyChoice(o) {
    var c = choiceCtx; if (!c) return;
    Object.keys(o.add).forEach(function (k) { state.stats[k] += o.add[k]; });
    Object.keys(o.bias || {}).forEach(function (k) { state.bias[k] += o.bias[k]; });
    state.madeChoice[c.stepIdx] = true;
    KEYS.forEach(function (k) {
      var r = reels.filter(function (x) { return x.k === k; })[0];
      if (!r) return;
      r.cum.textContent = state.stats[k];
      r.rk.textContent = rankOf(state.stats[k]);
      r.rk.className = 'rrk ' + rankClass(state.stats[k]);
    });
    $('#choiceModal').classList.remove('on');
    showBand('方針決定：' + o.label, 2);
    Snd.stepup(2);
    var st = STEPS[c.stepIdx];
    setStory(st, o.line, 50, null);
    choiceCtx = null;
    setTimeout(function () { if (!state.busy && !state.finished) doSpin(); }, 780);
  }

  /* ================= マップ・図鑑 ================= */
  function renderMap() {
    var body = $('#mapBody'); if (!body) return;
    body.innerHTML = '';
    SECS.forEach(function (sec) {
      var head = document.createElement('div');
      head.className = 'sec';
      head.innerHTML = '<b style="color:' + sec.color + '">' + sec.name + '</b><span>' + sec.sub + '</span><i>' +
        (sec.from + 1) + '〜' + (sec.to + 1) + '</i>';
      body.appendChild(head);
      var grid = document.createElement('div'); grid.className = 'mgrid';
      for (var i = sec.from; i <= sec.to; i++) {
        var st = STEPS[i];
        var d = document.createElement('div');
        d.className = 'mstep' + (i < state.step ? ' done' : '') + (i === state.step && !state.finished ? ' cur' : '');
        d.innerHTML = '<em>' + st.date + '</em><b>' + st.title + (st.choice ? ' ★' : '') + '</b>';
        grid.appendChild(d);
      }
      body.appendChild(grid);
    });
    $('#mapModalCount').textContent = state.step + ' / 27';
  }

  var zukanTab = 'comp';
  function renderZukan() {
    $('#zukanCount').textContent = (state.companies.size + state.seen.size) + ' / 144';
    $('.tab[data-tab="comp"]').textContent = '入社先 ' + state.companies.size + '/96';
    $('.tab[data-tab="prod"]').textContent = '演出 ' + state.seen.size + '/48';
    var body = $('#zukanBody'); body.innerHTML = '';
    if (zukanTab === 'comp') {
      var inds = [];
      COMPANIES.forEach(function (c) { if (inds.indexOf(c[1]) < 0) inds.push(c[1]); });
      inds.forEach(function (ind) {
        var list = COMPANIES.filter(function (c) { return c[1] === ind; });
        var got = list.filter(function (c) { return state.companies.has(c[0]); }).length;
        var h = document.createElement('div'); h.className = 'sec';
        h.innerHTML = '<b>' + ind + '</b><i>' + got + '/' + list.length + '</i>';
        body.appendChild(h);
        list.forEach(function (c) {
          var on = state.companies.has(c[0]);
          var row = document.createElement('div');
          row.className = 'crow' + (on ? '' : ' lock');
          row.innerHTML = '<span class="rank ' + c[2] + '">' + c[2] + '</span>' +
            '<div class="cinfo"><b>' + (on ? c[0] : '？？？') + '</b><p>' + (on ? c[4] : 'まだ内定していない会社。') + '</p></div>';
          body.appendChild(row);
        });
      });
    } else {
      var cats = [];
      PRODUCTIONS.forEach(function (p) { if (cats.indexOf(p.cat) < 0) cats.push(p.cat); });
      cats.forEach(function (cat) {
        var list = PRODUCTIONS.filter(function (p) { return p.cat === cat; });
        var got = list.filter(function (p) { return state.seen.has(p.id); }).length;
        var h = document.createElement('div'); h.className = 'sec';
        h.innerHTML = '<b>' + cat + '</b><i>' + got + '/' + list.length + '</i>';
        body.appendChild(h);
        list.forEach(function (p) {
          var on = state.seen.has(p.id);
          var row = document.createElement('div');
          row.className = 'prow' + (on ? '' : ' off');
          row.innerHTML = '<span class="pdot" style="--t:' + (TIER_COL[p.tier] || TIER_COL[0]).glow + '"></span>' +
            '<b>' + (on ? p.name : '？？？（未経験）') + '</b><span class="pchk">' + (on ? '✓' : '—') + '</span>';
          body.appendChild(row);
        });
      });
    }
  }

  function openZukan(tab) {
    if (tab) zukanTab = tab;
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('on', t.dataset.tab === zukanTab); });
    renderZukan();
    $('#zukanModal').classList.add('on');
  }

  /* ================= 結果 ================= */
  function pickCompany() {
    var dev = state.dev;
    var band = dev >= 86 ? 'S' : dev >= 78 ? 'A' : dev >= 66 ? 'B' : 'C';
    var pool = COMPANIES.filter(function (c) { return c[2] === band; });
    var best = null, bestScore = -1e9;
    pool.forEach(function (c) {
      var wants = c[3].split(',');
      var s = dev * 1.15 + Math.random() * 7;
      wants.forEach(function (k, i) {
        s += (state.stats[k] / 10) * (i === 0 ? 1 : 0.62);
        s += (state.bias[k] || 0) * 6;
      });
      s += (state.stats.luck / 25) * (1.5 - (wants.indexOf('luck') >= 0 ? 0 : 1));
      if (s > bestScore) { bestScore = s; best = c; }
    });
    return best || COMPANIES[0];
  }

  function finishGame() {
    if (state.finished) return;
    state.finished = true;
    var c = pickCompany();
    state.companies.add(c[0]);
    save('nf6comp', Array.from(state.companies));
    if (state.dev > state.best) { state.best = state.dev; save('nf6best', state.best); }
    state.lastResult = { company: c[0], ind: c[1], rank: c[2], comment: c[4], dev: state.dev };
    updateCounters();
    updateDots();
    setButton('ready');
    $('#btnMain').textContent = '結果';
    $('#btnSub').textContent = 'RESULT';
    renderResult();
    $('#resultModal').classList.add('on');
    try { if (window.NC && NC.res) NC.res(); } catch (e) {}
    Snd.final();
  }

  function renderResult() {
    var r = state.lastResult; if (!r) return;
    $('#resCompany').textContent = r.company;
    $('#resIndustry').textContent = r.ind + ' ／ 内定';
    $('#resRank').textContent = '企業ランク ' + r.rank + ' ／ 自己ベスト偏差値 ' + fmt(Math.max(state.best, r.dev));
    $('#resDev').textContent = fmt(r.dev);
    var st = $('#resStats'); st.innerHTML = '';
    KEYS.forEach(function (k) {
      var row = document.createElement('div'); row.className = 'rs';
      var pct = Math.min(100, state.stats[k] / 270 * 100);
      row.innerHTML = '<em>' + META[k].n + '</em><span class="rbar"><i style="width:' + pct + '%"></i></span>' +
        '<b>' + rankOf(state.stats[k]) + '</b>';
      st.appendChild(row);
    });
    $('#resComment').textContent = r.comment;
    var cv = drawImage(r);
    var img = $('#resImg');
    img.src = cv.toDataURL('image/png');
    img._canvas = cv;
  }

  function drawImage(r) {
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    var F = '"Noto Sans JP","Hiragino Sans","Hiragino Kaku Gothic ProN","IPAGothic",sans-serif';

    var bg = g.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, '#0a1330'); bg.addColorStop(0.55, '#080c1e'); bg.addColorStop(1, '#140a26');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);

    /* 星 */
    for (var i = 0; i < 160; i++) {
      g.fillStyle = 'rgba(210,230,255,' + (0.1 + Math.random() * 0.55).toFixed(2) + ')';
      g.fillRect(Math.random() * W, Math.random() * H * 0.6, 2, 2);
    }
    /* ネオン枠 */
    g.save();
    g.strokeStyle = 'rgba(110,180,255,.55)'; g.lineWidth = 4;
    g.shadowColor = 'rgba(80,150,255,.9)'; g.shadowBlur = 24;
    roundRect(g, 44, 44, W - 88, H - 88, 34); g.stroke();
    g.restore();

    g.textAlign = 'center';
    g.fillStyle = '#8fc6ff';
    g.font = '700 28px ' + F;
    g.fillText('就活フィーバー6　─　全27マス完走', W / 2, 140);

    g.fillStyle = '#ffffff';
    g.font = '700 30px ' + F;
    g.fillText('内定先', W / 2, 214);

    /* 社名（長い場合2行） */
    g.font = '900 74px ' + F;
    var name = r.company;
    var size = 74;
    while (g.measureText(name).width > W - 200 && size > 40) { size -= 4; g.font = '900 ' + size + 'px ' + F; }
    var ag = g.createLinearGradient(W * 0.2, 0, W * 0.8, 0);
    ag.addColorStop(0, '#ffffff'); ag.addColorStop(0.5, '#ffe066'); ag.addColorStop(1, '#8ef4ff');
    g.fillStyle = ag;
    g.shadowColor = 'rgba(255,220,90,.55)'; g.shadowBlur = 26;
    g.fillText(name, W / 2, 320);
    g.shadowBlur = 0;

    g.fillStyle = '#a9c0dd'; g.font = '700 28px ' + F;
    g.fillText(r.ind + ' ／ 企業ランク ' + r.rank, W / 2, 372);

    /* 偏差値 */
    g.fillStyle = '#8fb2d8'; g.font = '700 26px ' + F;
    g.fillText('最終 就活偏差値', W / 2, 470);
    g.font = '900 120px ' + F;
    var dg = g.createLinearGradient(W / 2 - 160, 0, W / 2 + 160, 0);
    dg.addColorStop(0, '#8ef4ff'); dg.addColorStop(1, '#ffe066');
    g.fillStyle = dg;
    g.fillText(fmt(r.dev), W / 2, 580);

    /* 6ステータス */
    var y0 = 650;
    KEYS.forEach(function (k, i) {
      var col = i % 2, row = Math.floor(i / 2);
      var x = 110 + col * 440;
      var y = y0 + row * 92;
      g.textAlign = 'left';
      g.fillStyle = '#cfe4ff'; g.font = '700 26px ' + F;
      g.fillText(META[k].n, x, y);
      g.textAlign = 'right';
      g.fillStyle = '#ffe066'; g.font = '900 26px ' + F;
      g.fillText(rankOf(state.stats[k]) + '  ' + state.stats[k], x + 380, y);
      g.fillStyle = 'rgba(255,255,255,.14)';
      roundRect(g, x, y + 14, 380, 12, 6); g.fill();
      var pct = Math.min(1, state.stats[k] / 270);
      var bg2 = g.createLinearGradient(x, 0, x + 380, 0);
      bg2.addColorStop(0, '#4fa8ff'); bg2.addColorStop(1, '#5ff5a8');
      g.fillStyle = bg2;
      roundRect(g, x, y + 14, Math.max(12, 380 * pct), 12, 6); g.fill();
      g.textAlign = 'center';
    });

    /* コメント */
    g.textAlign = 'center';
    g.fillStyle = '#e6f0ff'; g.font = '700 30px ' + F;
    var words = r.comment;
    var line = '', lines = [];
    for (var ci = 0; ci < words.length; ci++) {
      var test = line + words[ci];
      if (g.measureText(test).width > W - 240) { lines.push(line); line = words[ci]; }
      else line = test;
    }
    if (line) lines.push(line);
    var cy = 990;
    lines.slice(0, 3).forEach(function (ln, i) {
      var isFirst = i === 0, isLast = i === Math.min(3, lines.length) - 1;
      g.fillStyle = isFirst ? '#ffffff' : '#cfe0f5';
      g.fillText((isFirst ? '「' : '') + ln + (isLast ? '」' : ''), W / 2, cy + i * 46);
    });

    /* フッター */
    g.fillStyle = '#8fb2d8'; g.font = '700 26px ' + F;
    g.fillText('6つの力で行き先が決まる、就活6連スロット。', W / 2, 1200);
    g.fillStyle = '#6f8bab'; g.font = '700 24px ' + F;
    g.fillText('xiudengyouhe22-eng.github.io/limit-break-999/17-shukatsu-fever/', W / 2, 1248);
    g.fillStyle = '#5f7693'; g.font = '700 22px ' + F;
    g.fillText('#就活フィーバー6　#脳汁ゲー案内所', W / 2, 1290);
    return cv;
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function saveImage() {
    var cv = $('#resImg')._canvas;
    if (!cv) { cv = drawImage(state.lastResult); }
    try {
      cv.toBlob(function (blob) {
        if (!blob) return;
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '就活フィーバー6_' + (state.lastResult ? state.lastResult.company : 'result') + '.png';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      }, 'image/png');
    } catch (e) {}
  }

  function shareX() {
    var r = state.lastResult; if (!r) return;
    try { if (window.NC && NC.share) NC.share(); } catch (e) {}
    var url = SITE + '?v=1';
    var popTxt = popRankText(r.dev);
    var text;
    if (window.ShareKit) {
      text = ShareKit.text({
        game: '就活フィーバー6',
        title: r.company + '内定',
        big: fmt(r.dev), bigLabel: '就活偏差値',
        tier: '企業ランク ' + r.rank,
        rank: popTxt,
        comment: r.ind,
        subs: ['6つの力（論理・EQ・IQ・企業理解・自己分析・運）で全27マス',
               '就活偏差値50.0スタート、96社から内定先が決まる'],
        tag: '就活フィーバー6', url: url
      });
    } else {
      text = '就活フィーバー6で「' + r.company + '」から内定。就活偏差値' + fmt(r.dev) + '・企業ランク' + r.rank + '\n#就活フィーバー6 #脳汁ゲー案内所\n' + url + '\n\n';
    }
    var intent = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url);
    try { window.open(intent, '_blank', 'noopener'); } catch (e) { location.href = intent; }
  }

  /* 偏差値は平均50・SD10の正規分布として扱う（同学年100万人中の順位） */
  function normCdf(z) {
    var t = 1 / (1 + 0.2316419 * Math.abs(z));
    var d = 0.3989423 * Math.exp(-z * z / 2);
    var p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  }
  function popRankText(dev) {
    var p = 1 - normCdf((dev - 50) / 10);
    var rank = Math.max(1, Math.round(p * 1000000));
    return '同学年100万人中 ' + rank.toLocaleString('ja-JP') + '位';
  }

  function restart() {
    state.step = 0; state.dev = 50.0; state.finished = false;
    KEYS.forEach(function (k) { state.stats[k] = 0; state.bias[k] = 0; });
    state.madeChoice = {}; state.lastResult = null;
    state.busy = false; state.spinning = false; state.awaitingPush = false; state.pending = null;
    state.frz = false;
    state.seen = new Set(load('nf6seen', []));
    state.companies = new Set(load('nf6comp', []));
    hideFreeze();
    $('#resultModal').classList.remove('on');
    resetReels();
    reels.forEach(function (r) { r.cum.textContent = '0'; r.dlt.textContent = ''; r.dlt.classList.add('zero'); r.rk.textContent = 'G'; r.rk.className = 'rrk'; });
    $('#devVal').textContent = '50.0'; $('#devDelta').textContent = '';
    $('#goalVal').textContent = '55'; $('#goalRem').textContent = 'あと5.0'; $('#goalFill').style.width = '0%';
    $('#storyIcon').textContent = '🏠';
    $('#storyTitle').textContent = 'どんな家庭に生まれる？';
    $('#storyBody').textContent = '押すと6本のドラムが回る。止まった数字が、そのまま自分の力になる。まずは生まれと進学先から。';
    updateDots();
    setButton('ready');
    Snd.resume();
  }

  /* ================= イベント ================= */
  function bind() {
    $('#mainBtn').addEventListener('click', function () {
      Snd.resume();
      if (state.awaitingPush) { doPush(); return; }
      if (state.finished) { $('#resultModal').classList.add('on'); return; }
      doSpin();
    });

    $('#mapBar').addEventListener('click', function () {
      if (state.awaitingPush) return;
      renderMap();
      $('#mapModal').classList.add('on');
    });

    $('#zukanBtn').addEventListener('click', function () { openZukan(); });

    $('#soundBtn').addEventListener('click', function () {
      state.sound = !state.sound;
      save('nf6sound', state.sound);
      Snd.setEnabled(state.sound);
      this.classList.toggle('off', !state.sound);
      $('#soundIcon').style.opacity = state.sound ? 1 : 0.4;
      if (state.sound) Snd.stepup(2);
    });

    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.closest('.modal'); if (m) m.classList.remove('on');
      });
    });

    document.querySelectorAll('.modal').forEach(function (m) {
      m.addEventListener('click', function (e) { if (e.target === m) m.classList.remove('on'); });
    });

    document.querySelectorAll('.tab').forEach(function (t) {
      t.addEventListener('click', function () {
        zukanTab = t.dataset.tab;
        document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x === t); });
        renderZukan();
      });
    });

    $('#saveBtn').addEventListener('click', saveImage);
    $('#xBtn').addEventListener('click', shareX);
    $('#againBtn').addEventListener('click', restart);

    var rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { drawSky(); measureReels(); }, 160);
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { drawSky(); measureReels(); }, 260);
    });
  }

  /* ================= 初期化 ================= */
  function init() {
    drawSky();
    buildReels();
    startLoop();
    requestAnimationFrame(function () { measureReels(); });
    bind();
    Snd.setEnabled(state.sound);
    $('#soundBtn').classList.toggle('off', !state.sound);
    $('#soundIcon').style.opacity = state.sound ? 1 : 0.4;
    updateCounters();
    updateDots();
    setButton('ready');
    updateScore(0);
    $('#devDelta').textContent = '';
    $('#goalVal').textContent = '55';
    $('#goalRem').textContent = 'あと5.0';

    /* テスト・デバッグ用の読み取り口（UI操作は通常どおり） */
    window.NF = {
      state: state,
      steps: STEPS,
      productions: PRODUCTIONS,
      companies: COMPANIES,
      spin: doSpin,
      push: doPush,
      pickCompany: pickCompany,
      drawImage: drawImage,
      openZukan: openZukan,
      openMap: renderMap,
      renderResult: renderResult,
      preview: function (id) { var p = PRODUCTIONS.filter(function (x) { return x.id === id; })[0]; if (p) runProduction(p, { spot: 0, demo: true }); },
      demoFreeze: function () {
        var fp = PRODUCTIONS.filter(function (x) { return x.kind === 'freeze'; })[1] || PRODUCTIONS[25];
        state.pending = { digits: [5, 6, 7, 4, 5, 6], tier: 4, prod: null, spot: 2, freeze: fp };
        state.awaitingPush = true; state.frz = true; state.busy = false;
        showFreeze(fp, 2, 4); setButton('push');
      },
      setDev: function (v) { state.dev = v; updateScore(0); },
      seeAll: function () { PRODUCTIONS.forEach(function (p) { state.seen.add(p.id); });
        COMPANIES.forEach(function (c) { state.companies.add(c[0]); }); updateCounters(); }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

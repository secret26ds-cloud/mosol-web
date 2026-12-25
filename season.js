/*
 * season.js — 겨울 · 크리스마스 테마 (MOIRE 2.24.0 SnowNightColors · SeasonTheme.kt 반영)
 *
 * · 설정에서 켜고 끄며 localStorage('mosol.season.v1') 에 저장한다. 기본 OFF.
 * · 켜면 html[data-season="christmas"] → styles.css 의 SnowNightColors 팔레트로 바뀌고
 *   화면 위로 눈이 천천히 내리며(canvas) 상단에 은은한 전구 장식선이 반짝인다.
 * · prefers-reduced-motion 이면 움직이지 않고 눈송이·전구를 가만히 둔다(정지).
 * · canvas 는 pointer-events:none 이라 스크롤·터치를 가로채지 않는다.
 */
(function () {
  'use strict';

  var KEY = 'mosol.season.v1';
  var SNOW_FLAKES = 44;
  var GARLAND_LIGHTS = 24;
  var COLORS = {
    ivory: '#E8E5DC',
    gold: '#D8B66A',
    red: '#A94B48'
  };

  var on = false;
  var reduceMotion = false;
  var snowCanvas = null, snowCtx = null, snowRaf = 0, snowStart = 0;
  var garlandCanvas = null, garlandCtx = null, garlandRaf = 0, garlandStart = 0;
  var listeners = [];

  function seasonRandom(seed) {
    var x = (seed * 374761393 + 668265263) | 0;
    x = (x ^ (x >> 13)) * 1274126177 | 0;
    var positive = x & 0x7fffffff;
    return (positive % 10000) / 10000;
  }

  function setupCanvas() {
    if (!snowCanvas) {
      snowCanvas = document.createElement('canvas');
      snowCanvas.id = 'snow-canvas';
      snowCanvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(snowCanvas);
      snowCtx = snowCanvas.getContext('2d');
    }
    if (!garlandCanvas) {
      garlandCanvas = document.createElement('canvas');
      garlandCanvas.id = 'garland-canvas';
      garlandCanvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(garlandCanvas);
      garlandCtx = garlandCanvas.getContext('2d');
    }
    resize();
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (snowCanvas) {
      snowCanvas.width = Math.floor(window.innerWidth * dpr);
      snowCanvas.height = Math.floor(window.innerHeight * dpr);
      snowCanvas.style.width = window.innerWidth + 'px';
      snowCanvas.style.height = window.innerHeight + 'px';
      snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (garlandCanvas) {
      var w = Math.min(window.innerWidth, 480);
      garlandCanvas.width = Math.floor(w * dpr);
      garlandCanvas.height = Math.floor(16 * dpr);
      garlandCanvas.style.width = w + 'px';
      garlandCanvas.style.height = '16px';
      garlandCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (on && reduceMotion) {
      drawSnow(0.35, 0.8);
      drawGarland(0);
    }
  }

  function drawSnow(phase, twinkle) {
    if (!snowCtx || !snowCanvas) return;
    var w = snowCanvas.clientWidth;
    var h = snowCanvas.clientHeight;
    snowCtx.clearRect(0, 0, w, h);
    for (var i = 0; i < SNOW_FLAKES; i++) {
      var speed = 1 + (i % 3);
      var cycle = (seasonRandom(i * 17 + 3) + phase * speed) % 1;
      var sway = Math.sin(phase * 2 * Math.PI + i * 0.7) * (5 + (i % 4) * 5);
      var x = seasonRandom(i * 29 + 11) * w + sway;
      var y = cycle * (h + 40) - 20;
      var radius = 1.1 + seasonRandom(i * 31 + 7) * 2.3;
      var alpha = (0.20 + seasonRandom(i * 37 + 5) * 0.42) * twinkle * 0.9;
      snowCtx.beginPath();
      snowCtx.fillStyle = hexToRgba(COLORS.ivory, alpha);
      snowCtx.arc(x, y, radius, 0, Math.PI * 2);
      snowCtx.fill();
      if (radius > 2.4) {
        snowCtx.beginPath();
        snowCtx.fillStyle = hexToRgba(COLORS.gold, alpha * 0.25);
        snowCtx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
        snowCtx.fill();
      }
    }
  }

  function drawGarland(phase) {
    if (!garlandCtx || !garlandCanvas) return;
    var w = garlandCanvas.clientWidth;
    var h = garlandCanvas.clientHeight;
    garlandCtx.clearRect(0, 0, w, h);
    var y = h * 0.5;
    garlandCtx.strokeStyle = hexToRgba(COLORS.gold, 0.16);
    garlandCtx.lineWidth = 0.8;
    garlandCtx.beginPath();
    garlandCtx.moveTo(0, y);
    garlandCtx.lineTo(w, y);
    garlandCtx.stroke();
    for (var i = 0; i < GARLAND_LIGHTS; i++) {
      var x = w * (i + 0.5) / GARLAND_LIGHTS;
      var wave = (Math.sin(phase * 2 * Math.PI + i * 0.9) + 1) / 2;
      var glow = 0.35 + 0.65 * wave;
      var isRed = i % 5 === 0;
      garlandCtx.beginPath();
      garlandCtx.fillStyle = isRed ? hexToRgba(COLORS.red, 0.55 * glow) : hexToRgba(COLORS.gold, 0.62 * glow);
      garlandCtx.arc(x, y, 0.9 + 0.9 * glow, 0, Math.PI * 2);
      garlandCtx.fill();
    }
  }

  function hexToRgba(hex, alpha) {
    var h = hex.replace('#', '');
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, alpha)).toFixed(3) + ')';
  }

  function tickSnow(ts) {
    if (!on) return;
    if (!snowStart) snowStart = ts;
    var elapsed = (ts - snowStart) % 40000;
    var phase = elapsed / 40000;
    var tw = (ts % 3200) / 3200;
    var twinkle = 0.35 + 0.65 * (tw < 0.5 ? tw * 2 : (1 - tw) * 2);
    drawSnow(phase, twinkle);
    snowRaf = requestAnimationFrame(tickSnow);
  }

  function tickGarland(ts) {
    if (!on) return;
    if (!garlandStart) garlandStart = ts;
    var phase = ((ts - garlandStart) % 3600) / 3600;
    drawGarland(phase);
    garlandRaf = requestAnimationFrame(tickGarland);
  }

  function start() {
    setupCanvas();
    stopLoops();
    if (reduceMotion) {
      drawSnow(0.35, 0.8);
      drawGarland(0);
    } else {
      snowStart = 0;
      garlandStart = 0;
      snowRaf = requestAnimationFrame(tickSnow);
      garlandRaf = requestAnimationFrame(tickGarland);
    }
  }

  function stopLoops() {
    if (snowRaf) cancelAnimationFrame(snowRaf);
    if (garlandRaf) cancelAnimationFrame(garlandRaf);
    snowRaf = 0;
    garlandRaf = 0;
  }

  function clearCanvas() {
    if (snowCtx && snowCanvas) snowCtx.clearRect(0, 0, snowCanvas.clientWidth, snowCanvas.clientHeight);
    if (garlandCtx && garlandCanvas) garlandCtx.clearRect(0, 0, garlandCanvas.clientWidth, garlandCanvas.clientHeight);
  }

  function set(next) {
    on = !!next;
    document.documentElement.setAttribute('data-season', on ? 'christmas' : '');
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
    if (on) start();
    else { stopLoops(); clearCanvas(); }
    listeners.forEach(function (fn) { try { fn(on); } catch (e) { /* ignore */ } });
  }

  function init() {
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    reduceMotion = !!(mq && mq.matches);
    if (mq && mq.addEventListener) {
      mq.addEventListener('change', function (ev) {
        reduceMotion = ev.matches;
        if (on) start();
      });
    }
    var saved = '0';
    try { saved = localStorage.getItem(KEY) || '0'; } catch (e) { /* ignore */ }
    window.addEventListener('resize', function () { if (on) resize(); });
    if (saved === '1') set(true);
    else document.documentElement.setAttribute('data-season', '');
  }

  window.MosolSeason = {
    init: init,
    isOn: function () { return on; },
    set: set,
    onChange: function (fn) { listeners.push(fn); }
  };
})();

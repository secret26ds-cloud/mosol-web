/*
 * holo.js — 배지 홀로그램 사양 읽기 (MOIRE 2.25.0 MosolHoloMarker / MosolHoloPresets 와 같은 규칙)
 *
 * 배지 설명 끝의 마커를 그대로 읽습니다. DB 스키마는 바꾸지 않습니다.
 *   [holo]                                   → 기본(프리즘 레인보우)
 *   [holo:prism|aurora|sunset|silver|neon]   → 프리셋 5종
 *   [holo:custom,AARRGGBB|AARRGGBB|…,45,1.2,wave] → 관리자가 만든 커스텀(2~3색·각도·속도·패턴)
 * 패턴: wave(파형) · sweep(스윕) · pulse(펄스)
 */
(function () {
  'use strict';

  var PRESETS = {
    prism: { key: 'prism', label: '프리즘 레인보우', colors: ['#FF5F6D', '#5FD8FF', '#9B8CFF'], angle: 45, speed: 1, pattern: 'wave' },
    aurora: { key: 'aurora', label: '오로라 민트·블루', colors: ['#80D8C1', '#91B9FF', '#B5A0FF'], angle: 25, speed: 0.8, pattern: 'wave' },
    sunset: { key: 'sunset', label: '선셋 로즈·골드', colors: ['#F0B6CE', '#FFC878', '#B5A0FF'], angle: 70, speed: 1.1, pattern: 'sweep' },
    silver: { key: 'silver', label: '홀로 실버', colors: ['#E8ECF4', '#9AA6BD', '#F5F7FB'], angle: 35, speed: 1.2, pattern: 'sweep' },
    neon: { key: 'neon', label: '펄스 네온', colors: ['#7CF29B', '#5FD8FF', '#FF5FD8'], angle: 0, speed: 1.6, pattern: 'pulse' }
  };

  var TOKEN = /\[holo(?::([^\]]*))?\]/g;
  var PATTERNS = { wave: true, sweep: true, pulse: true };

  function strip(raw) {
    return String(raw || '').replace(TOKEN, ' ').replace(/\s+/g, ' ').trim();
  }

  function argbToHex(argb) {
    var s = String(argb || '').trim().toUpperCase();
    if (s.length === 8) s = s.slice(2);
    if (!/^[0-9A-F]{6}$/.test(s)) return null;
    return '#' + s;
  }

  function clamp(n, lo, hi) {
    n = Number(n);
    if (!isFinite(n)) return lo;
    return Math.min(hi, Math.max(lo, n));
  }

  function normalize(spec) {
    var colors = (spec.colors || []).filter(Boolean).slice(0, 3);
    if (!colors.length) colors = PRESETS.prism.colors.slice();
    if (colors.length === 1) colors = [colors[0], colors[0]];
    var pattern = PATTERNS[String(spec.pattern || '').toLowerCase()] ? String(spec.pattern).toLowerCase() : 'wave';
    var key = PRESETS[spec.key] ? spec.key : 'custom';
    return {
      key: key,
      label: PRESETS[spec.key] ? PRESETS[spec.key].label : '커스텀',
      colors: colors,
      angle: clamp(spec.angle === undefined ? 45 : spec.angle, 0, 360),
      speed: clamp(spec.speed === undefined ? 1 : spec.speed, 0.2, 3),
      pattern: pattern
    };
  }

  /** 저장된 설명 → 홀로그램 사양(없으면 null). */
  function parse(raw) {
    var text = String(raw || '');
    var m = TOKEN.exec(text);
    TOKEN.lastIndex = 0;
    if (!m) return null;
    var body = String(m[1] || '').trim();
    if (!body) return normalize(PRESETS.prism);
    var lower = body.toLowerCase();
    if (PRESETS[lower]) return normalize(PRESETS[lower]);
    if (lower.indexOf('custom') !== 0) return normalize(PRESETS.prism);
    var parts = body.split(',');
    if (parts.length < 2) return normalize(PRESETS.prism);
    var colors = parts[1].split('|').map(argbToHex).filter(Boolean);
    if (!colors.length) return normalize(PRESETS.prism);
    return normalize({
      key: 'custom',
      colors: colors,
      angle: parseFloat(parts[2]),
      speed: parseFloat(parts[3]),
      pattern: String(parts[4] || 'wave').trim().toLowerCase()
    });
  }

  /** CSS 변수 + 패턴 클래스 이름. */
  function css(spec) {
    var c = spec.colors;
    var dur = (3.2 / spec.speed).toFixed(2) + 's';
    return {
      className: 'holo holo-' + spec.pattern + ' holo-preset-' + spec.key,
      style: '--holo-c1:' + c[0] + ';--holo-c2:' + c[c.length - 1] + ';--holo-c3:' + (c[2] || c[0]) + ';' +
        '--holo-angle:' + Math.round(spec.angle) + 'deg;--holo-dur:' + dur + ';',
      label: spec.label
    };
  }

  window.MosolHolo = {
    PRESETS: PRESETS,
    strip: strip,
    parse: parse,
    css: css,
    list: function () { return [PRESETS.prism, PRESETS.aurora, PRESETS.sunset, PRESETS.silver, PRESETS.neon]; }
  };
})();

/*
 * app.js — MOSOL 웹(PWA) 화면 · 상태 · 동작
 *
 * 화면 흐름
 *   ?invite=코드  → 초대 카드 → (회원가입/로그인) → claim_mosol_invite → 입장 → iOS '홈 화면에 추가' 안내
 *   초대 없음 + 미초대 계정 → "초대장이 필요해요" 잠금 화면 (6자리 코드 입력 · 기존 계정 로그인)
 *   입장 후 → 피드(스토리·글쓰기·공감·댓글·리포스트) · 메시지(1:1 DM·오픈채팅) · 알림 · 프로필/설정
 *              (배지 홀로그램 · 내 초대장 관리 · 겨울/크리스마스 테마 토글 · 로그아웃)
 *
 * ?demo=1 이면 demo.js 의 가짜 저장소로 같은 화면을 그린다(실제 Supabase 에 아무것도 쓰지 않음).
 */
(function () {
  'use strict';

  var CFG = window.MOSOL_CONFIG || {};
  var HOLO = window.MosolHolo;

  // =========================================================== 상수
  var AUTO_BADGES = [
    { key: 'first_post', name: '첫 발자국', icon: '🌱', description: '첫 게시물을 남겼어요', color: '#4CAF50' },
    { key: 'web_explorer', name: '웹 탐험가', icon: '🧭', description: '웹사이트를 3번 공유했어요', color: '#2F80ED' },
    { key: 'talker', name: '소통왕', icon: '💬', description: '내 글에 댓글이 10개 달렸어요', color: '#F2994A' },
    { key: 'popular', name: '인기 멤버', icon: '⭐', description: '공감을 20번 받았어요', color: '#F2C94C' },
    { key: 'admin', name: '관리자', icon: '🛡️', description: '모솔을 지키는 관리자예요', color: '#9B51E0' }
  ];
  var ACTIVITY_STATUSES = ['탐험 중', '기록 중', '휴식 중', '자리 비움', '방해 금지', '표시안함'];
  var ACTIVITY_EMOJI = { '탐험 중': '🧭', '기록 중': '✍️', '휴식 중': '🌙', '자리 비움': '🚶', '방해 금지': '🔕', '표시안함': '' };
  var POST_CATEGORIES = ['일상', '정보', '취미'];
  var OPEN_CATEGORIES = ['일상', '정보', '취미', '게임', '스터디', '음악'];
  var REACTION_EMOJI = { '좋아요': '❤️', '재밌어요': '😂', '신기해요': '🤩', '유용해요': '🔖', '슬퍼요': '😢', '나빠요': '😡', '공감해요': '🤝', '싫어요': '👎', '축하해요': '🎉' };
  var REACTION_TYPES = Object.keys(REACTION_EMOJI);
  var INVITE_REASON_TEXT = {
    not_found: '없는 초대 코드예요. 코드를 다시 확인해 주세요.',
    revoked: '회수된 초대장이에요.',
    expired: '기간이 지난 초대장이에요.',
    exhausted: '초대장의 남은 자리가 없어요.'
  };
  var AVATAR_PAIRS = [
    ['#5B7CFA', '#27308A'], ['#9B7BFF', '#4A2D8F'], ['#3DB7A0', '#145C50'], ['#E58AB2', '#7A3358'],
    ['#F0B35C', '#8A5518'], ['#58A6E8', '#1B4C7A'], ['#7C6CF0', '#2E2A78'], ['#4CC7A8', '#1A5E52']
  ];

  // =========================================================== 상태
  var App = {
    demo: false, client: null, store: null,
    params: {},
    initialTab: '',
    screen: 'boot',           // boot | setup | invite | auth | lock | app
    me: null, isAdmin: false,
    pendingInvite: '', invitePreview: null, inviteError: '', inviteBusy: false, inviteLoading: false,
    authMode: 'signup', authBusy: false, authError: '', authFrom: 'lock',
    lockError: '', lockBusy: false,
    tab: 'feed',
    drafts: { write: '', authEmail: '', comment: '', repost: '' },
    feed: { posts: [], loading: false, loaded: false, error: '', catalog: [], granted: {}, unlocked: {}, reactionPicker: null },
    stories: { items: [], rings: [], viewer: null, timer: 0 },
    messages: { mode: 'dm', rooms: [], openRooms: [], loadedDm: false, loadedOpen: false, loading: false, error: '', search: '', joined: {} },
    chat: null,               // {kind:'dm'|'open', roomId, messages, loading, live, unsub, poll, busy, room, joinError}
    notifications: [],
    notifTimer: 0,
    invites: [], invitesLoaded: false, invitesError: '', inviteCreating: false, lastCreated: null,
    followingIds: [], blockedIds: [], blockedProfiles: [],  // 1.1: mosol_follows · mosol_blocks
    userProfile: null,                                      // 1.1: 상대방 프로필 화면
    modal: null,                                            // 1.1: 차단 확인 모달
    sheet: null,
    installBanner: false, forceInstallBanner: false,
    lightbox: null
  };

  // =========================================================== 유틸
  function $(sel) { return document.querySelector(sel); }

  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtRel(iso) {
    var t = Date.parse(iso || '');
    if (!t) return '';
    var diff = Date.now() - t;
    if (diff < 60000) return '방금';
    var m = Math.floor(diff / 60000);
    if (m < 60) return m + '분 전';
    var h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    var d = Math.floor(h / 24);
    if (d < 7) return d + '일 전';
    var dt = new Date(t), now = new Date();
    if (dt.getFullYear() === now.getFullYear()) return (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일';
    return dt.getFullYear() + '년 ' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일';
  }

  function fmtDateTime(iso) {
    var d = new Date(iso || '');
    if (isNaN(d.getTime())) return '-';
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtClock(iso) {
    var d = new Date(iso || '');
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function remainHoursLabel(iso) {
    var t = Date.parse(iso || '');
    if (!t) return '';
    var left = t - Date.now();
    if (left <= 0) return '만료됨';
    var m = Math.floor(left / 60000);
    if (m < 60) return Math.max(1, m) + '분 남음';
    return Math.floor(m / 60) + '시간 남음';
  }

  function await(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // =========================================================== 아이콘 (SVG)
  var ICONS = {
    home: '<path d="M3 10.7 12 3.5l9 7.2V20a1 1 0 0 1-1 1h-5v-6.5H9V21H4a1 1 0 0 1-1-1z"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 9 9 0 0 1-3.7-.8L3 21l1.9-5.1A8.2 8.2 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5z"/>',
    bell: '<path d="M18 8.5a6 6 0 0 0-12 0c0 6.5-2.7 8-2.7 8h17.4S18 15 18 8.5z"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    pen: '<path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    comment: '<path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 9 9 0 0 1-3.7-.8L3 21l1.9-5.1A8.2 8.2 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5z"/>',
    repost: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/>',
    share: '<path d="M12 16V4"/><path d="M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m21 15-4.5-4.5L7 20"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    exit: '<path d="M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 5.6"/><path d="M18.5 14.4A6 6 0 0 1 21.5 20"/>',
    check: '<path d="M4 12.5 9.5 18 20 6.5"/>'
  };
  function svg(name, cls) {
    return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  // =========================================================== 아바타 · 배지
  function hashIndex(seed, len) {
    var h = 0, s = String(seed || 'mosol');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h) % len;
  }

  function avatar(profile, size) {
    var p = profile || {};
    var name = p.nickname || p.handle || '?';
    var pair = AVATAR_PAIRS[hashIndex(p.id || p.handle || name, AVATAR_PAIRS.length)];
    var style = '--av-a:' + pair[0] + ';--av-b:' + pair[1];
    var inner = p.avatar_url
      ? '<img src="' + esc(p.avatar_url) + '" alt="" loading="lazy">'
      : esc(String(name).slice(0, 1).toUpperCase());
    return '<span class="avatar ' + (size || 'av-38') + '" style="' + style + '">' + inner + '</span>';
  }

  function catalogById() {
    var map = {};
    (App.feed.catalog || []).forEach(function (b) { map[b.id] = b; });
    return map;
  }

  function badgesFor(profile) {
    if (!profile) return [];
    var out = [];
    var autoKeys = Array.isArray(profile.badges) ? profile.badges : [];
    var grantedIds = (App.feed.granted && App.feed.granted[profile.id]) || [];
    var byId = catalogById();
    autoKeys.forEach(function (k) {
      var a = null;
      for (var i = 0; i < AUTO_BADGES.length; i++) if (AUTO_BADGES[i].key === k) a = AUTO_BADGES[i];
      if (a) out.push({ id: 'auto:' + k, ref: 'auto:' + k, name: a.name, icon: a.icon, description: a.description, color: a.color, holo: null, auto: true });
    });
    grantedIds.forEach(function (id) {
      var b = byId[id];
      if (!b) return;
      out.push({
        id: 'grant:' + id, ref: 'grant:' + id, name: b.name, icon: b.icon || '🏅',
        description: HOLO ? HOLO.strip(b.description) : (b.description || ''),
        rawDescription: b.description || '',
        color: b.color_hex || '#3B7DFF', holo: HOLO ? HOLO.parse(b.description) : null, auto: false
      });
    });
    var active = profile.active_badge || '';
    out.sort(function (a, b) { if (a.ref === active) return -1; if (b.ref === active) return 1; return 0; });
    return out;
  }

  function badgeChipHtml(badge, opts) {
    opts = opts || {};
    var cls = 'badge-chip';
    var style = '--badge-color:' + esc(badge.color || '#3B7DFF') + ';';
    if (badge.holo && HOLO) {
      var css = HOLO.css(badge.holo);
      cls += ' ' + css.className;
      style += css.style;
    }
    var active = !!opts.active || (App.me && App.me.active_badge === badge.ref);
    if (active) cls += ' active';
    return '<span class="' + cls + '" style="' + style + '" title="' + esc(badge.description || badge.name) + '">' +
      '<span class="badge-icon">' + esc(badge.icon || '🏅') + '</span>' +
      '<span class="badge-name">' + esc(badge.name) + '</span></span>';
  }

  function authorBadgesHtml(profile, max) {
    var list = badgesFor(profile);
    if (!list.length) return '';
    var lim = max || 3;
    var shown = list.slice(0, lim);
    var more = list.length - shown.length;
    var html = shown.map(function (b) { return badgeChipHtml(b, { active: profile.active_badge === b.ref }); }).join('');
    if (more > 0) html += '<span class="badge-more">+' + more + '</span>';
    return html;
  }

  // =========================================================== 글 본문 렌더
  function linkifyEscaped(escaped) {
    return escaped.replace(/(https?:\/\/[^\s<]+)/g, function (m) {
      var clean = m.replace(/[.,;:!?)\]]+$/, '');
      var tail = m.slice(clean.length);
      return '<a href="' + clean + '" target="_blank" rel="noopener noreferrer">' + clean + '</a>' + tail;
    });
  }

  function renderText(raw) {
    var s = String(raw || '');
    var parts = s.split(/(\|\|[\s\S]*?\|\|)/g);
    return parts.map(function (part) {
      if (/^\|\|[\s\S]*\|\|$/.test(part)) {
        var inner = part.slice(2, -2);
        return '<span class="spoiler" data-action="reveal-spoiler">' + linkifyEscaped(esc(inner)).replace(/\n/g, '<br>') + '</span>';
      }
      return linkifyEscaped(esc(part)).replace(/\n/g, '<br>');
    }).join('');
  }

  function splitRepost(content) {
    var m = /^\s*\[repost\]([\s\S]*?)\[\/repost\]\s*\n?/.exec(content || '');
    if (!m) return null;
    try {
      var o = JSON.parse(m[1]);
      if (!o || typeof o !== 'object') return null;
      return { original: o, body: String(content).slice(m[0].length).trim() };
    } catch (e) { return null; }
  }

  function quoteCardHtml(o) {
    var name = o.author_name || o.author_handle || '알 수 없음';
    var imgs = (o.images || []).filter(Boolean).slice(0, 4);
    var when = o.created_at ? fmtRel(new Date(Number(o.created_at)).toISOString()) : '';
    return '<div class="quote-card">' +
      '<div class="quote-head">' + avatar({ nickname: o.author_name, handle: o.author_handle, id: o.post_id || name, avatar_url: o.author_avatar }, 'av-26') +
      '<b>' + esc(name) + '</b>' + (o.author_handle ? '<span>@' + esc(o.author_handle) + '</span>' : '') + '<span>·</span><span>' + esc(when) + '</span></div>' +
      (o.content ? '<div class="quote-text">' + renderText(o.content) + '</div>' : '') +
      (imgs.length ? '<div class="quote-imgs">' + imgs.map(function (u) { return '<img src="' + esc(u) + '" alt="" loading="lazy">'; }).join('') + '</div>' : '') +
      '</div>';
  }

  function postBodyHtml(post) {
    var content = String(post.content || '');
    var restricted = /\[age:restricted\]/.test(content);
    var unlocked = !!App.feed.unlocked[post.id];
    var locked = restricted && !unlocked;
    content = content.replace(/\[age:restricted\]/g, '').trim();
    var rep = splitRepost(content);
    var html = '';
    if (rep) { html += quoteCardHtml(rep.original); content = rep.body; }
    if (content) html += '<div class="post-text">' + renderText(content) + '</div>';
    if (!html) return '';
    if (locked) {
      return '<div class="age-gate"><div class="age-blur">' + html + '</div>' +
        '<div class="age-overlay">🔒 연령 제한 글이에요<button class="btn btn-sm btn-soft" data-action="unlock-post" data-id="' + esc(post.id) + '">블러 해제</button></div></div>';
    }
    return html;
  }

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  function mediaHtml(post) {
    var urls = (post.media_urls || []).filter(Boolean).slice(0, 4);
    if (!urls.length) return '';
    return '<div class="media-grid n' + urls.length + '">' + urls.map(function (u) {
      return '<button class="media-cell" data-action="open-image" data-src="' + esc(u) + '"><img loading="lazy" src="' + esc(u) + '" alt="게시물 사진"></button>';
    }).join('') + '</div>';
  }

  function webCardHtml(post) {
    if (post.post_type !== 'web_share' || !post.shared_url) return '';
    var host = hostOf(post.shared_url);
    var title = post.shared_title || host || post.shared_url;
    return '<a class="link-card" href="' + esc(post.shared_url) + '" target="_blank" rel="noopener noreferrer">' +
      '<div class="link-info"><span class="link-domain">' + esc(host || '링크') + '</span>' +
      '<span class="link-title">' + esc(title) + '</span><span class="link-url">' + esc(post.shared_url) + '</span></div>' +
      (post.shared_image ? '<div class="link-thumb"><img src="' + esc(post.shared_image) + '" alt="" loading="lazy"></div>' : '') +
      '</a>';
  }

  function pollHtml(post) {
    var opts = post.poll_options || [];
    if (!opts.length) return '';
    var votes = post.poll_votes || [];
    var counts = {}, mine = null, total = 0;
    votes.forEach(function (v) {
      counts[v.option_index] = (counts[v.option_index] || 0) + 1; total++;
      if (v.user_id === App.me.id) mine = v.option_index;
    });
    var ended = post.poll_ends_at ? Date.parse(post.poll_ends_at) <= Date.now() : false;
    var html = '<div class="poll-box">' + opts.map(function (label, i) {
      var c = counts[i] || 0;
      var pct = total ? Math.round(c * 100 / total) : 0;
      return '<button class="poll-opt ' + (mine === i ? 'mine' : '') + '" data-action="vote" data-id="' + esc(post.id) + '" data-index="' + i + '" ' + (ended ? 'disabled' : '') + '>' +
        '<span class="poll-bar" style="width:' + pct + '%"></span>' +
        '<span class="poll-label">' + esc(label) + (mine === i ? ' ✓' : '') + '</span><span class="poll-pct">' + pct + '%</span></button>';
    }).join('') + '</div>';
    var meta = total + '명 투표';
    if (ended) meta += ' · 투표가 끝났어요';
    else if (post.poll_ends_at) meta += ' · ' + remainHoursLabel(post.poll_ends_at);
    return html + '<div class="poll-meta">' + meta + '</div>';
  }

  // =========================================================== 피드
  function findPost(id) {
    var list = App.feed.posts || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function unreadCount() {
    return (App.notifications || []).filter(function (n) { return !n.is_read; }).length;
  }

  // 1.1: 팔로우·차단 도우미 -------------------------------------------------
  function isBlocked(userId) { return !!userId && (App.blockedIds || []).indexOf(userId) >= 0; }
  function isFollowing(userId) { return !!userId && (App.followingIds || []).indexOf(userId) >= 0; }

  function visibleFeedPosts() {
    return (App.feed.posts || []).filter(function (p) {
      return !isBlocked(p.author_id || (p.author && p.author.id));
    });
  }

  // 아바타를 누르면 그 사람 프로필로 — id 가 없으면 그냥 그림.
  function avatarBtn(profile, size, cls) {
    var p = profile || {};
    var id = p.id || '';
    var inner = avatar(p, size);
    if (!id) return inner;
    return '<button type="button" class="avatar-hit ' + (cls || '') + '" data-action="user-open" data-id="' + esc(id) + '" aria-label="' + esc(p.nickname || p.handle || '프로필') + ' 보기">' + inner + '</button>';
  }

  function findProfileInState(userId) {
    if (!userId) return null;
    if (App.me && App.me.id === userId) return App.me;
    var found = null;
    (App.feed.posts || []).forEach(function (p) { if (!found && p.author && p.author.id === userId) found = p.author; });
    if (!found) (App.stories.items || []).forEach(function (s) { if (!found && s.author && s.author.id === userId) found = s.author; });
    if (!found) (App.messages.rooms || []).forEach(function (r) {
      if (!found && r.profile_a && r.profile_a.id === userId) found = r.profile_a;
      if (!found && r.profile_b && r.profile_b.id === userId) found = r.profile_b;
    });
    if (!found) (App.notifications || []).forEach(function (n) { if (!found && n.actor && n.actor.id === userId) found = n.actor; });
    if (!found) (App.blockedProfiles || []).forEach(function (p) { if (!found && p.id === userId) found = p; });
    if (!found) (App.messages.openRooms || []).forEach(function (r) {
      if (!found && r.owner && r.owner.id === userId) found = r.owner;
    });
    return found;
  }

  function profileName(userId) {
    if (App.userProfile && App.userProfile.id === userId) {
      var p = App.userProfile.profile || {};
      if (p.nickname || p.handle) return p.nickname || p.handle;
    }
    var cached = findProfileInState(userId);
    return (cached && (cached.nickname || cached.handle)) || '상대방'; 
  }

  function storyBarHtml() {
    var rings = App.stories.rings || [];
    var mineId = App.me.id;
    var myRing = rings.filter(function (r) { return r.authorId === mineId; })[0];
    var others = rings.filter(function (r) { return r.authorId !== mineId; });
    var html = '<div class="story-bar">';
    if (myRing) {
      html += '<div class="story-ring mine"><div style="position:relative">' +
        '<button class="ring-btn ' + (myRing.viewedAll ? 'viewed' : '') + '" data-action="open-story" data-ring="' + rings.indexOf(myRing) + '"><span class="ring-inner">' + avatar(App.me) + '</span></button>' +
        '<button class="plus-dot" data-action="open-story-add" aria-label="내 스토리 추가">+</button></div><span class="story-name">내 스토리</span></div>';
    } else {
      html += '<div class="story-ring mine"><button class="story-empty-add" data-action="open-story-add" aria-label="내 스토리 추가">' + svg('plus') + '</button><span class="story-name">내 스토리</span></div>';
    }
    others.forEach(function (r) {
      var idx = rings.indexOf(r);
      var a = r.author || {};
      html += '<div class="story-ring"><button class="ring-btn ' + (r.viewedAll ? 'viewed' : '') + '" data-action="open-story" data-ring="' + idx + '">' +
        '<span class="ring-inner">' + avatar(a) + '</span></button>' +
        '<span class="story-name">' + esc(a.nickname || a.handle || '이름 없음') + '</span></div>';
    });
    html += '</div>';
    return html;
  }

  function composerCardHtml() {
    return '<button class="composer-card" data-action="open-write">' + avatar(App.me, 'av-34') +
      '<span class="composer-placeholder">무슨 생각을 하고 있어?</span><span class="write-pill">' + svg('pen', 'sm') + '</span></button>';
  }

  function postCardHtml(post) {
    var a = post.author || { id: post.author_id, handle: '', nickname: '알 수 없음' };
    var meId = App.me.id;
    var reactions = post.reactions || [];
    var counts = {}, myType = null;
    reactions.forEach(function (r) {
      counts[r.reaction_type] = (counts[r.reaction_type] || 0) + 1;
      if (r.user_id === meId) myType = r.reaction_type;
    });
    var total = reactions.length;
    var commentCount = 0;
    if (post.comments && post.comments.length) {
      commentCount = typeof post.comments[0].count === 'number' ? post.comments[0].count : post.comments.length;
    }
    var pickerOpen = App.feed.reactionPicker === post.id;
    var flags = '';
    if (post.is_pinned || post.is_notice) {
      flags = '<div class="post-flags">' + (post.is_pinned ? '<span class="pinned-chip">📌 고정</span>' : '') + (post.is_notice ? '<span class="notice-chip">📢 공지</span>' : '') + '</div>';
    }
    var authorId = (a && a.id) || post.author_id || '';
    var nameRow = '<button type="button" class="author-link post-name" data-action="user-open" data-id="' + esc(authorId) + '">' + esc(a.nickname || a.handle || '알 수 없음') + '</button>' +
      (a.role === 'admin' ? '<span class="admin-chip">🛡️ 관리자</span>' : '') +
      '<button type="button" class="author-handle" data-action="user-open" data-id="' + esc(authorId) + '">@' + esc(a.handle || '') + '</button>';
    var meta = '<span>' + esc(fmtRel(post.created_at)) + '</span><span class="dot-sep"></span><span>' + esc(post.category || '일상') + '</span>' +
      (post.edited_at ? '<span class="dot-sep"></span><span>수정됨</span>' : '') +
      (post.visibility === 'private_list' ? '<span class="dot-sep"></span><span>🔒 비공개</span>' : '');
    var body = postBodyHtml(post) + mediaHtml(post) + webCardHtml(post) + pollHtml(post);
    var badges = authorBadgesHtml(a, 3);

    var picker = '';
    if (pickerOpen) {
      picker = '<div class="react-row">' + REACTION_TYPES.map(function (type) {
        var c = counts[type] || 0;
        return '<button class="react-opt ' + (myType === type ? 'on' : '') + '" data-action="react" data-id="' + esc(post.id) + '" data-type="' + esc(type) + '">' +
          '<span class="ro-emoji">' + REACTION_EMOJI[type] + '</span><span>' + esc(type) + '</span>' + (c ? '<span class="ro-count">' + c + '</span>' : '') + '</button>';
      }).join('') + '</div>';
    }

    return '<article class="post-card ' + (post.is_pinned ? 'pinned' : '') + '" data-post-card="' + esc(post.id) + '">' +
      flags +
      '<div class="post-head">' + avatarBtn(a, 'av-38') +
      '<div class="post-author"><div class="post-name-row">' + nameRow + '</div><div class="post-meta">' + meta + '</div>' +
      (badges ? '<div class="post-badges">' + badges + '</div>' : '') + '</div></div>' +
      (body ? '<div class="post-body">' + body + '</div>' : '') +
      '<div class="post-actions">' +
      '<button class="act-btn ' + (myType ? 'on' : '') + '" data-action="react-open" data-id="' + esc(post.id) + '"><span class="ro-emoji">' + (myType ? REACTION_EMOJI[myType] : '🤍') + '</span>' + (total > 0 ? total : '공감') + '</button>' +
      '<button class="act-btn" data-action="comments-open" data-id="' + esc(post.id) + '">' + svg('comment', 'sm') + (commentCount > 0 ? commentCount : '댓글') + '</button>' +
      '<button class="act-btn repost" data-action="repost-open" data-id="' + esc(post.id) + '">' + svg('repost', 'sm') + '리포스트</button>' +
      '</div>' + picker + '</article>';
  }

  function viewFeed() {
    var posts = visibleFeedPosts();
    var unread = unreadCount();
    var list;
    if (App.feed.loading && !App.feed.loaded) list = '<div class="empty-state"><span class="spinner"></span></div>';
    else if (App.feed.error) list = '<div class="empty-state"><div class="empty-emoji">⚠️</div><b>' + esc(App.feed.error) + '</b><button class="btn btn-soft btn-sm" data-action="refresh-feed">다시 불러오기</button></div>';
    else if (!posts.length) list = '<div class="empty-state"><div class="empty-emoji">🌱</div><b>아직 글이 없어요.</b>첫 글을 남겨 볼까요?</div>';
    else list = posts.map(postCardHtml).join('');

    return '<section class="tab-view feed-view">' +
      '<header class="topbar"><div class="brand"><img class="brand-logo" src="icons/icon-192.png" alt=""><span class="brand-name">MOSOL</span></div>' +
      '<div class="topbar-right">' +
      '<button class="icon-btn" data-action="tab" data-tab="notifications" aria-label="알림">' + svg('bell') + (unread ? '<span class="count-badge">' + (unread > 99 ? '99+' : unread) + '</span>' : '') + '</button>' +
      '<button class="icon-btn" data-action="refresh-feed" aria-label="새로고침">' + svg('refresh') + '</button>' +
      '</div></header>' +
      '<div class="view-body">' + storyBarHtml() + composerCardHtml() + list + '</div></section>';
  }

  // =========================================================== 스토리
  function buildRings() {
    var map = {}, order = [];
    (App.stories.items || []).forEach(function (s) {
      if (isBlocked(s.author_id)) return; // 1.1: 차단한 계정의 스토리는 링에서 뺀다
      if (!map[s.author_id]) { map[s.author_id] = { authorId: s.author_id, author: s.author, stories: [] }; order.push(s.author_id); }
      map[s.author_id].stories.push(s);
    });
    var rings = order.map(function (id) {
      var r = map[id];
      r.stories.sort(function (a, b) { return Date.parse(b.created_at) - Date.parse(a.created_at); });
      r.viewedAll = r.authorId !== App.me.id && r.stories.every(function (s) {
        return (s.views || []).some(function (v) { return v.viewer_id === App.me.id; });
      });
      return r;
    });
    rings.sort(function (a, b) {
      if (a.authorId === App.me.id) return -1;
      if (b.authorId === App.me.id) return 1;
      return Date.parse(b.stories[0].created_at) - Date.parse(a.stories[0].created_at);
    });
    return rings;
  }

  function stopStoryTimer() {
    if (App.stories.timer) { clearTimeout(App.stories.timer); App.stories.timer = 0; }
  }

  function scheduleStoryTimer() {
    stopStoryTimer();
    App.stories.timer = setTimeout(function () { storyNext(); }, 5200);
  }

  function openStory(ringIndex) {
    var rings = App.stories.rings || [];
    if (!rings[ringIndex]) return;
    App.sheet = null;
    App.stories.viewer = { ringIndex: ringIndex, storyIndex: 0 };
    markCurrentStoryViewed();
    renderSheet();
    scheduleStoryTimer();
  }

  function markCurrentStoryViewed() {
    var v = App.stories.viewer;
    if (!v) return;
    var rings = App.stories.rings || [];
    var ring = rings[v.ringIndex];
    if (!ring) return;
    var s = ring.stories[v.storyIndex];
    if (!s || s.author_id === App.me.id) return;
    var already = (s.views || []).some(function (x) { return x.viewer_id === App.me.id; });
    if (!already) {
      if (!s.views) s.views = [];
      s.views.push({ viewer_id: App.me.id });
      ring.viewedAll = ring.stories.every(function (x) { return (x.views || []).some(function (vv) { return vv.viewer_id === App.me.id; }); });
      try { App.store.markStoryViewed(s.id); } catch (e) { /* ignore */ }
    }
  }

  function closeStory() {
    stopStoryTimer();
    App.stories.viewer = null;
    renderSheet();
    if (App.screen === 'app') render();
  }

  function storyNext() {
    var v = App.stories.viewer;
    if (!v) return;
    var rings = App.stories.rings || [];
    var ring = rings[v.ringIndex];
    if (!ring) { closeStory(); return; }
    if (v.storyIndex + 1 < ring.stories.length) {
      v.storyIndex += 1;
    } else if (v.ringIndex + 1 < rings.length) {
      v.ringIndex += 1; v.storyIndex = 0;
    } else { closeStory(); return; }
    markCurrentStoryViewed();
    renderSheet();
    scheduleStoryTimer();
  }

  function storyPrev() {
    var v = App.stories.viewer;
    if (!v) return;
    var rings = App.stories.rings || [];
    var ring = rings[v.ringIndex];
    if (v.storyIndex > 0) v.storyIndex -= 1;
    else if (v.ringIndex > 0) { v.ringIndex -= 1; v.storyIndex = Math.max(0, (rings[v.ringIndex].stories || []).length - 1); }
    else v.storyIndex = 0;
    renderSheet();
    scheduleStoryTimer();
  }

  function storyViewerHtml() {
    var v = App.stories.viewer;
    var rings = App.stories.rings || [];
    var ring = v && rings[v.ringIndex];
    if (!ring) return '';
    var story = ring.stories[v.storyIndex];
    if (!story) return '';
    var author = story.author || { nickname: '이름 없음', handle: '' };
    var mine = story.author_id === App.me.id;
    var bars = ring.stories.map(function (_, i) {
      var cls = i < v.storyIndex ? 'done' : (i === v.storyIndex ? 'active' : '');
      return '<div class="sv-bar"><i class="' + cls + '"></i></div>';
    }).join('');
    return '<div class="story-viewer" role="dialog" aria-label="스토리">' +
      '<div class="sv-progress">' + bars + '</div>' +
      '<div class="sv-head">' + avatarBtn({ id: story.author_id, nickname: author.nickname, handle: author.handle, avatar_url: author.avatar_url }, 'av-30', 'sv-avatar') +
      '<div><button type="button" class="sv-name-btn" data-action="user-open" data-id="' + esc(story.author_id) + '">' + esc(author.nickname || author.handle || '이름 없음') + '</button><div class="sv-time">' + esc(fmtRel(story.created_at)) + '</div></div>' +
      '<button class="sv-close" data-action="story-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sv-media"><img src="' + esc(story.media_url) + '" alt="스토리 사진">' +
      '<button class="sv-hit left" data-action="story-prev" aria-label="이전 스토리"></button>' +
      '<button class="sv-hit right" data-action="story-next" aria-label="다음 스토리"></button>' +
      (story.caption ? '<div class="sv-caption">' + renderText(story.caption) + '</div>' : '') +
      '</div>' +
      '<div class="sv-foot">' + (mine
        ? '<span>조회 ' + ((story.views || []).length) + '명 · ' + esc(remainHoursLabel(story.expires_at)) + '</span><button class="btn btn-sm btn-danger" data-action="story-delete" data-id="' + esc(story.id) + '">삭제</button>'
        : '<span>' + esc(author.handle ? '@' + author.handle : '') + '</span><span>' + esc(remainHoursLabel(story.expires_at)) + '</span>') + '</div>' +
      '</div>';
  }

  // =========================================================== 메시지 (목록)
  function otherProfile(room) {
    return room.user_a === App.me.id ? (room.profile_b || {}) : (room.profile_a || {});
  }

  function viewMessages() {
    var m = App.messages;
    var body;
    if (m.mode === 'dm') {
      var rows = (m.rooms || []).map(function (room) {
        var other = otherProfile(room);
        var otherId = other.id || '';
        return '<div class="room-item" data-action="dm-open" data-room="' + esc(room.id) + '" role="button" tabindex="0">' + avatarBtn(other, 'av-44') +
          '<div class="room-info"><button type="button" class="room-title room-title-btn" data-action="user-open" data-id="' + esc(otherId) + '">' + esc(other.nickname || other.handle || '알 수 없음') + '</button>' +
          '<div class="room-preview">' + esc(room.last_message || '아직 대화가 없어요.') + '</div></div>' +
          '<div class="room-side"><span>' + esc(fmtRel(room.last_message_at || room.created_at)) + '</span></div></div>';
      }).join('');
      body = '<div class="row-between"><span class="section-sub">' + (m.rooms.length ? '대화 ' + m.rooms.length + '개' : '') + '</span>' +
        '<button class="btn btn-soft btn-sm" data-action="dm-new">' + svg('plus', 'sm') + '새 대화</button></div>' +
        (m.error ? '<div class="empty-state"><b>' + esc(m.error) + '</b></div>' :
          (rows ? '<div class="room-list">' + rows + '</div>' : '<div class="empty-state"><div class="empty-emoji">💌</div><b>아직 1:1 대화가 없어요.</b>「새 대화」로 친구에게 말을 걸어 보세요.</div>'));
    } else {
      body = '<div class="row-between"><input class="input search-input" style="margin:0;flex:1" placeholder="방 제목 · 설명 검색" value="' + esc(m.search) + '" data-input="open-search">' +
        '<button class="btn btn-soft btn-sm" data-action="room-new">' + svg('plus', 'sm') + '방 만들기</button></div>' +
        '<div id="open-room-list">' + openRoomListHtml() + '</div>';
    }
    return '<section class="tab-view messages-view">' +
      '<header class="topbar"><div class="topbar-title">메시지</div><div class="topbar-right"><button class="icon-btn" data-action="refresh-messages" aria-label="새로고침">' + svg('refresh') + '</button></div></header>' +
      '<div class="view-body"><div class="segmented">' +
      '<button class="seg-btn ' + (m.mode === 'dm' ? 'on' : '') + '" data-action="msg-mode" data-mode="dm">1:1 DM</button>' +
      '<button class="seg-btn ' + (m.mode === 'open' ? 'on' : '') + '" data-action="msg-mode" data-mode="open">오픈채팅</button>' +
      '</div>' + body + '</div></section>';
  }

  function openRoomListHtml() {
    var list = App.messages.openRooms || [];
    var q = String(App.messages.search || '').trim().toLowerCase();
    if (q) {
      list = list.filter(function (r) {
        var hay = (r.title + ' ' + (r.description || '') + ' ' + (r.category || '')).toLowerCase();
        return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
      });
    }
    if (!list.length) return '<div class="empty-state"><div class="empty-emoji">💬</div><b>' + (q ? '검색 결과가 없어요.' : '아직 오픈채팅방이 없어요.') + '</b>첫 방을 만들어 보세요.</div>';
    return '<div class="room-list">' + list.map(function (r) {
      var owner = r.owner || {};
      return '<button class="room-item" data-action="open-open" data-room="' + esc(r.id) + '">' +
        '<span class="avatar av-44" style="--av-a:#3a5ba8;--av-b:#1c2b5a;border-radius:16px">' + esc((r.title || '방').slice(0, 1)) + '</span>' +
        '<div class="room-info"><div class="room-title">' + esc(r.title || '제목 없는 방') +
        (r.join_code_required ? '<span class="lock-mini">🔒</span>' : '') + (r.is_closed ? '<span class="lock-mini">닫힘</span>' : '') + '</div>' +
        '<div class="room-meta">' + esc(r.category || '일상') + ' · ' + (r.member_count || 0) + '명' + (owner.nickname ? ' · ' + esc(owner.nickname) : '') + '</div>' +
        '<div class="room-preview">' + esc(r.last_message || r.description || '아직 대화가 없어요.') + '</div></div>' +
        '<div class="room-side"><span>' + esc(fmtRel(r.last_message_at || r.created_at)) + '</span></div></button>';
    }).join('') + '</div>';
  }

  // =========================================================== 대화 화면
  function chatFindProfile(id) {
    var c = App.chat;
    if (!c) return null;
    if (c.kind === 'dm') {
      var room = c.room;
      if (room) {
        if (room.user_a === id) return room.profile_a || null;
        if (room.user_b === id) return room.profile_b || null;
      }
    } else if (c.kind === 'open') {
      var msgs = c.messages || [];
      for (var i = 0; i < msgs.length; i++) if (msgs[i].author_id === id && msgs[i].author) return msgs[i].author;
    }
    if (id === App.me.id) return App.me;
    return null;
  }

  function chatHeaderInfo() {
    var c = App.chat;
    if (c.kind === 'dm') {
      var other = {};
      if (c.room) other = c.room.user_a === App.me.id ? (c.room.profile_b || {}) : (c.room.profile_a || {});
      var name = other.nickname || other.handle || '1:1 대화';
      var sub = other.handle ? '@' + other.handle : '';
      return { name: name, sub: sub, profile: other };
    }
    var room = c.room || {};
    return {
      name: room.title || '오픈채팅',
      sub: (room.category || '일상') + (room.member_count ? ' · ' + room.member_count + '명' : ''),
      profile: { nickname: room.title || '방', handle: '', id: '' }
    };
  }

  function bubbleHtml(m, c) {
    var senderId = c.kind === 'dm' ? m.sender_id : m.author_id;
    var mine = senderId === App.me.id;
    var profile = (c.kind === 'dm' ? m.sender : m.author) || chatFindProfile(senderId) || {};
    if (!profile.id && senderId) profile = Object.assign({}, profile, { id: senderId });
    var time = fmtClock(m.created_at);
    var readHtml = '';
    if (c.kind === 'dm') {
      if (mine && m.read_at) readHtml = '<span class="bubble-read">읽음</span>';
    } else if (mine) {
      var n = 0;
      (m.reads || []).forEach(function (r) { if (r.user_id !== App.me.id) n++; });
      if (n > 0) readHtml = '<span class="bubble-read">읽음 ' + n + '</span>';
    }
    var textHtml = m.is_deleted ? '<span style="opacity:.6">삭제된 메시지예요.</span>' : renderText(m.content || '');
    return '<div class="bubble-row ' + (mine ? 'me' : '') + '">' +
      (!mine && c.kind === 'open' ? '<div class="bubble-avatar">' + avatarBtn(profile || { nickname: '?' }, 'av-26') + '</div>' : '') +
      '<div class="bubble-wrap">' +
      (!mine && c.kind === 'open' ? '<button type="button" class="bubble-name bubble-name-btn" data-action="user-open" data-id="' + esc(senderId) + '">' + esc(profile.nickname || profile.handle || '알 수 없음') + '</button>' : '') +
      '<div class="bubble">' + textHtml + '</div>' +
      '<div class="bubble-meta"><span>' + esc(time) + '</span>' + readHtml + '</div></div></div>';
  }

  function chatMessagesInner() {
    var c = App.chat;
    var msgs = c.messages || [];
    if (!msgs.length) {
      return c.loading ? '<div class="empty-state"><span class="spinner"></span></div>'
        : '<div class="empty-state"><div class="empty-emoji">💬</div><b>' + (c.error ? esc(c.error) : '아직 메시지가 없어요.') + '</b>' + (c.error ? '' : '첫 메시지를 보내 보세요.') + '</div>';
    }
    return msgs.map(function (m) { return bubbleHtml(m, c); }).join('');
  }

  function chatViewHtml() {
    var c = App.chat;
    var info = chatHeaderInfo();
    var room = c.room || {};
    var adminOrOwner = App.isAdmin || (room.owner_id && room.owner_id === App.me.id);
    var needJoin = c.kind === 'open' && room.join_code_required && !adminOrOwner && !App.messages.joined[room.id];
    var subHtml;
    if (c.kind === 'open') {
      subHtml = '<span class="chat-sub"><span class="live-dot ' + (c.live ? 'on' : '') + '"></span>' + esc(info.sub) + '</span>';
    } else {
      subHtml = '<span class="chat-sub"><span class="live-dot ' + (c.live ? 'on' : '') + '"></span>' + esc(info.sub || '1:1 대화') + '</span>';
    }
    var bottom;
    if (needJoin) {
      bottom = '<form class="join-panel" data-form="join-open" style="border-top:1px solid var(--border-soft);background:var(--glass-1)">' +
        '<p>🔒 참여 코드가 있는 방이에요. 코드를 넣으면 들어갈 수 있어요.</p>' +
        '<div class="join-row"><input class="input" name="code" placeholder="참여 코드" autocomplete="off" autocapitalize="characters" spellcheck="false">' +
        '<button class="btn btn-primary">참여</button></div>' + (c.joinError ? '<p style="color:#FFB4B4">' + esc(c.joinError) + '</p>' : '') + '</form>';
    } else {
      bottom = '<form class="chat-composer" data-form="chat-send">' +
        '<input id="chat-input" class="chat-input" name="content" placeholder="메시지를 입력하세요" autocomplete="off" maxlength="1000">' +
        '<button class="send-btn" type="submit" aria-label="보내기">' + svg('send') + '</button></form>';
    }
    var headProf = info.profile || {};
    var headLink = c.kind === 'dm' && headProf.id;
    var headAvatar = headLink ? avatarBtn(headProf, 'av-34') : avatar(headProf, 'av-34');
    var headTitle = headLink
      ? '<button type="button" class="chat-title chat-title-btn" data-action="user-open" data-id="' + esc(headProf.id) + '">' + esc(info.name) + '</button>'
      : '<div class="chat-title">' + esc(info.name) + '</div>';
    return '<div class="chat-view">' +
      '<header class="chat-head"><button class="chat-back" data-action="chat-back" aria-label="뒤로">' + svg('back') + '</button>' +
      headAvatar +
      '<div class="chat-title-wrap">' + headTitle + subHtml + '</div></header>' +
      '<div class="chat-messages" id="chat-messages">' + chatMessagesInner() + '</div>' + bottom + '</div>';
  }

  function renderChatMessages() {
    var c = App.chat;
    var el = document.getElementById('chat-messages');
    if (!c || !el) return;
    el.innerHTML = chatMessagesInner();
    el.scrollTop = el.scrollHeight;
  }

  function scrollChatBottom() {
    var el = document.getElementById('chat-messages');
    if (el) el.scrollTop = el.scrollHeight;
  }

  function cleanupChat() {
    var c = App.chat;
    if (!c) return;
    if (c.poll) clearInterval(c.poll);
    if (c.unsub && c.unsub.stop) { try { c.unsub.stop(); } catch (e) { /* ignore */ } }
    App.chat = null;
  }

  // =========================================================== 알림
  function notifText(n) {
    if (n.message) return n.message;
    var actor = (n.actor && (n.actor.nickname || n.actor.handle)) || '누군가';
    var map = {
      reaction: actor + ' 님이 내 글에 공감했어요.', comment: actor + ' 님이 내 글에 댓글을 남겼어요.',
      reply: actor + ' 님이 내 댓글에 답글을 남겼어요.', follow: actor + ' 님이 나를 팔로우했어요.',
      quote: actor + ' 님이 내 글을 인용했어요.', mention: actor + ' 님이 회원님을 언급했어요.',
      badge: '새 배지를 받았어요.', notice: '새 공지가 올라왔어요.', dm: actor + ' 님이 1:1 DM을 보냈어요.',
      openchat: actor + ' 님이 오픈채팅에 메시지를 남겼어요.'
    };
    return map[n.type] || '새 소식이 있어요.';
  }

  var NOTIF_LABEL = { reaction: '공감', comment: '댓글', reply: '답글', follow: '팔로우', quote: '인용', mention: '언급', badge: '배지', notice: '공지', system: '안내', dm: '1:1 DM', openchat: '오픈채팅' };

  function viewNotifications() {
    var list = App.notifications || [];
    var body = list.length ? '<div class="notif-list">' + list.map(function (n) {
      var actor = n.actor || { nickname: '모솔', handle: '' };
      return '<div class="notif-item ' + (n.is_read ? '' : 'unread') + '" data-action="notif-open" data-id="' + esc(n.id) + '" role="button" tabindex="0">' +
        '<span class="notif-dot"></span>' + avatarBtn(actor, 'av-38') +
        '<div class="notif-main"><div class="notif-text">' + esc(notifText(n)) + '</div>' +
        '<div class="notif-meta"><span class="type-chip">' + esc(NOTIF_LABEL[n.type] || '알림') + '</span><span>' + esc(fmtRel(n.created_at)) + '</span></div></div></div>';
    }).join('') + '</div>'
      : '<div class="empty-state"><div class="empty-emoji">🔔</div><b>아직 알림이 없어요.</b>누군가 공감하거나 댓글을 남기면 여기에 모여요.</div>';
    return '<section class="tab-view notifications-view">' +
      '<header class="topbar"><div class="topbar-title">알림</div><div class="topbar-right">' +
      '<button type="button" class="btn btn-ghost btn-sm notif-read-all" data-action="notif-read-all">모두 읽음</button></div></header>' +
      '<div class="view-body">' + body + '</div></section>';
  }

  // =========================================================== 프로필 · 설정
  function inviteLink(code) {
    return location.origin + location.pathname + '?invite=' + encodeURIComponent(code);
  }

  function inviteState(inv) {
    if (inv.revoked) return { label: '회수됨', cls: 'danger' };
    if (inv.is_expired) return { label: '만료됨', cls: 'muted' };
    if ((inv.remaining !== undefined ? inv.remaining : (inv.max_uses - inv.used_count)) <= 0) return { label: '다 사용됨', cls: 'warn' };
    return { label: '사용 가능', cls: 'ok' };
  }

  function inviteItemHtml(inv) {
    var st = inviteState(inv);
    var remaining = inv.remaining !== undefined ? inv.remaining : Math.max(0, inv.max_uses - inv.used_count);
    var pct = inv.max_uses ? Math.min(100, Math.round(inv.used_count * 100 / inv.max_uses)) : 0;
    var active = st.cls === 'ok';
    return '<div class="invite-item">' +
      '<div class="invite-code-row"><span class="invite-code">' + esc(inv.code) + '</span><span class="state-pill ' + st.cls + '">' + st.label + '</span></div>' +
      '<div class="invite-item-meta"><span>' + esc(inv.created_by_name || '') + (inv.created_by_handle ? ' @' + esc(inv.created_by_handle) : '') + '</span><span>·</span>' +
      '<span>' + inv.used_count + ' / ' + inv.max_uses + ' 사용 · ' + remaining + '자리 남음</span><span>·</span>' +
      '<span>' + esc(fmtDateTime(inv.expires_at)) + '까지</span></div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '<div class="invite-item-actions">' +
      '<button class="btn btn-soft btn-sm" data-action="invite-copy" data-code="' + esc(inv.code) + '">' + svg('copy', 'sm') + '링크 복사</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="invite-share" data-code="' + esc(inv.code) + '">' + svg('share', 'sm') + '공유</button>' +
      (active ? '<button class="btn btn-danger btn-sm" data-action="invite-revoke" data-code="' + esc(inv.code) + '">회수</button>' : '') +
      '</div></div>';
  }

  function inviteSectionHtml() {
    var admin = App.isAdmin;
    var list = App.invites || [];
    var html = '<div class="section" id="invite-section"><div class="section-head"><h2>내 초대장</h2>' +
      (admin ? '<span class="pill admin">관리자 · 무제한</span>' : '<span class="pill">일반 · 1장 한도</span>') + '</div>';
    if (App.invitesError) html += '<p class="invite-note" style="color:#FFB4B4">' + esc(App.invitesError) + '</p>';
    if (admin) {
      html += '<form class="invite-form" data-form="invite-create"><div class="field-row">' +
        '<label class="field"><span>최대 사용 인원</span><input class="input" type="number" name="maxUses" min="1" max="500" value="1" inputmode="numeric"></label>' +
        '<label class="field"><span>유효 기간</span><select class="select" name="hours">' +
        '<option value="24">1일</option><option value="72">3일</option><option value="168" selected>7일</option><option value="720">30일</option><option value="2160">90일</option>' +
        '</select></label></div>' +
        '<button class="btn btn-primary btn-block" ' + (App.inviteCreating ? 'disabled' : '') + '>' + (App.inviteCreating ? '만드는 중…' : '새 초대장 만들기') + '</button></form>';
    } else if (!list.length) {
      html += '<p class="invite-note">일반 계정은 초대장을 <b>1장</b>까지 만들 수 있어요. 한 번 만든 초대장은 회수하거나 만료돼도 다시 만들 수 없어요.</p>' +
        '<button class="btn btn-primary btn-block" data-action="invite-create" ' + (App.inviteCreating ? 'disabled' : '') + '>' + (App.inviteCreating ? '만드는 중…' : '초대장 만들기 (1장 · 7일)') + '</button>';
    } else {
      html += '<p class="invite-note">일반 계정은 초대장을 1장까지 만들 수 있어요. 이미 1장을 만들어 추가 발급은 되지 않아요.</p>';
    }
    if (App.lastCreated) {
      html += '<div class="invite-created">🎉 새 초대장이 만들어졌어요! 코드 <b>' + esc(App.lastCreated.code) + '</b> — 「링크 복사」로 친구에게 보내 주세요.</div>';
    }
    if (list.length) html += '<div class="invite-list">' + list.map(inviteItemHtml).join('') + '</div>';
    html += '</div>';
    return html;
  }

  // 1.1: 차단한 계정 목록(내 프로필·설정) — mosol_blocks 에서 내가 차단한 사람들
  function blockedSectionHtml() {
    var ids = App.blockedIds || [];
    var list = App.blockedProfiles || [];
    var html = '<div class="section" id="blocked-section"><div class="section-head"><h2>차단한 계정</h2><span class="section-sub">' + ids.length + '명</span></div>';
    if (!ids.length) {
      html += '<p class="invite-note">차단한 계정이 없어요. 상대방 프로필의 「차단」 버튼으로 차단할 수 있어요.</p>';
    } else {
      html += '<div class="blocked-list">' + ids.map(function (id) {
        var p = null;
        for (var i = 0; i < list.length; i++) if (list[i].id === id) p = list[i];
        var prof = p || { id: id, nickname: '알 수 없는 계정', handle: '' };
        return '<div class="blocked-item"><button type="button" class="blocked-main" data-action="user-open" data-id="' + esc(id) + '">' + avatar(prof, 'av-38') +
          '<span class="blocked-text"><b>' + esc(prof.nickname || prof.handle || '알 수 없는 계정') + '</b><span>@' + esc(prof.handle || '') + '</span></span></button>' +
          '<button type="button" class="btn btn-soft btn-sm" data-action="block-request" data-id="' + esc(id) + '" data-unblock="1">차단 해제</button></div>';
      }).join('') + '</div>';
    }
    html += '</div>';
    return html;
  }

  function viewProfile() {
    var me = App.me || {};
    var badges = badgesFor(me);
    var activeBadge = me.active_badge || '';
    var seasonOn = window.MosolSeason && window.MosolSeason.isOn();
    var status = me.activity_status && me.activity_status !== '표시안함'
      ? '<span class="profile-status">' + (ACTIVITY_EMOJI[me.activity_status] || '') + ' ' + esc(me.activity_status) + '</span>' : '';

    var badgeHtml = badges.length
      ? '<div class="badge-grid">' + badges.map(function (b) {
        return '<button class="badge-tile ' + (b.holo ? '' : 'plain') + '" data-action="badge-open" data-key="' + esc(b.id) + '">' +
          badgeChipHtml(b, { active: activeBadge === b.ref }) + '</button>';
      }).join('') + '</div>'
      : '<p class="invite-note">아직 배지가 없어요. 첫 글을 남기면 「첫 발자국」 배지를 받아요.</p>';

    return '<section class="tab-view profile-view">' +
      '<header class="topbar"><div class="topbar-title">프로필 · 설정</div><div class="topbar-right">' +
      '<button class="icon-btn" data-action="refresh-profile" aria-label="새로고침">' + svg('refresh') + '</button></div></header>' +
      '<div class="view-body">' +
      '<div class="profile-card"><div class="profile-top">' + avatar(me, 'av-72') +
      '<div class="profile-names"><div class="profile-name-row"><span class="profile-name">' + esc(me.nickname || me.handle || '') + '</span>' +
      (me.role === 'admin' ? '<span class="admin-chip">🛡️ 관리자</span>' : '') + '</div>' +
      '<div class="profile-handle">@' + esc(me.handle || '') + ' · ' + esc(me.role === 'admin' ? '관리자' : '멤버') + '</div>' +
      (me.bio ? '<div class="profile-bio">' + esc(me.bio) + '</div>' : '') + status +
      '</div></div>' +
      '<div class="profile-actions"><button class="btn btn-soft" data-action="profile-edit-open">프로필 수정</button>' +
      '<button class="btn btn-ghost" data-action="tab" data-tab="feed">피드 보기</button></div></div>' +

      '<div class="section"><div class="section-head"><h2>내 배지</h2><span class="section-sub">' + badges.length + '개 · 누르면 설명</span></div>' + badgeHtml + '</div>' +

      inviteSectionHtml() +

      blockedSectionHtml() +

      '<div class="section"><div class="section-head"><h2>설정</h2></div>' +
      '<div class="settings-group">' +
      '<label class="setting-row"><span class="setting-ico">🎄</span>' +
      '<span class="setting-text"><span class="setting-title">겨울 · 크리스마스 테마</span><span class="setting-sub">MOIRE 2.24.0 SnowNightColors · 눈 내리기 · 전구 장식 (기본 OFF)</span></span>' +
      '<span class="switch"><input type="checkbox" data-toggle="season" ' + (seasonOn ? 'checked' : '') + '><span class="track"></span><span class="thumb"></span></span></label>' +
      '<div class="setting-row"><span class="setting-ico">' + svg('mail', 'sm') + '</span><span class="setting-text"><span class="setting-title">계정</span><span class="setting-sub">' + esc(App.store.getUserEmail ? App.store.getUserEmail() : '') + '</span></span>' +
      '<span class="setting-value">' + esc(CFG.WEB_VERSION ? '웹 v' + CFG.WEB_VERSION : '') + '</span></div>' +
      '<div class="setting-row"><span class="setting-ico">' + svg('lock', 'sm') + '</span><span class="setting-text"><span class="setting-title">초대장 입장</span><span class="setting-sub">' + (me.web_invited_at ? '초대받은 계정이에요' : '초대 확인 필요') + '</span></span>' +
      '<span class="pill ok">허용됨</span></div>' +
      '<button class="setting-row" data-action="logout"><span class="setting-ico" style="color:#FFB4B4">' + svg('exit', 'sm') + '</span>' +
      '<span class="setting-text"><span class="setting-title" style="color:#FFB4B4">로그아웃</span><span class="setting-sub">' + esc(me.handle ? '@' + me.handle : '') + ' 계정에서 나가기</span></span></button>' +
      '</div></div>' +

      '<p class="section-sub" style="text-align:center;padding:4px 0 20px">MOSOL 웹 ' + esc(CFG.WEB_VERSION || '1.0') + ' · MOIRE BROWSER ' + esc(CFG.MOIRE_COMPAT || '2.25.0') + ' 연동</p>' +
      '</div></section>';
  }

  // =========================================================== 하단 도크 · 앱 껍데기
  // 1.1: 떠 있는 알약 도크 — 활성 탭 뒤의 반투명 알약(indicator)이 미끄러져 옮겨간다.
  // 도크는 #nav-root 에 한 번만 그리고, 탭이 바뀔 때는 DOM 을 다시 만들지 않고
  // active 클래스와 indicator 의 transform 만 바꿔 CSS transition 이 끊기지 않게 한다.
  var NAV_TABS = ['feed', 'messages', 'notifications', 'profile'];
  function bottomNavHtml() {
    var unread = unreadCount();
    var idx = NAV_TABS.indexOf(App.tab); if (idx < 0) idx = 0;
    function item(tab, icon, label) {
      var on = App.tab === tab;
      return '<button type="button" class="nav-item ' + (on ? 'on' : '') + '" data-action="tab" data-tab="' + tab + '">' +
        '<span class="nav-ico">' + svg(icon) + (tab === 'notifications' && unread ? '<span class="nav-badge">' + (unread > 99 ? '99+' : unread) + '</span>' : '') + '</span>' +
        '<span>' + label + '</span></button>';
    }
    return '<nav class="bottom-nav glass-strong" aria-label="하단 메뉴">' +
      '<div class="nav-track">' +
      '<span class="nav-indicator" aria-hidden="true" style="transform:translateX(' + (idx * 100) + '%)"></span>' +
      item('feed', 'home', '피드') + item('messages', 'chat', '메시지') + item('notifications', 'bell', '알림') + item('profile', 'user', '프로필') +
      '</div></nav>';
  }

  function updateNavBadge(nav) {
    var unread = unreadCount();
    var ico = nav.querySelector('.nav-item[data-tab="notifications"] .nav-ico');
    if (!ico) return;
    var badge = ico.querySelector('.nav-badge');
    if (unread && !badge) ico.insertAdjacentHTML('beforeend', '<span class="nav-badge">' + (unread > 99 ? '99+' : unread) + '</span>');
    else if (!unread && badge) badge.remove();
    else if (unread && badge) badge.textContent = unread > 99 ? '99+' : unread;
  }

  function renderNav() {
    var root = document.getElementById('nav-root');
    if (!root) return;
    var show = App.screen === 'app' && !App.chat && !App.userProfile;
    if (!show) { root.style.display = 'none'; return; }
    root.style.display = '';
    var nav = root.querySelector('.bottom-nav');
    if (!nav) {
      root.innerHTML = bottomNavHtml();
      return;
    }
    var idx = NAV_TABS.indexOf(App.tab); if (idx < 0) idx = 0;
    var items = nav.querySelectorAll('.nav-item');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('on', items[i].getAttribute('data-tab') === App.tab);
    }
    var ind = nav.querySelector('.nav-indicator');
    if (ind) ind.style.transform = 'translateX(' + (idx * 100) + '%)';
    updateNavBadge(nav);
  }

  function installBannerHtml() {
    return '<div class="install-banner" role="status"><span class="install-ico">⬆️</span>' +
      '<div class="install-text"><b>홈 화면에 추가하면 앱처럼 열려요</b><span>사파리 아래 공유 버튼 → 「홈 화면에 추가」 → 「추가」를 눌러 주세요.</span></div>' +
      '<button class="install-close" data-action="install-close" aria-label="닫기">' + svg('close', 'sm') + '</button></div>';
  }

  function viewAppShell() {
    var body;
    if (App.userProfile) body = viewUserProfile();
    else if (App.chat) body = chatViewHtml();
    else if (App.tab === 'messages') body = viewMessages();
    else if (App.tab === 'notifications') body = viewNotifications();
    else if (App.tab === 'profile') body = viewProfile();
    else body = viewFeed();
    var sub = App.chat || App.userProfile;
    var fab = (!sub && App.tab === 'feed' && !App.installBanner) ? '<button class="fab" data-action="open-write" aria-label="글쓰기">' + svg('pen') + '</button>' : '';
    var banner = (!sub && App.installBanner) ? installBannerHtml() : '';
    return '<div class="phone">' + body + fab + banner + '</div>';
  }

  // =========================================================== 상대방 프로필 (1.1)
  function viewUserProfile() {
    var up = App.userProfile;
    if (!up) return '';
    var p = up.profile || {};
    var uid = p.id || up.id;
    var blocked = isBlocked(uid);
    var following = isFollowing(uid);
    var statusText = p.activity_status && p.activity_status !== '표시안함'
      ? '<span class="profile-status">' + (ACTIVITY_EMOJI[p.activity_status] || '') + ' ' + esc(p.activity_status) + '</span>' : '';
    var badges = badgesFor(p);
    var badgeHtml = badges.length
      ? '<div class="section"><div class="section-head"><h2>배지</h2><span class="section-sub">' + badges.length + '개</span></div><div class="badge-grid">' +
        badges.map(function (b) {
          return '<span class="badge-tile ' + (b.holo ? '' : 'plain') + '">' + badgeChipHtml(b, { active: p.active_badge === b.ref }) + '</span>';
        }).join('') + '</div></div>'
      : '';
    var postCount = (up.loading && !up.posts.length) ? '–' : up.posts.length;
    var followerCount = (up.followerCount === null || up.followerCount === undefined) ? '–' : up.followerCount;
    var followingCount = (up.followingCount === null || up.followingCount === undefined) ? '–' : up.followingCount;
    var actionHtml;
    if (blocked) {
      actionHtml = '<button type="button" class="btn btn-danger" data-action="block-request" data-id="' + esc(uid) + '" data-unblock="1">차단 해제</button>';
    } else {
      actionHtml = '<button type="button" class="btn ' + (following ? 'btn-ghost' : 'btn-primary') + ' follow-btn" data-action="follow-toggle" data-id="' + esc(uid) + '" ' + (up.busyFollow ? 'disabled' : '') + '>' + (following ? '팔로잉' : '팔로우') + '</button>' +
        '<button type="button" class="btn btn-soft" data-action="dm-start" data-id="' + esc(uid) + '">메시지</button>' +
        '<button type="button" class="btn btn-danger" data-action="block-request" data-id="' + esc(uid) + '">차단</button>';
    }
    var postsHtml;
    if (blocked) {
      postsHtml = '<div class="empty-state"><div class="empty-emoji">🚫</div><b>차단한 계정이에요.</b>차단을 풀면 서로의 글이 다시 보여요.</div>';
    } else if (up.loading && !up.posts.length) {
      postsHtml = '<div class="empty-state"><span class="spinner"></span></div>';
    } else if (up.error) {
      postsHtml = '<div class="empty-state"><div class="empty-emoji">⚠️</div><b>' + esc(up.error) + '</b><button class="btn btn-soft btn-sm" data-action="user-profile-refresh">다시 불러오기</button></div>';
    } else if (!up.posts.length) {
      postsHtml = '<div class="empty-state"><div class="empty-emoji">🌱</div><b>아직 게시물이 없어요.</b></div>';
    } else {
      postsHtml = up.posts.map(postCardHtml).join('');
    }
    return '<section class="tab-view user-profile-view">' +
      '<header class="topbar user-profile-topbar"><button type="button" class="icon-btn" data-action="user-profile-back" aria-label="뒤로">' + svg('back') + '</button>' +
      '<div class="topbar-title">프로필</div><div class="topbar-right">' +
      '<button type="button" class="icon-btn" data-action="user-profile-refresh" aria-label="새로고침">' + svg('refresh') + '</button></div></header>' +
      '<div class="view-body">' +
      '<div class="profile-card"><div class="profile-top">' + avatar(p, 'av-72') +
      '<div class="profile-names"><div class="profile-name-row"><span class="profile-name">' + esc(p.nickname || p.handle || '알 수 없음') + '</span>' +
      (p.role === 'admin' ? '<span class="admin-chip">🛡️ 관리자</span>' : '') + '</div>' +
      '<div class="profile-handle">@' + esc(p.handle || '') + '</div>' +
      (p.bio ? '<div class="profile-bio">' + esc(p.bio) + '</div>' : '') + statusText +
      '</div></div>' +
      '<div class="profile-stats">' +
      '<div class="pstat"><b>' + postCount + '</b><span>게시물</span></div>' +
      '<div class="pstat"><b>' + followerCount + '</b><span>팔로워</span></div>' +
      '<div class="pstat"><b>' + followingCount + '</b><span>팔로잉</span></div>' +
      '</div>' +
      '<div class="profile-actions">' + actionHtml + '</div>' +
      '</div>' +
      badgeHtml +
      '<div class="section"><div class="section-head"><h2>작성한 게시물</h2><span class="section-sub">' + (blocked ? '' : up.posts.length + '개') + '</span></div>' + postsHtml + '</div>' +
      '</div></section>';
  }

  // =========================================================== 입장 화면들
  function viewBoot() {
    return '<div class="screen"><div class="boot-screen"><img class="boot-logo" src="icons/icon-192.png" alt="MOSOL"><span>모솔을 여는 중…</span></div></div>';
  }

  function viewSetup() {
    return '<div class="screen setup-screen"><div class="setup-card"><h1>SQL 한 번만 먼저 실행해 주세요</h1>' +
      '모솔 웹 초대장 기능은 Supabase 에 새 표(<code>mosol_invites</code>)와 컬럼(<code>web_invited_at</code>, <code>invited_by</code>)이 필요해요.' +
      '<ol><li>Supabase 대시보드 › SQL Editor 를 엽니다.</li><li><code>mosol-web/supabase-mosol-web-invites.sql</code> 전체를 붙여 넣고 <b>Run</b> 합니다.</li><li>이 화면을 새로고침합니다.</li></ol>' +
      '</div><button class="btn btn-primary btn-lg btn-block" data-action="reload">새로고침</button></div>';
  }

  function viewInvite() {
    var p = App.invitePreview;
    var code = App.pendingInvite || '';
    if (App.inviteLoading || (!p && !App.inviteError)) {
      return '<div class="screen invite-screen"><div class="boot-screen"><span class="spinner"></span><span>초대장을 확인하는 중…</span></div></div>';
    }
    if (!p) {
      return '<div class="screen invite-screen"><div class="invite-card"><div class="invite-kicker">MOIRE SOCIAL · 초대장</div>' +
        '<h1 class="invite-title">초대장을 확인하지 못했어요</h1>' +
        '<p class="invite-sub">' + esc(App.inviteError || '잠시 뒤 다시 시도해 주세요.') + '</p>' +
        '<button class="btn btn-primary btn-lg btn-block" data-action="invite-to-lock">초대 코드 직접 입력하기</button></div></div>';
    }
    var valid = !!p.valid;
    var inviter = p.inviter_name || '모솔 친구';
    var handle = p.inviter_handle ? '@' + p.inviter_handle : '';
    var reason = valid ? '' : (INVITE_REASON_TEXT[p.reason] || '사용할 수 없는 초대장이에요.');
    var remaining = p.remaining !== undefined ? p.remaining : Math.max(0, (p.max_uses || 1) - (p.used_count || 0));
    var meta = '';
    if (p.max_uses !== undefined) {
      meta = '<div class="invite-meta"><div><span>남은 자리</span><b>' + remaining + ' / ' + (p.max_uses || 1) + '</b></div>' +
        '<div><span>유효기간</span><b>' + esc(fmtDateTime(p.expires_at)) + '까지</b></div></div>';
    }
    var statusBox = '';
    if (App.inviteError) statusBox = '<div class="invite-status bad">' + esc(App.inviteError) + '</div>';
    else if (!valid) statusBox = '<div class="invite-status bad">' + esc(reason) + '</div>';
    else statusBox = '<div class="invite-status ok">초대장이 유효해요. 수락하면 계정을 만들거나 로그인한 뒤 바로 입장해요.</div>';
    var primary = valid
      ? '<button class="btn btn-primary btn-lg btn-block" data-action="accept-invite" ' + (App.inviteBusy ? 'disabled' : '') + '>' + (App.inviteBusy ? '입장하는 중…' : '초대 수락하고 시작') + '</button>'
      : '<button class="btn btn-primary btn-lg btn-block" data-action="invite-to-lock">새 초대 코드 입력하기</button>';
    return '<div class="screen invite-screen">' +
      '<div class="invite-emblem"><img src="icons/icon-192.png" alt="MOSOL"></div>' +
      '<div class="invite-card">' +
      '<div class="invite-kicker">MOIRE SOCIAL · INVITATION</div>' +
      '<div class="invite-avatar-row">' + avatar({ nickname: inviter, handle: p.inviter_handle, id: p.inviter_handle || inviter, avatar_url: p.inviter_avatar }, 'av-30') + '<span>초대한 사람</span></div>' +
      '<h1 class="invite-title"><b>' + esc(inviter) + '</b>님이<br>모솔에 초대했어요</h1>' +
      '<p class="invite-sub">친구들과 노는 작은 광장, 모솔에 함께해요.<br>' + (handle ? esc(handle) + ' · ' : '') + 'MOIRE SOCIAL</p>' +
      '<div class="invite-code-box"><span class="invite-code-label">초대 코드</span><strong>' + esc(code) + '</strong></div>' +
      meta + statusBox + primary +
      (valid ? '<div style="margin-top:12px"><button class="invite-link-btn" data-action="invite-to-lock">다른 초대 코드 입력하기</button></div>' : '') +
      '</div>' +
      '<div class="invite-foot">초대장은 받은 분만 사용할 수 있고, 남은 자리가 없으면 닫혀요.<br>입장 후 사파리 「홈 화면에 추가」로 앱처럼 열 수 있어요.</div>' +
      '</div>';
  }

  function viewLock() {
    var signedIn = App.store.hasSession() && App.me;
    var note = '';
    if (signedIn) {
      note = '<div class="signed-in-note">지금 <b>@' + esc(App.me.handle || '') + '</b> 계정으로 로그인되어 있어요.<br>이 계정은 아직 웹 초대를 받지 않았어요. 초대 코드를 넣으면 바로 입장돼요.</div>';
    }
    return '<div class="screen lock-screen">' +
      '<div class="lock-emblem">' + svg('lock', 'lg') + '</div>' +
      '<h1 class="lock-title">초대장이 필요해요</h1>' +
      '<p class="lock-sub">모솔 웹은 초대받은 분만 들어올 수 있어요.<br>받으신 6자리 코드를 넣어 주세요.</p>' +
      note +
      '<form class="lock-form" data-form="lock">' +
      '<input class="code-input" name="code" maxlength="8" placeholder="ABC123" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="초대 코드 6자리">' +
      '<div class="lock-error">' + esc(App.lockError || '') + '</div>' +
      '<button class="btn btn-primary btn-lg btn-block" ' + (App.lockBusy ? 'disabled' : '') + '>' + (App.lockBusy ? '확인 중…' : '초대 코드 넣기') + '</button>' +
      '</form>' +
      '<div class="lock-divider"><span>또는</span></div>' +
      '<button class="btn btn-ghost btn-lg btn-block" data-action="lock-login">' + (signedIn ? '다른 계정으로 로그인' : '기존 계정으로 로그인') + '</button>' +
      (signedIn ? '<button class="invite-link-btn" style="margin-top:14px" data-action="lock-logout">로그아웃</button>' : '') +
      (App.demo ? '<div class="demo-hint">데모 모드예요. <code>DEMO25</code> 를 넣으면 초대 카드로, 아무 코드나 넣으면 잠금 안내를 볼 수 있어요.</div>' : '') +
      '</div>';
  }

  function viewAuth() {
    var signup = App.authMode === 'signup';
    var hasInvite = !!App.pendingInvite;
    return '<div class="screen auth-screen">' +
      '<button class="back-btn" data-action="auth-back" aria-label="뒤로">' + svg('back') + '</button>' +
      '<div class="auth-card glass">' +
      '<img class="auth-logo" src="icons/icon-192.png" alt="MOSOL">' +
      '<h1 class="auth-title">' + (signup ? '모솔 시작하기' : '모솔 로그인') + '</h1>' +
      '<p class="auth-sub">' + (hasInvite ? '초대장이 확인됐어요. ' + (signup ? '계정을 만들면 바로 입장해요.' : '로그인하면 초대가 적용돼요.') : 'MOIRE 계정(이메일)으로 로그인해요.') + '</p>' +
      '<div class="segmented"><button class="seg-btn ' + (signup ? 'on' : '') + '" data-action="auth-mode" data-mode="signup">회원가입</button>' +
      '<button class="seg-btn ' + (!signup ? 'on' : '') + '" data-action="auth-mode" data-mode="login">로그인</button></div>' +
      '<form class="auth-form" data-form="auth">' +
      '<label>이메일<input class="input" type="email" name="email" inputmode="email" autocomplete="email" placeholder="you@example.com" value="' + esc(App.drafts.authEmail || (App.demo ? 'demo@mosol.app' : '')) + '"></label>' +
      '<label>비밀번호<input class="input" type="password" name="password" autocomplete="' + (signup ? 'new-password' : 'current-password') + '" placeholder="6자 이상" value="' + (App.demo ? 'demo1234' : '') + '"></label>' +
      (signup ? '<label>닉네임 (선택)<input class="input" name="nickname" maxlength="20" placeholder="예: 한울" value="' + (App.demo ? '한울' : '') + '"></label>' +
        '<label>아이디 (선택)<input class="input" name="handle" maxlength="20" placeholder="영문 소문자·숫자·_ 3~20자" autocapitalize="none" value="' + (App.demo ? 'hanul' : '') + '"></label>' : '') +
      '<button class="btn btn-primary btn-lg btn-block" style="margin-top:6px" ' + (App.authBusy ? 'disabled' : '') + '>' +
      (App.authBusy ? '잠시만요…' : (signup ? (hasInvite ? '가입하고 초대 수락' : '가입하기') : '로그인')) + '</button>' +
      '</form>' +
      '<div class="auth-error">' + esc(App.authError || '') + '</div>' +
      (App.demo ? '<div class="demo-hint">데모 모드예요. 아무 이메일·비밀번호나 넣으면 돼요(이미 채워져 있어요).</div>'
        : '<div class="auth-hint">MOIRE BROWSER 앱에서 쓰는 계정과 같은 계정이에요.</div>') +
      '</div></div>';
  }

  // =========================================================== 시트 · 스토리뷰어 · 라이트박스
  function sheetShell(title, inner, opts) {
    opts = opts || {};
    return '<div class="sheet ' + (opts.tall ? 'tall' : '') + '" role="dialog" aria-label="' + esc(title) + '">' +
      '<div class="sheet-handle"></div>' + inner + '</div>';
  }

  function writeSheetHtml() {
    var s = App.sheet;
    var files = s.files || [];
    var preview = files.length ? '<div class="media-preview">' + files.map(function (f, i) {
      return '<div class="preview-item"><img src="' + f.url + '" alt="첨부 사진"><button type="button" data-action="write-remove-file" data-i="' + i + '" aria-label="사진 빼기">×</button></div>';
    }).join('') + '</div>' : '';
    var inner = '<form data-form="write" style="display:flex;flex-direction:column;flex:1;min-height:0">' +
      '<div class="sheet-head"><div class="sheet-title">새 글</div><button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sheet-body">' +
      '<div class="writer-row">' + avatar(App.me, 'av-34') + '<div><div class="post-name">' + esc(App.me.nickname || App.me.handle) + '</div><div class="post-handle">@' + esc(App.me.handle || '') + '</div></div></div>' +
      '<textarea id="write-content" class="write-textarea" data-input="write-content" maxlength="2000" placeholder="무슨 생각을 하고 있어?">' + esc(App.drafts.write || '') + '</textarea>' +
      preview +
      '<div class="write-tools"><label class="file-pick">' + svg('image', 'sm') + '사진 추가<input type="file" accept="image/*" multiple data-file="write"></label>' +
      '<span class="section-sub">' + files.length + ' / 4장</span></div>' +
      '<div class="chip-row">' + POST_CATEGORIES.map(function (c) {
        return '<button type="button" class="chip ' + (s.category === c ? 'on' : '') + '" data-action="write-category" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('') + '</div>' +
      '</div>' +
      '<div class="sheet-foot"><button class="btn btn-primary btn-lg btn-block" ' + (s.busy ? 'disabled' : '') + '>' + (s.busy ? '올리는 중…' : '올리기') + '</button></div>' +
      '</form>';
    return sheetShell('새 글', inner, { tall: true });
  }

  function commentItemHtml(c) {
    var a = c.author || { nickname: '알 수 없음', handle: '', id: c.author_id };
    var aid = a.id || c.author_id || '';
    var mine = c.author_id === App.me.id || App.isAdmin;
    var badges = authorBadgesHtml(a, 1);
    return '<div class="comment-item ' + (c.parent_id ? 'reply' : '') + '">' + avatarBtn(Object.assign({ id: aid }, a), 'av-30') +
      '<div class="comment-main"><div class="comment-meta"><button type="button" class="author-link comment-author" data-action="user-open" data-id="' + esc(aid) + '">' + esc(a.nickname || a.handle || '알 수 없음') + '</button>' +
      '<button type="button" class="author-handle" data-action="user-open" data-id="' + esc(aid) + '">@' + esc(a.handle || '') + '</button>' + badges +
      '<span>' + esc(fmtRel(c.created_at)) + '</span>' + (c.is_pinned ? '<span class="pinned-chip">📌 고정</span>' : '') + '</div>' +
      '<div class="comment-body">' + renderText(c.content || '') + '</div>' +
      '<div class="comment-actions">' + (c.parent_id ? '' : '<button data-action="comment-reply" data-id="' + esc(c.id) + '" data-name="' + esc(a.nickname || a.handle || '') + '">답글 달기</button>') +
      (mine ? '<button data-action="comment-delete" data-id="' + esc(c.id) + '">삭제</button>' : '') + '</div></div></div>';
  }

  function commentsSheetHtml() {
    var s = App.sheet;
    var post = findPost(s.postId);
    var list = (s.comments || []).filter(function (c) { return !isBlocked(c.author_id || (c.author && c.author.id)); });
    var body = s.loading ? '<div class="empty-state"><span class="spinner"></span></div>'
      : (list.length ? '<div class="comment-list">' + list.map(commentItemHtml).join('') + '</div>'
        : '<div class="empty-state"><div class="empty-emoji">💬</div><b>아직 댓글이 없어요.</b>첫 댓글을 남겨 보세요.</div>');
    var preview = post ? '<div class="sheet-post-mini"><b>' + esc((post.author && (post.author.nickname || post.author.handle)) || '') + '</b> · ' + esc(String(post.content || '').replace(/\[repost\][\s\S]*?\[\/repost\]\s*/g, '').slice(0, 80)) + '</div>' : '';
    var inner = '<div class="sheet-head"><div class="sheet-title">댓글' + (list.length ? ' ' + list.length : '') + '</div>' +
      '<button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sheet-body">' + preview + body + '</div>' +
      '<form class="sheet-foot" data-form="comment">' +
      (s.replyTo ? '<div class="reply-banner"><span>↪ ' + esc(s.replyTo.name) + ' 님에게 답글</span><button type="button" data-action="comment-reply-cancel">취소</button></div>' : '') +
      '<div class="comment-compose">' + avatar(App.me, 'av-30') +
      '<input class="chat-input" name="content" data-input="comment-text" maxlength="500" placeholder="댓글을 남겨 보세요" autocomplete="off">' +
      '<button class="send-btn" type="submit" aria-label="댓글 보내기">' + svg('send') + '</button></div></form>';
    return sheetShell('댓글', inner, { tall: true });
  }

  function repostSheetHtml() {
    var post = App.sheet.post;
    if (!post) return '';
    var a = post.author || {};
    var quote = { author_name: a.nickname || a.handle || '', author_handle: a.handle || '', author_avatar: a.avatar_url || '', post_id: post.id, created_at: Date.parse(post.created_at) || Date.now(), content: String(post.content || '').replace(/\[repost\][\s\S]*?\[\/repost\]\s*/g, '').slice(0, 400), images: (post.media_urls || []).slice(0, 4) };
    var inner = '<form data-form="repost" style="display:flex;flex-direction:column;flex:1;min-height:0">' +
      '<div class="sheet-head"><div class="sheet-title">리포스트</div><button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sheet-body"><textarea class="write-textarea" style="min-height:90px" name="comment" data-input="repost-text" maxlength="1000" placeholder="덧붙일 말이 있으면 적어 주세요 (선택)">' + esc(App.drafts.repost || '') + '</textarea>' +
      quoteCardHtml(quote) + '</div>' +
      '<div class="sheet-foot"><button class="btn btn-primary btn-lg btn-block" ' + (App.sheet.busy ? 'disabled' : '') + '>' + (App.sheet.busy ? '올리는 중…' : '리포스트') + '</button></div></form>';
    return sheetShell('리포스트', inner);
  }

  function storyAddSheetHtml() {
    var s = App.sheet;
    var preview = s.file ? '<div class="story-add-preview"><img src="' + s.previewUrl + '" alt="스토리 미리보기"></div>' : '';
    var inner = '<form data-form="story-add" style="display:flex;flex-direction:column;flex:1;min-height:0">' +
      '<div class="sheet-head"><div class="sheet-title">스토리 올리기</div><button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sheet-body">' + preview +
      '<label class="file-pick" style="width:100%;justify-content:center;padding:16px">' + svg('image', 'sm') + (s.file ? '사진 바꾸기' : '사진 고르기') + '<input type="file" accept="image/*" data-file="story"></label>' +
      '<div class="field-line" style="margin-top:12px"><span>캡션 (선택)</span><input class="input" name="caption" maxlength="100" placeholder="오늘의 한 줄" value="' + esc(s.caption || '') + '"></div>' +
      '<p class="invite-note" style="margin-top:10px">스토리는 24시간 뒤에 자동으로 사라져요.</p></div>' +
      '<div class="sheet-foot"><button class="btn btn-primary btn-lg btn-block" ' + (s.busy || !s.file ? 'disabled' : '') + '>' + (s.busy ? '올리는 중…' : '스토리 올리기') + '</button></div></form>';
    return sheetShell('스토리', inner);
  }

  function profileEditSheetHtml() {
    var me = App.me || {};
    var inner = '<form data-form="profile-edit" style="display:flex;flex-direction:column;flex:1;min-height:0">' +
      '<div class="sheet-head"><div class="sheet-title">프로필 수정</div><button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sheet-body"><div class="profile-edit">' +
      '<div class="avatar-edit">' + avatar(me, 'av-56') +
      '<label class="file-pick">' + svg('image', 'sm') + '프로필 사진 바꾸기<input type="file" accept="image/*" data-file="avatar"></label></div>' +
      '<label class="field-line"><span>닉네임</span><input class="input" name="nickname" maxlength="20" value="' + esc(me.nickname || '') + '"></label>' +
      '<label class="field-line"><span>아이디 (@)</span><input class="input" name="handle" maxlength="20" autocapitalize="none" value="' + esc(me.handle || '') + '"></label>' +
      '<label class="field-line"><span>상태 메시지</span><input class="input" name="bio" maxlength="80" value="' + esc(me.bio || '') + '"></label>' +
      '<label class="field-line"><span>활동 상태</span><select class="select" name="activity_status">' + ACTIVITY_STATUSES.map(function (st) {
        return '<option value="' + esc(st) + '" ' + (me.activity_status === st ? 'selected' : '') + '>' + (ACTIVITY_EMOJI[st] ? ACTIVITY_EMOJI[st] + ' ' : '') + esc(st) + '</option>';
      }).join('') + '</select></label>' +
      '</div></div>' +
      '<div class="sheet-foot"><button class="btn btn-primary btn-lg btn-block" ' + (App.sheet.busy ? 'disabled' : '') + '>' + (App.sheet.busy ? '저장하는 중…' : '저장') + '</button></div></form>';
    return sheetShell('프로필 수정', inner, { tall: true });
  }

  function badgeSheetHtml() {
    var s = App.sheet;
    var b = s.badge;
    if (!b) return '';
    var active = App.me.active_badge === b.ref;
    var inner = '<div class="sheet-head"><div class="sheet-title">배지</div><button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sheet-body"><div class="badge-detail">' +
      badgeChipHtml(b, { active: active }) +
      '<p>' + esc(b.description || '설명이 없어요.') + '</p>' +
      '<span class="pill ' + (b.auto ? '' : 'admin') + '">' + (b.auto ? '자동 배지' : '관리자 배지') + (b.holo ? ' · 홀로그램 ' + holoLabel(b.holo) : '') + '</span>' +
      '</div></div>' +
      '<div class="sheet-foot"><button class="btn ' + (active ? 'btn-ghost' : 'btn-primary') + ' btn-lg btn-block" data-action="set-active-badge" data-ref="' + esc(active ? '' : b.ref) + '">' +
      (active ? '대표 배지 해제' : '대표 배지로 설정') + '</button></div>';
    return sheetShell('배지', inner);
  }

  function holoLabel(spec) {
    var names = { wave: '파형', sweep: '스윕', pulse: '펄스' };
    return (spec.label || '커스텀') + ' · ' + (names[spec.pattern] || spec.pattern);
  }

  function newDmSheetHtml() {
    var s = App.sheet;
    var list = (s.profiles || []).filter(function (p) { return p.id !== App.me.id; });
    var body = s.loading ? '<div class="empty-state"><span class="spinner"></span></div>'
      : (list.length ? '<div class="room-list">' + list.map(function (p) {
        return '<button class="room-item" data-action="dm-start" data-id="' + esc(p.id) + '">' + avatar(p, 'av-44') +
          '<div class="room-info"><div class="room-title">' + esc(p.nickname || p.handle) + '</div><div class="room-meta">@' + esc(p.handle || '') + (p.bio ? ' · ' + esc(p.bio.slice(0, 30)) : '') + '</div></div></button>';
      }).join('') + '</div>' : '<div class="empty-state">프로필이 없어요.</div>');
    var inner = '<div class="sheet-head"><div class="sheet-title">새 1:1 대화</div><button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sheet-body">' + body + '</div>';
    return sheetShell('새 대화', inner, { tall: true });
  }

  function newRoomSheetHtml() {
    var inner = '<form data-form="room-new" style="display:flex;flex-direction:column;flex:1;min-height:0">' +
      '<div class="sheet-head"><div class="sheet-title">오픈채팅방 만들기</div><button type="button" class="sheet-close" data-action="sheet-close" aria-label="닫기">' + svg('close') + '</button></div>' +
      '<div class="sheet-body"><div class="profile-edit">' +
      '<label class="field-line"><span>방 제목 (1~30자)</span><input class="input" name="title" maxlength="30" placeholder="예: 겨울 밤 수다방" required></label>' +
      '<label class="field-line"><span>설명 (선택)</span><input class="input" name="description" maxlength="200" placeholder="어떤 방인지 한 줄로"></label>' +
      '<label class="field-line"><span>카테고리</span><select class="select" name="category">' + OPEN_CATEGORIES.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field-line"><span>참여 코드 (선택 · 16자 이내)</span><input class="input" name="code" maxlength="16" placeholder="비워 두면 누구나 참여" autocomplete="off"></label>' +
      '</div></div>' +
      '<div class="sheet-foot"><button class="btn btn-primary btn-lg btn-block" ' + (App.sheet.busy ? 'disabled' : '') + '>' + (App.sheet.busy ? '만드는 중…' : '방 만들기') + '</button></div></form>';
    return sheetShell('새 오픈채팅방', inner, { tall: true });
  }

  function lightboxHtml() {
    return '<div class="lightbox" data-action="lightbox-close"><img src="' + esc(App.lightbox) + '" alt="사진 크게 보기">' +
      '<button class="lightbox-close" data-action="lightbox-close" aria-label="닫기">' + svg('close') + '</button></div>';
  }

  // 1.1: 차단 확인 모달 — 되돌리기 어려운 차단을 한 번 더 물어본다.
  function modalHtml() {
    var m = App.modal;
    if (!m || m.type !== 'block') return '';
    var name = esc(m.name || '이 사람');
    var title, text, confirmLabel, confirmCls;
    if (m.unblock) {
      title = '차단을 풀까요?';
      text = name + ' 님과 다시 서로의 글과 댓글이 보여요.';
      confirmLabel = '차단 풀기';
      confirmCls = 'btn-primary';
    } else {
      title = '이 사람을 차단할까요?';
      text = name + ' 님과 서로의 글·댓글이 보이지 않고 팔로우도 끊겨요.';
      confirmLabel = '차단';
      confirmCls = 'btn-danger';
    }
    return '<div class="backdrop modal-backdrop" data-action="modal-close"></div>' +
      '<div class="modal" role="alertdialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="modal-title">' + esc(title) + '</div>' +
      '<div class="modal-text">' + text + '</div>' +
      '<div class="modal-actions">' +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn ' + confirmCls + '" data-action="block-confirm" ' + (m.busy ? 'disabled' : '') + '>' + (m.busy ? '처리 중…' : confirmLabel) + '</button>' +
      '</div></div>';
  }

  function renderSheet() {
    var root = document.getElementById('sheet-root');
    if (!root) return;
    if (App.modal) { root.innerHTML = modalHtml(); return; }
    if (App.stories.viewer) { root.innerHTML = storyViewerHtml(); return; }
    if (App.lightbox) { root.innerHTML = lightboxHtml(); return; }
    var s = App.sheet;
    if (!s) { root.innerHTML = ''; return; }
    var html = '';
    if (s.type === 'write') html = writeSheetHtml();
    else if (s.type === 'comments') html = commentsSheetHtml();
    else if (s.type === 'repost') html = repostSheetHtml();
    else if (s.type === 'story-add') html = storyAddSheetHtml();
    else if (s.type === 'profile-edit') html = profileEditSheetHtml();
    else if (s.type === 'badge') html = badgeSheetHtml();
    else if (s.type === 'new-dm') html = newDmSheetHtml();
    else if (s.type === 'new-room') html = newRoomSheetHtml();
    root.innerHTML = '<div class="backdrop" data-action="sheet-close"></div>' + html;
  }

  function render() {
    var root = document.getElementById('screen-root');
    if (!root) return;
    var html = '';
    if (App.screen === 'boot') html = viewBoot();
    else if (App.screen === 'setup') html = viewSetup();
    else if (App.screen === 'invite') html = viewInvite();
    else if (App.screen === 'auth') html = viewAuth();
    else if (App.screen === 'lock') html = viewLock();
    else if (App.screen === 'app') html = viewAppShell();
    root.innerHTML = html;
    renderNav();
    renderSheet();
    if (App.screen === 'app' && App.chat) scrollChatBottom();
  }

  // =========================================================== 토스트
  function toast(msg, kind) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast' + (kind === 'error' ? ' error' : '');
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3000);
  }

  // =========================================================== 데이터 불러오기
  async function loadFeed(silent) {
    if (!silent) { App.feed.loading = true; App.feed.error = ''; if (App.screen === 'app' && App.tab === 'feed' && !App.chat) render(); }
    try {
      var posts = await App.store.fetchFeed();
      App.feed.posts = posts || [];
      App.feed.loaded = true;
      App.feed.error = '';
      var ids = [];
      App.feed.posts.forEach(function (p) { if (p.author_id) ids.push(p.author_id); });
      if (App.me) ids.push(App.me.id);
      ids = ids.filter(function (v, i, a) { return a.indexOf(v) === i; });
      try {
        var res = await Promise.all([App.store.loadBadgeCatalog(), App.store.loadGrantedBadges(ids)]);
        App.feed.catalog = res[0] || [];
        App.feed.granted = res[1] || {};
      } catch (e) { /* 배지 조회 실패는 피드에 영향 주지 않는다 */ }
    } catch (e) {
      App.feed.error = e.message || '글을 불러오지 못했어요.';
      App.feed.loaded = true;
    }
    App.feed.loading = false;
    if (App.screen === 'app' && App.tab === 'feed' && !App.chat) render();
  }

  async function loadStories() {
    try {
      var items = await App.store.fetchStories();
      App.stories.items = items || [];
      App.stories.rings = buildRings();
    } catch (e) { /* 스토리는 실패해도 피드는 보여 준다 */ }
    if (App.screen === 'app' && App.tab === 'feed' && !App.chat && !App.sheet) render();
  }

  async function loadNotifications(silent) {
    try {
      App.notifications = await App.store.fetchNotifications();
    } catch (e) { /* 알림 실패는 조용히 */ }
    if (App.screen === 'app' && !App.chat) {
      if (App.tab === 'notifications' && !App.sheet) render();
      else {
        var badge = document.querySelector('.nav-item[data-tab="notifications"] .nav-ico');
        if (badge) {
          var unread = unreadCount();
          var existing = badge.querySelector('.nav-badge');
          if (unread && !existing) { badge.insertAdjacentHTML('beforeend', '<span class="nav-badge">' + (unread > 99 ? '99+' : unread) + '</span>'); }
          else if (!unread && existing) existing.remove();
          else if (unread && existing) existing.textContent = unread > 99 ? '99+' : unread;
        }
      }
    }
  }

  async function loadProfileBadges() {
    try {
      var res = await Promise.all([App.store.loadBadgeCatalog(), App.store.loadGrantedBadges([App.me.id])]);
      App.feed.catalog = res[0] || App.feed.catalog;
      var granted = res[1] || {};
      if (granted[App.me.id]) App.feed.granted[App.me.id] = granted[App.me.id];
    } catch (e) { /* ignore */ }
    if (App.screen === 'app' && App.tab === 'profile' && !App.chat) render();
  }

  // 1.1: 내가 팔로우하는 사람 · 내가 차단한 사람 (mosol_follows · mosol_blocks)
  async function loadSocial() {
    if (!App.me) return;
    try {
      var res = await Promise.all([App.store.fetchFollowingIds(App.me.id), App.store.fetchBlockedIds(App.me.id)]);
      App.followingIds = res[0] || [];
      App.blockedIds = res[1] || [];
    } catch (e) { /* 팔로우·차단 표를 못 읽어도 화면은 그대로 보여 준다 */ }
  }

  async function loadBlockedProfiles(renderAfter) {
    var ids = (App.blockedIds || []).slice();
    if (!ids.length) {
      App.blockedProfiles = [];
    } else {
      try { App.blockedProfiles = (await App.store.fetchProfilesByIds(ids)) || []; } catch (e) { /* ignore */ }
    }
    if (renderAfter && App.screen === 'app' && App.tab === 'profile' && !App.chat && !App.userProfile && !App.sheet && !App.modal) render();
  }

  // ---- 상대방 프로필 ------------------------------------------------------
  async function openUserProfile(userId, cachedProfile) {
    if (!userId) return;
    if (App.me && userId === App.me.id) {
      // 내 프로필이면 내 프로필 탭으로 이동
      App.userProfile = null;
      App.sheet = null;
      stopStoryTimer();
      App.stories.viewer = null;
      setTab('profile');
      return;
    }
    App.sheet = null;
    App.modal = null;
    stopStoryTimer();
    App.stories.viewer = null;
    App.feed.reactionPicker = null;
    var cached = cachedProfile || findProfileInState(userId) || { id: userId };
    App.userProfile = {
      id: userId, profile: cached, posts: [], loading: true, error: '',
      followerCount: null, followingCount: null, busyFollow: false
    };
    render();
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    await refreshUserProfile(userId);
  }

  async function refreshUserProfile(userId) {
    var up = App.userProfile;
    if (!up || up.id !== userId) return;
    function safe(p) { return p.then(function (v) { return v; }).catch(function () { return null; }); }
    var res = await Promise.all([
      safe(App.store.fetchProfile ? App.store.fetchProfile(userId) : Promise.resolve(null)),
      safe(App.store.fetchUserPosts(userId)),
      safe(App.store.fetchFollowerIds(userId)),
      safe(App.store.fetchFollowingIds(userId)),
      safe(App.store.loadBadgeCatalog()),
      safe(App.store.loadGrantedBadges([userId]))
    ]);
    if (!App.userProfile || App.userProfile !== up) return;
    if (res[0]) up.profile = res[0];
    up.posts = res[1] || [];
    if (res[2]) up.followerCount = res[2].length;
    if (res[3]) up.followingCount = res[3].length;
    if (res[4]) App.feed.catalog = res[4];
    if (res[5] && res[5][userId]) App.feed.granted[userId] = res[5][userId];
    up.loading = false;
    render();
  }

  async function toggleFollowUser(userId) {
    if (!userId || !App.me || userId === App.me.id) return;
    if (isBlocked(userId)) { toast('차단을 풀면 팔로우할 수 있어요.', 'error'); return; }
    var up = App.userProfile && App.userProfile.id === userId ? App.userProfile : null;
    if (up && up.busyFollow) return;
    var wasFollowing = isFollowing(userId);
    var beforeCount = up ? up.followerCount : null;
    if (up) up.busyFollow = true;
    // 즉시 반영(낙관적) — 실패하면 되돌린다
    if (wasFollowing) App.followingIds = App.followingIds.filter(function (x) { return x !== userId; });
    else if ((App.followingIds || []).indexOf(userId) < 0) App.followingIds.push(userId);
    if (up && typeof up.followerCount === 'number') up.followerCount = Math.max(0, up.followerCount + (wasFollowing ? -1 : 1));
    render();
    try {
      if (wasFollowing) await App.store.unfollow(userId);
      else await App.store.follow(userId);
      if (!wasFollowing) { try { App.store.notify(userId, 'follow', null, ''); } catch (e) { /* 알림 실패는 조용히 */ } }
      toast(wasFollowing ? '팔로우를 취소했어요.' : '팔로우했어요.');
    } catch (e) {
      if (!(e && e.status === 409)) { // 409 = 이미 팔로우 중(그대로 성공으로 본다)
        if (wasFollowing) { if ((App.followingIds || []).indexOf(userId) < 0) App.followingIds.push(userId); }
        else App.followingIds = (App.followingIds || []).filter(function (x) { return x !== userId; });
        if (up && typeof beforeCount === 'number') up.followerCount = beforeCount;
        toast((e && e.message) || '팔로우를 바꾸지 못했어요.', 'error');
      }
    }
    if (up) up.busyFollow = false;
    render();
  }

  // 차단/차단 해제 실행 — 차단하면 피드·스토리·댓글에서 바로 숨긴다(안드로이드 앱과 같은 정책).
  async function setBlock(userId, shouldBlock) {
    if (!userId || !App.me || userId === App.me.id) return false;
    var snap = {
      blockedIds: (App.blockedIds || []).slice(),
      followingIds: (App.followingIds || []).slice(),
      posts: null, stories: null, rings: null
    };
    var up = App.userProfile && App.userProfile.id === userId ? App.userProfile : null;
    var upSnap = up ? { followerCount: up.followerCount, posts: up.posts } : null;
    if (shouldBlock) {
      if (!isBlocked(userId)) App.blockedIds.push(userId);
      App.followingIds = (App.followingIds || []).filter(function (x) { return x !== userId; });
      if (up && typeof up.followerCount === 'number') up.followerCount = Math.max(0, up.followerCount - 1);
      snap.posts = App.feed.posts;
      App.feed.posts = (App.feed.posts || []).filter(function (p) { return (p.author_id || (p.author && p.author.id)) !== userId; });
      snap.stories = App.stories.items;
      snap.rings = App.stories.rings;
      App.stories.items = (App.stories.items || []).filter(function (s) { return s.author_id !== userId; });
      App.stories.rings = buildRings();
      if (App.stories.viewer) {
        var vr = (App.stories.rings || [])[App.stories.viewer.ringIndex];
        if (!vr) { stopStoryTimer(); App.stories.viewer = null; }
      }
      if (App.sheet && App.sheet.type === 'comments' && App.sheet.comments) {
        App.sheet.comments = App.sheet.comments.filter(function (c) { return c.author_id !== userId; });
      }
      if (up) up.posts = [];
    } else {
      App.blockedIds = (App.blockedIds || []).filter(function (x) { return x !== userId; });
    }
    render();
    try {
      if (shouldBlock) await App.store.block(userId); else await App.store.unblock(userId);
    } catch (e) {
      if (!(e && e.status === 409)) { // 409 = 이미 차단된 관계
        App.blockedIds = snap.blockedIds;
        App.followingIds = snap.followingIds;
        if (snap.posts) App.feed.posts = snap.posts;
        if (snap.stories) { App.stories.items = snap.stories; App.stories.rings = snap.rings; }
        if (up && upSnap) { up.followerCount = upSnap.followerCount; up.posts = upSnap.posts; }
        toast((e && e.message) || (shouldBlock ? '차단하지 못했어요.' : '차단을 풀지 못했어요.'), 'error');
        render();
        return false;
      }
    }
    toast(shouldBlock ? '차단했어요. 서로의 글과 댓글이 보이지 않아요.' : '차단을 풀었어요.');
    loadBlockedProfiles();
    if (!shouldBlock && up) await refreshUserProfile(userId);
    loadFeed(true);
    loadStories();
    if (App.screen === 'app' && App.tab === 'profile' && !App.chat && !App.userProfile) render();
    return true;
  }

  async function confirmBlockModal() {
    var m = App.modal;
    if (!m || m.type !== 'block' || m.busy) return;
    m.busy = true;
    renderSheet();
    await setBlock(m.userId, !m.unblock);
    App.modal = null;
    renderSheet();
  }

  async function loadInvites(silent) {
    try {
      App.invites = await App.store.listMyInvites();
      App.invitesLoaded = true;
      App.invitesError = '';
    } catch (e) {
      App.invitesError = inviteErrorText(e);
      App.invitesLoaded = true;
    }
    if (!silent && App.screen === 'app' && App.tab === 'profile' && !App.chat) render();
  }

  async function loadDmRooms(silent) {
    App.messages.loading = true;
    try {
      App.messages.rooms = await App.store.fetchDmRooms();
      App.messages.loadedDm = true;
      App.messages.error = '';
    } catch (e) { App.messages.error = e.message || '대화 목록을 불러오지 못했어요.'; }
    App.messages.loading = false;
    if (App.screen === 'app' && App.tab === 'messages' && App.messages.mode === 'dm' && !App.chat) render();
  }

  async function loadOpenRooms(silent) {
    try {
      App.messages.openRooms = await App.store.fetchOpenRooms();
      App.messages.loadedOpen = true;
    } catch (e) { /* ignore */ }
    if (App.screen === 'app' && App.tab === 'messages' && App.messages.mode === 'open' && !App.chat) render();
  }

  function startNotificationPolling() {
    stopNotificationPolling();
    App.notifTimer = setInterval(function () {
      if (App.screen === 'app' && !App.chat) loadNotifications(true);
    }, 30000);
  }
  function stopNotificationPolling() {
    if (App.notifTimer) clearInterval(App.notifTimer);
    App.notifTimer = 0;
  }

  // =========================================================== 오류 문구
  function inviteErrorText(e) {
    var m = String((e && e.message) || '');
    var c = String((e && e.code) || '');
    if (c === 'PGRST202' || /get_mosol_invite_preview|create_mosol_invite|claim_mosol_invite|revoke_mosol_invite|list_my_mosol_invites|mosol_invites|schema cache/i.test(m)) {
      return '초대장 SQL 을 먼저 실행해 주세요. (supabase-mosol-web-invites.sql)';
    }
    return m || '잠시 뒤 다시 시도해 주세요.';
  }

  function authErrorText(e) {
    var m = String((e && e.message) || '');
    var c = String((e && e.code) || '').toLowerCase();
    if (/invalid login credentials|invalid_credentials|invalid_grant/i.test(m + ' ' + c)) return '이메일 또는 비밀번호가 맞지 않아요.';
    if (/already registered|already been registered|user_already_exists|email_exists/i.test(m + ' ' + c)) return '이미 가입된 이메일이에요. 로그인으로 들어와 주세요.';
    if (/weak.?password|password.*(short|least|6)/i.test(m + ' ' + c)) return '비밀번호는 6자 이상으로 정해 주세요.';
    if (/rate limit|too many/i.test(m + ' ' + c)) return '잠시 뒤 다시 시도해 주세요.';
    if (/email.*invalid|unable to validate email/i.test(m + ' ' + c)) return '이메일 주소를 확인해 주세요.';
    return m || '잠시 뒤 다시 시도해 주세요.';
  }

  // =========================================================== 입장 흐름
  function parseParams() {
    var p = new URLSearchParams(location.search || '');
    var invite = p.get('invite') || '';
    var m = /\/invite\/([A-Za-z0-9]{4,12})/.exec(location.pathname || '');
    if (!invite && m) invite = m[1];
    return {
      invite: invite ? invite.trim().toUpperCase() : '',
      demo: p.has('demo') && p.get('demo') !== '0',
      scene: p.get('scene') || '',
      asUser: p.get('as') === 'user',
      who: p.get('who') || '',
      season: p.get('season'),
      install: p.get('install') === '1',
      tab: p.get('tab') || ''
    };
  }

  async function boot() {
    if (window.MosolSeason) window.MosolSeason.init();
    var params = parseParams();
    App.params = params;
    if (window.MosolSeason) {
      if (params.season === '1') window.MosolSeason.set(true);
      else if (params.season === '0') window.MosolSeason.set(false);
    }
    App.demo = params.demo;
    App.forceInstallBanner = params.install;

    if (App.demo) {
      var lockedScene = params.scene === 'locked' || params.scene === 'invite' || (params.invite && !params.scene);
      // who=hhh 를 주면 "@hhh 계정으로 로그인은 됐지만 웹 초대는 안 받은" 잠금 상태를 보여 준다.
      var loggedIn = !lockedScene || (params.scene === 'locked' && !!params.who);
      App.store = window.MosolDemo.create({ loggedIn: loggedIn, asUser: params.asUser, who: params.who });
    } else {
      App.client = window.MosolSupabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, CFG.MEDIA_BUCKET);
      App.store = window.MosolStore.createReal(App.client, CFG);
    }

    if (['messages', 'notifications', 'profile', 'settings', 'feed'].indexOf(params.scene) >= 0) {
      App.initialTab = params.scene === 'settings' ? 'profile' : params.scene;
    }
    if (!App.initialTab && ['messages', 'notifications', 'profile', 'feed'].indexOf(params.tab) >= 0) {
      App.initialTab = params.tab;
    }

    if (params.invite || params.scene === 'invite') {
      var code = params.invite || 'DEMO25';
      App.pendingInvite = code;
      await loadInvitePreview(code);
      return;
    }
    if (params.scene === 'locked' && !App.store.hasSession()) { App.screen = 'lock'; render(); return; }

    if (App.store.hasSession()) { await enterFromSession(false); return; }
    App.screen = 'lock';
    render();
  }

  async function loadInvitePreview(code) {
    App.screen = 'invite';
    App.pendingInvite = String(code || '').trim().toUpperCase();
    App.invitePreview = null;
    App.inviteError = '';
    App.inviteBusy = false;
    App.inviteLoading = true;
    render();
    try {
      App.invitePreview = await App.store.getInvitePreview(App.pendingInvite);
    } catch (e) {
      App.inviteError = inviteErrorText(e);
    }
    App.inviteLoading = false;
    render();
  }

  function handleProfileLoadError(e) {
    var m = String((e && e.message) || '');
    var c = String((e && e.code) || '');
    if (c === '42703' || /web_invited_at|invited_by/.test(m)) {
      App.screen = 'setup';
    } else {
      App.screen = 'lock';
      App.lockError = m || '프로필을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.';
    }
    render();
  }

  async function enterFromSession(justClaimed) {
    App.screen = 'boot';
    render();
    var me;
    try {
      me = await App.store.loadMe();
      if (!me) me = await App.store.ensureProfile();
    } catch (e) { handleProfileLoadError(e); return; }
    if (!me) {
      App.screen = 'lock';
      App.lockError = '프로필을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.';
      render();
      return;
    }
    App.me = me;
    if (me.web_invited_at || justClaimed) {
      if (justClaimed && !me.web_invited_at) {
        try { var refreshed = await App.store.loadMe(); if (refreshed) { App.me = refreshed; me = refreshed; } } catch (e) { /* ignore */ }
      }
      if (App.me.web_invited_at || justClaimed) { await enterApp(); return; }
    }
    if (App.pendingInvite) { await claimAndEnter(App.pendingInvite); return; }
    App.screen = 'lock';
    App.lockError = '';
    render();
  }

  async function claimAndEnter(code) {
    if (App.inviteBusy) return;
    App.inviteBusy = true;
    App.inviteError = '';
    if (App.screen === 'invite') render();
    try {
      await App.store.claimInvite(code);
      App.pendingInvite = '';
      App.inviteBusy = false;
      await enterFromSession(true);
    } catch (e) {
      App.inviteBusy = false;
      App.inviteError = (e && e.message) || '초대장을 사용하지 못했어요.';
      try { App.invitePreview = await App.store.getInvitePreview(code); } catch (_) { /* ignore */ }
      if (App.screen === 'invite') render();
      else { App.screen = 'invite'; render(); }
    }
  }

  function isIos() {
    var ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    return window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }
  function setupInstallBanner() {
    if (App.forceInstallBanner) { App.installBanner = true; return; }
    var dismissed = false;
    try { dismissed = localStorage.getItem('mosol.installDismissed.v1') === '1'; } catch (e) { /* ignore */ }
    App.installBanner = isIos() && !isStandalone() && !dismissed;
  }

  async function enterApp() {
    App.isAdmin = !!(App.me && App.me.role === 'admin');
    App.screen = 'app';
    App.tab = App.initialTab || 'feed';
    App.sheet = null;
    App.lightbox = null;
    setupInstallBanner();
    render();
    if (App.tab === 'messages') { loadDmRooms(true); loadOpenRooms(true); }
    if (App.tab === 'profile') { loadProfileBadges(); loadInvites(); }
    await Promise.all([loadSocial(), loadFeed(true), loadStories(), loadNotifications(true)]);
    if (App.tab === 'profile') loadBlockedProfiles();
    if (App.screen === 'app' && !App.chat && !App.userProfile && !App.stories.viewer) render();
    if (App.tab === 'profile' || App.tab === 'feed') { loadProfileBadges(); }
    startNotificationPolling();
  }

  async function submitAuth(form) {
    if (App.authBusy) return;
    var email = String(form.email ? form.email.value : '').trim();
    var password = String(form.password ? form.password.value : '');
    var nickname = form.nickname ? String(form.nickname.value || '').trim() : '';
    var handle = form.handle ? String(form.handle.value || '').trim().replace(/^@/, '').toLowerCase() : '';
    App.drafts.authEmail = email;

    if (App.demo) {
      if (!email) email = 'demo@mosol.app';
      if (!password) password = 'demo1234';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { App.authError = '이메일 주소를 확인해 주세요.'; render(); return; }
    if (password.length < 6) { App.authError = '비밀번호는 6자 이상으로 정해 주세요.'; render(); return; }
    if (App.authMode === 'signup' && handle && !/^[a-z_][a-z0-9_]{2,19}$/.test(handle)) {
      App.authError = '아이디는 영문 소문자·숫자·밑줄(_) 3~20자로 정해 주세요. (숫자로 시작할 수 없어요)';
      render(); return;
    }
    if (App.authMode === 'signup' && nickname && nickname.length > 20) { App.authError = '닉네임은 20자까지예요.'; render(); return; }

    App.authBusy = true;
    App.authError = '';
    render();
    try {
      if (App.demo) {
        if (App.authMode === 'signup') await App.store.signUp(email, password); else await App.store.signIn(email, password);
      } else {
        if (App.authMode === 'signup') await App.store.signUp(email, password); else await App.store.signIn(email, password);
      }
    } catch (e) {
      App.authBusy = false;
      App.authError = authErrorText(e);
      render();
      return;
    }
    App.authBusy = false;
    await afterAuth({ nickname: nickname, handle: handle, signup: App.authMode === 'signup' });
  }

  async function afterAuth(opts) {
    var me = null;
    try { me = await App.store.loadMe(); } catch (e) { handleProfileLoadError(e); return; }
    if (!me) {
      try { me = await App.store.ensureProfile(opts); }
      catch (e) { App.authError = e.message || '프로필을 만들지 못했어요.'; render(); return; }
    } else if (opts && (opts.nickname || opts.handle || opts.signup)) {
      var patch = {};
      if (opts.nickname) patch.nickname = opts.nickname;
      if (opts.handle) patch.handle = opts.handle;
      if (Object.keys(patch).length) {
        try { var updated = await App.store.updateProfile(patch); if (updated) me = Object.assign({}, me, updated); firstRenderAfterAuth(); }
        catch (e) { /* handle conflict 등은 조용히 넘김 */ }
      }
    }
    App.me = me;
    if (App.pendingInvite) { await claimAndEnter(App.pendingInvite); return; }
    if (me && me.web_invited_at) { await enterApp(); return; }
    App.screen = 'lock';
    App.lockError = '';
    render();
  }
  function firstRenderAfterAuth() { /* hook for future */ }

  async function submitLock(form) {
    if (App.lockBusy) return;
    var code = String(form.code.value || '').trim().toUpperCase();
    if (code.length < 6) { App.lockError = '초대 코드는 6자리예요. 코드를 다시 확인해 주세요.'; render(); return; }
    App.lockBusy = true;
    App.lockError = '';
    render();
    var preview;
    try {
      preview = await App.store.getInvitePreview(code);
    } catch (e) {
      App.lockBusy = false;
      App.lockError = inviteErrorText(e);
      render();
      return;
    }
    App.lockBusy = false;
    if (!preview || !preview.valid) {
      App.lockError = (preview && INVITE_REASON_TEXT[preview.reason]) || '초대장을 찾지 못했어요. 코드를 확인해 주세요.';
      render();
      return;
    }
    App.pendingInvite = code;
    App.invitePreview = preview;
    App.inviteError = '';
    App.screen = 'invite';
    render();
  }

  async function logout() {
    cleanupChat();
    stopNotificationPolling();
    try { await App.store.signOut(); } catch (e) { /* ignore */ }
    App.me = null; App.isAdmin = false;
    App.screen = 'lock'; App.tab = 'feed'; App.sheet = null; App.lightbox = null;
    App.stories.viewer = null; App.pendingInvite = ''; App.invitePreview = null;
    App.feed.posts = []; App.feed.loaded = false; App.feed.granted = {}; App.feed.reactionPicker = null;
    App.followingIds = []; App.blockedIds = []; App.blockedProfiles = []; App.userProfile = null; App.modal = null;
    App.notifications = []; App.invites = []; App.lastCreated = null;
    App.messages.rooms = []; App.messages.openRooms = []; App.messages.loadedDm = false; App.messages.loadedOpen = false;
    if (App.demo) App.store = window.MosolDemo.create({ loggedIn: false });
    render();
  }

  // =========================================================== 탭 · 대화 동작
  function setTab(tab) {
    if (App.chat) { cleanupChat(); }
    if (App.userProfile) App.userProfile = null;
    App.modal = null;
    App.tab = tab;
    App.sheet = null;
    App.feed.reactionPicker = null;
    render();
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    if (tab === 'messages') { loadDmRooms(true); loadOpenRooms(true); }
    else if (tab === 'notifications') { loadNotifications(true); }
    else if (tab === 'profile') { loadProfileBadges(); loadInvites(true); loadBlockedProfiles(true); }
    else if (tab === 'feed') { loadStories(); }
  }

  async function openDmChat(roomId) {
    cleanupChat();
    App.userProfile = null;
    var room = null;
    for (var i = 0; i < (App.messages.rooms || []).length; i++) if (App.messages.rooms[i].id === roomId) room = App.messages.rooms[i];
    App.sheet = null;
    App.chat = { kind: 'dm', roomId: roomId, room: room, messages: [], loading: true, live: false, busy: false, unsub: null, poll: 0 };
    render();
    await loadChat(false);
    if (!App.demo && App.chat) {
      App.chat.unsub = App.store.subscribeDm(roomId, {
        onRecord: function () { loadChat(true); },
        onStatus: function (v) { if (App.chat) { App.chat.live = v; updateLiveDot(v); } }
      });
      App.chat.poll = setInterval(function () { loadChat(true); }, 7000);
    }
  }

  async function openOpenChat(roomId) {
    cleanupChat();
    App.userProfile = null;
    var room = null;
    for (var i = 0; i < (App.messages.openRooms || []).length; i++) if (App.messages.openRooms[i].id === roomId) room = App.messages.openRooms[i];
    if (room && !room.join_code_required && !App.messages.joined[roomId]) {
      App.messages.joined[roomId] = true;
      try { App.store.joinOpenRoom(roomId, null); } catch (e) { /* ignore */ }
    }
    App.sheet = null;
    App.chat = { kind: 'open', roomId: roomId, room: room, messages: [], loading: true, live: false, busy: false, unsub: null, poll: 0, joinError: '' };
    render();
    await loadChat(false);
    if (!App.demo && App.chat) {
      App.chat.unsub = App.store.subscribeOpen(roomId, {
        onRecord: function () { loadChat(true); },
        onStatus: function (v) { if (App.chat) { App.chat.live = v; updateLiveDot(v); } }
      });
      App.chat.poll = setInterval(function () { loadChat(true); }, 7000);
    }
  }

  function updateLiveDot(v) {
    var dot = document.querySelector('.chat-sub .live-dot');
    if (dot) dot.className = 'live-dot ' + (v ? 'on' : '');
  }

  function mergeMessages(oldList, newList) {
    var byId = {};
    (oldList || []).forEach(function (m) { byId[m.id] = m; });
    (newList || []).forEach(function (m) { byId[m.id] = m; });
    return Object.keys(byId).map(function (k) { return byId[k]; }).sort(function (a, b) {
      return (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0);
    });
  }

  async function loadChat(silent) {
    var c = App.chat;
    if (!c) return;
    try {
      var msgs = c.kind === 'dm' ? await App.store.fetchDmMessages(c.roomId) : await App.store.fetchOpenMessages(c.roomId);
      if (!App.chat || App.chat !== c) return;
      c.messages = silent ? mergeMessages(c.messages, msgs) : (msgs || []);
      c.loading = false;
      c.error = '';
      if (c.kind === 'dm') { try { App.store.markDmRead(c.roomId); } catch (e) { /* ignore */ } }
      else { try { App.store.markOpenReads(c.roomId, c.messages); } catch (e) { /* ignore */ } }
      if (silent) renderChatMessages(); else render();
    } catch (e) {
      if (!App.chat || App.chat !== c) return;
      c.loading = false;
      c.error = e.message || '대화를 불러오지 못했어요.';
      if (silent) renderChatMessages(); else render();
    }
  }

  async function submitChat(form) {
    var c = App.chat;
    if (!c || c.busy) return;
    var input = document.getElementById('chat-input');
    var text = input ? String(input.value || '').trim() : '';
    if (!text) return;
    c.busy = true;
    if (input) input.disabled = true;
    try {
      var msg;
      if (c.kind === 'dm') {
        msg = await App.store.sendDm(c.roomId, text);
        if (!msg) throw new Error('메시지를 보내지 못했어요.');
        if (!msg.sender) msg.sender = App.me;
      } else {
        msg = await App.store.sendOpenMessage(c.roomId, text);
        if (!msg) throw new Error('메시지를 보내지 못했어요.');
        if (!msg.author) msg.author = App.me;
        if (!msg.reads) msg.reads = [];
      }
      var exists = (c.messages || []).some(function (m) { return m.id === msg.id; });
      if (!exists) c.messages.push(msg);
      // 방 목록의 마지막 메시지도 맞춰 둔다
      var pool = c.kind === 'dm' ? App.messages.rooms : App.messages.openRooms;
      (pool || []).forEach(function (r) { if (r.id === c.roomId) { r.last_message = text; r.last_message_at = msg.created_at || new Date().toISOString(); if (c.room) { c.room.last_message = text; c.room.last_message_at = r.last_message_at; } } });
      if (input) { input.value = ''; input.disabled = false; }
      c.busy = false;
      renderChatMessages();
    } catch (e) {
      c.busy = false;
      if (input) input.disabled = false;
      toast((e && e.message) || '메시지를 보내지 못했어요.', 'error');
    }
  }

  // =========================================================== 피드 동작
  function openWriteSheet() {
    if (App.sheet && App.sheet.type === 'write') revokeSheetFiles(App.sheet);
    App.sheet = { type: 'write', files: [], category: (App.sheet && App.sheet.category) || '일상', busy: false };
    renderSheet();
    var ta = document.getElementById('write-content');
    if (ta) ta.focus();
  }

  function revokeSheetFiles(s) {
    (s && s.files || []).forEach(function (f) { try { URL.revokeObjectURL(f.url); } catch (e) { /* ignore */ } });
  }

  function closeSheet() {
    var s = App.sheet;
    if (s) {
      if (s.type === 'write') revokeSheetFiles(s);
      if (s.type === 'story-add' || s.type === 'profile-edit') revokeSheetFiles(s);
    }
    App.sheet = null;
    renderSheet();
  }

  async function submitWrite(form) {
    var s = App.sheet;
    if (!s || s.type !== 'write' || s.busy) return;
    var content = String(App.drafts.write || '').trim();
    var files = (s.files || []).map(function (f) { return f.file; });
    if (!content && !files.length) { toast('내용이나 사진을 하나는 넣어 주세요.', 'error'); return; }
    if (content.length > 2000) { toast('글은 2000자까지 쓸 수 있어요.', 'error'); return; }
    s.busy = true;
    renderSheet();
    try {
      if (App.demo) {
        await App.store.createPost({ content: content, category: s.category, mediaUrls: (s.files || []).map(function (f) { return f.url; }) });
      } else {
        await App.store.createPost({ content: content, category: s.category, files: files });
      }
      if (!App.demo) revokeSheetFiles(s);
      App.drafts.write = '';
      App.sheet = null;
      toast('글을 올렸어요.');
      render();
      await loadFeed(true);
    } catch (e) {
      s.busy = false;
      renderSheet();
      toast((e && e.message) || '글을 올리지 못했어요.', 'error');
    }
  }

  async function doReact(postId, type) {
    var post = findPost(postId);
    if (!post) return;
    var reactions = post.reactions || [];
    var mine = null;
    reactions.forEach(function (r) { if (r.user_id === App.me.id) mine = r; });
    var current = mine ? mine.reaction_type : null;
    var next = current === type ? null : type;
    post.reactions = reactions.filter(function (r) { return r.user_id !== App.me.id; });
    if (next) post.reactions.push({ user_id: App.me.id, reaction_type: next });
    App.feed.reactionPicker = null;
    render();
    try {
      await App.store.toggleReaction(postId, current, next);
      if (next && post.author_id !== App.me.id) App.store.notify(post.author_id, 'reaction', postId, '');
    } catch (e) {
      toast((e && e.message) || '공감을 남기지 못했어요.', 'error');
      await loadFeed(true);
    }
  }

  async function doVote(postId, index) {
    var post = findPost(postId);
    if (!post) return;
    if (post.poll_ends_at && Date.parse(post.poll_ends_at) <= Date.now()) { toast('투표가 끝났어요.', 'error'); return; }
    var mine = null;
    (post.poll_votes || []).forEach(function (v) { if (v.user_id === App.me.id) mine = v.option_index; });
    var next = mine === index ? null : index;
    post.poll_votes = (post.poll_votes || []).filter(function (v) { return v.user_id !== App.me.id; });
    if (next !== null) post.poll_votes.push({ user_id: App.me.id, option_index: next });
    render();
    try {
      await App.store.votePoll(postId, next);
    } catch (e) {
      toast((e && e.message) || '투표하지 못했어요.', 'error');
      await loadFeed(true);
    }
  }

  async function openComments(postId, focusReply) {
    App.sheet = { type: 'comments', postId: postId, comments: null, loading: true, replyTo: null, busy: false };
    App.feed.reactionPicker = null;
    render();
    await reloadComments();
    if (focusReply) {
      var inp = document.querySelector('#sheet-root [data-input="comment-text"]');
      if (inp) inp.focus();
    }
  }

  async function reloadComments() {
    var s = App.sheet;
    if (!s || s.type !== 'comments') return;
    s.loading = true;
    try {
      s.comments = await App.store.fetchComments(s.postId);
      s.loading = false;
    } catch (e) {
      s.loading = false;
      s.comments = [];
      toast((e && e.message) || '댓글을 불러오지 못했어요.', 'error');
    }
    if (App.sheet === s) renderSheet();
  }

  async function submitComment(form) {
    var s = App.sheet;
    if (!s || s.type !== 'comments' || s.busy) return;
    var input = form.querySelector('[name="content"]');
    var text = String(input ? input.value : '').trim();
    if (!text) return;
    if (text.length > 500) { toast('댓글은 500자까지예요.', 'error'); return; }
    s.busy = true;
    try {
      await App.store.addComment(s.postId, text, s.replyTo ? s.replyTo.id : null);
      var post = findPost(s.postId);
      if (post) {
        var cnt = ((post.comments && post.comments[0] && post.comments[0].count) || 0) + 1;
        post.comments = [{ count: cnt }];
        if (post.author_id !== App.me.id) App.store.notify(post.author_id, s.replyTo ? 'reply' : 'comment', s.postId, '');
      }
      s.replyTo = null;
      s.busy = false;
      await reloadComments();
      render();
    } catch (e) {
      s.busy = false;
      toast((e && e.message) || '댓글을 남기지 못했어요.', 'error');
    }
  }

  async function submitRepost(form) {
    var s = App.sheet;
    if (!s || s.type !== 'repost' || s.busy) return;
    var comment = String(App.drafts.repost || '').trim();
    s.busy = true;
    renderSheet();
    try {
      await App.store.repost(s.post, comment);
      App.drafts.repost = '';
      App.sheet = null;
      toast('리포스트했어요.');
      render();
      await loadFeed(true);
    } catch (e) {
      s.busy = false;
      renderSheet();
      toast((e && e.message) || '리포스트하지 못했어요.', 'error');
    }
  }

  // =========================================================== 스토리 동작
  function openStoryAdd() {
    App.sheet = { type: 'story-add', file: null, previewUrl: '', caption: '', busy: false };
    renderSheet();
  }

  async function submitStoryAdd(form) {
    var s = App.sheet;
    if (!s || s.type !== 'story-add' || s.busy || !s.file) return;
    s.busy = true;
    var caption = String(form.caption ? form.caption.value : '').trim();
    renderSheet();
    try {
      if (App.demo) {
        await App.store.addStory({ mediaUrl: s.previewUrl, caption: caption });
      } else {
        await App.store.addStory({ file: s.file, caption: caption });
      }
      App.sheet = null;
      toast('스토리를 올렸어요. 24시간 뒤에 사라져요.');
      await loadStories();
      render();
    } catch (e) {
      s.busy = false;
      renderSheet();
      toast((e && e.message) || '스토리를 올리지 못했어요.', 'error');
    }
  }

  async function deleteStory(storyId) {
    if (!window.confirm('이 스토리를 삭제할까요?')) return;
    try {
      await App.store.deleteStory(storyId);
      stopStoryTimer();
      App.stories.viewer = null;
      App.stories.rings = buildRings().map(function (r) {
        r.stories = r.stories.filter(function (x) { return x.id !== storyId; });
        return r;
      }).filter(function (r) { return r.stories.length; });
      App.stories.items = (App.stories.items || []).filter(function (x) { return x.id !== storyId; });
      render();
      toast('스토리를 삭제했어요.');
      loadStories();
    } catch (e) {
      toast((e && e.message) || '스토리를 삭제하지 못했어요.', 'error');
    }
  }

  // =========================================================== 프로필 · 배지 · 초대
  function openProfileEdit() {
    App.sheet = { type: 'profile-edit', busy: false, avatarFile: null, avatarUrl: '' };
    renderSheet();
  }

  async function submitProfileEdit(form) {
    var s = App.sheet;
    if (!s || s.type !== 'profile-edit' || s.busy) return;
    var nickname = String(form.nickname.value || '').trim();
    var handle = String(form.handle.value || '').trim().replace(/^@/, '').toLowerCase();
    var bio = String(form.bio.value || '').trim();
    var activity = String(form.activity_status.value || '표시안함');
    if (!nickname) { toast('닉네임을 적어 주세요.', 'error'); return; }
    if (nickname.length > 20) { toast('닉네임은 20자까지예요.', 'error'); return; }
    if (!/^[a-z_][a-z0-9_]{2,19}$/.test(handle)) { toast('아이디는 영문 소문자·숫자·밑줄(_) 3~20자로 정해 주세요.', 'error'); return; }
    if (bio.length > 80) { toast('상태 메시지는 80자까지예요.', 'error'); return; }
    s.busy = true;
    renderSheet();
    try {
      var patch = { nickname: nickname, handle: handle, bio: bio, activity_status: activity };
      if (s.avatarFile) {
        patch.avatar_url = await App.store.uploadAvatar(s.avatarFile);
      }
      var updated = await App.store.updateProfile(patch);
      App.me = Object.assign({}, App.me, patch);
      if (updated) App.me = Object.assign({}, App.me, updated);
      if (App.demo) App.me = Object.assign({}, App.me, patch);
      App.sheet = null;
      toast('프로필을 저장했어요.');
      render();
      loadFeed(true);
    } catch (e) {
      s.busy = false;
      renderSheet();
      toast((e && e.message) || '프로필을 저장하지 못했어요.', 'error');
    }
  }

  function openBadgeSheet(key) {
    var list = badgesFor(App.me);
    var b = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === key) b = list[i];
    if (!b) return;
    App.sheet = { type: 'badge', badge: b };
    renderSheet();
  }

  async function setActiveBadge(ref) {
    try {
      var updated = await App.store.updateProfile({ active_badge: ref || '' });
      App.me.active_badge = ref || '';
      if (updated && updated.active_badge !== undefined) App.me.active_badge = updated.active_badge;
      App.sheet = null;
      toast(ref ? '대표 배지로 설정했어요.' : '대표 배지를 해제했어요.');
      render();
    } catch (e) {
      toast((e && e.message) || '대표 배지를 바꾸지 못했어요.', 'error');
    }
  }

  async function doCreateInvite(maxUses, hours) {
    if (App.inviteCreating) return;
    App.inviteCreating = true;
    App.invitesError = '';
    if (App.screen === 'app' && App.tab === 'profile') render();
    try {
      var inv = await App.store.createInvite(maxUses, hours);
      App.lastCreated = inv || null;
      toast('초대장을 만들었어요!');
      await loadInvites(true);
    } catch (e) {
      App.invitesError = inviteErrorText(e);
      toast(App.invitesError, 'error');
    }
    App.inviteCreating = false;
    if (App.screen === 'app' && App.tab === 'profile') render();
  }

  async function submitInviteCreate(form) {
    var maxUses = 1, hours = 168;
    if (App.isAdmin) {
      maxUses = parseInt(form.maxUses ? form.maxUses.value : '1', 10) || 1;
      hours = parseInt(form.hours ? form.hours.value : '168', 10) || 168;
      if (maxUses < 1 || maxUses > 500) { toast('최대 사용 인원은 1~500명까지예요.', 'error'); return; }
    }
    await doCreateInvite(maxUses, hours);
  }

  async function doRevokeInvite(code) {
    if (!window.confirm(code + ' 초대장을 회수할까요? 회수하면 아무도 사용할 수 없어요.')) return;
    try {
      await App.store.revokeInvite(code);
      toast('초대장을 회수했어요.');
      await loadInvites(true);
      render();
    } catch (e) {
      toast((e && e.message) || '초대장을 회수하지 못했어요.', 'error');
    }
  }

  async function copyInvite(code) {
    var link = inviteLink(code);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(link);
      } else {
        var ta = document.createElement('textarea');
        ta.value = link; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
      }
      toast('초대 링크를 복사했어요.');
    } catch (e) {
      toast('링크: ' + link);
    }
  }

  async function shareInvite(code) {
    var link = inviteLink(code);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MOSOL 초대장', text: '모솔에 초대할게요! 이 링크로 들어와 주세요.', url: link });
        return;
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copyInvite(code);
  }

  async function submitNewRoom(form) {
    var s = App.sheet;
    if (!s || s.type !== 'new-room' || s.busy) return;
    var title = String(form.title.value || '').trim();
    var description = String(form.description.value || '').trim();
    var category = String(form.category.value || '일상');
    var code = String(form.code.value || '').trim();
    if (!title) { toast('방 제목을 적어 주세요.', 'error'); return; }
    if (title.length > 30) { toast('방 제목은 30자까지예요.', 'error'); return; }
    if (description.length > 200) { toast('설명은 200자까지예요.', 'error'); return; }
    if (code && code.length > 16) { toast('참여 코드는 16자까지예요.', 'error'); return; }
    if (code && /\s/.test(code)) { toast('참여 코드에는 띄어쓰기를 넣을 수 없어요.', 'error'); return; }
    s.busy = true;
    renderSheet();
    try {
      var roomId = await App.store.createOpenRoom({ title: title, description: description, category: category, code: code });
      App.sheet = null;
      App.messages.mode = 'open';
      App.tab = 'messages';
      toast('오픈채팅방을 만들었어요.');
      await loadOpenRooms(true);
      if (roomId) openOpenChat(roomId);
      else render();
    } catch (e) {
      s.busy = false;
      renderSheet();
      toast((e && e.message) || '방을 만들지 못했어요.', 'error');
    }
  }

  // =========================================================== 이벤트 (위임)
  document.addEventListener('click', async function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-action]') : null;
    if (!el) return;

    // 스포일러(본문 안) — 링크 클릭은 막지 않는다
    var action = el.getAttribute('data-action');
    if (action === 'reveal-spoiler') {
      el.classList.toggle('revealed');
      return;
    }
    if (action === 'lightbox-close' && ev.target.closest('.lightbox img')) return;

    try {
      if (action === 'tab') { setTab(el.getAttribute('data-tab')); return; }
      if (action === 'reload') { location.reload(); return; }
      if (action === 'refresh-feed') { await Promise.all([loadFeed(false), loadStories()]); return; }
      if (action === 'refresh-messages') { if (App.messages.mode === 'dm') loadDmRooms(); else loadOpenRooms(); return; }
      if (action === 'refresh-profile') { await Promise.all([loadProfileBadges(), loadInvites(), loadSocial(), loadBlockedProfiles()]); render(); return; }

      // 1.1: 상대방 프로필 · 팔로우 · 차단
      if (action === 'user-open') { await openUserProfile(el.getAttribute('data-id')); return; }
      if (action === 'user-profile-back') { App.userProfile = null; render(); return; }
      if (action === 'user-profile-refresh') { if (App.userProfile) { App.userProfile.loading = true; App.userProfile.error = ''; render(); await refreshUserProfile(App.userProfile.id); } return; }
      if (action === 'follow-toggle') { await toggleFollowUser(el.getAttribute('data-id')); return; }
      if (action === 'block-request') {
        var buid = el.getAttribute('data-id');
        if (!buid) return;
        var unblock = el.getAttribute('data-unblock') === '1' || isBlocked(buid);
        App.modal = { type: 'block', userId: buid, name: profileName(buid), unblock: unblock, busy: false };
        renderSheet();
        return;
      }
      if (action === 'modal-close') { App.modal = null; renderSheet(); return; }
      if (action === 'block-confirm') { await confirmBlockModal(); return; }

      // 입장 화면들
      if (action === 'accept-invite') {
        if (!App.invitePreview || !App.invitePreview.valid || App.inviteBusy) return;
        if (!App.store.hasSession()) { App.authFrom = 'invite'; App.authMode = 'signup'; App.authError = ''; App.screen = 'auth'; render(); }
        else await claimAndEnter(App.pendingInvite);
        return;
      }
      if (action === 'invite-to-lock') { App.screen = 'lock'; App.lockError = ''; App.pendingInvite = ''; App.invitePreview = null; render(); return; }
      if (action === 'auth-back') { App.authError = ''; App.screen = (App.invitePreview && App.pendingInvite) ? 'invite' : 'lock'; render(); return; }
      if (action === 'auth-mode') { App.authMode = el.getAttribute('data-mode'); App.authError = ''; render(); return; }
      if (action === 'lock-login') { App.authFrom = 'lock'; App.authMode = 'login'; App.authError = ''; App.screen = 'auth'; render(); return; }
      if (action === 'lock-logout') { await logout(); return; }

      // 피드
      if (action === 'open-write') { openWriteSheet(); return; }
      if (action === 'write-category') { if (App.sheet && App.sheet.type === 'write') { App.sheet.category = el.getAttribute('data-cat'); renderSheet(); } return; }
      if (action === 'write-remove-file') {
        var wi = parseInt(el.getAttribute('data-i'), 10);
        if (App.sheet && App.sheet.files) {
          var rem = App.sheet.files.splice(wi, 1)[0];
          if (rem) { try { URL.revokeObjectURL(rem.url); } catch (e) { /* ignore */ } }
          renderSheet();
        }
        return;
      }
      if (action === 'sheet-close') { closeSheet(); return; }
      if (action === 'react-open') {
        var pid = el.getAttribute('data-id');
        App.feed.reactionPicker = App.feed.reactionPicker === pid ? null : pid;
        render();
        return;
      }
      if (action === 'react') { await doReact(el.getAttribute('data-id'), el.getAttribute('data-type')); return; }
      if (action === 'vote') { await doVote(el.getAttribute('data-id'), parseInt(el.getAttribute('data-index'), 10)); return; }
      if (action === 'unlock-post') { App.feed.unlocked[el.getAttribute('data-id')] = true; render(); return; }
      if (action === 'open-image') { App.lightbox = el.getAttribute('data-src'); renderSheet(); return; }
      if (action === 'lightbox-close') { App.lightbox = null; renderSheet(); return; }
      if (action === 'comments-open') { await openComments(el.getAttribute('data-id'), false); return; }
      if (action === 'comment-reply') { if (App.sheet && App.sheet.type === 'comments') { App.sheet.replyTo = { id: el.getAttribute('data-id'), name: el.getAttribute('data-name') }; renderSheet(); var ci = document.querySelector('#sheet-root [data-input="comment-text"]'); if (ci) ci.focus(); } return; }
      if (action === 'comment-reply-cancel') { if (App.sheet) { App.sheet.replyTo = null; renderSheet(); } return; }
      if (action === 'comment-delete') {
        var cid = el.getAttribute('data-id');
        if (!window.confirm('이 댓글을 삭제할까요?')) return;
        try {
          await App.store.deleteComment(cid);
          var p = App.sheet ? findPost(App.sheet.postId) : null;
          if (p && p.comments && p.comments[0] && typeof p.comments[0].count === 'number') p.comments = [{ count: Math.max(0, p.comments[0].count - 1) }];
          await reloadComments();
          render();
        } catch (e) { toast((e && e.message) || '댓글을 삭제하지 못했어요.', 'error'); }
        return;
      }
      if (action === 'repost-open') {
        var rp = findPost(el.getAttribute('data-id'));
        if (rp) { App.sheet = { type: 'repost', post: rp, busy: false }; renderSheet(); }
        return;
      }

      // 스토리
      if (action === 'open-story') { openStory(parseInt(el.getAttribute('data-ring'), 10)); return; }
      if (action === 'open-story-add') { openStoryAdd(); return; }
      if (action === 'story-close') { closeStory(); return; }
      if (action === 'story-next') { storyNext(); return; }
      if (action === 'story-prev') { storyPrev(); return; }
      if (action === 'story-delete') { await deleteStory(el.getAttribute('data-id')); return; }

      // 메시지
      if (action === 'msg-mode') { App.messages.mode = el.getAttribute('data-mode'); render(); if (App.messages.mode === 'dm') loadDmRooms(true); else loadOpenRooms(true); return; }
      if (action === 'dm-open') { await openDmChat(el.getAttribute('data-room')); return; }
      if (action === 'open-open') { await openOpenChat(el.getAttribute('data-room')); return; }
      if (action === 'chat-back') { cleanupChat(); App.tab = 'messages'; render(); if (App.messages.mode === 'dm') loadDmRooms(true); else loadOpenRooms(true); return; }
      if (action === 'dm-new') {
        App.sheet = { type: 'new-dm', loading: true, profiles: [] };
        renderSheet();
        try { App.sheet.profiles = await App.store.fetchProfiles(); } catch (e) { toast((e && e.message) || '프로필을 불러오지 못했어요.', 'error'); }
        App.sheet.loading = false;
        if (App.sheet && App.sheet.type === 'new-dm') renderSheet();
        return;
      }
      if (action === 'dm-start') {
        var otherId = el.getAttribute('data-id');
        try {
          var roomId = await App.store.openDm(otherId);
          App.sheet = null;
          App.userProfile = null;
          await loadDmRooms(true);
          await openDmChat(roomId);
        } catch (e) { toast((e && e.message) || '대화를 열지 못했어요.', 'error'); }
        return;
      }
      if (action === 'room-new') { App.sheet = { type: 'new-room', busy: false }; renderSheet(); return; }

      // 알림
      if (action === 'notif-open') {
        var nid = el.getAttribute('data-id');
        var n = null;
        (App.notifications || []).forEach(function (x) { if (x.id === nid) n = x; });
        if (n && !n.is_read) {
          n.is_read = true;
          try { await App.store.markNotificationRead(nid); } catch (e) { /* ignore */ }
          render();
        }
        if (n && n.post_id && findPost(n.post_id)) { setTab('feed'); }
        return;
      }
      if (action === 'notif-read-all') {
        try {
          await App.store.markAllNotificationsRead();
          (App.notifications || []).forEach(function (x) { x.is_read = true; });
          render();
        } catch (e) { toast((e && e.message) || '알림을 읽음 처리하지 못했어요.', 'error'); }
        return;
      }

      // 프로필 · 설정
      if (action === 'profile-edit-open') { openProfileEdit(); return; }
      if (action === 'badge-open') { openBadgeSheet(el.getAttribute('data-key')); return; }
      if (action === 'set-active-badge') { await setActiveBadge(el.getAttribute('data-ref')); return; }
      if (action === 'invite-create') { await doCreateInvite(1, 168); return; }
      if (action === 'invite-copy') { await copyInvite(el.getAttribute('data-code')); return; }
      if (action === 'invite-share') { await shareInvite(el.getAttribute('data-code')); return; }
      if (action === 'invite-revoke') { await doRevokeInvite(el.getAttribute('data-code')); return; }
      if (action === 'logout') { await logout(); return; }
      if (action === 'install-close') { App.installBanner = false; try { localStorage.setItem('mosol.installDismissed.v1', '1'); } catch (e) { /* ignore */ } render(); return; }
    } catch (e) {
      toast((e && e.message) || '잠시 뒤 다시 시도해 주세요.', 'error');
    }
  });

  document.addEventListener('submit', function (ev) {
    var form = ev.target.closest ? ev.target.closest('form[data-form]') : null;
    if (!form) return;
    ev.preventDefault();
    var kind = form.getAttribute('data-form');
    if (kind === 'auth') submitAuth(form);
    else if (kind === 'lock') submitLock(form);
    else if (kind === 'write') submitWrite(form);
    else if (kind === 'comment') submitComment(form);
    else if (kind === 'repost') submitRepost(form);
    else if (kind === 'story-add') submitStoryAdd(form);
    else if (kind === 'profile-edit') submitProfileEdit(form);
    else if (kind === 'invite-create') submitInviteCreate(form);
    else if (kind === 'chat-send') submitChat(form);
    else if (kind === 'room-new') submitNewRoom(form);
    else if (kind === 'join-open') submitJoinOpen(form);
  });

  async function submitJoinOpen(form) {
    var c = App.chat;
    if (!c || c.kind !== 'open') return;
    var code = String(form.code.value || '').trim();
    if (!code) { c.joinError = '참여 코드를 넣어 주세요.'; render(); return; }
    try {
      await App.store.joinOpenRoom(c.roomId, code);
      App.messages.joined[c.roomId] = true;
      c.joinError = '';
      render();
      await loadChat(false);
    } catch (e) {
      c.joinError = (e && e.message) || '참여 코드가 맞지 않아요.';
      render();
    }
  }

  document.addEventListener('change', async function (ev) {
    var t = ev.target;
    if (!t) return;
    if (t.matches && t.matches('input[data-toggle="season"]')) {
      if (window.MosolSeason) window.MosolSeason.set(t.checked);
      render();
      return;
    }
    if (t.matches && t.matches('input[type="file"][data-file]')) {
      var kind = t.getAttribute('data-file');
      var files = Array.prototype.slice.call(t.files || []);
      if (!files.length) return;
      if (kind === 'write' && App.sheet && App.sheet.type === 'write') {
        var remain = 4 - (App.sheet.files || []).length;
        files.slice(0, remain).forEach(function (f) { App.sheet.files.push({ file: f, url: URL.createObjectURL(f) }); });
        if (files.length > remain) toast('사진은 최대 4장까지 붙일 수 있어요.');
        renderSheet();
      } else if (kind === 'story' && App.sheet && App.sheet.type === 'story-add') {
        if (App.sheet.previewUrl) { try { URL.revokeObjectURL(App.sheet.previewUrl); } catch (e) { /* ignore */ } }
        App.sheet.file = files[0];
        App.sheet.previewUrl = URL.createObjectURL(files[0]);
        renderSheet();
      } else if (kind === 'avatar' && App.sheet && App.sheet.type === 'profile-edit') {
        App.sheet.avatarFile = files[0];
        App.sheet.avatarUrl = URL.createObjectURL(files[0]);
        var wrap = document.querySelector('#sheet-root .avatar-edit');
        if (wrap) wrap.innerHTML = '<span class="avatar av-56"><img src="' + App.sheet.avatarUrl + '" alt=""></span><label class="file-pick">' + svg('image', 'sm') + '프로필 사진 바꾸기<input type="file" accept="image/*" data-file="avatar"></label>';
      }
    }
  });

  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var key = t.getAttribute('data-input');
    if (key === 'write-content') App.drafts.write = t.value;
    else if (key === 'repost-text') App.drafts.repost = t.value;
    else if (key === 'open-search') {
      App.messages.search = t.value;
      var listEl = document.getElementById('open-room-list');
      if (listEl) listEl.innerHTML = openRoomListHtml();
    }
  });

  window.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (App.modal) { App.modal = null; renderSheet(); return; }
      if (App.stories.viewer) { closeStory(); return; }
      if (App.lightbox) { App.lightbox = null; renderSheet(); return; }
      if (App.sheet) { closeSheet(); return; }
      if (App.chat) { cleanupChat(); App.tab = 'messages'; render(); }
    }
  });

  // 서비스 워커 등록 (오프라인 셸 캐시)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* file:// 등에서는 조용히 넘김 */ });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // 테스트·디버깅용 (필요 없으면 그대로 두어도 해가 없다)
  window.__MOSOL_APP__ = App;
})();

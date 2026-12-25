/*
 * demo.js — ?demo=1 안전한 데모 모드 (실제 Supabase 에 아무것도 쓰지 않음)
 *
 * 스크린샷·미리보기·UI 확인용 가짜 데이터와 가짜 저장소(store)를 제공합니다.
 * 반환하는 행 모양은 PostgREST 가 돌려주는 것과 같게(snake_case + embed) 맞춰
 * app.js 가 실제 모드와 데모 모드에서 같은 렌더링 코드를 씁니다.
 */
(function () {
  'use strict';

  // ------------------------------------------------------------ 그림(데모용 SVG)
  function svgUrl(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function nightScene(seed) {
    var palettes = [
      ['#0E1A2B', '#1E3A5F', '#91B9FF', '#F0B6CE', '#E8E5DC'],
      ['#101A18', '#1D3029', '#D8B66A', '#A94B48', '#E8E5DC'],
      ['#171B2E', '#2C2748', '#B5A0FF', '#80D8C1', '#F0B6CE'],
      ['#0B1622', '#14324A', '#80D8C1', '#91B9FF', '#FFC878']
    ];
    var p = palettes[seed % palettes.length];
    var flakes = '';
    for (var i = 0; i < 26; i++) {
      var x = (i * 137 + seed * 53) % 390;
      var y = (i * 89 + seed * 31) % 420;
      var r = 1 + ((i * 7 + seed) % 4) * 0.6;
      flakes += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#FFFFFF" opacity="' + (0.25 + (i % 5) * 0.12) + '"/>';
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="780" height="600" viewBox="0 0 780 600">' +
      '<defs>' +
      '<linearGradient id="sky" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="' + p[0] + '"/><stop offset="1" stop-color="' + p[1] + '"/></linearGradient>' +
      '<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="' + p[2] + '" stop-opacity="0.65"/><stop offset="1" stop-color="' + p[2] + '" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      '<rect width="780" height="600" fill="url(#sky)"/>' +
      '<ellipse cx="' + (seed % 2 ? 580 : 210) + '" cy="150" rx="230" ry="160" fill="url(#glow)"/>' +
      '<circle cx="' + (seed % 2 ? 590 : 200) + '" cy="140" r="58" fill="' + p[4] + '" opacity="0.92"/>' +
      '<circle cx="' + (seed % 2 ? 610 : 180) + '" cy="125" r="50" fill="' + p[1] + '" opacity="0.85"/>' +
      '<path d="M0 470 Q140 380 300 455 T620 430 T780 470 L780 600 L0 600 Z" fill="' + p[0] + '" opacity="0.9"/>' +
      '<path d="M0 520 Q200 460 420 515 T780 505 L780 600 L0 600 Z" fill="' + p[1] + '" opacity="0.95"/>' +
      '<path d="M0 560 Q220 520 460 562 T780 550 L780 600 L0 600 Z" fill="#FFFFFF" opacity="0.12"/>' +
      [0, 1, 2, 3].map(function (k) {
        var tx = 90 + k * 190 + (seed * 37) % 50;
        return '<g transform="translate(' + tx + ',0)"><path d="M0 470 L45 350 L90 470 Z" fill="' + p[0] + '"/><path d="M8 420 L45 330 L82 420 Z" fill="' + p[1] + '"/><rect x="41" y="470" width="8" height="26" fill="' + p[0] + '"/></g>';
      }).join('') +
      flakes +
      '<rect x="0" y="0" width="780" height="600" fill="' + p[3] + '" opacity="0.06"/>' +
      '</svg>';
    return svgUrl(svg);
  }

  function moireCard() {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="780" height="440" viewBox="0 0 780 440">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B1E25"/><stop offset="0.55" stop-color="#2A2F4A"/><stop offset="1" stop-color="#1B2A3A"/></linearGradient>' +
      '<radialGradient id="b1" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#91B9FF" stop-opacity="0.75"/><stop offset="1" stop-color="#91B9FF" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="b2" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#B5A0FF" stop-opacity="0.65"/><stop offset="1" stop-color="#B5A0FF" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="780" height="440" fill="url(#g)"/>' +
      '<circle cx="180" cy="120" r="220" fill="url(#b1)"/><circle cx="610" cy="330" r="240" fill="url(#b2)"/>' +
      '<text x="60" y="250" font-family="Georgia, serif" font-size="96" font-weight="700" fill="#F1F2F5" letter-spacing="14">MOIRE</text>' +
      '<text x="66" y="300" font-family="sans-serif" font-size="26" fill="#A5AAB5" letter-spacing="6">오늘의 기록을 모으는 곳</text>' +
      '</svg>';
    return svgUrl(svg);
  }

  function storyScene(seed) {
    var colors = [
      ['#91B9FF', '#B5A0FF'], ['#F0B6CE', '#FFC878'], ['#80D8C1', '#91B9FF'],
      ['#D8B66A', '#A94B48'], ['#B5A0FF', '#F0B6CE'], ['#1E3A5F', '#91B9FF']
    ];
    var c = colors[seed % colors.length];
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960" viewBox="0 0 540 960">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#111318"/><stop offset="0.45" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient>' +
      '<radialGradient id="s" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.35"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="540" height="960" fill="url(#g)"/><circle cx="' + (seed % 2 ? 380 : 150) + '" cy="300" r="230" fill="url(#s)"/>' +
      [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) {
        return '<circle cx="' + ((i * 97 + seed * 61) % 520 + 10) + '" cy="' + ((i * 151 + seed * 47) % 900 + 30) + '" r="' + (3 + (i % 4) * 2) + '" fill="#FFFFFF" opacity="' + (0.3 + (i % 3) * 0.2) + '"/>';
      }).join('') +
      '</svg>';
    return svgUrl(svg);
  }

  // ------------------------------------------------------------ 데모 사람들
  function profile(id, handle, nickname, bio, status, role, badges, activeBadge, invited) {
    return {
      id: id, handle: handle, nickname: nickname, bio: bio, avatar_url: '',
      activity_status: status, is_active: true, role: role || 'user',
      created_at: '2026-11-20T09:00:00Z', badges: badges || [], active_badge: activeBadge || '',
      suspended_until: null, is_permanently_banned: false, ban_reason: '', app_version: '2.25.0',
      web_invited_at: invited === false ? null : '2026-12-25T06:00:00Z', invited_by: null
    };
  }

  var PROFILES = {
    hanul: profile('u-hanul', 'hanul', '한울', '겨울밤 산책과 따뜻한 코코아 ☕️', '탐험 중', 'admin',
      ['first_post', 'web_explorer', 'talker', 'popular', 'admin'], 'grant:b-mosol-admin'),
    yunseo: profile('u-yunseo', 'yunseo', '윤서', '주말엔 카페 투어 🍰', '기록 중', 'user',
      ['first_post'], 'grant:b-firstwave'),
    jimin: profile('u-jimin', 'jimin', '지민', '밤 산책 좋아해요', '휴식 중', 'user',
      ['first_post', 'talker'], 'grant:b-honorary'),
    dohyun: profile('u-dohyun', 'dohyun', '도현', '사진 찍는 개발자 📷', '자리 비움', 'user',
      ['first_post'], 'grant:b-managed'),
    seoa: profile('u-seoa', 'seoa', '서아', '오늘도 천천히', '탐험 중', 'user',
      ['first_post'], 'grant:b-snowmate'),
    minjun: profile('u-minjun', 'minjun', '민준', '배드민턴 치는 사람 🏸', '탐험 중', 'user', [], ''),
    hhh: profile('u-hhh', 'hhh', '한울(부계)', '테스트용 부계정', '표시안함', 'user', [], '', false)
  };

  var CATALOG = [
    { id: 'b-firstwave', name: 'First Wave', icon: '🌊', description: '모솔 첫 물결을 함께한 사람 [holo:sunset]', color_hex: '#3B7DFF' },
    { id: 'b-honorary', name: 'honorary Wave', icon: '💫', description: '초대받은 특별한 친구 [holo:silver]', color_hex: '#6C7BFF' },
    { id: 'b-managed', name: '관리되는 모솔', icon: '🛡️', description: '함께 지켜보는 멤버', color_hex: '#4C9A8A' },
    { id: 'b-mosol-admin', name: '모솔 관리자', icon: '👑', description: '모솔을 지키는 관리자 [holo:custom,FF91B9FF|FFB5A0FF|FF80D8C1,45,1.2,wave]', color_hex: '#9B51E0' },
    { id: 'b-santa', name: '겨울 산타', icon: '🎅', description: '크리스마스 한정 배지 [holo:prism]', color_hex: '#D8B66A' },
    { id: 'b-snowmate', name: '시즌 메이트', icon: '❄️', description: '겨울밤을 함께 [holo:aurora]', color_hex: '#91B9FF' },
    { id: 'b-pulse', name: '네온 파티', icon: '🪩', description: '불금엔 여기 모여 [holo:neon]', color_hex: '#FF5FD8' }
  ];

  var USER_BADGES = [
    { user_id: 'u-hanul', badge_id: 'b-mosol-admin', badge: CATALOG[3] },
    { user_id: 'u-hanul', badge_id: 'b-firstwave', badge: CATALOG[0] },
    { user_id: 'u-hanul', badge_id: 'b-santa', badge: CATALOG[4] },
    { user_id: 'u-yunseo', badge_id: 'b-firstwave', badge: CATALOG[0] },
    { user_id: 'u-yunseo', badge_id: 'b-snowmate', badge: CATALOG[5] },
    { user_id: 'u-jimin', badge_id: 'b-honorary', badge: CATALOG[1] },
    { user_id: 'u-jimin', badge_id: 'b-pulse', badge: CATALOG[6] },
    { user_id: 'u-dohyun', badge_id: 'b-managed', badge: CATALOG[2] },
    { user_id: 'u-seoa', badge_id: 'b-snowmate', badge: CATALOG[5] }
  ];

  function minutesAgo(min) { return new Date(Date.now() - min * 60000).toISOString(); }
  function hoursFromNow(h) { return new Date(Date.now() + h * 3600000).toISOString(); }
  function daysFromNow(d) { return new Date(Date.now() + d * 86400000).toISOString(); }

  var STATE = null;

  function freshState() {
    var w1 = nightScene(0), w2 = nightScene(1), w3 = nightScene(2), w4 = nightScene(3);

    var repostOriginal = {
      post_id: 'p-seoa', author_name: '서아', author_handle: 'seoa', author_avatar: '',
      created_at: Date.parse(minutesAgo(95)), content: '모솔 웹 생겼다길래 구경 왔어요 🙌 잘 부탁해요!', images: []
    };

    var posts = [
      {
        id: 'p-hanul-welcome', author_id: 'u-hanul', post_type: 'general',
        content: '🎄 크리스마스 밤, 모솔에 눈이 내려요.\n아이폰 친구들도 웹으로 모솔에 놀러 와요! 초대장 링크를 열고 홈 화면에 추가하면 앱처럼 열려요.',
        media_urls: [w1, w2], shared_url: null, shared_title: null, shared_favicon: null, shared_image: null, shared_meta: null,
        poll_options: [], poll_ends_at: null, visibility: 'public', allowed_user_ids: [], is_hidden: false,
        category: '정보', is_pinned: true, is_notice: true, edited_at: null, scheduled_delete_at: null,
        created_at: minutesAgo(42),
        author: PROFILES.hanul,
        reactions: [
          { user_id: 'u-yunseo', reaction_type: '좋아요' }, { user_id: 'u-jimin', reaction_type: '신기해요' },
          { user_id: 'u-dohyun', reaction_type: '축하해요' }, { user_id: 'u-seoa', reaction_type: '좋아요' },
          { user_id: 'u-minjun', reaction_type: '좋아요' }
        ],
        comments: [{ count: 3 }], poll_votes: [], bookmarks: []
      },
      {
        id: 'p-yunseo-poll', author_id: 'u-yunseo', post_type: 'poll',
        content: '오늘 저녁 메뉴 뭐 먹지? 🍜',
        media_urls: [], shared_url: null, shared_title: null, shared_favicon: null, shared_image: null, shared_meta: null,
        poll_options: ['김치찌개', '초밥', '파스타', '떡볶이'], poll_ends_at: hoursFromNow(9),
        visibility: 'public', allowed_user_ids: [], is_hidden: false, category: '일상', is_pinned: false, is_notice: false,
        edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(68),
        author: PROFILES.yunseo,
        reactions: [{ user_id: 'u-jimin', reaction_type: '좋아요' }, { user_id: 'u-seoa', reaction_type: '재밌어요' }],
        comments: [{ count: 2 }],
        poll_votes: [
          { user_id: 'u-jimin', option_index: 1 }, { user_id: 'u-dohyun', option_index: 0 },
          { user_id: 'u-seoa', option_index: 1 }, { user_id: 'u-minjun', option_index: 3 }
        ],
        bookmarks: []
      },
      {
        id: 'p-jimin-web', author_id: 'u-jimin', post_type: 'web_share',
        content: '오늘 일기 쓰기 좋은 사이트 발견! 기록이 차곡차곡 쌓여요.',
        media_urls: [], shared_url: 'https://moirelog-e2upfp2c.manus.space', shared_title: '모아 — 오늘의 기록을 모으는 곳',
        shared_favicon: '', shared_image: moireCard(), shared_meta: null,
        poll_options: [], poll_ends_at: null, visibility: 'public', allowed_user_ids: [], is_hidden: false,
        category: '정보', is_pinned: false, is_notice: false, edited_at: null, scheduled_delete_at: null,
        created_at: minutesAgo(124),
        author: PROFILES.jimin,
        reactions: [{ user_id: 'u-hanul', reaction_type: '유용해요' }, { user_id: 'u-yunseo', reaction_type: '좋아요' }, { user_id: 'u-seoa', reaction_type: '좋아요' }],
        comments: [{ count: 1 }], poll_votes: [], bookmarks: []
      },
      {
        id: 'p-dohyun-walk', author_id: 'u-dohyun', post_type: 'general',
        content: '어제 밤 산책길. 눈이 소복소복 ❄️',
        media_urls: [w3], shared_url: null, shared_title: null, shared_favicon: null, shared_image: null, shared_meta: null,
        poll_options: [], poll_ends_at: null, visibility: 'public', allowed_user_ids: [], is_hidden: false,
        category: '일상', is_pinned: false, is_notice: false, edited_at: null, scheduled_delete_at: null,
        created_at: minutesAgo(210),
        author: PROFILES.dohyun,
        reactions: [{ user_id: 'u-hanul', reaction_type: '좋아요' }, { user_id: 'u-jimin', reaction_type: '공감해요' }],
        comments: [{ count: 1 }], poll_votes: [], bookmarks: []
      },
      {
        id: 'p-hanul-repost', author_id: 'u-hanul', post_type: 'general',
        content: '[repost]' + JSON.stringify(repostOriginal) + '[/repost]\n환영해요 서아님 🎉',
        media_urls: [], shared_url: null, shared_title: null, shared_favicon: null, shared_image: null, shared_meta: null,
        poll_options: [], poll_ends_at: null, visibility: 'public', allowed_user_ids: [], is_hidden: false,
        category: '일상', is_pinned: false, is_notice: false, edited_at: null, scheduled_delete_at: null,
        created_at: minutesAgo(260),
        author: PROFILES.hanul,
        reactions: [{ user_id: 'u-seoa', reaction_type: '좋아요' }],
        comments: [{ count: 0 }], poll_votes: [], bookmarks: []
      },
      {
        id: 'p-seoa', author_id: 'u-seoa', post_type: 'general',
        content: '모솔 웹 생겼다길래 구경 왔어요 🙌 잘 부탁해요!',
        media_urls: [w4], shared_url: null, shared_title: null, shared_favicon: null, shared_image: null, shared_meta: null,
        poll_options: [], poll_ends_at: null, visibility: 'public', allowed_user_ids: [], is_hidden: false,
        category: '일상', is_pinned: false, is_notice: false, edited_at: null, scheduled_delete_at: null,
        created_at: minutesAgo(320),
        author: PROFILES.seoa,
        reactions: [{ user_id: 'u-hanul', reaction_type: '축하해요' }, { user_id: 'u-yunseo', reaction_type: '좋아요' }, { user_id: 'u-minjun', reaction_type: '좋아요' }],
        comments: [{ count: 2 }], poll_votes: [], bookmarks: []
      }
    ];

    var comments = {
      'p-hanul-welcome': [
        { id: 'c1', post_id: 'p-hanul-welcome', author_id: 'u-yunseo', parent_id: null, content: '와 눈 내리는 거 너무 예뻐요 ❄️', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(30), author: PROFILES.yunseo },
        { id: 'c2', post_id: 'p-hanul-welcome', author_id: 'u-jimin', parent_id: 'c1', content: '저도 방금 홈 화면에 추가했어요!', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(24), author: PROFILES.jimin },
        { id: 'c3', post_id: 'p-hanul-welcome', author_id: 'u-dohyun', parent_id: null, content: '초대장 링크 잘 열려요 👍', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(12), author: PROFILES.dohyun }
      ],
      'p-yunseo-poll': [
        { id: 'c4', post_id: 'p-yunseo-poll', author_id: 'u-seoa', parent_id: null, content: '오늘 날씨엔 김치찌개죠 🍲', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(40), author: PROFILES.seoa },
        { id: 'c5', post_id: 'p-yunseo-poll', author_id: 'u-yunseo', parent_id: 'c4', content: '인정이요 ㅋㅋ', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(36), author: PROFILES.yunseo }
      ],
      'p-jimin-web': [
        { id: 'c6', post_id: 'p-jimin-web', author_id: 'u-hanul', parent_id: null, content: '모아 좋아요 ✨', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(80), author: PROFILES.hanul }
      ],
      'p-dohyun-walk': [
        { id: 'c7', post_id: 'p-dohyun-walk', author_id: 'u-jimin', parent_id: null, content: '분위기 미쳤다…', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(160), author: PROFILES.jimin }
      ],
      'p-hanul-repost': [],
      'p-seoa': [
        { id: 'c8', post_id: 'p-seoa', author_id: 'u-hanul', parent_id: null, content: '환영해요! 🎉', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(300), author: PROFILES.hanul },
        { id: 'c9', post_id: 'p-seoa', author_id: 'u-yunseo', parent_id: null, content: '서아야 반가워 👋', media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: minutesAgo(290), author: PROFILES.yunseo }
      ]
    };

    var stories = [
      { id: 's1', author_id: 'u-hanul', media_url: storyScene(0), media_type: 'image', caption: '크리스마스 밤 모솔 ❄️', created_at: minutesAgo(20), expires_at: hoursFromNow(23), views: [{ viewer_id: 'u-yunseo' }, { viewer_id: 'u-jimin' }], author: PROFILES.hanul },
      { id: 's2', author_id: 'u-yunseo', media_url: storyScene(1), media_type: 'image', caption: '케이크 먹는 날 🍰', created_at: minutesAgo(50), expires_at: hoursFromNow(23), views: [{ viewer_id: 'u-hanul' }], author: PROFILES.yunseo },
      { id: 's3', author_id: 'u-jimin', media_url: storyScene(2), media_type: 'image', caption: '겨울밤 산책', created_at: minutesAgo(90), expires_at: hoursFromNow(22), views: [], author: PROFILES.jimin },
      { id: 's4', author_id: 'u-dohyun', media_url: storyScene(3), media_type: 'image', caption: '오늘의 한 컷', created_at: minutesAgo(130), expires_at: hoursFromNow(22), views: [], author: PROFILES.dohyun },
      { id: 's5', author_id: 'u-seoa', media_url: storyScene(4), media_type: 'image', caption: '첫 스토리 ✨', created_at: minutesAgo(150), expires_at: hoursFromNow(21), views: [], author: PROFILES.seoa }
    ];

    var dmRooms = [
      {
        id: 'dm-1', user_a: 'u-hanul', user_b: 'u-yunseo', last_message: '웹 진짜 앱처럼 열려! 홈 화면에 추가했어 🎉',
        last_message_at: minutesAgo(8), created_at: daysFromNow(-2), profile_a: PROFILES.hanul, profile_b: PROFILES.yunseo
      },
      {
        id: 'dm-2', user_a: 'u-hanul', user_b: 'u-jimin', last_message: '오늘 스토리 봤어? 눈 내리는 거 예쁘지 ❄️',
        last_message_at: minutesAgo(52), created_at: daysFromNow(-1), profile_a: PROFILES.hanul, profile_b: PROFILES.jimin
      },
      {
        id: 'dm-3', user_a: 'u-dohyun', user_b: 'u-hanul', last_message: '사진 잘 나왔네!',
        last_message_at: hoursFromNow(-5), created_at: daysFromNow(-3), profile_a: PROFILES.dohyun, profile_b: PROFILES.hanul
      }
    ];

    var dmMessages = {
      'dm-1': [
        { id: 'm1', room_id: 'dm-1', sender_id: 'u-hanul', content: '윤서야, 모솔 웹 생겼다! 초대장 링크 보내줄게', media_url: null, is_deleted: false, read_at: minutesAgo(61), reply_to_id: null, created_at: minutesAgo(62), sender: PROFILES.hanul },
        { id: 'm2', room_id: 'dm-1', sender_id: 'u-yunseo', content: '오 열어볼게!', media_url: null, is_deleted: false, read_at: minutesAgo(60), reply_to_id: null, created_at: minutesAgo(61), sender: PROFILES.yunseo },
        { id: 'm3', room_id: 'dm-1', sender_id: 'u-hanul', content: '?invite=DEMO25 로 들어오면 돼', media_url: null, is_deleted: false, read_at: minutesAgo(10), reply_to_id: null, created_at: minutesAgo(11), sender: PROFILES.hanul },
        { id: 'm4', room_id: 'dm-1', sender_id: 'u-yunseo', content: '웹 진짜 앱처럼 열려! 홈 화면에 추가했어 🎉', media_url: null, is_deleted: false, read_at: null, reply_to_id: null, created_at: minutesAgo(8), sender: PROFILES.yunseo }
      ],
      'dm-2': [
        { id: 'm5', room_id: 'dm-2', sender_id: 'u-jimin', content: '오늘 스토리 봤어? 눈 내리는 거 예쁘지 ❄️', media_url: null, is_deleted: false, read_at: null, reply_to_id: null, created_at: minutesAgo(52), sender: PROFILES.jimin }
      ],
      'dm-3': [
        { id: 'm6', room_id: 'dm-3', sender_id: 'u-hanul', content: '도현아 어제 산책 사진 좋더라', media_url: null, is_deleted: false, read_at: minutesAgo(310), reply_to_id: null, created_at: minutesAgo(312), sender: PROFILES.hanul },
        { id: 'm7', room_id: 'dm-3', sender_id: 'u-dohyun', content: '사진 잘 나왔네!', media_url: null, is_deleted: false, read_at: null, reply_to_id: null, created_at: hoursFromNow(-5), sender: PROFILES.dohyun }
      ]
    };

    var openRooms = [
      { id: 'or-1', owner_id: 'u-hanul', title: '모솔 오픈채팅 테스트방', description: '아이폰·안드로이드 다 같이 노는 곳', category: '일상', join_code_required: false, is_closed: false, member_count: 6, last_message: '다들 홈 화면에 추가해 보세요!', last_message_at: minutesAgo(4), created_at: daysFromNow(-4), owner: PROFILES.hanul },
      { id: 'or-2', owner_id: 'u-yunseo', title: '겨울 밤 수다방', description: '따뜻한 차 한 잔과 함께', category: '일상', join_code_required: false, is_closed: false, member_count: 4, last_message: '오늘 눈 온다더니 진짜 오네', last_message_at: minutesAgo(26), created_at: daysFromNow(-2), owner: PROFILES.yunseo },
      { id: 'or-3', owner_id: 'u-jimin', title: 'MOIRE 개발 이야기', description: '모아레 브라우저 · 모솔 이야기', category: '정보', join_code_required: true, is_closed: false, member_count: 3, last_message: '2.25.0 업데이트 봤어?', last_message_at: minutesAgo(70), created_at: daysFromNow(-6), owner: PROFILES.jimin }
    ];

    var openMessages = {
      'or-1': [
        { id: 'om1', room_id: 'or-1', author_id: 'u-hanul', content: '여기가 모솔 웹 오픈채팅 테스트방이에요! 🎄', media_url: null, is_deleted: false, reply_to_id: null, created_at: minutesAgo(35), reads: [{ user_id: 'u-yunseo' }, { user_id: 'u-jimin' }], author: PROFILES.hanul },
        { id: 'om2', room_id: 'or-1', author_id: 'u-yunseo', content: '아이폰 사파리에서도 잘 열려요 👍', media_url: null, is_deleted: false, reply_to_id: null, created_at: minutesAgo(22), reads: [{ user_id: 'u-hanul' }], author: PROFILES.yunseo },
        { id: 'om3', room_id: 'or-1', author_id: 'u-jimin', content: '다들 홈 화면에 추가해 보세요!', media_url: null, is_deleted: false, reply_to_id: null, created_at: minutesAgo(4), reads: [], author: PROFILES.jimin }
      ],
      'or-2': [
        { id: 'om4', room_id: 'or-2', author_id: 'u-seoa', content: '오늘 눈 온다더니 진짜 오네', media_url: null, is_deleted: false, reply_to_id: null, created_at: minutesAgo(26), reads: [], author: PROFILES.seoa }
      ],
      'or-3': [
        { id: 'om5', room_id: 'or-3', author_id: 'u-jimin', content: '2.25.0 업데이트 봤어?', media_url: null, is_deleted: false, reply_to_id: null, created_at: minutesAgo(70), reads: [], author: PROFILES.jimin }
      ]
    };

    var notifications = [
      { id: 'n1', type: 'reaction', post_id: 'p-hanul-welcome', message: '윤서 님이 내 글에 공감했어요.', is_read: false, created_at: minutesAgo(30), actor: PROFILES.yunseo },
      { id: 'n2', type: 'comment', post_id: 'p-hanul-welcome', message: '지민 님이 내 글에 댓글을 남겼어요.', is_read: false, created_at: minutesAgo(24), actor: PROFILES.jimin },
      { id: 'n3', type: 'follow', post_id: null, message: '서아 님이 나를 팔로우했어요.', is_read: false, created_at: minutesAgo(78), actor: PROFILES.seoa },
      { id: 'n4', type: 'badge', post_id: null, message: '새 배지 「겨울 산타」를 받았어요.', is_read: true, created_at: hoursFromNow(-3), actor: PROFILES.hanul },
      { id: 'n5', type: 'notice', post_id: 'p-hanul-welcome', message: '새 공지가 올라왔어요.', is_read: true, created_at: minutesAgo(42), actor: PROFILES.hanul }
    ];

    var invites = [
      { code: 'DEMO25', created_by: 'u-hanul', created_by_name: '한울', created_by_handle: 'hanul', max_uses: 3, used_count: 1, remaining: 2, expires_at: daysFromNow(5), revoked: false, is_expired: false, created_at: minutesAgo(180) },
      { code: 'XMAS88', created_by: 'u-hanul', created_by_name: '한울', created_by_handle: 'hanul', max_uses: 5, used_count: 2, remaining: 3, expires_at: daysFromNow(11), revoked: false, is_expired: false, created_at: minutesAgo(600) },
      { code: 'WINTER', created_by: 'u-hanul', created_by_name: '한울', created_by_handle: 'hanul', max_uses: 1, used_count: 1, remaining: 0, expires_at: daysFromNow(-1), revoked: false, is_expired: true, created_at: daysFromNow(-8) },
      { code: 'YUNSEO', created_by: 'u-yunseo', created_by_name: '윤서', created_by_handle: 'yunseo', max_uses: 1, used_count: 0, remaining: 1, expires_at: daysFromNow(4), revoked: false, is_expired: false, created_at: minutesAgo(300) }
    ];

    var inviteMap = {
      DEMO25: { valid: true, reason: 'ok', inviter_name: '한울', inviter_handle: 'hanul', inviter_avatar: '', max_uses: 3, used_count: 1, remaining: 2, expires_at: daysFromNow(5), created_at: minutesAgo(180) },
      XMAS88: { valid: true, reason: 'ok', inviter_name: '한울', inviter_handle: 'hanul', inviter_avatar: '', max_uses: 5, used_count: 2, remaining: 3, expires_at: daysFromNow(11), created_at: minutesAgo(600) },
      WINTER: { valid: false, reason: 'expired', inviter_name: '한울', inviter_handle: 'hanul', inviter_avatar: '', max_uses: 1, used_count: 1, remaining: 0, expires_at: daysFromNow(-1), created_at: daysFromNow(-8) },
      USEDUP: { valid: false, reason: 'exhausted', inviter_name: '윤서', inviter_handle: 'yunseo', inviter_avatar: '', max_uses: 1, used_count: 1, remaining: 0, expires_at: daysFromNow(3), created_at: minutesAgo(500) },
      REVOKED: { valid: false, reason: 'revoked', inviter_name: '한울', inviter_handle: 'hanul', inviter_avatar: '', max_uses: 1, used_count: 0, remaining: 1, expires_at: daysFromNow(4), created_at: minutesAgo(400) },
      YUNSEO: { valid: true, reason: 'ok', inviter_name: '윤서', inviter_handle: 'yunseo', inviter_avatar: '', max_uses: 1, used_count: 0, remaining: 1, expires_at: daysFromNow(4), created_at: minutesAgo(300) }
    };

    // 1.1: 팔로우(mosol_follows: follower_id · following_id) · 차단(mosol_blocks: blocker_id · blocked_id)
    var follows = [
      { follower_id: 'u-hanul', following_id: 'u-yunseo' },
      { follower_id: 'u-hanul', following_id: 'u-jimin' },
      { follower_id: 'u-hanul', following_id: 'u-seoa' },
      { follower_id: 'u-yunseo', following_id: 'u-hanul' },
      { follower_id: 'u-seoa', following_id: 'u-hanul' },
      { follower_id: 'u-jimin', following_id: 'u-hanul' },
      { follower_id: 'u-dohyun', following_id: 'u-yunseo' },
      { follower_id: 'u-seoa', following_id: 'u-yunseo' },
      { follower_id: 'u-minjun', following_id: 'u-dohyun' }
    ];
    var blocks = [];

    return {
      posts: posts, comments: comments, stories: stories, dmRooms: dmRooms, dmMessages: dmMessages,
      openRooms: openRooms, openMessages: openMessages, notifications: notifications,
      invites: invites, inviteMap: inviteMap, follows: follows, blocks: blocks
    };
  }

  function createDemo(opts) {
    opts = opts || {};
    STATE = freshState();
    var persona = opts.asUser ? 'yunseo' : 'hanul';
    var loggedIn = opts.loggedIn !== false;
    if (opts.who && PROFILES[opts.who]) persona = opts.who;
    var claimed = false;

    function me() { return PROFILES[persona]; }
    function byId(id) {
      var keys = Object.keys(PROFILES);
      for (var i = 0; i < keys.length; i++) if (PROFILES[keys[i]].id === id) return PROFILES[keys[i]];
      return null;
    }
    function fail(msg) { var e = new Error(msg); e.status = 400; return e; }
    function wait(v) { return new Promise(function (resolve) { setTimeout(function () { resolve(v); }, 30); }); }
    function copy(o) { return JSON.parse(JSON.stringify(o)); }

    var store = {
      demo: true,
      // ---- auth / profile
      hasSession: function () { return loggedIn; },
      getUserId: function () { return loggedIn ? me().id : ''; },
      getUserEmail: function () { return loggedIn ? (me().handle + '@mosol.demo') : ''; },
      isAdmin: function () { return loggedIn && me().role === 'admin'; },
      signIn: function () { loggedIn = true; claimed = false; return wait({ user: { id: me().id } }); },
      signUp: function () { loggedIn = true; claimed = false; return wait({ user: { id: me().id } }); },
      signOut: function () { loggedIn = false; return wait(null); },
      loadMe: function () {
        if (!loggedIn) return wait(null);
        var p = copy(me());
        if (claimed) p.web_invited_at = new Date().toISOString();
        return wait(p);
      },
      ensureProfile: function () { return wait(copy(me())); },
      updateProfile: function (patch) {
        Object.keys(patch).forEach(function (k) { PROFILES[persona][k] = patch[k]; });
        return wait(copy(PROFILES[persona]));
      },
      uploadAvatar: function () { return wait(storyScene(2)); },
      // ---- invites
      getInvitePreview: function (code) {
        var key = String(code || '').trim().toUpperCase();
        var hit = STATE.inviteMap[key];
        if (!hit) return wait({ valid: false, reason: 'not_found' });
        return wait(copy(hit));
      },
      createInvite: function (maxUses, hours) {
        if (!loggedIn) return Promise.reject(fail('로그인이 필요해요.'));
        var admin = me().role === 'admin';
        var mine = STATE.invites.filter(function (i) { return i.created_by === me().id; });
        if (!admin && mine.length >= 1) return Promise.reject(fail('일반 계정은 초대장을 한 장만 만들 수 있어요.'));
        var code = 'M' + Math.random().toString(36).slice(2, 7).toUpperCase();
        var inv = {
          code: code, created_by: me().id, created_by_name: me().nickname, created_by_handle: me().handle,
          max_uses: admin ? Math.max(1, Math.min(500, maxUses || 1)) : 1, used_count: 0,
          remaining: admin ? Math.max(1, Math.min(500, maxUses || 1)) : 1,
          expires_at: new Date(Date.now() + (hours || 168) * 3600000).toISOString(),
          revoked: false, is_expired: false, created_at: new Date().toISOString()
        };
        STATE.invites.unshift(inv);
        STATE.inviteMap[code] = {
          valid: true, reason: 'ok', inviter_name: me().nickname, inviter_handle: me().handle, inviter_avatar: '',
          max_uses: inv.max_uses, used_count: 0, remaining: inv.max_uses, expires_at: inv.expires_at, created_at: inv.created_at
        };
        return wait(copy(inv));
      },
      claimInvite: function (code) {
        if (!loggedIn) return Promise.reject(fail('로그인이 필요해요.'));
        var key = String(code || '').trim().toUpperCase();
        var p = STATE.inviteMap[key];
        if (!p) return Promise.reject(fail('없는 초대 코드예요.'));
        if (p.reason === 'revoked') return Promise.reject(fail('회수된 초대장이에요.'));
        if (p.reason === 'expired') return Promise.reject(fail('기간이 지난 초대장이에요.'));
        if (p.reason === 'exhausted') return Promise.reject(fail('초대장의 남은 자리가 없어요.'));
        if (!claimed) {
          claimed = true;
          p.used_count += 1; p.remaining = Math.max(0, p.max_uses - p.used_count);
          var row = STATE.invites.filter(function (i) { return i.code === key; })[0];
          if (row) { row.used_count += 1; row.remaining = Math.max(0, row.max_uses - row.used_count); }
        }
        return wait({ ok: true, already_invited: false, invited_by: 'u-hanul', web_invited_at: new Date().toISOString() });
      },
      revokeInvite: function (code) {
        var key = String(code || '').trim().toUpperCase();
        var row = STATE.invites.filter(function (i) { return i.code === key; })[0];
        if (!row) return Promise.reject(fail('없는 초대 코드예요.'));
        if (row.created_by !== me().id && me().role !== 'admin') return Promise.reject(fail('이 초대장을 회수할 권한이 없어요.'));
        row.revoked = true;
        if (STATE.inviteMap[key]) STATE.inviteMap[key].reason = 'revoked';
        return wait({ ok: true, code: key, revoked: true });
      },
      listMyInvites: function () {
        if (!loggedIn) return wait([]);
        var admin = me().role === 'admin';
        return wait(copy(STATE.invites.filter(function (i) { return admin || i.created_by === me().id; })));
      },
      // ---- badges / feed
      loadBadgeCatalog: function () { return wait(copy(CATALOG)); },
      loadGrantedBadges: function (ids) {
        var wanted = ids && ids.length ? ids : [me().id];
        var out = {};
        USER_BADGES.forEach(function (ub) {
          if (wanted.indexOf(ub.user_id) >= 0) {
            if (!out[ub.user_id]) out[ub.user_id] = [];
            out[ub.user_id].push(ub.badge_id);
          }
        });
        return wait(out);
      },
      fetchFeed: function () {
        var blocked = STATE.blocks.filter(function (b) { return b.blocker_id === me().id; }).map(function (b) { return b.blocked_id; });
        return wait(copy(STATE.posts.filter(function (p) { return blocked.indexOf(p.author_id) < 0; })));
      },
      createPost: function (input) {
        var now = new Date().toISOString();
        var urls = (input.mediaUrls || []);
        var post = {
          id: 'p-' + Date.now(), author_id: me().id, post_type: 'general', content: input.content || '',
          media_urls: urls, shared_url: null, shared_title: null, shared_favicon: null, shared_image: null, shared_meta: null,
          poll_options: [], poll_ends_at: null, visibility: 'public', allowed_user_ids: [], is_hidden: false,
          category: input.category || '일상', is_pinned: false, is_notice: false, edited_at: null, scheduled_delete_at: null,
          created_at: now, author: copy(me()), reactions: [], comments: [{ count: 0 }], poll_votes: [], bookmarks: []
        };
        STATE.posts.unshift(post);
        STATE.comments[post.id] = [];
        return wait(copy(post));
      },
      repost: function (post, comment) {
        var block = { post_id: post.id, author_name: (post.author && (post.author.nickname || post.author.handle)) || '', author_handle: (post.author && post.author.handle) || '', author_avatar: (post.author && post.author.avatar_url) || '', created_at: Date.parse(post.created_at), content: String(post.content || '').slice(0, 400), images: (post.media_urls || []).slice(0, 4) };
        var content = '[repost]' + JSON.stringify(block) + '[/repost]' + (comment ? '\n' + comment : '');
        return store.createPost({ content: content, category: post.category || '일상', mediaUrls: [] });
      },
      toggleReaction: function (postId, currentType, nextType) {
        var post = STATE.posts.filter(function (p) { return p.id === postId; })[0];
        if (!post) return wait(null);
        post.reactions = post.reactions.filter(function (r) { return r.user_id !== me().id; });
        if (nextType) post.reactions.push({ user_id: me().id, reaction_type: nextType });
        return wait(null);
      },
      votePoll: function (postId, optionIndex) {
        var post = STATE.posts.filter(function (p) { return p.id === postId; })[0];
        if (!post) return wait(null);
        post.poll_votes = post.poll_votes.filter(function (v) { return v.user_id !== me().id; });
        if (optionIndex !== null && optionIndex !== undefined) post.poll_votes.push({ user_id: me().id, option_index: optionIndex });
        return wait(null);
      },
      fetchComments: function (postId) {
        var blocked = STATE.blocks.filter(function (b) { return b.blocker_id === me().id; }).map(function (b) { return b.blocked_id; });
        return wait(copy((STATE.comments[postId] || []).filter(function (c) { return blocked.indexOf(c.author_id) < 0; })));
      },
      addComment: function (postId, content, parentId) {
        var list = STATE.comments[postId] || (STATE.comments[postId] = []);
        var c = { id: 'c-' + Date.now(), post_id: postId, author_id: me().id, parent_id: parentId || null, content: content, media_url: null, is_pinned: false, edited_at: null, scheduled_delete_at: null, created_at: new Date().toISOString(), author: copy(me()) };
        list.push(c);
        var post = STATE.posts.filter(function (p) { return p.id === postId; })[0];
        if (post) post.comments = [{ count: list.length }];
        return wait(copy(c));
      },
      deleteComment: function (postId, commentId) {
        var list = STATE.comments[postId] || [];
        STATE.comments[postId] = list.filter(function (c) { return c.id !== commentId; });
        var post = STATE.posts.filter(function (p) { return p.id === postId; })[0];
        if (post) post.comments = [{ count: STATE.comments[postId].length }];
        return wait(null);
      },
      notify: function () { return Promise.resolve(); },
      // ---- stories
      fetchStories: function () {
        var blocked = STATE.blocks.filter(function (b) { return b.blocker_id === me().id; }).map(function (b) { return b.blocked_id; });
        return wait(copy(STATE.stories.filter(function (s) { return blocked.indexOf(s.author_id) < 0; })));
      },
      markStoryViewed: function (storyId) {
        var s = STATE.stories.filter(function (x) { return x.id === storyId; })[0];
        if (s && !s.views.some(function (v) { return v.viewer_id === me().id; })) s.views.push({ viewer_id: me().id });
        return wait(null);
      },
      addStory: function (input) {
        var s = { id: 's-' + Date.now(), author_id: me().id, media_url: input.mediaUrl || storyScene(Math.floor(Math.random() * 6)), media_type: 'image', caption: input.caption || '', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 86400000).toISOString(), views: [], author: copy(me()) };
        STATE.stories.unshift(s);
        return wait(copy(s));
      },
      deleteStory: function (storyId) {
        STATE.stories = STATE.stories.filter(function (s) { return s.id !== storyId; });
        return wait(null);
      },
      // ---- DM
      fetchDmRooms: function () {
        return wait(copy(STATE.dmRooms.filter(function (r) { return r.user_a === me().id || r.user_b === me().id; })));
      },
      openDm: function (otherId) {
        var other = byId(otherId);
        if (!other) return Promise.reject(fail('프로필을 찾을 수 없어요.'));
        var found = STATE.dmRooms.filter(function (r) {
          return (r.user_a === me().id && r.user_b === otherId) || (r.user_b === me().id && r.user_a === otherId);
        })[0];
        if (found) return wait(found.id);
        var uid = 'dm-' + Date.now();
        var a = me().id < otherId ? me().id : otherId;
        var b = me().id < otherId ? otherId : me().id;
        STATE.dmRooms.unshift({ id: uid, user_a: a, user_b: b, last_message: '', last_message_at: null, created_at: new Date().toISOString(), profile_a: copy(byId(a)), profile_b: copy(byId(b)) });
        STATE.dmMessages[uid] = [];
        return wait(uid);
      },
      fetchDmMessages: function (roomId) { return wait(copy(STATE.dmMessages[roomId] || [])); },
      sendDm: function (roomId, content) {
        var list = STATE.dmMessages[roomId] || (STATE.dmMessages[roomId] = []);
        var m = { id: 'm-' + Date.now(), room_id: roomId, sender_id: me().id, content: content, media_url: null, is_deleted: false, read_at: null, reply_to_id: null, created_at: new Date().toISOString(), sender: copy(me()) };
        list.push(m);
        var room = STATE.dmRooms.filter(function (r) { return r.id === roomId; })[0];
        if (room) { room.last_message = content; room.last_message_at = m.created_at; }
        return wait(copy(m));
      },
      markDmRead: function () { return wait(null); },
      subscribeDm: function () { return { stop: function () {} }; },
      // ---- open chat
      fetchOpenRooms: function () { return wait(copy(STATE.openRooms)); },
      createOpenRoom: function (input) {
        var id = 'or-' + Date.now();
        STATE.openRooms.unshift({
          id: id, owner_id: me().id, title: input.title, description: input.description || '', category: input.category || '일상',
          join_code_required: !!input.code, is_closed: false, member_count: 1, last_message: '', last_message_at: null,
          created_at: new Date().toISOString(), owner: copy(me())
        });
        STATE.openMessages[id] = [];
        return wait(id);
      },
      fetchOpenMessages: function (roomId) { return wait(copy(STATE.openMessages[roomId] || [])); },
      sendOpenMessage: function (roomId, content) {
        var list = STATE.openMessages[roomId] || (STATE.openMessages[roomId] = []);
        var m = { id: 'om-' + Date.now(), room_id: roomId, author_id: me().id, content: content, media_url: null, is_deleted: false, reply_to_id: null, created_at: new Date().toISOString(), reads: [], author: copy(me()) };
        list.push(m);
        var room = STATE.openRooms.filter(function (r) { return r.id === roomId; })[0];
        if (room) { room.last_message = content; room.last_message_at = m.created_at; }
        return wait(copy(m));
      },
      joinOpenRoom: function (roomId, code) {
        var room = STATE.openRooms.filter(function (r) { return r.id === roomId; })[0];
        if (!room) return Promise.reject(fail('방을 찾을 수 없어요.'));
        if (room.join_code_required && room.owner_id !== me().id && me().role !== 'admin' && String(code || '').trim() !== 'MOIRE') {
          return Promise.reject(fail('참여 코드가 맞지 않아요.'));
        }
        return wait(true);
      },
      markOpenReads: function () { return wait(null); },
      subscribeOpen: function () { return { stop: function () {} }; },
      // ---- notifications / profiles
      fetchNotifications: function () { return wait(copy(STATE.notifications)); },
      markNotificationRead: function (id) {
        var n = STATE.notifications.filter(function (x) { return x.id === id; })[0];
        if (n) n.is_read = true;
        return wait(null);
      },
      markAllNotificationsRead: function () {
        STATE.notifications.forEach(function (n) { n.is_read = true; });
        return wait(null);
      },
      fetchProfiles: function () {
        return wait([PROFILES.yunseo, PROFILES.jimin, PROFILES.dohyun, PROFILES.seoa, PROFILES.minjun].map(copy));
      },
      fetchProfile: function (userId) {
        var p = byId(userId);
        return wait(p ? copy(p) : null);
      },
      fetchProfilesByIds: function (ids) {
        return wait((ids || []).map(byId).filter(Boolean).map(copy));
      },
      fetchUserPosts: function (userId) {
        return wait(copy(STATE.posts.filter(function (p) { return p.author_id === userId; })));
      },
      // ---- 팔로우 · 차단 (mosol_follows · mosol_blocks 와 같은 컬럼 이름)
      fetchFollowingIds: function (userId) {
        return wait(STATE.follows.filter(function (f) { return f.follower_id === userId; }).map(function (f) { return f.following_id; }));
      },
      fetchFollowerIds: function (userId) {
        return wait(STATE.follows.filter(function (f) { return f.following_id === userId; }).map(function (f) { return f.follower_id; }));
      },
      fetchBlockedIds: function (userId) {
        return wait(STATE.blocks.filter(function (b) { return b.blocker_id === userId; }).map(function (b) { return b.blocked_id; }));
      },
      follow: function (targetId) {
        if (!loggedIn) return Promise.reject(fail('로그인이 필요해요.'));
        var dup = STATE.follows.some(function (f) { return f.follower_id === me().id && f.following_id === targetId; });
        if (!dup) STATE.follows.push({ follower_id: me().id, following_id: targetId });
        return wait(null);
      },
      unfollow: function (targetId) {
        STATE.follows = STATE.follows.filter(function (f) { return !(f.follower_id === me().id && f.following_id === targetId); });
        return wait(null);
      },
      block: function (targetId) {
        if (!loggedIn) return Promise.reject(fail('로그인이 필요해요.'));
        var dup = STATE.blocks.some(function (b) { return b.blocker_id === me().id && b.blocked_id === targetId; });
        if (!dup) STATE.blocks.push({ blocker_id: me().id, blocked_id: targetId });
        // 안드로이드 앱처럼 차단하면 팔로우도 끊는다.
        STATE.follows = STATE.follows.filter(function (f) { return !(f.follower_id === me().id && f.following_id === targetId); });
        return wait(null);
      },
      unblock: function (targetId) {
        STATE.blocks = STATE.blocks.filter(function (b) { return !(b.blocker_id === me().id && b.blocked_id === targetId); });
        return wait(null);
      },
      publicUrl: function (p) { return p; },
      _state: STATE,
      _profiles: PROFILES
    };
    return store;
  }

  window.MosolDemo = { create: createDemo, PROFILES: PROFILES, CATALOG: CATALOG };
})();

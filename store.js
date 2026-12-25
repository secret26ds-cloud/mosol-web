/*
 * store.js — MOSOL 웹(PWA) 데이터 계층
 *
 * 실제 모드는 MOIRE BROWSER 2.25.0 안드로이드 앱(Mosol.kt · Mosol2190.kt · MosolOpenChat.kt ·
 * MosolSocial.kt · Mosol2250.kt)과 **같은 표·컬럼·FK 고정 임베드·RPC**를 그대로 씁니다.
 *   표: mosol_profiles · mosol_posts · mosol_comments · mosol_reactions · mosol_poll_votes
 *       mosol_stories · mosol_story_views · mosol_dm_rooms · mosol_dm_messages
 *       mosol_open_rooms · mosol_open_messages · mosol_open_reads · mosol_notifications
 *       mosol_badges · mosol_user_badges · mosol_follows · mosol_blocks · (신규) mosol_invites
 *   팔로우·차단(1.1): 안드로이드 Mosol.kt 와 같은 표·컬럼을 그대로 쓴다.
 *       mosol_follows(follower_id, following_id) · mosol_blocks(blocker_id, blocked_id)
 *   Storage 버킷: mosol-media (공개 읽기 · 본인 폴더 auth.uid()/* 쓰기)
 *   함수: get_mosol_invite_preview · create_mosol_invite · claim_mosol_invite ·
 *         revoke_mosol_invite · list_my_mosol_invites · mosol_dm_open · mosol_open_join ·
 *         mosol_open_set_code
 */
(function () {
  'use strict';

  // 안드로이드 MosolApi.PROFILE_FIELDS 와 같은 목록 (추가 컬럼 web_invited_at 은 내 프로필 조회에만 붙임)
  var PROFILE_FIELDS = 'id,handle,nickname,bio,avatar_url,activity_status,is_active,role,created_at,' +
    'badges,active_badge,suspended_until,is_permanently_banned,ban_reason,app_version';

  var POST_FIELDS = 'id,author_id,post_type,content,media_urls,shared_url,shared_title,shared_favicon,' +
    'shared_image,shared_meta,poll_options,poll_ends_at,visibility,allowed_user_ids,is_hidden,' +
    'category,is_pinned,is_notice,edited_at,scheduled_delete_at,created_at,' +
    'author:mosol_profiles!mosol_posts_author_id_fkey(' + PROFILE_FIELDS + '),' +
    'reactions:mosol_reactions(user_id,reaction_type),' +
    'comments:mosol_comments(count),' +
    'poll_votes:mosol_poll_votes(user_id,option_index),' +
    'bookmarks:mosol_bookmarks(id,user_id,folder_id)';

  var STORY_FIELDS = 'id,author_id,media_url,media_type,created_at,expires_at,caption,' +
    'views:mosol_story_views(viewer_id),' +
    'author:mosol_profiles!mosol_stories_author_id_fkey(' + PROFILE_FIELDS + ')';

  var DM_ROOM_FIELDS = 'id,user_a,user_b,last_message,last_message_at,created_at,' +
    'profile_a:mosol_profiles!mosol_dm_rooms_user_a_fkey(' + PROFILE_FIELDS + '),' +
    'profile_b:mosol_profiles!mosol_dm_rooms_user_b_fkey(' + PROFILE_FIELDS + ')';

  var DM_MESSAGE_FIELDS = 'id,room_id,sender_id,content,media_url,is_deleted,read_at,reply_to_id,created_at,' +
    'sender:mosol_profiles!mosol_dm_messages_sender_id_fkey(' + PROFILE_FIELDS + ')';

  var OPEN_ROOM_FIELDS = 'id,owner_id,title,description,category,join_code_required,is_closed,member_count,' +
    'last_message,last_message_at,created_at,' +
    'owner:mosol_profiles!mosol_open_rooms_owner_id_fkey(' + PROFILE_FIELDS + ')';

  var OPEN_MESSAGE_FIELDS = 'id,room_id,author_id,content,media_url,is_deleted,reply_to_id,created_at,' +
    'reads:mosol_open_reads(user_id),' +
    'author:mosol_profiles!mosol_open_messages_author_id_fkey(' + PROFILE_FIELDS + ')';

  var COMMENT_FIELDS = 'id,post_id,author_id,parent_id,content,media_url,is_pinned,edited_at,' +
    'scheduled_delete_at,created_at,' +
    'author:mosol_profiles!mosol_comments_author_id_fkey(' + PROFILE_FIELDS + ')';

  function nowIso() { return new Date().toISOString(); }

  // ------------------------------------------------------------ 사진 압축 (안드로이드 1280px·300KB / 프사 512px·100KB)
  function loadBitmap(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('이 사진 형식은 읽을 수 없어요. JPEG·PNG 사진을 골라 주세요.'));
      };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, quality) {
    return new Promise(function (resolve) { canvas.toBlob(function (b) { resolve(b); }, 'image/jpeg', quality); });
  }

  async function compressImage(file, maxEdge, maxBytes) {
    var img = await loadBitmap(file);
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var longEdge = Math.max(w, h);
    if (longEdge > maxEdge) {
      var ratio = maxEdge / longEdge;
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    var quality = 0.9;
    var blob = null;
    for (var pass = 0; pass < 6; pass++) {
      canvas.width = Math.max(1, Math.round(w));
      canvas.height = Math.max(1, Math.round(h));
      ctx.fillStyle = '#111318';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      quality = 0.9;
      for (var step = 0; step < 6; step++) {
        blob = await canvasToBlob(canvas, quality);
        if (blob && blob.size <= maxBytes) return blob;
        quality = Math.max(0.4, quality - 0.12);
      }
      w *= 0.8;
      h *= 0.8;
    }
    return blob;
  }

  function createReal(client, config) {
    var uid = '';
    var catalogCache = null;

    function meRow() {
      var s = client.getSession();
      uid = (s && s.user && s.user.id) || uid || '';
      return uid;
    }

    function normalizeHandle(raw) {
      var h = String(raw || '').trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '_').slice(0, 20);
      if (!h) h = 'moire';
      if (/^[0-9]/.test(h)) h = 'u' + h.slice(0, 19);
      if (h.length < 3) h = (h + '___').slice(0, 3);
      return h;
    }

    function escapeLike(v) { return String(v).replace(/[%,()]/g, ''); }

    var store = {
      demo: false,

      // ------------------------------------------------------------ Auth · Profile
      hasSession: function () {
        var s = client.getSession();
        return !!(s && s.access_token && s.user && s.user.id);
      },
      getUserId: function () { return meRow(); },
      getUserEmail: function () {
        var s = client.getSession();
        return (s && s.user && s.user.email) || '';
      },
      isAdmin: function () { return false; },

      signIn: async function (email, password) {
        var s = await client.signIn(email, password);
        uid = (s.user && s.user.id) || '';
        return s;
      },
      signUp: async function (email, password) {
        var s = await client.signUp(email, password);
        uid = (s.user && s.user.id) || '';
        return s;
      },
      signOut: async function () {
        await client.signOut();
        uid = '';
        catalogCache = null;
      },

      loadMe: async function () {
        var id = meRow();
        if (!id) return null;
        var rows = await client.rest('GET', 'mosol_profiles', {
          select: PROFILE_FIELDS + ',web_invited_at,invited_by',
          id: 'eq.' + id,
          limit: 1
        });
        return (rows && rows[0]) || null;
      },

      ensureProfile: async function (opts) {
        opts = opts || {};
        var existing = await store.loadMe();
        if (existing) return existing;
        var id = meRow();
        var email = store.getUserEmail();
        var base = normalizeHandle(email.split('@')[0] || 'moire');
        var nickname = String(opts.nickname || '').trim() || (email.split('@')[0] || '모아레').slice(0, 20);
        var wanted = opts.handle ? normalizeHandle(opts.handle) : '';
        for (var attempt = 0; attempt < 5; attempt++) {
          var handle = wanted ? (attempt === 0 ? wanted : (wanted.slice(0, 16) + attempt)) : (attempt === 0 ? base : (base.slice(0, 16) + attempt));
          try {
            var rows = await client.rest('POST', 'mosol_profiles', '', {
              id: id, nickname: nickname, handle: handle, bio: '', activity_status: '표시안함', is_active: true
            }, 'return=representation');
            if (rows && rows[0]) return rows[0];
          } catch (e) {
            if (e.status !== 409 && String(e.code) !== '23505') throw e;
          }
        }
        return store.loadMe();
      },

      updateProfile: async function (patch) {
        var id = meRow();
        var rows = await client.rest('PATCH', 'mosol_profiles', 'id=eq.' + encodeURIComponent(id), patch, 'return=representation');
        return rows && rows[0];
      },

      uploadAvatar: async function (file) {
        var id = meRow();
        var blob = await compressImage(file, 512, 100 * 1024);
        var path = id + '/avatar-' + Date.now() + '.jpg';
        await client.upload(path, blob, 'image/jpeg');
        return client.publicUrl(path);
      },

      // ------------------------------------------------------------ Invites (RPC)
      getInvitePreview: async function (code) {
        var data = await client.rpc('get_mosol_invite_preview', { p_code: String(code || '').trim().toUpperCase() });
        return data || { valid: false, reason: 'not_found' };
      },
      createInvite: function (maxUses, hours) {
        return client.rpc('create_mosol_invite', { p_max_uses: maxUses, p_expires_hours: hours });
      },
      claimInvite: function (code) {
        return client.rpc('claim_mosol_invite', { p_code: String(code || '').trim().toUpperCase() });
      },
      revokeInvite: function (code) {
        return client.rpc('revoke_mosol_invite', { p_code: String(code || '').trim().toUpperCase() });
      },
      listMyInvites: async function () {
        var data = await client.rpc('list_my_mosol_invites', {});
        return Array.isArray(data) ? data : [];
      },

      // ------------------------------------------------------------ Badges · Feed
      loadBadgeCatalog: async function () {
        if (catalogCache) return catalogCache;
        var rows = await client.rest('GET', 'mosol_badges', 'select=id,name,icon,description,color_hex,created_at&order=created_at.asc');
        catalogCache = rows || [];
        return catalogCache;
      },
      loadGrantedBadges: async function (ids) {
        var list = (ids || []).filter(Boolean);
        if (!list.length) return {};
        var rows = await client.rest('GET', 'mosol_user_badges',
          'select=user_id,badge_id&user_id=in.(' + list.join(',') + ')&limit=500');
        var out = {};
        (rows || []).forEach(function (r) {
          if (!out[r.user_id]) out[r.user_id] = [];
          out[r.user_id].push(r.badge_id);
        });
        return out;
      },
      fetchFeed: async function () {
        var rows = await client.rest('GET', 'mosol_posts',
          'select=' + POST_FIELDS + '&order=is_pinned.desc,created_at.desc&limit=40');
        return rows || [];
      },
      createPost: async function (input) {
        var id = meRow();
        var urls = [];
        var files = input.files || [];
        for (var i = 0; i < files.length; i++) {
          var blob = await compressImage(files[i], 1280, 300 * 1024);
          var path = id + '/post-' + Date.now() + '-' + i + '.jpg';
          await client.upload(path, blob, 'image/jpeg');
          urls.push(client.publicUrl(path));
        }
        var body = {
          author_id: id,
          post_type: 'general',
          content: String(input.content || '').trim(),
          media_urls: urls,
          visibility: 'public',
          allowed_user_ids: [],
          category: input.category || '일상'
        };
        var rows = await client.rest('POST', 'mosol_posts', '', body, 'return=representation');
        return rows && rows[0];
      },
      repost: async function (post, comment) {
        var author = post.author || {};
        var block = {
          post_id: post.id,
          author_name: author.nickname || author.handle || '',
          author_handle: author.handle || '',
          author_avatar: author.avatar_url || '',
          created_at: Date.parse(post.created_at) || Date.now(),
          content: String(post.content || '').replace(/^\[repost\][\s\S]*?\[\/repost\]\s*/,'').slice(0, 400),
          images: (post.media_urls || []).slice(0, 4)
        };
        var rest = String(comment || '').trim();
        var content = '[repost]' + JSON.stringify(block) + '[/repost]' + (rest ? '\n' + rest : '');
        return store.createPost({ content: content, category: post.category || '일상', files: [] });
      },
      toggleReaction: async function (postId, currentType, nextType) {
        var id = meRow();
        if (!nextType) {
          await client.rest('DELETE', 'mosol_reactions', 'post_id=eq.' + encodeURIComponent(postId) + '&user_id=eq.' + encodeURIComponent(id));
          return;
        }
        await client.rest('POST', 'mosol_reactions', '', {
          post_id: postId, user_id: id, reaction_type: nextType
        }, 'resolution=merge-duplicates,return=representation');
      },
      votePoll: async function (postId, optionIndex) {
        var id = meRow();
        await client.rest('DELETE', 'mosol_poll_votes', 'post_id=eq.' + encodeURIComponent(postId) + '&user_id=eq.' + encodeURIComponent(id));
        if (optionIndex !== null && optionIndex !== undefined) {
          await client.rest('POST', 'mosol_poll_votes', '', { post_id: postId, user_id: id, option_index: optionIndex }, 'return=representation');
        }
      },
      fetchComments: async function (postId) {
        var rows = await client.rest('GET', 'mosol_comments',
          'select=' + COMMENT_FIELDS + '&post_id=eq.' + encodeURIComponent(postId) + '&order=created_at.asc&limit=100');
        return rows || [];
      },
      addComment: async function (postId, content, parentId) {
        var id = meRow();
        var body = { post_id: postId, author_id: id, content: String(content || '').trim() };
        if (parentId) body.parent_id = parentId;
        var rows = await client.rest('POST', 'mosol_comments', '', body, 'return=representation');
        return rows && rows[0];
      },
      deleteComment: async function (commentId) {
        await client.rest('DELETE', 'mosol_comments', 'id=eq.' + encodeURIComponent(commentId));
      },
      notify: async function (userId, type, postId, message) {
        var id = meRow();
        if (!userId || userId === id) return;
        try {
          await client.rest('POST', 'mosol_notifications', '', {
            user_id: userId, actor_id: id, type: type, message: message || '', post_id: postId || null
          }, 'return=minimal');
        } catch (e) { /* 알림은 실패해도 원래 일은 그대로 */ }
      },

      // ------------------------------------------------------------ Stories
      fetchStories: async function () {
        var rows = await client.rest('GET', 'mosol_stories',
          'select=' + STORY_FIELDS + '&expires_at=gt.' + encodeURIComponent(nowIso()) + '&order=created_at.desc&limit=80');
        return rows || [];
      },
      markStoryViewed: async function (storyId) {
        var id = meRow();
        try {
          await client.rest('POST', 'mosol_story_views', '', {
            story_id: storyId, viewer_id: id, viewed_at: nowIso()
          }, 'resolution=merge-duplicates,return=minimal');
        } catch (e) { /* 이미 본 기록이면 무시 */ }
      },
      addStory: async function (input) {
        var id = meRow();
        var blob = await compressImage(input.file, 1280, 300 * 1024);
        var path = id + '/story/story-' + Date.now() + '.jpg';
        await client.upload(path, blob, 'image/jpeg');
        var rows = await client.rest('POST', 'mosol_stories', '', {
          author_id: id,
          media_url: client.publicUrl(path),
          media_type: 'image',
          caption: String(input.caption || '').trim(),
          expires_at: new Date(Date.now() + 86400000).toISOString()
        }, 'return=representation');
        return rows && rows[0];
      },
      deleteStory: async function (storyId) {
        await client.rest('DELETE', 'mosol_stories', 'id=eq.' + encodeURIComponent(storyId));
      },

      // ------------------------------------------------------------ 1:1 DM
      fetchDmRooms: async function () {
        var id = meRow();
        var rows = await client.rest('GET', 'mosol_dm_rooms',
          'select=' + DM_ROOM_FIELDS + '&or=(user_a.eq.' + id + ',user_b.eq.' + id + ')&order=last_message_at.desc.nullslast,created_at.desc&limit=60');
        return rows || [];
      },
      openDm: function (otherId) {
        return client.rpc('mosol_dm_open', { p_other: otherId });
      },
      fetchDmMessages: async function (roomId) {
        var rows = await client.rest('GET', 'mosol_dm_messages',
          'select=' + DM_MESSAGE_FIELDS + '&room_id=eq.' + encodeURIComponent(roomId) + '&order=created_at.desc&limit=80');
        return (rows || []).slice().reverse();
      },
      sendDm: async function (roomId, content) {
        var id = meRow();
        var rows = await client.rest('POST', 'mosol_dm_messages', '', {
          room_id: roomId, sender_id: id, content: String(content || '').trim()
        }, 'return=representation');
        return rows && rows[0];
      },
      markDmRead: async function (roomId) {
        var id = meRow();
        try {
          await client.rest('PATCH', 'mosol_dm_messages',
            'room_id=eq.' + encodeURIComponent(roomId) + '&sender_id=neq.' + encodeURIComponent(id) + '&read_at=is.null',
            { read_at: nowIso() }, 'return=minimal');
        } catch (e) { /* 읽음 표시 실패는 조용히 넘김 */ }
      },
      subscribeDm: function (roomId, handlers) {
        return client.subscribePostgresChanges({
          table: 'mosol_dm_messages',
          filter: 'room_id=eq.' + roomId,
          event: 'INSERT',
          onRecord: handlers && handlers.onRecord,
          onStatus: handlers && handlers.onStatus
        });
      },

      // ------------------------------------------------------------ Open chat
      fetchOpenRooms: async function () {
        var rows = await client.rest('GET', 'mosol_open_rooms',
          'select=' + OPEN_ROOM_FIELDS + '&order=last_message_at.desc.nullslast,created_at.desc&limit=60');
        return rows || [];
      },
      createOpenRoom: async function (input) {
        var id = meRow();
        var rows = await client.rest('POST', 'mosol_open_rooms', '', {
          owner_id: id,
          title: String(input.title || '').trim(),
          description: String(input.description || '').trim(),
          category: input.category || '일상',
          join_code_required: false
        }, 'return=representation');
        var room = rows && rows[0];
        if (room && input.code) {
          await client.rpc('mosol_open_set_code', { p_room_id: room.id, p_code: String(input.code).trim() });
        }
        return room && room.id;
      },
      fetchOpenMessages: async function (roomId) {
        var rows = await client.rest('GET', 'mosol_open_messages',
          'select=' + OPEN_MESSAGE_FIELDS + '&room_id=eq.' + encodeURIComponent(roomId) + '&order=created_at.desc&limit=80');
        return (rows || []).slice().reverse();
      },
      sendOpenMessage: async function (roomId, content) {
        var id = meRow();
        var rows = await client.rest('POST', 'mosol_open_messages', '', {
          room_id: roomId, author_id: id, content: String(content || '').trim()
        }, 'return=representation');
        return rows && rows[0];
      },
      joinOpenRoom: function (roomId, code) {
        return client.rpc('mosol_open_join', { p_room_id: roomId, p_code: code || null });
      },
      markOpenReads: async function (roomId, messages) {
        var id = meRow();
        var rows = (messages || []).filter(function (m) {
          if (!m || m.is_deleted || m.author_id === id) return false;
          var reads = m.reads || [];
          return !reads.some(function (r) { return r.user_id === id; });
        }).map(function (m) {
          return { message_id: m.id, room_id: roomId, user_id: id, read_at: nowIso() };
        });
        if (!rows.length) return;
        try {
          await client.rest('POST', 'mosol_open_reads', '', rows, 'resolution=merge-duplicates,return=minimal');
        } catch (e) { /* 읽음 표시 실패는 조용히 넘김 */ }
      },
      subscribeOpen: function (roomId, handlers) {
        return client.subscribePostgresChanges({
          table: 'mosol_open_messages',
          filter: 'room_id=eq.' + roomId,
          event: 'INSERT',
          onRecord: handlers && handlers.onRecord,
          onStatus: handlers && handlers.onStatus
        });
      },

      // ------------------------------------------------------------ Notifications · Profiles
      fetchNotifications: async function () {
        var id = meRow();
        var rows = await client.rest('GET', 'mosol_notifications',
          'select=id,type,post_id,message,is_read,created_at,actor:mosol_profiles!mosol_notifications_actor_id_fkey(' + PROFILE_FIELDS + ')' +
          '&user_id=eq.' + encodeURIComponent(id) + '&order=created_at.desc&limit=50');
        return rows || [];
      },
      markNotificationRead: async function (notificationId) {
        await client.rest('PATCH', 'mosol_notifications', 'id=eq.' + encodeURIComponent(notificationId), { is_read: true }, 'return=minimal');
      },
      markAllNotificationsRead: async function () {
        var id = meRow();
        await client.rest('PATCH', 'mosol_notifications', 'user_id=eq.' + encodeURIComponent(id) + '&is_read=eq.false', { is_read: true }, 'return=minimal');
      },
      fetchProfiles: async function () {
        var rows = await client.rest('GET', 'mosol_profiles', 'select=' + PROFILE_FIELDS + '&order=created_at.desc&limit=60');
        return rows || [];
      },
      fetchProfile: async function (userId) {
        if (!userId) return null;
        var rows = await client.rest('GET', 'mosol_profiles',
          'select=' + PROFILE_FIELDS + '&id=eq.' + encodeURIComponent(userId) + '&limit=1');
        return (rows && rows[0]) || null;
      },
      fetchProfilesByIds: async function (ids) {
        var list = (ids || []).filter(Boolean);
        if (!list.length) return [];
        var rows = await client.rest('GET', 'mosol_profiles',
          'select=' + PROFILE_FIELDS + '&id=in.(' + list.map(encodeURIComponent).join(',') + ')&limit=200');
        return rows || [];
      },
      fetchUserPosts: async function (userId) {
        if (!userId) return [];
        var rows = await client.rest('GET', 'mosol_posts',
          'select=' + POST_FIELDS + '&author_id=eq.' + encodeURIComponent(userId) + '&order=created_at.desc&limit=40');
        return rows || [];
      },

      // ------------------------------------------------------------ 팔로우 · 차단
      // 1.1: MOIRE BROWSER 2.25.0(Mosol.kt · MosolController.kt)과 같은 표·컬럼·요청 모양.
      fetchFollowingIds: async function (userId) {
        if (!userId) return [];
        var rows = await client.rest('GET', 'mosol_follows',
          'select=follower_id,following_id&follower_id=eq.' + encodeURIComponent(userId) + '&limit=1000');
        return (rows || []).map(function (r) { return r.following_id; }).filter(Boolean);
      },
      fetchFollowerIds: async function (userId) {
        if (!userId) return [];
        var rows = await client.rest('GET', 'mosol_follows',
          'select=follower_id,following_id&following_id=eq.' + encodeURIComponent(userId) + '&limit=1000');
        return (rows || []).map(function (r) { return r.follower_id; }).filter(Boolean);
      },
      fetchBlockedIds: async function (userId) {
        if (!userId) return [];
        var rows = await client.rest('GET', 'mosol_blocks',
          'select=blocker_id,blocked_id&blocker_id=eq.' + encodeURIComponent(userId) + '&limit=1000');
        return (rows || []).map(function (r) { return r.blocked_id; }).filter(Boolean);
      },
      follow: async function (targetId) {
        var id = meRow();
        await client.rest('POST', 'mosol_follows', '', { follower_id: id, following_id: targetId }, 'return=minimal');
      },
      unfollow: async function (targetId) {
        var id = meRow();
        await client.rest('DELETE', 'mosol_follows',
          'follower_id=eq.' + encodeURIComponent(id) + '&following_id=eq.' + encodeURIComponent(targetId));
      },
      block: async function (targetId) {
        var id = meRow();
        await client.rest('POST', 'mosol_blocks', '', { blocker_id: id, blocked_id: targetId }, 'return=minimal');
      },
      unblock: async function (targetId) {
        var id = meRow();
        await client.rest('DELETE', 'mosol_blocks',
          'blocker_id=eq.' + encodeURIComponent(id) + '&blocked_id=eq.' + encodeURIComponent(targetId));
      },

      publicUrl: function (p) { return client.publicUrl(p); }
    };

    return store;
  }

  window.MosolStore = {
    createReal: createReal,
    compressImage: compressImage
  };
})();

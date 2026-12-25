/*
 * supabase-client.js — MOSOL 웹(PWA)용 아주 작은 Supabase 클라이언트 (외부 라이브러리 없음)
 *
 * MOIRE BROWSER 안드로이드 앱(MosolClient.kt · SupabaseSync.kt · MosolRealtime.kt)이 쓰는
 * 것과 **같은 REST/Storage/Realtime/GoTrue 주소와 머리말**을 그대로 씁니다.
 *   · Auth      : POST {url}/auth/v1/token?grant_type=password · /signup · /refresh_token · /logout
 *   · REST      : {url}/rest/v1/{table}?{query}   (PostgREST — apikey + Bearer access_token)
 *   · RPC       : POST {url}/rest/v1/rpc/{fn}
 *   · Storage   : POST {url}/storage/v1/object/{bucket}/{path}  (x-upsert: true)
 *   · Realtime  : wss://{ref}.supabase.co/realtime/v1/websocket?apikey=…&vsn=1.0.0 (Phoenix)
 *
 * 빌드 도구 없이 그냥 <script> 로 불러 씁니다. window.MosolSupabase.createClient(url, key).
 */
(function () {
  'use strict';

  var SESSION_KEY = 'mosol.session.v1';

  function nowSec() {
    return Math.floor(Date.now() / 1000);
  }

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function createClient(projectUrl, apiKey, bucket) {
    var url = String(projectUrl || '').replace(/\/+$/, '');
    var key = String(apiKey || '');
    var mediaBucket = bucket || 'mosol-media';
    var session = readSession();

    function saveSession(next) {
      session = next || null;
      try {
        if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        else localStorage.removeItem(SESSION_KEY);
      } catch (e) { /* 저장소가 막혀 있으면 메모리 세션만 쓴다 */ }
      return session;
    }

    function adoptAuthPayload(data) {
      if (!data) return null;
      var src = data.session || data;
      if (!src.access_token) return null;
      var next = {
        access_token: src.access_token,
        refresh_token: src.refresh_token || (session && session.refresh_token) || '',
        expires_at: src.expires_at || (nowSec() + (src.expires_in || 3600)),
        user: src.user || (session && session.user) || null
      };
      return saveSession(next);
    }

    function errorFrom(status, data, fallback) {
      var msg = '';
      if (data && typeof data === 'object') {
        msg = data.message || data.msg || data.error_description || data.error || data.hint || '';
      } else if (typeof data === 'string') {
        msg = data;
      }
      var err = new Error(msg || fallback || ('요청에 실패했어요 (' + status + ')'));
      err.status = status;
      if (data && typeof data === 'object') {
        err.code = data.code || data.error_code || data.error || '';
        err.details = data;
      }
      return err;
    }

    async function fetchJson(method, fullUrl, headers, body) {
      var init = { method: method, headers: headers };
      if (body !== undefined && body !== null) init.body = body;
      var res;
      try {
        res = await fetch(fullUrl, init);
      } catch (e) {
        var netErr = new Error('인터넷 연결을 확인해 주세요.');
        netErr.status = 0;
        netErr.cause = e;
        throw netErr;
      }
      var text = await res.text();
      var data = null;
      if (text) {
        try { data = JSON.parse(text); } catch (e) { data = text; }
      }
      return { res: res, data: data };
    }

    // ---------------------------------------------------------------- Auth
    async function signIn(email, password) {
      var out = await fetchJson('POST', url + '/auth/v1/token?grant_type=password', {
        'apikey': key,
        'Content-Type': 'application/json'
      }, JSON.stringify({ email: String(email || '').trim(), password: String(password || '') }));
      if (!out.res.ok) throw errorFrom(out.res.status, out.data, '로그인에 실패했어요.');
      var s = adoptAuthPayload(out.data);
      if (!s) throw new Error('로그인 응답에 세션이 없어요.');
      return s;
    }

    async function signUp(email, password) {
      var out = await fetchJson('POST', url + '/auth/v1/signup', {
        'apikey': key,
        'Content-Type': 'application/json'
      }, JSON.stringify({ email: String(email || '').trim(), password: String(password || '') }));
      if (!out.res.ok) throw errorFrom(out.res.status, out.data, '회원가입에 실패했어요.');
      var s = adoptAuthPayload(out.data);
      if (s) return s;
      // 이메일 확인이 켜져 있어 세션이 바로 오지 않으면 곧바로 로그인해 본다.
      try {
        return await signIn(email, password);
      } catch (e) {
        var pending = new Error('가입 확인 메일을 확인한 뒤 로그인해 주세요.');
        pending.code = 'confirm_email';
        throw pending;
      }
    }

    async function refreshSession() {
      if (!session || !session.refresh_token) return null;
      var out = await fetchJson('POST', url + '/auth/v1/token?grant_type=refresh_token', {
        'apikey': key,
        'Content-Type': 'application/json'
      }, JSON.stringify({ refresh_token: session.refresh_token }));
      if (!out.res.ok) {
        saveSession(null);
        return null;
      }
      return adoptAuthPayload(out.data);
    }

    async function ensureSession() {
      if (!session) return null;
      if (session.expires_at && session.expires_at - 60 < nowSec() && session.refresh_token) {
        try {
          var next = await refreshSession();
          if (!next) return null;
        } catch (e) {
          return session;
        }
      }
      return session;
    }

    async function signOut() {
      var current = session;
      saveSession(null);
      if (!current || !current.access_token) return;
      try {
        await fetch(url + '/auth/v1/logout', {
          method: 'POST',
          headers: { 'apikey': key, 'Authorization': 'Bearer ' + current.access_token }
        });
      } catch (e) { /* 로컬 세션은 이미 지웠다 */ }
    }

    // ---------------------------------------------------------------- REST
    function buildQuery(query) {
      if (!query) return '';
      if (typeof query === 'string') return query.charAt(0) === '?' ? query : '?' + query;
      var sp = new URLSearchParams();
      Object.keys(query).forEach(function (k) {
        if (query[k] !== undefined && query[k] !== null) sp.append(k, String(query[k]));
      });
      var s = sp.toString();
      return s ? '?' + s : '';
    }

    async function request(method, path, opts) {
      opts = opts || {};
      if (opts.auth !== false) await ensureSession();
      var headers = { 'apikey': key };
      if (session && session.access_token) headers['Authorization'] = 'Bearer ' + session.access_token;
      var body = opts.body;
      var isRaw = (typeof Blob !== 'undefined' && body instanceof Blob) ||
        (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) ||
        typeof body === 'string';
      if (body !== undefined && body !== null && !isRaw) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(body);
      }
      if (opts.contentType) headers['Content-Type'] = opts.contentType;
      if (opts.prefer) headers['Prefer'] = opts.prefer;
      if (opts.headers) Object.keys(opts.headers).forEach(function (k) { headers[k] = opts.headers[k]; });

      var out = await fetchJson(method, url + path + buildQuery(opts.query), headers, body);
      if (out.res.status === 401 && opts.retry !== false && session && session.refresh_token) {
        var refreshed = null;
        try { refreshed = await refreshSession(); } catch (e) { refreshed = null; }
        if (refreshed) {
          var retryOpts = Object.assign({}, opts, { retry: false });
          return request(method, path, retryOpts);
        }
      }
      if (!out.res.ok) throw errorFrom(out.res.status, out.data);
      return out.data;
    }

    function rest(method, table, query, body, prefer) {
      return request(method, '/rest/v1/' + table, { query: query, body: body, prefer: prefer });
    }

    function rpc(fn, args) {
      return request('POST', '/rest/v1/rpc/' + fn, { body: args || {} });
    }

    // ---------------------------------------------------------------- Storage
    function storagePath(path) {
      return String(path).split('/').map(encodeURIComponent).join('/');
    }

    function publicUrl(path) {
      return url + '/storage/v1/object/public/' + mediaBucket + '/' + storagePath(path);
    }

    async function upload(path, blob, contentType) {
      await ensureSession();
      var headers = {
        'apikey': key,
        'Authorization': 'Bearer ' + (session ? session.access_token : ''),
        'Content-Type': contentType || 'image/jpeg',
        'cache-control': '31536000',
        'x-upsert': 'true'
      };
      var out = await fetchJson('POST', url + '/storage/v1/object/' + mediaBucket + '/' + storagePath(path), headers, blob);
      if (!out.res.ok) throw errorFrom(out.res.status, out.data, '사진을 올리지 못했어요.');
      return path;
    }

    // ---------------------------------------------------------------- Realtime (Phoenix)
    /*
     * postgres_changes 구독 하나만 다룬다(안드로이드 MosolRealtimeProtocol 과 같은 프레임).
     *   {topic:'realtime:mosol_dm_messages:room_id=eq.<id>', event:'phx_join', payload:{config:{postgres_changes:[…]}, access_token}}
     * 실패하면 2→4→8…초 간격으로 다시 붙고, 그동안 화면은 폴링 폴백을 돌린다.
     */
    function subscribePostgresChanges(opts) {
      var table = opts.table;
      var filter = opts.filter || '';
      var event = opts.event || 'INSERT';
      var onRecord = opts.onRecord || function () {};
      var onStatus = opts.onStatus || function () {};
      var wsBase = url.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
      var wsUrl = wsBase + '/realtime/v1/websocket?apikey=' + encodeURIComponent(key) + '&vsn=1.0.0';
      var topic = 'realtime:' + table + (filter ? ':' + filter : '');
      var stopped = false;
      var attempts = 0;
      var ws = null;
      var heartbeat = null;
      var reconnectTimer = null;

      function send(frame) {
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(frame));
      }

      function reconnectLater() {
        if (stopped) return;
        var wait = Math.min(2000 * Math.pow(2, Math.min(attempts, 4)), 30000);
        attempts += 1;
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(open, wait);
      }

      function open() {
        if (stopped) return;
        try {
          ws = new WebSocket(wsUrl);
        } catch (e) {
          reconnectLater();
          return;
        }
        ws.onopen = function () {
          attempts = 0;
          var change = { event: event, schema: 'public', table: table };
          if (filter) change.filter = filter;
          send({
            topic: topic,
            event: 'phx_join',
            payload: {
              config: { postgres_changes: [change] },
              access_token: (session && session.access_token) || ''
            },
            ref: '1'
          });
          if (heartbeat) clearInterval(heartbeat);
          heartbeat = setInterval(function () {
            send({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'hb' });
          }, 25000);
        };
        ws.onmessage = function (evt) {
          var msg;
          try { msg = JSON.parse(evt.data); } catch (e) { return; }
          if (!msg) return;
          if (msg.event === 'postgres_changes') {
            var data = msg.payload && msg.payload.data;
            if (!data) return;
            var type = String(data.type || 'INSERT').toUpperCase();
            if (type === 'DELETE') onRecord({ type: 'DELETE', record: data.old_record || data.record || {} });
            else onRecord({ type: type, record: data.record || {} });
          } else if (msg.event === 'phx_reply') {
            var status = msg.payload && msg.payload.status;
            if (status === 'ok') onStatus(true);
            else { onStatus(false); reconnectLater(); }
          } else if (msg.event === 'system' && msg.payload && msg.payload.status === 'error') {
            onStatus(false);
            reconnectLater();
          }
        };
        ws.onclose = function () {
          if (heartbeat) clearInterval(heartbeat);
          heartbeat = null;
          onStatus(false);
          reconnectLater();
        };
        ws.onerror = function () {
          try { ws.close(); } catch (e) { /* ignore */ }
        };
      }

      open();

      return {
        stop: function () {
          stopped = true;
          if (heartbeat) clearInterval(heartbeat);
          if (reconnectTimer) clearTimeout(reconnectTimer);
          if (ws) {
            try { ws.close(); } catch (e) { /* ignore */ }
          }
          ws = null;
        }
      };
    }

    return {
      url: url,
      key: key,
      bucket: mediaBucket,
      signIn: signIn,
      signUp: signUp,
      signOut: signOut,
      refreshSession: refreshSession,
      ensureSession: ensureSession,
      getSession: function () { return session; },
      setSession: saveSession,
      rest: rest,
      rpc: rpc,
      upload: upload,
      publicUrl: publicUrl,
      subscribePostgresChanges: subscribePostgresChanges
    };
  }

  window.MosolSupabase = { createClient: createClient };
})();

var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.js
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var __defProp22 = Object.defineProperty;
var __name22 = /* @__PURE__ */ __name2((target, value) => __defProp22(target, "name", { value, configurable: true }), "__name");
var UPSTREAM_ORIGIN = "https://nfieyeke.gensparkspace.com";
var MEDIA_ORIGIN = "https://bluechat-sync.by-youhei.workers.dev";
var CALL_SERVERS = [1, 2, 3].map((i) => `https://bluechat-call-${i}.by-youhei.workers.dev`);
var VIDEO_SERVERS = ["https://bluechat-video-1.by-youhei.workers.dev"];
var TABLE_PREFIX = "bluetalk:table:";
var SESSION_PREFIX = "bluetalk:admin-session:";
var ADMIN_SESSION_TTL = 60 * 60 * 8;
function corsHeaders(origin2) {
  const allowed = origin2 && /^https:\/\/(bluetalk|bluechat[a-z0-9-]*)\.by-youhei\.workers\.dev$/.test(origin2) || origin2 === "https://bluetalk.pages.dev" ? origin2 : "https://bluetalk.by-youhei.workers.dev";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Token",
    "Access-Control-Max-Age": "86400"
  };
}
__name(corsHeaders, "corsHeaders");
__name2(corsHeaders, "corsHeaders");
__name22(corsHeaders, "corsHeaders");
function json(data, status, origin2) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", ...corsHeaders(origin2) }
  });
}
__name(json, "json");
__name2(json, "json");
__name22(json, "json");
function validTable(name) {
  return ["users", "messages", "conversations", "friendships", "calls", "call_signals", "signals", "appeals", "stickers"].indexOf(name) !== -1;
}
__name(validTable, "validTable");
__name2(validTable, "validTable");
__name22(validTable, "validTable");
function tableKey(name) {
  return TABLE_PREFIX + name;
}
__name(tableKey, "tableKey");
__name2(tableKey, "tableKey");
__name22(tableKey, "tableKey");
var BT_TCACHE = /* @__PURE__ */ new Map();
var BT_D1READY = false;
var BT_MSGIDS = /* @__PURE__ */ new Set();
var BT_MSGHASH = /* @__PURE__ */ new Map();
function btHashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
var BT_D1FLAG = null;
var BT_D1FLAGAT = 0;
async function btD1FlagOn(env) {
  return !!(env && env.BLUETALK_D1);
}
__name(btD1FlagOn, "btD1FlagOn");
__name2(btD1FlagOn, "btD1FlagOn");
async function d1MsgInit(env) {
  if (BT_D1READY)
    return true;
  if (!env || !env.BLUETALK_D1)
    return false;
  await env.BLUETALK_D1.prepare("CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, conversation_id TEXT, sender_id TEXT, created_at INTEGER, body TEXT)").run();
  await env.BLUETALK_D1.prepare("CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, created_at)").run();
  try { await env.BLUETALK_D1.prepare("ALTER TABLE messages ADD COLUMN hash TEXT").run(); } catch (e) {}
  const c = await env.BLUETALK_D1.prepare("SELECT COUNT(*) AS n FROM messages").first();
  let flag = "";
  try {
    flag = await btKvGet2(env, "btx_msg_d1") || "";
  } catch (e) {
  }
  if (flag !== "1") {
    let old = [];
    try {
      const raw = await btKvGet2(env, "bluetalk:table:messages");
      old = raw ? JSON.parse(raw) : [];
    } catch (e) {
    }
    if (Array.isArray(old) && old.length) {
      await d1MsgPut(env, old);
      const keep = new Set(old.map((r) => String(r.id)));
      const cur = await env.BLUETALK_D1.prepare("SELECT id FROM messages").all();
      const stale = (cur && cur.results || []).map((r) => String(r.id)).filter((id) => !keep.has(id));
      for (let i = 0; i < stale.length; i += 40) {
        const st = env.BLUETALK_D1.prepare("DELETE FROM messages WHERE id=?");
        await env.BLUETALK_D1.batch(stale.slice(i, i + 40).map((id) => st.bind(id)));
      }
    }
    try {
      await btKvPut2(env, "btx_msg_d1", "1");
    } catch (e) {
    }
  }
  try {
    const r = await env.BLUETALK_D1.prepare("SELECT id, hash FROM messages").all();
    const rs = r && r.results || [];
    for (let i = 0; i < rs.length; i++) {
      BT_MSGIDS.add(String(rs[i].id));
      if (rs[i].hash) BT_MSGHASH.set(String(rs[i].id), String(rs[i].hash));
    }
  } catch (e) {
  }
  BT_D1READY = true;
  return true;
}
__name(d1MsgInit, "d1MsgInit");
__name2(d1MsgInit, "d1MsgInit");
async function d1MsgPut(env, rows) {
  const st = env.BLUETALK_D1.prepare("INSERT INTO messages(id,conversation_id,sender_id,created_at,body,hash) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET conversation_id=excluded.conversation_id, sender_id=excluded.sender_id, created_at=excluded.created_at, body=excluded.body, hash=excluded.hash");
  let n = 0;
  for (let i = 0; i < rows.length; i += 40) {
    const chunk = rows.slice(i, i + 40).map(function(r) {
      BT_MSGIDS.add(String(r.id));
      const _body = JSON.stringify(r);
      BT_MSGHASH.set(String(r.id), btHashStr(_body));
      return st.bind(String(r.id), String(r.conversation_id || ""), String(r.sender_id || ""), Number(r.created_at || r.sent_at || 0) || 0, _body, btHashStr(_body));
    });
    await env.BLUETALK_D1.batch(chunk);
    n += chunk.length;
  }
  return n;
}
__name(d1MsgPut, "d1MsgPut");
__name2(d1MsgPut, "d1MsgPut");
async function d1MsgRead(env) {
  if (!await d1MsgInit(env))
    return null;
  const out = [];
  let off = 0;
  for (; ; ) {
    const r = await env.BLUETALK_D1.prepare("SELECT body FROM messages ORDER BY created_at ASC LIMIT 300 OFFSET ?").bind(off).all();
    const rs = r && r.results || [];
    for (let i = 0; i < rs.length; i++) {
      try {
        out.push(JSON.parse(rs[i].body));
      } catch (e) {
      }
    }
    if (rs.length < 300)
      break;
    off += 300;
    if (off > 3e4)
      break;
  }
  return out;
}
__name(d1MsgRead, "d1MsgRead");
__name2(d1MsgRead, "d1MsgRead");
async function d1MsgSync(env, rows) {
  if (!await d1MsgInit(env))
    return false;
  const want = /* @__PURE__ */ new Set();
  for (let i = 0; i < rows.length; i++)
    want.add(String(rows[i].id));
  const add = [];
  for (let i = 0; i < rows.length; i++)
    if (!BT_MSGIDS.has(String(rows[i].id)) || BT_MSGHASH.get(String(rows[i].id)) !== btHashStr(JSON.stringify(rows[i])))
      add.push(rows[i]);
  const del = [];
  BT_MSGIDS.forEach(function(id) {
    if (!want.has(id))
      del.push(id);
  });
  if (add.length)
    await d1MsgPut(env, add);
  if (del.length) {
    const st = env.BLUETALK_D1.prepare("DELETE FROM messages WHERE id=?");
    for (let i = 0; i < del.length; i += 40) {
      await env.BLUETALK_D1.batch(del.slice(i, i + 40).map(function(id) {
        BT_MSGIDS.delete(id);
        BT_MSGHASH.delete(id);
        return st.bind(id);
      }));
    }
  }
  return true;
}
__name(d1MsgSync, "d1MsgSync");
__name2(d1MsgSync, "d1MsgSync");
function btLine7(v) { return v; }
__name(btLine7, "btLine7");
__name2(btLine7, "btLine7");

var BT_STICKER_FIELDS = ["pack_stickers", "pack_sounds", "image_url"];
async function btStickerExtract(env, rows) {
  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") { out.push(r); continue; }
    const big = {};
    let has = false;
    for (const f of BT_STICKER_FIELDS) {
      if (r[f] !== void 0 && r[f] !== null && JSON.stringify(r[f]).length > 1e5) { big[f] = r[f]; has = true; }
    }
    if (!has) { out.push(r); continue; }
    await btKvPut2(env, "btx_stickerpack_" + String(r.id), JSON.stringify(big));
    const copy = { ...r, bt_pack_ref: 1 };
    for (const f of Object.keys(big)) delete copy[f];
    out.push(copy);
  }
  return out;
}
async function btStickerHydrate(env, rows) {
  for (const r of rows) {
    if (r && r.bt_pack_ref) {
      try {
        const raw = await btKvGet2(env, "btx_stickerpack_" + String(r.id));
        if (raw) Object.assign(r, JSON.parse(raw));
      } catch (e) {}
    }
  }
  return rows;
}
var BT_STICKER_MIGRATED = false;

let __btD1KvReady = null;
async function btD1KvInit(env) {
  if (!env || !env.BLUETALK_D1) return false;
  if (!__btD1KvReady) __btD1KvReady = env.BLUETALK_D1.prepare("CREATE TABLE IF NOT EXISTS bt_kv(k TEXT PRIMARY KEY, v TEXT, exp INTEGER)").run().then(() => true).catch(() => { __btD1KvReady = null; return false; });
  return __btD1KvReady;
}
async function btD1KvGet(env, k) {
  try {
    if (!await btD1KvInit(env)) return null;
    const r = await env.BLUETALK_D1.prepare("SELECT v, exp FROM bt_kv WHERE k=?").bind(String(k)).first();
    if (!r) return null;
    if (r.exp && Number(r.exp) < Date.now()) return null;
    return r.v;
  } catch (e) { return null; }
}
async function btD1KvPut(env, k, v, ttlSec) {
  try {
    if (!await btD1KvInit(env)) return false;
    const exp = ttlSec ? Date.now() + ttlSec * 1000 : 0;
    await env.BLUETALK_D1.prepare("INSERT INTO bt_kv(k,v,exp) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, exp=excluded.exp").bind(String(k), String(v), exp).run();
    return true;
  } catch (e) { return false; }
}
var __btKvMiss = new Map();
var __btKvDownUntil = 0;
async function btKvGet2(env, k) {
  const d = await btD1KvGet(env, k);
  if (d != null) return d;
  const now = Date.now();
  const m = __btKvMiss.get(k);
  if (m && now - m < 60000) return null;
  if (now < __btKvDownUntil) return null;
  try {
    const v = await env.BLUETALK_KV.get(k);
    if (v != null) { try { await btD1KvPut(env, k, v); } catch (e) {} return v; }
    if (__btKvMiss.size > 500) __btKvMiss.clear();
    __btKvMiss.set(k, now);
    return null;
  } catch (e) { __btKvDownUntil = now + 300000; return null; }
}
async function btKvPut2(env, k, v, ttlSec) {
  __btKvMiss.delete(k);
  if (await btD1KvPut(env, k, v, ttlSec)) return true;
  await env.BLUETALK_KV.put(k, v, ttlSec ? { expirationTtl: ttlSec } : undefined);
  return true;
}
async function btKvGetBuf(env, k) {
  try { return await env.BLUETALK_KV.get(k, { type: "arrayBuffer" }); } catch (e) { return null; }
}
async function btKvDel2(env, k) {
  __btKvMiss.set(k, Date.now());
  try { if (await btD1KvInit(env)) await env.BLUETALK_D1.prepare("DELETE FROM bt_kv WHERE k=?").bind(String(k)).run(); } catch (e) {}
  try { await env.BLUETALK_KV.delete(k); } catch (e) {}
}
async function btLoginJson(env, uid, extra) {
  const token = await btSessIssue(env, uid);
  const body = Object.assign({ ok: true, id: uid, token }, extra || {});
  return jsonRes(body, 200, { "set-cookie": "btx_sess_c=" + token + "; Max-Age=15552000; Path=/; SameSite=Lax; Secure" });
}
async function readTable(env, name) {
  if (name === "messages" && env && env.BLUETALK_D1 && await btD1FlagOn(env)) {
    try {
      const _d1r = await d1MsgRead(env);
      if (_d1r)
        return _d1r;
    } catch (e_d1r) {
    }
  }
  const c = BT_TCACHE.get(name);
  const now = Date.now();
  if (name !== "friendships" && name !== "calls" && c && now - c.at < 10000)
    return c.value;
  for (let a = 0; a < 3; a++) {
    try {
      const raw = await btKvGet2(env, tableKey(name));
      let v = [];
      if (raw) {
        try {
          const p = JSON.parse(raw);
          v = Array.isArray(p) ? p : [];
        } catch (e2) {
          v = c && c.value || [];
        }
      }
      if (name === "stickers") {
        await btStickerHydrate(env, v);
        if (!BT_STICKER_MIGRATED && v.some((r) => r && !r.bt_pack_ref && BT_STICKER_FIELDS.some((f) => r[f] && JSON.stringify(r[f]).length > 1e5))) {
          BT_STICKER_MIGRATED = true;
          try { await writeTable(env, "stickers", v); } catch (e) {}
        }
      }
      BT_TCACHE.set(name, { at: now, value: v });
      return v;
    } catch (e) {
      await new Promise((r2) => setTimeout(r2, 120 * (a + 1)));
    }
  }
  return c && c.value || [];
}
__name(readTable, "readTable");
__name2(readTable, "readTable");
__name22(readTable, "readTable");
var BT_TQ = /* @__PURE__ */ new Map();
async function writeTable(env, name, rows) {
  if (name === "messages" && env && env.BLUETALK_D1 && await btD1FlagOn(env)) {
    try {
      if (await d1MsgSync(env, rows))
        return;
    } catch (e_d1w) {
    }
  }
  const run = /* @__PURE__ */ __name22(async () => {
    let last = null;
    if (name === "users") {
      try {
        const _freshRaw = await btKvGet2(env, tableKey("users"));
        const _fresh = _freshRaw ? JSON.parse(_freshRaw) : [];
        if (Array.isArray(_fresh) && _fresh.length) {
          const _ids = new Set(rows.map((r) => String(r && r.id)));
          const _byId = new Map(_fresh.map((r) => [String(r && r.id), r]));
          for (const r of rows) {
            const f = r && _byId.get(String(r.id));
            if (f && f.password && !r.password) r.password = f.password;
          }
          const _cut = Date.now() - 600000;
          for (const f of _fresh) {
            if (f && !_ids.has(String(f.id)) && Number(f.created_at || 0) > _cut) rows.push(f);
          }
        }
      } catch (e) {}
    }
    const storedRows = name === "stickers" ? await btStickerExtract(env, rows) : rows;
    const _json = JSON.stringify(storedRows);
    let _h = 0; for (let i = 0; i < _json.length; i++) _h = ((_h << 5) - _h + _json.charCodeAt(i)) | 0;
    const _hk = name + ":" + _json.length + ":" + _h;
    if (globalThis.__btLastWrite && globalThis.__btLastWrite[name] === _hk) { BT_TCACHE.set(name, { at: Date.now(), value: rows }); return; }
    for (let a = 0; a < 4; a++) {
      try {
        await btKvPut2(env, tableKey(name), _json);
        (globalThis.__btLastWrite = globalThis.__btLastWrite || {})[name] = _hk;
        BT_TCACHE.set(name, { at: Date.now(), value: rows });
        return;
      } catch (e) {
        last = e;
        await new Promise((r2) => setTimeout(r2, 350 * (a + 1)));
      }
    }
    throw last;
  }, "run");
  const prev = BT_TQ.get(name) || Promise.resolve();
  const p = prev.then(run, run);
  BT_TQ.set(name, p.catch(() => {
  }));
  return p;
}
__name(writeTable, "writeTable");
__name2(writeTable, "writeTable");
__name22(writeTable, "writeTable");
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, "0")).join("");
}
__name(sha256, "sha256");
__name2(sha256, "sha256");
__name22(sha256, "sha256");
function adminTokenIdentity(request) {
  const token = requestAdminToken(request) || "";
  return token ? token.slice(0, 8) : "";
}
__name(adminTokenIdentity, "adminTokenIdentity");
__name2(adminTokenIdentity, "adminTokenIdentity");
__name22(adminTokenIdentity, "adminTokenIdentity");
function requestAdminToken(request) {
  const auth = request.headers.get("Authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7) : request.headers.get("X-Admin-Token") || "";
}
__name(requestAdminToken, "requestAdminToken");
__name2(requestAdminToken, "requestAdminToken");
__name22(requestAdminToken, "requestAdminToken");

async function btPwHash(plain) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(plain)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  const b64 = (a) => btoa(String.fromCharCode.apply(null, Array.from(a)));
  return "pbkdf2$100000$" + b64(salt) + "$" + b64(new Uint8Array(bits));
}
async function btPwVerify(stored, plain) {
  const s = String(stored || "");
  if (!s || plain == null || String(plain) === "") return false;
  if (s.indexOf("pbkdf2$") !== 0) return s === String(plain);
  try {
    const parts = s.split("$");
    const iter = Number(parts[1]) || 100000;
    const salt = Uint8Array.from(atob(parts[2]), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(plain)), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, key, 256);
    const got = btoa(String.fromCharCode.apply(null, Array.from(new Uint8Array(bits))));
    return got === parts[3];
  } catch (e) { return false; }
}
async function btSessGen(env, uid) {
  try { return Number(await btKvGet2(env, "btx_sessgen_" + uid) || 0) || 0; } catch (e) { return 0; }
}
async function btSessRevokeAll(env, uid) {
  try {
    const g = await btSessGen(env, uid);
    await btKvPut2(env, "btx_sessgen_" + uid, String(g + 1));
    BT_SESSCACHE.clear();
  } catch (e) {}
}
async function btAdminPinOk(env, pw) {
  if (!pw) return false;
  const pin = await btKvGet2(env, "btx_admin_pin");
  if (!pin) return false;
  if (String(pin).indexOf("pbkdf2$") === 0) return await btPwVerify(pin, String(pw));
  if (String(pw) === pin) {
    try { await btKvPut2(env, "btx_admin_pin", await btPwHash(String(pw))); } catch (e) {}
    return true;
  }
  return false;
}
async function btErrLog(env, where, msg) {
  try {
    let arr = [];
    try { arr = JSON.parse(await btD1KvGet(env, "btx_errlog_d1") || "[]"); } catch (e) {}
    if (!Array.isArray(arr)) arr = [];
    arr.push({ at: Date.now(), where: String(where || "").slice(0, 60), msg: String(msg || "").slice(0, 280) });
    await btD1KvPut(env, "btx_errlog_d1", JSON.stringify(arr.slice(-50)));
  } catch (e) {}
}
async function btSessIssue(env, uid) {
  const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
  const gen = await btSessGen(env, uid);
  await btKvPut2(env, "btx_sess_" + token, String(uid) + "|" + gen, 15552000);
  return token;
}
async function btRateHit(env, request, key) {
  try {
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const k = "btx_rl_" + key + "_" + ip;
    const cur = Number(await btD1KvGet(env, k) || 0) || 0;
    await btD1KvPut(env, k, String(cur + 1), 600);
    return cur + 1;
  } catch (e) { return 0; }
}
async function btRateBlocked(env, request, key) {
  try {
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    return (Number(await btD1KvGet(env, "btx_rl_" + key + "_" + ip) || 0) || 0) >= 15;
  } catch (e) { return false; }
}
function btBearer(request) {
  const a = String(request.headers.get("Authorization") || "");
  if (a.indexOf("Bearer ") === 0) return a.slice(7);
  try {
    const ck = String(request.headers.get("Cookie") || "");
    const m = ck.match(/(?:^|;\s*)btx_sess_c=([a-f0-9]{32,})/);
    if (m) return m[1];
  } catch (e) {}
  return "";
}
var BT_SESSCACHE = new Map();
async function btSessUid(request, env) {
  const t = btBearer(request);
  if (!t) return "";
  const c = BT_SESSCACHE.get(t);
  if (c && Date.now() - c.at < 300000) return c.uid;
  try {
    let uid = String(await btKvGet2(env, "btx_sess_" + t) || "");
    if (uid.indexOf("|") >= 0) {
      const _parts = uid.split("|");
      uid = _parts[0];
      if (Number(_parts[1] || 0) !== await btSessGen(env, uid)) uid = "";
    }
    if (uid) {
      if (BT_SESSCACHE.size > 500) BT_SESSCACHE.clear();
      BT_SESSCACHE.set(t, { uid, at: Date.now() });
    }
    return uid;
  } catch (e) { return ""; }
}
var BT_ADMINCACHE = new Map();
async function btAdminReq(request, env) {
  const t = btBearer(request) || String(request.headers.get("X-Admin-Token") || "");
  if (!t) return false;
  const c = BT_ADMINCACHE.get(t);
  if (c && Date.now() - c.at < 300000) return c.ok;
  let ok = false;
  try {
    if (await btKvGet2(env, "btx_admin_" + t) === "1") ok = true;
    else if (await btKvGet2(env, SESSION_PREFIX + t)) ok = true;
  } catch (e) {}
  if (BT_ADMINCACHE.size > 200) BT_ADMINCACHE.clear();
  BT_ADMINCACHE.set(t, { ok, at: Date.now() });
  return ok;
}
async function isAdmin(request, env) {
  const token = requestAdminToken(request);
  return Boolean(token && await btKvGet2(env, SESSION_PREFIX + token));
}
__name(isAdmin, "isAdmin");
__name2(isAdmin, "isAdmin");
__name22(isAdmin, "isAdmin");
async function handleBtMedia(request, env, url) {
  const store = /^(?:\/bt-media)(?:\/([A-Za-z0-9-]+))(?:\/(\d+)|\/complete)?/.exec(url.pathname);
  if (!store)
    return null;
  if (request.method !== "GET" && !(await btSessUid(request, env)) && !(await btAdminReq(request, env)))
    return json({ ok: false, error: "login required" }, 401, void 0);
  const id = store[1];
  if (!id)
    return json({ ok: false, error: "missing id" }, 400, url ? void 0 : void 0);
  if (request.method === "PUT" && store[2] !== void 0) {
    const key = `bluetalk:media:${id}:${store[2]}`;
    const ctype = String(request.headers.get("Content-Type") || "").toLowerCase();
    if (ctype.indexOf("application/octet-stream") === 0) {
      const len = Number(request.headers.get("Content-Length") || 0);
      if (!request.body)
        return json({ ok: false, error: "missing chunk" }, 400, void 0);
      if (len > KV_PART_BYTES)
        return json({ ok: false, error: "chunk_too_large", maxChunkBytes: KV_PART_BYTES }, 413, void 0);
      await env.BLUETALK_KV.put(key, request.body);
      return json({ ok: true, bytes: len, encoding: "binary" }, 200, void 0);
    }
    const body = await request.json().catch(() => ({}));
    const data = String(body.data || "");
    if (!data)
      return json({ ok: false, error: "missing chunk" }, 400, void 0);
    await env.BLUETALK_KV.put(key, data);
    return json({ ok: true, encoding: "base64" }, 200, void 0);
  }
  if (request.method === "POST" && url.pathname.endsWith("/complete")) {
    const body = await request.json().catch(() => ({}));
    const total = Math.max(1, Number(body.totalChunks || 1));
    const mime = String(body.mimeType || "application/octet-stream").slice(0, 120);
    const encoding = body.encoding === "binary" ? "binary" : "base64";
    const sizeBytes = Number(body.sizeBytes || 0);
    const limitCfg = await readSettings(env);
    if (sizeBytes > limitCfg.maxFileBytes)
      return json({ ok: false, error: "too_large", maxFileBytes: limitCfg.maxFileBytes }, 413, origin);
    const chunkBytes = Number(body.chunkBytes || 0) || (encoding === "binary" ? KV_PART_BYTES : 0);
    const metaObj = { totalChunks: total, mimeType: mime, sizeBytes, chunkBytes, encoding, created_at: Date.now() };
    await env.BLUETALK_KV.put(`bluetalk:media:${id}:meta`, JSON.stringify(metaObj), { metadata: { sizeBytes, mimeType: mime.slice(0, 60), encoding } });
    return json({ ok: true, url: `/bt-media/${id}` }, 201, void 0);
  }
  if (request.method === "GET" && !url.pathname.endsWith("/complete") && store[2] === void 0) {
    const metaRaw = await env.BLUETALK_KV.get(`bluetalk:media:${id}:meta`);
    if (!metaRaw)
      return new Response("Not found", { status: 404 });
    const meta = JSON.parse(metaRaw);
    const headers0 = { "Content-Type": meta.mimeType, "Cache-Control": "public, max-age=31536000, immutable", "Accept-Ranges": "bytes" };
    const binary = meta.encoding === "binary";
    const totalBytes = Number(meta.sizeBytes || 0);
    const chunkBytes = Number(meta.chunkBytes || 0) || (binary ? KV_PART_BYTES : 0);
    if (!totalBytes || !chunkBytes) {
      const parts = [];
      for (let i = 0; i < meta.totalChunks; i++) {
        const c = await env.BLUETALK_KV.get(`bluetalk:media:${id}:${i}`);
        if (c === null)
          return new Response("Not found", { status: 404 });
        parts.push(c);
      }
      const data = parts.join("");
      const comma = data.indexOf(",");
      const encoded = comma >= 0 ? data.slice(comma + 1) : "";
      const bytes = data.slice(0, comma).includes(";base64") ? Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(encoded));
      return new Response(bytes, { headers: headers0 });
    }
    const getChunk = /* @__PURE__ */ __name22(async (i) => {
      for (let t = 0; t < 3; t++) {
        const c = binary ? await env.BLUETALK_KV.get(`bluetalk:media:${id}:${i}`, "arrayBuffer") : await env.BLUETALK_KV.get(`bluetalk:media:${id}:${i}`);
        if (c !== null)
          return c;
        await new Promise((r) => setTimeout(r, 400));
      }
      return null;
    }, "getChunk");
    const decodeChunk = /* @__PURE__ */ __name22((raw0) => {
      let s = raw0;
      if (s.charCodeAt(0) === 100 && s.indexOf("data:") === 0) {
        const cm = s.indexOf(",");
        if (cm >= 0)
          s = s.slice(cm + 1);
      }
      const bin = atob(s);
      const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++)
        u[i] = bin.charCodeAt(i);
      return u;
    }, "decodeChunk");
    const asBytes = /* @__PURE__ */ __name22((raw0) => binary ? new Uint8Array(raw0) : decodeChunk(raw0), "asBytes");
    let start = 0, end = totalBytes - 1, partial = false;
    const range = request.headers.get("Range");
    const rm = range ? /bytes=(\d*)-(\d*)/.exec(range) : null;
    if (rm) {
      if (rm[1] === "" && rm[2]) {
        start = Math.max(0, totalBytes - Number(rm[2]));
        end = totalBytes - 1;
      } else {
        start = Number(rm[1] || 0);
        end = rm[2] ? Math.min(Number(rm[2]), totalBytes - 1) : totalBytes - 1;
      }
      if (Number.isNaN(start) || start > end || start >= totalBytes)
        return new Response("Range not satisfiable", { status: 416, headers: { "Content-Range": `bytes */${totalBytes}` } });
      partial = true;
    }
    const i0 = Math.floor(start / chunkBytes), iN = Math.floor(end / chunkBytes);
    let chunkStart = i0 * chunkBytes, ci = i0;
    const BATCH = binary ? 2 : 6;
    const stream = new ReadableStream({
      async pull(ctrl) {
        for (let b = 0; b < BATCH; b++) {
          if (ci > iN) {
            ctrl.close();
            return;
          }
          const raw0 = await getChunk(ci);
          if (raw0 === null) {
            ctrl.error(new Error("media chunk missing"));
            return;
          }
          let bytes = asBytes(raw0);
          const cs = chunkStart;
          chunkStart += bytes.length;
          ci++;
          if (partial) {
            const s2 = Math.max(cs, start), e2 = Math.min(cs + bytes.length - 1, end);
            if (e2 < s2)
              continue;
            bytes = bytes.slice(s2 - cs, e2 - cs + 1);
          }
          ctrl.enqueue(bytes);
        }
      }
    });
    if (partial) {
      headers0["Content-Range"] = `bytes ${start}-${end}/${totalBytes}`;
      headers0["Content-Length"] = String(end - start + 1);
    } else
      headers0["Content-Length"] = String(totalBytes);
    return new Response(stream, { status: partial ? 206 : 200, headers: headers0 });
  }
  return null;
}
__name(handleBtMedia, "handleBtMedia");
__name2(handleBtMedia, "handleBtMedia");
__name22(handleBtMedia, "handleBtMedia");
var BIG_MAX_BYTES = 6 * 1024 * 1024 * 1024;
var BIG_PART_BYTES = 32 * 1024 * 1024;
var KV_PART_BYTES = 8 * 1024 * 1024;
var KV_FREE_STORAGE_BYTES = 1024 * 1024 * 1024;
var SETTINGS_KEY = "bluetalk:settings";
var GIB = 1024 * 1024 * 1024;
var MIN_FILE_BYTES = 8 * 1024 * 1024;
var HARD_MAX_BYTES = 100 * GIB;
var BT_SETTINGS_CACHE = { at: 0, value: null };
async function readSettingsCached(env) {
  const now = Date.now();
  if (BT_SETTINGS_CACHE.value && now - BT_SETTINGS_CACHE.at < 15e3)
    return BT_SETTINGS_CACHE.value;
  const value = await readSettings(env);
  BT_SETTINGS_CACHE = { at: now, value };
  return value;
}
__name(readSettingsCached, "readSettingsCached");
__name2(readSettingsCached, "readSettingsCached");
__name22(readSettingsCached, "readSettingsCached");
async function readSettings(env) {
  let stored = {};
  try {
    const raw = await btKvGet2(env, SETTINGS_KEY);
    if (raw)
      stored = JSON.parse(raw) || {};
  } catch (e) {
    stored = {};
  }
  const pick = /* @__PURE__ */ __name22((v, d) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : d;
  }, "pick");
  const envFile = Number(env && env.BT_MAX_FILE_BYTES || 0);
  const envTransfer = Number(env && env.BT_MAX_TRANSFER_BYTES || 0);
  const fallbackFile = envFile > 0 ? envFile : bigMediaEnabled(env) ? BIG_MAX_BYTES : 900 * 1024 * 1024;
  const clamp = /* @__PURE__ */ __name22((n) => Math.max(MIN_FILE_BYTES, Math.min(HARD_MAX_BYTES, n)), "clamp");
  const maxFileBytes = clamp(pick(stored.maxFileBytes, fallbackFile));
  let maxTransferBytes = pick(stored.maxTransferBytes, 0);
  if (Number(stored.maxTransferBytes) === 0)
    maxTransferBytes = 0;
  if (envTransfer > 0 && !Number(stored.maxTransferBytes))
    maxTransferBytes = envTransfer;
  maxTransferBytes = Math.max(0, Math.min(HARD_MAX_BYTES, maxTransferBytes));
  return {
    maxFileBytes,
    maxTransferBytes,
    kvPartBytes: KV_PART_BYTES,
    kvStorageBytes: KV_FREE_STORAGE_BYTES,
    adsEnabled: stored.adsEnabled === true,
    defaultTheme: String(stored.defaultTheme || "blue"),
    updated_at: Number(stored.updated_at || 0),
    updated_by: String(stored.updated_by || "")
  };
}
__name(readSettings, "readSettings");
__name2(readSettings, "readSettings");
__name22(readSettings, "readSettings");
async function mediaUsage(env) {
  const out = { files: 0, bytes: 0, listing_capped: false, kvStorageBytes: KV_FREE_STORAGE_BYTES };
  try {
    let cursor;
    let guard = 0;
    const metaKeys = [];
    do {
      const page = await env.BLUETALK_KV.list({ prefix: "bluetalk:media:", cursor });
      for (const k of page.keys)
        if (k.name.endsWith(":meta"))
          metaKeys.push(k);
      cursor = page.list_complete ? void 0 : page.cursor;
      guard++;
    } while (cursor && guard < 5);
    if (cursor)
      out.listing_capped = true;
    let fallbackReads = 0;
    for (const k of metaKeys) {
      let size = Number(k.metadata && k.metadata.sizeBytes || 0);
      if (!size && fallbackReads < 200) {
        fallbackReads++;
        const raw = await env.BLUETALK_KV.get(k.name);
        if (raw) {
          try {
            size = Number(JSON.parse(raw).sizeBytes || 0);
          } catch (e) {
            size = 0;
          }
        }
      }
      if (size > 0) {
        out.files++;
        out.bytes += size;
      }
    }
  } catch (e) {
  }
  return out;
}
__name(mediaUsage, "mediaUsage");
__name2(mediaUsage, "mediaUsage");
__name22(mediaUsage, "mediaUsage");
function bigMediaEnabled(env) {
  return Boolean(env && env.BLUETALK_MEDIA);
}
__name(bigMediaEnabled, "bigMediaEnabled");
__name2(bigMediaEnabled, "bigMediaEnabled");
__name22(bigMediaEnabled, "bigMediaEnabled");
function bigRangeHeader(range, size) {
  if (!range)
    return null;
  if (typeof range.suffix === "number") {
    const start2 = Math.max(0, size - range.suffix);
    return { header: "bytes " + start2 + "-" + (size - 1) + "/" + size, length: size - start2 };
  }
  const start = Number(range.offset || 0);
  const length = Number(range.length || size - start);
  return { header: "bytes " + start + "-" + (start + length - 1) + "/" + size, length };
}
__name(bigRangeHeader, "bigRangeHeader");
__name2(bigRangeHeader, "bigRangeHeader");
__name22(bigRangeHeader, "bigRangeHeader");
async function handleBtBig(request, env, url, origin2) {
  if (url.pathname === "/bt-big/config") {
    const cfg = await readSettings(env);
    const base = { ok: true, enabled: bigMediaEnabled(env), partSize: BIG_PART_BYTES, minPartBytes: 5 * 1024 * 1024, maxBytes: BIG_MAX_BYTES, kvPartBytes: KV_PART_BYTES, kvStorageBytes: KV_FREE_STORAGE_BYTES, maxFileBytes: cfg.maxFileBytes, maxTransferBytes: cfg.maxTransferBytes, kvReadOnly: false };
    if (url.searchParams.get("usage") === "1") {
      const u = await mediaUsage(env);
      const used = Number(u.bytes || 0);
      return json(Object.assign(base, { usedBytes: used, remainingBytes: Math.max(0, KV_FREE_STORAGE_BYTES - used) }), 200, origin2);
    }
    return json(base, 200, origin2);
  }
  const m = /^\/bt-big\/([A-Za-z0-9-]{6,64})(?:\/(init|complete|abort)|\/part\/(\d+))?$/.exec(url.pathname);
  if (!m)
    return null;
  if (request.method !== "GET" && !(await btSessUid(request, env)) && !(await btAdminReq(request, env)))
    return json({ ok: false, error: "login required" }, 401, origin2);
  const id = m[1];
  const action = m[2] || "";
  const partNo = m[3] ? Number(m[3]) : 0;
  const metaKey = "bluetalk:big:" + id + ":meta";
  if (!bigMediaEnabled(env))
    return json({ ok: false, error: "r2_disabled" }, 503, origin2);
  const bucket = env.BLUETALK_MEDIA;
  if (request.method === "POST" && action === "init") {
    const body = await request.json().catch(() => ({}));
    const mime = String(body.mimeType || "application/octet-stream").slice(0, 120);
    const name = String(body.name || "").slice(0, 200);
    const sizeBytes = Math.max(0, Number(body.sizeBytes || 0));
    if (sizeBytes > BIG_MAX_BYTES)
      return json({ ok: false, error: "too_large", maxBytes: BIG_MAX_BYTES }, 413, origin2);
    const mp = await bucket.createMultipartUpload("media/" + id, { httpMetadata: { contentType: mime } });
    await env.BLUETALK_KV.put(metaKey, JSON.stringify({ uploadId: mp.uploadId, key: "media/" + id, mime, name, sizeBytes, done: false, created_at: Date.now() }));
    return json({ ok: true, uploadId: mp.uploadId, partSize: BIG_PART_BYTES, minPartBytes: 5 * 1024 * 1024, maxBytes: BIG_MAX_BYTES }, 201, origin2);
  }
  const metaRaw = await env.BLUETALK_KV.get(metaKey);
  if (!metaRaw)
    return json({ ok: false, error: "not_found" }, 404, origin2);
  const meta = JSON.parse(metaRaw);
  if (request.method === "PUT" && action === "part" && partNo >= 1 && partNo <= 1e4) {
    if (!request.body)
      return json({ ok: false, error: "empty_part" }, 400, origin2);
    const mp = bucket.resumeMultipartUpload(meta.key, meta.uploadId);
    const uploaded = await mp.uploadPart(partNo, request.body);
    return json({ ok: true, partNumber: partNo, etag: uploaded.etag }, 200, origin2);
  }
  if (request.method === "POST" && action === "complete") {
    const body = await request.json().catch(() => ({}));
    const parts = (Array.isArray(body.parts) ? body.parts : []).map((p) => ({ partNumber: Number(p.partNumber || p.n || 0), etag: String(p.etag || "") })).filter((p) => p.partNumber >= 1 && p.etag);
    if (!parts.length)
      return json({ ok: false, error: "no_parts" }, 400, origin2);
    parts.sort((a, b) => a.partNumber - b.partNumber);
    const mp = bucket.resumeMultipartUpload(meta.key, meta.uploadId);
    const obj = await mp.complete(parts);
    meta.done = true;
    meta.parts = parts.length;
    meta.sizeBytes = Number(body.sizeBytes || meta.sizeBytes || obj && obj.size || 0);
    meta.completed_at = Date.now();
    await env.BLUETALK_KV.put(metaKey, JSON.stringify(meta));
    return json({ ok: true, url: "/bt-big/" + id, sizeBytes: meta.sizeBytes, parts: parts.length }, 201, origin2);
  }
  if (request.method === "POST" && action === "abort") {
    try {
      await bucket.resumeMultipartUpload(meta.key, meta.uploadId).abort();
    } catch (e) {
    }
    await env.BLUETALK_KV.delete(metaKey);
    return json({ ok: true }, 200, origin2);
  }
  if (request.method === "DELETE" && !action) {
    if (!await isAdmin(request, env))
      return json({ ok: false, error: "forbidden" }, 403, origin2);
    try {
      await bucket.delete(meta.key);
    } catch (e) {
    }
    await env.BLUETALK_KV.delete(metaKey);
    return json({ ok: true }, 200, origin2);
  }
  if (request.method === "GET" && !action && meta.done) {
    const obj = await bucket.get(meta.key, { range: request.headers.get("Range") ? request.headers : void 0 });
    if (!obj)
      return new Response("Not found", { status: 404 });
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    if (!headers.get("Content-Type"))
      headers.set("Content-Type", meta.mime || "application/octet-stream");
    headers.set("ETag", obj.httpEtag);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    const r = bigRangeHeader(obj.range, obj.size);
    if (r) {
      headers.set("Content-Range", r.header);
      headers.set("Content-Length", String(r.length));
      return new Response(obj.body, { status: 206, headers });
    }
    headers.set("Content-Length", String(obj.size));
    return new Response(obj.body, { status: 200, headers });
  }
  return null;
}
__name(handleBtBig, "handleBtBig");
__name2(handleBtBig, "handleBtBig");
__name22(handleBtBig, "handleBtBig");
async function cascadeDeleteUserData(env, id) {
  const [friendships, conversations, messages, stickers, calls, signals, appeals] = await Promise.all([
    readTable(env, "friendships"),
    readTable(env, "conversations"),
    readTable(env, "messages"),
    readTable(env, "stickers"),
    readTable(env, "calls"),
    readTable(env, "call_signals"),
    readTable(env, "appeals")
  ]);
  const removedConversationIds = new Set(conversations.filter((c) => Array.isArray(c.member_ids) && c.member_ids.includes(id)).map((c) => c.id));
  await Promise.all([
    writeTable(env, "friendships", friendships.filter((r) => r.user_id !== id && r.friend_id !== id)),
    writeTable(env, "conversations", conversations.filter((c) => !removedConversationIds.has(c.id))),
    writeTable(env, "messages", messages.filter((m) => m.sender_id !== id && !removedConversationIds.has(m.conversation_id))),
    writeTable(env, "stickers", stickers.filter((s) => s.user_id !== id)),
    writeTable(env, "calls", calls.filter((c) => c.caller_id !== id && c.callee_id !== id)),
    writeTable(env, "call_signals", signals.filter((s) => s.from_user_id !== id && s.to_user_id !== id)),
    writeTable(env, "appeals", appeals.filter((a) => a.user_id !== id))
  ]);
}
__name(cascadeDeleteUserData, "cascadeDeleteUserData");
__name2(cascadeDeleteUserData, "cascadeDeleteUserData");
__name22(cascadeDeleteUserData, "cascadeDeleteUserData");
// Compare-and-swap keeps concurrent approvals from dropping another pair.
async function btChangeRows(env, name, change) {
  const db = env.BLUETALK_D1, key = tableKey(name);
  if (!await btD1KvInit(env)) throw Error("storage unavailable");
  for (let n = 0; n < 4; n++) {
    const prev = await db.prepare("SELECT v FROM bt_kv WHERE k=?").bind(key).first();
    const raw = prev ? prev.v : await env.BLUETALK_KV.get(key);
    const rows = JSON.parse(raw ?? "[]");
    if (!Array.isArray(rows)) throw Error("invalid table");
    const result = change(rows);
    if (result instanceof Response) return result;
    const value = JSON.stringify(rows);
    const op = prev
      ? db.prepare("UPDATE bt_kv SET v=? WHERE k=? AND v=?").bind(value,key,raw)
      : db.prepare("INSERT OR IGNORE INTO bt_kv(k,v,exp) VALUES(?,?,0)").bind(key,value);
    if ((await op.run()).meta.changes) {
      BT_TCACHE.delete(name);
      if (globalThis.__btLastWrite) delete globalThis.__btLastWrite[name];
      return jsonRes(result || {ok:true});
    }
  }
  return jsonRes({error:"retry"},409);
}
async function btSocial(request, env) {
  const uid = await btSessUid(request,env);
  const deny = (status=403) => jsonRes({error:"unavailable"},status);
  if (!uid) return deny(401);
  if (request.method === "GET") {
    const rows = await readTable(env,"friendships");
    const incoming = [], outgoing = [], friends = [];
    for (const r of rows) {
      if (r.bt_request && r.friend_id === uid) incoming.push(r.user_id);
      if (r.user_id === uid && r.friend_id !== uid) (r.bt_request ? outgoing : friends).push(r.friend_id);
    }
    return jsonRes({incoming,outgoing,friends},200,{"Cache-Control":"private, no-store"});
  }
  if (request.method !== "POST" || !request.headers.get("content-type")?.startsWith("application/json")) return deny();
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return deny();
  const body = await request.json().catch(()=>null);
  if (!body) return deny(400);
  const {action, token} = body;
  if (action === "issue") {
    if (!await btD1KvInit(env)) return deny(503);
    // Expired entries are never redeemable. Bound cleanup per issuance.
    await env.BLUETALK_D1.prepare("DELETE FROM bt_kv WHERE k IN (SELECT k FROM bt_kv WHERE k GLOB 'friendqr:*' AND exp<? LIMIT 20)").bind(Date.now()).run();
    const code = crypto.randomUUID();
    if (!await btD1KvPut(env,"friendqr:"+code,uid,300)) return deny(503);
    return jsonRes({code},200,{"Cache-Control":"no-store"});
  }
  let other = body.other;
  if (action === "scan") {
    if (typeof token !== "string" || token.length !== 36) return deny();
    const match = await env.BLUETALK_D1.prepare("DELETE FROM bt_kv WHERE k=? AND exp>? AND v<>? RETURNING v")
      .bind("friendqr:"+token,Date.now(),uid).first();
    if (!match) return deny();
    other = match.v;
  }
  if (!other || typeof other !== "string" || other === uid) return deny();
  const users = await readTable(env,"users");
  if (![uid,other].every(id=>users.some(u=>u.id===id && !u.deleted && !u.banned))) return deny();
  const pair = [uid,other];
  if (pair.includes("f37218d8-80b9-4802-ba1e-8574cce249a2") && !pair.includes("37cdd9bc-99f8-405d-a628-184a8d407cd6")) return deny();
  if (action === "invite") {
    const friends = await readTable(env,"friendships");
    if (!friends.some(r=>!r.bt_request && r.user_id===uid && r.friend_id===other)) return deny();
    return btChangeRows(env,"conversations",rows=>{
      const c = rows.find(r=>r.id===body.group && r.type==="group");
      if (!c?.member_ids?.includes(uid)) return deny();
      if (!c.member_ids.includes(other)) c.member_ids.push(other);
      if (Array.isArray(c.hidden_for)) c.hidden_for = c.hidden_for.filter(id=>id!==other);
      c.updated_at = Date.now();
      return {ok:true};
    });
  }
  return btChangeRows(env,"friendships",rows=>{
    const link = (a,b,pending=false) => ({id:crypto.randomUUID(),created_at:Date.now(),user_id:a,friend_id:b,...pending?{bt_request:true}:{}});
    const same = r=>r.user_id===uid && r.friend_id===other;
    const reverse = r=>r.user_id===other && r.friend_id===uid;
    const received = rows.findIndex(r=>r.bt_request && reverse(r));
    if (action === "request") {
      if (received>=0 || rows.some(same)) return deny(409);
      if (rows.filter(r=>r.bt_request && r.user_id===uid).length>=50) return deny(429);
      rows.push(link(uid,other,true));
      return;
    }
    if (action !== "scan" && received<0) return deny();
    if (action === "reject") { rows.splice(received,1); return; }
    if (action !== "accept" && action !== "scan") return deny();
    for (let i=rows.length-1;i>=0;i--) {
      if (rows[i].bt_request && (same(rows[i]) || reverse(rows[i]))) rows.splice(i,1);
    }
    if (!rows.some(same)) rows.push(link(uid,other));
    if (!rows.some(reverse)) rows.push(link(other,uid));
  });
}

async function handleTables(request, env, url, origin2) {
  const parts = url.pathname.replace(/^\/tables\/?/, "").split("/").filter(Boolean);
  const table = parts[0] || "";
  const id = parts[1] || "";
  if (!validTable(table))
    return json({ error: "invalid table" }, 400, origin2);
  const _isSignup = request.method === "POST" && table === "users" && !id;
  if (_isSignup && await btRateBlocked(env, request, "signup"))
    return json({ error: "登録が多すぎます。少し待ってね" }, 429, origin2);
  const _uid = await btSessUid(request, env);
  const _adm = _uid ? false : await btAdminReq(request, env);
  if (!_isSignup && !_uid && !_adm)
    return json({ error: "login required" }, 401, origin2);
  if (table === "users" && (request.method === "PATCH" || request.method === "PUT" || request.method === "DELETE") && id && !_adm && String(id) !== _uid)
    return json({ error: "forbidden" }, 403, origin2);
  const BT_BOT_ID = "f37218d8-80b9-4802-ba1e-8574cce249a2"; const BT_OWNER_ID = "37cdd9bc-99f8-405d-a628-184a8d407cd6";
  if (table === "friendships" && !["GET","DELETE"].includes(request.method))
    return json({error:"use friend requests"},403,origin2);
  if (table === "friendships" && request.method === "DELETE" && id && _uid)
    return btChangeRows(env,table,rows=>{
      const i=rows.findIndex(r=>r.id===id && !r.bt_request && (r.user_id===_uid || r.friend_id===_uid));
      if (i<0) return jsonRes({error:"not found"},404);
      rows.splice(i,1);
    });
  const rows = await readTable(env, table);
  const __btLight = /* @__PURE__ */ __name22((t2, rs0) => {
    const rs = rs0.map((r) => r && typeof r === "object" ? { ...r } : r);
    try {
      for (let __i = 0; __i < rs.length; __i++) {
        const __r = rs[__i];
        if (__r && Object.prototype.hasOwnProperty.call(__r, "password"))
          __r.password = "";
      }
    } catch (e2) {
    }
    if (t2 === "users" && _uid !== BT_OWNER_ID && _uid !== BT_BOT_ID && !_adm)
      return rs.filter((r) => !r || String(r.id) !== BT_BOT_ID);
    if (t2 !== "messages")
      return rs;
    if (url.searchParams.get("bt_light") !== "1")
      return rs;
    try {
      for (let i = 0; i < rs.length; i++) {
        const r = rs[i];
        if (!r)
          continue;
        const ks = Object.keys(r);
        for (let j = 0; j < ks.length; j++) {
          const k = ks[j];
          if (k === "id" || k.indexOf("bt_") === 0)
            continue;
          const v = r[k];
          if (typeof v !== "string" || v.length <= 2e4)
            continue;
          r["bt_cut_" + k] = v.length;
          r[k] = v.slice(0, 2e4) + "\u2026(\u9577\u3059\u304E\u308B\u306E\u3067\u7701\u7565)";
        }
      }
    } catch (e_cut) {
    }
    try {
      for (let i = 0; i < rs.length; i++) {
        const r = rs[i];
        if (!r)
          continue;
        const tp = String(r.type || "");
        if (tp && tp !== "text")
          continue;
        if (typeof r.content === "string" && r.content)
          r.content = btLine7(r.content);
        if (typeof r.text === "string" && r.text && r.text !== "None")
          r.text = btLine7(r.text);
      }
    } catch (e_l7) {
    }
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      if (!r)
        continue;
      if (r.media_data) {
        r.bt_media_len = String(r.media_data).length;
        r.bt_pending = 1;
        r.media_data = "";
      }
      if (r.attachment_url && String(r.attachment_url).length > 2048) {
        r.bt_pending = 1;
        r.attachment_url = "";
      }
      if (r.sticker_url && String(r.sticker_url).indexOf("data:") === 0 && String(r.sticker_url).length > 2048) {
        r.bt_pending = 1;
        r.sticker_url = "";
      }
    }
    return rs;
  }, "__btLight");
  let _myConvs = null;
  const _btMine = (t2, r) => {
    if (_adm || !r) return true;
    const u = String(_uid || "");
    const has = (v) => String(v == null ? "" : v) === u;
    if (t2 === "conversations") return Array.isArray(r.member_ids) && r.member_ids.map(String).includes(u);
    if (t2 === "messages") return has(r.sender_id) || (_myConvs && _myConvs.has(String(r.conversation_id)));
    if (t2 === "friendships") return !r.bt_request && (has(r.user_id) || has(r.friend_id));
    if (t2 === "calls") return has(r.caller_id) || has(r.callee_id) || has(r.from) || has(r.to) || has(r.sender_id) || has(r.receiver_id);
    if (t2 === "call_signals" || t2 === "signals") return has(r.from) || has(r.to) || has(r.sender_id) || has(r.receiver_id) || has(r.user_id);
    if (t2 === "appeals") return has(r.user_id);
    return true;
  };
  if (table === "messages" && !_adm) {
    try {
      const _cs = await readTable(env, "conversations");
      _myConvs = new Set(_cs.filter((c) => Array.isArray(c.member_ids) && c.member_ids.map(String).includes(String(_uid))).map((c) => String(c.id)));
    } catch (e) { _myConvs = new Set(); }
  }
  if (request.method === "GET" && !id) {
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 100), 1), 1e3);
    const page = Math.max(Number(url.searchParams.get("page") || 1), 1);
    const start = (page - 1) * limit;
    let base = _adm ? rows : rows.filter((r) => _btMine(table, r));
    const btConv = table === "messages" ? url.searchParams.get("bt_conv") : null;
    if (btConv)
      base = base.filter((item) => String(item.conversation_id) === btConv);
    if (table === "calls" && url.searchParams.has("ringing"))
      base = base.filter(c=>!c.status && c.callee_id===_uid && c.created_at>Date.now()-60000);
    const visibleRows = table === "users" ? base.filter((item) => !item.banned) : base;
    // Page only after the existing access and conversation filters.
    if (btConv && url.searchParams.get("bt_window") === "1") {
      const before = url.searchParams.get("before");
      const after = url.searchParams.get("after");
      const anchor = before || after;
      const pos = anchor ? base.findIndex(row => String(row.id) === anchor) : -1;
      const end = before ? Math.max(0, pos) : base.length;
      const startAt = after && pos >= 0 ? pos + 1 : Math.max(0, end - limit);
      const slice = base.slice(startAt, after && pos >= 0 ? startAt + limit : end);
      return json({ data: __btLight(table, slice), older: startAt > 0,
        more: startAt + slice.length < end }, 200, origin2);
    }
    let __tail = 0;
    if (table === "messages") {
      const v = Number(url.searchParams.get("bt_tail") || 0);
      if (v > 0)
        __tail = Math.min(v, 500);
    }
    if (__tail && visibleRows.length > __tail) {
      const sorted = visibleRows.slice().sort((a, b) => (a.created_at || a.sent_at || 0) - (b.created_at || b.sent_at || 0));
      const tail = sorted.slice(sorted.length - __tail);
      return json({ data: __btLight(table, tail), total: sorted.length, page: 1, limit: __tail }, 200, origin2);
    }
    return json({ data: __btLight(table, visibleRows.slice(start, start + limit)), total: visibleRows.length, page, limit }, 200, origin2);
  }
  if (request.method === "GET" && id) {
    const row = rows.find((item) => String(item.id) === id);
    if (!row || !_btMine(table, row))
      return json({ error: "not found" }, 404, origin2);
    return json({ ...row, password: "" }, 200, origin2);
  }
  if (request.method === "POST" && !id) {
    const body = await request.json().catch(() => ({}));
    if (table === "users") {
      const _un = String(body.username || "").trim().toLowerCase();
      if (_un && rows.some((x) => String(x.username || "").toLowerCase() === _un)) {
        return json({ error: "\u3053\u306EID\u306F\u3059\u3067\u306B\u4F7F\u308F\u308C\u3066\u3044\u307E\u3059\u3002\u30ED\u30B0\u30A4\u30F3\u304B\u3089\u5165\u3063\u3066\u306D" }, 409, origin2);
      }
    }
    if (table === "users" && _isSignup) {
      ["pro", "verified", "banned", "ads_off", "adsEnabled", "title", "ban_reason", "ban_message", "ban_appeal_message", "deleted", "admin_override"].forEach((k) => { delete body[k]; });
    }
    const row = { ...body, id: _isSignup ? crypto.randomUUID() : (body.id || crypto.randomUUID()), created_at: body.created_at || Date.now() };
    if (table === "users" && row.password) row.password = await btPwHash(row.password);
    if (table === "messages" && _uid) row.sender_id = _uid;
    if (!_adm && _uid) {
      if (table === "conversations") {
        if (!Array.isArray(row.member_ids)) row.member_ids = [];
        if (!row.member_ids.map(String).includes(String(_uid))) row.member_ids.push(_uid);
      }

      if (table === "calls") {
        row.caller_id = _uid;
        row.id = crypto.randomUUID();
        row.created_at = Date.now();
      }
      if (table === "call_signals" || table === "signals") row.from = _uid;
      if (table === "appeals") row.user_id = _uid;
      if (table === "messages" && row.conversation_id && _myConvs && !_myConvs.has(String(row.conversation_id)))
        return json({ error: "forbidden" }, 403, origin2);
    }
    rows.push(row);
    await writeTable(env, table, rows);
    if (_isSignup) {
      await btRateHit(env, request, "signup");
      const _tok = await btSessIssue(env, row.id);
      return json({ ...row, password: "", token: _tok }, 201, origin2);
    }
    if (table === "messages" && row.conversation_id) {
      const convs = await readTable(env, "conversations");
      const ci = convs.findIndex((c) => String(c.id) === String(row.conversation_id));
      if (ci >= 0 && Array.isArray(convs[ci].hidden_for) && convs[ci].hidden_for.length) {
        convs[ci] = { ...convs[ci], hidden_for: [], updated_at: Date.now() };
        await writeTable(env, "conversations", convs);
      }
    }
    return json(row, 201, origin2);
  }
  if ((request.method === "PATCH" || request.method === "PUT") && id) {
    const index = rows.findIndex((item) => String(item.id) === id);
    if (index < 0)
      return json({ error: "not found" }, 404, origin2);
    const body = await request.json().catch(() => ({}));
    if (table === "users" && Object.prototype.hasOwnProperty.call(body, "password") && !String(body.password == null ? "" : body.password))
      delete body.password;
    if (table === "users" && !_adm) {
      ["ads_off", "adsEnabled", "verified", "pro", "banned", "title", "ban_reason", "ban_message", "ban_appeal_message", "deleted", "admin_override"].forEach((k) => {
        delete body[k];
      });
    }
    if (table === "users" && !_adm && (Object.prototype.hasOwnProperty.call(body, "display_name") || Object.prototype.hasOwnProperty.call(body, "username"))) {
      const last = Number(rows[index].profile_changed_at || 0);
      if (last && Date.now() - last < 30 * 24 * 60 * 60 * 1e3) {
        return json({ error: "profile changes are limited to once every 30 days", nextChangeAt: last + 30 * 24 * 60 * 60 * 1e3 }, 429, origin2);
      }
      body.profile_changed_at = Date.now();
    }
    if (!_adm && table !== "users" && table !== "stickers" && !_btMine(table, rows[index]))
      return json({ error: "forbidden" }, 403, origin2);
    if (table === "messages" && !_adm && String(rows[index].sender_id || "") !== _uid)
      return json({ error: "forbidden" }, 403, origin2);
    if (table === "users") { if (body.password) body.password = await btPwHash(body.password); else delete body.password; }
    if (table === "users" && !_adm) delete body.admin_override;
    if (table === "users" && body.username) {
      const _nu = String(body.username).trim().toLowerCase();
      if (rows.some((x, xi) => xi !== index && String(x.username || "").toLowerCase() === _nu))
        return json({ error: "このIDはすでに使われています" }, 409, origin2);
    }
    if (table === "calls" && !_adm) {
      delete body.caller_id; delete body.callee_id; delete body.created_at;
    }
    if (table === "conversations" && !_adm && Object.hasOwn(body,"member_ids")) {
      if (!Array.isArray(body.member_ids)) return json({error:"invalid members"},400,origin2);
      const prev = rows[index].member_ids || [];
      if (body.member_ids.some(id=>!prev.includes(id)))
        return json({error:"use group invitation"},403,origin2);
    }
    const _pwChanged = table === "users" && !!body.password;
    const _banChanged = table === "users" && (body.banned === true || body.deleted === true);
    rows[index] = { ...rows[index], ...body, id: rows[index].id, updated_at: Date.now() };
    await writeTable(env, table, rows);
    if (_pwChanged || _banChanged) await btSessRevokeAll(env, rows[index].id);
    return json(table === "users" ? { ...rows[index], password: "" } : rows[index], 200, origin2);
  }
  if (request.method === "DELETE" && id) {
    if (table === "users") {
      const index = rows.findIndex((item) => String(item.id) === id);
      if (index >= 0) {
        rows[index] = { ...rows[index], deleted: true, banned: true, ban_reason: rows[index].ban_reason || "self", deleted_at: Date.now() };
        await writeTable(env, "users", rows);
        await btSessRevokeAll(env, id);
        await cascadeDeleteUserData(env, id);
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin2) });
    }
    if (table === "messages" && !_adm) {
      const _m = rows.find((item) => String(item.id) === id);
      if (_m && String(_m.sender_id || "") !== _uid)
        return json({ error: "forbidden" }, 403, origin2);
    }
    if (!_adm && table !== "stickers") {
      const _dr = rows.find((item) => String(item.id) === id);
      if (_dr && !_btMine(table, _dr)) return json({ error: "forbidden" }, 403, origin2);
    }
    await writeTable(env, table, rows.filter((item) => String(item.id) !== id));
    if (table === "conversations") {
      const messages = await readTable(env, "messages");
      await writeTable(env, "messages", messages.filter((m) => String(m.conversation_id) !== id));
    }
    return new Response(null, { status: 204, headers: corsHeaders(origin2) });
  }
  return json({ error: "method not allowed" }, 405, origin2);
}
__name(handleTables, "handleTables");
__name2(handleTables, "handleTables");
__name22(handleTables, "handleTables");
async function handleAdmin(request, env, url, origin2) {
  if (url.pathname === "/api/admin/login" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    if (await btRateBlocked(env, request, "admin"))
      return json({ ok: false, error: "too many attempts" }, 429, origin2);
    if (!await btAdminPinOk(env, String(body.password || ""))) {
      await btRateHit(env, request, "admin");
      return json({ ok: false, error: "invalid credentials" }, 401, origin2);
    }
    const token = crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "");
    await btKvPut2(env, SESSION_PREFIX + token, "super", ADMIN_SESSION_TTL);
    return json({ ok: true, token, expiresIn: ADMIN_SESSION_TTL }, 200, origin2);
  }
  if (!await isAdmin(request, env))
    return json({ ok: false, error: "forbidden" }, 403, origin2);
  if (url.pathname === "/api/admin/users" && request.method === "GET")
    return json({ ok: true, users: (await readTable(env, "users")).filter((item) => !item.deleted).slice().sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0)).map((u) => ({ ...u, password: "", pw_status: !u.password ? "unset" : String(u.password).indexOf("pbkdf2$") === 0 ? "hash" : "legacy" })) }, 200, origin2);
  if (url.pathname === "/api/admin/conversations" && request.method === "GET") {
    const [conversations, messages, users] = await Promise.all([readTable(env, "conversations"), readTable(env, "messages"), readTable(env, "users")]);
    return json({ ok: true, conversations, messages, users: users.map((u) => ({ ...u, password: "" })) }, 200, origin2);
  }
  const match = url.pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (match && request.method === "PATCH") {
    const rows = await readTable(env, "users");
    const index = rows.findIndex((item) => String(item.id) === match[1]);
    if (index < 0)
      return json({ ok: false, error: "not found" }, 404, origin2);
    const _patch = await request.json().catch(() => ({}));
    if ("password" in _patch) { if (String(_patch.password || "")) _patch.password = await btPwHash(String(_patch.password)); else delete _patch.password; }
    rows[index] = { ...rows[index], ..._patch, id: rows[index].id, updated_at: Date.now() };
    await writeTable(env, "users", rows);
    return json({ ok: true, user: { ...rows[index], password: "" } }, 200, origin2);
  }
  if (url.pathname === "/api/admin/appeals" && request.method === "GET")
    return json({ ok: true, appeals: await readTable(env, "appeals") }, 200, origin2);
  if (url.pathname === "/api/admin/settings" && request.method === "GET") {
    return json({ ok: true, settings: await readSettings(env), storage: await mediaUsage(env) }, 200, origin2);
  }
  if (url.pathname === "/api/admin/settings" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const cur = await readSettings(env);
    const toBytes = /* @__PURE__ */ __name22((v) => Math.round(Number(v) * GIB), "toBytes");
    const clamp = /* @__PURE__ */ __name22((n) => Math.max(MIN_FILE_BYTES, Math.min(HARD_MAX_BYTES, n)), "clamp");
    let maxFileBytes = cur.maxFileBytes;
    let maxTransferBytes = cur.maxTransferBytes;
    if (body.maxFileBytesGb !== void 0 && body.maxFileBytesGb !== "") {
      const n = toBytes(body.maxFileBytesGb);
      if (!Number.isFinite(n) || n <= 0)
        return json({ ok: false, error: "invalid_max_file" }, 400, origin2);
      maxFileBytes = clamp(n);
    }
    if (body.maxTransferBytesGb !== void 0 && body.maxTransferBytesGb !== "") {
      const n = toBytes(body.maxTransferBytesGb);
      if (!Number.isFinite(n) || n < 0)
        return json({ ok: false, error: "invalid_max_transfer" }, 400, origin2);
      maxTransferBytes = n === 0 ? 0 : Math.min(HARD_MAX_BYTES, n);
    }
    let adsEnabled = cur.adsEnabled === true;
    if (body.adsEnabled !== void 0)
      adsEnabled = body.adsEnabled === true || body.adsEnabled === "true" || body.adsEnabled === 1;
    let dtheme = cur.defaultTheme || "blue";
    if (body.defaultTheme !== void 0)
      dtheme = String(body.defaultTheme).slice(0, 12);
    const payload = { maxFileBytes, maxTransferBytes, adsEnabled, defaultTheme: dtheme, updated_at: Date.now(), updated_by: adminTokenIdentity(request) };
    await btKvPut2(env, SETTINGS_KEY, JSON.stringify(payload));
    BT_SETTINGS_CACHE = { at: 0, value: null };
    return json({ ok: true, settings: await readSettings(env), storage: await mediaUsage(env) }, 200, origin2);
  }
  if (url.pathname === "/api/admin/storage" && request.method === "GET") {
    return json({ ok: true, storage: await mediaUsage(env), settings: await readSettings(env) }, 200, origin2);
  }
  const appealMatch = url.pathname.match(/^\/api\/admin\/appeals\/([^/]+)$/);
  if (appealMatch && request.method === "PATCH") {
    const rows = await readTable(env, "appeals");
    const index = rows.findIndex((item) => String(item.id) === appealMatch[1]);
    if (index < 0)
      return json({ ok: false, error: "not found" }, 404, origin2);
    rows[index] = { ...rows[index], ...await request.json().catch(() => ({})), id: rows[index].id, updated_at: Date.now() };
    await writeTable(env, "appeals", rows);
    return json({ ok: true, appeal: rows[index] }, 200, origin2);
  }
  const userDelMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (userDelMatch && request.method === "DELETE") {
    const rows = await readTable(env, "users");
    const index = rows.findIndex((item) => String(item.id) === userDelMatch[1]);
    if (index < 0)
      return json({ ok: false, error: "not found" }, 404, origin2);
    rows[index] = { ...rows[index], deleted: true, banned: true, password: "", ban_reason: rows[index].ban_reason || "violation", deleted_at: Date.now() };
    await writeTable(env, "users", rows);
    await cascadeDeleteUserData(env, userDelMatch[1]);
    return json({ ok: true }, 200, origin2);
  }
  return json({ ok: false, error: "not found" }, 404, origin2);
}
__name(handleAdmin, "handleAdmin");
__name2(handleAdmin, "handleAdmin");
__name22(handleAdmin, "handleAdmin");
async function handleAccountStatus(request, env, url, origin2) {
  const match = url.pathname.match(/^\/api\/account-status\/([A-Za-z0-9-]+)$/);
  if (!match || request.method !== "GET")
    return null;
  const _uid = await btSessUid(request, env);
  if (!_uid && !await btAdminReq(request, env))
    return json({ ok: false, error: "login required" }, 401, origin2);
  if (_uid && _uid !== match[1])
    return json({ ok: false, error: "forbidden" }, 403, origin2);
  const users = await readTable(env, "users");
  const user = users.find((item) => String(item.id) === match[1]);
  if (!user)
    return json({ ok: false, error: "not found" }, 404, origin2);
  return json({
    ok: true,
    banned: Boolean(user.banned || user.deleted),
    deleted: Boolean(user.deleted),
    selfDeleted: Boolean(user.deleted && user.ban_reason === "self"),
    reason: String(user.ban_reason || ""),
    message: String(user.ban_message || ""),
    appealMessage: String(user.ban_appeal_message || ""),
    updatedAt: Number(user.updated_at || 0)
  }, 200, origin2);
}
__name(handleAccountStatus, "handleAccountStatus");
__name2(handleAccountStatus, "handleAccountStatus");
__name22(handleAccountStatus, "handleAccountStatus");
async function handleTurnCredentials(request, env, url, origin2) {
  if (url.pathname !== "/api/turn-credentials" || request.method !== "GET")
    return null;
  if (!await btSessUid(request, env) && !await btAdminReq(request, env))
    return json({ ok: false, error: "login required" }, 401, origin2);
  const btTurnUrls = String(env && env.TURN_URLS || "").trim();
  if (btTurnUrls) {
    try {
      const btUser = String(env && env.TURN_USERNAME || "").trim();
      const btPass = String(env && env.TURN_CREDENTIAL || "").trim();
      const btOut = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
      btTurnUrls.split(",").map((x) => x.trim()).filter(Boolean).forEach((u) => {
        btOut.push(btUser ? { urls: u, username: btUser, credential: btPass } : { urls: u });
      });
      return new Response(JSON.stringify({ ok: true, configured: true, shared: false, source: "env", iceServers: btOut }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": corsHeaders(request.headers.get("Origin") || "")["Access-Control-Allow-Origin"] }
      });
    } catch (e) {
      return new Response(JSON.stringify({ ok: true, configured: false, shared: true, source: "env_error", message: String(e).slice(0, 120), iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": corsHeaders(request.headers.get("Origin") || "")["Access-Control-Allow-Origin"] }
      });
    }
  }
  const endpoint = String(env.METERED_TURN_ENDPOINT || "").trim();
  const apiKey = String(env.METERED_TURN_API_KEY || "").trim();
  if (!endpoint || !apiKey)
    return json({
      ok: true,
      configured: false,
      shared: true,
      iceServers: [
        { urls: "stun:openrelay.metered.ca:80" },
        { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" },
        { urls: "turn:openrelay.metered.ca:443", username: "openrelayproject", credential: "openrelayproject" },
        { urls: "turn:openrelay.metered.ca:443?transport=tcp", username: "openrelayproject", credential: "openrelayproject" }
      ]
    }, 200, origin2);
  let upstream;
  try {
    upstream = new URL(endpoint);
    if (upstream.protocol !== "https:" || !upstream.hostname.endsWith(".metered.live")) {
      return json({ ok: false, error: "TURN endpoint is invalid" }, 500, origin2);
    }
    upstream.searchParams.set("apiKey", apiKey);
  } catch {
    return json({ ok: false, error: "TURN endpoint is invalid" }, 500, origin2);
  }
  try {
    const response = await fetch(upstream.toString(), { headers: { Accept: "application/json" } });
    if (!response.ok)
      return json({ ok: false, error: "TURN credentials are unavailable" }, 502, origin2);
    const iceServers = await response.json();
    if (!Array.isArray(iceServers))
      return json({ ok: false, error: "TURN response is invalid" }, 502, origin2);
    const safeServers = iceServers.filter((item) => item && typeof item === "object" && item.urls).slice(0, 16).map((item) => ({ urls: item.urls, username: String(item.username || ""), credential: String(item.credential || "") }));
    return json({ ok: true, configured: true, iceServers: safeServers }, 200, origin2);
  } catch {
    return json({ ok: false, error: "TURN credentials are unavailable" }, 502, origin2);
  }
}
__name(handleTurnCredentials, "handleTurnCredentials");
__name2(handleTurnCredentials, "handleTurnCredentials");
__name22(handleTurnCredentials, "handleTurnCredentials");
function pwaManifest() {
  return new Response(JSON.stringify({ name: "BlueTalk", short_name: "BlueTalk", start_url: "/index.html", display: "standalone", background_color: "#fff", theme_color: "#1877f2", icons: [{ src: "https://api.iconify.design/ic:baseline-chat-bubble.svg?color=%231877f2", sizes: "any", type: "image/svg+xml" }] }), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" } });
}
__name(pwaManifest, "pwaManifest");
__name2(pwaManifest, "pwaManifest");
__name22(pwaManifest, "pwaManifest");
function serviceWorker() {
  const heal = "self.addEventListener('install',e=>{self.skipWaiting()});self.addEventListener('activate',e=>{e.waitUntil((async()=>{try{const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)))}catch(x){}try{await self.registration.unregister()}catch(x){}try{const cs=await self.clients.matchAll({type:'window'});cs.forEach(c=>c.navigate(c.url))}catch(x){}})())});self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>cs[0]?.focus()||clients.openWindow('/app.html')))});";
  return new Response(heal, { headers: { "Content-Type": "application/javascript", "Cache-Control": "no-store" } });
}
__name(serviceWorker, "serviceWorker");
__name2(serviceWorker, "serviceWorker");
__name22(serviceWorker, "serviceWorker");
async function handleMedia(request, env, url, origin2) {
  if (url.pathname === "/api/media" && request.method === "POST") {
    if (!(await btSessUid(request, env)) && !(await btAdminReq(request, env)))
      return json({ ok: false, error: "login required" }, 401, origin2);
    const body = await request.json().catch(() => ({}));
    const data = String(body.data || "");
    const mimeType = String(body.mimeType || "application/octet-stream").slice(0, 120);
    if (!data.startsWith("data:") || data.length > 12 * 1024 * 1024)
      return json({ ok: false, error: "file is missing or too large (8MB max)" }, 413, origin2);
    const uploadId = crypto.randomUUID();
    const chunkSize = 18e4;
    const totalChunks = Math.ceil(data.length / chunkSize);
    for (let i = 0; i < totalChunks; i++) {
      const r = await fetch(`${MEDIA_ORIGIN}/api/media/chunk/${uploadId}/${i}`, { method: "PUT", headers: { "Content-Type": "application/json", Origin: "https://bluetalk.by-youhei.workers.dev" }, body: JSON.stringify({ data: data.slice(i * chunkSize, (i + 1) * chunkSize) }) });
      if (!r.ok)
        return json({ ok: false, error: "media chunk upload failed" }, 502, origin2);
    }
    const done = await fetch(`${MEDIA_ORIGIN}/api/media/chunk/${uploadId}/complete`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://bluetalk.by-youhei.workers.dev" }, body: JSON.stringify({ totalChunks, mimeType }) });
    if (!done.ok)
      return json({ ok: false, error: "media upload could not be completed" }, 502, origin2);
    return json({ ok: true, uploadId, url: `/media/${uploadId}`, name: String(body.name || "file").slice(0, 160), mimeType }, 201, origin2);
  }
  const mediaMatch = url.pathname.match(/^\/media\/([A-Za-z0-9-]+)$/);
  if (mediaMatch && request.method === "GET") {
    const upstream = await fetch(`${MEDIA_ORIGIN}/api/media/blob/${mediaMatch[1]}`, { headers: { Origin: "https://bluetalk.by-youhei.workers.dev" } });
    if (!upstream.ok)
      return new Response("Not found", { status: 404, headers: corsHeaders(origin2) });
    const payload = await upstream.json().catch(() => null);
    const data = String(payload?.data || "");
    const mimeType = payload?.mimeType || "application/octet-stream";
    if (!data.startsWith("data:"))
      return new Response("Invalid media", { status: 502, headers: corsHeaders(origin2) });
    const comma = data.indexOf(",");
    const encoded = comma >= 0 ? data.slice(comma + 1) : "";
    const bytes = data.slice(0, comma).includes(";base64") ? Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(encoded));
    const _danger = /^(text\/html|image\/svg\+xml|application\/xhtml|text\/javascript|application\/javascript)/i.test(mimeType);
    return new Response(bytes, { headers: { "Content-Type": _danger ? "application/octet-stream" : mimeType, "Content-Security-Policy": "sandbox", "Content-Disposition": _danger ? "attachment" : "inline", "Cache-Control": "public, max-age=31536000, immutable", ...corsHeaders(origin2) } });
  }
  return null;
}
__name(handleMedia, "handleMedia");
__name2(handleMedia, "handleMedia");
__name22(handleMedia, "handleMedia");
async function handleLineStickers(request, env, url, origin2) {
  const m = url.pathname.match(/^\/api\/line-stickers\/(\d{4,12})$/);
  if (!m)
    return null;
  const pid = m[1];
  const cacheKey = `bluetalk:linepack:v3:${pid}`;
  const cached = await btKvGet2(env, cacheKey);
  if (cached)
    return json(JSON.parse(cached), 200, origin2);
  const headers = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36", "Accept-Language": "ja,en;q=0.8" };
  let html = "";
  try {
    const r = await fetch(`https://store.line.me/stickershop/product/${pid}/ja`, { headers });
    if (r.ok)
      html = await r.text();
  } catch {
  }
  if (!html) {
    try {
      const r = await fetch(`https://store.line.me/stickershop/product/${pid}/en`, { headers });
      if (r.ok)
        html = await r.text();
    } catch {
    }
  }
  if (!html)
    return json({ ok: false, error: "page_unreachable" }, 502, origin2);
  const t = html.match(/<title>([^<]*?)\s*[-|]\s*LINE/);
  const title = t ? t[1].replace(/&amp;/g, "&").slice(0, 60) : "LINE\u30B9\u30BF\u30F3\u30D7";
  const ids = [];
  const seen = /* @__PURE__ */ new Set();
  const re = /stickershop\.line-scdn\.net\/stickershop\/v1\/sticker\/(\d+)\//g;
  let mm;
  while ((mm = re.exec(html)) !== null) {
    if (!seen.has(mm[1])) {
      seen.add(mm[1]);
      ids.push(mm[1]);
    }
    if (ids.length >= 60)
      break;
  }
  if (!ids.length) {
    let coverOk = false;
    try {
      const c = await fetch(`https://stickershop.line-scdn.net/stickershop/v1/product/${pid}/LINEStorePC/main.png?v=1`, { method: "HEAD", headers });
      coverOk = c.ok;
    } catch (e) {
    }
    return json({ ok: false, error: coverOk ? "pack_no_list" : "sticker_pack_not_found" }, 404, origin2);
  }
  let animated = false;
  try {
    const probeUrl = `https://stickershop.line-scdn.net/stickershop/v1/sticker/${ids[0]}/iphone/sticker_animation@2x.png?v=1`;
    const head = await fetch(probeUrl, { method: "HEAD", headers });
    if (head.ok)
      animated = true;
    else if (head.status === 405 || head.status === 501) {
      const g = await fetch(probeUrl, { headers });
      animated = g.ok;
    }
  } catch (e) {
    animated = false;
  }
  let sound = false;
  try {
    const soundUrl = `https://stickershop.line-scdn.net/stickershop/v1/sticker/${ids[0]}/iphone/sticker_sound.m4a?v=1`;
    const sh = await fetch(soundUrl, { method: "HEAD", headers });
    if (sh.ok)
      sound = true;
    else if (sh.status === 405 || sh.status === 501) {
      const g = await fetch(soundUrl, { headers });
      sound = g.ok;
    }
  } catch (e) {
    sound = false;
  }
  const variant = animated ? "iphone/sticker_animation.png" : "android/sticker.png";
  const stickers = ids.map((sid) => `https://stickershop.line-scdn.net/stickershop/v1/sticker/${sid}/${variant}?v=1`);
  const sounds = sound ? ids.map((sid) => `https://stickershop.line-scdn.net/stickershop/v1/sticker/${sid}/iphone/sticker_sound.m4a?v=1`) : null;
  const payload = { ok: true, title, productId: pid, animated, sound, stickers, sounds };
  await btKvPut2(env, cacheKey, JSON.stringify(payload), 86400);
  return json(payload, 200, origin2);
}
__name(handleLineStickers, "handleLineStickers");
__name2(handleLineStickers, "handleLineStickers");
__name22(handleLineStickers, "handleLineStickers");
async function handleCallGateway(request, url, origin2) {
  const signalMatch = url.pathname.match(/^\/api\/call-gateway\/signals?\/?([^/]*)$/);
  if (!signalMatch)
    return null;
  const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
  const mode = String(body.mode || url.searchParams.get("mode") || "voice") === "video" ? "video" : "voice";
  const key = String(body.call_id || url.searchParams.get("call_id") || body.to || signalMatch[1] || "0");
  const servers = mode === "video" ? VIDEO_SERVERS : CALL_SERVERS;
  let hash = 0;
  for (const ch of key)
    hash = hash * 31 + ch.charCodeAt(0) >>> 0;
  const target = servers[hash % servers.length];
  if (request.method === "POST" && url.pathname === "/api/call-gateway/signal") {
    const upstream = await fetch(`${target}/api/call/signal`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://bluetalk.by-youhei.workers.dev" }, body: JSON.stringify({
      to: body.to,
      from: body.from,
      call_id: body.call_id,
      type: body.signal_type,
      sdp: body.payload,
      timestamp: Date.now()
    }) });
    return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": "application/json", ...corsHeaders(origin2) } });
  }
  if (request.method === "GET" && signalMatch[1]) {
    const upstream = await fetch(`${target}/api/call/signals/${encodeURIComponent(signalMatch[1])}${url.search}`, { headers: { Origin: "https://bluetalk.by-youhei.workers.dev" } });
    return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": "application/json", ...corsHeaders(origin2) } });
  }
  return json({ ok: false, error: "method not allowed" }, 405, origin2);
}
__name(handleCallGateway, "handleCallGateway");
__name2(handleCallGateway, "handleCallGateway");
__name22(handleCallGateway, "handleCallGateway");
function adminPage() {
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BlueTalk \u7BA1\u7406\u753B\u9762</title><style>body{margin:0;background:#f2f6fb;color:#24344d;font-family:system-ui,-apple-system,sans-serif}.wrap{max-width:980px;margin:0 auto;padding:24px}.card{background:#fff;border-radius:18px;padding:20px;margin:14px 0;box-shadow:0 8px 28px #2341  }.row{display:flex;gap:10px 8px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #e5edf7;padding:12px 0}.row>*{min-width:0}.row>button{flex:0 0 auto}.row b,.row>span{overflow-wrap:anywhere}.row input[data-title]{flex:1 1 130px;min-width:0;max-width:100%}button{border:0;border-radius:10px;padding:9px 13px;background:#1877f2;color:#fff;font-weight:700;cursor:pointer}button.gray{background:#e8eef7;color:#24344d}input{padding:10px;border:1px solid #c7d9ee;border-radius:9px}small{color:#687b96}.danger{color:#a52828}#btConvModal{position:fixed;inset:0;z-index:9999;background:rgba(10,16,28,.72);display:flex;align-items:center;justify-content:center;padding:14px}.bt-cm-card{background:#fff;border-radius:16px;width:min(560px,96vw);max-height:86vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 60px rgba(0,0,0,.45)}.bt-cm-head{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 16px;background:#1877f2;color:#fff}.bt-cm-head button{background:#fff!important;color:#1877f2!important;border:0;border-radius:8px;padding:7px 12px;cursor:pointer;font-weight:700}.bt-cm-msgs{overflow:auto;padding:14px;background:#eef3fa;flex:1}.bt-cm-row{display:flex;gap:8px;margin-bottom:10px;align-items:flex-end}.bt-cm-row.bt-me{flex-direction:row-reverse}.bt-cm-ava{width:30px;height:30px;border-radius:50%;flex:none}.bt-cm-col{max-width:78%;display:flex;flex-direction:column;gap:2px}.bt-cm-row.bt-me .bt-cm-col{align-items:flex-end}.bt-cm-name{font-size:11px;color:#5b6b81}.bt-cm-bubble{background:#fff;color:#24344d;border-radius:12px;padding:8px 12px;font-size:13.5px;line-height:1.5;word-break:break-word;box-shadow:0 1px 2px rgba(0,0,0,.08)}.bt-cm-row.bt-me .bt-cm-bubble{background:#1877f2;color:#fff}.bt-cm-time{font-size:10px;color:#8296ad}.bt-cm-media{max-width:220px;max-height:200px;border-radius:8px;display:block}.bt-cm-empty{color:#5b6b81}.bt-sw{position:relative;display:inline-block;width:51px;height:31px;border-radius:16px;background:rgba(120,120,128,.32);cursor:pointer;flex:0 0 auto;transition:background .22s ease;overflow:hidden;vertical-align:middle}
.bt-sw-k{position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 3px 8px rgba(0,0,0,.15),0 1px 1px rgba(0,0,0,.16);transition:left .25s cubic-bezier(.22,.61,.36,1),width .15s ease}
.bt-sw-on{background:#34c759}
.bt-sw-on .bt-sw-k{left:22px}
.bt-sw:active .bt-sw-k{width:30px}
.bt-sw-on:active .bt-sw-k{left:19px}
.bt-swrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.bt-swrow input{position:absolute;opacity:0;width:0;height:0;pointer-events:none}
.bt-swrow #adsState{font:700 14px system-ui,-apple-system,sans-serif;min-width:2.4em;color:#7b8794}
.bt-adwrap{display:inline-flex;align-items:center;gap:6px}
.bt-adslab{font-size:11px;color:#5b6b7e}
.bt-sw.sm{width:40px;height:24px;border-radius:12px}.bt-sw.sm .bt-sw-k{width:20px;height:20px}.bt-sw.sm.bt-sw-on .bt-sw-k{left:18px}.bt-sw.sm:active .bt-sw-k{width:24px}.bt-sw.sm.bt-sw-on:active .bt-sw-k{left:14px}
</style></head><body><main class="wrap"><div id="root"></div></main><script>
  const root=document.getElementById('root'), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function login(){root.innerHTML='<section class="card"><h1>BlueTalk \u7BA1\u7406\u753B\u9762</h1><p>\u7BA1\u7406\u8005\u30B3\u30FC\u30C9\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002</p><input id="pw" type="password" placeholder="\u7BA1\u7406\u8005\u30B3\u30FC\u30C9"><button id="go">\u30ED\u30B0\u30A4\u30F3</button><p id="msg" class="danger"></p></section>';document.getElementById('go').onclick=async()=>{const r=await fetch('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:document.getElementById('pw').value})});let j=null;try{j=await r.json()}catch(e2){document.getElementById('msg').textContent='\u901A\u4FE1\u30A8\u30E9\u30FC\u3002\u753B\u9762\u3092\u518D\u8AAD\u8FBC\u3057\u3066\u304F\u3060\u3055\u3044';return}if(!r.ok){document.getElementById('msg').textContent=(r.status===401?'\u7BA1\u7406\u8005\u30B3\u30FC\u30C9\u304C\u9055\u3044\u307E\u3059':'\u30ED\u30B0\u30A4\u30F3\u306B\u5931\u6557\u3057\u307E\u3057\u305F\uFF08'+r.status+'\uFF09');return}localStorage.setItem('bluetalk_admin_token',j.token);dashboard()}}
  async function dashboard(){const t=localStorage.getItem('bluetalk_admin_token');if(!t)return login();const h={Authorization:'Bearer '+t};const [ur,cr]=await Promise.all([fetch('/api/admin/users',{headers:h}),fetch('/api/admin/conversations',{headers:h})]);let ar=await fetch('/api/admin/appeals',{headers:h}).catch(function(){return {ok:false}});if((!ur.ok||!cr.ok)&&(ur.status===403||cr.status===403)){localStorage.removeItem('bluetalk_admin_token');return login()}let u=[],c={ok:true,conversations:[],messages:[],users:[]},ap=[];try{if(ur.ok)u=(await ur.json()).users||[]}catch(e2){}try{if(cr.ok)c=await cr.json()}catch(e2){}try{if(ar.ok)ar=await ar.json();ap=(ar&&ar.appeals)||[]}catch(e2){}if(!ur.ok||!cr.ok){const st=(!ur.ok?ur.status:(!cr.ok?cr.status:0));root.innerHTML='<section class=card><h1>\u4E00\u90E8\u3092\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F</h1><p>\u30B5\u30FC\u30D0\u30FC\u5FDC\u7B54: '+st+'\u3002\u518D\u8AAD\u8FBC\u3057\u3066\u304F\u3060\u3055\u3044\uFF08\u30C7\u30FC\u30BF\u306F\u6D88\u3048\u3066\u3044\u307E\u305B\u3093\uFF09\u3002</p><button onclick=location.reload()>\u518D\u8AAD\u8FBC</button></section>';return}if(!u.length)u=c.users||[]; names=Object.fromEntries(u.map(x=>[x.id,x.display_name||x.username]));root.innerHTML='<h1>BlueTalk \u7BA1\u7406\u753B\u9762</h1><p><button id="logout" class="gray">\u7BA1\u7406\u8005\u30ED\u30B0\u30A2\u30A6\u30C8</button>\u3000<small>\u4F1A\u8A71\u76E3\u8996\u306F\u5229\u7528\u898F\u7D04\u306B\u57FA\u3065\u304F\u5B89\u5168\u30FB\u898F\u7D04\u9055\u53CD\u8ABF\u67FB\u306E\u305F\u3081\u306B\u4F7F\u7528\u3057\u3066\u304F\u3060\u3055\u3044\u3002</small></p><section class="card"><h2>\u30A2\u30AB\u30A6\u30F3\u30C8\u7BA1\u7406\u30FBBan\u60C5\u5831</h2><p><small>Ban\u6642\u306F\u7406\u7531\u3068\u5229\u7528\u8005\u3078\u306E\u6848\u5185\u6587\u3092\u4FDD\u5B58\u3057\u307E\u3059\u3002\u89E3\u9664\u6642\u3082\u8AA4Ban\u306B\u3064\u3044\u3066\u306E\u6848\u5185\u6587\u3092\u767B\u9332\u3067\u304D\u307E\u3059\u3002</small></p><div id="users"></div></section><section class="card"><h2>\u4F1A\u8A71\u76E3\u8996</h2><div id="convs"></div></section><section class="card"><h2>\u8AA4Ban\u7533\u3057\u7ACB\u3066\uFF08\u5229\u7528\u8005\u304B\u3089\u7BA1\u7406\u8005\u3078\uFF09</h2><div id="appeals"></div></section><section class="card"><h2>\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E0A\u9650\u8A2D\u5B9A</h2><div id="limitsCard">\u8AAD\u307F\u8FBC\u307F\u4E2D...</div></section>';document.getElementById('logout').onclick=()=>{localStorage.removeItem('bluetalk_admin_token');login()};limits();document.getElementById('users').innerHTML=u.map(x=>'<div class="row"><b>'+esc(x.display_name)+'</b><span>@'+esc(x.username)+'</span>'+(x.verified?' <span style="color:#d7a600;font-size:18px">\u2713</span>':'')+(x.title?' <span style="color:#b8860b">'+esc(x.title)+'</span>':'')+(x.banned?' <span class="danger">\u505C\u6B62\u4E2D</span>':'')+'<button data-act="verify" data-id="'+esc(x.id)+'">'+(x.verified?'\u8A8D\u8A3C\u89E3\u9664':'Premium\u8A8D\u8A3C')+'</button><button data-act="pro" data-id="'+esc(x.id)+'">'+(x.pro?'Pro\u89E3\u9664':'Pro\u4ED8\u4E0E')+'</button><button data-act="ban" data-id="'+esc(x.id)+'">'+(x.banned?'Ban\u89E3\u9664':'Ban')+'</button><input data-title="'+esc(x.id)+'" placeholder="\u30B4\u30FC\u30EB\u30C9\u79F0\u53F7" value="'+esc(x.title||'')+'"><button data-act="title" data-id="'+esc(x.id)+'">\u79F0\u53F7\u3092\u4FDD\u5B58</button>'+(x.banned?'<small>\u7406\u7531: '+esc(x.ban_reason||'\u672A\u767B\u9332')+'</small>':'')+'<span class="bt-adwrap"><span class="bt-sw sm'+(x.ads_off?'':' bt-sw-on')+'" data-act="ads" data-id="'+esc(x.id)+'" title="'+(x.ads_off?'\u3053\u306E\u5229\u7528\u8005\u306B\u306F\u5E83\u544A\u3092\u51FA\u3055\u306A\u3044\uFF08\u62BC\u3059\u3068\u51FA\u3059\uFF09':'\u3053\u306E\u5229\u7528\u8005\u306B\u5E83\u544A\u3092\u51FA\u3059\uFF08\u62BC\u3059\u3068\u51FA\u3055\u306A\u3044\uFF09')+'"><span class="bt-sw-k"></span></span><span class="bt-adslab" style="color:'+(x.ads_off?'#c0392b':'#1a9e46')+'>'+(x.ads_off?'\u5E83\u544A\u306A\u3057':'\u5E83\u544A\u3042\u308A')+'</span></span>'+'<button data-act="pass" data-id="'+esc(x.id)+'">\u30D1\u30B9\u30EF\u30FC\u30C9\u5909\u66F4</button><button data-act="del" data-id="'+esc(x.id)+'">\u5F37\u5236\u524A\u9664</button></div>').join('')||'\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u3042\u308A\u307E\u305B\u3093';document.querySelectorAll('[data-act]').forEach(b=>b.onclick=async()=>{const id=b.dataset.id, one=u.find(x=>x.id===id);let body;if(b.dataset.act==='verify'){body={verified:!one.verified}}else if(b.dataset.act==='pro'){body={pro:!one.pro,admin_override:true}}else if(b.dataset.act==='ban'){if(one.banned){const appeal=prompt('\u8AA4Ban\u30FB\u89E3\u9664\u306B\u95A2\u3059\u308B\u5229\u7528\u8005\u3078\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\uFF08\u4EFB\u610F\uFF09',one.ban_appeal_message||'');if(appeal===null)return;body={banned:false,ban_appeal_message:appeal}}else{const reason=prompt('Ban\u7406\u7531\uFF08\u5229\u7528\u898F\u7D04\u306E\u3069\u306E\u9055\u53CD\u304B\uFF09','');if(reason===null||!reason.trim())return;const message=prompt('\u5229\u7528\u8005\u306B\u8868\u793A\u3059\u308B\u8A73\u3057\u3044\u6848\u5185\u6587\uFF08\u4EFB\u610F\uFF09','');if(message===null)return;body={banned:true,ban_reason:reason,ban_message:message,ban_appeal_message:''}}}else if(b.dataset.act==='ads'){const nn=!one.ads_off;try{const r=await fetch('/api/admin/users/'+encodeURIComponent(id),{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({ads_off:nn,admin_override:true})});const tt=document.createElement('div');tt.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:99999;background:#0e1728;color:#e7eefb;border:1px solid #2a3d5c;padding:10px 18px;border-radius:12px;font:600 13px system-ui,sans-serif';tt.textContent=r.ok?((one.display_name||'\u5229\u7528\u8005')+'\u3055\u3093\u3092\u5E83\u544A'+(nn?'\u306A\u3057':'\u3042\u308A')+'\u306B\u3057\u307E\u3057\u305F'):'\u4FDD\u5B58\u306B\u5931\u6557\u3057\u307E\u3057\u305F';document.body.appendChild(tt);setTimeout(function(){if(tt.parentNode)tt.remove()},2600)}catch(e){}dashboard();return}else if(b.dataset.act==='pass'){const np=prompt('\u3053\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u306E\u65B0\u3057\u3044\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\uFF08\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5F37\u5236\u5909\u66F4\uFF09','');if(!np||!np.trim())return;body={password:np}}else if(b.dataset.act==='del'){if(!confirm('\u3053\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u3092\u5F37\u5236\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F\u5229\u7528\u8005\u306E\u5168\u30C7\u30FC\u30BF\uFF08\u4F1A\u8A71\u30FB\u30E1\u30C3\u30BB\u30FC\u30B8\u7B49\uFF09\u304C\u524A\u9664\u3055\u308C\u3001\u5143\u306B\u623B\u305B\u307E\u305B\u3093\u3002'))return;{const rr=await fetch('/api/admin/users/'+encodeURIComponent(id),{method:'DELETE',headers:h});if(!rr.ok){const tt=document.createElement('div');tt.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:99999;background:#3b1220;color:#ffd7de;border:1px solid #a33;padding:10px 18px;border-radius:12px;font:600 13px system-ui,sans-serif';tt.textContent='\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F\uFF08'+rr.status+'\uFF09';document.body.appendChild(tt);setTimeout(function(){if(tt.parentNode)tt.remove()},3000)}}dashboard();return}else{body={title:document.querySelector('[data-title="'+CSS.escape(id)+'"]').value,admin_override:true}}{const rr=await fetch('/api/admin/users/'+encodeURIComponent(id),{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!rr.ok){const tt=document.createElement('div');tt.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:99999;background:#3b1220;color:#ffd7de;border:1px solid #a33;padding:10px 18px;border-radius:12px;font:600 13px system-ui,sans-serif';tt.textContent='\u4FDD\u5B58\u306B\u5931\u6557\u3057\u307E\u3057\u305F\uFF08'+rr.status+'\uFF09\u3002\u3082\u3046\u4E00\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044';document.body.appendChild(tt);setTimeout(function(){if(tt.parentNode)tt.remove()},3000)}}dashboard()});const by={};(c.messages||[]).forEach(m=>(by[m.conversation_id]??=[]).push('<b>'+esc(names[m.sender_id]||m.sender_id)+'</b>: '+esc(m.content||'[\u30B9\u30BF\u30F3\u30D7]')));document.getElementById('convs').innerHTML=(c.conversations||[]).map(x=>{const ids=(x.member_ids||[]);const title=x.type==='group'?('\u{1F465} '+(x.name||'\u30B0\u30EB\u30FC\u30D7')+'\uFF08'+ids.length+'\u540D\u30FB'+ids.map(i=>names[i]||i).slice(0,6).join('\u3001')+'\uFF09'):ids.map(i=>names[i]||i).join(' \u21D4 ');const ms=(c.messages||[]).filter(m=>m.conversation_id===x.id).sort((a,b)=>(a.sent_at||a.created_at||0)-(b.sent_at||b.created_at||0));const last=ms.length?ms[ms.length-1]:null;const when=last?new Date(last.sent_at||last.created_at||0).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';return '<div class="row"><b>'+esc(title)+'</b><small>'+ms.length+'\u4EF6'+(when?'\u30FB\u6700\u7D42 '+when:'')+'</small><button data-conv="'+esc(x.id)+'">\u30C8\u30FC\u30AF\u3092\u898B\u308B</button></div>'}).join('')||'\u4F1A\u8A71\u306F\u3042\u308A\u307E\u305B\u3093';window.__btMon={convs:c.conversations||[],msgs:c.messages||[],names:names,users:u};document.querySelectorAll('[data-conv]').forEach(b=>b.onclick=()=>openConv(b.dataset.conv));document.getElementById('appeals').innerHTML=ap.slice().reverse().map(x=>'<div class="row"><b>'+esc(names[x.user_id]||x.user_id)+'</b><span style="display:block;width:100%">'+esc(x.message)+'</span>'+(x.status==='resolved'?'<small>\u5BFE\u5FDC\u6E08\u307F</small>':'')+'<button data-ap="resolve" data-aid="'+esc(x.id)+'">\u5BFE\u5FDC\u6E08\u307F\u306B\u3059\u308B</button><button data-ap="reply" data-uid="'+esc(x.user_id)+'">\u8FD4\u4FE1\u3059\u308B</button></div>').join('')||'\u7533\u3057\u7ACB\u3066\u306F\u3042\u308A\u307E\u305B\u3093';document.querySelectorAll('[data-ap]').forEach(b=>b.onclick=async()=>{if(b.dataset.ap==='resolve'){await fetch('/api/admin/appeals/'+encodeURIComponent(b.dataset.aid),{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({status:'resolved'})})}else{const msg=prompt('\u8FD4\u4FE1\u5185\u5BB9\uFF08\u5229\u7528\u8005\u306E\u524A\u9664\u901A\u77E5\u753B\u9762\u306B\u8868\u793A\u3055\u308C\u307E\u3059\uFF09','');if(msg===null)return;await fetch('/api/admin/users/'+encodeURIComponent(b.dataset.uid),{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({ban_appeal_message:msg,admin_override:true})})}dashboard()})}
  async function limits(){
    var t=localStorage.getItem('bluetalk_admin_token'),box=document.getElementById('limitsCard');
    if(!t||!box)return;
    var h={Authorization:'Bearer '+t};
    function fmt(n){n=Number(n)||0;if(n>=1073741824)return (n/1073741824).toFixed(2)+'GB';if(n>=1048576)return (n/1048576).toFixed(1)+'MB';return n+'B'}
    function gb(n){return ((Number(n)||0)/1073741824).toFixed(2)}
    var s={},st={};
    try{var r=await fetch('/api/admin/settings',{headers:h});if(!r.ok){box.innerHTML='<p class="danger">\u8A2D\u5B9A\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\uFF08\u30ED\u30B0\u30A4\u30F3\u3057\u76F4\u3057\u3066\u304F\u3060\u3055\u3044\uFF09</p>';return}var j=await r.json();s=j.settings||{};st=j.storage||{};(function(){var ub=document.getElementById('users');if(!ub)return;var wb=document.getElementById('adGlobalWarn');if(!wb){wb=document.createElement('div');wb.id='adGlobalWarn';ub.parentNode.insertBefore(wb,ub)}if(s.adsEnabled){wb.style.display='none'}else{wb.style.cssText='display:block;font:700 12px system-ui,sans-serif;padding:8px 10px;border-radius:8px;margin:0 0 8px;background:#fff7e6;border:1px solid #e8c26a;color:#8a6100';wb.textContent='\u26A0 \u5168\u4F53\u306E\u5E83\u544A\u914D\u4FE1\u304C\u30AA\u30D5\u3067\u3059\u3002\u4E0B\u306E\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E0A\u9650\u8A2D\u5B9A\u5185\u306E\u5E83\u544A\u30B9\u30A4\u30C3\u30C1\u3092\u5148\u306B\u30AA\u30F3\u306B\u3057\u3066\u304F\u3060\u3055\u3044\uFF08\u500B\u5225\u306E\u30AA\u30F3\u30AA\u30D5\u306F\u5168\u4F53\u304C\u30AA\u30F3\u306E\u3068\u304D\u3060\u3051\u52B9\u679C\u304C\u3042\u308A\u307E\u3059\uFF09'}})();if(!document.getElementById('adWrapCss')){var st2=document.createElement('style');st2.id='adWrapCss';st2.textContent='.bt-adwrap{flex:0 0 100% !important;display:flex !important;align-items:center;gap:8px;border:1.5px solid #b9c6dd;background:#eef4ff;border-radius:12px;padding:7px 12px;margin-top:2px;max-width:100%;box-sizing:border-box;order:50}.bt-adwrap .bt-sw{transform:none !important;margin:0 !important}.bt-adwrap .bt-adslab{font:700 12px system-ui,sans-serif}.bt-adslab{font-size:11px}';document.head.appendChild(st2)}}catch(e){box.innerHTML='<p class="danger">\u901A\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F</p>';return}
    var cap=Number(s.kvStorageBytes)||1073741824,the=Number(st.bytes)||0,pct=cap?Math.round(1000*the/cap)/10:0;
    var warn=pct>=80?' style="color:#a52828"':'';
    var inp='padding:10px;border:1px solid #c7d9ee;border-radius:9px;width:110px';
    box.innerHTML='<p><small>\u3053\u3053\u3067\u8A2D\u5B9A\u3057\u305F\u4E0A\u9650\u306F\u3001\u4FDD\u5B58\u3059\u308B\u3068\u3059\u3050\u5168\u7AEF\u672B\u306B\u53CD\u6620\u3055\u308C\u307E\u3059\uFF08\u5229\u7528\u8005\u304C\u6B21\u306B\u9001\u4FE1\u3059\u308B\u3068\u304D\u306B\u9069\u7528\uFF09\u3002</small></p>'
      +'<div class="row"><b>1\u30D5\u30A1\u30A4\u30EB\u306E\u4E0A\u9650</b><input id="maxFileGb" type="number" step="0.1" min="0.1" style="'+inp+'" value="'+gb(s.maxFileBytes)+'"><span>GB</span><small>\u73FE\u5728 '+fmt(s.maxFileBytes)+'\u3000\uFF081\u56DE\u306E\u9001\u4FE1\u3067\u6271\u30461\u30D5\u30A1\u30A4\u30EB\u306E\u6700\u5927\u30B5\u30A4\u30BA\uFF09</small></div>'
      +'<div class="row"><b>\u5408\u8A08\u306E\u4E0A\u9650</b><input id="maxTfGb" type="number" step="0.1" min="0" style="'+inp+'" value="'+gb(s.maxTransferBytes)+'"><span>GB</span><small>0 = \u7121\u5236\u9650\u3000'+(Number(s.maxTransferBytes)?('\u73FE\u5728 '+fmt(s.maxTransferBytes)):'\u73FE\u5728 \u7121\u5236\u9650')+'\uFF08\u5206\u5272\u3057\u3066\u9001\u308B\u5834\u5408\u306E\u7DCF\u91CF\u306E\u76EE\u5B89\u30FB\u8D85\u904E\u6642\u306B\u8B66\u544A\uFF09</small></div>'
      +'<div class="row"><small>\u8EE2\u9001\u30C1\u30E3\u30F3\u30AF: '+fmt(s.kvPartBytes)+' \u56FA\u5B9A\uFF08Workers KV \u306E\u5024\u4E0A\u9650\u306F 25MiB\u3002\u30C1\u30E3\u30F3\u30AF\u3092\u4E0A\u3052\u308B\u3068\u66F8\u304D\u8FBC\u307F\u56DE\u6570\u304C\u6E1B\u308A\u307E\u3059\uFF09</small></div>'
      +'<div class="row"><button id="saveLimits">\u4E0A\u9650\u3092\u4FDD\u5B58</button><small id="limMsg">'+(s.updated_at?('\u524D\u56DE\u66F4\u65B0: '+new Date(s.updated_at).toLocaleString('ja-JP')):'\u672A\u8A2D\u5B9A\uFF08\u65E2\u5B9A\u5024\u3092\u4F7F\u7528\u4E2D\uFF09')+'</small></div>'
      +'<div class="row"><b>\u30E1\u30C7\u30A3\u30A2\u4F7F\u7528\u91CF</b><small'+warn+'>'+Number(st.files||0)+' \u4EF6 \u30FB '+fmt(the)+' \uFF0F \u30D7\u30E9\u30F3\u67A0 '+fmt(cap)+'\uFF08'+pct+'%\uFF09'+(st.listing_capped?' \u30FB \u4E00\u90E8\u306E\u307F\u96C6\u8A08':'')+'</small></div>'
      +'<p><small>\u76EE\u5B89: Workers Free \u306E KV \u4FDD\u5B58\u67A0\u306F 1GB \u3067\u3059\u30021\u30D5\u30A1\u30A4\u30EB\u306E\u4E0A\u9650\u3092\u5927\u304D\u304F\u3057\u3066\u3082\u3001\u5408\u8A08\u304C\u3053\u306E\u67A0\u3092\u8D85\u3048\u308B\u3068\u66F8\u304D\u8FBC\u307F\u306B\u5931\u6557\u3057\u307E\u3059\u3002Workers Paid \u306A\u3089\u4FDD\u5B58\u91CF\u306F\u7121\u5236\u9650\uFF08+$0.50/GB\u6708\uFF09\u3067\u3059\u3002</small></p>';
    var _adRow=document.createElement('div');_adRow.className='row';
    _adRow.innerHTML='<b>\u5E83\u544A</b><div class="bt-swrow"><span class="bt-sw'+(s.adsEnabled?' bt-sw-on':'')+'" id="adsSwitch" title="\u62BC\u3059\u3068\u5207\u308A\u66FF\u3048"><span class="bt-sw-k" id="adsKnob"></span></span><input id="adsOn" type="checkbox"'+(s.adsEnabled?' checked':'')+'><span id="adsState">'+(s.adsEnabled?'\u30AA\u30F3':'\u30AA\u30D5')+'</span><small>BlueTalk Pro \u3078\u306E\u6848\u5185\u5E83\u544A\u3092\u8868\u793A\u3059\u308B\uFF08\u5E83\u544A\u5185\u5BB9\u306F\u5B9F\u5728\u306EPro\u6A5F\u80FD\u306E\u7D39\u4ECB\u3067\u3059\uFF09</small></div><small>\u62BC\u3057\u305F\u77AC\u9593\u306B\u4FDD\u5B58\u30FB\u5168\u54E1\u306B\u53CD\u6620\u3057\u307E\u3059\uFF08\u4FDD\u5B58\u30DC\u30BF\u30F3\u306F\u4E0D\u8981\uFF09\u3002\u30AA\u30D5\u306E\u3068\u304D\u306F\u8AB0\u306B\u3082\u5E83\u544A\u304C\u51FA\u307E\u305B\u3093\u3002\u81EA\u5206\u306E\u5206\u3060\u3051\u6B62\u3081\u305F\u3044\u3068\u304D\u306F\u3001\u4E0A\u306E\u4E00\u89A7\u306E\u30B9\u30A4\u30C3\u30C1\u3092\u300C\u5E83\u544A\u306A\u3057\u300D\u306B\u3057\u3066\u304F\u3060\u3055\u3044\u3002</small>';
    box.appendChild(_adRow);
    var _thRow=document.createElement('div');_thRow.style.cssText='margin:12px 0 4px';
    var names={blue:'\u9752\uFF08\u30C7\u30D5\u30A9\u30EB\u30C8\uFF09',green:'\u7DD1',purple:'\u7D2B',orange:'\u30AA\u30EC\u30F3\u30B8',pink:'\u30D4\u30F3\u30AF',mono:'\u9ED2'};
    _thRow.innerHTML='<b>\u30C7\u30D5\u30A9\u30EB\u30C8\u306E\u30AB\u30E9\u30FC</b><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px"><select id="btThemeSel" style="padding:8px;border:1px solid #c7d9ee;border-radius:8px">'+Object.keys(names).map(function(k){return '<option value="'+k+'">'+names[k]+'</option>'}).join('')+'</select><small>\u30A2\u30D7\u30EA\u306E\u57FA\u672C\u8272\u3002\u5229\u7528\u8005\u304C\u30DE\u30A4\u30DA\u30FC\u30B8\u3067\u81EA\u5206\u306E\u8272\u3092\u8A2D\u5B9A\u3057\u306A\u3044\u5834\u5408\u306B\u9069\u7528\u3055\u308C\u307E\u3059</small></div>';
    box.appendChild(_thRow);
    var _tsel=document.getElementById('btThemeSel');
    if(_tsel){_tsel.value=s.defaultTheme||'blue';_tsel.onchange=async function(){var r3=await fetch('/api/admin/settings',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({defaultTheme:_tsel.value})});var tt3=document.createElement('div');tt3.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:99999;background:#0e1728;color:#e7eefb;border:1px solid #2a3d5c;padding:10px 18px;border-radius:12px;font:600 13px system-ui,sans-serif';tt3.textContent=r3.ok?'\u30C7\u30D5\u30A9\u30EB\u30C8\u30AB\u30E9\u30FC\u3092\u4FDD\u5B58\u3057\u307E\u3057\u305F':'\u4FDD\u5B58\u306B\u5931\u6557\u3057\u307E\u3057\u305F\uFF08'+r3.status+'\uFF09';document.body.appendChild(tt3);setTimeout(function(){if(tt3.parentNode)tt3.remove()},2600)}}
    var _sw=document.getElementById('adsSwitch'),_cb=document.getElementById('adsOn'),_st=document.getElementById('adsState');
    _sw.onclick=function(){
      _cb.checked=!_cb.checked;_sw.className='bt-sw'+(_cb.checked?' bt-sw-on':'');_st.textContent=_cb.checked?'\u30AA\u30F3':'\u30AA\u30D5';_st.style.color=_cb.checked?'#1a9e46':'#7b8794';_st.textContent='\u4FDD\u5B58\u4E2D...';
      fetch('/api/admin/settings',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({adsEnabled:_cb.checked})}).then(function(r){return r.json().catch(function(){return{}})}).then(function(j){
        if(!j||!j.ok){_st.textContent='\u4FDD\u5B58\u5931\u6557';_st.style.color='#c0392b';return}
        _st.textContent=_cb.checked?'\u30AA\u30F3':'\u30AA\u30D5';_st.style.color=_cb.checked?'#1a9e46':'#7b8794';
        var t=document.createElement('div');t.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:99999;background:#0e1728;color:#e7eefb;border:1px solid #2a3d5c;padding:10px 18px;border-radius:12px;font:600 13px system-ui,sans-serif';
        t.textContent='\u5E83\u544A\u3092'+(_cb.checked?'\u30AA\u30F3':'\u30AA\u30D5')+'\u306B\u3057\u307E\u3057\u305F\uFF08\u5168\u54E1\u306B\u53CD\u6620\u30FB\u30A2\u30D7\u30EA\u958B\u304D\u76F4\u3057\u3067\u51FA\u307E\u3059\uFF09';document.body.appendChild(t);setTimeout(function(){if(t.parentNode)t.remove()},2600);
      }).catch(function(){_st.textContent='\u4FDD\u5B58\u5931\u6557';_st.style.color='#c0392b'})
    };
    document.getElementById('saveLimits').onclick=async()=>{
      var a=Number(document.getElementById('maxFileGb').value||0),b=Number(document.getElementById('maxTfGb').value||0),m=document.getElementById('limMsg'),NL=String.fromCharCode(10);
      if(!(a>0)){m.textContent='1\u30D5\u30A1\u30A4\u30EB\u306E\u4E0A\u9650\u306F0\u3088\u308A\u5927\u304D\u3044\u5024\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044';return}
      if(b<0){m.textContent='\u5408\u8A08\u306E\u4E0A\u9650\u306F0\u4EE5\u4E0A\u3067\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044';return}
      if(a>100||b>100){m.textContent='100GB\u4EE5\u4E0B\u3067\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044';return}
      if(!confirm('\u4E0A\u9650\u3092\u5909\u66F4\u3057\u307E\u3059\u3002'+NL+'1\u30D5\u30A1\u30A4\u30EB: '+a+'GB'+NL+'\u5408\u8A08: '+(b>0?b+'GB':'\u7121\u5236\u9650')+NL+NL+'\u4FDD\u5B58\u3057\u307E\u3059\u304B\uFF1F'))return;
      m.textContent='\u4FDD\u5B58\u4E2D...';
      try{
        var r2=await fetch('/api/admin/settings',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({maxFileBytesGb:a,maxTransferBytesGb:b,adsEnabled:document.getElementById('adsOn').checked})});
        var j2=await r2.json().catch(function(){return {}});
        if(!r2.ok){m.textContent='\u4FDD\u5B58\u306B\u5931\u6557\u3057\u307E\u3057\u305F: '+((j2&&j2.error)||r2.status);return}
        m.textContent='\u4FDD\u5B58\u3057\u307E\u3057\u305F\uFF081\u30D5\u30A1\u30A4\u30EB '+fmt(j2.settings.maxFileBytes)+' \uFF0F \u5408\u8A08 '+(Number(j2.settings.maxTransferBytes)?fmt(j2.settings.maxTransferBytes):'\u7121\u5236\u9650')+'\uFF09';
        limits();
      }catch(e){m.textContent='\u901A\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F'}
    };
  }
  function openConv(cid){const M=window.__btMon;if(!M)return;const cv=M.convs.filter(x=>x.id===cid)[0];if(!cv)return;const ids=cv.member_ids||[];const title=cv.type==='group'?('\u{1F465} '+(cv.name||'\u30B0\u30EB\u30FC\u30D7')+'\uFF08'+ids.length+'\u540D\uFF09'):ids.map(i=>M.names[i]||i).join(' \u21D4 ');const ms=M.msgs.filter(m=>m.conversation_id===cid).sort((a,b)=>(a.sent_at||a.created_at||0)-(b.sent_at||b.created_at||0));const ava=(uid)=>{const uu=(M.users||[]).filter(x=>x.id===uid)[0];return (uu&&uu.avatar_url)||'https://api.dicebear.com/7.x/thumbs/svg?seed='+encodeURIComponent(uid)};let h='<div class="bt-cm-head"><b>'+esc(title)+'</b><button id="btCmClose">\u9589\u3058\u308B</button></div><div class="bt-cm-msgs">';if(!ms.length)h+='<p class="bt-cm-empty">\u30E1\u30C3\u30BB\u30FC\u30B8\u306F\u307E\u3060\u3042\u308A\u307E\u305B\u3093</p>';ms.forEach(m=>{const left=cv.type==='group'||m.sender_id===ids[0];const name=M.names[m.sender_id]||m.sender_id;const t=(m.sent_at||m.created_at)?new Date(m.sent_at||m.created_at).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';let body='';if(m.type==='sticker'&&m.sticker_url)body='<img class="bt-cm-media" src="'+esc(m.sticker_url)+'">';else if(m.type==='image'&&m.media_data)body='<img class="bt-cm-media" src="'+esc(m.media_data)+'">';else if(m.type==='video'&&m.media_data)body='<video class="bt-cm-media" src="'+esc(m.media_data)+'" controls></video>';else if(m.type==='file'&&m.media_data)body='<a href="'+esc(m.media_data)+'" download="'+esc(m.file_name||'file')+'">\u{1F4CE} '+esc(m.file_name||'\u30D5\u30A1\u30A4\u30EB')+'</a>';else if(m.type==='call')body='<i>\u{1F4DE} \u901A\u8A71</i>';else body=esc(m.content||'');if(!body&&m.media_data)body='<img class="bt-cm-media" src="'+esc(m.media_data)+'">';h+='<div class="bt-cm-row '+(left?'':'bt-me')+'">'+(left?'<img class="bt-cm-ava" src="'+esc(ava(m.sender_id))+'">':'')+'<div class="bt-cm-col"><span class="bt-cm-name">'+esc(name)+'</span><span class="bt-cm-bubble">'+body+'</span><span class="bt-cm-time">'+esc(t)+'</span></div></div>'});h+='</div>';let mo=document.getElementById('btConvModal');if(mo)mo.remove();mo=document.createElement('div');mo.id='btConvModal';mo.innerHTML='<div class="bt-cm-card">'+h+'</div>';mo.addEventListener('click',e=>{if(e.target===mo)mo.remove()});document.body.appendChild(mo);document.getElementById('btCmClose').onclick=()=>mo.remove()}
if(localStorage.getItem('bluetalk_admin_token'))dashboard();else login();
  <\/script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
__name(adminPage, "adminPage");
__name2(adminPage, "adminPage");
__name22(adminPage, "adminPage");
var APP_ENHANCEMENTS = `<script>(function(){
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let keys='';let last=0;function adminTrigger(e){const now=Date.now();if(now-last>4000)keys='';last=now;keys+=(e.key||'');if(keys.length>40)keys=keys.slice(-40);if(keys.endsWith('d51-498go'))showAdminLogin()}
  function showAdminLogin(){location.href='/admin.html'}
  function applyBadges(){if(typeof allUsers==='undefined'||!allUsers.length)return;const byName=Object.fromEntries(allUsers.map(u=>[u.display_name,u]));document.querySelectorAll('.name,#profileName').forEach(el=>{if(el.dataset.btBadge)return;const u=byName[el.textContent.trim()];if(!u||(!u.verified&&!u.title&&!u.pro))return;el.dataset.btBadge='1';if(u.pro){const p=document.createElement('span');p.textContent='PRO';p.title='BlueTalkPro';p.style='display:inline-block;margin-left:5px;padding:1px 6px;border-radius:6px;background:#1877f2;color:#fff;font-size:9px;font-weight:900;letter-spacing:.5px;vertical-align:middle';el.appendChild(p)}if(u.verified){const v=document.createElement('span');v.textContent='\\u2713';v.title='BlueTalkPremium';v.style='display:inline-block;margin-left:5px;color:#d7a600;font-weight:900';el.appendChild(v)}if(u.title){const t=document.createElement('span');t.textContent=' '+u.title;t.style='margin-left:5px;color:#b8860b;font-weight:700';el.appendChild(t)}})}
  function bindAdminName(){const n=document.querySelector('#profileName');if(!n||n.dataset.btAdminClick)return;n.dataset.btAdminClick='1';n.style.cursor='pointer';n.title='\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC';n.onclick=()=>{if(localStorage.getItem('bluetalk_admin_token'))location.href='/admin.html';else showAdminLogin()}}
  function repairImages(){var fix=function(img){if(!img)return;var cur=img.src||'';if(cur.indexOf('/btx/voom/media/')>=0){if(img.dataset.btVoomStage==='done')return;if(img.dataset.btVoomStage!=='retry'){img.dataset.btVoomStage='retry';setTimeout(function(){if(img.dataset.btVoomStage==='retry')img.src=cur+(cur.indexOf('?')>=0?'&':'?')+'btimg=1'},600);return}img.dataset.btVoomStage='done';img.src='data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%20100%20100%27%3E%3Crect%20width%3D%27100%27%20height%3D%27100%27%20fill%3D%27%23e5e7eb%27%2F%3E%3Ccircle%20cx%3D%2768%27%20cy%3D%2730%27%20r%3D%279%27%20fill%3D%27%239ca3af%27%2F%3E%3Cpath%20d%3D%27M12%2082l26-32%2016%2018%2012-13%2022%2027z%27%20fill%3D%27%239ca3af%27%2F%3E%3C%2Fsvg%3E';return}if(img.dataset.btBroken)return;img.dataset.btBroken='1';img.src='https://api.dicebear.com/7.x/thumbs/svg?seed=bluetalk-fallback'};document.querySelectorAll('img').forEach(img=>{if(img.dataset.btFallback)return;img.dataset.btFallback='1';img.addEventListener('error',()=>fix(img));img.addEventListener('load',()=>{if(img.dataset.btVoomStage==='retry')img.dataset.btVoomStage=''})})}
  new MutationObserver(()=>{repairImages();applyBadges();bindAdminName()}).observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener('keydown',adminTrigger);
  document.addEventListener('DOMContentLoaded',()=>{repairImages();applyBadges();bindAdminName();if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})});
})();
<\/script>`;
var EARLY_THEME = `<script>try{var q=new URLSearchParams(location.search).get('theme');if(q==='dark'||q==='light')localStorage.setItem('bt_dark_mode',q==='dark'?'1':'0');if(localStorage.getItem('bt_dark_mode')===null)localStorage.setItem('bt_dark_mode','1');document.documentElement.setAttribute('data-bt-theme',localStorage.getItem('bt_dark_mode')==='1'?'dark':'light')}catch(e){}<\/script>`;
var DARK_CSS = `<style>
html[data-bt-theme="dark"]{--bt-bg:#05070c;--bt-white:#0e1421;--bt-text:#ffffff;--bt-text-light:#d5dee9;--bt-border:#42536a;--bt-bubble-me:#1a3a5f;--bt-bubble-other:#141d2b;--bt-primary-light:#1c3350;color-scheme:dark}
html[data-bt-theme="dark"] body,html[data-bt-theme="dark"] .app-shell{background:var(--bt-bg)!important;color:#fff!important}
html[data-bt-theme="dark"] .nav-rail,html[data-bt-theme="dark"] .list-panel,html[data-bt-theme="dark"] .main-panel,html[data-bt-theme="dark"] .chat-room{background:var(--bt-bg)!important;color:#fff!important}
html[data-bt-theme="dark"] button{background:#000!important;color:#fff!important;border:2px solid #fff!important;box-shadow:none!important;text-shadow:none!important}
html[data-bt-theme="dark"] button:hover{background:#1d1d1d!important;color:#fff!important}
html[data-bt-theme="dark"] button:disabled{opacity:.5}
html[data-bt-theme="dark"] .nav-rail .brand,html[data-bt-theme="dark"] .nav-item.active{background:#000!important;color:#fff!important;border:2px solid #fff!important;box-shadow:none!important}
html[data-bt-theme="dark"] .chat-header,html[data-bt-theme="dark"] .chat-input-bar,html[data-bt-theme="dark"] .profile-card,html[data-bt-theme="dark"] .panel-header{background:var(--bt-white)!important;color:#fff!important;border-color:var(--bt-border)!important}
html[data-bt-theme="dark"] input,html[data-bt-theme="dark"] textarea{background:#05070c!important;color:#fff!important;border:2px solid var(--bt-border)!important}
html[data-bt-theme="dark"] input::placeholder,html[data-bt-theme="dark"] textarea::placeholder{color:#8fa0b5!important}
html[data-bt-theme="dark"] .modal-backdrop{background:rgba(0,0,0,.78)!important}
html[data-bt-theme="dark"] .modal-box{background:var(--bt-white)!important;color:#fff!important;border:2px solid var(--bt-border)!important}
html[data-bt-theme="dark"] .msg-row .msg-bubble{background:var(--bt-bubble-other)!important;color:#fff!important}
html[data-bt-theme="dark"] .msg-row.me .msg-bubble{background:var(--bt-bubble-me)!important;color:#fff!important}
html[data-bt-theme="dark"] .msg-file,html[data-bt-theme="dark"] .msg-call-log,html[data-bt-theme="dark"] .msg-media{background:#10161f!important;color:#fff!important;border:2px solid var(--bt-border)!important}
html[data-bt-theme="dark"] .msg-meta,html[data-bt-theme="dark"] .msg-time{color:#d5dee9!important}
html[data-bt-theme="dark"] .name{color:#fff!important}
html[data-bt-theme="dark"] .chat-row .preview,html[data-bt-theme="dark"] .status,html[data-bt-theme="dark"] .uid,html[data-bt-theme="dark"] .hint,html[data-bt-theme="dark"] small,html[data-bt-theme="dark"] .empty-state,html[data-bt-theme="dark"] .call-status{color:#d5dee9!important}
html[data-bt-theme="dark"] .chat-row,html[data-bt-theme="dark"] .friend-row{background:transparent!important;color:#fff!important}
html[data-bt-theme="dark"] .chat-row:hover,html[data-bt-theme="dark"] .friend-row:hover{background:#111a27!important}
html[data-bt-theme="dark"] .chat-row.active{background:#16233a!important}
html[data-bt-theme="dark"] .call-overlay{background:rgba(4,7,12,.97)!important;color:#fff!important}
html[data-bt-theme="dark"] .incoming-call-toast{background:var(--bt-white)!important;color:#fff!important;border:2px solid var(--bt-border)!important}
html[data-bt-theme="dark"] #toastMsg,html[data-bt-theme="dark"] .toast{background:#10161f!important;color:#fff!important;border:2px solid var(--bt-border)!important}
html[data-bt-theme="dark"] .sticker-item,html[data-bt-theme="dark"] .sticker-card,html[data-bt-theme="dark"] .add-sticker-card{background:#10161f!important;color:#fff!important;border:2px solid var(--bt-border)!important;box-shadow:none!important}
html[data-bt-theme="dark"] .sticker-picker{background:var(--bt-white)!important;color:#fff!important}
html[data-bt-theme="dark"] .auth-page{background:var(--bt-bg)!important}
html[data-bt-theme="dark"] .auth-card{background:var(--bt-white)!important;color:#fff!important;border:2px solid var(--bt-border)!important;box-shadow:0 10px 40px #000a!important}
html[data-bt-theme="dark"] .auth-tabs button{color:#d5dee9!important}
html[data-bt-theme="dark"] .auth-tabs button.active{background:#000!important;color:#fff!important;border:2px solid #fff!important}
html[data-bt-theme="dark"] .close-x,html[data-bt-theme="dark"] .nav-item{color:#d5dee9!important}
html[data-bt-theme="dark"] .switch-slider{background:#42536a!important}
html[data-bt-theme="dark"] .chat-input-bar{position:relative;z-index:60;padding-bottom:calc(10px + env(safe-area-inset-bottom))!important}
html[data-bt-theme="dark"] .nav-rail,html[data-bt-theme="dark"] .app-shell nav{padding-bottom:env(safe-area-inset-bottom)!important}
html[data-bt-theme="dark"] .round-btn,html[data-bt-theme="dark"] .mini-btn{pointer-events:auto!important;touch-action:manipulation}
html[data-bt-theme="dark"] ::-webkit-scrollbar{width:8px;height:8px}
html[data-bt-theme="dark"] ::-webkit-scrollbar-thumb{background:#42536a;border-radius:8px}
html[data-bt-theme="dark"] ::-webkit-scrollbar-track{background:transparent}
</style>`;
var GLASS_CSS = `<style id="btGlass">
html{--g-accent:#4fa3ff;--g-accent2:#2f7cf6;--g-ink:#04101f;--g-bg:#050914;--g-text:#eef4ff;--g-sub:#8e9cae;--g-glass:rgba(30,44,70,.26);--g-glass2:rgba(20,32,54,.45);--g-line:rgba(255,255,255,.18);--g-hi:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(255,255,255,.04);--g-shadow:0 10px 30px rgba(0,0,0,.35);--g-blur:blur(22px) saturate(170%)}
html:not([data-bt-theme="dark"]){--g-bg:#e9f0fa;--g-text:#0f1c2e;--g-sub:#5d6f88;--g-glass:rgba(255,255,255,.55);--g-glass2:rgba(255,255,255,.7);--g-line:rgba(15,40,80,.12);--g-hi:inset 0 1px 0 rgba(255,255,255,.9),inset 0 -1px 0 rgba(255,255,255,.3);--g-shadow:0 10px 30px rgba(30,60,110,.14)}
html:is([data-bt-theme],:not([data-bt-theme])) body{background:radial-gradient(1100px 800px at 0% 0%,rgba(79,163,255,.55),transparent 65%),radial-gradient(700px 500px at 110% 20%,rgba(160,90,255,.45),transparent 60%),radial-gradient(1000px 700px at 30% 110%,rgba(40,210,190,.38),transparent 65%),var(--g-bg)!important;background-attachment:fixed!important;color:var(--g-text)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .app-shell,html:is([data-bt-theme],:not([data-bt-theme])) .main-panel,html:is([data-bt-theme],:not([data-bt-theme])) .chat-room,html:is([data-bt-theme],:not([data-bt-theme])) .list-panel,html:is([data-bt-theme],:not([data-bt-theme])) .auth-page{background:transparent!important}
html:is([data-bt-theme],:not([data-bt-theme])) .nav-rail,html:is([data-bt-theme],:not([data-bt-theme])) .list-panel,html:is([data-bt-theme],:not([data-bt-theme])) .chat-header,html:is([data-bt-theme],:not([data-bt-theme])) .chat-input-bar,html:is([data-bt-theme],:not([data-bt-theme])) .panel-header,html:is([data-bt-theme],:not([data-bt-theme])) .profile-card,html:is([data-bt-theme],:not([data-bt-theme])) .modal-box,html:is([data-bt-theme],:not([data-bt-theme])) .auth-card,html:is([data-bt-theme],:not([data-bt-theme])) .incoming-call-toast,html:is([data-bt-theme],:not([data-bt-theme])) .toast-msg,html:is([data-bt-theme],:not([data-bt-theme])) .sticker-picker,html:is([data-bt-theme],:not([data-bt-theme])) .add-sticker-card{background:var(--g-glass)!important;-webkit-backdrop-filter:var(--g-blur)!important;backdrop-filter:var(--g-blur)!important;border:1px solid var(--g-line)!important;box-shadow:var(--g-hi),var(--g-shadow)!important;color:var(--g-text)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .list-panel{border-width:0 1px 0 0!important;box-shadow:none!important}
html:is([data-bt-theme],:not([data-bt-theme])) .panel-header{border-width:0 0 1px 0!important;box-shadow:none!important;background:transparent!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
html:is([data-bt-theme],:not([data-bt-theme])) .chat-header{border-width:0 0 1px 0!important;border-radius:0!important}
html:is([data-bt-theme],:not([data-bt-theme])) .chat-input-bar{border-width:1px 0 0 0!important;border-radius:0!important}
html:is([data-bt-theme],:not([data-bt-theme])) .modal-box,html:is([data-bt-theme],:not([data-bt-theme])) .auth-card,html:is([data-bt-theme],:not([data-bt-theme])) .profile-card,html:is([data-bt-theme],:not([data-bt-theme])) .sticker-picker,html:is([data-bt-theme],:not([data-bt-theme])) .add-sticker-card{border-radius:24px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .incoming-call-toast{border-radius:22px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .toast-msg{border-radius:9999px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .modal-backdrop{background:rgba(3,8,18,.45)!important;-webkit-backdrop-filter:blur(6px)!important;backdrop-filter:blur(6px)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .search-box input,html:is([data-bt-theme],:not([data-bt-theme])) .chat-input-bar textarea,html:is([data-bt-theme],:not([data-bt-theme])) .auth-form input,html:is([data-bt-theme],:not([data-bt-theme])) .field input,html:is([data-bt-theme],:not([data-bt-theme])) .modal-box input,html:is([data-bt-theme],:not([data-bt-theme])) .modal-box textarea,html:is([data-bt-theme],:not([data-bt-theme])) input[type="text"],html:is([data-bt-theme],:not([data-bt-theme])) input[type="password"],html:is([data-bt-theme],:not([data-bt-theme])) input[type="search"]{background:var(--g-glass2)!important;color:var(--g-text)!important;border:1px solid var(--g-line)!important;border-radius:14px!important;box-shadow:inset 0 1px 2px rgba(0,0,0,.18)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .chat-input-bar textarea{border-radius:22px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .search-box input:focus,html:is([data-bt-theme],:not([data-bt-theme])) .chat-input-bar textarea:focus,html:is([data-bt-theme],:not([data-bt-theme])) input:focus{border-color:rgba(79,163,255,.7)!important;box-shadow:0 0 0 3px rgba(79,163,255,.22)!important;outline:none!important}
html:is([data-bt-theme],:not([data-bt-theme])) .chat-row,html:is([data-bt-theme],:not([data-bt-theme])) .friend-row{border-radius:16px!important;margin:2px 8px!important;border-left:0!important;transition:background .18s ease}
html:is([data-bt-theme],:not([data-bt-theme])) .chat-row:hover,html:is([data-bt-theme],:not([data-bt-theme])) .friend-row:hover{background:rgba(255,255,255,.06)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .chat-row.active{background:rgba(79,163,255,.16)!important;box-shadow:inset 0 0 0 1px rgba(79,163,255,.45)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .chat-row .info .preview,html:is([data-bt-theme],:not([data-bt-theme])) .chat-row .info .time,html:is([data-bt-theme],:not([data-bt-theme])) .friend-row .info .status,html:is([data-bt-theme],:not([data-bt-theme])) .msg-time,html:is([data-bt-theme],:not([data-bt-theme])) .section-label{color:var(--g-sub)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .msg-bubble{background:var(--g-glass)!important;-webkit-backdrop-filter:blur(14px) saturate(160%)!important;backdrop-filter:blur(14px) saturate(160%)!important;border:1px solid var(--g-line)!important;box-shadow:var(--g-hi)!important;color:var(--g-text)!important;border-radius:20px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .msg-row.me .msg-bubble{background:linear-gradient(180deg,#5cb0ff,#2f7cf6)!important;color:#fff!important;border-color:rgba(255,255,255,.18)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .msg-call-log{background:var(--g-glass)!important;border:1px solid var(--g-line)!important;border-radius:9999px!important;color:var(--g-sub)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .msg-file{background:var(--g-glass)!important;border:1px solid var(--g-line)!important;border-radius:16px!important;color:var(--g-text)!important}
html:is([data-bt-theme],:not([data-bt-theme])) button,html:is([data-bt-theme],:not([data-bt-theme])) .btn-secondary,html:is([data-bt-theme],:not([data-bt-theme])) .mini-btn,html:is([data-bt-theme],:not([data-bt-theme])) .icon-btn,html:is([data-bt-theme],:not([data-bt-theme])) .round-btn,html:is([data-bt-theme],:not([data-bt-theme])) .close-x{background:var(--g-glass2)!important;color:var(--g-text)!important;border:1px solid var(--g-line)!important;border-radius:12px!important;box-shadow:var(--g-hi)!important;-webkit-backdrop-filter:blur(12px)!important;backdrop-filter:blur(12px)!important;font-weight:700!important;text-shadow:none!important;transition:transform .12s ease,filter .15s ease,background .15s ease!important}
html:is([data-bt-theme],:not([data-bt-theme])) button:hover,html:is([data-bt-theme],:not([data-bt-theme])) .mini-btn:hover,html:is([data-bt-theme],:not([data-bt-theme])) .icon-btn:hover{filter:brightness(1.12)!important}
html:is([data-bt-theme],:not([data-bt-theme])) button:active,html:is([data-bt-theme],:not([data-bt-theme])) .round-btn:active,html:is([data-bt-theme],:not([data-bt-theme])) .mini-btn:active{transform:scale(.96)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .round-btn,html:is([data-bt-theme],:not([data-bt-theme])) .icon-btn,html:is([data-bt-theme],:not([data-bt-theme])) .close-x,html:is([data-bt-theme],:not([data-bt-theme])) .chat-header .actions button{border-radius:9999px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .btn-primary,html:is([data-bt-theme],:not([data-bt-theme])) .round-btn.send,html:is([data-bt-theme],:not([data-bt-theme])) #btLineImportBtn{background:linear-gradient(180deg,#6cc0ff,#2f7cf6)!important;color:#fff!important;border:1px solid rgba(255,255,255,.22)!important;border-radius:9999px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 18px rgba(47,124,246,.35)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .auth-tabs{background:var(--g-glass2)!important;border:1px solid var(--g-line)!important;border-radius:14px!important;padding:4px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .auth-tabs button{background:transparent!important;border:1px solid transparent!important;box-shadow:none!important;color:var(--g-sub)!important;border-radius:11px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .auth-tabs button.active{background:var(--g-accent)!important;color:var(--g-ink)!important;border-color:transparent!important;box-shadow:0 4px 14px rgba(79,163,255,.35)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .nav-rail .brand{background:linear-gradient(180deg,#6cc0ff,#2f7cf6)!important;color:#fff!important;border:1px solid rgba(255,255,255,.22)!important;border-radius:16px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .nav-item{background:transparent!important;border:1px solid transparent!important;box-shadow:none!important;color:var(--g-sub)!important;border-radius:14px!important}
html:is([data-bt-theme],:not([data-bt-theme])) .nav-item.active{background:rgba(79,163,255,.16)!important;border:1px solid rgba(79,163,255,.5)!important;color:#7fc0ff!important;box-shadow:none!important}
html:is([data-bt-theme],:not([data-bt-theme])) .mini-btn.danger,html:is([data-bt-theme],:not([data-bt-theme])) #rejectCallBtn,html:is([data-bt-theme],:not([data-bt-theme])) #endCallBtn,html:is([data-bt-theme],:not([data-bt-theme])) .reject{background:linear-gradient(180deg,#ff6b70,#e0353c)!important;color:#fff!important;border:1px solid rgba(255,255,255,.2)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 6px 18px rgba(224,53,60,.35)!important}
html:is([data-bt-theme],:not([data-bt-theme])) #acceptCallBtn{background:linear-gradient(180deg,#5fe07a,#22b04a)!important;color:#fff!important;border:1px solid rgba(255,255,255,.2)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 6px 18px rgba(34,176,74,.35)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .call-overlay{background:radial-gradient(600px 400px at 50% 0%,rgba(79,163,255,.25),transparent 70%),rgba(4,9,20,.82)!important;-webkit-backdrop-filter:blur(24px)!important;backdrop-filter:blur(24px)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .call-controls{background:var(--g-glass)!important;-webkit-backdrop-filter:var(--g-blur)!important;backdrop-filter:var(--g-blur)!important;border:1px solid var(--g-line)!important;border-radius:9999px!important;padding:10px 14px!important;box-shadow:var(--g-hi),var(--g-shadow)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .sticker-card,html:is([data-bt-theme],:not([data-bt-theme])) .sticker-grid img{border-radius:14px!important}
@media (max-width:760px){html .nav-rail{border-radius:22px 22px 0 0!important;border-width:1px 0 0 0!important}}
@media (prefers-reduced-transparency:reduce){html .nav-rail,html:is([data-bt-theme],:not([data-bt-theme])) .chat-header,html:is([data-bt-theme],:not([data-bt-theme])) .chat-input-bar,html:is([data-bt-theme],:not([data-bt-theme])) .modal-box,html:is([data-bt-theme],:not([data-bt-theme])) .msg-bubble{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}}
html:is([data-bt-theme],:not([data-bt-theme])) .nav-rail .me-avatar{flex-shrink:0!important;margin-bottom:calc(10px + env(safe-area-inset-bottom))!important;border:2px solid rgba(255,255,255,.35)!important;box-shadow:0 4px 14px rgba(0,0,0,.35)!important}
html:is([data-bt-theme],:not([data-bt-theme])) .chat-row .info .preview{color:#b4c2d6!important;font-size:13px!important}
html:not([data-bt-theme="dark"]) .chat-row .info .preview{color:#4a5c75!important}
html:is([data-bt-theme],:not([data-bt-theme])) .app-shell{height:100vh!important;height:100dvh!important}
html:is([data-bt-theme],:not([data-bt-theme])) .nav-rail .me-avatar{overflow:hidden!important;background:rgba(255,255,255,.12)!important;color:transparent!important;font-size:0!important}
</style>`;
var MESSAGE_SHIM = `<script>(function(){
  if(window.__btMsg)return;window.__btMsg=1;
  var CACHE={};
  function cid(){try{return window.activeConversationId||null}catch(e){return null}}
  function esc(v){try{return escapeHtml(v)}catch(e){return String(v==null?'':v)}}
  function render(node,m){
    if(!node||!node.isConnected||!m)return;
    var d=m.media_data||m.attachment_url||'',t=m.type||'';node.innerHTML='';
    if(t==='image'){var i=document.createElement('img');i.src=d;i.alt='\u753B\u50CF';i.addEventListener('click',function(){try{openMediaViewer('image',d)}catch(e){}});node.appendChild(i)}
    else if(t==='video'){var v=document.createElement('video');v.src=d;v.controls=true;v.setAttribute('playsinline','');v.style.maxWidth='240px';node.appendChild(v)}
    else if(t==='file'){var a=document.createElement('a');a.href=d;a.setAttribute('download',m.file_name||'file');a.textContent='\u{1F4CE} '+(m.file_name||'\u30D5\u30A1\u30A4\u30EB');node.appendChild(a)}
    else if(t==='sticker'){var g=document.createElement('img');g.src=m.sticker_url||'';g.alt='\u30B9\u30BF\u30F3\u30D7';g.style.width='120px';node.appendChild(g)}
  }
  function fill(){
    var ns=document.querySelectorAll('[data-btmedia]');
    for(var i=0;i<ns.length;i++){
      var n=ns[i],id=n.getAttribute('data-btmedia');if(!id)continue;n.removeAttribute('data-btmedia');
      if(CACHE[id]){render(n,CACHE[id]);continue}
      (function(node,mid){fetch('/tables/messages/'+encodeURIComponent(mid),{cache:'no-store'}).then(function(r){return r.json()}).then(function(m){CACHE[mid]=m;render(node,m)}).catch(function(){})})(n,id);
    }
  }
  function install(){
    try{
      if(typeof API==='object'&&API.listAll&&!API.__btW){
        var o=API.listAll;
        API.listAll=function(table,params){
          var p=params||{};
          if(table==='messages'){var c=cid();if(c){var q={};for(var k in params){q[k]=params[k]}q.bt_conv=c;q.bt_light='1';q.bt_tail='120';return o.call(this,table,q)}}
          return o.call(this,table,p);
        };
        API.__btW=1;
      }
      if(!window.__btH&&typeof API==='object'&&API.listAll){
  function hkey(c){return 'bt_hist_v1:'+c}
  function hget(c){try{var v=JSON.parse(localStorage.getItem(hkey(c))||'[]');return Array.isArray(v)?v:[]}catch(e){return[]}}
  function hmerge(c,arr){try{if(!c||!Array.isArray(arr)||!arr.length)return;var rows=hget(c);var seen={};rows.forEach(function(x){seen[x&&x.id]=1});var add=0;arr.forEach(function(m){if(m&&m.id&&!seen[m.id]){rows.push(m);add++}});if(!add)return;rows.sort(function(a,b){return (a.sent_at||a.created_at||0)-(b.sent_at||b.created_at||0)});var cut=rows.slice(-200);try{localStorage.setItem(hkey(c),JSON.stringify(cut))}catch(q){try{localStorage.setItem(hkey(c),JSON.stringify(cut.slice(-100)))}catch(q2){}}}catch(e){}}
  var o2=API.listAll;
  API.listAll=function(table,params){
    if(table!=='messages')return o2.call(this,table,params);
    var c=cid();if(!c)return o2.call(this,table,params);
    var rows=hget(c);
    var net=o2.call(this,table,params);
    var settled=false;
    var pn=net.then(function(v){settled=true;try{var d=v&&v.data;if(Array.isArray(d))hmerge(c,d)}catch(e){}return v});
    if(rows.length){
      if(!navigator.onLine)return new Promise(function(res){setTimeout(function(){res({data:rows,total:rows.length,page:1,limit:rows.length})},0)});
      var stale=new Promise(function(res){setTimeout(function(){if(!settled)res({data:rows,total:rows.length,page:1,limit:rows.length})},4000)});
      return Promise.race([pn,stale]);
    }
    return pn.catch(function(e){if(rows.length)return {data:rows,total:rows.length,page:1,limit:rows.length};throw e});
  };
  window.__btH=1;
}
if(typeof window.renderMessageHtml==='function'&&window.__btH&&!window.__btH2){
  var r2=window.renderMessageHtml,pend={},flushT=null;
  function hflush(){var snap=pend;pend={};flushT=null;for(var cc in snap)hmerge(cc,snap[cc])}
  window.renderMessageHtml=function(m){try{var cc=(m&&(m.conversation_id||cid()));if(cc&&m&&m.id){(pend[cc]=pend[cc]||[]).push(m);if(!flushT)flushT=setTimeout(hflush,900)}}catch(e){}return r2.apply(this,arguments)};
  window.__btH2=1;
}
if(typeof renderMessageHtml==='function'&&!window.__btR){
        var r=renderMessageHtml;
        window.renderMessageHtml=function(m){
          if(m&&m.bt_pending&&(m.type==='image'||m.type==='video'||m.type==='file'||(m.type==='sticker'&&!m.sticker_url))){
            var me=false;try{me=(ME&&m.sender_id===ME.id)}catch(e){}
            var sd=null;try{sd=userById(m.sender_id)}catch(e){}
            var av='';try{av=avatarFor(sd)}catch(e){}
            var tm=m.sent_at?new Date(m.sent_at).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'}):'';
            return '<div class="msg-row '+(me?'me':'')+'"><img class="avatar" src="'+esc(av)+'" alt=""><div class="msg-media bt-lazy" data-btmedia="'+esc(m.id)+'"></div><div class="msg-meta"><span class="msg-time">'+esc(tm)+'</span></div></div>';
          }
          return r.apply(this,arguments);
        };
        window.__btR=1;
      }
    }catch(e){}
    return !!(window.__btR);
  }
  var n=0,iv=setInterval(function(){n++;if(install()||n>40)clearInterval(iv)},300);install();
  try{new MutationObserver(function(){fill()}).observe(document.documentElement,{childList:true,subtree:true})}catch(e){}
  setInterval(fill,1200);
})();<\/script>`;
var MEDIA_SHIM = `<script>(function(){
  if(window.__btMediaShim)return;window.__btMediaShim=1;
  var raw=window.fetch.bind(window);
  var MAX_CHUNK=150000,IMAGE_CAP=30*1024*1024,SLICE=1536*1024;
  var KV_PART=8*1024*1024,MAX_SEND=900*1024*1024;
  var BIG={enabled:false,partSize:32*1024*1024,maxBytes:6*1024*1024*1024,kvPartBytes:KV_PART,maxFileBytes:MAX_SEND,maxTransferBytes:0,kvStorageBytes:0,ready:null};
  window.__btBig=BIG;
  BIG.lastAt=0;
  BIG.sync=async function(){
    if(BIG.lastAt&&Date.now()-BIG.lastAt<20000)return BIG;
    try{
      var r=await raw('/bt-big/config');var j=await r.json();
      if(j&&j.ok){
        BIG.enabled=!!j.enabled;
        BIG.partSize=Number(j.partSize)||BIG.partSize;
        BIG.maxBytes=Number(j.maxBytes)||BIG.maxBytes;
        if(Number(j.kvPartBytes)){BIG.kvPartBytes=Number(j.kvPartBytes);KV_PART=BIG.kvPartBytes}
        if(Number(j.maxFileBytes)){BIG.maxFileBytes=Number(j.maxFileBytes);MAX_SEND=BIG.maxFileBytes}
        BIG.maxTransferBytes=Number(j.maxTransferBytes)||0;
        if(Number(j.kvStorageBytes))BIG.kvStorageBytes=Number(j.kvStorageBytes);
        BIG.lastAt=Date.now();
      }
    }catch(e){}
    return BIG;
  };
  BIG.ready=(async function(){await BIG.sync();return BIG})();
  function isVideoFile(f){return Boolean(f)&&((f.type&&f.type.indexOf('video/')===0)||/\\.(mp4|mov|m4v|webm|mkv|avi|3gp|mts|m2ts)$/i.test(f.name||''))}
  function isImageFile(f){return Boolean(f)&&((f.type&&f.type.indexOf('image/')===0)||/\\.(png|jpe?g|gif|webp|bmp|heic|heif|avif)$/i.test(f.name||''))}
  async function uploadKVDataUrl(d){
    await BIG.sync();
    if(d.length>4*1024*1024){
      var blb=await (await raw(d)).blob();
      if(!blb||!blb.size)throw new Error('\u30E1\u30C7\u30A3\u30A2\u3092\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F');
      try{blb.name='upload.bin'}catch(e){}
      return await uploadKVFile(blb,null);
    }
    var id=(crypto.randomUUID?crypto.randomUUID():'m'+Date.now()+Math.random().toString(16).slice(2));
    var total=Math.ceil(d.length/MAX_CHUNK),mime=(d.slice(5,d.indexOf(';'))||'application/octet-stream');
    for(var i=0;i<total;i++){var r=await raw('/bt-media/'+id+'/'+i,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:d.slice(i*MAX_CHUNK,(i+1)*MAX_CHUNK)})});if(!r.ok)throw new Error('chunk failed')}
    var c=await raw('/bt-media/'+id+'/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({totalChunks:total,mimeType:mime})});
    if(!c.ok)throw new Error('complete failed');
    return '/bt-media/'+id;
  };
  function b64buf(buf){
    var u=new Uint8Array(buf),s='',STEP=0x8000;
    for(var i=0;i<u.length;i+=STEP){s+=String.fromCharCode.apply(null,u.subarray(i,i+STEP))}
    return btoa(s);
  }
  async function uploadKVFile(file,onprog){
    var id=(crypto.randomUUID?crypto.randomUUID():'v'+Date.now()+Math.random().toString(16).slice(2));
    var PART=KV_PART,mime=file.type||'application/octet-stream';
    var total=Math.max(1,Math.ceil(file.size/PART)),sent=0;
    if(onprog)onprog(0);
    for(var i=1;i<=total;i++){
      var blob=file.slice((i-1)*PART,Math.min(i*PART,file.size));
      var ok=false,err=null;
      for(var a=0;a<4&&!ok;a++){
        try{
          var r=await raw('/bt-media/'+id+'/'+(i-1),{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:blob});
          if(r.ok){ok=true}
          else{err=new Error('part '+i+' HTTP '+r.status);if(r.status===413||r.status===507||r.status===400||r.status===401||r.status===403){break}await new Promise(function(z){setTimeout(z,600*(a+1))})}
        }catch(e){err=e;await new Promise(function(z){setTimeout(z,600*(a+1))})}
      }
      if(!ok){btProgEnd();throw err||new Error('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
      sent+=blob.size;
      if(onprog)onprog(Math.min(99,Math.round(100*sent/Math.max(1,file.size))));
    }
    var c=await raw('/bt-media/'+id+'/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({totalChunks:total,mimeType:mime,sizeBytes:file.size,chunkBytes:PART,encoding:'binary'})});
    if(!c.ok){btProgEnd();throw new Error('\u5B8C\u4E86\u51E6\u7406\u306B\u5931\u6557\u3057\u307E\u3057\u305F (HTTP '+c.status+')')}
    return '/bt-media/'+id;
  };
  // \u2500\u2500 \u5927\u5BB9\u91CF\uFF088K\u52D5\u753B\u306A\u3069\uFF09\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9: R2 \u30DE\u30EB\u30C1\u30D1\u30FC\u30C8 \u2500\u2500
  function btProg(label,pct,sub){
    try{
      var el=document.getElementById('__btBigBar');
      if(!el){
        el=document.createElement('div');el.id='__btBigBar';
        el.style.cssText='position:fixed;left:10px;right:10px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:99998;background:#0d1626;color:#fff;border-radius:14px;padding:10px 13px;font:600 13px/1.45 system-ui,-apple-system,sans-serif;box-shadow:0 12px 34px rgba(0,0,0,.42)';
        el.innerHTML='<div style="display:flex;justify-content:space-between;gap:10px"><span data-lbl></span><span data-pct></span></div><div style="height:6px;background:#26374f;border-radius:4px;margin-top:8px;overflow:hidden"><div data-bar style="height:100%;width:0%;background:#1877f2;transition:width .2s"></div></div><div data-sub style="opacity:.72;font-weight:500;font-size:11.5px;margin-top:6px"></div>';
        document.body.appendChild(el);
      }
      el.querySelector('[data-lbl]').textContent=label||'';
      el.querySelector('[data-pct]').textContent=pct>0?pct+'%':'';
      el.querySelector('[data-bar]').style.width=Math.max(0,Math.min(100,pct||0))+'%';
      el.querySelector('[data-sub]').textContent=sub||'';
    }catch(e){}
  }
  function btProgEnd(){try{var el=document.getElementById('__btBigBar');if(el)el.remove()}catch(e){}}
  function mb(n){return (n/1048576).toFixed(1)+'MB'}
  async function btUploadBig(file,onprog){
    var id=(crypto.randomUUID?crypto.randomUUID():'b'+Date.now()+Math.random().toString(16).slice(2));
    var mime=file.type||'application/octet-stream';
    var r0=await raw('/bt-big/'+id+'/init',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mimeType:mime,name:file.name||'',sizeBytes:file.size})});
    if(!r0.ok)throw new Error('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u958B\u59CB\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F (HTTP '+r0.status+')');
    var j0=await r0.json();
    var uploadId=j0.uploadId;
    var PART=Math.max(5*1024*1024,Number(j0.partSize)||BIG.partSize);
    var total=Math.max(1,Math.ceil(file.size/PART));
    var parts=[],sent=0,t0=Date.now();
    btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u6E96\u5099\u4E2D',0,'0% \u30FB '+mb(file.size)+' \u306E\u52D5\u753B');
    for(var i=1;i<=total;i++){
      var blob=file.slice((i-1)*PART,Math.min(i*PART,file.size));
      var ok=false,err=null;
      for(var a=0;a<4&&!ok;a++){
        try{
          var r=await raw('/bt-big/'+id+'/part/'+i+'?u='+encodeURIComponent(uploadId),{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:blob});
          if(r.ok){var pj=await r.json();parts.push({partNumber:i,etag:pj.etag});ok=true;}
          else{err=new Error('part '+i+' HTTP '+r.status);await new Promise(function(z){setTimeout(z,700*(a+1))});}
        }catch(e){err=e;await new Promise(function(z){setTimeout(z,700*(a+1))});}
      }
      if(!ok){
        try{await raw('/bt-big/'+id+'/abort',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uploadId:uploadId})})}catch(e){}
        btProgEnd();
        throw err||new Error('part '+i+' \u306E\u9001\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F');
      }
      sent+=blob.size;
      var pct=Math.min(100,Math.round(100*sent/file.size));
      var spd=sent/Math.max(0.5,(Date.now()-t0)/1000);
      btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E2D',pct,mb(sent)+' / '+mb(file.size)+' \u30FB '+(spd/1048576).toFixed(1)+'MB/s \u30FB \u6B8B\u308A\u7D04'+Math.max(1,Math.round((file.size-sent)/Math.max(1,spd)))+'\u79D2');
      if(onprog)onprog(pct);
    }
    var r1=await raw('/bt-big/'+id+'/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uploadId:uploadId,parts:parts,sizeBytes:file.size})});
    if(!r1.ok){btProgEnd();throw new Error('\u5B8C\u4E86\u51E6\u7406\u306B\u5931\u6557\u3057\u307E\u3057\u305F (HTTP '+r1.status+')')}
    btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u5B8C\u4E86',100,'\u9001\u4FE1\u3092\u78BA\u5B9A\u3057\u3066\u3044\u307E\u3059...');
    setTimeout(btProgEnd,1200);
    return '/bt-big/'+id;
  }
  window.__btUploadFileSlices=async function(file,onprog){
    await BIG.sync();
    if(BIG.enabled&&file.size>24*1024*1024)return await btUploadBig(file,onprog);
    return await uploadKVFile(file,onprog);
  };
  window.__btUploadDataUrl=async function(d){
    await BIG.sync();
    if(BIG.enabled&&d.length>24*1024*1024){
      var blob=await (await raw(d)).blob();
      if(!blob||!blob.size)throw new Error('\u30E1\u30C7\u30A3\u30A2\u3092\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F');
      return await btUploadBig(blob,null);
    }
    return await uploadKVDataUrl(d);
  };
  // \u2500\u2500 \u7AEF\u672B\u5185\u5727\u7E2E\uFF08\u4E0A\u9650\u3092\u8D85\u3048\u308B 8K \u52D5\u753B\u306A\u3069\u3092 1080p/720p \u306B\u843D\u3068\u3059\uFF09\u2500\u2500
  function fmtMB(n){n=Number(n)||0;return (n/1048576).toFixed(n<10485760?1:0)+'MB'}
  async function btVideoDuration(file){
    return new Promise(function(res){
      var u=null,v=null,fin=false;
      function done(x){if(fin)return;fin=true;try{URL.revokeObjectURL(u)}catch(e){}res(x||0)}
      try{
        u=URL.createObjectURL(file);v=document.createElement('video');v.preload='metadata';v.muted=true;v.src=u;
        v.onloadedmetadata=function(){done(v.duration)};
        v.onerror=function(){done(0)};
        setTimeout(function(){done(0)},8000);
      }catch(e){done(0)}
    });
  }
  async function btDownscale(file,maxHeight,onprog){
    var objectUrl=URL.createObjectURL(file),ac=null,stream=null,rec=null;
    try{
      var v=document.createElement('video');
      v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';v.volume=1;v.muted=false;v.src=objectUrl;
      await new Promise(function(res,rej){
        var t=setTimeout(function(){rej(new Error('\u52D5\u753B\u306E\u8AAD\u307F\u8FBC\u307F\u304C\u30BF\u30A4\u30E0\u30A2\u30A6\u30C8\u3057\u307E\u3057\u305F'))},20000);
        v.onloadedmetadata=function(){clearTimeout(t);res()};
        v.onerror=function(){clearTimeout(t);rej(new Error('\u3053\u306E\u5F62\u5F0F\u306E\u52D5\u753B\u306F\u5727\u7E2E\u3067\u304D\u307E\u305B\u3093'))};
      });
      var sw=v.videoWidth||0,sh=v.videoHeight||0;
      if(!sw||!sh)throw new Error('\u52D5\u753B\u306E\u89E3\u50CF\u5EA6\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F');
      var sc=Math.min(1,maxHeight/sh);
      var w=Math.max(2,Math.round(sw*sc/2)*2),h=Math.max(2,Math.round(sh*sc/2)*2);
      var cv=document.createElement('canvas');cv.width=w;cv.height=h;
      var ctx=cv.getContext('2d');
      stream=cv.captureStream(30);
      try{
        var AC=window.AudioContext||window.webkitAudioContext;
        if(AC){
          ac=new AC();try{ac.resume()}catch(e){};
          var srcNode=ac.createMediaElementSource(v);
          var dst=ac.createMediaStreamDestination();
          var g=ac.createGain();g.gain.value=0;
          srcNode.connect(g);g.connect(ac.destination);
          srcNode.connect(dst);
          dst.stream.getAudioTracks().forEach(function(t){stream.addTrack(t)});
        }
      }catch(e){ac=null}
      var mime='video/webm';
      try{
        if(MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus'))mime='video/webm;codecs=vp9,opus';
        else if(MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus'))mime='video/webm;codecs=vp8,opus';
        else if(MediaRecorder.isTypeSupported('video/mp4'))mime='video/mp4';
      }catch(e){}
      var bps=h>=1080?6000000:(h>=720?3000000:1500000);
      rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:bps,audioBitsPerSecond:96000});
      var chunks=[];rec.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data)};
      var stopped=new Promise(function(res){rec.onstop=res});
      var dur=v.duration||0;
      if(!isFinite(dur)||dur<=0)throw new Error('\u52D5\u753B\u306E\u9577\u3055\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u3053\u306E\u52D5\u753B\u306F\u5727\u7E2E\u3067\u304D\u307E\u305B\u3093');
      rec.start(2000);
      try{await v.play()}catch(e){
        try{v.muted=true;await v.play()}catch(e2){throw new Error('\u518D\u751F\u3092\u958B\u59CB\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u3082\u3046\u4E00\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044')}
      }
      var stall=null,lastT=-1,lastMove=Date.now();
      if(onprog)onprog(1);
      var wd=setInterval(function(){
        var t=v.currentTime||0;
        if(t>lastT+0.05){lastT=t;lastMove=Date.now();return}
        var el=Date.now()-lastMove;
        if(document.hidden&&el>15000)stall=new Error('\u30A2\u30D7\u30EA\u304C\u80CC\u9762\u306B\u306A\u3063\u305F\u305F\u3081\u5727\u7E2E\u3092\u7D99\u7D9A\u3067\u304D\u307E\u305B\u3093\u3002\u753B\u9762\u3092\u958B\u3044\u305F\u307E\u307E\u304A\u8A66\u3057\u304F\u3060\u3055\u3044');
        else if(el>25000)stall=new Error('\u52D5\u753B\u306E\u518D\u751F\u304C\u6B62\u307E\u308A\u307E\u3057\u305F\u3002\u3053\u306E\u7AEF\u672B\u3067\u306F\u5727\u7E2E\u3092\u7D99\u7D9A\u3067\u304D\u307E\u305B\u3093');
      },1000);
      await new Promise(function(res){
        var fin=false;
        function done(){if(fin)return;fin=true;clearInterval(wd);clearInterval(iv);res()}
        v.onended=done;
        function draw(){
          try{ctx.drawImage(v,0,0,w,h)}catch(e){}
          if(onprog)onprog(Math.max(1,Math.min(99,Math.round(100*(v.currentTime||0)/Math.max(1,dur)))));
        }
        function tick(){draw();if(stall||v.ended)return done();requestAnimationFrame(tick)}
        var iv=setInterval(function(){draw();if(stall)return done();if(v.ended||v.currentTime>=dur-0.03)return done()},200);
        tick();
        setTimeout(done,((dur||900)+120)*1000);
      });
      if(stall)throw stall;
      try{rec.stop()}catch(e){}
      await Promise.race([stopped,new Promise(function(r){setTimeout(r,15000)})]);
      if(!chunks.length)throw new Error('\u5727\u7E2E\u7D50\u679C\u304C\u7A7A\u3067\u3057\u305F');
      var out=new Blob(chunks,{type:mime.indexOf('mp4')>=0?'video/mp4':'video/webm'});
      try{out.name=String(file.name||'video').replace(/\\.[^.]+$/,'')+(mime.indexOf('mp4')>=0?'.mp4':'.webm')}catch(e){}
      return out;
    }finally{
      try{if(rec&&rec.state!=='inactive')rec.stop()}catch(e){}
      try{if(stream)stream.getTracks().forEach(function(t){t.stop()})}catch(e){}
      if(ac){try{ac.close()}catch(e){}}
      try{URL.revokeObjectURL(objectUrl)}catch(e){}
    }
  }
  async function btCompressPrompt(file,label){
    await BIG.sync();
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){
      toast(label+'\u304C\u5927\u304D\u3059\u304E\u307E\u3059\uFF08'+fmtMB(file.size)+'\uFF0F\u4E0A\u9650'+fmtMB(MAX_SEND)+'\uFF09\u3002\u3053\u306E\u7AEF\u672B\u3067\u306F\u5727\u7E2E\u3067\u304D\u307E\u305B\u3093');
      return null;
    }
    var dur=await btVideoDuration(file);
    if(!dur||dur<=0||!isFinite(dur)){
      toast(label+'\u304C\u5927\u304D\u3059\u304E\u307E\u3059\uFF08'+fmtMB(file.size)+'\uFF0F\u4E0A\u9650'+fmtMB(MAX_SEND)+'\uFF09');
      return null;
    }
    var target=dur*6000000/8>MAX_SEND*0.9?720:1080;
    var est=dur*(target>=1080?6000000:3000000)/8;
    var mins=Math.ceil(dur/60);
    var ok=window.confirm(label+'\u304C\u5927\u304D\u3059\u304E\u307E\u3059\uFF08'+fmtMB(file.size)+'\uFF0F\u4E0A\u9650'+fmtMB(MAX_SEND)+'\uFF09\u3002\\n\\n\u7AEF\u672B\u5185\u3067'+target+'p\u306B\u5727\u7E2E\u3057\u3066\u304B\u3089\u9001\u4FE1\u3057\u307E\u3059\u3002\\n\u30FB\u63A8\u5B9A\u30B5\u30A4\u30BA: \u7D04'+fmtMB(est)+'\\n\u30FB\u6240\u8981\u6642\u9593: \u52D5\u753B\u3068\u540C\u3058\u9577\u3055\uFF08\u7D04'+mins+'\u5206\uFF09\\n\\n\u3053\u306E\u307E\u307E\u5727\u7E2E\u3092\u958B\u59CB\u3057\u307E\u3059\u304B\uFF1F\\n\uFF08\u300C\u30AD\u30E3\u30F3\u30BB\u30EB\u300D\u3067\u9001\u4FE1\u3092\u4E2D\u6B62\u3057\u307E\u3059\uFF09');
    if(!ok){toast('\u9001\u4FE1\u3092\u4E2D\u6B62\u3057\u307E\u3057\u305F');return null}
    btProg('\u5727\u7E2E\u4E2D',0,'\u52D5\u753B\u3068\u540C\u3058\u9577\u3055\u306E\u6642\u9593\u304C\u304B\u304B\u308A\u307E\u3059\uFF08\u7D04'+mins+'\u5206\uFF09\u30FB\u753B\u9762\u3092\u958B\u3044\u305F\u307E\u307E\u304A\u5F85\u3061\u304F\u3060\u3055\u3044');
    var out=null;
    try{out=await btDownscale(file,target,function(p){btProg('\u5727\u7E2E\u4E2D',p,'\u3053\u306E\u307E\u307E\u304A\u5F85\u3061\u304F\u3060\u3055\u3044\uFF08\u7D04'+mins+'\u5206\uFF09')})}
    catch(e){btProgEnd();toast('\u5727\u7E2E\u306B\u5931\u6557\u3057\u307E\u3057\u305F: '+(e&&e.message?e.message:''));return null}
    btProgEnd();
    if(!out||!out.size){toast('\u5727\u7E2E\u306B\u5931\u6557\u3057\u307E\u3057\u305F');return null}
    if(out.size>MAX_SEND){toast('\u5727\u7E2E\u5F8C\u3082\u4E0A\u9650\u3092\u8D85\u3048\u3066\u3044\u307E\u3059\uFF08'+fmtMB(out.size)+'\uFF0F\u4E0A\u9650'+fmtMB(MAX_SEND)+'\uFF09\u3002\u52D5\u753B\u3092\u77ED\u304F\u3057\u3066\u304A\u8A66\u3057\u304F\u3060\u3055\u3044');return null}
    toast('\u5727\u7E2E\u3057\u307E\u3057\u305F: '+fmtMB(file.size)+' \u2192 '+fmtMB(out.size));
    return out;
  }
  // \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550 \u5206\u5272\u8EE2\u9001\uFF08\u4E0A\u9650\u8D85\u904E\u30D5\u30A1\u30A4\u30EB\uFF09: \u9001\u4FE1\uFF1D\u5206\u5272 / \u53D7\u4FE1\uFF1D\u81EA\u52D5\u7D50\u5408 \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550
  var XFER={byPart:{},list:{}};
  window.__btXfer=XFER;
  function xesc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function xferId(){return 'tx'+(crypto.randomUUID?crypto.randomUUID().replace(/-/g,''):Date.now().toString(36)+Math.random().toString(36).slice(2))}
  function btCompressible(mime){mime=String(mime||'').toLowerCase();if(!mime)return true;return mime.indexOf('text/')===0||/(json|xml|csv|log|svg|bmp|tiff|wav|plain|pdf|rtf|sql|yaml|sh|js)/.test(mime)}
  function btTrustedGz(){try{return 'CompressionStream' in window&&'DecompressionStream' in window}catch(e){return false}}
  function xferIndex(payload){
    try{
      var rows=(payload&&payload.data)?payload.data:(Array.isArray(payload)?payload:[]);
      for(var i=0;i<rows.length;i++){var r=rows[i];if(r&&r.bt_transfer&&r.bt_transfer.tid)xferRegister(r.bt_transfer)}
    }catch(e){}
  }
  function xferRegister(t){
    try{
      if(!t||!t.tid||!t.parts||!t.parts.length)return null;
      if(XFER.list[t.tid])return XFER.list[t.tid];
      XFER.list[t.tid]=t;
      t.parts.forEach(function(p){if(p&&p.u){var m=/^\\/bt-media\\/([A-Za-z0-9-]+)$/.exec(p.u);if(m)XFER.byPart[m[1]]=t}});
      xferNotify(t);
      return t;
    }catch(e){return null}
  }
  function xferNotify(t){
    try{
      if(t.__done||document.getElementById('__btXF'+t.tid))return;
      var nParts=t.parts.length,total=Number(t.size||0);
      var d=document.createElement('div');
      d.id='__btXF'+t.tid;
      d.style.cssText='position:fixed;left:10px;right:10px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:99996;background:#0d1626;color:#fff;border-radius:14px;padding:11px 13px;font:600 13px/1.45 system-ui,-apple-system,sans-serif;box-shadow:0 12px 34px rgba(0,0,0,.42);display:flex;gap:10px;align-items:center';
      d.innerHTML='<div style="flex:1;min-width:0"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">\u{1F4E6} '+xesc(t.name||'\u30D5\u30A1\u30A4\u30EB')+'</div><div style="opacity:.72;font-weight:500;font-size:11.5px;margin-top:2px">'+(nParts>1?('\u5206\u5272 '+nParts+'\u30D1\u30FC\u30C8 \u30FB '):'')+fmtMB(total)+(t.zip?'\uFF08\u5727\u7E2E\u6E08\u307F\uFF09':'')+'</div><div style="height:6px;background:#26374f;border-radius:4px;margin-top:7px;overflow:hidden"><div data-xb style="height:100%;width:0%;background:#1877f2;transition:width .2s"></div></div><div data-xs style="opacity:.72;font-weight:500;font-size:11.5px;margin-top:5px">\u30BF\u30C3\u30D7\u3067\u7D50\u5408\u3057\u30011\u3064\u306E\u30D5\u30A1\u30A4\u30EB\u3068\u3057\u3066\u4FDD\u5B58\u3067\u304D\u307E\u3059</div></div><button data-xsave style="border:0;border-radius:10px;padding:11px 15px;background:#1877f2;color:#fff;font-weight:700">\u4FDD\u5B58</button><button data-xclose style="border:0;border-radius:10px;padding:11px 12px;background:#26374f;color:#fff;font-weight:700">\xD7</button>';
      document.body.appendChild(d);
      var go=d.querySelector('[data-xsave]'),cl=d.querySelector('[data-xclose]'),xb=d.querySelector('[data-xb]'),xs=d.querySelector('[data-xs]');
      cl.onclick=function(){d.remove()};
      go.onclick=async function(){
        if(go.disabled)return;
        go.disabled=true;go.textContent='\u53D7\u4FE1\u4E2D...';
        try{
          var r=await btJoinDownload(t,function(p,msg){xb.style.width=Math.max(0,Math.min(100,p||0))+'%';if(msg)xs.textContent=msg});
          if(r==='aborted'){xs.textContent='\u4E2D\u6B62\u3057\u307E\u3057\u305F';go.disabled=false;go.textContent='\u4FDD\u5B58';return}
          t.__done=1;d.remove();toast('\u4FDD\u5B58\u3057\u307E\u3057\u305F: '+(t.name||'\u30D5\u30A1\u30A4\u30EB'));
        }catch(e){xs.textContent='\u5931\u6557: '+(e&&e.message?e.message:'');go.disabled=false;go.textContent='\u518D\u8A66\u884C'}
      };
    }catch(e){}
  }
  async function btJoinDownload(t,onp){
    var mt=t.parts.reduce(function(a,p){return a+Number(p.c||p.s||0)},0)||Number(t.size||0);
    var fh=null,w=null,bufs=[],got=0;
    if(window.showSaveFilePicker){
      try{fh=await window.showSaveFilePicker({suggestedName:String(t.name||'file')})}
      catch(e){if(e&&(e.name==='AbortError'||e.name==='NotAllowedError'||e.name==='SecurityError'))return 'aborted'}
    }
    if(fh){try{w=await fh.createWritable()}catch(e){w=null;fh=null}}
    try{
      for(var i=0;i<t.parts.length;i++){
        var p=t.parts[i];
        if(onp)onp(100*got/Math.max(1,mt),'\u30D1\u30FC\u30C8 '+(i+1)+'/'+t.parts.length+' \u3092\u53D7\u4FE1\u3057\u3066\u3044\u307E\u3059');
        var resp=await raw(p.u);
        if(!resp.ok)throw new Error('\u30D1\u30FC\u30C8 '+(i+1)+' \u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F (HTTP '+resp.status+')');
        var rs=resp.body;
        if(p.e==='gzip'){
          if(!btTrustedGz())throw new Error('\u3053\u306E\u7AEF\u672B\u306F\u89E3\u51CD\uFF08gzip\uFF09\u306B\u5BFE\u5FDC\u3057\u3066\u3044\u307E\u305B\u3093');
          rs=rs.pipeThrough(new DecompressionStream('gzip'));
        }
        var rd=rs.getReader();
        for(;;){
          var st=await rd.read();
          if(st.done)break;
          var v=st.value;
          if(w)await w.write(v);else bufs.push(v);
          got+=v.length;
          if(onp)onp(100*got/Math.max(1,mt),fmtMB(got)+' / '+fmtMB(mt));
        }
      }
    }catch(e){
      try{if(w)await w.abort()}catch(e2){}
      throw e;
    }
    if(w){await w.close()}
    else{
      var blob=new Blob(bufs,{type:t.mime||'application/octet-stream'});
      bufs.length=0;
      var a=document.createElement('a'),u=URL.createObjectURL(blob);
      a.href=u;a.download=String(t.name||'file');
      document.body.appendChild(a);a.click();
      setTimeout(function(){try{URL.revokeObjectURL(u)}catch(e){}a.remove()},60000);
    }
    if(Number(t.size)>0&&got!==Number(t.size))throw new Error('\u30B5\u30A4\u30BA\u304C\u4E00\u81F4\u3057\u307E\u305B\u3093\uFF08\u53D7\u4FE1'+got+' / \u5143'+Number(t.size)+'\uFF09');
    return 'ok';
  }
  async function btUploadObject(blob,onprog){
    await BIG.sync();
    if(BIG.enabled&&blob.size>24*1024*1024)return await btUploadBig(blob,onprog);
    return await uploadKVFile(blob,onprog);
  }
  async function btSendTransfer(file,onp){
    await BIG.sync();
    var PART_MAX=Math.max(8*1024*1024,Math.floor(MAX_SEND*0.98));
    var nparts=Math.max(1,Math.ceil(file.size/PART_MAX));
    if(BIG.maxTransferBytes>0&&file.size>BIG.maxTransferBytes){
      var go=window.confirm('\u5408\u8A08 '+fmtMB(file.size)+' \u306F\u3001\u3053\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u306E\u4FDD\u5B58\u67A0\uFF08'+fmtMB(BIG.maxTransferBytes)+'\uFF09\u3092\u8D85\u3048\u307E\u3059\u3002\\n\u4FDD\u5B58\u67A0\u3092\u8D85\u3048\u308B\u3068\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u304C\u9014\u4E2D\u3067\u5931\u6557\u3057\u307E\u3059\u3002\u7D9A\u3051\u307E\u3059\u304B\uFF1F');
      if(!go)return null;
    }
    var kvRemain=0;
    if(!BIG.enabled){
      try{var ru=await raw('/bt-big/config?usage=1');var ju=await ru.json();if(ju&&ju.ok&&Number(ju.remainingBytes)>=0)kvRemain=Number(ju.remainingBytes)}catch(e){}
      var cap=Number(BIG.kvStorageBytes)||0;
      var free=kvRemain>0?kvRemain:cap;
      if(free>0&&file.size>free*0.95){btProgEnd();toast('\u3053\u306E\u30D5\u30A1\u30A4\u30EB\u306F\u5206\u5272\u3057\u3066\u3082\u4FDD\u5B58\u3067\u304D\u307E\u305B\u3093\uFF08\u5408\u8A08 '+fmtMB(file.size)+' \uFF0F \u4FDD\u5B58\u3067\u304D\u308B\u6B8B\u308A\u7D04 '+fmtMB(free)+'\uFF09\u3002\u5727\u7E2E\u3057\u3066\u9001\u308B\u304B\u3001\u30B5\u30FC\u30D0\u30FC\u5074\u3067R2\uFF08\u5927\u5BB9\u91CF\u30B9\u30C8\u30EC\u30FC\u30B8\uFF09\u3092\u6709\u52B9\u306B\u3057\u3066\u304F\u3060\u3055\u3044');return null}
    }
    if(onp)onp(0,'\u9001\u4FE1\u306E\u6E96\u5099\u3092\u3057\u3066\u3044\u307E\u3059...');
    var tid=xferId(),parts=[];
    for(var i=0;i<nparts;i++){
      var blob=file.slice(i*PART_MAX,Math.min((i+1)*PART_MAX,file.size));
      var enc='',payload=blob;
      if(btCompressible(file.type)&&blob.size<=384*1024*1024&&btTrustedGz()){
        try{
          if(onp)onp(Math.round(100*i/nparts),'\u30D1\u30FC\u30C8 '+(i+1)+'/'+nparts+' \u3092\u5727\u7E2E\u4E2D...');
          var gz=await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
          if(gz&&gz.size&&gz.size<blob.size*0.95){payload=gz;enc='gzip'}
        }catch(e){enc='';payload=blob}
      }
      var url=await btUploadObject(payload,function(pr){if(onp)onp(Math.min(99,Math.round(100*(i+pr/100)/nparts)),'\u30D1\u30FC\u30C8 '+(i+1)+'/'+nparts+' \u3092\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E2D '+pr+'%')});
      parts.push({i:i,u:url,s:blob.size,c:payload.size,e:enc});
    }
    if(onp)onp(100,'\u9001\u4FE1\u3092\u78BA\u5B9A\u3057\u3066\u3044\u307E\u3059...');
    return {tid:tid,name:String(file.name||'file'),size:Number(file.size||0),mime:file.type||'application/octet-stream',parts:parts,zip:parts.some(function(p){return p.e==='gzip'}),created_at:Date.now()};
  }
  async function btSendBigFile(file,onp){
    var t=await btSendTransfer(file,onp);
    if(!t){btProgEnd();return null}
    var first=(t.parts[0]&&t.parts[0].u)||'';
    await sendMessage({type:'file',media_data:first,file_name:t.name,bt_transfer:t});
    xferRegister(t);
    // \u30A2\u30D7\u30EA\u5074\u304C\u8FFD\u52A0\u30D5\u30A3\u30FC\u30EB\u30C9\u3092\u843D\u3068\u3057\u305F\u5834\u5408\u306B\u5099\u3048\u3001\u30DE\u30CB\u30D5\u30A7\u30B9\u30C8\u4FDD\u5B58\u3092\u78BA\u8A8D\u3057\u3066\u88DC\u5B8C\u3059\u308B
    try{
      var cid=(typeof activeConversationId!=='undefined')?activeConversationId:'';
      if(cid){
        var r=await raw('/tables/messages?bt_conv='+encodeURIComponent(cid)+'&limit=20');
        var j=await r.json();
        var rows=(j&&j.data)?j.data:[];
        var found=rows.some(function(x){return x&&x.bt_transfer&&x.bt_transfer.tid===t.tid});
        if(!found){
          await raw('/tables/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
            conversation_id:cid,sender_id:myId(),type:'file',content:'',media_data:first,file_name:t.name,bt_transfer:t,sent_at:Date.now(),created_at:Date.now()
          })});
        }
      }
    }catch(e){}
    btProgEnd();
    toast('\u9001\u4FE1\u3057\u307E\u3057\u305F: '+t.name+(t.parts.length>1?('\uFF08'+t.parts.length+'\u5206\u5272\uFF09'):''));
    return t;
  }
  function btChoice(title,body,opts){
    return new Promise(function(res){
      try{
        var d=document.createElement('div');
        d.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(6,10,18,.74);display:flex;align-items:center;justify-content:center;padding:18px';
        var h='<div style="background:#0d1626;color:#fff;border-radius:16px;padding:16px;max-width:430px;width:100%;font:500 13.5px/1.65 system-ui,-apple-system,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5)"><div style="font-weight:800;font-size:15px;margin-bottom:7px">'+xesc(title)+'</div><div style="opacity:.86;white-space:pre-wrap">'+xesc(body)+'</div>';
        opts.forEach(function(o,i){h+='<button data-i="'+i+'" style="display:block;width:100%;margin-top:9px;border:0;border-radius:12px;padding:13px;font:700 14px system-ui,sans-serif;background:'+(o.primary?'#1877f2':'#26374f')+';color:#fff;cursor:pointer">'+xesc(o.label)+'</button>'});
        d.innerHTML=h+'</div>';
        d.addEventListener('click',function(e){
          var b=(e.target&&e.target.closest)?e.target.closest('button[data-i]'):null;
          if(b){var v=opts[Number(b.getAttribute('data-i'))].value;d.remove();res(v);return}
          if(e.target===d){d.remove();res(null)}
        },true);
        document.body.appendChild(d);
      }catch(e){res(null)}
    });
  }
  // \u30D5\u30A1\u30A4\u30EB\u30EA\u30F3\u30AF\u3092\u30BF\u30C3\u30D7\u3057\u305F\u6642\u3001\u305D\u306E\u30D1\u30FC\u30C8\u304C\u5206\u5272\u8EE2\u9001\u306E\u4E00\u90E8\u306A\u3089\u7D50\u5408\u4FDD\u5B58\u306B\u6A2A\u53D6\u308A\u3059\u308B
  document.addEventListener('click',function(e){
    try{
      var a=(e.target&&e.target.closest)?e.target.closest('a[href]'):null;
      if(!a)return;
      var m=/^\\/bt-media\\/([A-Za-z0-9-]+)$/.exec(a.getAttribute('href')||'');
      if(!m)return;
      var t=XFER.byPart[m[1]];
      if(!t)return;
      e.preventDefault();e.stopImmediatePropagation();
      t.__done=0;xferNotify(t);
      var bar=document.getElementById('__btXF'+t.tid);
      if(bar){var b=bar.querySelector('[data-xsave]');if(b)b.click()}
    }catch(err){}
  },true);
  window.fetch=async function(input,init){
    try{
      var url=typeof input==='string'?input:(input&&input.url)||'';
      if(init&&init.method==='POST'&&init.body&&url.indexOf('/tables/')===0){
        var b=JSON.parse(init.body);
        var field=(url.indexOf('/tables/messages')===0)?'media_data':(url.indexOf('/tables/stickers')===0)?'image_url':(url.indexOf('/tables/users')===0)?'avatar_url':null;
        if(field){
          var d=String(b[field]||'');
          if(d.indexOf('data:')===0&&d.length>MAX_CHUNK){
            b[field]=await window.__btUploadDataUrl(d);
            init={...init,body:JSON.stringify(b)};
          }
        }
      }else if(!init&&typeof input==='string'&&input.indexOf('/tables/messages')===0&&(typeof activeConversationId!=='undefined')&&activeConversationId){
        input=input+(input.indexOf('?')>=0?'&':'?')+'bt_conv='+encodeURIComponent(activeConversationId);
      }
    }catch(e){console.warn('[bt] media upload failed',e)}
    var res;
    try{res=await raw(input,init)}
    catch(netErr){
      var isGet=!init||!init.method||String(init.method).toUpperCase()==='GET';
      var su2=typeof input==='string'?input:'';
      var alt='https://bluetalk.pages.dev';
      if(isGet&&su2&&su2.charAt(0)==='/'&&location.host!==alt.replace('https://','')){
        res=await raw(alt+su2,init);
      }else{throw netErr}
    }
    try{
      var su=typeof input==='string'?input:'';
      if(su.indexOf('/tables/messages')===0){var cl=res.clone();cl.json().then(xferIndex).catch(function(){})}
    }catch(e){}
    return res;
  };
  function toast(s){try{if(typeof showToast==='function')showToast(s)}catch(e){}}
  function myId(){return(typeof ME!=='undefined'&&ME)?ME.id:''}
  function readFile(f){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(r.result)};r.onerror=rej;r.readAsDataURL(f)})}
  function compressImage(file,maxDim,q){return new Promise(function(res,rej){
    if(file.type==='image/gif'||file.type==='image/webp'){readFile(file).then(res,rej);return}
    var img=new Image();var u=URL.createObjectURL(file);
    img.onload=function(){try{var s=Math.min(1,maxDim/Math.max(img.width,img.height));var c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',q))}catch(e){rej(e)}};
    img.onerror=function(){URL.revokeObjectURL(u);rej(new Error('img'))};
    img.src=u;
  })}
  window.compressImageFile=function(f,maxDim,q){return compressImage(f,maxDim||2560,q||0.9)};
  async function sendMedia(file){
    if((typeof activeConversationId==='undefined')||!activeConversationId){toast('\u30C8\u30FC\u30AF\u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044');return}
    try{
      await BIG.sync();
      if(isImageFile(file)){
        if(file.size>IMAGE_CAP){toast('\u753B\u50CF\u304C\u5927\u304D\u3059\u304E\u307E\u3059\uFF0830MB\u307E\u3067\uFF09');return}
        var d=await compressImage(file,2560,0.9);await sendMessage({type:'image',media_data:d});
      }else if(isVideoFile(file)){
        var vsend=file;
        if(file.size>MAX_SEND){
          var how=await btChoice('\u52D5\u753B\u304C\u4E0A\u9650\u3092\u8D85\u3048\u3066\u3044\u307E\u3059','\u30B5\u30A4\u30BA: '+fmtMB(file.size)+' \uFF0F \u4E0A\u9650: '+fmtMB(MAX_SEND)+'\\n\u9001\u4FE1\u65B9\u6CD5\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044\u3002',[
            {label:'\u5727\u7E2E\u3057\u3066\u9001\u308B\uFF081080p\u30FB\u5BB9\u91CF\u3092\u5927\u5E45\u306B\u524A\u6E1B\uFF09',value:'zip',primary:true},
            {label:'\u5206\u5272\u3057\u3066\u305D\u306E\u307E\u307E\u9001\u308B\uFF08\u7121\u52A3\u5316\u30FB'+Math.ceil(file.size/(MAX_SEND*0.98))+'\u5206\u5272\uFF09',value:'split'},
            {label:'\u30AD\u30E3\u30F3\u30BB\u30EB',value:null}
          ]);
          if(how==='split'){
            btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u6E96\u5099\u4E2D',0,'');
            await btSendBigFile(file,function(p,msg){btProg('\u9001\u4FE1\u4E2D',p,msg||'')});
            return;
          }
          if(how!=='zip')return;
          vsend=await btCompressPrompt(file,'\u52D5\u753B');
          if(!vsend)return;
          if(vsend.size>MAX_SEND){
            btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u6E96\u5099\u4E2D',0,'');
            await btSendBigFile(vsend,function(p,msg){btProg('\u9001\u4FE1\u4E2D',p,msg||'')});
            return;
          }
        }
        btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u6E96\u5099\u4E2D',0,'');
        var url=await window.__btUploadFileSlices(vsend,function(p){btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E2D',p,fmtMB(Math.round(vsend.size*p/100))+' / '+fmtMB(vsend.size))});
        await sendMessage({type:'video',media_data:url});
      }else{toast('\u753B\u50CF\u307E\u305F\u306F\u52D5\u753B\u30D5\u30A1\u30A4\u30EB\u3092\u9078\u3093\u3067\u304F\u3060\u3055\u3044')}
    }catch(e){console.error(e);toast('\u9001\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
  }
  async function sendGeneric(file){
    if((typeof activeConversationId==='undefined')||!activeConversationId){toast('\u30C8\u30FC\u30AF\u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044');return}
    await BIG.sync();
    if(file.size>MAX_SEND){
      if(isVideoFile(file)){
        var fsend=await btCompressPrompt(file,'\u52D5\u753B');
        if(!fsend)return;
        file=fsend;
      }else{
        var howg=await btChoice('\u30D5\u30A1\u30A4\u30EB\u304C\u4E0A\u9650\u3092\u8D85\u3048\u3066\u3044\u307E\u3059','\u30B5\u30A4\u30BA: '+fmtMB(file.size)+' \uFF0F \u4E0A\u9650: '+fmtMB(MAX_SEND)+'\\n\u5206\u5272\u3057\u3066\u9001\u4FE1\u3057\u3001\u53D7\u4FE1\u5074\u30671\u3064\u306E\u30D5\u30A1\u30A4\u30EB\u306B\u81EA\u52D5\u7D50\u5408\u3067\u304D\u307E\u3059\u3002',[
          {label:'\u5206\u5272\u3057\u3066\u9001\u308B\uFF08'+Math.ceil(file.size/(MAX_SEND*0.98))+'\u5206\u5272\u30FB\u5727\u7E2E\u3067\u304D\u308B\u5F62\u5F0F\u306F\u81EA\u52D5\u3067\u5727\u7E2E\uFF09',value:'split',primary:true},
          {label:'\u30AD\u30E3\u30F3\u30BB\u30EB',value:null}
        ]);
        if(howg!=='split')return;
        btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u6E96\u5099\u4E2D',0,'');
        await btSendBigFile(file,function(p,msg){btProg('\u9001\u4FE1\u4E2D',p,msg||'')});
        return;
      }
    }
    try{
      if(isImageFile(file)||isVideoFile(file)){await sendMedia(file);return}
      var media;
      if(file.size>8*1024*1024){btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u6E96\u5099\u4E2D',0,'');media=await window.__btUploadFileSlices(file,function(p){btProg('\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E2D',p,fmtMB(Math.round(file.size*p/100))+' / '+fmtMB(file.size))})}
      else{media=await readFile(file)}
      await sendMessage({type:'file',media_data:media,file_name:file.name});
    }catch(e){console.error(e);toast('\u9001\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
  }
  async function importStickers(files,packName){
    if(!files||!files.length){toast('\u753B\u50CF\u3092\u9078\u629E\u3057\u3066\u304F\u3060\u3055\u3044');return}
    var ok=0;
    for(var i=0;i<files.length;i++){var f=files[i];if(!f.type.startsWith('image/'))continue;if(f.size>12*1024*1024){toast((f.name||'\u30D5\u30A1\u30A4\u30EB')+' \u306F12MB\u3092\u8D85\u3048\u3066\u3044\u307E\u3059');continue}
      try{var d=await readFile(f);await API.create('stickers',{user_id:myId(),image_url:d,name:packName||'\u30DE\u30A4\u30B9\u30BF\u30F3\u30D7'});ok++}catch(e){}}
    if(ok){if(typeof refreshStickers==='function')await refreshStickers();toast(ok+'\u679A\u53D6\u308A\u8FBC\u307F\u307E\u3057\u305F')}
  }
  document.addEventListener('change',function(e){
    var t=e.target;if(!t||!t.id)return;
    try{
      if(t.id==='mediaFileInput'){e.stopImmediatePropagation();e.preventDefault();var f=t.files[0];t.value='';if(f)sendMedia(f)}
      else if(t.id==='genericFileInput'){e.stopImmediatePropagation();e.preventDefault();var f2=t.files[0];t.value='';if(f2)sendGeneric(f2)}
      else if(t.id==='stickerFilesInput'){e.stopImmediatePropagation();e.preventDefault();var fs=[].slice.call(t.files);var pn=(document.getElementById('stickerPackName')||{value:''}).value||'\u30DE\u30A4\u30B9\u30BF\u30F3\u30D7';t.value='';importStickers(fs,pn)}
    }catch(err){console.error(err)}
  },true);
})();<\/script>`;
var CALL_SCRIPT = `<script>(function(){
  if(window.__btCall)return;window.__btCall=1;
  var ICE=[],pc=null,callRow=null,peer=null,localStream=null,seenSig={},processed={},answered=false,sigTimer=null,iceWait=[],remoteSet=false,iceTimer=null,diag={recv:0,row:0,posted:0};
  function q(id){return document.getElementById(id)}
  function mode(){return callRow&&callRow.call_type==='video'?'video':'voice'}
  function modeOf(c){return c&&c.call_type==='video'?'video':'voice'}
  function toastMsg(s){var t=q('toastMsg');if(t){t.textContent=s;t.classList.add('show');setTimeout(function(){t.classList.remove('show')},2600)}}
  async function loadIce(){var d0=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}];try{var r=await fetch('/api/turn-credentials');var j=await r.json();if(j&&j.ok&&Array.isArray(j.iceServers)&&j.iceServers.length){var seen={},out=[];j.iceServers.concat(d0).forEach(function(s){var k=String(s&&s.urls||'');if(!k||seen[k])return;seen[k]=1;out.push(s)});return out}}catch(e){}return d0}
  async function postAll(c,path,body){
    const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    return r.ok;
  }
  async function getAll(c,path){
    const r=await fetch(path,{cache:'no-store'});
    const rows=r.ok ? await r.json() : [];
    const other=c.caller_id===ME.id?c.callee_id:c.caller_id;
    return Array.isArray(rows)?rows.filter(x=>x.call_id===c.id && x.from===other && x.to===ME.id):[];
  }
  async function sig(type,payload){if(!callRow||!peer)return null;try{return await postAll(callRow,'/api/call/signal',{to:peer.id,from:ME.id,call_id:callRow.id,type:type,sdp:payload||null,timestamp:Date.now()})}catch(e){return null}}
  function stopMedia(){if(localStream){try{localStream.getTracks().forEach(function(t){t.stop()})}catch(e){}localStream=null}}
  function stopRing(){var a=q('ringtoneAudio');if(a){try{a.pause();a.currentTime=0}catch(e){}}}
  function cleanupUi(){var o=q('callOverlay');if(o)o.style.display='none';var t=q('incomingCallToast');if(t)t.style.display='none';stopRing();stopMedia();if(window.__btPre){try{window.__btPre.getTracks().forEach(function(x){x.stop()})}catch(e){}window.__btPre=null}if(pc){try{pc.close()}catch(e){}pc=null}callRow=null;peer=null;answered=false;seenSig={};iceWait=[];remoteSet=false;if(iceTimer){clearInterval(iceTimer);iceTimer=null}window.__btPendingOffer=null;if(sigTimer){clearInterval(sigTimer);sigTimer=null}var rv=q('remoteVideo'),lv=q('localVideo');if(rv){rv.srcObject=null;rv.style.display='none'}if(lv){lv.srcObject=null;lv.style.display='none'}}
  function showOverlay(u,status){var o=q('callOverlay');if(!o)return;o.style.display='flex';q('callOverlayAvatar').src=u&&u.avatar_url||'';q('callOverlayName').textContent=u?(u.display_name||u.username||''):'';q('callOverlayStatus').textContent=status}
  function startRing(){var a=q('ringtoneAudio');if(!a)return;try{a.loop=true;a.currentTime=0;a.play().catch(function(){})}catch(e){}}
  function hashOf(k){var h=0;k=String(k||'0');for(var i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;return h}
  function flushIce(){if(!pc||!remoteSet||!iceWait.length)return;var w=iceWait.slice();iceWait=[];w.forEach(function(c){try{pc.addIceCandidate(c)}catch(e){}})}
  function dg(m,c){return m+'\uFF08\u8A3A\u65AD'+c+'\uFF09'}
  function failCall(m){toastMsg(m);try{hangup()}catch(e){}}
  function armIce(){
    clearInterval(iceTimer);
    const current=pc;
    let connecting=0;
    iceTimer=setInterval(function(){
      if(pc!==current || ['connected','completed'].includes(current.iceConnectionState)){
        clearInterval(iceTimer);return;
      }
      if(remoteSet && ++connecting>=24)failCall('通話に接続できません。回線を確認してください');
    },1000);
  }
  function newPC(){
    const p=new RTCPeerConnection({iceServers:ICE,iceCandidatePoolSize:4});
    p.onicecandidate=function(e){
      if(p===pc && e.candidate)sig('candidate',e.candidate.toJSON?e.candidate.toJSON():e.candidate);
    };
    const status=q('callOverlayStatus');
    status.onclick=null;
    p.ontrack=function(e){
      if(pc!==p)return;
      const rv=q('remoteVideo'), stream=e.streams[0];
      if(!stream || rv.srcObject===stream)return;
      rv.srcObject=stream;
      rv.style.display=mode()==='video'?'block':'none';
      rv.play().catch(function(){
        if(pc!==p)return;
        status.textContent='タップして音声を再生';
        status.onclick=async function(){
          if(pc!==p)return;
          await rv.play();status.onclick=null;status.textContent='通話中';
        };
      });
    };
    p.oniceconnectionstatechange=p.onconnectionstatechange=function(){
      if(pc!==p)return;
      if(p.connectionState==='connected'||['connected','completed'].includes(p.iceConnectionState)){
        answered=true;
        if(!status.onclick)status.textContent='通話中';
      }else if(p.connectionState==='failed')failCall('接続に失敗しました');
    };
    return p;
  }
  function startSigPoll(){if(sigTimer)clearInterval(sigTimer);sigTimer=setInterval(pollSignals,350);pollSignals()}
  async function fetchSignals(c){return await getAll(c,'/api/call/signals/'+encodeURIComponent(ME.id)+'?call_id='+encodeURIComponent(c.id))}
  async function pollSignals(){if(!callRow)return;var current=callRow,list;try{list=await fetchSignals(current)}catch(e){return}if(current!==callRow)return;diag.recv+=(list?list.length:0);for(const x of list){if(current!==callRow)return;if(!pc&&x.type!=='bye')continue;var id=x.id||((x.from||'')+'_'+(x.type||'')+'_'+String(JSON.stringify(x.sdp||'')).slice(0,40));if(seenSig[id])continue;seenSig[id]=1;try{await handleSignal(x)}catch(e){}}}
  async function handleSignal(x){var type=x.type||x.signal_type,data=x.sdp!==undefined?x.sdp:x.payload;
    if(type==='answer'){answered=true;q('callOverlayStatus').textContent='\u63A5\u7D9A\u4E2D\u2026';if(pc&&data){await pc.setRemoteDescription(data);remoteSet=true;flushIce()}}
    else if(type==='candidate'){if(pc&&data){if(!remoteSet){iceWait.push(data)}else{try{await pc.addIceCandidate(data)}catch(e){iceWait.push(data)}}}}
    else if(type==='decline'){toastMsg('\u547C\u3073\u51FA\u3057\u3092\u62D2\u5426\u3055\u308C\u307E\u3057\u305F');cleanupUi()}
    else if(type==='bye'){cleanupUi()}}
  function findUser(id){try{if(typeof allUsers!=='undefined'&&allUsers&&allUsers.length){var u=allUsers.filter(function(x){return x.id===id})[0];if(u)return u}}catch(e){}return null}
  async function userOf(id){var u=findUser(id);if(u)return u;try{var u2=await API.get('users',id);return u2||{display_name:'\u30E6\u30FC\u30B6\u30FC',username:''}}catch(e){return {display_name:'\u30E6\u30FC\u30B6\u30FC',username:''}}}
  async function startCall(type){if(!ME||!activeConversationId||callRow)return;
    const selected=activeConversationId;
    if(!activeConversation||activeConversation.type!=='direct')return toastMsg('通話は1対1のトークで利用できます');
    var convP=(async function(){try{var cs=await API.listAll('conversations');return (cs||[]).filter(function(c){return c.id===activeConversationId})[0]||null}catch(e){return null}})();
    var mp=type==='video'?{video:true,audio:true}:{audio:true};
    var mediaP=navigator.mediaDevices.getUserMedia(mp).then(function(st){return st},function(){return null});
    var iceP=(async function(){try{return await loadIce()}catch(e){return []}})();
    var conv=await convP;
    if(!conv||conv.id!==selected){try{mediaP.then(function(st){if(st)st.getTracks().forEach(function(t){t.stop()})})}catch(e){}return}
    var ids=conv.member_ids||[];var pid=ids.filter(function(x){return x!==ME.id})[0];
    if(!pid){try{mediaP.then(function(st){if(st)st.getTracks().forEach(function(t){t.stop()})})}catch(e){}return toastMsg('\u901A\u8A71\u76F8\u624B\u304C\u3044\u307E\u305B\u3093')}
    const stream=await mediaP;
    if(callRow||selected!==activeConversationId){if(stream)stream.getTracks().forEach(t=>t.stop());return}
    localStream=stream;
    if(!localStream){toastMsg('\u30DE\u30A4\u30AF\u30FB\u30AB\u30E1\u30E9\u3078\u306E\u30A2\u30AF\u30BB\u30B9\u304C\u5FC5\u8981\u3067\u3059');return}
    ICE=await iceP;var u=await userOf(pid);if(selected!==activeConversationId){stopMedia();return}peer=u;var row;try{row=await API.create('calls',{caller_id:ME.id,callee_id:pid,call_type:type})}catch(e){stopMedia();toastMsg(dg('\u901A\u8A71\u306E\u767B\u9332\u306B\u5931\u6557\u3057\u307E\u3057\u305F','B'));return}diag.row=1;callRow=row;pc=newPC();localStream.getTracks().forEach(function(tr){try{pc.addTrack(tr,localStream)}catch(e){}});
    if(type==='video'){var lv=q('localVideo');if(lv){lv.srcObject=localStream;lv.style.display='block'}var rv=q('remoteVideo');if(rv)rv.style.display='block'}
    showOverlay(u,'発信中…');var offer=await pc.createOffer();await pc.setLocalDescription(offer);var pok=await sig('offer',{type:offer.type,sdp:offer.sdp});if(callRow!==row)return;diag.posted=pok?1:0;showOverlay(u,'\u547C\u3073\u51FA\u3057\u4E2D\u2026');if(!pok){failCall('呼び出しを送信できませんでした');return}startSigPoll();armIce();
    setTimeout(function(){if(callRow===row&&!answered){toastMsg(diag.recv?'\u76F8\u624B\u304C\u5FDC\u7B54\u3057\u307E\u305B\u3093\u3067\u3057\u305F\uFF08\u8A3A\u65ADA2\uFF09':'\u76F8\u624B\u306B\u547C\u3073\u51FA\u3057\u304C\u5C4A\u3044\u3066\u3044\u307E\u305B\u3093\uFF08\u8A3A\u65ADA\uFF09');sig('bye');cleanupUi()}},45000)}
  async function checkIncoming(){if(callRow||!ME||typeof API==='undefined'||!q('callOverlay'))return;var calls;try{calls=await API.listAll('calls',{ringing:1})}catch(e){return}var now=Date.now();var c=(calls||[]).filter(function(x){return x&&x.callee_id===ME.id&&x.caller_id!==ME.id&&!x.status&&!processed[x.id]&&now-(x.created_at||0)<60000}).sort(function(a,b){return (b.created_at||0)-(a.created_at||0)})[0];if(!c)return;
    var list;try{list=await fetchSignals(c)}catch(e){return}var offer=list.filter(function(x){return (x.type||x.signal_type)==='offer'})[0];if(!offer||callRow||dialing||list.some(x=>x.type==='bye'))return;processed[c.id]=1;seenSig[offer.id||'off']=1;
    callRow=c;peer=await userOf(c.caller_id);window.__btPendingOffer=offer.sdp!==undefined?offer.sdp:offer.payload;var u=peer||{};var t=q('incomingCallToast');if(t){q('incomingCallAvatar').src=u.avatar_url||'';q('incomingCallName').textContent=u.display_name||u.username||'';q('incomingCallSub').textContent=c.call_type==='video'?'\u30D3\u30C7\u30AA\u901A\u8A71\u306E\u7740\u4FE1':'\u97F3\u58F0\u901A\u8A71\u306E\u7740\u4FE1';t.style.display='flex'}startRing();
    sigTimer=setInterval(pollSignals,1200);
    setTimeout(function(){if(callRow===c&&!pc)cleanupUi()},45000);
  }
  async function acceptCall(){if(!callRow||!window.__btPendingOffer)return;var t=q('incomingCallToast');if(t)t.style.display='none';stopRing();const incoming=callRow;
    clearInterval(sigTimer);
    try{
      const st=await navigator.mediaDevices.getUserMedia(incoming.call_type==='video'?{video:true,audio:true}:{audio:true});
      if(callRow!==incoming){st.getTracks().forEach(t=>t.stop());return}
      localStream=st;
    }catch(e){toastMsg('マイク・カメラへのアクセスが必要です');declineCall();return}
    ICE=await loadIce();if(callRow!==incoming)return;pc=newPC();localStream.getTracks().forEach(function(tr){try{pc.addTrack(tr,localStream)}catch(e){}});
    if(callRow.call_type==='video'){var lv=q('localVideo');if(lv){lv.srcObject=localStream;lv.style.display='block'}var rv=q('remoteVideo');if(rv)rv.style.display='block'}
    try{API.update('calls',callRow.id,{status:'answered'}).catch(function(){})}catch(e){}
    await pc.setRemoteDescription(window.__btPendingOffer);remoteSet=true;flushIce();var ans=await pc.createAnswer();await pc.setLocalDescription(ans);showOverlay(peer,'\u63A5\u7D9A\u4E2D\u2026');startSigPoll();armIce();if(!await sig('answer',{type:ans.type,sdp:ans.sdp})&&callRow===incoming)failCall('応答を送信できませんでした');window.__btPendingOffer=null}
  async function declineCall(){if(callRow){try{API.update('calls',callRow.id,{status:'declined'}).catch(function(){})}catch(e){}await sig('decline')}cleanupUi()}
  async function hangup(){if(callRow){try{API.update('calls',callRow.id,{status:'ended'}).catch(function(){})}catch(e){}await sig('bye')}cleanupUi()}
  var dialing=false;
  async function dial(type){
    if(dialing||callRow)return;
    dialing=true;
    try{await startCall(type)}catch(e){failCall('マイク・カメラの許可と接続を確認してください')}
    finally{dialing=false}
  }
  function bind(){var _ids=['voiceCallBtn','videoCallBtn','acceptCallBtn','rejectCallBtn','endCallBtn','toggleMuteBtn','toggleVideoBtn'],_m={};
    _ids.forEach(function(id){var el=q(id);if(!el)return;if(!el.__bt2){var c=el.cloneNode(true);c.__bt2=1;el.parentNode.replaceChild(c,el);_m[id]=c}else _m[id]=el});
    var v=_m.voiceCallBtn,d=_m.videoCallBtn,a=_m.acceptCallBtn,r=_m.rejectCallBtn,e=_m.endCallBtn,m=_m.toggleMuteBtn,t=_m.toggleVideoBtn;
    if(v&&!v.__bt)v.__bt=1,v.onclick=function(){dial('voice')};
    if(d&&!d.__bt)d.__bt=1,d.onclick=function(){dial('video')};
    if(a&&!a.__bt)a.__bt=1,a.onclick=function(){acceptCall().catch(function(){failCall('通話に接続できませんでした')})};
    if(r&&!r.__bt)r.__bt=1,r.onclick=declineCall;
    if(e&&!e.__bt)e.__bt=1,e.onclick=hangup;
    if(m&&!m.__bt)m.__bt=1,m.onclick=function(){if(!localStream)return;var tr=localStream.getAudioTracks()[0];if(!tr)return;tr.enabled=!tr.enabled;m.innerHTML=tr.enabled?'<i class="fa-solid fa-microphone"></i>':'<i class="fa-solid fa-microphone-slash"></i>';m.style.color=tr.enabled?'':'#e05252'};
    if(t&&!t.__bt)t.__bt=1,t.onclick=function(){if(!localStream)return;var tr=localStream.getVideoTracks()[0];if(!tr)return toastMsg('\u3053\u306E\u901A\u8A71\u306B\u306F\u30D3\u30C7\u30AA\u304C\u3042\u308A\u307E\u305B\u3093');tr.enabled=!tr.enabled;t.innerHTML=tr.enabled?'<i class="fa-solid fa-video"></i>':'<i class="fa-solid fa-video-slash"></i>';t.style.color=tr.enabled?'':'#e05252'}}
  function btCallBoot(){window.__btCallDiag=diag;bind();setInterval(function(){if(!document.hidden)checkIncoming()},2500);setInterval(bind,4000)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',btCallBoot);else btCallBoot();
})();
<\/script>`;
var GROUP_SCRIPT = `<script>(function(){
  if(window.__btGroup)return;window.__btGroup=1;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function q(id){return document.getElementById(id)}
  function toast(s){try{if(typeof showToast==='function')showToast(s)}catch(e){}}
  function myId(){return(typeof ME!=='undefined'&&ME)?ME.id:null}
  var css=document.createElement('style');
  css.textContent='#btMembersBtn{display:none;background:transparent!important;border:none!important;color:inherit!important;font-size:18px;cursor:pointer;padding:4px 6px}.chat-row{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.msg-row[data-btsender]:not(.me){position:relative;margin-top:20px}.msg-row[data-btsender]:not(.me)::before{content:attr(data-btsender);position:absolute;top:0;left:44px;font-size:11px;font-weight:600;color:var(--bt-text-light,#8a97a8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:70%}#btSheet{position:fixed;inset:0;z-index:10000;display:none;align-items:flex-end;justify-content:center;background:rgba(3,6,12,.62)}#btSheet.open{display:flex}.bt-sheet{background:#141b26;color:#fff;width:min(430px,100%);border-radius:18px 18px 0 0;padding:12px 14px calc(16px + env(safe-area-inset-bottom));box-shadow:0 -8px 40px rgba(0,0,0,.55)}.bt-sheet h4{margin:6px 8px 8px;font-size:13px;color:#9fb2c9;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bt-sheet button,.bt-members-foot button{display:block;width:100%;text-align:left;background:transparent!important;border:none!important;color:#fff!important;padding:13px 12px!important;font-size:15px;border-radius:12px!important;cursor:pointer}.bt-sheet button:active{background:#223047!important}.bt-sheet button.danger,.bt-members-foot button.danger{color:#ff7070!important}#btMembers{position:fixed;inset:0;z-index:10001;display:none;align-items:center;justify-content:center;background:rgba(3,6,12,.7)}#btMembers.open{display:flex}.bt-members-card{background:#141b26;color:#fff;width:min(360px,92vw);max-height:72vh;border-radius:18px;padding:16px;display:flex;flex-direction:column;box-shadow:0 12px 48px rgba(0,0,0,.6)}.bt-members-card h4{margin:0 0 10px;font-size:15px;color:#fff}.bt-member-list{overflow:auto;flex:1;min-height:40px}.bt-member{display:flex;gap:10px;align-items:center;padding:8px 4px;border-bottom:1px solid #24324a}.bt-member img{width:36px;height:36px;border-radius:50%;flex:none}.bt-member .n{font-size:14px;font-weight:600;color:#fff}.bt-member .u{font-size:12px;color:#9fb2c9}#btGroupSection{padding:10px 12px;border-bottom:1px solid rgba(120,140,170,.25)}.bt-members-foot{padding-top:10px}.bt-members-foot hr{border:none;border-top:1px solid #2a3950;margin:6px 0}';
  document.head.appendChild(css);
  function convById(id){var list=(typeof conversations!=='undefined'&&Array.isArray(conversations))?conversations:[];for(var i=0;i<list.length;i++){if(list[i]&&list[i].id===id)return list[i]}return null}
  function nameOfConv(c){if(!c)return '\u30C8\u30FC\u30AF';if(c.type==='group')return c.name||'\u30B0\u30EB\u30FC\u30D7';var ids=Array.isArray(c.member_ids)?c.member_ids:[];var oid=null;for(var i=0;i<ids.length;i++){if(ids[i]!==myId())oid=ids[i]}var u=(typeof userById==='function')?userById(oid):null;return u?(u.display_name||u.username||'\u30C8\u30FC\u30AF'):'\u30C8\u30FC\u30AF'}
  function ensureSheet(){if(q('btSheet'))return;var d=document.createElement('div');d.id='btSheet';d.innerHTML='<div class="bt-sheet"><h4 id="btSheetTitle"></h4><div id="btSheetBtns"></div></div>';document.body.appendChild(d);d.addEventListener('click',function(e){if(e.target===d)closeSheet()})}
  function closeSheet(){var s=q('btSheet');if(s)s.classList.remove('open')}
  function addBtn(box,label,fn,danger){var el=document.createElement('button');if(danger)el.className='danger';el.textContent=label;el.addEventListener('click',fn);box.appendChild(el)}
  function openSheet(convId){var c=convById(convId);if(!c)return;ensureSheet();q('btSheetTitle').textContent=(c.type==='group'?'\u{1F465} ':'\u{1F4AC} ')+nameOfConv(c);var b=q('btSheetBtns');b.innerHTML='';addBtn(b,'\u30E1\u30F3\u30D0\u30FC\u3092\u898B\u308B',function(){closeSheet();openMembers(convId)});if(c.type==='group'){addBtn(b,'\u30B0\u30EB\u30FC\u30D7\u304B\u3089\u8131\u9000',function(){closeSheet();leaveGroup(convId)},true)}else{addBtn(b,'\u30C8\u30FC\u30AF\u3092\u524A\u9664',function(){closeSheet();deleteDirect(convId)},true)}addBtn(b,'\u30AD\u30E3\u30F3\u30BB\u30EB',function(){closeSheet()});q('btSheet').classList.add('open')}
  async function deleteDirect(convId){
    var c=null;try{c=await API.get('conversations',convId)}catch(e){}
    if(!c)return;
    if(!confirm('\u3053\u306E\u30C8\u30FC\u30AF\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F\uFF08\u81EA\u5206\u306E\u30C8\u30FC\u30AF\u4E00\u89A7\u304B\u3089\u524A\u9664\u3055\u308C\u307E\u3059\uFF09'))return;
    try{
      var hidden=Array.isArray(c.hidden_for)?c.hidden_for.slice():[];
      if(hidden.indexOf(myId())<0)hidden.push(myId());
      var others=Array.isArray(c.member_ids)?c.member_ids.filter(function(x){return x!==myId()}):[];
      var othersGone=true;
      for(var i=0;i<others.length;i++){if(hidden.indexOf(others[i])<0){othersGone=false;break}}
      if(othersGone){await API.remove('conversations',convId)}
      else{await API.update('conversations',convId,{hidden_for:hidden})}
      if(typeof activeConversationId!=='undefined'&&activeConversationId===convId&&typeof backToList==='function')backToList();
      if(typeof refreshConversations==='function')await refreshConversations();
      toast('\u30C8\u30FC\u30AF\u3092\u524A\u9664\u3057\u307E\u3057\u305F');
    }catch(e){toast('\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
  }
  async function leaveGroup(convId){
    var c=null;try{c=await API.get('conversations',convId)}catch(e){}
    if(!c||c.type!=='group')return;
    if(!confirm('\u300C'+(c.name||'\u30B0\u30EB\u30FC\u30D7')+'\u300D\u304B\u3089\u8131\u9000\u3057\u307E\u3059\u304B\uFF1F'))return;
    try{
      var rest=(Array.isArray(c.member_ids)?c.member_ids:[]).filter(function(x){return x!==myId()});
      if(rest.length===0){await API.remove('conversations',convId)}
      else{await API.update('conversations',convId,{member_ids:rest})}
      if(typeof activeConversationId!=='undefined'&&activeConversationId===convId&&typeof backToList==='function')backToList();
      if(typeof refreshConversations==='function')await refreshConversations();
      toast('\u30B0\u30EB\u30FC\u30D7\u304B\u3089\u8131\u9000\u3057\u307E\u3057\u305F');
    }catch(e){toast('\u8131\u9000\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
  }
  function ensureMembers(){if(q('btMembers'))return;var d=document.createElement('div');d.id='btMembers';d.innerHTML='<div class="bt-members-card"><h4 id="btMembersTitle"></h4><div class="bt-member-list" id="btMembersList"></div><div class="bt-members-foot" id="btMembersFoot"></div></div>';document.body.appendChild(d);d.addEventListener('click',function(e){if(e.target===d)closeMembers()})}
  function closeMembers(){var m=q('btMembers');if(m)m.classList.remove('open')}
  async function openMembers(convId){
    var c=null;try{c=await API.get('conversations',convId)}catch(e){}
    if(!c)return;
    ensureMembers();
    var ids=Array.isArray(c.member_ids)?c.member_ids:[];
    q('btMembersTitle').textContent=(c.type==='group'?(c.name||'\u30B0\u30EB\u30FC\u30D7'):'\u30C8\u30FC\u30AF')+'\uFF08'+ids.length+'\u540D\uFF09';
    var list=q('btMembersList');list.innerHTML='';
    for(var i=0;i<ids.length;i++){
      var id=ids[i];
      var u=(typeof userById==='function')?userById(id):null;
      var row=document.createElement('div');row.className='bt-member';
      var av=(typeof avatarFor==='function')?avatarFor(u||{username:id}):'';
      row.innerHTML='<img src="'+esc(av)+'" alt=""><div><div class="n">'+esc(u?(u.display_name||u.username||'\u30E1\u30F3\u30D0\u30FC'):'\u30E1\u30F3\u30D0\u30FC')+'</div><div class="u">'+esc(u?('@'+(u.username||'')):'')+'</div></div>';
      list.appendChild(row);
      if(!u)(function(rowEl,uid){API.get('users',uid).then(function(u2){if(!u2)return;if(typeof allUsers!=='undefined'&&Array.isArray(allUsers)){var dup=false;for(var j=0;j<allUsers.length;j++){if(allUsers[j]&&allUsers[j].id===uid){dup=true;break}}if(!dup)allUsers.push(u2)}rowEl.querySelector('.n').textContent=u2.display_name||u2.username||'\u30E1\u30F3\u30D0\u30FC';rowEl.querySelector('.u').textContent='@'+(u2.username||'');var im=rowEl.querySelector('img');if(typeof avatarFor==='function')im.src=avatarFor(u2)}).catch(function(){})})(row,id);
    }
    var foot=q('btMembersFoot');foot.innerHTML='';
    if(c.type==='group' && ids.includes(myId())) {
      addBtn(foot,'友だちを招待',function(){btInvite(c,list)});
    }
    if(c.type==='group'&&myId()&&ids.indexOf(myId())>=0){addBtn(foot,'\u30B0\u30EB\u30FC\u30D7\u304B\u3089\u8131\u9000',function(){closeMembers();leaveGroup(convId)},true);var hr=document.createElement('hr');foot.appendChild(hr)}
    addBtn(foot,'\u9589\u3058\u308B',function(){closeMembers()});
    q('btMembers').classList.add('open');
  }
  var groupMode=false;
  function addGroupUi(){
    var list=q('newChatFriendList');if(!list)return;
    if(!groupMode)list._btOrig=list.innerHTML;
    var sec=q('btGroupSection');
    if(!sec){sec=document.createElement('div');sec.id='btGroupSection';list.parentNode.insertBefore(sec,list)}
    sec.innerHTML='<input id="btGroupName" placeholder="\u30B0\u30EB\u30FC\u30D7\u540D\u3092\u5165\u529B" maxlength="30"><button id="btGroupToggle" type="button">'+(groupMode?'\u{1F4AC} \u500B\u4EBA\u30C8\u30FC\u30AF\u306B\u623B\u308B':'\u{1F465} \u30B0\u30EB\u30FC\u30D7\u3092\u4F5C\u308B')+'</button>';
    q('btGroupToggle').addEventListener('click',function(){groupMode=!groupMode;applyGroupMode()});
    applyGroupMode();
  }
  function applyGroupMode(){
    var list=q('newChatFriendList');if(!list)return;
    if(!groupMode){
      if(list._btOrig!=null){list.innerHTML=list._btOrig;list._btOrig=null;
        var rows=list.querySelectorAll('[data-select]');
        for(var i=0;i<rows.length;i++){(function(r){r.addEventListener('click',function(){if(typeof openOrCreateDirectChat==='function')openOrCreateDirectChat(r.getAttribute('data-select'))})})(rows[i])}
      }
      return;
    }
    var friends=[];var fids=(typeof friendIds!=='undefined'&&friendIds)?friendIds:new Set();
    fids.forEach(function(id){var u=(typeof userById==='function')?userById(id):null;if(u)friends.push(u)});
    if(friends.length===0){list.innerHTML='<p style="padding:12px;color:var(--bt-text-light);font-size:13px;">\u53CB\u3060\u3061\u304C\u3044\u307E\u305B\u3093\u3002\u5148\u306B\u53CB\u3060\u3061\u3092\u8FFD\u52A0\u3057\u3066\u304F\u3060\u3055\u3044\u3002</p>';return}
    var html='';
    for(var i=0;i<friends.length;i++){var f=friends[i];var av=(typeof avatarFor==='function')?avatarFor(f):'';html+='<label class="friend-row" style="display:flex;cursor:pointer"><input type="checkbox" class="bt-gpick" value="'+esc(f.id)+'" style="margin-right:8px"><img src="'+esc(av)+'" alt=""><div class="info"><div class="name">'+esc(f.display_name)+'</div></div></label>'}
    html+='<button id="btGroupCreate" type="button" style="width:100%;margin-top:10px;padding:12px;font-weight:700">\u30B0\u30EB\u30FC\u30D7\u3092\u4F5C\u6210\u3059\u308B</button>';
    list.innerHTML=html;
    q('btGroupCreate').addEventListener('click',createGroup);
  }
  async function createGroup(){
    var nameEl=q('btGroupName');var name=nameEl?nameEl.value.trim():'';
    if(!name){toast('\u30B0\u30EB\u30FC\u30D7\u540D\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044');return}
    var picked=[];var boxes=document.querySelectorAll('.bt-gpick:checked');
    for(var i=0;i<boxes.length;i++)picked.push(boxes[i].value);
    if(picked.length===0){toast('\u30E1\u30F3\u30D0\u30FC\u30921\u4EBA\u4EE5\u4E0A\u9078\u3093\u3067\u304F\u3060\u3055\u3044');return}
    try{
      var conv=await API.create('conversations',{type:'group',name:name,member_ids:[myId()].concat(picked),last_message:'',last_message_at:Date.now()});
      groupMode=false;
      var m=q('newChatModal');if(m)m.classList.remove('show');
      if(typeof refreshConversations==='function')await refreshConversations();
      if(typeof openConversation==='function'&&conv&&conv.id)openConversation(conv.id);
      toast('\u30B0\u30EB\u30FC\u30D7\u3092\u4F5C\u6210\u3057\u307E\u3057\u305F');
    }catch(e){toast('\u30B0\u30EB\u30FC\u30D7\u4F5C\u6210\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
  }
  try{
    if(typeof openNewChatModal==='function'&&!window.__btOrigOpenNewChat){window.__btOrigOpenNewChat=openNewChatModal;window.openNewChatModal=async function(){var r=await window.__btOrigOpenNewChat.apply(this,arguments);try{addGroupUi()}catch(e){}return r}}
    if(typeof openConversation==='function'&&!window.__btOrigOpenConv){window.__btOrigOpenConv=openConversation;window.openConversation=async function(){var r=await window.__btOrigOpenConv.apply(this,arguments);try{updateHeaderBtn()}catch(e){}return r}}
    if(typeof renderMessageHtml==='function'&&!window.__btOrigRenderMsg){window.__btOrigRenderMsg=renderMessageHtml;window.renderMessageHtml=function(m){var html=window.__btOrigRenderMsg.apply(this,arguments);try{var c=(typeof activeConversation!=='undefined')?activeConversation:null;if(c&&c.type==='group'&&m&&m.sender_id!==myId()&&m.type!=='call'){var u=(typeof userById==='function')?userById(m.sender_id):null;var nm=u?(u.display_name||u.username||'\u30E1\u30F3\u30D0\u30FC'):'\u30E1\u30F3\u30D0\u30FC';html=html.replace('class="msg-row ','data-btsender="'+esc(nm)+'" class="msg-row ')}}catch(e){}return html}}
    if(typeof refreshConversations==='function'&&!window.__btOrigRefreshConv){window.__btOrigRefreshConv=refreshConversations;window.refreshConversations=async function(){var r=await window.__btOrigRefreshConv.apply(this,arguments);try{if(myId()&&typeof conversations!=='undefined'&&Array.isArray(conversations)){var vis=[];var changed=false;for(var i=0;i<conversations.length;i++){var c=conversations[i];var hidden=c&&Array.isArray(c.hidden_for)&&c.hidden_for.indexOf(myId())>=0;if(hidden)changed=true;else vis.push(c)}if(changed){conversations=vis;if(typeof renderChatList==='function')renderChatList()}}}catch(e){}return r}}
  }catch(e){}
  function ensureHeaderBtn(){var h=document.querySelector('.chat-header .actions');if(!h||q('btMembersBtn'))return;var b=document.createElement('button');b.id='btMembersBtn';b.innerHTML='&#128101;';b.title='\u30E1\u30F3\u30D0\u30FC';b.addEventListener('click',function(){if(typeof activeConversationId!=='undefined'&&activeConversationId)openMembers(activeConversationId)});h.appendChild(b)}
  function updateHeaderBtn(){var b=q('btMembersBtn');if(!b)return;var c=(typeof activeConversation!=='undefined')?activeConversation:null;b.style.display=(c&&c.type==='group')?'block':'none'}
  function bindLongPress(){
    var list=q('chatList');if(!list||list.__btLP)return;list.__btLP=1;
    var timer=null,fired=false,sx=0,sy=0;
    list.addEventListener('pointerdown',function(e){var row=e.target.closest?e.target.closest('.chat-row'):null;if(!row)return;fired=false;sx=e.clientX;sy=e.clientY;var id=row.getAttribute('data-conv');timer=setTimeout(function(){fired=true;try{if(navigator.vibrate)navigator.vibrate(25)}catch(err){}openSheet(id)},550)});
    var clear=function(){if(timer){clearTimeout(timer);timer=null}};
    list.addEventListener('pointerup',clear);list.addEventListener('pointercancel',clear);list.addEventListener('pointerleave',clear);
    list.addEventListener('pointermove',function(e){if(timer&&(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10))clear()});
    list.addEventListener('click',function(e){if(fired){e.stopImmediatePropagation();e.preventDefault();fired=false}},true);
    list.addEventListener('contextmenu',function(e){var row=e.target.closest?e.target.closest('.chat-row'):null;if(row){e.preventDefault();openSheet(row.getAttribute('data-conv'))}});
  }
  function btGroupBoot(){ensureSheet();ensureMembers();ensureHeaderBtn();try{updateHeaderBtn()}catch(e){}bindLongPress()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',btGroupBoot);else btGroupBoot();
  setInterval(function(){try{updateHeaderBtn()}catch(e){}},4000);
  window.__btDebug={openSheet:openSheet,openMembers:openMembers,addGroupUi:addGroupUi,leaveGroup:leaveGroup,deleteDirect:deleteDirect};
})();
<\/script>`;
var STICKER_SHIM = `<script>(function(){
  if(window.__btStickerShim)return;window.__btStickerShim=1;
  function toast(s){try{if(typeof showToast==='function')showToast(s)}catch(e){}}
  function myId(){return(typeof ME!=='undefined'&&ME)?ME.id:''}
  function lineProduct(v){var m=v.match(/store\\.line\\.me\\/stickershop\\/product\\/(\\d+)/)||v.match(/line\\.me\\/S?\\/sticker\\/(\\d+)/)||v.match(/^\\s*(\\d{6,12})\\s*$/);return m?m[1]:null}
  function lineSingle(v){var m=v.match(/stickershop\\.line-scdn\\.net\\/stickershop\\/v1\\/sticker\\/(\\d+)\\//);return m?{url:v,name:'LINE\u30B9\u30BF\u30F3\u30D7'}:null}
  function rows(){try{return(typeof myStickers!=='undefined'&&Array.isArray(myStickers))?myStickers:[]}catch(e){return[]}}
  function packOf(row){return row&&Array.isArray(row.pack_stickers)?row:null}
  async function importProduct(pid){
    toast('LINE\u30B9\u30BF\u30F3\u30D7\u3092\u53D6\u5F97\u4E2D...');
    try{
      var r=await fetch('/api/line-stickers/'+encodeURIComponent(pid));var j=await r.json();
      if(!r.ok||!j.ok||!j.stickers||!j.stickers.length){
        var er=(j&&j.error)||'';
        if(er==='pack_no_list'){toast('\u3053\u306E\u30B9\u30BF\u30F3\u30D7\u306F\u6709\u6599\u30FB\u914D\u4FE1\u7D42\u4E86\u30FB\u5730\u57DF\u5236\u9650\u306E\u3044\u305A\u308C\u304B\u306E\u305F\u3081\u53D6\u308A\u8FBC\u3081\u307E\u305B\u3093\u3002\u7121\u6599\u30B9\u30BF\u30F3\u30D7\u306EURL\u3092\u304A\u8A66\u3057\u304F\u3060\u3055\u3044');}
        else if(er==='sticker_pack_not_found'){toast('\u30B9\u30BF\u30F3\u30D7\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3002URL\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044');}
        else if(er==='page_unreachable'){toast('LINE\u3078\u306E\u901A\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002\u5C11\u3057\u5F85\u3063\u3066\u518D\u8A66\u884C\u3057\u3066\u304F\u3060\u3055\u3044');}
        else{toast('\u30B9\u30BF\u30F3\u30D7\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F');}
        return}
      var main='https://stickershop.line-scdn.net/stickershop/v1/product/'+pid+'/LINEStorePC/main.png?v=1';
      var dup=null;rows().forEach(function(x){if(x&&String(x.pack_id||'')===String(pid))dup=x});
      if(dup){
        if(!confirm('\u300C'+(j.title||'LINE\u30B9\u30BF\u30F3\u30D7')+'\u300D\u306F\u3059\u3067\u306B\u53D6\u308A\u8FBC\u3093\u3067\u3044\u307E\u3059\u3002\\n\u4E0A\u66F8\u304D\uFF08\u66F4\u65B0\uFF09\u3057\u307E\u3059\u304B\uFF1F')){toast('\u53D6\u308A\u8FBC\u307F\u3092\u4E2D\u6B62\u3057\u307E\u3057\u305F');return}
        await API.update('stickers',dup.id,{image_url:main,name:j.title||'LINE\u30B9\u30BF\u30F3\u30D7',pack_stickers:j.stickers,animated:!!j.animated,pack_sounds:j.sounds||null});
        await btRefreshStickers();
        toast((j.title||'\u30B9\u30BF\u30F3\u30D7')+'\uFF08'+j.stickers.length+'\u679A\uFF09\u3092\u66F4\u65B0\u3057\u307E\u3057\u305F');
        return;
      }
      await API.create('stickers',{user_id:myId(),image_url:main,name:j.title||'LINE\u30B9\u30BF\u30F3\u30D7',pack_id:String(pid),pack_stickers:j.stickers,animated:!!j.animated,pack_sounds:j.sounds||null});
      if(typeof refreshStickers==='function')await refreshStickers();
      var input=document.getElementById('stickerUrlInput');if(input)input.value='';
      toast((j.title||'\u30B9\u30BF\u30F3\u30D7')+'\uFF08'+j.stickers.length+'\u679A\uFF09\u3092\u53D6\u308A\u8FBC\u307F\u307E\u3057\u305F');
    }catch(e){toast('\u53D6\u308A\u8FBC\u307F\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
  }
  async function importSingle(item){
    try{
      var dupS=null;rows().forEach(function(x){if(x&&x.image_url===item.url)dupS=x});
      if(dupS){toast('\u3053\u306E\u30B9\u30BF\u30F3\u30D7\u306F\u3059\u3067\u306B\u53D6\u308A\u8FBC\u3093\u3067\u3044\u307E\u3059');return}
      await API.create('stickers',{user_id:myId(),image_url:item.url,name:item.name});
      if(typeof refreshStickers==='function')await refreshStickers();
      var input=document.getElementById('stickerUrlInput');if(input)input.value='';
      toast('\u30B9\u30BF\u30F3\u30D7\u3092\u53D6\u308A\u8FBC\u307F\u307E\u3057\u305F')
    }catch(e){toast('\u53D6\u308A\u8FBC\u307F\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
  }
  function smart(){
    var input=document.getElementById('stickerUrlInput');var v=input?input.value.trim():'';
    if(!v)return;
    var pid=lineProduct(v);if(pid){importProduct(pid);return}
    var single=lineSingle(v);if(single){importSingle(single);return}
    toast('\u753B\u50CFURL\u307E\u305F\u306FLINE\u30B9\u30BF\u30F3\u30D7\u306EURL\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044');
  }
  window.addStickerFromUrl=smart;
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('#addStickerBtn'):null;
    if(!b)return;
    e.stopImmediatePropagation();e.preventDefault();
    smart();
  },true);
  document.addEventListener('keydown',function(e){
    if(e.key!=='Enter')return;var i=document.getElementById('stickerUrlInput');
    if(!i||e.target!==i)return;
    e.stopImmediatePropagation();e.preventDefault();
    smart();
  },true);
  var css=document.createElement('style');
  css.textContent='.bt-pack-badge{position:absolute;bottom:4px;right:6px;background:rgba(0,0,0,.72);color:#fff;font-size:10px;padding:2px 6px;border-radius:8px;pointer-events:none}.bt-sticker-card,.bt-sticker-item{position:relative;cursor:pointer}#btPackModal{position:fixed;inset:0;z-index:10002;background:rgba(3,6,12,.78);display:flex;align-items:center;justify-content:center;padding:14px}#btPackModal .bt-pk-card{background:#141b26;color:#fff;width:min(430px,94vw);max-height:80vh;border-radius:18px;padding:14px;display:flex;flex-direction:column;box-shadow:0 16px 60px rgba(0,0,0,.6)}#btPackModal .bt-pk-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px}#btPackModal .bt-pk-head b{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#btPackModal .bt-pk-head small{color:#9fb2c9;flex:none}#btPackModal .bt-pk-close{background:#223047!important;border:none!important;color:#fff!important;border-radius:10px;padding:7px 12px;cursor:pointer;font-size:13px}#btPackModal .bt-pk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:10px;overflow:auto;padding:4px}#btPackModal .bt-pk-grid img{width:100%;border-radius:10px;background:#0d121c;cursor:pointer;transition:transform .12s}#btPackModal .bt-pk-grid img:hover{transform:scale(1.06)}#btPackModal .bt-pk-hint{font-size:11px;color:#9fb2c9;margin:10px 4px 0}#btPackModal .bt-pk-del{background:#3a1f26!important;border:none!important;color:#ff9d9d!important;border-radius:10px;padding:7px 12px;cursor:pointer;font-size:13px;margin-right:6px}';
  document.head.appendChild(css);
  async function btRefreshStickers(){
    try{if(typeof refreshStickers==='function'){await refreshStickers();return true}}catch(e){}
    try{if(typeof window.refreshStickers==='function'){await window.refreshStickers();return true}}catch(e){}
    try{location.reload();return true}catch(e){}
    return false
  }
  async function btDeleteSticker(row){
    if(!row||!row.id)return;
    var label=(row.name||'\u30B9\u30BF\u30F3\u30D7')+(row.pack_stickers?('\uFF08'+row.pack_stickers.length+'\u679A\uFF09'):'');
    if(!confirm('\u300C'+label+'\u300D\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F\\n\u3053\u306E\u7AEF\u672B\u306E\u30B9\u30BF\u30F3\u30D7\u4E00\u89A7\u304B\u3089\u6D88\u3048\u307E\u3059\u3002'))return;
    try{await API.remove('stickers',row.id);await btRefreshStickers();toast('\u30B9\u30BF\u30F3\u30D7\u3092\u524A\u9664\u3057\u307E\u3057\u305F')}
    catch(e){toast('\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F: '+(e&&e.message?e.message:''))}
  }
  function openPack(row){
    if(!row)return;
    var old=document.getElementById('btPackModal');if(old)old.remove();
    var mo=document.createElement('div');mo.id='btPackModal';
    var h='<div class="bt-pk-card"><div class="bt-pk-head"><b>'+esc(row.name||'LINE\u30B9\u30BF\u30F3\u30D7')+'</b><small>'+(row.sound?'\u{1F50A}\u97F3\u4ED8\u304D\u30FB':'')+(row.animated?'\u{1F3AC}\u52D5\u304F\u30FB':'')+row.pack_stickers.length+'\u679A</small><button class="bt-pk-del" id="btPkDel">\u524A\u9664</button><button class="bt-pk-close" id="btPkClose">\u9589\u3058\u308B</button></div><div class="bt-pk-grid" id="btPkGrid">';
    for(var i=0;i<row.pack_stickers.length;i++){h+='<img src="'+esc(row.pack_stickers[i])+'" data-btsticker="'+esc(row.pack_stickers[i])+'" alt="">'}
    h+='</div><p class="bt-pk-hint">\u30B9\u30BF\u30F3\u30D7\u3092\u30BF\u30C3\u30D7\u3059\u308B\u3068\u30C8\u30FC\u30AF\u306B\u9001\u4FE1\u3055\u308C\u307E\u3059</p></div>';
    mo.innerHTML=h;
    mo.addEventListener('click',function(e){if(e.target===mo)mo.remove()});
    document.body.appendChild(mo);
    document.getElementById('btPkClose').addEventListener('click',function(){mo.remove()});
    document.getElementById('btPkDel').addEventListener('click',async function(){
      if(!confirm('\u300C'+(row.name||'LINE\u30B9\u30BF\u30F3\u30D7')+'\u300D\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F\\n\u3053\u306E\u30D1\u30C3\u30AF\uFF08'+row.pack_stickers.length+'\u679A\uFF09\u304C\u4E00\u89A7\u304B\u3089\u6D88\u3048\u307E\u3059\u3002'))return;
      try{await API.remove('stickers',row.id);mo.remove();await btRefreshStickers();toast('\u30B9\u30BF\u30F3\u30D7\u3092\u524A\u9664\u3057\u307E\u3057\u305F')}
      catch(e){toast('\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
    });
    document.getElementById('btPkGrid').addEventListener('click',async function(e){
      var im=e.target.closest?e.target.closest('img[data-btsticker]'):null;if(!im)return;
      if(typeof activeConversationId==='undefined'||!activeConversationId||(typeof sendMessage!=='function')){toast('\u9001\u4FE1\u3059\u308B\u306B\u306F\u30C8\u30FC\u30AF\u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044');return}
      var sUrl=im.getAttribute('data-btsticker');
      if(Array.isArray(row.pack_sounds)){var si=row.pack_stickers.indexOf(sUrl);if(si>=0&&row.pack_sounds[si]){try{var au=new Audio(row.pack_sounds[si]);au.play().catch(function(){})}catch(e){}}}
      try{await sendMessage({type:'sticker',sticker_url:sUrl,sticker_sound:(Array.isArray(row.pack_sounds)&&row.pack_sounds[row.pack_stickers.indexOf(sUrl)])||null});mo.remove();toast('\u30B9\u30BF\u30F3\u30D7\u3092\u9001\u308A\u307E\u3057\u305F')}catch(err){toast('\u9001\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
    });
  }
  function btSoundMap(url){try{var rs=rows();for(var i=0;i<rs.length;i++){var r=rs[i];if(!r||!Array.isArray(r.pack_sounds)||!Array.isArray(r.pack_stickers))continue;var ix=r.pack_stickers.indexOf(url);if(ix>=0&&r.pack_sounds[ix])return r.pack_sounds[ix]}}catch(e){}return null}
  document.addEventListener('click',function(e){
    var el2=e.target&&e.target.closest?e.target.closest('.sticker-item,.sticker-card'):null;
    if(el2){try{var rs2=rows();var k2=el2.getAttribute('data-send')||((el2.querySelector('img')||{}).src||'');for(var i2=0;i2<rs2.length;i2++){var r2=rs2[i2];if(r2&&r2.image_url===k2&&Array.isArray(r2.pack_stickers)&&r2.pack_stickers.length){el2.setAttribute('data-send',r2.pack_stickers[0]);break}}}catch(e2){}}
    var im=e.target&&e.target.closest?e.target.closest('img'):null;if(!im)return;
    var src=im.getAttribute('src')||'';if(!src)return;
    var su=btSoundMap(src);if(!su)return;
    try{var a=new Audio(su);a.play().catch(function(){})}catch(err){}
  },true);
  window.__btOpenPack=openPack;
  /* \u52D5\u304F\u30B9\u30BF\u30F3\u30D7: \u521D\u56DE\u306F\u81EA\u52D5\u3067\u518D\u751F\u3057\u3001\u505C\u6B62\u5F8C\u306F\u30BF\u30C3\u30D7\u3067\u518D\u751F */
  (function(){
    var AUTO_MS=2600,REPLAY_MS=2600;
    var SEL='#messagesArea .msg-sticker img[src*="sticker_animation"]';
    function freeze(img){
      if(!img||!img.parentNode||img.__btFrozen||img.tagName!=='IMG')return;
      var w=img.clientWidth||0,h=img.clientHeight||0;
      if(!w||!h){img.__btT=setTimeout(function(){freeze(img)},400);return}
      try{
        var c=document.createElement('canvas'),nw=img.naturalWidth||w,nh=img.naturalHeight||h;
        c.width=nw;c.height=nh;c.getContext('2d').drawImage(img,0,0,nw,nh);
        c.className=(img.className||'')+' bt-anim-canvas';
        c.style.width=w+'px';c.style.height=h+'px';c.style.cursor='pointer';c.style.borderRadius='10px';
        c.title='\u30BF\u30C3\u30D7\u3067\u518D\u751F';c.__btAnimUrl=img.getAttribute('src');
        img.__btFrozen=1;clearTimeout(img.__btT);
        img.parentNode.replaceChild(c,img);
      }catch(e){}
    }
    function arm(img,ms){if(!img||img.__btArmed||img.__btFrozen)return;img.__btArmed=1;clearTimeout(img.__btT);img.__btT=setTimeout(function(){freeze(img)},ms||AUTO_MS)}
    function scan(root){
      var box=(root&&root.querySelectorAll)?root:document;
      try{var ims=box.querySelectorAll(SEL);for(var i=0;i<ims.length;i++)arm(ims[i],AUTO_MS)}catch(e){}
      try{if(box!==document&&box.matches&&box.matches(SEL))arm(box,AUTO_MS)}catch(e){}
    }
    document.addEventListener('click',function(e){
      var t=e.target;if(!t||t.tagName!=='CANVAS'||!t.__btAnimUrl)return;
      if(!t.closest||!t.closest('.msg-sticker'))return;
      e.preventDefault();e.stopPropagation();
      var img=document.createElement('img');
      img.setAttribute('src',t.__btAnimUrl);img.setAttribute('alt','\u30B9\u30BF\u30F3\u30D7');
      img.className=String(t.className||'').replace('bt-anim-canvas','').replace(/s+/g,' ').trim();
      if(t.parentNode)t.parentNode.replaceChild(img,t);
      arm(img,REPLAY_MS);
    },true);
    scan(document);
    try{new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){var n=ms[i].target;if(n&&n.nodeType===1)scan(n);else if(n&&n.parentNode)scan(n.parentNode)}}).observe(document.documentElement,{childList:true,subtree:true})}catch(e){}
  })();
  function enhance(){
    var map={};rows().forEach(function(r){if(r&&r.image_url)map[r.image_url]=r});
    document.querySelectorAll('.sticker-card,.sticker-item').forEach(function(el){
      var url=el.classList.contains('sticker-item')?(el.getAttribute('data-send')||''):(el.querySelector('img')?el.querySelector('img').src:'');
      var row=map[url];if(!row||el.__btPack)return;
      try{if(row.animated&&Array.isArray(row.pack_stickers)&&row.pack_stickers.length){var _u=el.getAttribute('data-send')||'';if(_u.indexOf('/product/')>=0){el.setAttribute('data-send',row.pack_stickers[0]);var _imq=el.querySelector('img');if(_imq)_imq.setAttribute('src',row.pack_stickers[0])}}}catch(e){}
      el.__btPack=1;el.classList.add(el.classList.contains('sticker-item')?'bt-sticker-item':'bt-sticker-card');
      if(packOf(row)){var bd=document.createElement('span');bd.className='bt-pack-badge';bd.textContent=(row.sound?'\u{1F50A}':(row.animated?'\u{1F3AC}':'\u{1F4E6}'))+row.pack_stickers.length+'\u679A';el.appendChild(bd);
        el.addEventListener('click',function(e){e.stopImmediatePropagation();e.preventDefault();openPack(row)},true);}
      (function(r){
        var t=null;
        el.addEventListener('touchstart',function(){if(t)clearTimeout(t);t=setTimeout(function(){t=null;btDeleteSticker(r)},650)},{passive:true});
        ['touchend','touchmove','touchcancel'].forEach(function(ev){el.addEventListener(ev,function(){if(t){clearTimeout(t);t=null}},{passive:true})});
        el.addEventListener('contextmenu',function(e){e.preventDefault();btDeleteSticker(r)});
      })(row);
    });
  }
  function ensureLineRow(){
    if(document.getElementById('btLineRow'))return;
    var anchor=document.getElementById('stickerGrid')||document.getElementById('stickerUrlInput')||document.getElementById('stickerFilesInput');
    var view=document.getElementById('stickersView');
    if(!anchor&&view)anchor=view.firstChild;
    if(!anchor)return;
    var row=document.createElement('div');row.id='btLineRow';
    row.style.cssText='display:flex;gap:8px;margin:0 0 12px;padding:10px;background:#101827;border:2px solid #42536a;border-radius:12px;flex-wrap:wrap';
    row.innerHTML='<input id="btLineUrlInput" type="text" placeholder="LINE\u30B9\u30BF\u30F3\u30D7\u306EURL\u3092\u8CBC\u308A\u4ED8\u3051\uFF08\u4F8B: store.line.me/stickershop/product/1263049/ja\uFF09" style="flex:1;min-width:180px;background:#05070c;color:#fff;border:2px solid #42536a;border-radius:9px;padding:10px"><button id="btLineImportBtn" type="button" style="background:#000;color:#fff;border:2px solid #fff;border-radius:9px;padding:10px 14px;font-weight:700;cursor:pointer">\u{1F4E6} LINE\u30B9\u30BF\u30F3\u30D7\u3092\u53D6\u308A\u8FBC\u3080</button>';
    row.parentNode=anchor.parentNode;anchor.parentNode.insertBefore(row,anchor);
    document.getElementById('btLineImportBtn').addEventListener('click',function(){var i=document.getElementById('btLineUrlInput');if(i)i.value=i.value.trim();smart()});
    document.getElementById('btLineUrlInput').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();smart()}});
  }
  new MutationObserver(function(){try{enhance();ensureLineRow()}catch(e){}}).observe(document.documentElement,{childList:true,subtree:true});
  if(document.readyState!=='loading'){try{enhance();ensureLineRow()}catch(e){}}else document.addEventListener('DOMContentLoaded',function(){try{enhance();ensureLineRow()}catch(e){}});
  if(document.readyState!=='loading')enhance();else document.addEventListener('DOMContentLoaded',enhance);
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
})();
<\/script>`;
var BAN_SCRIPT = `<script>(function(){
  if(window.__btBan)return;window.__btBan=1;
  var CACHE_KEY='bt_ban_active';
  function myId(){try{return localStorage.getItem('bt_current_user')}catch(e){return null}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function lock(){window.__btBanActive=1}
  try{(function(){var d=Object.getOwnPropertyDescriptor(Storage.prototype,'removeItem');if(d&&d.configurable){var orig=d.value;Object.defineProperty(Storage.prototype,'removeItem',{value:function(k){if(k==='bt_current_user'&&window.__btBanActive)return;return orig.call(this,k)},writable:true,configurable:true})}})()}catch(e){}
  var css=document.createElement('style');
  css.textContent='#btBanScreen{position:fixed;inset:0;z-index:2147483647;background:rgba(7,11,18,.97);display:none;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif}#btBanScreen .bt-ban-card{background:#0e1421;color:#fff;border:2px solid #42536a;border-radius:18px;max-width:430px;width:100%;max-height:88vh;overflow:auto;padding:26px 22px;text-align:center;box-shadow:0 16px 60px rgba(0,0,0,.8)}#btBanScreen .bt-ban-icon{font-size:40px;margin-bottom:6px}#btBanScreen h2{margin:4px 0 8px;font-size:19px}#btBanScreen .bt-ban-lead{color:#ffd9d9;font-weight:700;font-size:14px;line-height:1.7;margin:0 0 12px}#btBanScreen .bt-ban-box{background:#101827;border:1px solid #2a3950;border-radius:10px;padding:10px 12px;text-align:left;font-size:13px;line-height:1.6;color:#e7eef7;margin:8px 0}#btBanScreen .bt-ban-box b{color:#9fb2c9;font-size:12px}#btBanScreen .bt-ban-appeal{border-top:1px solid #2a3950;margin-top:14px;padding-top:12px;text-align:left}#btBanScreen .bt-ban-appeal p{font-size:13px;color:#c7d3e2;margin:0 0 8px}#btBanScreen textarea{width:100%;box-sizing:border-box;min-height:84px;background:#05070c;color:#fff;border:2px solid #42536a;border-radius:10px;padding:10px;font-size:14px;resize:vertical}#btBanScreen button{width:100%;margin-top:10px;background:#000!important;color:#fff!important;border:2px solid #fff!important;border-radius:10px;padding:12px;font-size:15px;font-weight:700;cursor:pointer}#btBanScreen #btAppealOk{color:#8fd49f;font-size:13px;margin:8px 0 0}';
  document.head.appendChild(css);
  function ensure(){var s=document.getElementById('btBanScreen');if(s)return s;s=document.createElement('div');s.id='btBanScreen';document.body.appendChild(s);return s}
  function box(t,b){return b?'<div class="bt-ban-box"><b>'+esc(t)+'</b><br>'+esc(b)+'</div>':''}
  function show(st){
    var s=ensure();lock();
    try{sessionStorage.setItem(CACHE_KEY,'1')}catch(e){}
    var self=st&&st.selfDeleted;
    var title=self?'\u30A2\u30AB\u30A6\u30F3\u30C8\u3092\u524A\u9664\u3057\u307E\u3057\u305F':'\u30A2\u30AB\u30A6\u30F3\u30C8\u304C\u524A\u9664\u3055\u308C\u307E\u3057\u305F';
    var lead=self?'\u3053\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u524A\u9664\u3055\u308C\u307E\u3057\u305F\u3002':'\u5229\u7528\u898F\u7D04\u306B\u53CD\u3057\u305F\u305F\u3081\u3001\u3053\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u524A\u9664\u3055\u308C\u307E\u3057\u305F\u3002';
    var h='<div class="bt-ban-card"><div class="bt-ban-icon">&#9940;</div><h2>'+esc(title)+'</h2><p class="bt-ban-lead">'+esc(lead)+'</p>';
    h+=box('\u9055\u53CD\u5185\u5BB9',st&&st.reason);
    h+=box('\u7BA1\u7406\u8005\u304B\u3089\u306E\u30E1\u30C3\u30BB\u30FC\u30B8',st&&st.message);
    h+=box('\u7BA1\u7406\u8005\u304B\u3089\u306E\u8FD4\u4FE1',st&&st.appealMessage);
    if(!self){
      h+='<div class="bt-ban-appeal"><p>\u8AA4\u3063\u305F\u524A\u9664\u30FB\u505C\u6B62\u3068\u601D\u308F\u308C\u308B\u5834\u5408\u306F\u3001\u7BA1\u7406\u8005\u3078\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u9001\u308C\u307E\u3059\u3002</p>';
      h+='<textarea id="btAppealText" maxlength="2000" placeholder="\u72B6\u6CC1\u3092\u8A73\u3057\u304F\u3054\u8A18\u5165\u304F\u3060\u3055\u3044"></textarea>';
      h+='<button id="btAppealSend" type="button">\u7BA1\u7406\u8005\u3078\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u9001\u308B</button>';
      h+='<p id="btAppealOk" style="display:none">\u9001\u4FE1\u3057\u307E\u3057\u305F\u3002\u7BA1\u7406\u8005\u304B\u3089\u306E\u8FD4\u4FE1\u3092\u304A\u5F85\u3061\u304F\u3060\u3055\u3044\u3002</p></div>';
    }
    h+='</div>';
    s.innerHTML=h;s.style.display='flex';
    var btn=document.getElementById('btAppealSend');
    if(btn)btn.addEventListener('click',async function(){
      var ta=document.getElementById('btAppealText');var v=ta?ta.value.trim():'';
      if(!v){if(typeof showToast==='function')showToast('\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044');else alert('\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044');return}
      btn.disabled=true;btn.textContent='\u9001\u4FE1\u4E2D...';
      try{
        await fetch('/tables/appeals',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:myId()||'',message:v.slice(0,2000),status:'open',created_at:Date.now()})});
        var ok=document.getElementById('btAppealOk');if(ok)ok.style.display='block';btn.textContent='\u9001\u4FE1\u3057\u307E\u3057\u305F';ta.value='';ta.disabled=true;
      }catch(e){btn.disabled=false;btn.textContent='\u7BA1\u7406\u8005\u3078\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u9001\u308B'}
    });
  }
  function hide(){try{if(sessionStorage.getItem(CACHE_KEY))sessionStorage.removeItem(CACHE_KEY)}catch(e){}window.__btBanActive=0;var s=document.getElementById('btBanScreen');if(s)s.style.display='none'}
  async function check(){
    var id=myId();if(!id)return;
    var r;try{r=await fetch('/api/account-status/'+encodeURIComponent(id),{cache:'no-store'})}catch(e){return}
    if(r.status===404){show({});return}
    var j=null;try{j=await r.json()}catch(e){return}
    if(j&&j.ok&&(j.banned||j.deleted))show(j);
    else if(j&&j.ok&&!j.banned&&!j.deleted)hide();
  }
  try{if(sessionStorage.getItem(CACHE_KEY)){lock();var s=ensure();s.innerHTML='<div class="bt-ban-card"><div class="bt-ban-icon">&#9940;</div><h2>\u30A2\u30AB\u30A6\u30F3\u30C8\u304C\u524A\u9664\u3055\u308C\u307E\u3057\u305F</h2><p class="bt-ban-lead">\u5229\u7528\u898F\u7D04\u306B\u53CD\u3057\u305F\u305F\u3081\u3001\u3053\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u524A\u9664\u3055\u308C\u307E\u3057\u305F\u3002</p></div>';s.style.display='flex'}}catch(e){}
  window.__btBanDebug={show:show,check:check};
  var t=null;function boot(){if(t)clearInterval(t);check();t=setInterval(check,45000)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
<\/script>`;
var STALE_MARKERS = ["if(window.__btMsg)return", "if(window.__btKeep)return", "if(window.__btMediaShim)return", "if(window.__btCall)return", "if(window.__btGroup)return", "if(window.__btStickerShim)return", "if(window.__btBan)return", "BT 0925-", "BT 0926-"];
function stripStaleInjection(html) {
  try {
    return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (block) => {
      for (const m of STALE_MARKERS)
        if (block.indexOf(m) >= 0)
          return "";
      return block;
    });
  } catch (e) {
    return html;
  }
}
__name(stripStaleInjection, "stripStaleInjection");
__name2(stripStaleInjection, "stripStaleInjection");
__name22(stripStaleInjection, "stripStaleInjection");
var ADS_SHIM = `<script>(function(){
if(window.__btAds)return;window.__btAds=1;
var SKIP=10;
var ADS=[
{l:'PR',t:'BlueTalk Pro \u3092\u4F7F\u3063\u3066\u307F\u3088\u3046',d:'\u540D\u524D\u306E\u6A2A\u306B\u9752\u3044PRO\u30D0\u30C3\u30B8\u30FB\u5E83\u544A\u3082\u4E00\u5207\u8868\u793A\u3055\u308C\u306A\u3044',c1:'#1877f2',c2:'#6cc0ff',cta:'Pro\u306E\u8A73\u7D30\u3092\u898B\u308B',e:'\u{1F680}',u:'/ad/bluetalkpro.html'},
{l:'PR',t:'\u5E83\u544A\u306A\u3057\u3067\u4F7F\u3046\u306A\u3089 Pro',d:'Pro\u306E\u5229\u7528\u8005\u306F\u3053\u306E\u5E83\u544A\u3082\u542B\u3081\u3066\u5168\u90E8\u8868\u793A\u3055\u308C\u306A\u304F\u306A\u308B',c1:'#5b4ddb',c2:'#8f7bff',cta:'\u8A73\u7D30\u306F\u3053\u3061\u3089',e:'\u26A1',u:'/ad/bluetalkpro.html'}
];
var i=0,paintBar=null,sent=0,wasCall=false,popN=0,POSN=0;
var PPOS=['right:10px;bottom:70px','left:10px;bottom:70px','right:10px;top:78px','left:10px;top:78px','right:10px;bottom:262px'];
var LAST=null;function nxt(){var a=ADS[i%ADS.length];i++;LAST=a;return a}
function el(tag,css,html){var d=document.createElement(tag);if(css)d.style.cssText=css;if(html!==undefined)d.innerHTML=html;return d}
function vis(id){var n=document.getElementById(id);if(!n)return false;var r=n.getBoundingClientRect();if(r.width<2||r.height<2)return false;var s=getComputedStyle(n);return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>0.05}
function incall(){return vis('callOverlay')||vis('incomingCallToast')}
function toast(msg){var t=el('div','position:fixed !important;left:50%;transform:translateX(-50%);bottom:92px;z-index:2147483646;background:rgba(10,16,28,.95) !important;color:#e8f0fb !important;border:1px solid #2a3d5c;padding:10px 16px;border-radius:12px;font:600 13px system-ui,sans-serif;max-width:88vw;text-align:center');t.textContent=msg;document.body.appendChild(t);setTimeout(function(){if(t.parentNode)t.remove()},2800)}
function purge(){
['btAdFull','btAdBar','btAdUp'].forEach(function(k){var n=document.getElementById(k);if(n)n.remove()});
var ps=document.querySelectorAll('.btAdPopW');for(var i=0;i<ps.length;i++)if(ps[i].parentNode)ps[i].parentNode.removeChild(ps[i]);
}
function demo(){toast('\u30C7\u30E2\u5E83\u544A\u306E\u30B5\u30A4\u30C8\u3092\u65B0\u3057\u3044\u30BF\u30D6\u3067\u958B\u304D\u307E\u3059\uFF08\u5B9F\u5728\u306E\u30B5\u30FC\u30D3\u30B9\u3067\u306F\u3042\u308A\u307E\u305B\u3093\uFF09');try{if(LAST&&LAST.u)window.open(LAST.u,'_blank','noopener')}catch(e){}}
function head(){
var st=document.createElement('style');
st.textContent='@keyframes btAdIn{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}@keyframes btAdPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}.btAdIn{animation:btAdIn .35s ease-out}.btAdPulse{animation:btAdPulse 1.5s infinite}#btAdFull button,#btAdBar button,#btAdPop button,#btAdUp button,#btAdCta{-webkit-appearance:none !important;appearance:none !important;text-shadow:none !important;font-family:system-ui,sans-serif !important}';
document.head.appendChild(st);
}
function interstitial(after){
if(document.getElementById('btAdFull')){if(after)after();return}
if(incall()){if(after)after();return}
var c=nxt();
var w=el('div','position:fixed !important;inset:0;z-index:2147483600;background:rgba(2,6,14,.88) !important;display:flex;align-items:center;justify-content:center;padding:14px;font-family:system-ui,sans-serif');
w.id='btAdFull';
var card=el('div','position:relative;width:100%;max-width:420px;border-radius:18px;overflow:hidden;background:#fff !important;color:#12161f !important;box-shadow:0 30px 90px rgba(0,0,0,.6)');
card.className='btAdIn';
card.innerHTML='<div style="position:relative;height:168px;background:linear-gradient(135deg,'+c.c1+','+c.c2+');display:flex;align-items:center;justify-content:center"><span style="font-size:54px">'+c.e+'</span><span style="position:absolute;top:9px;left:9px;font-size:10px;letter-spacing:.14em;color:#fff;background:rgba(0,0,0,.42);padding:3px 8px;border-radius:20px">'+c.l+'</span><span style="position:absolute;bottom:8px;right:10px;font-size:10px;color:rgba(255,255,255,.9)">AD</span></div><div style="padding:16px 16px 14px"><b style="font-size:18px;display:block;line-height:1.35;color:#12161f">'+c.t+'</b><p style="margin:6px 0 14px;font-size:13px;color:#59636f;line-height:1.6">'+c.d+'</p><button id="btAdCta" style="width:100% !important;padding:13px !important;border:0 !important;border-radius:9999px !important;font:700 15px system-ui !important;color:#fff !important;background:linear-gradient(135deg,'+c.c1+','+c.c2+') !important;cursor:pointer">'+c.cta+'</button><p style="margin:10px 0 0;font-size:10.5px;color:#9aa3af;text-align:center;line-height:1.6">\u30C7\u30E2\u7528\u306E\u67B6\u7A7A\u306E\u5E83\u544A\u3067\u3059\u3002\u5B9F\u969B\u306E\u5546\u54C1\u30FB\u30B5\u30FC\u30D3\u30B9\u3067\u306F\u3042\u308A\u307E\u305B\u3093\u3002</p></div>';
var skipCss='position:absolute;top:10px;right:10px;border:0 !important;border-radius:9999px !important;padding:9px 14px !important;font:700 12px system-ui !important;background:rgba(0,0,0,.5) !important;color:#fff !important;cursor:default;z-index:6;transition:all .3s';
var skip=el('button',skipCss);
skip.textContent='\u5E83\u544A\u3092\u9589\u3058\u308B\u307E\u3067 '+SKIP;
var POS=['top:10px;right:10px','top:52%;left:14px','bottom:78px;right:16px','top:64px;left:16px'];
var t=SKIP,k=0;
var iv=setInterval(function(){
t--;
if(t<=0){clearInterval(iv);skip.style.cssText='position:absolute;top:10px;right:10px;border:0 !important;border-radius:9999px !important;padding:9px 14px !important;font:700 12px system-ui !important;background:#12161f !important;color:#fff !important;cursor:pointer;z-index:7';skip.textContent='\u5E83\u544A\u3092\u9589\u3058\u308B \u2715';return}
skip.textContent='\u5E83\u544A\u3092\u9589\u3058\u308B\u307E\u3067 '+t;
k++;skip.style.cssText='position:absolute;'+POS[k%POS.length]+';border:0 !important;border-radius:9999px !important;padding:9px 14px !important;font:700 12px system-ui !important;background:rgba(0,0,0,.5) !important;color:#fff !important;cursor:default;z-index:6;transition:all .3s';
},1000);
skip.onclick=function(){if(t>0){toast('\u3053\u306E\u5E83\u544A\u306F\u3042\u3068 '+t+' \u79D2\u3067\u9589\u3058\u3089\u308C\u307E\u3059');return}w.remove();if(after)after()};
card.appendChild(skip);
w.appendChild(card);
document.body.appendChild(w);
document.getElementById('btAdCta').onclick=demo;
}
function banner(){
if(document.getElementById('btAdBar'))return;
if(incall())return;
var b=el('div','position:fixed !important;left:0 !important;right:0 !important;bottom:0 !important;top:auto !important;z-index:2147483000 !important;background:#0b1220 !important;border-top:1px solid #24334d;padding:9px 12px;display:flex !important;align-items:center;gap:10px;font-family:system-ui,sans-serif;box-shadow:0 -10px 30px rgba(0,0,0,.45)');
b.id='btAdBar';
paintBar=function(){
if(!document.getElementById('btAdBar'))return;
var c=nxt();
b.innerHTML='';
var ic=el('span','font-size:22px;flex:0 0 auto');
ic.textContent=c.e;
var tx=el('div','flex:1;min-width:0');
tx.innerHTML='<div style="font:700 13px system-ui;color:#eaf2ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+c.t+'</div><div style="font:11px system-ui;color:#93a6c2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+c.d+'</div>';
var ct=el('button','flex:0 0 auto;border:0 !important;border-radius:9999px !important;padding:7px 12px !important;font:700 11px system-ui !important;color:#fff !important;background:linear-gradient(135deg,'+c.c1+','+c.c2+') !important;cursor:pointer');
ct.textContent=c.cta;ct.className='btAdPulse';
var x=el('button','flex:0 0 auto;border:0 !important;background:transparent !important;color:#5b6b85 !important;font-size:13px !important;line-height:1 !important;padding:2px !important;cursor:pointer');
x.textContent='\u2715';
var lab=el('span','position:absolute;left:5px;top:2px;font:9px system-ui;color:#42536e');
lab.textContent='\u5E83\u544A';
x.onclick=function(){b.remove();setTimeout(banner,9000)};
ct.onclick=demo;
b.appendChild(ic);b.appendChild(tx);b.appendChild(ct);b.appendChild(x);b.appendChild(lab);
};
document.body.appendChild(b);
paintBar();
}
function popup(){
if(incall())return;
var c=nxt();
var n=document.querySelectorAll('.btAdPopW');
if(n.length>=5&&n[0].parentNode)n[0].parentNode.removeChild(n[0]);
var base='position:fixed;z-index:2147483100;width:248px;max-width:calc(100vw - 20px);background:#fff !important;color:#141a24 !important;border-radius:12px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.5);font-family:system-ui,sans-serif';
var p=el('div',base+';'+PPOS[POSN%PPOS.length]);
POSN++;
p.className='btAdPopW btAdIn';
p.innerHTML='<div style="height:56px;background:linear-gradient(135deg,'+c.c1+','+c.c2+');display:flex;align-items:center;justify-content:center;font-size:26px">'+c.e+'</div><div style="padding:9px 10px 11px"><b style="font-size:12.5px;display:block;line-height:1.4;color:#141a24">'+c.t+'</b><p style="margin:4px 0 8px;font-size:11px;color:#5d6b80;line-height:1.5">'+c.d+'</p><button class="btAdPopCta" style="width:100% !important;border:0 !important;border-radius:9999px !important;padding:8px !important;font:700 11.5px system-ui !important;color:#fff !important;background:linear-gradient(135deg,'+c.c1+','+c.c2+') !important;cursor:pointer">'+c.cta+'</button></div><button class="btAdPopX" style="position:absolute;top:4px;right:4px;width:19px;height:19px;border:0 !important;border-radius:50% !important;background:rgba(0,0,0,.55) !important;color:#fff !important;font-size:10px !important;line-height:1 !important;padding:0 !important;cursor:pointer">\u2715</button>';
document.body.appendChild(p);
p.querySelector('.btAdPopX').onclick=function(){p.remove()};
p.querySelector('.btAdPopCta').onclick=demo;
}
function upsell(){
if(document.getElementById('btAdUp'))return;
if(incall())return;
var w=el('div','position:fixed !important;inset:0;z-index:2147483500;background:rgba(2,6,14,.78) !important;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif');
w.id='btAdUp';
var card=el('div','position:relative;width:100%;max-width:360px;background:#0e1728 !important;border:1px solid #24344f;border-radius:18px;padding:20px;color:#e7eefb !important;text-align:center');
card.className='btAdIn';
card.innerHTML='<div style="font-size:34px">\u{1F645}</div><b style="display:block;font-size:17px;margin:8px 0 6px">\u5E83\u544A\u304C\u3046\u308B\u3055\u3044\u3067\u3059\u304B\uFF1F</b><p style="margin:0 0 14px;font-size:12.5px;color:#9fb1cb;line-height:1.7">\u300CBlueTalk Pro\uFF08\u6E96\u5099\u4E2D\uFF09\u300D\u306A\u3089\u5E83\u544A\u304C\u6D88\u3048\u307E\u3059\u3002\u7BA1\u7406\u8005\u306B\u76F8\u8AC7\u3057\u3066\u307F\u3066\u304F\u3060\u3055\u3044\u3002</p><button id="btAdUpClose" style="width:100% !important;border:0 !important;border-radius:9999px !important;padding:12px !important;font:700 13px system-ui !important;color:#04101f !important;background:linear-gradient(135deg,#7db4ff,#4fa3ff) !important;cursor:pointer">\u5E83\u544A\u306A\u3057\u3067\u4F7F\u3046</button><p style="margin:10px 0 0;font-size:10.5px;color:#68798f">\u203B\u30C7\u30E2\u8868\u793A\u3067\u3059\u3002\u5B9F\u969B\u306E\u8AB2\u91D1\u306F\u3042\u308A\u307E\u305B\u3093\u3002</p>';
w.appendChild(card);
document.body.appendChild(w);
document.getElementById('btAdUpClose').onclick=function(){w.remove()};
}
function start(){
head();
setTimeout(interstitial,1500);
banner();
var tick=0;
setInterval(function(){
if(paintBar)paintBar();
popup();
tick++;
if(tick%6===0)interstitial();
},5000);
setTimeout(upsell,60000);
setInterval(function(){if(!document.getElementById('btAdBar'))banner()},5000);
setInterval(function(){
var c=incall();
if(c&&!wasCall){wasCall=true;purge()}
else if(!c&&wasCall){wasCall=false;banner()}
},2000);
document.addEventListener('click',function(e){
var t=e.target;
if(t&&t.closest&&t.closest('#sendMessageBtn')){sent++;if(sent%5===0)setTimeout(function(){interstitial()},900)}
},true);
}
function boot(){
try{
if(window.__btAdOn!==true)return;
var me=null;try{var __raw=localStorage.getItem('bt_current_user');me=__raw?JSON.parse(__raw):null}catch(e){me=null}
if(me&&(me.ads_off||me.pro))return;
var __id=(me&&me.id)||null;
try{var __rid=localStorage.getItem('bt_current_user');if(!__id&&__rid&&__rid.charAt(0)!=='{'&&__rid.charAt(0)!=='[')__id=__rid}catch(e){}
if(!__id)return;
fetch('/tables/users/'+encodeURIComponent(__id),{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(u){
var row=Array.isArray(u)?u[0]:u;
if(!row||(row.ads_off||row.pro))return;
start();
}).catch(function(){return})
}catch(e){}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();<\/script>`;
var RESCUE_SHIM = `<script>(function(){
if(window.__btRescue)return;window.__btRescue=1;
try{
var of=window.fetch;
window.fetch=function(u,o){
  var s='';try{s=(typeof u==='string')?u:((u&&u.url)||'')}catch(e){}
  var hot=(s.indexOf('/tables/messages')>=0||s.indexOf('/tables/conversations')>=0||s.indexOf('/tables/calls')>=0||s.indexOf('/tables/signals')>=0||s.indexOf('/bt-big/')>=0||s.indexOf('/bt-media')>=0);
  var f;try{f=of.apply(this,arguments)}catch(e){return Promise.reject(e)}
  if(!hot)return f;
  return f.catch(function(e){
    return new Promise(function(res,rej){
      setTimeout(function(){
        try{var u2=(typeof u==='string')?u:new Request(u,Object.assign({},o||{},{cache:'no-store'}));res(of.call(window,u2,o))}catch(e2){rej(e2)}
      },450);
    });
  });
};
}catch(e){}
})();<\/script>`;
var LOOK_SHIM = `<script>(function(){
if(window.__btLook)return;window.__btLook=1;
var NAMES={blue:'\u9752',green:'\u7DD1',purple:'\u7D2B',orange:'\u30AA\u30EC\u30F3\u30B8',pink:'\u30D4\u30F3\u30AF',mono:'\u9ED2'};
var CSS='';
var TH={blue:['#1877f2','#0f3d6e'],green:['#2fb344','#124a1c'],purple:['#7a2ff0','#331060'],orange:['#f27a1a','#7a3a00'],pink:['#e0532f','#6e1a3a'],mono:['#475569','#111827']};
Object.keys(TH).forEach(function(k){
  var c=TH[k];
  CSS+='html[data-bt-look="'+k+'"]{--bt-primary:'+c[0]+'!important;--bt-primary-light:'+c[1]+'!important;--bt-accent:'+c[0]+'!important}';
  CSS+='html[data-bt-look="'+k+'"] .nav-item.active{background:linear-gradient(180deg,'+c[0]+','+c[1]+')!important;color:#fff!important}';
  CSS+='html[data-bt-look="'+k+'"] button{background:'+c[0]+'!important;border-color:'+c[0]+'!important}';
  CSS+='html[data-bt-look="'+k+'"] .brand,html[data-bt-look="'+k+'"] .nav-rail .brand{background:linear-gradient(180deg,'+c[0]+','+c[1]+')!important}';
});
CSS+='html[data-bt-tabpos="top"] .nav-rail{top:0!important;bottom:auto!important;left:0!important;right:0!important;border-radius:0 0 22px 22px!important;border-width:0 0 1px 0!important}';
CSS+='@media (max-width:760px){html[data-bt-tabpos="top"] .app-shell{padding-top:calc(76px + env(safe-area-inset-top))!important;padding-bottom:0!important}}';
CSS+='@media (min-width:761px){html[data-bt-tabpos="top"] .nav-rail{flex-direction:row!important;width:auto!important;height:58px!important;align-items:center}}';
CSS+='.bt-look-card{background:#fff;border-radius:14px;padding:14px;margin:10px 12px;box-shadow:0 2px 10px rgba(20,40,80,.07);font-family:system-ui,sans-serif}';
CSS+='.bt-look-card h3{font-size:14px;margin-bottom:8px;border-left:4px solid #1877f2;padding-left:8px}';
CSS+='.bt-look-sw{width:34px;height:34px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 2px #d0d7e2;cursor:pointer;display:inline-block;margin:2px}';
CSS+='.bt-look-sw.sel{box-shadow:0 0 0 3px #1877f2}';
CSS+='.bt-look-pos{display:flex;gap:8px;margin-top:10px}';
CSS+='.bt-look-pos button{flex:1;padding:10px;border-radius:10px;border:1.5px solid #c7d9ee;background:#f5f8fc;color:#24344d;font:700 13px system-ui;cursor:pointer}';
CSS+='.bt-look-pos button.sel{background:#1877f2;color:#fff;border-color:#1877f2}';
CSS+='.bt-look-note{font-size:11px;color:#8a93a3;margin-top:8px}';
var st=document.createElement('style');st.id='btLookCss';st.textContent=CSS;document.head.appendChild(st);
function apply(){
  var look=null;try{look=JSON.parse(localStorage.getItem('bt_look_v1')||'null')}catch(e){}
  var color=(look&&look.color)||window.__btTheme||'blue';
  if(!TH[color])color='blue';
  document.documentElement.setAttribute('data-bt-look',color);
  var tp=(look&&look.tabpos)||'bottom';
  if(tp==='top')document.documentElement.setAttribute('data-bt-tabpos','top');else document.documentElement.removeAttribute('data-bt-tabpos');
  var sel=document.querySelectorAll('.bt-look-sw');
  for(var i=0;i<sel.length;i++)sel[i].className='bt-look-sw'+(sel[i].getAttribute('data-c')===color?' sel':'');
  var pb=document.getElementById('btPosBottom'),pt=document.getElementById('btPosTop');
  if(pb)pb.className=tp==='bottom'?'sel':'';
  if(pt)pt.className=tp==='top'?'sel':'';
}
function save(p,v){var look=null;try{look=JSON.parse(localStorage.getItem('bt_look_v1')||'null')||{}}catch(e){look={}}
  if(v===null){delete look[p]}else{look[p]=v}
  try{localStorage.setItem('bt_look_v1',JSON.stringify(look))}catch(e2){}
  apply();
}
function inject(){
  var pn=document.getElementById('profileName');
  if(!pn||document.getElementById('btLookCard'))return false;
  var host=pn.closest('section')||pn.closest('div')||pn.parentNode;
  var card=document.createElement('div');card.id='btLookCard';card.className='bt-look-card';
  var sw='';Object.keys(TH).forEach(function(k){sw+='<span class="bt-look-sw" data-c="'+k+'" style="background:linear-gradient(135deg,'+TH[k][0]+','+TH[k][1]+')" title="'+(NAMES[k]||k)+'"></span>'});
  card.innerHTML='<h3>\u5916\u89B3\uFF08\u3053\u306E\u7AEF\u672B\u3060\u3051\u306B\u53CD\u6620\uFF09</h3><div style="display:flex;gap:4px;flex-wrap:wrap">'+sw+'</div>'
   +'<div class="bt-look-pos"><button id="btPosBottom">\u30E1\u30CB\u30E5\u30FC: \u4E0B</button><button id="btPosTop">\u30E1\u30CB\u30E5\u30FC: \u4E0A</button></div>'
   +'<div class="bt-look-note">\u8272\u306F\u81EA\u5206\u306E\u7AEF\u672B\u306B\u306E\u307F\u9069\u7528\u3055\u308C\u307E\u3059\uFF08\u307F\u3093\u306A\u306B\u306F\u5F71\u97FF\u3057\u307E\u305B\u3093\uFF09</div>';
  host.appendChild(card);
  var sws=card.querySelectorAll('.bt-look-sw');
  for(var i=0;i<sws.length;i++)sws[i].onclick=function(){save('color',this.getAttribute('data-c'))};
  document.getElementById('btPosBottom').onclick=function(){save('tabpos','bottom')};
  document.getElementById('btPosTop').onclick=function(){save('tabpos','top')};
  apply();
  return true;
}
apply();
var n=0,iv=setInterval(function(){n++;if(inject()||n>120)clearInterval(iv)},500);
document.addEventListener('click',function(){setTimeout(function(){var pn=document.getElementById('profileName');if(pn&&!document.getElementById('btLookCard'))inject()},600)},true);
})();<\/script>`;
var KEEP_SHIM = `<script>(function(){
  if(window.__btKeep)return;window.__btKeep=1;
  var TABLE='keep_memos';
  var TERMS_KEY='bluetalk_keep_terms_v1';
  var TERMS=[
    '\u672C\u898F\u7D04\u306F\u3001BlueTalk\uFF08\u4EE5\u4E0B\u300C\u672C\u30B5\u30FC\u30D3\u30B9\u300D\uFF09\u304C\u63D0\u4F9B\u3059\u308B\u300CKeep\u30E1\u30E2\u300D\uFF08\u4EE5\u4E0B\u300C\u672C\u6A5F\u80FD\u300D\uFF09\u306E\u5229\u7528\u6761\u4EF6\u3092\u5B9A\u3081\u308B\u3082\u306E\u3067\u3059\u3002',
    '\u672C\u6A5F\u80FD\u306F\u3001\u5229\u7528\u8005\u672C\u4EBA\u304C\u81EA\u5206\u7528\u306E\u30E1\u30E2\u3084\u30EA\u30F3\u30AF\u3001\u753B\u50CF\u306A\u3069\u3092\u4FDD\u5B58\u3057\u3001\u3042\u3068\u304B\u3089\u53D6\u308A\u51FA\u305B\u308B\u975E\u516C\u958B\u306E\u6A5F\u80FD\u3067\u3059\u3002\u4FDD\u5B58\u3057\u305F\u5185\u5BB9\u306F\u672C\u4EBA\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u306B\u7D10\u3065\u304D\u3001\u4ED6\u306E\u5229\u7528\u8005\u306B\u306F\u8868\u793A\u3055\u308C\u307E\u305B\u3093\u3002',
    '\u4FDD\u5B58\u3067\u304D\u308B\u5185\u5BB9\u306F\u3001\u30C6\u30AD\u30B9\u30C8\u30E1\u30E2\u3001URL\u3001\u304A\u3088\u3073\u753B\u50CF\u30FB\u52D5\u753B\u30FB\u30D5\u30A1\u30A4\u30EB\u306A\u3069\u306E\u6DFB\u4ED8\u3067\u3059\u3002\u6DFB\u4ED8\u306E\u5BB9\u91CF\u306F\u672C\u30B5\u30FC\u30D3\u30B9\u306E\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E0A\u9650\u8A2D\u5B9A\u306B\u5F93\u3044\u307E\u3059\u3002',
    '\u6B21\u306E\u5185\u5BB9\u3092\u4FDD\u5B58\u3057\u306A\u3044\u3067\u304F\u3060\u3055\u3044\u3002\u6CD5\u4EE4\u306B\u9055\u53CD\u3059\u308B\u5185\u5BB9\u3001\u7B2C\u4E09\u8005\u306E\u8457\u4F5C\u6A29\u30FB\u8096\u50CF\u6A29\u30FB\u30D7\u30E9\u30A4\u30D0\u30B7\u30FC\u7B49\u306E\u6A29\u5229\u3092\u4FB5\u5BB3\u3059\u308B\u5185\u5BB9\u3001\u672C\u30B5\u30FC\u30D3\u30B9\u306E\u904B\u55B6\u3092\u59A8\u3052\u308B\u5185\u5BB9\u3002\u672C\u6A5F\u80FD\u306F\u975E\u516C\u958B\u3067\u3059\u304C\u3001\u7981\u6B62\u5185\u5BB9\u304C\u78BA\u8A8D\u3055\u308C\u305F\u5834\u5408\u306F\u7BA1\u7406\u8005\u304C\u524A\u9664\u3059\u308B\u3053\u3068\u304C\u3042\u308A\u307E\u3059\u3002',
    '\u4FDD\u5B58\u5BB9\u91CF\u306F\u672C\u30B5\u30FC\u30D3\u30B9\u5168\u4F53\u306E\u4FDD\u5B58\u67A0\u3092\u5171\u6709\u3057\u307E\u3059\u3002\u4E0A\u9650\u306B\u9054\u3059\u308B\u3068\u65B0\u3057\u304F\u4FDD\u5B58\u3067\u304D\u306A\u304F\u306A\u308A\u307E\u3059\u3002',
    '\u30E1\u30E2\u306F\u6697\u53F7\u5316\u3055\u308C\u305A\u306B\u4FDD\u5B58\u3055\u308C\u307E\u3059\u3002\u30D1\u30B9\u30EF\u30FC\u30C9\u3084\u30AB\u30FC\u30C9\u756A\u53F7\u306A\u3069\u306E\u6A5F\u5BC6\u60C5\u5831\u306E\u4FDD\u5B58\u306F\u63A8\u5968\u3057\u307E\u305B\u3093\u3002',
    '\u672C\u6A5F\u80FD\u306B\u81EA\u52D5\u30D0\u30C3\u30AF\u30A2\u30C3\u30D7\u306F\u3042\u308A\u307E\u305B\u3093\u3002\u5229\u7528\u8005\u304C\u524A\u9664\u3057\u305F\u30E1\u30E2\u3001\u304A\u3088\u3073\u30A2\u30AB\u30A6\u30F3\u30C8\u524A\u9664\u306B\u4F34\u3046\u30E1\u30E2\u306F\u5FA9\u5143\u3067\u304D\u307E\u305B\u3093\u3002',
    '\u672C\u6A5F\u80FD\u306E\u5229\u7528\u306B\u3088\u308A\u751F\u3058\u305F\u640D\u5BB3\u306B\u3064\u3044\u3066\u3001\u904B\u55B6\u306F\u6545\u610F\u307E\u305F\u306F\u91CD\u5927\u306A\u904E\u5931\u304C\u3042\u308B\u5834\u5408\u3092\u9664\u304D\u3001\u8CAC\u4EFB\u3092\u8CA0\u3044\u307E\u305B\u3093\u3002',
    '\u904B\u55B6\u306F\u3001\u672C\u6A5F\u80FD\u306E\u5185\u5BB9\u3092\u5909\u66F4\u3057\u3001\u307E\u305F\u306F\u63D0\u4F9B\u3092\u7D42\u4E86\u3059\u308B\u3053\u3068\u304C\u3042\u308A\u307E\u3059\u3002\u91CD\u8981\u306A\u5909\u66F4\u306F\u672C\u30B5\u30FC\u30D3\u30B9\u4E0A\u3067\u544A\u77E5\u3057\u307E\u3059\u3002',
    '\u672C\u898F\u7D04\u306B\u540C\u610F\u3044\u305F\u3060\u3051\u306A\u3044\u5834\u5408\u3001\u672C\u6A5F\u80FD\u3092\u3054\u5229\u7528\u3044\u305F\u3060\u3051\u307E\u305B\u3093\u3002'
  ];
  function q(id){return document.getElementById(id)}
  function myid(){try{return (typeof myId==='function')?myId():''}catch(e){return ''}}
  function esc2(v){var d=document.createElement('div');d.textContent=(v==null?'':String(v));return d.innerHTML}
  function toast2(m){try{if(typeof toast==='function'){toast(m);return}}catch(e){}try{var t=q('toastMsg');if(t){t.textContent=m;t.classList.add('show');setTimeout(function(){t.classList.remove('show')},2600)}}catch(e){}}
  var css=document.createElement('style');
  css.textContent='#btKeepRow .bt-keep-av{width:48px;height:48px;border-radius:50%;background:#1877f2;color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;flex:none}#btKeepRow .bt-keep-badge{background:#1877f2;color:#fff;border-radius:8px;font-size:10px;padding:2px 6px;margin-left:6px;vertical-align:middle}#btKeepModal{position:fixed;inset:0;z-index:2147483000;background:rgba(3,6,12,.78);display:flex;align-items:center;justify-content:center;padding:14px}#btKeepModal .bt-keep-card{background:#141b26;color:#fff;width:520px;max-width:96vw;max-height:86vh;border-radius:18px;padding:16px;display:flex;flex-direction:column;box-shadow:0 16px 60px rgba(0,0,0,.6)}#btKeepModal h3{margin:0 0 4px;font-size:17px}#btKeepModal .bt-keep-sub{color:#9fb2c9;font-size:12px;margin:0 0 12px}#btKeepModal textarea{width:100%;box-sizing:border-box;min-height:96px;background:#05070c;color:#fff;border:2px solid #42536a;border-radius:12px;padding:10px;font-size:14px;resize:vertical}#btKeepModal .bt-keep-actions{display:flex;gap:8px;margin:10px 0 4px}#btKeepModal .bt-keep-actions button{flex:1;border-radius:12px;padding:11px;font-weight:700;cursor:pointer;border:2px solid #fff;background:#000;color:#fff}#btKeepModal .bt-keep-save{background:#1877f2!important;border-color:#1877f2!important}#btKeepModal .bt-keep-close{background:#223047!important;border:none!important}#btKeepModal .bt-keep-list{overflow:auto;margin-top:12px}#btKeepModal .bt-keep-item{background:#101827;border:1px solid #2a3950;border-radius:12px;padding:10px;margin-bottom:8px;font-size:14px;line-height:1.6;white-space:pre-wrap;word-break:break-word}#btKeepModal .bt-keep-meta{color:#9fb2c9;font-size:11px;margin-top:6px;display:flex;justify-content:space-between;align-items:center}#btKeepModal .bt-keep-del{background:#3a1f26;border:none;color:#ff9d9d;border-radius:8px;padding:4px 10px;cursor:pointer;font-size:12px}#btKeepTerms{position:fixed;inset:0;z-index:2147483001;background:rgba(3,6,12,.85);display:flex;align-items:center;justify-content:center;padding:14px}#btKeepTerms .bt-keep-tcard{background:#141b26;color:#fff;width:560px;max-width:96vw;max-height:88vh;border-radius:18px;padding:18px;display:flex;flex-direction:column}#btKeepTerms h3{margin:0 0 8px;font-size:17px}#btKeepTerms ol{overflow:auto;padding-left:20px;margin:0 0 12px;font-size:13px;line-height:1.75;color:#dfe8f3}#btKeepTerms li{margin-bottom:8px}#btKeepTerms .bt-keep-tactions{display:flex;gap:8px}#btKeepTerms button{flex:1;border-radius:12px;padding:12px;font-weight:700;cursor:pointer;border:2px solid #fff;background:#000;color:#fff}#btKeepTerms .bt-keep-agree{background:#1877f2!important;border-color:#1877f2!important}';
  document.head.appendChild(css);
  var css2=document.createElement('style');css2.textContent='#btKeepRow{cursor:pointer}#btKeepRow .bt-keep-av{width:44px;height:44px;border-radius:50%;background:#1877f2;color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;flex:none;margin-right:10px}#btKeepRow .bt-keep-badge{background:#1877f2;color:#fff;border-radius:8px;font-size:10px;padding:2px 6px;margin-left:6px;vertical-align:middle}#btKeepRow .name,#btKeepRow .list-name{font-weight:600}';document.head.appendChild(css2);
  /* ===== \u53CB\u9054\u30EA\u30B9\u30C8: \u524A\u9664\u30DC\u30BF\u30F3 ===== */
  function meId(){try{if(typeof ME==='object'&&ME&&ME.id)return ME.id}catch(e){}return myid()}
  function decorate(){
    try{
      var list=listEl();if(!list)return;
      var rs=list.querySelectorAll('.friend-row');
      for(var i=0;i<rs.length;i++){
        var row=rs[i];
        if(row.id==='btKeepRow'||row.__btDel)continue;
        var act=row.querySelector('.row-actions');if(!act)continue;
        var btn=row.querySelector('[data-chat]');var uid=btn?btn.getAttribute('data-chat'):null;
        if(!uid)continue;
        row.__btDel=1;
        var d=document.createElement('button');
        d.className='mini-btn danger';d.title='\u53CB\u9054\u3092\u524A\u9664';d.setAttribute('data-btunfriend',uid);
        d.innerHTML='<i class="fa-solid fa-user-minus"></i>';
        act.appendChild(d);
      }
    }catch(e){}
  }
  async function btUnfriend(uid){
    var nm='';try{var u=(allUsers||[]).filter(function(x){return String(x.id)===String(uid)})[0];nm=u?(u.display_name||u.username||''):''}catch(e){}
    if(!confirm('\u300C'+(nm||uid)+'\u300D\u3092\u53CB\u9054\u304B\u3089\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F\\n\u30C8\u30FC\u30AF\u5C65\u6B74\u306F\u6B8B\u308A\u307E\u3059\uFF08\u30C8\u30FC\u30AF\u4E00\u89A7\u304B\u3089\u958B\u3051\u307E\u3059\uFF09\u3002'))return;
    try{
      var my=meId();
      var rels=await API.listAll('friendships');
      var tg=rels.filter(function(r){
        return (String(r.user_id)===String(my)&&String(r.friend_id)===String(uid))||(String(r.user_id)===String(uid)&&String(r.friend_id)===String(my));
      });
      var n=0;
      for(var i=0;i<tg.length;i++){try{if(await API.remove('friendships',tg[i].id))n++}catch(e){}}
      toast2(n?'\u53CB\u9054\u304B\u3089\u524A\u9664\u3057\u307E\u3057\u305F':'\u524A\u9664\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F');
      if(typeof refreshFriends==='function')await refreshFriends();
      decorate();
    }catch(e){toast2('\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
  }
  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest?e.target.closest('[data-btunfriend]'):null;if(!t)return;
    e.preventDefault();e.stopImmediatePropagation();
    btUnfriend(t.getAttribute('data-btunfriend'));
  },true);
  window.__btUnfriend=btUnfriend;
  function listEl(){
    var ids=['friendList','friend-list','friendsList','friends-list','friend_list'];
    for(var i=0;i<ids.length;i++){var el=q(ids[i]);if(el)return el}
    var r=document.querySelector('.friend-row');if(r&&r.parentNode)return r.parentNode;
    return null;
  }
  function ensureRow(){
    var list=listEl();if(!list)return false;
    if(q('btKeepRow'))return true;
    var item=document.createElement('div');item.id='btKeepRow';
    var nat=(list.id==='friendList'||list.id==='friendsList'||!!list.querySelector('.friend-row'));
    if(nat){item.className='friend-row';item.innerHTML='<div class="bt-keep-av">\u{1F4DD}</div><div class="info"><div class="name">Keep\u30E1\u30E2 <span class="bt-keep-badge">\u81EA\u5206\u7528</span></div><div class="status">\u901A\u8A71\u4EE5\u5916\u306E\u5168\u6A5F\u80FD\u304C\u4F7F\u3048\u307E\u3059\uFF08\u81EA\u5206\u5C02\u7528\uFF09</div></div>'}
    else{item.className='list-item';item.innerHTML='<div class="bt-keep-av">\u{1F4DD}</div><div class="list-info"><div class="list-name">Keep\u30E1\u30E2<span class="bt-keep-badge">\u81EA\u5206\u7528</span></div><div class="list-preview">\u901A\u8A71\u4EE5\u5916\u306E\u5168\u6A5F\u80FD\u304C\u4F7F\u3048\u307E\u3059\uFF08\u81EA\u5206\u5C02\u7528\uFF09</div></div>'}
    item.addEventListener('click',function(e){e.stopImmediatePropagation();e.preventDefault();enterKeep()},true);
    list.insertBefore(item,list.firstChild);
    return true;
  }
  var tries=0;
  var iv=setInterval(function(){tries++;try{ensureRow();decorate()}catch(e){}if(tries>600)clearInterval(iv)},500);
  try{new MutationObserver(function(){try{ensureRow();decorate()}catch(e){}}).observe(document.documentElement,{childList:true,subtree:true})}catch(e){}
  function agreed(){try{return localStorage.getItem(TERMS_KEY)==='1'}catch(e){return false}}
  function showTerms(cb){
    var old=q('btKeepTerms');if(old)old.remove();
    var mo=document.createElement('div');mo.id='btKeepTerms';
    var ol='';for(var i=0;i<TERMS.length;i++){ol+='<li>'+esc2(TERMS[i])+'</li>'}
    mo.innerHTML='<div class="bt-keep-tcard"><h3>Keep\u30E1\u30E2 \u5229\u7528\u898F\u7D04</h3><p class="bt-keep-sub">\u306F\u3058\u3081\u3066\u304A\u4F7F\u3044\u306B\u306A\u308B\u524D\u306B\u3001\u4EE5\u4E0B\u306E\u5185\u5BB9\u3092\u3054\u78BA\u8A8D\u304F\u3060\u3055\u3044\u3002</p><ol>'+ol+'</ol><div class="bt-keep-tactions"><button class="bt-keep-agree" id="btKeepAgree">\u540C\u610F\u3057\u3066\u59CB\u3081\u308B</button><button id="btKeepDeny">\u540C\u610F\u3057\u306A\u3044</button></div></div>';
    document.body.appendChild(mo);
    q('btKeepAgree').addEventListener('click',function(){try{localStorage.setItem(TERMS_KEY,'1')}catch(e){}mo.remove();if(cb)cb()});
    q('btKeepDeny').addEventListener('click',function(){mo.remove();toast2('\u5229\u7528\u898F\u7D04\u306B\u540C\u610F\u3057\u306A\u3044\u3068Keep\u30E1\u30E2\u306F\u5229\u7528\u3067\u304D\u307E\u305B\u3093')});
  }
  async function loadMemos(){
    var uid=myid();var out=[];
    try{
      var r=await fetch('/tables/'+TABLE+'?limit=500',{cache:'no-store'});var j=await r.json();
      var rows=(j&&j.data)?j.data:(Array.isArray(j)?j:[]);
      for(var i=0;i<rows.length;i++){if(!uid||String(rows[i].user_id)===String(uid))out.push(rows[i])}
    }catch(e){}
    out.sort(function(a,b){return (Number(b.created_at)||0)-(Number(a.created_at)||0)});
    return out;
  }
  async function saveMemo(text){
    var r=await fetch('/tables/'+TABLE,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:myid(),text:text,created_at:Date.now()})});
    if(!r.ok)throw new Error('HTTP '+r.status);
    return await r.json();
  }
  async function delMemo(id){
    var r=await fetch('/tables/'+TABLE+'/'+encodeURIComponent(id),{method:'DELETE'});
    if(!r.ok&&r.status!==204)throw new Error('HTTP '+r.status);
  }
  async function openKeep(){
    if(!agreed()){showTerms(function(){openKeep()});return}
    var old=q('btKeepModal');if(old)old.remove();
    var mo=document.createElement('div');mo.id='btKeepModal';
    mo.innerHTML='<div class="bt-keep-card"><h3>Keep\u30E1\u30E2</h3><p class="bt-keep-sub">\u81EA\u5206\u3060\u3051\u304C\u898B\u3089\u308C\u308B\u30E1\u30E2\u3067\u3059\u3002URL\u3084\u753B\u50CF\u306E\u30EA\u30F3\u30AF\u3082\u8CBC\u308A\u4ED8\u3051\u3089\u308C\u307E\u3059\u3002</p><textarea id="btKeepText" placeholder="\u30E1\u30E2\u3092\u5165\u529B"></textarea><div class="bt-keep-actions"><button class="bt-keep-save" id="btKeepSave">\u4FDD\u5B58</button><button class="bt-keep-close" id="btKeepClose">\u9589\u3058\u308B</button></div><div class="bt-keep-list" id="btKeepList">\u8AAD\u307F\u8FBC\u307F\u4E2D...</div></div>';
    mo.addEventListener('click',function(e){if(e.target===mo)mo.remove()});
    document.body.appendChild(mo);
    q('btKeepClose').addEventListener('click',function(){mo.remove()});
    async function render(){
      var listEl=q('btKeepList');if(!listEl)return;
      var mrows=await loadMemos();
      if(!mrows.length){listEl.innerHTML='<p class="bt-keep-sub">\u307E\u3060\u30E1\u30E2\u306F\u3042\u308A\u307E\u305B\u3093\u3002</p>';return}
      listEl.innerHTML='';
      for(var i=0;i<mrows.length;i++){
        var m=mrows[i];var d=document.createElement('div');d.className='bt-keep-item';
        var body=document.createElement('div');body.textContent=String(m.text||'');d.appendChild(body);
        var meta=document.createElement('div');meta.className='bt-keep-meta';
        var when=document.createElement('span');when.textContent=new Date(Number(m.created_at)||Date.now()).toLocaleString('ja-JP');
        var b=document.createElement('button');b.className='bt-keep-del';b.textContent='\u524A\u9664';
        meta.appendChild(when);meta.appendChild(b);d.appendChild(meta);listEl.appendChild(d);
        (function(id,node){b.addEventListener('click',async function(){if(!confirm('\u3053\u306E\u30E1\u30E2\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F'))return;try{await delMemo(id);node.remove();toast2('\u30E1\u30E2\u3092\u524A\u9664\u3057\u307E\u3057\u305F')}catch(e){toast2('\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}})})(m.id,d);
      }
    }
    q('btKeepSave').addEventListener('click',async function(){
      var ta=q('btKeepText');var v=ta?ta.value.trim():'';
      if(!v){toast2('\u30E1\u30E2\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044');return}
      var btn=q('btKeepSave');btn.disabled=true;btn.textContent='\u4FDD\u5B58\u4E2D...';
      try{await saveMemo(v);if(ta)ta.value='';await render();toast2('\u30E1\u30E2\u3092\u4FDD\u5B58\u3057\u307E\u3057\u305F')}
      catch(e){toast2('\u4FDD\u5B58\u306B\u5931\u6557\u3057\u307E\u3057\u305F')}
      btn.disabled=false;btn.textContent='\u4FDD\u5B58';
    });
    await render();
  }
  window.__btOpenKeep=openKeep;
  /* ===== Keep\u30E1\u30E2: \u81EA\u5206\u5C02\u7528\u30C8\u30FC\u30AF\uFF08\u901A\u8A71\u4EE5\u5916\u306E\u5168\u6A5F\u80FD\uFF09 ===== */
  function isKeepConv(c){return !!c&&c.type==='self'}
  function keepConvOf(list){try{return (list||[]).filter(function(c){return c&&c.type==='self'&&Array.isArray(c.member_ids)&&c.member_ids.length===1&&String(c.member_ids[0])===String(ME.id)})[0]||null}catch(e){return null}}
  async function ensureKeepConv(){
    var all=[];try{all=await API.listAll('conversations')}catch(e){}
    var c=keepConvOf(all);if(c)return c;
    return await API.create('conversations',{type:'self',name:'Keep\u30E1\u30E2',member_ids:[ME.id],last_message:'',last_message_at:Date.now()});
  }
  function setCall(show){['voiceCallBtn','videoCallBtn'].forEach(function(id){var b=q(id);if(b)b.style.display=show?'':'none'})}
  function keepHeader(){
    var t=q('chatHeaderTitle'),a=q('chatHeaderAvatar');
    if(t)t.textContent='Keep\u30E1\u30E2';
    if(a)a.src='https://api.dicebear.com/7.x/thumbs/svg?seed=keepmemo';
    setCall(false);
  }
  function wrapApp(){
    if(typeof window.openConversation==='function'&&!window.__btOpenConvWrap){
      var orig=window.openConversation;
      window.openConversation=async function(convId){
        var r=await orig.apply(this,arguments);
        if(activeConversationId!==convId)return r;
        var c=null;try{c=(conversations||[]).filter(function(x){return x.id===convId})[0]||null}catch(e){}
        if(!c){try{c=await API.get('conversations',convId)}catch(e){}}
        if(activeConversationId!==convId)return r;
        if(isKeepConv(c))keepHeader();else setCall(true);
        return r;
      };
      window.__btOpenConvWrap=1;
    }
    if(typeof window.renderChatList==='function'&&!window.__btRenderListWrap){
      var orl=window.renderChatList;
      window.renderChatList=function(){
        var saved=null;
        try{saved=conversations;conversations=(conversations||[]).filter(function(c){return !isKeepConv(c)})}catch(e){}
        var r=orl.apply(this,arguments);
        try{if(saved)conversations=saved}catch(e){}
        return r;
      };
      window.__btRenderListWrap=1;
    }
  }
  wrapApp();
  document.addEventListener('DOMContentLoaded',function(){wrapApp();setTimeout(wrapApp,600)});
  async function openKeepChat(){
    try{
      if(typeof showView==='function')showView('chats');
      var c=await ensureKeepConv();
      if(typeof openConversation!=='function'){toast2('\u753B\u9762\u306E\u6E96\u5099\u4E2D\u3067\u3059\u3002\u5C11\u3057\u5F85\u3063\u3066\u304B\u3089\u3082\u3046\u4E00\u5EA6\u304A\u8A66\u3057\u304F\u3060\u3055\u3044');return}
      await openConversation(c.id);
      keepHeader();
      if(window.__btKeepIv)clearInterval(window.__btKeepIv);window.__btKeepIv=setInterval(function(){try{if(String(activeConversationId)===String(c.id))keepHeader()}catch(e){}},1200);
    }catch(e){toast2('Keep\u30E1\u30E2\u3092\u958B\u3051\u307E\u305B\u3093\u3067\u3057\u305F: '+(e&&e.message?e.message:''))}
  }
  function enterKeep(){if(!agreed()){showTerms(function(){openKeepChat()});return}openKeepChat()}
  window.__btOpenKeep=enterKeep;window.__btEnterKeep=enterKeep;try{decorate()}catch(e){}
})();<\/script>`;
async function enhanceHtml(response, env) {
  const type = response.headers.get("content-type") || "";
  if (!type.includes("text/html"))
    return response;
  const text = stripStaleInjection(await response.text());
  let adOn = false;
  let dtheme = "blue";
  try {
    const st2 = await readSettingsCached(env);
    adOn = st2.adsEnabled === true;
    dtheme = st2.defaultTheme || "blue";
  } catch (e) {
  }
  const DOCK_HTML = '<nav id="btXdock" aria-label="\u30E1\u30A4\u30F3\u30E1\u30CB\u30E5\u30FC"><button type="button" class="btx2-item" id="btx2-chats"><i class="fa-solid fa-comment"></i></button><button type="button" class="btx2-item" id="btx2-friends"><i class="fa-solid fa-user-group"></i></button><button type="button" class="btx2-item" id="btx2-stickers"><i class="fa-solid fa-star"></i></button><button type="button" class="btx2-item" id="btx2-voom"><i class="fa-solid fa-clapperboard"></i></button><button type="button" class="btx2-item" id="btx2-settings"><i class="fa-solid fa-gear"></i></button></nav>';
  const withManifest = text.includes("</head>") ? text.replace("</head>", EARLY_THEME + '<style id="btUiCss">/* v3.83.1 UI\u76F4\u63A5\u57CB\u3081\u8FBC\u307F */html body .nav-rail{position:fixed!important;left:8px!important;right:auto!important;top:auto!important;bottom:calc(8px + env(safe-area-inset-bottom))!important;transform:none!important;display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:space-around!important;width:auto!important;max-width:calc(100vw - 16px);height:auto!important;padding:8px 10px;margin:0!important;border-radius:28px;border:1px solid rgba(255,255,255,.25);background:linear-gradient(180deg,rgba(30,42,68,.72),rgba(16,24,42,.62));-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.16);z-index:2147482500!important;grid-template-columns:none!important;column-gap:2px}html body .nav-rail .nav-item{position:static!important;flex:0 1 auto!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:2px;min-width:56px;padding:10px 10px;margin:0!important;border-radius:18px;font-size:11px;font-weight:700;color:#dbe6f3;background:transparent;border:1px solid transparent;cursor:pointer;-webkit-tap-highlight-color:transparent}html body .nav-rail .nav-item i,html body .nav-rail .nav-item svg{font-size:22px;line-height:1}html body .nav-rail .nav-item span,html body .nav-rail .nav-item small{display:none!important}html body .nav-rail .nav-item.active{background:linear-gradient(180deg,#6cc0ff,#2f7cf6);color:#fff;border:1px solid rgba(255,255,255,.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 18px rgba(47,124,246,.38);outline:3px solid rgba(255,255,255,.85);outline-offset:-3px}@media (max-width:760px){html body .nav-rail{left:0!important;right:0!important;bottom:0!important;border-radius:0!important}}html[data-bt-x-hide="1"] .nav-rail{display:none!important}#btXdock{display:none!important}html body .app-shell{grid-template-columns:1fr!important}@media (min-width:761px){html body .app-shell{padding-bottom:0!important}html body .chat-room{padding-bottom:0!important}}html body .chat-input-bar{margin-bottom:0!important}html body .list-panel{padding-bottom:calc(96px + env(safe-area-inset-bottom))!important}@media (max-width:760px){html body .app-shell{padding-bottom:calc(96px + env(safe-area-inset-bottom))!important}html body .chat-room{padding-bottom:calc(88px + env(safe-area-inset-bottom))!important}html body .chat-input-bar{margin-bottom:calc(78px + env(safe-area-inset-bottom))!important}}html body .list-panel .chat-row .chat-name,html body .list-panel .chat-row b,html body .friend-row b{display:block!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;max-width:calc(100% - 70px)!important}#btXdock{position:fixed;bottom:calc(10px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;flex-direction:row;align-items:center;gap:2px;padding:10px 14px;border-radius:32px;border:1px solid rgba(255,255,255,.25);background:linear-gradient(180deg,rgba(30,42,68,.72),rgba(16,24,42,.62));-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.16);z-index:2147482500;max-width:calc(100vw - 12px);font-family:inherit}#btXdock .btx2-item{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:66px;padding:10px 14px;border-radius:22px;font-size:12.5px;font-weight:700;color:#dbe6f3;background:transparent;border:1px solid transparent;cursor:pointer;transition:transform .16s ease,background .2s ease,color .2s ease;-webkit-tap-highlight-color:transparent;font-family:inherit}#btXdock .btx2-item i,#btXdock .btx2-item svg{font-size:22px;line-height:1}#btXdock .btx2-item span{display:none!important}#btXdock .btx2-item{padding:10px 0}#btXdock .btx2-item i,#btXdock .btx2-item svg{font-size:24px}#btXdock .btx2-item:active{transform:scale(.9)}#btXdock .btx2-item.on{background:linear-gradient(180deg,#6cc0ff,#2f7cf6);color:#fff;border:1px solid rgba(255,255,255,.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 18px rgba(47,124,246,.38);outline:3px solid rgba(255,255,255,.85);outline-offset:-3px}html[data-bt-x-hide="1"] #btXdock{display:none!important}@media (min-width:761px){#btXdock{left:calc(300px/2);max-width:calc(300px - 8px);padding:6px;gap:0}#btXdock .btx2-item{min-width:0;flex:1;padding:8px 4px;font-size:11px}}html[data-bt-theme="dark"]{--g-sub:#c3d2e4;--btx-muted:#c3d2e4}html[data-bt-theme="dark"] .msg-time,html[data-bt-theme="dark"] .msg-meta,html[data-bt-theme="dark"] .chat-room time,html[data-bt-theme="dark"] .btx-when{color:#d5e2f2!important;opacity:1!important}html[data-bt-theme="dark"] .list-panel .preview,html[data-bt-theme="dark"] .list-panel .time,html[data-bt-theme="dark"] .list-panel .info,html[data-bt-theme="dark"] .list-panel .status{color:#c3d2e4!important;opacity:1!important}html[data-bt-theme="dark"] .list-panel .name,html[data-bt-theme="dark"] .list-panel b{color:#f2f6fc!important}html[data-bt-theme="dark"] input::placeholder,html[data-bt-theme="dark"] textarea::placeholder{color:#a9bdd6!important;opacity:1!important}html[data-bt-theme="dark"] .chat-input-bar i,html[data-bt-theme="dark"] .chat-input-bar svg{color:#e9eef7!important}html[data-bt-theme="dark"] .msg-bubble{border:1px solid rgba(255,255,255,.22)!important;color:#f2f6fc!important}html[data-bt-theme="dark"] .msg-bubble a{color:#9fd0ff!important;text-decoration:underline!important}#btxSetOv .btx-set-card,#btxSetOv .btx-set-card *{color:#16283e!important}#btxSetOv button{color:#fff!important;font-weight:700!important}#btxSetOv{align-items:flex-start!important;padding-top:8vh!important;padding-bottom:calc(110px + env(safe-area-inset-bottom))!important}#btxSetOv .btx-set-card{max-height:70vh!important}body:not(:has(.app-shell)) #btXdock{display:none!important}</style><link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin><link rel="preconnect" href="https://stickershop.line-scdn.net" crossorigin><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="https://api.iconify.design/ic:baseline-chat-bubble.svg?color=%231877f2"></head>') : text;
  return new Response(withManifest.replace("</body>", '<style id="btRailDockLate">html body .nav-rail{display:none!important}#btXdock{position:fixed!important;left:10px!important;right:auto!important;top:auto!important;bottom:calc(12px + env(safe-area-inset-bottom))!important;transform:none!important;display:flex!important;flex-direction:row!important;align-items:center!important;gap:6px;padding:10px 14px;margin:0!important;border-radius:32px;border:1px solid rgba(255,255,255,.25);background:linear-gradient(180deg,rgba(30,42,68,.72),rgba(16,24,42,.62));-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.16);z-index:2147482500!important;max-width:calc(100vw - 16px)}#btXdock .btx2-item{color:#dbe6f3;font-family:inherit;transition:transform .16s ease,background .2s ease}#btXdock .btx2-item i,#btXdock .btx2-item svg,#btXdock .nav-item i,#btXdock .nav-item svg{font-size:25px!important;line-height:1!important}#btXdock .btx2-item:active{transform:scale(.9)}#btXdock .btx2-item.on{background:linear-gradient(180deg,#6cc0ff,#2f7cf6);color:#fff;border:1px solid rgba(255,255,255,.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 18px rgba(47,124,246,.38);outline:3px solid rgba(255,255,255,.85);outline-offset:-3px}@media (max-width:760px){#btXdock{left:0!important;right:0!important;bottom:0!important;border-radius:0!important}}html[data-bt-x-hide="1"] #btXdock{display:none!important}body:not(:has(.app-shell)) #btXdock{display:none!important}#btXdock:empty{display:none!important}.btx-admin-overlay{z-index:2147482800!important}.btx-admin-overlay.show{display:flex!important}#btBackBtn{display:none!important;position:fixed!important;top:calc(10px + env(safe-area-inset-top))!important;left:10px!important;z-index:2147482700!important;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:linear-gradient(180deg,rgba(30,42,68,.72),rgba(16,24,42,.62));-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);color:#fff;font-size:18px;cursor:pointer;display:none;align-items:center;justify-content:center;box-shadow:0 10px 30px rgba(0,0,0,.5)}#btBackBtn .fa-arrow-left{font-size:18px}#btBackBtn .lbl{display:none}#profileView{position:fixed!important;inset:0!important;z-index:2147482400!important;width:100vw!important;max-width:100vw!important;height:100vh!important;background:var(--bt-bg,#0f1626)!important;overflow:auto!important;margin:0!important;border:0!important;border-radius:0!important;display:block}#profileView .profile-card{max-width:520px;margin:8vh auto;background:rgba(20,30,50,.85)}#btXdock .nav-item,#btXdock .btx2-item{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;position:static!important;width:56px;min-width:56px;max-width:56px;height:52px;padding:0!important;margin:0!important;border-radius:20px;box-sizing:border-box!important;flex:0 0 auto!important;background:transparent;border:1px solid transparent;box-shadow:none;-webkit-tap-highlight-color:transparent;cursor:pointer}#btXdock .nav-item,#btXdock .btx2-item{font-size:0!important;letter-spacing:0!important;gap:0!important}#btXdock .nav-item span,#btXdock .nav-item small,#btXdock .btx2-item span{display:none!important}#btXdock .nav-item.active,#btXdock .btx2-item.on{background:linear-gradient(180deg,#6cc0ff,#2f7cf6)!important;color:#fff!important;border:1px solid rgba(255,255,255,.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 18px rgba(47,124,246,.38);outline:3px solid rgba(255,255,255,.85);outline-offset:-3px}#btXdock{left:50%!important;right:auto!important;bottom:calc(14px + env(safe-area-inset-bottom))!important;transform:translateX(-50%)!important;border-radius:999px!important;padding:6px!important;gap:2px!important;background:linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.02) 45%,rgba(0,0,0,.18)),rgba(22,30,32,.55)!important;border:1px solid rgba(255,255,255,.18)!important;box-shadow:0 20px 55px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.22),inset 0 -1px 0 rgba(255,255,255,.05)!important;-webkit-backdrop-filter:blur(24px) saturate(160%)!important;backdrop-filter:blur(24px) saturate(160%)!important}@media (max-width:760px){#btXdock{left:50%!important;right:auto!important;bottom:calc(10px + env(safe-area-inset-bottom))!important;border-radius:999px!important;max-width:calc(100vw - 20px)}}#btXdock .nav-item,#btXdock .btx2-item{width:64px!important;min-width:64px!important;max-width:64px!important;height:58px!important;border-radius:999px!important;color:rgba(245,247,247,.82)!important;gap:2px!important}#btXdock .btx2-item::after{font-size:10px;font-weight:600;line-height:1.1;letter-spacing:.02em}#btx2-chats::after{content:\"\\30C8\\30FC\\30AF\"}#btx2-friends::after{content:\"\\53CB\\3060\\3061\"}#btx2-stickers::after{content:\"\\30B9\\30BF\\30F3\\30D7\"}#btx2-voom::after{content:\"Voom\"}#btx2-settings::after{content:\"\\8A2D\\5B9A\"}#btXdock .nav-item.active,#btXdock .btx2-item.on{background:rgba(120,160,190,.28)!important;color:#35a7ff!important;border:1px solid rgba(255,255,255,.16)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 4px 14px rgba(0,0,0,.35)!important;outline:none!important}#btXdock .btx2-item:active{transform:scale(.92)}html[data-bt-theme=dark] body{background:radial-gradient(700px 500px at 15% 10%,rgba(0,255,170,.07),transparent 60%),radial-gradient(800px 600px at 85% 0%,rgba(0,140,255,.08),transparent 55%),#030706!important}.btx-modal,.btx-confirm-box,.btx-unsend-box,.btx-sheet-inner,.btx-csheet-inner,.btx-cmt-inner{background:linear-gradient(180deg,rgba(255,255,255,.075),rgba(255,255,255,.018) 45%,rgba(0,0,0,.14)),rgba(22,31,29,.72)!important;border:1px solid rgba(255,255,255,.14)!important;border-radius:24px!important;color:#f5f7f7!important;box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(20px) saturate(150%);backdrop-filter:blur(20px) saturate(150%)}.btx-composer,.btx-post,.btx-who,.btx-fileitem,.btx-cmt-row{background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.015) 45%,rgba(0,0,0,.12)),rgba(22,31,29,.5)!important;border:1px solid rgba(255,255,255,.12)!important;border-radius:20px!important;box-shadow:0 12px 34px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.14)!important;-webkit-backdrop-filter:blur(16px) saturate(140%);backdrop-filter:blur(16px) saturate(140%)}.btx-chipbtn,.btx-keep-btn,#btx-keep-btn,.btx-vb,.btx-iconbtn{border-radius:999px!important;border:1px solid rgba(255,255,255,.14)!important;background:rgba(28,36,34,.55)!important;color:#f5f7f7!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(16px) saturate(150%);backdrop-filter:blur(16px) saturate(150%)}.btx-btn,.btx-cta,.btx-admin-entry,.btx-admin-link,.btx-confirm-yes{border-radius:999px!important;background:linear-gradient(180deg,#4db2ff,#1877f2)!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 6px 18px rgba(24,119,242,.35)!important}.btx-railbtn{border:1px solid rgba(255,255,255,.16)!important;background:rgba(24,30,32,.5)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 8px 22px rgba(0,0,0,.4)!important;-webkit-backdrop-filter:blur(18px) saturate(160%)!important;backdrop-filter:blur(18px) saturate(160%)!important}.btx-toast{border:1px solid rgba(255,255,255,.16)!important;background:rgba(24,30,32,.6)!important;border-radius:999px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 12px 32px rgba(0,0,0,.45)!important;-webkit-backdrop-filter:blur(20px) saturate(160%);backdrop-filter:blur(20px) saturate(160%)}input,textarea,select{border-radius:14px!important}input:focus,textarea:focus,select:focus{outline:2px solid rgba(53,167,255,.55)!important;outline-offset:1px}#btBackBtn{border-radius:50%!important;background:rgba(24,30,32,.55)!important;border:1px solid rgba(255,255,255,.18)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 10px 30px rgba(0,0,0,.5)!important;-webkit-backdrop-filter:blur(24px) saturate(160%)!important;backdrop-filter:blur(24px) saturate(160%)!important}html[data-bt-theme=dark] .list-panel,html[data-bt-theme=dark] .panel-header{background:transparent!important;border:0!important}.friend-row,.conv-row,.chat-row,.talk-row,.sticker-item{background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.012))!important;border:1px solid rgba(255,255,255,.09)!important;border-radius:18px!important;margin:8px 12px!important;padding:12px 14px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.07)!important}.btn-primary,.mini-btn{border-radius:999px!important;border:1px solid rgba(120,220,150,.35)!important;background:rgba(30,60,40,.35)!important;color:#9fe8b0!important;padding:7px 16px!important;font-weight:700!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12)!important}.btn-secondary,.round-btn,.icon-btn{border-radius:999px!important;border:1px solid rgba(255,255,255,.14)!important;background:rgba(28,36,34,.55)!important;color:#f5f7f7!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.14)!important;-webkit-backdrop-filter:blur(16px) saturate(150%);backdrop-filter:blur(16px) saturate(150%)}.modal-box{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.015) 45%,rgba(0,0,0,.14)),rgba(22,31,29,.75)!important;border:1px solid rgba(255,255,255,.14)!important;border-radius:24px!important;color:#f5f7f7!important;box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(20px) saturate(150%);backdrop-filter:blur(20px) saturate(150%)}.panel-header{border-bottom:1px solid rgba(255,255,255,.08)!important;background:rgba(10,16,15,.45)!important;-webkit-backdrop-filter:blur(20px) saturate(150%);backdrop-filter:blur(20px) saturate(150%)}#btXdock>*::after{font-size:10px!important;font-weight:600;line-height:1.1;letter-spacing:.02em;display:block}#btXdock>*:nth-child(1)::after{content:\"\\30C8\\30FC\\30AF\"}#btXdock>*:nth-child(2)::after{content:\"\\53CB\\3060\\3061\"}#btXdock>*:nth-child(3)::after{content:\"Voom\"}#btXdock>*:nth-child(4)::after{content:\"\\30B9\\30BF\\30F3\\30D7\"}#btXdock>*:nth-child(5)::after{content:\"\\8A2D\\5B9A\"}#btXdock>*{width:64px!important;min-width:64px!important;height:58px!important;border-radius:999px!important;flex-direction:column!important;gap:2px!important}#btXdock>.on,#btXdock>.active{background:rgba(120,160,190,.28)!important;color:#35a7ff!important}#btxSetOv{background:rgba(3,7,6,.66)!important;-webkit-backdrop-filter:blur(14px) saturate(140%);backdrop-filter:blur(14px) saturate(140%)}#btxSetOv .btx-set-card{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.015) 40%,rgba(0,0,0,.16)),rgba(20,29,27,.82)!important;border:1px solid rgba(255,255,255,.15)!important;border-radius:26px!important;color:#f5f7f7!important;padding:20px!important;box-shadow:0 24px 60px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.18)!important;-webkit-backdrop-filter:blur(22px) saturate(150%);backdrop-filter:blur(22px) saturate(150%)}#btxSetOv h3{font-size:19px!important;font-weight:800;letter-spacing:-.01em}#btxSetOv .btx-set-sec{border:1px solid rgba(255,255,255,.09)!important;border-radius:18px!important;padding:14px!important;margin:12px 0!important;background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,.01))!important}#btxSetOv .btx-set-t{font-size:14.5px!important}#btxSetOv .btx-set-d{color:rgba(245,247,247,.62)!important}#btxSetOv button{border-radius:999px!important;border:1px solid rgba(120,220,150,.35)!important;background:rgba(30,60,40,.35)!important;color:#9fe8b0!important;font-weight:700!important;padding:9px 16px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12)!important}#btxSetOv button.btx-gray{border-color:rgba(255,255,255,.16)!important;background:rgba(28,36,34,.6)!important;color:#f5f7f7!important}#btxSetOv .btx-fr-row{border-bottom:1px solid rgba(255,255,255,.07)!important}#btxSetOv .btx-fr-row button{border-color:rgba(255,120,120,.4)!important;background:rgba(80,25,25,.4)!important;color:#ffb3b3!important}#btxSetOv .btx-prog{color:#7cc4ff!important}#btxSetOv a{color:rgba(245,247,247,.45)!important;text-decoration:none}#btxDlBarWrap{background:rgba(255,255,255,.1)!important}#btxDlBarPct{color:#fff!important}#btXdock{left:10px!important;right:auto!important;transform:none!important;bottom:calc(10px + env(safe-area-inset-bottom))!important}#btXdock>*{width:58px!important;min-width:58px!important;height:54px!important}#btXdock>* i,#btXdock>* svg{font-size:21px!important}.scroll-list,#chatList,#friendList{padding-bottom:92px!important}#messagesArea{padding-bottom:14px!important}#messageInput{border-radius:999px!important;border:1px solid rgba(255,255,255,.14)!important;background:rgba(24,32,30,.55)!important;color:#f5f7f7!important;padding:11px 16px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.14)!important;-webkit-backdrop-filter:blur(18px) saturate(150%);backdrop-filter:blur(18px) saturate(150%)}#sendMessageBtn{border-radius:50%!important;width:44px!important;height:44px!important;flex:none!important;background:linear-gradient(180deg,#4db2ff,#1877f2)!important;color:#fff!important;border:1px solid rgba(255,255,255,.25)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 6px 16px rgba(24,119,242,.35)!important}@media (max-width:760px){#btXdock{left:50%!important;transform:translateX(-50%)!important}#messagesArea{padding-bottom:92px!important}}#btXdock{left:6px!important;padding:4px!important;gap:0!important;max-width:calc(100vw - 12px)!important}#btXdock>*{width:50px!important;min-width:50px!important;max-width:50px!important;height:50px!important}#btXdock>* i,#btXdock>* svg{font-size:19px!important}#btXdock>*::after{font-size:9px!important}#btxSetOv h3,#btxSetOv .btx-set-t{color:#f5f7f7!important}#btxSetOv .btx-set-d{color:rgba(245,247,247,.78)!important}#btxSetOv a{color:rgba(245,247,247,.6)!important}#btxSetOv button{color:#b8f2c4!important}#btxSetOv .btx-prog{color:#a8d8ff!important}#btxSetOv,#btxSetOv *{color:#f5f7f7!important}#btxSetOv h1,#btxSetOv h2,#btxSetOv h3,#btxSetOv .btx-set-t{color:#ffffff!important}#btxSetOv .btx-set-d,#btxSetOv small,#btxSetOv p{color:rgba(245,247,247,.85)!important}#btxSetOv a{color:#a8d8ff!important;text-decoration:underline}#btxSetOv button{color:#d6ffe0!important;border-color:rgba(120,220,150,.55)!important;background:rgba(30,70,45,.55)!important}#btxSetOv button.btx-gray{color:#f5f7f7!important;background:rgba(50,60,58,.7)!important}#btxSetOv input,#btxSetOv textarea,#btxSetOv select{color:#f5f7f7!important;background:rgba(20,28,26,.8)!important}#btxSetOv input::placeholder,#btxSetOv textarea::placeholder{color:rgba(245,247,247,.55)!important}.modal-box,.modal-box *{color:#f5f7f7!important}.modal-box a{color:#a8d8ff!important}input::placeholder,textarea::placeholder{color:rgba(245,247,247,.5)!important}#btBackBtn{display:none!important}#btSheet:not(.open),#btMembers:not(.open),.modal-backdrop:not(.show){pointer-events:none!important}@media (max-width:900px){.app-shell.chat-open .list-panel{display:none!important}.app-shell:not(.chat-open) .main-panel{display:none!important}.app-shell.chat-open .main-panel{display:flex!important;width:100%!important;max-width:100%!important}.app-shell .list-panel{flex:1 1 auto!important;min-width:0!important}}@media (max-width:760px){html,body{overflow-x:hidden!important}body{font-size:15.5px!important}#btXdock{left:50%!important;right:auto!important;transform:translateX(-50%)!important;bottom:calc(10px + env(safe-area-inset-bottom))!important;padding:6px!important;gap:2px!important;max-width:calc(100vw - 16px)!important;width:auto!important;border-radius:999px!important}#btXdock>*{width:58px!important;min-width:0!important;max-width:58px!important;height:54px!important;flex:1 1 0!important}#btXdock>* i,#btXdock>* svg{font-size:21px!important}#btXdock>*::after{font-size:10px!important}.app-shell,#appShell{grid-template-columns:1fr!important;width:100%!important;max-width:100vw!important;height:100dvh!important;padding-bottom:0!important}.list-panel{width:100%!important;max-width:100%!important;border-right:0!important;padding-bottom:calc(92px + env(safe-area-inset-bottom))!important}.main-panel,#mainPanel,.chat-room,#chatRoom{width:100%!important;max-width:100%!important}.chat-room,#chatRoom{padding-bottom:0!important}#messagesArea{padding:12px 10px 14px!important}.chat-input-bar{margin-bottom:calc(78px + env(safe-area-inset-bottom))!important;padding:8px 10px!important;gap:8px!important}#messageInput{font-size:16px!important;min-height:46px!important;padding:12px 16px!important}#sendMessageBtn{width:48px!important;height:48px!important;min-width:48px!important}.round-btn,.icon-btn{min-width:44px!important;min-height:44px!important}.chat-row,.friend-row,.conv-row,.talk-row{min-height:64px!important;padding:10px 12px!important;font-size:15px!important}.panel-header{padding:12px 14px!important;font-size:17px!important}.msg-bubble{max-width:82%!important;font-size:15.5px!important;line-height:1.5!important}.modal-box{width:calc(100vw - 24px)!important;max-width:calc(100vw - 24px)!important;max-height:88dvh!important;overflow-y:auto!important;border-radius:22px!important}#btxSetOv .btx-set-card{width:calc(100vw - 20px)!important;max-width:calc(100vw - 20px)!important;max-height:90dvh!important;overflow-y:auto!important}input,textarea,select{font-size:16px!important}.auth-page{padding:16px!important}.auth-form,.profile-card{width:100%!important;max-width:100%!important}.scroll-list,#chatList,#friendList{padding-bottom:calc(92px + env(safe-area-inset-bottom))!important}}</style>' + DOCK_HTML + `<script>(function(){if(window.__btUI2)return;window.__btUI2=1;
function q(s){return document.querySelector(s)}
function isVoomOpen(){var v=q('.btx-voom');return !!(v&&v.style.display==='block')}
function goSet(){try{if(typeof window.__btxOpenSettings==='function'){window.__btxOpenSettings();return}}catch(e){}var b=document.getElementById('btx-settings-btn');if(b)b.click()}
function curConvId(){try{return (typeof activeConversationId!=='undefined'&&activeConversationId)?String(activeConversationId):null}catch(e){return null}}
function monConvs(){try{var M=window.__btMon;if(M&&M.convs)return M.convs}catch(e){}return []}
document.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest)return;var h=t.closest('#chatHeaderTitle')||t.closest('#chatHeaderAvatar');if(!h)return;var sh=document.getElementById('btSheet');if(sh&&sh.classList.contains('open')){try{sh.classList.remove('open');sh.style.display='none'}catch(eS){}return}var id=curConvId();if(!id)return;var cv=null,L=monConvs();for(var i=0;i<L.length;i++){if(String(L[i].id)===id)cv=L[i]}if(cv&&cv.type==='self')return;var act=null;try{act=q('.nav-item.active')}catch(eV){}if(act){var av=act.getAttribute('data-view');if(av&&av!=='chats')return}try{if(window.__btDebug&&typeof window.__btDebug.openSheet==='function')window.__btDebug.openSheet(id)}catch(e2){}},true);
function navOf(d,v){var L=d.querySelectorAll('.nav-item');for(var i=0;i<L.length;i++){if(L[i].getAttribute('data-view')===v)return L[i]}return null}
function adopt(){var d=document.getElementById('btXdock');if(!d)return;var r=q('.nav-rail');if(r){var items=r.querySelectorAll('.nav-item');for(var i=0;i<items.length;i++){var it=items[i];if(it.parentNode!==d)d.appendChild(it)}}['chats','friends','stickers','voom'].forEach(function(v){var nat=navOf(d,v);if(v==='voom'&&!nat)nat=d.querySelector('.nav-item#btx-nav-voom');var fb=document.getElementById('btx2-'+v);if(nat&&fb&&fb!==nat&&fb.parentNode===d)fb.parentNode.removeChild(fb);if(nat&&nat.parentNode!==d)d.appendChild(nat)});var adm=document.getElementById('btx-nav-admin');if(adm&&adm.parentNode!==d)d.appendChild(adm);var want=['chats','friends','voom','stickers'];want.forEach(function(v){var el=navOf(d,v);if(v==='voom'&&!el)el=d.querySelector('.nav-item#btx-nav-voom');if(!el)el=document.getElementById('btx2-'+v);if(el&&el.parentNode===d)d.appendChild(el)});var st=document.getElementById('btx2-settings');if(st&&st.parentNode===d)d.appendChild(st)}
var adN=0,adIv=setInterval(function(){adopt();++adN;},600);
document.addEventListener('click',function(e){var el=e.target&&e.target.closest?(e.target.closest('.btx2-item')||e.target.closest('#btx-nav-admin')):null;if(!el)return;e.preventDefault();e.stopPropagation();var id=el.id;if(id==='btx2-voom'){var vb=document.getElementById('btx-nav-voom');if(vb){vb.click();return}var p=document.getElementById('btx-voom-plus');if(p)p.click();return}if(id==='btx2-settings'){goSet()}if(id==='btx-nav-admin'){try{if(window.__btxOpenAdmin)window.__btxOpenAdmin()}catch(eAD){}}},true);
function profBtn(){return document.getElementById('btProfBtn')}function myAvatarHTML(){var im=null;try{im=document.querySelector('#navAvatar img')||document.querySelector('#profileView .avatar img, #profileView img.avatar, .profile-card img')}catch(e){}if(im&&im.src&&im.src.length>8)return '<img src="'+im.src+'" style="width:22px;height:22px;border-radius:50%;object-fit:cover">';return '<i class="fa-solid fa-user"></i>'}function ensureProfileBtn(){var lp=q('.list-panel');if(!lp)return;var pen=null;var icos=lp.querySelectorAll('i.fa-pen, i.fa-pencil, i.fa-edit');if(icos.length)pen=icos[0].closest('button')||icos[0].parentElement;if(!pen)return;var b=profBtn();if(!b){b=document.createElement('button');b.id='btProfBtn';b.type='button';b.style.cssText='margin-right:8px;width:30px;height:30px;border-radius:50%;border:1px solid rgba(120,150,190,.45);background:rgba(255,255,255,.12);color:#dbe6f3;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;overflow:hidden';b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();var a=document.getElementById('navAvatar');if(a){a.click();return}if(typeof window.showView==='function'){try{window.showView('profile')}catch(e2){}}});if(pen.parentNode)pen.parentNode.insertBefore(b,pen)}var ah=myAvatarHTML();if(b.__last!==ah){b.__last=ah;b.innerHTML=ah}}document.addEventListener('click',function(e){var sh=document.getElementById('btSheet');if(sh&&sh.classList.contains('open')&&e.target===sh){try{sh.classList.remove('open');sh.style.display='none'}catch(eC){}return}var ms=document.getElementById('btMembers');if(ms&&ms.classList.contains('open')&&e.target===ms){try{ms.classList.remove('open');ms.style.display='none'}catch(eD){}}},true);function sync(){var d=document.getElementById('btXdock');if(!d)return;if(!q('.app-shell')){d.style.display='none';return}var hide=isVoomOpen();try{var ao=q('.btx-admin-overlay');if(ao&&ao.classList.contains('show'))hide=true}catch(eA0){}try{if(!hide){var lp=q('.list-panel');var actV=null;var aA=q('.nav-item.active');if(aA)actV=aA.getAttribute('data-view');var lpWanted=(actV==='chats'||!actV);if(lpWanted&&(lp.style.display==='none'||lp.hidden||lp.style.visibility==='hidden')){lp.style.display='';lp.hidden=false;lp.style.visibility='';lp.style.visibility='visible'}else if(!lpWanted&&actV&&actV!=='chats'&&(lp.style.display!=='none')){lp.style.display='none'}}}catch(e7){}try{var sh=document.getElementById('btSheet');if(sh&&sh.classList.contains('open'))hide=true;var ms=document.getElementById('btMembers');if(ms&&ms.classList.contains('open'))hide=true}catch(e){}try{document.documentElement.setAttribute('data-bt-x-hide',hide?'1':'0')}catch(e3){}var on={};try{document.querySelectorAll('.nav-item.active').forEach(function(b){var v2=b.getAttribute('data-view');if(v2)on[v2]=1})}catch(e4){}var setOv=!!document.getElementById('btxSetOv');['chats','friends','stickers'].forEach(function(k){var el=document.getElementById('btx2-'+k);if(el)el.classList.toggle('on',!hide&&!setOv&&!!on[k])});var s2=document.getElementById('btx2-settings');if(s2)s2.classList.toggle('on',!hide&&setOv);var p=document.getElementById('btx2-voom');if(p)p.classList.toggle('on',hide);try{ensureProfileBtn()}catch(e8){}try{var bb=document.getElementById('btBackBtn');if(!bb){bb=document.createElement('button');bb.id='btBackBtn';bb.type='button';bb.innerHTML='<i class="fa-solid fa-arrow-left"></i>';bb.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();var ov=document.getElementById('btxSetOv');if(ov){ov.remove();return};var cs=navOf(document,'chats');if(cs)cs.click();var pv=document.getElementById('profileView');if(pv&&typeof window.showView==='function'){try{window.showView('chats')}catch(eB){}}});document.body.appendChild(bb)}var pv=document.getElementById('profileView');var pvOn=!!(pv&&pv.offsetParent!==null||pv&&getComputedStyle(pv).display!=='none');var setOn=!!document.getElementById('btxSetOv');var appOn=!!q('.app-shell');if(appOn&&(pvOn||setOn)){bb.style.display='flex'}else{bb.style.display='none'}}catch(e9){}}
setInterval(sync,500);try{document.addEventListener('scroll',function(){sync()},true)}catch(e5){}sync()})();<\/script><script>window.__btAdOn=` + (adOn ? "true" : "false") + ";<\/script><script>window.__btTheme=" + JSON.stringify(String(dtheme)) + ";<\/script>" + DARK_CSS + GLASS_CSS + APP_ENHANCEMENTS + KEEP_SHIM + RESCUE_SHIM + MESSAGE_SHIM + MEDIA_SHIM + CALL_SCRIPT + GROUP_SCRIPT + STICKER_SHIM + BAN_SCRIPT + LOOK_SHIM + ADS_SHIM + "</body>"), { status: response.status, headers: { ...Object.fromEntries(response.headers), "Cache-Control": "no-store", "X-BlueTalk-Source": "genspark-ui-cloudflare-kv" } });
}
__name(enhanceHtml, "enhanceHtml");
__name2(enhanceHtml, "enhanceHtml");
__name22(enhanceHtml, "enhanceHtml");
var AD_PAGES = { "bluetalkpro": `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BlueTalk Pro</title><style>
*{margin:0;padding:0;box-sizing:border-box}body{font-family:system-ui,-apple-system,sans-serif;background:#f2f4f8;color:#1a1f2b}
.hero{background:linear-gradient(135deg,#1877f2,#6cc0ff);padding:44px 18px 34px;text-align:center;color:#fff}
.badge{display:inline-block;background:#1877f2;color:#fff;font-size:11px;font-weight:900;padding:2px 8px;border-radius:6px;letter-spacing:.5px;vertical-align:middle}
.hero h1{font-size:30px;margin:14px 0 8px;text-shadow:0 1px 8px rgba(0,0,0,.25)}
.hero .sub{font-size:14px;opacity:.95}
.wrap{max-width:520px;margin:0 auto}
.card{background:#fff;margin:14px 12px;border-radius:14px;padding:16px;box-shadow:0 2px 10px rgba(20,40,80,.07)}
.card h2{font-size:16px;margin-bottom:10px;border-left:4px solid #1877f2;padding-left:8px}
.card li{list-style:none;font-size:14px;line-height:1.7;padding:8px 0 8px 26px;position:relative;border-bottom:1px dashed #eef1f5}
.card li:last-child{border:0}.card li:before{content:'\u2713';position:absolute;left:2px;color:#1877f2;font-weight:800}
.big{display:inline-block;background:#1877f2;color:#fff;font-weight:900;padding:4px 10px;border-radius:8px;font-size:15px}
.cta{display:block;margin:16px 12px;background:linear-gradient(135deg,#1877f2,#6cc0ff);color:#fff;text-align:center;padding:17px;border-radius:14px;font-size:17px;font-weight:800;text-decoration:none;box-shadow:0 6px 18px rgba(20,60,140,.35)}
footer{text-align:center;font-size:11px;color:#8a93a3;padding:14px 10px 26px}
</style></head><body>
<div class="hero"><span class="big">PRO</span><h1>BlueTalk Pro</h1><div class="sub">BlueTalk \u306E\u4E0A\u4F4D\u30D7\u30E9\u30F3</div></div>
<div class="wrap">
<div class="card"><h2>Pro \u3067\u3067\u304D\u308B\u3053\u3068</h2><ul>
<li>\u540D\u524D\u306E\u6A2A\u306B <span class="badge">PRO</span> \u30D0\u30C3\u30B8\u304C\u4ED8\u304F</li>
<li>\u5E83\u544A\u304C\u4E00\u5207\u8868\u793A\u3055\u308C\u306A\u304F\u306A\u308B\uFF08\u5168\u753B\u9762\u30FB\u30D0\u30CA\u30FC\u30FB\u5C0F\u7A93\u3059\u3079\u3066\uFF09</li>
<li>Pro \u306F\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u304B\u3089\u4ED8\u4E0E\u3055\u308C\u307E\u3059\u3002\u4ED8\u3051\u3066\u307B\u3057\u3044\u4EBA\u306F\u7BA1\u7406\u8005\u306B\u4F1D\u3048\u3066\u304F\u3060\u3055\u3044</li>
</ul></div>
<div class="card"><h2>BlueTalk Premium \u3068\u306E\u9055\u3044</h2><ul>
<li>Premium\uFF08\u91D1\u8272\u306E\u2713\uFF09\uFF1A\u8A8D\u8A3C\u30D0\u30C3\u30B8\u3002\u5E83\u544A\u306F\u8868\u793A\u3055\u308C\u307E\u3059</li>
<li>Pro\uFF08\u9752\u3044 PRO \u30D0\u30C3\u30B8\uFF09\uFF1A\u8A8D\u8A3C\u30D0\u30C3\u30B8\u306B\u52A0\u3048\u3066\u5E83\u544A\u304C\u5168\u90E8\u51FA\u306A\u304F\u306A\u308A\u307E\u3059</li>
<li>\u4E21\u65B9\u306E\u30D0\u30C3\u30B8\u3092\u4ED8\u3051\u308B\u3053\u3068\u3082\u3067\u304D\u307E\u3059</li>
</ul></div>
<a class="cta" href="/app.html">\u30A2\u30D7\u30EA\u306B\u623B\u308B \u25B6</a>
</div>
<footer>\xA9 2026 BlueTalk<br>\u3053\u306E\u30DA\u30FC\u30B8\u306F BlueTalk Pro \u306E\u516C\u5F0F\u6848\u5185\u30DA\u30FC\u30B8\u3067\u3059</footer>
</body></html>` };
function adPage(path) {
  const k = String(path).replace(/^\/ad\//, "").replace(/\.html$/, "");
  const h = AD_PAGES[k];
  if (!h)
    return new Response("not found", { status: 404 });
  return new Response(h, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache, no-store" } });
}
__name(adPage, "adPage");
__name2(adPage, "adPage");
__name22(adPage, "adPage");
var worker_default = { async fetch(request, env) {
  try {
    try {
      if (!globalThis.__btMigAdsDone && !await btKvGet2(env, "bluetalk:migrations:ads_default_on")) {
        const rows = await readTable(env, "users");
        let changed = false;
        for (const r of rows) {
          if (r && r.ads_off === true) {
            r.ads_off = false;
            changed = true;
          }
        }
        if (changed)
          await writeTable(env, "users", rows);
        await btKvPut2(env, "bluetalk:migrations:ads_default_on", String(Date.now()));
      }
      globalThis.__btMigAdsDone = true;
    } catch (me2) {
    }
    return await handler(request, env);
  } catch (e) {
    try {
      return json({ error: "internal error" }, 500, request.headers.get("Origin") || new URL(request.url).origin);
    } catch (e2) {
      return new Response("error", { status: 500 });
    }
  }
} };
async function handler(request, env) {
  const incoming = new URL(request.url);
  const origin2 = request.headers.get("Origin") || incoming.origin;
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: corsHeaders(origin2) });
  if (incoming.pathname === "/manifest.webmanifest")
    return pwaManifest();
  if (incoming.pathname === "/api/health") {
    let kv = false, d1 = false;
    try { await btKvGet2(env, "btx_version"); kv = true; } catch (e) {}
    try { if (env.BLUETALK_D1) { await env.BLUETALK_D1.prepare("SELECT 1").first(); d1 = true; } } catch (e) {}
    return json({ ok: kv, kv, d1, time: Date.now() }, kv ? 200 : 503, origin2);
  }
  if (incoming.pathname === "/sw.js")
    return serviceWorker();
  if (incoming.pathname === "/admin.html")
    return adminPage();
  const callGateway = await handleCallGateway(request, incoming, origin2);
  if (callGateway)
    return callGateway;
  const mediaResponse = await handleMedia(request, env, incoming, origin2);
  if (mediaResponse)
    return mediaResponse;
  const lineStickers2 = await handleLineStickers(request, env, incoming, origin2);
  if (lineStickers2)
    return lineStickers2;
  const accountStatus = await handleAccountStatus(request, env, incoming, origin2);
  if (accountStatus)
    return accountStatus;
  const turnCredentials = await handleTurnCredentials(request, env, incoming, origin2);
  if (turnCredentials)
    return turnCredentials;
  const btBig = await handleBtBig(request, env, incoming, origin2);
  if (btBig)
    return btBig;
  const btMedia = await handleBtMedia(request, env, incoming);
  if (btMedia)
    return btMedia;
  if (incoming.pathname.startsWith("/tables/"))
    return handleTables(request, env, incoming, origin2);
  if (incoming.pathname.startsWith("/api/admin/"))
    return handleAdmin(request, env, incoming, origin2);
  if (incoming.pathname.startsWith("/ad/"))
    return adPage(incoming.pathname);
  const upstream = new URL(UPSTREAM_ORIGIN);
  upstream.pathname = incoming.pathname;
  upstream.search = incoming.search;
  return enhanceHtml(await fetch(new Request(upstream.toString(), request), { redirect: "manual" }), env);
  ;
}
__name(handler, "handler");
__name2(handler, "handler");
__name22(handler, "handler");
var BANNERS = {
  "ad-scratch": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 360" width="1080" height="360" role="img" aria-label="Scratch \u5E83\u544A\u30D0\u30CA\u30FC">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff8a00"/>
      <stop offset="1" stop-color="#4d79ff"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="360" fill="url(#bg)"/>
  <circle cx="960" cy="50" r="150" fill="#ffffff" opacity="0.13"/>
  <circle cx="980" cy="300" r="90" fill="#ffffff" opacity="0.10"/>
  <circle cx="60" cy="330" r="70" fill="#ffffff" opacity="0.10"/>
  <text x="58" y="230" font-size="130">\u{1F431}</text>
  <text x="240" y="140" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="62" font-weight="800" fill="#ffffff">Scratch \u3067\u3001\u3064\u304F\u308D\u3046\u3002</text>
  <text x="242" y="205" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="30" fill="#ffffff" opacity="0.95">\u30B2\u30FC\u30E0\u30FB\u30A2\u30CB\u30E1\u30FB\u97F3\u697D \u2014 \u4E16\u754C\u4E2D\u306E\u5B50\u304C\u4F7F\u3063\u3066\u308B</text>
  <text x="242" y="258" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="28" fill="#ffffff" opacity="0.92">\u30D7\u30ED\u30B0\u30E9\u30DF\u30F3\u30B0\u306F\u7121\u6599\u30FB\u30D6\u30E9\u30A6\u30B6\u3067\u3059\u3050</text>
  <text x="242" y="315" font-family="ui-monospace,Consolas,monospace" font-size="24" fill="#ffffff" opacity="0.85">scratch.mit.edu</text>
</svg>`,
  "ad-linestore": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 360" width="1080" height="360" role="img" aria-label="LINE\u30B9\u30BF\u30F3\u30D7\u30B9\u30C8\u30A2 \u5E83\u544A\u30D0\u30CA\u30FC">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#06c755"/>
      <stop offset="1" stop-color="#0ba54e"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="360" fill="url(#bg)"/>
  <circle cx="1000" cy="40" r="130" fill="#ffffff" opacity="0.12"/>
  <circle cx="90" cy="310" r="110" fill="#ffffff" opacity="0.10"/>
  <text x="58" y="230" font-size="130">\u{1F381}</text>
  <text x="240" y="140" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="58" font-weight="800" fill="#ffffff">\u30B9\u30BF\u30F3\u30D7\u3001\u3082\u3063\u3068\u5897\u3084\u305D\u3046\u3002</text>
  <text x="242" y="205" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="30" fill="#ffffff" opacity="0.95">Voom \u306B\u53D6\u308A\u8FBC\u3081\u308B\u30B9\u30BF\u30F3\u30D7\u304C\u52E2\u305E\u308D\u3044</text>
  <text x="242" y="258" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="28" fill="#ffffff" opacity="0.92">\u304A\u6C17\u306B\u5165\u308A\u3092\u63A2\u3057\u3066\u3001\u305D\u306E\u307E\u307E\u6295\u7A3F</text>
  <text x="242" y="315" font-family="ui-monospace,Consolas,monospace" font-size="24" fill="#ffffff" opacity="0.85">store.line.me</text>
</svg>`,
  "ad-canva": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 360" width="1080" height="360" role="img" aria-label="Canva \u5E83\u544A\u30D0\u30CA\u30FC">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7d2ae8"/>
      <stop offset="1" stop-color="#00c4cc"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="360" fill="url(#bg)"/>
  <circle cx="940" cy="70" r="150" fill="#ffffff" opacity="0.12"/>
  <circle cx="80" cy="60" r="60" fill="#ffffff" opacity="0.10"/>
  <circle cx="150" cy="330" r="90" fill="#ffffff" opacity="0.10"/>
  <text x="58" y="230" font-size="130">\u{1F3A8}</text>
  <text x="240" y="140" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="60" font-weight="800" fill="#ffffff">Canva \u3067\u3001\u304D\u305F\u3048\u3088\u3046\u3002</text>
  <text x="242" y="205" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="30" fill="#ffffff" opacity="0.95">\u30C1\u30E9\u30B7\u30FB\u30A2\u30A4\u30B3\u30F3\u30FB\u30B9\u30E9\u30A4\u30C9\u304C\u7121\u6599\u3067\u4F5C\u308C\u308B</text>
  <text x="242" y="258" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="28" fill="#ffffff" opacity="0.92">\u5B66\u6821\u306E\u767A\u8868\u3082\u3001\u3053\u308C\u4E00\u672C\u3067\u30D7\u30ED\u3063\u307D\u304F</text>
  <text x="242" y="315" font-family="ui-monospace,Consolas,monospace" font-size="24" fill="#ffffff" opacity="0.85">canva.com</text>
</svg>`,
  "ad-genspark": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 360" width="1080" height="360" role="img" aria-label="Genspark \u5E83\u544A\u30D0\u30CA\u30FC">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6a5cff"/>
      <stop offset="1" stop-color="#00d4ff"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="360" fill="url(#bg)"/>
  <circle cx="970" cy="60" r="140" fill="#ffffff" opacity="0.12"/>
  <circle cx="70" cy="320" r="100" fill="#ffffff" opacity="0.10"/>
  <circle cx="1020" cy="320" r="60" fill="#ffffff" opacity="0.10"/>
  <text x="58" y="230" font-size="130">\u2728</text>
  <text x="240" y="140" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="60" font-weight="800" fill="#ffffff">Genspark \u3067\u3001\u4F5C\u308D\u3046\u3002</text>
  <text x="242" y="205" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="30" fill="#ffffff" opacity="0.95">AI \u306B\u8A71\u3057\u304B\u3051\u308B\u3060\u3051\u3067\u3001\u30A2\u30D7\u30EA\u304C\u3067\u304D\u308B</text>
  <text x="242" y="258" font-family="system-ui,-apple-system,'Hiragino Kaku Gothic ProN','Noto Sans JP',sans-serif" font-size="28" fill="#ffffff" opacity="0.92">BlueTalk \u3082\u3001\u3053\u306E\u529B\u3067\u751F\u307E\u308C\u305F</text>
  <text x="242" y="315" font-family="ui-monospace,Consolas,monospace" font-size="24" fill="#ffffff" opacity="0.85">genspark.ai</text>
</svg>`
};
var CLIENT_JS = `/* ===== v3.56.0: PIN\u3067\u30ED\u30B0\u30A4\u30F3\uFF08BlueTalk\u306E\u4E2D\u3060\u3051\u3067\u5B8C\u7D50\u3002\u672C\u4F53\u30FB\u30D6\u30E9\u30A6\u30B6\u306E\u5185\u8535\u6A5F\u80FD\u306F\u4F7F\u308F\u306A\u3044\uFF09 ===== */
(function () {
  if (window.__btxPin) return; window.__btxPin = 1;
  function me() { try { return localStorage.getItem('bt_current_user') || ''; } catch (e) { return ''; } }
  function say(t) { try { if (typeof toast === 'function') toast(t); else alert(t); } catch (e) { alert(t); } }
  function msgEl() { return document.getElementById('login-msg') || document.getElementById('login-message') || document.querySelector('.login-msg') || document.querySelector('.login-message') || null; }
  var CSS = '#btxPinRow{display:flex;gap:8px;margin:8px 0}#btxPinIn{flex:1;min-width:0}#btxPinBtn{flex-shrink:0;white-space:nowrap}#btxPinWrap{margin:10px 0}#btxPinWrap small,#btxPinSetWrap small{display:block;margin-top:6px;color:#8aa;font-size:12px;line-height:1.5}';
  try { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); } catch (e) {}
  function pinLogin() {
    var un = (document.getElementById('login-username') || {}).value || '';
    var pin = (document.getElementById('btxPinIn') || {}).value || '';
    var msg = msgEl();
    if (!un) { if (msg) msg.textContent = 'ID\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044'; else alert('ID\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044'); return; }
    if (!pin) { if (msg) msg.textContent = 'PIN\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044'; else alert('PIN\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044'); return; }
    fetch('/btx/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: un, pin: pin }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) { var m = 'ID\u307E\u305F\u306FPIN\u304C\u9055\u3044\u307E\u3059'; if (msg) msg.textContent = m; else alert(m); return; }
        try { localStorage.setItem('bt_current_user', j.id); } catch (e) {}
        try { if (typeof autoAddFriendFromQuery === 'function') autoAddFriendFromQuery(j.id); } catch (x) {}
        window.location.href = 'app.html';
      })
      .catch(function () { var m = '\u30ED\u30B0\u30A4\u30F3\u306B\u5931\u6557\u3057\u307E\u3057\u305F'; if (msg) msg.textContent = m; else alert(m); });
  }
  function injectLogin() {
    if (document.getElementById('btxPinWrap')) return;
    var f = document.getElementById('login-password');
    if (!f || !f.parentNode) return;
    var card = f.closest('form') || f.closest('.card') || f.parentNode;
    var w = document.createElement('div'); w.id = 'btxPinWrap';
    w.innerHTML = '<div id="btxPinRow"><input id="btxPinIn" type="password" inputmode="numeric" maxlength="8" placeholder="PIN\uFF084\u301C8\u6587\u5B57\uFF09"><button id="btxPinBtn" type="button">PIN\u3067\u30ED\u30B0\u30A4\u30F3</button></div>' +
      '<small>PIN\u306FBlueTalk\u306E\u4E2D\u3060\u3051\u3067\u4F7F\u3046\u6697\u8A3C\u756A\u53F7\u3002\u30B9\u30DE\u30DB\u3084PC\u306E\u5185\u8535\u6A5F\u80FD\u306F\u4F7F\u308F\u306A\u3044\u3088\u3002</small>';
    card.appendChild(w);
    document.getElementById('btxPinBtn').addEventListener('click', function (e) { e.preventDefault(); pinLogin(); });
    document.getElementById('btxPinIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); pinLogin(); } });
  }
  async function setPin() {
    var u = me(); if (!u) { alert('\u30ED\u30B0\u30A4\u30F3\u3057\u3066\u304B\u3089\u8A2D\u5B9A\u3057\u3066\u306D'); return; }
    var pin = prompt('\u65B0\u3057\u3044PIN\uFF08\u534A\u89D2\u82F1\u6570\u5B574\u301C8\u6587\u5B57\uFF09\u3092\u5165\u308C\u3066\u306D');
    if (pin == null) return;
    pin = pin.trim();
    if (!/^[0-9A-Za-z]{4,8}$/.test(pin)) { alert('PIN\u306F\u534A\u89D2\u82F1\u6570\u5B574\u301C8\u6587\u5B57\u306B\u3057\u3066\u306D'); return; }
    var pw = prompt('\u78BA\u8A8D\u306E\u305F\u3081\u3001\u4ECA\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5165\u308C\u3066\u306D');
    if (pw == null) return;
    try {
      var r = await fetch('/btx/pin/set', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: u, pin: pin, password: pw }) });
      var j = await r.json();
      if (j && j.ok) say('PIN\u3092\u8A2D\u5B9A\u3057\u305F\u3088\uFF01\u6B21\u304B\u3089\u306FID\uFF0BPIN\u3067\u30ED\u30B0\u30A4\u30F3\u3067\u304D\u308B');
      else alert('\u8A2D\u5B9A\u3067\u304D\u306A\u304B\u3063\u305F: ' + ((j && j.error) || r.status));
    } catch (e) { alert('PIN\u8A2D\u5B9A\u306B\u5931\u6557: ' + (e.message || e)); }
  }
  function injectProfile() {
    if (document.getElementById('btxPinSetBtn')) return;
    var card = document.querySelector('#profileView .profile-card');
    if (!card) return;
    var d = document.createElement('div'); d.id = 'btxPinSetWrap'; d.style.marginTop = '10px';
    var b = document.createElement('button'); b.id = 'btxPinSetBtn'; b.type = 'button'; b.textContent = 'PIN\u3092\u8A2D\u5B9A\u30FB\u5909\u66F4';
    b.addEventListener('click', function (e) { e.preventDefault(); setPin(); });
    var note = document.createElement('small'); note.textContent = 'PIN\u306FBlueTalk\u306E\u4E2D\u3060\u3051\u3067\u4F7F\u3046\u6697\u8A3C\u756A\u53F7\uFF08\u534A\u89D2\u82F1\u6570\u5B574\u301C8\u6587\u5B57\uFF09\u3002\u8A2D\u5B9A\u306B\u306F\u4ECA\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u5FC5\u8981\u3060\u3088\u3002';
    d.appendChild(b); d.appendChild(note); card.appendChild(d);
  }
  function scan() { try { injectLogin(); injectProfile(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  setInterval(scan, 1500);
})();

/* ===== ドック選択は1つだけ ===== */
(function () {
  if (window.__btxDockFix) return; window.__btxDockFix = 1;
  function items() { var d = document.getElementById('btXdock'); return d ? Array.prototype.slice.call(d.children) : []; }
  function dedupe() {
    var list = items(); var on = list.filter(function (el) { return el.classList && (el.classList.contains('on') || el.classList.contains('active')); });
    if (on.length > 1) { for (var i = 0; i < on.length - 1; i++) { on[i].classList.remove('on'); on[i].classList.remove('active'); } }
  }
  document.addEventListener('click', function (e) {
    var d = document.getElementById('btXdock'); if (!d) return;
    var el = e.target && e.target.closest ? e.target.closest('#btXdock > *') : null;
    if (!el) return;
    items().forEach(function (x) { if (x !== el) { x.classList.remove('on'); x.classList.remove('active'); } });
    el.classList.add('on');
    setTimeout(dedupe, 300);
  }, true);
  function fixIcons() { items().forEach(function (el) { var v = el.getAttribute && el.getAttribute('data-view'); var ic = el.querySelector ? el.querySelector('i,svg') : null; if (!ic) return; var want = v === 'stickers' ? 'fa-star' : v === 'voom' ? 'fa-clapperboard' : v === 'chats' ? 'fa-comment' : v === 'friends' ? 'fa-user-group' : ''; if (want && ic.tagName === 'I' && ic.className.indexOf(want) < 0) ic.className = 'fa-solid ' + want; }); }
  setInterval(function () { dedupe(); fixIcons(); }, 800); fixIcons();
})();

/* ===== トーク行クリックのフォールバック ===== */
(function () {
  if (window.__btxChatOpenFix) return; window.__btxChatOpenFix = 1;
  document.addEventListener('click', function (e) {
    var row = e.target && e.target.closest ? e.target.closest('.chat-row[data-conv]') : null;
    if (!row) return;
    var id = row.getAttribute('data-conv');
    setTimeout(function () {
      var sh = document.getElementById('appShell');
      var room = document.getElementById('chatRoom');
      var opened = sh && sh.classList.contains('chat-open');
      var roomShown = room && room.style.display !== 'none' && room.offsetParent !== null;
      if (opened || roomShown) return;
      if (typeof window.openConversation === 'function') {
        try { window.openConversation(id); return; } catch (err) {}
      }
      if (sh) sh.classList.add('chat-open');
      if (room) room.style.display = 'flex';
      var es = document.getElementById('emptyState');
      if (es) es.style.display = 'none';
    }, 350);
  }, false);
})();

/* ===== OSパスキー (Face ID / Touch ID / Windows Hello) ===== */
(function () {
  if (window.__btxPasskey) return; window.__btxPasskey = 1;
  function b64uToBuf(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var bin = atob(s); var out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out.buffer; }
  function bufToB64u(buf) { var b = new Uint8Array(buf); var s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\\+/g, '-').replace(/\\\//g, '_').replace(/=+$/, ''); }
  function supported() { return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.get); }
  function post(path, body) { return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function (r) { return r.json(); }); }
  function passkeyLogin() {
    if (!supported()) { alert('この端末・ブラウザはパスキーに対応していません'); return; }
    post('/btx/webauthn/login/options').then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || '準備に失敗しました');
      var pk = j.publicKey; pk.challenge = b64uToBuf(pk.challenge);
      return navigator.credentials.get({ publicKey: pk }).then(function (cred) {
        return post('/btx/webauthn/login/verify', { cid: j.cid, id: cred.id, response: {
          clientDataJSON: bufToB64u(cred.response.clientDataJSON),
          authenticatorData: bufToB64u(cred.response.authenticatorData),
          signature: bufToB64u(cred.response.signature)
        }});
      });
    }).then(function (j) {
      if (j && j.ok) {
        try { localStorage.setItem('bt_current_user', j.id); } catch (e) {}
        window.location.href = 'app.html';
      } else alert((j && j.error) || 'パスキーログインに失敗しました');
    }).catch(function (e) {
      if (e && e.name === 'NotAllowedError') return;
      alert('パスキーログインに失敗しました: ' + ((e && e.message) || e));
    });
  }
  function passkeyReg() {
    if (!supported()) { alert('この端末・ブラウザはパスキーに対応していません'); return; }
    post('/btx/webauthn/register/options').then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || '準備に失敗しました');
      var pk = j.publicKey;
      pk.challenge = b64uToBuf(pk.challenge);
      pk.user.id = b64uToBuf(pk.user.id);
      pk.excludeCredentials = (pk.excludeCredentials || []).map(function (c) { return { type: 'public-key', id: b64uToBuf(c.id) }; });
      return navigator.credentials.create({ publicKey: pk }).then(function (cred) {
        return post('/btx/webauthn/register/verify', { id: cred.id, response: {
          clientDataJSON: bufToB64u(cred.response.clientDataJSON),
          attestationObject: bufToB64u(cred.response.attestationObject)
        }});
      });
    }).then(function (j) {
      if (j && j.ok) alert('パスキーを登録したよ！次からログイン画面の「Face ID / パスキーでログイン」が使える');
      else alert((j && j.error) || 'パスキー登録に失敗しました');
    }).catch(function (e) {
      if (e && e.name === 'NotAllowedError') return;
      alert('パスキー登録に失敗しました: ' + ((e && e.message) || e));
    });
  }
  function injectLogin() {
    if (document.getElementById('btxPasskeyLoginBtn')) return;
    var face = document.getElementById('btxFaceLoginBtn');
    var wrap = document.getElementById('btxPinWrap') || document.getElementById('login-password');
    var card = face ? face.parentNode : (wrap ? (wrap.id === 'btxPinWrap' ? wrap : (wrap.closest('form') || wrap.parentNode)) : null);
    if (!card) return;
    var b = document.createElement('button');
    b.id = 'btxPasskeyLoginBtn'; b.type = 'button'; b.textContent = 'Face ID / パスキーでログイン';
    b.style.cssText = 'width:100%;margin:6px 0 2px';
    b.addEventListener('click', function (e) { e.preventDefault(); passkeyLogin(); });
    card.appendChild(b);
  }
  function injectProfile() {
    if (document.getElementById('btxPasskeyRegBtn')) return;
    var host = document.getElementById('btxPinSetWrap') || document.querySelector('#profileView .profile-card');
    if (!host) return;
    var b = document.createElement('button');
    b.id = 'btxPasskeyRegBtn'; b.type = 'button'; b.textContent = 'パスキーを登録（Face ID等）';
    b.style.cssText = 'margin-right:8px';
    b.addEventListener('click', function (e) { e.preventDefault(); passkeyReg(); });
    host.insertBefore(b, host.firstChild);
  }
  function scan() { try { injectLogin(); injectProfile(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  setInterval(scan, 1500);
})();

/* ===== v3.57.0: \u9854\u3067\u30ED\u30B0\u30A4\u30F3\uFF08BlueTalk\u306E\u4E2D\u3060\u3051\u3067\u5B8C\u7D50\u3002\u7AEF\u672B\u306E\u5185\u8535\u9854\u8A8D\u8A3C\u306F\u4F7F\u308F\u306A\u3044\uFF09 ===== */
(function () {
  if (window.__btxFace) return; window.__btxFace = 1;
  var LIB = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js';
  var MODELS = 'https://cdn.jsdelivr.net/gh/vladmandic/face-api@master/model/';
  function me() { try { return localStorage.getItem('bt_current_user') || ''; } catch (e) { return ''; } }
  function say(t) { try { if (typeof toast === 'function') toast(t); else alert(t); } catch (e) { alert(t); } }
  var CSS = '#btxFaceOv{position:fixed;inset:0;background:rgba(6,14,24,.72);display:flex;align-items:center;justify-content:center;z-index:99999}#btxFaceOv .btx-face-card{background:#fff;border-radius:16px;padding:14px;width:min(92vw,340px);text-align:center}#btxFaceOv video{width:100%;border-radius:12px;background:#000;transform:scaleX(-1)}#btxFaceOv .btx-face-t{font-weight:bold;margin-bottom:8px}#btxFaceOv .btx-face-msg{min-height:20px;font-size:13px;color:#456;margin:8px 0}#btxFaceOv .btx-face-row{display:flex;gap:8px;justify-content:center}#btxFaceOv button{padding:9px 14px;border:0;border-radius:9px;background:#2f6fd0;color:#fff;cursor:pointer}#btxFaceOv button.btx-face-no{background:#33465e}#btxFaceOv button:disabled{opacity:.5}#btxFaceLoginBtn{width:100%;margin:6px 0 2px}#btxFaceRegBtn{margin-right:8px}';
  try { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); } catch (e) {}
  var libP = null, modelsP = null;
  function loadModels() {
    if (!modelsP) modelsP = loadLib().then(function () {
      return Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODELS),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODELS),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODELS)
      ]);
    }).catch(function (e) { modelsP = null; throw e; });
    return modelsP;
  }
  function loadLib() {
    if (window.faceapi) return Promise.resolve();
    if (!libP) libP = new Promise(function (res, rej) {
      var sc = document.createElement('script');
      sc.src = LIB;
      sc.onload = function () { res(); };
      sc.onerror = function () { libP = null; rej(new Error('\u9854\u5224\u5B9A\u306E\u30E9\u30A4\u30D6\u30E9\u30EA\u3092\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F\uFF08\u901A\u4FE1\u3092\u78BA\u8A8D\u3057\u3066\u306D\uFF09')); };
      document.head.appendChild(sc);
    });
    return libP;
  }
  function openCam(cb, auto) { auto = true;
    var ov = document.createElement('div'); ov.id = 'btxFaceOv';
    ov.innerHTML = '<div class="btx-face-card"><div class="btx-face-t">\u30AB\u30E1\u30E9\u3067\u9854\u3092\u78BA\u8A8D</div><video id="btxFaceVid" autoplay playsinline muted></video><div class="btx-face-msg" id="btxFaceMsg">\u6E96\u5099\u4E2D\u2026\uFF08\u521D\u56DE\u306F\u5C11\u3057\u6642\u9593\u304C\u304B\u304B\u308B\u3088\uFF09</div><div class="btx-face-row"><button type="button" id="btxFaceGo" disabled style="display:none">\u3053\u308C\u3067OK</button><button type="button" class="btx-face-no" id="btxFaceNo">\u3084\u3081\u308B</button></div></div>';
    document.body.appendChild(ov);
    var vid = ov.querySelector('#btxFaceVid');
    var msg = ov.querySelector('#btxFaceMsg');
    var go = ov.querySelector('#btxFaceGo');
    var stream = null, last = null, stopped = false, samples = [], sampleAt = 0;
    function close() {
      stopped = true;
      try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      try { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); } catch (e) {}
    }
    ov.querySelector('#btxFaceNo').addEventListener('click', close);
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 320, height: 320 }, audio: false }).then(function (stm) {
      stream = stm;
      try { vid.srcObject = stm; } catch (e) {}
      loadModels().then(function () {
        msg.textContent = '\u9854\u304C\u5C11\u3057\u5199\u308C\u3070OK\u3002\u81EA\u52D5\u3067\u8A8D\u8A3C\u3059\u308B\u3088';
        (function loop() {
          if (stopped) return;
          faceapi.detectSingleFace(vid, new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.15 })).withFaceLandmarks().withFaceDescriptor().then(function (r) {
            if (stopped) return;
            if (r && r.descriptor) {
              last = Array.from(r.descriptor).map(function (x) { return Math.round(x * 10000) / 10000; });
              go.disabled = false;
              if (auto) {
                if (!sampleAt) sampleAt = Date.now();
                samples.push(last);
                msg.textContent = '\u8A8D\u8A3C\u4E2D\u2026';
                if (samples.length >= 2 || Date.now() - sampleAt > 600) {
                  var avg = last.map(function(_, ix){ var s = 0; for (var si = 0; si < samples.length; si++) s += samples[si][ix]; return Math.round(s / samples.length * 10000) / 10000; });
                  close(); cb(avg); return;
                }
              }
              msg.textContent = '\u9854\u3092\u78BA\u8A8D\u3067\u304D\u3066\u308B\u3088\u3002\u300C\u3053\u308C\u3067OK\u300D\u3092\u62BC\u3057\u3066\u306D';
            }
            else { go.disabled = true; msg.textContent = '\u9854\u304C\u898B\u3064\u304B\u3089\u306A\u3044\u3088\u3002\u660E\u308B\u3044\u6240\u3067\u6B63\u9762\u3092\u5411\u3044\u3066\u306D'; }
            setTimeout(loop, 120);
          }).catch(function () { if (!stopped) setTimeout(loop, 400); });
        })();
      }).catch(function (e) { msg.textContent = '\u9854\u5224\u5B9A\u306E\u6E96\u5099\u306B\u5931\u6557: ' + (e.message || e); });
    }).catch(function () { msg.textContent = '\u30AB\u30E1\u30E9\u304C\u4F7F\u3048\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u30AB\u30E1\u30E9\u306E\u8A31\u53EF\u3092\u78BA\u8A8D\u3057\u3066\u306D'; });
    go.addEventListener('click', function () { if (!last) return; var d = last; close(); cb(d); });
  }
  function afterLogin(j) {
    if (j && j.ok) {
      try { localStorage.setItem('bt_current_user', j.id); localStorage.setItem('btx_face_auto', '1'); } catch (e) {}
      try { if (typeof autoAddFriendFromQuery === 'function') autoAddFriendFromQuery(j.id); } catch (x) {}
      window.location.href = 'app.html';
    } else alert((j && j.error) || '\u9854\u304C\u4E00\u81F4\u3057\u307E\u305B\u3093\u3067\u3057\u305F');
  }
  function faceLogin(tries) {
    tries = tries || 0;
    loadLib().then(function () {
      openCam(function (d) {
        fetch('/btx/face/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ d: d }) })
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (j && j.ok) afterLogin(j);
            else if (tries < 2) faceLogin(tries + 1);
            else afterLogin(j);
          })
          .catch(function () { alert('\u30ED\u30B0\u30A4\u30F3\u306B\u5931\u6557\u3057\u307E\u3057\u305F'); });
      }, true);
    }).catch(function (e) { alert(e.message || e); });
  }
  function faceReg() {
    var u = me(); if (!u) { alert('\u30ED\u30B0\u30A4\u30F3\u3057\u3066\u304B\u3089\u767B\u9332\u3057\u3066\u306D'); return; }
    var pw = prompt('\u78BA\u8A8D\u306E\u305F\u3081\u3001\u4ECA\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5165\u308C\u3066\u306D');
    if (pw == null) return;
    loadLib().then(function () {
      openCam(function (d) {
        fetch('/btx/face/set', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: u, password: pw, d: d }) })
          .then(function (r) { return r.json(); })
          .then(function (j) { if (j && j.ok) { try { localStorage.setItem('btx_face_auto', '1'); } catch (e) {} say('\u9854\u3092\u767B\u9332\u3057\u305F\u3088\uFF01\u6B21\u304B\u3089\u306F\u300C\u9854\u3067\u30ED\u30B0\u30A4\u30F3\u300D\u304C\u4F7F\u3048\u308B'); } else alert('\u767B\u9332\u3067\u304D\u306A\u304B\u3063\u305F: ' + ((j && j.error) || '')); })
          .catch(function () { alert('\u767B\u9332\u306B\u5931\u6557\u3057\u307E\u3057\u305F'); });
      });
    }).catch(function (e) { alert(e.message || e); });
  }
  function injectLogin() {
    if (document.getElementById('btxFaceLoginBtn')) return;
    var wrap = document.getElementById('btxPinWrap') || document.getElementById('login-password');
    if (!wrap || !wrap.parentNode) return;
    var card = wrap.id === 'btxPinWrap' ? wrap : (wrap.closest('form') || wrap.parentNode);
    var b = document.createElement('button');
    b.id = 'btxFaceLoginBtn'; b.type = 'button'; b.textContent = '\u9854\u3067\u30ED\u30B0\u30A4\u30F3';
    b.addEventListener('click', function (e) { e.preventDefault(); faceLogin(); });
    card.appendChild(b);
    try { (window.requestIdleCallback || setTimeout)(function () { loadModels().catch(function () {}); }); } catch (e) {}
    try {
      if (localStorage.getItem('btx_face_auto') === '1' && !sessionStorage.getItem('btx_face_tried')) {
        sessionStorage.setItem('btx_face_tried', '1');
        setTimeout(function () { faceLogin(); }, 800);
      }
    } catch (e) {}
  }
  function injectProfile() {
    if (document.getElementById('btxFaceRegBtn')) return;
    var host = document.getElementById('btxPinSetWrap') || document.querySelector('#profileView .profile-card');
    if (!host) return;
    var b = document.createElement('button');
    b.id = 'btxFaceRegBtn'; b.type = 'button'; b.textContent = '\u9854\u3092\u767B\u9332';
    b.addEventListener('click', function (e) { e.preventDefault(); faceReg(); });
    host.insertBefore(b, host.firstChild);
  }
  function scan() { try { injectLogin(); injectProfile(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
  setInterval(scan, 1500);
})();

/* ===== v3.58.0: \u30D1\u30B9\u30AD\u30FC\uFF08PIN\uFF09\u672A\u8A2D\u5B9A\u306E\u4EBA\u306B\u544A\u77E5\u3057\u3066\u8A2D\u5B9A\u30DA\u30FC\u30B8\u3078 ===== */
(function () {
  if (window.__btxPinNudge) return; window.__btxPinNudge = 1;
  function me() { try { return localStorage.getItem('bt_current_user') || ''; } catch (e) { return ''; } }
  function today() { try { return new Date().toISOString().slice(0, 10); } catch (e) { return ''; } }
  var CSS = '#btxPinNudge{position:fixed;left:10px;right:10px;bottom:10px;z-index:99998;background:#152238;border:1.5px solid #3d5a80;border-radius:14px;padding:12px 14px;box-shadow:0 8px 24px rgba(0,0,0,.4);font-family:system-ui,-apple-system,"Hiragino Sans",sans-serif}#btxPinNudge .btx-pn-t{font-size:14px;font-weight:bold;color:#e8eef7}#btxPinNudge .btx-pn-d{font-size:12.5px;color:#9fb4cc;margin-top:4px;line-height:1.5}#btxPinNudge .btx-pn-row{display:flex;gap:8px;margin-top:10px}#btxPinNudge button{flex:1;padding:9px 12px;border:0;border-radius:9px;font-size:14px;cursor:pointer}#btxPinNudge .btx-pn-go{background:#2f6fd0;color:#fff}#btxPinNudge .btx-pn-no{background:#2a3a52;color:#9fb4cc}';
  try { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); } catch (e) {}
  var shown = false;
  function hide(keep) {
    try { var b = document.getElementById('btxPinNudge'); if (b && b.parentNode) b.parentNode.removeChild(b); } catch (e) {}
    shown = false;
    if (keep) { try { localStorage.setItem('btxPinNudgeDate', today()); } catch (e) {} }
  }
  function show(uid) {
    if (shown) return;
    shown = true;
    var b = document.createElement('div'); b.id = 'btxPinNudge';
    b.innerHTML = '<div class="btx-pn-t">\\\u30D1\\\u30B9\\\u30AD\\\u30FC\\\uFF08PIN\\\uFF09\\\u304C\\\u307E\\\u3060\\\u8A2D\\\u5B9A\\\u3055\\\u308C\\\u3066\\\u306A\\\u3044\\\u3088</div>' +
      '<div class="btx-pn-d">\\\u8A2D\\\u5B9A\\\u3059\\\u308B\\\u3068ID\\\uFF0BPIN\\\u3067\\\u30ED\\\u30B0\\\u30A4\\\u30F3\\\u3067\\\u304D\\\u305F\\\u308A\\\u3001\\\u307B\\\u304B\\\u306E\\\u30B5\\\u30FC\\\u30D3\\\u30B9\\\u306BBlueTalk\\\u30A2\\\u30AB\\\u30A6\\\u30F3\\\u30C8\\\u3067\\\u5165\\\u308C\\\u308B\\\u3088\\\u3046\\\u306B\\\u306A\\\u308B\\\u3002</div>' +
      '<div class="btx-pn-row"><button type="button" class="btx-pn-go">\\\u8A2D\\\u5B9A\\\u3059\\\u308B</button><button type="button" class="btx-pn-no">\\\u4ECA\\\u65E5\\\u306F\\\u9589\\\u3058\\\u308B</button></div>';
    document.body.appendChild(b);
    b.querySelector('.btx-pn-go').addEventListener('click', function () { location.href = '/pin?user=' + encodeURIComponent(uid); });
    b.querySelector('.btx-pn-no').addEventListener('click', function () { hide(true); });
  }
  var lastCheck = 0;
  function check() {
    try {
      if (!document.querySelector('#profileView')) return;   /* \u30A2\u30D7\u30EA\u306E\u753B\u9762\u3060\u3051 */
      var uid = me(); if (!uid) return;
      try { if (localStorage.getItem('btxPinSet_' + uid) === '1') { if (shown) hide(false); return; } } catch (e) {}
      if (!shown) { try { if (localStorage.getItem('btxPinNudgeDate') === today()) return; } catch (e) {} }
      var now = Date.now(); if (now - lastCheck < 10000) return; lastCheck = now;
      fetch('/btx/pin/status?user=' + encodeURIComponent(uid), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.ok) return;
          if (j.set) { try { localStorage.setItem('btxPinSet_' + uid, '1'); } catch (e) {} if (shown) hide(false); }
          else if (!shown) show(uid);
        })
        .catch(function () {});
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', check); else check();
  setInterval(check, 3000);
})();

/* ===== v3.54.0: \u524A\u9664\u3055\u308C\u305F\u30A2\u30AB\u30A6\u30F3\u30C8\u306E\u304A\u77E5\u3089\u305B ===== */
(function () {
  if (window.__btxDeletedMsg) return; window.__btxDeletedMsg = 1;
  function q(s){ try { return new URLSearchParams(location.search).get(s); } catch(e){ return null; } }
  var CSS = "#btDeletedBox{margin:10px 0;padding:10px 14px;border-radius:12px;background:#fdecec;border:1.5px solid #e35d5d;color:#8c1d1d;font-size:13.5px;line-height:1.6;font-weight:600}#btDeletedBox b{color:#b42323}";
  function injectBanner(){
    var form = document.getElementById("form-login") || document.getElementById("form-signup");
    if (q("deleted") !== "1") return;
    try { if (sessionStorage.getItem("btx_deleted_flow") !== "1") return; sessionStorage.removeItem("btx_deleted_flow"); } catch (eS1) {}   /* v3.62.0: \u5B9F\u969B\u306B\u524A\u9664\u3092\u3057\u305F\u7AEF\u672B\u30FB\u30BF\u30D6\u3067\u306E\u307F\u51FA\u3059(URL\u6B8B\u308A\u30FB\u8AA4\u30A8\u30E9\u30FC\u3067\u306F\u51FA\u3055\u306A\u3044) */   /* v3.59.1: \u524A\u9664\u30D5\u30ED\u30FC\u304B\u3089\u306E\u3068\u304D\u3060\u3051\u51FA\u3059\u3002\u30ED\u30B0\u30A2\u30A6\u30C8\u306A\u3069\u901A\u5E38\u306E\u30ED\u30B0\u30A4\u30F3\u753B\u9762\u3067\u306F\u51FA\u3055\u306A\u3044 */
    if (!form || form.__btxDel) return;
    form.__btxDel = 1;
    try { var st = document.createElement("style"); st.textContent = CSS; (document.head||document.documentElement).appendChild(st); } catch(e0){}
    var box = document.createElement("div"); box.id = "btDeletedBox";
    if (q("deleted") === "1") box.innerHTML = "<b>\u304A\u6C17\u306E\u6BD2\u3067\u3059\u304C\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u6D88\u53BB\u3055\u308C\u3066\u3057\u307E\u3044\u307E\u3057\u305F\u3002</b><br>\u3082\u3046\u4E00\u5EA6\u4F7F\u3044\u305F\u3044\u3068\u304D\u306F\u3001\u7BA1\u7406\u8005\u306B\u983C\u3081\u3070\u5FA9\u65E7\u3057\u3066\u3082\u3089\u3048\u307E\u3059\u3002";
    else box.innerHTML = "\u304A\u6C17\u306E\u6BD2\u3067\u3059\u304C\u3001\u3053\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u524A\u9664\u3055\u308C\u3066\u3044\u307E\u3059\u3002\u4F5C\u308A\u76F4\u3059\u5834\u5408\u306F\u65B0\u898F\u767B\u9332\u304B\u3089\u3069\u3046\u305E\u3002";
    form.parentNode.insertBefore(box, form);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", injectBanner);
  else injectBanner();
  setInterval(injectBanner, 1200);
})();
/* ===== v3.53.0: \u30ED\u30B0\u30A4\u30F3\u72B6\u614B\u3068Cookie\u3092\u540C\u671F\uFF08\u30ED\u30B0\u30A4\u30F3\u753B\u9762\u306E\u3061\u3089\u3064\u304D\u9632\u6B62\uFF09 ===== */
(function () {
  if (window.__btxCookieSync) return; window.__btxCookieSync = 1;
  function setCookie(id) { try { document.cookie = 'bt_u=' + encodeURIComponent(id) + '; Max-Age=31536000; Path=/; SameSite=Lax'; } catch (e) {} }
  function clearCookie() { try { document.cookie = 'bt_u=; Max-Age=0; Path=/'; } catch (e) {} }
  try {
    var d = Object.getOwnPropertyDescriptor(Storage.prototype, 'setItem');
    if (d && d.configurable && !(d.value && d.value.__btxSync)) {
      var os = d.value;
      var ns = function (k, v) { try { if (k === 'bt_current_user' && v) setCookie(v); } catch (e) {} return os.call(this, k, v); };
      ns.__btxSync = 1;
      Object.defineProperty(Storage.prototype, 'setItem', { value: ns, writable: true, configurable: true });
    }
  } catch (e) {}
  try {
    var d2 = Object.getOwnPropertyDescriptor(Storage.prototype, 'removeItem');
    if (d2 && d2.configurable && !(d2.value && d2.value.__btxSync)) {
      var or2 = d2.value;
      var nr = function (k) { try { if (k === 'bt_current_user') clearCookie(); } catch (e) {} return or2.call(this, k); };
      nr.__btxSync = 1;
      Object.defineProperty(Storage.prototype, 'removeItem', { value: nr, writable: true, configurable: true });
    }
  } catch (e) {}
  try {
    var hasCk = document.cookie.indexOf('bt_u=') !== -1;
    var cur = localStorage.getItem('bt_current_user');
    if (!hasCk && cur) setCookie(cur);
    else if (hasCk && !cur) clearCookie();
  } catch (e) {}
})();

/* ===== v3.61.0: \u30B9\u30BF\u30F3\u30D7\u4FDD\u5B58\u306Fbluechatx\u6642\u4EE3\u306E\u4ED5\u7D44\u307F\u306B\u623B\u3059(\u5909\u63DB\u306A\u3057) =====
   \u9577\u62BC\u3057\u304B\u53F3\u30AF\u30EA\u30C3\u30AF\u3067\u3001\u5143\u306E\u753B\u50CF\u3092\u305D\u306E\u307E\u307E download \u30EA\u30F3\u30AF\u3067\u7AEF\u672B\u306B\u6E21\u3059\u3060\u3051\u3002
   bluechatx(2026-07)\u306E downloadImage() \u3068\u540C\u3058\u3002\u52D5\u304F\u30B9\u30BF\u30F3\u30D7\u306F\u52D5\u3044\u305F\u307E\u307E\u4FDD\u5B58\u3055\u308C\u308B\u3002 */
(function () {
  var W = (typeof window !== 'undefined') ? window : null;
  if (!W) return;
  if (W.__btxStkSave) return; W.__btxStkSave = 1;
  function isStk(s) { return String(s || '').indexOf('stickershop.line-scdn.net') >= 0; }
  function nameOf(url) { var mm = String(url).match(/\\/sticker\\/(\\d+)\\//); return 'line_sticker_' + (mm ? mm[1] : Date.now().toString(36)) + '.png'; }
  function downloadImage(href, filename) {
    var a = document.createElement('a');
    a.href = href;
    a.download = filename || 'sticker.png';
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    try { if (typeof toast === 'function') toast('\\\u753B\\\u50CF\\\u3092\\\u4FDD\\\u5B58\\\u3057\\\u307E\\\u3057\\\u305F'); } catch (e) {}
  }
  async function save(im) {
    var url = im.getAttribute('data-btx-anim') || im.getAttribute('src') || '';
    if (!url) return;
    try {
      /* \u30D0\u30A4\u30C8\u3092\u53D6\u3063\u3066Blob\u306B\u3057\u3066\u304B\u3089\u5373\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9(\u62BC\u3057\u305F\u77AC\u9593\u306B\u59CB\u307E\u308B) */
      var r = await fetch('/btx/gifsrc?url=' + encodeURIComponent(url), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var buf = await r.arrayBuffer();
      var bu = URL.createObjectURL(new Blob([buf], { type: 'image/png' }));
      downloadImage(bu, nameOf(url));
      setTimeout(function () { try { URL.revokeObjectURL(bu); } catch (e) {} }, 60000);
    } catch (e) {
      try { if (typeof toast === 'function') toast('\\\u4FDD\\\u5B58\\\u3067\\\u304D\\\u306A\\\u304B\\\u3063\\\u305F\\\u3002\\\u3082\\\u3046\\\u4E00\\\u5EA6\\\u305F\\\u3081\\\u3057\\\u3066'); } catch (e2) {}
    }
  }
  function wire(el) {
    if (el.__btxStkW) return; el.__btxStkW = 1;
    var src = el.getAttribute('src') || '';
    var anim = el.getAttribute('data-btx-anim') || (src.indexOf('sticker_animation') >= 0 ? src : '');
    if (!anim && !isStk(src)) return;
    var t = null, sx = 0, sy = 0;
    function fire() { if (t) { clearTimeout(t); t = null; } save(el); }
    el.addEventListener('touchstart', function (e) {
      var p = e.touches && e.touches[0]; sx = p ? p.clientX : 0; sy = p ? p.clientY : 0;
      if (t) clearTimeout(t);
      t = setTimeout(fire, 550);
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (!t) return;
      var q = e.touches && e.touches[0];
      if (q && (Math.abs(q.clientX - sx) > 12 || Math.abs(q.clientY - sy) > 12)) { clearTimeout(t); t = null; }
    }, { passive: true });
    ['touchend', 'touchcancel'].forEach(function (ev) { el.addEventListener(ev, function () { if (t) { clearTimeout(t); t = null; } }, { passive: true }); });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); save(el); });
  }
  function scan(root) {
    try {
      var d = (root && root.querySelectorAll) ? root : document;
      var imgs = d.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) wire(imgs[i]);
    } catch (e) {}
  }
  scan(document);
  try { new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) scan(ms[i].target || document); }).observe(document.documentElement || document, { childList: true, subtree: true }); } catch (e) {}
  setInterval(function () { scan(document); }, 1500);
})();

/* ===== v3.52.6: \u52D5\u304F\u30B9\u30BF\u30F3\u30D7\u304C\u5927\u91CF\u306B\u3042\u308B\u30C8\u30FC\u30AF\u306E\u30D5\u30EA\u30FC\u30BA\u5BFE\u7B56 =====
   \u306A\u305C: 30\u500B\u306E\u300C\u52D5\u304F\u30B9\u30BF\u30F3\u30D7\u300D(APNG)\u304C\u3001\u753B\u9762\u5916\u3082\u542B\u3081\u3066\u540C\u6642\u306B\u8AAD\u307F\u8FBC\u307F\u30FB\u518D\u751F\u3055\u308C\u7D9A\u3051\u3001
   \u7AEF\u672B\u306E\u63CF\u753B\u304C\u8FFD\u3044\u3064\u304B\u305A\u30D5\u30EA\u30FC\u30BA\u3059\u308B\u3002
   \u5BFE\u7B56: \u6700\u521D\u306F\u9759\u6B62\u753B(android/sticker.png)\u3092\u51FA\u3057\u3001\u753B\u9762\u306B\u898B\u3048\u305F\u6642\u3060\u3051\u52D5\u304F\u7248\u306B\u5DEE\u3057\u66FF\u3048\u308B\u3002
   \u9759\u6B62\u7248\u304C\u7121\u3044\u30D1\u30C3\u30AF\u306F\u81EA\u52D5\u3067\u52D5\u304F\u7248\u306B\u623B\u3059\u3002 */
(function () {
  if (window.__btxStkAnim) return; window.__btxStkAnim = 1;
  var ANIM = 'sticker_animation';
  function staticUrl(u) {
    try {
      if (u.indexOf(ANIM) < 0) return '';
      if (u.indexOf('/iphone/sticker_animation.png') >= 0) return u.replace('/iphone/sticker_animation.png', '/android/sticker.png');
      return '';
    } catch (e) { return ''; }
  }
  var io = null;
  try {
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(function (es) {
        for (var i = 0; i < es.length; i++) {
          var el = es[i].target;
          try {
            var a = el.getAttribute('data-btx-anim');
            if (!a) continue;
            if (es[i].isIntersecting) { if (el.src !== a) el.src = a; }
            else { var s = staticUrl(a); if (s && el.src !== s) el.src = s; }
          } catch (e) {}
        }
      }, { rootMargin: '160px' });
    }
  } catch (e) {}
  function scan(root) {
    try {
      var d = (root && root.querySelectorAll) ? root : document;
      var imgs = d.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) {
        var im = imgs[i];
        var src = im.getAttribute('src') || '';
        if (src.indexOf(ANIM) < 0) {
          var dv = im.getAttribute('data-btx-anim');
          if (dv) src = dv; else continue;
        }
        if (im.__btxAnim) continue;
        im.__btxAnim = 1;
        try {
          var anim = im.getAttribute('data-btx-anim') || src;
          im.setAttribute('data-btx-anim', anim);
          im.setAttribute('loading', 'lazy');
          im.setAttribute('decoding', 'async');
          im.addEventListener('error', function () {
            try { var a2 = im.getAttribute('data-btx-anim'); if (a2 && im.getAttribute('src') !== a2) im.src = a2; } catch (e) {}
          });
          var s2 = staticUrl(anim);
          if (s2) im.src = s2;
          if (io) io.observe(im);
        } catch (e) {}
      }
    } catch (e) {}
  }
  scan(document);
  try {
    new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) scan(ms[i].target || document); })
      .observe(document.documentElement || document, { childList: true, subtree: true });
  } catch (e) {}
  setInterval(function () { scan(document); }, 1200);
})();

/* ===== v3.52.4: \u30B9\u30BF\u30F3\u30D7\u3084\u5199\u771F\u304C\u591A\u3044\u30C8\u30FC\u30AF\u3067\u30D5\u30EA\u30FC\u30BA\u3059\u308B\u554F\u984C =====
   \u306A\u305C: 1\u3064\u306E\u30C8\u30FC\u30AF\u306B44\u500B\u306E\u30B9\u30BF\u30F3\u30D7(\u52D5\u304F\u30B9\u30BF\u30F3\u30D7\u542B\u3080)\u304C\u3042\u308B\u3068\u3001
   \u753B\u9762\u5916\u306E\u3082\u306E\u307E\u3067\u4E00\u6589\u306B\u8AAD\u307F\u8FBC\u307F\u30FB\u518D\u751F\u3055\u308C\u3066\u7AEF\u672B\u304C\u56FA\u307E\u308B\u3002
   \u898B\u3048\u3066\u3044\u308B\u5206\u3060\u3051\u8AAD\u3080\u3088\u3046\u306B\u3059\u308B\u3002 */
(function () {
  if (window.__btxLazy) return; window.__btxLazy = 1;
  function fix(root) {
    try {
      var d = (root && root.querySelectorAll) ? root : document;
      var imgs = d.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) {
        var im = imgs[i];
        if (im.__btxLazy) continue;
        im.__btxLazy = 1;
        try {
          if (!im.getAttribute('loading')) im.setAttribute('loading', 'lazy');
          if (!im.getAttribute('decoding')) im.setAttribute('decoding', 'async');
        } catch (e) {}
      }
    } catch (e) {}
  }
  fix(document);
  try {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) fix(ms[i].target || document);
    }).observe(document.documentElement || document, { childList: true, subtree: true });
  } catch (e) {}
  setInterval(function () { fix(document); }, 1500);
  /* \u52D5\u304F\u30B9\u30BF\u30F3\u30D7\u306F\u300C\u753B\u9762\u306B\u898B\u3048\u3066\u3044\u308B\u9593\u3060\u3051\u300D\u52D5\u304B\u3059 */
  try {
    var css = document.createElement('style');
    css.textContent = 'img{max-width:100%}';
    document.head.appendChild(css);
  } catch (e) {}
})();

/* ===== v3.52.3: \u7AEF\u672B\u306B\u4FDD\u5B58\u3055\u308C\u305F\u5DE8\u5927\u306A\u5C65\u6B74\u3067\u30D5\u30EA\u30FC\u30BA\u3059\u308B\u554F\u984C =====
   \u306A\u305C: \u30A2\u30D7\u30EA\u306F\u30C8\u30FC\u30AF\u3054\u3068\u306E\u5C65\u6B74\u3092 localStorage \u306E bt_hist_v1:\u4F1A\u8A71ID \u306B\u6700\u5927200\u4EF6\u4FDD\u5B58\u3057\u3001
   \u958B\u304F\u305F\u3073\u306B JSON.parse \u3057\u3066\u63CF\u753B\u3059\u308B\u3002\u4EE5\u524D\u306E\u7248\u3067\u306F 5\u767E\u4E07\u6587\u5B57\u306E\u672C\u6587\u3084 base64 \u306E\u5199\u771F\u304C
   \u305D\u306E\u307E\u307E\u4FDD\u5B58\u3055\u308C\u305F\u305F\u3081\u3001\u4FDD\u5B58\u304C\u6570MB\u306B\u306A\u308A\u3001\u958B\u304F\u305F\u3073\u306B\u56FA\u307E\u3063\u3066\u3044\u305F\u3002
   \u3053\u3053\u3067\u300C\u4FDD\u5B58\u6E08\u307F\u306E\u5DE8\u5927\u30C7\u30FC\u30BF\u300D\u3092\u8AAD\u307F\u8FBC\u3080\u524D\u306B\u524A\u308B\u3002\u4EE5\u5F8C\u306E\u4FDD\u5B58\u3082\u5DE8\u5927\u5316\u3055\u305B\u306A\u3044\u3002 */
(function () {
  if (window.__btxHistFix) return; window.__btxHistFix = 1;
  var MAX_FIELD = 20000;    /* 1\u3064\u306E\u9805\u76EE\u306E\u4E0A\u9650(\u6587\u5B57) */
  var MAX_ENTRY = 300000;   /* 1\u4F1A\u8A71\u3076\u3093\u306E\u4E0A\u9650(\u7D04300KB) */
  var KEEP = 60;            /* \u524A\u308B\u3068\u304D\u306B\u6B8B\u3059\u4EF6\u6570 */

  function trimRow(m) {
    if (!m || typeof m !== 'object') return m;
    var ks = Object.keys(m);
    for (var i = 0; i < ks.length; i++) {
      var k = ks[i];
      if (k === 'id' || k.indexOf('bt_') === 0) continue;
      var v = m[k];
      if (typeof v !== 'string' || v.length <= MAX_FIELD) continue;
      if (k === 'media_data' || v.indexOf('data:') === 0) {
        m['bt_len_' + k] = v.length; m['bt_pending'] = 1; m[k] = '';
      } else {
        m['bt_cut_' + k] = v.length;
        m[k] = v.slice(0, MAX_FIELD) + '\\\u2026(\\\u9577\\\u3059\\\u304E\\\u308B\\\u306E\\\u3067\\\u7701\\\u7565)';
      }
    }
    return m;
  }

  function clean() {
    try {
      var bad = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('bt_hist_v1:') !== 0) continue;
        var raw = '';
        try { raw = localStorage.getItem(k) || ''; } catch (e) { continue; }
        if (raw.length <= MAX_ENTRY) continue;          /* \u5C0F\u3055\u3044\u3082\u306E\u306F\u89E6\u3089\u306A\u3044 */
        var arr = null;
        try { arr = JSON.parse(raw); } catch (e) { arr = null; }
        if (!Array.isArray(arr)) { bad.push(k); continue; }
        var cut = arr.slice(-KEEP);
        for (var j = 0; j < cut.length; j++) trimRow(cut[j]);
        var out = '';
        try { out = JSON.stringify(cut); } catch (e) { out = ''; }
        try {
          if (out && out.length <= MAX_ENTRY) localStorage.setItem(k, out);
          else localStorage.removeItem(k);
        } catch (e) { try { localStorage.removeItem(k); } catch (e2) {} }
      }
      for (var d = 0; d < bad.length; d++) { try { localStorage.removeItem(bad[d]); } catch (e3) {} }
    } catch (e) {}
  }

  try {
    var _si = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (k, v) {
      try {
        if (typeof k === 'string' && k.indexOf('bt_hist_v1:') === 0 && typeof v === 'string' && v.length > MAX_ENTRY) {
          var a = null;
          try { a = JSON.parse(v); } catch (e) { a = null; }
          if (Array.isArray(a)) {
            var c = a.slice(-KEEP);
            for (var i = 0; i < c.length; i++) trimRow(c[i]);
            v = JSON.stringify(c);
          }
          if (v.length > MAX_ENTRY) v = JSON.stringify([]);
        }
      } catch (e) {}
      return _si(k, v);
    };
  } catch (e) {}

  clean();
  try { document.addEventListener('DOMContentLoaded', clean); } catch (e) {}
})();

/* BlueTalk client \u2014 \u65E2\u5B58UI\u306B\u6CE8\u5165\u3055\u308C\u308B(Voom\u30FB\u66F4\u65B0\u901A\u77E5\u30FB\u30B9\u30BF\u30F3\u30D7\u4FEE\u5FA9\u30FB\u901A\u8A71\u88DC\u5F37) */
(function(){
  if (window.__BTX_LOADED__) return; window.__BTX_LOADED__ = 1;
  try { if ('serviceWorker' in navigator) { var _lsw = 0; try { _lsw = Number(localStorage.getItem('btx_swupd') || 0); } catch(e){} if (Date.now() - _lsw > 43200000) { try { localStorage.setItem('btx_swupd', String(Date.now())); } catch(e){} navigator.serviceWorker.getRegistrations().then(function(rs){ rs.forEach(function(r){ try { r.update(); } catch(e){} }); }); } } } catch(e){}

  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  /* v3.47.4: \u3069\u3053\u304B\u3089\u3067\u3082\u547C\u3079\u308B\u3088\u3046\u306B\u516C\u958B\u3059\u308B(\u30B3\u30E1\u30F3\u30C8\u9001\u4FE1\u304C\u5225\u30B9\u30B3\u30FC\u30D7\u3067\u5931\u6557\u3057\u3066\u3044\u305F) */
  function currentUser(){
    try {
      /* v3.47.2: \u30A2\u30D7\u30EA\u672C\u4F53\u304C\u6301\u3063\u3066\u3044\u308B\u5024(bt_current_user)\u3092\u6700\u512A\u5148\u3002
         \u3053\u3053\u3092\u5F8C\u304B\u3089\u4E0A\u66F8\u304D\u3059\u308B\u3068\u3001\u5225\u306E\u4EBA\u306E\u540D\u524D\u3067\u30B3\u30E1\u30F3\u30C8\u3057\u3066\u3057\u307E\u3046 */
      var raw0 = localStorage.getItem('bt_current_user') || '';
      if (raw0 === 'undefined' || raw0 === 'null') raw0 = '';
      if (raw0) {
        try { var u0 = JSON.parse(raw0); if (u0 && (u0.id || u0.username)) { var v0 = String(u0.id || u0.username || u0.name || ''); if (v0) return v0; } } catch(e0) {}
        var s0 = String(raw0).replace(/^"|"$/g, ''); if (s0) return s0;
      }
      var mid = localStorage.getItem('btx_me_id') || '';
      if (mid) return mid;
      var raw = localStorage.getItem('bt_current_user') || '';
      if (raw) {
        try { var u = JSON.parse(raw); if (u && (u.id || u.username)) return String(u.id || u.username || u.name || ''); } catch(e) {}
        var s = String(raw).replace(/^"|"$/g, ''); if (s) return s;
      }
      return '';
    } catch(e){ return ''; }
  }
  window.__btxCurUser = currentUser;
  window.__btxBestUser = function(){
    try { var v = window.__btxCurUser ? window.__btxCurUser() : ''; if (v) return String(v); } catch(e){}
    try { var m = localStorage.getItem('btx_me_id') || ''; if (m) return String(m); } catch(e){}
    try { var n = localStorage.getItem('btx_me_name') || ''; if (n) return String(n); } catch(e){}
    return '';
  };
  /* v3.45.1: \u30ED\u30B0\u30A4\u30F3\u4E2D\u306E\u4EBA\u3092\u8272\u3005\u306A\u624B\u304C\u304B\u308A\u304B\u3089\u7279\u5B9A\u3059\u308B(\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u30FB\u3044\u3044\u306D\u306B\u5FC5\u8981) */
  (function(){
    if (window.__btxMeResolver) return; window.__btxMeResolver = 1;
    function looksId(s){ return /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s) || /^[a-z0-9]{14,}$/i.test(s); }
    /* v3.47.2: \u30E6\u30FC\u30B6\u30FC\u4E00\u89A7\u306B\u5B9F\u5728\u3059\u308BID\u3060\u3051\u3092\u4FDD\u5B58\u3059\u308B(\u5225\u4EBA\u306EID\u3092\u62FE\u308F\u306A\u3044\u305F\u3081) */
    var _ids = null;
    function validIds(){
      if (_ids) return Promise.resolve(_ids);
      return fetch('/tables/users').then(function(r){ return r.json(); }).then(function(d){
        var a = Array.isArray(d) ? d : (d && Array.isArray(d.data) ? d.data : (d && Array.isArray(d.users) ? d.users : []));
        _ids = a.map(function(u){ return String((u && u.id) || ''); }).filter(Boolean);
        return _ids;
      }).catch(function(){ return null; });
    }
    function set(id){
      id = String(id || ''); if (!looksId(id)) return;
      validIds().then(function(list){
        if (list && list.length && list.indexOf(id) === -1) return;   /* \u4E00\u89A7\u306B\u7121\u3044ID\u306F\u5225\u4EBA\u306E\u53EF\u80FD\u6027\u304C\u9AD8\u3044\u306E\u3067\u6368\u3066\u308B */
        try { localStorage.setItem('btx_me_id', id); } catch(e){}
      });
    }
    var lastName = '';
    function viaProfile(){
      try {
        var el = document.getElementById('profileName');
        var nm = el ? String(el.textContent || '').trim() : '';
        if (!nm || nm === lastName) return;
        lastName = nm;
        fetch('/tables/users').then(function(r){ return r.json(); }).then(function(d){
          var us = Array.isArray(d) ? d : (d && Array.isArray(d.data) ? d.data : (d && Array.isArray(d.users) ? d.users : []));
          for (var i = 0; i < us.length; i++){
            var u = us[i]; if (!u || !u.id) continue;
            if (String(u.display_name || '').trim() === nm || String(u.username || '').trim() === nm){ set(u.id); return; }
          }
        }).catch(function(){});
      } catch(e){}
    }
    function run(){
      try {
        var cur = localStorage.getItem('btx_me_id') || '';
        if (cur && looksId(cur)) return;
        var raw = localStorage.getItem('bt_current_user') || '';
        if (raw){ var s = String(raw).replace(/^"|"$/g, ''); if (looksId(s)){ set(s); return; } }
        viaProfile();
      } catch(e){}
    }
    try {
      var of = window.fetch ? window.fetch.bind(window) : null;
      if (of){
        window.fetch = function(u, opt){
          var url = String(u || '');
          try {
            if (opt && opt.body && typeof opt.body === 'string' && /\\/tables\\/messages|\\/tables\\/users/.test(url)){
              /* \u9001\u4FE1\u8005\u672C\u4EBA\u306EID(sender_id)\u3060\u3051\u3092\u898B\u308B\u3002user_id \u306F\u4ED6\u4EBA\u306EID\u306E\u3053\u3068\u304C\u3042\u308B\u306E\u3067\u4F7F\u308F\u306A\u3044 */
              var m = opt.body.match(/"sender_id"\\s*:\\s*"([^"]+)"/);
              if (m) set(m[1]);
            }
          } catch(e){}
          var p = of.apply(this, arguments);
          try {
            if (/\\/btx\\/login/.test(url)){
              p.then(function(r){ return r.clone().json(); }).then(function(d){
                var u2 = d && (d.user || d.data || d);
                if (u2 && u2.id) set(u2.id);
                else if (u2 && u2.username) set(u2.username);
              }).catch(function(){});
            }
          } catch(e){}
          return p;
        };
      }
    } catch(e){}
    setInterval(run, 2500); run();
  })();

  /* ===== 0) v3.10.0 API\u7D4C\u8DEF\u306E\u81EA\u52D5\u9078\u629E: \u3069\u306EURL\u30FB\u3069\u306E\u30AD\u30E3\u30C3\u30B7\u30E5\u753B\u9762\u3067\u958B\u3044\u3066\u3082\u3001\u6B63\u3057\u3044\u30B5\u30FC\u30D0\u30FC(bluetalk.by-youhei.workers.dev)\u306B\u5C4A\u304F\u3088\u3046\u306B\u3059\u308B ===== */
  var API_BASE = '';
  try { API_BASE = localStorage.getItem('btx_api_base') || ''; window.__BTX_APIBASE__ = API_BASE; } catch(e0a){}
  try {
    var _of0 = window.fetch;
    var API_PREFIXES = ['/btx/', '/api/', '/tables/', '/media/', '/bt-big/', '/rt/'];
    window.fetch = function(input, init){
      var u = typeof input === 'string' ? input : (input && input.url) || '';
      if (API_BASE && u.indexOf(API_BASE) !== 0) {
        for (var pi = 0; pi < API_PREFIXES.length; pi++) {
          if (u.indexOf(API_PREFIXES[pi]) === 0) { input = API_BASE + u; break; }
        }
      }
      return _of0.call(window, input, init);
    };
  } catch(e0b){}
  try {
    // v3.13.0: \u7AEF\u672B\u5074\u3067\u8D77\u304D\u305F\u4F8B\u5916\u3092\u5168\u90E8\u30B5\u30FC\u30D0\u30FC\u306B\u8A18\u9332(\u9001\u4FE1\u5931\u6557\u306E\u6B63\u4F53\u3092\u63B4\u3080)
    window.addEventListener('error', function(ev){ var m = (ev && (ev.message || (ev.error && ev.error.message))) || 'unknown'; logErr('err:' + String(m).slice(0, 30), m); });
    window.addEventListener('unhandledrejection', function(ev){ var r = ev && ev.reason; var m = (r && (r.message || r)) || 'unknown'; logErr('rej:' + String(m).slice(0, 30), m); });
  } catch(e0e){}
  function pickBase(){
    var cands = (location.origin.indexOf('bluetalk.by-youhei.workers.dev') !== -1) ? ['', 'https://bluetalk.by-youhei.workers.dev'] : ['https://bluetalk.by-youhei.workers.dev', ''];
    var i = 0;
    function tryNext(){
      if (i >= cands.length) { logErr('pickBase', new Error('\u3069\u306E\u30B5\u30FC\u30D0\u30FC\u5019\u88DC\u306B\u3082\u5C4A\u304B\u306A\u304B\u3063\u305F(\u56DE\u7DDA\u304B\u30D5\u30A3\u30EB\u30BF\u306E\u53EF\u80FD\u6027)')); return Promise.resolve(API_BASE); }
      var c = cands[i++];
      return fetch((c || '') + '/btx/version', { cache: 'no-store' }).then(function(r){
        if (!r.ok) throw new Error('HTTP ' + r.status);
        API_BASE = c; window.__BTX_APIBASE__ = API_BASE;
        try { localStorage.setItem('btx_api_base', API_BASE); } catch(e0c){}
        return API_BASE;
      }).catch(function(){ return tryNext(); });
    }
    return tryNext();
  }
  var _lastLog = {};
  function logErr(where, err){
    if (/:ok$/.test(where) || where.indexOf('boot:') === 0) return;
    var now = Date.now();
    if (_lastLog[where] && now - _lastLog[where] < 60000) return;
    _lastLog[where] = now;
    try {
      fetch('/btx/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ where: String(where).slice(0, 40), msg: String(err && err.message || err).slice(0, 300), origin: String(location.origin).slice(0, 100), base: String(API_BASE || '(\u672A\u78BA\u5B9A)').slice(0, 60), user: currentUser(), ua: String(navigator.userAgent).slice(0, 120) }) }).catch(function(){});
    } catch(e0d){}
  }

  /* ===== 1) \u30B9\u30BF\u30F3\u30D7\u53D6\u308A\u8FBC\u307F\u4FEE\u5FA9: store.line.me \u3078\u306E\u76F4fetch\u3092\u30B5\u30FC\u30D0\u30FC\u7D4C\u7531\u306B\u5DEE\u3057\u66FF\u3048\u308B
     (LINE\u30B9\u30C8\u30A2\u306FCORS\u30D8\u30C3\u30C0\u3092\u51FA\u3055\u306A\u3044=\u56FD\u95A2\u4FC2\u306A\u304F\u5931\u6557\u3059\u308B\u306E\u304C\u5143\u30D0\u30B0) ===== */
  try {
    var _of = window.fetch;
    window.fetch = function(input, init){
      var u = typeof input === 'string' ? input : (input && input.url) || '';
      if (u.indexOf('store.line.me') !== -1 || u.indexOf('line.me/S/sticker') !== -1){
        return _of('/btx/stamp/fetch?url=' + encodeURIComponent(u), { method:'GET' });
      }
      return _of(input, init);
    };
  } catch(e){}

  /* ===== 1b) v3.16.0: \u30A2\u30D7\u30EA\u672C\u4F53\u306E\u9001\u4FE1(sendMessage)\u3092\u5305\u3093\u3067\u5931\u6557\u7406\u7531\u3092\u8A18\u9332\u3059\u308B ===== */
  try {
    var _smWrapped = false;
    function wrapSM(){
      if (_smWrapped) return;
      var f = window.sendMessage;
      if (typeof f === 'function' && !f.__btxWrapped) {
        var w = function(m){
          var self = this, args = arguments;
          try {
            return Promise.resolve(f.apply(self, args)).catch(function(e){ logErr('sendMessage:' + ((m && m.type) || '?'), e); throw e; });
          } catch (e) { logErr('sendMessage:' + ((m && m.type) || '?'), e); throw e; }
        };
        w.__btxWrapped = 1;
        try { window.sendMessage = w; _smWrapped = true; } catch (e) {}
      }
    }
    var _smT = setInterval(function(){ wrapSM(); if (_smWrapped) clearInterval(_smT); }, 500);
    setTimeout(function(){ try { clearInterval(_smT); } catch (e) {} }, 20000);
  } catch (e0f){}

  /* ===== 2) \u901A\u8A71\u88DC\u5F37: \u63A5\u7D9A\u304C\u7834\u7DBB\u3057\u305F\u3089\u81EA\u52D5\u3067\u518D\u63A5\u7D9A\u3092\u8A66\u307F\u3066\u3001\u5206\u304B\u308B\u8A00\u8449\u3067\u4F1D\u3048\u308B ===== */
  try {
    var PC = window.RTCPeerConnection;
    function PatchedPC(cfg){ var pc = new PC(cfg);
      pc.addEventListener('iceconnectionstatechange', function(){
        if (pc.iceConnectionState === 'failed'){
          try { if (pc.restartIce) pc.restartIce(); } catch(e){}
          try { if (window.showToast) showToast('\u56DE\u7DDA\u304C\u4E0D\u5B89\u5B9A \u2014 \u901A\u8A71\u3092\u518D\u63A5\u7D9A\u4E2D\u2026'); } catch(e){}
        }
      });
      return pc;
    }
    PatchedPC.prototype = PC.prototype;
    window.RTCPeerConnection = PatchedPC;
  } catch(e){}

  /* ===== 3) \u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u901A\u77E5: \u8D77\u52D5\u6642\u306B\u7248\u3092\u78BA\u8A8D \u2192 \u65B0\u3057\u3051\u308C\u3070\u300C\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u60C5\u5831!\u300D ===== */
  function semver(v){ return String(v || '0').split('.').map(function(x){ return parseInt(x,10) || 0; }); }
  function isNewer(a,b){ var A = semver(a), B = semver(b); for (var i=0;i<4;i++){ var x=A[i]||0, y=B[i]||0; if (x!==y) return x>y; } return false; }
  function showUpdateModal(v){
    var ov = document.createElement('div'); ov.className = 'btx-modal-wrap';
    var items = (v.notes || []).map(function(n){ return '<li>' + esc(n) + '</li>'; }).join('');
    ov.innerHTML = '<div class="btx-modal" role="dialog" aria-label="\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u60C5\u5831">' +
      '<div class="btx-modal-eyebrow">' + esc(v.name || 'BlueTalk') + '</div>' +
      '<div class="btx-modal-title">Version ' + esc(v.version) + ' \u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u60C5\u5831!</div>' +
      '<ul class="btx-notes">' + items + '</ul>' +
      '<button class="btx-btn" type="button" id="btx-upd-ok">\u4F7F\u3063\u3066\u307F\u308B</button></div>';
    document.body.appendChild(ov);
    try { if (window.Notification && Notification.permission === 'granted'){
      new Notification(v.name + ' v' + v.version + ' \u306B\u66F4\u65B0!', { body: (v.notes || []).join(' / ') });
    } } catch(e){}
    document.getElementById('btx-upd-ok').addEventListener('click', function(){
      try { localStorage.setItem('btx_seen_version', v.version); } catch(e){}
      ov.remove();
    });
  }
  function checkVersion(){
    fetch('/btx/version', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(v){
      logErr('checkVersion:ok', 'v=' + v.version + ' seen=' + (localStorage.getItem('btx_seen_version') || '\u306A\u3057'));
      if (v.updating) showUpdateBanner(v.updating); else removeUpdateBanner();
      var seen = localStorage.getItem('btx_seen_version');
      if (isNewer(v.version, seen)) showUpdateModal(v);
    }).catch(function(e){ logErr('checkVersion:fail', e); });
  }
  var bannerEl = null;
  function removeUpdateBanner(){ if (bannerEl){ bannerEl.remove(); bannerEl = null; } }
  function showUpdateBanner(u){
    if (bannerEl){ bannerEl.querySelector('.btx-banner-text').textContent = 'Version ' + u.version + ' \u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u4E2D\u2026'; return; }
    bannerEl = document.createElement('button');
    bannerEl.className = 'btx-upd-banner'; bannerEl.type = 'button';
    bannerEl.innerHTML = '<span class="btx-banner-dot"></span><span class="btx-banner-text">Version ' + esc(u.version) + ' \u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u4E2D\u2026</span>';
    bannerEl.addEventListener('click', function(){ showUpdateDetailModal(u); });
    document.body.appendChild(bannerEl);
  }
  function showUpdateDetailModal(u){
    var ov = document.createElement('div'); ov.className = 'btx-modal-wrap';
    var items = (u.details || []).map(function(n){ return '<li>' + esc(n) + '</li>'; }).join('');
    ov.innerHTML = '<div class="btx-modal" role="dialog" aria-label="\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u4F5C\u696D\u4E2D">' +
      '<div class="btx-modal-eyebrow">' + esc(u.version) + '</div>' +
      '<div class="btx-modal-title">\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u4E2D\u2026</div>' +
      '<ul class="btx-notes">' + items + '</ul>' +
      '<p style="font-size:13px;color:var(--btx-muted,#7a8699)">\u4F5C\u696D\u304C\u7D42\u308F\u3063\u305F\u3089\u3001\u3053\u306E\u901A\u77E5\u306F\u81EA\u52D5\u3067\u6D88\u3048\u3066\u65B0\u6A5F\u80FD\u304C\u4F7F\u3048\u308B\u3088\u3046\u306B\u306A\u308B\u3002</p>' +
      '<button class="btx-btn" type="button" id="btx-upd-wait">\u308F\u304B\u3063\u305F</button></div>';
    document.body.appendChild(ov);
    document.getElementById('btx-upd-wait').addEventListener('click', function(){ ov.remove(); });
  }

  /* ===== 4) Voom: \u6295\u7A3F(\u5199\u771F\u30FB\u52D5\u753B\u30FB\u30D5\u30A1\u30A4\u30EB)+ \u3044\u3044\u306D + \u30B3\u30E1\u30F3\u30C8 + \u30C0\u30A6\u30F3\u30ED\u30FC\u30C9 ===== */
  var voomEl = null;
  var lastPosts = [];
  /* ===== \u30B3\u30E1\u30F3\u30C8 ===== */
  function openComments(id){
    if (!voomEl) return;
    var p = postById(id); if (!p) return;
    var el = document.getElementById('btx-csheet');
    if (!el){
      el = document.createElement('div'); el.className = 'btx-csheet'; el.id = 'btx-csheet';
      el.innerHTML = '<div class="btx-csheet-inner">' +
        '<div class="btx-csheet-head"><b>\u30B3\u30E1\u30F3\u30C8</b><button class="btx-csheet-x" type="button" aria-label="\u9589\u3058\u308B">\u2715</button></div>' +
        '<div class="btx-csheet-list" id="btx-csheet-list"></div>' +
        '<div class="btx-csheet-row"><input id="btx-csheet-in" type="text" placeholder="\u30B3\u30E1\u30F3\u30C8\u3092\u66F8\u304F"><button class="btx-btn" id="btx-csheet-send" type="button">\u9001\u4FE1</button></div>' +
      '</div>';
      voomEl.appendChild(el);
      el.addEventListener('click', function(e){ if (e.target === el) el.classList.remove('show'); });
      el.querySelector('.btx-csheet-x').addEventListener('click', function(){ el.classList.remove('show'); });
      el.querySelector('#btx-csheet-send').addEventListener('click', function(){ sendComment(el.getAttribute('data-id')); });
      el.querySelector('#btx-csheet-in').addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); sendComment(el.getAttribute('data-id')); } });
    }
    el.setAttribute('data-id', String(id));
    renderComments(p);
    el.classList.add('show');
  }
  function postById(id){
    for (var i = 0; i < lastPosts.length; i++){ if (String(lastPosts[i].id) === String(id)) return lastPosts[i]; }
    return null;
  }
  function renderComments(p){
    var l = document.getElementById('btx-csheet-list'); if (!l) return;
    var cs = (p && p.comments) || [];
    if (!cs.length){ l.innerHTML = '<div class="btx-csheet-empty">\u307E\u3060\u30B3\u30E1\u30F3\u30C8\u306F\u3042\u308A\u307E\u305B\u3093</div>'; return; }
    var out = [];
    for (var i = 0; i < cs.length; i++) out.push('<div class="btx-cmt-item"><b>' + esc(cs[i].user || cs[i].name || '\u540D\u7121\u3057\uFF08\u6614\u306E\u6295\u7A3F\uFF09') + '</b><span>' + esc(cs[i].text || '') + '</span></div>');
    l.innerHTML = out.join('');
    l.scrollTop = l.scrollHeight;
  }
  function sendComment(id){
    var inp = document.getElementById('btx-csheet-in'); if (!inp) return;
    var t = String(inp.value || '').trim(); if (!t) return;
    inp.value = '';
    fetch('/btx/voom/comment', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ id: id, user: currentUser(), text: t }) })
      .then(function(r){ return r.json(); })
      .then(function(){ return fetch('/btx/voom/posts', { cache:'no-store' }).then(function(r){ return r.json(); }); })
      .then(function(posts){ lastPosts = Array.isArray(posts) ? posts : []; var p = postById(id); if (p) renderComments(p); loadFeed(); })
      .catch(function(){ alert('\u30B3\u30E1\u30F3\u30C8\u3092\u9001\u308C\u307E\u305B\u3093\u3067\u3057\u305F'); });
  }
  /* ===== \u9001\u4FE1\u53D6\u308A\u6D88\u3057 ===== */
  function btxConfirm(msg, onYes){
    var el = document.getElementById('btx-confirm');
    if (!el){
      el = document.createElement('div'); el.className = 'btx-confirm'; el.id = 'btx-confirm';
      el.innerHTML = '<div class="btx-confirm-box"><div class="btx-confirm-msg"></div>' +
        '<div class="btx-confirm-row"><button class="btx-confirm-no" type="button">\u3044\u3044\u3048</button>' +
        '<button class="btx-confirm-yes" type="button">\u306F\u3044</button></div></div>';
      document.body.appendChild(el);
      el.addEventListener('click', function(e){ if (e.target === el) el.classList.remove('show'); });
      el.querySelector('.btx-confirm-no').addEventListener('click', function(){ el.classList.remove('show'); });
    }
    el.querySelector('.btx-confirm-msg').textContent = msg;
    el.querySelector('.btx-confirm-yes').onclick = function(){ el.classList.remove('show'); try { onYes(); } catch(e){} };
    el.classList.add('show');
  }
  function dropHist(mid){
    try{
      for (var i = 0; i < localStorage.length; i++){
        var k = localStorage.key(i);
        if (k && k.indexOf('bt_hist_v1:') === 0){
          try{
            var arr = JSON.parse(localStorage.getItem(k) || '[]');
            if (!Array.isArray(arr)) continue;
            var n = arr.filter(function(x){ return String(x && x.id) !== String(mid); });
            if (n.length !== arr.length) localStorage.setItem(k, JSON.stringify(n));
          }catch(e){}
        }
      }
    }catch(e){}
  }
  function btxRetract(row){
    if (!row) return;
    var mid = row.getAttribute('data-mid'); if (!mid) return;
    btxConfirm('\u3053\u306E\u9001\u4FE1\u3092\u53D6\u308A\u6D88\u3057\u307E\u3059\u304B\uFF1F', function(){
      fetch('/tables/messages/' + encodeURIComponent(mid), { method:'DELETE' })
        .then(function(r){
          if (r.ok || r.status === 204 || r.status === 404){
            try { if (row.parentNode) row.parentNode.removeChild(row); } catch(e){}
            dropHist(mid);
            try { if (typeof toast === 'function') toast('\u9001\u4FE1\u3092\u53D6\u308A\u6D88\u3057\u307E\u3057\u305F'); } catch(e){}
          } else { alert('\u53D6\u308A\u6D88\u305B\u307E\u305B\u3093\u3067\u3057\u305F(' + r.status + ')'); }
        })
        .catch(function(){ alert('\u901A\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F'); });
    });
  }
  try { var _dbg = { openComments: openComments }; try { _dbg.btxConfirm = btxConfirm; } catch(e1){} try { _dbg.btxRetract = btxRetract; } catch(e2){} window.__btxVoomDbg = _dbg; } catch(e){}

  /* ===== v3.35.0: \u6700\u59275\u30D5\u30A1\u30A4\u30EB + \u5F79\u5272(\u30B5\u30E0\u30CD\u30A4\u30EB/\u5185\u5BB9/\u914D\u5E03\u7269) + \u6587\u5B57\u3060\u3051\u306F\u81EA\u52D5\u3067\u66F8\u304B\u308C\u308B ===== */
  var currentFiles = [];
  function roleLabel(r){ return r === 'thumb' ? '\u30B5\u30E0\u30CD\u30A4\u30EB' : (r === 'dist' ? '\u914D\u5E03\u7269' : '\u5185\u5BB9'); }
  function renderFileList(){
    var host = document.getElementById('btx-voom-filelist'); if (!host) return;
    if (!currentFiles.length){ host.innerHTML = ''; return; }
    var out = [];
    for (var i = 0; i < currentFiles.length; i++){
      var it = currentFiles[i];
      var opts = ['content','thumb','dist'].map(function(r){
        return '<option value="' + r + '"' + (it.role === r ? ' selected' : '') + '>' + roleLabel(r) + '</option>';
      }).join('');
      out.push('<div class="btx-fileitem"><span class="btx-fname2">' + esc(it.file.name || 'file') + '</span>' +
        '<select data-role="' + i + '">' + opts + '</select>' +
        '<button type="button" class="btx-fitem-x" data-rm="' + i + '">\u2715</button></div>');
    }
    host.innerHTML = out.join('');
  }
  var __btTyped = {};
  function runTypewriter(){
    var els = document.querySelectorAll('.btx-short-text[data-typing="1"]');
    for (var i = 0; i < els.length; i++){
      var el = els[i];
      var card = (el.closest ? el.closest('.btx-short') : null);
      var key = (card ? card.getAttribute('data-id') : '') + '|' + String(el.getAttribute('data-full') || '').slice(0, 24);
      var full = el.getAttribute('data-full') || '';
      if (__btTyped[key]){ if (el.textContent !== full) el.textContent = full; el.classList.remove('btx-typing'); continue; }
      if (el.__typingNow) continue;
      el.__typingNow = 1;
      el.textContent = '';
      (function(e, f, k2){
        var n = 0;
        var step = Math.max(1, Math.round(f.length / 90));
        var iv = setInterval(function(){
          n += step;
          e.textContent = f.slice(0, n);
          if (n >= f.length){
            clearInterval(iv);
            e.textContent = f;
            e.classList.remove('btx-typing');
            __btTyped[k2] = 1;
          }
        }, 24);
      })(el, full, key);
    }
  }
  try { window.__btxRunTypewriter = runTypewriter; } catch(e){}

  function buildVoom(){
    if (voomEl) return;
    voomEl = document.createElement('div'); voomEl.className = 'btx-voom'; voomEl.style.display = 'none';
    voomEl.innerHTML =
      '<div class="btx-voom-head"><span class="btx-voom-title">Voom</span>' +
      '<button class="btx-iconbtn" id="btx-voom-plus" type="button" aria-label="\u6295\u7A3F">\uFF0B \u6295\u7A3F</button>' +
      '<button class="btx-iconbtn" type="button" id="btx-voom-close" aria-label="\u9589\u3058\u308B">\u2715</button></div>' +
      '<div class="btx-voom-body" id="btx-voom-body"><div id="btx-voom-feed" class="btx-feed"></div></div>' +
      '<div class="btx-sheet" id="btx-voom-sheet"><div class="btx-sheet-inner">' +
        '<b style="font-size:15px">\u65B0\u3057\u304F\u6295\u7A3F\u3059\u308B</b>' +
        '<textarea id="btx-voom-text" rows="3" placeholder="\u4ECA\u306A\u306B\u3057\u3066\u308B?"></textarea>' +
        '<div id="btx-voom-filelist" class="btx-filelist"></div>' +
        '<div class="btx-composer-row">' +
          '<label class="btx-chipbtn" for="btx-voom-add">\uFF0B \u30D5\u30A1\u30A4\u30EB\uFF08\u6700\u59275\u3064\uFF09</label>' +
          '<input type="file" id="btx-voom-add" multiple hidden>' +
          '<button class="btx-btn" type="button" id="btx-voom-post">\u6295\u7A3F</button>' +
        '</div>' +
        '<div style="font-size:12px;opacity:.7">\u30D5\u30A1\u30A4\u30EB\u3054\u3068\u306B\u300C\u30B5\u30E0\u30CD\u30A4\u30EB\uFF0F\u5185\u5BB9\uFF0F\u914D\u5E03\u7269\u300D\u3092\u9078\u3079\u308B\u3088\u3002\u6587\u5B57\u3060\u3051\u306A\u3089\u81EA\u52D5\u3067\u66F8\u304B\u308C\u308B\u6F14\u51FA\u306B\u306A\u308B\u3002</div>' +
      '</div></div>';
    document.body.appendChild(voomEl);
    document.getElementById('btx-voom-plus').addEventListener('click', function(){
      var sh = document.getElementById('btx-voom-sheet'); if (sh) sh.classList.toggle('show');
    });
    var sheet = document.getElementById('btx-voom-sheet');
    if (sheet) sheet.addEventListener('click', function(e){ if (e.target === sheet) sheet.classList.remove('show'); });
    document.getElementById('btx-voom-close').addEventListener('click', function(){ closeVoom(); });
    var hd = voomEl.querySelector('.btx-voom-head'), sy = null;
    hd.addEventListener('touchstart', function(e){ sy = e.touches[0].clientY; }, { passive: true });
    hd.addEventListener('touchmove', function(e){ if (sy !== null && e.touches[0].clientY - sy > 60) { sy = null; closeVoom(); } }, { passive: true });
    hd.addEventListener('touchend', function(){ sy = null; }, { passive: true });
    document.getElementById('btx-voom-add').addEventListener('change', function(e){
      var fs = e.target.files ? Array.prototype.slice.call(e.target.files) : [];
      e.target.value = '';
      for (var i = 0; i < fs.length; i++){ if (currentFiles.length >= 5) break; currentFiles.push({ file: fs[i], role: 'content' }); }
      renderFileList();
    });
    var fl = document.getElementById('btx-voom-filelist');
    fl.addEventListener('change', function(e){
      var sel = e.target.closest ? e.target.closest('select[data-role]') : null; if (!sel) return;
      var i = Number(sel.getAttribute('data-role'));
      if (currentFiles[i]) currentFiles[i].role = sel.value;
    });
    fl.addEventListener('click', function(e){
      var x = e.target.closest ? e.target.closest('[data-rm]') : null; if (!x) return;
      var i = Number(x.getAttribute('data-rm'));
      currentFiles.splice(i, 1); renderFileList();
    });
    document.getElementById('btx-voom-post').addEventListener('click', postVoom);
    /* v3.35.1: \u30EC\u30FC\u30EB\u30DC\u30BF\u30F3(\u3044\u3044\u306D/\u30B3\u30E1\u30F3\u30C8)\u306B\u30CF\u30F3\u30C9\u30E9\u3092\u4ED8\u3051\u308B(\u4ECA\u307E\u3067\u7121\u52B9\u3060\u3063\u305F) */
    var _feed = document.getElementById('btx-voom-feed');
    if (_feed && !_feed.__btxRailWired){
      _feed.__btxRailWired = 1;
      _feed.addEventListener('click', function(e){
        var t = e.target;
        var card = (t && t.closest) ? t.closest('.btx-short') : null; if (!card) return;
        var pid = card.getAttribute('data-id');
        var lk = (t.closest) ? t.closest('.btx-like') : null;
        if (lk){
          e.preventDefault(); e.stopPropagation();
          var sp = lk.querySelector('span');
          var on = !lk.classList.contains('on');
          lk.classList.toggle('on', on);
          var c0 = parseInt(sp ? sp.textContent : '0', 10) || 0;
          if (sp) sp.textContent = String(Math.max(0, c0 + (on ? 1 : -1)));
          fetch('/btx/voom/like', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ id: pid, user: currentUser(), on: on }) })
            .then(function(r){ return r.json(); })
            .then(function(j){ if (j && typeof j.count === 'number' && sp) sp.textContent = String(j.count); })
            .catch(function(){});
          return;
        }
        var cb = (t.closest) ? t.closest('.btx-cbtn') : null;
        if (cb){
          e.preventDefault(); e.stopPropagation();
          try { openComments(pid); }
          catch(err){ try { if (window.__btxVoomDbg && window.__btxVoomDbg.openComments) window.__btxVoomDbg.openComments(pid); } catch(err2){} }
          return;
        }
      }, true);
    }
    loadFeed();
  }
  function paintAdFreeToggle(){
    var b = document.getElementById('btx-adfree-toggle'); if (!b) return;
    var off = localStorage.getItem('btx_adfree') === '1';
    b.textContent = off ? '\u5E83\u544A\u30AA\u30D5\u4E2D' : '\u5E83\u544A\u3042\u308A';
    b.style.color = off ? 'var(--ok,#06c755)' : 'var(--btx-muted,#7a8699)';
  }
  function openVoom(){
    buildVoom();
    voomEl.style.display = 'block';
    document.querySelectorAll('.nav-item').forEach(function(b){ b.classList.remove('active'); });
    var mine = document.getElementById('btx-nav-voom'); if (mine) mine.classList.add('active');
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch(e){}
  }
  function closeVoom(){
    if (voomEl) voomEl.style.display = 'none';
    var mine = document.getElementById('btx-nav-voom'); if (mine) mine.classList.remove('active');
    var chats = document.querySelector('.nav-item[data-view="chats"]'); if (chats) chats.classList.add('active');
  }
  function mediaHTML(p){
    if (!p.media) return '';
    var src = (window.__BTX_APIBASE__ || '') + '/btx/voom/media/' + encodeURIComponent(p.id);
    if (p.media.kind === 'image') return '<img class="btx-media" src="' + src + '" alt="\u5199\u771F" loading="lazy">';
    if (p.media.kind === 'video') return '<video class="btx-media" src="' + src + '" controls preload="metadata"></video>';
    return '<a class="btx-filecard" href="' + src + '?dl=1" download="' + esc(p.media.name || 'file') + '">' + esc(p.media.name || '\u30D5\u30A1\u30A4\u30EB') + ' \u3092\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9</a>';
  }
  /* v3.45.0: YouTube \u30B7\u30E7\u30FC\u30C8\u98A8\u306E\u30A2\u30A4\u30B3\u30F3(SVG\u30FB\u8272\u306F\u9752) */
  var ICO = {
    heart: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M12 21C7 17.6 3.6 14.6 3.6 10.9 3.6 8.1 5.7 6 8.4 6c1.5 0 2.8.7 3.6 1.8C12.8 6.7 14.1 6 15.6 6c2.7 0 4.8 2.1 4.8 4.9 0 3.7-3.4 6.7-8.4 10.1z"/></svg>',
    cmt: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9.6L4.4 21V6a2 2 0 0 1 2-2z"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M13 3l8 8-8 8v-4.6c-5 0-8 1.2-10 5.6 0-7 3.4-11.4 10-11.6V3z"/></svg>',
    dl: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M11 3h2v9.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4L11 12.2V3zM5 19h14v2H5z"/></svg>'
  };
  function postCard(p, idx){
    var liked = p.likes && currentUser() && p.likes[currentUser()];
    var base = (window.__BTX_APIBASE__ || '');
    var isMulti = !!(p.files && p.files.length);
    var arr = isMulti ? p.files : (p.media ? [{ kind: p.media.kind, name: p.media.name, role: 'content', legacy: true }] : []);
    function urlFor(i){ return isMulti ? (base + '/btx/voom/media/' + encodeURIComponent(p.id) + '/' + i) : (base + '/btx/voom/media/' + encodeURIComponent(p.id)); }
    var thumb = null, content = null, dists = [];
    for (var i = 0; i < arr.length; i++){
      var f = arr[i], role = f.role || 'content';
      if (role === 'thumb'){ if (!thumb || f.kind === 'image') thumb = { f: f, i: i }; }
      else if (role === 'dist') dists.push({ f: f, i: i });
      else { if (!content) content = { f: f, i: i }; }
    }
    var mediaHTML = '', vctl = '';
    if (content){
      var cu = urlFor(content.i);
      if (content.f.kind === 'video'){
        var poster = thumb ? (' poster="' + urlFor(thumb.i) + '"') : '';
        mediaHTML = '<video class="btx-short-media" src="' + cu + '" playsinline loop preload="' + (idx < 1 ? 'auto' : idx < 4 ? 'metadata' : 'none') + '" data-btx-video="1" data-sz="' + (Number(content.f.size) || 0) + '"' + poster + '></video>';
        vctl = '<div class="btx-vctl">' +
          '<div class="btx-vbar" data-btx-bar="1"><div class="btx-vbuf"></div><div class="btx-vfill"></div><div class="btx-vknob"></div></div>' +
          '<div class="btx-vrow">' +
            '<button type="button" class="btx-vb" data-btx-act="back10">-10\u79D2</button>' +
            '<button type="button" class="btx-vb" data-btx-act="toggle">\u518D\u751F</button>' +
            '<button type="button" class="btx-vb" data-btx-act="fwd10">+10\u79D2</button>' +
            '<span class="btx-vtime">0:00 / 0:00</span>' +
            '<button type="button" class="btx-vb" data-btx-act="mute">\u97F3\u3092\u51FA\u3059</button>' +
          '</div></div>';
      } else if (content.f.kind === 'image') mediaHTML = '<img class="btx-short-media" src="' + cu + '" alt="\u5199\u771F" loading="' + (idx < 2 ? 'eager' : 'lazy') + '">';
      else mediaHTML = '<div class="btx-short-file">' + esc(content.f.name || '\u30D5\u30A1\u30A4\u30EB') + '</div>';
    } else if (thumb){
      mediaHTML = '<img class="btx-short-media" src="' + urlFor(thumb.i) + '" alt="\u30B5\u30E0\u30CD\u30A4\u30EB" loading="lazy">';
    }
    var bgHTML = (thumb && content) ? '<img class="btx-short-bg" src="' + urlFor(thumb.i) + '" alt="" aria-hidden="true">' : '';
    var textHTML = '';
    if (p.text){
      var hasMedia = !!(content || thumb || dists.length);
      if (hasMedia) textHTML = '<div class="btx-short-text">' + esc(p.text) + '</div>';
      else textHTML = '<div class="btx-short-text btx-typing" data-typing="1" data-full="' + esc(p.text) + '"></div>';
    }
    var distHTML = '';
    if (dists.length){
      var dOut = [];
      for (var d = 0; d < dists.length; d++){
        dOut.push('<a class="btx-distbtn" href="' + urlFor(dists[d].i) + '?dl=1" download="' + esc(dists[d].f.name || 'file') + '">\u914D\u5E03\u7269: ' + esc(dists[d].f.name || 'file') + '</a>');
      }
      distHTML = '<div class="btx-short-dist">' + dOut.join('') + '</div>';
    }
    var dlName = (arr.length && arr[0].name) ? arr[0].name : 'file';
    return '<div class="btx-short" data-id="' + esc(p.id) + '">' + bgHTML + mediaHTML + vctl +
      '<div class="btx-short-ov">' +
        '<div class="btx-short-author">' + esc(p.author || '') + (p.official ? '<span class="btx-badge">\u516C\u5F0F</span>' : '') + (p.ts ? '<span class="btx-short-date" style="opacity:.75;font-size:12px;margin-left:8px">' + esc(new Date(p.ts).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</span>' : '') + '</div>' +
        textHTML + distHTML +
        (content && content.f.kind === 'video' ? '<div class="btx-short-sound">\u30AA\u30EA\u30B8\u30CA\u30EB\u97F3\u6E90</div>' : '') +
      '</div>' +
      '<div class="btx-short-rail">' +
        '<button class="btx-railbtn btx-like' + (liked ? ' on' : '') + '" type="button" data-btx-rail="like" aria-label="\u3044\u3044\u306D" title="\u3044\u3044\u306D">' + ICO.heart + '<span>' + (p.likes ? Object.keys(p.likes).length : 0) + '</span></button>' +
        '<button class="btx-railbtn btx-cbtn" type="button" data-btx-rail="cmt" aria-label="\u30B3\u30E1\u30F3\u30C8" title="\u30B3\u30E1\u30F3\u30C8">' + ICO.cmt + '<span>' + ((p.comments ? p.comments.length : 0)) + '</span></button>' +
        '<button class="btx-railbtn btx-share" type="button" data-btx-rail="share" aria-label="\u5171\u6709" title="\u5171\u6709">' + ICO.share + '<span>\u5171\u6709</span></button>' +
        (arr.length ? '<a class="btx-railbtn btx-dl" data-btx-rail="dl" href="' + urlFor(0) + '?dl=1" download="' + esc(dlName) + '" aria-label="\u4FDD\u5B58">' + ICO.dl + '<span>\u4FDD\u5B58</span></a>' : '') +
      '</div>' +
    '</div>';
  }
  function adCard(a){
    var isAdmin = !!localStorage.getItem('btx_admin_token');
    var hideBtn = '<button class="btx-adhide" type="button" aria-label="\u3053\u306E\u5E83\u544A\u3092\u8868\u793A\u3057\u306A\u3044">\\xD7</button>';
    var hero = a.banner
      ? '<div class="btx-ad-bannerwrap">' + hideBtn + '<img class="btx-ad-banner" src="' + esc(a.banner) + '" alt="' + esc(a.title) + ' \u306E\u5E83\u544A\u30D0\u30CA\u30FC" loading="lazy"><span class="btx-ad-badge btx-ad-badge-onimg">\u5E83\u544A</span></div>'
      : '<div class="btx-ad-hero" style="background:linear-gradient(135deg,' + esc(a.color1 || '#06c755') + ',' + esc(a.color2 || '#03a1d1') + ')">' + hideBtn +
        '<span class="btx-ad-emoji">' + esc(a.icon || '\\u{1F4E2}') + '</span>' +
        '<div class="btx-ad-titles"><b>' + esc(a.title) + '</b><span class="btx-ad-badge">\u5E83\u544A</span></div>' +
      '</div>';
    return '<div class="btx-post btx-ad" data-adid="' + esc(a.id) + '">' +
      hero +
      '<div class="btx-ad-text">' + esc(a.text) + '</div>' +
      '<a class="btx-cta" href="' + esc(a.url) + '" target="_blank" rel="noopener nofollow">\u516C\u5F0F\u30B5\u30A4\u30C8\u3092\u898B\u308B \u2192</a>' +
      (isAdmin ? '<button class="btx-addel" type="button">\u3053\u306E\u5E83\u544A\u3092\u524A\u9664</button>' : '') +
      '</div>';
  }
  function loadAds(){
    var me = currentUser();
    var myAdFree = localStorage.getItem('btx_adfree') === '1';
    fetch('/btx/pro/users', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(pros){
      proUsers = Array.isArray(pros) ? pros : [];
      if (myAdFree || (me && proUsers.indexOf(me) !== -1)){ ads = []; if (voomEl && voomEl.style.display !== 'none') loadFeed(); return; }
      return fetch('/btx/ads/enabled', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(st){
        if (st && st.enabled === false){ ads = []; if (voomEl && voomEl.style.display !== 'none') loadFeed(); return; }
        return fetch('/btx/ads', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(d){
          var hid0 = []; try { hid0 = JSON.parse(localStorage.getItem('btx_hidden_ads') || '[]'); } catch(e){}
          ads = (Array.isArray(d) ? d : []).filter(function(a){ return hid0.indexOf(a.id) === -1; });
          if (voomEl && voomEl.style.display !== 'none') loadFeed();
        });
      });
    }).catch(function(){});
  }
  var proUsers = [];
  function adminPanelHTML(){
    if (!localStorage.getItem('btx_admin_token')) {
      return '<div class="btx-admin"><button id="btx-admin-login" type="button" class="btx-chipbtn">\u5E83\u544A\u3092\u7BA1\u7406(\u7BA1\u7406\u8005)</button></div>';
    }
    return '<div class="btx-admin"><button id="btx-ad-toggle" type="button" class="btx-chipbtn">\u5E83\u544A\u3092\u5168\u90E8\u30AA\u30D5\u306B\u3059\u308B(\u5168\u30E6\u30FC\u30B6\u30FC)</button>' +
      '<div style="margin:6px 0"><b>Pro\u3092\u4ED8\u4E0E/\u89E3\u9664(\u5E83\u544A\u304C\u6D88\u3048\u308B)</b>' +
      '<div style="display:flex;gap:6px"><input id="btx-pro-user" type="text" placeholder="\u30E6\u30FC\u30B6\u30FC\u540D" style="flex:1">' +
      '<button id="btx-pro-add" type="button" class="btx-chipbtn">\u4ED8\u4E0E</button>' +
      '<button id="btx-pro-del" type="button" class="btx-chipbtn">\u89E3\u9664</button></div></div>' +
      '<div style="margin:8px 0"><b>\u7BA1\u7406\u8005\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5909\u66F4</b><div style="display:flex;gap:6px"><input id="btx-pw-new" type="password" placeholder="\u65B0\u3057\u3044\u30D1\u30B9\u30EF\u30FC\u30C9(4\u6587\u5B57\u4EE5\u4E0A)" style="flex:1"><button id="btx-pw-save" type="button" class="btx-chipbtn">\u5909\u66F4</button></div></div>' +
      '<div style="margin:6px 0"><a href="/password" target="_blank" rel="noopener" class="btx-chipbtn" style="text-decoration:none;display:inline-block">\u5168\u54E1\u306EID\u30FB\u30D1\u30B9\u30EF\u30FC\u30C9\u7BA1\u7406\u3092\u958B\u304F</a></div>' +
      '<div style="margin:6px 0"><a href="/admin.html" class="btx-admin-link">\u5F93\u6765\u306E\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u3092\u958B\u304F\uFF08Ban\u30FB\u30A2\u30AB\u30A6\u30F3\u30C8\u524A\u9664\u30FB\u79F0\u53F7\uFF09</a></div>' +
      '<b>\u5E83\u544A\u3092\u8FFD\u52A0(\u7BA1\u7406\u8005)</b>' +
      '<input id="btx-ad-title" type="text" placeholder="\u5546\u54C1\u30FB\u30B5\u30FC\u30D3\u30B9\u540D" maxlength="40">' +
      '<input id="btx-ad-url" type="url" placeholder="\u516C\u5F0F\u30B5\u30A4\u30C8\u306EURL(https://\u2026)">' +
      '<textarea id="btx-ad-text" rows="2" placeholder="\u7D39\u4ECB\u6587(\u4E8B\u5B9F\u3060\u3051\u66F8\u304F)" maxlength="200"></textarea>' +
      '<button id="btx-ad-add" type="button" class="btx-btn">\u5E83\u544A\u3092\u8FFD\u52A0</button>' +
      '<span style="font-size:12px;color:var(--btx-muted,#7a8699)"> \u203B \u5B9F\u5728\u3057\u306A\u3044\u3082\u306E\u30FB\u30EA\u30F3\u30AF\u5207\u308C\u306F\u8F09\u305B\u306A\u3044\u3053\u3068</span>' +
      '<div style="margin:8px 0;border-top:1px solid rgba(0,0,0,.08);padding-top:8px"><b>\u524A\u9664\u6E08\u307F\u30A2\u30AB\u30A6\u30F3\u30C8\u306E\u5FA9\u65E7(30\u65E5\u4EE5\u5185)</b>' +
      '<div id="btx-tomb-list" style="font-size:12.5px;margin:4px 0;color:var(--btx-muted,#7a8699)">\u4E00\u89A7\u3092\u8AAD\u3080\u30DC\u30BF\u30F3\u3067\u898B\u3089\u308C\u308B</div>' +
      '<div style="display:flex;gap:6px;margin:4px 0"><input id="btx-tomb-id" type="text" placeholder="\u30E6\u30FC\u30B6\u30FC\u540D or ID" style="flex:1"><button id="btx-tomb-go" type="button" class="btx-chipbtn">\u5FA9\u65E7\u3059\u308B</button></div>' +
      '<button id="btx-tomb-list-btn" type="button" class="btx-chipbtn">\u524A\u9664\u6E08\u307F\u4E00\u89A7\u3092\u8AAD\u3080</button></div></div>';
  }
  function paintFeed(posts){
    var f = document.getElementById('btx-voom-feed'); if (!f) return;
    if (!posts || !posts.length) {
      f.innerHTML = '<div class="btx-short"><div class="btx-short-empty"><div style="font-size:40px">V</div><div>\u307E\u3060\u6295\u7A3F\u304C\u3042\u308A\u307E\u305B\u3093</div><div style="font-size:13px;opacity:.8">\u53F3\u4E0A\u306E\uFF0B\u6295\u7A3F\u304B\u3089\u59CB\u3081\u3088\u3046</div></div></div>';
      try { var bd0 = document.getElementById('btx-voom-body'); if (bd0) bd0.scrollTop = 0; } catch(e0){}
      return;
    }
    var first = Math.min(5, posts.length), out = [];
    for (var i = 0; i < first; i++) out.push(postCard(posts[i], i));
    f.innerHTML = out.join('');
    if (posts.length > first) {
      var rest = posts.slice(first);
      (window.requestIdleCallback || function(cb){ setTimeout(cb, 50); })(function(){
        var html = '';
        for (var j = 0; j < rest.length; j++) html += postCard(rest[j], first + j);
        f.insertAdjacentHTML('beforeend', html);
        if (window.__btxFeedSetup) { try { window.__btxFeedSetup(); } catch(e2){} }
      });
    }
    try { var bd = document.getElementById('btx-voom-body'); if (bd) bd.scrollTop = 0; } catch(e1){}
    if (window.__btxFeedSetup) { try { window.__btxFeedSetup(); } catch(e1b){} }
  }
  window.__btxPaintFeed = paintFeed;
  /* v3.45.0: \u524D\u56DE\u4FDD\u5B58\u3057\u305F\u5185\u5BB9\u3092\u5148\u306B\u63CF\u3044\u3066\u3001\u3042\u3068\u304B\u3089\u65B0\u3057\u3044\u5185\u5BB9\u306B\u66F8\u304D\u63DB\u3048\u308B(\u4F53\u611F\u304C\u901F\u3044) */
  function loadFeed(){
    var cached = null;
    try { cached = window.__btxCache && window.__btxCache.get('/btx/voom/posts'); } catch(e0){}
    if (cached && cached.d) paintFeed(cached.d);
    fetch('/btx/voom/posts').then(function(r){ return r.json(); }).then(function(posts){
      posts = posts || [];
      try {
        if (cached && JSON.stringify(cached.d) === JSON.stringify(posts)) return;  /* \u5909\u308F\u3063\u3066\u306A\u3051\u308C\u3070\u63CF\u304D\u76F4\u3055\u306A\u3044 */
      } catch(e1){}
      paintFeed(posts);
    }).catch(function(e2f){ logErr('loadFeed', e2f); });
  }
  function fileOf(id){ var el = document.getElementById(id); return (el && el.files && el.files[0]) ? el.files[0] : null; }
  /* v3.8.0: \u5199\u771F\u3092\u9001\u308B\u524D\u306B\u81EA\u52D5\u3067\u8EFD\u91CF\u5316(\u5927\u304D\u3044\u5199\u771F\u306F\u6295\u7A3F\u306B\u5931\u6557\u3057\u3084\u3059\u3044) */
  function shrinkImage(file){
    return new Promise(function(done){
      if (!file || String(file.type).indexOf('image/') !== 0 || file.type === 'image/gif') return done(file);
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function(){
        try {
          var max = 1600, sc = Math.min(1, max / Math.max(img.width, img.height));
          if (sc >= 1 && file.size < 1536 * 1024) { URL.revokeObjectURL(url); return done(file); }
          var cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.width * sc));
          cv.height = Math.max(1, Math.round(img.height * sc));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          cv.toBlob(function(blob){
            URL.revokeObjectURL(url);
            if (!blob || !blob.size) return done(file);
            done(new File([blob], (file.name || 'photo').replace(/\\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }));
          }, 'image/jpeg', 0.85);
        } catch (e) { URL.revokeObjectURL(url); done(file); }
      };
      img.onerror = function(){ URL.revokeObjectURL(url); done(file); };
      img.src = url;
    });
  }
  function jfetch(u, opt){
    return fetch(u, opt).then(function(r){
      return r.json().then(function(d){
        if (!r.ok) throw new Error(d && d.error ? d.error : '\u901A\u4FE1\u30A8\u30E9\u30FC(HTTP ' + r.status + ')');
        return d;
      }, function(){ throw new Error('\u30B5\u30FC\u30D0\u30FC\u306E\u5FDC\u7B54\u304C\u8AAD\u3081\u306A\u304B\u3063\u305F(HTTP ' + r.status + ')'); });
    });
  }
  /* v3.9.0: \u5927\u304D\u3044\u30D5\u30A1\u30A4\u30EB\u306F\u7D30\u304B\u304F\u5206\u3051\u3066\u9001\u308B\u3002\u5931\u6557\u3057\u305F\u90E8\u5206\u3060\u3051\u81EA\u52D5\u3067\u9001\u308A\u76F4\u3059 */
  var CHUNK_SIZE = 1536 * 1024;      /* v3.48.0: 1.5MB\u3002D1\u306E1\u884C2MB\u4E0A\u9650\u306B\u53CE\u3081\u308B */
  var UPLOAD_PARALLEL = 3;
  var CHUNK_TIMEOUT = 90000;   /* v3.64.0: 90\u79D2\u306B\u5EF6\u9577 */
  function jfetchT(u, opt, ms){
    opt = opt || {};
    if (typeof AbortController === 'undefined') return jfetch(u, opt);
    var ctl = new AbortController(); opt.signal = ctl.signal;
    var tm = setTimeout(function(){ try { ctl.abort(); } catch(e){} }, ms || CHUNK_TIMEOUT);
    return jfetch(u, opt).then(function(d){ clearTimeout(tm); return d; }, function(e){ clearTimeout(tm); throw e; });
  }               /* v3.40.0: 3\u672C\u540C\u6642\u306B\u9001\u3063\u3066\u901F\u304F\u3059\u308B */
  function setUploadProgress(done, total){
    try{
      var b = document.getElementById('btx-voom-post');
      if (b){
        if (window.__btxPostLabel === undefined) window.__btxPostLabel = b.textContent;
        var pct = total ? Math.round(100 * done / total) : 0;
        b.textContent = '\\\u9001\\\u4FE1\\\u4E2D ' + pct + '%';
      }
      var el = document.getElementById('btx-voom-prog');
      if (!el){
        var host = document.querySelector('#btx-voom-sheet .btx-sheet-inner') || document.getElementById('btx-voom-sheet');
        if (host){ el = document.createElement('div'); el.id = 'btx-voom-prog'; el.className = 'btx-prog'; host.appendChild(el); }
      }
      if (el){ var mbD=(done*CHUNK_SIZE/1048576), mbT=(total*CHUNK_SIZE/1048576); el.textContent='\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E2D\u2026 '+(Math.round(mbD*10)/10)+' / '+(Math.round(mbT*10)/10)+' MB ('+(total?Math.round(100*done/total):0)+'%)'; }
    }catch(e){}
  }
  function clearUploadProgress(){
    try{
      var b = document.getElementById('btx-voom-post');
      if (b && window.__btxPostLabel !== undefined) b.textContent = window.__btxPostLabel;
      var el = document.getElementById('btx-voom-prog'); if (el && el.parentNode) el.parentNode.removeChild(el);
    }catch(e){}
  }
  async function sendFilesInChunks(items, text, adminToken){
    var meta = items.map(function(it){
      return { name: it.file.name || 'file', ctype: it.file.type || 'application/octet-stream', size: it.file.size, role: it.role || 'content' };
    });
    var inited = await jfetch('/btx/voom/upload', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user: currentUser(), text: text, files: meta, chunkSize: CHUNK_SIZE, admin_token: adminToken || '' }) });
    var uid = inited.uploadId;
    /* \u9001\u308B\u9806\u756A(\u5168\u4F53\u3067\u306E\u901A\u3057\u756A\u53F7)\u3092\u5148\u306B\u6C7A\u3081\u308B */
    var jobs = [], g = 0;
    for (var fi = 0; fi < items.length; fi++){
      var file = items[fi].file;
      var n = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      for (var ci = 0; ci < n; ci++){
        jobs.push({ idx: g++, blob: file.slice(ci * CHUNK_SIZE, Math.min(file.size, (ci + 1) * CHUNK_SIZE)) });
      }
    }
    var total = jobs.length, done = 0;
    setUploadProgress(0, total);
    var cursor = 0, firstErr = null;
    async function worker(){
      while (true){
        if (firstErr) return;
        var my = cursor++; if (my >= total) return;
        var lastErr = null, ok = false;
        for (var t = 0; t < 3 && !ok; t++){
          try { await jfetchT('/btx/voom/upload/' + uid + '/' + jobs[my].idx, { method: 'POST', body: jobs[my].blob }, CHUNK_TIMEOUT); ok = true; }
          catch (e2) { lastErr = e2; await new Promise(function(rv){ setTimeout(rv, 500 * (t + 1)); }); }
        }
        if (!ok){ if (!firstErr) firstErr = lastErr || new Error('\\\u90E8\\\u5206\\\u306E\\\u9001\\\u4FE1\\\u306B\\\u5931\\\u6557'); return; }
        done++; setUploadProgress(done, total);
      }
    }
    var ps = [];
    for (var w = 0; w < Math.min(UPLOAD_PARALLEL, total); w++) ps.push(worker());
    await Promise.all(ps);
    if (firstErr) throw firstErr;
    /* v3.64.0: \u5B8C\u4E86\u51E6\u7406\u306F3\u56DE\u307E\u3067\u81EA\u52D5\u3067\u9001\u308A\u76F4\u3059(\u4E00\u6642\u7684\u306A503\u306B\u8010\u3048\u308B) */
    var lastCE = null;
    for (var _ct2 = 0; _ct2 < 3; _ct2++) {
      try { return await jfetch('/btx/voom/upload/' + uid + '/complete', { method: 'POST' }); }
      catch (eCE) { lastCE = eCE; await new Promise(function(rv){ setTimeout(rv, 1500 * (_ct2 + 1)); }); }
    }
    throw lastCE;
  }
  async function postVoom(){
    var btn = document.getElementById('btx-voom-post'); btn.disabled = true;
    try {
      var text = document.getElementById('btx-voom-text').value;
      var at = localStorage.getItem('btx_admin_token');
      if (currentFiles.length){
        for (var i = 0; i < currentFiles.length; i++){
          if (currentFiles[i].file && String(currentFiles[i].file.type).indexOf('image/') === 0){
            try { currentFiles[i].file = await shrinkImage(currentFiles[i].file); } catch (se){}
          }
        }
        await sendFilesInChunks(currentFiles, text, at);
      } else {
        var fd = new FormData();
        fd.append('text', text); fd.append('user', currentUser());
        if (at) fd.append('admin_token', at);
        try { await jfetch('/btx/voom/posts', { method: 'POST', body: fd }); }
        catch (e1) { await new Promise(function(rv){ setTimeout(rv, 1200); }); await jfetch('/btx/voom/posts', { method: 'POST', body: fd }); }
      }
      clearUploadProgress();
      currentFiles = []; renderFileList();
      document.getElementById('btx-voom-text').value = '';
      var sh = document.getElementById('btx-voom-sheet'); if (sh) sh.classList.remove('show');
      loadFeed();
    } catch (e3) {
      clearUploadProgress();
      logErr('postVoom', e3);
      alert('\u6295\u7A3F\u3067\u304D\u306A\u304B\u3063\u305F: ' + (e3 && e3.message ? e3.message : '\u7406\u7531\u4E0D\u660E'));
    }
    btn.disabled = false;
  }
  var adminEl = null;
  function renderAdminPanel(){
    if (!adminEl) return;
    var host = adminEl.querySelector('#btx-admin-host'); if (!host) return;
    host.innerHTML = adminPanelHTML(); try { if (window.__btxVoomAdmin) window.__btxVoomAdmin(host); } catch(eVA0){}
  }
  function openAdmin(){
    if (!adminEl){
      adminEl = document.createElement('div'); adminEl.className = 'btx-admin-overlay';
      adminEl.innerHTML = '<div class="btx-voom-head"><span class="btx-voom-title">\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC</span>' +
        '<button class="btx-iconbtn" type="button" id="btx-admin-close" aria-label="\u9589\u3058\u308B">\u2715</button></div>' +
        '<div class="btx-admin-body"><div id="btx-admin-host"></div></div>';
      document.body.appendChild(adminEl);
      document.getElementById('btx-admin-close').addEventListener('click', function(){ closeAdmin(); });
    }
    renderAdminPanel();
    adminEl.classList.add('show');
  }
  function closeAdmin(){ if (adminEl) adminEl.classList.remove('show'); }
  try { window.__btxOpenAdmin = openAdmin; } catch(e){}
  function injectAdminTab(){
    var nav = document.querySelector('nav'); if (!nav || document.getElementById('btx-nav-admin')) return;
    var ab = document.createElement('button');
    ab.className = 'nav-item'; ab.id = 'btx-nav-admin'; ab.type = 'button';
    ab.innerHTML = '<i class="fa-solid fa-gear"></i>\u7BA1\u7406\u8005';
    ab.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); openAdmin(); });
    nav.appendChild(ab);
  }

  /* ===== 5) Voom\u30BF\u30D6\u3092\u30CA\u30D3\u306B\u6CE8\u5165 ===== */
  function injectTab(){
    var nav = document.querySelector('nav'); if (!nav || document.getElementById('btx-nav-voom')) return;
    var b = document.createElement('button');
    b.className = 'nav-item'; b.id = 'btx-nav-voom'; b.type = 'button';
    b.innerHTML = '<i class="fa-solid fa-clapperboard"></i>Voom';
    b.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); openVoom(); });
    nav.appendChild(b);
  }
  /* ===== 4.6) \u30DE\u30A4\u30DA\u30FC\u30B8\u306E\u81EA\u5206\u306E\u540D\u524D -> \u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC ===== */
  function hookProfileAdmin(){
    try{
      var me = ''; try { me = String(currentUser() || ''); } catch(e2){}
      var cs = [];
      var pn = document.getElementById('profileName'); if (pn) cs.push(pn);
      var nms = document.querySelectorAll('.name');
      for (var i2 = 0; i2 < nms.length; i2++){
        var tx = String(nms[i2].textContent || '').trim();
        if (tx && me && tx === me) cs.push(nms[i2]);
      }
      for (var k = 0; k < cs.length; k++){
        var el = cs[k];
        if (el.__btxAdminHooked) continue;
        el.__btxAdminHooked = 1;
        el.style.cursor = 'pointer';
        el.title = '\u30BF\u30C3\u30D7\u3067\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC';
        el.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); try { if (window.__btxOpenAdmin){ window.__btxOpenAdmin(); return; } } catch(e1){} try { location.href = '/admin.html'; } catch(e2){} }, true);
      }
      if (!document.getElementById('btx-admin-entry')){
        var anchor = pn || cs[0];
        var host = anchor ? (anchor.closest('section') || anchor.parentNode) : null;
        if (host){
          var eb = document.createElement('button');
          eb.id = 'btx-admin-entry'; eb.type = 'button'; eb.className = 'btx-admin-entry';
          eb.textContent = '\\u{1F527} \u304B\u3093\u308A\u3057\u3083\u30E1\u30CB\u30E5\u30FC';
          function _openAdminSafe(){ try { if (window.__btxOpenAdmin){ window.__btxOpenAdmin(); return; } } catch(e1){} try { location.href = '/admin.html'; } catch(e2){} }
          eb.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); _openAdminSafe(); });
          host.appendChild(eb);
        }
      }
    }catch(e){}
  }
  function safeWrap(fn){ return function(){ try { fn(); } catch(e){} }; }
  function boot(){
    logErr('boot:start', 'go');
    pickBase().catch(function(e){ logErr('pickBase:fail', e); }).then(function(){
      logErr('boot:base', API_BASE || '(\u306A\u3057)');
      checkVersion(); loadAds(); setInterval(function(){if(!document.hidden)checkVersion()}, 180000);
      setInterval(hookProfileAdmin, 1500); hookProfileAdmin();
    });
    if (!injectTab()) { // nav \u304C\u307E\u3060\u7121\u3044(\u30ED\u30B0\u30A4\u30F3\u524D)\u3068\u304D\u306F\u3001\u4F5C\u3089\u308C\u305F\u77AC\u9593\u3092\u5F85\u3063\u3066\u6CE8\u5165
      var mo = new MutationObserver(function(){ if (injectTab()) mo.disconnect(); });
      mo.observe(document.documentElement || document, { childList: true, subtree: true });
      setTimeout(function(){ try { mo.disconnect(); } catch(e){} }, 30000);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

/* ===== v3.24.0: \u9577\u62BC\u3057\u30E1\u30CB\u30E5\u30FC(\u672C\u4F53 bindLongPress \u306F\u5B58\u5728\u3057\u306A\u3044 #chatList/.chat-row \u3092\u898B\u3066\u3044\u3066\u7121\u52B9\u3002openSheet \u306F window.__btDebug \u7D4C\u7531\u3067\u3057\u304B\u5916\u304B\u3089\u547C\u3079\u306A\u3044) ===== */
(function(){
  if (window.__BTX_LP__) return; window.__BTX_LP__ = 1;
  var T = 520, timer = null, fired = false, sx = 0, sy = 0;
  function openSheet(id){
    if (id == null) return false;
    var f = null;
    try { if (window.__btDebug && typeof window.__btDebug.openSheet === 'function') f = window.__btDebug.openSheet; } catch(e){}
    if (!f) { try { if (typeof window.openSheet === 'function') f = window.openSheet; } catch(e){} }
    if (!f) return false;
    try { f(String(id)); return true; } catch(e){ return false; }
  }
  function convList(){ try { return Array.isArray(window.conversations) ? window.conversations : []; } catch(e){ return []; } }
  function idsOf(){ var o=[],c=convList(); for (var i=0;i<c.length;i++){ var x=c[i]&&(c[i].id!=null?c[i].id:c[i].conversation_id); if (x!=null) o.push(String(x)); } return o; }
  function scanAttr(node, list){
    var st=[node],g=0;
    while (st.length && g++<300){
      var el=st.pop();
      if (el.getAttributeNames){ var ns=el.getAttributeNames();
        for (var i=0;i<ns.length;i++){ var v=el.getAttribute(ns[i]); if(!v)continue; var s=String(v);
          for (var j=0;j<list.length;j++){ if (s===list[j]||s.indexOf(list[j])>=0) return list[j]; } } }
      if (el.children) for (var k=0;k<el.children.length;k++) st.push(el.children[k]);
    }
    return null;
  }
  function nameMatch(node){
    var convs=convList(); if(!convs.length) return null;
    var txt=String((node&&node.textContent)||'').replace(/\\s+/g,'');
    if(!txt) return null;
    for (var i=0;i<convs.length;i++){ var c=convs[i]; if(!c) continue;
      var nms=[c.name,c.display_name,c.title];
      for (var j=0;j<nms.length;j++){ if(nms[j] && txt.indexOf(String(nms[j]).replace(/\\s+/g,''))>=0) return String(c.id!=null?c.id:c.conversation_id); } }
    return null;
  }
  function rowOf(node){
    var el=node, g=0;
    while (el && el!==document.body && g++<8){
      if (el.classList && (el.classList.contains('list-item')||el.classList.contains('chat-row')||el.classList.contains('friend-row'))) return el;
      el=el.parentNode;
    }
    return node;
  }
  function findId(node){
    var list=idsOf(); if(!list.length) return null;
    var row=rowOf(node);
    var el=node, g=0;
    while (el && el!==document.body && g++<12){ var f=scanAttr(el,list); if(f) return f; el=el.parentNode; }
    var byName=nameMatch(row); if (byName) return byName;
    var rows=document.querySelectorAll('.list-item'), convs=convList();
    for (var i=0;i<rows.length;i++){ if(rows[i]===row && i<convs.length){ var c=convs[i]; return String(c.id!=null?c.id:c.conversation_id); } }
    return null;
  }
  function cancel(){ if(timer){ clearTimeout(timer); timer=null; } }
  function fire(node){
    try{ if(navigator.vibrate) navigator.vibrate(25); }catch(e){}
    var mr = (node && node.closest) ? node.closest('.msg-row') : null;
    if (mr && mr.getAttribute('data-mine') === '1' && mr.getAttribute('data-mid')){
      try { window.__btxVoomDbg.btxRetract(mr); } catch(e){}
      return;
    }
    var id=findId(node); if(id==null) return false; return openSheet(id);
  }
  document.addEventListener('pointerdown',function(e){ if(e.isPrimary===false) return; fired=false; sx=e.clientX; sy=e.clientY; cancel(); var t=e.target; timer=setTimeout(function(){ timer=null; fired=!!fire(t); }, T); }, true);
  document.addEventListener('touchstart',function(e){ if(timer||fired) return; var t0=e.touches&&e.touches[0]; if(!t0) return; fired=false; sx=t0.clientX; sy=t0.clientY; var t=e.target; timer=setTimeout(function(){ timer=null; fired=!!fire(t); }, T+60); }, true);
  document.addEventListener('pointermove',function(e){ if(timer && (Math.abs(e.clientX-sx)>12||Math.abs(e.clientY-sy)>12)) cancel(); }, true);
  document.addEventListener('touchmove',function(e){ var t0=e.touches&&e.touches[0]; if(timer&&t0&&(Math.abs(t0.clientX-sx)>12||Math.abs(t0.clientY-sy)>12)) cancel(); }, true);
  document.addEventListener('pointerup',cancel,true);
  document.addEventListener('touchend',cancel,true);
  document.addEventListener('touchcancel',cancel,true);
  document.addEventListener('pointercancel',cancel,true);
  document.addEventListener('click',function(e){ if(fired){ e.preventDefault(); e.stopPropagation(); fired=false; } }, true);
  document.addEventListener('contextmenu',function(e){ var id=findId(e.target); if(id!=null){ e.preventDefault(); openSheet(id); } }, true);
})();

/* ===== v3.24.0: \u30C8\u30FC\u30AF\u3092\u958B\u304F\u306E\u304C\u9045\u3044\u5BFE\u7B56 \u2014 \u30E1\u30C3\u30BB\u30FC\u30B8\u5185\u306E\u52D5\u753B\u3092\u81EA\u52D5\u8AAD\u307F\u8FBC\u307F\u3057\u306A\u3044 ===== */
(function(){
  if (window.__BTX_MEDIA__) return; window.__BTX_MEDIA__ = 1;
  function fix(){
    try{
      var vs=document.querySelectorAll('.msg-row video,.chat-room video,.msg-media video,video.msg-media');
      for (var i=0;i<vs.length;i++){ var v=vs[i]; if(!v.__btxP){ v.__btxP=1; if(!v.getAttribute('preload')) v.setAttribute('preload','none'); } }
      var im=document.querySelectorAll('.msg-row img,.chat-room img,img.msg-media');
      for (var j=0;j<im.length;j++){ var g=im[j]; if(!g.__btxL){ g.__btxL=1; if(!g.getAttribute('loading')) g.setAttribute('loading','lazy'); if(!g.getAttribute('decoding')) g.setAttribute('decoding','async'); } }
    }catch(e){}
  }
  try{ new MutationObserver(function(){ fix(); }).observe(document.documentElement,{childList:true,subtree:true}); }catch(e){}
  setInterval(fix, 2500);
  fix();
})();

/* ===== v3.27.0: \u30ED\u30B0\u30A4\u30F3\u753B\u9762\u306E\u6848\u5185(ID\u307E\u305F\u306F\u540D\u524D / \u30D1\u30B9\u30EF\u30FC\u30C9\u307E\u305F\u306FID) ===== */
(function(){
  function apply(){
    try { clear(); return; } catch(e0){}

    try{
      var lu=document.querySelector('label[for="login-username"]');
      if(lu && lu.textContent!=='ID \u307E\u305F\u306F \u540D\u524D') lu.textContent='ID \u307E\u305F\u306F \u540D\u524D';
      var lp=document.querySelector('label[for="login-password"]');
      if(lp && lp.textContent!=='\u30D1\u30B9\u30EF\u30FC\u30C9 \u307E\u305F\u306F \u30D7\u30ED\u30D5\u30A3\u30FC\u30EBID') lp.textContent='\u30D1\u30B9\u30EF\u30FC\u30C9 \u307E\u305F\u306F \u30D7\u30ED\u30D5\u30A3\u30FC\u30EBID';
      var msg=document.getElementById('login-msg');
      if(msg && !document.getElementById('btx-lhint')){
        var h=document.createElement('p');h.id='btx-lhint';
        h.style.cssText='font-size:12px;opacity:.75;margin:2px 0 8px';
        h.textContent='\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u5206\u304B\u3089\u306A\u304F\u3066\u3082\u3001\u540D\u524D\u3068\u81EA\u5206\u306E\u30D7\u30ED\u30D5\u30A3\u30FC\u30EBID\u3067\u5165\u308C\u307E\u3059';
        msg.parentNode.insertBefore(h,msg);
      }
    }catch(e){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply);else apply();
  setInterval(apply,2000);
})();

/* ===== v3.29.0: \u30ED\u30B0\u30A4\u30F3\u3092\u30B5\u30FC\u30D0\u30FC\u5074\u3067\u5224\u5B9A\u3059\u308B(\u7AEF\u672B\u306F\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u53D7\u3051\u53D6\u308C\u306A\u3044\u305F\u3081) ===== */
(function(){
  if (window.__btxLOGIN) return; window.__btxLOGIN = 1;
  function wire(){
    var f = document.getElementById('form-login'); if (!f || f.__btxL) return; f.__btxL = 1;
    document.addEventListener('submit', function(e){
      var t = e.target; if (!t || t.id !== 'form-login') return;
      e.preventDefault(); e.stopPropagation();
      var msg = document.getElementById('login-msg');
      var un = (document.getElementById('login-username') || {}).value || '';
      var pw = (document.getElementById('login-password') || {}).value || '';
      if (!un){ if (msg) msg.textContent = 'ID\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044'; return; }
      fetch('/btx/login', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ username: un, password: pw }) })
        .then(function(r){ return r.json(); })
        .then(function(j){
          if (!j || !j.ok){ if (msg) msg.textContent = (j && j.error) ? j.error : 'ID\u307E\u305F\u306F\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u9055\u3044\u307E\u3059'; return; }
          localStorage.setItem('bt_current_user', j.id);
          try { if (typeof autoAddFriendFromQuery === 'function') autoAddFriendFromQuery(j.id); } catch(x){}
          window.location.href = 'app.html';
        })
        .catch(function(){ if (msg) msg.textContent = '\u30ED\u30B0\u30A4\u30F3\u306B\u5931\u6557\u3057\u307E\u3057\u305F'; });
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  setInterval(wire, 1500);
})();

/* v3.34.0: \u30E1\u30C3\u30BB\u30FC\u30B8\u884C\u306B id \u3068\u81EA\u5206\u306E\u3082\u306E\u304B\u3069\u3046\u304B\u3092\u4ED8\u3051\u308B(\u9001\u4FE1\u53D6\u308A\u6D88\u3057\u7528) */
(function(){
  if (window.__btxMID) return; window.__btxMID = 1;
  function install(){
    try{
      var f = window.renderMessageHtml;
      if (typeof f !== 'function' || f.__btxMIDW) return;
      var w = function(m){
        var html = f.apply(this, arguments);
        try{
          if (m && m.id && typeof html === 'string' && html.indexOf('class="msg-row') >= 0 && html.indexOf('data-mid=') === -1){
            var mine = '0';
            try { mine = (m.sender_id && String(m.sender_id) === String(myId())) ? '1' : '0'; } catch(e){ mine = '0'; }
            html = html.replace('class="msg-row', 'data-mid="' + esc(m.id) + '" data-mine="' + mine + '" class="msg-row');
          }
        }catch(e){}
        return html;
      };
      w.__btxMIDW = 1;
      window.renderMessageHtml = w;
    }catch(e){}
  }
  install();
  setInterval(install, 1200);
})();

/* ===== v3.34.0: Voom\u30B3\u30E1\u30F3\u30C8 ===== */
(function(){
  if (window.__btxComments) return;
  var sheet=null, curId=null;
  function esc(v){ try{ return escapeHtml(v); }catch(e){ return String(v==null?'':v); } }
  function build(){
    if (sheet) return;
    sheet=document.createElement('div'); sheet.className='btx-cmt-sheet';
    sheet.innerHTML='<div class="btx-cmt-inner"><b style="font-size:15px">\u30B3\u30E1\u30F3\u30C8</b>'+
      '<div class="btx-cmt-list" id="btx-cmt-list"></div>'+
      '<div class="btx-cmt-bar"><input id="btx-cmt-in" type="text" maxlength="300" placeholder="\u30B3\u30E1\u30F3\u30C8\u3092\u66F8\u304F">'+
      '<button class="btx-btn" type="button" id="btx-cmt-send">\u9001\u4FE1</button></div></div>';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', function(e){ if(e.target===sheet) close(); });
    document.getElementById('btx-cmt-send').addEventListener('click', send);
    document.getElementById('btx-cmt-in').addEventListener('keydown', function(e){ if(e.key==='Enter') send(); });
  }
  function close(){ if(sheet) sheet.classList.remove('show'); curId=null; }
  function render(posts){
    var p=null; for(var i=0;i<posts.length;i++){ if(String(posts[i].id)===String(curId)){ p=posts[i]; break; } }
    var list=document.getElementById('btx-cmt-list');
    var cs=(p&&p.comments)?p.comments:[];
    if(!cs.length){ list.innerHTML='<div style="color:#93a0b8;font-size:13px">\u307E\u3060\u30B3\u30E1\u30F3\u30C8\u306F\u3042\u308A\u307E\u305B\u3093</div>'; return; }
    var out=[];
    for(var j=0;j<cs.length;j++){ out.push('<div class="btx-cmt-row"><b>'+esc(cs[j].user || cs[j].name || '\u540D\u7121\u3057\uFF08\u6614\u306E\u6295\u7A3F\uFF09')+'</b>'+esc(cs[j].text)+'</div>'); }
    list.innerHTML=out.join(''); list.scrollTop=list.scrollHeight;
    /* v3.45.1: \u30D5\u30A3\u30FC\u30C9\u5074\u306E\u30B3\u30E1\u30F3\u30C8\u4EF6\u6570\u3082\u5408\u308F\u305B\u308B */
    try {
      var card=document.querySelector('.btx-short[data-id="'+String(curId)+'"]');
      if(card){ var sp=card.querySelector('.btx-cbtn span'); if(sp) sp.textContent=cs.length; }
    } catch(e){}
  }
  function load(){ fetch('/btx/voom/posts',{cache:'no-store'}).then(function(r){return r.json()}).then(function(posts){ render(posts||[]); }).catch(function(){}); }
  function send(){
    var inp=document.getElementById('btx-cmt-in'); var txt=(inp.value||'').trim(); if(!txt||!curId) return;
    var u=''; try{ u=(window.__btxBestUser?window.__btxBestUser():''); }catch(e){}
    try{ logErr('cmt:send', 'u='+(u||'(\u7A7A)')); }catch(e){}
    if(!u){ alert('\u3060\u308C\u3068\u3057\u3066\u9001\u308B\u304B\u9078\u3093\u3067\u304B\u3089\u9001\u4FE1\u3057\u3066\u306D'); return; }
    fetch('/btx/voom/comment',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:curId,user:u,uid:u,text:txt})})
      .then(function(r){return r.json()}).then(function(){ inp.value=''; load(); }).catch(function(){ alert('\u30B3\u30E1\u30F3\u30C8\u3092\u9001\u308C\u306A\u304B\u3063\u305F'); });
  }
  window.__btxComments=function(id){ curId=id; build(); render([]); sheet.classList.add('show'); load(); };
})();

/* ===== v3.34.0: \u30E1\u30C3\u30BB\u30FC\u30B8\u306E\u9001\u4FE1\u53D6\u308A\u6D88\u3057(\u81EA\u5206\u306E\u307F\u30FB\u9577\u62BC\u3057\u2192\u78BA\u8A8D) ===== */
(function(){
  if (window.__BTX_UNSEND__) return; window.__BTX_UNSEND__ = 1;
  function esc(v){ try{ return escapeHtml(v); }catch(e){ return String(v==null?'':v); } }
  /* \u5404\u30E1\u30C3\u30BB\u30FC\u30B8\u884C\u306B id \u3092\u523B\u3080(\u30A2\u30D7\u30EA\u306E\u63CF\u753B\u95A2\u6570\u3092\u5305\u3080) */
  function wrapRender(){
    var f=window.renderMessageHtml;
    if (typeof f!=='function' || f.__btxId) return false;
    var w=function(m){
      var h=f.apply(this,arguments);
      try{ if(m&&m.id&&typeof h==='string'&&h.indexOf('msg-row')>=0&&h.indexOf('data-btxid')<0){
        h=h.replace('class="msg-row','data-btxid="'+String(m.id)+'" class="msg-row'); } }catch(e){}
      return h;
    };
    w.__btxId=1; window.renderMessageHtml=w; return true;
  }
  function stampDom(){
    try{
      var rows=document.querySelectorAll('.msg-row');
      for(var i=0;i<rows.length;i++){
        var r=rows[i]; if(r.getAttribute('data-btxid')) continue;
        var c=r.querySelector('[data-btmedia]');
        if(c && c.getAttribute('data-btmedia')) r.setAttribute('data-btxid', c.getAttribute('data-btmedia'));
      }
    }catch(e){}
  }
  var box=null;
  function buildBox(){
    if(box) return;
    box=document.createElement('div'); box.className='btx-unsend';
    box.innerHTML='<div class="btx-unsend-box"><div style="font-weight:700">\u3053\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u306E\u9001\u4FE1\u3092\u53D6\u308A\u6D88\u3057\u307E\u3059\u304B\uFF1F</div>'+
      '<div style="font-size:13px;opacity:.8">\u76F8\u624B\u306E\u753B\u9762\u304B\u3089\u3082\u6D88\u3048\u307E\u3059\u3002</div>'+
      '<div class="btx-unsend-row"><button class="btx-danger" type="button" id="btx-un-yes">\u306F\u3044</button>'+
      '<button class="btx-cancel" type="button" id="btx-un-no">\u30AD\u30E3\u30F3\u30BB\u30EB</button></div></div>';
    document.body.appendChild(box);
    document.getElementById('btx-un-no').addEventListener('click', function(){ box.classList.remove('show'); });
  }
  function removeMsg(id, row){
    fetch('/tables/messages/'+encodeURIComponent(id), { method:'DELETE' })
      .then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); try{ if(row&&row.parentNode) row.parentNode.removeChild(row); }catch(e){} try{ if(typeof showToast==='function') showToast('\u9001\u4FE1\u3092\u53D6\u308A\u6D88\u3057\u307E\u3057\u305F'); }catch(e2){} })
      .catch(function(){ alert('\u53D6\u308A\u6D88\u305B\u306A\u304B\u3063\u305F\u3002\u56DE\u7DDA\u3092\u78BA\u304B\u3081\u3066\u3082\u3046\u4E00\u5EA6'); });
  }
  function ask(id,row){
    buildBox();
    box.classList.add('show');
    var y=document.getElementById('btx-un-yes'), n=document.getElementById('btx-un-no');
    y.onclick=function(){ box.classList.remove('show'); removeMsg(id,row); };
    n.onclick=function(){ box.classList.remove('show'); };
  }
  var timer=null, sx=0, sy=0, row=null, fired=false;
  function cancel(){ if(timer){ clearTimeout(timer); timer=null; } }
  function start(e, x, y, t){
    var r=t.closest?t.closest('.msg-row'):null;
    if(!r || !r.classList || !r.classList.contains('me')) return;
    var id=r.getAttribute('data-btxid'); if(!id) return;
    row=r; fired=false; sx=x; sy=y; cancel();
    timer=setTimeout(function(){ timer=null; fired=true; try{ if(navigator.vibrate) navigator.vibrate(30); }catch(z){} ask(id,row); }, 550);
  }
  document.addEventListener('pointerdown', function(e){ if(e.isPrimary===false) return; start(e,e.clientX,e.clientY,e.target); }, true);
  document.addEventListener('touchstart', function(e){ var t0=e.touches&&e.touches[0]; if(t0) start(e,t0.clientX,t0.clientY,e.target); }, true);
  document.addEventListener('pointermove', function(e){ if(timer&&(Math.abs(e.clientX-sx)>12||Math.abs(e.clientY-sy)>12)) cancel(); }, true);
  document.addEventListener('touchmove', function(e){ var t0=e.touches&&e.touches[0]; if(timer&&t0&&(Math.abs(t0.clientX-sx)>12||Math.abs(t0.clientY-sy)>12)) cancel(); }, true);
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('touchend', cancel, true);
  document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('touchcancel', cancel, true);
  document.addEventListener('click', function(e){ if(fired){ e.preventDefault(); e.stopPropagation(); fired=false; } }, true);
  function wire(){ var ok=wrapRender(); stampDom(); return ok; }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', wire); else wire();
  setInterval(function(){ wire(); stampDom(); }, 1500);
})();

/* ===== v3.34.0: \u30C8\u30FC\u30AF\u524A\u9664/\u30B0\u30EB\u30FC\u30D7\u8131\u9000\u306E\u4EE3\u66FF\u7D4C\u8DEF(\u9577\u62BC\u3057\u304C\u52B9\u304B\u306A\u3044\u6642\u3088\u3046) ===== */
(function(){
  if (window.__BTX_ROOM_MENU__) return; window.__BTX_ROOM_MENU__ = 1;
  function openConvMenu(){
    var id=null;
    try{ id=(typeof activeConversationId!=='undefined')?activeConversationId:null; }catch(e){}
    if(!id) return false;
    var f=null;
    try{ if(window.__btDebug&&typeof window.__btDebug.openSheet==='function') f=window.__btDebug.openSheet; }catch(e){}
    if(!f) return false;
    try{ f(String(id)); return true; }catch(e){ return false; }
  }
  var timer=null,sx=0,sy=0;
  function cancel(){ if(timer){ clearTimeout(timer); timer=null; } }
  function start(x,y){ cancel(); sx=x; sy=y; timer=setTimeout(function(){ timer=null; openConvMenu(); }, 550); }
  document.addEventListener('pointerdown', function(e){
    var t=e.target; if(t&&t.closest){
      if(t.closest('.chat-header')||t.closest('.chat-room-header')||t.closest('#chatHeaderTitle')||t.closest('#chatHeaderAvatar')) start(e.clientX,e.clientY);
    }
  }, true);
  document.addEventListener('pointermove', function(e){ if(timer&&(Math.abs(e.clientX-sx)>12||Math.abs(e.clientY-sy)>12)) cancel(); }, true);
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('pointercancel', cancel, true);
  window.__btxOpenConvMenu=openConvMenu;
})();

/* ===== v3.35.3: Voom\u30B3\u30E1\u30F3\u30C8/\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u3092\u78BA\u5B9F\u306B\u958B\u304F(\u81EA\u5DF1\u5B8C\u7D50\u30FB\u4ED6\u30B9\u30B3\u30FC\u30D7\u306B\u4F9D\u5B58\u3057\u306A\u3044) ===== */
(function(){
  if (window.__btxFix353) return; window.__btxFix353 = 1;
  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"]/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]; }); }
  var sheet = null, curId = null;
  function build(){
    if (sheet) return;
    sheet = document.createElement('div'); sheet.className = 'btx-csheet'; sheet.id = 'btx-csheet';
    sheet.innerHTML = '<div class="btx-csheet-inner">' +
      '<div class="btx-csheet-head"><b>\u30B3\u30E1\u30F3\u30C8</b><button class="btx-csheet-x" type="button" aria-label="\u9589\u3058\u308B">\\\u2715</button></div>' +
      '<div class="btx-csheet-list" id="btx-csheet-list"></div>' +
      '<div class="btx-csheet-row"><input id="btx-csheet-in" type="text" maxlength="300" placeholder="\u30B3\u30E1\u30F3\u30C8\u3092\u66F8\u304F"><button class="btx-btn" id="btx-csheet-send" type="button">\u9001\u4FE1</button></div>' +
      '</div>';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', function(e){ if (e.target === sheet) sheet.classList.remove('show'); });
    sheet.querySelector('.btx-csheet-x').addEventListener('click', function(){ sheet.classList.remove('show'); });
    sheet.querySelector('#btx-csheet-send').addEventListener('click', send);
    sheet.querySelector('#btx-csheet-in').addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); send(); } });
  }
  function paint(posts){
    var p = null;
    for (var i = 0; i < posts.length; i++){ if (String(posts[i].id) === String(curId)){ p = posts[i]; break; } }
    var l = document.getElementById('btx-csheet-list'); if (!l) return;
    var cs = (p && p.comments) ? p.comments : [];
    if (!cs.length){ l.innerHTML = '<div style="color:#93a0b8;font-size:13px;padding:8px">\u307E\u3060\u30B3\u30E1\u30F3\u30C8\u306F\u3042\u308A\u307E\u305B\u3093</div>'; return; }
    var out = [];
    for (var j = 0; j < cs.length; j++) out.push('<div class="btx-cmt-item"><b>' + esc(cs[j].user || cs[j].name || '\u540D\u7121\u3057\uFF08\u6614\u306E\u6295\u7A3F\uFF09') + '</b><span>' + esc(cs[j].text) + '</span></div>');
    l.innerHTML = out.join(''); l.scrollTop = l.scrollHeight;
  }
  function load(){ fetch('/btx/voom/posts', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(posts){ paint(posts || []); }).catch(function(){}); }
  function send(){
    var inp = document.getElementById('btx-csheet-in'); var t = inp ? String(inp.value || '').trim() : '';
    if (!t || !curId) return; inp.value = '';
    var u = ''; try { u = (window.__btxBestUser ? window.__btxBestUser() : ''); } catch(e){}
    try { logErr('cmt:send2', 'u=' + (u || '(\u7A7A)')); } catch(e){}
    if (!u) { alert('\u3060\u308C\u3068\u3057\u3066\u9001\u308B\u304B\u9078\u3093\u3067\u304B\u3089\u9001\u4FE1\u3057\u3066\u306D'); return; }
    fetch('/btx/voom/comment', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ id: curId, user: u, uid: u, text: t }) })
      .then(function(){ load(); }).catch(function(){ try { alert('\u30B3\u30E1\u30F3\u30C8\u3092\u9001\u308C\u306A\u304B\u3063\u305F'); } catch(e){} });
  }
  window.__btxOpenCmt = function(id){
    try { curId = id; build(); sheet.setAttribute('data-id', String(id)); sheet.classList.add('show'); paint([]); load(); }
    catch(e){ window.__btxCmtErr = String((e && e.message) || e); }
  };
  window.__btxOpenAdmin2 = function(){
    try { if (window.__btxOpenAdmin) window.__btxOpenAdmin(); } catch(e){ window.__btxAdminErr = String((e && e.message) || e); }
    setTimeout(function(){
      var ov = document.querySelector('.btx-admin-overlay');
      if (ov && ov.classList.contains('show')) return;
      try { if (window.__btxOpenAdmin) window.__btxOpenAdmin(); } catch(e2){}
      setTimeout(function(){
        var o2 = document.querySelector('.btx-admin-overlay');
        if (!(o2 && o2.classList.contains('show'))){ try { location.href = '/admin.html'; } catch(e3){} }
      }, 260);
    }, 200);
  };
  document.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('#btx-admin-entry')){ e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); window.__btxOpenAdmin2(); return; }
    var cb = t.closest('.btx-cbtn'); if (!cb) return;
    var card = t.closest('.btx-short'); if (!card) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    window.__btxOpenCmt(card.getAttribute('data-id'));
  }, true);
})();

/* ===== v3.35.4: adminEl\u672A\u5B9A\u7FA9\u3067\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u304C\u958B\u304B\u306A\u304B\u3063\u305F\u554F\u984C + \u5B9F\u969B\u306B\u52D5\u304F\u7BA1\u7406\u8005\u30ED\u30B0\u30A4\u30F3/\u30D1\u30B9\u30EF\u30FC\u30C9\u5909\u66F4 ===== */
(function(){
  if (window.__btxAdminFix) return; window.__btxAdminFix = 1;
  function AT(){ try { return localStorage.getItem('btx_admin_token') || ''; } catch(e){ return ''; } }
  function setAT(t){ try { localStorage.setItem('btx_admin_token', t); } catch(e){} }
  function reOpen(){ try { if (window.__btxOpenAdmin) window.__btxOpenAdmin(); } catch(e){} }
  async function login(){
    var pw = prompt('\u73FE\u5728\u306E\u7BA1\u7406\u8005\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5165\u308C\u3066\u306D');
    if (!pw) return '';
    try {
      var r = await fetch('/btx/admin/verify', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ password: pw }) });
      var j = await r.json();
      if (j && j.token){ setAT(j.token); return j.token; }
    } catch(e){}
    alert('\u7BA1\u7406\u8005\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u9055\u3044\u307E\u3059');
    return '';
  }
  async function changePw(){
    var inp = document.getElementById('btx-pw-new');
    var np = inp ? String(inp.value || '').trim() : '';
    if (np.length < 200000 || np.leng200000 > 40){ alert('\u65B0\u3057\u3044\u30D1\u30B9\u30EF\u30FC\u30C9\u306F4\u301C40\u6587\u5B57\u306B\u3057\u3066'); return; }
    var t = AT(); if (!t) t = await login(); if (!t) return;
    try {
      var r = await fetch('/btx/admin/password', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ admin_token: t, new_password: np }) });
      var j = await r.json();
      if (j && j.ok){ if (inp) inp.value = ''; alert('\u7BA1\u7406\u8005\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5909\u66F4\u3057\u305F\u3002\u6B21\u304B\u3089\u306F\u305D\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u5165\u308C\u308B\u3002'); return; }
      alert('\u5909\u66F4\u3067\u304D\u306A\u304B\u3063\u305F: ' + ((j && j.error) || (r && r.status)));
    } catch(e){ alert('\u901A\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F'); }
  }
  document.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('#btx-pw-save')){ e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); changePw(); return; }
    if (t.closest('#btx-admin-login')){ e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); login().then(function(tk){ if (tk) reOpen(); }); return; }
  }, true);
})();

/* ===== v3.38.0: Talk\u753B\u9762\u304B\u3089Keep\u30E1\u30E2\u3092\u958B\u3051\u308B\u3088\u3046\u306B\u3059\u308B ===== */
(function(){
  if (window.__btxKeepFromTalk) return; window.__btxKeepFromTalk = 1;
  function openKeep(){
    var row = document.getElementById('btKeepRow');
    if (row){ try { row.click(); return true; } catch(e){} }
    var mo = document.getElementById('btKeepModal');
    if (mo){ mo.style.display = 'flex'; return true; }
    var btn = document.getElementById('btKeepOpen');
    if (btn){ try { btn.click(); return true; } catch(e){} }
    return false;
  }
  function inject(){
    if (document.getElementById('btx-keep-btn')) return;
    /* v3.48.1: \u4E00\u89A7\u306E\u5148\u982D\u306B\u7F6E\u304F\u3002\u672B\u5C3E\u3060\u3068\u6700\u5F8C\u306E\u884C\u306B\u91CD\u306A\u308B */
    var panel = document.querySelector('.btx-ipad-list2') || document.querySelector('.list-panel') ||
                document.getElementById('chatsView') || document.getElementById('view-chats') || document.getElementById('chats');
    if (!panel) return;
    var b = document.createElement('button'); b.id = 'btx-keep-btn'; b.type = 'button'; b.className = 'btx-keep-btn';
    b.innerHTML = '&#128204; Keep';
    b.addEventListener('click', function(e){
      e.preventDefault(); e.stopPropagation();
      if (!openKeep()) alert('Keep\u30E1\u30E2\u3092\u958B\u3051\u307E\u305B\u3093\u3067\u3057\u305F');
    });
    panel.insertBefore(b, panel.firstChild);
  }
  
  setInterval(inject, 1500);
})();

/* ===== v3.39.0: \u30C1\u30E3\u30C3\u30C8\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u5185URL\u3092\u30BF\u30C3\u30D7\u3067\u958B\u3051\u308B\u3088\u3046\u306B\u3059\u308B ===== */
(function(){
  if (window.__btxLinkify) return; window.__btxLinkify = 1;
  var RE = /((?:https?:\\/\\/|www\\.)[^\\s<>"'\uFF09)\u3001\u3002\uFF01\uFF1F]+|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:com|jp|net|org|io|dev|app|me|tv|co|info|biz|xyz|shop|site|online|link|gg|to|ly|be|cc|us|uk|kr|ai|cloud|page|blog)(?:\\/[^\\s<>"'\uFF09)\u3001\u3002\uFF01\uFF1F]*)?)/gi;
  function skip(node){
    var p = node.parentNode; if (!p) return true;
    var tag = (p.tagName||'').toLowerCase();
    if (tag === 'a') return true;
    var cls = String(p.className||'');
    if (cls.indexOf('msg-meta') >= 0 || cls.indexOf('msg-time') >= 0 || cls.indexOf('msg-media') >= 0) return true;
    return false;
  }
  function fix(){
    try{
      var rows = document.querySelectorAll('.msg-row');
      for (var i=0;i<rows.length;i++){
        if (rows[i].__btxLk) continue;
        var w = document.createTreeWalker(rows[i], NodeFilter.SHOW_TEXT, null);
        var hits = [], n;
        while ((n = w.nextNode())){ RE.lastIndex = 0; if (!skip(n) && RE.test(n.nodeValue)) hits.push(n); }
        if (!hits.length){ rows[i].__btxLk = 1; continue; }
        for (var h=0; h<hits.length; h++){
          var tn = hits[h], txt = tn.nodeValue, frag = document.createDocumentFragment();
          var last = 0, m; RE.lastIndex = 0;
          while ((m = RE.exec(txt))){
            if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
            var url = m[1];
            var href = /^https?:\\/\\//i.test(url) ? url : ('https://' + url.replace(/^www\\./i, ''));
            var a = document.createElement('a');
            a.className = 'btx-link'; a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
            a.textContent = url;
            frag.appendChild(a);
            last = m.index + url.length;
          }
          if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
          if (tn.parentNode) tn.parentNode.replaceChild(frag, tn);
        }
        rows[i].__btxLk = 1;
      }
    }catch(e){}
  }
  try { new MutationObserver(function(){ fix(); }).observe(document.documentElement,{childList:true,subtree:true}); } catch(e){}
  setInterval(fix, 1500);
})();


/* ===== v3.44.0: Voom\u306E\u52D5\u753B\u3092\u81EA\u52D5\u518D\u751F(\u97F3\u306F\u30BF\u30C3\u30D7\u3067ON/OFF) ===== */
(function(){
  if (window.__btxVoomPlay) return; window.__btxVoomPlay = 1;
  function prep(){
    var vs = document.querySelectorAll('video.btx-short-media, video.btx-media');
    for (var i = 0; i < vs.length; i++){
      var v = vs[i];
      if (v.__btxPrep) continue;
      v.__btxPrep = 1;
      v.muted = true;
      v.setAttribute('muted',''); v.setAttribute('playsinline',''); v.setAttribute('webkit-playsinline','');
      v.setAttribute('loop',''); v.setAttribute('autoplay','');
      v.setAttribute('preload','auto');
      /* v3.63.1: \u518D\u751F\u6E96\u5099\u304C\u3067\u304D\u305F\u3089\u305D\u306E\u77AC\u9593\u306B\u59CB\u3081\u308B */
      v.addEventListener('canplay', function(){
        var r = this.getBoundingClientRect();
        var vis = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
        if (r.height > 0 && vis / r.height > 0.5) { try { if (this.paused) this.play().catch(function(){}); } catch(e){} }
      });
      v.addEventListener('click', function(e){
        e.preventDefault(); e.stopPropagation();
        this.muted = !this.muted;
        if (this.muted){ try { this.pause(); } catch(x){} }
        else { try { this.play(); } catch(x){} }
      });
    }
  }
  function playVisible(){
    var vs = document.querySelectorAll('video.btx-short-media');
    if (!vs.length) return;
    var best = null, bestR = 0;
    for (var i = 0; i < vs.length; i++){
      var r = vs[i].getBoundingClientRect();
      var vis = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
      var ratio = r.height > 0 ? vis / r.height : 0;
      if (ratio > bestR){ bestR = ratio; best = vs[i]; }
    }
    for (var j = 0; j < vs.length; j++){
      var v = vs[j];
      if (v === best && bestR > 0.6){ try { if (v.paused) v.play().catch(function(){}); } catch(e){} }
      else { try { if (!v.paused) v.pause(); } catch(e){} }
    }
  }
  setInterval(function(){
    prep(); playVisible();
    try { if (window.__btxRunTypewriter) window.__btxRunTypewriter(); } catch(e){}
  }, 800);
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) playVisible(); });
  try { new MutationObserver(function(){ prep(); }).observe(document.documentElement,{childList:true,subtree:true}); } catch(e){}
})();

/* ===== v3.45.0: \u30B7\u30E7\u30FC\u30C8\u98A8\u30D7\u30EC\u30A4\u30E4\u30FC =====
   \u30FB\u97F3: \u753B\u9762\u306E\u3069\u3053\u304B\u30921\u56DE\u30BF\u30C3\u30D7\u3059\u308C\u3070\u3001\u4EE5\u964D\u306F\u81EA\u52D5\u3067\u97F3\u304C\u51FA\u308B(iPhone/iPad\u306E\u6C7A\u307E\u308A)
   \u30FB\u898B\u3048\u305F\u30AB\u30FC\u30C9\u306F\u5FC5\u305A\u5148\u982D(0\u79D2)\u304B\u3089\u518D\u751F / \u96E2\u308C\u305F\u3089\u505C\u6B62
   \u30FB10\u79D2\u9001\u308A\u30FB\u623B\u3057(\u30DC\u30BF\u30F3 + \u52D5\u753B\u306E\u5DE6\u53F3\u30C0\u30D6\u30EB\u30BF\u30C3\u30D7)
   \u30FB\u30B7\u30FC\u30AF\u30D0\u30FC(\u30C9\u30E9\u30C3\u30B0\u3067\u597D\u304D\u306A\u4F4D\u7F6E\u3078)
   \u30FB\u8AAD\u307F\u8FBC\u307F\u4E2D\u306F\u30AF\u30EB\u30AF\u30EB\u3092\u8868\u793A(\u9577\u3044\u52D5\u753B\u306E\u9014\u5207\u308C\u5BFE\u7B56) */
(function(){
  if (window.__btxFeedPlay) return; window.__btxFeedPlay = 2;
  var io = null, ioPre = null, active = null, raf = null, hideT = null;
  var SOUND = true;
  try { SOUND = localStorage.getItem('btx_sound') !== '0'; } catch(e){}
  var unlocked = false;

  function feedEl(){ return document.getElementById('btx-voom-feed'); }
  function bodyEl(){ return document.getElementById('btx-voom-body'); }
  function voomOpen(){ try { var v = document.querySelector('.btx-voom'); return !!(v && v.style.display !== 'none'); } catch(e){ return false; } }
  function allVideos(){ try { return document.querySelectorAll('video.btx-short-media'); } catch(e){ return []; } }
  function cardOf(v){ return (v && v.closest) ? v.closest('.btx-short') : null; }
  function vidOf(card){ return card ? card.querySelector('video.btx-short-media') : null; }
  function ctlOf(card){ return card ? card.querySelector('.btx-vctl') : null; }
  function fmt(s){ s = Math.max(0, Math.floor(s || 0)); var m = Math.floor(s / 60), x = s % 60; return m + ':' + (x < 10 ? '0' : '') + x; }

  function pauseAll(){ var vs = allVideos(); for (var i = 0; i < vs.length; i++){ try { vs[i].pause(); } catch(e){} } if (active){ hideCtl(active); resetCard(active); } active = null; stopRaf(); }
  window.__btxPauseAll = pauseAll;

  function showCtl(card, sticky){
    var c = ctlOf(card); if (!c) return;
    c.classList.add('show'); try { card.classList.add('ctl-on'); } catch(e){}
    if (hideT) clearTimeout(hideT);
    if (!sticky) hideT = setTimeout(function(){
      var vv = vidOf(card);
      if (vv && vv.paused) return;              /* \u6B62\u307E\u3063\u3066\u3044\u308B\u9593\u306F\u305A\u3063\u3068\u51FA\u3059 */
      hideCtl(card);
    }, 3000);
  }
  function hideCtl(card){ var c = ctlOf(card); if (c) c.classList.remove('show'); try { if (card) card.classList.remove('ctl-on'); } catch(e){} }

  function sync(card){
    var v = vidOf(card); if (!v) return;
    var c = ctlOf(card); if (!c) return;
    var d = v.duration || 0, cur = v.currentTime || 0, pct = d ? (100 * cur / d) : 0;
    var fill = c.querySelector('.btx-vfill'), knob = c.querySelector('.btx-vknob'), tm = c.querySelector('.btx-vtime');
    var tg = c.querySelector('[data-btx-act="toggle"]'), mu = c.querySelector('[data-btx-act="mute"]'), buf = c.querySelector('.btx-vbuf');
    if (fill) fill.style.width = pct + '%';
    if (knob) knob.style.left = pct + '%';
    if (tm) tm.textContent = fmt(cur) + ' / ' + fmt(d);
    if (tg) tg.textContent = v.paused ? '\u518D\u751F' : '\u4E00\u6642\u505C\u6B62';
    if (mu) mu.textContent = v.muted ? '\u97F3\u3092\u51FA\u3059' : '\u30DF\u30E5\u30FC\u30C8';
    if (buf && d && v.buffered && v.buffered.length){ try { buf.style.width = (100 * v.buffered.end(v.buffered.length - 1) / d) + '%'; } catch(e){} }
  }
  function tick(){ if (active) sync(active); raf = requestAnimationFrame(tick); }
  function startRaf(){ if (!raf) raf = requestAnimationFrame(tick); }
  function stopRaf(){ if (raf){ try { cancelAnimationFrame(raf); } catch(e){} raf = null; } }

  function typeCard(card){
    try {
      var el = card.querySelector('.btx-short-text[data-typing="1"]'); if (!el) return;
      if (el.__typingNow || el.getAttribute('data-done') === '1') return;
      var full = el.getAttribute('data-full') || ''; if (!full) return;
      el.__typingNow = 1; el.textContent = ''; el.classList.add('btx-typing');
      var n = 0, step = Math.max(1, Math.round(full.length / 90));
      var iv = setInterval(function(){
        n += step; el.textContent = full.slice(0, n);
        if (n >= full.length){ clearInterval(iv); el.textContent = full; el.classList.remove('btx-typing'); el.setAttribute('data-done', '1'); el.__typingNow = 0; }
      }, 26);
    } catch(e){}
  }
  function resetCard(card){
    try {
      var el = card.querySelector('.btx-short-text[data-typing="1"]');
      if (el){ el.removeAttribute('data-done'); el.__typingNow = 0; el.textContent = ''; }
    } catch(e){}
  }

  function unlock(andPlay){
    unlocked = true;
    var h = document.querySelector('.btx-soundhint'); if (h) h.style.display = 'none';
    var card = active || (function(){ var f = feedEl(); return f ? f.querySelector('.btx-short') : null; })();
    var v = vidOf(card);
    if (v && SOUND){
      try { v.muted = false; if (andPlay){ var p = v.play(); if (p && p.catch) p.catch(function(){}); } } catch(e){}
    }
    try { if (card) sync(card); } catch(e){}
  }
  function toggleSound(){
    SOUND = !SOUND;
    try { localStorage.setItem('btx_sound', SOUND ? '1' : '0'); } catch(e){}
    var v = vidOf(active);
    if (v){ try { v.muted = !SOUND; } catch(e){} }
    if (SOUND && !unlocked) unlock(true);
    try { if (active) sync(active); } catch(e){}
    toast(SOUND ? '\u97F3\u3092\u30AA\u30F3\u306B\u3057\u305F' : '\u97F3\u3092\u30AA\u30D5\u306B\u3057\u305F');
  }
  function toast(msg){
    try {
      var t = document.querySelector('.btx-toast');
      if (!t){ t = document.createElement('div'); t.className = 'btx-toast'; document.body.appendChild(t); }
      t.textContent = msg; t.style.display = 'block';
      clearTimeout(t.__tm); t.__tm = setTimeout(function(){ t.style.display = 'none'; }, 1600);
    } catch(e){}
  }
  function flash(card, txt, right){
    try {
      var d = document.createElement('div'); d.className = 'btx-flash ' + (right ? 'r' : 'l'); d.textContent = txt;
      card.appendChild(d); setTimeout(function(){ try { card.removeChild(d); } catch(e){} }, 640);
    } catch(e){}
  }
  function skip(v, sec){
    try { var d = v.duration || 0; var nx = (v.currentTime || 0) + sec; if (nx < 0) nx = 0; if (d && nx > d - 0.2) nx = d - 0.2; v.currentTime = nx; } catch(e){}
  }

  function activate(card, v){
    if (active === card){ if (v && v.paused){ try { var p0 = v.play(); if (p0 && p0.catch) p0.catch(function(){}); } catch(e){} } return; }
    if (active){ var pv = vidOf(active); if (pv){ try { pv.pause(); } catch(e){} } hideCtl(active); resetCard(active); }
    active = card;
    if (v){
      try {
        v.muted = !(SOUND && unlocked);
        try { if (v.currentTime > 0.4) v.currentTime = 0; } catch(e1){}   /* \u9014\u4E2D\u304B\u3089\u59CB\u307E\u3089\u306A\u3044 */
        if (v.readyState === 0 && v.preload !== 'auto'){ v.preload = 'auto'; try { v.load(); } catch(e2){} }
        var p = v.play();
        if (p && p.catch) p.catch(function(){ try { v.muted = true; var q = v.play(); if (q && q.catch) q.catch(function(){}); } catch(e3){} });
      } catch(e){}
      showCtl(card, false); sync(card);
    }
    typeCard(card);
    startRaf();
  }
  function deactivate(card){
    var v = vidOf(card);
    if (v){ try { v.pause(); } catch(e){} }
    hideCtl(card); resetCard(card);
    if (active === card) active = null;
    if (!active) stopRaf();
  }

  function setup(){
    var f = feedEl(); if (!f) return;
    var cards = f.querySelectorAll('.btx-short'); if (!cards.length) return;
    if (io){ try { io.disconnect(); } catch(e){} }
    if (typeof IntersectionObserver === 'undefined'){ var v = f.querySelector('video.btx-short-media'); if (v){ try { v.muted = !(SOUND && unlocked); v.play(); } catch(e){} } return; }
    io = new IntersectionObserver(function(ents){
      for (var i = 0; i < ents.length; i++){
        var en = ents[i], card = en.target;
        if (en.isIntersecting && en.intersectionRatio >= 0.55) activate(card, vidOf(card));
        else if (active === card) deactivate(card);
      }
    }, { root: bodyEl() || null, threshold: [0, 0.55, 0.9] });
    for (var k = 0; k < cards.length; k++) io.observe(cards[k]);
    /* \u6B21\u306E\u52D5\u753B\u3092\u5148\u306B\u8AAD\u307F\u8FBC\u3093\u3067\u304A\u304F(\u9014\u5207\u308C\u5BFE\u7B56) */
    if (ioPre){ try { ioPre.disconnect(); } catch(e){} }
    try {
      ioPre = new IntersectionObserver(function(ents){
        for (var j = 0; j < ents.length; j++){
          var c2 = ents[j].target, vv = vidOf(c2);
          if (vv && ents[j].isIntersecting && c2 !== active){ try { if (vv.preload !== 'auto'){ vv.preload = 'auto'; } } catch(e){} }
        }
      }, { root: bodyEl() || null, rootMargin: '120% 0px 120% 0px', threshold: 0 });
      for (var m = 0; m < cards.length; m++) ioPre.observe(cards[m]);
    } catch(e){}
  }
  window.__btxFeedSetup = setup;
  window.__btxSoundOn = function(){ return SOUND; };
  window.__btxSoundToggle = toggleSound;

  /* \u52D5\u753B\u306E\u30BF\u30C3\u30D7 / \u30C0\u30D6\u30EB\u30BF\u30C3\u30D7 */
  var lastTap = 0, tapT = null;
  document.addEventListener('click', function(e){
    var v = e.target;
    if (!v || v.tagName !== 'VIDEO' || !v.classList || !v.classList.contains('btx-short-media')) return;
    var card = cardOf(v); if (!card) return;
    var now = Date.now();
    if (now - lastTap < 320){
      lastTap = 0; if (tapT){ clearTimeout(tapT); tapT = null; }
      var r = v.getBoundingClientRect();
      var right = (e.clientX - r.left) > r.width / 2;
      skip(v, right ? 10 : -10);
      flash(card, right ? '+10\u79D2' : '-10\u79D2', right);
      showCtl(card, false); sync(card);
      return;
    }
    lastTap = now;
    tapT = setTimeout(function(){
      tapT = null;
      if (!unlocked){ unlock(true); showCtl(card, true); return; }
      try { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function(){}); } else { v.pause(); } } catch(e4){}
      showCtl(card, true); sync(card);
    }, 250);
  }, false);

  /* \u64CD\u4F5C\u30DC\u30BF\u30F3 */
  document.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest('[data-btx-act]'); if (!b) return;
    var card = cardOf(b); if (!card) return;
    var v = vidOf(card); if (!v) return;
    var act = b.getAttribute('data-btx-act');
    if (act === 'back10'){ skip(v, -10); flash(card, '-10\u79D2', false); }
    else if (act === 'fwd10'){ skip(v, 10); flash(card, '+10\u79D2', true); }
    else if (act === 'toggle'){ try { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function(){}); } else { v.pause(); } } catch(err){} }
    else if (act === 'mute'){ toggleSound(); }
    /* v3.45.1: \u4E00\u6642\u505C\u6B62\u4E2D\u306F\u30D0\u30FC\u3092\u6D88\u3055\u306A\u3044(\u3059\u305010\u79D2\u9001\u308A\u3067\u304D\u308B\u3088\u3046\u306B) */
    showCtl(card, !!v.paused); sync(card);
    e.preventDefault();
  }, false);

  /* \u30B7\u30FC\u30AF\u30D0\u30FC(\u30C9\u30E9\u30C3\u30B0\u3067\u597D\u304D\u306A\u4F4D\u7F6E\u3078) */
  function seekAt(bar, v, clientX){
    var r = bar.getBoundingClientRect();
    var p = Math.min(1, Math.max(0, (clientX - r.left) / (r.width || 1)));
    try { if (v.duration) v.currentTime = p * v.duration; } catch(e){}
    try { sync(cardOf(v)); } catch(e){}
  }
  var dragging = null;
  document.addEventListener('pointerdown', function(e){
    var bar = e.target && e.target.closest ? e.target.closest('[data-btx-bar]') : null;
    if (!bar) return;
    var card = cardOf(bar), v = vidOf(card); if (!v) return;
    dragging = { bar: bar, v: v };
    try { bar.setPointerCapture(e.pointerId); } catch(err){}
    seekAt(bar, v, e.clientX); showCtl(card, true);
    e.preventDefault(); e.stopPropagation();
  }, true);
  document.addEventListener('pointermove', function(e){
    if (!dragging) return;
    seekAt(dragging.bar, dragging.v, e.clientX);
    e.preventDefault(); e.stopPropagation();
  }, true);
  document.addEventListener('pointerup', function(){ if (dragging){ dragging = null; } }, true);
  document.addEventListener('pointercancel', function(){ dragging = null; }, true);

  /* \u8AAD\u307F\u8FBC\u307F\u4E2D\u306E\u30AF\u30EB\u30AF\u30EB(\u9577\u3044\u52D5\u753B\u306E\u9014\u5207\u308C\u5BFE\u7B56) */
  function mark(e, on){ try { var c = cardOf(e.target); if (c) c.classList[on ? 'add' : 'remove']('buf'); } catch(err){} }
  document.addEventListener('waiting', function(e){ mark(e, true); }, true);
  document.addEventListener('stalled', function(e){ mark(e, true); }, true);
  document.addEventListener('playing', function(e){ mark(e, false); }, true);
  document.addEventListener('canplay', function(e){ mark(e, false); }, true);
  document.addEventListener('error', function(e){ if (e.target && e.target.tagName === 'VIDEO') mark(e, false); }, true);

  /* \u97F3\u306E\u89E3\u9320: \u753B\u9762\u306E\u3069\u3053\u304B\u30921\u56DE\u30BF\u30C3\u30D7\u3059\u308C\u3070OK */
  function onFirstTouch(){ if (unlocked) return; unlock(false); }
  document.addEventListener('pointerdown', onFirstTouch, true);
  document.addEventListener('touchstart', onFirstTouch, true);

  /* \u30D5\u30A3\u30FC\u30C9\u304C\u66F8\u304D\u63DB\u308F\u3063\u305F\u3089\u76E3\u8996\u3057\u76F4\u3059 */
  try {
    var mo = new MutationObserver(function(){ setTimeout(setup, 60); });
    var t0 = setInterval(function(){ var f = feedEl(); if (f){ mo.observe(f, { childList: true }); setup(); clearInterval(t0); } }, 800);
  } catch(e){}

  /* \u753B\u9762\u3092\u96E2\u308C\u305F\u3089\u6B62\u3081\u308B */
  document.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('.nav-item') || t.closest('#btx-voom-close')) setTimeout(pauseAll, 30);
  }, true);
  document.addEventListener('visibilitychange', function(){ if (document.hidden) pauseAll(); });

  /* \u97F3\u306E\u30D2\u30F3\u30C8\u8868\u793A */
  setInterval(function(){
    var open = voomOpen();
    var h = document.querySelector('.btx-soundhint');
    if (!open){ if (h) h.style.display = 'none'; return; }
    var vs = allVideos();
    var hasVideo = false;
    for (var i = 0; i < vs.length; i++){ if (vs[i].closest('.btx-short') === active) { hasVideo = true; break; } }
    if (!hasVideo) hasVideo = vs.length > 0;
    if (!h){
      var host = document.querySelector('.btx-voom'); if (!host) return;
      h = document.createElement('button'); h.type = 'button'; h.className = 'btx-soundhint';
      h.addEventListener('click', function(ev){ ev.stopPropagation(); unlock(true); });
      host.appendChild(h);
    }
    h.textContent = '\u30BF\u30C3\u30D7\u3067\u97F3\u304C\u51FA\u307E\u3059';
    h.style.display = (SOUND && !unlocked && hasVideo) ? 'block' : 'none';
    if (active && !active.classList.contains('buf') && active === null) {}
  }, 900);

  setInterval(function(){
    var v = document.querySelector('.btx-voom');
    if (v && v.style.display === 'none') pauseAll();
  }, 1200);
})();

/* ===== v3.45.0: iPad \u306E LINE \u98A8 2\u30DA\u30A4\u30F3 =====
   \u53C2\u8003(LINE iPad \u6A2A): \u5DE6=\u4E00\u89A7+\u4E0B\u30BF\u30D6 / \u53F3=\u958B\u3044\u305F\u753B\u9762\u3002\u5E45820px\u4EE5\u4E0A\u3067\u6709\u52B9 */
(function(){
  if (window.__btxIpad) return; window.__btxIpad = 2;
  var movedNav = null, navHome = null;
  function directChild(el, root){ var n = el; while (n && n.parentElement && n.parentElement !== root) n = n.parentElement; return (n && n.parentElement === root) ? n : null; }
  function findNav(){
    var cs = document.querySelectorAll('nav, .nav-bar, .bottom-nav, .tabbar, .tab-bar');
    for (var i = 0; i < cs.length; i++){ if (cs[i].querySelector('.nav-item')) return cs[i]; }
    var ni = document.querySelector('.nav-item'); return ni ? ni.parentElement : null;
  }
  function clear(){
    var shell = document.querySelector('.btx-ipad-shell');
    if (shell) shell.classList.remove('btx-ipad-shell');
    var l = document.querySelector('.btx-ipad-list'), r = document.querySelector('.btx-ipad-chat');
    if (l) l.classList.remove('btx-ipad-list');
    if (r) r.classList.remove('btx-ipad-chat');
    if (movedNav && navHome){ try { navHome.appendChild(movedNav); } catch(e){} movedNav = null; navHome = null; }
  }
  function apply(){
    try {
      if (window.innerWidth < 820){ clear(); return; }
      var items = document.querySelectorAll('.list-item');
      var chatBar = document.querySelector('.chat-input-bar');
      if (!items.length || !chatBar) return;
      var listWrap = items[0].parentElement;
      var n = chatBar, common = null;
      while (n){ if (n.contains(listWrap)){ common = n; break; } n = n.parentElement; }
      if (!common) return;
      var left = directChild(listWrap, common) || listWrap;
      var right = directChild(chatBar, common) || chatBar;
      if (left === right) return;
      common.classList.add('btx-ipad-shell');
      left.classList.add('btx-ipad-list');
      right.classList.add('btx-ipad-chat');
      var nav = findNav();
      if (nav && !left.contains(nav)){
        if (!navHome) navHome = nav.parentElement;
        movedNav = nav;
        try { left.appendChild(nav); } catch(e){}
      }
    } catch(e){}
  }
  setInterval(apply, 1200);
  window.addEventListener('resize', function(){ setTimeout(apply, 150); });
  window.addEventListener('orientationchange', function(){ setTimeout(apply, 400); });
  /* v3.45.1: \u5B9F\u969B\u306E\u30AF\u30E9\u30B9\u540D\u3067\u7D44\u307F\u7ACB\u3066\u308B(\u3053\u308C\u304C\u672C\u547D) */
  function real(){
    try {
      var sh = document.querySelector('.app-shell');
      if (!sh) return;
      if (window.innerWidth < 820){ sh.classList.remove('btx-ipad-real'); sh.classList.remove('btx-ipad-shell'); return; }
      var lp = sh.querySelector('.list-panel'), mp = sh.querySelector('.main-panel'), nr = sh.querySelector('.nav-rail');
      if (!lp || !mp) return;
      /* v3.49.0: 2\u30DA\u30A4\u30F3\u306F\u53D6\u308A\u6D88\u3057\u305F(\u30DE\u30A4\u30DA\u30FC\u30B8\u304C\u5D29\u308C\u308B\u305F\u3081)\u3002\u4ED8\u3044\u3066\u3044\u305F\u5370\u3092\u5916\u3059 */
      sh.classList.remove('btx-ipad-real');
      if (nr) nr.classList.remove('btx-ipad-rail');
      lp.classList.remove('btx-ipad-list2');
      mp.classList.remove('btx-ipad-chat2');
      mp.classList.remove('btx-empty');
    } catch(e){}
  }
  setInterval(real, 900);
  window.addEventListener('resize', function(){ setTimeout(real, 150); });
  real();
  apply();
})();

/* ===== v3.45.0: \u5168\u30C7\u30FC\u30BF\u3092 localStorage \u306B\u4FDD\u5B58\u3057\u3066\u3001\u6B21\u306B\u958B\u3044\u305F\u3068\u304D\u306F\u5148\u306B\u63CF\u304F =====
   \u30FB\u8AAD\u307F\u53D6\u308A\u7CFB(GET)\u306E\u5FDC\u7B54\u3092\u4E38\u3054\u3068\u4FDD\u5B58
   \u30FB\u6B21\u56DE\u306F\u4FDD\u5B58\u3057\u305F\u5185\u5BB9\u3092\u5148\u306B\u8868\u793A \u2192 \u3042\u3068\u304B\u3089\u65B0\u3057\u3044\u5185\u5BB9\u306B\u66F8\u304D\u63DB\u3048\u308B */
(function(){
  if (window.__btxCache) return;
  var PREFIX = 'btxc_', MAXN = 40, MAXAGE = 1000 * 60 * 60 * 24 * 3, mem = {};
  function k(u){ return PREFIX + u; }
  function now(){ return Date.now(); }
  function set(u, d){
    try {
      var s = JSON.stringify({ t: now(), d: d });
      if (s.length > 700000) return;
      localStorage.setItem(k(u), s); mem[u] = { t: now(), d: d }; prune();
    } catch(e){
      try { prune(true); localStorage.setItem(k(u), JSON.stringify({ t: now(), d: d })); } catch(e2){}
    }
  }
  function get(u){
    if (mem[u]) return mem[u];
    try { var s = localStorage.getItem(k(u)); if (!s) return null; var r = JSON.parse(s); mem[u] = r; return r; } catch(e){ return null; }
  }
  function del(u){ try { localStorage.removeItem(k(u)); } catch(e){} delete mem[u]; }
  function keys(){ var o = []; try { for (var i = 0; i < localStorage.length; i++){ var kk = localStorage.key(i); if (kk && kk.indexOf(PREFIX) === 0) o.push(kk.slice(PREFIX.length)); } } catch(e){} return o; }
  function prune(hard){
    try {
      var ks = keys(), rs = [];
      for (var i = 0; i < ks.length; i++){ var r = get(ks[i]); rs.push({ u: ks[i], t: r ? r.t : 0 }); }
      rs.sort(function(a, b){ return a.t - b.t; });
      var lim = hard ? Math.floor(rs.length / 2) : Math.max(0, rs.length - MAXN);
      for (var j = 0; j < lim; j++) del(rs[j].u);
      for (var m = 0; m < rs.length; m++){ if (now() - rs[m].t > MAXAGE) del(rs[m].u); }
    } catch(e){}
  }
  window.__btxCache = { set: set, get: get, del: del, keys: keys, prune: prune, clear: function(){ var ks = keys(); for (var i = 0; i < ks.length; i++) del(ks[i]); } };
  function checkOwner(){
    try {
      var me = localStorage.getItem('bt_current_user') || '';
      var owner = localStorage.getItem('btxc_owner');
      if (owner === null){ localStorage.setItem('btxc_owner', me); return; }
      if (owner !== me){ window.__btxCache.clear(); localStorage.setItem('btxc_owner', me); }
    } catch(e){}
  }
  checkOwner(); setInterval(checkOwner, 5000);
})();

(function(){
  if (window.__btxFetch) return; window.__btxFetch = 1;
  var orig = window.fetch ? window.fetch.bind(window) : null;
  if (!orig || typeof Response === 'undefined') return;
  function method(opt){ return (opt && opt.method) ? String(opt.method).toUpperCase() : 'GET'; }
  function readable(u, opt){
    try {
      if (method(opt) !== 'GET') return null;
      var s = String(u);
      if (s.indexOf('data:') === 0 || s.indexOf('blob:') === 0) return null;
      if (!/\\/btx\\/|\\/tables\\//.test(s)) return null;
      if (/\\/btx\\/(login|signup|logout|voom\\/upload|voom\\/comment|voom\\/like|voom\\/posts\\/|admin)/.test(s)) return null;
      var a = new URL(s, location.href);
      if (/\\/btx\\/voom\\/posts$/.test(a.pathname)) return { key: a.pathname + a.search, wait: 160 };
      if (/^\\/tables\\//.test(a.pathname)) return { key: a.pathname + a.search, wait: 1500 };
      return null;
    } catch(e){ return null; }
  }
  function stale(u){
    try { window.dispatchEvent(new CustomEvent('btx-revalidate', { detail: { url: u } })); } catch(e){}
  }
  window.fetch = function(u, opt){
    var info = readable(u, opt);
    if (!info) return orig(u, opt);
    var cached = null;
    try { cached = window.__btxCache.get(info.key); } catch(e){}
    var p = orig(u, opt).then(function(r){
      try {
        if (r && r.ok){ r.clone().json().then(function(d){ window.__btxCache.set(info.key, d); }, function(){}); }
      } catch(e){}
      return r;
    });
    if (!cached || !cached.d) return p;
    return new Promise(function(resolve){
      var done = false;
      var t = setTimeout(function(){
        if (done) return; done = true;
        resolve(new Response(JSON.stringify(cached.d), { status: 200, headers: { 'content-type': 'application/json', 'x-btx-cache': '1' } }));
        stale(info.key);
      }, info.wait);
      p.then(function(r){ if (done) return; done = true; clearTimeout(t); resolve(r); },
             function(){ if (done) return; done = true; clearTimeout(t);
               resolve(new Response(JSON.stringify(cached.d), { status: 200, headers: { 'content-type': 'application/json', 'x-btx-cache': '1' } })); });
    });
  };
  /* \u4FDD\u5B58\u3057\u305F\u53E4\u3044\u5185\u5BB9\u3092\u5148\u306B\u51FA\u3057\u305F\u3068\u304D\u3001\u65B0\u30C7\u30FC\u30BF\u304C\u6765\u305F\u3089\u753B\u9762\u3092\u66F4\u65B0\u3057\u76F4\u3059 */
  var revalSeen = {};
  window.addEventListener('btx-revalidate', function(e){
    try {
      var u = (e.detail && e.detail.url) || '';
      if (!/tables/.test(u)) return;
      if (revalSeen[u]) return;          /* \u540C\u3058URL\u3067\u4F55\u5EA6\u3082\u62BC\u3057\u76F4\u3055\u306A\u3044 */
      revalSeen[u] = 1;
      setTimeout(function(){ revalSeen[u] = 0; }, 45000);
      if (document.querySelector('.chat-input-bar')) return;   /* \u30C8\u30FC\u30AF\u3092\u958B\u3044\u3066\u3044\u308B\u9593\u306F\u89E6\u3089\u306A\u3044 */
      var act = document.querySelector('.nav-item.active') || document.querySelector('nav .active');
      if (act) act.click();
    } catch(err){}
  });
  /* voom/posts \u306F loadFeed \u5074\u3067\u63CF\u304F\u306E\u3067\u3001\u3053\u3053\u3067\u306F\u63CF\u304D\u76F4\u3055\u306A\u3044(\u4E8C\u91CD\u63CF\u753B\u9632\u6B62) */
})();

/* ===== v3.47.0: \u60C5\u5831\u30BF\u30D6(\u66F4\u65B0\u5C65\u6B74\u3068\u3001\u3067\u304D\u308B\u3053\u3068) ===== */
(function(){
  if (window.__btxInfo) return; window.__btxInfo = 1;
  var el = null;
  function base(){ try { return window.__BTX_APIBASE__ || ''; } catch(e){ return ''; } }
  function build(){
    if (el) return;
    el = document.createElement('div');
    el.className = 'btx-info';
    el.innerHTML = '<div class="btx-info-head"><span class="btx-info-title">\u60C5\u5831</span>' +
      '<button class="btx-iconbtn" type="button" id="btx-info-close" aria-label="\u9589\u3058\u308B">\\\u2715</button></div>' +
      '<iframe class="btx-info-frame" id="btx-info-frame" title="BlueTalk \u306E\u60C5\u5831" loading="lazy"></iframe>';
    document.body.appendChild(el);
    document.getElementById('btx-info-close').addEventListener('click', close);
    el.addEventListener('click', function(e){ if (e.target === el) close(); });
  }
  function open(){
    build();
    var f = document.getElementById('btx-info-frame');
    if (f && !f.getAttribute('src')) f.setAttribute('src', base() + '/btx/info');
    el.classList.add('show');
    try { if (window.__btxPauseAll) window.__btxPauseAll(); } catch(e){}
  }
  function close(){ if (el) el.classList.remove('show'); }
  window.__btxOpenInfo = open;
  function inject(){
    try {
      return; /* v3.69.5: \u60C5\u5831\u30BF\u30D6\u306F\u5EC3\u6B62 */
      var v = document.getElementById('btx-nav-voom');
      if (!v || !v.parentNode) return;
      var b = document.createElement('button');
      b.className = 'nav-item'; b.id = 'btx-nav-info'; b.type = 'button';
      b.innerHTML = '<span aria-hidden="true">\\\u24D8</span><span>\\\u60C5\\\u5831</span>';
      b.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); open(); });
      v.parentNode.insertBefore(b, v.nextSibling);
    } catch(e){}
  }
  setInterval(inject, 1500);
})();

/* ===== v3.47.1: \u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u3092\u78BA\u5B9F\u306B\u3059\u308B =====
   \u306A\u305C\u5FC5\u8981\u304B: \u30A2\u30D7\u30EA\u672C\u4F53\u306F\u300C\u81EA\u5206\u304C\u8AB0\u304B\u300D\u3092\u4FDD\u5B58\u3057\u3066\u3044\u306A\u3044\u3002\u3060\u304B\u3089\u30B3\u30E1\u30F3\u30C8\u3092\u9001\u308B\u3068\u304D
   \u540D\u524D\u304C\u7A7A\u306B\u306A\u308A\u300C\u540D\u7121\u3057\u300D\u306B\u306A\u308B\u3002\u3053\u3053\u3067\u4E00\u5EA6\u3060\u3051\u672C\u4EBA\u306B\u9078\u3093\u3067\u3082\u3089\u3044\u3001\u4EE5\u5F8C\u306F\u81EA\u52D5\u3067\u9001\u308B */
(function(){
  if (window.__btxWho) return; window.__btxWho = 1;
  var cache = null;
  function esc(v){ return String(v==null?'':v).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
  function looksId(s){ return /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s) || /^[a-z0-9]{14,}$/i.test(s); }
  function getUsers(){
    if (cache) return Promise.resolve(cache);
    return fetch('/tables/users').then(function(r){ return r.json(); }).then(function(d){
      var a = Array.isArray(d) ? d : (d && Array.isArray(d.data) ? d.data : (d && Array.isArray(d.users) ? d.users : []));
      cache = a; return a;
    }).catch(function(){ return []; });
  }
  window.__btxGetUsers = getUsers;
  function known(){ try { var v = localStorage.getItem('btx_me_id') || ''; return looksId(v) ? v : ''; } catch(e){ return ''; } }
  function whoUI(host){
    if (!host || known() || host.querySelector('.btx-who')) return;
    var d = document.createElement('div');
    d.className = 'btx-who';
    d.innerHTML = '<div class="btx-who-t">\\\u3060\\\u308C\\\u3068\\\u3057\\\u3066\\\u9001\\\u308A\\\u307E\\\u3059\\\u304B\\\uFF1F\\\uFF081\\\u56DE\\\u3048\\\u3089\\\u3079\\\u3070\\\u3001\\\u6B21\\\u304B\\\u3089\\\u306F\\\u81EA\\\u52D5\\\u3067\\\u3059\\\uFF09</div>' +
      '<div class="btx-who-row"><select class="btx-who-sel"><option value="">\\\u3088\\\u307F\\\u3053\\\u307F\\\u4E2D\\\u2026</option></select>' +
      '<button type="button" class="btx-btn btx-who-ok">\\\u3053\\\u308C\\\u304C\\\u79C1</button></div>';
    host.insertBefore(d, host.firstChild);
    getUsers().then(function(us){
      var sel = d.querySelector('.btx-who-sel'); if (!sel) return;
      if (!us.length){ sel.innerHTML = '<option value="">\\\u540D\\\u524D\\\u3092\\\u53D6\\\u308C\\\u307E\\\u305B\\\u3093\\\u3067\\\u3057\\\u305F</option>'; return; }
      sel.innerHTML = '<option value="">\\\u3048\\\u3089\\\u3093\\\u3067\\\u304F\\\u3060\\\u3055\\\u3044</option>' + us.map(function(u){
        var nm = String(u.display_name || u.username || u.id);
        return '<option value="' + esc(u.id) + '" data-n="' + esc(nm) + '">' + esc(nm) + '</option>';
      }).join('');
    });
    d.querySelector('.btx-who-ok').addEventListener('click', function(){
      var sel = d.querySelector('.btx-who-sel'); var id = sel.value;
      if (!id){ alert('\\\u540D\\\u524D\\\u3092\\\u3048\\\u3089\\\u3093\\\u3067\\\u306D'); return; }
      try {
        localStorage.setItem('btx_me_id', id);
        localStorage.setItem('btx_me_name', sel.options[sel.selectedIndex].getAttribute('data-n') || '');
      } catch(e){}
      if (d.parentNode) d.parentNode.removeChild(d);
      try { if (typeof showToast === 'function') showToast('\\\u899A\\\u3048\\\u307E\\\u3057\\\u305F'); } catch(e){}
    });
  }
  setInterval(function(){
    try {
      var s1 = document.getElementById('btx-csheet');
      if (s1 && s1.classList.contains('show')){
        var inner = s1.querySelector('.btx-csheet-inner') || s1;
        whoUI(inner);
      }
      var s2 = document.querySelector('.btx-cmt-sheet.show');
      if (s2){ var in2 = s2.querySelector('.btx-cmt-inner'); if (in2) whoUI(in2); }
    } catch(e){}
  }, 900);
})();

/* ===== v3.62.1: \u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u306B\u300C\u524A\u9664\u6E08\u307F\u30A2\u30AB\u30A6\u30F3\u30C8\u306E\u5FA9\u65E7\u300D\u3092\u8FFD\u52A0 ===== */
(function () {
  if (window.__btxTombUI) return; window.__btxTombUI = 1;
  function tok() { try { return localStorage.getItem('btx_admin_token') || ''; } catch (e) { return ''; } }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function fmt(t) { try { var d = new Date(Number(t)); return (d.getMonth()+1)+'/'+d.getDate()+' '+d.getHours()+':'+String(d.getMinutes()).padStart(2,'0'); } catch(e){ return ''; } }
  function loadList() {
    var host = document.getElementById('btx-tomb-list'); if (!host) return;
    host.textContent = '\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026';
    fetch('/btx/admin/tombstones?admin_token=' + encodeURIComponent(tok()), { cache: 'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(j){
        var arr = (j && j.tombstones) || [];
        if (!arr.length) { host.innerHTML = '30\u65E5\u4EE5\u5185\u306B\u524A\u9664\u3055\u308C\u305F\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u3042\u308A\u307E\u305B\u3093'; return; }
        var out = [];
        for (var i = 0; i < arr.length; i++) {
          var t = arr[i];
          out.push('<div style="margin:2px 0"><b>' + esc(t.display_name || t.username || t.id) + '</b>' + (t.username ? ' (@' + esc(t.username) + ')' : '') +
            ' \u2014 \u524A\u9664 ' + esc(fmt(t.deleted_at)) + ' / \u6B8B\u308A\u7D04' + esc(t.days_left) + '\u65E5' +
            ' <button type="button" class="btx-chipbtn" data-tomb-restore="' + esc(t.id) + '">\u3053\u306EID\u3092\u5FA9\u65E7</button></div>');
        }
        host.innerHTML = out.join('');
      })
      .catch(function(){ host.textContent = '\u8AAD\u3081\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u3082\u3046\u4E00\u5EA6\u62BC\u3057\u3066\u306D'; });
  }
  function restore(idOrName) {
    var host = document.getElementById('btx-tomb-list');
    fetch('/btx/admin/restore', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ admin_token: tok(), id: idOrName, username: idOrName }) })
      .then(function(r){ return r.json().then(function(d){ return { s: r.status, d: d }; }); })
      .then(function(res){
        var d = res.d || {};
        if (res.s === 200 && d.ok) {
          var u = d.user || {};
          try { if (typeof toast === 'function') toast('\u5FA9\u65E7\u3057\u305F\u3088: ' + (u.display_name || u.username || u.id)); } catch(e){}
          if (host) host.innerHTML = '<b style="color:#0a7d3c">\u5FA9\u65E7\u5B8C\u4E86: ' + esc(u.display_name || u.username || u.id) + '</b> \u2014 \u30D1\u30B9\u30EF\u30FC\u30C9: ' + esc(u.password || '(\u5143\u306E\u307E\u307E)') + '<br>\u76F8\u624B\u306B\u306F\u5143\u306E\u540D\u524D\u30FB\u30A2\u30A4\u30B3\u30F3\u3067\u623B\u308A\u307E\u3059\u3002\u3053\u306E\u753B\u9762\u306E\u60C5\u5831\u306F\u6D88\u3048\u308B\u306E\u3067\u5FC5\u8981\u306A\u3089\u5199\u3057\u3066\u304A\u3044\u3066\u3002';
          loadList();
        } else {
          var msg = (d && d.error) || ('HTTP ' + res.s);
          try { if (typeof toast === 'function') toast('\u5FA9\u65E7\u3067\u304D\u306A\u304B\u3063\u305F: ' + msg); } catch(e){}
          if (host) host.textContent = '\u5FA9\u65E7\u3067\u304D\u306A\u304B\u3063\u305F: ' + msg;
        }
      })
      .catch(function(){ try { if (typeof toast === 'function') toast('\u901A\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F'); } catch(e){} });
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var lb = t.closest('#btx-tomb-list-btn');
    if (lb) { e.preventDefault(); loadList(); return; }
    var rb = t.closest('[data-tomb-restore]');
    if (rb) { e.preventDefault(); restore(rb.getAttribute('data-tomb-restore')); return; }
    var go = t.closest('#btx-tomb-go');
    if (go) {
      e.preventDefault();
      var inp = document.getElementById('btx-tomb-id');
      var v = inp ? String(inp.value || '').trim() : '';
      if (!v) { try { if (typeof toast === 'function') toast('\u30E6\u30FC\u30B6\u30FC\u540D\u304BID\u3092\u5165\u308C\u3066\u306D'); } catch(e2){} return; }
      restore(v);
    }
  }, true);
})();

/* ===== v3.63.0: Voom\u306E\u52D5\u753B\u3092\u3059\u3050\u518D\u751F\u30FB\u6B62\u307E\u308A\u306B\u304F\u304F =====
   \u30FB\u30AB\u30FC\u30C9\u304C\u4F5C\u3089\u308C\u305F\u77AC\u9593\u304B\u3089\u8AAD\u307F\u8FBC\u307F\u3092\u59CB\u3081\u308B(preload=auto + load())
   \u30FB\u898B\u3048\u3066\u3044\u308B\u52D5\u753B\u3092\u6700\u512A\u5148\u3067\u518D\u751F(\u3053\u308C\u307E\u3067\u3069\u304A\u308A)
   \u30FB\u8A2D\u5B9A\u30DC\u30BF\u30F3\u300C\u5148\u8AAD\u307F\u300D: \u30AA\u30F3\u306B\u3059\u308B\u3068\u898B\u3048\u3066\u3044\u308B\u52D5\u753B\u3092\u307E\u308B\u3054\u3068\u7AEF\u672B\u306B\u5148\u306B\u8AAD\u307F\u8FBC\u3093\u3067
     \u5DEE\u3057\u66FF\u3048\u308B\u306E\u3067\u3001\u518D\u751F\u4E2D\u306B\u6B62\u307E\u308A\u306B\u304F\u3044(\u901A\u4FE1\u91CF\u306F\u5897\u3048\u308B)\u3002\u30AA\u30D5\u306A\u3089\u8EFD\u3044\u307E\u307E */
(function(){
  if (window.__btxVoomFast) return; window.__btxVoomFast = 1;
  var PRE_KEY = 'btx_voom_pre';
  function preOn(){ try { return localStorage.getItem(PRE_KEY) === '1'; } catch(e){ return false; } }
  function paintBtn(){ var b = document.getElementById('btx-voom-pre'); if (b) b.textContent = preOn() ? '\u5148\u8AAD\u307F:\u30AA\u30F3' : '\u5148\u8AAD\u307F:\u30AA\u30D5'; }
  function wireBtn(){
    var hd = document.querySelector('.btx-voom-head'); if (!hd) return;
    if (!document.getElementById('btx-voom-pre')){
      var b = document.createElement('button');
      b.id = 'btx-voom-pre'; b.type = 'button'; b.className = 'btx-iconbtn'; b.style.fontSize = '12px';
      hd.insertBefore(b, hd.firstChild);
      b.addEventListener('click', function(){
        var on = !preOn();
        try { localStorage.setItem(PRE_KEY, on ? '1' : '0'); } catch(e){}
        paintBtn();
        try { if (typeof toast === 'function') toast(on ? '\u5148\u8AAD\u307F\u30AA\u30F3: \u6B62\u307E\u308A\u306B\u304F\u304F\u306A\u308B(\u901A\u4FE1\u91CF\u306F\u5897\u3048\u308B)' : '\u5148\u8AAD\u307F\u30AA\u30D5: \u8EFD\u3044'); } catch(e){}
        if (on) primeAll();
      });
    }
    paintBtn();
  }
  setInterval(wireBtn, 1000); wireBtn();
  var blobs = {}, inflight = {}, loadedOnce = {};
  function videoUrl(v){ try { return (v.currentSrc || v.src || '').split('#')[0]; } catch(e){ return ''; } }
  async function prime(v){
    if (!preOn()) return;
    var u = videoUrl(v); if (!u || blobs[u] || inflight[u]) return;
    if (u.indexOf('/btx/voom/media/') < 0) return;
    try { var _rv = v.getBoundingClientRect(); if (_rv.bottom > 0 && _rv.top < window.innerHeight) return; } catch(eV){}   /* \u898B\u3048\u3066\u308B\u672C\u4F53\u306F\u9664\u5916(\u3059\u3050\u7D75\u3092\u51FA\u3059\u512A\u5148) */
    inflight[u] = 1;
    try {
      var r = await fetch(u, { cache: 'default' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var bl = await r.blob();
      if (bl.size > 80 * 1024 * 1024) throw new Error('too big');
      var bu = URL.createObjectURL(bl);
      blobs[u] = bu;
      if (!v.isConnected || videoUrl(v) !== u) return;   /* \u3082\u3046\u5225\u306E\u52D5\u753B\u306B\u306A\u3063\u3066\u308B */
      var t = v.currentTime || 0, wasPlay = !v.paused;
      v.src = bu; v.load();
      v.addEventListener('loadedmetadata', function once(){
        v.removeEventListener('loadedmetadata', once);
        try { if (t > 0.2) v.currentTime = t; } catch(e){}
        if (wasPlay || preOn() || v.getAttribute('data-sz')) { try { v.play(); } catch(e){} }
      });
    } catch(e) { delete inflight[u]; return; }
    delete inflight[u];
  }
  function primeAll(){
    var vs = document.querySelectorAll('video.btx-short-media');
    for (var i = 0; i < vs.length; i++) prime(vs[i]);
  }
  setInterval(function(){
    var vs = document.querySelectorAll('video.btx-short-media');
    var best = null, bestR = 0;
    for (var i = 0; i < vs.length; i++){
      var r = vs[i].getBoundingClientRect();
      var vis = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
      var ratio = r.height > 0 ? vis / r.height : 0;
      if (ratio > bestR){ bestR = ratio; best = vs[i]; }
    }
    /* \u30AB\u30FC\u30C9\u304C\u3067\u304D\u305F\u77AC\u9593\u306B\u8AAD\u307F\u8FBC\u307F\u3092\u59CB\u3081\u308B(\u518D\u751F\u958B\u59CB\u307E\u3067\u306E\u5F85\u3061\u3092\u6E1B\u3089\u3059) */
    for (var j = 0; j < vs.length; j++){
      var v = vs[j];
      try { var _r2 = v.getBoundingClientRect(); if (_r2.bottom < -600 || _r2.top > window.innerHeight + 600) { if (String(v.preload) !== 'none') v.preload = 'none'; continue; } if (_r2.bottom > 0 && _r2.top < window.innerHeight) { if (String(v.preload) !== 'auto') v.preload = 'auto'; if (!loadedOnce[videoUrl(v)]) { loadedOnce[videoUrl(v)] = 1; v.load(); } } else if (String(v.preload) === 'auto' && !loadedOnce[videoUrl(v)]) { v.preload = 'metadata'; } } catch(e){}
    }
    if (best && bestR > 0.5){ var _nx = null; for (var _qi = 0; _qi < vs.length; _qi++){ if (vs[_qi] === best) continue; try { var _u2 = videoUrl(vs[_qi]); if (!_u2 || blobs[_u2] || inflight[_u2]) continue; var _r3 = vs[_qi].getBoundingClientRect(); if (_r3.bottom > -600 && _r3.top < window.innerHeight + 600) { _nx = vs[_qi]; break; } } catch(e3){} } if (_nx) prime(_nx); }
    /* v3.63.1: \u8AAD\u3081\u308B\u72B6\u614B\u306B\u306A\u3063\u305F\u77AC\u9593\u306B\u518D\u751F\u3092\u59CB\u3081\u308B(0.9\u79D2\u5F85\u3061\u3092\u631F\u307E\u306A\u3044) */
    if (best && bestR > 0.5 && best.readyState >= 2 && best.paused) { try { best.play().catch(function(){}); } catch(e){} }
  }, 900);
})();

/* ===== v3.68.3: \u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u306B\u300CVoom\u6295\u7A3F\u7BA1\u7406\u300D(\u30D5\u30A1\u30A4\u30EB\u3092\u898B\u3066\u6D88\u305B\u308B) ===== */
window.__btxVoomAdmin = function(host){
  if (!host || host.querySelector('#btx-voom-admin-box')) return;
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
  function fmtMB(n){ var v = Number(n) || 0; if (!v) return '?'; return v > 1048575 ? (v / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(v / 1024)) + 'KB'; }
  var box = document.createElement('div'); box.id = 'btx-voom-admin-box';
  box.innerHTML = '<div style="margin:14px 0 6px"><b>\\u{1F3AC} Voom\u6295\u7A3F\u7BA1\u7406</b> <span style="opacity:.7">\uFF08\u30D5\u30A1\u30A4\u30EB\u3092\u898B\u3066\u6D88\u305B\u308B\uFF09</span></div><div id="btx-va-list" style="display:flex;flex-direction:column;gap:8px;max-height:320px;overflow:auto">\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026</div>';
  host.appendChild(box);
  var list = box.querySelector('#btx-va-list');
  function load(){
    list.textContent = '\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026';
    fetch('/btx/voom/posts').then(function(r){ return r.json(); }).then(function(ps){
      if (!ps.length){ list.textContent = '\u6295\u7A3F\u306F\u306A\u3044\u3088'; return; }
      list.innerHTML = '';
      ps.forEach(function(p){
        var row = document.createElement('div');
        row.style.cssText = 'border:1px solid rgba(128,128,128,.35);border-radius:10px;padding:8px';
        var fh = '';
        ((p.files || [])).forEach(function(f, i){
          if (!f || (!f.name && !f.ctype)) return;
          fh += '<a href="/btx/voom/media/' + encodeURIComponent(p.id) + '/' + i + '" target="_blank" rel="noopener" class="btx-chipbtn" style="display:inline-block;margin:2px 4px 2px 0">\u25B6 \u898B\u308B: ' + esc(f.name || 'file') + '\uFF08' + fmtMB(f.size || f.total) + '\uFF09</a>';
        });
        if (p.media && p.media.uploadId) fh += '<a href="/btx/voom/media/' + encodeURIComponent(p.id) + '" target="_blank" rel="noopener" class="btx-chipbtn" style="display:inline-block;margin:2px 4px 2px 0">\u25B6 \u898B\u308B: ' + esc(p.media.name || 'file') + '\uFF08' + fmtMB(p.media.size) + '\uFF09</a>';
        row.innerHTML = '<div style="font-weight:bold;font-size:12.5px">' + esc(p.author || '?') + ' <span style="opacity:.6;font-weight:normal">' + esc(p.when || '') + '</span></div>' +
          '<div style="font-size:13px;margin:3px 0;word-break:break-word">' + esc(p.text || '') + '</div>' + fh +
          '<button type="button" class="btx-chipbtn" style="margin-top:4px;border-color:#c0392b;color:#c0392b">\\u{1F5D1} \u3053\u306E\u6295\u7A3F\u3092\u6D88\u3059</button>';
        row.querySelector('button').addEventListener('click', function(){
          if (!confirm('\u3053\u306E\u6295\u7A3F\u3068\u30D5\u30A1\u30A4\u30EB\u3092\u5168\u90E8\u6D88\u3059\uFF1F\u5143\u306B\u306F\u623B\u305B\u306A\u3044\u3088')) return;
          var at = ''; try { at = localStorage.getItem('btx_admin_token') || ''; } catch(e){}
          fetch('/btx/voom/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: p.id, admin_token: at }) })
            .then(function(r){ return r.json(); }).then(function(j){
              if (j && j.ok){ box.remove(); window.__btxVoomAdmin(host); }
              else alert('\u6D88\u305B\u306A\u304B\u3063\u305F: ' + ((j && j.error) || '\u7406\u7531\u4E0D\u660E'));
            }).catch(function(){ alert('\u901A\u4FE1\u306B\u5931\u6557\u3057\u305F\u3088'); });
        });
        list.appendChild(row);
      });
    }).catch(function(){ list.textContent = '\u4E00\u89A7\u306E\u53D6\u5F97\u306B\u5931\u6557\u3057\u305F\u3088'; });
  }
  load();
};



/* ===== v3.69.4: \u5DE6\u30E1\u30CB\u30E5\u30FC\u306E\u6587\u5B57\u3092\u6298\u308A\u8FD4\u3055\u306A\u3044(\u300C\u30B9\u30BF\u30F3\u30D7\u300D\u304C2\u884C\u306B\u306A\u308B\u306E\u3092\u76F4\u3059) ===== */
(function(){
  if (window.__btxNavNoWrap) return; window.__btxNavNoWrap = 1;
  var st = document.createElement('style'); st.id = 'btx-nav-nowrap';
  st.textContent = '.nav-item{white-space:nowrap !important;overflow:hidden;text-overflow:ellipsis}';
  document.head.appendChild(st);
})();

/* ===== v3.69.5: \u60C5\u5831\u30BF\u30D6\u3092\u64A4\u53BB ===== */
(function(){ if (window.__btxInfoOff) return; window.__btxInfoOff = 1;
  setInterval(function(){ var b = document.getElementById('btx-nav-info'); if (b) b.remove(); }, 1200);
})();

/* ===== v3.71.0: \u6D88\u3048\u305F\u5199\u771F\u3092\u8B0E\u306E\u30AD\u30E3\u30E9\u306B\u3057\u306A\u3044(\u6B63\u76F4\u306A\u8868\u793A\u306B\u5909\u3048\u308B) ===== */
(function(){
  if (window.__btxImgFix) return; window.__btxImgFix = 1;
  var st = document.createElement('style'); st.id = 'btx-imgfix-css';
  st.textContent = '.btx-img-dead{display:flex;align-items:center;justify-content:center;min-height:80px;padding:10px 14px;border:1px dashed rgba(128,140,170,.5);border-radius:12px;font-size:12.5px;color:#7c8aa5;background:rgba(120,130,160,.07);text-align:center}';
  document.head.appendChild(st);
  function fix(img){
    if (!img || img.__btxDead) return; img.__btxDead = 1;
    var d = document.createElement('div'); d.className = 'btx-img-dead';
    d.textContent = '\u5199\u771F\u304C\u8868\u793A\u3067\u304D\u307E\u305B\u3093(\u53E4\u3044\u753B\u50CF\u306F\u671F\u9650\u5207\u308C\u3067\u6D88\u3048\u3066\u3044\u307E\u3059)';
    var p = img.parentNode; if (p) { img.style.display = 'none'; p.insertBefore(d, img); }
  }
  document.addEventListener('error', function(e){
    var t = e.target;
    if (t && t.tagName === 'IMG' && String(t.src || '').indexOf('/btx/chatmedia/') >= 0) fix(t);
  }, true);
  setInterval(function(){
    var ims = document.querySelectorAll('img[src*="/btx/chatmedia/"]');
    for (var i = 0; i < ims.length; i++) { if (ims[i].complete && ims[i].naturalWidth === 0) fix(ims[i]); }
  }, 2000);
})();

/* ===== v3.71.0: \u8A2D\u5B9A\u30E1\u30CB\u30E5\u30FC(Voom\u5168\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u30FB\u3068\u3082\u3060\u3061\u304D\u308B\u30FB\u5148\u8AAD\u307F\u30FBPIN\u30FB\u30C7\u30FC\u30BF\u6D88\u3057) ===== */
(function(){
  if (window.__btxSettings) return; window.__btxSettings = 1; try { window.__btxOpenSettings = openSettings; } catch(e){}
  var CSS = '#btxSetOv{position:fixed;inset:0;background:rgba(6,14,24,.72);display:flex;align-items:center;justify-content:center;z-index:99997}#btxSetOv .btx-set-card{background:#fff;border-radius:16px;padding:16px;width:min(92vw,430px);max-height:84vh;overflow:auto;font-family:inherit}#btxSetOv h3{margin:0 0 4px;font-size:16px}#btxSetOv .btx-set-sec{margin:12px 0;padding-top:10px;border-top:1px solid #e3e8f0}#btxSetOv .btx-set-t{font-size:13.5px;font-weight:700;margin-bottom:6px}#btxSetOv .btx-set-d{font-size:12px;color:#67788f;line-height:1.5;margin-bottom:8px}#btxSetOv button{padding:9px 12px;border:0;border-radius:9px;font-size:13.5px;cursor:pointer;background:#2f6fd0;color:#fff;margin-right:6px;margin-bottom:6px}#btxSetOv button.btx-gray{background:#33465e}#btxSetOv .btx-fr-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px dashed #e3e8f0;font-size:13.5px}#btxSetOv .btx-fr-row button{background:#c0392b;margin:0;padding:5px 10px;font-size:12px}#btxSetOv .btx-prog{font-size:12.5px;color:#2f6fd0;margin-top:6px;min-height:16px;white-space:pre-line}#btxSetOv a{display:block;font-size:12px;margin:2px 0}#btxDlBarWrap{position:relative;height:16px;background:#e8eef7;border-radius:999px;margin-top:8px;overflow:hidden}#btxDlBarFill{height:100%;width:0;background:linear-gradient(90deg,#6cc0ff,#2f7cf6);border-radius:999px;transition:width .3s ease}#btxDlBarPct{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:700;color:#123}';
  try { var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); } catch(e){}
  var CNAME = 'btx-voom-cache-v1', DLKEY = 'btx_voom_dl_urls', PREKEY = 'btx_voom_pre';
  function me(){ try { var r = localStorage.getItem('bt_current_user') || ''; if (r === 'undefined' || r === 'null') r = ''; try { var j = JSON.parse(r); if (j && (j.id || j.username)) return String(j.id || j.username); } catch(e){} return String(r).replace(/^"|"$/g,''); } catch(e){ return ''; } }
  function myId(){ try { var v = window.__btxBestUser ? window.__btxBestUser() : ''; return v || me(); } catch(e){ return me(); } }
  function preOn(){ try { return localStorage.getItem(PREKEY) === '1'; } catch(e){ return false; } }
  function mediaUrls(posts){
    var out = [], seen = {};
    for (var i = 0; i < (posts||[]).length; i++){
      var p = posts[i]; if (!p || !p.id) continue;
      if (p.media && (p.media.uploadId || p.media.kind)) { var u1 = '/btx/voom/media/' + encodeURIComponent(p.id); if (!seen[u1]) { seen[u1] = 1; out.push([u1, p.media.name || 'video', Number(p.media.size) || 0]); } }
      var fs = p.files || [];
      for (var k = 0; k < fs.length; k++){ if (!fs[k]) continue; var u2 = '/btx/voom/media/' + encodeURIComponent(p.id) + '/' + k; if (!seen[u2]) { seen[u2] = 1; out.push([u2, fs[k].name || ('file' + k), Number(fs[k].size) || 0]); } }
    }
    return out;
  }
  function fmtMB(b){ return Math.round((b || 0) / 1048576); }
  async function downloadAll(prog){
    if (!window.caches) throw new Error('\u3053\u306E\u7AEF\u672B\u306F\u30AD\u30E3\u30C3\u30B7\u30E5\u4FDD\u5B58\u306B\u5BFE\u5FDC\u3057\u3066\u3044\u306A\u3044');
    var c = await caches.open(CNAME);
    var r = await fetch('/btx/voom/posts', { cache: 'no-store' });
    var d = await r.json();
    var posts = Array.isArray(d) ? d : ((d && d.posts) || (d && d.data) || []);
    var items = mediaUrls(posts);
    if (!items.length){ prog('\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3059\u308B\u52D5\u753B\u30FB\u30D5\u30A1\u30A4\u30EB\u304C\u306A\u304B\u3063\u305F\u3088'); return; }
    var done = 0, bytes = 0, fails = 0;
    var reg = []; try { reg = JSON.parse(localStorage.getItem('btx_voom_dl_set') || '[]'); } catch(eR0) {} if (!Array.isArray(reg)) reg = [];
    for (var i = 0; i < items.length; i++){
      var u = items[i][0];
      var ukey = u; try { ukey = new URL(u, location.origin).pathname; } catch(eU0) {}
      var has = null; try { has = (await c.match(ukey)) || (await c.match(u)); } catch(e){}
      if (has && !(Number(has.headers.get('content-length')) > 0)) { try { var _hb = await has.clone().arrayBuffer(); if (!_hb.byteLength) has = null; } catch(eH){ has = null; } }
      if (has) { reg.push(ukey); try { localStorage.setItem('btx_voom_dl_set', JSON.stringify(reg)); } catch(eR1) {} done++; bytes += items[i][2]; prog(done + '/' + items.length + ' \u304A\u308F\u308A(\u8A08' + fmtMB(bytes) + 'MB)'); continue; }
      try {
        var rr = await fetch(u, { cache: 'no-store' });
        if (rr.ok && rr.status === 200) { await c.put(ukey, rr.clone()); reg.push(ukey); try { localStorage.setItem('btx_voom_dl_set', JSON.stringify(reg)); } catch(eR2) {} bytes += Number(rr.headers.get('content-length')) || items[i][2] || 0; }
        else { fails++; try { fetch('/btx/log', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ where:'dlAll', msg:'HTTP ' + rr.status + ' ' + u }) }).catch(function(){}); } catch(eL){} }
        done++;
      } catch(e) { fails++; done++; try { fetch('/btx/log', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ where:'dlAll', msg:'ERR ' + String(e && e.message || e).slice(0,80) + ' ' + u }) }).catch(function(){}); } catch(eL){} }
      prog(done + '/' + items.length + ' \u304A\u308F\u308A\u2026(\u8A08' + fmtMB(bytes) + 'MB)');
    }
    try { localStorage.setItem(DLKEY, JSON.stringify({ at: Date.now(), n: items.length, mb: fmtMB(bytes) })); } catch(e){}
    prog('\u5B8C\u4E86! ' + done + '/' + items.length + '(\u8A08' + fmtMB(bytes) + 'MB)' + (fails ? '\u30FB\u3046\u3061' + fails + '\u3053\u306F\u30B5\u30FC\u30D0\u30FC\u306B\u30C7\u30FC\u30BF\u304C\u306A\u304F\u3066\u30B9\u30AD\u30C3\u30D7\u3057\u305F' : '') + '\\
\u6B21\u304B\u3089\u52D5\u753B\u306F\u307B\u307C\u901A\u4FE1\u306A\u3057\u3067\u5373\u518D\u751F\u3067\u304D\u308B!');
  }
  async function syncNew(){
    if (!window.caches) return;
    try {
      var c2 = await caches.open(CNAME);
      var r2 = await fetch('/btx/voom/posts', { cache: 'no-store' });
      var d2 = await r2.json();
      var posts2 = Array.isArray(d2) ? d2 : ((d2 && d2.posts) || (d2 && d2.data) || []);
      var items2 = mediaUrls(posts2);
      var reg2 = []; try { reg2 = JSON.parse(localStorage.getItem('btx_voom_dl_set') || '[]'); } catch(eR3) {} if (!Array.isArray(reg2)) reg2 = [];
      var added = 0;
      for (var i2 = 0; i2 < items2.length; i2++){
        var uk2 = items2[i2][0];
        if (reg2.indexOf(uk2) >= 0) continue;
        var has2 = null; try { has2 = await c2.match(uk2); } catch(e3) {}
        if (has2) { reg2.push(uk2); continue; }
        try {
          var rr2 = await fetch(uk2, { cache: 'no-store' });
          if (rr2.ok && rr2.status === 200){ await c2.put(uk2, new Response(await rr2.clone().arrayBuffer(), { status: 200, headers: { 'content-type': rr2.headers.get('content-type') || 'video/mp4', 'cache-control': 'public, max-age=31536000' } })); reg2.push(uk2); added++; }
          else { reg2.push(uk2); }  /* \u7121\u3044\u3082\u306E\u306F\u899A\u3048\u30662\u5EA6\u3068\u53E9\u304B\u306A\u3044 */
        } catch(e4) {}
      }
      try { localStorage.setItem('btx_voom_dl_set', JSON.stringify(reg2)); } catch(eR5) {}
      if (added && typeof toast === 'function') toast('\u65B0\u3057\u3044\u52D5\u753B\u3092' + added + '\u672C\u3064\u3044\u304B\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3057\u305F\u3088');
    } catch(e5) {}
  }
  try { window.__btxVoomSyncNew = syncNew; } catch(eX0) {}
  /* Voom\u3092\u958B\u3044\u3066\u308B\u9593\u30011\u5206\u3054\u3068\u306B\u65B0\u3057\u3044\u52D5\u753B\u3060\u3051\u30C1\u30A7\u30C3\u30AF */
  setTimeout(function(){ try { var v0 = document.querySelector('.btx-voom'); if (v0 && v0.style.display === 'block') syncNew(); } catch(e6) {} }, 6000);
  setInterval(function(){ try { var v1 = document.querySelector('.btx-voom'); if (v1 && v1.style.display === 'block') syncNew(); } catch(e7) {} }, 60000);

  async function fillDlList(box){
    try {
      var c = await caches.open(CNAME);
      var keys = await c.keys();
      var list = box.querySelector('#btxDlList');
      if (!list) return;
      list.innerHTML = '';
      for (var i = 0; i < keys.length; i++){
        (function(req){
          var ix = req.url.indexOf('/btx/voom/media/');
          if (ix < 0) return;
          var tail = decodeURIComponent(req.url.slice(ix + 16));
          var a = document.createElement('a');
          a.href = req.url;
          a.download = 'voom_' + tail.replace(/[^a-zA-Z0-9_-]/g, '_') + '.mp4';
          a.textContent = '\u2193 \u7AEF\u672B\u306B\u4FDD\u5B58: ' + tail;
          box.querySelector('#btxDlList').appendChild(a);
        })(keys[i]);
      }
    } catch(e){}
  }
  async function friendList(){
    var my = myId(); if (!my) return [];
    var fr = await fetch('/tables/friendships', { cache: 'no-store' }).then(function(r){ return r.json(); }).catch(function(){ return []; });
    var rows = Array.isArray(fr) ? fr : ((fr && fr.data) || []);
    var us = await fetch('/tables/users', { cache: 'no-store' }).then(function(r){ return r.json(); }).catch(function(){ return []; });
    var users = Array.isArray(us) ? us : ((us && us.data) || (us && us.users) || []);
    var names = {};
    for (var i = 0; i < users.length; i++){ if (users[i] && users[i].id) names[String(users[i].id)] = String(users[i].display_name || users[i].username || users[i].name || users[i].id); }
    var out = [];
    for (var j = 0; j < rows.length; j++){
      var r2 = rows[j]; if (!r2 || !r2.id) continue;
      var other = '';
      if (String(r2.user_id) === String(my)) other = String(r2.friend_id || '');
      else if (String(r2.friend_id) === String(my)) other = String(r2.user_id || '');
      if (!other) continue;
      out.push({ rid: String(r2.id), uid: other, name: names[other] || other });
    }
    return out;
  }
  function renderFriends(box){
    var list = box.querySelector('#btxFrList');
    if (!list) return;
    list.textContent = '\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026';
    friendList().then(function(fs){
      if (!fs.length){ list.textContent = '\u3068\u3082\u3060\u3061\u306F0\u4EBA\u306E\u3088\u3046(\u307E\u305F\u306F\u8AAD\u307F\u53D6\u308C\u306A\u304B\u3063\u305F)'; return; }
      list.innerHTML = '';
      for (var i = 0; i < fs.length; i++){
        (function(row){
          var d = document.createElement('div'); d.className = 'btx-fr-row';
          var n = document.createElement('span'); n.textContent = row.name;
          var b = document.createElement('button'); b.type = 'button'; b.textContent = '\u304D\u308B';
          b.addEventListener('click', async function(){
            if (!confirm('\u3068\u3082\u3060\u3061\u3092\u304D\u308B: ' + row.name + '\\
\u672C\u5F53\u306B\u3088\u3044? \u304D\u308B\u3068\u304A\u305F\u304C\u3044\u306E\u30EA\u30B9\u30C8\u304B\u3089\u6D88\u3048\u308B\u3088')) return;
            try {
              var r = await fetch('/tables/friendships/' + encodeURIComponent(row.rid), { method: 'DELETE' });
              if (!r.ok) throw new Error('HTTP ' + r.status);
              try { if (typeof toast === 'function') toast(row.name + ' \u3068 \u3068\u3082\u3060\u3061\u3092\u304D\u3063\u305F'); else alert(row.name + ' \u3068 \u3068\u3082\u3060\u3061\u3092\u304D\u3063\u305F'); } catch(e){}
              renderFriends(box);
            } catch(e){ alert('\u304D\u308C\u306A\u304B\u3063\u305F: ' + (e.message || e)); }
          });
          d.appendChild(n); d.appendChild(b); list.appendChild(d);
        })(fs[i]);
      }
    }).catch(function(){ list.textContent = '\u3068\u3082\u3060\u3061\u30EA\u30B9\u30C8\u3092\u8AAD\u3081\u306A\u304B\u3063\u305F'; });
  }
  function openSettings(){
    if (document.getElementById('btxSetOv')) return;
    var ov = document.createElement('div'); ov.id = 'btxSetOv';
    var dl = null; try { dl = JSON.parse(localStorage.getItem(DLKEY) || 'null'); } catch(e){}
    var dlInfo = dl ? ('\u524D\u56DE: ' + dl.n + '\u672C\u30FB\u8A08' + dl.mb + 'MB') : '\u307E\u3060\u4F55\u3082\u305F\u3081\u3066\u306A\u3044';
    ov.innerHTML = '<div class="btx-set-card" role="dialog" aria-label="\u8A2D\u5B9A">' +
      '<h3>\u8A2D\u5B9A</h3>' +
      '<div class="btx-set-sec"><div class="btx-set-t">Voom\u306E\u52D5\u753B\u3092\u5168\u90E8\u305F\u3081\u308B</div>' +
      '<div class="btx-set-d">\u5168\u90E8\u306E\u52D5\u753B\u3092\u7AEF\u672B\u306B\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3059\u308B\u3068\u3001\u3042\u3068\u304B\u3089\u306F\u901A\u4FE1\u306A\u3057\u3067\u5373\u518D\u751F\u3067\u304D\u308B\u3088\u3002\u901A\u4FE1\u91CF\u304C\u5927\u304D\u304F\u306A\u308B\u304B\u3089Wi-Fi\u3092\u3059\u3059\u3081\u3002(' + dlInfo + ')</div>' +
      '<button type="button" id="btxDlAll">\u5168\u90E8\u306EVoom\u30C7\u30FC\u30BF\u3092\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9</button>' +
      '<button type="button" id="btxDlClear" class="btx-gray">\u305F\u3081\u305F\u30C7\u30FC\u30BF\u3092\u6D88\u3059</button>' +
      '<div class="btx-prog" id="btxDlProg"></div>' +
      '<div id="btxDlList"></div></div>' +
      '<div class="btx-set-sec"><div class="btx-set-t">\u52D5\u753B\u306E\u5148\u8AAD\u307F</div>' +
      '<div class="btx-set-d">\u898B\u3048\u3066\u3044\u308B\u52D5\u753B\u3092\u307E\u308B\u3054\u3068\u5148\u306B\u8AAD\u307F\u8FBC\u3080\u3002\u6B62\u307E\u308A\u306B\u304F\u304F\u306A\u308B\u304B\u308F\u308A\u306B\u901A\u4FE1\u91CF\u304C\u5897\u3048\u308B\u3002</div>' +
      '<button type="button" id="btxPreTgl">\u5148\u8AAD\u307F: ' + (preOn() ? '\u30AA\u30F3' : '\u30AA\u30D5') + '</button></div>' +
      '<div class="btx-set-sec"><div class="btx-set-t">\u3068\u3082\u3060\u3061</div>' +
      '<div class="btx-set-d">\u3068\u3082\u3060\u3061\u3092\u304D\u308C\u308B\u3002\u304D\u308B\u3068\u304A\u305F\u304C\u3044\u306E\u30EA\u30B9\u30C8\u304B\u3089\u6D88\u3048\u308B\u3088\u3002</div>' +
      '<div id="btxFrList"></div></div>' +
      '<div class="btx-set-sec"><div class="btx-set-t">\u30ED\u30B0\u30A4\u30F3</div>' +
      '<button type="button" id="btxPinGo" class="btx-gray">PIN\u3092\u8A2D\u5B9A\u30FB\u5909\u66F4</button></div>' +
      '<div class="btx-set-sec" style="text-align:right"><button type="button" id="btxSetX" class="btx-gray">\u9589\u3058\u308B</button></div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function(e){ if (e.target === ov) ov.remove(); });
    ov.querySelector('#btxSetX').addEventListener('click', function(){ ov.remove(); });
    ov.querySelector('#btxDlAll').addEventListener('click', async function(){
      var b = this; b.disabled = true; b.textContent = '\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u4E2D\u2026';
      var prog = ov.querySelector('#btxDlProg');
      var wrap = ov.querySelector('#btxDlBarWrap');
      if (!wrap){ wrap = document.createElement('div'); wrap.id = 'btxDlBarWrap'; wrap.innerHTML = '<div id="btxDlBarFill"></div><span id="btxDlBarPct"></span>'; prog.parentNode.insertBefore(wrap, prog); }
      var fill = wrap.querySelector('#btxDlBarFill'), pct = wrap.querySelector('#btxDlBarPct');
      fill.style.width = '0%'; pct.textContent = '0%';
      try { await downloadAll(function(t){
        prog.textContent = t;
        var m2 = String(t).match(/(\\d+)\\s*\\/\\s*(\\d+)/);
        if (m2){ var pc = Math.min(100, Math.round(Number(m2[1]) * 100 / Number(m2[2]))); fill.style.width = pc + '%'; pct.textContent = pc + '%'; }
      }); fill.style.width = '100%'; pct.textContent = '100%'; } catch(e){ prog.textContent = '\u5931\u6557\u3057\u305F: ' + (e.message || e); }
      b.disabled = false; b.textContent = '\u5168\u90E8\u306EVoom\u30C7\u30FC\u30BF\u3092\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9';
      fillDlList(ov);
    });
    ov.querySelector('#btxDlClear').addEventListener('click', async function(){
      if (!confirm('\u305F\u3081\u305F\u52D5\u753B\u30C7\u30FC\u30BF\u3092\u6D88\u3059?')) return;
      try { await caches.delete(CNAME); } catch(e){}
      try { localStorage.removeItem(DLKEY); } catch(e){}
      try { if (typeof toast === 'function') toast('\u6D88\u3057\u305F\u3088'); else alert('\u6D88\u3057\u305F\u3088'); } catch(e){}
      var l = ov.querySelector('#btxDlList'); if (l) l.innerHTML = '';
      var p = ov.querySelector('#btxDlProg'); if (p) p.textContent = '';
    });
    ov.querySelector('#btxPreTgl').addEventListener('click', function(){
      var on = !preOn();
      try { localStorage.setItem(PREKEY, on ? '1' : '0'); } catch(e){}
      this.textContent = '\u5148\u8AAD\u307F: ' + (on ? '\u30AA\u30F3' : '\u30AA\u30D5');
      var vb = document.getElementById('btx-voom-pre'); if (vb) vb.textContent = on ? '\u5148\u8AAD\u307F:\u30AA\u30F3' : '\u5148\u8AAD\u307F:\u30AA\u30D5';
    });
    ov.querySelector('#btxPinGo').addEventListener('click', function(){
      ov.remove();
      var b = document.getElementById('btxPinSetBtn');
      if (b) b.click();
      else { try { if (typeof toast === 'function') toast('\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB\u753B\u9762\u3092\u958B\u3044\u3066\u304B\u3089\u62BC\u3057\u3066\u306D'); else alert('\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB\u753B\u9762\u3092\u958B\u3044\u3066\u304B\u3089\u62BC\u3057\u3066\u306D'); } catch(e){} }
    });
    renderFriends(ov);
    fillDlList(ov);
  }
  function wireBtn(){
    try {
      var hd = document.querySelector('.btx-voom-head'); if (!hd) return;
      if (document.getElementById('btx-settings-btn')) return;
      var b = document.createElement('button');
      b.id = 'btx-settings-btn'; b.type = 'button'; b.className = 'btx-iconbtn'; b.style.fontSize = '12px'; b.textContent = '\u8A2D\u5B9A';
      b.addEventListener('click', function(e){ e.preventDefault(); openSettings(); });
      hd.insertBefore(b, hd.firstChild);
    } catch(e){}
  }
  setInterval(wireBtn, 1000); wireBtn();
  /* \u305F\u3081\u305F\u52D5\u753B\u306F\u81EA\u52D5\u3067\u30AD\u30E3\u30C3\u30B7\u30E5\u304B\u3089\u518D\u751F\u306B\u5DEE\u3057\u66FF\u3048\u308B(\u898B\u3048\u3066\u306A\u3044\u30FB\u307E\u3060\u8AAD\u3081\u3066\u306A\u3044\u52D5\u753B\u3060\u3051) */
  setInterval(function(){
    try {
      if (!window.caches) return;
      var vs = document.querySelectorAll('video');
      for (var i = 0; i < vs.length; i++){
        (function(v){
          if (!v || v.__btxSw) return;
          var u = (v.currentSrc || v.src || '').split('#')[0];
          if (u.indexOf('/btx/voom/media/') < 0) return;
          var r = v.getBoundingClientRect();
          var vis = r.bottom > 0 && r.top < window.innerHeight;
          if (vis && v.readyState > 2) { v.__btxSw = 1; return; }
          caches.open(CNAME).then(function(c){ var uk3 = u; try { uk3 = new URL(u, location.origin).pathname; } catch(eU1) {} return c.match(uk3).then(function(h){ return h || c.match(u); }); }).then(function(hit){
            if (!hit || v.__btxSw) return;
            v.__btxSw = 1;
            return hit.blob();
          }).then(function(bl){
            if (!bl) return;
            var t = v.currentTime || 0, wp = !v.paused;
            v.src = URL.createObjectURL(bl); v.load();
            v.addEventListener('loadedmetadata', function once(){
              v.removeEventListener('loadedmetadata', once);
              try { if (t > 0.2) v.currentTime = t; } catch(e){}
              if (wp) { try { v.play(); } catch(e){} }
            });
          }).catch(function(){});
        })(vs[i]);
      }
    } catch(e){}
  }, 2000);
})();




`;
var CLIENT_CSS = '/* BlueTalk \u2014 Voom\u30FB\u30E2\u30FC\u30C0\u30EB\u30FB\u30C0\u30FC\u30AF\u5BFE\u5FDC(\u672C\u4F53\u30C6\u30FC\u30DE\u306B\u8FFD\u5F93) */\n.btx-voom{position:fixed;inset:0;z-index:99999;background:var(--btx-bg,#fff);color:var(--btx-text,#17202e);display:flex;flex-direction:column;font-size:15px;line-height:1.7}\n.btx-voom-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--btx-line,#e3e8f0);flex:none}\n.btx-voom-title{font-weight:800;font-size:17px}\n.btx-iconbtn{margin-left:auto;border:0;background:transparent;font-size:17px;cursor:pointer;color:inherit;padding:6px 10px}\n.btx-voom-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:14px 16px 90px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y}\n.btx-composer{border:1px solid var(--btx-line,#e3e8f0);border-radius:14px;padding:12px;background:var(--btx-panel,#f7f9fc);margin-bottom:16px}\n.btx-composer textarea{width:100%;border:1px solid var(--btx-line,#e3e8f0);border-radius:10px;padding:8px 10px;font:inherit;resize:vertical;background:var(--btx-input,#fff);color:inherit}\n.btx-composer-row{display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap}\n.btx-chipbtn{border:1px solid var(--btx-line,#e3e8f0);border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer;background:var(--btx-input,#fff);color:inherit}\n.btx-btn{border:0;border-radius:10px;padding:8px 18px;font-weight:700;font:inherit;cursor:pointer;background:#06c755;color:#fff}\n.btx-btn:disabled{opacity:.6}\n.btx-fname{font-size:12px;color:var(--btx-muted,#7a8699);max-width:30%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.btx-feed{display:flex;flex-direction:column;gap:14px}\n.btx-post{border:1px solid var(--btx-line,#e3e8f0);border-radius:14px;padding:14px;background:var(--btx-panel,#fff)}\n.btx-post-head{display:flex;align-items:center;gap:8px}\n.btx-badge{background:#06c755;color:#fff;font-size:10px;font-weight:800;border-radius:6px;padding:1px 6px}\n.btx-when{margin-left:auto;font-size:11px;color:var(--btx-muted,#7a8699)}\n.btx-post-text{margin:6px 0;white-space:pre-wrap;word-break:break-word}\n.btx-media{width:100%;max-height:420px;object-fit:contain;border-radius:10px;margin:8px 0;background:var(--btx-input,#f0f2f5)}\n.btx-filecard{display:block;margin:8px 0;padding:10px 14px;border:1px solid var(--btx-line,#e3e8f0);border-radius:10px;text-decoration:none;color:inherit;background:var(--btx-input,#f7f9fc);word-break:break-all}\n.btx-post-row{display:flex;gap:14px;align-items:center;margin-top:8px}\n.btx-like{border:0;background:transparent;font:inherit;cursor:pointer;color:var(--btx-muted,#7a8699);padding:4px 6px}\n.btx-like.on{color:#e8365d;font-weight:800}\n.btx-dl{color:#06c755;text-decoration:none;font-weight:700;font-size:13px}\n.btx-comments{margin-top:8px;border-top:1px dashed var(--btx-line,#e3e8f0);padding-top:8px}\n.btx-comment{font-size:13px;margin:4px 0;word-break:break-word}\n.btx-comment b{margin-right:6px}\n.btx-crow{display:flex;gap:8px;margin-top:6px}\n.btx-cinput{flex:1;border:1px solid var(--btx-line,#e3e8f0);border-radius:8px;padding:6px 10px;font:inherit;background:var(--btx-input,#fff);color:inherit}\n.btx-cbtn{border:0;border-radius:8px;padding:6px 14px;background:var(--btx-line2,#dfe5ee);color:#17202e;font:inherit;font-weight:700;cursor:pointer}\n.btx-empty{text-align:center;color:var(--btx-muted,#7a8699);padding:40px 0}\n/* \u66F4\u65B0\u30E2\u30FC\u30C0\u30EB */\n.btx-modal-wrap{position:fixed;inset:0;z-index:2147482500;background:rgba(4,8,18,.6);display:flex;align-items:center;justify-content:center;padding:20px}\n.btx-modal{background:var(--btx-bg,#fff);color:var(--btx-text,#17202e);border-radius:18px;max-width:400px;width:100%;padding:22px;box-shadow:0 18px 60px rgba(0,0,0,.4)}\n.btx-modal-eyebrow{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#06c755;font-weight:800;margin-bottom:6px}\n.btx-modal-title{font-size:20px;font-weight:800;margin-bottom:10px}\n.btx-notes{margin:0 0 16px;padding-left:20px;font-size:14px}\n.btx-notes li{margin:4px 0}\n/* \u30CA\u30D3\u306E Voom \u30DC\u30BF\u30F3(\u672C\u4F53\u306E .nav-item \u306B\u5408\u6D41\u3055\u305B\u308B) */\n#btx-nav-voom{cursor:pointer}\n/* ===== \u30C0\u30FC\u30AF\u30E2\u30FC\u30C9(\u672C\u4F53\u306E data-bt-theme \u306B\u8FFD\u5F93) ===== */\nhtml[data-bt-theme="dark"] .btx-voom{--btx-bg:#0b1220;--btx-panel:#121c30;--btx-line:#26334d;--btx-line2:#3a4a6b;--btx-text:#e9eef7;--btx-muted:#93a0b8;--btx-input:#0e1728}\nhtml[data-bt-theme="dark"] .btx-modal{--btx-bg:#121c30;--btx-panel:#121c30;--btx-line:#26334d;--btx-text:#e9eef7;--btx-muted:#93a0b8;--btx-input:#0e1728}\n/* \u672C\u4F53\u5074\u3067\u307E\u3060\u767D\u304F\u6B8B\u308A\u304C\u3061\u306A\u90E8\u54C1\u306E\u88DC\u5B8C */\nhtml[data-bt-theme="dark"] .btx-cbtn{background:#26334d;color:#e9eef7}\nhtml[data-bt-theme="dark"] .btx-chipbtn,html[data-bt-theme="dark"] .btx-filecard,html[data-bt-theme="dark"] .btx-composer{background:#121c30;border-color:#26334d}\n/* ===== \u5E83\u544A\u30AB\u30FC\u30C9(\u5B9F\u5728\u30B5\u30FC\u30D3\u30B9\u306E\u307F\u30FB\u30E9\u30D9\u30EB\u5FC5\u9808) ===== */\n.btx-ad{padding:0;overflow:hidden}\n.btx-ad-bannerwrap{position:relative}\n.btx-ad-banner{display:block;width:100%;height:auto;aspect-ratio:3/1;object-fit:cover}\n.btx-ad-badge-onimg{position:absolute;top:10px;right:10px}\n.btx-ad-hero{display:flex;align-items:center;gap:12px;padding:14px 16px}\n.btx-ad-emoji{font-size:30px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.25))}\n.btx-ad-titles{display:flex;align-items:center;gap:8px}\n.btx-ad-titles b{font-size:16px;color:#fff}\n.btx-ad-badge{background:rgba(255,255,255,.92);color:#1a1205;font-size:10px;font-weight:800;border-radius:6px;padding:1px 6px}\n.btx-ad .btx-ad-text{padding:12px 16px 0;font-size:13.5px;color:var(--btx-text,#17202e);margin:0}\n.btx-cta{display:inline-block;margin:10px 16px 14px;padding:8px 20px;border-radius:999px;background:#06c755;color:#fff;font-weight:800;text-decoration:none;font-size:13px}\n.btx-addel{border:0;background:transparent;color:#c0392b;font-size:12px;cursor:pointer;padding:4px 0;font:inherit}\n.btx-admin{border:1px dashed var(--btx-line,#e3e8f0);border-radius:12px;padding:10px 12px;margin-bottom:14px;font-size:13px}\n.btx-admin input,.btx-admin textarea{width:100%;border:1px solid var(--btx-line,#e3e8f0);border-radius:8px;padding:6px 10px;font:inherit;background:var(--btx-input,#fff);color:inherit;margin:4px 0}\nhtml[data-bt-theme="dark"] .btx-admin{background:#121c30;border-color:#26334d}\nhtml[data-bt-theme="dark"] .btx-cta{color:#062d17}\n/* \u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u4E2D\u30D0\u30CA\u30FC(\u4F5C\u696D\u4E2D\u306E\u304A\u77E5\u3089\u305B\u3002\u30BF\u30C3\u30D7\u3067\u8A73\u7D30) */\n.btx-upd-banner{position:fixed;top:0;left:0;right:0;z-index:100001;display:flex;align-items:center;gap:8px;justify-content:center;border:0;background:#f5a623;color:#1a1205;font:inherit;font-weight:800;font-size:14px;padding:10px 16px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.25)}\n.btx-banner-dot{width:9px;height:9px;border-radius:50%;background:#1a1205;animation:btx-blink 1s infinite}\n@keyframes btx-blink{0%,100%{opacity:1}50%{opacity:.2}}\n@media (prefers-reduced-motion: reduce){ .btx-banner-dot{animation:none} }\nhtml[data-bt-theme="dark"] .btx-upd-banner{background:#c9820e;color:#fff}\n\n/* \u5E83\u544A\u306E\xD7(\u5168\u30E6\u30FC\u30B6\u30FC\u30FB\u7AEF\u672B\u3054\u3068\u306B\u975E\u8868\u793A)+ \u30C9\u30E9\u30C3\u30B0\u3064\u307E\u307F */\n.btx-ad{position:relative}\n.btx-ad-hero{position:relative}\n.btx-adhide{position:absolute;top:8px;right:8px;z-index:3;width:30px;height:30px;border:0;border-radius:50%;background:rgba(0,0,0,.4);color:#fff;font-size:17px;cursor:pointer;line-height:1}\n.btx-drag{width:46px;height:5px;border-radius:3px;background:rgba(128,140,165,.45);margin:8px auto 0}\n\n/* v3.31.0: \u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC(\u72EC\u7ACB\u30AA\u30FC\u30D0\u30FC\u30EC\u30A4)\u3002flex\u5B50\u306Bmin-height:0\u304C\u7121\u3044\u3068\u30B9\u30AF\u30ED\u30FC\u30EB\u3057\u306A\u3044 */\n.btx-admin-overlay{position:fixed;inset:0;z-index:2147482500;background:var(--btx-bg,#fff);color:var(--btx-text,#17202e);display:none;flex-direction:column;font-size:15px}\n.btx-admin-overlay.show{display:flex}\n.btx-admin-body{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;padding:14px 16px 60px}\n.btx-admin{display:flex;flex-direction:column;gap:8px}\n\n/* v3.32.0: Voom = YouTube\u30B7\u30E7\u30FC\u30C8\u98A8(\u5168\u753B\u9762\u30FB\u7E26\u30B9\u30EF\u30A4\u30D7\u30FB\u9752) */\nhtml body .btx-voom{position:fixed;inset:0;z-index:99999;background:#05070d;color:#fff;overflow:hidden;display:block;font-size:15px;line-height:1.6}\nhtml body .btx-voom-head{position:absolute;top:0;left:0;right:0;z-index:6;display:flex;align-items:center;gap:8px;padding:12px 14px;background:linear-gradient(180deg,rgba(0,0,0,.6),rgba(0,0,0,0));pointer-events:none;border:0}\nhtml body .btx-voom-head>*{pointer-events:auto}\nhtml body .btx-voom-title{font-weight:800;font-size:18px;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.6);margin-right:auto}\nhtml body .btx-iconbtn{border:0;background:rgba(20,24,34,.62);color:#fff;font-size:14px;cursor:pointer;padding:8px 12px;border-radius:999px;line-height:1;margin-left:0}\nhtml body .btx-voom-body{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;scroll-snap-type:y mandatory;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;padding:0;scrollbar-width:none}\nhtml body .btx-voom-body::-webkit-scrollbar{width:0;height:0;display:none}\nhtml body .btx-feed{display:flex;flex-direction:column;min-height:100%;gap:0}\nhtml body .btx-short{position:relative;flex:0 0 auto;height:100dvh;min-height:100dvh;width:100%;scroll-snap-align:start;scroll-snap-stop:always;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#05070d;border:0;border-radius:0;padding:0}\nhtml body .btx-short-media{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;border-radius:0;margin:0}\nhtml body .btx-short-ov{position:absolute;left:0;right:72px;bottom:24px;z-index:3;padding:18px 16px 20px;background:linear-gradient(0deg,rgba(0,0,0,.8),rgba(0,0,0,.28) 62%,rgba(0,0,0,0));pointer-events:none}\nhtml body .btx-short-author{font-weight:800;font-size:16px;display:flex;align-items:center;gap:8px;color:#fff}\nhtml body .btx-short-text{margin-top:6px;font-size:14px;white-space:pre-wrap;word-break:break-word;color:#eaf0fa;max-height:5.4em;overflow:hidden}\nhtml body .btx-short-rail{position:absolute;right:10px;bottom:30px;z-index:4;display:flex;flex-direction:column;gap:14px;align-items:center}\nhtml body .btx-railbtn{width:48px;height:48px;border-radius:50%;border:0;background:rgba(22,26,36,.66);color:#fff;font-size:17px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-decoration:none;cursor:pointer;backdrop-filter:blur(4px)}\nhtml body .btx-railbtn span{font-size:10px;line-height:1.2;margin-top:1px}\nhtml body .btx-railbtn.on{color:#4f9cff}\nhtml body .btx-short-file{position:relative;z-index:2;padding:16px 18px;border-radius:14px;background:rgba(22,26,36,.85);color:#fff}\nhtml body .btx-short-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#c9d4e6;text-align:center}\nhtml body .btx-sheet{position:absolute;inset:0;z-index:8;display:none;background:rgba(0,0,0,.55)}\nhtml body .btx-sheet.show{display:block}\nhtml body .btx-sheet-inner{position:absolute;left:0;right:0;bottom:0;background:#121c30;border-radius:18px 18px 0 0;padding:16px 16px 26px;display:flex;flex-direction:column;gap:10px;box-shadow:0 -8px 30px rgba(0,0,0,.5)}\nhtml body .btx-sheet-inner textarea{width:100%;border:1px solid #26334d;border-radius:12px;padding:10px 12px;font:inherit;resize:vertical;background:#0e1728;color:#fff}\nhtml body .btx-btn{background:#1877f2;color:#fff;border-radius:10px}\nhtml body .btx-badge{background:#1877f2;color:#fff}\nhtml body .btx-admin-overlay{background:#0b1220;color:#e9eef7}\n\n/* v3.34.0: \u30B3\u30E1\u30F3\u30C8\u30B7\u30FC\u30C8\u30FB\u78BA\u8A8D\u30C0\u30A4\u30A2\u30ED\u30B0 */\nhtml body .btx-csheet{position:absolute;inset:0;z-index:9;display:none;background:rgba(0,0,0,.55)}\nhtml body .btx-csheet.show{display:block}\nhtml body .btx-csheet-inner{position:absolute;left:0;right:0;bottom:0;max-height:72%;display:flex;flex-direction:column;background:#121c30;border-radius:18px 18px 0 0;padding:12px 14px 20px}\nhtml body .btx-csheet-head{display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid #26334d;color:#fff}\nhtml body .btx-csheet-x{border:0;background:transparent;color:#fff;font-size:16px;cursor:pointer;padding:4px 8px}\nhtml body .btx-csheet-list{flex:1 1 auto;min-height:60px;max-height:46vh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:8px 0}\nhtml body .btx-csheet-empty{color:#93a0b8;font-size:13px;padding:14px 4px}\nhtml body .btx-cmt-item{display:flex;gap:8px;align-items:flex-start;padding:6px 4px;color:#e9eef7;font-size:14px;border-bottom:1px solid rgba(255,255,255,.05)}\nhtml body .btx-cmt-item b{color:#7fb2ff;font-size:13px;flex:none;max-width:34%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\nhtml body .btx-cmt-item span{flex:1 1 auto;word-break:break-word}\nhtml body .btx-csheet-row{display:flex;gap:8px;align-items:center;padding-top:10px;border-top:1px solid #26334d}\nhtml body .btx-csheet-row input{flex:1 1 auto;border:1px solid #26334d;border-radius:10px;padding:9px 11px;background:#0e1728;color:#fff;font:inherit}\nhtml body .btx-confirm{position:fixed;inset:0;z-index:100001;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.6)}\nhtml body .btx-confirm.show{display:flex}\nhtml body .btx-confirm-box{background:#121c30;color:#e9eef7;border-radius:16px;padding:18px 18px 14px;width:min(86vw,340px);box-shadow:0 10px 40px rgba(0,0,0,.6)}\nhtml body .btx-confirm-msg{font-size:15px;line-height:1.6;margin-bottom:14px}\nhtml body .btx-confirm-row{display:flex;gap:8px;justify-content:flex-end}\nhtml body .btx-confirm-no{border:0;border-radius:10px;padding:9px 16px;background:#33465e;color:#fff;font:inherit;cursor:pointer}\nhtml body .btx-confirm-yes{border:0;border-radius:10px;padding:9px 18px;background:#1877f2;color:#fff;font:inherit;font-weight:700;cursor:pointer}\n\n/* v3.34.0: Voom\u30B3\u30E1\u30F3\u30C8 / \u9001\u4FE1\u53D6\u6D88 / \u7BA1\u7406\u8005\u30EA\u30F3\u30AF */\nhtml body .btx-cmt-sheet{position:absolute;inset:0;z-index:9;display:none;background:rgba(0,0,0,.55)}\nhtml body .btx-cmt-sheet.show{display:block}\nhtml body .btx-cmt-inner{position:absolute;left:0;right:0;bottom:0;max-height:74%;background:#121c30;color:#e9eef7;border-radius:18px 18px 0 0;padding:14px 14px 20px;display:flex;flex-direction:column;gap:8px}\nhtml body .btx-cmt-list{flex:1 1 auto;min-height:0;max-height:44vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px}\nhtml body .btx-cmt-row{background:#0e1728;border-radius:10px;padding:8px 10px;font-size:13px}\nhtml body .btx-cmt-row b{color:#4f9cff;margin-right:6px}\nhtml body .btx-cmt-bar{display:flex;gap:8px;align-items:center}\nhtml body .btx-cmt-bar input{flex:1;min-width:0;background:#0e1728;border:1px solid #26334d;color:#fff;border-radius:10px;padding:9px 11px;font-size:15px}\n.btx-unsend{position:fixed;inset:0;z-index:100002;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55)}\n.btx-unsend.show{display:flex}\n.btx-unsend-box{background:#121c30;color:#e9eef7;border-radius:16px;padding:18px;max-width:330px;text-align:center;display:flex;flex-direction:column;gap:10px}\n.btx-unsend-row{display:flex;gap:10px;justify-content:center}\n.btx-danger{background:#e0524a;color:#fff;border:0;border-radius:10px;padding:9px 18px;font:inherit;cursor:pointer}\n.btx-cancel{background:#33465e;color:#fff;border:0;border-radius:10px;padding:9px 18px;font:inherit;cursor:pointer}\n.btx-admin-link{display:block;text-align:center;background:#1877f2;color:#fff;text-decoration:none;border-radius:10px;padding:10px 12px;font-weight:700}\n\n/* v3.35.0: \u8907\u6570\u30D5\u30A1\u30A4\u30EB(\u5F79\u5272\u3064\u304D) + \u30B5\u30E0\u30CD\u80CC\u666F + \u914D\u5E03\u7269 + \u30BF\u30A4\u30D7\u30E9\u30A4\u30BF\u30FC */\n.btx-filelist{display:flex;flex-direction:column;gap:6px;margin:6px 0}\n.btx-fileitem{display:flex;align-items:center;gap:8px;background:#0e1728;border:1px solid #26334d;border-radius:10px;padding:6px 8px;color:#e9eef7;font-size:13px}\n.btx-fname2{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.btx-fileitem select{background:#132033;color:#fff;border:1px solid #2f4463;border-radius:8px;padding:5px 7px;font-size:13px}\n.btx-fitem-x{background:#33465e;color:#fff;border:0;border-radius:8px;padding:5px 9px;cursor:pointer}\nhtml body .btx-short-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(14px) brightness(.5);transform:scale(1.1);z-index:1}\nhtml body .btx-short-media{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:transparent;z-index:2}\nhtml body .btx-short-ov{z-index:4}\nhtml body .btx-short-rail{z-index:5}\nhtml body .btx-short-dist{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;pointer-events:auto}\nhtml body .btx-distbtn{background:#1877f2;color:#fff;text-decoration:none;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\nhtml body .btx-short-text.btx-typing::after{content:"|";margin-left:2px;animation:btxBlink .7s steps(1) infinite;color:#4f9cff}\n@keyframes btxBlink{50%{opacity:0}}\n\n/* v3.35.1: Voom\u30EC\u30FC\u30EB\u30DC\u30BF\u30F3\u306E\u53EF\u8AAD\u6027(\u30B3\u30E1\u30F3\u30C8\u6587\u5B57\u304C\u6F70\u308C\u3066\u8AAD\u3081\u306A\u3044\u554F\u984C\u306E\u4FEE\u6B63) + \u30DE\u30A4\u30DA\u30FC\u30B8\u306E\u7BA1\u7406\u8005\u5165\u53E3 */\nhtml body .btx-short-rail .btx-railbtn{padding:0;box-sizing:border-box;font-size:18px;line-height:1.05;font-weight:600}\nhtml body .btx-short-rail .btx-cbtn{font-size:17px}\nhtml body .btx-short-rail .btx-railbtn span{font-size:11px;margin-top:1px;font-weight:800}\nhtml body .btx-short-rail .btx-dl{font-size:14px;font-weight:800}\nhtml body .btx-admin-entry{display:block;width:100%;margin:10px 0;padding:12px;border:0;border-radius:10px;background:#1877f2;color:#fff;font:inherit;font-weight:800;font-size:14px;cursor:pointer}\n\n/* v3.35.3: \u30B3\u30E1\u30F3\u30C8\u30B7\u30FC\u30C8\u3092\u753B\u9762\u5168\u4F53\u306B\u56FA\u5B9A\u3057\u3066\u78BA\u5B9F\u306B\u8868\u793A(\u8AAD\u307F\u3084\u3059\u3044\u914D\u8272) */\nhtml body .btx-csheet{position:fixed;inset:0;z-index:100002}\nhtml body .btx-csheet-inner{background:#121c30;color:#e9eef7}\nhtml body .btx-csheet-head{display:flex;align-items:center;justify-content:space-between;color:#e9eef7;padding-bottom:6px}\nhtml body .btx-csheet-x{border:0;background:transparent;color:#cfe0ff;font-size:16px;cursor:pointer;padding:4px 8px}\nhtml body .btx-csheet-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:6px 2px}\nhtml body .btx-csheet-row{display:flex;gap:8px;align-items:center;padding-top:8px}\nhtml body .btx-csheet-row input{flex:1;min-width:0;border:1px solid #26334d;background:#0b1220;color:#e9eef7;border-radius:10px;padding:10px 12px;font:inherit}\nhtml body .btx-csheet .btx-btn{background:#1877f2;color:#fff;border:0;border-radius:10px;padding:10px 14px;font-weight:800;cursor:pointer}\nhtml body .btx-cmt-item span{margin-left:6px}\n\n/* v3.38.0: \u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u901A\u77E5\u304C\u6A2A\u5411\u304D(\u9AD8\u3055\u304C\u4F4E\u3044\u753B\u9762)\u3067\u30DC\u30BF\u30F3\u304C\u96A0\u308C\u3066\u6D88\u3048\u308B\u554F\u984C\u3092\u4FEE\u6B63 */\nhtml body .btx-modal-wrap{align-items:center;padding:12px;overflow-y:auto;-webkit-overflow-scrolling:touch}\nhtml body .btx-modal{max-height:calc(100dvh - 24px);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}\n@media (orientation:landscape) and (max-height:560px){\n  html body .btx-modal-wrap{align-items:flex-start;padding:8px}\n  html body .btx-modal{max-height:calc(100dvh - 16px);padding:14px 18px;border-radius:14px}\n  html body .btx-modal-title{font-size:17px;margin-bottom:6px}\n  html body .btx-notes{font-size:13px;margin-bottom:10px}\n  html body .btx-notes li{margin:2px 0}\n}\n/* v3.38.0: \u30C8\u30FC\u30AF\u753B\u9762\u306EKeep\u30DC\u30BF\u30F3 */\nhtml body .btx-keep-btn{border:1px solid var(--btx-line,#e3e8f0);background:var(--btx-input,#fff);color:inherit;border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;margin-left:8px}\n\n/* v3.39.0: \u30E1\u30C3\u30BB\u30FC\u30B8\u5185\u30EA\u30F3\u30AF */\nhtml body .btx-link{color:#1877f2 !important;text-decoration:underline;word-break:break-all;cursor:pointer}\nhtml[data-bt-theme="dark"] body .btx-link{color:#6cb4ff !important}\n\n/* v3.40.0: \u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u9032\u6357 */\nhtml body .btx-prog{margin-top:8px;font-size:13px;font-weight:700;color:#1877f2;text-align:center}\n\n/* v3.44.0: iPad \u306E LINE \u98A8 2\u30DA\u30A4\u30F3(\u5DE6=\u30EC\u30FC\u30EB / \u4E2D=\u30C8\u30FC\u30AF\u4E00\u89A7 / \u53F3=\u30C8\u30FC\u30AF) */\n\n/* ===== v3.45.0: YouTube\u30B7\u30E7\u30FC\u30C8\u98A8(\u9752) + \u64CD\u4F5C\u30D0\u30FC ===== */\nhtml body .btx-voom{--btx-blue:#2b8fff}\nhtml body .btx-short-rail{gap:16px;right:8px;bottom:34px}\nhtml body .btx-railbtn{width:52px;height:52px;background:rgba(18,22,32,.5);border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;color:#fff;transition:transform .12s ease}\nhtml body .btx-railbtn:active{transform:scale(.9)}\nhtml body .btx-railbtn.on{color:#2b8fff}\nhtml body .btx-railbtn svg{display:block;width:26px;height:26px}\nhtml body .btx-railbtn span{font-size:11px;font-weight:800;line-height:1.3;margin-top:1px}\nhtml body .btx-short-author{font-size:15px;font-weight:800;color:#fff}\nhtml body .btx-short-sound{margin-top:7px;font-size:12px;color:#dfe8f6;display:flex;align-items:center;gap:6px}\nhtml body .btx-short-sound::before{content:"";width:9px;height:9px;border-radius:50%;background:#2b8fff;display:inline-block}\nhtml body .btx-short-ov{right:88px;bottom:36px}\nhtml body .btx-short.ctl-on .btx-short-ov{bottom:104px}\nhtml body .btx-vctl{position:absolute;left:0;right:0;bottom:0;z-index:6;padding:12px 14px 12px;opacity:0;pointer-events:none;transition:opacity .22s ease;background:linear-gradient(0deg,rgba(0,0,0,.78),rgba(0,0,0,0))}\nhtml body .btx-vctl.show{opacity:1;pointer-events:auto}\nhtml body .btx-vbar{position:relative;height:24px;display:flex;align-items:center;touch-action:none;cursor:pointer}\nhtml body .btx-vbar::before{content:"";position:absolute;left:0;right:0;height:4px;border-radius:2px;background:rgba(255,255,255,.3)}\nhtml body .btx-vbuf{position:absolute;left:0;height:4px;border-radius:2px;background:rgba(255,255,255,.45)}\nhtml body .btx-vfill{position:absolute;left:0;height:4px;border-radius:2px;background:#2b8fff}\nhtml body .btx-vknob{position:absolute;width:14px;height:14px;border-radius:50%;background:#2b8fff;transform:translate(-50%,0);box-shadow:0 0 0 4px rgba(43,143,255,.28)}\nhtml body .btx-vrow{display:flex;align-items:center;gap:8px;margin-top:2px}\nhtml body .btx-vb{border:0;background:rgba(255,255,255,.16);color:#fff;font-size:12px;font-weight:800;padding:8px 11px;border-radius:999px;cursor:pointer;white-space:nowrap}\nhtml body .btx-vb:active{background:rgba(255,255,255,.32)}\nhtml body .btx-vtime{margin-left:auto;font-size:12px;font-weight:800;color:#eaf1fb;font-variant-numeric:tabular-nums}\nhtml body .btx-buf .btx-short-media{opacity:.72}\nhtml body .btx-buf::after{content:"";position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:3px solid rgba(255,255,255,.25);border-top-color:#2b8fff;animation:btxspin .8s linear infinite;z-index:5}\n@keyframes btxspin{to{transform:rotate(360deg)}}\nhtml body .btx-flash{position:absolute;top:44%;z-index:7;font-size:14px;font-weight:800;color:#fff;background:rgba(0,0,0,.55);padding:9px 13px;border-radius:999px;pointer-events:none;animation:btxfade .64s ease-out forwards}\nhtml body .btx-flash.l{left:10%} html body .btx-flash.r{right:10%}\n@keyframes btxfade{0%{opacity:0}18%{opacity:1}100%{opacity:0}}\nhtml body .btx-soundhint{position:absolute;left:50%;transform:translateX(-50%);top:66px;z-index:8;border:0;background:rgba(43,143,255,.94);color:#fff;font-size:13px;font-weight:800;padding:10px 15px;border-radius:999px;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)}\nhtml body .btx-toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:2147482500;background:rgba(20,26,38,.94);color:#fff;font-size:13px;font-weight:800;padding:10px 16px;border-radius:999px;display:none}\nhtml body .btx-short-dist a.btx-distbtn{color:#fff;background:rgba(43,143,255,.85);border-radius:999px;padding:6px 10px;font-size:12px;font-weight:800;text-decoration:none}\n\n/* iPad(LINE\u98A8): \u5DE6=\u4E00\u89A7(\u4E0B\u306B\u30BF\u30D6) / \u53F3=\u958B\u3044\u305F\u753B\u9762 */\n\n/* ===== v3.45.1: iPad 2\u30DA\u30A4\u30F3(\u672C\u7269\u306E\u30AF\u30E9\u30B9 .app-shell \u3067\u7D44\u307F\u7ACB\u3066\u308B) ===== */\n@media (min-width:820px){\n}\n\n/* v3.47.0: \u60C5\u5831\u30BF\u30D6 */\nhtml body .btx-info{position:fixed;inset:0;z-index:100001;background:var(--btx-bg,#fff);display:none;flex-direction:column}\nhtml body .btx-info.show{display:flex}\nhtml body .btx-info-head{flex:none;display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--btx-line,#e3e8f0);background:var(--btx-panel,#fff)}\nhtml body .btx-info-title{font-weight:800;font-size:17px;margin-right:auto}\nhtml body .btx-info-frame{flex:1 1 auto;width:100%;border:0;background:#fff;display:block}\n\n/* v3.47.1: \u300C\u3060\u308C\u3068\u3057\u3066\u9001\u308A\u307E\u3059\u304B\uFF1F\u300D\u306E1\u56DE\u3060\u3051\u306E\u9078\u629E */\nhtml body .btx-who{background:var(--btx-panel,#f7f9fc);border:1px solid var(--btx-line,#e3e8f0);border-radius:12px;padding:10px 12px;margin-bottom:10px}\nhtml body .btx-who-t{font-size:12.5px;font-weight:700;color:var(--btx-muted,#6b7c96);margin-bottom:8px}\nhtml body .btx-who-row{display:flex;gap:8px;align-items:center}\nhtml body .btx-who-sel{flex:1;min-width:0;padding:9px 10px;border-radius:10px;border:1px solid var(--btx-line2,#c8d6ea);background:var(--btx-bg,#fff);color:var(--btx-text,#17202e);font:inherit}\nhtml body .btx-who-ok{flex:none;white-space:nowrap}\n\n/* ===== v3.48.1: iPad 2\u30DA\u30A4\u30F3\u306E\u5D29\u308C\u76F4\u3057\uFF08\u30DE\u30A4\u30DA\u30FC\u30B8\u304C\u6F70\u308C\u308B\u30FBKeep\u304C\u91CD\u306A\u308B\uFF09 ===== */\nhtml body #btx-keep-btn{position:static!important;align-self:flex-start!important;flex:0 0 auto!important;margin:8px 10px 4px!important;z-index:auto!important;writing-mode:horizontal-tb!important}\n@media (min-width:820px){\n}\n';
var INFO_HTML = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>BlueTalk \u60C5\u5831 \u2014 \u66F4\u65B0\u5C65\u6B74\u3068\u3067\u304D\u308B\u3053\u3068</title>
<meta name="description" content="BlueTalk \u306E\u66F4\u65B0\u5C65\u6B74\u3068\u3001\u3067\u304D\u308B\u3053\u3068\u306E\u4E00\u89A7\u3002\u3044\u307E\u516C\u958B\u4E2D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u306F\u81EA\u52D5\u3067\u8868\u793A\u3055\u308C\u307E\u3059\u3002">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500;700&family=Zen+Maru+Gothic:wght@700;900&display=swap" rel="stylesheet">
<style>
:root{
  --ink:#0c1526; --ink2:#2a3a52; --muted:#6b7c96;
  --paper:#f2f6fc; --card:#ffffff; --card2:#f8fafd;
  --line:#dde5f0; --line2:#c8d6ea;
  --blue:#2b8fff; --blueDk:#1a5fc4; --blueSoft:#e7f1ff; --blueLine:#bcd9ff;
  --flag:#ff7a2f; --flagSoft:#fff0e6;
  --ok:#12b76a;
  --shadow:0 1px 2px rgba(12,21,38,.05), 0 8px 24px -12px rgba(12,21,38,.18);
  --r:16px;
}
@media (prefers-color-scheme:dark){
  :root{
    --ink:#eaf1fb; --ink2:#c2d0e6; --muted:#8b9cb8;
    --paper:#070c16; --card:#101827; --card2:#0b1322;
    --line:#1f2c42; --line2:#2b3b55;
    --blue:#5aa6ff; --blueDk:#2b8fff; --blueSoft:#12233c; --blueLine:#26456e;
    --flag:#ff9552; --flagSoft:#33200f;
    --ok:#37d68f;
    --shadow:0 1px 2px rgba(0,0,0,.4), 0 10px 30px -14px rgba(0,0,0,.7);
  }
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{
  margin:0; background:var(--paper); color:var(--ink);
  font-family:'Zen Kaku Gothic New',system-ui,-apple-system,'Hiragino Sans','Noto Sans JP',sans-serif;
  font-size:15px; line-height:1.75; letter-spacing:.01em;
  -webkit-font-smoothing:antialiased;
}
h1,h2,h3,h4,.dsp{font-family:'Zen Maru Gothic','Zen Kaku Gothic New',system-ui,sans-serif;font-weight:900;letter-spacing:-.01em;line-height:1.35;margin:0}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
a{color:var(--blueDk)}
:focus-visible{outline:3px solid var(--blue);outline-offset:2px;border-radius:6px}

/* ---------- header ---------- */
header{
  position:sticky; top:0; z-index:40;
  background:color-mix(in srgb, var(--paper) 88%, transparent);
  backdrop-filter:blur(14px) saturate(1.4); -webkit-backdrop-filter:blur(14px) saturate(1.4);
  border-bottom:1px solid var(--line);
}
.hwrap{max-width:880px;margin:0 auto;padding:12px 18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand .bub{
  width:34px;height:34px;flex:none;border-radius:11px 11px 11px 4px;
  background:linear-gradient(150deg,var(--blue),var(--blueDk));
  display:grid;place-items:center;color:#fff;font:900 15px/1 'Zen Maru Gothic',sans-serif;
  box-shadow:0 4px 12px -4px color-mix(in srgb,var(--blue) 70%, transparent);
}
.brand b{font-family:'Zen Maru Gothic',sans-serif;font-size:16px;font-weight:900;display:block;line-height:1.2}
.brand span{display:block;font-size:11.5px;color:var(--muted);line-height:1.3}
.live{
  margin-left:auto; display:flex;align-items:center;gap:8px;
  background:var(--card); border:1px solid var(--line); border-radius:999px;
  padding:6px 12px 6px 10px; box-shadow:var(--shadow); font-size:12.5px; white-space:nowrap;
}
.dot{width:8px;height:8px;border-radius:50%;background:var(--ok);flex:none;position:relative}
.dot::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:2px solid var(--ok);opacity:.45;animation:ping 2.4s ease-out infinite}
@keyframes ping{0%{transform:scale(.6);opacity:.6}70%,100%{transform:scale(1.5);opacity:0}}
.live b{font-family:ui-monospace,Menlo,monospace;font-weight:700;color:var(--blueDk)}
.live .spin{display:inline-block;width:11px;height:11px;border:2px solid var(--line2);border-top-color:var(--blue);border-radius:50%;animation:sp .8s linear infinite;flex:none}
@keyframes sp{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.dot::after,.live .spin{animation:none}}

/* ---------- tabs ---------- */
.tabs{max-width:880px;margin:0 auto;padding:14px 18px 0;display:flex;gap:6px}
.tab{
  appearance:none;border:1px solid transparent;background:transparent;color:var(--muted);
  font-family:'Zen Maru Gothic',sans-serif;font-weight:700;font-size:14.5px;
  padding:9px 16px;border-radius:999px;cursor:pointer;transition:background .16s,color .16s;
}
.tab:hover{color:var(--ink2);background:var(--card)}
.tab[aria-selected="true"]{background:var(--blueSoft);color:var(--blueDk);border-color:var(--blueLine)}

main{max-width:880px;margin:0 auto;padding:18px 18px 90px}
section[hidden]{display:none}

/* ---------- intro ---------- */
.lede{
  background:var(--card);border:1px solid var(--line);border-radius:var(--r);
  padding:16px 18px;box-shadow:var(--shadow);margin-bottom:22px;
  display:flex;gap:14px;align-items:flex-start;
}
.lede p{margin:0;font-size:13.5px;color:var(--ink2)}
.lede b{color:var(--ink)}
.lede .ico{font-size:22px;line-height:1.1;flex:none}

/* ---------- spine ---------- */
.spine{position:relative;padding-left:34px}
.spine::before{
  content:"";position:absolute;left:11px;top:6px;bottom:6px;width:2px;
  background:repeating-linear-gradient(180deg,var(--line2) 0 5px,transparent 5px 11px);
}
.node{position:relative;margin-bottom:12px}
.node::before{
  content:"";position:absolute;left:-28px;top:19px;width:11px;height:11px;border-radius:50%;
  background:var(--card);border:2.5px solid var(--line2);box-sizing:border-box;
}
.node.now::before{border-color:var(--blue);background:var(--blue);box-shadow:0 0 0 4px var(--blueSoft)}
.node.gap::before{border-style:dotted;border-color:var(--muted)}

.row{
  width:100%;display:flex;align-items:center;gap:12px;text-align:left;
  background:var(--card);border:1px solid var(--line);border-radius:14px;
  padding:11px 14px;cursor:pointer;color:inherit;font:inherit;
  transition:border-color .16s,transform .16s,background .16s;
}
.row:hover{border-color:var(--line2);background:var(--card2)}
.row:active{transform:scale(.995)}
.node.now .row{border-color:var(--blueLine);box-shadow:0 0 0 3px var(--blueSoft)}
.ver{font-family:ui-monospace,Menlo,monospace;font-weight:700;font-size:15px;color:var(--ink);flex:none}
.node.now .ver{color:var(--blueDk)}
.dt{font-size:12px;color:var(--muted);flex:none}
.tl{font-size:13.5px;color:var(--ink2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.chev{margin-left:auto;flex:none;width:22px;height:22px;display:grid;place-items:center;color:var(--muted);transition:transform .22s}
.row[aria-expanded="true"] .chev{transform:rotate(180deg)}
.chev svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}

.pill{
  flex:none;font-family:'Zen Maru Gothic',sans-serif;font-weight:700;font-size:11px;
  padding:3px 9px;border-radius:999px;background:var(--blueSoft);color:var(--blueDk);border:1px solid var(--blueLine);
}
.pill.new{background:var(--flagSoft);color:var(--flag);border-color:color-mix(in srgb,var(--flag) 35%, transparent)}

.body{
  overflow:hidden; height:0; transition:height .28s cubic-bezier(.4,0,.2,1);
}
@media (prefers-reduced-motion:reduce){.body{transition:none}}
.body .inner{padding:14px 16px 4px;background:var(--card);border:1px solid var(--line);border-top:0;border-radius:0 0 14px 14px;margin-top:-1px}
.node.now .body .inner{border-color:var(--blueLine)}
.body ul{margin:0;padding:0;list-style:none}
.body li{position:relative;padding-left:19px;font-size:13.5px;color:var(--ink2);margin-bottom:7px}
.body li::before{content:"";position:absolute;left:3px;top:.72em;width:6px;height:6px;border-radius:2px;background:var(--blue);opacity:.75}
.node.now .body li::before{background:var(--blue)}
.body .tagline{font-size:12.5px;color:var(--muted);margin:10px 0 2px;padding-top:9px;border-top:1px dashed var(--line)}
.skeleton{padding:14px 16px;display:flex;flex-direction:column;gap:9px}
.skeleton i{display:block;height:11px;border-radius:6px;background:linear-gradient(90deg,var(--line) 25%,var(--card2) 50%,var(--line) 75%);background-size:200% 100%;animation:sh 1.3s linear infinite}
.skeleton i:nth-child(2){width:82%} .skeleton i:nth-child(3){width:64%}
@keyframes sh{to{background-position:-200% 0}}
.err{font-size:13px;color:var(--muted);padding:12px 2px}
.err button{margin-top:8px;font:inherit;font-size:13px;border:1px solid var(--line2);background:var(--card2);color:var(--ink2);border-radius:9px;padding:6px 12px;cursor:pointer}

/* ---------- \u3067\u304D\u308B\u3053\u3068 ---------- */
.fgrid{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(255px,1fr))}
.fcard{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:15px 16px;box-shadow:var(--shadow)}
.fcard h3{font-size:15px;margin-bottom:3px;display:flex;align-items:center;gap:8px}
.fcard h3 .em{font-size:17px}
.fcard .sub{font-size:12px;color:var(--muted);margin-bottom:9px}
.fcard ul{margin:0;padding:0;list-style:none}
.fcard li{position:relative;padding-left:16px;font-size:13px;color:var(--ink2);margin-bottom:5px}
.fcard li::before{content:"";position:absolute;left:2px;top:.7em;width:5px;height:5px;border-radius:50%;background:var(--line2)}
.fcard li.hi::before{background:var(--blue)}
.fcard li.hi{color:var(--ink);font-weight:500}

footer{max-width:880px;margin:0 auto;padding:0 18px 60px;color:var(--muted);font-size:12px}
footer .box{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:14px 16px}
footer b{color:var(--ink2)}
@media (max-width:520px){
  .tl{display:none}
  .hwrap{padding:10px 14px}
  main{padding:14px 14px 80px}
  .tabs{padding:12px 14px 0}
  .spine{padding-left:26px}
  .spine::before{left:8px}
  .node::before{left:-22px;top:17px;width:10px;height:10px}
}
</style>
</head>
<body>

<header>
  <div class="hwrap">
    <div class="brand">
      <div class="bub" aria-hidden="true">B</div>
      <div>
        <b>BlueTalk \u60C5\u5831</b>
        <span>\u66F4\u65B0\u5C65\u6B74\u3068\u3001\u3067\u304D\u308B\u3053\u3068</span>
      </div>
    </div>
    <div class="live" id="live" role="status" aria-live="polite">
      <span class="dot" aria-hidden="true"></span>
      <span>\u3044\u307E\u516C\u958B\u4E2D</span>
      <b id="liveVer">\u2026</b>
      <span class="spin" id="liveSpin" aria-hidden="true"></span>
    </div>
  </div>
</header>

<div class="tabs" role="tablist" aria-label="\u60C5\u5831\u306E\u7A2E\u985E">
  <button class="tab" id="tab-history" role="tab" aria-selected="true" aria-controls="panel-history">\u66F4\u65B0\u5C65\u6B74</button>
  <button class="tab" id="tab-features" role="tab" aria-selected="false" aria-controls="panel-features">\u3067\u304D\u308B\u3053\u3068</button>
</div>

<main>
  <section id="panel-history" role="tabpanel" aria-labelledby="tab-history" tabindex="-1">
    <div class="lede">
      <span class="ico" aria-hidden="true">\u{1F4CC}</span>
      <p><b>\u3044\u307E\u516C\u958B\u4E2D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u306F\u3001\u958B\u3044\u305F\u77AC\u9593\u306B\u81EA\u52D5\u3067\u8AAD\u307F\u8FBC\u307E\u308C\u307E\u3059\u3002</b><br>
      \u305D\u308C\u3088\u308A\u524D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u306F\u3001\u305D\u306E\u884C\u3092\u62BC\u3057\u305F\u3068\u304D\u3060\u3051\u958B\u304D\u307E\u3059\u3002\u3082\u3046\u4E00\u5EA6\u62BC\u3059\u3068\u9589\u3058\u307E\u3059\u3002</p>
    </div>
    <div class="spine" id="spine">
      <div class="node now" id="node-live">
        <div class="row" id="row-live" role="button" tabindex="0" aria-expanded="true" aria-controls="body-live">
          <span class="pill new">\u6700\u65B0</span>
          <span class="ver" id="liveVer2">\u2014</span>
          <span class="dt" id="liveDate"></span>
          <span class="tl" id="liveTitle">\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026</span>
          <span class="chev" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3 6l5 5 5-5"/></svg></span>
        </div>
        <div class="body" id="body-live"><div class="inner" id="liveInner">
          <div class="skeleton"><i></i><i></i><i></i></div>
        </div></div>
      </div>
      <div id="older"></div>
    </div>
  </section>

  <section id="panel-features" role="tabpanel" aria-labelledby="tab-features" tabindex="-1" hidden>
    <div class="lede">
      <span class="ico" aria-hidden="true">\u{1F9E9}</span>
      <p><b>\u9752\u3044\u70B9\u306F\u3001\u6700\u8FD1\u306E\u66F4\u65B0\u3067\u5165\u3063\u305F\u3082\u306E\u3002</b><br>
      \u7D30\u304B\u3044\u70B9\u306F\u3001\u524D\u304B\u3089\u3042\u308B\u3082\u306E\u3002\u4F7F\u3063\u305F\u3053\u3068\u304C\u306A\u3044\u6A5F\u80FD\u3092\u63A2\u3059\u306E\u306B\u4F7F\u3063\u3066\u304F\u3060\u3055\u3044\u3002</p>
    </div>
    <div class="fgrid" id="fgrid"></div>
  </section>
</main>

<footer>
  <div class="box">
    <b>\u3053\u306E\u30DA\u30FC\u30B8\u306E\u8A18\u9332\u306B\u3064\u3044\u3066</b><br>
    \u30D0\u30FC\u30B8\u30E7\u30F3\u756A\u53F7\u3068\u300C\u3044\u307E\u516C\u958B\u4E2D\u300D\u306F\u3001BlueTalk \u306E\u30B5\u30FC\u30D0\u30FC\uFF08<span class="mono">/btx/version</span>\uFF09\u304B\u3089\u76F4\u63A5\u8AAD\u3093\u3067\u3044\u307E\u3059\u3002
    \u305D\u308C\u3088\u308A\u524D\u306E\u5C65\u6B74\u306F\u3001\u958B\u767A\u4E2D\u306B\u6B8B\u3057\u305F\u4F5C\u696D\u30E1\u30E2\u3092\u3082\u3068\u306B\u66F8\u3044\u3066\u3044\u307E\u3059\u3002
    <b>v3.19\u301Cv3.34 \u306E\u8A18\u9332\u306F\u6B8B\u3063\u3066\u3044\u306A\u3044</b>\u305F\u3081\u3001\u305D\u306E\u671F\u9593\u306B\u5165\u308C\u305F\u6A5F\u80FD\u306F\u300C\u8A18\u9332\u304C\u6B8B\u3063\u3066\u3044\u306A\u3044\u671F\u9593\u300D\u3068\u3057\u3066\u307E\u3068\u3081\u3066\u3042\u308A\u307E\u3059\u3002\u63A8\u6E2C\u3067\u57CB\u3081\u3066\u306F\u3044\u307E\u305B\u3093\u3002
  </div>
</footer>

<script>
/* ============================================================
   \u66F4\u65B0\u5C65\u6B74\u30C7\u30FC\u30BF\uFF08\u65B0\u3057\u3044\u9806\uFF09
   \u30FBver / d / t / items
   \u30FB\u8A18\u9332\u304C\u6B8B\u3063\u3066\u3044\u306A\u3044\u671F\u9593\u306F gap:true
   ============================================================ */
const HISTORY = [
{v:"3.69.2",d:"2026-12-07",t:"\u60C5\u5831\u30BF\u30D6\u3092\u6700\u65B0\u306B\u30FB\u6587\u5B57\u3092\u5927\u304D\u304F\u3057\u3066\u898B\u3084\u3059\u304F",items:[
  "\u60C5\u5831\u30BF\u30D6\u306E\u66F4\u65B0\u5C65\u6B74\u306Bv3.65\u301Cv3.69\u306E\u8A18\u9332\u3092\u8FFD\u52A0\u3057\u305F",
  "\u753B\u9762\u306E\u5927\u304D\u3044\u7AEF\u672B\u3067\u3001\u5DE6\u306E\u30E1\u30CB\u30E5\u30FC\u3068Voom\u306E\u30DC\u30BF\u30F3\u306E\u6587\u5B57\u3092\u5927\u304D\u304F\u3057\u305F"
]},
{v:"3.69.1",d:"2026-12-07",t:"Voom\u3092\u958B\u3044\u305F\u77AC\u9593\u3059\u3050\u7D75\u3092\u51FA\u3059\u65B9\u5F0F\u306B\u623B\u3057\u305F",items:[
  "\u898B\u3048\u3066\u308B\u52D5\u753B\u306F\u3059\u3050\u6700\u521D\u306E\u7D75\u3092\u51FA\u3059\u3002\u6B21\u306E\u52D5\u753B\u3060\u3051\u88CF\u3067\u8AAD\u3093\u3067\u3001\u30B9\u30AF\u30ED\u30FC\u30EB\u3057\u305F\u77AC\u9593\u306B\u518D\u751F\u3067\u304D\u308B"
]},
{v:"3.69.0",d:"2026-12-07",t:"\u5C0F\u3055\u3044\u52D5\u753B\u30921\u56DE\u306E\u53D6\u5F97\u3067\u518D\u751F(\u306E\u3061\u306B\u53D6\u308A\u6D88\u3057)",items:[
  "15MB\u4EE5\u4E0B\u306F\u4E38\u3054\u3068\u8AAD\u3080\u65B9\u5F0F\u3092\u8A66\u3057\u305F(\u771F\u3063\u9ED2\u6642\u9593\u304C\u5897\u3048\u305F\u305F\u30813.69.1\u3067\u623B\u3059)"
]},
{v:"3.68.9",d:"2026-12-07",t:"\u52D5\u753B\u306E\u914D\u4FE1\u7D4C\u8DEF\u3092\u3082\u3068\u306B\u623B\u3057\u305F",items:[
  "\u5C02\u7528\u30B5\u30FC\u30D0\u30FC\u306Fworkers.dev\u306E\u516C\u958B\u304C\u6A29\u9650\u3067\u3067\u304D\u305A\u3001\u672C\u4F53\u30B5\u30FC\u30D0\u30FC\u306E\u30A8\u30C3\u30B8\u30AD\u30E3\u30C3\u30B7\u30E5\u304B\u3089\u914D\u4FE1"
]},
{v:"3.68.7",d:"2026-11-24",t:"Voom\u304C\u540C\u3058\u52D5\u753B\u3092\u4F55\u91CD\u306B\u3082\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3057\u3066\u3044\u305F\u306E\u3092\u4FEE\u6B63",items:[
  "\u898B\u3048\u3066\u308B\u52D5\u753B\u306F1\u672C\u3060\u3051\u8AAD\u3080\u3002\u56DE\u7DDA\u306E\u596A\u3044\u5408\u3044\u3092\u89E3\u6D88\u3057\u3066\u518D\u751F\u958B\u59CB\u304C\u901F\u304F\u306A\u3063\u305F"
]},
{v:"3.68.6",d:"2026-11-24",t:"\u65E2\u5B58\u52D5\u753B\u3092\u5727\u7E2E\u3057\u3066\u901F\u304F\u3057\u305F",items:[
  "\u6295\u7A3F\u6E08\u307F\u52D5\u753B12\u672C\u3092\u5727\u7E2E(\u5408\u8A08528MB\u2192\u7D04121MB)\u3002108MB\u304C33MB\u306B",
  "\u524A\u9664\u6E08\u307F\u6295\u7A3F\u306E\u5B64\u5150\u30C7\u30FC\u30BF430MB\u3092\u6383\u9664\u3057\u30C7\u30FC\u30BF\u30D9\u30FC\u30B9\u306E\u7A7A\u304D\u3092\u56DE\u5FA9"
]},
{v:"3.68.4",d:"2026-11-24",t:"\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u306BVoom\u6295\u7A3F\u7BA1\u7406\u3092\u8FFD\u52A0",items:[
  "/admin.html \u3067\u30D5\u30A1\u30A4\u30EB\u3092\u898B\u3066\u304B\u3089\u6D88\u305B\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.68.2",d:"2026-11-20",t:"iPad\u306E\u30AC\u30E9\u30B9UI\u5B9F\u9A13\u3092\u5168\u3066\u53D6\u308A\u6D88\u3057",items:[
  "v3.65.1\u306E\u4F7F\u3044\u3084\u3059\u3044\u753B\u9762\u306B\u623B\u3057\u305F(\u901F\u5EA6\u6539\u5584\u306F\u6B8B\u3059)"
]},{v:"3.59.1",d:"2026-11-16",t:"\u524A\u9664\u306E\u304A\u77E5\u3089\u305B\u304C\u51FA\u3059\u304E\u308B\u554F\u984C\u3092\u4FEE\u6B63",items:["\u30ED\u30B0\u30A2\u30A6\u30C8\u3057\u305F\u3060\u3051\u306A\u306E\u306B\u300E\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u524A\u9664\u3055\u308C\u3066\u3044\u307E\u3059\u300F\u304C\u51FA\u308B\u554F\u984C\u3092\u4FEE\u6B63\uFF08\u30D0\u30CA\u30FC\u306F\u3001\u524A\u9664\u306E\u3068\u304D\u306B\u98DB\u3070\u3055\u308C\u308B\u5C02\u7528\u30DA\u30FC\u30B8\u3067\u306E\u307F\u51FA\u308B\u3088\u3046\u306B\u3057\u305F\uFF09"]},\\n[{v:"3.59.0",d:"2026-11-16",t:"\u516C\u5F0FAPI(/api)\u3092\u8FFD\u52A0",items:["/api/login \u3067ID\uFF0B\u30D1\u30B9\u30EF\u30FC\u30C9\u3001\u307E\u305F\u306FID\uFF0BPIN(\u30D1\u30B9\u30AD\u30FC\u3082\u3069\u304D)\u3067\u30ED\u30B0\u30A4\u30F3\u3057\u3066API\u30C8\u30FC\u30AF\u30F3\u3092\u53D6\u308C\u308B","/api/messages/send \u3067\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u9001\u308C\u308B\uFF08\u5B9B\u5148\u306FID\u30FB\u540D\u524D\u30FB\u30E6\u30FC\u30B6\u30FCID\u3069\u308C\u3067\u3082\uFF09","/api/messages \u3067\u81EA\u5206\u306E\u4F1A\u8A71\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u8AAD\u3081\u308B\u3001/api/me \u3067\u81EA\u5206\u306E\u60C5\u5831","\u30C8\u30FC\u30AF\u30F3\u306F30\u65E5\u9593\u4F7F\u3048\u308B\u3002\u30A2\u30D7\u30EA\u672C\u4F53\u306E\u30ED\u30B0\u30A4\u30F3\u3084\u6A5F\u80FD\u306F\u5909\u308F\u3063\u3066\u306A\u3044"]},\\n[{v:"3.58.0",d:"2026-11-16",t:"\u30D1\u30B9\u30AD\u30FC(PIN)\u306E\u8A2D\u5B9A\u6848\u5185\u3092\u8FFD\u52A0",items:["\u30D1\u30B9\u30AD\u30FC(PIN)\u3092\u307E\u3060\u8A2D\u5B9A\u3057\u3066\u3044\u306A\u3044\u4EBA\u306B\u3001\u30A2\u30D7\u30EA\u306E\u4E0B\u306B\u6848\u5185\u3092\u51FA\u3059\u3088\u3046\u306B\u3057\u305F","\u300E\u8A2D\u5B9A\u3059\u308B\u300F\u3092\u62BC\u3059\u3068PIN\u306E\u8A2D\u5B9A\u30DA\u30FC\u30B8(/pin)\u306B\u98DB\u3073\u307E\u3059","\u8A2D\u5B9A\u30DA\u30FC\u30B8\u3067\u306FID\u3068\u30D1\u30B9\u30EF\u30FC\u30C9\u3060\u3051\u3067PIN\u3092\u8A2D\u5B9A\u3067\u304D\u308B\uFF08\u30DE\u30A4\u30DA\u30FC\u30B8\u3092\u958B\u304B\u306A\u304F\u3066\u3044\u3044\uFF09","\u300E\u4ECA\u65E5\u306F\u9589\u3058\u308B\u300F\u3092\u62BC\u3057\u305F\u3089\u305D\u306E\u65E5\u306F\u51FA\u306A\u3044"]},\\n[{v:"3.57.0",d:"2026-11-16",t:"\u9854\u3067\u30ED\u30B0\u30A4\u30F3\u3092\u8FFD\u52A0\uFF08\u30A2\u30D7\u30EA\u5185\u3067\u5B8C\u7D50\uFF09",items:["\u30AB\u30E1\u30E9\u3067\u9854\u3092\u53D6\u3063\u3066\u3001BlueTalk\u306E\u4E2D\u3060\u3051\u3067\u672C\u4EBA\u78BA\u8A8D\u3059\u308B\uFF08Face ID\u306A\u3069\u7AEF\u672B\u306E\u5185\u8535\u9854\u8A8D\u8A3C\u306F\u4F7F\u308F\u306A\u3044\uFF09","\u30DE\u30A4\u30DA\u30FC\u30B8\u306E\u300E\u9854\u3092\u767B\u9332\u300F\u3067\u767B\u9332\uFF08\u30D1\u30B9\u30EF\u30FC\u30C9\u78BA\u8A8D\u3042\u308A\uFF09","\u30ED\u30B0\u30A4\u30F3\u753B\u9762\u306E\u300E\u9854\u3067\u30ED\u30B0\u30A4\u30F3\u300F\u306A\u3089ID\u5165\u529B\u306A\u3057\u3067\u5165\u308C\u307E\u3059","\u9854\u304C\u5408\u308F\u306A\u3044\u3068\u304D\u306FPIN\u3084\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u3082\u5165\u308C\u307E\u3059"]},\\n[{v:"3.56.0",d:"2026-11-16",t:"\u30ED\u30B0\u30A4\u30F3\u3092PIN\u65B9\u5F0F\u306B\u5909\u66F4\uFF08BlueTalk\u5185\u3067\u5B8C\u7D50\uFF09",items:["\u30D1\u30B9\u30AD\u30FC\uFF08\u5185\u8535\u306E\u9854\u8A8D\u8A3C\u30FB\u6307\u7D0B\uFF09\u306F\u3084\u3081\u3066\u3001BlueTalk\u306E\u4E2D\u3060\u3051\u3067\u5B8C\u7D50\u3059\u308B\u6697\u8A3C\u756A\u53F7(PIN)\u30ED\u30B0\u30A4\u30F3\u306B\u5909\u66F4","\u30DE\u30A4\u30DA\u30FC\u30B8\u3067PIN\u3092\u8A2D\u5B9A\uFF08\u30D1\u30B9\u30EF\u30FC\u30C9\u78BA\u8A8D\u3042\u308A\uFF09\u2192 \u30ED\u30B0\u30A4\u30F3\u753B\u9762\u3067ID\uFF0BPIN\u3067\u5165\u308C\u307E\u3059","\u30B9\u30DE\u30DB\u30FBPC\u306E\u5185\u8535\u6A5F\u80FD\u306F\u4E00\u5207\u4F7F\u308F\u306A\u3044"]},\\n[{v:"3.55.0",d:"2026-11-16",t:"\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u78BA\u5B9F\u306B\u4FDD\u5B58\u30FB\u30D1\u30B9\u30AD\u30FC\u5BFE\u5FDC",items:["\u65B0\u898F\u767B\u9332\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u306F\u66F8\u3051\u3066\u3044\u308B\u304B\u672C\u4F53\u3067\u78BA\u8A8D\u3057\u3066\u304B\u3089\u7D42\u308F\u308B","\u30ED\u30B0\u30A4\u30F3\u5224\u5B9A\u304C\u53E4\u3044\u30AD\u30E3\u30C3\u30B7\u30E5\u3092\u898B\u306A\u3044\u306E\u3067\u3001\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u6D88\u3048\u305F\u3088\u3046\u306B\u898B\u3048\u306A\u304F\u306A\u308B","\u30D1\u30B9\u30AD\u30FC\u5BFE\u5FDC: iPhone\u306E\u9854\u8A8D\u8A3C(Face ID)\u30FB\u6307\u7D0B\u3067\u30ED\u30B0\u30A4\u30F3\u3068\u767B\u9332\u304C\u3067\u304D\u308B"]},\\n{v:"3.54.0",d:"2026-11-12",t:"\u524A\u9664\u3055\u308C\u305F\u30A2\u30AB\u30A6\u30F3\u30C8\u3068GIF\u4FDD\u5B58\u306E\u4FEE\u6B63",items:["\u30A2\u30AB\u30A6\u30F3\u30C8\u3092\u524A\u9664\u3057\u305F\u3042\u3068\u306E\u30ED\u30B0\u30A4\u30F3\u753B\u9762\u306B\u304A\u6C17\u306E\u6BD2\u3067\u3059\u304C\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u6D88\u53BB\u3055\u308C\u3066\u3057\u307E\u3044\u307E\u3057\u305F\u3068\u51FA\u308B","\u7BA1\u7406\u8005\u306F\u524A\u9664\u3055\u308C\u305F\u30A2\u30AB\u30A6\u30F3\u30C8\u3092\u5FA9\u65E7\u3067\u304D\u308B(\u30D1\u30B9\u30EF\u30FC\u30C9\u7BA1\u7406\u30DA\u30FC\u30B8\u306B\u5FA9\u65E7\u30DC\u30C3\u30AF\u30B9)","GIF\u4FDD\u5B58\u3067\u6E96\u5099\u4E2D\u306E\u3042\u3068\u306B\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u304C\u59CB\u307E\u3089\u306A\u3044\u554F\u984C\u3092\u76F4\u3057\u305F"]},\\n{v:"3.53.0",d:"2026-11-12",t:"\u30ED\u30B0\u30A4\u30F3\u306E\u3061\u3089\u3064\u304D\u3092\u306A\u304F\u3059\u30FB\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u307E\u3082\u308B",items:["1\u5EA6\u30ED\u30B0\u30A4\u30F3\u3057\u305F\u7AEF\u672B\u306F\u30ED\u30B0\u30A4\u30F3\u753B\u9762\u3092\u3068\u3070\u3057\u3066\u3059\u3050\u30A2\u30D7\u30EA\u3092\u958B\u3051\u308B","\u7A7A\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u4E0A\u66F8\u304D\u3057\u3066\u6D88\u3048\u308B\u306E\u3092\u3075\u305B\u3044\u3060","\u540C\u3058ID\u306E\u4E8C\u91CD\u767B\u9332\u3092\u3075\u305B\u3044\u3060"]},

{v:"3.49.0",d:"2026-10-09",t:"iPad\u306E2\u30DA\u30A4\u30F3\u3092\u53D6\u308A\u6D88\u3057\uFF0F\u56DE\u7DDA(IP)\u30D6\u30ED\u30C3\u30AF\u3092\u8FFD\u52A0",items:[
  "iPad\u306E2\u30DA\u30A4\u30F3\u8868\u793A\u3092\u53D6\u308A\u6D88\u3057\u3066\u3001\u524D\u306EUI\u306B\u623B\u3057\u305F",
  "\u56DE\u7DDA(IP)\u5358\u4F4D\u3067\u30A2\u30AF\u30BB\u30B9\u3092\u5236\u9650\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u5236\u9650\u3055\u308C\u305F\u4EBA\u306B\u306F\u3001\u7406\u7531\u3068\u63A5\u7D9A\u5143\u3092\u51FA\u3059\u753B\u9762\u3092\u8FD4\u3059\u3002\u4E0B\u306B\u5C0F\u3055\u304F\u300C\u81EA\u5DF1\u8CAC\u4EFB\u3067\u5229\u7528\u3059\u308B\u300D\u3092\u7F6E\u3044\u305F",
  "\u4E0B\u306E\u30EA\u30F3\u30AF\u3092\u62BC\u3059\u30681\u65E5\u3060\u3051\u7D9A\u3051\u3089\u308C\u308B\uFF08cookie\uFF09",
  "\u300C\u306A\u305C\u3053\u306E\u753B\u9762\u304C\u51FA\u305F\u306E\u304B\u300D\u3092\u8AAC\u660E\u3059\u308B /block \u3092\u4F5C\u3063\u305F",
  "API\u306B\u306FHTML\u3067\u306F\u306A\u304FJSON\u3067\u8FD4\u3059\u3088\u3046\u306B\u3057\u305F\uFF08\u30A2\u30D7\u30EA\u304C\u58CA\u308C\u306A\u3044\u3088\u3046\u306B\uFF09"
]},
{v:"3.48.1",d:"2026-10-09",t:"iPad\u306E2\u30DA\u30A4\u30F3\u3067\u30DE\u30A4\u30DA\u30FC\u30B8\u304C\u5D29\u308C\u308B\u554F\u984C\u3092\u76F4\u3057\u305F",items:[
  "\u30DE\u30A4\u30DA\u30FC\u30B8\u306E\u5217\u304C\u72ED\u3059\u304E\u3066\u3001\u898B\u51FA\u3057\u3084\u30DC\u30BF\u30F3\u306E\u6587\u5B57\u304C1\u6587\u5B57\u305A\u3064\u6539\u884C\u3055\u308C\u3001\u7E26\u66F8\u304D\u306E\u3088\u3046\u306B\u306A\u3063\u3066\u3044\u305F\u306E\u3092\u76F4\u3057\u305F",
  "\u5217\u306E\u5E45\u3092\u5E83\u3052\u3001\u6587\u5B57\u306E\u6298\u308A\u8FD4\u3057\u3092\u9632\u304E\u3001\u9577\u3044\u540D\u524D\u306F\u7701\u7565\u3059\u308B\u3088\u3046\u306B\u3057\u305F",
  "Keep\u30DC\u30BF\u30F3\u304C\u4E00\u89A7\u306E\u6700\u5F8C\u306E\u884C\u306B\u91CD\u306A\u3063\u3066\u3044\u305F\u306E\u3092\u3001\u4E00\u89A7\u306E\u5148\u982D\u306B\u79FB\u3057\u305F",
  "\u30C8\u30FC\u30AF\u3092\u9078\u3093\u3067\u3044\u306A\u3044\u3068\u304D\u306F\u5165\u529B\u6B04\u3092\u96A0\u3059\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.48.0",d:"2026-10-08",t:"Voom\u306E\u52D5\u753B\u3092KV\u304B\u3089D1\u3078\u5F15\u3063\u8D8A\u3057\u305F\uFF08\u5BB9\u91CF5\u500D\uFF09",items:[
  "\u52D5\u753B\u306E\u7F6E\u304D\u5834\u3092KV\uFF08\u7121\u65991GB\uFF09\u304B\u3089D1\uFF08\u7121\u65995GB\uFF09\u306B\u5909\u66F4\u3057\u305F",
  "\u90E8\u54C1\u3092D1\u306B\u4FDD\u5B58\u3057\u3001D1\u306B\u7121\u3051\u308C\u3070KV\u304B\u3089\u8AAD\u3080\u3002\u6614\u306E\u52D5\u753B\u3082\u305D\u306E\u307E\u307E\u898B\u3089\u308C\u308B",
  "D1\u306E1\u884C2MB\u4E0A\u9650\u306B\u5408\u308F\u305B\u3066\u3001\u9001\u308B\u5358\u4F4D\u30922MB\u304B\u30891.5MB\u306B\u5C0F\u3055\u304F\u3057\u305F",
  "\u52D5\u753B\u306E\u524A\u9664\u3067D1\u5074\u3082\u4E00\u7DD2\u306B\u6D88\u3059\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.47.4",d:"2026-10-08",t:"\u30B3\u30E1\u30F3\u30C8\u9001\u4FE1\u306E\u547C\u3073\u51FA\u3057\u5834\u6240\u306E\u30DF\u30B9\u3092\u76F4\u3057\u305F",items:[
  "\u30B3\u30E1\u30F3\u30C8\u9001\u4FE1\u304C\u5225\u306E\u30B9\u30B3\u30FC\u30D7\u304B\u3089\u547C\u3093\u3067\u3044\u3066\u3001\u540D\u524D\u3092\u53D6\u308B\u95A2\u6570\u306B\u5C4A\u304B\u305A\u7A7A\u306B\u306A\u3063\u3066\u3044\u305F",
  "\u540D\u524D\u3092\u53D6\u308B\u95A2\u6570\u3092\u3069\u3053\u304B\u3089\u3067\u3082\u547C\u3079\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u540D\u524D\u304C\u7A7A\u306E\u3068\u304D\u306F\u9001\u3089\u305A\u306B\u3001\u8AB0\u3068\u3057\u3066\u9001\u308B\u304B\u9078\u3093\u3067\u3082\u3089\u3046\u3088\u3046\u306B\u3057\u305F",
  "\u30B5\u30FC\u30D0\u30FC\u5074\u3082 uid \u3092\u4F7F\u3063\u3066\u540D\u524D\u3092\u89E3\u6C7A\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.47.3",d:"2026-10-08",t:"\u6614\u306E\u30B3\u30E1\u30F3\u30C8\u3092\u300C\u540D\u7121\u3057\uFF08\u6614\u306E\u6295\u7A3F\uFF09\u300D\u3068\u8868\u793A\u3059\u308B\u3088\u3046\u306B\u3057\u305F",items:[
  "\u540D\u524D\u3092\u4FDD\u5B58\u3059\u308B\u524D\u306B\u66F8\u304B\u308C\u305F\u30B3\u30E1\u30F3\u30C8\u306F\u3001\u5F8C\u304B\u3089\u8AB0\u306E\u3082\u306E\u304B\u7279\u5B9A\u3067\u304D\u306A\u3044\u3002\u3069\u306E\u30B3\u30E1\u30F3\u30C8\u304C\u53E4\u3044\u304B\u304C\u308F\u304B\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u540D\u524D\u304C\u7A7A\u306E\u5834\u5408\u306B\u300Cundefined\u300D\u300Cnull\u300D\u3068\u3044\u3046\u6587\u5B57\u3092\u540D\u524D\u3068\u3057\u3066\u9001\u3089\u306A\u3044\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.47.2",d:"2026-10-08",t:"\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u3067\u5225\u4EBA\u3092\u62FE\u308F\u306A\u3044\u3088\u3046\u306B\u3057\u305F",items:[
  "\u540D\u524D\u306E\u3082\u3068\u306B\u3059\u308B\u5024\u3092\u3001\u30A2\u30D7\u30EA\u672C\u4F53\u304C\u6301\u3063\u3066\u3044\u308B\u5024\uFF08bt_current_user\uFF09\u6700\u512A\u5148\u306B\u3057\u305F",
  "\u4ED6\u4EBA\u306EID\u3092\u62FE\u3046\u53EF\u80FD\u6027\u304C\u3042\u308B\u53D6\u5F97\u65B9\u6CD5\u3092\u3084\u3081\u305F\uFF08\u9001\u4FE1\u8005\u672C\u4EBA\u306EID\u3060\u3051\u3092\u898B\u308B\uFF09",
  "\u30E6\u30FC\u30B6\u30FC\u4E00\u89A7\u306B\u5B9F\u5728\u3057\u306A\u3044ID\u306F\u4FDD\u5B58\u3057\u306A\u3044\u3088\u3046\u306B\u3057\u305F\uFF08\u540D\u524D\u306E\u53D6\u308A\u9055\u3044\u9632\u6B62\uFF09"
]},
{v:"3.47.1",d:"2026-10-08",t:"\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u304C\u300C\u540D\u7121\u3057\u300D\u306B\u306A\u308B\u554F\u984C\u3092\u6839\u6CBB\u3057\u305F",items:[
  "\u539F\u56E0: \u30A2\u30D7\u30EA\u672C\u4F53\u306F\u300C\u81EA\u5206\u304C\u8AB0\u304B\u300D\u3092\u3069\u3053\u306B\u3082\u4FDD\u5B58\u3057\u3066\u3044\u306A\u304B\u3063\u305F\u3002\u30B3\u30E1\u30F3\u30C8\u3092\u9001\u308B\u3068\u304D\u540D\u524D\u304C\u7A7A\u306B\u306A\u3063\u3066\u3044\u305F",
  "\u30B5\u30FC\u30D0\u30FC\u5074\u306E\u540D\u524D\u89E3\u6C7A\u306F\u6B63\u3057\u304F\u52D5\u3044\u3066\u3044\u305F\u3053\u3068\u3092\u5B9F\u6E2C\u3067\u78BA\u8A8D\u3057\u305F(\u30E6\u30FC\u30B6\u30FCID\u3092\u9001\u308B\u3068\u300C\u3088\u3046\u3078\u3044\u300D\u3068\u8FD4\u308B)",
  "\u521D\u3081\u3066\u306E1\u56DE\u3060\u3051\u300C\u3060\u308C\u3068\u3057\u3066\u9001\u308B\u304B\u300D\u3092\u9078\u3076\u753B\u9762\u3092\u8FFD\u52A0\u3002\u9078\u3093\u3060\u5F8C\u306F\u81EA\u52D5\u3067\u540D\u524D\u304C\u5165\u308B",
  "\u30E6\u30FC\u30B6\u30FC\u4E00\u89A7\u306E\u5FDC\u7B54\u5F62(\u30AA\u30D6\u30B8\u30A7\u30AF\u30C8\u3067\u8FD4\u308B)\u3092\u9593\u9055\u3063\u3066\u8AAD\u3093\u3067\u3044\u305F\u306E\u3092\u4FEE\u6B63"
]},
{v:"3.47.0",d:"2026-10-08",t:"\u60C5\u5831\u30BF\u30D6\u3092\u8FFD\u52A0\u3057\u305F",items:[
  "\u300C\u60C5\u5831\u300D\u30BF\u30D6\u3092\u8FFD\u52A0\u3002\u4ECA\u307E\u3067\u306E\u66F4\u65B0\u5C65\u6B74\u3068\u3001\u3067\u304D\u308B\u3053\u3068\u3092\u307E\u3068\u3081\u3066\u898B\u3089\u308C\u308B",
  "\u3044\u307E\u516C\u958B\u4E2D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u306F\u3001\u958B\u3044\u305F\u77AC\u9593\u306B\u30B5\u30FC\u30D0\u30FC\u304B\u3089\u81EA\u52D5\u3067\u8AAD\u307F\u8FBC\u3093\u3067\u8868\u793A\u3059\u308B",
  "\u305D\u308C\u3088\u308A\u524D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u306F\u3001\u305D\u306E\u884C\u3092\u62BC\u3057\u305F\u3068\u304D\u3060\u3051\u958B\u304F"
]},
{v:"3.46.1",d:"2026-10-08",t:"\u52D5\u753B\u306E\u5F85\u3061\u6642\u9593\u3092\u77ED\u304F\u3057\u305F",items:[
  "\u52D5\u753B\u306E\u914D\u4FE1\u3092Cloudflare\u306E\u7AEF\uFF08\u30A8\u30C3\u30B8\uFF09\u306B\u4FDD\u5B58\u3057\u3066\u30012\u56DE\u76EE\u4EE5\u964D\u306F\u8FD1\u304F\u304B\u3089\u5C4A\u304F\u3088\u3046\u306B\u3057\u305F",
  "\u6295\u7A3F\u4E00\u89A7\u30923\u79D2\u3060\u3051\u899A\u3048\u3066\u3001\u52D5\u753B\u3092\u914D\u308B\u3068\u304D\u306B\u6BCE\u56DE\u30B5\u30FC\u30D0\u30FC\u3092\u8AAD\u307E\u306A\u3044\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.46.0",d:"2026-10-08",t:"\u52D5\u753B\u914D\u4FE1\u3092\u7AEF\u3067\u30AD\u30E3\u30C3\u30B7\u30E5\u3067\u304D\u308B\u5F62\u306B\u4F5C\u308A\u66FF\u3048\u305F",items:[
  "\u30E1\u30C7\u30A3\u30A2\u914D\u4FE1\u306E\u51E6\u7406\u3092\u95A2\u6570\u306B\u5207\u308A\u51FA\u3057\u3001\u7AEF\u3067\u306E\u30AD\u30E3\u30C3\u30B7\u30E5\uFF08Cache API\uFF09\u3092\u631F\u3081\u308B\u3088\u3046\u306B\u3057\u305F",
  "Range\uFF08\u90E8\u5206\u53D6\u5F97\uFF09\u306E\u5FDC\u7B54\u306F\u305D\u306E\u307E\u307E\u7DAD\u6301\uFF08206\u3092\u8FD4\u3059\uFF09"
]},
{v:"3.45.1",d:"2026-10-08",t:"\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u3068\u3001iPad\u306E\u8868\u793A\u3092\u4F5C\u308A\u76F4\u3057\u305F",items:[
  "\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u304C\u300C\u540D\u7121\u3057\u300D\u306B\u306A\u308B\u554F\u984C\u3092\u4FEE\u6B63\uFF08\u30ED\u30B0\u30A4\u30F3\u4E2D\u306E\u4EBA\u3092ID\u304B\u3089\u7279\u5B9A\u3057\u3066\u9001\u308B\u3088\u3046\u306B\u3057\u305F\uFF09",
  "\u30B3\u30E1\u30F3\u30C8\u3092\u9001\u3063\u305F\u77AC\u9593\u306B\u3001\u30D5\u30A3\u30FC\u30C9\u5074\u306E\u4EF6\u6570\u30D0\u30C3\u30B8\u3082\u5897\u3048\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u52D5\u753B\u3092\u4E00\u6642\u505C\u6B62\u3057\u3066\u3044\u308B\u9593\u306F\u300110\u79D2\u9001\u308A\u306A\u3069\u306E\u64CD\u4F5C\u30D0\u30FC\u3092\u6D88\u3055\u306A\u3044\u3088\u3046\u306B\u3057\u305F",
  "iPad\u306E2\u30DA\u30A4\u30F3\uFF08LINE\u98A8\uFF09\u3092\u3001\u5B9F\u969B\u306E\u30AF\u30E9\u30B9\u540D\uFF08.app-shell / .nav-rail / .list-panel / .main-panel\uFF09\u3067\u7D44\u307F\u76F4\u3057\u305F"
]},
{v:"3.45.0",d:"2026-10-08",t:"Voom\u3092\u30B7\u30E7\u30FC\u30C8\u98A8\u306B\u3002\u97F3\u30FB\u5148\u982D\u518D\u751F\u30FB10\u79D2\u9001\u308A\u30FB\u30B7\u30FC\u30AF\u30D0\u30FC",items:[
  "Voom\u3092YouTube\u30B7\u30E7\u30FC\u30C8\u98A8\u306EUI\u306B\u5909\u66F4\uFF08\u8272\u306F\u9752 #2b8fff\uFF09\u3002\u3044\u3044\u306D\u30FB\u30B3\u30E1\u30F3\u30C8\u30FB\u5171\u6709\u30FB\u4FDD\u5B58\u3092\u7E26\u306B\u4E26\u3079\u305F",
  "\u753B\u9762\u306E\u3069\u3053\u304B\u30921\u56DE\u30BF\u30C3\u30D7\u3059\u308B\u3068\u3001\u4EE5\u964D\u306F\u52D5\u753B\u3092\u30BF\u30C3\u30D7\u3057\u306A\u304F\u3066\u3082\u97F3\u304C\u51FA\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u898B\u3048\u305F\u30AB\u30FC\u30C9\u306F\u5FC5\u305A0\u79D2\uFF08\u5148\u982D\uFF09\u304B\u3089\u518D\u751F\u3059\u308B\u3088\u3046\u306B\u3057\u305F",
  "10\u79D2\u9001\u308A\u30FB10\u79D2\u623B\u3057\uFF08\u30DC\u30BF\u30F3\u3068\u3001\u52D5\u753B\u306E\u5DE6\u53F3\u30C0\u30D6\u30EB\u30BF\u30C3\u30D7\uFF09",
  "\u30B7\u30FC\u30AF\u30D0\u30FC\u3092\u8FFD\u52A0\u3002\u30C9\u30E9\u30C3\u30B0\u3067\u597D\u304D\u306A\u4F4D\u7F6E\u306B\u98DB\u3079\u308B\u3002\u518D\u751F\u4F4D\u7F6E\u3068\u6B8B\u308A\u6642\u9593\u3092\u8868\u793A",
  "\u8AAD\u307F\u8FBC\u307F\u4E2D\u306F\u30AF\u30EB\u30AF\u30EB\u3092\u8868\u793A\u3002\u6B21\u306E\u52D5\u753B\u3092\u5148\u306B\u8AAD\u307F\u8FBC\u3080\u3088\u3046\u306B\u3057\u305F",
  "\u8AAD\u307F\u53D6\u308A\u7CFB\u306E\u30C7\u30FC\u30BF\u3092localStorage\u306B\u4FDD\u5B58\u3057\u3001\u6B21\u306B\u958B\u3044\u305F\u3068\u304D\u306F\u5148\u306B\u8868\u793A\u3057\u3066\u304B\u3089\u65B0\u3057\u3044\u5185\u5BB9\u306B\u7F6E\u304D\u63DB\u3048\u308B\u3088\u3046\u306B\u3057\u305F",
  "iPad\u306E2\u30DA\u30A4\u30F3\u8868\u793A\uFF08\u5DE6\uFF1D\u4E00\u89A7\u3001\u53F3\uFF1D\u30C8\u30FC\u30AF\uFF09"
]},
{v:"3.44.0",d:"2026-10-08",t:"Voom\u306E\u52D5\u753B\u3092\u81EA\u52D5\u518D\u751F\u30FB\u30EB\u30FC\u30D7\u306B",items:[
  "Voom\u306E\u52D5\u753B\u3092\u81EA\u52D5\u518D\u751F\uFF0B\u30EB\u30FC\u30D7\u306B\u3057\u305F\uFF08\u898B\u3048\u3066\u3044\u308B\u30AB\u30FC\u30C9\u306E\u52D5\u753B\u3060\u3051\u518D\u751F\uFF09",
  "\u5225\u306E\u6295\u7A3F\u3084\u30DB\u30FC\u30E0\u306B\u623B\u3063\u305F\u3068\u304D\u306B\u3001\u524D\u306E\u52D5\u753B\u304C\u6B62\u307E\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u6587\u5B57\u3060\u3051\u306E\u6295\u7A3F\u306E\u300C\u66F8\u304B\u308C\u308B\u6F14\u51FA\u300D\u3092\u3001\u30AB\u30FC\u30C9\u304C\u898B\u3048\u305F\u3068\u304D\u306B\u5B9F\u884C\u3059\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.43.0",d:"2026-10-08",t:"\u52D5\u753B\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u304C\u9032\u307E\u306A\u3044\u554F\u984C\u3092\u4FEE\u6B63",items:[
  "\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u304C\u9014\u4E2D\u3067\u6B62\u307E\u308B\u539F\u56E0\uFF08\u30C1\u30E3\u30F3\u30AF\u306E\u5927\u304D\u3055\u306E\u98DF\u3044\u9055\u3044\uFF09\u3092\u4FEE\u6B63",
  "\u30C1\u30E3\u30F3\u30AF\u30922MB\u306B\u3057\u3066\u3001\u9032\u6357\u304C\u3053\u307E\u3081\u306B\u52D5\u304F\u3088\u3046\u306B\u3057\u305F",
  "1\u56DE\u306E\u9001\u4FE1\u306B60\u79D2\u306E\u30BF\u30A4\u30E0\u30A2\u30A6\u30C8\u3092\u4ED8\u3051\u3001\u5931\u6557\u3057\u305F\u3089\u81EA\u52D5\u3067\u9001\u308A\u76F4\u3059\u3088\u3046\u306B\u3057\u305F",
  "\u9032\u6357\u3092MB\u8868\u793A\u306B\u3057\u305F"
]},
{v:"3.42.0",d:"2026-10-08",t:"Voom\u306E\u30B3\u30E1\u30F3\u30C8\u306B\u540D\u524D\u304C\u51FA\u308B\u3088\u3046\u306B",items:[
  "\u30B3\u30E1\u30F3\u30C8\u306B\u30E6\u30FC\u30B6\u30FCID\u3084\u7A7A\u304C\u5165\u3063\u3066\u3044\u3066\u3082\u3001\u30B5\u30FC\u30D0\u30FC\u304C\u8868\u793A\u540D\u306B\u89E3\u6C7A\u3057\u3066\u8FD4\u3059\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.41.1",d:"2026-10-08",t:"\u901A\u8A71\u304C\u300C\u63A5\u7D9A\u4E2D\u300D\u3067\u6B62\u307E\u308B\u554F\u984C\uFF08\u305D\u306E2\uFF09",items:[
  "KV\u306E\u4E00\u89A7\u53D6\u5F97\u304C\u53E4\u3044\u5024\u3092\u8FD4\u3059\u3053\u3068\u304C\u3042\u308B\u305F\u3081\u3001\u5B8C\u5168\u4E00\u81F4\u306E\u30AD\u30FC\u306B\u5207\u308A\u66FF\u3048\u3066\u4FE1\u53F7\u304C\u5C4A\u304F\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.41.0",d:"2026-10-08",t:"\u901A\u8A71\u304C\u300C\u767A\u4FE1\u4E2D\uFF0F\u63A5\u7D9A\u4E2D\u300D\u3067\u6B62\u307E\u308B\u554F\u984C",items:[
  "\u901A\u8A71\u306E\u4FE1\u53F7\uFF08offer / answer / ICE\uFF09\u3092\u30B5\u30FC\u30D0\u30FC\u7D4C\u7531\u3067\u3084\u308A\u53D6\u308A\u3059\u308B\u7D4C\u8DEF\u3092\u8FFD\u52A0\u3057\u305F"
]},
{v:"3.40.0",d:"2026-10-08",t:"\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u901F\u304F\u3057\u305F",items:[
  "\u30D5\u30A1\u30A4\u30EB\u30923\u672C\u540C\u6642\u306B\u9001\u308B\u3088\u3046\u306B\u3057\u305F\uFF08\u6700\u59273\u500D\uFF09",
  "\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E2D\u306E\u9032\u6357\u3092\uFF05\u3067\u8868\u793A\u3059\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.39.0",d:"2026-10-08",t:"URL\u30EA\u30F3\u30AF\u3068\u30D1\u30B9\u30EF\u30FC\u30C9\u306E\u4E0D\u5177\u5408",items:[
  "\u30C1\u30E3\u30C3\u30C8\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u5185\u306EURL\u3092\u30BF\u30C3\u30D7\u3059\u308B\u3068\u958B\u3051\u308B\u3088\u3046\u306B\u3057\u305F\uFF08https / www / .com / .jp \u306A\u3069\uFF09",
  "\u65B0\u898F\u767B\u9332\u6642\u306B\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u4FDD\u5B58\u3055\u308C\u306A\u3044\u4E0D\u5177\u5408\u3092\u4FEE\u6B63",
  "\u30D1\u30B9\u30EF\u30FC\u30C9\u672A\u8A2D\u5B9A\u306E\u4EBA\u3092\u300C\u672A\u8A2D\u5B9A\u300D\u3068\u8868\u793A\u3057\u3001\u307E\u3068\u3081\u3066\u8A2D\u5B9A\u3067\u304D\u308B\u30DC\u30BF\u30F3\u3092\u8FFD\u52A0"
]},
{v:"3.38.0",d:"2026-10-08",t:"\u6A2A\u5411\u304D\u306E\u66F4\u65B0\u901A\u77E5\u3068Keep\u30E1\u30E2",items:[
  "\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u901A\u77E5\u304C\u6A2A\u5411\u304D\u3067\u6D88\u3048\u308B\u554F\u984C\u3092\u4FEE\u6B63\uFF08\u30B9\u30AF\u30ED\u30FC\u30EB\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F\uFF09",
  "\u30C8\u30FC\u30AF\u753B\u9762\u304B\u3089Keep\u30E1\u30E2\u3092\u958B\u3051\u308B\u30DC\u30BF\u30F3\u3092\u8FFD\u52A0",
  "\u52D5\u753B\u306E\u6295\u7A3F\u4E0A\u9650\u3092300MB\u304B\u3089500MB\u306B\u4E0A\u3052\u305F"
]},
{v:"3.37.0",d:"2026-10-08",t:"\u9577\u3044\u52D5\u753B\u3092\u6295\u7A3F\u3067\u304D\u308B\u3088\u3046\u306B",items:[
  "1\u5206\u3092\u8D85\u3048\u308B\u9577\u3044\u52D5\u753B\u304C\u6295\u7A3F\u3067\u304D\u306A\u304B\u3063\u305F\u306E\u3092\u4FEE\u6B63\uFF08\u4FDD\u5B58\u3092\u90E8\u54C1\u3054\u3068\u306B\u5206\u5272\u3059\u308B\u65B9\u5F0F\u306B\u5909\u66F4\u3001\u4FDD\u5B58\u671F\u959330\u65E5\uFF09",
  "\u52D5\u753B\u306E\u30B7\u30FC\u30AF\uFF08\u65E9\u9001\u308A\u30FB\u9014\u4E2D\u518D\u751F\uFF09\u306B\u5BFE\u5FDC",
  "\u6295\u7A3F\u3092\u524A\u9664\u3059\u308B\u3068\u3001\u90E8\u54C1\u3082\u4E00\u7DD2\u306B\u6D88\u3048\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.36.2",d:"2026-10-08",t:"\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u3067\u5B9F\u969B\u306E\u4E2D\u8EAB\u3092\u898B\u3089\u308C\u308B\u3088\u3046\u306B",items:[
  "\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u306E\u4F1A\u8A71\u76E3\u8996\u3067\u3001\u5B9F\u969B\u306E\u30C8\u30FC\u30AF\u3068\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u898B\u3089\u308C\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u8AA4Ban\u7533\u3057\u7ACB\u3066\u306E\u4E00\u89A7\u3068\u300C\u5BFE\u5FDC\u6E08\u307F\u300D\u306B\u3059\u308B\u64CD\u4F5C\u3092\u5B9F\u969B\u306B\u52D5\u304F\u3088\u3046\u306B\u3057\u305F",
  "\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u306B\u4FDD\u5B58\u5BB9\u91CF\u306E\u4F7F\u7528\u91CF\u3092\u8868\u793A\u3059\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.36.0",d:"2026-10-08",t:"\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u3092BlueTalk\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u4F7F\u3048\u308B\u3088\u3046\u306B",items:[
  "\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\uFF08/admin.html\uFF09\u3092\u3001BlueTalk\u306E\u7BA1\u7406\u8005\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u4F7F\u3048\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u3067\u30D1\u30B9\u30EF\u30FC\u30C9\u5909\u66F4\u30FBBan\u30FB\u8A8D\u8A3C\u30FB\u79F0\u53F7\u30FB\u5E83\u544A\u306E\u30AA\u30F3\u30AA\u30D5\u304C\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.35.5",d:"2026-10-08",t:"\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u306E\u8868\u793A\u304F\u305A\u308C\u3092\u4FEE\u6B63",items:[
  "\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u306E\u300C\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5909\u66F4\u300D\u6B04\u304C\u8868\u793A\u3055\u308C\u3066\u3044\u306A\u304B\u3063\u305F\u306E\u3092\u4FEE\u6B63"
]},
{v:"3.35.4",d:"2026-10-08",t:"\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u304C\u958B\u304B\u306A\u3044\u91CD\u5927\u30D0\u30B0\u3092\u4FEE\u6B63",items:[
  "\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u304C\u958B\u304B\u306A\u304B\u3063\u305F\u91CD\u5927\u30D0\u30B0\u3092\u4FEE\u6B63",
  "\u7BA1\u7406\u8005\u30D1\u30B9\u30EF\u30FC\u30C9\u306E\u5909\u66F4\u304C\u4FDD\u5B58\u3055\u308C\u306A\u3044\u30D0\u30B0\u3092\u4FEE\u6B63\uFF08\u30DC\u30BF\u30F3\u306E\u51E6\u7406\u304C\u672A\u63A5\u7D9A\u3060\u3063\u305F\uFF09"
]},
{v:"3.35.3",d:"2026-10-08",t:"\u30B3\u30E1\u30F3\u30C8\u6B04\u3068\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u3092\u78BA\u5B9F\u306B\u958B\u304F\u3088\u3046\u306B",items:[
  "\u30B3\u30E1\u30F3\u30C8\u30DC\u30BF\u30F3\u3092\u62BC\u3059\u3068\u3001\u30B3\u30E1\u30F3\u30C8\u6B04\u304C\u5FC5\u305A\u958B\u304F\u3088\u3046\u306B\u3057\u305F",
  "\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u3092\u62BC\u3059\u3068\u5FC5\u305A\u958B\u304F\u3088\u3046\u306B\u3057\u305F\uFF08\u958B\u304B\u306A\u3044\u3068\u304D\u306F\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u3078\uFF09"
]},
{v:"3.35.1",d:"2026-10-07",t:"Voom\u306E\u30DC\u30BF\u30F3\u304C\u53CD\u5FDC\u3057\u306A\u3044\u554F\u984C",items:[
  "\u30B3\u30E1\u30F3\u30C8\u30DC\u30BF\u30F3\u3092\u62BC\u3057\u3066\u3082\u958B\u304B\u306A\u304B\u3063\u305F\u306E\u3092\u4FEE\u6B63",
  "\u3044\u3044\u306D\u30DC\u30BF\u30F3\u3068\u30B3\u30E1\u30F3\u30C8\u30DC\u30BF\u30F3\u304C\u62BC\u3057\u3066\u3082\u53CD\u5FDC\u3057\u306A\u304B\u3063\u305F\u306E\u3092\u4FEE\u6B63",
  "Voom\u306E\u30B3\u30E1\u30F3\u30C8\u30DC\u30BF\u30F3\u304C\u898B\u306B\u304F\u304B\u3063\u305F\u306E\u3092\u76F4\u3057\u305F\uFF08\u7D75\u6587\u5B57\u30DC\u30BF\u30F3\uFF0B\u4EF6\u6570\uFF09"
]},
{v:"3.35.0",d:"2026-10-07",t:"Voom\u306B\u8907\u6570\u30D5\u30A1\u30A4\u30EB\u3068\u3001\u66F8\u304B\u308C\u308B\u6F14\u51FA",items:[
  "Voom\u306E\u6295\u7A3F\u306B\u6700\u59275\u500B\u307E\u3067\u30D5\u30A1\u30A4\u30EB\u3092\u4ED8\u3051\u3089\u308C\u308B\u3088\u3046\u306B\u3057\u305F\uFF08\u5F79\u5272\uFF1A\u30B5\u30E0\u30CD\u30A4\u30EB\uFF0F\u5185\u5BB9\uFF0F\u914D\u5E03\u7269\uFF09",
  "\u6587\u5B57\u3060\u3051\u306E\u6295\u7A3F\u306F\u3001\u81EA\u52D5\u30671\u6587\u5B57\u305A\u3064\u66F8\u304B\u308C\u308B\u6F14\u51FA",
  "\u914D\u5E03\u7269\u306F\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u30DC\u30BF\u30F3\u304B\u3089\u305D\u306E\u307E\u307E\u4FDD\u5B58\u3067\u304D\u308B",
  "\u30DE\u30A4\u30DA\u30FC\u30B8\u306B\u300C\u304B\u3093\u308A\u3057\u3083\u30E1\u30CB\u30E5\u30FC\u300D\u30DC\u30BF\u30F3\u3092\u8FFD\u52A0\uFF08\u540D\u524D\u30BF\u30C3\u30D7\u3067\u3082\u958B\u304F\uFF09"
]},
{gap:true,t:"v3.19\u301Cv3.34 \u306E\u8A18\u9332\u306F\u6B8B\u3063\u3066\u3044\u306A\u3044",items:[
  "\u958B\u767A\u30E1\u30E2\u3092\u6B8B\u3057\u3066\u3044\u306A\u304B\u3063\u305F\u671F\u9593\u3067\u3059\u3002\u756A\u53F7\u306F\u9032\u3093\u3067\u3044\u307E\u3059\u304C\u3001\u3069\u306E\u7248\u3067\u4F55\u3092\u5165\u308C\u305F\u304B\u306F\u5206\u304B\u308A\u307E\u305B\u3093\u3002",
  "\u3053\u306E\u671F\u9593\u306B\u5165\u3063\u305F\u3053\u3068\u304C\u5206\u304B\u3063\u3066\u3044\u308B\u6A5F\u80FD\uFF1A\u30C1\u30E3\u30C3\u30C8\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u9577\u62BC\u3057\u3067\u9001\u4FE1\u53D6\u308A\u6D88\u3057\uFF08\u81EA\u5206\u306E\u307F\uFF09\uFF0F\u30C8\u30FC\u30AF\u524A\u9664\u30FB\u30B0\u30EB\u30FC\u30D7\u8131\u9000\u3092\u9577\u62BC\u3057\u30E1\u30CB\u30E5\u30FC\u304B\u3089\uFF0F\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u306B\u5F93\u6765\u306E\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\uFF08Ban\u30FB\u30A2\u30AB\u30A6\u30F3\u30C8\u524A\u9664\u30FB\u79F0\u53F7\uFF09\u3092\u623B\u3057\u305F"
]},
{v:"3.18.2",d:"2026-10-07",t:"\u9577\u62BC\u3057\u30E1\u30CB\u30E5\u30FC\u306E\u518D\u30D0\u30A4\u30F3\u30C9",items:[
  "\u914D\u4FE1HTML\u306F\u4E0A\u6D41\u7531\u6765\u306E\u305F\u3081\u3001\u9577\u62BC\u3057\u306E\u518D\u30D0\u30A4\u30F3\u30C9\u3092\u30EF\u30FC\u30AB\u30FC\u306EHTML\u7F6E\u63DB\u3067\u9069\u7528\u3059\u308B\u3088\u3046\u306B\u3057\u305F\uFF081.2\u79D2\u9593\u9694\u306730\u79D2\u30EA\u30C8\u30E9\u30A4\uFF09"
]},
{v:"3.18.1",d:"2026-10-07",t:"\u5E83\u544A\u505C\u6B62\u306E\u526F\u4F5C\u7528\u3092\u4FEE\u6B63",items:[
  "\u5E83\u544A\u306E\u8D77\u52D5\u547C\u3073\u51FA\u3057\u3092\u6D88\u3057\u305F\u3053\u3068\u3067\u30A2\u30D7\u30EA\u5168\u4F53\u304C\u521D\u671F\u5316\u3055\u308C\u306A\u304F\u306A\u3063\u3066\u3044\u305F\u554F\u984C\u3092\u4FEE\u6B63\uFF08\u9577\u62BC\u3057\u30E1\u30CB\u30E5\u30FC\u304C\u51FA\u306A\u304B\u3063\u305F\u539F\u56E0\uFF09",
  "\u5E83\u544A\u306F\u30D5\u30E9\u30B0\u3067\u505C\u6B62\u3059\u308B\u65B9\u5F0F\u306B\u5909\u66F4",
  "\u9577\u62BC\u3057\u30E1\u30CB\u30E5\u30FC\u306E\u30D0\u30A4\u30F3\u30C9\u3092\u30EA\u30C8\u30E9\u30A4\u3059\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.17.1",d:"2026-10-06",t:"\u5E83\u544A\u306E\u81EA\u52D5\u8D77\u52D5\u3060\u3051\u3092\u6B62\u3081\u305F",items:[
  "\u5E83\u544A\u30E2\u30B8\u30E5\u30FC\u30EB\u306E\u81EA\u52D5\u8D77\u52D5\u306E\u547C\u3073\u51FA\u3057\u3060\u3051\u3092\u914D\u4FE1HTML\u304B\u3089\u9664\u53BB\u3057\u305F\uFF08\u30B3\u30FC\u30C9\u81EA\u4F53\u306F\u6B8B\u3057\u305F\uFF09"
]},
{v:"3.17.0",d:"2026-10-06",t:"\u5E83\u544A\u3092\u505C\u6B62",items:[
  "\u5E83\u544A\u6A5F\u80FD\u3092\u505C\u6B62\u3057\u305F\uFF08\u3053\u306E\u7248\u306F\u6B21\u306E\u7248\u3067\u64A4\u56DE\uFF09"
]},
{v:"3.16.0",d:"2026-10-06",t:"\u30C1\u30E3\u30C3\u30C8\u9001\u4FE1\u304C\u5C4A\u304B\u306A\u3044\u539F\u56E0\u3092\u8FFD\u3063\u305F",items:[
  "\u9001\u4FE1\u95A2\u6570\uFF08sendMessage\uFF09\u3092\u5305\u307F\u3001\u5931\u6557\u3057\u305F\u3068\u304D\u306B\u7406\u7531\u3092\u30B5\u30FC\u30D0\u30FC\u306E\u30ED\u30B0\u3078\u8A18\u9332\u3059\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u30E1\u30C7\u30A3\u30A2\u306EURL\u5316\u3092 media_data / attachment_url / sticker_url \u306E3\u3064\u306B\u62E1\u5F35"
]},
{v:"3.15.0",d:"2026-10-06",t:"\u901A\u4FE1\u306E\u632F\u308A\u5206\u3051\u3092\u30A2\u30D7\u30EA\u672C\u4F53\u3088\u308A\u5148\u306B",items:[
  "\u30A2\u30D7\u30EA\u672C\u4F53\u304C\u8D77\u52D5\u6642\u306Bfetch\u3092\u675F\u7E1B\u3059\u308B\u305F\u3081\u3001\u632F\u308A\u5206\u3051\u3092head\u306B\u79FB\u3057\u3066\u5148\u306B\u4E0A\u66F8\u304D\u3059\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.14.0",d:"2026-10-06",t:"\u5927\u304D\u3044\u753B\u50CF\u306E\u9001\u4FE1\u5931\u6557\u3092\u4FEE\u6B63",items:[
  "\u753B\u50CF\u3092\u30E1\u30C3\u30BB\u30FC\u30B8\u672C\u6587\u306B\u6570MB\u8A70\u3081\u308B\u3068\u30B5\u30FC\u30D0\u30FC\u304C500\u3092\u8FD4\u3057\u3066\u3044\u305F\u305F\u3081\u3001KV\u306B\u4FDD\u5B58\u3057\u3066URL\u306B\u7F6E\u304D\u63DB\u3048\u308B\u3088\u3046\u306B\u3057\u305F",
  "GET /btx/chatmedia/{id} \u3067\u753B\u50CF\u3092\u914D\u4FE1"
]},
{v:"3.13.0",d:"2026-10-06",t:"\u901A\u4FE1\u306E\u632F\u308A\u5206\u3051\u3092\u62E1\u5F35",items:[
  "\u3069\u306E\u30AA\u30EA\u30B8\u30F3\u3067\u958B\u3044\u3066\u3082\u3001\u5168\u90E8\u306EAPI\u547C\u3073\u51FA\u3057\u304C\u6B63\u3057\u3044\u30B5\u30FC\u30D0\u30FC\u3092\u901A\u308B\u3088\u3046\u306B\u3057\u305F",
  "\u7AEF\u672B\u3067\u8D77\u304D\u305F\u4F8B\u5916\u3092\u30B5\u30FC\u30D0\u30FC\u306E\u30ED\u30B0\u306B\u8A18\u9332\u3059\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.12.0",d:"2026-10-06",t:"LINE\u30B9\u30BF\u30F3\u30D7\u306E\u53D6\u308A\u8FBC\u307F\u3092\u4FEE\u5FA9",items:[
  "\u30B9\u30BF\u30F3\u30D7\u53D6\u308A\u8FBC\u307F\u304C\u300C\u6709\u6599\u30FB\u5730\u57DF\u5236\u9650\u300D\u3068\u8AA4\u5224\u5B9A\u3057\u3066\u3044\u305F\u306E\u3092\u3001\u516C\u5F0F\u306E meta.json \u3092\u76F4\u63A5\u8AAD\u3080\u65B9\u5F0F\u3067\u4FEE\u5FA9\u3057\u305F"
]},
{v:"3.11.0",d:"2026-10-06",t:"\u5199\u771F\u6295\u7A3F\u304C\u5931\u6557\u3059\u308B\u771F\u306E\u539F\u56E0",items:[
  "CORS\u306E\u8A31\u53EF\u30E1\u30BD\u30C3\u30C9\u306BPUT\u304C\u7121\u304F\u3001\u5225\u30AA\u30EA\u30B8\u30F3\u304B\u3089\u30C1\u30E3\u30F3\u30AF\u9001\u4FE1\u3060\u3051\u304C\u5F3E\u304B\u308C\u3066\u3044\u305F\u306E\u3092\u4FEE\u6B63",
  "\u30C1\u30E3\u30F3\u30AF\u9001\u4FE1\u3092POST\u306B\u5909\u66F4\uFF08PUT\u3068POST\u306E\u4E21\u65B9\u3092\u53D7\u3051\u4ED8\u3051\u308B\uFF09"
]},
{v:"3.10.0",d:"2026-10-06",t:"\u6B63\u3057\u3044API\u306E\u5834\u6240\u3092\u81EA\u52D5\u3067\u6C7A\u3081\u308B",items:[
  "\u8D77\u52D5\u6642\u306BAPI\u306E\u6B63\u3057\u3044\u6240\u5728\u5730\u3092\u81EA\u52D5\u3067\u6C7A\u3081\u308B\u3088\u3046\u306B\u3057\u305F\uFF08\u3069\u306E\u753B\u9762\u304B\u3089\u958B\u3044\u3066\u3082\u6295\u7A3F\u304C\u6B63\u3057\u3044\u30B5\u30FC\u30D0\u30FC\u3078\u5C4A\u304F\uFF09",
  "\u7AEF\u672B\u5074\u306E\u5931\u6557\u3092\u30B5\u30FC\u30D0\u30FC\u306E\u30ED\u30B0\u306B\u8A18\u9332\u3059\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.9.0",d:"2026-10-06",t:"\u30D5\u30A1\u30A4\u30EB\u306E\u5206\u5272\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9",items:[
  "\u30D5\u30A1\u30A4\u30EB\u30921.4MB\u305A\u3064\u306B\u5206\u3051\u3066\u9001\u308B\u65B9\u5F0F\u306B\u5909\u66F4",
  "\u5931\u6557\u3057\u305F\u90E8\u5206\u3060\u3051\u81EA\u52D5\u3067\u9001\u308A\u76F4\u3059\u3088\u3046\u306B\u3057\u305F",
  "\u30C6\u30AD\u30B9\u30C8\u3060\u3051\u306E\u6295\u7A3F\u30821\u56DE\u3060\u3051\u81EA\u52D5\u30EA\u30C8\u30E9\u30A4\u3059\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.8.0",d:"2026-10-06",t:"\u5199\u771F\u6295\u7A3F\u306E\u5931\u6557\u3092\u4FEE\u6B63",items:[
  "8MB\u306E\u5199\u771F\u3067\u30B5\u30FC\u30D0\u30FC\u304C\u843D\u3061\u3066\u3044\u305F\u554F\u984C\u3092\u4FEE\u6B63\uFF08base64\u5316\u3092\u3084\u3081\u3001\u30D0\u30A4\u30CA\u30EA\u306E\u307E\u307E\u4FDD\u5B58\uFF09",
  "\u5199\u771F\u3092\u9001\u308B\u524D\u306B\u81EA\u52D5\u3067\u8EFD\u91CF\u5316\u3059\u308B\u3088\u3046\u306B\u3057\u305F\uFF08\u6700\u9577\u8FBA1600px\u30FBJPEG85%\uFF09",
  "\u7BA1\u7406\u8005\u304C\u6295\u7A3F\u3068\u30E1\u30C7\u30A3\u30A2\u3092\u524A\u9664\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F"
]},
{v:"3.7.0",d:"2026-10-05",t:"\u30B9\u30BF\u30F3\u30D7\u53D6\u308A\u8FBC\u307F\u3092\u5237\u65B0",items:[
  "\u30B9\u30BF\u30F3\u30D7\u53D6\u308A\u8FBC\u307F\u3092\u516C\u5F0F meta.json \u306E\u76F4\u8AAD\u307F\u65B9\u5F0F\u306B\u5237\u65B0",
  "line.me/S/sticker \u306E\u5171\u6709\u30EA\u30F3\u30AF\u306B\u3082\u5BFE\u5FDC"
]}
];



/* ============================================================
   \u3067\u304D\u308B\u3053\u3068\u30AB\u30BF\u30ED\u30B0
   ============================================================ */
const FEATURES = [
{em:"\u{1F4AC}",h:"\u30C1\u30E3\u30C3\u30C8",sub:"\u3075\u3060\u3093\u306E\u4F1A\u8A71",items:[
  {t:"\u30C6\u30AD\u30B9\u30C8\u30FB\u5199\u771F\u30FB\u52D5\u753B\u30FB\u30D5\u30A1\u30A4\u30EB\u30FB\u30B9\u30BF\u30F3\u30D7\u3092\u9001\u308C\u308B",hi:1},
  {t:"\u30E1\u30C3\u30BB\u30FC\u30B8\u5185\u306EURL\u3092\u30BF\u30C3\u30D7\u3067\u958B\u3051\u308B",hi:1},
  {t:"\u9577\u62BC\u3057\u3067\u9001\u4FE1\u3092\u53D6\u308A\u6D88\u305B\u308B\uFF08\u81EA\u5206\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u3060\u3051\uFF09"},
  {t:"\u30C8\u30FC\u30AF\u524A\u9664\u30FB\u30B0\u30EB\u30FC\u30D7\u8131\u9000\u3092\u9577\u62BC\u3057\u30E1\u30CB\u30E5\u30FC\u304B\u3089"},
  {t:"\u30B0\u30EB\u30FC\u30D7\u3092\u4F5C\u308C\u308B\u30FB\u30E1\u30F3\u30D0\u30FC\u3092\u898B\u3089\u308C\u308B"},
  {t:"Keep\u30E1\u30E2\uFF08\u81EA\u5206\u3060\u3051\u304C\u898B\u3089\u308C\u308B\u30E1\u30E2\uFF09",hi:1}
]},
{em:"\u{1F3AC}",h:"Voom",sub:"\u305F\u3066\u30B9\u30AF\u30ED\u30FC\u30EB\u306E\u6295\u7A3F",items:[
  {t:"\u30B7\u30E7\u30FC\u30C8\u98A8\u306E\u5168\u753B\u9762\u518D\u751F\uFF08\u8272\u306F\u9752\uFF09",hi:1},
  {t:"\u81EA\u52D5\u518D\u751F\u30FB\u30EB\u30FC\u30D7\u3002\u898B\u3048\u3066\u3044\u308B\u30AB\u30FC\u30C9\u3060\u3051\u52D5\u304F",hi:1},
  {t:"\u753B\u9762\u30921\u56DE\u30BF\u30C3\u30D7\u3059\u308C\u3070\u97F3\u304C\u51FA\u308B",hi:1},
  {t:"10\u79D2\u9001\u308A\uFF0F\u623B\u3057\uFF08\u30DC\u30BF\u30F3\u3068\u30C0\u30D6\u30EB\u30BF\u30C3\u30D7\uFF09",hi:1},
  {t:"\u30B7\u30FC\u30AF\u30D0\u30FC\u3067\u597D\u304D\u306A\u4F4D\u7F6E\u306B\u98DB\u3079\u308B",hi:1},
  {t:"\u5199\u771F\u30FB\u52D5\u753B\u30FB\u30D5\u30A1\u30A4\u30EB\u3092\u6700\u59275\u3064\u3001\u5F79\u5272\u3064\u304D\u3067\u6295\u7A3F"},
  {t:"\u3044\u3044\u306D\u30FB\u30B3\u30E1\u30F3\u30C8\u30FB\u5171\u6709\u30FB\u4FDD\u5B58"},
  {t:"\u914D\u5E03\u7269\u306F\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u30DC\u30BF\u30F3\u304B\u3089\u4FDD\u5B58"},
  {t:"\u6587\u5B57\u3060\u3051\u306E\u6295\u7A3F\u306F1\u6587\u5B57\u305A\u3064\u66F8\u304B\u308C\u308B\u6F14\u51FA"}
]},
{em:"\u{1F4DE}",h:"\u901A\u8A71",sub:"\u30C6\u30EC\u30D3\u96FB\u8A71",items:[
  {t:"1\u5BFE1\u306E\u30C6\u30EC\u30D3\u96FB\u8A71",hi:1},
  {t:"\u30DE\u30A4\u30AF\u30FB\u30AB\u30E1\u30E9\u306E\u5165\u5207"},
  {t:"\u5207\u308C\u3066\u3082\u518D\u63A5\u7D9A\u3059\u308B\u4ED5\u7D44\u307F"}
]},
{em:"\u26A1",h:"\u901F\u3055\u30FB\u5B89\u5B9A",sub:"\u88CF\u5074\u306E\u5DE5\u592B",items:[
  {t:"\u52D5\u753B\u306E\u914D\u4FE1\u3092\u7AEF\uFF08\u30A8\u30C3\u30B8\uFF09\u306B\u30AD\u30E3\u30C3\u30B7\u30E5",hi:1},
  {t:"\u6295\u7A3F\u4E00\u89A7\u30923\u79D2\u3060\u3051\u899A\u3048\u3066\u3001\u7121\u99C4\u306A\u8AAD\u307F\u8FBC\u307F\u3092\u6E1B\u3089\u3059",hi:1},
  {t:"\u8AAD\u307F\u53D6\u308A\u30C7\u30FC\u30BF\u3092\u7AEF\u672B\u306B\u4FDD\u5B58\u3057\u3001\u6B21\u306F\u5148\u306B\u8868\u793A",hi:1},
  {t:"\u30D5\u30A1\u30A4\u30EB\u3092\u5206\u5272\u3057\u3066\u9001\u308B\uFF0F3\u672C\u540C\u6642\u306B\u9001\u308B"},
  {t:"\u5931\u6557\u3057\u305F\u90E8\u5206\u3060\u3051\u81EA\u52D5\u3067\u9001\u308A\u76F4\u3059"},
  {t:"\u901A\u4FE1\u3067\u304D\u306A\u3044\u3068\u304D\u306F\u753B\u9762\u306E\u30D0\u30C3\u30AF\u30A2\u30C3\u30D7\u3092\u8868\u793A"}
]},
{em:"\u{1F3A8}",h:"\u898B\u305F\u76EE",sub:"\u81EA\u5206\u597D\u307F\u306B",items:[
  {t:"iPad\u306E2\u30DA\u30A4\u30F3\u8868\u793A\uFF08\u5DE6\uFF1D\u4E00\u89A7\u3001\u53F3\uFF1D\u30C8\u30FC\u30AF\uFF09",hi:1},
  {t:"\u30C0\u30FC\u30AF\u30E2\u30FC\u30C9\u306B\u8FFD\u5F93"},
  {t:"\u81EA\u5206\u306E\u30C6\u30FC\u30DE\u30AB\u30E9\u30FC\u3092\u9078\u3079\u308B"},
  {t:"\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u901A\u77E5\uFF08\u66F4\u65B0\u4E2D\u306F\u30D0\u30CA\u30FC\u8868\u793A\uFF09"}
]},
{em:"\u{1F510}",h:"\u30A2\u30AB\u30A6\u30F3\u30C8",sub:"\u30ED\u30B0\u30A4\u30F3\u307E\u308F\u308A",items:[
  {t:"\u65B0\u898F\u767B\u9332\u30FB\u30ED\u30B0\u30A4\u30F3\uFF08ID\u307E\u305F\u306F\u540D\u524D\u3067\u5165\u308C\u308B\uFF09"},
  {t:"\u30D1\u30B9\u30EF\u30FC\u30C9\u672A\u8A2D\u5B9A\u306E\u8868\u793A\u3068\u3001\u307E\u3068\u3081\u3066\u8A2D\u5B9A"},
  {t:"Pro\uFF08\u5E83\u544A\u306A\u3057\uFF09\u306E\u4ED8\u4E0E"}
]},
{em:"\u{1F6E0}",h:"\u7BA1\u7406\u8005",sub:"\u904B\u55B6\u306E\u305F\u3081\u306E\u6A5F\u80FD",items:[
  {t:"\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\uFF08/admin.html\uFF09",hi:1},
  {t:"\u4F1A\u8A71\u306E\u76E3\u8996\uFF08\u5B9F\u969B\u306E\u30C8\u30FC\u30AF\u3068\u30E1\u30C3\u30BB\u30FC\u30B8\uFF09",hi:1},
  {t:"Ban\u30FBBan\u89E3\u9664\u30FB\u5F37\u5236\u524A\u9664"},
  {t:"\u8AA4Ban\u306E\u7533\u3057\u7ACB\u3066\u4E00\u89A7\u3068\u5BFE\u5FDC"},
  {t:"\u8A8D\u8A3C\u30D0\u30C3\u30B8\u30FB\u79F0\u53F7"},
  {t:"\u5E83\u544A\u306E\u30AA\u30F3\u30AA\u30D5\uFF08\u5168\u4F53\u30FB\u500B\u4EBA\uFF09"},
  {t:"\u4FDD\u5B58\u5BB9\u91CF\u3068\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E0A\u9650\u306E\u8868\u793A"}
]}
];



/* ============================================================
   \u63CF\u753B
   ============================================================ */
const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CHEV = '<span class="chev" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3 6l5 5 5-5"/></svg></span>';
const API = 'https://bluetalk.by-youhei.workers.dev/btx/version';

/* \u30B5\u30FC\u30D0\u30FC\u306B\u5C4A\u304B\u306A\u304B\u3063\u305F\u3068\u304D\u306B\u51FA\u3059\u5185\u5BB9\uFF08\u3053\u306E\u30DA\u30FC\u30B8\u306E\u5148\u982D\u306E\u9805\u76EE\u3068\u540C\u3058\uFF09 */
const FALLBACK = { version: HISTORY[0].v, title: HISTORY[0].t, items: HISTORY[0].items };

const itemsHTML = items => '<ul>' + items.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
const entryFor = ver => HISTORY.find(h => h.v === ver) || null;

/* ---------- \u3044\u307E\u516C\u958B\u4E2D\u3088\u308A\u524D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\uFF08\u9589\u3058\u3066\u304A\u304F\uFF09 ---------- */
function renderOlder(skipVer){
  let html = '';
  HISTORY.forEach((h, i) => {
    if (skipVer && h.v === skipVer) return;          /* \u6700\u65B0\u3068\u3057\u3066\u4E0A\u306B\u51FA\u3066\u3044\u308B\u3082\u306E\u306F\u91CD\u8907\u3055\u305B\u306A\u3044 */
    const id = 'h' + i, isGap = !!h.gap;
    html += '<div class="node' + (isGap ? ' gap' : '') + '">'
      + '<button class="row" type="button" aria-expanded="false" aria-controls="body-' + id + '" data-target="body-' + id + '">'
      + (h.v ? '<span class="ver">v' + esc(h.v) + '</span><span class="dt">' + esc(h.d) + '</span>'
             : '<span class="ver" style="font-family:inherit;font-size:13.5px;color:var(--muted)">\u8A18\u9332\u306A\u3057</span>')
      + '<span class="tl">' + esc(h.t) + '</span>' + CHEV
      + '</button>'
      + '<div class="body" id="body-' + id + '"><div class="inner">'
      + itemsHTML(h.items)
      + (h.v ? '<div class="tagline">BlueTalk v' + esc(h.v) + ' / ' + esc(h.d) + ' \u516C\u958B</div>' : '')
      + '</div></div></div>';
  });
  document.getElementById('older').innerHTML = html;
}

/* ---------- \u3044\u307E\u516C\u958B\u4E2D\uFF08\u30B5\u30FC\u30D0\u30FC\u304B\u3089\u81EA\u52D5\u3067\u8AAD\u3080\uFF09 ---------- */
function paintLive(v){
  const ver = (v && v.version) ? String(v.version) : FALLBACK.version;
  const known = entryFor(ver);
  let title, items, tag;

  if (known){
    title = known.t; items = known.items;
    tag = '\u30B5\u30FC\u30D0\u30FC\u304C\u300C\u3044\u307E v' + ver + ' \u3092\u516C\u958B\u4E2D\u300D\u3068\u7B54\u3048\u307E\u3057\u305F';
  } else {
    const cur = (v && Array.isArray(v.current) && v.current.length) ? v.current
              : ((v && Array.isArray(v.notes) && v.notes.length) ? v.notes.slice(0, 3) : FALLBACK.items);
    title = '\u3053\u306E\u30DA\u30FC\u30B8\u3088\u308A\u65B0\u3057\u3044\u7248\u304C\u516C\u958B\u3055\u308C\u3066\u3044\u307E\u3059';
    items = cur;
    tag = '\u3053\u306E\u30DA\u30FC\u30B8\u306E\u5C65\u6B74\u306B\u306F\u307E\u3060\u66F8\u3044\u3066\u3044\u307E\u305B\u3093\uFF08\u30B5\u30FC\u30D0\u30FC\u306E\u5FDC\u7B54\u304B\u3089\u305D\u306E\u307E\u307E\u8868\u793A\uFF09';
  }

  document.getElementById('liveVer').textContent = 'v' + ver;
  document.getElementById('liveVer2').textContent = 'v' + ver;
  document.getElementById('liveTitle').textContent = title;
  document.getElementById('liveDate').textContent = (known && known.d ? known.d.replace(/-/g,'/') : '');
  document.getElementById('liveInner').innerHTML = itemsHTML(items) + '<div class="tagline">' + esc(tag) + '</div>';
  renderOlder(known ? ver : null);

  const box = document.getElementById('body-live');
  if (box && box.getAttribute('data-closed') !== '1') box.style.height = 'auto';
}

function failLive(){
  document.getElementById('liveVer').textContent = 'v' + FALLBACK.version;
  document.getElementById('liveVer2').textContent = 'v' + FALLBACK.version;
  document.getElementById('liveTitle').textContent = FALLBACK.title;
  document.getElementById('liveDate').textContent = HISTORY[0].d.replace(/-/g,'/');
  document.getElementById('liveInner').innerHTML =
    '<div class="err">\u3044\u307E\u516C\u958B\u4E2D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u3092\u30B5\u30FC\u30D0\u30FC\u304B\u3089\u8AAD\u3081\u307E\u305B\u3093\u3067\u3057\u305F\uFF08\u96FB\u6CE2\u304B\u30B5\u30FC\u30D0\u30FC\u306E\u72B6\u614B\uFF09\u3002'
    + '\u4E0B\u306F\u3001\u3053\u306E\u30DA\u30FC\u30B8\u306B\u66F8\u304D\u8FBC\u3093\u3067\u3042\u308B\u6700\u65B0\u306E\u5185\u5BB9\u3067\u3059\u3002'
    + '<br><button type="button" id="retry">\u3082\u3046\u4E00\u5EA6\u8AAD\u307F\u8FBC\u3080</button></div>'
    + itemsHTML(FALLBACK.items);
  renderOlder(FALLBACK.version);
  const rb = document.getElementById('retry');
  if (rb) rb.addEventListener('click', loadLive);
  const box = document.getElementById('body-live');
  if (box && box.getAttribute('data-closed') !== '1') box.style.height = 'auto';
}

async function loadLive(){
  const spin = document.getElementById('liveSpin');
  spin.style.display = 'inline-block';
  try{
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(API, { cache:'no-store', signal: ctl.signal });
    clearTimeout(tm);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    paintLive(await r.json());
  } catch(err){ failLive(); }
  finally { spin.style.display = 'none'; }
}

/* ---------- \u958B\u9589 ---------- */
function toggle(btn, box){
  if (!box) return;
  const open = btn.getAttribute('aria-expanded') === 'true';
  if (open){
    box.style.height = box.scrollHeight + 'px';
    requestAnimationFrame(() => { box.style.height = '0px'; });
    btn.setAttribute('aria-expanded', 'false');
    box.setAttribute('data-closed', '1');
  } else {
    box.style.height = box.scrollHeight + 'px';
    btn.setAttribute('aria-expanded', 'true');
    box.removeAttribute('data-closed');
    const done = () => { box.style.height = 'auto'; box.removeEventListener('transitionend', done); };
    box.addEventListener('transitionend', done);
  }
}
function wireSpine(){
  const spine = document.getElementById('spine');
  spine.addEventListener('click', e => {
    const btn = e.target.closest('.row');
    if (!btn) return;
    const box = btn.id === 'row-live' ? document.getElementById('body-live') : document.getElementById(btn.dataset.target);
    toggle(btn, box);
  });
  spine.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const btn = e.target.closest('.row');
    if (!btn) return;
    e.preventDefault();
    const box = btn.id === 'row-live' ? document.getElementById('body-live') : document.getElementById(btn.dataset.target);
    toggle(btn, box);
  });
}

/* ---------- \u3067\u304D\u308B\u3053\u3068 ---------- */
function renderFeatures(){
  document.getElementById('fgrid').innerHTML = FEATURES.map(f =>
    '<div class="fcard"><h3><span class="em" aria-hidden="true">' + f.em + '</span>' + esc(f.h) + '</h3>'
    + '<div class="sub">' + esc(f.sub) + '</div>'
    + '<ul>' + f.items.map(i => '<li class="' + (i.hi ? 'hi' : '') + '">' + esc(i.t) + '</li>').join('') + '</ul></div>'
  ).join('');
}

/* ---------- \u30BF\u30D6 ---------- */
function wireTabs(){
  const tabs = [document.getElementById('tab-history'), document.getElementById('tab-features')];
  const panels = [document.getElementById('panel-history'), document.getElementById('panel-features')];
  tabs.forEach((t, i) => t.addEventListener('click', () => {
    tabs.forEach((x, j) => x.setAttribute('aria-selected', String(i === j)));
    panels.forEach((p, j) => { p.hidden = (i !== j); });
    panels[i].focus();
    try { history.replaceState(null, '', '#' + (i === 0 ? 'history' : 'features')); } catch(e){}
  }));
  if (location.hash === '#features') tabs[1].click();
}

renderOlder(null);
wireSpine();
renderFeatures();
wireTabs();
loadLive();
setInterval(loadLive, 60000);
<\/script>
</body>
</html>
`;
var BLOCK_PAGE = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>\u30A2\u30AF\u30BB\u30B9\u304C\u5236\u9650\u3055\u308C\u3066\u3044\u307E\u3059</title>
<style>
:root{
  --ink:#0d1626; --ink2:#33445f; --muted:#6d7d96;
  --paper:#f4f7fc; --card:#fff; --line:#dde5f0;
  --warn:#e2552f; --warnSoft:#fdeee9; --warnLine:#f6c7b6;
  --blue:#2b8fff; --blueDk:#1a5fc4;
}
@media (prefers-color-scheme:dark){
  :root{
    --ink:#eaf1fb; --ink2:#c3d1e6; --muted:#8b9cb8;
    --paper:#080d17; --card:#111a2a; --line:#1f2c42;
    --warn:#ff8a63; --warnSoft:#33200f; --warnLine:#5c3a24;
    --blue:#5aa6ff; --blueDk:#2b8fff;
  }
}
*{box-sizing:border-box}
body{
  margin:0;min-height:100dvh;background:var(--paper);color:var(--ink);
  font-family:'Zen Kaku Gothic New',system-ui,-apple-system,'Hiragino Sans','Noto Sans JP',sans-serif;
  line-height:1.8;display:flex;align-items:center;justify-content:center;padding:24px 18px;
}
.box{width:100%;max-width:560px}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:26px 24px;box-shadow:0 2px 4px rgba(13,22,38,.04),0 18px 40px -24px rgba(13,22,38,.3)}
.mark{width:54px;height:54px;border-radius:16px;background:var(--warnSoft);border:1px solid var(--warnLine);display:grid;place-items:center;margin-bottom:16px}
.mark svg{width:28px;height:28px;stroke:var(--warn);fill:none;stroke-width:2.2;stroke-linecap:round}
h1{font-size:21px;font-weight:800;margin:0 0 6px;letter-spacing:-.01em}
.lead{color:var(--ink2);font-size:14.5px;margin:0 0 18px}
table{width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:18px}
th,td{text-align:left;padding:9px 2px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;width:38%;white-space:nowrap}
td{color:var(--ink);word-break:break-all}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:1px 6px}
.reasons{margin:0 0 18px;padding:0;list-style:none;font-size:13.5px;color:var(--ink2)}
.reasons li{position:relative;padding-left:18px;margin-bottom:5px}
.reasons li::before{content:"";position:absolute;left:3px;top:.75em;width:5px;height:5px;border-radius:50%;background:var(--warn)}
.links{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:20px}
.links a{font-size:13.5px;color:var(--blueDk);text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:7px 14px;background:var(--card)}
.links a:hover{border-color:var(--blue)}
.foot{border-top:1px dashed var(--line);padding-top:14px;margin-top:4px}
.risk{font-size:12.5px;color:var(--muted);line-height:1.7}
.risk a{color:var(--muted);text-decoration:underline;text-underline-offset:2px}
.risk a:hover{color:var(--ink2)}
.sig{margin-top:14px;font-size:11.5px;color:var(--muted);text-align:center}
.sig code{font-size:11px}
</style>
</head>
<body>
<div class="box">
  <div class="card">
    <div class="mark" aria-hidden="true">
      <svg viewBox="0 0 24 24"><path d="M12 9v4M12 17h.01M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>
    </div>
    <h1>\u30A2\u30AF\u30BB\u30B9\u304C\u5236\u9650\u3055\u308C\u3066\u3044\u307E\u3059</h1>
    <p class="lead">\u3053\u306E\u56DE\u7DDA\u304B\u3089\u306E\u63A5\u7D9A\u306F\u3001\u904B\u55B6\u306E\u5224\u65AD\u3067\u30D6\u30ED\u30C3\u30AF\u3055\u308C\u3066\u3044\u307E\u3059\u3002\u4E0B\u306E\u5185\u5BB9\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002</p>

    <table>
      <tr><th>\u63A5\u7D9A\u5143 IP</th><td><code id="ip">\u53D6\u5F97\u4E2D\u2026</code></td></tr>
      <tr><th>\u30DB\u30B9\u30C8\u540D</th><td id="host">\u2014</td></tr>
      <tr><th>\u5224\u5B9A\u6642\u523B</th><td id="time">\u2014</td></tr>
      <tr><th>\u7406\u7531</th><td id="reason">\u2014</td></tr>
    </table>

    <ul class="reasons">
      <li>\u77ED\u6642\u9593\u306B\u5927\u91CF\u306E\u30EA\u30AF\u30A8\u30B9\u30C8\u304C\u5C4A\u3044\u305F\uFF08\u81EA\u52D5\u30A2\u30AF\u30BB\u30B9\u306E\u53EF\u80FD\u6027\uFF09</li>
      <li>\u6295\u7A3F\u3084\u30B3\u30E1\u30F3\u30C8\u306B\u3001\u4ED6\u306E\u5229\u7528\u8005\u306E\u8FF7\u60D1\u306B\u306A\u308B\u5185\u5BB9\u304C\u3042\u3063\u305F</li>
      <li>\u898F\u7D04\u306B\u53CD\u3059\u308B\u884C\u70BA\u304C\u78BA\u8A8D\u3055\u308C\u305F</li>
      <li>\u56DE\u7DDA\u306E\u6301\u3061\u4E3B\u304C\u5225\u306E\u5229\u7528\u8005\u3068\u5171\u6709\u3055\u308C\u3066\u3044\u3066\u3001\u7B2C\u4E09\u8005\u306E\u884C\u70BA\u304C\u542B\u307E\u308C\u3066\u3044\u308B</li>
    </ul>

    <div class="links">
      <a href="/block">\u306A\u305C\u8868\u793A\u3055\u308C\u305F\u304B</a>
      <a href="/block#\u89E3\u9664">\u89E3\u9664\u306E\u3057\u304B\u305F</a>
      <a href="/block#\u304A\u554F\u3044\u5408\u308F\u305B">\u304A\u554F\u3044\u5408\u308F\u305B</a>
    </div>

    <div class="foot">
      <p class="risk">
        \u30D6\u30ED\u30C3\u30AF\u304C\u8AA4\u3063\u3066\u3044\u308B\u3068\u601D\u3046\u5834\u5408\u306E\u307F\u3001\u4E0B\u306E\u30EA\u30F3\u30AF\u304B\u3089\u7D9A\u3051\u3066\u304F\u3060\u3055\u3044\u3002
        \u81EA\u5DF1\u5224\u65AD\u3067\u9032\u3093\u3060\u5834\u5408\u306E\u7D50\u679C\u306F\u3001\u5229\u7528\u8005\u306E\u8CAC\u4EFB\u306B\u306A\u308A\u307E\u3059\u3002
        <br><a id="risk" href="#">\u81EA\u5DF1\u8CAC\u4EFB\u3067\u5229\u7528\u3059\u308B</a>
      </p>
    </div>
    <div class="sig"><code id="sig">block-gate</code></div>
  </div>
</div>

<!--BTXCFG-->
<script>
/* ============================================================
   block-gate: \u30D6\u30ED\u30C3\u30AF\u753B\u9762
   \u30FB\u8A2D\u5B9A\u306F window.BLOCK_GATE \u304B\u3089\u8AAD\u3080\uFF08\u7121\u3051\u308C\u3070\u4E0B\u306E\u65E2\u5B9A\u5024\uFF09
   \u30FB\u300C\u81EA\u5DF1\u8CAC\u4EFB\u3067\u5229\u7528\u3059\u308B\u300D\u306F cookie \u3092\u7ACB\u3066\u3066\u3001\u305D\u306E\u307E\u307E\u7D9A\u3051\u308B
   ============================================================ */
(function(){
  var CFG = window.BLOCK_GATE || {};
  var COOKIE = CFG.cookie || 'btx_risk';
  var SIG = CFG.signature || 'block-gate';
  var REASON = CFG.reason || '\u7BA1\u7406\u8005\u306B\u3088\u308B\u30A2\u30AF\u30BB\u30B9\u5236\u9650';
  var DAYS = CFG.days || 1;

  function q(id){ return document.getElementById(id); }
  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }

  function setCookie(name, val, days){
    var d = new Date(Date.now() + days * 86400000);
    document.cookie = name + '=' + encodeURIComponent(val) + ';path=/;expires=' + d.toUTCString() + ';samesite=lax';
  }

  /* IP \u306F\u8A2D\u5B9A\u304C\u3042\u308C\u3070\u305D\u308C\u3092\u3001\u7121\u3051\u308C\u3070\u81EA\u5206\u3067\u53D6\u308A\u306B\u884C\u304F */
  function paint(info){
    info = info || {};
    q('ip').textContent = info.ip || '\u4E0D\u660E';
    q('host').textContent = info.host || '\u2014';
    q('time').textContent = new Date().toLocaleString('ja-JP');
    q('reason').textContent = info.reason || REASON;
    q('sig').textContent = SIG + (info.version ? ' v' + info.version : '');
  }

  var link = q('risk');
  link.addEventListener('click', function(e){
    e.preventDefault();
    setCookie(COOKIE, '1', DAYS);
    /* \u30B5\u30FC\u30D0\u30FC\u5074\u306E\u89E3\u9664\u30A8\u30F3\u30C9\u30DD\u30A4\u30F3\u30C8\u304C\u3042\u308C\u3070\u305D\u3053\u3078\u3001\u7121\u3051\u308C\u3070\u518D\u8AAD\u307F\u8FBC\u307F */
    if (CFG.unlockUrl){ location.href = CFG.unlockUrl; }
    else { location.reload(); }
  });

  if (CFG.ip){ paint(CFG); }
  else {
    fetch('https://api.ipify.org?format=json', { cache: 'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(d){ paint({ ip: d && d.ip }); })
      .catch(function(){ paint({}); });
  }
})();
<\/script>
</body>
</html>
`;
var BTX_VOOM_ADMIN = `<script>(function(){function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return({"&":"&amp;","<":"&lt;",">":"&gt;","\\u0022":"&quot;","\\u0027":"&#39;"})[c];});}function fmtMB(n){var v=Number(n)||0;if(!v)return"?";return v>1048575?(v/1048576).toFixed(1)+"MB":Math.max(1,Math.round(v/1024))+"KB";}function render(){var root=document.getElementById("root");if(!root)return;if(document.getElementById("btx-voom-admin"))return;if(root.textContent.indexOf("\\u7ba1\\u7406\\u753b\\u9762")===-1)return;var sec=document.createElement("section");sec.className="card";sec.id="btx-voom-admin";sec.innerHTML="<h2>Voom\\u6295\\u7a3f\\u7ba1\\u7406</h2><p><small>\\u30d5\\u30a1\\u30a4\\u30eb\\u3092\\u898b\\u3066\\u304b\\u3089\\u6d88\\u305b\\u308b\\u3002\\u6d88\\u3057\\u305f\\u6295\\u7a3f\\u306f\\u5143\\u306b\\u623b\\u305b\\u307e\\u305b\\u3093\\u3002</small></p><div id=\\"btx-va-list\\">\\u8aad\\u307f\\u8fbc\\u307f\\u4e2d...</div>";root.appendChild(sec);var list=sec.querySelector("#btx-va-list");fetch("/btx/voom/posts").then(function(r){return r.json();}).then(function(ps){if(!ps||!ps.length){list.textContent="\\u6295\\u7a3f\\u306f\\u3042\\u308a\\u307e\\u305b\\u3093";return;}list.innerHTML="";ps.forEach(function(p){var row=document.createElement("div");row.className="row";var fh="";((p.files||[])).forEach(function(f,i){if(!f||(!f.name&&!f.ctype))return;fh+='<a href="/btx/voom/media/'+encodeURIComponent(p.id)+"/"+i+'" target="_blank" rel="noopener">\\u25b6 \\u898b\\u308b: '+esc(f.name||"file")+"\\uff08"+fmtMB(f.size||f.total)+"\\uff09</a> ";});if(p.media&&p.media.uploadId)fh+='<a href="/btx/voom/media/'+encodeURIComponent(p.id)+'" target="_blank" rel="noopener">\\u25b6 \\u898b\\u308b: '+esc(p.media.name||"file")+"\\uff08"+fmtMB(p.media.size)+"\\uff09</a> ";row.innerHTML="<b>"+esc(p.author||"?")+"</b> <small>"+esc(p.when||"")+"</small><br>"+esc(p.text||"")+"<br>"+fh+" <button>\\u{1f5d1} \\u3053\\u306e\\u6295\\u7a3f\\u3092\\u6d88\\u3059</button>";row.querySelector("button").addEventListener("click",function(){if(!confirm("\\u3053\\u306e\\u6295\\u7a3f\\u3068\\u30d5\\u30a1\\u30a4\\u30eb\\u3092\\u5168\\u90e8\\u6d88\\u3057\\u307e\\u3059\\u304b\\uff1f\\u5143\\u306b\\u306f\\u623b\\u305b\\u307e\\u305b\\u3093"))return;var at="";try{at=localStorage.getItem("bluetalk_admin_token")||"";}catch(e){}fetch("/btx/voom/delete",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:p.id,admin_token:at})}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){var s2=document.getElementById("btx-voom-admin");if(s2)s2.remove();render();}else{alert("\\u6d88\\u305b\\u307e\\u305b\\u3093\\u3067\\u3057\\u305f: "+((j&&j.error)||"\\u7406\\u7531\\u4e0d\\u660e"));}}).catch(function(){alert("\\u901a\\u4fe1\\u30a8\\u30e9\\u30fc");});});list.appendChild(row);});}).catch(function(){list.textContent="\\u4e00\\u89a7\\u306e\\u53d6\\u5f97\\u306b\\u5931\\u6557\\u3057\\u307e\\u3057\\u305f";});}var mo=new MutationObserver(function(){setTimeout(render,50);});mo.observe(document.body,{childList:true,subtree:true});render();})();<\/script>`;
async function btRelease(env) {
    let v = await btKvGet2(env, "btx_version");
    const _vnum = (x) => String(x || "").split(".").map((n) => Number(n) || 0);
    let _storedVer = "";
    try { _storedVer = JSON.parse(v || "{}").version || ""; } catch (e) {}
    const _a = _vnum(DEFAULT_VERSION.version), _b = _vnum(_storedVer);
    const _newer = _a[0] !== _b[0] ? _a[0] > _b[0] : _a[1] !== _b[1] ? _a[1] > _b[1] : (_a[2] || 0) > (_b[2] || 0);
    if (!v || _newer) {
      v = JSON.stringify(DEFAULT_VERSION);
      // Serve the bundled release without writing to KV on a version read.
    }
    return JSON.parse(v);
}

// Apply the client changes as a unit to the upstream app asset.
function tuneSocial(source) {
  const start = source.indexOf("        await API.create('friendships'");
  const end = source.indexOf("        doFriendSearch(query);",start);
  if (start<0 || end<0) return source;
  return (source.slice(0,start) + `
        await btFriends('request',{other:btn.dataset.add});
        showToast('友だち申請を送りました');
        await btInbox();
` + source.slice(end))
    .replace('>追加</button>', '>申請</button>')
    .replace("btn.textContent = '追加';","btn.textContent = '申請';")
    .replace("btn.addEventListener('click', async () => {\n      btn.disabled = true;", `
    if (btContacts.outgoing.includes(btn.dataset.add) || btContacts.incoming.includes(btn.dataset.add)) {
      btn.disabled=true;
      btn.textContent=btContacts.outgoing.includes(btn.dataset.add)?'申請済み':'申請が届いています';
      return;
    }
    btn.addEventListener('click', async () => {
      btn.disabled = true;`)
    .replace("  await refreshStickers();", "  btInbox(); await refreshStickers();")
    .replace("if (view === 'friends') refreshFriends();","if (view === 'friends') { refreshFriends(); btInbox(); }")
    .replace(/function openMyQrModal\(\) \{[\s\S]*?\n\}/,"function openMyQrModal() { return btMyQr(); }")
    .replace(/async function onQrScanSuccess\(decodedText\) \{[\s\S]*?\n\}/,"async function onQrScanSuccess(decodedText) { return btScan(decodedText); }")
    .replace("qrScanner.stop().then(() => qrScanner.clear())","const scanner=qrScanner; scanner.stop().then(() => scanner.clear())")
    + `
let btContacts = {incoming:[], outgoing:[], friends:[]}, btGeneration = 0;
async function btFriends(action, params = {}) {
  const response = await fetch('/api/friends',action ? {
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,...params})
  } : {cache:'no-store'});
  if (!response.ok) throw Error('friends '+response.status);
  return response.json();
}
async function btInbox() {
  if (!ME || document.hidden) return;
  const seq = ++btGeneration;
  try {
    const next = await btFriends();
    if (seq !== btGeneration) return;
    const changed = JSON.stringify(btContacts)!==JSON.stringify(next);
    btContacts = next;
    const tab = document.querySelector('#btXdock [data-view="friends"]');
    const n = next.incoming.length;
    if (tab) {
      if (n) tab.dataset.requests = String(n);
      else delete tab.dataset.requests;
      tab.setAttribute('aria-label',n ? '友だち、申請'+n+'件' : '友だち');
    }
    const box = document.getElementById('btRequests');
    if (box && changed) {
      box.replaceChildren();
      box.hidden = !n;
      if (n) {
        const heading = document.createElement('strong');
        heading.textContent = '友だち申請が届いています（'+n+'件）';
        box.append(heading);
        for (const id of next.incoming) {
          const row = document.createElement('div'), name = document.createElement('span');
          const u = userById(id);
          name.textContent = u ? (u.display_name || u.username)+' @'+u.username : id;
          row.append(name);
          for (const [action,label] of [['accept','承認'],['reject','拒否']]) {
            const btn = document.createElement('button');
            btn.textContent = label;
            btn.onclick = async () => {
              row.querySelectorAll('button').forEach(b=>b.disabled=true);
              try {
                await btFriends(action,{other:id});
                showToast(action==='accept'?'友だちになりました':'申請を拒否しました');
                await btInbox();
              } catch {
                showToast('処理できませんでした');
                row.querySelectorAll('button').forEach(b=>b.disabled=false);
              }
            };
            row.append(btn);
          }
          box.append(row);
        }
      }
    }
    if (changed || next.friends.length!==friendIds.size || next.friends.some(id=>!friendIds.has(id))) {
      friendIds = new Set(next.friends);
      if (next.friends.some(id=>!userById(id)) || next.incoming.some(id=>!userById(id))) await refreshUsers();
      renderFriendList();
      const query = document.getElementById('friendSearchInput').value.trim();
      if (query) doFriendSearch(query);
    }
  } catch {}
}
setInterval(btInbox,10000);
document.addEventListener('visibilitychange',btInbox);
async function btInvite(group, list) {
  list.textContent = '友だちを読み込み中…';
  try {
    await refreshFriends();
    list.replaceChildren();
    for (const id of friendIds) {
      const u = userById(id);
      if (!u || group.member_ids.includes(id)) continue;
      const btn = document.createElement('button');
      btn.className='mini-btn';
      btn.textContent = (u.display_name||u.username)+' @'+u.username+' を招待';
      btn.onclick = async () => {
        btn.disabled=true;
        try {
          await btFriends('invite',{group:group.id,other:id});
          btn.textContent='招待しました';
          await refreshConversations();
        } catch {btn.disabled=false;showToast('招待できませんでした');}
      };
      list.append(btn);
    }
    if (!list.children.length) list.textContent='招待できる友だちはいません';
  } catch {list.textContent='友だちを取得できませんでした';}
}
async function btMyQr() {
  try {
    const {code} = await btFriends('issue');
    const box = document.getElementById('myQrCanvas');
    box.replaceChildren();
    new QRCode(box,{text:'bluetalk:friend:'+code,width:220,height:220,colorDark:'#053270',colorLight:'#ffffff'});
    document.getElementById('myQrName').textContent=ME.display_name;
    document.getElementById('myQrUsername').textContent='5分間・1回限り。読み取るとすぐ友だちになります';
    document.getElementById('myQrModal').classList.add('show');
  } catch {showToast('QRコードを発行できませんでした');}
}
let btScanning = false;
async function btScan(text) {
  if (btScanning) return;
  if (!text.startsWith('bluetalk:friend:')) {
    document.getElementById('scanQrMsg').textContent='新しいマイQRコードを表示してください';
    return;
  }
  btScanning=true;
  closeScanQrModal();
  try {
    await btFriends('scan',{token:text.slice('bluetalk:friend:'.length)});
    await btInbox();
    showView('friends');
    showToast('友だちに追加しました');
  } catch {showToast('QRが無効です。再発行してください');}
  finally {btScanning=false;}
}
`;
}
function tuneChat(source) {
  const start = source.indexOf('async function loadMessages(forceScroll)');
  const end = source.indexOf('function renderMessageHtml(m)', start);
  if (start < 0 || end < 0) return source;
  const edits = [
    ["async function refreshFriends() {", "async function refreshFriends(profiles) {"],
    ["  await refreshUsers();\n  renderFriendList();", "  await (profiles || refreshUsers());\n  renderFriendList();"],
    ["const all = await API.listAll('conversations');", "const all = await API.listAll('conversations'); if (btProfiles) await btProfiles;"],
    ["await API.update('conversations', activeConversationId, { last_message:", "await API.update('conversations', payload.conversation_id, { last_message:"],
    ["    await loadMessages(true);\n    await refreshConversations();", "    if (activeConversationId === payload.conversation_id) await loadMessages(true);\n    await refreshConversations();"],
    ["  await refreshUsers();\n  await refreshFriends();\n  await refreshConversations();",
     "  btProfiles = refreshUsers();\n  await Promise.all([refreshFriends(btProfiles), refreshConversations()]);\n  btProfiles = null;"],
    ["  activeConversationId = convId;", `
  const epoch = ++btEpoch;
  clearInterval(messagePollTimer);
  const area = document.getElementById('messagesArea');
  area.onscroll = null;
  area.replaceChildren();
  btRoom = { id: convId };
  activeConversationId = convId;`],
    ["activeConversation = await API.get('conversations', convId);", `
    const found = await API.get('conversations', convId);
    if (epoch !== btEpoch || !found) return;
    activeConversation = found;`],
    ["  await loadMessages(true);\n  renderChatList();", `
  renderChatList();
  await loadMessages(true);
  if (epoch !== btEpoch) return;`],
    ["  box.innerHTML = conversations.map(c => {", "  const markup = conversations.map(c => {"],
    ["  box.querySelectorAll('[data-conv]')", `
  if (box.btMarkup === markup && box.querySelector('[data-conv]')) return;
  box.btMarkup = markup;
  box.innerHTML = markup;
  box.querySelectorAll('[data-conv]')`]
  ];
  let js = source.slice(0,start) + `
let btRoom, btProfiles, btEpoch = 0;
const btReads = new Map();
function btRead(room, cursor) {
  const params = { bt_conv: room.id, bt_window: 1, limit: 50, ...cursor };
  const key = JSON.stringify([ME.id, params]);
  if (!btReads.has(key)) {
    btReads.set(key, API.list('messages', params).finally(() => btReads.delete(key)));
  }
  return btReads.get(key);
}
function btInsert(room, rows, prepend) {
  const area = document.getElementById('messagesArea');
  const batch = rows.filter(m => m.conversation_id === room.id && !lastMessageIds.has(m.id))
    .sort((a,b) => (a.sent_at || 0) - (b.sent_at || 0));
  if (!batch.length) return;
  const html = batch.map(m => renderMessageHtml(m)).join('');
  const top = area.scrollTop, height = area.scrollHeight;
  area.insertAdjacentHTML(prepend ? 'afterbegin' : 'beforeend', html);
  batch.forEach(m => lastMessageIds.add(m.id));
  area.scrollTop = prepend ? top + area.scrollHeight - height : area.scrollHeight;
}
async function btOlder(room) {
  if (room !== btRoom || room.busy || !room.older) return;
  room.busy = true;
  try {
    const page = await btRead(room, {before:room.first});
    if (room !== btRoom) return;
    btInsert(room, page.data, true);
    room.older = page.older;
    if (page.data.length) room.first = page.data[0].id;
  } catch (e) { console.error(e); }
  finally { room.busy = false; }
}
async function loadMessages(forceScroll) {
  const room = btRoom;
  if (!room || room.id !== activeConversationId) return;
  if (room.pending) {
    if (forceScroll) room.again = true;
    return room.pending;
  }
  const area = document.getElementById('messagesArea');
  room.pending = (async () => {
    try {
      do {
        room.again = false;
        const page = await btRead(room, room.last ? {after:room.last} : {});
        if (room !== btRoom || room.id !== activeConversationId) return;
        btInsert(room, page.data, false);
        if (!room.first && page.data.length) {
          room.first = page.data[0].id;
          room.older = page.older;
          area.onscroll = () => { if (area.scrollTop < 80) btOlder(room); };
        }
        if (page.data.length) room.last = page.data[page.data.length-1].id;
        if (page.more && page.data.length) room.again = true;
      } while (room.again);
      if (forceScroll) area.scrollTop = area.scrollHeight;
    } catch (e) { console.error(e); }
    finally { room.pending = null; }
  })();
  return room.pending;
}
` + source.slice(end);
  for (const [from,to] of edits) {
    if (!js.includes(from)) return source;
    js = js.replace(from, () => to);
  }
  return js;
}
var DEFAULT_VERSION = { "name": "BlueTalk", "version": "3.102.0", "notes": ["通話接続、グループ招待、友だち申請とワンタイムQRを更新。", "トークを会話別に読み込み、履歴と新着を分割取得。", "iPad・スマホのタブ表示が消える問題を修正。", "背景・一覧・会話・タブ・入力欄・設定をLiquid Glassで統一。", "iPadとスマホのHTML画面をダーク・青基調で再構築。", "Voom\u3092\u958B\u3044\u3066\u308B\u9593\u306F\u4E0B\u306E\u30E1\u30CB\u30E5\u30FC\u3092\u96A0\u3059\u3002\u30D7\u30ED\u30D5\u306F\u8A2D\u5B9A\u306B\u7D71\u5408(\u8A2D\u5B9A\u306E\u4E00\u756A\u4E0A\u306B\u300C\u30D7\u30ED\u30D5\u3092\u958B\u304F\u300D)", "UI\u30921\u304B\u3089\u4F5C\u308A\u76F4\u3057\u3002\u5DE6\u30E1\u30CB\u30E5\u30FC\u306F\u5EC3\u6B62\u3057\u3066\u4E0B\u306E\u30AC\u30E9\u30B9\u30C9\u30C3\u30AF(\u30C8\u30FC\u30AF\u30FB\u53CB\u3060\u3061\u30FB\u30B9\u30BF\u30F3\u30D7\u30FBVoom\u30FB\u8A2D\u5B9A\u30FB\u30D7\u30ED\u30D5\u5199\u771F)\u306B\u7D71\u4E00", "Voom\u3092\u6A2A\u30B9\u30E9\u30A4\u30C9\u5F0F\u306B(applejr\u98A8)\u30FB\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u9032\u6357\u30D0\u30FC\u8868\u793A\u30FBPC\u306E\u4E0B\u306E\u7121\u99C4\u306A\u7A7A\u304D\u3068\u7E26\u7DDA\u3092\u524A\u9664", "\u4E0B\u306E\u30E1\u30CB\u30E5\u30FC\u30926\u30BF\u30D6\u306B(\u30C8\u30FC\u30AF\u30FB\u53CB\u3060\u3061\u30FB\u30B9\u30BF\u30F3\u30D7\u30FBVoom\u30FB\u8A2D\u5B9A\u30FB\u30D7\u30ED\u30D5)\u3002\u5E83\u544A\u306A\u3057\u30FB\u30D7\u30ED\u30D5\u306F\u5199\u771F", "\u4E0B\u306E\u30E1\u30CB\u30E5\u30FC\u30926\u30BF\u30D6\u306B(\u30C8\u30FC\u30AF\u30FB\u53CB\u3060\u3061\u30FB\u30B9\u30BF\u30F3\u30D7\u30FBVoom\u30FB\u8A2D\u5B9A\u30FB\u30D7\u30ED\u30D5)\u3002\u5E83\u544A\u306A\u3057\u30FB\u30D7\u30ED\u30D5\u306F\u5199\u771F", "UI\u3092Liquid Glass\u98A8\u306B\u5237\u65B0\u3002\u4E0B\u306B\u30C9\u30C3\u30AF\u30E1\u30CB\u30E5\u30FC(AppleJr\u98A8)\u3092\u8FFD\u52A0", "\u60C5\u5831\u30BF\u30D6\u3092\u8FFD\u52A0(\u66F4\u65B0\u5C65\u6B74\u3068\u3067\u304D\u308B\u3053\u3068)\u30FB\u3044\u307E\u516C\u958B\u4E2D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u306F\u81EA\u52D5\u3067\u8AAD\u307F\u8FBC\u307F", "\u52D5\u753B\u306E\u914D\u4FE1\u3092\u7AEF(\u30A8\u30C3\u30B8)\u3067\u30AD\u30E3\u30C3\u30B7\u30E5\u3057\u3001\u6295\u7A3F\u4E00\u89A7\u30823\u79D2\u9593\u899A\u3048\u3066KV\u8AAD\u307F\u3092\u6E1B\u3089\u3057\u305F(\u52D5\u753B\u306E\u5F85\u3061\u6642\u9593\u5BFE\u7B56)", "\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u304C\u30A2\u30AB\u30A6\u30F3\u30C8\u540D\u306B\u306A\u308B\u3088\u3046\u306B\u3057\u305F\u30FB\u30B3\u30E1\u30F3\u30C8\u4EF6\u6570\u304C\u305D\u306E\u5834\u3067\u5897\u3048\u308B\u30FB\u4E00\u6642\u505C\u6B62\u4E2D\u306F\u64CD\u4F5C\u30D0\u30FC\u3092\u6D88\u3055\u306A\u3044", "iPad\u306E2\u30DA\u30A4\u30F3(LINE\u98A8)\u3092\u672C\u7269\u306E\u30AF\u30E9\u30B9\u3067\u7D44\u307F\u76F4\u3057\u305F", "\u30B7\u30E7\u30FC\u30C8\u98A8UI(\u9752)\u30FB\u97F3\u306E\u89E3\u9320\u30FB\u5148\u982D\u304B\u3089\u518D\u751F\u30FB10\u79D2\u9001\u308A\u30FB\u30B7\u30FC\u30AF\u30D0\u30FC\u30FB\u8AAD\u307F\u8FBC\u307F\u8868\u793A\u30FB\u30AD\u30E3\u30C3\u30B7\u30E5\u9AD8\u901F\u5316\u30FBiPad 2\u30DA\u30A4\u30F3", "Voom\u306E\u52D5\u753B\u3092\u81EA\u52D5\u518D\u751F\u30FB\u30EB\u30FC\u30D7\u306B\u3057\u305F(\u898B\u3048\u3066\u3044\u308B\u30AB\u30FC\u30C9\u3060\u3051\u518D\u751F)", "\u5225\u306E\u6295\u7A3F\u3084\u30DB\u30FC\u30E0\u306B\u623B\u3063\u305F\u3068\u304D\u306B\u524D\u306E\u52D5\u753B\u304C\u6B62\u307E\u308B\u3088\u3046\u306B\u3057\u305F", "\u6587\u5B57\u3060\u3051\u306E\u6295\u7A3F\u306E\u300C\u66F8\u304B\u308C\u308B\u6F14\u51FA\u300D\u3092\u3001\u30AB\u30FC\u30C9\u304C\u898B\u3048\u305F\u3068\u304D\u306B\u5B9F\u884C\u3059\u308B\u3088\u3046\u306B\u3057\u305F", "\u52D5\u753B\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u304C\u9032\u307E\u306A\u3044\u554F\u984C\u3092\u4FEE\u6B63(\u30C1\u30E3\u30F3\u30AF\u5927\u304D\u3055\u306E\u4E0D\u4E00\u81F4)", "\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u306E\u9032\u6357\u3092MB\u8868\u793A\u306B\u3057\u3001\u5B89\u5B9A\u3057\u306A\u3044\u3068\u304D\u306F\u81EA\u52D5\u3067\u9001\u308A\u76F4\u3059\u3088\u3046\u306B\u3057\u305F", "Voom\u306E\u30B3\u30E1\u30F3\u30C8\u306B\u540D\u524D\u304C\u51FA\u308B\u3088\u3046\u306B\u3057\u305F(\u540D\u524D\u304C\u7A7A\u3060\u3063\u305F\u3082\u306E\u3082\u8868\u793A\u3055\u308C\u308B)", "\u901A\u8A71\u306E\u4FE1\u53F7\u304C\u5C4A\u304B\u305A\u306B\u300C\u767A\u4FE1\u4E2D/\u63A5\u7D9A\u4E2D\u300D\u3067\u6B62\u307E\u308B\u554F\u984C\u3092\u4FEE\u6B63(\u77AC\u9593\u7684\u306B\u53E4\u3044\u4E00\u89A7\u3092\u8FD4\u3059KV\u306E\u7279\u6027\u3092\u56DE\u907F)", "\u30C6\u30EC\u30D3\u96FB\u8A71\u304C\u300C\u767A\u4FE1\u4E2D/\u63A5\u7D9A\u4E2D\u300D\u3067\u6B62\u307E\u308B\u554F\u984C\u3092\u4FEE\u6B63(\u901A\u8A71\u306E\u4FE1\u53F7\u7D4C\u8DEF\u3092\u30B5\u30FC\u30D0\u30FC\u306B\u8FFD\u52A0)", "\u52D5\u753B\u306E\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u3092\u4E26\u5217\u3067\u9001\u308B\u3088\u3046\u306B\u3057\u3066\u901F\u304F\u3057\u305F(\u6700\u59273\u500D)", "\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u4E2D\u306E\u9032\u6357%\u3092\u8868\u793A\u3059\u308B\u3088\u3046\u306B\u3057\u305F", "\u30C1\u30E3\u30C3\u30C8\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u5185\u306EURL\u3092\u30BF\u30C3\u30D7\u3059\u308B\u3068\u958B\u3051\u308B\u3088\u3046\u306B\u3057\u305F", "\u65B0\u898F\u767B\u9332\u6642\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u4FDD\u5B58\u3055\u308C\u306A\u3044\u4E0D\u5177\u5408\u3092\u4FEE\u6B63", "\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u901A\u77E5\u304C\u6A2A\u5411\u304D\u3067\u6D88\u3048\u308B\u554F\u984C\u3092\u4FEE\u6B63(\u30B9\u30AF\u30ED\u30FC\u30EB\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F)", "\u30C8\u30FC\u30AF\u753B\u9762\u304B\u3089Keep\u30E1\u30E2\u3092\u958B\u3051\u308B\u30DC\u30BF\u30F3\u3092\u8FFD\u52A0", "\u52D5\u753B\u306E\u6295\u7A3F\u4E0A\u9650\u3092500MB\u306B\u4E0A\u3052\u305F", "1\u5206\u3092\u8D85\u3048\u308B\u9577\u3044\u52D5\u753B\u304CVoom\u306B\u6295\u7A3F\u3067\u304D\u306A\u304B\u3063\u305F\u306E\u3092\u4FEE\u6B63(\u4FDD\u5B58\u306E\u4ED5\u7D44\u307F\u3092\u5206\u5272\u65B9\u5F0F\u306B\u5909\u66F4)", "\u52D5\u753B\u306E\u30B7\u30FC\u30AF(\u65E9\u9001\u308A\u30FB\u9014\u4E2D\u518D\u751F)\u306B\u5BFE\u5FDC", "\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u306E\u4F1A\u8A71\u76E3\u8996\u3067\u5B9F\u969B\u306E\u30C8\u30FC\u30AF\u3068\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u898B\u3089\u308C\u308B\u3088\u3046\u306B\u3057\u305F", "\u8AA4Ban\u7533\u3057\u7ACB\u3066\u306E\u4E00\u89A7\u3068\u5BFE\u5FDC\u6E08\u307F\u64CD\u4F5C\u3092\u5B9F\u969B\u306B\u52D5\u304F\u3088\u3046\u306B\u3057\u305F", "\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u306B\u4FDD\u5B58\u5BB9\u91CF\u306E\u4F7F\u7528\u91CF\u3092\u8868\u793A\u3059\u308B\u3088\u3046\u306B\u3057\u305F", "\u7BA1\u7406\u8005\u30DA\u30FC\u30B8(/admin.html)\u3092BlueTalk\u306E\u7BA1\u7406\u8005\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u4F7F\u3048\u308B\u3088\u3046\u306B\u3057\u305F", "\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u3067\u30D1\u30B9\u30EF\u30FC\u30C9\u5909\u66F4\u30FBBan\u30FB\u8A8D\u8A3C\u30FB\u79F0\u53F7\u30FB\u5E83\u544A\u306E\u30AA\u30F3\u30AA\u30D5\u304C\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F", "\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u306E\u300C\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5909\u66F4\u300D\u6B04\u304C\u8868\u793A\u3055\u308C\u3066\u3044\u306A\u304B\u3063\u305F\u306E\u3092\u4FEE\u6B63", "\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u304C\u958B\u304B\u306A\u304B\u3063\u305F\u91CD\u5927\u30D0\u30B0\u3092\u4FEE\u6B63", "\u7BA1\u7406\u8005\u30D1\u30B9\u30EF\u30FC\u30C9\u306E\u5909\u66F4\u304C\u4FDD\u5B58\u3055\u308C\u306A\u3044\u30D0\u30B0\u3092\u4FEE\u6B63(\u30DC\u30BF\u30F3\u306E\u51E6\u7406\u304C\u672A\u63A5\u7D9A\u3060\u3063\u305F)", "\u30B3\u30E1\u30F3\u30C8\u30DC\u30BF\u30F3\u3092\u62BC\u3059\u3068\u30B3\u30E1\u30F3\u30C8\u6B04\u304C\u5FC5\u305A\u958B\u304F\u3088\u3046\u306B\u3057\u305F", "\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u3092\u62BC\u3059\u3068\u5FC5\u305A\u958B\u304F\u3088\u3046\u306B\u3057\u305F(\u958B\u304B\u306A\u3044\u6642\u306F\u7BA1\u7406\u8005\u30DA\u30FC\u30B8\u3078)", "\u30B3\u30E1\u30F3\u30C8\u30DC\u30BF\u30F3\u3092\u62BC\u3057\u3066\u3082\u958B\u304B\u306A\u304B\u3063\u305F\u306E\u3092\u4FEE\u6B63", "Voom\u306E\u30B3\u30E1\u30F3\u30C8\u30DC\u30BF\u30F3\u304C\u898B\u306B\u304F\u304B\u3063\u305F\u306E\u3092\u76F4\u3057\u305F(\u7D75\u6587\u5B57\u30DC\u30BF\u30F3\uFF0B\u4EF6\u6570)", "\u3044\u3044\u306D\u30DC\u30BF\u30F3\u3068\u30B3\u30E1\u30F3\u30C8\u30DC\u30BF\u30F3\u304C\u62BC\u3057\u3066\u3082\u53CD\u5FDC\u3057\u306A\u304B\u3063\u305F\u306E\u3092\u4FEE\u6B63", "\u30DE\u30A4\u30DA\u30FC\u30B8\u306B\u300C\u304B\u3093\u308A\u3057\u3083\u30E1\u30CB\u30E5\u30FC\u300D\u30DC\u30BF\u30F3\u3092\u8FFD\u52A0(\u540D\u524D\u30BF\u30C3\u30D7\u3067\u3082\u958B\u304F)", "Voom\u306E\u6295\u7A3F\u306B\u6700\u59275\u500B\u307E\u3067\u30D5\u30A1\u30A4\u30EB\u3092\u4ED8\u3051\u3089\u308C\u308B(\u5F79\u5272: \u30B5\u30E0\u30CD\u30A4\u30EB/\u5185\u5BB9/\u914D\u5E03\u7269)", "\u6587\u5B57\u3060\u3051\u306E\u6295\u7A3F\u306F\u81EA\u52D5\u30671\u6587\u5B57\u305A\u3064\u66F8\u304B\u308C\u308B\u6F14\u51FA", "\u914D\u5E03\u7269\u306F\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u30DC\u30BF\u30F3\u304B\u3089\u305D\u306E\u307E\u307E\u4FDD\u5B58\u3067\u304D\u308B", "\u30C1\u30E3\u30C3\u30C8\u306E\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u9577\u62BC\u3057\u3067\u9001\u4FE1\u53D6\u308A\u6D88\u3057(\u81EA\u5206\u306E\u306E\u307F)", "\u30C8\u30FC\u30AF\u524A\u9664\u30FB\u30B0\u30EB\u30FC\u30D7\u8131\u9000\u304C\u9577\u62BC\u3057\u30E1\u30CB\u30E5\u30FC\u304B\u3089\u767A\u52D5\u3059\u308B", "\u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u306B\u5F93\u6765\u306E\u7BA1\u7406\u8005\u30DA\u30FC\u30B8(Ban\u30FB\u30A2\u30AB\u30A6\u30F3\u30C8\u524A\u9664\u30FB\u79F0\u53F7)\u3092\u623B\u3057\u305F"], "current": ["v3.92.0: \u9001\u4FE1\u30A8\u30E9\u30FC\u6642\u306B\u672C\u5F53\u306E\u30A8\u30E9\u30FC\u5185\u5BB9\u3092\u8868\u793A+\u6B8B\u3063\u3066\u3044\u305F\u4E0A\u9650\u3082\u64A4\u53BB", "v3.91.1: \u77ED\u3044\u30E1\u30C3\u30BB\u30FC\u30B8\u3067\u6587\u5B57\u6570\u5236\u9650\u304C\u51FA\u308B\u554F\u984C\u306E\u4FEE\u6B63(\u5165\u529B\u30C1\u30A7\u30C3\u30AF\u306E\u4E0A\u9650\u3092\u64A4\u53BB)", "v3.91.0: \u77ED\u3044\u30E1\u30C3\u30BB\u30FC\u30B8\u3067\u3082\u6587\u5B57\u6570\u5236\u9650\u30A8\u30E9\u30FC\u304C\u51FA\u308B\u554F\u984C\u3092\u4FEE\u6B63(\u9001\u4FE1\u4E0A\u9650\u3092\u5927\u5E45\u7DE9\u548C)", "v3.90.0: \u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u304C\u958B\u304B\u306A\u3044\u554F\u984C\u3092\u4FEE\u6B63(\u6700\u4E0A\u4F4D\u8868\u793A+\u30C9\u30C3\u30AF\u304B\u3089\u76F4\u63A5\u547C\u3073\u51FA\u3057)", "v3.89.3: \u30C8\u30FC\u30AF\u4EE5\u5916\u306E\u30BF\u30D6\u3067\u306F\u5DE6\u306E\u30C8\u30FC\u30AF\u4E00\u89A7\u3092\u96A0\u3059", "v3.89.2: Keep\u30E1\u30E2\u306A\u3069\u5225\u30E1\u30CB\u30E5\u30FC\u3067\u306F1\u30BF\u30C3\u30D7\u30E1\u30CB\u30E5\u30FC\u3092\u51FA\u3055\u306A\u3044\u3088\u3046\u306B\u3057\u305F", "v3.89.1: \u62EC\u5F27\u629C\u3051\u3092\u4FEE\u6B63(\u30C8\u30FC\u30AF\u30E1\u30CB\u30E5\u30FC\u958B\u9589\u30C8\u30B0\u30EB\u5B8C\u5168\u7248)", "v3.89.0: \u30C8\u30FC\u30AF\u30E1\u30CB\u30E5\u30FC\u304C\u9589\u3058\u306A\u3044\u554F\u984C\u3092\u4FEE\u6B63(\u30C8\u30B0\u30EB\u5316+\u80CC\u666F\u30BF\u30C3\u30D7\u3067\u9589\u3058\u308B)", "v3.88.5: \u623B\u308B\u30DC\u30BF\u30F3\u306E\u30BB\u30EC\u30AF\u30BF\u5F15\u7528\u7B26\u3092\u4FEE\u6B63(\u69CB\u6587\u30A8\u30E9\u30FC\u89E3\u6D88)", "v3.88.4: \u5168\u753B\u9762\u753B\u9762\u7528\u306E\u623B\u308B\u30DC\u30BF\u30F3\u3092\u5E38\u8A2D+\u30C9\u30C3\u30AFCSS\u7834\u7247\u3092\u6383\u9664", "v3.88.3: \u30C9\u30C3\u30AF\u306E\u30A2\u30A4\u30B3\u30F3\u30DC\u30BF\u30F3\u3092\u7D71\u4E00\u30B5\u30A4\u30BA\u306B\u3057\u3066\u4F59\u767D\u3092\u5747\u7B49\u5316", "v3.88.2: \u30DE\u30A4\u30DA\u30FC\u30B8(\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB)\u3092\u5168\u753B\u9762\u8868\u793A\u306B\u3057\u305F", "v3.88.1: \u30D7\u30ED\u30D5\u30DC\u30BF\u30F3\u3092\u8A2D\u5B9A\u3067\u306F\u306A\u304F\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB\u753B\u9762\u3092\u76F4\u63A5\u958B\u304F\u3088\u3046\u306B\u4FEE\u6B63", "v3.88.0: \u30C8\u30FC\u30AF\u4E00\u89A7\u30D8\u30C3\u30C0\u30FC\u306B\u30D7\u30ED\u30D5\u30A3\u30FC\u30EB\u30DC\u30BF\u30F3(\u81EA\u5206\u306E\u30A2\u30A4\u30B3\u30F3\u8868\u793A\u30FB1\u30BF\u30C3\u30D7\u3067\u958B\u304F)", "v3.87.0: Voom\u3092\u9589\u3058\u305F\u5F8C\u306B\u5DE6\u306E\u30C8\u30FC\u30AF\u4E00\u89A7\u304C\u6D88\u3048\u308B\u554F\u984C\u3092\u81EA\u52D5\u4FEE\u5FA9", "v3.86.2: \u62DB\u5019\u30D4\u30C3\u30AB\u30FC\u306E\u6539\u884C\u30B3\u30FC\u30C9\u51E6\u7406\u3092\u4FEE\u6B63", "v3.86.1: 1\u30BF\u30C3\u30D7\u30E1\u30CB\u30E5\u30FC+\u30B0\u30EB\u30FC\u30D7\u5F8C\u304B\u3089\u62DB\u5F85(\u30EF\u30A4\u30E4JS\u5B8C\u5168\u4FEE\u5FA9)", "v3.86.0: \u30C1\u30E3\u30C3\u30C8\u540D\u30921\u30BF\u30C3\u30D7\u3067\u30E1\u30CB\u30E5\u30FC\u8868\u793A+\u30B0\u30EB\u30FC\u30D7\u306B\u5F8C\u304B\u3089\u30E1\u30F3\u30D0\u30FC\u62DB\u5F85", "v3.85.5: \u30BB\u30EC\u30AF\u30BF\u306E\u30AF\u30A9\u30FC\u30C8\u5D29\u308C\u3092\u89E3\u6D88(\u69CB\u6587\u30A8\u30E9\u30FC\u5B8C\u5168\u4FEE\u6B63)", "v3.85.4: Voom\u91CD\u8907\u89E3\u6D88+\u30C9\u30C3\u30AF\u4E26\u3073\u9806\u3092\u30C8\u30FC\u30AF/\u53CB\u3060\u3061/Voom/\u30B9\u30BF\u30F3\u30D7/\u8A2D\u5B9A\u306B\u56FA\u5B9A", "v3.85.3: \u30C9\u30C3\u30AF\u3092\u30A2\u30A4\u30B3\u30F3\u306E\u307F\u306B\u3057\u305F(\u7D14\u6B63\u30DC\u30BF\u30F3\u306E\u6587\u5B57\u3092\u975E\u8868\u793A)", "v3.85.2: \u30EF\u30A4\u30E4JS\u306E\u9589\u3058\u30D6\u30E9\u30B1\u30C3\u30C8\u4FEE\u6B63(\u69CB\u6587\u30A8\u30E9\u30FC\u5B8C\u5168\u89E3\u6D88)", "v3.85.1: \u30EF\u30A4\u30E4JS\u9589\u3058\u30BF\u30B0\u4FEE\u5FA9(\u6839\u672C\u539F\u56E0)+\u7D14\u6B63\u30DC\u30BF\u30F3\u3092\u30C9\u30C3\u30AF\u3078\u79FB\u52D5\u3059\u308B\u65B9\u5F0F", "v3.85.0: \u524D\u306E\u4E0B\u30C9\u30C3\u30AF\u306B\u623B\u3057\u305F+\u62BC\u305B\u306A\u3044\u30D0\u30B0\u3092\u30A8\u30F3\u30B8\u30F3\u3067\u4FEE\u5FA9+\u4E0B\u90E8\u306E\u30B3\u30FC\u30C9\u8868\u793A\u3092\u5EC3\u6B62", "v3.84.2: \u62BC\u305B\u306A\u3044\u30D0\u30B0\u3092JS\u30A8\u30F3\u30B8\u30F3\u3067\u6839\u672C\u4FEE\u5FA9(\u8986\u3044\u304B\u3076\u3055\u308A\u89E3\u9664+\u53CD\u5FDC\u78BA\u8A8D+\u81EA\u52D5\u518D\u9001)", "v3.84.1: \u30C9\u30C3\u30AFCSS\u3092\u30DA\u30FC\u30B8\u6700\u5F8C\u5C3E\u306B\u5DEE\u3057\u66FF\u3048(\u7E26\u4E26\u3073\u5D29\u308C\u3092\u4FEE\u6B63\u30FB\u6A2A\u4E26\u3073\u78BA\u5B9A)", "v3.84.0: \u30A2\u30D7\u30EA\u672C\u4F53\u306E\u30CA\u30D3\u3092\u305D\u306E\u307E\u307E\u4E0B\u30C9\u30C3\u30AF\u306B\u5909\u5F62(\u62BC\u305B\u306A\u3044\u554F\u984C\u306E\u6839\u672C\u89E3\u6C7A)", "v3.83.4: \u30A2\u30A4\u30B3\u30F3\u304C\u62BC\u305B\u306A\u3044\u554F\u984C\u3092\u4FEE\u6B63(\u30AF\u30EA\u30C3\u30AF\u59D4\u8B72+\u6700\u4E0A\u4F4D\u8868\u793A)", "v3.83.3: \u30C9\u30C3\u30AF\u306E\u6587\u5B57\u3092\u6D88\u3057\u3066\u30A2\u30A4\u30B3\u30F3\u306E\u307F\u306B\u3057\u305F", "v3.83.2: \u62BC\u305B\u306A\u3044\u554F\u984C\u4FEE\u6B63(sync\u6C38\u4E45\u5316)+iPad\u306F\u30C9\u30C3\u30AF\u3092\u5DE6\u30DA\u30A4\u30F3\u5185\u3078", "v3.83.1: UI\u306ECSS\u3068\u30C9\u30C3\u30AF\u3092\u30DA\u30FC\u30B8\u306EHTML\u306B\u76F4\u63A5\u66F8\u304D\u8FBC\u3093\u3060\u3002JS\u304C\u8AAD\u3081\u306A\u304F\u3066\u3082\u898B\u305F\u76EE\u304C\u5B8C\u6210\u3059\u308B", "v3.82.0: UI(\u30C9\u30C3\u30AF\u30FB\u8272\u30FB\u30B9\u30E9\u30A4\u30C9)\u3092\u30DA\u30FC\u30B8\u306B\u76F4\u63A5\u57CB\u3081\u8FBC\u3093\u3060\u3002\u5916\u90E8JS\u306F\u6A5F\u80FD\u3060\u3051\u306B\u30B9\u30EA\u30E0\u5316", "v3.81.1: \u4E0B\u304B\u3089\u51FA\u308B\u30E1\u30CB\u30E5\u30FC(\u30E1\u30F3\u30D0\u30FC\u3092\u898B\u308B\u306A\u3069)\u3092\u958B\u3044\u3066\u308B\u9593\u306F\u4E0B\u306E\u30C9\u30C3\u30AF\u3092\u96A0\u3057\u3066\u3001\u30DC\u30BF\u30F3\u304C\u62BC\u305B\u308B\u3088\u3046\u306B\u3057\u305F", "v3.81.0: \u307E\u3060\u898B\u306B\u304F\u304B\u3063\u305F\u6587\u5B57(\u6642\u523B\u30FB\u30C8\u30FC\u30AF\u4E00\u89A7\u30FB\u5165\u529B\u6B04\u30FB\u30E1\u30CB\u30E5\u30FC)\u3092\u3055\u3089\u306B\u660E\u308B\u304F\u3057\u305F\u3002\u8272\u306E\u5143(\u5909\u6570)\u304B\u3089\u76F4\u3057\u305F\u306E\u3067\u5168\u4F53\u304C\u8AAD\u3081\u308B", "v3.80.0: \u8A2D\u5B9A\u306E\u4E2D\u306E\u6587\u5B57\u304C\u8AAD\u3081\u308B\u3088\u3046\u306B\u306A\u3063\u305F(\u767D\u3044\u753B\u9762\u306B\u306F\u6FC3\u3044\u6587\u5B57)\u30FB\u30C1\u30E3\u30C3\u30C8\u306E\u6642\u9593\u3084\u5165\u529B\u6B04\u306E\u8584\u3044\u6587\u5B57\u3092\u660E\u308B\u304F\u3057\u305F", "v3.79.0: \u5165\u529B\u6B04\u304C\u4E0B\u306E\u30E1\u30CB\u30E5\u30FC\u306B\u96A0\u308C\u306A\u3044\u3088\u3046\u306B\u306A\u3063\u305F\u30FB\u9577\u3044\u540D\u524D\u306E\u8868\u793A\u5D29\u308C\u3092\u76F4\u3057\u305F\u30FB\u30E1\u30C3\u30BB\u30FC\u30B8\u5185\u30EA\u30F3\u30AF\u3092\u898B\u3084\u3059\u304F", "v3.78.0: \u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u306F\u300C\u3064\u3044\u304B\u65B9\u5F0F\u300D\u306B\u306A\u3063\u305F\u3002\u65B0\u3057\u3044\u52D5\u753B\u3060\u3051\u81EA\u52D5\u3067\u843D\u3068\u3059\u30FB\u6301\u3063\u3066\u308B\u52D5\u753B\u306F\u518D\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3057\u306A\u3044", "v3.77.0: \u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3057\u305F\u52D5\u753B\u304C\u518D\u8D77\u52D5\u3067\u6D88\u3048\u308B\u539F\u56E0(Voom\u30AD\u30E3\u30C3\u30B7\u30E5\u306E\u5168\u524A\u9664)\u3092\u4FEE\u7406\u30FB\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u306F\u78BA\u5B9F\u306B\u4FDD\u5B58\u30FB\u518D\u751F\u306E\u4E71\u308C\u3092\u4FEE\u6B63", "v3.76.2: \u300C\u5168\u90E8\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u300D\u3092\u62BC\u3057\u305F\u3089\u3059\u3050\u59CB\u307E\u308B\u3088\u3046\u306B\u306A\u3063\u305F\u30FB\u9032\u307E\u306A\u3044\u539F\u56E0\u3092\u4FEE\u6B63\u30FB\u6D88\u3048\u305F\u53E4\u3044\u5199\u771F3\u4EF6\u306E\u30A8\u30E9\u30FC\u53C2\u7167\u3092\u9664\u53BB", "v3.76.1: \u8A2D\u5B9A\u753B\u9762\u304C\u4E0B\u306E\u30E1\u30CB\u30E5\u30FC\u3068\u91CD\u306A\u3089\u306A\u304F\u306A\u3063\u305F\u30FB\u6587\u5B57\u3092\u6FC3\u304F\u3057\u3066\u898B\u3084\u3059\u304F\u30FB\u9078\u629E\u4E2D\u306E\u30BF\u30D6\u306F1\u3064\u3060\u3051\u5149\u308B", "v3.76.0: Voom\u4E2D\u306F\u30E1\u30CB\u30E5\u30FC\u975E\u8868\u793A\u30FB\u30D7\u30ED\u30D5\u3092\u8A2D\u5B9A\u306B\u7D71\u5408\u3057\u3066\u30E1\u30CB\u30E5\u30FC\u306F5\u30BF\u30D6\u306B", "v3.75.0: UI\u5B8C\u5168\u30EA\u30CB\u30E5\u30FC\u30A2\u30EB\u3002\u5DE6\u30E1\u30CB\u30E5\u30FC\u3092\u5EC3\u6B62\u3057\u3066\u4E0B\u306E\u30C9\u30C3\u30AF\u306B\u3002\u30D7\u30ED\u30D5\u306F\u5199\u771F\u304C\u51FA\u308B", "v3.74.0: Voom\u304C\u6A2A\u306B\u30B9\u30E9\u30A4\u30C9\u3067\u304D\u308B\u3088\u3046\u306B\u306A\u3063\u305F\u30FB\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u306E\u9032\u6357\u304C\u30D0\u30FC\u3067\u898B\u3048\u308B\u30FBPC\u306E\u7121\u99C4\u306A\u7A7A\u304D\u3084\u7DDA\u3092\u524A\u9664", "v3.73.1: \u30C9\u30C3\u30AF\u306E\u6587\u5B57\u3068\u30A2\u30A4\u30B3\u30F3\u3092\u5927\u304D\u304F\u3057\u3066\u898B\u3084\u3059\u304F\u3057\u305F", "v3.73.0: \u30C9\u30C3\u30AF\u30926\u30BF\u30D6\u306B\u518D\u69CB\u6210\u3002\u8A2D\u5B9A\u30BF\u30D6\u65B0\u8A2D\u30FB\u30D7\u30ED\u30D5\u306F\u5199\u771F\u30FB\u5E83\u544A\u7CFB\u306F\u30C9\u30C3\u30AF\u306B\u51FA\u306A\u3044", "v3.73.0: \u30C9\u30C3\u30AF\u30926\u30BF\u30D6\u306B\u518D\u69CB\u6210\u3002\u8A2D\u5B9A\u30BF\u30D6\u65B0\u8A2D\u30FB\u30D7\u30ED\u30D5\u306F\u5199\u771F\u30FB\u5E83\u544A\u7CFB\u306F\u30C9\u30C3\u30AF\u306B\u51FA\u306A\u3044", "v3.72.0: UI\u3092Liquid Glass\u98A8\u306B\u5237\u65B0\u3002\u30E1\u30CB\u30E5\u30FC\u304C\u753B\u9762\u4E0B\u306E\u6D6E\u3044\u305F\u30AC\u30E9\u30B9\u30C9\u30C3\u30AF\u306B\u306A\u3063\u305F(Voom\u4E2D\u306F\u96A0\u308C\u308B)", "v3.63.0: Voom\u306E\u52D5\u753B\u3092\u3059\u3050\u8AAD\u307F\u59CB\u3081\u308B\u3002\u8A2D\u5B9A\u306E\u300C\u5148\u8AAD\u307F\u300D\u30AA\u30F3\u3067\u518D\u751F\u4E2D\u306B\u6B62\u307E\u308A\u306B\u304F\u304F\u306A\u308B(\u901A\u4FE1\u91CF\u306F\u5897\u3048\u308B)", "v3.62.1: \u7BA1\u7406\u8005\u30E1\u30CB\u30E5\u30FC\u306B\u300C\u524A\u9664\u6E08\u307F\u30A2\u30AB\u30A6\u30F3\u30C8\u306E\u5FA9\u65E7\u300D\u3092\u8FFD\u52A0\u3057\u305F(\u4E00\u89A7\u30FB\u540D\u524D/ID\u5FA9\u65E7\u30FB\u5FA9\u65E7\u5F8C\u306E\u30D1\u30B9\u30EF\u30FC\u30C9\u8868\u793A)", "v3.62.0: \u30A2\u30AB\u30A6\u30F3\u30C8\u3092\u524A\u9664\u3057\u3066\u308230\u65E5\u4EE5\u5185\u306A\u3089\u7BA1\u7406\u8005\u304C\u5FA9\u65E7\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F\u3002\u524A\u9664\u3055\u308C\u3066\u3044\u306A\u3044\u306E\u306B\u300C\u524A\u9664\u3055\u308C\u307E\u3057\u305F\u300D\u8868\u793A\u304C\u51FA\u308B\u554F\u984C\u3092\u4FEE\u6B63", "v3.52.9: \u4FDD\u5B58\u304C\u59CB\u307E\u3089\u306A\u3044\u554F\u984C\u3092\u76F4\u3057\u305F\u3002\u5909\u63DB\u304C\u7D42\u308F\u3063\u305F\u3089\u300C\u4FDD\u5B58\u3059\u308B\u300D\u3092\u62BC\u3059\u65B9\u5F0F\u306B\u5909\u66F4(iPhone\u5BFE\u5FDC)", "v3.61.0: \u30B9\u30BF\u30F3\u30D7\u4FDD\u5B58\u3092bluechatx\u6642\u4EE3\u306E\u4ED5\u7D44\u307F\u306B\u623B\u3057\u305F(\u5909\u63DB\u306A\u3057\u30FB\u5143\u306E\u307E\u307E\u7AEF\u672B\u3078\u4FDD\u5B58\u30FB\u52D5\u304F\u30B9\u30BF\u30F3\u30D7\u3082\u52D5\u304F)", "v3.52.8: \u52D5\u304F\u30B9\u30BF\u30F3\u30D7\u3092\u9577\u62BC\u3057\u3067GIF\u4FDD\u5B58\u3067\u304D\u308B\u3088\u3046\u306B\u3057\u305F", "v3.52.5: \u30C1\u30E3\u30C3\u30C8\u306E\u672C\u6587\u30927\u884C\u307E\u3067\u306B\u5236\u9650\uFF08\u524D\u306E\u9577\u3044\u30E1\u30C3\u30BB\u30FC\u30B8\u30827\u884C\u76EE\u307E\u3067\u8868\u793A\uFF09", "iPad\u306E2\u30DA\u30A4\u30F3\u3092\u53D6\u308A\u6D88\u3057\u3066\u524D\u306EUI\u306B\u623B\u3057\u305F(\u30DE\u30A4\u30DA\u30FC\u30B8\u304C\u5D29\u308C\u308B\u305F\u3081)", "\u56DE\u7DDA(IP)\u30D6\u30ED\u30C3\u30AF\u3092\u8FFD\u52A0\u3002\u5C0F\u3055\u3044\u300C\u81EA\u5DF1\u8CAC\u4EFB\u3067\u5229\u7528\u3059\u308B\u300D\u3067\u7D9A\u3051\u3089\u308C\u308B\u3002\u7406\u7531\u306F /block \u306B\u8AAC\u660E", "iPad\u306E2\u30DA\u30A4\u30F3\u3067\u30DE\u30A4\u30DA\u30FC\u30B8\u304C\u6E83\u308C\u308B\u554F\u984C\u3092\u76F4\u3057\u307E\u3057\u305F(\u5217\u3092\u5E83\u3052\u3066\u6587\u5B57\u306E\u305F\u305F\u307F\u8FBC\u307F\u3092\u9632\u3050)", "Keep\u30DC\u30BF\u30F3\u304C\u4E00\u89A7\u306E\u6700\u5F8C\u306E\u884C\u306B\u91CD\u306A\u308B\u554F\u984C\u3092\u76F4\u3057\u307E\u3057\u305F(\u5148\u982D\u306B\u79FB\u52D5)", "\u30C8\u30FC\u30AF\u3092\u9078\u3093\u3067\u3044\u306A\u3044\u3068\u304D\u306F\u5165\u529B\u6B04\u3092\u96A0\u3059\u3088\u3046\u306B\u3057\u307E\u3057\u305F", "Voom\u306E\u52D5\u753B\u306E\u7F6E\u304D\u5834\u3092KV(1GB)\u304B\u3089D1(5GB)\u3078\u5F15\u3063\u8D8A\u3057\u3002\u53E4\u3044\u52D5\u753B\u306FKV\u304B\u3089\u8AAD\u3080\u306E\u3067\u305D\u306E\u307E\u307E\u898B\u3089\u308C\u308B", "\u30B3\u30E1\u30F3\u30C8\u9001\u4FE1\u304C\u5225\u306E\u5834\u6240\u304B\u3089\u547C\u3093\u3067\u3044\u3066\u540D\u524D\u304C\u7A7A\u306B\u306A\u3063\u3066\u3044\u305F\u306E\u3092\u76F4\u3057\u305F\u3002\u540D\u524D\u304C\u7121\u3044\u3068\u304D\u306F\u9001\u3089\u305A\u306B\u9078\u3093\u3067\u3082\u3089\u3046", "\u6614\u306E\u30B3\u30E1\u30F3\u30C8\u3092\u300C\u540D\u7121\u3057\uFF08\u6614\u306E\u6295\u7A3F\uFF09\u300D\u3068\u8868\u793A\u3057\u3066\u3001\u76F4\u305B\u306A\u3044\u3082\u306E\u3060\u3068\u308F\u304B\u308B\u3088\u3046\u306B\u3057\u305F", "\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u3067\u4ED6\u306E\u4EBA\u3092\u62FE\u308F\u306A\u3044\u3088\u3046\u306B\u3057\u305F(\u30A2\u30D7\u30EA\u672C\u4F53\u306E\u5024\u3092\u6700\u512A\u5148\u30FB\u5B9F\u5728\u3059\u308BID\u3060\u3051\u3092\u4FDD\u5B58)", "\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u304C\u300C\u540D\u7121\u3057\u300D\u306B\u306A\u308B\u554F\u984C\u3092\u6839\u6CBB\u3002\u521D\u3081\u3066\u306E1\u56DE\u3060\u3051\u300C\u3060\u308C\u3068\u3057\u3066\u9001\u308B\u304B\u300D\u3092\u9078\u3076\u3068\u3001\u4EE5\u5F8C\u306F\u81EA\u52D5\u3067\u540D\u524D\u304C\u5165\u308B", "\u60C5\u5831\u30BF\u30D6\u3092\u8FFD\u52A0(\u66F4\u65B0\u5C65\u6B74\u3068\u3067\u304D\u308B\u3053\u3068)\u3002\u3044\u307E\u516C\u958B\u4E2D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u306F\u81EA\u52D5\u3067\u8AAD\u307F\u8FBC\u307F\u3001\u305D\u308C\u3088\u308A\u524D\u306F\u62BC\u3057\u305F\u3068\u304D\u3060\u3051\u958B\u304F", "\u52D5\u753B\u306E\u914D\u4FE1\u3092\u7AEF(\u30A8\u30C3\u30B8)\u3067\u30AD\u30E3\u30C3\u30B7\u30E5\u3057\u3001\u6295\u7A3F\u4E00\u89A7\u30823\u79D2\u9593\u899A\u3048\u308B\u3088\u3046\u306B\u3057\u305F", "\u30B3\u30E1\u30F3\u30C8\u306E\u540D\u524D\u304C\u30A2\u30AB\u30A6\u30F3\u30C8\u540D\u306B\u306A\u308B\u3088\u3046\u306B\u3057\u305F"] };
var DEFAULT_ADS = [
  { id: "ad-scratch", banner: "/btx/banner/ad-scratch.svg", icon: "\u{1F431}", color1: "#ff8a00", color2: "#4d79ff", title: "Scratch", text: "\u30B2\u30FC\u30E0\u3084\u30A2\u30CB\u30E1\u304C\u4F5C\u308C\u308B!\u4E16\u754C\u3067\u4E00\u756A\u4F7F\u308F\u308C\u3066\u308B\u3001\u5B50\u4F9B\u5411\u3051\u30D7\u30ED\u30B0\u30E9\u30DF\u30F3\u30B0\u3002\u7121\u6599\u3002", url: "https://scratch.mit.edu" },
  { id: "ad-linestore", banner: "/btx/banner/ad-linestore.svg", icon: "\u{1F381}", color1: "#06c755", color2: "#17b341", title: "LINE\u30B9\u30BF\u30F3\u30D7\u30B9\u30C8\u30A2", text: "Voom \u306B\u53D6\u308A\u8FBC\u3081\u308B\u30B9\u30BF\u30F3\u30D7\u3092\u63A2\u3059\u306A\u3089\u3053\u3053\u3002", url: "https://store.line.me" },
  { id: "ad-canva", banner: "/btx/banner/ad-canva.svg", icon: "\u{1F3A8}", color1: "#7d2ae8", color2: "#00c4cc", title: "Canva", text: "\u30C1\u30E9\u30B7\u30FB\u30A2\u30A4\u30B3\u30F3\u30FB\u30B9\u30E9\u30A4\u30C9\u304C\u7121\u6599\u3067\u4F5C\u308C\u308B\u3002\u5B66\u6821\u306E\u767A\u8868\u306B\u3082\u3002", url: "https://www.canva.com" },
  { id: "ad-genspark", banner: "/btx/banner/ad-genspark.svg", icon: "\u2728", color1: "#6a5cff", color2: "#00d4ff", title: "Genspark", text: "BlueTalk \u304C\u4F5C\u3089\u308C\u305F\u5834\u6240\u3002AI \u306B\u8A71\u3057\u304B\u3051\u308B\u3060\u3051\u3067\u30A2\u30D7\u30EA\u304C\u4F5C\u308C\u308B\u3002", url: "https://www.genspark.ai" }
];
var CORS = {
  "access-control-allow-origin": "https://bluetalk.by-youhei.workers.dev",
  "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization",
  "access-control-max-age": "86400"
};
function res(body, status, ctype, extra) {
  const h = Object.assign({ "content-type": ctype || "text/plain; charset=utf-8" }, CORS, extra || {});
  return new Response(body, { status: status || 200, headers: h });
}
__name(res, "res");
__name2(res, "res");
function jsonRes(obj, status, headers) {
  return res(JSON.stringify(obj), status || 200, "application/json; charset=utf-8", headers);
}
__name(jsonRes, "jsonRes");
__name2(jsonRes, "jsonRes");
function b64ToBuf(b64) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++)
    u[i] = bin.charCodeAt(i);
  return u.buffer;
}
__name(b64ToBuf, "b64ToBuf");
__name2(b64ToBuf, "b64ToBuf");
function whenStr(ts) {
  const d = new Date(ts + 9 * 3600 * 1e3);
  const p = /* @__PURE__ */ __name2((n) => n < 10 ? "0" + n : "" + n, "p");
  return d.getUTCMonth() + 1 + "/" + d.getUTCDate() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
}
__name(whenStr, "whenStr");
__name2(whenStr, "whenStr");
async function kvRetry(fn, tries) {
  let err;
  for (let i = 0; i < (tries || 4); i++) {
    try {
      return await fn();
    } catch (e) {
      err = e;
      await new Promise((r) => setTimeout(r, 250 * Math.pow(2, i)));
    }
  }
  throw err;
}
__name(kvRetry, "kvRetry");
__name2(kvRetry, "kvRetry");
async function resolveAuthor(env, user) {
  const u = String(user == null ? "" : user).trim();
  if (!u || u === "unknown")
    return "";
  try {
    const raw = await btKvGet2(env, "bluetalk:table:users");
    const list = raw ? JSON.parse(raw) : [];
    const hit = list.filter((x) => String(x.id) === u)[0];
    if (hit)
      return String(hit.display_name || hit.username || u);
  } catch (e) {
  }
  return u;
}
__name(resolveAuthor, "resolveAuthor");
__name2(resolveAuthor, "resolveAuthor");
var __postsMemo = { t: 0, v: null };
var __postsJsonMemo = { t: 0, json: null, etag: "" };
function bustPosts() {
  __postsMemo = { t: 0, v: null };
  __postsJsonMemo = { t: 0, json: null, etag: "" };
}
__name(bustPosts, "bustPosts");
__name2(bustPosts, "bustPosts");
async function _getPostsRaw(env) {
  const r = await btKvGet2(env, "btx_voom_posts");
  return r ? JSON.parse(r) : [];
}
__name(_getPostsRaw, "_getPostsRaw");
__name2(_getPostsRaw, "_getPostsRaw");
async function getPosts(env) {
  const now = Date.now();
  if (__postsMemo.v && now - __postsMemo.t < 3e3)
    return __postsMemo.v;
  const v = await _getPostsRaw(env);
  __postsMemo = { t: Date.now(), v };
  return v;
}
__name(getPosts, "getPosts");
__name2(getPosts, "getPosts");
async function putPosts(env, posts) {
  bustPosts();
  await btKvPut2(env, "btx_voom_posts", JSON.stringify(posts));
}
__name(putPosts, "putPosts");
__name2(putPosts, "putPosts");
async function isAdmin2(env, token) {
  return token ? await btKvGet2(env, "btx_admin_" + token) === "1" : false;
}
// ---- Backblaze B2 media storage (v3.99.30) ----
// Config (keyId/appKey/bucket) is stored server-side in KV btx_b2_config,
// entered by the admin via /btx/b2setup. Never returned by any endpoint.
// When B2 is not configured or a B2 call fails, callers fall back to
// the existing D1/KV storage, so behaviour is unchanged until setup.
var BT_B2_CACHE = { at: 0, cfg: null, auth: null, authAt: 0, authKey: "" };
async function btB2Cfg(env, force) {
  if (!force && Date.now() - BT_B2_CACHE.at < 300000) return BT_B2_CACHE.cfg;
  let cfg = null;
  try { const raw = await btKvGet2(env, "btx_b2_config"); if (raw) cfg = JSON.parse(raw); } catch (e) {}
  if (cfg && !(cfg.keyId && cfg.appKey && cfg.bucketName)) cfg = null;
  BT_B2_CACHE.at = Date.now(); BT_B2_CACHE.cfg = cfg;
  return cfg;
}
async function btB2Call(auth, name, body) {
  const r = await fetch(auth.apiUrl + "/b2api/v3/" + name, { method: "POST", headers: { "Authorization": auth.token, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(name + ": " + String(j.message || j.code || r.status).slice(0, 200));
  return j;
}
async function btB2Auth(env, cfg, force) {
  if (!force && BT_B2_CACHE.auth && BT_B2_CACHE.authKey === cfg.keyId && Date.now() - BT_B2_CACHE.authAt < 43200000) return BT_B2_CACHE.auth;
  const r = await fetch("https://api.backblazeb2.com/b2api/v3/b2_authorize_account", { headers: { "Authorization": "Basic " + btoa(cfg.keyId + ":" + cfg.appKey) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("b2_authorize_account: " + String(j.message || j.code || r.status).slice(0, 200));
  const allowed = j.allowed || {};
  const caps = allowed.capabilities || [];
  const need = ["readFiles", "writeFiles", "deleteFiles", "listFiles"];
  const missing = need.filter((c) => caps.indexOf(c) < 0);
  if (missing.length) throw new Error("application key capabilities missing: " + missing.join(","));
  const auth = { apiUrl: j.apiUrl, downloadUrl: j.downloadUrl, token: j.authorizationToken, accountId: j.accountId, bucketId: cfg.bucketId || "", bucketName: cfg.bucketName || "" };
  if (allowed.bucketId) { auth.bucketId = allowed.bucketId; auth.bucketName = allowed.bucketName || auth.bucketName; }
  if (!auth.bucketId) {
    const lb = await btB2Call(auth, "b2_list_buckets", { accountId: auth.accountId });
    const hit = (lb.buckets || []).filter((b) => b.bucketName === auth.bucketName)[0];
    if (hit) auth.bucketId = hit.bucketId;
    else {
      const cb = await btB2Call(auth, "b2_create_bucket", { accountId: auth.accountId, bucketName: auth.bucketName, bucketType: "allPrivate" });
      auth.bucketId = cb.bucketId;
    }
  }
  cfg.bucketId = auth.bucketId; cfg.bucketName = auth.bucketName;
  BT_B2_CACHE.auth = auth; BT_B2_CACHE.authAt = Date.now(); BT_B2_CACHE.authKey = cfg.keyId;
  return auth;
}
function btB2Name(name) { return String(name).split("/").map(encodeURIComponent).join("/"); }
async function btB2PutOrThrow(env, name, buf, ctype, cfgOverride) {
  const cfg = cfgOverride || await btB2Cfg(env);
  if (!cfg) return false;
  const auth = await btB2Auth(env, cfg, !!cfgOverride);
  const u8 = buf instanceof ArrayBuffer ? new Uint8Array(buf) : ArrayBuffer.isView(buf) ? new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) : new Uint8Array(buf);
  const up = await btB2Call(auth, "b2_get_upload_url", { bucketId: auth.bucketId });
  const digest = await crypto.subtle.digest("SHA-1", u8);
  const sha1 = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const r = await fetch(up.uploadUrl, { method: "POST", headers: { "Authorization": up.authorizationToken, "X-Bz-File-Name": btB2Name(name), "Content-Type": ctype || "application/octet-stream", "Content-Length": String(u8.byteLength), "X-Bz-Content-Sha1": sha1 }, body: u8 });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error("b2_upload: " + String(j.message || j.code || r.status).slice(0, 200)); }
  return true;
}
async function btB2Put(env, name, buf, ctype) {
  try { return await btB2PutOrThrow(env, name, buf, ctype, null); } catch (e) { return false; }
}
async function btB2Get(env, name) {
  try {
    const cfg = await btB2Cfg(env);
    if (!cfg) return null;
    const auth = await btB2Auth(env, cfg);
    const r = await fetch(auth.downloadUrl + "/file/" + encodeURIComponent(auth.bucketName) + "/" + btB2Name(name), { headers: { "Authorization": auth.token } });
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    return { buf, ctype: r.headers.get("content-type") || "" };
  } catch (e) { return null; }
}
async function btB2Exists(env, name) {
  try {
    const cfg = await btB2Cfg(env);
    if (!cfg) return false;
    const auth = await btB2Auth(env, cfg);
    const j = await btB2Call(auth, "b2_list_file_names", { bucketId: auth.bucketId, prefix: name, maxFileCount: 1 });
    return (j.files || []).some((f) => f.fileName === name);
  } catch (e) { return false; }
}
async function btB2Delete(env, name) {
  try {
    const cfg = await btB2Cfg(env);
    if (!cfg) return 0;
    const auth = await btB2Auth(env, cfg);
    const j = await btB2Call(auth, "b2_list_file_versions", { bucketId: auth.bucketId, prefix: name, maxFileCount: 100 });
    let n = 0;
    for (const f of j.files || []) {
      if (f.fileName !== name) continue;
      await btB2Call(auth, "b2_delete_file_version", { fileName: f.fileName, fileId: f.fileId });
      n++;
    }
    return n;
  } catch (e) { return 0; }
}
async function btB2Test(env, cfg) {
  BT_B2_CACHE.auth = null; BT_B2_CACHE.authAt = 0; BT_B2_CACHE.authKey = "";
  const auth = await btB2Auth(env, cfg, true);
  const body = new TextEncoder().encode("bluetalk b2 setup test " + Date.now());
  await btB2PutOrThrow(env, "bluetalk/_setup_test.txt", body, "text/plain", cfg);
  const got = await btB2Get(env, "bluetalk/_setup_test.txt");
  // btB2Get reads stored config; during first setup it is not stored yet,
  // so verify via a direct download with the fresh auth instead.
  let okRead = !!(got && got.buf && got.buf.byteLength === body.byteLength);
  if (!okRead) {
    const r = await fetch(auth.downloadUrl + "/file/" + encodeURIComponent(auth.bucketName) + "/bluetalk/_setup_test.txt", { headers: { "Authorization": auth.token } });
    okRead = r.ok && (await r.arrayBuffer()).byteLength === body.byteLength;
  }
  if (!okRead) throw new Error("b2 test read failed");
  const lv = await btB2Call(auth, "b2_list_file_versions", { bucketId: auth.bucketId, prefix: "bluetalk/_setup_test.txt", maxFileCount: 10 });
  for (const f of lv.files || []) if (f.fileName === "bluetalk/_setup_test.txt") await btB2Call(auth, "b2_delete_file_version", { fileName: f.fileName, fileId: f.fileId });
  return { bucketId: auth.bucketId, bucketName: auth.bucketName };
}

__name(isAdmin2, "isAdmin2");
__name2(isAdmin2, "isAdmin");
async function btLogStamp(env, pid, ok, detail) { return; }
__name(btLogStamp, "btLogStamp");
__name2(btLogStamp, "btLogStamp");
async function lineStickers(env, pid) {
  try {
    const r = await fetch("https://stickershop.line-scdn.net/stickershop/v1/product/" + pid + "/android/productInfo.meta.json", { headers: { "user-agent": "Mozilla/5.0" } });
    if (!r.ok) {
      await btLogStamp(env, pid, false, "http_" + r.status);
      return jsonRes({ ok: false, error: "sticker_pack_not_found" }, 404);
    }
    const meta = await r.json();
    const st = meta && meta.stickers || [];
    if (!st.length) {
      await btLogStamp(env, pid, false, "no_stickers");
      return jsonRes({ ok: false, error: "sticker_pack_not_found" }, 404);
    }
    const ids = st.map((s) => s.id);
    const title = String(meta.title && (meta.title.ja || meta.title.en) || "LINE\u30B9\u30BF\u30F3\u30D7").slice(0, 60);
    let animated = false, sound = false;
    try {
      const h = await fetch("https://stickershop.line-scdn.net/stickershop/v1/sticker/" + ids[0] + "/iphone/sticker_animation.png?v=1", { method: "HEAD" });
      animated = h.ok;
    } catch (e) {
    }
    try {
      const h = await fetch("https://stickershop.line-scdn.net/stickershop/v1/sticker/" + ids[0] + "/iphone/sticker_sound.m4a?v=1", { method: "HEAD" });
      sound = h.ok;
    } catch (e) {
    }
    const variant = animated ? "iphone/sticker_animation.png" : "android/sticker.png";
    const stickers = ids.map((sid) => "https://stickershop.line-scdn.net/stickershop/v1/sticker/" + sid + "/" + variant + "?v=1");
    const sounds = sound ? ids.map((sid) => "https://stickershop.line-scdn.net/stickershop/v1/sticker/" + sid + "/iphone/sticker_sound.m4a?v=1") : null;
    await btLogStamp(env, pid, true, title + " / " + stickers.length + " mai / anim=" + animated + " sound=" + sound);
    return jsonRes({ ok: true, title, productId: pid, animated, sound, stickers, sounds });
  } catch (e) {
    return jsonRes({ ok: false, error: "page_unreachable" }, 502);
  }
}
__name(lineStickers, "lineStickers");
__name2(lineStickers, "lineStickers");
async function btSigPut(env, rec) {
  const key = "btxsig2:" + rec.call_id + ":" + rec.to;
  // ICE candidates may arrive concurrently with the SDP. Append atomically.
  if (await btD1KvInit(env)) {
    await env.BLUETALK_D1.prepare(`INSERT INTO bt_kv(k,v,exp) VALUES(?,?,?)
      ON CONFLICT(k) DO UPDATE SET v=CASE
        WHEN bt_kv.exp<? THEN excluded.v
        WHEN json_array_length(bt_kv.v)>=300 THEN json_insert(json_remove(bt_kv.v,'$[0]'),'$[#]',json(?))
        ELSE json_insert(bt_kv.v,'$[#]',json(?)) END, exp=excluded.exp`)
      .bind(key,JSON.stringify([rec]),Date.now()+600000,Date.now(),JSON.stringify(rec),JSON.stringify(rec)).run();
    return rec.id;
  }
  let arr = [];
  try {
    const v = await btKvGet2(env, key);
    arr = v ? JSON.parse(v) : [];
  } catch (e) {
    arr = [];
  }
  if (!Array.isArray(arr))
    arr = [];
  arr.push(rec);
  if (arr.length > 300)
    arr = arr.slice(-300);
  await btKvPut2(env, key, JSON.stringify(arr), 600);
  return rec.id;
}
__name(btSigPut, "btSigPut");
__name2(btSigPut, "btSigPut");
async function btSigGet(env, callId, to) {
  const out = [];
  const keys = [];
  if (callId)
    keys.push("btxsig2:" + callId + ":" + to);
  else {
    try {
      const listed = await env.BLUETALK_KV.list({ prefix: "btxsig2:", limit: 300 });
      for (const k of listed.keys)
        keys.push(k.name);
    } catch (e) {
    }
  }
  for (const kn of keys) {
    try {
      const v = await btKvGet2(env, kn);
      if (!v)
        continue;
      const a = JSON.parse(v);
      if (Array.isArray(a))
        for (const o of a) {
          if (o && String(o.to) === String(to))
            out.push(o);
        }
    } catch (e) {
    }
  }
  out.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  return out;
}
__name(btSigGet, "btSigGet");
__name2(btSigGet, "btSigGet");
async function pinHash(uid, pin) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("btxpin|" + String(uid) + "|" + String(pin)));
  return Array.from(new Uint8Array(d)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
__name(pinHash, "pinHash");
__name2(pinHash, "pinHash");
async function btxHandle(request, env, url) {
  const path = url.pathname;
  if (path === "/btx/version") {
    const obj = await btRelease(env);
    const upd = await btKvGet2(env, "btx_updating");
    if (upd) {
      try {
        obj.updating = JSON.parse(upd);
      } catch (e) {
        obj.updating = null;
      }
    }
    return jsonRes(obj);
  }
  if (path === "/btx/admin/verify" && request.method === "POST") {
    const body = await request.json();
    if (await btRateBlocked(env, request, "admin")) return jsonRes({ ok: false, error: "試行回数が多すぎます。少し待ってね" }, 429);
    const okAdmin = await btAdminPinOk(env, String(body.password || ""));
    if (!okAdmin) { await btRateHit(env, request, "admin"); return jsonRes({ ok: false }, 401); }
    const token = "a" + crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    await btKvPut2(env, "btx_admin_" + token, "1", 28800);
    return jsonRes({ ok: true, token });
  }
  if (path === "/btx/admin/restore" && request.method === "POST") {
    let b = {};
    try {
      b = await request.json();
    } catch (e) {
    }
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u30ED\u30B0\u30A4\u30F3\u304C\u5FC5\u8981\u3067\u3059" }, 403);
    const uid = String(b.id || "").trim();
    const uname = String(b.username || "").trim().toLowerCase();
    const raw = await btKvGet2(env, "bluetalk:table:users");
    const users = raw ? JSON.parse(raw) : [];
    let ix = -1;
    if (uid)
      ix = users.findIndex((x) => String(x.id) === uid);
    if (ix < 0 && uname)
      ix = users.findIndex((x) => String(x.username || "").toLowerCase() === uname || String(x.display_name || "").toLowerCase() === uname);
    let _tomb = null;
    if (ix < 0) {
      const _tKeys = [];
      if (uid)
        _tKeys.push("btx_tomb_" + uid);
      try {
        const _tl = await env.BLUETALK_KV.list({ prefix: "btx_tomb_" });
        for (const _tk of _tl && _tl.keys || []) {
          if (_tKeys.indexOf(_tk.name) < 0)
            _tKeys.push(_tk.name);
        }
      } catch (eT2) {
      }
      for (const _tk of _tKeys) {
        try {
          const _tr = await btKvGet2(env, _tk);
          if (!_tr)
            continue;
          const _td = JSON.parse(_tr);
          const _tu = _td && _td.user;
          if (!_tu)
            continue;
          const _days = (Date.now() - Number(_td.deleted_at || 0)) / 864e5;
          if (_days > 30)
            continue;
          if (uid && String(_tu.id) === uid) {
            _tomb = _td;
            break;
          }
          if (uname && (String(_tu.username || "").toLowerCase() === uname || String(_tu.display_name || "").toLowerCase() === uname)) {
            _tomb = _td;
            break;
          }
        } catch (eT3) {
        }
      }
      if (_tomb) {
        users.push(_tomb.user);
        ix = users.length - 1;
      }
    }
    if (ix < 0)
      return jsonRes({ error: "\u30E6\u30FC\u30B6\u30FC\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093(30\u65E5\u3092\u904E\u304E\u305F\u304B\u8A18\u9332\u304C\u7121\u3044)" }, 404);
    const u = users[ix];
    if (!u.deleted)
      return jsonRes({ ok: true, user: u, message: "\u3053\u306E\u30A2\u30AB\u30A6\u30F3\u30C8\u306F\u524A\u9664\u3055\u308C\u3066\u3044\u307E\u305B\u3093" });
    u.deleted = false;
    u.banned = false;
    u.ban_reason = "";
    u.restored_at = Date.now();
    u.updated_at = Date.now();
    if (b.password && String(b.password).trim())
      u.password = await btPwHash(String(b.password).trim());
    else if (!u.password)
      u.password = await btPwHash("bt" + crypto.randomUUID().slice(0, 8));
    await kvRetry(() => btKvPut2(env, "bluetalk:table:users", JSON.stringify(users)));
    BT_USERS_CACHE = { at: Date.now(), value: users };
    try {
      await btKvDel2(env, "btx_tomb_" + String(u.id));
    } catch (eT4) {
    }
    return jsonRes({ ok: true, user: { id: u.id, username: u.username || "", display_name: u.display_name || "", password: "" } });
  }
  if (path === "/btx/account/tombstone" && request.method === "POST") {
    let tb = {};
    try {
      tb = await request.json();
    } catch (eT5) {
    }
    const tUid = String(tb.id || "").trim();
    if (!tUid)
      return jsonRes({ error: "id\u304C\u5FC5\u8981" }, 400);
    const _tSess = await btSessUid(request, env);
    if (_tSess !== tUid && !(tb.admin_token && await isAdmin2(env, String(tb.admin_token))))
      return jsonRes({ ok: false, error: "forbidden" }, 403);
    const tRaw = await btKvGet2(env, "bluetalk:table:users");
    const tUsers = tRaw ? JSON.parse(tRaw) : [];
    const tU = tUsers.filter((x) => String(x.id) === tUid)[0];
    if (!tU)
      return jsonRes({ ok: false, error: "\u30E6\u30FC\u30B6\u30FC\u304C\u898B\u3064\u304B\u3089\u306A\u3044" }, 404);
    try {
      await kvRetry(() => btKvPut2(env, "btx_tomb_" + tUid, JSON.stringify({ user: { ...tU, password: "" }, deleted_at: Date.now(), via: "self" }), 2592e3));
    } catch (eT6) {
    }
    return jsonRes({ ok: true });
  }
  if (path === "/btx/admin/tombstones" && request.method === "GET") {
    const gAt = url.searchParams.get("admin_token") || "";
    if (!await isAdmin2(env, gAt))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u306E\u307F\u95B2\u89A7\u3067\u304D\u307E\u3059" }, 403);
    const outT = [];
    try {
      const tl2 = await env.BLUETALK_KV.list({ prefix: "btx_tomb_" });
      for (const tk2 of tl2 && tl2.keys || []) {
        try {
          const td2 = JSON.parse(await btKvGet2(env, tk2.name) || "null");
          if (td2 && td2.user)
            outT.push({ id: td2.user.id, username: td2.user.username || "", display_name: td2.user.display_name || "", deleted_at: td2.deleted_at, via: td2.via, days_left: Math.max(0, Math.round(30 - (Date.now() - Number(td2.deleted_at || 0)) / 864e5)) });
        } catch (eT7) {
        }
      }
    } catch (eT8) {
    }
    return jsonRes({ tombstones: outT });
  }
  if (path === "/btx/pin/status" && request.method === "GET") {
    const sUid = url.searchParams.get("user") || "";
    if (!sUid)
      return jsonRes({ ok: false }, 400);
    const _suid3 = await btSessUid(request, env);
    if (!_suid3 || _suid3 !== sUid)
      return jsonRes({ ok: false }, 401);
    let sRaw = await btKvGet2(env, "btx_pin_" + sUid);
    if (!sRaw) sRaw = await btD1KvGet(env, "btx_pin_" + sUid);
    let waRaw = await btKvGet2(env, "btx_webauthn_" + sUid);
    if (!waRaw) waRaw = await btD1KvGet(env, "btx_webauthn_" + sUid);
    let waSet = false;
    try { const _wa = JSON.parse(waRaw || "[]"); waSet = Array.isArray(_wa) && _wa.length > 0; } catch (e) {}
    return jsonRes({ ok: true, set: !!sRaw || waSet, pin: !!sRaw, passkey: waSet });
  }
  if (path === "/btx/pin/set" && request.method === "POST") {
    let b = {};
    try {
      b = await request.json();
    } catch (e) {
    }
    const uid = String(b.user || "").trim();
    const pin = String(b.pin == null ? "" : b.pin).trim();
    const pw = String(b.password == null ? "" : b.password);
    if (!uid)
      return jsonRes({ ok: false, error: "\u30ED\u30B0\u30A4\u30F3\u304C\u5FC5\u8981\u3067\u3059" }, 400);
    if (!/^[0-9A-Za-z]{4,8}$/.test(pin))
      return jsonRes({ ok: false, error: "PIN\u306F\u534A\u89D2\u82F1\u6570\u5B574\u301C8\u6587\u5B57\u306B\u3057\u3066\u306D" }, 400);
    const raw = await btKvGet2(env, "bluetalk:table:users");
    const users = raw ? JSON.parse(raw) : [];
    let u = users.filter((x) => String(x.id) === uid)[0];
    if (!u) {
      const nm = uid.toLowerCase();
      u = users.filter((x) => !x.deleted && !x.banned && (String(x.username || "").toLowerCase() === nm || String(x.display_name || "").toLowerCase() === nm))[0];
    }
    if (!u)
      return jsonRes({ ok: false, error: "\u30E6\u30FC\u30B6\u30FC\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093" }, 404);
    if (!(await btPwVerify(u.password, pw)))
      return jsonRes({ ok: false, error: "\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u9055\u3044\u307E\u3059" }, 401);
    const ph = await pinHash(u.id, pin);
    await kvRetry(() => btKvPut2(env, "btx_pin_" + u.id, JSON.stringify({ h: ph, set: Date.now() })));
    return jsonRes({ ok: true });
  }
  /* ===== WebAuthn / OSパスキー (Face ID・Touch ID・Windows Hello) ===== */
  const _waB64u = (buf) => { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const _waUnB64u = (str) => { const s = String(str || "").replace(/-/g, "+").replace(/_/g, "/"); const pad = s + "=".repeat((4 - s.length % 4) % 4); const bin = atob(pad); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
  const _waCbor = (buf) => {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let pos = 0;
    const read = () => {
      const ib = b[pos++]; const major = ib >> 5; let ai = ib & 31; let len;
      if (ai < 24) len = ai;
      else if (ai === 24) len = b[pos++];
      else if (ai === 25) { len = (b[pos] << 8) | b[pos + 1]; pos += 2; }
      else if (ai === 26) { len = b[pos] * 16777216 + (b[pos + 1] << 16) + (b[pos + 2] << 8) + b[pos + 3]; pos += 4; }
      else if (ai === 27) { len = 0; for (let i = 0; i < 8; i++) len = len * 256 + b[pos++]; }
      else throw new Error("cbor ai");
      if (major === 0) return len;
      if (major === 1) return -1 - len;
      if (major === 2) { const v = b.slice(pos, pos + len); pos += len; return v; }
      if (major === 3) { const v = new TextDecoder().decode(b.slice(pos, pos + len)); pos += len; return v; }
      if (major === 4) { const a = []; for (let i = 0; i < len; i++) a.push(read()); return a; }
      if (major === 5) { const o = {}; for (let i = 0; i < len; i++) { const k = read(); o[k] = read(); } return o; }
      if (major === 7) { if (ai === 20) return false; if (ai === 21) return true; if (ai === 22) return null; return len; }
      throw new Error("cbor major");
    };
    return read();
  };
  const _waParseAuthData = (ad) => {
    const b = ad instanceof Uint8Array ? ad : new Uint8Array(ad);
    const flags = b[32];
    const signCount = b[33] * 16777216 + (b[34] << 16) + (b[35] << 8) + b[36];
    let credId = null, cose = null;
    if (flags & 64) {
      const idLen = (b[53] << 8) | b[54];
      credId = b.slice(55, 55 + idLen);
      cose = _waCbor(b.slice(55 + idLen));
    }
    return { rpIdHash: b.slice(0, 32), flags, signCount, credId, cose };
  };
  const _waCheckClient = async (cdjBytes, type, challengeB64u) => {
    const cdj = JSON.parse(new TextDecoder().decode(cdjBytes));
    if (cdj.type !== type) return false;
    if (String(cdj.challenge).replace(/=+$/, "") !== String(challengeB64u).replace(/=+$/, "")) return false;
    const host = new URL(cdj.origin).hostname;
    if (host !== "bluetalk.by-youhei.workers.dev" && host !== "bluetalk.pages.dev") return false;
    return true;
  };
  const _waRpHashOk = async (rpIdHash) => {
    const expect = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("bluetalk.by-youhei.workers.dev")));
    if (rpIdHash.length !== expect.length) return false;
    let diff = 0; for (let i = 0; i < expect.length; i++) diff |= rpIdHash[i] ^ expect[i];
    return diff === 0;
  };
  if (path === "/btx/webauthn/register/options" && request.method === "POST") {
    const uid = await btSessUid(request, env);
    if (!uid) return jsonRes({ ok: false, error: "ログインしてから登録してね" }, 401);
    const users = JSON.parse(await btKvGet2(env, "bluetalk:table:users") || "[]");
    const me = users.filter((x) => String(x.id) === uid)[0];
    if (!me) return jsonRes({ ok: false, error: "ユーザーが見つかりません" }, 404);
    const challenge = _waB64u(crypto.getRandomValues(new Uint8Array(32)));
    await btKvPut2(env, "btx_wa_chal_reg_" + uid, challenge, 300);
    const existing = JSON.parse(await btKvGet2(env, "btx_webauthn_" + uid) || "[]");
    return jsonRes({ ok: true, publicKey: {
      challenge, rp: { id: "bluetalk.by-youhei.workers.dev", name: "BlueTalk" },
      user: { id: _waB64u(new TextEncoder().encode(uid)), name: me.username || uid, displayName: me.display_name || me.username || uid },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
      excludeCredentials: existing.map((c) => ({ type: "public-key", id: c.id })),
      timeout: 120000, attestation: "none"
    }});
  }
  if (path === "/btx/webauthn/register/verify" && request.method === "POST") {
    const uid = await btSessUid(request, env);
    if (!uid) return jsonRes({ ok: false, error: "ログインしてから登録してね" }, 401);
    let b = {}; try { b = await request.json(); } catch (e) {}
    const challenge = await btKvGet2(env, "btx_wa_chal_reg_" + uid);
    if (!challenge) return jsonRes({ ok: false, error: "時間切れ。もう一度やってね" }, 400);
    try {
      const cdj = _waUnB64u(b.response.clientDataJSON);
      if (!await _waCheckClient(cdj, "webauthn.create", challenge)) return jsonRes({ ok: false, error: "確認に失敗しました(client)" }, 400);
      const att = _waCbor(_waUnB64u(b.response.attestationObject));
      const parsed = _waParseAuthData(att.authData);
      if (!await _waRpHashOk(parsed.rpIdHash)) return jsonRes({ ok: false, error: "確認に失敗しました(rp)" }, 400);
      if (!(parsed.flags & 1)) return jsonRes({ ok: false, error: "確認に失敗しました(flags)" }, 400);
      if (!parsed.credId || !parsed.cose) return jsonRes({ ok: false, error: "確認に失敗しました(cred)" }, 400);
      const credId = _waB64u(parsed.credId);
      const cose = parsed.cose;
      let pub;
      if (cose[1] === 2) pub = { kty: "EC", crv: "P-256", x: _waB64u(cose[-2]), y: _waB64u(cose[-3]) };
      else if (cose[1] === 3) pub = { kty: "RSA", n: _waB64u(cose[-1]), e: _waB64u(cose[-2]) };
      else return jsonRes({ ok: false, error: "この端末の方式には未対応です" }, 400);
      const existing = JSON.parse(await btKvGet2(env, "btx_webauthn_" + uid) || "[]");
      const next = existing.filter((c) => c.id !== credId);
      next.push({ id: credId, pub, signCount: parsed.signCount, created: Date.now() });
      await btKvPut2(env, "btx_webauthn_" + uid, JSON.stringify(next));
      await btKvDel2(env, "btx_wa_chal_reg_" + uid);
      return jsonRes({ ok: true });
    } catch (e) {
      return jsonRes({ ok: false, error: "登録に失敗しました(" + String(e && e.message || e).slice(0, 60) + ")" }, 400);
    }
  }
  if (path === "/btx/webauthn/login/options" && request.method === "POST") {
    const challenge = _waB64u(crypto.getRandomValues(new Uint8Array(32)));
    const cid = crypto.randomUUID().replaceAll("-", "");
    await btKvPut2(env, "btx_wa_chal_login_" + cid, challenge, 300);
    return jsonRes({ ok: true, cid, publicKey: {
      challenge, rpId: "bluetalk.by-youhei.workers.dev",
      userVerification: "preferred", timeout: 120000
    }});
  }
  if (path === "/btx/webauthn/login/verify" && request.method === "POST") {
    let b = {}; try { b = await request.json(); } catch (e) {}
    const cid = String(b.cid || "");
    const challenge = cid ? await btKvGet2(env, "btx_wa_chal_login_" + cid) : null;
    if (!challenge) return jsonRes({ ok: false, error: "時間切れ。もう一度やってね" }, 400);
    try {
      const credId = String(b.id || "");
      const users = JSON.parse(await btKvGet2(env, "bluetalk:table:users") || "[]");
      let owner = null, cred = null;
      for (const u of users) {
        if (u.deleted || u.banned) continue;
        const list = JSON.parse(await btKvGet2(env, "btx_webauthn_" + u.id) || "[]");
        const found = list.filter((c) => c.id === credId)[0];
        if (found) { owner = u; cred = found; break; }
      }
      if (!owner || !cred) return jsonRes({ ok: false, error: "このパスキーは登録されていません" }, 404);
      const cdj = _waUnB64u(b.response.clientDataJSON);
      if (!await _waCheckClient(cdj, "webauthn.get", challenge)) return jsonRes({ ok: false, error: "確認に失敗しました" }, 400);
      const authData = _waUnB64u(b.response.authenticatorData);
      const parsed = _waParseAuthData(authData);
      if (!await _waRpHashOk(parsed.rpIdHash)) return jsonRes({ ok: false, error: "確認に失敗しました" }, 400);
      if (!(parsed.flags & 1)) return jsonRes({ ok: false, error: "確認に失敗しました" }, 400);
      const cdjHash = new Uint8Array(await crypto.subtle.digest("SHA-256", cdj));
      const signed = new Uint8Array(authData.length + cdjHash.length);
      signed.set(authData, 0); signed.set(cdjHash, authData.length);
      const sig = _waUnB64u(b.response.signature);
      let verified = false;
      if (cred.pub.kty === "EC") {
        const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: cred.pub.x, y: cred.pub.y, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        let _sig = sig;
        if (sig.length > 64 && sig[0] === 0x30) {
          let _p = 2; if (sig[1] & 0x80) _p = 2 + (sig[1] & 0x7f);
          const _readInt = () => { _p++; let _l = sig[_p++]; let _v = sig.slice(_p, _p + _l); _p += _l; while (_v.length > 32 && _v[0] === 0) _v = _v.slice(1); const _o = new Uint8Array(32); _o.set(_v, 32 - _v.length); return _o; };
          const _r = _readInt(), _s = _readInt();
          _sig = new Uint8Array(64); _sig.set(_r, 0); _sig.set(_s, 32);
        }
        verified = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, _sig, signed);
      } else if (cred.pub.kty === "RSA") {
        const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: cred.pub.n, e: cred.pub.e, ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
        verified = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, key, sig, signed);
      }
      if (!verified) return jsonRes({ ok: false, error: "確認に失敗しました" }, 401);
      await btKvDel2(env, "btx_wa_chal_login_" + cid);
      const token = await btSessIssue(env, owner.id);
      return btLoginJson(env, owner.id, { display_name: owner.display_name || "" });
    } catch (e) {
      return jsonRes({ ok: false, error: "ログインに失敗しました" }, 400);
    }
  }
  if (path === "/btx/face/set" && request.method === "POST") {
    let b = {};
    try {
      b = await request.json();
    } catch (e) {
    }
    const fuid = String(b.user || "").trim();
    const fpw = String(b.password == null ? "" : b.password);
    const fd = Array.isArray(b.d) ? b.d : null;
    if (!fuid || !fd || fd.length !== 128)
      return jsonRes({ ok: false, error: "\u30C7\u30FC\u30BF\u304C\u8DB3\u308A\u307E\u305B\u3093" }, 400);
    const fraw = await btKvGet2(env, "bluetalk:table:users");
    const fusers = fraw ? JSON.parse(fraw) : [];
    const fu = fusers.filter((x) => String(x.id) === fuid)[0];
    if (!fu)
      return jsonRes({ ok: false, error: "\u30E6\u30FC\u30B6\u30FC\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093" }, 404);
    if (!(await btPwVerify(fu.password, fpw)))
      return jsonRes({ ok: false, error: "\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u9055\u3044\u307E\u3059" }, 401);
    await kvRetry(() => btKvPut2(env, "btx_face_" + fuid, JSON.stringify({ d: fd.map(Number), set: Date.now() })));
    try {
      const _allRaw = await btKvGet2(env, "btx_face_all");
      if (_allRaw != null || Date.now() >= __btKvDownUntil) {
        const _all = JSON.parse(_allRaw || "{}");
        _all[fuid] = fd.map(Number);
        await btKvPut2(env, "btx_face_all", JSON.stringify(_all));
        globalThis.__btFaceAll = { at: Date.now(), value: _all };
      }
    } catch (e) {}
    return jsonRes({ ok: true });
  }
  if (path === "/btx/face/login" && request.method === "POST") {
    let b = {};
    try {
      b = await request.json();
    } catch (e) {
    }
    if (await btRateBlocked(env, request, "face")) return jsonRes({ ok: false, error: "試行回数が多すぎます。少し待ってね" }, 429);
    const ld = Array.isArray(b.d) ? b.d.map(Number) : null;
    if (!ld || ld.length !== 128)
      return jsonRes({ ok: false, error: "\u30C7\u30FC\u30BF\u304C\u8DB3\u308A\u307E\u305B\u3093" }, 400);
    const lraw = await btKvGet2(env, "bluetalk:table:users");
    const lusers = lraw ? JSON.parse(lraw) : [];
    let _fall = null;
    try {
      if (globalThis.__btFaceAll && Date.now() - globalThis.__btFaceAll.at < 6e4)
        _fall = globalThis.__btFaceAll.value;
      else {
        _fall = JSON.parse(await btKvGet2(env, "btx_face_all") || "null");
        if (_fall) globalThis.__btFaceAll = { at: Date.now(), value: _fall };
      }
    } catch (e) {}
    if (!_fall) {
      _fall = {};
      await Promise.all(lusers.map(async (u) => {
        try {
          const fr = await btKvGet2(env, "btx_face_" + u.id);
          if (fr) { const fo = JSON.parse(fr); if (Array.isArray(fo.d)) _fall[u.id] = fo.d; }
        } catch (e) {}
      }));
      try { if (Object.keys(_fall).length || Date.now() >= __btKvDownUntil) await btKvPut2(env, "btx_face_all", JSON.stringify(_fall)); } catch (e) {}
      globalThis.__btFaceAll = { at: Date.now(), value: _fall };
    }
    let best = null, bestScore = 0.55;
    for (const u of lusers) {
      if (u.deleted || u.banned)
        continue;
      const fo = { d: _fall[u.id] };
      if (!Array.isArray(fo.d) || fo.d.length !== 128)
        continue;
      let ds = 0;
      for (let i = 0; i < 128; i++) {
        const dv = ld[i] - fo.d[i];
        ds += dv * dv;
      }
      const sc = Math.sqrt(ds);
      if (sc < bestScore) {
        bestScore = sc;
        best = u;
      }
    }
    if (!best) { await btRateHit(env, request, "face"); return jsonRes({ ok: false, error: "\u9854\u304C\u4E00\u81F4\u3057\u307E\u305B\u3093\u3067\u3057\u305F\u3002PIN\u304B\u30D1\u30B9\u30EF\u30FC\u30C9\u3067\u5165\u3063\u3066\u306D" }, 401); }
    return btLoginJson(env, best.id, { display_name: best.display_name || "" });
  }
  if (path === "/btx/logout-all" && request.method === "GET") {
    const page = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>全端末ログアウト - BlueTalk</title><style>body{font-family:system-ui,sans-serif;margin:24px;line-height:1.7}button{display:block;width:100%;padding:14px;margin:12px 0;border:0;border-radius:12px;font-size:16px;font-weight:700}.a{background:#1877f2;color:#fff}.b{background:#e5484d;color:#fff}</style></head><body><h1>全端末ログアウト</h1><p>他の端末でログインしているセッションを全部無効にします。反映まで最大5分ほどかかる場合があります。</p><button class="a" id="keep">この端末だけ残して、他をログアウト</button><button class="b" id="all">この端末も含めて全部ログアウト</button><p id="msg"></p><script>function go(keep){var t="";try{t=localStorage.getItem("btx_sess")||""}catch(e){}fetch("/btx/logout-all",{method:"POST",headers:{"content-type":"application/json","Authorization":"Bearer "+t},body:JSON.stringify({keep_current:keep})}).then(function(r){return r.json()}).then(function(j){if(j&&j.ok){if(keep&&j.token){try{localStorage.setItem("btx_sess",j.token);document.cookie="btx_sess_c="+j.token+"; Max-Age=15552000; Path=/; SameSite=Lax"}catch(e){}document.getElementById("msg").textContent="完了しました。他の端末はログアウトされます。"}else{try{localStorage.removeItem("btx_sess");localStorage.removeItem("bt_current_user");document.cookie="btx_sess_c=; Max-Age=0; Path=/"}catch(e){}location.href="/"}}else{document.getElementById("msg").textContent="失敗しました。ログインしてから開いてください。"}}).catch(function(){document.getElementById("msg").textContent="通信に失敗しました。"})}document.getElementById("keep").onclick=function(){go(true)};document.getElementById("all").onclick=function(){if(confirm("全部ログアウトしますか？"))go(false)};</' + 'script></body></html>';
    return res(page, 200, "text/html; charset=utf-8", { "cache-control": "no-store" });
  }
  if (path === "/btx/logout-all" && request.method === "POST") {
    const _luid = await btSessUid(request, env);
    if (!_luid) return jsonRes({ ok: false, error: "login required" }, 401);
    let _lb = {};
    try { _lb = await request.json(); } catch (e) {}
    await btSessRevokeAll(env, _luid);
    if (_lb && _lb.keep_current) return jsonRes({ ok: true, token: await btSessIssue(env, _luid) });
    return jsonRes({ ok: true });
  }
  if (path === "/btx/admin/password" && request.method === "POST") {
    let b = {};
    try {
      b = await request.json();
    } catch (e) {
    }
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u306E\u307F\u64CD\u4F5C\u3067\u304D\u307E\u3059" }, 403);
    const np = String(b.new_password || "").trim();
    if (np.length < 4 || np.length > 40)
      return jsonRes({ error: "\u65B0\u3057\u3044\u30D1\u30B9\u30EF\u30FC\u30C9\u306F4\u301C40\u6587\u5B57\u306B\u3057\u3066" }, 400);
    await kvRetry(async () => btKvPut2(env, "btx_admin_pin", await btPwHash(np)));
    return jsonRes({ ok: true });
  }
  if (path === "/btx/pulse" && request.method === "GET") {
    const _now = Date.now();
    if (!globalThis.__btPulse || _now - globalThis.__btPulse.at > 60000) {
      let _ver = null;
      try { _ver = await btRelease(env); } catch (e) {}
      globalThis.__btPulse = { at: _now, body: { ok: true, version: _ver && _ver.version || null, ts: _now } };
    }
    return jsonRes(globalThis.__btPulse.body, 200, { "cache-control": "private, max-age=30" });
  }
  if (path === "/btx/b2status" && request.method === "GET") {
    const _cfg = await btB2Cfg(env, true);
    return jsonRes({ configured: !!_cfg, bucket: _cfg ? _cfg.bucketName : null });
  }
  if (path === "/btx/b2setup" && request.method === "GET") {
    const page = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>B2ストレージ設定 - BlueTalk</title><style>body{font-family:system-ui,sans-serif;margin:24px;line-height:1.7;max-width:560px}label{display:block;margin:14px 0 4px;font-weight:700}input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #bbb;border-radius:10px;font-size:16px}button{display:block;width:100%;padding:14px;margin:18px 0;border:0;border-radius:12px;font-size:16px;font-weight:700;background:#1877f2;color:#fff}#msg{white-space:pre-wrap}</style></head><body><h1>Backblaze B2 ストレージ設定</h1><p>写真・動画の保存先をB2に切り替えます。キーはBlueTalkのサーバー内にだけ保存され、画面には二度と表示されません。</p><ol><li>Backblazeにログインして「App Keys」→「Add a New Application Key」</li><li>名前は bluetalk、権限は Read and Write（バケット制限はなしでOK。非公開バケットはこちらで作ります）</li><li>表示された keyID と applicationKey を下に貼る（applicationKeyは一度しか表示されません）</li></ol><label>BlueTalk管理者パスワード</label><input id="pw" type="password" autocomplete="current-password"><label>バケット名（英小文字・数字・ハイフン）</label><input id="bucket" value="bluetalk-media-youhei"><label>keyID</label><input id="keyid" autocomplete="off"><label>applicationKey</label><input id="appkey" type="password" autocomplete="off"><button id="go">テストして保存する</button><p id="msg"></p><script>document.getElementById('go').onclick=function(){var m=document.getElementById('msg');m.textContent='テスト中…（バケット作成・書き込み・読み込み・削除を確認します）';fetch('/btx/b2setup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({admin_password:document.getElementById('pw').value,bucket:document.getElementById('bucket').value.trim(),key_id:document.getElementById('keyid').value.trim(),app_key:document.getElementById('appkey').value.trim()})}).then(function(r){return r.json()}).then(function(j){if(j&&j.ok){m.textContent='完了しました。バケット「'+j.bucket+'」に保存されるようになりました。新しい写真・動画からB2へ入り、古いものも開かれた時に順に移ります。'}else{m.textContent='失敗しました: '+((j&&j.error)||'不明')}}).catch(function(){m.textContent='通信に失敗しました。'})};</` + `script></body></html>`;
    return res(page, 200, "text/html; charset=utf-8", { "cache-control": "no-store" });
  }
  if (path === "/btx/b2setup" && request.method === "POST") {
    if (await btRateBlocked(env, request, "admin")) return jsonRes({ ok: false, error: "試行回数が多すぎます。少し待ってね" }, 429);
    let b = {};
    try { b = await request.json(); } catch (e) {}
    if (!await btAdminPinOk(env, String(b.admin_password || ""))) { await btRateHit(env, request, "admin"); return jsonRes({ ok: false, error: "管理者パスワードが違います" }, 401); }
    const bucket = String(b.bucket || "bluetalk-media-youhei").trim().toLowerCase();
    const keyId = String(b.key_id || "").trim();
    const appKey = String(b.app_key || "").trim();
    if (!/^[a-z0-9][a-z0-9-]{4,48}[a-z0-9]$/.test(bucket)) return jsonRes({ ok: false, error: "バケット名は英小文字・数字・ハイフンで6〜50文字にしてください" }, 400);
    if (!keyId || !appKey) return jsonRes({ ok: false, error: "keyIDとapplicationKeyを入れてください" }, 400);
    const cfg = { keyId, appKey, bucketName: bucket, at: Date.now() };
    try {
      const t = await btB2Test(env, cfg);
      cfg.bucketId = t.bucketId; cfg.bucketName = t.bucketName;
      await kvRetry(() => btKvPut2(env, "btx_b2_config", JSON.stringify(cfg)));
      BT_B2_CACHE.at = 0; BT_B2_CACHE.cfg = null;
      return jsonRes({ ok: true, bucket: t.bucketName });
    } catch (e) {
      return jsonRes({ ok: false, error: String(e && e.message || e).slice(0, 300) }, 400);
    }
  }
  if (path === "/btx/voom/posts") {
    if (request.method === "GET") {
      if (__postsJsonMemo.json && Date.now() - __postsJsonMemo.t < 10000) {
        if (request.headers.get("if-none-match") === __postsJsonMemo.etag)
          return new Response(null, { status: 304, headers: { etag: __postsJsonMemo.etag, "cache-control": "private, max-age=10" } });
        return new Response(__postsJsonMemo.json, { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=10", etag: __postsJsonMemo.etag } });
      }
      const _ps = await getPosts(env);
      try {
        const _raw = await btKvGet2(env, "bluetalk:table:users");
        const _ul = _raw ? JSON.parse(_raw) : [];
        const _byId = {}, _byName = {};
        for (const _u of _ul) {
          const _nm = String(_u.display_name || _u.username || "");
          if (_u.id)
            _byId[String(_u.id)] = _nm;
          if (_u.username)
            _byName[String(_u.username).toLowerCase()] = _nm;
          if (_u.display_name)
            _byName[String(_u.display_name).toLowerCase()] = _nm;
        }
        const _looksId = /* @__PURE__ */ __name2((x) => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(x) || /^[a-z0-9]{14,}$/i.test(x), "_looksId");
        for (const _p of _ps) {
          if (!_p || !Array.isArray(_p.comments))
            continue;
          for (const _c of _p.comments) {
            if (!_c)
              continue;
            const _cur = String(_c.user == null ? "" : _c.user);
            if (_cur && !_looksId(_cur))
              continue;
            const _key = String(_c.uid || _cur);
            const _nm2 = _byId[_key] || _byName[_key.toLowerCase()] || "";
            if (_nm2)
              _c.user = _nm2;
          }
        }
      } catch (e) {
      }
      const _vj = JSON.stringify(_ps);
      let _vh = 0; for (let i = 0; i < _vj.length; i++) _vh = ((_vh << 5) - _vh + _vj.charCodeAt(i)) | 0;
      const _etag = '"' + _vj.length + "-" + _vh + '"';
      __postsJsonMemo = { t: Date.now(), json: _vj, etag: _etag };
      if (request.headers.get("if-none-match") === _etag)
        return new Response(null, { status: 304, headers: { etag: _etag, "cache-control": "private, max-age=10" } });
      return new Response(_vj, { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=10", etag: _etag } });
    }
    if (request.method === "POST") {
      const _vuid = await btSessUid(request, env);
      if (!_vuid && !(await btAdminReq(request, env))) return jsonRes({ error: "login required" }, 401);
      let form;
      try {
        form = await request.formData();
      } catch (e2) {
        return jsonRes({ error: "\u30D5\u30A9\u30FC\u30E0\u89E3\u6790\u5931\u6557: " + (e2 && e2.message) }, 400);
      }
      const text = String(form.get("text") || "").slice(0, 2e3);
      const user = _vuid ? await resolveAuthor(env, _vuid) : await resolveAuthor(env, form.get("user"));
      const file = form.get("file");
      if (!text.trim() && !(file && file.size))
        return jsonRes({ error: "\u4F55\u304B\u66F8\u304F\u304B\u3001\u30D5\u30A1\u30A4\u30EB\u3092\u3048\u3089\u3093\u3067\u306D" }, 400);
      const post = { id: crypto.randomUUID().replaceAll("-", "").slice(0, 20), author: user, text: text.trim(), official: false, likes: {}, comments: [], ts: Date.now() };
      post.when = whenStr(post.ts);
      if (file && file.size) {
        if (file.size > 8 * 1024 * 1024)
          return jsonRes({ error: "\u30D5\u30A1\u30A4\u30EB\u304C\u5927\u304D\u3059\u304E\u308B(8MB\u307E\u3067)" }, 413);
        const buf = await file.arrayBuffer();
        const ctype = file.type || "application/octet-stream";
        const kind = ctype.startsWith("image/") ? "image" : ctype.startsWith("video/") ? "video" : "file";
        if (!(await btB2Put(env, "voom/" + post.id, buf, ctype)))
          await kvRetry(() => env.BLUETALK_KV.put("btx_voom_media_" + post.id, buf, { metadata: JSON.stringify({ ctype, name: file.name || "file" }) }));
        post.media = { kind, name: file.name || "file", size: file.size };
      }
      const at = form.get("admin_token");
      if (at && await isAdmin2(env, String(at)))
        post.official = true;
      const posts = await getPosts(env);
      posts.unshift(post);
      if (posts.length > 100)
        posts.length = 100;
      await putPosts(env, posts);
      return jsonRes({ ok: true, post });
    }
  }
  if (path === "/btx/voom/upload" && request.method === "POST") {
    if (!(await btSessUid(request, env)) && !(await btAdminReq(request, env))) return jsonRes({ error: "login required" }, 401);
    const b = await request.json();
    if (Array.isArray(b.files) && b.files.length) {
      let CH = Number(b.chunkSize) || 1400 * 1024;
      if (!(CH >= 256 * 1024 && CH <= 8 * 1024 * 1024))
        CH = 1400 * 1024;
      const inFiles = b.files.slice(0, 5).map(function(f) {
        const sz = Number(f.size) || 0;
        return { name: String(f.name || "file").slice(0, 120), ctype: String(f.ctype || "application/octet-stream").slice(0, 80), size: sz, role: String(f.role || "content").slice(0, 12), chunks: Math.max(1, Math.ceil(sz / CH)) };
      });
      for (const f of inFiles) {
        if (f.size > 500 * 1024 * 1024)
          return jsonRes({ error: "\u30D5\u30A1\u30A4\u30EB\u304C\u5927\u304D\u3059\u304E\u308B(500MB\u307E\u3067)\u3002\u52D5\u753B\u3092\u77ED\u304F\u3059\u308B\u304B\u753B\u8CEA\u3092\u4E0B\u3052\u3066\u306D" }, 413);
      }
      const tot = inFiles.reduce(function(a, f) {
        return a + f.chunks;
      }, 0);
      const oid = !!(b.admin_token && await isAdmin2(env, String(b.admin_token)));
      const uid2 = "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      const pid2 = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const info2 = { postId: pid2, chunkSize: CH, user: await resolveAuthor(env, b.user), text: String(b.text || "").slice(0, 2e3), files: inFiles, total: tot, official: oid, ts: Date.now() };
      await kvRetry(() => btKvPut2(env, "btx_upload_" + uid2, JSON.stringify(info2), 86400));
      return jsonRes({ ok: true, uploadId: uid2, total: tot });
    }
    const name = String(b.name || "file").slice(0, 120);
    const ctype = String(b.ctype || "application/octet-stream").slice(0, 80);
    const size = Number(b.size) || 0;
    const total = Math.max(1, Math.min(40, Number(b.total) || 1));
    if (size > 500 * 1024 * 1024)
      return jsonRes({ error: "\u30D5\u30A1\u30A4\u30EB\u304C\u5927\u304D\u3059\u304E\u308B(500MB\u307E\u3067)" }, 413);
    const official = !!(b.admin_token && await isAdmin2(env, String(b.admin_token)));
    const uploadId = "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const info = { user: await resolveAuthor(env, b.user), text: String(b.text || "").slice(0, 2e3), name, ctype, size, total, official, ts: Date.now() };
    await kvRetry(() => btKvPut2(env, "btx_upload_" + uploadId, JSON.stringify(info), 86400));
    return jsonRes({ ok: true, uploadId, total });
  }
  if (path.startsWith("/btx/voom/upload/")) {
    if (!(await btSessUid(request, env)) && !(await btAdminReq(request, env))) return jsonRes({ error: "login required" }, 401);
    const seg = path.split("/");
    const uploadId = seg[4] || "";
    if (!/^u[a-z0-9]+$/.test(uploadId))
      return jsonRes({ error: "uploadId\u304C\u4E0D\u6B63" }, 400);
    const infoRaw = await btKvGet2(env, "btx_upload_" + uploadId);
    if (!infoRaw)
      return jsonRes({ error: "\u30A2\u30C3\u30D7\u30ED\u30FC\u30C9\u304C\u6D88\u3048\u305F(24\u6642\u9593\u3067\u7121\u52B9)\u3002\u3082\u3046\u4E00\u5EA6\u6700\u521D\u304B\u3089\u9001\u3063\u3066" }, 404);
    const info = JSON.parse(infoRaw);
    if ((request.method === "PUT" || request.method === "POST" && seg[5] !== "complete") && seg.length === 6) {
      const idx = parseInt(seg[5], 10);
      if (!(idx >= 0 && idx < info.total))
        return jsonRes({ error: "\u90E8\u5206\u306E\u756A\u53F7\u304C\u4E0D\u6B63" }, 400);
      const cbuf = await request.arrayBuffer();
      if (cbuf.byteLength > 9 * 1024 * 1024)
        return jsonRes({ error: "\u90E8\u5206\u304C\u5927\u304D\u3059\u304E\u308B" }, 413);
      if (info.postId && Array.isArray(info.files) && info.files.length) {
        let _fi = -1, _kk = -1, _off = 0;
        for (let z = 0; z < info.files.length; z++) {
          if (idx < _off + info.files[z].chunks) {
            _fi = z;
            _kk = idx - _off;
            break;
          }
          _off += info.files[z].chunks;
        }
        if (_fi < 0)
          return jsonRes({ error: "\u90E8\u5206\u306E\u756A\u53F7\u304C\u4E0D\u6B63" }, 400);
        const _d1ok = await d1PutPart(env, info.postId, _fi, _kk, cbuf, info.files[_fi].ctype, info.files[_fi].name, info.files[_fi].chunks);
        if (!_d1ok)
          await kvRetry(() => env.BLUETALK_KV.put("btx_media_" + info.postId + "_" + _fi + "_" + _kk, cbuf));
        return jsonRes({ ok: true, idx, part: _fi + ":" + _kk });
      }
      await kvRetry(() => env.BLUETALK_KV.put("btx_chunk_" + uploadId + "_" + idx, cbuf));
      return jsonRes({ ok: true, idx });
    }
    if (request.method === "POST" && seg.length === 6 && seg[5] === "complete") {
      const missing = [];
      if (info.postId && Array.isArray(info.files) && info.files.length) {
        for (let _fi = 0; _fi < info.files.length; _fi++) {
          let _have = /* @__PURE__ */ new Set();
          try {
            const _cr = await env.BLUETALK_D1.prepare("SELECT part_idx FROM media_parts WHERE post_id = ? AND file_idx = ?").bind(String(info.postId), Number(_fi)).all();
            const _rr = _cr && _cr.results ? _cr.results : [];
            for (let _zi = 0; _zi < _rr.length; _zi++)
              _have.add(Number(_rr[_zi].part_idx));
          } catch (eCx) {
          }
          for (let _kk = 0; _kk < info.files[_fi].chunks; _kk++) {
            if (_have.has(_kk))
              continue;
            const c = await btKvGetBuf(env, "btx_media_" + info.postId + "_" + _fi + "_" + _kk);
            if (!c && !(await btB2Exists(env, "voom-parts/" + info.postId + "/" + _fi + "/" + _kk)))
              missing.push(_fi + ":" + _kk);
          }
        }
      } else {
        for (let i = 0; i < info.total; i++) {
          const c = await btKvGet2(env, "btx_chunk_" + uploadId + "_" + i);
          if (!c)
            missing.push(i);
        }
      }
      if (missing.length)
        return jsonRes({ error: "\u5C4A\u3044\u3066\u3044\u306A\u3044\u90E8\u5206\u304C\u3042\u308B(" + missing.join(",") + ")\u3002\u3082\u3046\u4E00\u5EA6\u305F\u3081\u3057\u3066", missing }, 409);
      const postId0 = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let multiFiles = null;
      if (Array.isArray(info.files) && info.files.length) {
        multiFiles = [];
        const pidUse = info.postId || postId0;
        for (let fi = 0; fi < info.files.length; fi++) {
          const fm = info.files[fi];
          const kd = fm.ctype.indexOf("image/") === 0 ? "image" : fm.ctype.indexOf("video/") === 0 ? "video" : "file";
          multiFiles.push({ kind: kd, name: fm.name, size: fm.size, ctype: fm.ctype, role: fm.role || "content", parts: fm.chunks, partSize: Number(info.chunkSize) || 1400 * 1024, chunks: fm.chunks });
        }
      }
      const post = { id: info.postId || postId0, author: info.user, text: info.text, official: info.official, likes: {}, comments: [], ts: Date.now() };
      post.when = whenStr(post.ts);
      if (multiFiles) {
        post.files = multiFiles;
      } else {
        post.media = { kind: info.ctype.indexOf("image/") === 0 ? "image" : info.ctype.indexOf("video/") === 0 ? "video" : "file", name: info.name, size: info.size, ctype: info.ctype, chunks: info.total, uploadId };
      }
      const posts = await getPosts(env);
      posts.unshift(post);
      if (posts.length > 100)
        posts.length = 100;
      await putPosts(env, posts);
      try {
        await btKvDel2(env, "btx_upload_" + uploadId);
      } catch (e7) {
      }
      return jsonRes({ ok: true, post });
    }
  }
  if (path === "/btx/gifsrc") {
    const gu = String(url.searchParams.get("url") || "");
    if (gu.indexOf("https://stickershop.line-scdn.net/") !== 0)
      return jsonRes({ error: "bad url" }, 400);
    try {
      const gr = await fetch(gu, { headers: { "user-agent": "Mozilla/5.0" } });
      if (!gr.ok)
        return new Response("not found", { status: gr.status });
      const gb = await gr.arrayBuffer();
      return new Response(gb, { status: 200, headers: { "content-type": gr.headers.get("content-type") || "image/png", "cache-control": "public, max-age=86400" } });
    } catch (e) {
      return jsonRes({ error: "fetch failed" }, 502);
    }
  }
  if (path === "/btx/log" && request.method === "POST") {
    const _lip = String(request.headers.get("CF-Connecting-IP") || "");
    const _lnow = Date.now();
    globalThis.__btLogAt = globalThis.__btLogAt || {};
    if (_lip && globalThis.__btLogAt[_lip] && _lnow - globalThis.__btLogAt[_lip] < 2000)
      return jsonRes({ ok: true, throttled: true });
    if (_lip) globalThis.__btLogAt[_lip] = _lnow;
    const _lb2 = await request.json().catch(() => ({}));
    await btErrLog(env, _lb2 && _lb2.where, _lb2 && _lb2.msg);
    return jsonRes({ ok: true });
  }
  if (path === "/btx/log" && request.method === "GET") {
    const at = url.searchParams.get("admin_token") || "";
    if (!await isAdmin2(env, at))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u306E\u307F\u95B2\u89A7\u3067\u304D\u307E\u3059" }, 403);
    let arr = [];
    try { arr = JSON.parse(await btD1KvGet(env, "btx_errlog_d1") || "[]"); } catch (e) {}
    if (!Array.isArray(arr) || !arr.length) {
      try { arr = JSON.parse(await btKvGet2(env, "btx_errlog") || "[]"); } catch (e) {}
    }
    return jsonRes(arr);
  }
  if (path === "/btx/voom/like" && request.method === "POST") {
    const b = await request.json();
    const _vuid = await btSessUid(request, env);
    if (!_vuid) return jsonRes({ error: "login required" }, 401);
    b.user = _vuid;
    const posts = await getPosts(env);
    const p = posts.find((x) => x.id === b.id);
    if (!p)
      return jsonRes({ error: "not found" }, 404);
    p.likes = p.likes || {};
    if (p.likes[b.user])
      delete p.likes[b.user];
    else
      p.likes[b.user] = 1;
    await putPosts(env, posts);
    return jsonRes({ ok: true, count: Object.keys(p.likes).length });
  }
  if (path === "/btx/voom/comment" && request.method === "POST") {
    const b = await request.json();
    const _vuid2 = await btSessUid(request, env);
    if (!_vuid2) return jsonRes({ error: "login required" }, 401);
    b.user = _vuid2; b.uid = _vuid2;
    const posts = await getPosts(env);
    const p = posts.find((x) => x.id === b.id);
    if (!p)
      return jsonRes({ error: "not found" }, 404);
    p.comments = p.comments || [];
    const _who = String(b.user || b.uid || "");
    p.comments.push({ user: await resolveAuthor(env, _who), uid: _who.slice(0, 90), text: String(b.text || "").slice(0, 300), ts: Date.now() });
    await putPosts(env, posts);
    return jsonRes({ ok: true });
  }
  if (path.startsWith("/btx/voom/media/")) {
    const _cr = request.headers.get("range") || "full";
    const _ck = new Request(url.toString() + (url.search ? "&" : "?") + "__btxc=" + encodeURIComponent(_cr), { method: "GET" });
    try {
      const _hit = await caches.default.match(_ck);
      if (_hit)
        return _hit;
    } catch (eC0) {
    }
    const _mr = await handleVoomMedia(request, env, url, path);
    try {
      if (_mr && (_mr.status === 200 || _mr.status === 206))
        ctx.waitUntil(caches.default.put(_ck, _mr.clone()));
    } catch (eC1) {
    }
    return _mr;
  }
  if (path === "/btx/voom/admin/media/clear" && request.method === "POST") {
    const b = await request.json();
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "forbidden" }, 403);
    const pid = String(b.id || "").slice(0, 40), fi = Number(b.fi) || 0;
    try {
      await env.BLUETALK_D1.prepare("DELETE FROM media_parts WHERE post_id = ? AND file_idx = ?").bind(pid, fi).run();
    } catch (e1) {
    }
    let kvn = 0;
    try {
      const _l = await env.BLUETALK_KV.list({ prefix: "btx_media_" + pid + "_" + fi + "_" });
      kvn = (_l.keys || []).length;
      for (const _k of _l.keys || []) {
        try {
          await env.BLUETALK_KV.delete(_k.name);
        } catch (e2) {
        }
      }
    } catch (e3) {
    }
    return jsonRes({ ok: true, kvDeleted: kvn });
  }
  if (path.startsWith("/btx/voom/admin/media/") && !path.endsWith("/meta") && request.method === "POST") {
    const _tk = String(request.headers.get("x-btx-admin-token") || "");
    if (!(_tk && await isAdmin2(env, _tk)))
      return jsonRes({ error: "forbidden" }, 403);
    const _sg = path.split("/");
    const pid = String(_sg[5] || "").slice(0, 40), fi = Number(_sg[6]), px = Number(_sg[7]);
    if (!(pid && _sg.length >= 8 && fi >= 0 && px >= 0))
      return jsonRes({ error: "bad path" }, 400);
    const q2 = url.searchParams;
    const buf = await request.arrayBuffer();
    if (!buf || !buf.byteLength)
      return jsonRes({ error: "empty body" }, 400);
    try {
      await env.BLUETALK_D1.prepare("INSERT OR REPLACE INTO media_parts (post_id, file_idx, part_idx, ctype, name, total, data) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(pid, fi, px, String(q2.get("ctype") || "video/mp4").slice(0, 100), String(q2.get("name") || "file").slice(0, 150), Number(q2.get("total")) || 0, buf).run();
    } catch (eD1) {
      return jsonRes({ error: "d1: " + String(eD1 && eD1.message || eD1) }, 500);
    }
    return jsonRes({ ok: true, idx: px, bytes: buf.byteLength });
  }
  if (path === "/btx/voom/admin/media/meta" && request.method === "POST") {
    const b = await request.json();
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "forbidden" }, 403);
    const posts = await getPosts(env);
    const p = posts.find((x) => String(x.id) === String(b.id));
    if (!p)
      return jsonRes({ error: "post not found" }, 404);
    const fi = Number(b.fi) || 0;
    if (!p.files || !p.files[fi])
      return jsonRes({ error: "file not found" }, 404);
    const f = p.files[fi];
    f.parts = Number(b.parts);
    f.partSize = Number(b.partSize) || 1400 * 1024;
    f.size = Number(b.size) || 0;
    f.ctype = String(b.ctype || f.ctype || "video/mp4");
    if (b.name)
      f.name = String(b.name).slice(0, 150);
    f.total = f.size;
    await putPosts(env, posts);
    return jsonRes({ ok: true, file: { parts: f.parts, partSize: f.partSize, size: f.size } });
  }
  if (path === "/btx/voom/delete" && request.method === "POST") {
    const b = await request.json();
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u306E\u307F\u64CD\u4F5C\u3067\u304D\u307E\u3059" }, 403);
    const posts = await getPosts(env);
    const target = posts.find((x) => x.id === b.id);
    const next = posts.filter((x) => x.id !== b.id);
    if (next.length !== posts.length) {
      await putPosts(env, next);
      try {
        await env.BLUETALK_KV.delete("btx_voom_media_" + b.id);
      } catch (e5) {
      }
      try { await btB2Delete(env, "voom/" + b.id); } catch (e5c) {}
      if (target && target.files) {
        for (let di = 0; di < target.files.length; di++) {
          try {
            await env.BLUETALK_KV.delete("btx_voom_media_" + b.id + "_" + di);
            await btB2Delete(env, "voom/" + b.id + "_" + di);
          } catch (e5b) {
          }
        }
      }
      if (target && target.files) {
        for (let di = 0; di < target.files.length; di++) {
          const ff = target.files[di];
          if (ff && ff.parts) {
            for (let kk = 0; kk < Number(ff.parts); kk++) {
              try {
                await env.BLUETALK_KV.delete("btx_media_" + b.id + "_" + di + "_" + kk);
              } catch (e9) {
              }
              try {
                await d1DelPart(env, b.id, di, kk);
              } catch (e9b) {
              }
              try { await btB2Delete(env, "voom-parts/" + b.id + "/" + di + "/" + kk); } catch (e9c) {}
            }
          }
        }
      }
      if (target && target.media && target.media.uploadId) {
        for (let i = 0; i < (target.media.chunks || 0); i++) {
          try {
            await env.BLUETALK_KV.delete("btx_chunk_" + target.media.uploadId + "_" + i);
          } catch (e6) {
          }
        }
      }
    }
    return jsonRes({ ok: true });
  }
  if (path === "/btx/pro/users" && request.method === "GET") {
    const v = await btKvGet2(env, "btx_pro_users");
    return jsonRes(v ? JSON.parse(v) : []);
  }
  if (path === "/btx/pro" && request.method === "POST") {
    const b = await request.json();
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u306E\u307F\u64CD\u4F5C\u3067\u304D\u307E\u3059" }, 403);
    const user = String(b.user || "").slice(0, 50);
    if (!user)
      return jsonRes({ error: "\u30E6\u30FC\u30B6\u30FC\u540D\u304C\u7A7A" }, 400);
    const v = await btKvGet2(env, "btx_pro_users");
    let list = v ? JSON.parse(v) : [];
    if (b.action === "add") {
      if (list.indexOf(user) === -1)
        list.push(user);
    } else
      list = list.filter((x) => x !== user);
    await kvRetry(() => btKvPut2(env, "btx_pro_users", JSON.stringify(list)));
    return jsonRes({ ok: true, users: list });
  }
  if (path === "/btx/ads/enabled") {
    const v = await btKvGet2(env, "btx_ads_enabled");
    return jsonRes({ enabled: v === "1" });
  }
  if (path === "/btx/ads/toggle" && request.method === "POST") {
    const b = await request.json();
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u306E\u307F\u64CD\u4F5C\u3067\u304D\u307E\u3059" }, 403);
    await kvRetry(() => btKvPut2(env, "btx_ads_enabled", b.enabled === false ? "0" : "1"));
    return jsonRes({ ok: true, enabled: b.enabled !== false });
  }
  if (path.startsWith("/btx/banner/")) {
    const name = path.split("/").pop().replace(/\.svg$/, "");
    const svg = BANNERS[name];
    if (!svg)
      return res("404: \u305D\u306E\u30D0\u30CA\u30FC\u306F\u306A\u3044", 404);
    return res(svg, 200, "image/svg+xml", { "cache-control": "public, max-age=86400" });
  }
  if (path === "/btx/stamp/fetch") {
    const u = url.searchParams.get("url") || "";
    if (u.indexOf("https://store.line.me/") !== 0 && u.indexOf("https://line.me/") !== 0)
      return res("bad url", 400);
    const pid = (u.match(/product\/v2\/[a-z]+\/(\d+)/) || u.match(/stickershop\/product\/(\d+)/) || u.match(/\/sticker\/(\d+)/) || [])[1] || (u.match(/(\d{6,12})/) || [])[1];
    let inject = "";
    let titleHtml = "";
    if (pid) {
      try {
        const mr = await fetch("https://stickershop.line-scdn.net/stickershop/v1/product/" + pid + "/android/productInfo.meta.json", { headers: { "user-agent": "Mozilla/5.0" } });
        if (mr.ok) {
          const meta = await mr.json();
          const st = meta && meta.stickers || [];
          if (st.length) {
            const stTitle = String(meta.title && (meta.title.ja || meta.title.en) || "LINE Stamp").replace(/[<>&"]/g, "");
            titleHtml = "<title>" + stTitle + "</title>";
            inject = '<div id="btx-stamp-list" style="display:none">' + st.map((s) => '<img src="https://stickershop.line-scdn.net/stickershop/v1/sticker/' + s.id + '/ANDROID/sticker.png"><a href="https://stickershop.line-scdn.net/stickershop/v1/sticker/' + s.id + '/"></a>').join("") + "</div>";
          }
        }
      } catch (e) {
      }
    }
    if (inject)
      return res('<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">' + titleHtml + "</head><body>" + inject + "</body></html>", 200, "text/html; charset=utf-8", { "content-security-policy": "sandbox" });
    let t = "";
    for (const ua of ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"]) {
      try {
        const r = await fetch(u, { headers: { "user-agent": ua, "accept-language": "ja" } });
        if (r.ok) {
          t = await r.text();
          break;
        }
      } catch (e2) {
      }
    }
    if (!t)
      return res("LINE store unreachable", 502);
    const seen = /* @__PURE__ */ new Set();
    const ids = [];
    const re = /stickershop\.line-scdn\.net\/stickershop\/v1\/sticker\/(\d+)\//g;
    let mm;
    while ((mm = re.exec(t)) !== null) {
      if (!seen.has(mm[1])) {
        seen.add(mm[1]);
        ids.push(mm[1]);
      }
      if (ids.length >= 60)
        break;
    }
    if (ids.length)
      inject = '<div id="btx-stamp-list" style="display:none">' + ids.map((id) => '<img src="https://stickershop.line-scdn.net/stickershop/v1/sticker/' + id + '/ANDROID/sticker.png"><a href="https://stickershop.line-scdn.net/stickershop/v1/sticker/' + id + '/"></a>').join("") + "</div>";
    const li = t.toLowerCase().indexOf("<body");
    t = li >= 0 ? t.slice(0, li + 5) + inject + t.slice(li + 5) : inject + t;
    return res(t, 200, "text/html; charset=utf-8");
  }
  if (path === "/btx/ads") {
    if (request.method === "GET") {
      const _auid = await btSessUid(request, env);
      if (_auid) {
        try {
          const _us = JSON.parse(await btKvGet2(env, "bluetalk:table:users") || "[]");
          const _me = _us.find((x) => String(x.id) === _auid);
          if (_me && (_me.ads_off || _me.pro)) return jsonRes([]);
        } catch (e) {}
      }
      const r = await btKvGet2(env, "btx_ads");
      return jsonRes(r ? JSON.parse(r) : DEFAULT_ADS);
    }
    if (request.method === "POST") {
      const form = await request.formData();
      const at = form.get("admin_token");
      if (!(at && await isAdmin2(env, String(at))))
        return jsonRes({ error: "\u7BA1\u7406\u8005\u306E\u307F\u64CD\u4F5C\u3067\u304D\u307E\u3059" }, 403);
      const ad = {
        id: "ad" + crypto.randomUUID().replaceAll("-", "").slice(0, 16),
        title: String(form.get("title") || "").slice(0, 40),
        text: String(form.get("text") || "").slice(0, 200),
        url: String(form.get("url") || "")
      };
      if (!ad.title || ad.url.indexOf("https://") !== 0)
        return jsonRes({ error: "\u540D\u524D\u3068\u3001https://\u3067\u59CB\u307E\u308BURL\u306F\u5FC5\u9808" }, 400);
      const cur = await btKvGet2(env, "btx_ads");
      const list = cur ? JSON.parse(cur) : DEFAULT_ADS.slice();
      list.unshift(ad);
      if (list.length > 20)
        list.length = 20;
      await kvRetry(() => btKvPut2(env, "btx_ads", JSON.stringify(list)));
      return jsonRes({ ok: true, ad });
    }
  }
  if (path === "/btx/ads/delete" && request.method === "POST") {
    const b = await request.json();
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u306E\u307F\u64CD\u4F5C\u3067\u304D\u307E\u3059" }, 403);
    const cur = await btKvGet2(env, "btx_ads");
    const list = (cur ? JSON.parse(cur) : DEFAULT_ADS.slice()).filter((x) => x.id !== b.id);
    await kvRetry(() => btKvPut2(env, "btx_ads", JSON.stringify(list)));
    return jsonRes({ ok: true });
  }
  if (path.startsWith("/btx/chatmedia/")) {
    const id = path.split("/").pop();
    const _b2c = await btB2Get(env, "chatmedia/" + id);
    if (_b2c && _b2c.buf && _b2c.buf.byteLength) {
      let _ct = _b2c.ctype || "";
      if (!_ct || _ct === "application/octet-stream") _ct = sniffType(_b2c.buf) || "application/octet-stream";
      return res(_b2c.buf, 200, _ct, { "cache-control": "public, max-age=31536000, immutable" });
    }
    const e = await env.BLUETALK_KV.getWithMetadata("btx_chatmedia_" + id, { type: "arrayBuffer" });
    if (!e || !e.value)
      return res("404 not found", 404);
    let ctype = "application/octet-stream";
    if (e.metadata) {
      try {
        ctype = JSON.parse(e.metadata).ctype || ctype;
      } catch (x) {
      }
    }
    if (!ctype || ctype === "application/octet-stream") {
      try {
        const b = new Uint8Array(e.value.slice(0, 16));
        const s = String.fromCharCode.apply(null, b);
        if (b[0] === 255 && b[1] === 216)
          ctype = "image/jpeg";
        else if (b[0] === 137 && b[1] === 80)
          ctype = "image/png";
        else if (s.indexOf("GIF8") === 0)
          ctype = "image/gif";
        else if (s.indexOf("RIFF") === 0 && s.indexOf("WEBP") === 8)
          ctype = "image/webp";
        else if (s.indexOf("ftyp") === 4)
          ctype = "video/mp4";
        else if (s.indexOf("ID3") === 0)
          ctype = "audio/mpeg";
        else if (b[0] === 255 && b[1] === 251)
          ctype = "audio/mpeg";
      } catch (x2) {
      }
    }
    try { await btB2Put(env, "chatmedia/" + id, e.value, ctype); } catch (eMig2) {}
    return res(e.value, 200, ctype, { "cache-control": "public, max-age=31536000, immutable" });
  }
  if (path === "/btx/sig" && request.method === "POST") {
    let b = {};
    try {
      b = await request.json();
    } catch (e) {
    }
    const _suid = await btSessUid(request, env);
    if (!_suid) return jsonRes({ error: "login required" }, 401);
    const callId = String(b.call_id || "x").slice(0, 90);
    const to = String(b.to || "").slice(0, 90);
    const from = _suid;
    const type = String(b.type || b.signal_type || "").slice(0, 20);
    const sdp = b.sdp !== void 0 ? b.sdp : b.payload !== void 0 ? b.payload : null;
    const id = "g" + crypto.randomUUID().replaceAll("-", "");
    const rec = { id, to, from, call_id: callId, type, sdp, timestamp: Number(b.timestamp) || Date.now() };
    await btSigPut(env, rec);
    return jsonRes({ ok: true, id });
  }
  if (path === "/btx/sigs" && request.method === "GET") {
    const to = url.searchParams.get("to") || "";
    const callId = url.searchParams.get("call_id") || "";
    const _suid2 = await btSessUid(request, env);
    if (!_suid2) return jsonRes({ error: "login required" }, 401);
    if (!to || to !== _suid2)
      return jsonRes([]);
    return jsonRes(await btSigGet(env, callId, to));
  }
  if (path === "/btx/session" && request.method === "GET") {
    const _suid9 = await btSessUid(request, env);
    if (!_suid9) return jsonRes({ ok: false }, 401);
    let _dn9 = "";
    try {
      const _us9 = await readTable(env, "users");
      const _me9 = _us9.filter((x) => String(x.id) === String(_suid9))[0];
      if (!_me9 || _me9.deleted || _me9.banned) return jsonRes({ ok: false }, 401);
      _dn9 = _me9.display_name || "";
    } catch (e) {}
    const _tok9 = btBearer(request);
    return jsonRes({ ok: true, id: _suid9, display_name: _dn9 }, 200, _tok9 ? { "set-cookie": "btx_sess_c=" + _tok9 + "; Max-Age=15552000; Path=/; SameSite=Lax; Secure" } : undefined);
  }
  if (path === "/btx/login" && request.method === "POST") {
    let b = {};
    try {
      b = await request.json();
    } catch (e) {
    }
    const uname = String(b.username || "").trim();
    const pw = String(b.password == null ? "" : b.password);
    if (!uname)
      return jsonRes({ ok: false });
    let users = null;
    {
      const raw = await btKvGet2(env, "bluetalk:table:users");
      users = raw ? JSON.parse(raw) : [];
    }
    const nm = uname.toLowerCase();
    if (await btRateBlocked(env, request, "login")) return jsonRes({ ok: false, error: "試行回数が多すぎます。少し待ってね" }, 429);
    const u = users.filter((x) => String(x.username || "").toLowerCase() === nm || String(x.id) === uname)[0];
    if (!u || u.deleted || u.banned) { await btRateHit(env, request, "login"); return jsonRes({ ok: false }); }
    if (b.pin != null && String(b.pin) !== "") {
      const praw = await btKvGet2(env, "btx_pin_" + u.id);
      if (!praw)
        return jsonRes({ ok: false, error: "PIN\u304C\u8A2D\u5B9A\u3055\u308C\u3066\u3044\u307E\u305B\u3093" }, 401);
      let po = {};
      try {
        po = JSON.parse(praw);
      } catch (e) {
      }
      if (!po.h || po.h !== await pinHash(u.id, String(b.pin))) { await btRateHit(env, request, "login"); return jsonRes({ ok: false, error: "PIN\u304C\u9055\u3044\u307E\u3059" }, 401); }
      return btLoginJson(env, u.id, { display_name: u.display_name || "" });
    }
    const ok = await btPwVerify(u.password, pw);
    if (!ok) { await btRateHit(env, request, "login"); return jsonRes({ ok: false, error: "ID\u307E\u305F\u306F\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u9055\u3044\u307E\u3059" }, 401); }
    if (String(u.password || "").indexOf("pbkdf2$") !== 0) {
      u.password = await btPwHash(pw);
      u.updated_at = Date.now();
      try { await kvRetry(() => btKvPut2(env, "bluetalk:table:users", JSON.stringify(users))); } catch (e) {}
    }
    return btLoginJson(env, u.id, { display_name: u.display_name || "" });
  }
  if (path === "/btx/admin/users" && request.method === "GET") {
    const tok = url.searchParams.get("token") || "";
    if (!(tok && await isAdmin2(env, tok)))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u30ED\u30B0\u30A4\u30F3\u304C\u5FC5\u8981\u3067\u3059" }, 403);
    const raw = await btKvGet2(env, "bluetalk:table:users");
    const users = raw ? JSON.parse(raw) : [];
    return jsonRes({ users: users.slice().sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0)).map((u) => ({ username: u.username || "", display_name: u.display_name || "", id: u.id, created_at: u.created_at || null, password: "", pw_status: !u.password ? "unset" : String(u.password).indexOf("pbkdf2$") === 0 ? "hash" : "legacy", banned: !!u.banned, deleted: !!u.deleted, pro: !!u.pro, verified: !!u.verified })) });
  }
  if (path === "/btx/admin/setpassword" && request.method === "POST") {
    let b = {};
    try {
      b = await request.json();
    } catch (e) {
    }
    if (!(b.admin_token && await isAdmin2(env, String(b.admin_token))))
      return jsonRes({ error: "\u7BA1\u7406\u8005\u30ED\u30B0\u30A4\u30F3\u304C\u5FC5\u8981\u3067\u3059" }, 403);
    const raw = await btKvGet2(env, "bluetalk:table:users");
    const users = raw ? JSON.parse(raw) : [];
    const u = users.filter((x) => String(x.id) === String(b.id) || String(x.username || "") === String(b.id))[0];
    if (!u)
      return jsonRes({ error: "\u30E6\u30FC\u30B6\u30FC\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093" }, 404);
    u.password = b.password ? await btPwHash(String(b.password)) : u.password;
    u.updated_at = Date.now();
    await kvRetry(() => btKvPut2(env, "bluetalk:table:users", JSON.stringify(users)));
    if (b.password) await btSessRevokeAll(env, u.id);
    BT_USERS_CACHE = { at: Date.now(), value: users };
    return jsonRes({ ok: true });
  }
  return res("404: \u305D\u306EBTX\u6A5F\u80FD\u306F\u307E\u3060\u306A\u3044", 404);
}
__name(btxHandle, "btxHandle");
__name2(btxHandle, "btxHandle");
var PASSWORD_PAGE = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BlueTalk パスワード管理</title>
<style>
:root{color-scheme:dark}
body{margin:0;min-height:100vh;background:#030706;color:#f5f7f7;font-family:system-ui,-apple-system,"Hiragino Sans",sans-serif;padding:20px}
.card{max-width:760px;margin:0 auto;background:rgba(22,31,29,.72);border:1px solid rgba(255,255,255,.14);border-radius:24px;padding:20px;box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.16)}
h1{font-size:20px;margin:0 0 6px}.sub{color:rgba(245,247,247,.7);font-size:13px;line-height:1.6}
input{background:rgba(24,32,30,.55);color:#f5f7f7;border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:10px 14px;font-size:15px}
button{border-radius:999px;border:1px solid rgba(120,220,150,.35);background:rgba(30,60,40,.35);color:#b8f2c4;font-weight:700;padding:9px 16px;cursor:pointer}
.row{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.08);flex-wrap:wrap}
.name{font-weight:700}.id{color:rgba(245,247,247,.55);font-size:12px}
.badge{font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.2)}
.ok{color:#9fe8b0}.ng{color:#ffb3b3}.warn{color:#ffd28a}
#msg{color:#ffb3b3;font-size:13px;min-height:18px}
a{color:#7cc4ff}
</style></head><body><div class="card">
<h1>パスワード管理</h1>
<p class="sub">管理者だけが見られるページ。パスワードそのものは表示されない（ハッシュ保存のため）。設定済みかどうかと、再設定だけできる。</p>
<div id="login"><input id="pin" type="password" placeholder="管理者コード" autocomplete="current-password"> <button id="go">ログイン</button><p id="msg"></p></div>
<div id="bar" style="display:none;align-items:center;gap:10px;margin:6px 0"><span id="count" class="sub"></span><button id="reload" type="button">再読み込み</button></div>
<div id="list" style="display:none"></div>
<p class="sub"><a href="/admin.html">管理画面へ</a>　<a href="/app.html">BlueTalkへ戻る</a></p>
</div><script>
var tok = '';
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
async function load(){
  var r = await fetch('/btx/admin/users?token=' + encodeURIComponent(tok));
  var j = await r.json().catch(function(){return {}});
  if (!r.ok){ document.getElementById('msg').textContent = j.error || ('失敗 ' + r.status); return; }
  document.getElementById('login').style.display = 'none';
  document.getElementById('bar').style.display = 'flex';
  document.getElementById('count').textContent = '全' + (j.users || []).length + '件（新しい順）';
  var box = document.getElementById('list'); box.style.display = 'block'; box.innerHTML = '';
  (j.users || []).forEach(function(u){
    var st = u.pw_status === 'hash' ? '<span class="badge ok">設定済み</span>' : u.pw_status === 'legacy' ? '<span class="badge warn">設定済み（旧形式）</span>' : '<span class="badge ng">未設定</span>';
    var div = document.createElement('div'); div.className = 'row';
    var dt = u.created_at ? new Date(u.created_at).toLocaleDateString('ja-JP', {month:'numeric', day:'numeric'}) + '登録' : '';
    div.innerHTML = '<span class="name">' + esc(u.display_name || u.username) + '</span><span class="id">@' + esc(u.username) + (dt ? ' ・ ' + dt : '') + '</span>' + st +
      (u.banned ? '<span class="badge ng">BAN</span>' : '') + (u.pro ? '<span class="badge ok">Pro</span>' : '') +
      '<input type="password" placeholder="新しいパスワード" style="flex:1;min-width:140px"><button>再設定</button>';
    var inp = div.querySelector('input'), btn = div.querySelector('button');
    btn.onclick = async function(){
      if (!inp.value){ alert('新しいパスワードを入れて。空では消えないよ'); return; }
      btn.disabled = true;
      var rr = await fetch('/btx/admin/setpassword', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ admin_token: tok, id: u.id, password: inp.value }) });
      btn.disabled = false;
      if (rr.ok){ inp.value = ''; alert('再設定したよ'); load(); } else { alert('失敗した'); }
    };
    box.appendChild(div);
  });
}
document.getElementById('reload').onclick = function(){ load(); };
document.getElementById('go').onclick = async function(){
  var pin = document.getElementById('pin').value;
  var r = await fetch('/api/admin/login', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ password: pin }) });
  var j = await r.json().catch(function(){return {}});
  if (!r.ok || !j.token){ document.getElementById('msg').textContent = '管理者コードが違う'; return; }
  tok = j.token; load();
};
</script></body></html>`;
var PIN_PAGE = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BlueTalk \u30D1\u30B9\u30AD\u30FC\uFF08PIN\uFF09\u8A2D\u5B9A</title>
<style>
:root{color-scheme:light dark}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0e1622;color:#e8eef7;font-family:system-ui,-apple-system,"Hiragino Sans",sans-serif}
.card{width:min(92vw,380px);background:#151f2e;border:1px solid #26374d;border-radius:14px;padding:22px}
h1{font-size:19px;margin:0 0 4px}
.sub{font-size:12.5px;color:#9fb4cc;margin:0 0 14px;line-height:1.6}
label{display:block;font-size:12px;color:#9fb4cc;margin:10px 0 4px}
input{width:100%;box-sizing:border-box;background:#0e1622;color:#e8eef7;border:1px solid #2c3f58;border-radius:9px;padding:10px 12px;font-size:15px}
button{width:100%;margin-top:16px;background:#2f6fd0;color:#fff;border:0;border-radius:9px;padding:11px 14px;font-size:15px;cursor:pointer}
#err{color:#ff8a8a;font-size:13px;min-height:18px;margin-top:10px}
#ok{color:#7be0a2;font-size:14px;margin-top:10px;display:none;line-height:1.6}
.small{font-size:11.5px;color:#7f93ad;margin-top:14px;line-height:1.6}
</style></head><body><div class="card">
<h1>\u30D1\u30B9\u30AD\u30FC\uFF08PIN\uFF09\u8A2D\u5B9A</h1>
<p class="sub">BlueTalk\u306E\u4E2D\u3060\u3051\u3067\u4F7F\u3046\u6697\u8A3C\u756A\u53F7\u3092\u8A2D\u5B9A\u3057\u307E\u3059\u3002<br>\u8A2D\u5B9A\u3059\u308B\u3068\u3001ID\uFF0BPIN\u3067\u30ED\u30B0\u30A4\u30F3\u3067\u304D\u305F\u308A\u3001\u307B\u304B\u306E\u30B5\u30FC\u30D3\u30B9\u306BBlueTalk\u30A2\u30AB\u30A6\u30F3\u30C8\u3067\u5165\u308C\u308B\u3088\u3046\u306B\u306A\u308A\u307E\u3059\u3002</p>
<label>ID \u307E\u305F\u306F \u540D\u524D</label><input id="un" autocomplete="username">
<label>\u30D1\u30B9\u30EF\u30FC\u30C9\uFF08\u78BA\u8A8D\uFF09</label><input id="pw" type="password" autocomplete="current-password">
<label>\u65B0\u3057\u3044PIN\uFF08\u534A\u89D2\u82F1\u6570\u5B574\u301C8\u6587\u5B57\uFF09</label><input id="pin" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="\u4F8B: 1234">
<button id="go">PIN\u3092\u8A2D\u5B9A\u3059\u308B</button>
<div id="err"></div>
<div id="ok">PIN\u3092\u8A2D\u5B9A\u3057\u305F\u3088\uFF01\u30A2\u30D7\u30EA\u306B\u623B\u3063\u3066\u4F7F\u3063\u3066\u307F\u3066\u306D\u3002</div>
<p class="small">PIN\u306FBlueTalk\u306E\u4E2D\u3060\u3051\u3067\u4F7F\u3046\u6697\u8A3C\u756A\u53F7\u3067\u3059\u3002\u7AEF\u672B\u306E\u9854\u8A8D\u8A3C\u30FB\u6307\u7D0B\u306A\u3069\u306F\u4F7F\u3044\u307E\u305B\u3093\u3002</p>
<script>
function $i(x){return document.getElementById(x);}
try { var u = new URLSearchParams(location.search).get('user') || ''; if (u) $i('un').value = u; } catch(e){}
$i('go').addEventListener('click', function(){
  var un = $i('un').value.trim(), pw = $i('pw').value, pin = $i('pin').value.trim();
  $i('ok').style.display = 'none';
  if (!un){ $i('err').textContent = 'ID\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044'; return; }
  if (!/^[0-9A-Za-z]{4,8}$/.test(pin)){ $i('err').textContent = 'PIN\u306F\u534A\u89D2\u82F1\u6570\u5B574\u301C8\u6587\u5B57\u306B\u3057\u3066\u306D'; return; }
  $i('err').textContent = '\u8A2D\u5B9A\u4E2D\u2026';
  fetch('/btx/pin/set', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ user: un, pin: pin, password: pw }) })
    .then(function(r){ return r.json(); })
    .then(function(j){
      if (j && j.ok){ $i('err').textContent = ''; $i('ok').style.display = 'block'; }
      else $i('err').textContent = (j && j.error) || '\u8A2D\u5B9A\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F';
    })
    .catch(function(){ $i('err').textContent = '\u901A\u4FE1\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F'; });
});
$i('pin').addEventListener('keydown', function(e){ if (e.key==='Enter') $i('go').click(); });
<\/script>
</div></body></html>`;
var PASSWORD_PAGE = new TextDecoder().decode(Uint8Array.from(atob("PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0iamEiPjxoZWFkPjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij48bWV0YSBuYW1lPSJ2aWV3cG9ydCIgY29udGVudD0id2lkdGg9ZGV2aWNlLXdpZHRoLGluaXRpYWwtc2NhbGU9MSI+Cjx0aXRsZT5CbHVlVGFsayDjg5Hjgrnjg6/jg7zjg4nnrqHnkIY8L3RpdGxlPgo8c3R5bGU+Cjpyb290e2NvbG9yLXNjaGVtZTpsaWdodCBkYXJrfQpib2R5e21hcmdpbjowO2JhY2tncm91bmQ6IzBlMTYyMjtjb2xvcjojZThlZWY3O2ZvbnQtZmFtaWx5OnN5c3RlbS11aSwtYXBwbGUtc3lzdGVtLCJIaXJhZ2lubyBTYW5zIixzYW5zLXNlcmlmfQoud3JhcHttYXgtd2lkdGg6ODYwcHg7bWFyZ2luOjAgYXV0bztwYWRkaW5nOjIwcHh9Cmgxe2ZvbnQtc2l6ZToyMHB4O21hcmdpbjoxNHB4IDB9Ci5jYXJke2JhY2tncm91bmQ6IzE1MWYyZTtib3JkZXI6MXB4IHNvbGlkICMyNjM3NGQ7Ym9yZGVyLXJhZGl1czoxNHB4O3BhZGRpbmc6MTZweDttYXJnaW46MTJweCAwfQppbnB1dHtiYWNrZ3JvdW5kOiMwZTE2MjI7Y29sb3I6I2U4ZWVmNztib3JkZXI6MXB4IHNvbGlkICMyYzNmNTg7Ym9yZGVyLXJhZGl1czo5cHg7cGFkZGluZzo5cHggMTFweDtmb250LXNpemU6MTVweH0KYnV0dG9ue2JhY2tncm91bmQ6IzJmNmZkMDtjb2xvcjojZmZmO2JvcmRlcjowO2JvcmRlci1yYWRpdXM6OXB4O3BhZGRpbmc6OXB4IDE0cHg7Zm9udC1zaXplOjE1cHg7Y3Vyc29yOnBvaW50ZXJ9CmJ1dHRvbi5zZWN7YmFja2dyb3VuZDojMzM0NjVlfQojZXJye2NvbG9yOiNmZjhhOGE7Zm9udC1zaXplOjEzcHg7bWluLWhlaWdodDoxOHB4fQp0YWJsZXt3aWR0aDoxMDAlO2JvcmRlci1jb2xsYXBzZTpjb2xsYXBzZTtmb250LXNpemU6MTRweH0KdGgsdGR7dGV4dC1hbGlnbjpsZWZ0O3BhZGRpbmc6OHB4IDZweDtib3JkZXItYm90dG9tOjFweCBzb2xpZCAjMjQzNDRhO3ZlcnRpY2FsLWFsaWduOm1pZGRsZX0KLmlke2ZvbnQtZmFtaWx5OnVpLW1vbm9zcGFjZSxtb25vc3BhY2U7Zm9udC1zaXplOjExcHg7Y29sb3I6IzlmYjRjYzt3b3JkLWJyZWFrOmJyZWFrLWFsbH0KdGQgaW5wdXR7d2lkdGg6MTUwcHh9Ci5yb3d7ZGlzcGxheTpmbGV4O2dhcDo4cHg7YWxpZ24taXRlbXM6Y2VudGVyO2ZsZXgtd3JhcDp3cmFwfQo8L3N0eWxlPjwvaGVhZD48Ym9keT48ZGl2IGNsYXNzPSJ3cmFwIj4KPGgxPkJsdWVUYWxrIOODkeOCueODr+ODvOODieeuoeeQhjwvaDE+CjxwIHN0eWxlPSJmb250LXNpemU6MTNweDtjb2xvcjojOWZiNGNjIj7nrqHnkIbogIXjg5Hjgrnjg6/jg7zjg4njgaDjgZHjgaflhaXjgozjgb7jgZnjgIJCbHVlVGFsa+OBruOCouOCq+OCpuODs+ODiOOBr+S4jeimgeOBp+OBmeOAguODkeOCueODr+ODvOODieOBneOBruOCguOBruOBr+ihqOekuuOBleOCjOOBvuOBm+OCk++8iOODj+ODg+OCt+ODpeS/neWtmOOBruOBn+OCge+8ieOAguioreWumua4iOOBv+OBi+OBqeOBhuOBi+OBqOOAgeWGjeioreWumuOBoOOBkeOBp+OBjeOBvuOBmeOAguS4gOimp+OBr+aWsOOBl+OBhOmghuOBp+OBmeOAgjwvcD4KPGRpdiBjbGFzcz0iY2FyZCIgaWQ9ImdhdGUiPgogIDxkaXYgY2xhc3M9InJvdyI+PGlucHV0IGlkPSJwaW4iIHR5cGU9InBhc3N3b3JkIiBwbGFjZWhvbGRlcj0i566h55CG6ICF44OR44K544Ov44O844OJIiBhdXRvY29tcGxldGU9Im9mZiI+PGJ1dHRvbiBpZD0iZ28iPumWi+OBjzwvYnV0dG9uPjwvZGl2PgogIDxwIGlkPSJlcnIiPjwvcD4KPC9kaXY+CjxkaXYgY2xhc3M9ImNhcmQiIGlkPSJsaXN0IiBzdHlsZT0iZGlzcGxheTpub25lIj4KICA8ZGl2IGNsYXNzPSJyb3ciIHN0eWxlPSJqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbiI+PGI+44Ki44Kr44Km44Oz44OI5LiA6Kan77yI5paw44GX44GE6aCG77yJPC9iPjxzcGFuIGlkPSJjbnQiIHN0eWxlPSJjb2xvcjojOWZiNGNjO2ZvbnQtc2l6ZToxM3B4Ij48L3NwYW4+PGJ1dHRvbiBjbGFzcz0ic2VjIiBpZD0icmVsb2FkIiB0eXBlPSJidXR0b24iPuWGjeiqreOBv+i+vOOBvzwvYnV0dG9uPjxidXR0b24gY2xhc3M9InNlYyIgaWQ9ImJ1bGsiIHN0eWxlPSJkaXNwbGF5Om5vbmUiPuacquioreWumuOBruS6uuOBq+OBvuOBqOOCgeOBpuioreWumjwvYnV0dG9uPjwvZGl2PgogIDxkaXYgc3R5bGU9Im92ZXJmbG93OmF1dG8iPjx0YWJsZT48dGhlYWQ+PHRyPjx0aD5JRCjjg63jgrDjgqTjg7PlkI0pPC90aD48dGg+5ZCN5YmNPC90aD48dGg+55m76Yyy5pelPC90aD48dGg+44OR44K544Ov44O844OJPC90aD48L3RyPjwvdGhlYWQ+PHRib2R5IGlkPSJ0YiI+PC90Ym9keT48L3RhYmxlPjwvZGl2Pgo8L2Rpdj4KPC9kaXY+CjxzY3JpcHQ+CihmdW5jdGlvbigpewogIHZhciB0b2sgPSBsb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnYnR4X3B3X3RvaycpIHx8ICcnOwogIGZ1bmN0aW9uIGVzYyh2KXsgcmV0dXJuIFN0cmluZyh2PT1udWxsPycnOnYpLnJlcGxhY2UoL1smPD4iJ10vZyxmdW5jdGlvbihjKXtyZXR1cm4geycmJzonJmFtcDsnLCc8JzonJmx0OycsJz4nOicmZ3Q7JywnIic6JyZxdW90OycsIiciOicmIzM5Oyd9W2NdO30pOyB9CiAgZnVuY3Rpb24gJChpZCl7IHJldHVybiBkb2N1bWVudC5nZXRFbGVtZW50QnlJZChpZCk7IH0KICBmdW5jdGlvbiBzaG93RXJyKG0peyAkKCdlcnInKS50ZXh0Q29udGVudCA9IG0gfHwgJyc7IH0KICBmdW5jdGlvbiBsb2FkKCl7CiAgICBmZXRjaCgnL2J0eC9hZG1pbi91c2Vycz90b2tlbj0nICsgZW5jb2RlVVJJQ29tcG9uZW50KHRvaykpLnRoZW4oZnVuY3Rpb24ocil7IHJldHVybiByLmpzb24oKTsgfSkudGhlbihmdW5jdGlvbihqKXsKICAgICAgaWYgKCFqIHx8ICFqLnVzZXJzKXsgc2hvd0VycigoaiAmJiBqLmVycm9yKSB8fCAn6Kqt44G/6L6844G/44Gr5aSx5pWX44GX44G+44GX44GfJyk7IGxvY2FsU3RvcmFnZS5yZW1vdmVJdGVtKCdidHhfcHdfdG9rJyk7IHRvaz0nJzsgcmV0dXJuOyB9CiAgICAgIHZhciB0YiA9ICQoJ3RiJyk7IHRiLmlubmVySFRNTD0nJzsKICAgICAgai51c2Vycy5mb3JFYWNoKGZ1bmN0aW9uKHUpewogICAgICAgIHZhciB0ciA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3RyJyk7CiAgICAgICAgdmFyIHN0ID0gdS5wd19zdGF0dXMgPT09ICd1bnNldCcgPyAnPHNwYW4gc3R5bGU9ImNvbG9yOiNmZjhhOGE7Zm9udC13ZWlnaHQ6NzAwIj7mnKroqK3lrpo8L3NwYW4+JyA6ICc8c3BhbiBzdHlsZT0iY29sb3I6IzdlZTJhMDtmb250LXdlaWdodDo3MDAiPuioreWumua4iOOBvzwvc3Bhbj4nOwogICAgICAgIHZhciBkdCA9IHUuY3JlYXRlZF9hdCA/IG5ldyBEYXRlKHUuY3JlYXRlZF9hdCkudG9Mb2NhbGVEYXRlU3RyaW5nKCdqYS1KUCcsIHttb250aDonbnVtZXJpYycsIGRheTonbnVtZXJpYyd9KSA6ICcnOwogICAgICAgIHRyLmlubmVySFRNTCA9ICc8dGQ+JyArIGVzYyh1LnVzZXJuYW1lKSArICc8L3RkPjx0ZD4nICsgZXNjKHUuZGlzcGxheV9uYW1lKSArICc8L3RkPjx0ZD4nICsgZHQgKyAnPC90ZD4nCiAgICAgICAgICArICc8dGQ+JyArIHN0ICsgJyA8aW5wdXQgdHlwZT0icGFzc3dvcmQiIGRhdGEtaWQ9IicgKyBlc2ModS5pZCkgKyAnIiBwbGFjZWhvbGRlcj0i5paw44GX44GE44OR44K544Ov44O844OJIj4gPGJ1dHRvbiBjbGFzcz0ic2VjIiBkYXRhLXNhdmU9IicgKyBlc2ModS5pZCkgKyAnIj7lho3oqK3lrpo8L2J1dHRvbj48L3RkPic7CiAgICAgICAgdGIuYXBwZW5kQ2hpbGQodHIpOwogICAgICB9KTsKICAgICAgd2luZG93Ll9fYnRVc2VycyA9IGoudXNlcnM7CiAgICAgIHZhciBfdW5zZXQgPSBqLnVzZXJzLmZpbHRlcihmdW5jdGlvbih1KXsgcmV0dXJuIHUucHdfc3RhdHVzID09PSAndW5zZXQnOyB9KS5sZW5ndGg7CiAgICAgICQoJ2NudCcpLnRleHRDb250ZW50ID0gai51c2Vycy5sZW5ndGggKyAnIOS6uicgKyAoX3Vuc2V0ID8gJ++8iOacquioreWumiAnICsgX3Vuc2V0ICsgJ+S6uu+8iScgOiAnJyk7CiAgICAgIHZhciBfYmsgPSAkKCdidWxrJyk7IGlmIChfYmspIF9iay5zdHlsZS5kaXNwbGF5ID0gX3Vuc2V0ID8gJ2lubGluZS1ibG9jaycgOiAnbm9uZSc7CiAgICAgICQoJ2dhdGUnKS5zdHlsZS5kaXNwbGF5ID0gJ25vbmUnOwogICAgICAkKCdsaXN0Jykuc3R5bGUuZGlzcGxheSA9ICdibG9jayc7CiAgICB9KS5jYXRjaChmdW5jdGlvbigpeyBzaG93RXJyKCfpgJrkv6HjgavlpLHmlZfjgZfjgb7jgZfjgZ8nKTsgfSk7CiAgfQogIGZ1bmN0aW9uIHVubG9jaygpewogICAgdmFyIHB3ID0gJCgncGluJykudmFsdWU7CiAgICBpZiAoIXB3KXsgc2hvd0Vycign566h55CG6ICF44OR44K544Ov44O844OJ44KS5YWl44KM44Gm44GP44Gg44GV44GEJyk7IHJldHVybjsgfQogICAgZmV0Y2goJy9idHgvYWRtaW4vdmVyaWZ5JywgeyBtZXRob2Q6J1BPU1QnLCBoZWFkZXJzOnsnY29udGVudC10eXBlJzonYXBwbGljYXRpb24vanNvbid9LCBib2R5OiBKU09OLnN0cmluZ2lmeSh7IHBhc3N3b3JkOiBwdyB9KSB9KQogICAgICAudGhlbihmdW5jdGlvbihyKXsgcmV0dXJuIHIuanNvbigpOyB9KS50aGVuKGZ1bmN0aW9uKGopewogICAgICAgIGlmICghaiB8fCAhai50b2tlbil7IHNob3dFcnIoJ+euoeeQhuiAheODkeOCueODr+ODvOODieOBjOmBleOBhOOBvuOBmScpOyByZXR1cm47IH0KICAgICAgICB0b2sgPSBqLnRva2VuOyBsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnYnR4X3B3X3RvaycsIHRvayk7IHNob3dFcnIoJycpOyBsb2FkKCk7CiAgICAgIH0pLmNhdGNoKGZ1bmN0aW9uKCl7IHNob3dFcnIoJ+mAmuS/oeOBq+WkseaVl+OBl+OBvuOBl+OBnycpOyB9KTsKICB9CiAgJCgnZ28nKS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIHVubG9jayk7CiAgdmFyIF9ybCA9ICQoJ3JlbG9hZCcpOyBpZiAoX3JsKSBfcmwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBsb2FkKTsKICAkKCdwaW4nKS5hZGRFdmVudExpc3RlbmVyKCdrZXlkb3duJywgZnVuY3Rpb24oZSl7IGlmIChlLmtleSA9PT0gJ0VudGVyJykgdW5sb2NrKCk7IH0pOwogICQoJ3RiJykuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBmdW5jdGlvbihlKXsKICAgIHZhciBiID0gZS50YXJnZXQuY2xvc2VzdCA/IGUudGFyZ2V0LmNsb3Nlc3QoJ1tkYXRhLXNhdmVdJykgOiBudWxsOyBpZiAoIWIpIHJldHVybjsKICAgIHZhciBpZCA9IGIuZ2V0QXR0cmlidXRlKCdkYXRhLXNhdmUnKTsKICAgIHZhciBpbnAgPSBkb2N1bWVudC5xdWVyeVNlbGVjdG9yKCdpbnB1dFtkYXRhLWlkPSInICsgaWQgKyAnIl0nKTsKICAgIGlmICghaW5wIHx8ICFpbnAudmFsdWUpeyBhbGVydCgn5paw44GX44GE44OR44K544Ov44O844OJ44KS5YWl44KM44Gm44GP44Gg44GV44GE44CC56m644Gn44Gv5raI44GI44G+44Gb44KTJyk7IHJldHVybjsgfQogICAgZmV0Y2goJy9idHgvYWRtaW4vc2V0cGFzc3dvcmQnLCB7IG1ldGhvZDonUE9TVCcsIGhlYWRlcnM6eydjb250ZW50LXR5cGUnOidhcHBsaWNhdGlvbi9qc29uJ30sIGJvZHk6IEpTT04uc3RyaW5naWZ5KHsgYWRtaW5fdG9rZW46IHRvaywgaWQ6IGlkLCBwYXNzd29yZDogaW5wLnZhbHVlIH0pIH0pCiAgICAgIC50aGVuKGZ1bmN0aW9uKHIpeyByZXR1cm4gci5qc29uKCk7IH0pLnRoZW4oZnVuY3Rpb24oail7CiAgICAgICAgaWYgKGogJiYgai5vayl7IGIudGV4dENvbnRlbnQ9J+WGjeioreWumuOBl+OBvuOBl+OBnyc7IHNldFRpbWVvdXQoZnVuY3Rpb24oKXsgYi50ZXh0Q29udGVudD0n5YaN6Kit5a6aJzsgfSwgMTUwMCk7IH0KICAgICAgICBlbHNlIHsgYWxlcnQoKGogJiYgai5lcnJvcikgfHwgJ+S/neWtmOOBq+WkseaVl+OBl+OBvuOBl+OBnycpOyB9CiAgICAgIH0pLmNhdGNoKGZ1bmN0aW9uKCl7IGFsZXJ0KCfpgJrkv6HjgavlpLHmlZfjgZfjgb7jgZfjgZ8nKTsgfSk7CiAgfSk7CiAgdmFyIF9iazIgPSAkKCdidWxrJyk7CiAgaWYgKF9iazIpIF9iazIuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBhc3luYyBmdW5jdGlvbigpewogICAgdmFyIG5wID0gcHJvbXB0KCfmnKroqK3lrprjga7kurrjgavoqK3lrprjgZnjgovjg5Hjgrnjg6/jg7zjg4njgpLlhaXjgozjgabjgY/jgaDjgZXjgYTvvIg05paH5a2X5Lul5LiK77yJJywnJyk7CiAgICBpZiAoIW5wIHx8IG5wLnRyaW0oKS5sZW5ndGggPCA0KSByZXR1cm47CiAgICB2YXIgdHMgPSAod2luZG93Ll9fYnRVc2VycyB8fCBbXSkuZmlsdGVyKGZ1bmN0aW9uKHUpeyByZXR1cm4gdS5wd19zdGF0dXMgPT09ICd1bnNldCc7IH0pOwogICAgaWYgKCF0cy5sZW5ndGgpeyBhbGVydCgn5pyq6Kit5a6a44Gu5Lq644Gv44GE44G+44Gb44KTJyk7IHJldHVybjsgfQogICAgaWYgKCFjb25maXJtKHRzLmxlbmd0aCArICcg5Lq644Gr6Kit5a6a44GX44G+44GZ44GL77yfJykpIHJldHVybjsKICAgIGZvciAodmFyIGkyID0gMDsgaTIgPCB0cy5sZW5ndGg7IGkyKyspewogICAgICBhd2FpdCBmZXRjaCgnL2J0eC9hZG1pbi9zZXRwYXNzd29yZCcsIHsgbWV0aG9kOidQT1NUJywgaGVhZGVyczp7J2NvbnRlbnQtdHlwZSc6J2FwcGxpY2F0aW9uL2pzb24nfSwgYm9keTogSlNPTi5zdHJpbmdpZnkoeyBhZG1pbl90b2tlbjogdG9rLCBpZDogdHNbaTJdLmlkLCBwYXNzd29yZDogbnAudHJpbSgpIH0pIH0pOwogICAgfQogICAgYWxlcnQoJ+ioreWumuOBl+OBvuOBl+OBnycpOyBsb2FkKCk7CiAgfSk7CiAgaWYgKHRvaykgbG9hZCgpOwp9KSgpOwo8L3NjcmlwdD4KLyogdjMuNTQuMDog5YmK6Zmk44GV44KM44Gf44Ki44Kr44Km44Oz44OI44Gu5b6p5penICovCihmdW5jdGlvbigpewogIGZ1bmN0aW9uIGJvb3QoKXsKICAgIHZhciBob3N0ID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcigiLmNhcmQiKSB8fCBkb2N1bWVudC5ib2R5OwogICAgaWYgKCFob3N0IHx8IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCJidFJlc3RvcmVCb3giKSkgcmV0dXJuOwogICAgdmFyIGJveCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImRpdiIpOwogICAgYm94LmlkID0gImJ0UmVzdG9yZUJveCI7CiAgICBib3guc3R5bGUuY3NzVGV4dCA9ICJib3JkZXI6MnB4IHNvbGlkICMyZTdkMzI7Ym9yZGVyLXJhZGl1czoxMnB4O3BhZGRpbmc6MTJweCAxNHB4O21hcmdpbjoxNHB4IDA7YmFja2dyb3VuZDojZjJmOGYyIjsKICAgIGJveC5pbm5lckhUTUwgPSAiPGIgc3R5bGU9J2NvbG9yOiMxYjVlMjAnPuWJiumZpOOBleOCjOOBn+OCouOCq+OCpuODs+ODiOOCkuW+qeaXpzwvYj4iICsKICAgICAgIjxkaXYgc3R5bGU9J21hcmdpbjo4cHggMCA2cHg7Zm9udC1zaXplOjEzcHgnPklE44G+44Gf44Gv5ZCN5YmN44KS5YWl44KM44Gm5b6p5pen44CC5paw44GX44GE44OR44K544Ov44O844OJ77yI56m644Gq44KJ6Ieq5YuV55Sf5oiQ77yJPC9kaXY+IiArCiAgICAgICI8aW5wdXQgaWQ9J2J0UmVzdG9yZU5hbWUnIHBsYWNlaG9sZGVyPSdJRCDjgb7jgZ/jga8g5ZCN5YmNJyBzdHlsZT0nd2lkdGg6MTAwJTtwYWRkaW5nOjhweDtib3JkZXI6MXB4IHNvbGlkICNiYmI7Ym9yZGVyLXJhZGl1czo4cHg7bWFyZ2luLWJvdHRvbTo2cHgnPiIgKwogICAgICAiPGlucHV0IGlkPSdidFJlc3RvcmVQdycgcGxhY2Vob2xkZXI9J+aWsOOBl+OBhOODkeOCueODr+ODvOODie+8iOepuuOBquOCieiHquWLle+8iScgc3R5bGU9J3dpZHRoOjEwMCU7cGFkZGluZzo4cHg7Ym9yZGVyOjFweCBzb2xpZCAjYmJiO2JvcmRlci1yYWRpdXM6OHB4O21hcmdpbi1ib3R0b206OHB4Jz4iICsKICAgICAgIjxidXR0b24gaWQ9J2J0UmVzdG9yZUdvJyB0eXBlPSdidXR0b24nIHN0eWxlPSdwYWRkaW5nOjlweCAxNnB4O2JvcmRlci1yYWRpdXM6OHB4O2JvcmRlcjowO2JhY2tncm91bmQ6IzJlN2QzMjtjb2xvcjojZmZmO2ZvbnQtd2VpZ2h0OjcwMCc+5b6p5pen44GZ44KLPC9idXR0b24+IiArCiAgICAgICI8ZGl2IGlkPSdidFJlc3RvcmVNc2cnIHN0eWxlPSdmb250LXNpemU6MTNweDttYXJnaW4tdG9wOjhweDtjb2xvcjojMzMzJz48L2Rpdj4iOwogICAgaG9zdC5hcHBlbmRDaGlsZChib3gpOwogICAgYm94LnF1ZXJ5U2VsZWN0b3IoIiNidFJlc3RvcmVHbyIpLm9uY2xpY2sgPSBhc3luYyBmdW5jdGlvbigpewogICAgICB2YXIgbm0gPSBib3gucXVlcnlTZWxlY3RvcigiI2J0UmVzdG9yZU5hbWUiKS52YWx1ZS50cmltKCk7CiAgICAgIHZhciBwdyA9IGJveC5xdWVyeVNlbGVjdG9yKCIjYnRSZXN0b3JlUHciKS52YWx1ZS50cmltKCk7CiAgICAgIHZhciBtc2cgPSBib3gucXVlcnlTZWxlY3RvcigiI2J0UmVzdG9yZU1zZyIpOwogICAgICBpZiAoIW5tKSB7IG1zZy50ZXh0Q29udGVudCA9ICJJROOBvuOBn+OBr+WQjeWJjeOCkuWFpeOCjOOBpuOBrSI7IHJldHVybjsgfQogICAgICB2YXIgdG9rID0gbG9jYWxTdG9yYWdlLmdldEl0ZW0oImJ0eF9wd190b2siKSB8fCAiIjsKICAgICAgbXNnLnRleHRDb250ZW50ID0gIuW+qeaXp+S4reKApiI7CiAgICAgIHRyeSB7CiAgICAgICAgdmFyIHIgPSBhd2FpdCBmZXRjaCgiL2J0eC9hZG1pbi9yZXN0b3JlIiwgeyBtZXRob2Q6IlBPU1QiLCBoZWFkZXJzOnsiY29udGVudC10eXBlIjoiYXBwbGljYXRpb24vanNvbiJ9LCBib2R5OiBKU09OLnN0cmluZ2lmeSh7IGFkbWluX3Rva2VuOiB0b2ssIHVzZXJuYW1lOiBubSwgcGFzc3dvcmQ6IHB3IH0pIH0pOwogICAgICAgIHZhciBqID0gYXdhaXQgci5qc29uKCkuY2F0Y2goZnVuY3Rpb24oKXsgcmV0dXJuIHt9OyB9KTsKICAgICAgICBpZiAoaiAmJiBqLm9rKSB7CiAgICAgICAgICB2YXIgdSA9IGoudXNlciB8fCB7fTsKICAgICAgICAgIG1zZy5pbm5lckhUTUwgPSAiPGIgc3R5bGU9J2NvbG9yOiMxYjVlMjAnPuW+qeaXp+OBp+OBjeOBn+OCiDwvYj7jgIBJRDogIiArICh1LnVzZXJuYW1lfHx1LmlkfHxubSkgKyAi44CA44OR44K544Ov44O844OJOiA8Yj4iICsgKHUucGFzc3dvcmR8fCLvvIjlhYPjga7jgb7jgb7vvIkiKSArICI8L2I+77yI44GT44Gu5Lq644Gr5Lyd44GI44Gm44Gt77yJIjsKICAgICAgICAgIGlmICh0eXBlb2YgZGFzaGJvYXJkID09PSAiZnVuY3Rpb24iKSB0cnkgeyBkYXNoYm9hcmQoKTsgfSBjYXRjaChlMSl7fQogICAgICAgIH0gZWxzZSB7CiAgICAgICAgICBtc2cudGV4dENvbnRlbnQgPSAi5b6p5pen44Gn44GN44Gq44GL44Gj44GfOiAiICsgKGogJiYgai5lcnJvciA/IGouZXJyb3IgOiAiSFRUUCAiICsgci5zdGF0dXMpOwogICAgICAgIH0KICAgICAgfSBjYXRjaCAoZSkgeyBtc2cudGV4dENvbnRlbnQgPSAi6YCa5L+h44Ko44Op44O844CC44KC44GG5LiA5bqm44Gf44KB44GX44GmIjsgfQogICAgfTsKICB9CiAgaWYgKGRvY3VtZW50LnJlYWR5U3RhdGUgPT09ICJsb2FkaW5nIikgZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcigiRE9NQ29udGVudExvYWRlZCIsIGJvb3QpOyBlbHNlIGJvb3QoKTsKICBzZXRJbnRlcnZhbChib290LCAxNTAwKTsKfSkoKTsKPC9ib2R5PjwvaHRtbD4="), (c) => c.charCodeAt(0)));
var BT_USERS_CACHE = null;
function sniffType(buf) {
  try {
    const b = new Uint8Array(buf.slice(0, 16));
    const st = String.fromCharCode.apply(null, b);
    if (b[0] === 255 && b[1] === 216)
      return "image/jpeg";
    if (b[0] === 137 && b[1] === 80)
      return "image/png";
    if (st.indexOf("GIF8") === 0)
      return "image/gif";
    if (st.indexOf("RIFF") === 0 && st.indexOf("WEBP") === 8)
      return "image/webp";
    if (st.indexOf("ftyp") === 4)
      return "video/mp4";
    return "";
  } catch (e) {
    return "";
  }
}
__name(sniffType, "sniffType");
__name2(sniffType, "sniffType");
var D1_MAX_PART = 19e5;
function _toU8(v) {
  if (!v)
    return null;
  if (v instanceof ArrayBuffer)
    return new Uint8Array(v);
  if (ArrayBuffer.isView(v))
    return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  if (Array.isArray(v))
    return new Uint8Array(v);
  if (typeof v === "object" && v.buffer)
    return new Uint8Array(v.buffer);
  return null;
}
__name(_toU8, "_toU8");
__name2(_toU8, "_toU8");
async function d1PutPart(env, pid, fi, kk, buf, ctype, name, total) {
  if (buf && await btB2Put(env, "voom-parts/" + pid + "/" + fi + "/" + kk, buf, ctype || "application/octet-stream"))
    return true;
  if (!env.BLUETALK_D1 || !buf)
    return false;
  try {
    const u8 = new Uint8Array(buf);
    if (u8.byteLength > D1_MAX_PART)
      return false;
    await env.BLUETALK_D1.prepare("INSERT OR REPLACE INTO media_parts (post_id, file_idx, part_idx, ctype, name, total, data) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(String(pid), Number(fi), Number(kk), String(ctype || ""), String(name || ""), Number(total) || 0, u8.buffer).run();
    return true;
  } catch (e) {
    return false;
  }
}
__name(d1PutPart, "d1PutPart");
__name2(d1PutPart, "d1PutPart");
async function d1GetPart(env, pid, fi, kk) {
  if (!env.BLUETALK_D1)
    return null;
  try {
    const r = await env.BLUETALK_D1.prepare("SELECT data FROM media_parts WHERE post_id = ? AND file_idx = ? AND part_idx = ?").bind(String(pid), Number(fi), Number(kk)).first();
    if (!r)
      return null;
    return _toU8(r.data);
  } catch (e) {
    return null;
  }
}
__name(d1GetPart, "d1GetPart");
__name2(d1GetPart, "d1GetPart");
const BT_PART_CACHE = new Map();
async function getPartBuf(env, pid, fi, kk) {
  const ck = pid + "_" + fi + "_" + kk;
  const hit = BT_PART_CACHE.get(ck);
  if (hit) { BT_PART_CACHE.delete(ck); BT_PART_CACHE.set(ck, hit); return hit; }
  let d = null;
  const _b2p = await btB2Get(env, "voom-parts/" + pid + "/" + fi + "/" + kk);
  if (_b2p && _b2p.buf && _b2p.buf.byteLength) d = new Uint8Array(_b2p.buf);
  if (!(d && d.byteLength)) {
    d = await d1GetPart(env, pid, fi, kk);
    if (!(d && d.byteLength)) {
      const k = await btKvGetBuf(env, "btx_media_" + pid + "_" + fi + "_" + kk);
      d = k ? new Uint8Array(k) : null;
    }
    if (d && d.byteLength) { try { await btB2Put(env, "voom-parts/" + pid + "/" + fi + "/" + kk, d, "application/octet-stream"); } catch (eMig) {} }
  }
  if (d && d.byteLength) {
    BT_PART_CACHE.set(ck, d);
    while (BT_PART_CACHE.size > 24) BT_PART_CACHE.delete(BT_PART_CACHE.keys().next().value);
  }
  return d;
}
__name(getPartBuf, "getPartBuf");
__name2(getPartBuf, "getPartBuf");
async function d1DelPart(env, pid, fi, kk) {
  if (!env.BLUETALK_D1)
    return;
  try {
    await env.BLUETALK_D1.prepare("DELETE FROM media_parts WHERE post_id = ? AND file_idx = ? AND part_idx = ?").bind(String(pid), Number(fi), Number(kk)).run();
  } catch (e) {
  }
}
__name(d1DelPart, "d1DelPart");
__name2(d1DelPart, "d1DelPart");
var BLOCK_REASON = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>\u306A\u305C\u3053\u306E\u753B\u9762\u304C\u51FA\u305F\u306E\u304B</title>
<style>
:root{--ink:#0d1626;--ink2:#33445f;--muted:#6d7d96;--paper:#f4f7fc;--card:#fff;--line:#dde5f0;--blue:#2b8fff;--blueDk:#1a5fc4;--blueSoft:#e9f2ff;--blueLine:#c3ddff;--warn:#e2552f;--warnSoft:#fdeee9;--warnLine:#f6c7b6}
@media (prefers-color-scheme:dark){:root{--ink:#eaf1fb;--ink2:#c3d1e6;--muted:#8b9cb8;--paper:#080d17;--card:#111a2a;--line:#1f2c42;--blue:#5aa6ff;--blueDk:#2b8fff;--blueSoft:#12233c;--blueLine:#26456e;--warn:#ff8a63;--warnSoft:#33200f;--warnLine:#5c3a24}}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font-family:'Zen Kaku Gothic New',system-ui,-apple-system,'Hiragino Sans','Noto Sans JP',sans-serif;line-height:1.85;font-size:15px}
.wrap{max-width:660px;margin:0 auto;padding:26px 18px 70px}
.crumb{font-size:12.5px;color:var(--muted);margin-bottom:16px}
.crumb a{color:var(--muted)}
h1{font-size:22px;font-weight:800;margin:0 0 8px;letter-spacing:-.01em}
.lead{color:var(--ink2);font-size:14.5px;margin:0 0 24px}
h2{font-size:16.5px;font-weight:800;margin:30px 0 10px;padding-top:18px;border-top:1px solid var(--line)}
h2:first-of-type{border-top:0;padding-top:0}
p{color:var(--ink2);margin:0 0 12px}
ol,ul{color:var(--ink2);padding-left:20px;margin:0 0 12px}
li{margin-bottom:6px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 18px;margin:0 0 14px}
.card h3{font-size:14.5px;margin:0 0 6px;font-weight:800;display:flex;gap:8px;align-items:baseline}
.card h3 .n{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;color:var(--blueDk);background:var(--blueSoft);border:1px solid var(--blueLine);border-radius:6px;padding:1px 7px}
.card p{margin:0;font-size:13.5px}
.warn{background:var(--warnSoft);border:1px solid var(--warnLine);border-radius:14px;padding:14px 16px;font-size:13.5px;color:var(--ink2);margin:0 0 14px}
.warn b{color:var(--ink)}
table{width:100%;border-collapse:collapse;font-size:13.5px;margin:0 0 14px}
th,td{text-align:left;padding:8px 2px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;width:34%;white-space:nowrap}
code{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:1px 6px}
a{color:var(--blueDk)}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
.actions a{font-size:13.5px;text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:8px 15px;background:var(--card)}
.actions a.p{background:var(--blueSoft);border-color:var(--blueLine)}
</style>
</head>
<body>
<div class="wrap">
  <div class="crumb"><a href="/">\u30C8\u30C3\u30D7\u3078\u623B\u308B</a> \uFF0F \u306A\u305C\u3053\u306E\u753B\u9762\u304C\u51FA\u305F\u306E\u304B</div>
  <h1>\u306A\u305C\u3053\u306E\u753B\u9762\u304C\u51FA\u305F\u306E\u304B</h1>
  <p class="lead">\u3053\u306E\u30DA\u30FC\u30B8\u306F\u3001\u30D6\u30ED\u30C3\u30AF\u753B\u9762\u306E\u300C\u306A\u305C\u8868\u793A\u3055\u308C\u305F\u304B\u300D\u304B\u3089\u958B\u304B\u308C\u3066\u3044\u307E\u3059\u3002\u539F\u56E0\u30FB\u89E3\u9664\u306E\u3057\u304B\u305F\u30FB\u9023\u7D61\u5148\u3092\u307E\u3068\u3081\u307E\u3057\u305F\u3002</p>

  <h2>1. \u4F55\u304C\u8D77\u304D\u3066\u3044\u308B\u304B</h2>
  <p>\u3042\u306A\u305F\u306E\u56DE\u7DDA\u306E IP \u30A2\u30C9\u30EC\u30B9\u304C\u3001\u904B\u55B6\u304C\u7BA1\u7406\u3059\u308B<b>\u30D6\u30ED\u30C3\u30AF\u4E00\u89A7</b>\u306B\u5165\u3063\u3066\u3044\u307E\u3059\u3002\u4E00\u89A7\u306B\u5165\u3063\u3066\u3044\u308B\u56DE\u7DDA\u304B\u3089\u306E\u63A5\u7D9A\u306F\u3001\u7406\u7531\u3092\u8AAC\u660E\u3059\u308B\u305F\u3081\u306B\u3053\u306E\u753B\u9762\uFF08\u304A\u3088\u3073\u30D6\u30ED\u30C3\u30AF\u753B\u9762\uFF09\u3092\u8FD4\u3057\u307E\u3059\u3002</p>
  <table>
    <tr><th>\u6B62\u3081\u3066\u3044\u308B\u5358\u4F4D</th><td>\u56DE\u7DDA\uFF08IP\u30A2\u30C9\u30EC\u30B9\uFF09</td></tr>
    <tr><th>\u6B62\u3081\u3066\u3044\u308B\u6642\u9593</th><td>\u4E00\u89A7\u304B\u3089\u5916\u3055\u308C\u308B\u307E\u3067</td></tr>
    <tr><th>\u7D9A\u3051\u308B\u65B9\u6CD5</th><td>\u30D6\u30ED\u30C3\u30AF\u753B\u9762\u306E\u300C\u81EA\u5DF1\u8CAC\u4EFB\u3067\u5229\u7528\u3059\u308B\u300D\u3092\u62BC\u3059\uFF081\u65E5\uFF09</td></tr>
    <tr><th>\u89E3\u9664\u306E\u4F9D\u983C</th><td>\u4E0B\u306E\u304A\u554F\u3044\u5408\u308F\u305B\u3078</td></tr>
  </table>

  <h2>2. \u3088\u304F\u3042\u308B\u7406\u7531</h2>
  <div class="card"><h3><span class="n">A</span>\u81EA\u52D5\u30A2\u30AF\u30BB\u30B9\u306E\u53EF\u80FD\u6027</h3><p>\u77ED\u6642\u9593\u306B\u5927\u91CF\u306E\u30EA\u30AF\u30A8\u30B9\u30C8\u304C\u5C4A\u3044\u305F\u3068\u304D\u3002\u62E1\u5F35\u6A5F\u80FD\u30FB\u81EA\u52D5\u5316\u30C4\u30FC\u30EB\u30FB\u518D\u8AAD\u307F\u8FBC\u307F\u306E\u9023\u6253\u306A\u3069\u304C\u539F\u56E0\u306B\u306A\u308A\u307E\u3059\u3002</p></div>
  <div class="card"><h3><span class="n">B</span>\u6295\u7A3F\u3084\u30B3\u30E1\u30F3\u30C8\u306E\u5185\u5BB9</h3><p>\u4ED6\u306E\u5229\u7528\u8005\u306E\u8FF7\u60D1\u306B\u306A\u308B\u5185\u5BB9\uFF08\u7121\u65AD\u8EE2\u8F09\u30FB\u653B\u6483\u7684\u306A\u66F8\u304D\u8FBC\u307F\u306A\u3069\uFF09\u304C\u3042\u3063\u305F\u3068\u304D\u3002</p></div>
  <div class="card"><h3><span class="n">C</span>\u898F\u7D04\u306B\u53CD\u3059\u308B\u884C\u70BA</h3><p>\u306A\u308A\u3059\u307E\u3057\u3001\u8FF7\u60D1\u884C\u70BA\u3001\u305D\u306E\u4ED6\u898F\u7D04\u3067\u7981\u6B62\u3057\u3066\u3044\u308B\u884C\u70BA\u304C\u78BA\u8A8D\u3055\u308C\u305F\u3068\u304D\u3002</p></div>
  <div class="card"><h3><span class="n">D</span>\u540C\u3058\u56DE\u7DDA\u306E\u5225\u306E\u4EBA</h3><p>\u5B66\u6821\u30FB\u4F1A\u793E\u30FB\u5BB6\u65CF\u306EWi-Fi\u306A\u3069\u3001\u56DE\u7DDA\u3092\u5171\u6709\u3057\u3066\u3044\u308B\u5834\u5408\u3002\u7B2C\u4E09\u8005\u306E\u884C\u70BA\u3067\u3001\u3042\u306A\u305F\u81EA\u8EAB\u306F\u4F55\u3082\u3057\u3066\u3044\u306A\u304F\u3066\u3082\u6B62\u307E\u308B\u3053\u3068\u304C\u3042\u308A\u307E\u3059\u3002</p></div>

  <div class="warn">
    <b>\u56DE\u7DDA\u5358\u4F4D\u3067\u3057\u304B\u6B62\u3081\u3089\u308C\u307E\u305B\u3093\u3002</b>\u305D\u306E\u305F\u3081\u3001\u5171\u6709\u56DE\u7DDA\u3067\u306F\u95A2\u4FC2\u306E\u306A\u3044\u4EBA\u3082\u4E00\u7DD2\u306B\u6B62\u307E\u308A\u307E\u3059\u3002
    \u9006\u306B\u3001\u30B9\u30DE\u30DB\u306E\u56DE\u7DDA\u3084\u5BB6\u5EAD\u306E\u56DE\u7DDA\u306F\u518D\u8D77\u52D5\u306A\u3069\u3067 IP \u304C\u5909\u308F\u308B\u305F\u3081\u3001\u30D6\u30ED\u30C3\u30AF\u304C\u52B9\u304B\u306A\u304F\u306A\u308B\u3053\u3068\u3082\u3042\u308A\u307E\u3059\u3002
  </div>

  <h2 id="\u89E3\u9664">3. \u89E3\u9664\u306E\u3057\u304B\u305F</h2>
  <ol>
    <li>\u3044\u307E\u3059\u3050\u4F7F\u3044\u305F\u3044\u5834\u5408\uFF1A\u30D6\u30ED\u30C3\u30AF\u753B\u9762\u306E<b>\u300C\u81EA\u5DF1\u8CAC\u4EFB\u3067\u5229\u7528\u3059\u308B\u300D</b>\u3092\u62BC\u3057\u3066\u304F\u3060\u3055\u3044\u30021\u65E5\u3060\u3051\u7D9A\u3051\u3089\u308C\u307E\u3059\u3002</li>
    <li>\u6839\u672C\u7684\u306B\u5916\u3057\u305F\u3044\u5834\u5408\uFF1A\u4E0B\u306E\u304A\u554F\u3044\u5408\u308F\u305B\u304B\u3089\u3001<b>\u63A5\u7D9A\u5143\u306E IP</b> \u3068<b>\u5FC3\u5F53\u305F\u308A</b>\u3092\u66F8\u3044\u3066\u9023\u7D61\u3057\u3066\u304F\u3060\u3055\u3044\u3002</li>
    <li>\u56DE\u7DDA\u3092\u5909\u3048\u3089\u308C\u308B\u5834\u5408\uFF1A\u30B9\u30DE\u30DB\u306E Wi-Fi \u3092\u5207\u3063\u3066\u30E2\u30D0\u30A4\u30EB\u56DE\u7DDA\u306B\u3059\u308B\u3001\u306A\u3069\u3067 IP \u304C\u5909\u308F\u308C\u3070\u6B62\u307E\u308A\u307E\u305B\u3093\u3002</li>
  </ol>

  <h2 id="\u304A\u554F\u3044\u5408\u308F\u305B">4. \u304A\u554F\u3044\u5408\u308F\u305B</h2>
  <p>\u6B21\u306E\u5185\u5BB9\u3092\u66F8\u3044\u3066\u9001\u3063\u3066\u304F\u3060\u3055\u3044\u3002IP \u304C\u5206\u304B\u308B\u3068\u8ABF\u67FB\u304C\u65E9\u304F\u306A\u308A\u307E\u3059\u3002</p>
  <ul>
    <li>\u8868\u793A\u3055\u308C\u305F IP \u30A2\u30C9\u30EC\u30B9\uFF08\u30D6\u30ED\u30C3\u30AF\u753B\u9762\u306E\u300C\u63A5\u7D9A\u5143 IP\u300D\uFF09</li>
    <li>\u3044\u3064\u3054\u308D\u304B\u3089\u51FA\u308B\u3088\u3046\u306B\u306A\u3063\u305F\u304B</li>
    <li>\u5FC3\u5F53\u305F\u308A\uFF08\u5171\u6709Wi-Fi\u304B\u3069\u3046\u304B\u3001\u4F55\u3092\u3057\u3066\u3044\u305F\u304B\uFF09</li>
  </ul>

  <div class="actions">
    <a class="p" href="/">\u30C8\u30C3\u30D7\u3078\u623B\u308B</a>
    <a href="/block">\u30D6\u30ED\u30C3\u30AF\u753B\u9762\u3092\u3082\u3046\u4E00\u5EA6\u898B\u308B</a>
  </div>
</div>
</body>
</html>
`;
function btxBlockCfg(ip, reason) {
  return "<script>window.BLOCK_GATE=" + JSON.stringify({ ip: String(ip || ""), reason: String(reason || ""), cookie: "btx_risk", unlockUrl: "/btx/risk?back=/", signature: "BlueTalk block-gate", days: 1 }) + ";<\/script>";
}
__name(btxBlockCfg, "btxBlockCfg");
__name2(btxBlockCfg, "btxBlockCfg");
function btxIsApi(path) {
  return path.indexOf("/btx/") === 0 || path.indexOf("/tables/") === 0 || path.indexOf("/api/") === 0 || path.indexOf("/media/") === 0 || path.indexOf("/bt-") === 0 || path.indexOf("/rt/") === 0;
}
__name(btxIsApi, "btxIsApi");
__name2(btxIsApi, "btxIsApi");
function btLine72(v) { return v; }
__name(btLine72, "btLine72");
__name2(btLine72, "btLine7");
var BT_BLOCKCACHE = { at: 0, list: [] };
async function btxBlockCheck(request, env, url) {
  try {
    const cip = String(request.headers.get("CF-Connecting-IP") || "");
    if (!cip)
      return null;
    let list = [];
    try {
      if (typeof BT_BLOCKCACHE !== "undefined" && BT_BLOCKCACHE.at && Date.now() - BT_BLOCKCACHE.at < 60000) {
        list = BT_BLOCKCACHE.list;
      } else {
        const raw = await btKvGet2(env, "btx_blocked_ips");
        list = raw ? JSON.parse(raw) : [];
        if (typeof BT_BLOCKCACHE !== "undefined") { BT_BLOCKCACHE.list = list; BT_BLOCKCACHE.at = Date.now(); }
      }
    } catch (e) {
    }
    if (!Array.isArray(list) || !list.length)
      return null;
    let hit = null;
    for (const it of list) {
      const v = String(it && it.ip || it || "").trim();
      if (!v)
        continue;
      if (v.charAt(v.length - 1) === "*") {
        if (cip.indexOf(v.slice(0, -1)) === 0) {
          hit = it;
          break;
        }
      } else if (v === cip) {
        hit = it;
        break;
      }
    }
    if (!hit)
      return null;
    const ck = String(request.headers.get("cookie") || "");
    const _dest = String(request.headers.get("sec-fetch-dest") || "");
    const _acc = String(request.headers.get("accept") || "");
    const _isDoc = _dest === "document" || _dest === "" && _acc.indexOf("text/html") >= 0;
    const _hasRisk = /(?:^|;\s*)btx_risk=1(?:;|$)/.test(ck);
    const _hasOnce = /(?:^|;\s*)btx_once=1(?:;|$)/.test(ck);
    if (_isDoc) {
      if (_hasOnce)
        return null;
    } else if (_hasRisk) {
      return null;
    }
    const reason = hit && hit.reason || "\u7BA1\u7406\u8005\u306B\u3088\u308B\u30A2\u30AF\u30BB\u30B9\u5236\u9650";
    if (btxIsApi(url.pathname)) {
      return new Response(JSON.stringify({ error: "\u3053\u306E\u56DE\u7DDA\u304B\u3089\u306E\u30A2\u30AF\u30BB\u30B9\u306F\u5236\u9650\u3055\u308C\u3066\u3044\u307E\u3059", blocked: true, reason }), { status: 403, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    return new Response(BLOCK_PAGE.replace("<!--BTXCFG-->", btxBlockCfg(cip, reason)), { status: 403, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  } catch (e) {
    return null;
  }
}
__name(btxBlockCheck, "btxBlockCheck");
__name2(btxBlockCheck, "btxBlockCheck");
async function handleVoomMedia(request, env, url, path) {
  {
    const _s = path.split("/");
    const _pid = _s[4] || "";
    const _ix = _s.length > 5 && _s[5] !== "" ? parseInt(_s[5], 10) : -1;
    if (false && _pid && _ix >= 0) {
      try {
        const _w = await btKvGetBuf(env, "btx_media_whole_" + _pid + "_" + _ix);
        if (_w && _w.byteLength) {
          const _ct = "video/mp4";
          const _rh = request.headers.get("range") || "";
          const _dl = url.searchParams.get("dl") === "1";
          const _ex = { "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable" };
          if (_dl)
            _ex["content-disposition"] = "attachment";
          if (_rh) {
            const _m = _rh.match(/bytes=(\d*)-(\d*)/);
            let _st = _m && _m[1] ? parseInt(_m[1], 10) : 0;
            let _en = _m && _m[2] ? parseInt(_m[2], 10) : _w.byteLength - 1;
            if (!(_st >= 0))
              _st = 0;
            if (!(_en >= _st) || _en > _w.byteLength - 1)
              _en = _w.byteLength - 1;
            return res(_w.slice(_st, _en + 1), 206, _ct, Object.assign({ "content-range": "bytes " + _st + "-" + _en + "/" + _w.byteLength }, _ex));
          }
          return res(_w, 200, _ct, Object.assign({ "content-length": String(_w.byteLength) }, _ex));
        }
      } catch (eW) {
      }
    }
  }
  {
    const _s = path.split("/");
    const _pid = _s[4] || "";
    const _ix = _s.length > 5 && _s[5] !== "" ? parseInt(_s[5], 10) : -1;
    if (_pid && _ix >= 0) {
      try {
        const _posts = await getPosts(env);
        const _p = _posts.find((x) => String(x.id) === String(_pid));
        const _f = _p && _p.files && _p.files[_ix] ? _p.files[_ix] : null;
        if (_f && _f.parts) {
          let _peek = /* @__PURE__ */ __name(function(k) {
            if (k >= _n)
              return Promise.resolve(null);
            if (!_pref[k])
              _pref[k] = _gets(k);
            return _pref[k];
          }, "_peek");
          __name2(_peek, "_peek");
          const _ps = Number(_f.partSize) || 1400 * 1024;
          const _n = Number(_f.parts) || 0;
          const _total = Number(_f.size) || 0 || (_n - 1) * _ps + 1;
          const _ct = _f.ctype || "application/octet-stream";
          const _gets = /* @__PURE__ */ __name2(async (k) => await getPartBuf(env, _pid, _ix, k), "_gets");
          const _dl = url.searchParams.get("dl") === "1";
          const _nm = String(_f.name || "file").replace(/[^\w.\-]/g, "_");
          const _rh = request.headers.get("range") || "";
          if (_rh) {
            const _m = _rh.match(/bytes=(\d*)-(\d*)/);
            let _st = _m && _m[1] ? parseInt(_m[1], 10) : 0;
            let _en = _m && _m[2] ? parseInt(_m[2], 10) : _total - 1;
            if (!(_st >= 0))
              _st = 0;
            if (!(_en >= _st) || _en > _total - 1)
              _en = _total - 1;
            if (_en - _st + 1 > 8388608)
              _en = _st + 8388608 - 1;
            const _k0 = Math.floor(_st / _ps), _k1 = Math.floor(_en / _ps);
            const _prs = [];
            for (let k = _k0; k <= _k1; k++)
              _prs.push(_gets(k));
            const _bufs = await Promise.all(_prs);
            for (let k = 0; k < _bufs.length; k++) {
              if (!_bufs[k])
                return res("404 not found", 404);
            }
            const _out = new Uint8Array(_en - _st + 1);
            let _w = 0;
            for (let z = 0; z < _bufs.length; z++) {
              const u = new Uint8Array(_bufs[z]);
              const s2 = z === 0 ? _st - _k0 * _ps : 0;
              const take = Math.min(u.length - s2, _out.length - _w);
              if (take > 0) { _out.set(u.subarray(s2, s2 + take), _w); _w += take; }
            }
            return res(_out.buffer, 206, _ct, { "content-range": "bytes " + _st + "-" + (_st + _w - 1) + "/" + _total, "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable" });
          }
          const _first = await _gets(0);
          if (!(_first && _first.byteLength))
            return res("404 not found", 404, "text/plain; charset=utf-8", { "cache-control": "no-store" });
          let _k = 0;
          const _win = 3;
          let _pref = { 0: Promise.resolve(_first) };
          const _stream = new ReadableStream({
            async pull(ctrl) {
              if (_k >= _n) {
                ctrl.close();
                return;
              }
              const b = await _peek(_k);
              for (let a = 1; a <= _win; a++)
                _peek(_k + a);
              _k++;
              delete _pref[_k - 1];
              if (!b) {
                ctrl.error(new Error("missing part"));
                return;
              }
              ctrl.enqueue(new Uint8Array(b));
            }
          });
          const _h = { "content-type": _ct, "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable" };
          if (Number(_f.size) > 0)
            _h["content-length"] = String(_total);
          if (_dl)
            _h["content-disposition"] = 'attachment; filename="' + _nm + '"';
          return new Response(_stream, { status: 200, headers: _h });
        }
      } catch (e) {
      }
    }
  }
  const _segs = path.split("/");
  const _idx = _segs.length > 5 ? _segs[5] : "";
  if (_idx !== "") {
    const ent2 = await env.BLUETALK_KV.getWithMetadata("btx_voom_media_" + _segs[4] + "_" + _idx, { type: "arrayBuffer" });
    if (!ent2 || !ent2.value) {
      const _b2v = await btB2Get(env, "voom/" + _segs[4] + "_" + _idx);
      if (_b2v && _b2v.buf && _b2v.buf.byteLength) {
        let _ct2 = _b2v.ctype || "";
        if (!_ct2 || _ct2 === "application/octet-stream") _ct2 = sniffType(_b2v.buf) || "application/octet-stream";
        return res(_b2v.buf, 200, _ct2, { "cache-control": "public, max-age=31536000, immutable", "accept-ranges": "bytes" });
      }
      return res("404 not found", 404);
    }
    let ct2 = "application/octet-stream", nm2 = "file";
    if (ent2.metadata) {
      try {
        const mm3 = JSON.parse(ent2.metadata);
        if (mm3) {
          ct2 = mm3.ctype || ct2;
          nm2 = mm3.name || nm2;
        }
      } catch (e2m) {
      }
    }
    if (ct2 === "application/octet-stream") {
      const sn = sniffType(ent2.value);
      if (sn)
        ct2 = sn;
    }
    const ex3 = { "cache-control": "public, max-age=31536000, immutable", "accept-ranges": "bytes" };
    if (url.searchParams.get("dl"))
      ex3["content-disposition"] = 'attachment; filename="' + String(nm2).replace(/[^A-Za-z0-9_.-]/g, "_") + '"';
    return res(ent2.value, 200, ct2, ex3);
  }
  const id = path.split("/").pop();
  const posts0 = await getPosts(env);
  const p0 = posts0.find((x) => x.id === id);
  if (p0 && p0.media && p0.media.uploadId) {
    const parts2 = [];
    for (let i = 0; i < (p0.media.chunks || 0); i++) {
      const c = await btKvGetBuf(env, "btx_chunk_" + p0.media.uploadId + "_" + i);
      if (!c)
        return res("media part missing", 404);
      parts2.push(c);
    }
    const tsize = parts2.reduce((a, c) => a + c.byteLength, 0);
    const merged = new Uint8Array(tsize);
    let off2 = 0;
    for (const c of parts2) {
      merged.set(new Uint8Array(c), off2);
      off2 += c.byteLength;
    }
    const extra2 = {};
    if (url.searchParams.get("dl"))
      extra2["content-disposition"] = 'attachment; filename="' + String(p0.media.name || "file").replace(/[^\w.\-]/g, "_") + '"';
    return res(merged.buffer, 200, p0.media.ctype || "application/octet-stream", extra2);
  }
  const entry = await env.BLUETALK_KV.getWithMetadata("btx_voom_media_" + id, { type: "arrayBuffer" });
  if (!entry || !entry.value) {
    const _b2w = await btB2Get(env, "voom/" + id);
    if (_b2w && _b2w.buf && _b2w.buf.byteLength) {
      let _ct3 = _b2w.ctype || "";
      if (!_ct3 || _ct3 === "application/octet-stream") _ct3 = sniffType(_b2w.buf) || "application/octet-stream";
      const _ex4 = {};
      if (url.searchParams.get("dl")) _ex4["content-disposition"] = 'attachment; filename="file"';
      _ex4["cache-control"] = "public, max-age=31536000, immutable";
      return res(_b2w.buf, 200, _ct3, _ex4);
    }
    return res("404 not found", 404);
  }
  let ctype = "application/octet-stream", name = "file", body = entry.value;
  if (entry.metadata) {
    try {
      const mm = JSON.parse(entry.metadata);
      if (mm) {
        ctype = mm.ctype || ctype;
        name = mm.name || name;
      }
    } catch (e3) {
    }
  } else {
    try {
      const old = JSON.parse(new TextDecoder().decode(entry.value));
      if (old && old.data) {
        ctype = old.ctype || ctype;
        name = old.name || name;
        body = b64ToBuf(old.data);
      }
    } catch (e4) {
    }
  }
  const extra = { "cache-control": "public, max-age=31536000, immutable", "accept-ranges": "bytes" };
  if (url.searchParams.get("dl"))
    extra["content-disposition"] = 'attachment; filename="' + String(name).replace(/[^\w.\-]/g, "_") + '"';
  return res(body, 200, ctype, extra);
}
__name(handleVoomMedia, "handleVoomMedia");
__name2(handleVoomMedia, "handleVoomMedia");
var worker_default2 = {
  async fetch(request, env, ctx2) {
    {
      const _u = new URL(request.url);
      if (_u.pathname === "/api/friends") {
        try { return await btSocial(request,env); }
        catch { return jsonRes({error:"unavailable"},503); }
      }
      if (_u.pathname === "/btx/risk") {
        const _h = new Headers();
        const _back = _u.searchParams.get("back") || "/"; _h.set("location", /^\/(?!\/)/.test(_back) ? _back : "/");
        _h.set("cache-control", "no-store");
        _h.append("set-cookie", "btx_risk=1; Path=/; Max-Age=86400; SameSite=Lax");
        _h.append("set-cookie", "btx_once=1; Path=/; Max-Age=5; SameSite=Lax");
        return new Response("", { status: 302, headers: _h });
      }
      if (_u.pathname === "/block") {
        return res(BLOCK_REASON, 200, "text/html; charset=utf-8", { "cache-control": "public, max-age=300" });
      }
      const _blk = await btxBlockCheck(request, env, _u);
      if (_blk)
        return _blk;
    }
    {
      const _bU = new URL(request.url);
      if (_bU.pathname.indexOf("/api/admin/") === 0) {
        try {
          const _ah = String(request.headers.get("authorization") || "");
          const _tk0 = _ah.indexOf("Bearer ") === 0 ? _ah.slice(7) : _ah;
          const _adm = /* @__PURE__ */ __name2(async () => _tk0 ? await btKvGet2(env, "btx_admin_" + _tk0) === "1" : false, "_adm");
          const _getU = /* @__PURE__ */ __name2(async () => {
            const _r = await btKvGet2(env, "bluetalk:table:users");
            return _r ? JSON.parse(_r) : [];
          }, "_getU");
          const _putU = /* @__PURE__ */ __name2(async (arr) => {
            await kvRetry(() => btKvPut2(env, "bluetalk:table:users", JSON.stringify(arr)));
          }, "_putU");
          const _p = _bU.pathname;
          if (_p === "/api/admin/login" && request.method === "POST") {
            let b = {};
            try {
              b = await request.json();
            } catch (e) {
            }
            if (await btRateBlocked(env, request, "admin"))
              return jsonRes({ ok: false, error: "too many attempts" }, 429);
            const okA = await btAdminPinOk(env, String(b && b.password || ""));
            if (!okA) {
              await btRateHit(env, request, "admin");
              return jsonRes({ ok: false, error: "invalid credentials" }, 401);
            }
            const tk = "a" + crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
            await btKvPut2(env, "btx_admin_" + tk, "1", 28800);
            return jsonRes({ ok: true, token: tk });
          }
          if (!await _adm())
            return jsonRes({ error: "forbidden" }, 403);
          if (_p === "/api/admin/users" && request.method === "GET") {
            const us = await _getU();
            return jsonRes({ users: us.slice().sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0)).map((u) => ({ ...u, password: "", pw_status: !u.password ? "unset" : String(u.password).indexOf("pbkdf2$") === 0 ? "hash" : "legacy" })) });
          }
          if (_p.indexOf("/api/admin/users/") === 0 && (request.method === "PATCH" || request.method === "DELETE")) {
            const id = decodeURIComponent(_p.slice("/api/admin/users/".length));
            let us = await _getU();
            const ix = us.findIndex((x) => String(x.id) === String(id));
            if (ix < 0)
              return jsonRes({ error: "not found" }, 404);
            if (request.method === "DELETE") {
              const _tU = us[ix];
              try {
                await kvRetry(() => btKvPut2(env, "btx_tomb_" + String(_tU.id), JSON.stringify({ user: { ..._tU, password: "" }, deleted_at: Date.now(), via: "admin" }), 2592e3));
              } catch (eT1) {
              }
              us = us.filter((x, i) => i !== ix);
              await _putU(us);
              return jsonRes({ ok: true });
            }
            let b = {};
            try {
              b = await request.json();
            } catch (e) {
            }
            const u = us[ix];
            if ("password" in b && String(b.password == null ? "" : b.password))
              u.password = await btPwHash(String(b.password)); try { await btSessRevokeAll(env, u.id); } catch (eRv) {}
            if ("verified" in b)
              u.verified = !!b.verified;
            if ("pro" in b)
              u.pro = !!b.pro;
            if ("banned" in b)
              u.banned = !!b.banned;
            if ("title" in b)
              u.title = String(b.title || "");
            if ("ads_off" in b)
              u.ads_off = !!b.ads_off;
            if ("ban_appeal_message" in b)
              u.ban_appeal_message = String(b.ban_appeal_message || "");
            if ("admin_override" in b)
              u.admin_override = !!b.admin_override;
            u.updated_at = Date.now();
            await _putU(us);
            return jsonRes({ ok: true, user: u });
          }
          if (_p === "/api/admin/settings" && request.method === "GET") {
            const en = await btKvGet2(env, "btx_ads_enabled");
            let bytes = 0;
            const names = ["users", "conversations", "messages", "appeals", "stickers", "keep_memos", "friendships", "calls", "call_signals"];
            for (let i = 0; i < names.length; i++) {
              try {
                const vv = await btKvGet2(env, "bluetalk:table:" + names[i]);
                if (vv)
                  bytes += vv.length;
              } catch (e) {
              }
            }
            try {
              const vp = await btKvGet2(env, "btx_voom_posts");
              if (vp)
                bytes += vp.length;
            } catch (e) {
            }
            let maxf = 0;
            try {
              const mf = await btKvGet2(env, "btx_max_file_bytes");
              maxf = Number(mf) || 0;
            } catch (e) {
            }
            return jsonRes({ settings: { adsEnabled: en !== "0", kvStorageBytes: 1073741824, maxFileBytes: maxf }, storage: { bytes } });
          }
          if (_p === "/api/admin/settings" && request.method === "POST") {
            let b = {};
            try {
              b = await request.json();
            } catch (e) {
            }
            if ("adsEnabled" in b)
              await kvRetry(() => btKvPut2(env, "btx_ads_enabled", b.adsEnabled ? "1" : "0"));
            return jsonRes({ ok: true });
          }
          if (_p === "/api/admin/conversations" && request.method === "GET") {
            const us = await _getU();
            const cRaw = await btKvGet2(env, "bluetalk:table:conversations");
            const mRaw = await btKvGet2(env, "bluetalk:table:messages");
            let convs = [];
            let msgs = [];
            try {
              convs = cRaw ? JSON.parse(cRaw) : [];
            } catch (e) {
            }
            try {
              msgs = mRaw ? JSON.parse(mRaw) : [];
            } catch (e) {
            }
            convs = (convs || []).slice().sort((a, b) => (b.last_message_at || b.updated_at || 0) - (a.last_message_at || a.updated_at || 0)).slice(0, 300);
            const cids = {};
            convs.forEach((c) => {
              cids[String(c.id)] = 1;
            });
            msgs = (msgs || []).filter((m) => cids[String(m.conversation_id)]).slice(0, 8e3);
            return jsonRes({ conversations: convs, messages: msgs, users: us });
          }
          if (_p === "/api/admin/appeals") {
            const aRaw = await btKvGet2(env, "bluetalk:table:appeals");
            let app = [];
            try {
              app = aRaw ? JSON.parse(aRaw) : [];
            } catch (e) {
            }
            if (request.method === "GET")
              return jsonRes({ appeals: app || [] });
            return jsonRes({ ok: true });
          }
          if (_p.indexOf("/api/admin/appeals/") === 0 && request.method === "PATCH") {
            const aid = decodeURIComponent(_p.slice("/api/admin/appeals/".length));
            let b = {};
            try {
              b = await request.json();
            } catch (e) {
            }
            const aRaw = await btKvGet2(env, "bluetalk:table:appeals");
            let app = [];
            try {
              app = aRaw ? JSON.parse(aRaw) : [];
            } catch (e) {
            }
            const aix = (app || []).findIndex((x) => String(x.id) === String(aid));
            if (aix < 0)
              return jsonRes({ error: "not found" }, 404);
            if (b && b.status)
              app[aix].status = String(b.status);
            app[aix].updated_at = Date.now();
            await kvRetry(() => btKvPut2(env, "bluetalk:table:appeals", JSON.stringify(app)));
            return jsonRes({ ok: true, appeal: app[aix] });
          }
          return jsonRes({ error: "not found" }, 404);
        } catch (e) {
          return jsonRes({ error: String(e && e.message || e) }, 500);
        }
      }
    }
    try {
      const url = new URL(request.url);
      if ((url.pathname || "") === "/sw.js")
        return new Response("self.addEventListener('install',e=>{self.skipWaiting()});self.addEventListener('activate',e=>{e.waitUntil((async()=>{try{const ks=await caches.keys();await Promise.all(ks.map(k=>{try{if(String(k).indexOf('btx-voom-cache')!==0)return caches.delete(k)}catch(x){}}))}catch(x){}try{await self.registration.unregister()}catch(x){}})())});self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>cs[0]?.focus()||clients.openWindow('/app.html')))});", { status: 200, headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store", "X-BlueTalk-Source": "genspark-ui-cloudflare-kv" } });
      if (request.method === "OPTIONS")
        return new Response(null, { status: 204, headers: CORS });
      if ((url.pathname === "/" || url.pathname === "/index.html") && request.method === "GET") {
        const _ck = request.headers.get("Cookie") || "";
        const _mu = /(?:^|;\s*)bt_u=([0-9a-fA-F-]{10,})/.exec(_ck);
        if (_mu)
          return Response.redirect(new URL("/app.html", request.url).toString(), 302);
      }
      if (url.pathname === "/password" || url.pathname === "/password/")
        return res(PASSWORD_PAGE, 200, "text/html; charset=utf-8", { "cache-control": "no-store" });
      if (url.pathname === "/pin" || url.pathname === "/pin/")
        return res(PIN_PAGE, 200, "text/html; charset=utf-8", { "cache-control": "no-store" });
      if (url.pathname === "/btx/info")
        return res(INFO_HTML, 200, "text/html; charset=utf-8", { "cache-control": "public, max-age=300" });
      if (url.pathname === "/btx/app.js")
        return res(CLIENT_JS, 200, "application/javascript; charset=utf-8", { "cache-control": "public, max-age=31536000, immutable" });
      if (url.pathname === "/btx/app.css")
        return res(CLIENT_CSS, 200, "text/css; charset=utf-8", { "cache-control": "public, max-age=31536000, immutable" });
      if ((url.pathname === "/api/call/signal" || url.pathname === "/api/call-gateway/signal") && request.method === "POST") {
        const _sigUid = await btSessUid(request, env);
        if (!_sigUid) return jsonRes({ ok: false, error: "login required" }, 401);
        let b = {};
        try {
          b = await request.json();
        } catch (e) {
        }
        const callId = String(b.call_id || "x").slice(0, 90);
        const to = String(b.to || "").slice(0, 90);
        const from = String(_sigUid).slice(0, 90);
        const call = (await readTable(env,"calls")).find(c=>c.id===callId);
        if (!call || !((call.caller_id===from && call.callee_id===to) || (call.callee_id===from && call.caller_id===to)))
          return jsonRes({error:"forbidden"},403);
        const type = String(b.type || b.signal_type || "").slice(0, 20);
        const sdp = b.sdp !== void 0 ? b.sdp : b.payload !== void 0 ? b.payload : null;
        const id = "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const rec = { id, to, from, call_id: callId, type, sdp, timestamp: Number(b.timestamp) || Date.now() };
        await btSigPut(env, rec);
        return jsonRes({ ok: true, id });
      }
      if (url.pathname.indexOf("/api/call/signals/") === 0 && request.method === "GET") {
        const _sigUid2 = await btSessUid(request, env);
        if (!_sigUid2) return jsonRes({ ok: false, error: "login required" }, 401);
        const to = String(_sigUid2);
        const cid = String(url.searchParams.get("call_id") || "");
        return jsonRes(await btSigGet(env, cid, to),200,{"cache-control":"no-store"});
      }
      if (url.pathname === "/api/login" && request.method === "POST") {
        let ab = {};
        try {
          ab = await request.json();
        } catch (e) {
        }
        const an = String(ab.username || "").trim().toLowerCase();
        if (!an)
          return jsonRes({ ok: false, error: "ID\u3092\u5165\u308C\u3066\u304F\u3060\u3055\u3044" }, 400);
        const aRaw = await btKvGet2(env, "bluetalk:table:users");
        const aUsers = aRaw ? JSON.parse(aRaw) : [];
        const au = aUsers.filter((x) => !x.deleted && !x.banned && (String(x.username || "").toLowerCase() === an || String(x.display_name || "").toLowerCase() === an || String(x.id) === ab.username))[0];
        if (!au)
          return jsonRes({ ok: false, error: "ID\u307E\u305F\u306F\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u9055\u3044\u307E\u3059" }, 401);
        let aOk = false;
        if (ab.pin != null && String(ab.pin) !== "") {
          const praw = await btKvGet2(env, "btx_pin_" + au.id);
          let po = {};
          try {
            po = praw ? JSON.parse(praw) : {};
          } catch (e) {
          }
          aOk = !!(po.h && po.h === await pinHash(au.id, String(ab.pin)));
          if (!aOk)
            return jsonRes({ ok: false, error: "PIN\u304C\u9055\u3044\u307E\u3059" }, 401);
        } else {
          const apw = String(ab.password == null ? "" : ab.password);
          aOk = await btPwVerify(au.password, apw);
          if (!aOk)
            return jsonRes({ ok: false, error: "ID\u307E\u305F\u306F\u30D1\u30B9\u30EF\u30FC\u30C9\u304C\u9055\u3044\u307E\u3059" }, 401);
        }
        const aTok = crypto.randomUUID().replace(/-/g, "") + Date.now().toString(36);
        await btKvPut2(env, "btx_api_" + aTok, au.id, 2592e3);
        return jsonRes({ ok: true, token: aTok, user: { id: au.id, username: au.username || "", name: au.display_name || au.username || "" } });
      }
      const __apiTok = url.pathname === "/api/me" || url.pathname === "/api/messages/send" || url.pathname === "/api/messages" ? url.searchParams.get("token") || "" : "";
      const __apiUid = __apiTok ? await btKvGet2(env, "btx_api_" + __apiTok) : null;
      if ((url.pathname === "/api/me" || url.pathname === "/api/messages") && !__apiUid)
        return jsonRes({ ok: false, error: "\u30C8\u30FC\u30AF\u30F3\u304C\u9055\u3044\u307E\u3059\u3002/api/login\u3067\u53D6\u5F97\u3057\u3066\u306D" }, 401);
      if (url.pathname === "/api/me" && request.method === "GET") {
        const mRaw = await btKvGet2(env, "bluetalk:table:users");
        const mUs = mRaw ? JSON.parse(mRaw) : [];
        const mu = mUs.filter((x) => String(x.id) === String(__apiUid))[0];
        if (!mu)
          return jsonRes({ ok: false, error: "\u30E6\u30FC\u30B6\u30FC\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093" }, 404);
        return jsonRes({ ok: true, user: { id: mu.id, username: mu.username || "", name: mu.display_name || mu.username || "" } });
      }
      if (url.pathname === "/api/messages/send" && request.method === "POST") {
        let ab = {};
        try {
          ab = await request.json();
        } catch (e) {
        }
        const sdTok = String(ab.token || "");
        const sdUid = sdTok ? await btKvGet2(env, "btx_api_" + sdTok) : null;
        if (!sdUid)
          return jsonRes({ ok: false, error: "\u30C8\u30FC\u30AF\u30F3\u304C\u9055\u3044\u307E\u3059\u3002/api/login\u3067\u53D6\u5F97\u3057\u3066\u306D" }, 401);
        const aTo = String(ab.to || "").trim();
        const aText = String(ab.text == null ? "" : ab.text).trim();
        if (!aTo)
          return jsonRes({ ok: false, error: "\u5B9B\u5148(to)\u3092\u5165\u308C\u3066\u304F\u3060\u3055\u3044" }, 400);
        if (!aText)
          return jsonRes({ ok: false, error: "\u672C\u6587(text)\u3092\u5165\u308C\u3066\u304F\u3060\u3055\u3044" }, 400);
        if (aText.length > 1e5)
          return jsonRes({ ok: false, error: "\u672C\u6587\u304C\u9577\u3059\u304E\u307E\u3059(5000\u6587\u5B57\u307E\u3067)" }, 400);
        const sRaw = await btKvGet2(env, "bluetalk:table:users");
        const sUs = sRaw ? JSON.parse(sRaw) : [];
        const sToQ = String(aTo || "").trim().toLowerCase();
        const sTo = sUs.filter((x) => !x.deleted && !x.banned && (String(x.username || "").toLowerCase() === sToQ || String(x.display_name || "").toLowerCase() === sToQ || String(x.id) === String(aTo)))[0] || null;
        if (!sTo)
          return jsonRes({ ok: false, error: "\u5B9B\u5148\u306E\u30E6\u30FC\u30B6\u30FC\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093" }, 404);
        const cRaw = await btKvGet2(env, "bluetalk:table:conversations");
        const cArr = cRaw ? JSON.parse(cRaw) : [];
        let cv = cArr.filter((x) => Array.isArray(x.member_ids) && x.member_ids.length === 2 && x.member_ids.map(String).includes(String(sdUid)) && x.member_ids.map(String).includes(String(sTo.id)))[0];
        if (!cv) {
          cv = { id: crypto.randomUUID(), type: "direct", name: "", member_ids: [sdUid, sTo.id], created_at: Date.now(), last_message: "", last_message_at: Date.now() };
          cArr.push(cv);
          await kvRetry(() => btKvPut2(env, "bluetalk:table:conversations", JSON.stringify(cArr)));
        }
        const mArr0 = await btKvGet2(env, "bluetalk:table:messages");
        const mArr = mArr0 ? JSON.parse(mArr0) : [];
        const rec = { id: crypto.randomUUID(), conversation_id: cv.id, sender_id: String(sdUid), type: "text", content: btLine72(aText), media_data: "", sticker_url: "", file_name: "", sent_at: Date.now(), created_at: Date.now() };
        mArr.push(rec);
        await kvRetry(() => btKvPut2(env, "bluetalk:table:messages", JSON.stringify(mArr)));
        cv.last_message = aText.slice(0, 100);
        cv.last_message_at = rec.sent_at;
        await kvRetry(() => btKvPut2(env, "bluetalk:table:conversations", JSON.stringify(cArr)));
        return jsonRes({ ok: true, message_id: rec.id, conversation_id: cv.id });
      }
      if (url.pathname === "/api/messages" && request.method === "GET") {
        const cRaw = await btKvGet2(env, "bluetalk:table:conversations");
        const cArr = cRaw ? JSON.parse(cRaw) : [];
        const mine = cArr.filter((x) => Array.isArray(x.member_ids) && x.member_ids.map(String).includes(String(__apiUid))).map((x) => String(x.id));
        const cid = url.searchParams.get("conversation_id") || "";
        const ids = cid ? (mine.includes(String(cid)) ? [String(cid)] : []) : mine;
        const mRaw = await btKvGet2(env, "bluetalk:table:messages");
        const mArr = (mRaw ? JSON.parse(mRaw) : []).filter((x) => ids.includes(String(x.conversation_id)));
        mArr.sort((a, b) => (a.sent_at || 0) - (b.sent_at || 0));
        const lim = Math.min(Number(url.searchParams.get("limit")) || 50, 200);
        return jsonRes({ ok: true, messages: mArr.slice(-lim) });
      }
      if (url.pathname.startsWith("/btx/"))
        return await btxHandle(request, env, url);
      const lpm = url.pathname.match(/^\/api\/line-stickers\/(\d{4,12})$/);
      if (lpm)
        return await lineStickers(env, lpm[1]);
      if (url.pathname === "/tables/messages" && request.method === "POST") {
        let bodyText = "";
        try {
          bodyText = await request.text();
        } catch (e8) {
          return jsonRes({ error: "body read failed" }, 400);
        }
        let outBody = bodyText;
        try {
          const _o7 = JSON.parse(outBody);
          if (_o7 && typeof _o7 === "object") {
            if (typeof _o7.content === "string")
              _o7.content = btLine72(_o7.content);
            if (typeof _o7.text === "string" && _o7.text !== "None")
              _o7.text = btLine72(_o7.text);
            outBody = JSON.stringify(_o7);
          }
        } catch (e70) {
        }
        try {
          if (bodyText.indexOf("data:") !== -1 && bodyText.length < 16 * 1024 * 1024 && (await btSessUid(request, env))) {
            const obj = JSON.parse(bodyText);
            let changed = false;
            for (const fld of ["media_data", "attachment_url", "sticker_url"]) {
              const v = obj[fld];
              if (typeof v === "string" && v.indexOf("data:") === 0 && v.length > 1e5) {
                const comma = v.indexOf(",");
                const head = v.slice(0, comma);
                const rawStr = v.slice(comma + 1);
                const isB64 = head.indexOf(";base64") !== -1;
                const bytes = isB64 ? Uint8Array.from(atob(rawStr), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(rawStr));
                const ctype = (head.match(/^data:([^;,]*)/) || [])[1] || "application/octet-stream";
                const mid = "m" + crypto.randomUUID().replaceAll("-", "");
                if (!(await btB2Put(env, "chatmedia/" + mid, bytes, ctype)))
                  await kvRetry(() => env.BLUETALK_KV.put("btx_chatmedia_" + mid, bytes.buffer, { metadata: JSON.stringify({ ctype }) }));
                obj[fld] = "https://bluetalk.by-youhei.workers.dev/btx/chatmedia/" + mid;
                changed = true;
              }
            }
            if (changed)
              outBody = JSON.stringify(obj);
          }
        } catch (e9) {
        }
        const _fwdH = new Headers(request.headers); _fwdH.set("content-type", "application/json");
        const _sendRes = await worker_default.fetch(new Request(request.url, { method: "POST", headers: _fwdH, body: outBody }), env, ctx2);
        if (_sendRes.status >= 400) await btErrLog(env, "send", "POST /tables/messages HTTP " + _sendRes.status);
        return _sendRes;
      }
      if (url.pathname === "/js/app.js") {
        const r0a = await worker_default.fetch(request, env, ctx2);
        let ja = tuneSocial(tuneChat(await r0a.text()));
        ja = ja.split("if (!confirm('\u30A2\u30AB\u30A6\u30F3\u30C8\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F\u3053\u306E\u64CD\u4F5C\u306F\u53D6\u308A\u6D88\u305B\u307E\u305B\u3093\u3002')) return;").join("if (!confirm('\u30A2\u30AB\u30A6\u30F3\u30C8\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F\u3053\u306E\u64CD\u4F5C\u306F\u53D6\u308A\u6D88\u305B\u307E\u305B\u3093\u3002\u7BA1\u7406\u8005\u3067\u306A\u3044\u9650\u308A\u5143\u306B\u623B\u305B\u307E\u305B\u3093\u3002')) return;");
        ja = ja.split("await API.remove('users', ME.id);").join("try { await fetch('/btx/account/tombstone', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ id: ME.id }) }); } catch(et){} await API.remove('users', ME.id); try { sessionStorage.setItem('btx_deleted_flow', '1'); } catch(es){}");
        ja = ja.split("setTimeout(() => { window.location.href = 'index.html'; }, 800);").join("setTimeout(() => { window.location.href = 'index.html?deleted=1'; }, 800);");
        ja += "\n;try{applyImageFallback=function(){var fix=function(img){if(!img)return;var cur=img.src||'';if(cur.indexOf('/btx/voom/media/')>=0){if(img.dataset.btVoomStage==='done')return;if(img.dataset.btVoomStage!=='retry'){img.dataset.btVoomStage='retry';setTimeout(function(){if(img.dataset.btVoomStage==='retry')img.src=cur+(cur.indexOf('?')>=0?'&':'?')+'btimg=1'},600);return}img.dataset.btVoomStage='done';img.src='data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%20100%20100%27%3E%3Crect%20width%3D%27100%27%20height%3D%27100%27%20fill%3D%27%23e5e7eb%27%2F%3E%3Ccircle%20cx%3D%2768%27%20cy%3D%2730%27%20r%3D%279%27%20fill%3D%27%239ca3af%27%2F%3E%3Cpath%20d%3D%27M12%2082l26-32%2016%2018%2012-13%2022%2027z%27%20fill%3D%27%239ca3af%27%2F%3E%3C%2Fsvg%3E';return}if(img.dataset.btBroken)return;img.dataset.btBroken='1';img.src='https://api.dicebear.com/7.x/thumbs/svg?seed=bluetalk-fallback'};document.addEventListener('error',function(e){var img=e.target;if(!img||img.tagName!=='IMG')return;fix(img)},true)};}catch(e){}\n";
        return new Response(ja, { status: r0a.status, headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" } });
      }
      if (url.pathname === "/js/auth.js") {
        const r0 = await worker_default.fetch(request, env, ctx2);
        let js = await r0.text();
        js = js.split("if (!username || !password) {").join("if (!username) {");
        js = js.split("const users = await API.listAll('users');").join("const users = await (async function(){ try { var _r = await fetch('/btx/login', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ username: username, password: password }) }); var _j = await _r.json(); if (_j && _j.ok) return [{ id: _j.id, password: password, username: username }]; return []; } catch(_e){ return []; } })();");
        js = js.split("const user = users.find(u => u.username === username);").join("const user = users[0] || null;");
        js = js.split("if (!user || user.password !== password) {").join("if (!user) {");
        return new Response(js, { status: 200, headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" } });
      }
      const resp = await worker_default.fetch(request, env, ctx2);
      const ct = resp.headers.get("content-type") || "";
      if (ct.indexOf("text/html") !== -1) {
        if (resp.status >= 500) {
          const cached = await btKvGet2(env, "btx_ui_cache");
          if (cached)
            return new Response(cached, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "x-btx-cache": "fallback", "cache-control": "no-store" } });
        }
        let html = await resp.text();
        html = html.split("BlueTalk Pro").join("BlueTalk");
        if (url.pathname === "/admin.html") {
          html = html.split("</body>").join(BTX_VOOM_ADMIN + "</body>");
        }
        html = html.split('src="js/auth.js"').join('src="/js/auth.js?v=39936"');
        html = html.split('src="js/api.js"').join('src="/js/api.js?v=39936"');
        html = html.split("window.__btAdOn=true").join("window.__btAdOn=false");
        html = html.split("'BT 0926-O'").join("''");
        var adMarker = "if(window.__btAds)return;window.__btAds=1;";
        var ai = html.indexOf(adMarker);
        if (ai >= 0) {
          var as = html.lastIndexOf("<script", ai);
          var ae = html.indexOf("<\/script>", ai);
          if (as >= 0 && ae >= 0)
            html = html.slice(0, as) + html.slice(ae + 9);
        }
        html = html.split("bindLongPress()}").join("bindLongPress();var _btlpT=setInterval(bindLongPress,1200);setTimeout(function(){try{clearInterval(_btlpT)}catch(e){}},30000)}");
        html = html.split("window.__btAdOn=true").join("window.__btAdOn=false");
        html = html.split("if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();").join("");
        const inject = '<link rel="stylesheet" href="/btx/app.css?v=39936"><script src="/btx/app.js?v=39936"><\/script>';
        const headInject = '<script>(function(){try{var W="https://bluetalk.by-youhei.workers.dev";try{var _ck=document.cookie.match(/(?:^|;\s*)btx_sess_c=([a-f0-9]{32,})/);var _ls=localStorage.getItem("btx_sess");if(!_ls&&_ck)localStorage.setItem("btx_sess",_ck[1]);else if(_ls&&(!_ck||_ck[1]!==_ls))document.cookie="btx_sess_c="+_ls+"; Max-Age=15552000; Path=/; SameSite=Lax";}catch(e){}try{var _rm=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){if(k==="bt_current_user"){try{if(sessionStorage.getItem("btx_explicit_logout")==="1"){sessionStorage.removeItem("btx_explicit_logout");localStorage.removeItem("btx_sess");document.cookie="btx_sess_c=; Max-Age=0; Path=/; SameSite=Lax"}}catch(e){}}return _rm.call(this,k)};document.addEventListener("click",function(e){try{var t=e.target;if(t&&t.closest&&t.closest("#logoutBtn")){sessionStorage.setItem("btx_explicit_logout","1");localStorage.removeItem("btx_sess");document.cookie="btx_sess_c=; Max-Age=0; Path=/; SameSite=Lax"}}catch(x){}},true)}catch(e){}try{(function(){var cu=null,tok=null;try{cu=localStorage.getItem("bt_current_user");tok=localStorage.getItem("btx_sess")}catch(e){}var hasCk=/btx_sess_c=[a-f0-9]{32,}/.test(document.cookie||"");if(cu&&(tok||hasCk)){try{var last=Number(localStorage.getItem("btx_sess_refresh")||0);if(Date.now()-last>864e5){localStorage.setItem("btx_sess_refresh",String(Date.now()));fetch("/btx/session",{headers:tok?{"Authorization":"Bearer "+tok}:{}}).catch(function(){})}}catch(e){}return}if(cu||(!tok&&!hasCk))return;var tries=0;try{tries=Number(sessionStorage.getItem("btx_restore_tries")||0);if(tries>=2)return;sessionStorage.setItem("btx_restore_tries",String(tries+1))}catch(e){}fetch("/btx/session",{headers:tok?{"Authorization":"Bearer "+tok}:{}}).then(function(r){return r.ok?r.json():null}).then(function(j){if(!j||!j.ok||!j.id)return;var h=tok?{"Authorization":"Bearer "+tok}:{};return fetch("/tables/users/"+encodeURIComponent(j.id),{headers:h}).then(function(r2){if(!r2.ok)return;try{localStorage.setItem("bt_current_user",j.id);sessionStorage.removeItem("btx_restore_tries")}catch(e){}var p=location.pathname;if(p==="/"||p.indexOf("index")>=0)location.href="app.html"})}).catch(function(){})})()}catch(e){}var cross=location.origin!==W;var of=window.fetch.bind(window);var P=["/btx/","/api/","/tables/","/media/","/bt-big/","/rt/"];function lg(u,s,e){try{of(W+"/btx/log",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({where:"fetch:"+s+(e?":x":""),msg:String(u).slice(0,280),origin:String(location.origin).slice(0,60),base:"",user:"",ua:String(navigator.userAgent).slice(0,80)})}).catch(function(){})}catch(x){}}function mapCall(u){try{if(u.indexOf("https://bluechat-")!==0)return null;var r0=u.slice(8);var sl=r0.indexOf("/");if(sl<0)return null;var hn=r0.slice(0,sl);if(hn.indexOf(".by-youhei.workers.dev")<0)return null;var kind=hn.slice(9).split("-")[0];if(kind!=="voice"&&kind!=="video"&&kind!=="call")return null;var rest=r0.slice(sl);var p18="/api/call/signals/";if(rest.indexOf(p18)===0){var seg=rest.slice(p18.length);var cid="";var qi=seg.indexOf("?");if(qi>=0){var qs=seg.slice(qi+1);seg=seg.slice(0,qi);var qp=qs.split("&");for(var z=0;z<qp.length;z++){if(qp[z].indexOf("call_id=")===0)cid=qp[z].slice(8);}}return W+"/btx/sigs?to="+encodeURIComponent(seg)+"&call_id="+encodeURIComponent(cid);}if(rest.indexOf("/api/call/signal")===0)return W+"/btx/sig";}catch(e){}return null;}window.fetch=function(i,n){var u=typeof i==="string"?i:(i&&i.url)||"";var mc2=mapCall(u);if(mc2){try{var _st=localStorage.getItem("btx_sess");if(_st){n=n||{};var _h=new Headers(n.headers||{});if(!_h.has("Authorization"))_h.set("Authorization","Bearer "+_st);n=Object.assign({},n,{headers:_h})}}catch(e){}return of(mc2,n)}var t=i;if(cross){var p=u;if(u.indexOf("://")>=0){try{var x2=new URL(u);if(x2.origin!==location.origin)return of(i,n);p=x2.pathname+x2.search}catch(x3){}}for(var k=0;k<P.length;k++){if(p.indexOf(P[k])===0||p.indexOf(P[k].slice(1))===0){t=W+(p.charAt(0)==="/"?p:"/"+p);break}}}try{var _st2=localStorage.getItem("btx_sess");var _ts=String(u||t);if(_st2&&(_ts.indexOf("://")<0||_ts.indexOf(W)===0||_ts.indexOf(location.origin)===0)&&(_ts.indexOf("tables/")>=0||_ts.indexOf("/btx/")>=0||_ts.indexOf("btx/")===0||_ts.indexOf("/api/")>=0||_ts.indexOf("api/")===0||_ts.charAt(0)==="/")){n=n||{};var _h2=new Headers(n.headers||{});if(!_h2.has("Authorization"))_h2.set("Authorization","Bearer "+_st2);n=Object.assign({},n,{headers:_h2})}}catch(e){}return of(t,n).then(function(r){try{var _ts2=String(u||t);if(r.ok&&(_ts2.indexOf("login")>=0||_ts2.indexOf("/btx/pin")>=0||(_ts2.indexOf("/tables/users")>=0&&n&&String(n.method||"GET").toUpperCase()==="POST"))){return r.clone().json().then(function(j){if(j&&j.token)try{localStorage.setItem("btx_sess",j.token);document.cookie="btx_sess_c="+j.token+"; Max-Age=15552000; Path=/; SameSite=Lax"}catch(e){}return r}).catch(function(){return r})}if(r.status===401&&_ts2.indexOf("/tables/")>=0){try{console.warn("[btx] 401",_ts2)}catch(e){}}}catch(e){}if(!r.ok&&String(t).indexOf("/tables/")>=0)lg(t,r.status,null);return r},function(e){lg(t,0,e);throw e})}}catch(e){}})();<\/script>';
        const lower = html.toLowerCase();
        const hidx = lower.indexOf("<head");
        if (hidx >= 0) {
          const hclose = html.indexOf(">", hidx);
          if (hclose >= 0)
            html = html.slice(0, hclose + 1) + headInject + inject + html.slice(hclose + 1);
        } else {
          html = headInject + inject + html;
        }
        try {
          const ts = await btKvGet2(env, "btx_ui_ts");
          if (!ts || Date.now() - Number(ts) > 864e5) {
            await btKvPut2(env, "btx_ui_cache", html);
            await btKvPut2(env, "btx_ui_ts", String(Date.now()));
          }
        } catch (e2) {
        }
        return new Response(html, { status: resp.status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
      }
      return resp;
    } catch (e) {
      return jsonRes({ error: "\u30B5\u30FC\u30D0\u30FC\u30A8\u30E9\u30FC(\u81EA\u52D5\u3067\u5831\u544A\u3055\u308C\u308B): " + (e && e.message) }, 500);
    }
  }
};
const NATIVE_APP_SHELL = "<div class=\"app-shell bt-native\" id=\"appShell\" data-bt-native=\"3.102.0\">\n\n  <!-- ============ Left navigation rail ============ -->\n  <aside class=\"nav-rail\">\n    <div class=\"brand\"><i class=\"fa-solid fa-comment-dots\"></i></div>\n    <nav aria-hidden=\"true\"></nav>\n    <img id=\"navAvatar\" class=\"me-avatar\" data-view=\"profile\" title=\"マイページ\" alt=\"自分のアイコン\">\n  </aside>\n\n  <!-- ============ List panel (left column) ============ -->\n  <section class=\"list-panel\" id=\"chatsView\">\n    <div class=\"panel-header\">\n      <h2>トーク</h2>\n      <div class=\"bn-header-actions\"><button type=\"button\" class=\"icon-btn bn-icon\" id=\"newChatBtn\" title=\"新しいトーク\" aria-label=\"新しいトーク\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M12 4v16M4 12h16\"/></svg><i class=\"fa-solid fa-pen\"></i></button></div>\n    </div>\n    <label class=\"bn-search\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"10.8\" cy=\"10.8\" r=\"6.6\"/><path d=\"m16 16 4.2 4.2\"/></svg><input id=\"bnSearch\" type=\"search\" autocomplete=\"off\" placeholder=\"トークを検索\" aria-label=\"トークを検索\"></label>\n    <div class=\"bn-list-caption\">すべてのトーク</div>\n    <p id=\"bnNoMatches\" hidden style=\"padding:12px 16px;color:var(--bn-secondary);font-size:13px\">トークが見つかりません</p>\n    <div class=\"scroll-list\" id=\"chatList\"></div>\n  </section>\n\n  <section class=\"list-panel\" id=\"friendsView\" style=\"display:none;\">\n    <div class=\"panel-header\">\n      <h2>友だち</h2>\n      <div style=\"display:flex;gap:8px;\">\n        <button class=\"icon-btn\" id=\"showMyQrBtn\" title=\"マイQRコード\"><i class=\"fa-solid fa-qrcode\"></i></button>\n        <button class=\"icon-btn\" id=\"scanQrBtn\" title=\"QRコードで友だち追加\"><i class=\"fa-solid fa-camera\"></i></button>\n      </div>\n    </div>\n    <div class=\"search-box\">\n      <i class=\"fa-solid fa-magnifying-glass\"></i>\n      <input id=\"friendSearchInput\" type=\"text\" placeholder=\"IDで友だちを検索\">\n    </div>\n    <div id=\"btRequests\" role=\"status\" hidden></div>\n    <div class=\"scroll-list\" id=\"friendSearchResult\"></div>\n    <div class=\"section-label\">友だちリスト</div>\n    <div class=\"scroll-list\" id=\"friendList\"></div>\n  </section>\n\n  <section class=\"list-panel sticker-shop\" id=\"stickersView\" style=\"display:none;\">\n    <h2>スタンプ</h2>\n    <div class=\"add-sticker-card\">\n      <label style=\"font-size:12px;color:var(--bt-text-light);font-weight:600;\">LINEスタンプのURLを登録</label>\n      <div class=\"row\" style=\"margin-top:8px;\">\n        <input id=\"stickerUrlInput\" type=\"text\" placeholder=\"https://store.line.me/stickershop/... の画像URL\">\n        <button class=\"btn-primary\" style=\"width:auto;padding:0 18px;\" id=\"addStickerBtn\">追加</button>\n      </div>\n      <p class=\"hint\">LINEスタンプストアのページを開き、スタンプ画像を右クリック→「画像アドレスをコピー」して貼り付けると、無料でBlueTalk内で使えるようになります。（画像URL直リンクに対応）</p>\n    </div>\n    <div class=\"add-sticker-card\">\n      <label style=\"font-size:12px;color:var(--bt-text-light);font-weight:600;\">端末の画像ファイルからスタンプを作成（複数選択可）</label>\n      <div class=\"row\" style=\"margin-top:8px;flex-wrap:wrap;gap:8px;\">\n        <input id=\"stickerPackName\" type=\"text\" placeholder=\"スタンプ帳の名前\" value=\"マイスタンプ\">\n        <input id=\"stickerFilesInput\" type=\"file\" accept=\"image/*\" multiple>\n        <button class=\"btn-primary\" style=\"width:auto;padding:0 18px;\" id=\"importStickerFilesBtn\">取り込む</button>\n      </div>\n      <p class=\"hint\">自分が利用する権利を持つ画像だけ登録してください（1枚5MBまで）。</p>\n    </div>\n    <div class=\"sticker-grid\" id=\"stickerGrid\"></div>\n  </section>\n\n  <section class=\"list-panel profile-panel\" id=\"profileView\" style=\"display:none;\">\n    <h2>マイページ</h2>\n    <div class=\"profile-card\">\n      <div class=\"avatar-row\">\n        <img id=\"profileAvatar\" alt=\"自分のアイコン\">\n        <div>\n          <div id=\"profileName\" style=\"font-weight:700;font-size:18px;\"></div>\n          <div class=\"uid\" id=\"profileUsername\"></div>\n        </div>\n      </div>\n      <div class=\"field\" style=\"margin-bottom:12px;\">\n        <label>アイコン画像をアップロード</label>\n        <div style=\"display:flex;gap:10px;align-items:center;\">\n          <button class=\"btn-secondary\" type=\"button\" id=\"uploadAvatarBtn\" style=\"width:auto;padding:9px 16px;\"><i class=\"fa-solid fa-upload\"></i> 画像を選ぶ</button>\n          <input type=\"file\" id=\"avatarFileInput\" accept=\"image/*\" style=\"display:none;\">\n          <button class=\"mini-btn\" type=\"button\" id=\"randomAvatarBtn\">ランダム画像にする</button>\n        </div>\n      </div>\n      <div class=\"field\" style=\"margin-bottom:12px;\">\n        <label>ひとこと</label>\n        <input id=\"profileStatusInput\" type=\"text\" placeholder=\"ひとことステータス\">\n      </div>\n      <button class=\"btn-primary\" id=\"saveProfileBtn\" style=\"width:100%;\">保存する</button>\n      <button class=\"btn-secondary\" id=\"logoutBtn\" style=\"width:100%;margin-top:10px;\">ログアウト</button>\n      <div style=\"margin-top:18px;padding-top:16px;border-top:1px solid var(--bt-border);display:grid;gap:8px;\">\n        <div style=\"display:flex;align-items:center;justify-content:space-between;\">\n          <span style=\"font-size:13px;font-weight:600;\"><i class=\"fa-solid fa-moon\"></i> ダークモード</span>\n          <label class=\"switch\">\n            <input type=\"checkbox\" id=\"darkModeToggle\">\n            <span class=\"switch-slider\"></span>\n          </label>\n        </div>\n        <button class=\"btn-secondary\" id=\"requestNotifyBtn\" type=\"button\"><i class=\"fa-regular fa-bell\"></i> 通知を許可する</button>\n        <button class=\"btn-secondary\" id=\"deleteAccountBtn\" type=\"button\" style=\"color:var(--bt-danger);\"><i class=\"fa-solid fa-trash\"></i> アカウントを削除する</button>\n        <small style=\"color:var(--bt-text-light);\">アカウントを削除すると、ログイン情報が失われ再利用できなくなります。</small>\n      </div>\n    </div>\n  </section>\n\n  <!-- ============ Main panel (right column) ============ -->\n  <section class=\"main-panel\" id=\"mainPanel\">\n    <div class=\"empty-state\" id=\"emptyState\">\n      <svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M20.5 11a8.5 8.5 0 0 1-8.7 8.2 9 9 0 0 1-3-.5L4 20l1.3-4.1A7.9 7.9 0 0 1 3.5 11a8.5 8.5 0 0 1 17 0Z\"/></svg>\n      <p>トークを選択してください</p>\n    </div>\n    <div class=\"chat-room\" id=\"chatRoom\" style=\"display:none;\">\n      <header class=\"chat-header\">\n        <button class=\"round-btn back-btn\" id=\"backToListBtn\" aria-label=\"トーク一覧へ戻る\" style=\"display:none;\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m15 5-7 7 7 7\"/></svg><i class=\"fa-solid fa-arrow-left\"></i></button>\n        <img id=\"chatHeaderAvatar\" alt=\"\">\n        <div class=\"title\" id=\"chatHeaderTitle\"></div>\n        <div class=\"actions\">\n          <button id=\"voiceCallBtn\" title=\"音声通話\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M8 3.5 11 8l-2 2a14 14 0 0 0 5 5l2-2 4.5 3c1.5 1.3-1 5.4-3.8 4C10 18 6 14 4 7.3 2.6 4.5 6.7 2 8 3.5Z\"/></svg><i class=\"fa-solid fa-phone\"></i></button>\n          <button id=\"videoCallBtn\" title=\"ビデオ通話\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3\" y=\"6\" width=\"12\" height=\"12\" rx=\"2\"/><path d=\"m15 10 6-4v12l-6-4\"/></svg><i class=\"fa-solid fa-video\"></i></button>\n        </div>\n      </header>\n      <div class=\"messages\" id=\"messagesArea\"></div>\n      <div class=\"chat-input-bar\">\n        <button class=\"round-btn bn-sticker-input\" id=\"openStickerPickerBtn\" title=\"スタンプ\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3.5\" y=\"3.5\" width=\"17\" height=\"17\" rx=\"4\"/><path d=\"M8 12v.2M16 12v.2M8.7 15.2c1.8 2 4.8 2 6.6 0\"/></svg><i class=\"fa-solid fa-icons\"></i></button>\n        <div class=\"sticker-picker\" id=\"stickerPicker\"></div>\n        <button class=\"round-btn\" id=\"attachMediaBtn\" title=\"画像・動画を送る\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3.5\" y=\"4\" width=\"17\" height=\"16\" rx=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"1.6\"/><path d=\"m4 17 5-5 4 4 3-3 4 4\"/></svg><i class=\"fa-solid fa-image\"></i></button>\n        <input type=\"file\" id=\"mediaFileInput\" accept=\"image/*,video/*\" style=\"display:none;\">\n        <button class=\"round-btn\" id=\"attachFileBtn\" title=\"ファイルを送る\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M9 13.5 15.7 7a3 3 0 0 1 4 4.2l-8.3 8.2a5 5 0 1 1-7-7l8-8a2.8 2.8 0 0 1 4 4L8 17\"/></svg><i class=\"fa-solid fa-paperclip\"></i></button>\n        <input type=\"file\" id=\"genericFileInput\" style=\"display:none;\">\n        <textarea id=\"messageInput\" aria-label=\"メッセージを入力\" rows=\"1\" placeholder=\"メッセージを入力\"></textarea>\n        <button class=\"round-btn send\" id=\"sendMessageBtn\" title=\"送信\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m3 4 18 8-18 8 3.3-8L3 4Zm3.3 8H21\"/></svg><i class=\"fa-solid fa-paper-plane\"></i></button>\n      </div>\n    </div>\n  </section>\n<nav id=\"btXdock\" class=\"bn-tabbar\" aria-label=\"メインメニュー\"><button type=\"button\" class=\"nav-item active\" data-view=\"chats\" aria-label=\"トーク\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M20.5 11a8.5 8.5 0 0 1-8.7 8.2 9 9 0 0 1-3-.5L4 20l1.3-4.1A7.9 7.9 0 0 1 3.5 11a8.5 8.5 0 0 1 17 0Z\"/></svg><i class=\"fa-solid fa-comment\"></i>トーク</button><button type=\"button\" class=\"nav-item\" data-view=\"friends\" aria-label=\"友だち\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"9\" cy=\"8\" r=\"3.1\"/><path d=\"M2.5 20v-2.3a6.5 6.5 0 0 1 13 0V20M16 5.3a3.1 3.1 0 0 1 0 5.5m2 3a5.7 5.7 0 0 1 3.5 5.2V20\"/></svg><i class=\"fa-solid fa-user-group\"></i>友だち</button><button type=\"button\" class=\"nav-item\" data-view=\"stickers\" aria-label=\"スタンプ\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3.5\" y=\"3.5\" width=\"17\" height=\"17\" rx=\"4\"/><path d=\"M8 12v.2M16 12v.2M8.7 15.2c1.8 2 4.8 2 6.6 0\"/></svg><i class=\"fa-solid fa-icons\"></i>スタンプ</button><button type=\"button\" class=\"btx2-item\" id=\"btx2-voom\" aria-label=\"Voom\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3.5\" y=\"4\" width=\"17\" height=\"16\" rx=\"3\"/><path d=\"m10 8 6 4-6 4Z\"/></svg><i class=\"fa-solid fa-clapperboard\"></i></button><button type=\"button\" class=\"btx2-item\" id=\"btx2-settings\" aria-label=\"設定\"><svg class=\"bn-symbol\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M10 3h4l.6 2.4 2 .9 2.2-1.2 2.1 2.1-1.2 2.2.9 2L23 12l-.4 3-2.4.6-.9 2 1.2 2.2-2.1 2.1-2.2-1.2-2 .9L13.5 24\" transform=\"translate(-1 -1) scale(.95)\"/><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M8 4.5 5.5 6 4 9l.5 2.2-1 2.1L3 16l2.7 2 2.5-.5 2 1.3.7 2.2h2.5\"/></svg><i class=\"fa-solid fa-gear\"></i></button></nav>\n</div>\n\n";
const NATIVE_APP_STYLE = "/* BlueTalk native HTML layout — v3.101.0. Dark by default; blue accent.\n   All selectors are isolated to the actual app shell. No data or network code. */\nhtml{--bn-bg:#141414;--bn-chat:#191b1e;--bn-panel:#161616;--bn-raised:#242424;--bn-field:#2b2b2b;--bn-ink:#f4f4f5;--bn-secondary:#999ca3;--bn-line:#303236;--bn-selection:#242d3b;--bn-blue:#388bfa;--bn-me:#1967c9;--bn-other:#303238;--bn-glass:rgba(27,27,29,.94);--bn-left:clamp(286px,34vw,400px);--bn-tab:64px;color-scheme:dark}\nhtml[data-bt-theme=\"light\"]{--bn-bg:#fff;--bn-chat:#dae5f3;--bn-panel:#fff;--bn-raised:#f9f9fa;--bn-field:#f1f2f4;--bn-ink:#181a1d;--bn-secondary:#777c86;--bn-line:#e3e5e8;--bn-selection:#e5eefb;--bn-blue:#176fdd;--bn-me:#176fdd;--bn-other:#fff;--bn-glass:rgba(255,255,255,.93);color-scheme:light}\nhtml:has(#appShell.bt-native),html:has(#appShell.bt-native) body{height:100%;width:100%;margin:0!important;overflow:hidden!important;overscroll-behavior:none;background:var(--bn-bg)!important;color:var(--bn-ink)!important;font-family:-apple-system,BlinkMacSystemFont,\"Helvetica Neue\",\"Hiragino Sans\",Meiryo,sans-serif}\nhtml body #appShell.bt-native{\n  --bt-bg:var(--bn-bg);--bt-white:var(--bn-panel);--bt-text:var(--bn-ink);--bt-text-light:var(--bn-secondary);--bt-border:var(--bn-line);\n  display:grid!important;grid-template-columns:var(--bn-left) minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr) auto!important;\n  grid-template-areas:\"list chat\" \"tabs chat\"!important;\n  width:100%!important;max-width:100%!important;height:100vh!important;height:100dvh!important;min-height:0!important;\n  padding:0!important;gap:0!important;margin:0!important;border-radius:0!important;box-sizing:border-box;overflow:hidden!important;\n  background:var(--bn-bg)!important;color:var(--bn-ink)!important;\n}\nhtml body #appShell.bt-native > .nav-rail {display:none!important}\nhtml body #appShell.bt-native > .list-panel{\n  grid-area:list!important;position:relative!important;inset:auto!important;z-index:auto!important;\n  width:100%!important;max-width:none!important;height:100%!important;min-width:0!important;min-height:0!important;\n  flex-direction:column!important;overflow:hidden!important;margin:0!important;padding:0!important;\n  border:0!important;border-right:1px solid var(--bn-line)!important;border-radius:0!important;\n  background:var(--bn-panel)!important;color:var(--bn-ink)!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;\n}\nhtml body #appShell.bt-native > .list-panel:not([style*=\"display: none\"]):not([style*=\"display:none\"]){display:flex!important}\nhtml body #appShell.bt-native > .list-panel[style*=\"display: none\"],html body #appShell.bt-native > .list-panel[style*=\"display:none\"]{display:none!important}\nhtml body #appShell.bt-native > #mainPanel{\n  grid-area:chat!important;display:flex!important;position:relative!important;inset:auto!important;\n  width:100%!important;max-width:none!important;min-width:0!important;min-height:0!important;height:100%!important;\n  padding:0!important;margin:0!important;border:0!important;border-radius:0!important;background:var(--bn-chat)!important;\n  overflow:hidden!important;box-shadow:none!important;flex-direction:column!important\n}\nhtml body #appShell.bt-native .panel-header{height:65px;min-height:65px;flex:0 0 auto!important;padding:12px 16px 6px!important;margin:0!important;display:flex!important;justify-content:space-between!important;align-items:center!important;background:var(--bn-panel)!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}\nhtml body #appShell.bt-native .panel-header h2{font-size:23px!important;font-weight:750!important;line-height:1.25;letter-spacing:-.025em;margin:0!important;color:var(--bn-ink)!important}\nhtml body #appShell.bt-native .bn-header-actions{display:flex;align-items:center;gap:4px}\nhtml body #appShell.bt-native button.bn-icon,html body #appShell.bt-native .panel-header .icon-btn,html body #appShell.bt-native #btProfBtn{\n  display:inline-flex!important;justify-content:center!important;align-items:center!important;\n  width:42px!important;height:42px!important;min-width:42px!important;min-height:42px!important;padding:0!important;margin:0!important;\n  border:0!important;background:transparent!important;color:var(--bn-ink)!important;\n  border-radius:10px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;flex:0 0 auto!important\n}\nhtml body #appShell.bt-native button:active{opacity:.65;transform:none!important}\nhtml body #appShell.bt-native button:focus-visible,html body #appShell.bt-native input:focus-visible,html body #appShell.bt-native textarea:focus-visible{outline:2px solid var(--bn-blue)!important;outline-offset:-1px}\nhtml body #appShell.bt-native svg.bn-symbol{display:block;flex:none;width:23px;height:23px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}\nhtml body #appShell.bt-native svg.bn-symbol+i{display:none!important}\nhtml body #appShell.bt-native .bn-search{height:38px;flex:0 0 auto;margin:3px 14px 9px;display:flex;align-items:center;gap:9px;padding:0 12px;background:var(--bn-field);color:var(--bn-secondary);border-radius:8px}\nhtml body #appShell.bt-native .bn-search svg{width:18px;height:18px}\nhtml body #appShell.bt-native .bn-search input{flex:1;min-width:0;width:100%;height:100%;background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important;padding:0!important;outline:none!important;color:var(--bn-ink)!important;font-size:15px!important}\nhtml body #appShell.bt-native .bn-search input::placeholder{color:var(--bn-secondary)!important}\nhtml body #appShell.bt-native .bn-list-caption{height:30px;padding:0 17px;display:flex;align-items:center;gap:4px;color:var(--bn-secondary);font-size:12px;font-weight:600;flex-shrink:0}\nhtml body #appShell.bt-native .scroll-list {min-height:0!important;overflow-y:auto!important;overscroll-behavior:contain;padding:0 0 5px!important;scrollbar-width:thin;flex:1 1 auto!important}\nhtml body #appShell.bt-native #chatList {padding:0!important;min-height:0!important}\nhtml body #appShell.bt-native .chat-row,html body #appShell.bt-native .friend-row{position:relative!important;display:flex!important;align-items:center!important;gap:12px!important;margin:0!important;padding:10px 15px!important;min-height:71px;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;color:var(--bn-ink)!important;cursor:pointer}\nhtml body #appShell.bt-native .chat-row.bn-filtered{display:none!important}\nhtml body #appShell.bt-native .chat-row.active{background:var(--bn-selection)!important}\nhtml body #appShell.bt-native .chat-row:hover,html body #appShell.bt-native .friend-row:hover{background:var(--bn-raised)!important}\nhtml body #appShell.bt-native .chat-row img,html body #appShell.bt-native .friend-row img{width:49px!important;height:49px!important;object-fit:cover;border-radius:50%!important;flex:none;background:var(--bn-field)}\nhtml body #appShell.bt-native .chat-row .info,html body #appShell.bt-native .friend-row .info{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}\nhtml body #appShell.bt-native .chat-row .top{display:flex;justify-content:space-between;gap:8px;align-items:center;min-width:0}\nhtml body #appShell.bt-native .chat-row .name,html body #appShell.bt-native .friend-row .name{color:var(--bn-ink)!important;font-weight:650!important;font-size:15px!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}\nhtml body #appShell.bt-native .chat-row .time,html body #appShell.bt-native .chat-row .preview,html body #appShell.bt-native .friend-row .status{color:var(--bn-secondary)!important;font-size:12px!important;line-height:1.4}\nhtml body #appShell.bt-native .chat-row .time{flex-shrink:0;font-size:11px!important}\nhtml body #appShell.bt-native .chat-row .preview{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px!important}\nhtml body #appShell.bt-native #btXdock {\n  grid-area:tabs!important;position:relative!important;inset:auto!important;transform:none!important;z-index:5!important;\n  width:100%!important;max-width:100%!important;height:auto!important;min-height:var(--bn-tab);box-sizing:border-box!important;\n  display:flex!important;flex-direction:row!important;justify-content:space-evenly!important;align-items:center!important;gap:0!important;overflow-x:auto!important;\n  padding:4px 4px calc(4px + env(safe-area-inset-bottom))!important;margin:0!important;border-radius:0!important;\n  border:0!important;border-top:1px solid var(--bn-line)!important;border-right:1px solid var(--bn-line)!important;\n  background:var(--bn-glass)!important;color:var(--bn-secondary)!important;\n  box-shadow:inset 0 1px 0 rgba(255,255,255,.035)!important;backdrop-filter:blur(18px) saturate(150%)!important;-webkit-backdrop-filter:blur(18px) saturate(150%)!important;\n  scrollbar-width:none\n}\n/* The legacy overlay flag is not a native dock visibility control. */\nhtml body #appShell.bt-native #btXdock>*{\n  position:static!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:3px!important;flex:1 0 44px!important;\n  width:auto!important;min-width:44px!important;max-width:none!important;height:53px!important;padding:3px 1px!important;margin:0!important;\n  border:0!important;border-radius:0!important;background:transparent!important;color:var(--bn-secondary)!important;\n  font-size:0!important;line-height:1!important;letter-spacing:0!important;box-shadow:none!important;outline:none!important;transform:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important\n}\nhtml body #appShell.bt-native #btXdock>* i,html body #appShell.bt-native #btXdock>* svg{font-size:22px!important;width:24px!important;height:24px!important;color:currentColor!important}\nhtml body #appShell.bt-native #btXdock>*::after{display:block!important;font-size:10px!important;font-weight:600!important;color:currentColor!important;line-height:1.2!important;content:attr(aria-label)}\nhtml body #appShell.bt-native #btXdock>[data-view=\"friends\"]::after,html body #appShell.bt-native #btXdock>#btx2-friends::after{content:\"友だち\"}\nhtml body #appShell.bt-native #btXdock>[data-view=\"chats\"]::after,html body #appShell.bt-native #btXdock>#btx2-chats::after{content:\"トーク\"}\nhtml body #appShell.bt-native #btXdock>[data-view=\"stickers\"]::after,html body #appShell.bt-native #btXdock>#btx2-stickers::after{content:\"スタンプ\"}\nhtml body #appShell.bt-native #btXdock>#btx2-voom::after,html body #appShell.bt-native #btXdock>#btx-nav-voom::after{content:\"Voom\"}\nhtml body #appShell.bt-native #btXdock>#btx2-settings::after{content:\"設定\"}\nhtml body #appShell.bt-native #btXdock>#btx-nav-admin::after{content:\"管理\"}\nhtml body #appShell.bt-native #btXdock>.active,html body #appShell.bt-native #btXdock>.on{color:var(--bn-blue)!important;background:transparent!important;border:0!important;box-shadow:none!important}\nhtml body #appShell.bt-native #chatRoom{width:100%!important;max-width:100%!important;height:100%!important;min-height:0!important;flex-direction:column!important;padding:0!important;margin:0!important;background:var(--bn-chat)!important;border-radius:0!important}\nhtml body #appShell.bt-native #emptyState{flex:1;align-items:center;justify-content:center;gap:12px;color:var(--bn-secondary)!important;font-size:14px}\nhtml body #appShell.bt-native #emptyState svg{width:48px;height:48px;stroke-width:1.4;opacity:.65}\nhtml body #appShell.bt-native .chat-header{display:flex!important;align-items:center!important;gap:9px!important;min-height:61px!important;height:61px!important;flex:0 0 auto!important;padding:6px 14px!important;margin:0!important;background:var(--bn-glass)!important;border:0!important;border-bottom:1px solid var(--bn-line)!important;border-radius:0!important;box-shadow:none!important;color:var(--bn-ink)!important;backdrop-filter:blur(16px)!important;-webkit-backdrop-filter:blur(16px)!important}\nhtml body #appShell.bt-native .chat-header img{width:32px!important;height:32px!important;border-radius:50%!important;object-fit:cover}\nhtml body #appShell.bt-native .chat-header .title{font-size:17px!important;font-weight:700!important;line-height:1.2;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--bn-ink)!important}\nhtml body #appShell.bt-native .chat-header .actions{display:flex!important;align-items:center!important;gap:2px!important;flex:0 0 auto!important}\nhtml body #appShell.bt-native .chat-header .actions button,html body #appShell.bt-native .chat-header .back-btn{\n  display:flex!important;align-items:center!important;justify-content:center!important;min-width:38px!important;width:38px!important;height:42px!important;padding:0!important;margin:0!important;color:var(--bn-ink)!important;\n  border:0!important;border-radius:8px!important;background:transparent!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;flex:0 0 auto\n}\nhtml body #appShell.bt-native #backToListBtn{display:none!important}\nhtml body #appShell.bt-native #messagesArea{min-height:0!important;flex:1 1 auto!important;overflow:auto!important;overscroll-behavior-y:contain;gap:8px!important;padding:16px 18px!important;margin:0!important;background:var(--bn-chat)!important}\nhtml body #appShell.bt-native .msg-row{max-width:min(85%,560px)!important;gap:5px!important;margin:2px 0!important}\nhtml body #appShell.bt-native .msg-row.me{align-self:flex-end}\nhtml body #appShell.bt-native .msg-bubble{max-width:100%!important;background:var(--bn-other)!important;color:var(--bn-ink)!important;padding:10px 12px!important;font-size:15px!important;line-height:1.5!important;border:0!important;border-radius:17px 17px 17px 5px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;word-break:break-word}\nhtml body #appShell.bt-native .msg-row.me .msg-bubble{background:var(--bn-me)!important;color:#fff!important;border-radius:17px 17px 5px 17px!important}\nhtml body #appShell.bt-native .msg-meta,html body #appShell.bt-native .msg-time{color:var(--bn-secondary)!important;font-size:10px!important}\nhtml body #appShell.bt-native .chat-input-bar{\n  display:flex!important;align-items:center!important;gap:6px!important;position:relative!important;flex:0 0 auto!important;min-height:61px!important;\n  margin:0!important;padding:8px 10px calc(8px + env(safe-area-inset-bottom))!important;\n  color:var(--bn-ink)!important;background:var(--bn-glass)!important;border:0!important;border-top:1px solid var(--bn-line)!important;border-radius:0!important;box-shadow:none!important;backdrop-filter:blur(16px)!important;-webkit-backdrop-filter:blur(16px)!important\n}\nhtml body #appShell.bt-native .chat-input-bar textarea{flex:1 1 0!important;min-width:0!important;min-height:42px!important;max-height:120px!important;resize:none;background:var(--bn-field)!important;color:var(--bn-ink)!important;border:0!important;box-shadow:none!important;border-radius:21px!important;padding:10px 14px!important;font-size:16px!important;line-height:1.3!important}\nhtml body #appShell.bt-native .chat-input-bar textarea::placeholder{color:var(--bn-secondary)!important}\nhtml body #appShell.bt-native .chat-input-bar .round-btn{display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 38px!important;width:38px!important;min-width:38px!important;height:42px!important;min-height:42px!important;padding:0!important;margin:0!important;\n  background:transparent!important;color:var(--bn-ink)!important;border:0!important;border-radius:8px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}\nhtml body #appShell.bt-native .chat-input-bar .round-btn.send{color:var(--bn-blue)!important}\nhtml body #appShell.bt-native .chat-input-bar .round-btn.send:disabled{opacity:.4!important}\nhtml body #appShell.bt-native .bn-sticker-input svg{width:22px;height:22px}\nhtml body #appShell.bt-native #stickerPicker{max-width:calc(100% - 20px)!important;max-height:45dvh!important;bottom:calc(56px + env(safe-area-inset-bottom))!important;z-index:90!important}\nhtml body #appShell.bt-native #profileView,html body #appShell.bt-native #stickersView{overflow-y:auto!important;padding:16px!important}\nhtml body #appShell.bt-native #profileView .profile-card{max-width:none!important;width:100%!important;margin:8px 0!important;background:var(--bn-raised)!important;color:var(--bn-ink)!important}\nhtml body #appShell.bt-native #btx-keep-btn{flex:0 0 auto!important;background:transparent!important;color:var(--bn-blue)!important;border:0!important;border-radius:0!important;box-shadow:none!important;margin:0!important;padding:8px 16px!important;text-align:left!important}\nhtml body:has(#appShell.bt-native):not(:has(#btxSetOv)) #btBackBtn {display:none!important}\n@media (max-width:767px){\n html body #appShell.bt-native{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr) auto!important;grid-template-areas:\"list\" \"tabs\"!important}\n html body #appShell.bt-native>.list-panel,html body #appShell.bt-native>#btXdock{border-right:0!important}\n html body #appShell.bt-native>#mainPanel{display:none!important;grid-area:1 / 1 / 3 / 2!important}\n html body #appShell.bt-native.chat-open{grid-template-rows:minmax(0,1fr)!important;grid-template-areas:\"chat\"!important}\n html body #appShell.bt-native.chat-open>.list-panel:not([style*=\"display: none\"]):not([style*=\"display:none\"]),html body #appShell.bt-native.chat-open>#btXdock{display:none!important}\n html body #appShell.bt-native.chat-open>#mainPanel{display:flex!important;grid-area:chat!important}\n html body #appShell.bt-native #backToListBtn{display:flex!important}\n html body #appShell.bt-native .chat-header{height:calc(53px + env(safe-area-inset-top))!important;min-height:calc(53px + env(safe-area-inset-top))!important;padding:calc(4px + env(safe-area-inset-top)) 6px 4px!important;gap:5px!important}\n html body #appShell.bt-native .chat-header .actions button{width:32px!important;min-width:32px!important}\n html body #appShell.bt-native .chat-header img{display:none!important}\n html body #appShell.bt-native .panel-header{height:calc(65px + env(safe-area-inset-top));min-height:calc(65px + env(safe-area-inset-top));padding-top:calc(12px + env(safe-area-inset-top))!important}\n html body #appShell.bt-native .chat-input-bar{gap:4px!important;padding:7px 6px calc(7px + env(safe-area-inset-bottom))!important}\n html body #appShell.bt-native .chat-input-bar .round-btn{width:34px!important;min-width:34px!important;flex-basis:34px!important}\n html body #appShell.bt-native #messagesArea{padding:12px 10px!important}\n}\n@media(max-width:360px){html body #appShell.bt-native .chat-input-bar .round-btn{width:30px!important;min-width:30px!important;flex-basis:30px!important}}\n@media(prefers-reduced-transparency:reduce){html body #appShell.bt-native #btXdock,html body #appShell.bt-native .chat-header,html body #appShell.bt-native .chat-input-bar{background:var(--bn-panel)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}\n\nhtml body #appShell.bt-native #chatsView>.panel-header{order:0}\nhtml body #appShell.bt-native #chatsView>.bn-search{order:1}\nhtml body #appShell.bt-native #chatsView>.bn-list-caption{order:2}\nhtml body #appShell.bt-native #chatsView>#btx-keep-btn{order:3}\nhtml body #appShell.bt-native #chatsView>#bnNoMatches{order:4}\nhtml body #appShell.bt-native #chatsView>#chatList{order:5}\n\n/* v3.101.1 — a continuous Liquid Glass material system, not just a header.\n   The underlying split/single-pane layout and feature DOM remain unchanged. */\nhtml {\n  --lg-wall:radial-gradient(ellipse at 9% 7%,rgba(50,113,224,.54) 0%,transparent 43%),radial-gradient(ellipse at 92% 88%,rgba(24,125,180,.47) 0%,transparent 49%),radial-gradient(ellipse at 68% 3%,rgba(75,80,183,.28) 0%,transparent 42%),linear-gradient(145deg,#08111f 0%,#101c30 51%,#0c1829 100%);\n  --lg-base:rgba(15,25,43,.47);--lg-deep:rgba(10,18,33,.36);\n  --lg-surface:rgba(30,46,69,.56);--lg-mid:rgba(35,55,81,.58);\n  --lg-active:rgba(57,126,225,.31);--lg-edge:rgba(170,209,255,.23);\n  --lg-edge-soft:rgba(170,209,255,.13);--lg-highlight:rgba(232,245,255,.33);\n  --lg-glint:rgba(244,250,255,.12);--lg-shadow:rgba(0,4,15,.34);\n  --lg-muted:#b4c4d9;--lg-ink:#f4f8ff;--lg-blue:#79b5ff;\n  --lg-field:rgba(15,27,45,.51);--lg-me:rgba(37,112,219,.72);\n  --lg-radius:20px;--lg-blur:blur(26px) saturate(155%);\n}\nhtml[data-bt-theme=\"light\"] {\n  --lg-wall:radial-gradient(ellipse at 10% 5%,rgba(114,176,255,.58),transparent 49%),radial-gradient(ellipse at 90% 90%,rgba(104,193,227,.52),transparent 49%),linear-gradient(145deg,#e8f1ff,#d7e6f8 60%,#eff5fc);\n  --lg-base:rgba(243,249,255,.52);--lg-deep:rgba(232,242,255,.31);\n  --lg-surface:rgba(250,253,255,.68);--lg-mid:rgba(247,251,255,.62);\n  --lg-active:rgba(61,136,242,.19);--lg-edge:rgba(255,255,255,.88);\n  --lg-edge-soft:rgba(68,111,165,.16);--lg-highlight:rgba(255,255,255,.98);\n  --lg-glint:rgba(255,255,255,.57);--lg-shadow:rgba(46,79,134,.16);\n  --lg-muted:#526a87;--lg-ink:#132841;--lg-blue:#1468cf;\n  --lg-field:rgba(246,251,255,.65);--lg-me:rgba(27,110,220,.83)\n}\n/* One shared backdrop is visible through every material layer. The same\n   palette is used by lists, chat, controls, and native/popover dialogs. */\nhtml:has(#appShell.bt-native),html:has(#appShell.bt-native) body{background:var(--lg-wall)!important;color:var(--lg-ink)!important}\nhtml body #appShell.bt-native{\n --bn-ink:var(--lg-ink);--bn-secondary:var(--lg-muted);--bn-blue:var(--lg-blue);\n --bn-line:var(--lg-edge-soft);--bn-panel:var(--lg-base);--bn-chat:var(--lg-deep);--bn-glass:var(--lg-surface);\n --bt-bg:var(--lg-deep);--bt-white:var(--lg-surface);--bt-text:var(--lg-ink);--bt-text-light:var(--lg-muted);--bt-border:var(--lg-edge-soft);\n background:var(--lg-wall)!important;color:var(--lg-ink)!important\n}\n/* Glass panes are restrained and full-height in the existing LINE structure. */\nhtml body #appShell.bt-native>.list-panel{\n background:linear-gradient(155deg,var(--lg-glint),transparent 34%),var(--lg-base)!important;\n border-right:1px solid var(--lg-edge-soft)!important;\n box-shadow:inset 0 1px 0 var(--lg-highlight),inset -1px 0 0 var(--lg-edge-soft)!important;\n -webkit-backdrop-filter:blur(14px) saturate(140%)!important;backdrop-filter:blur(14px) saturate(140%)!important\n}\nhtml body #appShell.bt-native>#mainPanel{\n background:var(--lg-deep)!important;box-shadow:inset 1px 0 0 var(--lg-glint)!important\n}\nhtml body #appShell.bt-native #chatRoom,html body #appShell.bt-native #messagesArea{background:transparent!important}\nhtml body #appShell.bt-native .panel-header{\n background:transparent!important;color:var(--lg-ink)!important;box-shadow:none!important;border:0!important\n}\n/* Refined glass tiles, with readable content and an intentional selected state.\n   No per-row blur: the list's backing surface already supplies the blur. */\nhtml body #appShell.bt-native .chat-row,html body #appShell.bt-native .friend-row{\n margin:3px 9px!important;padding:9px 12px!important;min-height:71px;\n border-radius:17px!important;border:1px solid var(--lg-edge-soft)!important;\n background:linear-gradient(150deg,var(--lg-glint),transparent 55%),var(--lg-base)!important;\n box-shadow:inset 0 1px 0 var(--lg-glint)!important;\n}\nhtml body #appShell.bt-native .chat-row:hover,html body #appShell.bt-native .friend-row:hover{\n background:linear-gradient(155deg,var(--lg-glint),transparent 40%),var(--lg-mid)!important;border-color:var(--lg-edge)!important\n}\nhtml body #appShell.bt-native .chat-row.active,html body #appShell.bt-native .chat-row.active:hover{\n background:linear-gradient(145deg,var(--lg-glint),transparent 50%),var(--lg-active)!important;\n border-color:var(--lg-highlight)!important;box-shadow:inset 0 1px 1px var(--lg-highlight),0 4px 10px var(--lg-shadow)!important\n}\nhtml body #appShell.bt-native .chat-row img,html body #appShell.bt-native .friend-row img{\n border:1px solid var(--lg-edge)!important;box-shadow:0 2px 8px var(--lg-shadow)!important\n}\nhtml body #appShell.bt-native .bn-search,html body #appShell.bt-native .search-box{\n background:linear-gradient(165deg,var(--lg-glint),transparent 45%),var(--lg-field)!important;\n border:1px solid var(--lg-edge)!important;border-radius:15px!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight),0 3px 10px var(--lg-shadow)!important\n}\nhtml body #appShell.bt-native .search-box input{\n background:transparent!important;color:var(--lg-ink)!important;border:0!important;box-shadow:none!important\n}\n/* Main navigation, toolbar and input are suspended glass on top of the material. */\nhtml body #appShell.bt-native>#btXdock {\n background:linear-gradient(160deg,var(--lg-glint),transparent 50%),var(--lg-surface)!important;\n border:1px solid var(--lg-edge)!important;border-radius:30px!important;\n margin:0 9px calc(8px + env(safe-area-inset-bottom))!important;\n width:calc(100% - 18px)!important;max-width:calc(100% - 18px)!important;\n padding:4px!important;min-height:59px!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight),0 8px 24px var(--lg-shadow)!important;\n -webkit-backdrop-filter:var(--lg-blur)!important;backdrop-filter:var(--lg-blur)!important\n}\nhtml body #appShell.bt-native #btXdock>*{border-radius:24px!important;height:50px!important}\nhtml body #appShell.bt-native #btXdock>.active,html body #appShell.bt-native #btXdock>.on{\n background:linear-gradient(160deg,var(--lg-glint),transparent 55%),var(--lg-active)!important;\n border:1px solid var(--lg-edge)!important;color:var(--lg-blue)!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight)!important\n}\nhtml body #appShell.bt-native .chat-header,html body #appShell.bt-native .chat-input-bar{\n background:linear-gradient(155deg,var(--lg-glint),transparent 44%),var(--lg-surface)!important;\n margin:8px 10px 0!important;border:1px solid var(--lg-edge)!important;border-radius:23px!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight),0 6px 22px var(--lg-shadow)!important;\n -webkit-backdrop-filter:var(--lg-blur)!important;backdrop-filter:var(--lg-blur)!important;\n}\nhtml body #appShell.bt-native .chat-input-bar{\n margin:0 10px calc(8px + env(safe-area-inset-bottom))!important;padding:7px 9px!important;\n min-height:59px!important\n}\nhtml body #appShell.bt-native .chat-input-bar textarea{\n background:linear-gradient(165deg,var(--lg-glint),transparent 48%),var(--lg-field)!important;border:1px solid var(--lg-edge-soft)!important;\n box-shadow:inset 0 1px 2px var(--lg-shadow)!important;border-radius:20px!important;color:var(--lg-ink)!important\n}\nhtml body #appShell.bt-native .panel-header .icon-btn,html body #appShell.bt-native #btProfBtn,html body #appShell.bt-native .chat-header .actions button,html body #appShell.bt-native .chat-header .back-btn,html body #appShell.bt-native .chat-input-bar .round-btn{\n background:linear-gradient(155deg,var(--lg-glint),transparent 48%),var(--lg-mid)!important;\n border:1px solid var(--lg-edge-soft)!important;border-radius:50%!important;\n box-shadow:inset 0 1px 0 var(--lg-highlight)!important;color:var(--lg-ink)!important\n}\nhtml body #appShell.bt-native .chat-input-bar .round-btn.send{\n color:#fff!important;background:linear-gradient(160deg,#77b9ff,#216cda 42%,#1453b8)!important;border-color:var(--lg-highlight)!important;box-shadow:inset 0 1px 1px #ffffff80,0 4px 10px var(--lg-shadow)!important\n}\n/* Message bubbles are translucent, with a rim and highlights rather than\n   costly independent backdrop filters on dozens of scrolling messages. */\nhtml body #appShell.bt-native .msg-bubble{\n background:linear-gradient(150deg,var(--lg-glint),transparent 48%),var(--lg-surface)!important;\n color:var(--lg-ink)!important;border:1px solid var(--lg-edge)!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight),0 3px 11px var(--lg-shadow)!important\n}\nhtml body #appShell.bt-native .msg-row.me .msg-bubble{\n background:linear-gradient(150deg,rgba(182,222,255,.25),transparent 58%),var(--lg-me)!important;\n color:#fff!important;border:1px solid rgba(189,222,255,.32)!important\n}\nhtml body #appShell.bt-native .msg-file,html body #appShell.bt-native .msg-call-log,html body #appShell.bt-native .msg-media,html body #appShell.bt-native .profile-card,html body #appShell.bt-native .add-sticker-card,html body #appShell.bt-native .sticker-card,html body #appShell.bt-native #stickerPicker,html body #appShell.bt-native .sticker-item{\n background:linear-gradient(155deg,var(--lg-glint),transparent 42%),var(--lg-surface)!important;\n color:var(--lg-ink)!important;border:1px solid var(--lg-edge)!important;border-radius:18px!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight),0 6px 20px var(--lg-shadow)!important\n}\nhtml body #appShell.bt-native .profile-card input,html body #appShell.bt-native .add-sticker-card input,html body #appShell.bt-native .profile-card textarea{\n background:var(--lg-field)!important;color:var(--lg-ink)!important;border:1px solid var(--lg-edge)!important;border-radius:13px!important\n}\nhtml body #appShell.bt-native .btn-secondary,html body #appShell.bt-native .mini-btn{\n background:linear-gradient(155deg,var(--lg-glint),transparent 45%),var(--lg-mid)!important;color:var(--lg-ink)!important;border:1px solid var(--lg-edge)!important;border-radius:14px!important;\n box-shadow:inset 0 1px 0 var(--lg-highlight)!important\n}\nhtml body #appShell.bt-native .btn-primary{\n background:linear-gradient(155deg,#79b8ff,#2479e8 53%,#165bbf)!important;color:#fff!important;border:1px solid rgba(255,255,255,.3)!important;border-radius:14px!important;\n box-shadow:inset 0 1px 1px #ffffff70,0 4px 14px var(--lg-shadow)!important\n}\n/* Dialogs, settings and other views live outside appShell in the existing\n   application. Keep their placement, z-order and event handlers untouched. */\nhtml:has(#appShell.bt-native) .modal-box,html:has(#appShell.bt-native) .btx-modal,html:has(#appShell.bt-native) .btx-confirm-box,html:has(#appShell.bt-native) .btx-unsend-box,html:has(#appShell.bt-native) .btx-sheet-inner,html:has(#appShell.bt-native) .btx-csheet-inner,html:has(#appShell.bt-native) .btx-cmt-inner,html:has(#appShell.bt-native) .incoming-call-toast,html:has(#appShell.bt-native) .call-controls,html:has(#appShell.bt-native) #btxSetOv .btx-set-card,html:has(#appShell.bt-native) #btxSetOv .btx-set-row,html:has(#appShell.bt-native) .bt-look-card{\n background:linear-gradient(155deg,var(--lg-glint),transparent 45%),var(--lg-surface)!important;color:var(--lg-ink)!important;\n border:1px solid var(--lg-edge)!important;border-radius:24px!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight),0 12px 40px var(--lg-shadow)!important;\n -webkit-backdrop-filter:var(--lg-blur)!important;backdrop-filter:var(--lg-blur)!important\n}\nhtml:has(#appShell.bt-native) .modal-backdrop.show{background:rgba(4,10,23,.48)!important;-webkit-backdrop-filter:blur(9px)!important;backdrop-filter:blur(9px)!important}\nhtml:has(#appShell.bt-native) #btxSetOv{background:var(--lg-wall)!important;color:var(--lg-ink)!important}\nhtml:has(#appShell.bt-native) #btxSetOv h3,html:has(#appShell.bt-native) #btxSetOv .btx-set-t{color:var(--lg-ink)!important}\nhtml:has(#appShell.bt-native) #btxSetOv .btx-set-d{color:var(--lg-muted)!important}\n@media(max-width:767px){\n html body #appShell.bt-native>#btXdock{margin:0 9px calc(8px + env(safe-area-inset-bottom))!important}\n html body #appShell.bt-native .chat-header{margin:6px 6px 0!important}\n html body #appShell.bt-native .chat-input-bar{margin:0 6px calc(6px + env(safe-area-inset-bottom))!important;padding:5px 6px!important;gap:4px!important}\n html body #appShell.bt-native .chat-row,html body #appShell.bt-native .friend-row{margin:3px 8px!important}\n html body #appShell.bt-native #messagesArea{padding:13px 10px!important}\n}\n@media(prefers-reduced-transparency:reduce){\n html body #appShell.bt-native>.list-panel,html body #appShell.bt-native .chat-header,html body #appShell.bt-native .chat-input-bar,html body #appShell.bt-native>#btXdock,html:has(#appShell.bt-native) .modal-box{\n   background:var(--bn-raised)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important\n }\n}\n\n/* The secondary views share the same material; video elements keep their own background. */\nhtml body #appShell.bt-native #profileView .profile-card,\nhtml body #appShell.bt-native #stickersView .add-sticker-card,\nhtml:has(#appShell.bt-native) #btxSetOv .btx-set-sec{\n background:linear-gradient(155deg,var(--lg-glint),transparent 45%),var(--lg-surface)!important;\n color:var(--lg-ink)!important;border:1px solid var(--lg-edge)!important;border-radius:22px!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight),0 6px 22px var(--lg-shadow)!important\n}\nhtml:has(#appShell.bt-native) .btx-voom{background:var(--lg-wall)!important;color:var(--lg-ink)!important}\nhtml:has(#appShell.bt-native) .btx-voom-head,\nhtml:has(#appShell.bt-native) .btx-voom-sheet{\n background:linear-gradient(155deg,var(--lg-glint),transparent 50%),var(--lg-surface)!important;\n color:var(--lg-ink)!important;border:1px solid var(--lg-edge)!important;\n box-shadow:inset 0 1px 1px var(--lg-highlight),0 6px 24px var(--lg-shadow)!important;\n backdrop-filter:var(--lg-blur)!important;-webkit-backdrop-filter:var(--lg-blur)!important\n}\nhtml:has(#appShell.bt-native) .modal-box input,html:has(#appShell.bt-native) .modal-box textarea{\n background:var(--lg-field)!important;color:var(--lg-ink)!important;border:1px solid var(--lg-edge)!important;border-radius:14px!important;\n box-shadow:inset 0 1px 2px var(--lg-shadow)!important\n}\n\n/* v3.102.0 — reserve and anchor the native navigation independently of auto\n   grid sizing / legacy overlay state (including iPad embedded WebViews). */\nhtml body #appShell.bt-native{\n  position:relative!important;\n  grid-template-rows:minmax(0,1fr) calc(68px + env(safe-area-inset-bottom))!important;\n}\nhtml body #appShell.bt-native>nav#btXdock.bn-tabbar{\n  grid-area:auto!important;position:absolute!important;\n  inset:auto auto calc(8px + env(safe-area-inset-bottom)) 9px!important;\n  width:calc(var(--bn-left) - 18px)!important;\n  max-width:calc(var(--bn-left) - 18px)!important;\n  height:60px!important;min-height:60px!important;max-height:60px!important;\n  margin:0!important;transform:none!important;display:flex!important;\n  opacity:1!important;visibility:visible!important;pointer-events:auto!important;\n  z-index:12!important;\n}\n@media(max-width:767px){\n  html body #appShell.bt-native:not(.chat-open)>nav#btXdock.bn-tabbar{\n    width:calc(100% - 18px)!important;max-width:calc(100% - 18px)!important;\n  }\n  html body #appShell.bt-native.chat-open{\n    grid-template-rows:minmax(0,1fr)!important\n  }\n  html body #appShell.bt-native.chat-open>nav#btXdock.bn-tabbar{\n    display:none!important\n  }\n}\n\nhtml body #appShell.bt-native #btXdock>[data-requests]{position:relative!important}\nhtml body #appShell.bt-native #btXdock>[data-requests]::before{\n  content:attr(data-requests)!important;position:absolute!important;display:block!important;\n  top:0!important;left:calc(50% + 5px)!important;min-width:18px!important;height:18px!important;\n  padding:0 4px!important;box-sizing:border-box!important;background:#ff3b30!important;\n  color:white!important;border-radius:12px!important;font:700 12px/18px -apple-system,sans-serif!important;\n  text-align:center!important;z-index:3!important;pointer-events:none!important\n}\n#btRequests:not([hidden]){margin:4px 12px;padding:12px;background:rgba(50,133,255,.14);border-radius:16px;font-size:14px;max-height:32vh;overflow:auto;flex:none}\n#btRequests>div{display:flex;align-items:center;gap:6px;margin-top:8px}\n#btRequests span{flex:1;overflow-wrap:anywhere}\n#btRequests button,#btMembersList .mini-btn{background:#1473e6;color:white;border-radius:16px;border:0;padding:9px 12px}\n#btRequests button:last-child{background:#555e70}\n#btMembersList .mini-btn{display:block;margin:6px 0;width:100%;white-space:normal}\n";
const NATIVE_APP_INTERACTION = "/* UI-only: filter the conversations already rendered locally, never access an API. */\n(function(){\n  var root=document.getElementById('appShell');\n  if(!root||!root.classList.contains('bt-native'))return;\n  var field=document.getElementById('bnSearch'),list=document.getElementById('chatList');\n  if(!field||!list)return;\n  var empty=document.getElementById('bnNoMatches');\n  function filter(){\n    var query=field.value.trim().toLocaleLowerCase(),shown=0;\n    list.querySelectorAll('.chat-row').forEach(function(row){\n      var name=row.querySelector('.name');\n      var match=!query||!!name&&name.textContent.toLocaleLowerCase().indexOf(query)>=0;\n      row.classList.toggle('bn-filtered',!match);\n      if(match)shown++;\n    });\n    if(empty)empty.hidden=!query||shown>0;\n  }\n  field.addEventListener('input',filter);\n  var observer=new MutationObserver(filter);\n  observer.observe(list,{childList:true,subtree:true,characterData:true});\n  filter();\n})();\n";
const _btOrigFetch = worker_default2.fetch.bind(worker_default2);
worker_default2.fetch = async (request, env, ctx) => {
  const resp = await _btOrigFetch(request, env, ctx);
  try {
    const origin = request.headers.get("Origin") || "";
    const allowed = /^https:\/\/(bluetalk|bluechat[a-z0-9-]*)\.by-youhei\.workers\.dev$/.test(origin) || origin === "https://bluetalk.pages.dev" ? origin : "https://bluetalk.by-youhei.workers.dev";
    const h = resp.headers;
    h.set("Access-Control-Allow-Origin", allowed);
    h.set("X-Content-Type-Options", "nosniff");
    h.set("Referrer-Policy", "same-origin");
    const ct = h.get("content-type") || "";
    if (ct.indexOf("text/html") !== -1) {
      h.set("Content-Security-Policy", "frame-ancestors 'self'");
      h.set("X-Frame-Options", "SAMEORIGIN");
      // Only augment the existing app page; no authentication or data logic.
      const path = new URL(request.url).pathname;
      if (path === "/app.html" && resp.status === 200) {
        const html = await resp.clone().text();
        const end = html.toLowerCase().lastIndexOf("</body>");
        if (end >= 0 && html.includes('id="appShell"') && !html.includes('data-bt-native="3.102.0"')) {
          // Replace the actual server-rendered HTML shell before any client code runs.
          const shellStart = html.indexOf('<div class="app-shell" id="appShell">');
          const shellEnd = html.indexOf('<!-- Incoming call toast -->', shellStart);
          if (shellStart >= 0 && shellEnd > shellStart) {
            let rebuilt = html.slice(0, shellStart) + NATIVE_APP_SHELL + html.slice(shellEnd);
            // CALL_SCRIPT owns the controls and the incoming call poll.
            rebuilt = rebuilt.replace('<script src="js/call.js"></script>', '');
            // The new HTML owns the dock; remove the original duplicate markup only.
            const nativeDock = rebuilt.indexOf('<nav id="btXdock"');
            const duplicateDock = rebuilt.indexOf('<nav id="btXdock"', nativeDock + 1);
            if (duplicateDock >= 0) {
              const dockEnd = rebuilt.indexOf("</nav>", duplicateDock);
              if (dockEnd > duplicateDock) rebuilt = rebuilt.slice(0, duplicateDock) + rebuilt.slice(dockEnd + 6);
            }
            // Remove only the legacy layout skin; keep old feature scripts and modal styles.
            rebuilt = rebuilt.replace(/<style id="btUiCss">[\s\S]*?<\/style>/gi, "");
            const last = rebuilt.toLowerCase().lastIndexOf("</body>");
            if (last >= 0) {
              rebuilt = rebuilt.slice(0,last) + '<style id="btNativeStyle">' + NATIVE_APP_STYLE + '</style><script id="btNativeInteraction">' + NATIVE_APP_INTERACTION + '</script>' + rebuilt.slice(last);
              const headers = new Headers(h);
              headers.delete("content-length");
              headers.delete("content-encoding");
              headers.set("X-BlueTalk-UI", "3.102.0");
              return new Response(rebuilt, { status: resp.status, statusText: resp.statusText, headers });
            }
          }
        }
      }
    }
    return resp;
  } catch (e) {
    return resp;
  }
};
export {
  worker_default2 as default
};
//# sourceMappingURL=worker.js.map
/* ==========================================================================
   ZapNick Universal Engine (app.js) — v6.5.0 (GitHub Pages + Android APK)
   E2EE (ECDH P-256 + AES-GCM 256) • Sessão Única • Admin • VIP • Radar • LoRa
   ========================================================================== */
(function () {
  "use strict";

  const APP_VERSION = "6.5.0";
  const STORAGE_KEY = "zapnick_v8";
  const ADMIN_FLAG_KEY = "zapnick_admin_on";
  const ADMIN_PASS_KEY = "zapnick_admin_pass";
  const VIP_CFG_KEY = "zapnick_vip_cfg";
  const VIP_REQ_KEY = "zapnick_vip_reqs";
  const VIP_USED_KEY = "zapnick_vip_used_codes";
  const E2E_ID_KEY = "zapnick_e2e_identity_v1";
  const E2E_PEERS_KEY = "zapnick_e2e_peers_v1";
  const E2E_ROOM_PASS_KEY = "zapnick_e2e_room_pass_v1";
  const E2E_AIR_PASS_KEY = "zapnick_e2e_air_pass_v1";
  const DEVICE_ID_KEY = "zapnick_device_id_v1";
  const SESSION_ID_KEY = "zapnick_session_id_v1";
  const KICKED_NICK_KEY = "zapnick_session_kicked_nick";
  const KICKED_INFO_KEY = "zapnick_session_kicked_info";

  const DEFAULT_ADMIN_PASS = "2026";
  const VIP_SALT = "ZN_VIP_2026_BR";
  const E2E_PEPPER = "ZapNick-E2EE-256-v1";
  const DAY_MS = 864e5;
  const MONTH_MS = 30 * DAY_MS;
  const LIFE_MS = 36500 * DAY_MS;

  const WELCOME_POST_TEXT =
    "🚀 ZapNick v6.5.0 no ar! Deploy automático na branch gh-pages, criptografia E2EE AES-256, trava de sessão única (1 celular por conta), planos VIP (R$ 9,90 / R$ 149,90), anúncios AdMob/AdSense e rádio LoRa.";

  const $ = (id) => document.getElementById(id);
  const nat = () => window.ZapNickNative || null;
  const isAndroidApk = () => !!(nat() || window.Capacitor?.isNativePlatform?.());
  const cleanNick = (s) =>
    String(s || "").trim().replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "") || "usuario";
  const cleanCode = (s) =>
    String(s || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  const esc = (s) =>
    String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  window.ZAPNICK_VERSION = APP_VERSION;

  /* ------------------------------------------------------------------------
     1. ESTADO LOCAL E MIGRAÇÃO PARA v6.5.0
     ------------------------------------------------------------------------ */
  const DEF = {
    version: APP_VERSION,
    dark: false,
    fbUrl: "",
    unread: {},
    user: { nome: "Usuário", nick: "usuario_" + Math.floor(100 + Math.random() * 899), bio: "Sem chip no ZapNick", foto: "" },
    kids: { on: false, pin: "", gps: true },
    vipUntil: 0,
    vipPlan: "",
    coords: null,
    room: { id: "geral", title: "Canal Geral ZapNick", sub: "Aberto • E2EE" },
    rooms: [{ id: "geral", title: "Canal Geral ZapNick", sub: "Canal aberto" }],
    privateGroups: [],
    posts: [{
      id: "p1",
      ts: Date.now(),
      autor: "ZapNick",
      nick: "zapnick",
      tempo: `v${APP_VERSION}`,
      texto: WELCOME_POST_TEXT,
      img: "",
      likes: 1
    }],
    msgs: { geral: [] },
    people: [{ nome: "ZapNick Oficial", nick: "zapnick", bio: "Suporte" }],
    peers: {}
  };

  window.state = (() => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch (_) {}
    const posts = Array.isArray(saved.posts) && saved.posts.length ? saved.posts : DEF.posts;

    const welcomeIdx = posts.findIndex((p) => p && p.id === "p1" && p.nick === "zapnick");
    if (welcomeIdx >= 0 && saved.version !== APP_VERSION) {
      posts[welcomeIdx] = {
        ...posts[welcomeIdx],
        tempo: `v${APP_VERSION}`,
        texto: WELCOME_POST_TEXT
      };
    }

    return {
      ...DEF,
      ...saved,
      version: APP_VERSION,
      unread: saved.unread || {},
      user: { ...DEF.user, ...(saved.user || {}) },
      kids: { ...DEF.kids, ...(saved.kids || {}) },
      room: { ...DEF.room, ...(saved.room || {}) },
      rooms: Array.isArray(saved.rooms) && saved.rooms.length ? saved.rooms : DEF.rooms,
      privateGroups: Array.isArray(saved.privateGroups) ? saved.privateGroups : [],
      posts,
      people: Array.isArray(saved.people) ? saved.people : DEF.people,
      msgs: { ...DEF.msgs, ...(saved.msgs || {}) },
      peers: saved.peers || {}
    };
  })();

  window.db = null;
  let fbApp = null;
  let fbRefs = {};
  let onlineVipReqs = {};
  let pImg = "";
  let geoId = null;
  let lastGpsSync = 0;
  let calcExpr = "0";
  let selectedPlan = "vitalicio";
  let swWaiting = null;
  let deferredInstall = null;
  let webSerialWriter = null;
  let bleTxChar = null;
  let usbBuf = "";

  function save() {
    window.state.version = APP_VERSION;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(window.state)); } catch (_) {}
  }
  window.save = save;

  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2700);
  }
  window.toast = toast;

  function haptic(ms = 14) {
    try {
      if (nat()?.vibrar) nat().vibrar(ms);
      else if (navigator.vibrate) navigator.vibrate(ms);
    } catch (_) {}
  }

  function copyText(txt, okMsg = "Copiado!") {
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).then(() => toast(okMsg)).catch(() => toast(txt));
    else toast(txt);
  }

  function compImg(file, max = 640) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onerror = rej;
      r.onload = (e) => {
        const img = new Image();
        img.onerror = rej;
        img.onload = () => {
          const sc = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * sc);
          c.height = Math.round(img.height * sc);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL("image/jpeg", 0.75));
        };
        img.src = e.target.result;
      };
      r.readAsDataURL(file);
    });
  }

  /* ------------------------------------------------------------------------
     2. SESSÃO ÚNICA (IMPEDE 2 CELULARES NA MESMA CONTA AO MESMO TEMPO)
     ------------------------------------------------------------------------ */
  function getDeviceId() {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = "dev_" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  }

  function rotateSessionId() {
    const sid = "sess_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
    sessionStorage.setItem(SESSION_ID_KEY, sid);
    localStorage.setItem(SESSION_ID_KEY, sid);
    return sid;
  }

  function getSessionId() {
    return sessionStorage.getItem(SESSION_ID_KEY) || localStorage.getItem(SESSION_ID_KEY) || rotateSessionId();
  }

  function getDeviceLabel() {
    const ua = navigator.userAgent || "";
    const env = isAndroidApk() ? `APK v${APP_VERSION}` : `Web v${APP_VERSION}`;
    if (/Android/i.test(ua)) return `Android (${env})`;
    if (/iPhone|iPad|iPod/i.test(ua)) return `iOS (${env})`;
    return `Navegador (${env})`;
  }

  function isSessionLocked() {
    const kicked = localStorage.getItem(KICKED_NICK_KEY);
    return !!(kicked && kicked === cleanNick(window.state.user.nick));
  }
  window.__znIsSessionLocked = isSessionLocked;

  function renderKickedOverlay(nick, info) {
    const box = $("zn-kicked-screen");
    if (!box) return;
    const hora = info?.ts ? new Date(info.ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "agora";
    box.innerHTML = `
      <div class="zn-kick-card">
        <div style="font-size:2.4rem">📵</div>
        <h2 style="font-size:1.1rem">Conta conectada em outro celular</h2>
        <p style="font-size:.82rem;color:var(--sub)">O ZapNick permite apenas <b>1 aparelho por vez</b> na conta <b>@${esc(nick)}</b>.</p>
        <div class="log-box" style="width:100%;text-align:left">
          <div>📱 <b>Aparelho ativo:</b> ${esc(info?.deviceName || "Outro celular")}</div>
          <div>🕒 <b>Horário:</b> ${esc(hora)}</div>
        </div>
        <button type="button" class="btn b-g" style="width:100%" id="zn-takeover">📲 Usar @${esc(nick)} aqui (Desconectar outro)</button>
        <button type="button" class="btn b-s" style="width:100%" id="zn-new-acc">🆕 Criar outro @apelido aqui</button>
      </div>
    `;
    box.classList.add("active");
    $("zn-takeover").onclick = () => {
      localStorage.removeItem(KICKED_NICK_KEY);
      localStorage.removeItem(KICKED_INFO_KEY);
      rotateSessionId();
      box.classList.remove("active");
      if (window.state.fbUrl) connectFb(window.state.fbUrl, true);
      else claimSession(nick, false);
      toast(`📲 Conta @${nick} assumida neste aparelho!`);
    };
    $("zn-new-acc").onclick = () => {
      const next = "user_" + Math.floor(1000 + Math.random() * 8999);
      localStorage.removeItem(KICKED_NICK_KEY);
      localStorage.removeItem(KICKED_INFO_KEY);
      rotateSessionId();
      window.state.user = { nome: "Usuário " + next.slice(-4), nick: next, bio: "Sem chip no ZapNick", foto: "" };
      window.state.vipUntil = 0;
      window.state.vipPlan = "";
      save();
      box.classList.remove("active");
      if (window.state.fbUrl) connectFb(window.state.fbUrl, true);
      refreshAll();
      toast(`🆕 Nova conta @${next} criada!`);
    };
  }

  function enforceKick(nick, remoteInfo) {
    localStorage.setItem(KICKED_NICK_KEY, cleanNick(nick));
    localStorage.setItem(KICKED_INFO_KEY, JSON.stringify(remoteInfo || { deviceName: "Outro celular", ts: Date.now() }));
    stopGps();
    detachFb();
    haptic(60);
    renderKickedOverlay(cleanNick(nick), remoteInfo);
    refreshSystem();
  }

  function claimSession(nick, rotate = false) {
    const clean = cleanNick(nick);
    localStorage.removeItem(KICKED_NICK_KEY);
    localStorage.removeItem(KICKED_INFO_KEY);
    $("zn-kicked-screen")?.classList.remove("active");
    const sid = rotate ? rotateSessionId() : getSessionId();
    const payload = {
      deviceId: getDeviceId(),
      sessionId: sid,
      deviceName: getDeviceLabel(),
      appVersion: APP_VERSION,
      ts: Date.now()
    };
    try { sessionCh?.postMessage({ type: "TAKEOVER", nick: clean, sessionId: sid }); } catch (_) {}
    if (window.db) window.db.ref("active_sessions/" + clean).set(payload).catch(() => {});
    refreshSystem();
  }

  let sessionCh = null;
  try {
    if ("BroadcastChannel" in window) {
      sessionCh = new BroadcastChannel("zapnick_single_session");
      sessionCh.onmessage = (ev) => {
        if (ev.data?.type === "TAKEOVER" && ev.data.nick === cleanNick(window.state.user.nick) && ev.data.sessionId !== getSessionId()) {
          enforceKick(window.state.user.nick, { deviceName: "Outra aba deste aparelho", ts: Date.now() });
        }
      };
    }
  } catch (_) {}

  window.addEventListener("storage", (ev) => {
    if (ev.key === SESSION_ID_KEY && ev.newValue && ev.newValue !== sessionStorage.getItem(SESSION_ID_KEY)) {
      enforceKick(window.state.user.nick, { deviceName: "Outra janela deste aparelho", ts: Date.now() });
    }
  });

  setInterval(() => {
    if (isSessionLocked() || !window.db || !navigator.onLine) return;
    const myNick = cleanNick(window.state.user.nick);
    window.db.ref("active_sessions/" + myNick).once("value").then((snap) => {
      const r = snap.val();
      if (r?.deviceId && (r.deviceId !== getDeviceId() || (r.sessionId && r.sessionId !== getSessionId()))) {
        enforceKick(myNick, r);
      } else {
        window.db.ref("active_sessions/" + myNick + "/ts").set(Date.now()).catch(() => {});
      }
    }).catch(() => {});
  }, 15000);

  /* ------------------------------------------------------------------------
     3. CRIPTOGRAFIA DE PONTA A PONTA (ECDH P-256 + AES-GCM 256)
     ------------------------------------------------------------------------ */
  const hasSubtle = !!(window.crypto && window.crypto.subtle);
  const encUtf8 = new TextEncoder();
  const decUtf8 = new TextDecoder();
  const decryptedCache = new Map();
  const keyCache = new Map();
  let myE2E = null;

  const bufToB64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const b64ToBuf = (b64) => {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr.buffer;
  };
  const getPeerKeys = () => { try { return JSON.parse(localStorage.getItem(E2E_PEERS_KEY) || "{}"); } catch (_) { return {}; } };
  const getRoomPasses = () => { try { return JSON.parse(localStorage.getItem(E2E_ROOM_PASS_KEY) || "{}"); } catch (_) { return {}; } };
  const getAirPass = () => localStorage.getItem(E2E_AIR_PASS_KEY) || "";

  async function calcFingerprint(jwk) {
    if (!jwk?.x || !hasSubtle) return "LOCAL-256";
    const d = await crypto.subtle.digest("SHA-256", encUtf8.encode(`${jwk.x}.${jwk.y}`));
    const hex = Array.from(new Uint8Array(d)).slice(0, 6).map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join("");
    return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
  }

  async function ensureE2E() {
    if (myE2E) return myE2E;
    if (!hasSubtle) return (myE2E = { pubJwk: null, privJwk: null, privKey: null, fingerprint: "LOCAL-256" });
    try {
      const saved = JSON.parse(localStorage.getItem(E2E_ID_KEY) || "null");
      if (saved?.pubJwk && saved?.privJwk) {
        const privKey = await crypto.subtle.importKey("jwk", saved.privJwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
        myE2E = { pubJwk: saved.pubJwk, privJwk: saved.privJwk, privKey, fingerprint: await calcFingerprint(saved.pubJwk) };
        return myE2E;
      }
    } catch (_) {}
    const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
    const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    localStorage.setItem(E2E_ID_KEY, JSON.stringify({ pubJwk, privJwk }));
    myE2E = { pubJwk, privJwk, privKey: kp.privateKey, fingerprint: await calcFingerprint(pubJwk) };
    return myE2E;
  }

  async function derivePassKey(secret, saltStr) {
    const cid = `P:${secret}:${saltStr}`;
    if (keyCache.has(cid)) return keyCache.get(cid);
    const base = await crypto.subtle.importKey("raw", encUtf8.encode(`${secret}|${E2E_PEPPER}`), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: encUtf8.encode(`zn:${saltStr}`), iterations: 100000, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    keyCache.set(cid, key);
    return key;
  }

  async function resolveRoomKey(rid, forcedMode) {
    const custom = getRoomPasses()[rid];
    if ((!forcedMode || forcedMode === "PASS") && custom) return { mode: "PASS", key: await derivePassKey(custom, rid) };
    if (rid.startsWith("dm_") && (!forcedMode || forcedMode === "ECDH")) {
      const peer = rid.replace(/^dm_/, "").split("_").find((x) => x !== cleanNick(window.state.user.nick));
      const peerJwk = peer ? getPeerKeys()[peer] : null;
      const id = await ensureE2E();
      if (peerJwk && id?.privKey) {
        const cid = `E:${peer}:${peerJwk.x}:${rid}`;
        if (keyCache.has(cid)) return { mode: "ECDH", key: keyCache.get(cid) };
        const pub = await crypto.subtle.importKey("jwk", peerJwk, { name: "ECDH", namedCurve: "P-256" }, false, []);
        const bits = await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, id.privKey, 256);
        const raw = await crypto.subtle.digest("SHA-256", new Uint8Array([...new Uint8Array(bits), ...encUtf8.encode(rid)]));
        const key = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
        keyCache.set(cid, key);
        return { mode: "ECDH", key };
      }
    }
    return { mode: "ROOM", key: await derivePassKey(`ROOM:${rid}`, rid) };
  }

  async function encryptText(key, plain) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const buf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encUtf8.encode(String(plain)));
    return `${bufToB64(iv)}:${bufToB64(buf)}`;
  }

  async function decryptText(key, ivB64, cipherB64) {
    const buf = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(b64ToBuf(ivB64)) }, key, b64ToBuf(cipherB64));
    return decUtf8.decode(buf);
  }

  async function encryptMsgField(rid, plain, isBin = false) {
    if (!plain || !hasSubtle) return plain;
    const { mode, key } = await resolveRoomKey(rid);
    const token = `${isBin ? "[[E2E_BIN:" : "[[E2E:"}${mode}:${await encryptText(key, plain)}]]`;
    decryptedCache.set(token, plain);
    return token;
  }

  async function decryptMsgField(rid, token) {
    if (!token || typeof token !== "string") return token;
    if (decryptedCache.has(token)) return decryptedCache.get(token);
    const m = token.match(/^\[\[(E2E|E2E_BIN):([A-Z]+):([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)\]\]$/);
    if (!m || !hasSubtle) return token;
    try {
      const { key } = await resolveRoomKey(rid, m[2]);
      const plain = await decryptText(key, m[3], m[4]);
      decryptedCache.set(token, plain);
      return plain;
    } catch (_) {
      return "🔒 Mensagem criptografada (toque no escudo 🔐)";
    }
  }

  /* ------------------------------------------------------------------------
     4. PLANOS VIP (R$ 9,90 MENSAL | R$ 149,90 VITALÍCIO) & RADAR GPS
     ------------------------------------------------------------------------ */
  function getVipCfg() {
    const def = { monthlyPrice: "9,90", lifetimePrice: "149,90", pixKey: "", pixName: "ZapNick VIP" };
    try { return { ...def, ...JSON.parse(localStorage.getItem(VIP_CFG_KEY) || "{}") }; } catch (_) { return def; }
  }

  function saveVipCfg(cfg) {
    localStorage.setItem(VIP_CFG_KEY, JSON.stringify(cfg));
    if (window.db) window.db.ref("app_config/vip").set(cfg).catch(() => {});
  }

  function vipSig(nick, pCode, nonce) {
    const raw = `${cleanNick(nick)}|${pCode}|${nonce}|${VIP_SALT}`;
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 1679616).toString(36).toUpperCase().padStart(4, "0");
  }

  function generateVipCode(nick, plan) {
    const pCode = plan === "vitalicio" ? "V" : "M";
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const nonce = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
    return `ZN-${pCode}-${nonce}-${vipSig(nick, pCode, nonce)}`;
  }

  function applyVip(plan, customUntil) {
    const now = Date.now();
    window.state.vipPlan = plan === "vitalicio" ? "vitalicio" : "mensal";
    window.state.vipUntil = customUntil || (plan === "vitalicio" ? now + LIFE_MS : Math.max(now, Number(window.state.vipUntil || 0)) + MONTH_MS);
    save();
    refreshAll();
    window.ZapNickAds?.refreshBanner?.();
  }

  function redeemVipCode(raw) {
    const code = String(raw || "").trim().toUpperCase();
    const m = code.match(/^ZN-([MV])-([A-Z0-9]{4})-([A-Z0-9]{4})$/);
    if (!m) return toast("Código inválido (ex.: ZN-V-XXXX-XXXX).");
    const myNick = cleanNick(window.state.user.nick);
    if (vipSig(myNick, m[1], m[2]) !== m[3]) return toast(`Código inválido para @${myNick}.`);
    let used = [];
    try { used = JSON.parse(localStorage.getItem(VIP_USED_KEY) || "[]"); } catch (_) {}
    if (used.includes(code)) return toast("Este código VIP já foi usado.");
    used.push(code);
    localStorage.setItem(VIP_USED_KEY, JSON.stringify(used.slice(-100)));
    applyVip(m[1] === "V" ? "vitalicio" : "mensal");
    haptic(30);
    toast(m[1] === "V" ? "👑 VIP Vitalício ativado!" : "⭐ VIP Mensal (30 dias) ativado!");
  }

  function renderVip() {
    const cfg = getVipCfg();
    const st = window.state;
    const myNick = cleanNick(st.user.nick);
    const rem = Number(st.vipUntil || 0) - Date.now();
    const blk = st.kids.on && st.kids.gps;
    const act = rem > 0 && !blk;
    const isLife = st.vipPlan === "vitalicio" || rem > 10 * 365 * DAY_MS;

    if (!act && geoId !== null) return stopGps();

    $("v-badge").textContent = blk ? "Kids" : !act ? "Bloqueado" : isLife ? "👑 VIP Vitalício" : rem > DAY_MS ? `⭐ VIP (${Math.ceil(rem / DAY_MS)}d)` : `VIP (${Math.max(1, Math.ceil(rem / 6e4))}m)`;
    $("b-gps").textContent = geoId !== null ? "⏹ Parar GPS" : "📡 Ativar GPS";

    const card = $("zn-vip-plans-card");
    if (card) {
      card.innerHTML = `
        <div class="row between">
          <strong style="font-size:.92rem">👑 Planos ZapNick VIP</strong>
          <span class="code">@${esc(myNick)}</span>
        </div>
        <div class="zn-plans">
          <div class="zn-plan ${selectedPlan === "mensal" ? "sel" : ""}" data-pick-plan="mensal">
            <strong style="font-size:.82rem">⭐ VIP Mensal</strong>
            <div class="zn-plan-price">R$ ${esc(cfg.monthlyPrice)}</div>
            <small style="color:var(--sub);font-size:.69rem">30 dias • Sem anúncios</small>
          </div>
          <div class="zn-plan life ${selectedPlan === "vitalicio" ? "sel" : ""}" data-pick-plan="vitalicio">
            <span class="zn-plan-tag">Melhor oferta</span>
            <strong style="font-size:.82rem">👑 VIP Vitalício</strong>
            <div class="zn-plan-price">R$ ${esc(cfg.lifetimePrice)}</div>
            <small style="color:var(--sub);font-size:.69rem">Pagamento único • Para sempre</small>
          </div>
        </div>
        ${cfg.pixKey ? `<div class="log-box row between wrap"><span>💠 <b>Pix:</b> ${esc(cfg.pixKey)}</span><button type="button" class="btn b-s" style="padding:4px 8px" data-act="copy-pix">Copiar</button></div>` : ""}
        <div class="row">
          <input type="text" id="zn-vip-proof" class="in" placeholder="Nº do comprovante ou nome..." />
          <button type="button" class="btn b-y" data-act="req-vip">📩 Pedir Aprovação</button>
        </div>
        <div class="row">
          <input type="text" id="zn-vip-code-in" class="in upper" placeholder="Código VIP (ZN-V-...)" />
          <button type="button" class="btn b-g" data-act="redeem-vip">Ativar</button>
        </div>
      `;
    }

    if (st.coords) {
      const { lat, lng, hora } = st.coords;
      const mapsUrl = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
      $("gps-box").innerHTML = `Lat: <b>${lat.toFixed(5)}</b> | Lng: <b>${lng.toFixed(5)}</b> (${esc(hora)}) <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer">🗺 Mapa</a>`;
    }

    const radList = $("rad-list");
    if (radList) {
      const peers = Object.values(st.peers || {}).filter((p) => p && p.nick !== myNick);
      radList.innerHTML = act && peers.length
        ? peers.map((p) => {
            let dist = "Online";
            if (st.coords && typeof p.lat === "number") {
              const R = 6371, dL = (p.lat - st.coords.lat) * Math.PI / 180, dl = (p.lng - st.coords.lng) * Math.PI / 180;
              const a = Math.sin(dL / 2) ** 2 + Math.cos(st.coords.lat * Math.PI / 180) * Math.cos(p.lat * Math.PI / 180) * Math.sin(dl / 2) ** 2;
              const km = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
              dist = km < 1 ? `~${Math.round(km * 1000)}m` : `~${km.toFixed(1)}km`;
            }
            return `
              <div class="item">
                <div><b>${esc(p.nome)}</b> (@${esc(p.nick)}) • ${dist}</div>
                <button type="button" class="btn b-s" style="padding:4px 8px" data-act="o-dm" data-n="${esc(p.nick)}" data-nm="${esc(p.nome)}">Chat</button>
              </div>
            `;
          }).join("")
        : "";
    }
  }
  window.renderVip = renderVip;

  /* ------------------------------------------------------------------------
     5. MODO ADMINISTRADOR (5 TOQUES NO LOGO Z | SENHA PADRÃO: 2026)
     ------------------------------------------------------------------------ */
  const isAdminOn = () => localStorage.getItem(ADMIN_FLAG_KEY) === "1";
  const getAdminPass = () => localStorage.getItem(ADMIN_PASS_KEY) || DEFAULT_ADMIN_PASS;

  function applyAdminBadge() {
    const on = isAdminOn();
    document.body.classList.toggle("zn-admin", on);
    const title = $("b-title");
    if (title) {
      let b = title.querySelector(".zn-adm-badge");
      if (on && !b) { b = document.createElement("span"); b.className = "zn-adm-badge"; b.textContent = "👑 ADM"; title.appendChild(b); }
      else if (!on && b) b.remove();
    }
    const btns = $("top-btns");
    if (btns) {
      let btn = $("zn-adm-btn");
      if (on && !btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.id = "zn-adm-btn";
        btn.className = "icon-btn";
        btn.title = "Painel Administrador";
        btn.textContent = "👑";
        btn.onclick = openAdminPanel;
        btns.insertBefore(btn, btns.firstChild);
      } else if (!on && btn) btn.remove();
    }
  }

  function openAdminLogin() {
    const m = $("m-adm-login");
    m.innerHTML = `
      <div class="m-box">
        <div class="row between"><strong>👑 Acesso Administrador</strong><button type="button" class="btn b-s" data-act="cls-m">✕</button></div>
        <input type="password" id="zn-adm-pass-in" class="in" inputmode="numeric" placeholder="Senha Admin (padrão: 2026)" />
        <div class="row end">
          <button type="button" class="btn b-s" data-act="cls-m">Cancelar</button>
          <button type="button" class="btn b-y" id="zn-adm-go">🔓 Entrar</button>
        </div>
      </div>
    `;
    m.classList.add("active");
    const submitPass = () => {
      if (($("zn-adm-pass-in").value || "").trim() !== getAdminPass()) return toast("Senha incorreta.");
      localStorage.setItem(ADMIN_FLAG_KEY, "1");
      m.classList.remove("active");
      applyAdminBadge();
      openAdminPanel();
    };
    $("zn-adm-go").onclick = submitPass;
    $("zn-adm-pass-in").onkeydown = (ev) => { if (ev.key === "Enter") submitPass(); };
  }

  function approveVipForNick(rawNick, plan) {
    const nick = cleanNick(rawNick);
    const isLife = plan === "vitalicio";
    const until = Date.now() + (isLife ? LIFE_MS : MONTH_MS);
    const code = generateVipCode(nick, isLife ? "vitalicio" : "mensal");

    if (window.db) {
      window.db.ref("vip_users/" + nick).set({ nick, plan: isLife ? "vitalicio" : "mensal", until, code, approvedAt: Date.now() }).catch(() => {});
      window.db.ref("vip_requests/" + nick + "/status").set("approved").catch(() => {});
    }
    const localReqs = JSON.parse(localStorage.getItem(VIP_REQ_KEY) || "[]").map((r) => (r.nick === nick ? { ...r, status: "approved", code } : r));
    localStorage.setItem(VIP_REQ_KEY, JSON.stringify(localReqs));
    if (cleanNick(window.state.user.nick) === nick) applyVip(isLife ? "vitalicio" : "mensal", until);

    const out = $("adm-vip-out");
    if (out) {
      out.style.display = "block";
      out.innerHTML = `<div class="row between wrap"><span>✅ @${esc(nick)} • Código: <b>${esc(code)}</b></span><button type="button" class="btn b-b" style="padding:4px 8px" id="adm-cp-code">Copiar</button></div>`;
      $("adm-cp-code").onclick = () => copyText(`👑 VIP ZapNick aprovado!\nApelido: @${nick}\nCódigo: ${code}`, "Código VIP copiado!");
    }
    toast(`✅ VIP aprovado para @${nick}!`);
  }

  function openAdminPanel() {
    if (!isAdminOn()) return openAdminLogin();
    const cfg = getVipCfg();
    const map = {};
    JSON.parse(localStorage.getItem(VIP_REQ_KEY) || "[]").forEach((r) => { if (r?.nick) map[r.nick] = r; });
    Object.values(onlineVipReqs || {}).forEach((r) => { if (r?.nick) map[r.nick] = r; });
    const pending = Object.values(map).filter((r) => r.status === "pending");

    const m = $("m-adm-panel");
    m.innerHTML = `
      <div class="m-box">
        <div class="row between"><strong>👑 Painel Administrador (v${APP_VERSION})</strong><button type="button" class="btn b-s" data-act="cls-m">✕</button></div>
        <div class="zn-adm-sec">
          <div class="row between"><strong style="font-size:.82rem">✅ Pedidos VIP Pendentes</strong><span class="code">${pending.length}</span></div>
          <div class="zn-adm-list" id="adm-vip-reqs">
            ${pending.length ? pending.map((r) => `
              <div class="zn-adm-row">
                <span><b>@${esc(r.nick)}</b> • ${r.plan === "vitalicio" ? "Vitalício" : "Mensal"} (${esc(r.proof || "-")})</span>
                <button type="button" class="btn b-g" style="padding:4px 8px" data-adm-ok="${esc(r.nick)}" data-adm-pl="${esc(r.plan)}">✅</button>
              </div>
            `).join("") : `<small style="color:var(--sub);text-align:center">Nenhum pedido pendente.</small>`}
          </div>
        </div>
        <div class="zn-adm-sec">
          <strong style="font-size:.82rem">🔑 Aprovar VIP / Gerar Código</strong>
          <div class="row">
            <input type="text" id="adm-vip-nick" class="in" placeholder="@apelido" />
            <select id="adm-vip-plan" class="sel sel-auto">
              <option value="vitalicio">Vitalício (R$ 149,90)</option>
              <option value="mensal">Mensal (R$ 9,90)</option>
            </select>
          </div>
          <button type="button" class="btn b-g" id="adm-vip-gen">✅ Aprovar e Gerar Código</button>
          <div id="adm-vip-out" class="log-box" style="display:none"></div>
        </div>
        <div class="zn-adm-sec">
          <strong style="font-size:.82rem">💰 Preços VIP &amp; Chave Pix</strong>
          <div class="row">
            <input type="text" id="adm-pm" class="in" value="${esc(cfg.monthlyPrice)}" placeholder="9,90" />
            <input type="text" id="adm-pv" class="in" value="${esc(cfg.lifetimePrice)}" placeholder="149,90" />
          </div>
          <input type="text" id="adm-pix" class="in" value="${esc(cfg.pixKey)}" placeholder="Sua chave Pix" />
          <button type="button" class="btn b-b" id="adm-save-cfg">Salvar Preços e Pix</button>
        </div>
        <div class="zn-adm-sec">
          <strong style="font-size:.8rem">⚡ Controles Rápidos</strong>
          <div class="row wrap">
            <button type="button" class="btn b-y" id="adm-self-vip">👑 Meu VIP</button>
            <button type="button" class="btn b-g" id="adm-unlock-kids">🔓 Destravar Kids</button>
            <button type="button" class="btn b-r" id="adm-clr-room">🧹 Limpar Sala</button>
          </div>
        </div>
        <div class="zn-adm-sec">
          <strong style="font-size:.8rem">🔒 Nova Senha Admin</strong>
          <div class="row">
            <input type="password" id="adm-np" class="in" placeholder="Mínimo 4 dígitos" />
            <button type="button" class="btn b-s" id="adm-sp">Salvar</button>
          </div>
        </div>
        <div class="row between wrap">
          <button type="button" class="btn b-r" id="adm-reset">⚠️ Reset Fábrica</button>
          <button type="button" class="btn b-s" id="adm-out">Sair do Admin</button>
        </div>
      </div>
    `;
    m.classList.add("active");

    $("adm-vip-gen").onclick = () => {
      const n = ($("adm-vip-nick").value || "").trim();
      if (!n) return toast("Digite o @apelido.");
      approveVipForNick(n, $("adm-vip-plan").value);
    };
    $("adm-save-cfg").onclick = () => {
      saveVipCfg({ monthlyPrice: $("adm-pm").value.trim() || "9,90", lifetimePrice: $("adm-pv").value.trim() || "149,90", pixKey: $("adm-pix").value.trim(), pixName: "ZapNick VIP" });
      renderVip();
      toast("💰 Preços e Pix salvos!");
    };
    $("adm-self-vip").onclick = () => { applyVip("vitalicio"); toast("👑 VIP Vitalício ativado!"); };
    $("adm-unlock-kids").onclick = () => { window.state.kids = { on: false, pin: "", gps: true }; save(); refreshAll(); toast("🔓 Kids destravado!"); };
    $("adm-clr-room").onclick = () => {
      const rid = window.state.room.id;
      window.state.msgs[rid] = [];
      save();
      if (window.db) window.db.ref("messages/" + rid).remove().catch(() => {});
      renderChat();
      toast("🧹 Sala limpa!");
    };
    $("adm-sp").onclick = () => {
      const v = ($("adm-np").value || "").trim();
      if (v.length < 4) return toast("Use pelo menos 4 dígitos.");
      localStorage.setItem(ADMIN_PASS_KEY, v);
      toast("🔑 Senha atualizada!");
    };
    $("adm-reset").onclick = () => { if (confirm("Apagar todos os dados deste aparelho?")) { localStorage.clear(); location.reload(); } };
    $("adm-out").onclick = () => { localStorage.removeItem(ADMIN_FLAG_KEY); m.classList.remove("active"); applyAdminBadge(); };
    $("adm-vip-reqs").onclick = (ev) => {
      const b = ev.target.closest("[data-adm-ok]");
      if (b) { approveVipForNick(b.dataset.admOk, b.dataset.admPl); openAdminPanel(); }
    };
  }

  /* ------------------------------------------------------------------------
     6. CHAT, FEED, FIREBASE E RENDERIZAÇÃO
     ------------------------------------------------------------------------ */
  function updUnreadBadge() {
    const b = $("tab-unread");
    if (!b) return;
    const tot = Object.values(window.state.unread || {}).reduce((acc, n) => acc + (Number(n) || 0), 0);
    b.style.display = tot > 0 ? "inline-block" : "none";
    b.textContent = tot > 99 ? "99+" : String(tot);
  }

  async function pushMsg(rid, data) {
    if (isSessionLocked()) return toast("📵 Sessão encerrada neste aparelho.");
    if (!Array.isArray(window.state.msgs[rid])) window.state.msgs[rid] = [];
    const msg = {
      id: "m_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      ts: Date.now(),
      autor: data.autor || window.state.user.nome,
      nick: data.nick || cleanNick(window.state.user.nick),
      texto: data.texto ? await encryptMsgField(rid, data.texto, false) : "",
      img: data.img ? await encryptMsgField(rid, data.img, true) : "",
      hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    };
    window.state.msgs[rid].push(msg);
    save();
    if (window.db && navigator.onLine) window.db.ref(`messages/${rid}/${msg.id}`).set(msg).catch(() => {});
    if (window.state.room.id === rid) renderChat();
    renderPeople();
  }
  window.pushMsg = pushMsg;

  async function renderChat() {
    const rid = window.state.room.id;
    $("r-title").textContent = window.state.room.title;
    $("r-sub").textContent = getRoomPasses()[rid] ? "🔐 E2EE + Senha Secreta" : "🔒 E2EE AES-256";
    $("b-gcode").style.display = rid.startsWith("grp_") ? "inline-flex" : "none";
    const box = $("chat-msgs");
    const list = Array.isArray(window.state.msgs[rid]) ? window.state.msgs[rid] : [];
    const htmls = await Promise.all(list.map(async (m) => {
      const me = cleanNick(m.nick) === cleanNick(window.state.user.nick);
      const txt = m.texto ? await decryptMsgField(rid, m.texto) : "";
      const img = m.img ? await decryptMsgField(rid, m.img) : "";
      return `
        <div class="bub ${me ? "me" : "other"}">
          <div class="m-meta"><b>${esc(m.autor)} (@${esc(m.nick)})</b><span>${esc(m.hora || "")}</span></div>
          ${txt ? `<div>${esc(txt)}</div>` : ""}
          ${img && img.startsWith("data:") ? `<img src="${img}" class="m-img" alt="">` : ""}
        </div>
      `;
    }));
    box.innerHTML = htmls.length ? htmls.join("") : `<div style="text-align:center;color:var(--sub);margin-top:24px">Conversa protegida com criptografia de ponta a ponta 🔐</div>`;
    box.scrollTop = box.scrollHeight;
  }
  window.renderChat = renderChat;

  function renderFeed() {
    $("feed-list").innerHTML = window.state.posts.map((p) => `
      <article class="card col">
        <div class="row between">
          <div class="row">
            <div class="av">${esc((p.autor || "U")[0].toUpperCase())}</div>
            <div><b>${esc(p.autor)}</b><div style="font-size:.7rem;color:var(--sub)">@${esc(p.nick)} • ${esc(p.tempo || "")}</div></div>
          </div>
          ${p.nick !== window.state.user.nick ? `<button type="button" class="btn b-s" style="padding:5px 8px" data-act="o-dm" data-n="${esc(p.nick)}" data-nm="${esc(p.autor)}">Chat</button>` : ""}
        </div>
        ${p.texto ? `<p style="font-size:.9rem">${esc(p.texto)}</p>` : ""}
        ${p.img ? `<img src="${p.img}" class="m-img" alt="">` : ""}
        <div class="row">
          <button type="button" class="btn b-s" data-act="lk-p" data-id="${esc(p.id)}">👍 ${p.likes || 0}</button>
        </div>
      </article>
    `).join("");
  }
  window.renderFeed = renderFeed;

  function renderPeople() {
    const q = ($("n-search")?.value || "").trim().toLowerCase().replace(/^@/, "");
    const items = [];
    window.state.rooms.forEach((r) => items.push({ title: `📢 ${r.title}`, sub: r.sub, act: `data-act="o-rm" data-id="${esc(r.id)}"`, q: r.title.toLowerCase() }));
    window.state.privateGroups.forEach((g) => items.push({ title: `🔐 ${g.title}`, sub: `Código: ${g.code}`, act: `data-act="o-g" data-c="${esc(g.code)}"`, q: (g.title + g.code).toLowerCase() }));
    window.state.people.forEach((p) => items.push({ title: p.nome, sub: `@${p.nick}`, act: `data-act="o-dm" data-n="${esc(p.nick)}" data-nm="${esc(p.nome)}"`, q: (p.nome + p.nick).toLowerCase() }));
    $("conv-list").innerHTML = items.filter((x) => !q || x.q.includes(q)).map((x) => `
      <div class="item" ${x.act}>
        <div><b style="font-size:.88rem">${esc(x.title)}</b><div style="font-size:.74rem;color:var(--sub)">${esc(x.sub)}</div></div>
        <span class="code">Abrir</span>
      </div>
    `).join("");
    updUnreadBadge();
  }
  window.renderPeople = renderPeople;

  function updHead() {
    document.body.classList.toggle("dark", !!window.state.dark);
    document.body.classList.toggle("kids", !!window.state.kids.on);
    $("kids-bar").classList.toggle("active", !!window.state.kids.on);
    $("btn-thm").textContent = window.state.dark ? "☀️" : "🌙";
    $("st-sub").textContent = `v${APP_VERSION} • @${cleanNick(window.state.user.nick)}`;
    $("pr-name").textContent = window.state.user.nome;
    $("pr-nick").textContent = "@" + cleanNick(window.state.user.nick);
    ["c-av", "pr-av"].forEach((id) => { $(id).textContent = (window.state.user.nome || "U")[0].toUpperCase(); });
    applyAdminBadge();
    updUnreadBadge();
  }
  window.updHead = updHead;

  async function refreshSystem() {
    const id = await ensureE2E();
    $("zn-st-sess").textContent = isSessionLocked() ? "⛔ Bloqueado" : `📱 1 Celular (${getDeviceId().slice(-4)})`;
    $("zn-st-fp").textContent = id.fingerprint;
    $("zn-st-net").textContent = navigator.onLine ? "🟢 Online" : "🟡 Offline";
    $("zn-net-bar").className = navigator.onLine ? "" : "offline";
  }

  function refreshAll() { updHead(); renderFeed(); renderPeople(); renderChat(); renderVip(); refreshSystem(); }

  function tab(t) {
    document.body.classList.toggle("in-chat", t === "chat");
    document.querySelectorAll(".btab").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + t));
    if (t === "chat") { window.state.unread[window.state.room.id] = 0; save(); updUnreadBadge(); renderChat(); }
    if (t === "vip") renderVip();
    if (t === "people") renderPeople();
    if (t === "profile") {
      $("i-name").value = window.state.user.nome;
      $("i-nick").value = window.state.user.nick;
      $("i-bio").value = window.state.user.bio || "";
      $("i-fb").value = window.state.fbUrl || "";
      refreshSystem();
    }
    window.ZapNickAds?.refreshBanner?.();
  }
  window.tab = tab;

  function openRoom(id, title, sub) {
    window.state.room = { id, title: title || id, sub: sub || "E2EE" };
    if (!window.state.msgs[id]) window.state.msgs[id] = [];
    window.state.unread[id] = 0;
    save();
    updUnreadBadge();
    listenRoom(id);
    tab("chat");
  }

  function detachFb() { Object.values(fbRefs).forEach((r) => r?.off?.()); fbRefs = {}; window.db = null; }
  window.detachFb = detachFb;

  function listenRoom(rid) {
    if (!window.db || isSessionLocked()) return;
    fbRefs.m?.off();
    fbRefs.m = window.db.ref("messages/" + rid).limitToLast(50);
    fbRefs.m.on("value", (s) => {
      if (!s.val()) return;
      window.state.msgs[rid] = Object.values(s.val()).sort((a, b) => (a.ts || 0) - (b.ts || 0));
      save();
      if (window.state.room.id === rid) renderChat();
    });
  }

  function connectFb(url, forceClaim = false) {
    const cl = String(url || "").trim().replace(/\/+$/, "");
    detachFb();
    if (!cl || isSessionLocked()) return;

    const start = async () => {
      try {
        const old = fbApp;
        fbApp = firebase.initializeApp({ databaseURL: cl }, "zn_" + Date.now());
        old?.delete().catch(() => {});
        try { await fbApp.auth?.().signInAnonymously(); } catch (_) {}
        window.db = fbApp.database();

        const myNick = cleanNick(window.state.user.nick);
        const snap = await window.db.ref("active_sessions/" + myNick).once("value");
        const existing = snap.val();
        if (!forceClaim && existing?.deviceId && existing.deviceId !== getDeviceId() && Date.now() - Number(existing.ts || 0) < 180000) {
          enforceKick(myNick, existing);
          return;
        }
        claimSession(myNick, false);

        fbRefs.sess = window.db.ref("active_sessions/" + myNick);
        fbRefs.sess.on("value", (s) => {
          const r = s.val();
          if (r?.deviceId && (r.deviceId !== getDeviceId() || (r.sessionId && r.sessionId !== getSessionId()))) enforceKick(myNick, r);
        });

        const id = await ensureE2E();
        if (id.pubJwk) window.db.ref("users/" + myNick).set({ nick: myNick, nome: window.state.user.nome, e2ePub: id.pubJwk, appVersion: APP_VERSION }).catch(() => {});

        fbRefs.users = window.db.ref("users");
        fbRefs.users.on("value", (s) => {
          const all = s.val() || {};
          const map = getPeerKeys();
          Object.keys(all).forEach((k) => { if (all[k]?.e2ePub) map[cleanNick(k)] = all[k].e2ePub; });
          localStorage.setItem(E2E_PEERS_KEY, JSON.stringify(map));
          keyCache.clear();
        });

        fbRefs.rad = window.db.ref("radar_vip");
        fbRefs.rad.on("value", (s) => { window.state.peers = s.val() || {}; renderVip(); });

        fbRefs.vip = window.db.ref("vip_users/" + myNick);
        fbRefs.vip.on("value", (s) => {
          const v = s.val();
          if (v?.until && Number(v.until) > Number(window.state.vipUntil || 0)) { applyVip(v.plan, Number(v.until)); toast("🎉 Seu plano VIP foi aprovado!"); }
        });

        fbRefs.vreq = window.db.ref("vip_requests");
        fbRefs.vreq.on("value", (s) => { onlineVipReqs = s.val() || {}; });

        fbRefs.vcfg = window.db.ref("app_config/vip");
        fbRefs.vcfg.on("value", (s) => { if (s.val()) { localStorage.setItem(VIP_CFG_KEY, JSON.stringify({ ...getVipCfg(), ...s.val() })); renderVip(); } });

        fbRefs.posts = window.db.ref("posts").limitToLast(20);
        fbRefs.posts.on("value", (s) => {
          if (s.val()) { window.state.posts = Object.values(s.val()).sort((a, b) => (b.ts || 0) - (a.ts || 0)); save(); renderFeed(); }
        });

        listenRoom(window.state.room.id);
        toast("🔥 Servidor online conectado!");
      } catch (_) { toast("URL Firebase inválida."); }
    };

    if (window.firebase?.database) return start();
    const load = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    load("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js")
      .then(() => load("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"))
      .then(() => load("https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js"))
      .then(start)
      .catch(() => toast("Sem internet para conectar ao servidor."));
  }
  window.connectFb = connectFb;

  function stopGps() {
    if (geoId !== null && navigator.geolocation) { navigator.geolocation.clearWatch(geoId); geoId = null; }
    if (window.db && !isSessionLocked()) window.db.ref("radar_vip/" + cleanNick(window.state.user.nick)).remove().catch(() => {});
    renderVip();
  }
  window.stopGps = stopGps;

  /* ------------------------------------------------------------------------
     7. PONTE RÁDIO LORA (USB-C OTG ANDROID + WEB SERIAL + BLUETOOTH BLE)
     ------------------------------------------------------------------------ */
  window.onZapNickUsbStatus = (st, msg) => {
    if ($("usb-st")) $("usb-st").textContent = st === "connected" ? "Conectado" : "Desconectado";
    if ($("usb-log")) $("usb-log").textContent = msg || st;
    toast(msg || st);
  };

  window.onZapNickUsbData = async (chunk) => {
    usbBuf += String(chunk || "");
    const lines = usbBuf.split(/\r?\n/);
    usbBuf = lines.pop() || "";
    for (const l of lines) {
      let txt = l.trim();
      if (!txt) continue;
      if (txt.startsWith("E2E1:") && getAirPass() && hasSubtle) {
        try {
          const [iv, ct] = txt.slice(5).split(":");
          txt = await decryptText(await derivePassKey(getAirPass(), "air-lora"), iv, ct);
        } catch (_) { txt = "🔒 [Chave LoRa incorreta]"; }
      }
      if ($("usb-log")) $("usb-log").textContent = "📡 Recebido: " + txt;
      pushMsg(window.state.room.id, { autor: "📡 Rádio LoRa", nick: "lora", texto: `📡 ${txt}` });
    }
  };

  /* ------------------------------------------------------------------------
     8. EVENTOS GERAIS
     ------------------------------------------------------------------------ */
  let logoTaps = 0, logoTimer = null;

  document.addEventListener("click", async (e) => {
    if (e.target.closest("#zn-logo")) {
      logoTaps++;
      clearTimeout(logoTimer);
      logoTimer = setTimeout(() => { logoTaps = 0; }, 1600);
      if (logoTaps >= 5) { logoTaps = 0; haptic(20); isAdminOn() ? openAdminPanel() : openAdminLogin(); }
      return;
    }

    const ck = e.target.closest("[data-ck]");
    if (ck) {
      const k = ck.dataset.ck, pin = window.state.kids.pin || "777";
      if (k === "C") calcExpr = "0";
      else if (k === "=") {
        if (calcExpr === pin || calcExpr === "777") { $("calc-mask").classList.remove("active"); calcExpr = "0"; return toast("ZapNick destravado!"); }
        try { calcExpr = /^[0-9+\-*/.() ]+$/.test(calcExpr) ? String(Function("return (" + calcExpr + ")")()) : "Erro"; } catch (_) { calcExpr = "Erro"; }
      } else calcExpr = calcExpr === "0" || calcExpr === "Erro" ? k : calcExpr + k;
      $("calc-disp").textContent = calcExpr;
      return;
    }

    const pk = e.target.closest("[data-pick-plan]");
    if (pk) { selectedPlan = pk.dataset.pickPlan; return renderVip(); }

    const tb = e.target.closest("[data-tab]");
    if (tb) return tab(tb.dataset.tab);

    const el = e.target.closest("[data-act]");
    if (!el) return;
    const a = el.dataset.act;

    if (a === "cls-m") document.querySelectorAll(".modal").forEach((m) => m.classList.remove("active"));
    if (a === "toggle-thm") { window.state.dark = !window.state.dark; save(); updHead(); }
    if (a === "stealth") { $("calc-mask").classList.add("active"); calcExpr = "0"; $("calc-disp").textContent = "0"; window.ZapNickAds?.refreshBanner?.(); }
    if (a === "open-adm") isAdminOn() ? openAdminPanel() : openAdminLogin();
    if (a === "open-kids") { $("k-on").checked = window.state.kids.on; $("k-gps").checked = window.state.kids.gps; $("k-pin").value = ""; $("m-kids").classList.add("active"); }
    if (a === "save-kids") {
      const on = $("k-on").checked, pin = $("k-pin").value.trim();
      if (window.state.kids.on && window.state.kids.pin && pin !== window.state.kids.pin) return toast("PIN incorreto.");
      if (on && !window.state.kids.on && !/^\d{4,6}$/.test(pin)) return toast("Crie um PIN de 4 a 6 números.");
      window.state.kids = { on, pin: on ? (window.state.kids.pin || pin) : "", gps: $("k-gps").checked };
      save();
      $("m-kids").classList.remove("active");
      refreshAll();
      window.ZapNickAds?.refreshBanner?.();
    }

    if (a === "pick-p") $("p-file").click();
    if (a === "clr-p") { pImg = ""; $("p-prev-w").style.display = "none"; }
    if (a === "pub-p") {
      const tx = $("p-in").value.trim();
      if (!tx && !pImg) return toast("Escreva algo ou anexe foto.");
      const p = { id: "p_" + Date.now(), ts: Date.now(), autor: window.state.user.nome, nick: cleanNick(window.state.user.nick), tempo: "Agora", texto: tx, img: pImg, likes: 0 };
      window.state.posts.unshift(p);
      $("p-in").value = ""; pImg = ""; $("p-prev-w").style.display = "none";
      save(); renderFeed(); haptic(18);
      if (window.db && !isSessionLocked()) window.db.ref("posts/" + p.id).set(p).catch(() => {});
    }
    if (a === "lk-p") { const p = window.state.posts.find((x) => x.id === el.dataset.id); if (p) { p.likes = (p.likes || 0) + 1; save(); renderFeed(); } }

    if (a === "add-c") {
      const n = cleanNick($("a-nick").value);
      if (!$("a-nick").value.trim()) return toast("Digite o @apelido.");
      const nm = $("a-name").value.trim() || "@" + n;
      if (!window.state.people.some((p) => p.nick === n)) window.state.people.unshift({ nome: nm, nick: n, bio: "Sem chip" });
      $("a-name").value = $("a-nick").value = "";
      save(); renderPeople();
      openRoom("dm_" + [cleanNick(window.state.user.nick), n].sort().join("_"), `${nm} (@${n})`);
    }
    if (a === "o-rm") { const r = window.state.rooms.find((x) => x.id === el.dataset.id); if (r) openRoom(r.id, r.title, r.sub); }
    if (a === "o-dm") { const n = cleanNick(el.dataset.n); openRoom("dm_" + [cleanNick(window.state.user.nick), n].sort().join("_"), `${el.dataset.nm || n} (@${n})`); }
    if (a === "new-g") {
      const c = Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
      const g = { id: "grp_" + c, code: c, title: $("g-name").value.trim() || "Grupo " + c };
      window.state.privateGroups.unshift(g); $("g-name").value = ""; save(); renderPeople();
      openRoom(g.id, `🔐 ${g.title}`, `Código: ${c}`);
    }
    if (a === "join-g") {
      const c = cleanCode($("g-code").value);
      if (c.length < 4) return toast("Código inválido.");
      let g = window.state.privateGroups.find((x) => x.code === c);
      if (!g) { g = { id: "grp_" + c, code: c, title: "Grupo " + c }; window.state.privateGroups.unshift(g); save(); renderPeople(); }
      $("g-code").value = "";
      openRoom(g.id, `🔐 ${g.title}`, `Código: ${c}`);
    }
    if (a === "o-g") { const g = window.state.privateGroups.find((x) => x.code === el.dataset.c); if (g) openRoom(g.id, `🔐 ${g.title}`, `Código: ${g.code}`); }
    if (a === "share-cur-g") copyText(window.state.room.id.replace(/^grp_/, ""), "Código do grupo copiado!");
    if (a === "pick-c") $("c-file").click();
    if (a === "invite") {
      const url = `${location.origin}${location.pathname}?add=${encodeURIComponent(cleanNick(window.state.user.nick))}`;
      if (nat()?.compartilhar) nat().compartilhar("Convite ZapNick", `Converse comigo sem chip no ZapNick: ${url}`);
      else copyText(url, "Link de convite copiado!");
    }

    if (a === "open-e2e") {
      const id = await ensureE2E();
      const rid = window.state.room.id;
      const m = $("m-e2e-info");
      m.innerHTML = `
        <div class="m-box">
          <div class="row between"><strong>🔐 Criptografia E2EE</strong><button type="button" class="btn b-s" data-act="cls-m">✕</button></div>
          <div class="log-box">Sua Fingerprint: <b>${esc(id.fingerprint)}</b></div>
          <input type="password" id="zn-rpass" class="in" value="${esc(getRoomPasses()[rid] || "")}" placeholder="Senha extra desta sala (opcional)" />
          <button type="button" class="btn b-g" id="zn-rpass-ok">Aplicar Senha E2EE</button>
        </div>
      `;
      m.classList.add("active");
      $("zn-rpass-ok").onclick = () => {
        const map = getRoomPasses();
        const v = $("zn-rpass").value.trim();
        if (v) map[rid] = v; else delete map[rid];
        localStorage.setItem(E2E_ROOM_PASS_KEY, JSON.stringify(map));
        keyCache.clear(); decryptedCache.clear();
        m.classList.remove("active");
        renderChat();
        toast(v ? "🔐 Senha E2EE aplicada!" : "Chave automática restaurada.");
      };
    }

    if (a === "save-air-pass") {
      const v = ($("zn-air-pass-in").value || "").trim();
      if (v) localStorage.setItem(E2E_AIR_PASS_KEY, v); else localStorage.removeItem(E2E_AIR_PASS_KEY);
      $("zn-air-st").textContent = v ? "🔐 AES-256" : "Livre";
      toast(v ? "🔐 Chave Sem Chip/LoRa ativa!" : "Chave removida.");
    }

    if (a === "ac-tx") {
      const txt = ($("ac-in").value || "").trim();
      if (!txt) return toast("Digite uma mensagem.");
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return toast("Áudio indisponível.");
      const ctx = new C(), osc = ctx.createOscillator();
      osc.frequency.value = $("ac-mode").value === "ultra" ? 18800 : 1600;
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
      $("ac-log").textContent = "✅ Sussurro transmitido: " + txt;
    }

    if (a === "usb-con") nat()?.conectarUsbOtg ? nat().conectarUsbOtg() : toast("Use o APK Android com cabo USB-C OTG.");
    if (a === "usb-dis") { nat()?.desconectarUsbOtg?.(); webSerialWriter = null; bleTxChar = null; window.onZapNickUsbStatus("disconnected", "Desconectado."); }
    if (a === "usb-serial") {
      if (!("serial" in navigator)) return toast("Disponível no Chrome/Edge desktop.");
      try {
        const port = await navigator.serial.requestPort();
        await port.open({ baudRate: 115200 });
        webSerialWriter = port.writable.getWriter();
        window.onZapNickUsbStatus("connected", "Conectado via USB Web Serial (115200)");
      } catch (_) {}
    }
    if (a === "usb-ble") {
      if (!navigator.bluetooth) return toast("Bluetooth Web indisponível.");
      try {
        const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ["6e400001-b5a3-f393-e0a9-e50e24dcca9e"] });
        const srv = await dev.gatt.connect();
        const svc = await srv.getPrimaryService("6e400001-b5a3-f393-e0a9-e50e24dcca9e");
        bleTxChar = await svc.getCharacteristic("6e400002-b5a3-f393-e0a9-e50e24dcca9e");
        const rx = await svc.getCharacteristic("6e400003-b5a3-f393-e0a9-e50e24dcca9e");
        await rx.startNotifications();
        rx.addEventListener("characteristicvaluechanged", (ev) => window.onZapNickUsbData(decUtf8.decode(ev.target.value)));
        window.onZapNickUsbStatus("connected", "Conectado BLE: " + (dev.name || "LoRa"));
      } catch (_) {}
    }
    if (a === "usb-tx") {
      const raw = ($("usb-in").value || "").trim();
      if (!raw) return;
      let out = raw;
      if (getAirPass() && hasSubtle) out = "E2E1:" + await encryptText(await derivePassKey(getAirPass(), "air-lora"), raw);
      if (nat()?.enviarUsbOtg) nat().enviarUsbOtg(out + "\n");
      else if (webSerialWriter) await webSerialWriter.write(encUtf8.encode(out + "\n"));
      else if (bleTxChar) await bleTxChar.writeValue(encUtf8.encode(out + "\n"));
      else return toast("Conecte uma placa LoRa primeiro.");
      $("usb-in").value = "";
      $("usb-log").textContent = "📤 Enviado: " + raw;
    }

    if (a === "copy-pix") copyText(getVipCfg().pixKey, "Chave Pix copiada!");
    if (a === "req-vip") {
      const cfg = getVipCfg();
      const nick = cleanNick(window.state.user.nick);
      const req = {
        nick,
        plan: selectedPlan,
        price: selectedPlan === "vitalicio" ? `R$ ${cfg.lifetimePrice}` : `R$ ${cfg.monthlyPrice}`,
        proof: ($("zn-vip-proof")?.value || "").trim() || "Sem observação",
        status: "pending",
        ts: Date.now()
      };
      const arr = JSON.parse(localStorage.getItem(VIP_REQ_KEY) || "[]").filter((x) => x.nick !== nick);
      arr.unshift(req);
      localStorage.setItem(VIP_REQ_KEY, JSON.stringify(arr.slice(0, 50)));
      if (window.db) window.db.ref("vip_requests/" + nick).set(req).catch(() => {});
      toast("📩 Pedido VIP enviado para aprovação do Admin!");
    }
    if (a === "redeem-vip") redeemVipCode($("zn-vip-code-in")?.value || "");

    if (a === "gps-tog") {
      if (window.state.kids.on && window.state.kids.gps) return toast("Bloqueado no Modo Kids.");
      if (Date.now() >= Number(window.state.vipUntil || 0)) return toast("Libere o VIP primeiro.");
      if (geoId !== null) return stopGps();
      nat()?.pedirPermissoes?.();
      geoId = navigator.geolocation?.watchPosition((pos) => {
        window.state.coords = { lat: pos.coords.latitude, lng: pos.coords.longitude, hora: new Date().toLocaleTimeString("pt-BR") };
        save(); renderVip();
        if (window.db && !isSessionLocked() && Date.now() - lastGpsSync > 12000) {
          lastGpsSync = Date.now();
          window.db.ref("radar_vip/" + cleanNick(window.state.user.nick)).set({
            nick: cleanNick(window.state.user.nick), nome: window.state.user.nome, lat: pos.coords.latitude, lng: pos.coords.longitude
          }).catch(() => {});
        }
      }, () => { stopGps(); toast("GPS negado."); }, { enableHighAccuracy: true });
      renderVip();
    }
    if (a === "send-gps") {
      if (!window.state.coords) return toast("Ative o GPS primeiro.");
      pushMsg(window.state.room.id, { texto: `📍 GPS VIP: https://www.google.com/maps?q=${window.state.coords.lat.toFixed(6)},${window.state.coords.lng.toFixed(6)}` });
      tab("chat");
    }

    if (a === "save-pr") {
      const oldNick = cleanNick(window.state.user.nick);
      const newNick = cleanNick($("i-nick").value);
      window.state.user.nome = $("i-name").value.trim() || "Usuário";
      window.state.user.nick = newNick;
      window.state.user.bio = $("i-bio").value.trim();
      save();
      if (window.db && oldNick !== newNick) {
        window.db.ref("active_sessions/" + oldNick).remove().catch(() => {});
        claimSession(newNick, true);
      }
      refreshAll();
      toast("Perfil salvo!");
    }
    if (a === "pwa-inst" && deferredInstall) { deferredInstall.prompt(); deferredInstall = null; }
    if (a === "kick-others") { claimSession(window.state.user.nick, true); toast("📲 Sessão única renovada só neste celular!"); }
    if (a === "copy-fp") { const id = await ensureE2E(); copyText(`🔐 ZapNick @${cleanNick(window.state.user.nick)}: ${id.fingerprint}`, "Fingerprint copiada!"); }
    if (a === "save-fb") { window.state.fbUrl = $("i-fb").value.trim(); save(); connectFb(window.state.fbUrl, true); }
    if (a === "clr-fb") { window.state.fbUrl = ""; save(); detachFb(); toast("Modo offline ativo."); }

    if (a === "bk-exp") {
      const id = await ensureE2E();
      const raw = { appVersion: APP_VERSION, state: window.state, e2e: { pubJwk: id.pubJwk, privJwk: id.privJwk }, peers: getPeerKeys(), passes: getRoomPasses() };
      const pass = prompt("Crie uma senha para criptografar o backup (ou deixe vazio):");
      if (pass === null) return;
      const out = pass.trim() && hasSubtle
        ? { znEnc: true, data: await encryptText(await derivePassKey(pass.trim(), "backup"), JSON.stringify(raw)) }
        : raw;
      const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
      const dl = document.createElement("a");
      dl.href = url;
      dl.download = `zapnick-v${APP_VERSION}-backup-${cleanNick(window.state.user.nick)}.json`;
      dl.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast("🔐 Backup exportado!");
    }
    if (a === "bk-imp") $("bk-file").click();
    if (a === "apply-upd") {
      swWaiting?.postMessage({ type: "SKIP_WAITING" });
      if ("caches" in window) { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); }
      location.reload();
    }
  });

  document.addEventListener("submit", (e) => {
    if (e.target.id !== "chat-form") return;
    e.preventDefault();
    const txt = $("c-in").value.trim();
    if (txt) { pushMsg(window.state.room.id, { texto: txt }); $("c-in").value = ""; }
  });

  $("n-search").oninput = renderPeople;
  $("p-file").onchange = async (e) => { if (e.target.files[0]) { pImg = await compImg(e.target.files[0]); $("p-prev").src = pImg; $("p-prev-w").style.display = "block"; } };
  $("c-file").onchange = async (e) => { if (e.target.files[0]) { pushMsg(window.state.room.id, { img: await compImg(e.target.files[0]) }); e.target.value = ""; } };
  $("bk-file").onchange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = async (ev) => {
      try {
        let d = JSON.parse(ev.target.result);
        if (d.znEnc && d.data) {
          const pass = prompt("Digite a senha do backup criptografado:");
          if (!pass) return;
          const [iv, ct] = d.data.split(":");
          d = JSON.parse(await decryptText(await derivePassKey(pass.trim(), "backup"), iv, ct));
        }
        if (d.state?.user?.nick) window.state = { ...window.state, ...d.state, version: APP_VERSION };
        if (d.e2e?.pubJwk) { localStorage.setItem(E2E_ID_KEY, JSON.stringify(d.e2e)); myE2E = null; await ensureE2E(); }
        if (d.peers) localStorage.setItem(E2E_PEERS_KEY, JSON.stringify(d.peers));
        if (d.passes) localStorage.setItem(E2E_ROOM_PASS_KEY, JSON.stringify(d.passes));
        save();
        if (window.state.fbUrl) connectFb(window.state.fbUrl, true);
        refreshAll();
        toast("📲 Conta transferida para este celular!");
      } catch (_) { toast("Senha incorreta ou backup inválido."); }
    };
    r.readAsText(f);
  };

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstall = e;
    if ($("zn-btn-install") && !isAndroidApk()) $("zn-btn-install").style.display = "inline-flex";
  });
  window.addEventListener("online", refreshSystem);
  window.addEventListener("offline", refreshSystem);

  async function boot() {
    getDeviceId();
    getSessionId();
    await ensureE2E();
    save();

    if ($("ver-lbl")) {
      $("ver-lbl").textContent = `ZapNick v${APP_VERSION} • ${isAndroidApk() ? "Android APK" : "GitHub Pages PWA"}`;
    }

    const sp = $("zapnick-splash");
    if (sp) setTimeout(() => { sp.classList.add("zn-hide"); setTimeout(() => sp.remove(), 500); }, 850);

    try {
      const q = new URLSearchParams(location.search);
      const addNick = q.get("add");
      if (addNick) {
        const n = cleanNick(addNick);
        if (!window.state.people.some((p) => p.nick === n)) window.state.people.unshift({ nome: "@" + n, nick: n, bio: "Convite" });
        save();
        history.replaceState({}, "", location.pathname);
        openRoom("dm_" + [cleanNick(window.state.user.nick), n].sort().join("_"), "@" + n);
      }
    } catch (_) {}

    fetch("./version.json?t=" + Date.now(), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => {
        if (!v?.versionName) return;
        $("ver-lbl").textContent = `ZapNick v${v.versionName} • ${isAndroidApk() ? "Android APK" : "GitHub Pages PWA"}`;
        const seen = localStorage.getItem("zapnick_seen_ver");
        if (seen && seen !== v.versionName) {
          $("upd-txt").textContent = `🚀 Nova versão v${v.versionName} disponível!`;
          $("upd-bar").classList.add("show");
        }
        localStorage.setItem("zapnick_seen_ver", v.versionName);
      })
      .catch(() => {});

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").then((reg) => {
        if (reg.waiting) { swWaiting = reg.waiting; $("upd-bar").classList.add("show"); }
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          nw?.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) { swWaiting = nw; $("upd-bar").classList.add("show"); }
          });
        });
      }).catch(() => {});
    }

    refreshAll();
    if (isSessionLocked()) {
      let info = null;
      try { info = JSON.parse(localStorage.getItem(KICKED_INFO_KEY) || "null"); } catch (_) {}
      enforceKick(window.state.user.nick, info);
      return;
    }
    if (window.state.fbUrl) connectFb(window.state.fbUrl, false);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

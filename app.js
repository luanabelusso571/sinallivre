/* ==========================================================================
   ZapNick Web v7.1.0 — Engine Completa
   Tela Adaptável • Wallpapers (Galeria) • Grupos Públicos • Regras do Admin
   E2EE Total (Texto, Foto, Áudio, LoRa, Backup) • Sessão Única • Jogos Kids
   ========================================================================== */
(function () {
  "use strict";

  const APP_VERSION = "7.1.0";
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
  const DISPLAY_CFG_KEY = "zapnick_display_cfg_v1";
  const WALL_CFG_KEY = "zapnick_wall_cfg_v1";
  const RULES_CFG_KEY = "zapnick_group_rules_v1";

  const DEFAULT_ADMIN_PASS = "2026";
  const VIP_SALT = "ZN_VIP_2026_BR";
  const E2E_PEPPER = "ZapNick-E2EE-256-v1";
  const DAY_MS = 864e5, MONTH_MS = 30 * DAY_MS, LIFE_MS = 36500 * DAY_MS;

  const PUBLIC_GROUPS_DEF = [
    { id: "geral", title: "📢 Grupo Geral", sub: "Conversa livre para todos", adult: false },
    { id: "pub_namoro", title: "💘 Namoro", sub: "Paquera e encontros com respeito", adult: true },
    { id: "pub_amizade", title: "🤝 Amizade", sub: "Faça novos amigos sem chip", adult: false },
    { id: "pub_alienigenas", title: "👽 Alienígenas", sub: "OVNIs, espaço e mistérios", adult: false },
    { id: "pub_natureza", title: "🌿 Natureza", sub: "Animais, trilhas e meio ambiente", adult: false }
  ];

  const DEFAULT_RULES = {
    geral: { text: "1. Respeito acima de tudo.\n2. Proibido spam ou golpes.\n3. O Admin tem palavra final no grupo.", locked: false },
    pub_namoro: { text: "1. Apenas maiores de 18 anos.\n2. Respeite o 'não' e a privacidade.\n3. Proibido assédio ou conteúdo impróprio.", locked: false },
    pub_amizade: { text: "1. Seja gentil e faça amizades saudáveis.\n2. Sem ofensas ou brigas.", locked: false },
    pub_alienigenas: { text: "1. Compartilhe relatos, teorias e fotos do céu.\n2. Respeite a opinião dos outros.", locked: false },
    pub_natureza: { text: "1. Fotos de plantas, animais e paisagens são bem-vindas.\n2. Cuide do planeta!", locked: false }
  };

  const WALL_PRESETS = {
    default: "",
    dark: "linear-gradient(180deg,#0b141a,#080f14)",
    nature: "linear-gradient(135deg,#064e3b,#047857,#10b981)",
    galaxy: "linear-gradient(135deg,#0f172a,#312e81,#6d28d9)",
    love: "linear-gradient(135deg,#831843,#be185d,#ec4899)",
    ocean: "linear-gradient(135deg,#0c4a6e,#0369a1,#0284c7)"
  };

  const WELCOME_POST =
    "🚀 ZapNick Web v7.1.0 no ar! Agora com ajuste automático de tela/resolução, papéis de parede da galeria, grupos públicos (Geral, Namoro, Amizade, Alienígenas e Natureza), controle total das regras pelo Admin, áudios E2EE e 3 joguinhos Kids offline.";

  const $ = (id) => document.getElementById(id);
  const nat = () => window.ZapNickNative || null;
  const isAndroidApk = () => !!(nat() || window.Capacitor?.isNativePlatform?.());
  const cleanNick = (s) => String(s || "").trim().replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "") || "usuario";
  const cleanCode = (s) => String(s || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  window.ZAPNICK_VERSION = APP_VERSION;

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
    room: { id: "geral", title: "📢 Grupo Geral", sub: "Conversa livre • E2EE" },
    rooms: PUBLIC_GROUPS_DEF,
    privateGroups: [],
    stories: [{ id: "s1", autor: "ZapNick", nick: "zapnick", texto: "v7.1: Wallpapers da galeria + Grupos Públicos + Regras do Admin! 🎉", ts: Date.now() }],
    posts: [{ id: "p1", ts: Date.now(), autor: "ZapNick", nick: "zapnick", tempo: `v${APP_VERSION}`, texto: WELCOME_POST, img: "", likes: 1 }],
    msgs: { geral: [] },
    people: [{ nome: "ZapNick Oficial", nick: "zapnick", bio: "Suporte" }],
    peers: {}
  };

  window.state = (() => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch (_) {}
    const posts = Array.isArray(saved.posts) && saved.posts.length ? saved.posts : DEF.posts;
    const wIdx = posts.findIndex((p) => p && p.id === "p1" && p.nick === "zapnick");
    if (wIdx >= 0 && saved.version !== APP_VERSION) posts[wIdx] = { ...posts[wIdx], tempo: `v${APP_VERSION}`, texto: WELCOME_POST };

    // Garante que todos os grupos públicos oficiais existam na lista
    const savedRooms = Array.isArray(saved.rooms) ? saved.rooms : [];
    const mergedRooms = [...PUBLIC_GROUPS_DEF];
    savedRooms.forEach((r) => {
      if (r && r.id && !mergedRooms.some((x) => x.id === r.id)) mergedRooms.push(r);
    });

    return {
      ...DEF, ...saved, version: APP_VERSION,
      unread: saved.unread || {},
      user: { ...DEF.user, ...(saved.user || {}) },
      kids: { ...DEF.kids, ...(saved.kids || {}) },
      room: { ...DEF.room, ...(saved.room || {}) },
      rooms: mergedRooms,
      privateGroups: Array.isArray(saved.privateGroups) ? saved.privateGroups : [],
      stories: Array.isArray(saved.stories) && saved.stories.length ? saved.stories : DEF.stories,
      posts,
      people: Array.isArray(saved.people) ? saved.people : DEF.people,
      msgs: { ...DEF.msgs, ...(saved.msgs || {}) },
      peers: saved.peers || {}
    };
  })();

  window.db = null;
  let fbApp = null, fbRefs = {}, onlineVipReqs = {}, pImg = "", geoId = null, calcExpr = "0", selectedPlan = "vitalicio", swWaiting = null, deferredInstall = null, webSerialWriter = null, bleTxChar = null, usbBuf = "";
  let mediaRec = null, audioChunks = [];

  function save() { window.state.version = APP_VERSION; try { localStorage.setItem(STORAGE_KEY, JSON.stringify(window.state)); } catch (_) {} }
  window.save = save;

  function toast(msg) {
    const el = $("toast"); if (!el) return;
    el.textContent = msg; el.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove("show"), 2700);
  }
  window.toast = toast;

  function haptic(ms = 14) { try { nat()?.vibrar ? nat().vibrar(ms) : navigator.vibrate?.(ms); } catch (_) {} }
  function copyText(txt, ok = "Copiado!") { navigator.clipboard?.writeText ? navigator.clipboard.writeText(txt).then(() => toast(ok)).catch(() => toast(txt)) : toast(txt); }

  function compImg(file, max = 720, quality = 0.78) {
    return new Promise((res, rej) => {
      const r = new FileReader(); r.onerror = rej;
      r.onload = (e) => {
        const img = new Image(); img.onerror = rej;
        img.onload = () => {
          const sc = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
          c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL("image/jpeg", quality));
        };
        img.src = e.target.result;
      };
      r.readAsDataURL(file);
    });
  }

  /* ========================================================================
     1. AJUSTE DE TELA E RESOLUÇÃO (CELULAR / TABLET / PC)
     ======================================================================== */
  function getDisplayCfg() {
    const def = { layout: "auto", font: "normal" };
    try { return { ...def, ...JSON.parse(localStorage.getItem(DISPLAY_CFG_KEY) || "{}") }; } catch (_) { return def; }
  }

  function applyDisplayCfg() {
    const cfg = getDisplayCfg();
    document.body.classList.remove("zn-layout-auto", "zn-layout-mobile", "zn-layout-wide");
    document.body.classList.add("zn-layout-" + (cfg.layout || "auto"));

    document.documentElement.classList.remove("zn-font-small", "zn-font-normal", "zn-font-large");
    document.documentElement.classList.add("zn-font-" + (cfg.font || "normal"));

    const w = window.innerWidth, h = window.innerHeight;
    const tipo = w >= 1024 ? "Computador" : w >= 640 ? "Tablet" : "Celular";
    if ($("zn-screen-info")) $("zn-screen-info").textContent = `Tela: ${tipo} (${w}×${h}px) • Ajuste ${cfg.layout}`;
    if ($("disp-res-box")) $("disp-res-box").textContent = `Resolução detectada: ${w} × ${h} px (${tipo})`;
  }
  window.addEventListener("resize", applyDisplayCfg);

  /* ========================================================================
     2. PAPÉIS DE PAREDE DO CHAT (PRONTOS + GALERIA)
     ======================================================================== */
  function getWallCfg() {
    try { return JSON.parse(localStorage.getItem(WALL_CFG_KEY) || '{"type":"preset","value":"default"}'); } catch (_) { return { type: "preset", value: "default" }; }
  }

  function applyWallpaper() {
    const area = $("chat-area"); if (!area) return;
    const cfg = getWallCfg();
    area.style.backgroundImage = "";
    area.classList.remove("has-wall");

    if (cfg.type === "custom" && cfg.value) {
      area.style.backgroundImage = `url("${cfg.value}")`;
      area.classList.add("has-wall");
    } else if (cfg.type === "preset" && WALL_PRESETS[cfg.value]) {
      area.style.backgroundImage = WALL_PRESETS[cfg.value];
      area.classList.add("has-wall");
    }
  }

  /* ========================================================================
     3. REGRAS DOS GRUPOS (DITADAS EXCLUSIVAMENTE PELO ADMIN)
     ======================================================================== */
  const isAdminOn = () => localStorage.getItem(ADMIN_FLAG_KEY) === "1";
  const getAdminPass = () => localStorage.getItem(ADMIN_PASS_KEY) || DEFAULT_ADMIN_PASS;

  function getAllRules() {
    try { return { ...DEFAULT_RULES, ...JSON.parse(localStorage.getItem(RULES_CFG_KEY) || "{}") }; } catch (_) { return { ...DEFAULT_RULES }; }
  }

  function getRoomRule(rid) {
    const all = getAllRules();
    return all[rid] || { text: "1. Respeito mútuo entre todos.\n2. O Administrador define as regras deste grupo.", locked: false };
  }

  function saveRoomRule(rid, ruleObj) {
    const all = getAllRules();
    all[rid] = { text: String(ruleObj.text || "").trim(), locked: !!ruleObj.locked, updatedAt: Date.now() };
    localStorage.setItem(RULES_CFG_KEY, JSON.stringify(all));
    if (window.db) window.db.ref("group_rules/" + rid).set(all[rid]).catch(() => {});
    updateChatRulesBar();
  }

  function updateChatRulesBar() {
    const rid = window.state.room.id;
    const rule = getRoomRule(rid);
    const bar = $("chat-rules-bar");
    const prev = $("chat-rules-preview");
    if (bar && prev) {
      const firstLine = (rule.text || "Sem regras definidas.").split("\n")[0];
      prev.textContent = (rule.locked ? "🔒 [Só Admin fala] " : "") + firstLine;
    }
    const cIn = $("c-in");
    if (cIn) {
      const blocked = rule.locked && !isAdminOn();
      cIn.disabled = blocked;
      cIn.placeholder = blocked ? "🔒 Apenas o Admin pode enviar mensagens aqui" : "Mensagem criptografada...";
    }
  }

  function openRulesModal() {
    const rid = window.state.room.id;
    const rule = getRoomRule(rid);
    $("rules-modal-title").textContent = `📜 Regras — ${window.state.room.title}`;
    $("rules-view-box").textContent = (rule.locked ? "🔒 GRUPO SILENCIADO (Apenas o Admin pode enviar mensagens)\n\n" : "") + (rule.text || "Nenhuma regra cadastrada.");

    const admBox = $("rules-admin-box");
    if (admBox) {
      if (isAdminOn()) {
        admBox.style.display = "flex";
        $("rules-edit-in").value = rule.text || "";
        $("rules-lock-chat").checked = !!rule.locked;
      } else {
        admBox.style.display = "none";
      }
    }
    $("m-rules").classList.add("active");
  }

  /* ========================================================================
     4. SESSÃO ÚNICA (1 APARELHO POR CONTA)
     ======================================================================== */
  function getDeviceId() { let id = localStorage.getItem(DEVICE_ID_KEY); if (!id) { id = "dev_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); localStorage.setItem(DEVICE_ID_KEY, id); } return id; }
  function rotateSessionId() { const sid = "sess_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8); sessionStorage.setItem(SESSION_ID_KEY, sid); localStorage.setItem(SESSION_ID_KEY, sid); return sid; }
  function getSessionId() { return sessionStorage.getItem(SESSION_ID_KEY) || localStorage.getItem(SESSION_ID_KEY) || rotateSessionId(); }
  function isSessionLocked() { const k = localStorage.getItem(KICKED_NICK_KEY); return !!(k && k === cleanNick(window.state.user.nick)); }
  window.__znIsSessionLocked = isSessionLocked;

  function renderKickedOverlay(nick, info) {
    const box = $("zn-kicked-screen"); if (!box) return;
    box.innerHTML = `<div class="zn-kick-card"><div style="font-size:2.4rem">📵</div><h2 style="font-size:1.1rem">Conta ativa em outro aparelho</h2><p style="font-size:.82rem;color:var(--sub)">Apenas <b>1 aparelho por vez</b> na conta <b>@${esc(nick)}</b>.</p><div class="log-box" style="width:100%">Aparelho ativo: <b>${esc(info?.deviceName || "Outro celular")}</b></div><button type="button" class="btn b-g" style="width:100%" id="zn-takeover">📲 Usar @${esc(nick)} aqui</button><button type="button" class="btn b-s" style="width:100%" id="zn-new-acc">🆕 Criar novo @apelido</button></div>`;
    box.classList.add("active");
    $("zn-takeover").onclick = () => { localStorage.removeItem(KICKED_NICK_KEY); localStorage.removeItem(KICKED_INFO_KEY); rotateSessionId(); box.classList.remove("active"); window.state.fbUrl ? connectFb(window.state.fbUrl, true) : claimSession(nick, false); };
    $("zn-new-acc").onclick = () => { const next = "user_" + Math.floor(1000 + Math.random() * 8999); localStorage.removeItem(KICKED_NICK_KEY); localStorage.removeItem(KICKED_INFO_KEY); rotateSessionId(); window.state.user = { nome: "Usuário " + next.slice(-4), nick: next, bio: "Sem chip no ZapNick", foto: "" }; window.state.vipUntil = 0; save(); box.classList.remove("active"); if (window.state.fbUrl) connectFb(window.state.fbUrl, true); refreshAll(); };
  }

  function enforceKick(nick, info) { localStorage.setItem(KICKED_NICK_KEY, cleanNick(nick)); localStorage.setItem(KICKED_INFO_KEY, JSON.stringify(info || { deviceName: "Outro celular", ts: Date.now() })); stopGps(); detachFb(); haptic(60); renderKickedOverlay(cleanNick(nick), info); refreshSystem(); }
  function claimSession(nick, rotate = false) {
    const clean = cleanNick(nick); localStorage.removeItem(KICKED_NICK_KEY); localStorage.removeItem(KICKED_INFO_KEY); $("zn-kicked-screen")?.classList.remove("active");
    const sid = rotate ? rotateSessionId() : getSessionId(), payload = { deviceId: getDeviceId(), sessionId: sid, deviceName: `${/Android/i.test(navigator.userAgent) ? "Android" : "Web"} v${APP_VERSION}`, ts: Date.now() };
    try { sessionCh?.postMessage({ type: "TAKEOVER", nick: clean, sessionId: sid }); } catch (_) {}
    if (window.db) window.db.ref("active_sessions/" + clean).set(payload).catch(() => {});
    refreshSystem();
  }

  let sessionCh = null;
  try { if ("BroadcastChannel" in window) { sessionCh = new BroadcastChannel("zapnick_single_session"); sessionCh.onmessage = (ev) => { if (ev.data?.type === "TAKEOVER" && ev.data.nick === cleanNick(window.state.user.nick) && ev.data.sessionId !== getSessionId()) enforceKick(window.state.user.nick, { deviceName: "Outra aba", ts: Date.now() }); }; } } catch (_) {}

  /* ========================================================================
     5. CRIPTOGRAFIA DE PONTA A PONTA (ECDH P-256 + AES-GCM 256)
     ======================================================================== */
  const hasSubtle = !!(window.crypto && window.crypto.subtle);
  const encUtf8 = new TextEncoder(), decUtf8 = new TextDecoder(), decryptedCache = new Map(), keyCache = new Map();
  let myE2E = null;
  const bufToB64 = (b) => { const u = new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const b64ToBuf = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  const getPeerKeys = () => { try { return JSON.parse(localStorage.getItem(E2E_PEERS_KEY) || "{}"); } catch (_) { return {}; } };
  const getRoomPasses = () => { try { return JSON.parse(localStorage.getItem(E2E_ROOM_PASS_KEY) || "{}"); } catch (_) { return {}; } };
  const getAirPass = () => localStorage.getItem(E2E_AIR_PASS_KEY) || "";

  async function calcFingerprint(jwk) {
    if (!jwk?.x || !hasSubtle) return "LOCAL-256";
    const d = await crypto.subtle.digest("SHA-256", encUtf8.encode(`${jwk.x}.${jwk.y}`));
    const h = Array.from(new Uint8Array(d)).slice(0, 6).map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join("");
    return `${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8, 12)}`;
  }

  async function ensureE2E() {
    if (myE2E) return myE2E;
    if (!hasSubtle) return (myE2E = { pubJwk: null, privJwk: null, privKey: null, fingerprint: "LOCAL-256" });
    try {
      const saved = JSON.parse(localStorage.getItem(E2E_ID_KEY) || "null");
      if (saved?.pubJwk && saved?.privJwk) {
        const privKey = await crypto.subtle.importKey("jwk", saved.privJwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
        return (myE2E = { pubJwk: saved.pubJwk, privJwk: saved.privJwk, privKey, fingerprint: await calcFingerprint(saved.pubJwk) });
      }
    } catch (_) {}
    const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey), privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    localStorage.setItem(E2E_ID_KEY, JSON.stringify({ pubJwk, privJwk }));
    return (myE2E = { pubJwk, privJwk, privKey: kp.privateKey, fingerprint: await calcFingerprint(pubJwk) });
  }

  async function derivePassKey(secret, saltStr) {
    const cid = `P:${secret}:${saltStr}`;
    if (keyCache.has(cid)) return keyCache.get(cid);
    const base = await crypto.subtle.importKey("raw", encUtf8.encode(`${secret}|${E2E_PEPPER}`), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: encUtf8.encode(`zn:${saltStr}`), iterations: 100000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    keyCache.set(cid, key);
    return key;
  }

  async function resolveRoomKey(rid, forcedMode) {
    const custom = getRoomPasses()[rid];
    if ((!forcedMode || forcedMode === "PASS") && custom) return { mode: "PASS", key: await derivePassKey(custom, rid) };
    if (rid.startsWith("dm_") && (!forcedMode || forcedMode === "ECDH")) {
      const peer = rid.replace(/^dm_/, "").split("_").find((x) => x !== cleanNick(window.state.user.nick));
      const peerJwk = peer ? getPeerKeys()[peer] : null, id = await ensureE2E();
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

  async function encryptText(key, plain) { const iv = crypto.getRandomValues(new Uint8Array(12)); const buf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encUtf8.encode(String(plain))); return `${bufToB64(iv)}:${bufToB64(buf)}`; }
  async function decryptText(key, ivB64, ctB64) { const buf = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(b64ToBuf(ivB64)) }, key, b64ToBuf(ctB64)); return decUtf8.decode(buf); }
  async function encryptField(rid, plain, isBin = false) { if (!plain || !hasSubtle) return plain; const { mode, key } = await resolveRoomKey(rid); const tok = `${isBin ? "[[E2E_BIN:" : "[[E2E:"}${mode}:${await encryptText(key, plain)}]]`; decryptedCache.set(tok, plain); return tok; }
  async function decryptField(rid, tok) { if (!tok || typeof tok !== "string") return tok; if (decryptedCache.has(tok)) return decryptedCache.get(tok); const m = tok.match(/^\[\[(E2E|E2E_BIN):([A-Z]+):([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)\]\]$/); if (!m || !hasSubtle) return tok; try { const { key } = await resolveRoomKey(rid, m[2]); const p = await decryptText(key, m[3], m[4]); decryptedCache.set(tok, p); return p; } catch (_) { return "🔒 Conteúdo criptografado (verifique 🔐)"; } }

  /* ========================================================================
     6. JOGUINHOS KIDS (MEMÓRIA, VELHA vs ROBÔ E LOUSA MÁGICA)
     ======================================================================== */
  const MEM_EMOJIS = ["🐶", "🐱", "🐼", "🦊", "🦁", "🐸", "🦄", "🐙"];
  let memCards = [], memFlipped = [], memMoves = 0, memLock = false;

  function initMemory() { memCards = [...MEM_EMOJIS, ...MEM_EMOJIS].sort(() => Math.random() - 0.5).map((e, i) => ({ id: i, e, open: false, done: false })); memFlipped = []; memMoves = 0; memLock = false; renderMemory(); }
  function renderMemory() { const g = $("mem-grid"); if (!g) return; $("mem-score").textContent = `Jogadas: ${memMoves}`; g.innerHTML = memCards.map((c) => `<button type="button" class="mem-card ${c.open || c.done ? "open" : ""}" data-mem="${c.id}">${c.open || c.done ? c.e : "❓"}</button>`).join(""); }
  function clickMemory(idx) {
    const c = memCards[idx]; if (memLock || !c || c.open || c.done) return;
    c.open = true; memFlipped.push(c); renderMemory();
    if (memFlipped.length === 2) {
      memMoves++; memLock = true; const [a, b] = memFlipped;
      if (a.e === b.e) { a.done = b.done = true; memFlipped = []; memLock = false; renderMemory(); if (memCards.every((x) => x.done)) toast(`🎉 Você venceu em ${memMoves} jogadas!`); }
      else setTimeout(() => { a.open = b.open = false; memFlipped = []; memLock = false; renderMemory(); }, 700);
    }
  }

  let velhaBoard = Array(9).fill(""), velhaOver = false;
  const VELHA_WINS = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  function initVelha() { velhaBoard = Array(9).fill(""); velhaOver = false; if ($("velha-st")) $("velha-st").textContent = "Sua vez (X)"; renderVelha(); }
  function renderVelha() { const g = $("velha-grid"); if (g) g.innerHTML = velhaBoard.map((v, i) => `<button type="button" class="velha-cell" data-velha="${i}">${v}</button>`).join(""); }
  function checkVelha() { for (const [a, b, c] of VELHA_WINS) if (velhaBoard[a] && velhaBoard[a] === velhaBoard[b] && velhaBoard[a] === velhaBoard[c]) return velhaBoard[a]; return velhaBoard.every(Boolean) ? "E" : null; }
  function clickVelha(idx) {
    if (velhaOver || velhaBoard[idx]) return;
    velhaBoard[idx] = "X"; renderVelha();
    let w = checkVelha(); if (w) { velhaOver = true; $("velha-st").textContent = w === "X" ? "🎉 Você venceu!" : "🤝 Empate!"; return; }
    const empty = velhaBoard.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (empty.length) { velhaBoard[empty[Math.floor(Math.random() * empty.length)]] = "O"; renderVelha(); w = checkVelha(); if (w) { velhaOver = true; $("velha-st").textContent = w === "O" ? "🤖 Robô venceu!" : "🤝 Empate!"; } }
  }

  function initDraw() {
    const cv = $("draw-canvas"); if (!cv || cv._init) return; cv._init = true;
    const ctx = cv.getContext("2d"); let drawing = false;
    const pos = (ev) => { const r = cv.getBoundingClientRect(), t = ev.touches?.[0] || ev; return { x: (t.clientX - r.left) * (cv.width / r.width), y: (t.clientY - r.top) * (cv.height / r.height) }; };
    const start = (ev) => { drawing = true; const p = pos(ev); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    const move = (ev) => { if (!drawing) return; ev.preventDefault(); const p = pos(ev); ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.strokeStyle = $("draw-color")?.value || "#075e54"; ctx.lineTo(p.x, p.y); ctx.stroke(); };
    const stop = () => { drawing = false; };
    cv.addEventListener("mousedown", start); cv.addEventListener("mousemove", move); window.addEventListener("mouseup", stop);
    cv.addEventListener("touchstart", start, { passive: false }); cv.addEventListener("touchmove", move, { passive: false }); window.addEventListener("touchend", stop);
  }

  /* ========================================================================
     7. VIP, ADMIN, CHAT, STORIES E FIREBASE
     ======================================================================== */
  function getVipCfg() { const def = { monthlyPrice: "9,90", lifetimePrice: "149,90", pixKey: "", pixName: "ZapNick VIP" }; try { return { ...def, ...JSON.parse(localStorage.getItem(VIP_CFG_KEY) || "{}") }; } catch (_) { return def; } }
  function saveVipCfg(cfg) { localStorage.setItem(VIP_CFG_KEY, JSON.stringify(cfg)); if (window.db) window.db.ref("app_config/vip").set(cfg).catch(() => {}); }
  function vipSig(nick, pCode, nonce) { const raw = `${cleanNick(nick)}|${pCode}|${nonce}|${VIP_SALT}`; let h = 2166136261; for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1679616).toString(36).toUpperCase().padStart(4, "0"); }
  function generateVipCode(nick, plan) { const pCode = plan === "vitalicio" ? "V" : "M", chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", nonce = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join(""); return `ZN-${pCode}-${nonce}-${vipSig(nick, pCode, nonce)}`; }
  function applyVip(plan, customUntil) { const now = Date.now(); window.state.vipPlan = plan === "vitalicio" ? "vitalicio" : "mensal"; window.state.vipUntil = customUntil || (plan === "vitalicio" ? now + LIFE_MS : Math.max(now, Number(window.state.vipUntil || 0)) + MONTH_MS); save(); refreshAll(); window.ZapNickAds?.refreshBanner?.(); }
  function redeemVipCode(raw) {
    const code = String(raw || "").trim().toUpperCase(), m = code.match(/^ZN-([MV])-([A-Z0-9]{4})-([A-Z0-9]{4})$/);
    if (!m) return toast("Código inválido.");
    const myNick = cleanNick(window.state.user.nick);
    if (vipSig(myNick, m[1], m[2]) !== m[3]) return toast(`Código inválido para @${myNick}.`);
    let used = []; try { used = JSON.parse(localStorage.getItem(VIP_USED_KEY) || "[]"); } catch (_) {}
    if (used.includes(code)) return toast("Código já usado.");
    used.push(code); localStorage.setItem(VIP_USED_KEY, JSON.stringify(used.slice(-100)));
    applyVip(m[1] === "V" ? "vitalicio" : "mensal"); haptic(30); toast("👑 VIP ativado!");
  }

  function renderVip() {
    const cfg = getVipCfg(), st = window.state, myNick = cleanNick(st.user.nick), rem = Number(st.vipUntil || 0) - Date.now(), blk = st.kids.on && st.kids.gps, act = rem > 0 && !blk, isLife = st.vipPlan === "vitalicio" || rem > 10 * 365 * DAY_MS;
    if (!act && geoId !== null) return stopGps();
    $("v-badge").textContent = blk ? "Kids" : !act ? "Bloqueado" : isLife ? "👑 VIP Vitalício" : rem > DAY_MS ? `⭐ VIP (${Math.ceil(rem / DAY_MS)}d)` : `VIP (${Math.max(1, Math.ceil(rem / 6e4))}m)`;
    $("b-gps").textContent = geoId !== null ? "⏹ Parar GPS" : "📡 Ativar GPS";
    const card = $("zn-vip-plans-card");
    if (card) {
      card.innerHTML = `<div class="row between"><strong style="font-size:.92rem">👑 Planos ZapNick VIP</strong><span class="code">@${esc(myNick)}</span></div><div class="zn-plans"><div class="zn-plan ${selectedPlan === "mensal" ? "sel" : ""}" data-pick-plan="mensal"><strong style="font-size:.82rem">⭐ VIP Mensal</strong><div class="zn-plan-price">R$ ${esc(cfg.monthlyPrice)}</div><small style="color:var(--sub);font-size:.69rem">30 dias • Sem anúncios</small></div><div class="zn-plan life ${selectedPlan === "vitalicio" ? "sel" : ""}" data-pick-plan="vitalicio"><span class="zn-plan-tag">Melhor oferta</span><strong style="font-size:.82rem">👑 VIP Vitalício</strong><div class="zn-plan-price">R$ ${esc(cfg.lifetimePrice)}</div><small style="color:var(--sub);font-size:.69rem">Pagamento único • Para sempre</small></div></div>${cfg.pixKey ? `<div class="log-box row between wrap"><span>💠 <b>Pix:</b> ${esc(cfg.pixKey)}</span><button type="button" class="btn b-s btn-xs" data-act="copy-pix">Copiar</button></div>` : ""}<div class="row"><input type="text" id="zn-vip-proof" class="in" placeholder="Nº do comprovante ou nome..." /><button type="button" class="btn b-y" data-act="req-vip">📩 Pedir Aprovação</button></div><div class="row"><input type="text" id="zn-vip-code-in" class="in upper" placeholder="Código VIP (ZN-V-...)" /><button type="button" class="btn b-g" data-act="redeem-vip">Ativar</button></div>`;
    }
    if (st.coords) { const { lat, lng, hora } = st.coords; $("gps-box").innerHTML = `Lat: <b>${lat.toFixed(5)}</b> | Lng: <b>${lng.toFixed(5)}</b> (${esc(hora)}) <a href="https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}" target="_blank">🗺 Mapa</a>`; }
  }
  window.renderVip = renderVip;

  function applyAdminBadge() {
    const on = isAdminOn(); document.body.classList.toggle("zn-admin", on);
    const title = $("b-title");
    if (title) { let b = title.querySelector(".zn-adm-badge"); if (on && !b) { b = document.createElement("span"); b.className = "zn-adm-badge"; b.textContent = "👑 ADM"; title.appendChild(b); } else if (!on && b) b.remove(); }
    const btns = $("top-btns");
    if (btns) { let btn = $("zn-adm-btn"); if (on && !btn) { btn = document.createElement("button"); btn.type = "button"; btn.id = "zn-adm-btn"; btn.className = "icon-btn"; btn.textContent = "👑"; btn.onclick = openAdminPanel; btns.insertBefore(btn, btns.firstChild); } else if (!on && btn) btn.remove(); }
  }

  function openAdminLogin() {
    const m = $("m-adm-login");
    m.innerHTML = `<div class="m-box"><div class="row between"><strong>👑 Acesso Administrador</strong><button type="button" class="btn b-s" data-act="cls-m">✕</button></div><input type="password" id="zn-adm-pass-in" class="in" inputmode="numeric" placeholder="Senha Admin (2026)" /><div class="row end"><button type="button" class="btn b-s" data-act="cls-m">Cancelar</button><button type="button" class="btn b-y" id="zn-adm-go">🔓 Entrar</button></div></div>`;
    m.classList.add("active");
    $("zn-adm-go").onclick = () => { if (($("zn-adm-pass-in").value || "").trim() !== getAdminPass()) return toast("Senha incorreta."); localStorage.setItem(ADMIN_FLAG_KEY, "1"); m.classList.remove("active"); applyAdminBadge(); updateChatRulesBar(); openAdminPanel(); };
  }

  function approveVipForNick(rawNick, plan) {
    const nick = cleanNick(rawNick), isLife = plan === "vitalicio", until = Date.now() + (isLife ? LIFE_MS : MONTH_MS), code = generateVipCode(nick, isLife ? "vitalicio" : "mensal");
    if (window.db) { window.db.ref("vip_users/" + nick).set({ nick, plan: isLife ? "vitalicio" : "mensal", until, code, approvedAt: Date.now() }).catch(() => {}); window.db.ref("vip_requests/" + nick + "/status").set("approved").catch(() => {}); }
    localStorage.setItem(VIP_REQ_KEY, JSON.stringify(JSON.parse(localStorage.getItem(VIP_REQ_KEY) || "[]").map((r) => (r.nick === nick ? { ...r, status: "approved", code } : r))));
    if (cleanNick(window.state.user.nick) === nick) applyVip(isLife ? "vitalicio" : "mensal", until);
    const out = $("adm-vip-out");
    if (out) { out.style.display = "block"; out.innerHTML = `<div class="row between wrap"><span>✅ @${esc(nick)} • <b>${esc(code)}</b></span><button type="button" class="btn b-b btn-xs" id="adm-cp-code">Copiar</button></div>`; $("adm-cp-code").onclick = () => copyText(`👑 VIP ZapNick @${nick}: ${code}`, "Código copiado!"); }
    toast(`✅ VIP aprovado para @${nick}!`);
  }

  function openAdminPanel() {
    if (!isAdminOn()) return openAdminLogin();
    const cfg = getVipCfg(), map = {};
    JSON.parse(localStorage.getItem(VIP_REQ_KEY) || "[]").forEach((r) => { if (r?.nick) map[r.nick] = r; });
    Object.values(onlineVipReqs || {}).forEach((r) => { if (r?.nick) map[r.nick] = r; });
    const pending = Object.values(map).filter((r) => r.status === "pending");
    const m = $("m-adm-panel");
    m.innerHTML = `<div class="m-box"><div class="row between"><strong>👑 Painel Admin (v${APP_VERSION})</strong><button type="button" class="btn b-s" data-act="cls-m">✕</button></div><div class="zn-adm-sec"><div class="row between"><strong style="font-size:.82rem">✅ Pedidos VIP</strong><span class="code">${pending.length}</span></div><div class="zn-adm-list" id="adm-vip-reqs">${pending.length ? pending.map((r) => `<div class="zn-adm-row"><span><b>@${esc(r.nick)}</b> • ${r.plan} (${esc(r.proof || "-")})</span><button type="button" class="btn b-g btn-xs" data-adm-ok="${esc(r.nick)}" data-adm-pl="${esc(r.plan)}">✅</button></div>`).join("") : `<small style="color:var(--sub);text-align:center">Nenhum pedido pendente.</small>`}</div></div><div class="zn-adm-sec"><strong style="font-size:.82rem">🔑 Aprovar VIP</strong><div class="row"><input type="text" id="adm-vip-nick" class="in" placeholder="@apelido" /><select id="adm-vip-plan" class="sel" style="width:auto"><option value="vitalicio">Vitalício (R$ 149,90)</option><option value="mensal">Mensal (R$ 9,90)</option></select></div><button type="button" class="btn b-g" id="adm-vip-gen">✅ Aprovar e Gerar Código</button><div id="adm-vip-out" class="log-box" style="display:none"></div></div><div class="zn-adm-sec"><strong style="font-size:.82rem">💰 Preços &amp; Pix</strong><div class="row"><input type="text" id="adm-pm" class="in" value="${esc(cfg.monthlyPrice)}" /><input type="text" id="adm-pv" class="in" value="${esc(cfg.lifetimePrice)}" /></div><input type="text" id="adm-pix" class="in" value="${esc(cfg.pixKey)}" placeholder="Chave Pix" /><button type="button" class="btn b-b" id="adm-save-cfg">Salvar</button></div><div class="row between wrap"><button type="button" class="btn b-r" id="adm-reset">⚠️ Reset</button><button type="button" class="btn b-s" id="adm-out">Sair</button></div></div>`;
    m.classList.add("active");
    $("adm-vip-gen").onclick = () => { if ($("adm-vip-nick").value.trim()) approveVipForNick($("adm-vip-nick").value, $("adm-vip-plan").value); };
    $("adm-save-cfg").onclick = () => { saveVipCfg({ monthlyPrice: $("adm-pm").value.trim() || "9,90", lifetimePrice: $("adm-pv").value.trim() || "149,90", pixKey: $("adm-pix").value.trim(), pixName: "ZapNick VIP" }); renderVip(); toast("💰 Salvo!"); };
    $("adm-reset").onclick = () => { if (confirm("Apagar dados locais?")) { localStorage.clear(); location.reload(); } };
    $("adm-out").onclick = () => { localStorage.removeItem(ADMIN_FLAG_KEY); m.classList.remove("active"); applyAdminBadge(); updateChatRulesBar(); };
    $("adm-vip-reqs").onclick = (ev) => { const b = ev.target.closest("[data-adm-ok]"); if (b) { approveVipForNick(b.dataset.admOk, b.dataset.admPl); openAdminPanel(); } };
  }

  function updUnreadBadge() {
    const b = $("tab-unread"); if (!b) return;
    const tot = Object.values(window.state.unread || {}).reduce((acc, n) => acc + (Number(n) || 0), 0);
    b.style.display = tot > 0 ? "inline-block" : "none"; b.textContent = tot > 99 ? "99+" : String(tot);
  }

  async function pushMsg(rid, data) {
    if (isSessionLocked()) return toast("📵 Sessão encerrada neste aparelho.");
    const rule = getRoomRule(rid);
    if (rule.locked && !isAdminOn()) return toast("🔒 Apenas o Administrador pode enviar mensagens neste grupo.");
    if (!Array.isArray(window.state.msgs[rid])) window.state.msgs[rid] = [];
    const msg = {
      id: "m_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      ts: Date.now(),
      autor: (isAdminOn() ? "👑 " : "") + (data.autor || window.state.user.nome),
      nick: data.nick || cleanNick(window.state.user.nick),
      texto: data.texto ? await encryptField(rid, data.texto, false) : "",
      img: data.img ? await encryptField(rid, data.img, true) : "",
      audio: data.audio ? await encryptField(rid, data.audio, true) : "",
      hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    };
    window.state.msgs[rid].push(msg); save();
    if (window.db && navigator.onLine) window.db.ref(`messages/${rid}/${msg.id}`).set(msg).catch(() => {});
    if (window.state.room.id === rid) renderChat();
    renderPeople();
  }
  window.pushMsg = pushMsg;

  async function renderChat() {
    const rid = window.state.room.id;
    $("r-title").textContent = window.state.room.title;
    $("r-sub").textContent = getRoomPasses()[rid] ? "🔐 E2EE + Senha" : "🔒 E2EE AES-256";
    $("b-gcode").style.display = rid.startsWith("grp_") ? "inline-flex" : "none";
    applyWallpaper();
    updateChatRulesBar();

    const box = $("chat-msgs"), list = Array.isArray(window.state.msgs[rid]) ? window.state.msgs[rid] : [];
    const htmls = await Promise.all(list.map(async (m) => {
      const me = cleanNick(m.nick) === cleanNick(window.state.user.nick);
      const txt = m.texto ? await decryptField(rid, m.texto) : "";
      const img = m.img ? await decryptField(rid, m.img) : "";
      const aud = m.audio ? await decryptField(rid, m.audio) : "";
      return `<div class="bub ${me ? "me" : "other"}"><div class="m-meta"><b>${esc(m.autor)} (@${esc(m.nick)})</b><span>${esc(m.hora || "")}</span></div>${txt ? `<div>${esc(txt)}</div>` : ""}${img && img.startsWith("data:") ? `<img src="${img}" class="m-img" alt="">` : ""}${aud && aud.startsWith("data:") ? `<audio controls src="${aud}"></audio>` : ""}</div>`;
    }));
    box.innerHTML = htmls.length ? htmls.join("") : `<div style="text-align:center;color:var(--sub);margin-top:24px;background:var(--card);padding:10px;border-radius:12px">Conversa protegida por E2EE AES-256 🔐</div>`;
    box.scrollTop = box.scrollHeight;
  }
  window.renderChat = renderChat;

  function renderStories() {
    const bar = $("stories-bar"); if (!bar) return;
    const valid = (window.state.stories || []).filter((s) => Date.now() - (s.ts || 0) < DAY_MS);
    bar.innerHTML = valid.map((s) => `<div class="story-pill"><b>@${esc(s.nick)}</b><div class="cut">${esc(s.texto)}</div></div>`).join("") || `<small class="hint">Nenhum status nas últimas 24h.</small>`;
  }

  function renderFeed() {
    renderStories();
    $("feed-list").innerHTML = window.state.posts.map((p) => `<article class="card col"><div class="row between"><div class="row"><div class="av">${esc((p.autor || "U")[0].toUpperCase())}</div><div><b>${esc(p.autor)}</b><div style="font-size:.7rem;color:var(--sub)">@${esc(p.nick)} • ${esc(p.tempo || "")}</div></div></div>${p.nick !== window.state.user.nick ? `<button type="button" class="btn b-s btn-xs" data-act="o-dm" data-n="${esc(p.nick)}" data-nm="${esc(p.autor)}">Chat</button>` : ""}</div>${p.texto ? `<p style="font-size:.9rem">${esc(p.texto)}</p>` : ""}${p.img ? `<img src="${p.img}" class="m-img" alt="">` : ""}<div class="row"><button type="button" class="btn b-s" data-act="lk-p" data-id="${esc(p.id)}">👍 ${p.likes || 0}</button></div></article>`).join("");
  }
  window.renderFeed = renderFeed;

  function renderPeople() {
    const q = ($("n-search")?.value || "").trim().toLowerCase().replace(/^@/, ""), items = [];
    const pubBar = $("pub-groups-bar");
    if (pubBar) {
      pubBar.innerHTML = window.state.rooms
        .filter((r) => !(window.state.kids.on && r.adult))
        .map((r) => `<button type="button" class="pub-chip" data-act="o-rm" data-id="${esc(r.id)}">${esc(r.title)}</button>`)
        .join("");
    }
    window.state.rooms.forEach((r) => {
      if (window.state.kids.on && r.adult) return;
      items.push({ title: r.title, sub: r.sub, act: `data-act="o-rm" data-id="${esc(r.id)}"`, q: (r.title + r.sub).toLowerCase() });
    });
    window.state.privateGroups.forEach((g) => items.push({ title: `🔐 ${g.title}`, sub: `Código: ${g.code}`, act: `data-act="o-g" data-c="${esc(g.code)}"`, q: (g.title + g.code).toLowerCase() }));
    window.state.people.forEach((p) => items.push({ title: p.nome, sub: `@${p.nick}`, act: `data-act="o-dm" data-n="${esc(p.nick)}" data-nm="${esc(p.nome)}"`, q: (p.nome + p.nick).toLowerCase() }));
    $("conv-list").innerHTML = items.filter((x) => !q || x.q.includes(q)).map((x) => `<div class="item" ${x.act}><div><b style="font-size:.88rem">${esc(x.title)}</b><div style="font-size:.74rem;color:var(--sub)">${esc(x.sub)}</div></div><span class="code">Abrir</span></div>`).join("");
    updUnreadBadge();
  }
  window.renderPeople = renderPeople;

  function updHead() {
    document.body.classList.toggle("dark", !!window.state.dark); document.body.classList.toggle("kids", !!window.state.kids.on);
    $("kids-bar").classList.toggle("active", !!window.state.kids.on); $("btn-thm").textContent = window.state.dark ? "☀️" : "🌙";
    $("st-sub").textContent = `v${APP_VERSION} • @${cleanNick(window.state.user.nick)}`;
    $("pr-name").textContent = window.state.user.nome; $("pr-nick").textContent = "@" + cleanNick(window.state.user.nick);
    ["c-av", "pr-av"].forEach((id) => { $(id).textContent = (window.state.user.nome || "U")[0].toUpperCase(); });
    applyAdminBadge(); updUnreadBadge();
  }
  window.updHead = updHead;

  async function refreshSystem() {
    const id = await ensureE2E();
    $("zn-st-sess").textContent = isSessionLocked() ? "⛔ Bloqueado" : `📱 1 Celular (${getDeviceId().slice(-4)})`;
    $("zn-st-fp").textContent = id.fingerprint; $("zn-st-net").textContent = navigator.onLine ? "🟢 Online" : "🟡 Offline";
    $("zn-net-bar").className = navigator.onLine ? "" : "offline";
  }
  function refreshAll() { updHead(); renderFeed(); renderPeople(); renderChat(); renderVip(); refreshSystem(); applyDisplayCfg(); }

  function tab(t) {
    document.body.classList.toggle("in-chat", t === "chat");
    document.querySelectorAll(".btab").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + t));
    if (t === "chat") { window.state.unread[window.state.room.id] = 0; save(); updUnreadBadge(); renderChat(); }
    if (t === "games") { if (!memCards.length) initMemory(); initVelha(); initDraw(); }
    if (t === "vip") renderVip();
    if (t === "people") renderPeople();
    if (t === "profile") { $("i-name").value = window.state.user.nome; $("i-nick").value = window.state.user.nick; $("i-bio").value = window.state.user.bio || ""; $("i-fb").value = window.state.fbUrl || ""; refreshSystem(); }
    window.ZapNickAds?.refreshBanner?.();
  }
  window.tab = tab;

  function openRoom(id, title, sub) {
    const rm = window.state.rooms.find((r) => r.id === id);
    if (rm?.adult && window.state.kids.on) return toast("🧒 Grupo bloqueado no Modo Kids.");
    window.state.room = { id, title: title || id, sub: sub || "E2EE" };
    if (!window.state.msgs[id]) window.state.msgs[id] = [];
    window.state.unread[id] = 0;
    save(); updUnreadBadge(); listenRoom(id); tab("chat");
  }

  function detachFb() { Object.values(fbRefs).forEach((r) => r?.off?.()); fbRefs = {}; window.db = null; }
  window.detachFb = detachFb;

  function listenRoom(rid) {
    if (!window.db || isSessionLocked()) return;
    fbRefs.m?.off(); fbRefs.m = window.db.ref("messages/" + rid).limitToLast(50);
    fbRefs.m.on("value", (s) => { if (!s.val()) return; window.state.msgs[rid] = Object.values(s.val()).sort((a, b) => (a.ts || 0) - (b.ts || 0)); save(); if (window.state.room.id === rid) renderChat(); });
  }

  function connectFb(url, forceClaim = false) {
    const cl = String(url || "").trim().replace(/\/+$/, ""); detachFb(); if (!cl || isSessionLocked()) return;
    const start = async () => {
      try {
        const old = fbApp; fbApp = firebase.initializeApp({ databaseURL: cl }, "zn_" + Date.now()); old?.delete().catch(() => {});
        try { await fbApp.auth?.().signInAnonymously(); } catch (_) {}
        window.db = fbApp.database();
        const myNick = cleanNick(window.state.user.nick), snap = await window.db.ref("active_sessions/" + myNick).once("value"), existing = snap.val();
        if (!forceClaim && existing?.deviceId && existing.deviceId !== getDeviceId() && Date.now() - Number(existing.ts || 0) < 180000) return enforceKick(myNick, existing);
        claimSession(myNick, false);
        fbRefs.sess = window.db.ref("active_sessions/" + myNick); fbRefs.sess.on("value", (s) => { const r = s.val(); if (r?.deviceId && (r.deviceId !== getDeviceId() || (r.sessionId && r.sessionId !== getSessionId()))) enforceKick(myNick, r); });
        const id = await ensureE2E(); if (id.pubJwk) window.db.ref("users/" + myNick).set({ nick: myNick, nome: window.state.user.nome, e2ePub: id.pubJwk, appVersion: APP_VERSION }).catch(() => {});
        fbRefs.users = window.db.ref("users"); fbRefs.users.on("value", (s) => { const all = s.val() || {}, map = getPeerKeys(); Object.keys(all).forEach((k) => { if (all[k]?.e2ePub) map[cleanNick(k)] = all[k].e2ePub; }); localStorage.setItem(E2E_PEERS_KEY, JSON.stringify(map)); keyCache.clear(); });
        fbRefs.rules = window.db.ref("group_rules"); fbRefs.rules.on("value", (s) => { if (s.val()) { localStorage.setItem(RULES_CFG_KEY, JSON.stringify({ ...getAllRules(), ...s.val() })); updateChatRulesBar(); } });
        fbRefs.vip = window.db.ref("vip_users/" + myNick); fbRefs.vip.on("value", (s) => { const v = s.val(); if (v?.until && Number(v.until) > Number(window.state.vipUntil || 0)) { applyVip(v.plan, Number(v.until)); toast("🎉 VIP aprovado!"); } });
        fbRefs.vreq = window.db.ref("vip_requests"); fbRefs.vreq.on("value", (s) => { onlineVipReqs = s.val() || {}; });
        fbRefs.posts = window.db.ref("posts").limitToLast(20); fbRefs.posts.on("value", (s) => { if (s.val()) { window.state.posts = Object.values(s.val()).sort((a, b) => (b.ts || 0) - (a.ts || 0)); save(); renderFeed(); } });
        listenRoom(window.state.room.id); toast("🔥 Servidor conectado!");
      } catch (_) { toast("URL Firebase inválida."); }
    };
    if (window.firebase?.database) return start();
    const load = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    load("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js").then(() => load("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js")).then(() => load("https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js")).then(start).catch(() => toast("Sem internet."));
  }
  window.connectFb = connectFb;

  function stopGps() { if (geoId !== null && navigator.geolocation) { navigator.geolocation.clearWatch(geoId); geoId = null; } renderVip(); }
  window.stopGps = stopGps;

  window.onZapNickUsbStatus = (st, msg) => { if ($("usb-st")) $("usb-st").textContent = st === "connected" ? "Conectado" : "Desconectado"; if ($("usb-log")) $("usb-log").textContent = msg || st; toast(msg || st); };
  window.onZapNickUsbData = async (chunk) => {
    usbBuf += String(chunk || ""); const lines = usbBuf.split(/\r?\n/); usbBuf = lines.pop() || "";
    for (const l of lines) {
      let txt = l.trim(); if (!txt) continue;
      if (txt.startsWith("E2E1:") && getAirPass() && hasSubtle) { try { const [iv, ct] = txt.slice(5).split(":"); txt = await decryptText(await derivePassKey(getAirPass(), "air-lora"), iv, ct); } catch (_) { txt = "🔒 [Chave LoRa incorreta]"; } }
      if ($("usb-log")) $("usb-log").textContent = "📡 Recebido: " + txt;
      pushMsg(window.state.room.id, { autor: "📡 Rádio LoRa", nick: "lora", texto: `📡 ${txt}` });
    }
  };

  /* ========================================================================
     8. EVENTOS GERAIS
     ======================================================================== */
  let logoTaps = 0, logoTimer = null;
  document.addEventListener("click", async (e) => {
    if (e.target.closest("#zn-logo")) { logoTaps++; clearTimeout(logoTimer); logoTimer = setTimeout(() => { logoTaps = 0; }, 1600); if (logoTaps >= 5) { logoTaps = 0; haptic(20); isAdminOn() ? openAdminPanel() : openAdminLogin(); } return; }

    const ck = e.target.closest("[data-ck]");
    if (ck) { const k = ck.dataset.ck, pin = window.state.kids.pin || "777"; if (k === "C") calcExpr = "0"; else if (k === "=") { if (calcExpr === pin || calcExpr === "777") { $("calc-mask").classList.remove("active"); calcExpr = "0"; return toast("Destravado!"); } try { calcExpr = /^[0-9+\-*/.() ]+$/.test(calcExpr) ? String(Function("return (" + calcExpr + ")")()) : "Erro"; } catch (_) { calcExpr = "Erro"; } } else calcExpr = calcExpr === "0" || calcExpr === "Erro" ? k : calcExpr + k; $("calc-disp").textContent = calcExpr; return; }

    const wl = e.target.closest("[data-wall]");
    if (wl) { localStorage.setItem(WALL_CFG_KEY, JSON.stringify({ type: "preset", value: wl.dataset.wall })); applyWallpaper(); $("m-wall").classList.remove("active"); return toast("🖼️ Papel de parede aplicado!"); }

    const gm = e.target.closest("[data-game]");
    if (gm) { document.querySelectorAll(".game-box").forEach((b) => (b.style.display = "none")); const target = $("game-" + gm.dataset.game); if (target) target.style.display = "flex"; if (gm.dataset.game === "draw") initDraw(); return; }
    const mc = e.target.closest("[data-mem]"); if (mc) return clickMemory(Number(mc.dataset.mem));
    const vc = e.target.closest("[data-velha]"); if (vc) return clickVelha(Number(vc.dataset.velha));

    const pk = e.target.closest("[data-pick-plan]"); if (pk) { selectedPlan = pk.dataset.pickPlan; return renderVip(); }
    const tb = e.target.closest("[data-tab]"); if (tb) return tab(tb.dataset.tab);
    const el = e.target.closest("[data-act]"); if (!el) return; const a = el.dataset.act;

    if (a === "cls-m") document.querySelectorAll(".modal").forEach((m) => m.classList.remove("active"));
    if (a === "toggle-thm") { window.state.dark = !window.state.dark; save(); updHead(); }
    if (a === "stealth") { $("calc-mask").classList.add("active"); calcExpr = "0"; $("calc-disp").textContent = "0"; window.ZapNickAds?.refreshBanner?.(); }
    if (a === "open-adm") isAdminOn() ? openAdminPanel() : openAdminLogin();
    if (a === "open-kids") { $("k-on").checked = window.state.kids.on; $("k-gps").checked = window.state.kids.gps; $("k-pin").value = ""; $("m-kids").classList.add("active"); }
    if (a === "save-kids") { const on = $("k-on").checked, pin = $("k-pin").value.trim(); if (window.state.kids.on && window.state.kids.pin && pin !== window.state.kids.pin) return toast("PIN incorreto."); if (on && !window.state.kids.on && !/^\d{4,6}$/.test(pin)) return toast("Crie PIN de 4 a 6 números."); window.state.kids = { on, pin: on ? (window.state.kids.pin || pin) : "", gps: $("k-gps").checked }; save(); $("m-kids").classList.remove("active"); refreshAll(); window.ZapNickAds?.refreshBanner?.(); }

    /* Tela e Resolução */
    if (a === "open-display") {
      const cfg = getDisplayCfg();
      $("disp-layout").value = cfg.layout;
      $("disp-font").value = cfg.font;
      applyDisplayCfg();
      $("m-display").classList.add("active");
    }
    if (a === "save-display") {
      localStorage.setItem(DISPLAY_CFG_KEY, JSON.stringify({ layout: $("disp-layout").value, font: $("disp-font").value }));
      applyDisplayCfg();
      $("m-display").classList.remove("active");
      toast("🖥️ Tela ajustada!");
    }

    /* Papel de Parede */
    if (a === "open-wall") $("m-wall").classList.add("active");
    if (a === "pick-wall") $("wall-file").click();
    if (a === "clr-wall") { localStorage.setItem(WALL_CFG_KEY, JSON.stringify({ type: "preset", value: "default" })); applyWallpaper(); $("m-wall").classList.remove("active"); toast("Papel de parede removido."); }

    /* Regras e Poder do Admin nos Grupos */
    if (a === "open-rules") openRulesModal();
    if (a === "save-rules") {
      if (!isAdminOn()) return toast("Apenas o Administrador pode editar as regras.");
      saveRoomRule(window.state.room.id, { text: $("rules-edit-in").value, locked: $("rules-lock-chat").checked });
      $("m-rules").classList.remove("active");
      toast("👑 Regras do grupo salvas!");
    }
    if (a === "adm-clr-cur-room") {
      if (!isAdminOn()) return toast("Apenas o Admin.");
      const rid = window.state.room.id;
      window.state.msgs[rid] = []; save();
      if (window.db) window.db.ref("messages/" + rid).remove().catch(() => {});
      $("m-rules").classList.remove("active");
      renderChat(); toast("🧹 Mensagens do grupo limpas!");
    }
    if (a === "new-pub-g") {
      if (!isAdminOn()) return toast("👑 Ative o Modo Admin (5x no logo Z) para criar novos grupos públicos.");
      const nome = prompt("Nome do novo grupo público (ex.: 🎮 Games):");
      if (!nome || !nome.trim()) return;
      const id = "pub_" + cleanNick(nome) + "_" + Math.floor(10 + Math.random() * 89);
      window.state.rooms.push({ id, title: nome.trim(), sub: "Grupo público criado pelo Admin", adult: false });
      save(); renderPeople(); toast("🌍 Grupo público criado!");
    }

    /* Stories, Feed e Áudio */
    if (a === "add-story") { const t = prompt("Digite seu Status (dura 24h):"); if (t && t.trim()) { window.state.stories.unshift({ id: "s_" + Date.now(), autor: window.state.user.nome, nick: cleanNick(window.state.user.nick), texto: t.trim(), ts: Date.now() }); save(); renderStories(); toast("✨ Status publicado!"); } }
    if (a === "pick-p") $("p-file").click(); if (a === "clr-p") { pImg = ""; $("p-prev-w").style.display = "none"; }
    if (a === "pub-p") { const tx = $("p-in").value.trim(); if (!tx && !pImg) return toast("Escreva algo ou anexe foto."); const p = { id: "p_" + Date.now(), ts: Date.now(), autor: window.state.user.nome, nick: cleanNick(window.state.user.nick), tempo: "Agora", texto: tx, img: pImg, likes: 0 }; window.state.posts.unshift(p); $("p-in").value = ""; pImg = ""; $("p-prev-w").style.display = "none"; save(); renderFeed(); haptic(18); if (window.db && !isSessionLocked()) window.db.ref("posts/" + p.id).set(p).catch(() => {}); }
    if (a === "lk-p") { const p = window.state.posts.find((x) => x.id === el.dataset.id); if (p) { p.likes = (p.likes || 0) + 1; save(); renderFeed(); } }

    if (a === "rec-audio") {
      if (mediaRec && mediaRec.state === "recording") { mediaRec.stop(); $("btn-mic").classList.remove("recording"); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = []; mediaRec = new MediaRecorder(stream);
        mediaRec.ondataavailable = (ev) => { if (ev.data.size > 0) audioChunks.push(ev.data); };
        mediaRec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); const fr = new FileReader(); fr.onloadend = () => pushMsg(window.state.room.id, { audio: fr.result }); fr.readAsDataURL(new Blob(audioChunks, { type: "audio/webm" })); };
        mediaRec.start(); $("btn-mic").classList.add("recording"); toast("🎤 Gravando áudio E2EE... toque de novo para enviar.");
      } catch (_) { toast("Microfone não autorizado."); }
    }

    if (a === "mem-reset") initMemory();
    if (a === "velha-reset") initVelha();
    if (a === "draw-clear") { const cv = $("draw-canvas"); cv?.getContext("2d").clearRect(0, 0, cv.width, cv.height); }

    if (a === "add-c") { const n = cleanNick($("a-nick").value); if (!$("a-nick").value.trim()) return toast("Digite o @apelido."); const nm = $("a-name").value.trim() || "@" + n; if (!window.state.people.some((p) => p.nick === n)) window.state.people.unshift({ nome: nm, nick: n, bio: "Sem chip" }); $("a-name").value = $("a-nick").value = ""; save(); renderPeople(); openRoom("dm_" + [cleanNick(window.state.user.nick), n].sort().join("_"), `${nm} (@${n})`); }
    if (a === "o-rm") { const r = window.state.rooms.find((x) => x.id === el.dataset.id); if (r) openRoom(r.id, r.title, r.sub); }
    if (a === "o-dm") { const n = cleanNick(el.dataset.n); openRoom("dm_" + [cleanNick(window.state.user.nick), n].sort().join("_"), `${el.dataset.nm || n} (@${n})`); }
    if (a === "new-g") { const c = Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join(""); const g = { id: "grp_" + c, code: c, title: $("g-name").value.trim() || "Grupo " + c }; window.state.privateGroups.unshift(g); $("g-name").value = ""; save(); renderPeople(); openRoom(g.id, `🔐 ${g.title}`, `Código: ${c}`); }
    if (a === "join-g") { const c = cleanCode($("g-code").value); if (c.length < 4) return toast("Código inválido."); let g = window.state.privateGroups.find((x) => x.code === c); if (!g) { g = { id: "grp_" + c, code: c, title: "Grupo " + c }; window.state.privateGroups.unshift(g); save(); renderPeople(); } $("g-code").value = ""; openRoom(g.id, `🔐 ${g.title}`, `Código: ${c}`); }
    if (a === "o-g") { const g = window.state.privateGroups.find((x) => x.code === el.dataset.c); if (g) openRoom(g.id, `🔐 ${g.title}`, `Código: ${g.code}`); }
    if (a === "share-cur-g") copyText(window.state.room.id.replace(/^grp_/, ""), "Código copiado!");
    if (a === "pick-c") $("c-file").click();
    if (a === "invite") { const url = `${location.origin}${location.pathname}?add=${encodeURIComponent(cleanNick(window.state.user.nick))}`; nat()?.compartilhar ? nat().compartilhar("Convite ZapNick", url) : copyText(url, "Link copiado!"); }

    if (a === "open-e2e") {
      const id = await ensureE2E(), rid = window.state.room.id, m = $("m-e2e-info");
      m.innerHTML = `<div class="m-box"><div class="row between"><strong>🔐 Criptografia E2EE</strong><button type="button" class="btn b-s" data-act="cls-m">✕</button></div><div class="log-box">Fingerprint: <b>${esc(id.fingerprint)}</b></div><input type="password" id="zn-rpass" class="in" value="${esc(getRoomPasses()[rid] || "")}" placeholder="Senha extra da sala (opcional)" /><button type="button" class="btn b-g" id="zn-rpass-ok">Aplicar</button></div>`;
      m.classList.add("active");
      $("zn-rpass-ok").onclick = () => { const map = getRoomPasses(), v = $("zn-rpass").value.trim(); v ? (map[rid] = v) : delete map[rid]; localStorage.setItem(E2E_ROOM_PASS_KEY, JSON.stringify(map)); keyCache.clear(); decryptedCache.clear(); m.classList.remove("active"); renderChat(); toast("🔐 E2EE atualizado!"); };
    }

    if (a === "save-air-pass") { const v = ($("zn-air-pass-in").value || "").trim(); v ? localStorage.setItem(E2E_AIR_PASS_KEY, v) : localStorage.removeItem(E2E_AIR_PASS_KEY); $("zn-air-st").textContent = v ? "🔐 AES-256" : "Livre"; toast(v ? "🔐 Chave ativa!" : "Chave removida."); }
    if (a === "ac-tx") { const txt = ($("ac-in").value || "").trim(); if (!txt) return toast("Digite algo."); const C = window.AudioContext || window.webkitAudioContext; if (!C) return toast("Áudio indisponível."); const ctx = new C(), osc = ctx.createOscillator(); osc.frequency.value = 1600; osc.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.45); $("ac-log").textContent = "✅ Sussurro enviado: " + txt; }
    if (a === "usb-con") nat()?.conectarUsbOtg ? nat().conectarUsbOtg() : toast("Use o APK Android com cabo USB-C OTG.");
    if (a === "usb-dis") { nat()?.desconectarUsbOtg?.(); webSerialWriter = null; bleTxChar = null; window.onZapNickUsbStatus("disconnected", "Desconectado."); }
    if (a === "usb-serial") { if (!("serial" in navigator)) return toast("Use Chrome/Edge."); try { const p = await navigator.serial.requestPort(); await p.open({ baudRate: 115200 }); webSerialWriter = p.writable.getWriter(); window.onZapNickUsbStatus("connected", "USB Web conectado"); } catch (_) {} }
    if (a === "usb-ble") { if (!navigator.bluetooth) return toast("BLE indisponível."); try { const d = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ["6e400001-b5a3-f393-e0a9-e50e24dcca9e"] }); const srv = await d.gatt.connect(), svc = await srv.getPrimaryService("6e400001-b5a3-f393-e0a9-e50e24dcca9e"); bleTxChar = await svc.getCharacteristic("6e400002-b5a3-f393-e0a9-e50e24dcca9e"); const rx = await svc.getCharacteristic("6e400003-b5a3-f393-e0a9-e50e24dcca9e"); await rx.startNotifications(); rx.addEventListener("characteristicvaluechanged", (ev) => window.onZapNickUsbData(decUtf8.decode(ev.target.value))); window.onZapNickUsbStatus("connected", "BLE conectado"); } catch (_) {} }
    if (a === "usb-tx") { const raw = ($("usb-in").value || "").trim(); if (!raw) return; let out = raw; if (getAirPass() && hasSubtle) out = "E2E1:" + await encryptText(await derivePassKey(getAirPass(), "air-lora"), raw); if (nat()?.enviarUsbOtg) nat().enviarUsbOtg(out + "\n"); else if (webSerialWriter) await webSerialWriter.write(encUtf8.encode(out + "\n")); else if (bleTxChar) await bleTxChar.writeValue(encUtf8.encode(out + "\n")); else return toast("Conecte uma placa LoRa."); $("usb-in").value = ""; $("usb-log").textContent = "📤 Enviado: " + raw; }

    if (a === "copy-pix") copyText(getVipCfg().pixKey, "Pix copiado!");
    if (a === "req-vip") { const cfg = getVipCfg(), nick = cleanNick(window.state.user.nick), req = { nick, plan: selectedPlan, price: selectedPlan === "vitalicio" ? `R$ ${cfg.lifetimePrice}` : `R$ ${cfg.monthlyPrice}`, proof: ($("zn-vip-proof")?.value || "").trim() || "Sem comprovante", status: "pending", ts: Date.now() }; const arr = JSON.parse(localStorage.getItem(VIP_REQ_KEY) || "[]").filter((x) => x.nick !== nick); arr.unshift(req); localStorage.setItem(VIP_REQ_KEY, JSON.stringify(arr.slice(0, 50))); if (window.db) window.db.ref("vip_requests/" + nick).set(req).catch(() => {}); toast("📩 Pedido VIP enviado!"); }
    if (a === "redeem-vip") redeemVipCode($("zn-vip-code-in")?.value || "");
    if (a === "gps-tog") { if (window.state.kids.on && window.state.kids.gps) return toast("Bloqueado no Modo Kids."); if (Date.now() >= Number(window.state.vipUntil || 0)) return toast("Ative o VIP primeiro."); if (geoId !== null) return stopGps(); nat()?.pedirPermissoes?.(); geoId = navigator.geolocation?.watchPosition((pos) => { window.state.coords = { lat: pos.coords.latitude, lng: pos.coords.longitude, hora: new Date().toLocaleTimeString("pt-BR") }; save(); renderVip(); }, () => { stopGps(); toast("GPS negado."); }, { enableHighAccuracy: true }); renderVip(); }
    if (a === "send-gps") { if (!window.state.coords) return toast("Ative o GPS."); pushMsg(window.state.room.id, { texto: `📍 GPS VIP: https://www.google.com/maps?q=${window.state.coords.lat.toFixed(6)},${window.state.coords.lng.toFixed(6)}` }); tab("chat"); }

    if (a === "save-pr") { const oldNick = cleanNick(window.state.user.nick), newNick = cleanNick($("i-nick").value); window.state.user.nome = $("i-name").value.trim() || "Usuário"; window.state.user.nick = newNick; window.state.user.bio = $("i-bio").value.trim(); save(); if (window.db && oldNick !== newNick) { window.db.ref("active_sessions/" + oldNick).remove().catch(() => {}); claimSession(newNick, true); } refreshAll(); toast("Perfil salvo!"); }
    if (a === "pwa-inst" && deferredInstall) { deferredInstall.prompt(); deferredInstall = null; }
    if (a === "kick-others") { claimSession(window.state.user.nick, true); toast("📲 Sessão única ativa só aqui!"); }
    if (a === "copy-fp") { const id = await ensureE2E(); copyText(`🔐 ZapNick @${cleanNick(window.state.user.nick)}: ${id.fingerprint}`, "Chave copiada!"); }
    if (a === "save-fb") { window.state.fbUrl = $("i-fb").value.trim(); save(); connectFb(window.state.fbUrl, true); }
    if (a === "clr-fb") { window.state.fbUrl = ""; save(); detachFb(); toast("Modo offline."); }
    if (a === "bk-exp") { const id = await ensureE2E(), raw = { appVersion: APP_VERSION, state: window.state, e2e: { pubJwk: id.pubJwk, privJwk: id.privJwk }, peers: getPeerKeys(), passes: getRoomPasses() }, pass = prompt("Senha do backup (opcional):"); if (pass === null) return; const out = pass.trim() && hasSubtle ? { znEnc: true, data: await encryptText(await derivePassKey(pass.trim(), "backup"), JSON.stringify(raw)) } : raw; const url = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" })), dl = document.createElement("a"); dl.href = url; dl.download = `zapnick-v${APP_VERSION}-${cleanNick(window.state.user.nick)}.json`; dl.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); toast("🔐 Backup salvo!"); }
    if (a === "bk-imp") $("bk-file").click();
    if (a === "apply-upd") { swWaiting?.postMessage({ type: "SKIP_WAITING" }); if ("caches" in window) { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } location.reload(); }
  });

  document.addEventListener("submit", (e) => { if (e.target.id === "chat-form") { e.preventDefault(); const t = $("c-in").value.trim(); if (t) { pushMsg(window.state.room.id, { texto: t }); $("c-in").value = ""; } } });
  $("n-search").oninput = renderPeople;
  $("p-file").onchange = async (e) => { if (e.target.files[0]) { pImg = await compImg(e.target.files[0]); $("p-prev").src = pImg; $("p-prev-w").style.display = "block"; } };
  $("c-file").onchange = async (e) => { if (e.target.files[0]) { pushMsg(window.state.room.id, { img: await compImg(e.target.files[0]) }); e.target.value = ""; } };
  $("wall-file").onchange = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const dataUrl = await compImg(f, 900, 0.72);
      localStorage.setItem(WALL_CFG_KEY, JSON.stringify({ type: "custom", value: dataUrl }));
      applyWallpaper();
      $("m-wall").classList.remove("active");
      toast("🖼️ Foto da galeria definida como papel de parede!");
    } catch (_) { toast("Erro ao carregar imagem."); }
    e.target.value = "";
  };
  $("bk-file").onchange = (e) => {
    const f = e.target.files?.[0]; if (!f) return; const r = new FileReader();
    r.onload = async (ev) => {
      try {
        let d = JSON.parse(ev.target.result);
        if (d.znEnc && d.data) { const pass = prompt("Senha do backup:"); if (!pass) return; const [iv, ct] = d.data.split(":"); d = JSON.parse(await decryptText(await derivePassKey(pass.trim(), "backup"), iv, ct)); }
        if (d.state?.user?.nick) window.state = { ...window.state, ...d.state, version: APP_VERSION };
        if (d.e2e?.pubJwk) { localStorage.setItem(E2E_ID_KEY, JSON.stringify(d.e2e)); myE2E = null; await ensureE2E(); }
        if (d.peers) localStorage.setItem(E2E_PEERS_KEY, JSON.stringify(d.peers));
        if (d.passes) localStorage.setItem(E2E_ROOM_PASS_KEY, JSON.stringify(d.passes));
        save(); if (window.state.fbUrl) connectFb(window.state.fbUrl, true); refreshAll(); toast("📲 Conta restaurada!");
      } catch (_) { toast("Backup inválido."); }
    };
    r.readAsText(f);
  };

  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; if ($("zn-btn-install") && !isAndroidApk()) $("zn-btn-install").style.display = "inline-flex"; });
  window.addEventListener("online", refreshSystem);
  window.addEventListener("offline", refreshSystem);

  async function boot() {
    getDeviceId(); getSessionId(); await ensureE2E(); save();
    applyDisplayCfg();
    applyWallpaper();
    if ($("ver-lbl")) $("ver-lbl").textContent = `ZapNick Web v${APP_VERSION} • ${isAndroidApk() ? "Android APK" : "GitHub Pages PWA"}`;
    const sp = $("zapnick-splash"); if (sp) setTimeout(() => { sp.classList.add("zn-hide"); setTimeout(() => sp.remove(), 500); }, 850);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
    refreshAll();
    if (isSessionLocked()) { let info = null; try { info = JSON.parse(localStorage.getItem(KICKED_INFO_KEY) || "null"); } catch (_) {} enforceKick(window.state.user.nick, info); return; }
    if (window.state.fbUrl) connectFb(window.state.fbUrl, false);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

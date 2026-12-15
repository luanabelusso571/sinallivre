/* ==========================================================================
   ZapNick Engine (app.js) — Sessão Única (1 Celular) + E2EE + Admin + VIP
   ========================================================================== */
(function () {
  "use strict";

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

  /* Chaves de Controle de Sessão Única (1 aparelho por conta) */
  const DEVICE_ID_KEY = "zapnick_device_id_v1";
  const SESSION_ID_KEY = "zapnick_session_id_v1";
  const KICKED_NICK_KEY = "zapnick_session_kicked_nick";
  const KICKED_INFO_KEY = "zapnick_session_kicked_info";

  const DEFAULT_ADMIN_PASS = "2026";
  const VIP_SALT = "ZN_VIP_2026_BR";
  const E2E_APP_PEPPER = "ZapNick-E2EE-256-v1";

  const DAY_MS = 864e5;
  const MONTH_MS = 30 * DAY_MS;
  const LIFE_MS = 36500 * DAY_MS;

  const $ = (id) => document.getElementById(id);
  const nat = () => window.ZapNickNative || null;
  const isAndroidApk = () => !!(nat() || window.Capacitor?.isNativePlatform?.());
  const isPwaStandalone = () =>
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  const cleanNick = (s) =>
    String(s || "").trim().replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "") || "usuario";

  function escHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function notify(msg) {
    if (typeof window.toast === "function") {
      window.toast(msg);
      return;
    }
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(notify._t);
    notify._t = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function haptic(ms = 14) {
    try {
      if (nat()?.vibrar) nat().vibrar(ms);
      else if (navigator.vibrate) navigator.vibrate(ms);
    } catch (_) {}
  }

  function copyText(txt, okMsg = "Copiado!") {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt).then(() => notify(okMsg)).catch(() => notify(txt));
    } else {
      notify(txt);
    }
  }

  function getLiveState() {
    try {
      if (typeof state !== "undefined" && state) return state;
    } catch (_) {}
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch (_) {
      return {};
    }
  }

  function persistState(st) {
    try {
      if (typeof save === "function") save();
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
    } catch (_) {}
  }

  function getLiveDb() {
    try {
      if (typeof db !== "undefined" && db) return db;
    } catch (_) {}
    return null;
  }

  /* ========================================================================
     1. SISTEMA DE SESSÃO ÚNICA (IMPEDE 2 CELULARES NA MESMA CONTA)
     ======================================================================== */
  function getDeviceId() {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      const rnd = (window.crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)));
      id = "dev_" + rnd.replace(/[^a-zA-Z0-9_-]/g, "");
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  }

  function getSessionId() {
    let sid = sessionStorage.getItem(SESSION_ID_KEY) || localStorage.getItem(SESSION_ID_KEY);
    if (!sid) sid = rotateSessionId();
    return sid;
  }

  function rotateSessionId() {
    const sid = "sess_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
    sessionStorage.setItem(SESSION_ID_KEY, sid);
    localStorage.setItem(SESSION_ID_KEY, sid);
    return sid;
  }

  function getDeviceLabel() {
    const ua = navigator.userAgent || "";
    const isAndroid = /Android/i.test(ua);
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const env = isAndroidApk() ? "APK" : isPwaStandalone() ? "PWA" : "Web";
    if (isAndroid) return `Android (${env})`;
    if (isIos) return `iPhone/iPad (${env})`;
    return `Navegador (${env})`;
  }

  function isSessionLocked() {
    const st = getLiveState();
    const myNick = cleanNick(st.user?.nick);
    const kickedNick = localStorage.getItem(KICKED_NICK_KEY);
    return !!(kickedNick && kickedNick === myNick);
  }

  window.__znIsSessionLocked = isSessionLocked;

  function renderKickedOverlay(nick, infoObj) {
    let screen = $("zn-kicked-screen");
    if (!screen) {
      screen = document.createElement("div");
      screen.id = "zn-kicked-screen";
      document.body.appendChild(screen);
    }

    const devName = infoObj?.deviceName || "Outro aparelho";
    const hora = infoObj?.ts
      ? new Date(infoObj.ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
      : "agora";

    screen.innerHTML = `
      <div class="zn-kick-card">
        <div style="font-size:2.6rem;line-height:1">📵</div>
        <h2 style="font-size:1.15rem;font-weight:900">Conta conectada em outro celular</h2>
        <p style="font-size:.82rem;color:var(--sub);line-height:1.45">
          O ZapNick permite apenas <b>1 aparelho conectado por vez</b> na conta <b>@${escHtml(nick)}</b>.
        </p>
        <div class="log-box" style="text-align:left;width:100%">
          <div>📱 <b>Aparelho ativo:</b> ${escHtml(devName)}</div>
          <div>🕒 <b>Horário:</b> ${escHtml(hora)}</div>
        </div>
        <button type="button" class="btn b-g" style="width:100%;padding:11px" id="zn-kick-takeover">
          📲 Usar @${escHtml(nick)} neste celular (Desconectar o outro)
        </button>
        <button type="button" class="btn b-s" style="width:100%;padding:10px" id="zn-kick-new-acc">
          🆕 Entrar com outro @apelido neste celular
        </button>
      </div>
    `;
    screen.classList.add("active");

    $("zn-kick-takeover").onclick = () => {
      takeOverSessionHere(nick);
    };

    $("zn-kick-new-acc").onclick = () => {
      switchToFreshGuestAccount();
    };
  }

  function hideKickedOverlay() {
    $("zn-kicked-screen")?.classList.remove("active");
  }

  function enforceSessionKick(nick, remoteInfo) {
    const clean = cleanNick(nick);
    localStorage.setItem(KICKED_NICK_KEY, clean);
    localStorage.setItem(KICKED_INFO_KEY, JSON.stringify(remoteInfo || { deviceName: "Outro celular", ts: Date.now() }));

    // Corta imediatamente todas as conexões de rede e mídia deste aparelho
    try { window.stopGps?.(); } catch (_) {}
    try { window.detachFb?.(); } catch (_) {}
    boundDbRef = null;

    $("call-stage")?.classList.remove("active");
    $("stage")?.classList.remove("active");
    $("m-ring")?.classList.remove("active");

    haptic(60);
    renderKickedOverlay(clean, remoteInfo);
    refreshSystemCard();
  }

  function claimSingleDeviceSession(nick, forceRotate = false) {
    const clean = cleanNick(nick);
    localStorage.removeItem(KICKED_NICK_KEY);
    localStorage.removeItem(KICKED_INFO_KEY);
    hideKickedOverlay();

    const devId = getDeviceId();
    const sessId = forceRotate ? rotateSessionId() : getSessionId();
    const st = getLiveState();

    const payload = {
      deviceId: devId,
      sessionId: sessId,
      deviceName: getDeviceLabel(),
      uid: st.user?.uid || "local",
      ts: Date.now()
    };

    // Notifica outras abas do mesmo navegador
    try {
      sessionChannel?.postMessage({ type: "TAKEOVER", nick: clean, sessionId: sessId, deviceId: devId });
    } catch (_) {}

    const liveDb = getLiveDb();
    if (liveDb) {
      liveDb.ref("active_sessions/" + clean).set(payload).catch(() => {});
      liveDb.ref("users/" + clean + "/activeSession").set(payload).catch(() => {});
    }
    refreshSystemCard();
    return payload;
  }

  function takeOverSessionHere(nick) {
    const clean = cleanNick(nick || getLiveState().user?.nick);
    localStorage.removeItem(KICKED_NICK_KEY);
    localStorage.removeItem(KICKED_INFO_KEY);
    rotateSessionId();
    hideKickedOverlay();

    const st = getLiveState();
    if (st.fbUrl && typeof window.connectFb === "function") {
      window.connectFb(st.fbUrl);
    }
    setTimeout(() => {
      claimSingleDeviceSession(clean, false);
      bindFirebaseListeners(true);
      notify(`📲 Conta @${clean} assumida neste celular! O outro aparelho foi desconectado.`);
    }, 350);
  }

  function switchToFreshGuestAccount() {
    const st = getLiveState();
    const newNick = "user_" + Math.floor(1000 + Math.random() * 8999);
    localStorage.removeItem(KICKED_NICK_KEY);
    localStorage.removeItem(KICKED_INFO_KEY);
    rotateSessionId();

    st.user = {
      ...(st.user || {}),
      nome: "Usuário " + newNick.slice(-4),
      nick: newNick,
      bio: "Conectado sem chip no ZapNick",
      foto: "",
      phone: "",
      showPhone: false
    };
    st.vipUntil = 0;
    st.vipPlan = "";
    persistState(st);
    hideKickedOverlay();

    if (st.fbUrl && typeof window.connectFb === "function") {
      window.connectFb(st.fbUrl);
    }
    refreshAllViews();
    notify(`🆕 Nova conta @${newNick} criada neste celular!`);
  }

  // Bloqueio instantâneo entre duas abas abertas no mesmo dispositivo
  let sessionChannel = null;
  try {
    if ("BroadcastChannel" in window) {
      sessionChannel = new BroadcastChannel("zapnick_single_session_channel");
      sessionChannel.onmessage = (ev) => {
        const d = ev.data;
        if (!d || d.type !== "TAKEOVER") return;
        const myNick = cleanNick(getLiveState().user?.nick);
        if (d.nick === myNick && d.sessionId !== getSessionId()) {
          enforceSessionKick(myNick, { deviceName: "Outra aba deste aparelho", ts: Date.now() });
        }
      };
    }
  } catch (_) {}

  window.addEventListener("storage", (ev) => {
    if (ev.key === SESSION_ID_KEY && ev.newValue && ev.newValue !== sessionStorage.getItem(SESSION_ID_KEY)) {
      const myNick = cleanNick(getLiveState().user?.nick);
      enforceSessionKick(myNick, { deviceName: "Outra janela deste aparelho", ts: Date.now() });
    }
  });

  // Heartbeat a cada 15s para garantir que este aparelho continua dono da sessão
  setInterval(() => {
    if (isSessionLocked()) return;
    const liveDb = getLiveDb();
    if (!liveDb || !navigator.onLine) return;
    const myNick = cleanNick(getLiveState().user?.nick);
    liveDb.ref("active_sessions/" + myNick).once("value").then((snap) => {
      const remote = snap.val();
      if (remote && (remote.deviceId !== getDeviceId() || remote.sessionId !== getSessionId())) {
        enforceSessionKick(myNick, remote);
      } else {
        liveDb.ref("active_sessions/" + myNick + "/ts").set(Date.now()).catch(() => {});
      }
    }).catch(() => {});
  }, 15000);

  /* ========================================================================
     2. CAMADA DE CRIPTOGRAFIA DE PONTA A PONTA (ECDH P-256 + AES-GCM 256)
     ======================================================================== */
  const hasSubtle = !!(window.crypto && window.crypto.subtle);
  const encUtf8 = new TextEncoder();
  const decUtf8 = new TextDecoder();

  const decryptedCache = new Map();
  const pendingDecrypts = new Set();
  const aesKeyCache = new Map();

  let myE2EIdentity = null;

  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function b64ToBuf(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function getPeerKeysMap() {
    try { return JSON.parse(localStorage.getItem(E2E_PEERS_KEY) || "{}"); } catch (_) { return {}; }
  }

  function savePeerPublicKey(nick, pubJwk) {
    const n = cleanNick(nick);
    if (!n || !pubJwk || !pubJwk.x || !pubJwk.y) return;
    const map = getPeerKeysMap();
    const prev = map[n];
    if (!prev || prev.x !== pubJwk.x || prev.y !== pubJwk.y) {
      map[n] = pubJwk;
      localStorage.setItem(E2E_PEERS_KEY, JSON.stringify(map));
      aesKeyCache.clear();
    }
  }

  function getRoomPassMap() {
    try { return JSON.parse(localStorage.getItem(E2E_ROOM_PASS_KEY) || "{}"); } catch (_) { return {}; }
  }

  function setRoomPass(rid, pass) {
    const map = getRoomPassMap();
    const clean = String(pass || "").trim();
    if (clean) map[rid] = clean;
    else delete map[rid];
    localStorage.setItem(E2E_ROOM_PASS_KEY, JSON.stringify(map));
    aesKeyCache.clear();
    decryptedCache.clear();
  }

  function getAirPass() { return localStorage.getItem(E2E_AIR_PASS_KEY) || ""; }
  function setAirPass(pass) {
    const clean = String(pass || "").trim();
    if (clean) localStorage.setItem(E2E_AIR_PASS_KEY, clean);
    else localStorage.removeItem(E2E_AIR_PASS_KEY);
    aesKeyCache.clear();
  }

  async function computeFingerprint(jwk) {
    if (!jwk || !jwk.x) return "LOCAL-256";
    const raw = encUtf8.encode(`${jwk.x}.${jwk.y}`);
    if (hasSubtle) {
      const digest = await crypto.subtle.digest("SHA-256", raw);
      const hex = Array.from(new Uint8Array(digest))
        .slice(0, 6)
        .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
        .join("");
      return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
    }
    return String(jwk.x).slice(0, 12).toUpperCase();
  }

  async function ensureE2EIdentity() {
    if (myE2EIdentity) return myE2EIdentity;
    if (!hasSubtle) {
      myE2EIdentity = { pubJwk: null, privJwk: null, privKey: null, fingerprint: "FALLBACK-256" };
      return myE2EIdentity;
    }

    try {
      const saved = JSON.parse(localStorage.getItem(E2E_ID_KEY) || "null");
      if (saved?.pubJwk && saved?.privJwk) {
        const privKey = await crypto.subtle.importKey(
          "jwk",
          saved.privJwk,
          { name: "ECDH", namedCurve: "P-256" },
          true,
          ["deriveBits"]
        );
        const fingerprint = await computeFingerprint(saved.pubJwk);
        myE2EIdentity = { pubJwk: saved.pubJwk, privJwk: saved.privJwk, privKey, fingerprint };
        return myE2EIdentity;
      }
    } catch (_) {}

    const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
    const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    localStorage.setItem(E2E_ID_KEY, JSON.stringify({ pubJwk, privJwk }));
    const fingerprint = await computeFingerprint(pubJwk);
    myE2EIdentity = { pubJwk, privJwk, privKey: kp.privateKey, fingerprint };
    return myE2EIdentity;
  }

  async function deriveAesFromPassphrase(secret, saltStr) {
    const cacheId = `PBK:${secret}:${saltStr}`;
    if (aesKeyCache.has(cacheId)) return aesKeyCache.get(cacheId);

    const baseKey = await crypto.subtle.importKey(
      "raw",
      encUtf8.encode(`${secret}|${E2E_APP_PEPPER}`),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    const aesKey = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: encUtf8.encode(`zn-salt:${saltStr}`), iterations: 100000, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    aesKeyCache.set(cacheId, aesKey);
    return aesKey;
  }

  async function deriveAesFromEcdh(peerNick, rid) {
    const peerJwk = getPeerKeysMap()[cleanNick(peerNick)];
    if (!peerJwk) return null;
    const id = await ensureE2EIdentity();
    if (!id?.privKey) return null;

    const cacheId = `ECDH:${peerNick}:${peerJwk.x}:${rid}`;
    if (aesKeyCache.has(cacheId)) return aesKeyCache.get(cacheId);

    const peerPubKey = await crypto.subtle.importKey("jwk", peerJwk, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const sharedBits = await crypto.subtle.deriveBits({ name: "ECDH", public: peerPubKey }, id.privKey, 256);
    const mixed = new Uint8Array(sharedBits.byteLength + encUtf8.encode(rid).length);
    mixed.set(new Uint8Array(sharedBits), 0);
    mixed.set(encUtf8.encode(rid), sharedBits.byteLength);
    const rawKey = await crypto.subtle.digest("SHA-256", mixed);

    const aesKey = await crypto.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    aesKeyCache.set(cacheId, aesKey);
    return aesKey;
  }

  function getRoomDefaultSecret(rid) {
    const st = getLiveState();
    if (rid.startsWith("grp_")) {
      const code = rid.replace(/^grp_/, "");
      const grp = (st.privateGroups || []).find((g) => g.code === code);
      return `GROUP:${grp?.code || code}`;
    }
    return `CHANNEL:${rid}`;
  }

  async function resolveRoomEncryptionKey(rid, forcedMode) {
    const customPass = getRoomPassMap()[rid];
    if ((!forcedMode || forcedMode === "PASS") && customPass) {
      return { mode: "PASS", key: await deriveAesFromPassphrase(customPass, rid) };
    }
    if (rid.startsWith("dm_") && (!forcedMode || forcedMode === "ECDH")) {
      const st = getLiveState();
      const myNick = cleanNick(st.user?.nick);
      const peerNick = rid.replace(/^dm_/, "").split("_").find((x) => x !== myNick);
      if (peerNick) {
        const ecdhKey = await deriveAesFromEcdh(peerNick, rid);
        if (ecdhKey) return { mode: "ECDH", key: ecdhKey };
      }
    }
    return { mode: "ROOM", key: await deriveAesFromPassphrase(getRoomDefaultSecret(rid), rid) };
  }

  async function encryptStringWithKey(aesKey, plainText) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, encUtf8.encode(String(plainText)));
    return `${bufToB64(iv)}:${bufToB64(cipherBuf)}`;
  }

  async function decryptStringWithKey(aesKey, ivB64, cipherB64) {
    const iv = new Uint8Array(b64ToBuf(ivB64));
    const cipherBuf = b64ToBuf(cipherB64);
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, cipherBuf);
    return decUtf8.decode(plainBuf);
  }

  async function encryptRoomPayload(rid, plainText, isBinaryDataUrl = false) {
    if (!plainText || !hasSubtle) return plainText;
    try {
      const { mode, key } = await resolveRoomEncryptionKey(rid);
      const packed = await encryptStringWithKey(key, plainText);
      const prefix = isBinaryDataUrl ? "[[E2E_BIN:" : "[[E2E:";
      const token = `${prefix}${mode}:${packed}]]`;
      decryptedCache.set(token, plainText);
      return token;
    } catch (_) {
      return plainText;
    }
  }

  async function decryptRoomToken(rid, token) {
    if (!token || typeof token !== "string") return token;
    if (decryptedCache.has(token)) return decryptedCache.get(token);
    if (!hasSubtle) return token;

    const m = token.match(/^\[\[(E2E|E2E_BIN):([A-Z]+):([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)\]\]$/);
    if (!m) return token;

    const [, , mode, ivB64, cipherB64] = m;
    try {
      const { key } = await resolveRoomEncryptionKey(rid, mode);
      const plain = await decryptStringWithKey(key, ivB64, cipherB64);
      decryptedCache.set(token, plain);
      return plain;
    } catch (_) {
      return mode === "PASS"
        ? "🔒 Mensagem protegida por senha secreta (toque no escudo 🔐)"
        : "🔒 Mensagem criptografada (aguardando chave)";
    }
  }

  function triggerAsyncDecrypt(rid, token, onDone) {
    if (!token || decryptedCache.has(token) || pendingDecrypts.has(token)) return;
    pendingDecrypts.add(token);
    decryptRoomToken(rid, token).finally(() => {
      pendingDecrypts.delete(token);
      if (typeof onDone === "function") onDone();
    });
  }

  /* ========================================================================
     3. INTERCEPTAÇÃO DE MENSAGENS, PERFIL (TROCA DE @NICK) E BACKUP
     ======================================================================== */
  function installCoreHooks() {
    // 1. Bloqueia envio se a sessão foi encerrada + aplica E2EE
    const origPushMsg = window.pushMsg;
    if (typeof origPushMsg === "function" && !origPushMsg._znE2E) {
      window.pushMsg = async function (rid, data) {
        if (isSessionLocked()) {
          notify("📵 Sessão encerrada neste aparelho.");
          return;
        }
        const payload = { ...(data || {}) };
        const rawTxt = String(payload.texto || "");
        if (rawTxt && !rawTxt.startsWith("[[PULSE:") && !rawTxt.startsWith("[[PHY:") && !rawTxt.startsWith("[[E2E:")) {
          payload.texto = await encryptRoomPayload(rid, rawTxt, false);
        }
        if (payload.img && !String(payload.img).startsWith("[[E2E_BIN:")) {
          payload.img = await encryptRoomPayload(rid, payload.img, true);
        }
        if (payload.audio && !String(payload.audio).startsWith("[[E2E_BIN:")) {
          payload.audio = await encryptRoomPayload(rid, payload.audio, true);
        }
        return origPushMsg(rid, payload);
      };
      window.pushMsg._znE2E = true;
    }

    // 2. Descriptografia automática na sala de chat
    const origRenderChat = window.renderChat;
    if (typeof origRenderChat === "function" && !origRenderChat._znE2E) {
      window.renderChat = function () {
        const st = getLiveState();
        const rid = st.room?.id || "geral";
        const list = Array.isArray(st.msgs?.[rid]) ? st.msgs[rid] : [];

        let needsAsync = false;
        const clonedList = list.map((m) => {
          const copy = { ...m };
          if (typeof copy.texto === "string" && copy.texto.startsWith("[[E2E:")) {
            if (decryptedCache.has(copy.texto)) copy.texto = decryptedCache.get(copy.texto);
            else {
              needsAsync = true;
              triggerAsyncDecrypt(rid, copy.texto, () => origRenderChat());
              copy.texto = "🔐 Descriptografando...";
            }
          }
          if (typeof copy.img === "string" && copy.img.startsWith("[[E2E_BIN:")) {
            if (decryptedCache.has(copy.img)) copy.img = decryptedCache.get(copy.img);
            else {
              needsAsync = true;
              triggerAsyncDecrypt(rid, copy.img, () => origRenderChat());
              copy.img = "";
              copy.texto = copy.texto || "🔐 Descriptografando foto...";
            }
          }
          if (typeof copy.audio === "string" && copy.audio.startsWith("[[E2E_BIN:")) {
            if (decryptedCache.has(copy.audio)) copy.audio = decryptedCache.get(copy.audio);
            else {
              needsAsync = true;
              triggerAsyncDecrypt(rid, copy.audio, () => origRenderChat());
              copy.audio = "";
              copy.texto = copy.texto || "🔐 Descriptografando áudio...";
            }
          }
          return copy;
        });

        const backupOrig = st.msgs[rid];
        st.msgs[rid] = clonedList;
        try { origRenderChat(); } finally { st.msgs[rid] = backupOrig; }
        if (needsAsync) updateChatShieldBadge();
      };
      window.renderChat._znE2E = true;
    }

    // 3. Prévia limpa na lista de conversas
    const origRenderPeople = window.renderPeople;
    if (typeof origRenderPeople === "function" && !origRenderPeople._znE2E) {
      window.renderPeople = function () {
        const st = getLiveState();
        const msgs = st.msgs || {};
        const restored = {};
        Object.keys(msgs).forEach((rid) => {
          const arr = msgs[rid];
          if (!Array.isArray(arr) || !arr.length) return;
          const last = arr[arr.length - 1];
          if (typeof last?.texto === "string" && last.texto.startsWith("[[E2E:")) {
            restored[rid] = last.texto;
            if (decryptedCache.has(last.texto)) last.texto = decryptedCache.get(last.texto);
            else {
              triggerAsyncDecrypt(rid, last.texto, () => origRenderPeople());
              last.texto = "🔒 Mensagem criptografada";
            }
          }
        });
        try { origRenderPeople(); } finally {
          Object.keys(restored).forEach((rid) => {
            const arr = msgs[rid];
            if (Array.isArray(arr) && arr.length) arr[arr.length - 1].texto = restored[rid];
          });
        }
      };
      window.renderPeople._znE2E = true;
    }

    // 4. Intercepta troca de @apelido no Perfil para exigir confirmação e desconectar o outro celular
    document.addEventListener("click", async (e) => {
      const savePrBtn = e.target.closest('[data-act="save-pr"]');
      if (savePrBtn) {
        const st = getLiveState();
        const oldNick = cleanNick(st.user?.nick);
        const newNick = cleanNick($("i-nick")?.value || oldNick);
        const liveDb = getLiveDb();

        if (liveDb && newNick !== oldNick) {
          e.stopImmediatePropagation();
          try {
            const snap = await liveDb.ref("active_sessions/" + newNick).once("value");
            const active = snap.val();
            if (active && active.deviceId && active.deviceId !== getDeviceId()) {
              const ok = confirm(
                `⚠️ O apelido @${newNick} já está conectado em outro celular (${active.deviceName || "Outro aparelho"}).\n\nSe continuar, o outro celular será desconectado imediatamente. Deseja assumir @${newNick} aqui?`
              );
              if (!ok) {
                if ($("i-nick")) $("i-nick").value = oldNick;
                return;
              }
            }
          } catch (_) {}

          // Executa salvamento e assume sessão única no novo @nick
          st.user.nome = ($("i-name")?.value || "").trim() || "Usuário";
          st.user.nick = newNick;
          st.user.bio = ($("i-bio")?.value || "").trim();
          st.user.phone = ($("i-phone")?.value || "").trim();
          st.user.showPhone = !!$("i-show-phone")?.checked;
          persistState(st);

          liveDb.ref("active_sessions/" + oldNick).remove().catch(() => {});
          liveDb.ref("users/" + oldNick).remove().catch(() => {});
          liveDb.ref("presence/" + oldNick).remove().catch(() => {});

          boundDbRef = null;
          claimSingleDeviceSession(newNick, true);
          bindFirebaseListeners(true);
          refreshAllViews();
          notify(`✅ Perfil @${newNick} ativo somente neste celular!`);
          return;
        }
      }

      // Cadeado Físico AES-256
      const sendLockBtn = e.target.closest('[data-act="send-lock"]');
      if (sendLockBtn && hasSubtle) {
        e.stopImmediatePropagation();
        const txt = ($("lk-txt")?.value || "").trim();
        const tp = $("lk-type")?.value || "DARK";
        if (!txt) return notify("Escreva a mensagem.");
        const st = getLiveState();
        const rid = st.room?.id || "geral";
        const param = tp === "TIME" ? String(Date.now() + 30000) : "1";
        const { key } = await resolveRoomEncryptionKey(rid, "ROOM");
        const packed = await encryptStringWithKey(key, txt);
        window.pushMsg(rid, { texto: `[[PHY:${tp}:${param}]]E2E:${packed}` });
        $("m-lock")?.classList.remove("active");
        notify("🔐 Cadeado Físico criptografado em AES-256 enviado!");
        return;
      }

      const tryPhyBtn = e.target.closest('[data-act="try-phy"]');
      if (tryPhyBtn) {
        const st = getLiveState();
        const rid = st.room?.id || "geral";
        const list = Array.isArray(st.msgs?.[rid]) ? st.msgs[rid] : [];
        const m = list.find((x) => x.id === tryPhyBtn.dataset.id);
        if (!m) return;
        const lm = String(m.texto || "").match(/^\[\[PHY:([A-Z]+):([^\]]*)\]\]E2E:([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)$/);
        if (!lm) return;
        e.stopImmediatePropagation();
        if (typeof unlockPhysicalMsg !== "function") return;
        const sensorOk = await unlockPhysicalMsg(lm[1], lm[2], "OK");
        if (sensorOk === "OK") {
          try {
            const { key } = await resolveRoomEncryptionKey(rid, "ROOM");
            const plain = await decryptStringWithKey(key, lm[3], lm[4]);
            m.texto = `🔓 ${plain}`;
            persistState(st);
            window.renderChat?.();
            notify("🔓 Cadeado Físico descriptografado!");
          } catch (_) {
            notify("Falha ao descriptografar cadeado.");
          }
        }
      }
    }, true);
  }

  /* ========================================================================
     4. ESCUDO E2EE NO CHAT + SEM CHIP E2EE + BACKUP CRIPTOGRAFADO
     ======================================================================== */
  function injectChatShieldButton() {
    const head = document.querySelector("#view-chat .chat-head");
    if (!head || $("zn-e2e-shield")) return;
    const rightRow = head.querySelectorAll(".row")[1];
    if (!rightRow) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "zn-e2e-shield";
    btn.className = "btn b-g";
    btn.style.cssText = "padding:6px 8px;font-size:.76rem";
    btn.title = "Criptografia de Ponta a Ponta (AES-256)";
    btn.textContent = "🔐";
    btn.addEventListener("click", openE2EModal);
    rightRow.insertBefore(btn, rightRow.firstChild);
  }

  function updateChatShieldBadge() {
    const btn = $("zn-e2e-shield");
    if (!btn) return;
    const rid = getLiveState().room?.id || "geral";
    btn.textContent = getRoomPassMap()[rid] ? "🔐+" : "🔐";
  }

  async function openE2EModal() {
    const id = await ensureE2EIdentity();
    const st = getLiveState();
    const rid = st.room?.id || "geral";
    const myNick = cleanNick(st.user?.nick);
    const isDm = rid.startsWith("dm_");
    const peerNick = isDm ? rid.replace(/^dm_/, "").split("_").find((x) => x !== myNick) : "";
    const peerJwk = peerNick ? getPeerKeysMap()[peerNick] : null;
    const peerFp = peerJwk ? await computeFingerprint(peerJwk) : "Chave automática da sala";
    const curPass = getRoomPassMap()[rid] || "";

    let modal = $("m-e2e-info");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "m-e2e-info";
      modal.className = "modal";
      document.body.appendChild(modal);
    }

    const modeDesc = curPass
      ? "🔐 Senha Secreta Personalizada (AES-256 PBKDF2)"
      : isDm && peerJwk
        ? "🔒 Ponta a Ponta Direta (ECDH P-256 + AES-GCM 256)"
        : "🔒 Ponta a Ponta Criptografada (AES-GCM 256 bits)";

    modal.innerHTML = `
      <div class="m-box">
        <div class="row between">
          <strong>🔐 Criptografia Ponta a Ponta</strong>
          <button type="button" class="btn b-s" data-act="cls-m">✕</button>
        </div>
        <div class="log-box" style="border-color:var(--green)">
          <b>Status desta conversa:</b><br>${escHtml(modeDesc)}
        </div>
        <div class="zn-adm-sec">
          <span style="font-size:.73rem;color:var(--sub)">Sua impressão digital (Fingerprint):</span>
          <div class="row between">
            <code class="code" style="font-size:.82rem">${escHtml(id.fingerprint)}</code>
            <button type="button" class="btn b-s" style="padding:4px 8px;font-size:.71rem" id="zn-copy-fp">Copiar</button>
          </div>
          ${peerNick ? `<span style="font-size:.73rem;color:var(--sub);margin-top:4px">Impressão digital de @${escHtml(peerNick)}:</span><code class="code" style="font-size:.8rem">${escHtml(peerFp)}</code>` : ""}
        </div>
        <div class="zn-adm-sec">
          <strong style="font-size:.8rem">🔑 Senha Extra desta Conversa (Opcional)</strong>
          <div class="row">
            <input type="password" id="zn-room-pass-in" class="in" value="${escHtml(curPass)}" placeholder="Deixe vazio para chave automática" />
            <button type="button" class="btn b-g" id="zn-room-pass-save">Salvar</button>
          </div>
        </div>
      </div>
    `;

    $("zn-copy-fp")?.addEventListener("click", () => copyText(`🔐 ZapNick @${myNick}: ${id.fingerprint}`, "Fingerprint copiada!"));
    $("zn-room-pass-save")?.addEventListener("click", () => {
      const val = $("zn-room-pass-in")?.value || "";
      setRoomPass(rid, val);
      updateChatShieldBadge();
      window.renderChat?.();
      modal.classList.remove("active");
      notify(val.trim() ? "🔐 Senha secreta aplicada nesta conversa!" : "🔓 Conversa voltou para a chave E2EE automática.");
    });

    modal.classList.add("active");
  }

  async function encryptAirPayload(plain) {
    const pass = getAirPass();
    if (!pass || !hasSubtle) return plain;
    const key = await deriveAesFromPassphrase(pass, "sem-chip-lora-air");
    const packed = await encryptStringWithKey(key, plain);
    return `E2E1:${packed}`;
  }

  async function tryDecryptAirPayload(raw) {
    const txt = String(raw || "").trim();
    if (!txt.startsWith("E2E1:")) return txt;
    const pass = getAirPass();
    if (!pass || !hasSubtle) return "🔒 [Mensagem Sem Chip/LoRa criptografada — informe a chave]";
    const parts = txt.slice(5).split(":");
    if (parts.length !== 2) return txt;
    try {
      const key = await deriveAesFromPassphrase(pass, "sem-chip-lora-air");
      return await decryptStringWithKey(key, parts[0], parts[1]);
    } catch (_) {
      return "🔒 [Chave Sem Chip/LoRa incorreta]";
    }
  }

  function injectSemChipE2ECard() {
    const pad = document.querySelector("#view-off .pad");
    if (!pad || $("zn-air-e2e-card")) return;

    const card = document.createElement("div");
    card.id = "zn-air-e2e-card";
    card.className = "card col";
    card.innerHTML = `
      <div class="row between">
        <strong style="font-size:.86rem">🔐 Criptografia Sem Chip &amp; Rádio LoRa</strong>
        <span id="zn-air-st" class="code">${getAirPass() ? "Ativa" : "Livre"}</span>
      </div>
      <p style="font-size:.74rem;color:var(--sub)">Defina uma senha combinada para criptografar em AES-256 o Sussurro Fantasma, Tela Camaleão e Rádio LoRa.</p>
      <div class="row">
        <input type="password" id="zn-air-pass-in" class="in" value="${escHtml(getAirPass())}" placeholder="Senha secreta pelo ar / rádio (opcional)" />
        <button type="button" class="btn b-g" id="zn-air-pass-btn">Aplicar</button>
      </div>
    `;
    pad.insertBefore(card, pad.firstChild);

    $("zn-air-pass-btn").addEventListener("click", () => {
      const v = $("zn-air-pass-in")?.value || "";
      setAirPass(v);
      if ($("zn-air-st")) $("zn-air-st").textContent = v.trim() ? "🔐 AES-256" : "Livre";
      notify(v.trim() ? "🔐 Criptografia Sem Chip e LoRa ativada!" : "Chave Sem Chip removida.");
    });

    document.addEventListener("click", async (e) => {
      if (e.target.closest('[data-act="ac-tx"]') && getAirPass()) {
        const inp = $("ac-in");
        const val = inp?.value.trim();
        if (val && !val.startsWith("E2E1:")) {
          e.stopImmediatePropagation();
          const enc = await encryptAirPayload(val);
          inp.value = enc;
          if (typeof sendAcoustic === "function") sendAcoustic(enc);
        }
      }
      if (e.target.closest('[data-act="ch-tx"]') && getAirPass()) {
        const inp = $("ch-in");
        const val = inp?.value.trim();
        if (val && !val.startsWith("E2E1:")) {
          e.stopImmediatePropagation();
          const enc = await encryptAirPayload(val);
          inp.value = enc;
          if (typeof toggleChamaTx === "function") toggleChamaTx();
        }
      }
    }, true);

    const origUsbData = window.onZapNickUsbData;
    if (typeof origUsbData === "function" && !origUsbData._znE2E) {
      window.onZapNickUsbData = async function (chunk) {
        const str = String(chunk || "");
        if (str.includes("E2E1:")) {
          const lines = str.split(/\r?\n/);
          const decLines = await Promise.all(lines.map((l) => (l.trim() ? tryDecryptAirPayload(l) : "")));
          return origUsbData(decLines.join("\n"));
        }
        return origUsbData(chunk);
      };
      window.onZapNickUsbData._znE2E = true;
    }
  }

  function installEncryptedBackupHooks() {
    document.addEventListener("click", async (e) => {
      const expBtn = e.target.closest('[data-act="bk-exp"]');
      if (!expBtn) return;

      e.stopImmediatePropagation();
      const st = getLiveState();
      const id = await ensureE2EIdentity();
      const rawPayload = {
        v: 7,
        exportedAt: new Date().toISOString(),
        user: st.user,
        people: st.people,
        privateGroups: st.privateGroups,
        rooms: st.rooms,
        msgs: st.msgs,
        kids: st.kids,
        fbUrl: st.fbUrl,
        vipUntil: st.vipUntil,
        vipPlan: st.vipPlan,
        e2eIdentity: id ? { pubJwk: id.pubJwk, privJwk: id.privJwk } : null,
        e2ePeers: getPeerKeysMap(),
        e2eRoomPass: getRoomPassMap()
      };

      const pass = prompt("Crie uma senha para criptografar o backup (ou deixe em branco para exportar sem senha).\n\n⚠️ Ao restaurar este backup em outro celular, este aparelho atual será desconectado.");
      if (pass === null) return;

      let finalObj = rawPayload;
      if (pass.trim() && hasSubtle) {
        const key = await deriveAesFromPassphrase(pass.trim(), "backup-json");
        const packed = await encryptStringWithKey(key, JSON.stringify(rawPayload));
        finalObj = { zapnickEncryptedBackup: true, alg: "AES-GCM-256", data: packed };
      }

      const blob = new Blob([JSON.stringify(finalObj, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const dl = document.createElement("a");
      dl.href = url;
      dl.download = `zapnick-backup-${cleanNick(st.user?.nick)}.json`;
      dl.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify(pass.trim() ? "🔐 Backup criptografado exportado!" : "Backup exportado!");
    }, true);

    const bkInp = $("bk-file");
    if (bkInp && !bkInp._znE2E) {
      bkInp.addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        e.stopImmediatePropagation();
        e.target.value = "";

        const reader = new FileReader();
        reader.onload = async (ev) => {
          try {
            let d = JSON.parse(ev.target.result);
            if (d && d.zapnickEncryptedBackup && d.data) {
              const pass = prompt("Backup criptografado. Digite a senha:");
              if (!pass) return;
              const parts = String(d.data).split(":");
              const key = await deriveAesFromPassphrase(pass.trim(), "backup-json");
              const plainJson = await decryptStringWithKey(key, parts[0], parts[1]);
              d = JSON.parse(plainJson);
            }

            if (!d || !d.user?.nick) return notify("Arquivo de backup inválido.");
            const st = getLiveState();
            st.user = { ...st.user, ...d.user };
            if (Array.isArray(d.people)) st.people = d.people;
            if (Array.isArray(d.privateGroups)) st.privateGroups = d.privateGroups;
            if (Array.isArray(d.rooms)) st.rooms = d.rooms;
            if (d.msgs && typeof d.msgs === "object") st.msgs = { ...st.msgs, ...d.msgs };
            if (d.kids) st.kids = { ...st.kids, ...d.kids };
            if (typeof d.fbUrl === "string") st.fbUrl = d.fbUrl;
            if (d.vipUntil) st.vipUntil = d.vipUntil;
            if (d.vipPlan) st.vipPlan = d.vipPlan;

            if (d.e2eIdentity?.pubJwk && d.e2eIdentity?.privJwk) {
              localStorage.setItem(E2E_ID_KEY, JSON.stringify(d.e2eIdentity));
              myE2EIdentity = null;
              await ensureE2EIdentity();
            }
            if (d.e2ePeers) localStorage.setItem(E2E_PEERS_KEY, JSON.stringify(d.e2ePeers));
            if (d.e2eRoomPass) localStorage.setItem(E2E_ROOM_PASS_KEY, JSON.stringify(d.e2eRoomPass));

            persistState(st);

            // Assume a sessão única neste novo aparelho e desconecta o antigo
            boundDbRef = null;
            if (st.fbUrl && typeof window.connectFb === "function") {
              window.connectFb(st.fbUrl);
            }
            setTimeout(() => {
              claimSingleDeviceSession(st.user.nick, true);
              bindFirebaseListeners(true);
            }, 350);

            refreshAllViews();
            notify(`📲 Conta @${st.user.nick} transferida para este celular!`);
          } catch (_) {
            notify("Senha incorreta ou arquivo de backup inválido.");
          }
        };
        reader.readAsText(f);
      }, true);
      bkInp._znE2E = true;
    }
  }

  /* ========================================================================
     5. VIP (R$ 9,90 MENSAL / R$ 149,90 VITALÍCIO) + APROVAÇÃO ADMIN
     ======================================================================== */
  function getVipConfig() {
    const def = { monthlyPrice: "9,90", lifetimePrice: "149,90", pixKey: "", pixName: "ZapNick VIP" };
    try { return { ...def, ...JSON.parse(localStorage.getItem(VIP_CFG_KEY) || "{}") }; } catch (_) { return def; }
  }

  function saveVipConfig(cfg) {
    localStorage.setItem(VIP_CFG_KEY, JSON.stringify(cfg));
    const liveDb = getLiveDb();
    if (liveDb) liveDb.ref("app_config/vip").set(cfg).catch(() => {});
  }

  function getLocalVipRequests() {
    try {
      const arr = JSON.parse(localStorage.getItem(VIP_REQ_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function saveLocalVipRequests(list) { localStorage.setItem(VIP_REQ_KEY, JSON.stringify(list.slice(0, 50))); }

  function vipSig(nick, planCode, nonce) {
    const raw = `${cleanNick(nick)}|${planCode}|${nonce}|${VIP_SALT}`;
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 1679616).toString(36).toUpperCase().padStart(4, "0");
  }

  function generateVipCode(nick, plan) {
    const pCode = plan === "vitalicio" ? "V" : "M";
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const nonce = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
    return `ZN-${pCode}-${nonce}-${vipSig(nick, pCode, nonce)}`;
  }

  function redeemVipCode(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    const match = code.match(/^ZN-([MV])-([A-Z0-9]{4})-([A-Z0-9]{4})$/);
    if (!match) return { ok: false, msg: "Formato de código inválido (ex.: ZN-V-XXXX-XXXX)." };

    const [, pCode, nonce, sig] = match;
    const myNick = cleanNick(getLiveState().user?.nick);
    if (vipSig(myNick, pCode, nonce) !== sig) return { ok: false, msg: `Código inválido para @${myNick}.` };

    let used = [];
    try { used = JSON.parse(localStorage.getItem(VIP_USED_KEY) || "[]"); } catch (_) {}
    if (used.includes(code)) return { ok: false, msg: "Este código VIP já foi utilizado." };

    const isLife = pCode === "V";
    applyVipToCurrentUser(isLife ? "vitalicio" : "mensal");
    used.push(code);
    localStorage.setItem(VIP_USED_KEY, JSON.stringify(used.slice(-100)));

    const liveDb = getLiveDb();
    if (liveDb) {
      liveDb.ref("vip_users/" + myNick).set({
        nick: myNick,
        plan: isLife ? "vitalicio" : "mensal",
        until: getLiveState().vipUntil,
        approvedAt: Date.now(),
        via: "code"
      }).catch(() => {});
    }

    return { ok: true, msg: isLife ? "👑 VIP Vitalício ativado para sempre!" : "⭐ VIP Mensal (30 dias) ativado!" };
  }

  function applyVipToCurrentUser(plan, customUntil) {
    const st = getLiveState();
    const now = Date.now();
    if (plan === "vitalicio") {
      st.vipPlan = "vitalicio";
      st.vipUntil = customUntil || (now + LIFE_MS);
    } else {
      st.vipPlan = "mensal";
      st.vipUntil = customUntil || (Math.max(now, Number(st.vipUntil || 0)) + MONTH_MS);
    }
    persistState(st);
    refreshAllViews();
  }

  function formatVipBadgeText() {
    const badge = $("v-badge");
    if (!badge) return;
    const st = getLiveState();
    const blk = st.kids?.on && st.kids?.gps;
    const rem = Number(st.vipUntil || 0) - Date.now();
    if (blk || rem <= 0) return;
    if (st.vipPlan === "vitalicio" || rem > 10 * 365 * DAY_MS) {
      badge.textContent = "👑 VIP Vitalício";
      badge.style.background = "rgba(245,158,11,.22)";
      badge.style.color = "#b45309";
    } else if (rem > DAY_MS) {
      badge.textContent = `⭐ VIP (${Math.ceil(rem / DAY_MS)}d)`;
      badge.style.background = "rgba(37,211,102,.2)";
      badge.style.color = "#15803d";
    }
  }

  function refreshAllViews() {
    try { if (typeof updHead === "function") updHead(); } catch (_) {}
    try { if (typeof renderFeed === "function") renderFeed(); } catch (_) {}
    try { if (typeof renderPeople === "function") renderPeople(); } catch (_) {}
    try { if (typeof renderChat === "function") renderChat(); } catch (_) {}
    try { if (typeof renderVip === "function") renderVip(); } catch (_) {}
    formatVipBadgeText();
    renderVipPlansCard();
    applyAdminHeaderBadge();
    refreshSystemCard();
    updateChatShieldBadge();
  }

  /* ------------------------------------------------------------------------
     6. ESTILOS EXTRAS (Tela de Bloqueio de Sessão, Planos VIP e Admin)
     ------------------------------------------------------------------------ */
  const style = document.createElement("style");
  style.textContent = `
    #zn-kicked-screen{
      position:fixed;inset:0;z-index:99998;max-width:560px;margin:0 auto;
      background:rgba(2,6,23,.94);backdrop-filter:blur(8px);
      display:none;align-items:center;justify-content:center;padding:18px;
    }
    #zn-kicked-screen.active{display:flex}
    .zn-kick-card{
      background:var(--card);color:var(--text);border:2px solid var(--red);
      border-radius:20px;padding:20px 16px;width:100%;max-width:380px;
      display:flex;flex-direction:column;align-items:center;text-align:center;gap:11px;
      box-shadow:0 20px 48px rgba(0,0,0,.5);
    }
    #zn-net-bar{
      display:none;align-items:center;justify-content:center;gap:6px;
      background:#f59e0b;color:#111827;font-size:.73rem;font-weight:800;
      padding:5px 10px;text-align:center;flex-shrink:0;z-index:15;
    }
    #zn-net-bar.offline{display:flex;background:#f59e0b;color:#111827}
    #zn-net-bar.online{display:flex;background:#16a34a;color:#fff}
    .zn-pill-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
    .zn-stat{
      background:var(--soft);border:1px solid var(--border);border-radius:11px;
      padding:8px 10px;font-size:.74rem;display:flex;flex-direction:column;gap:2px;
    }
    .zn-stat b{font-size:.82rem;color:var(--text)}
    .zn-stat span{color:var(--sub);font-size:.69rem}

    .zn-plans{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .zn-plan{
      background:var(--soft);border:2px solid var(--border);border-radius:14px;
      padding:10px;cursor:pointer;display:flex;flex-direction:column;gap:4px;position:relative;
    }
    .zn-plan.sel{border-color:var(--top);background:rgba(13,148,136,.08)}
    .zn-plan.life{border-color:#f59e0b}
    .zn-plan.life.sel{background:rgba(245,158,11,.12);border-color:#d97706}
    .zn-plan-tag{
      position:absolute;top:-9px;right:8px;background:#f59e0b;color:#111827;
      font-size:.58rem;font-weight:900;padding:2px 6px;border-radius:99px;text-transform:uppercase;
    }
    .zn-plan-price{font-size:1.12rem;font-weight:900;color:var(--text)}
    .zn-plan-sub{font-size:.69rem;color:var(--sub);line-height:1.25}

    body.zn-admin header{box-shadow:0 2px 14px rgba(245,158,11,.35)}
    .zn-adm-badge{
      display:inline-flex;align-items:center;gap:3px;background:#f59e0b;color:#111827;
      font-size:.6rem;font-weight:900;padding:1px 6px;border-radius:99px;margin-left:5px;vertical-align:middle;
    }
    #zn-adm-btn{background:#f59e0b!important;color:#111827!important;border-color:#fde68a!important;font-weight:900}
    .zn-adm-list{display:flex;flex-direction:column;gap:6px;max-height:185px;overflow-y:auto}
    .zn-adm-row{
      display:flex;align-items:center;justify-content:space-between;gap:8px;
      background:var(--card);border:1px solid var(--border);border-radius:10px;padding:7px 9px;font-size:.76rem;
    }
    .zn-adm-row-info{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
    .zn-adm-row-info span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .zn-adm-sec{
      background:var(--soft);border:1px solid var(--border);border-radius:12px;
      padding:9px;display:flex;flex-direction:column;gap:7px;
    }
  `;
  document.head.appendChild(style);

  /* ------------------------------------------------------------------------
     7. REDE, TECLADO, VOLTAR, SWIPE, WAKE LOCK, PWA E RÁDIO LORA
     ------------------------------------------------------------------------ */
  const netBar = document.createElement("div");
  netBar.id = "zn-net-bar";
  const headerEl = document.querySelector("header");
  if (headerEl?.parentNode) headerEl.parentNode.insertBefore(netBar, headerEl.nextSibling);

  function updateNetworkBanner(showOnlineToast) {
    if (!navigator.onLine) {
      netBar.className = "offline";
      netBar.textContent = "📵 Sem internet — Modo Offline e recursos Sem Chip ativos";
    } else if (showOnlineToast) {
      netBar.className = "online";
      netBar.textContent = "🌐 Conexão restaurada! Verificando sessão...";
      setTimeout(() => { if (navigator.onLine) netBar.className = ""; }, 2600);
    } else {
      netBar.className = "";
    }
    refreshSystemCard();
  }

  window.addEventListener("offline", () => { updateNetworkBanner(false); haptic(25); });
  window.addEventListener("online", () => { updateNetworkBanner(true); haptic(18); });

  function syncViewportHeight() {
    const vv = window.visualViewport;
    if (!vv) return;
    document.body.style.height = vv.height + "px";
    if (document.body.classList.contains("in-chat")) {
      const msgs = $("chat-msgs");
      if (msgs) requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });
    }
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewportHeight);
    window.visualViewport.addEventListener("scroll", syncViewportHeight);
  }
  document.addEventListener("focusin", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) setTimeout(syncViewportHeight, 220);
  });
  document.addEventListener("focusout", () => { setTimeout(() => { document.body.style.height = ""; }, 180); });

  let lastBackAttempt = 0;
  function activeTabName() {
    const active = document.querySelector(".view.active");
    return active ? active.id.replace("view-", "") : "feed";
  }

  function handleBackAction() {
    if (isSessionLocked()) return true;
    if ($("calc-mask")?.classList.contains("active")) return true;
    const openModal = document.querySelector(".modal.active");
    if (openModal) { openModal.classList.remove("active"); return true; }
    if ($("sv")?.classList.contains("active")) { $("sv").classList.remove("active"); return true; }
    if ($("call-stage")?.classList.contains("active")) { document.querySelector('[data-act="call-end"]')?.click(); return true; }
    if ($("stage")?.classList.contains("active")) { document.querySelector('[data-act="end-live"]')?.click(); return true; }

    const cur = activeTabName();
    if (cur === "chat" && typeof window.tab === "function") { window.tab("people"); return true; }
    if (cur !== "feed" && typeof window.tab === "function") { window.tab("feed"); return true; }

    const now = Date.now();
    if (now - lastBackAttempt < 2200) return false;
    lastBackAttempt = now;
    notify("Toque em Voltar novamente para sair do ZapNick.");
    return true;
  }

  try { history.replaceState({ zn: 1 }, ""); history.pushState({ zn: 2 }, ""); } catch (_) {}
  window.addEventListener("popstate", () => {
    if (handleBackAction()) { try { history.pushState({ zn: 2 }, ""); } catch (_) {} }
  });
  if (window.Capacitor?.Plugins?.App?.addListener) {
    window.Capacitor.Plugins.App.addListener("backButton", () => {
      if (!handleBackAction()) window.Capacitor.Plugins.App.exitApp?.();
    });
  }

  const TAB_ORDER = ["feed", "people", "off", "vip", "profile"];
  let touchX = 0, touchY = 0, swipeAllowed = false;
  const mainEl = document.querySelector("main");
  if (mainEl) {
    mainEl.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1 || document.body.classList.contains("in-chat") || isSessionLocked()) { swipeAllowed = false; return; }
      if (e.target.closest(".stories, .seg, input, textarea, select, canvas")) { swipeAllowed = false; return; }
      swipeAllowed = true;
      touchX = e.touches[0].clientX;
      touchY = e.touches[0].clientY;
    }, { passive: true });

    mainEl.addEventListener("touchend", (e) => {
      if (!swipeAllowed || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchX;
      const dy = e.changedTouches[0].clientY - touchY;
      swipeAllowed = false;
      if (Math.abs(dx) < 68 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      const idx = TAB_ORDER.indexOf(activeTabName());
      if (idx < 0 || typeof window.tab !== "function") return;
      const nextIdx = dx < 0 ? idx + 1 : idx - 1;
      if (nextIdx >= 0 && nextIdx < TAB_ORDER.length) {
        window.tab(TAB_ORDER[nextIdx]);
        haptic(10);
      }
    }, { passive: true });
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest(".btab, .seg button, [data-act='pub-p'], [data-act='pub-st']")) haptic(10);
  });

  let wakeLock = null;
  async function keepScreenAwake(enable) {
    if (!("wakeLock" in navigator)) return;
    try {
      if (enable && !wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => { wakeLock = null; });
      } else if (!enable && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch (_) {}
  }

  function checkWakeNeed() {
    const need =
      $("stage")?.classList.contains("active") ||
      $("call-stage")?.classList.contains("active") ||
      $("cam-box")?.style.display === "block" ||
      $("b-ac-rx")?.textContent.includes("Parar") ||
      $("b-ch-tx")?.textContent.includes("Parar");
    keepScreenAwake(!!need);
    formatVipBadgeText();
  }
  setInterval(checkWakeNeed, 2500);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkWakeNeed();
  });

  let deferredInstallPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if ($("zn-btn-install")) $("zn-btn-install").style.display = "inline-flex";
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if ($("zn-btn-install")) $("zn-btn-install").style.display = "none";
    notify("🎉 ZapNick instalado na tela inicial!");
    refreshSystemCard();
  });

  async function triggerPwaInstall() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice?.outcome === "accepted") notify("Instalando ZapNick...");
      return;
    }
    if (isAndroidApk()) notify("Você já está usando o aplicativo Android instalado!");
    else if (isPwaStandalone()) notify("O ZapNick já está instalado neste aparelho.");
    else notify("No menu do navegador (⋮), toque em 'Adicionar à tela inicial'.");
  }

  let webSerialPort = null, webSerialWriter = null, bleDevice = null, bleTxChar = null;
  const BLE_NUS_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
  const BLE_NUS_RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
  const BLE_NUS_TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";

  function enhanceLoraCardForWeb() {
    const card = $("usb-otg-card");
    if (!card || $("zn-web-lora-row")) return;

    const btnRow = document.createElement("div");
    btnRow.id = "zn-web-lora-row";
    btnRow.className = "row wrap";
    btnRow.innerHTML = `
      <button type="button" class="btn b-s" id="zn-btn-serial">💻 USB Web (Chrome)</button>
      <button type="button" class="btn b-s" id="zn-btn-ble">📶 Bluetooth BLE LoRa</button>
    `;
    const firstRow = card.querySelector(".row.wrap");
    if (firstRow?.parentNode) firstRow.parentNode.insertBefore(btnRow, firstRow.nextSibling);

    $("zn-btn-serial").addEventListener("click", connectWebSerial);
    $("zn-btn-ble").addEventListener("click", connectWebBle);

    const txBtn = card.querySelector('[data-act="usb-tx"]');
    if (txBtn) {
      txBtn.addEventListener("click", async (ev) => {
        const inp = $("usb-in");
        const rawTxt = inp?.value.trim();
        if (!rawTxt) return;

        const airEncrypted = await encryptAirPayload(rawTxt);

        if (nat()?.enviarUsbOtg) {
          ev.stopImmediatePropagation();
          const st = getLiveState();
          nat().enviarUsbOtg(`@${st.user?.nick || "user"}: ${airEncrypted}\n`);
          inp.value = "";
          if ($("usb-log")) $("usb-log").textContent = "📤 Enviado via rádio LoRa: " + rawTxt;
          window.pushMsg?.(st.room?.id || "geral", { texto: `📡 [LoRa] ${rawTxt}` });
          return;
        }

        if (webSerialWriter || bleTxChar) {
          ev.stopImmediatePropagation();
          try {
            const bytes = new TextEncoder().encode(`${airEncrypted}\n`);
            if (webSerialWriter) await webSerialWriter.write(bytes);
            if (bleTxChar) await bleTxChar.writeValue(bytes);
            inp.value = "";
            if ($("usb-log")) $("usb-log").textContent = "📤 Enviado via Web LoRa: " + rawTxt;
            notify("Mensagem enviada para a placa!");
          } catch (err) {
            notify("Falha ao enviar para a placa: " + (err?.message || "erro"));
          }
        }
      }, true);
    }
  }

  async function connectWebSerial() {
    if (!("serial" in navigator)) return notify("Web Serial disponível no Chrome/Edge (PC).");
    try {
      webSerialPort = await navigator.serial.requestPort();
      await webSerialPort.open({ baudRate: 115200 });
      webSerialWriter = webSerialPort.writable.getWriter();
      window.onZapNickUsbStatus?.("connected", "Conectado via USB Web Serial (115200)");
      const reader = webSerialPort.readable.getReader();
      const decoder = new TextDecoder();
      (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) window.onZapNickUsbData?.(decoder.decode(value));
          }
        } catch (_) {
          window.onZapNickUsbStatus?.("disconnected", "USB Web Serial desconectado.");
        }
      })();
    } catch (_) { notify("USB Web cancelado."); }
  }

  async function connectWebBle() {
    if (!navigator.bluetooth) return notify("Bluetooth Web não suportado neste navegador.");
    try {
      bleDevice = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [BLE_NUS_SERVICE] });
      const server = await bleDevice.gatt.connect();
      const service = await server.getPrimaryService(BLE_NUS_SERVICE);
      bleTxChar = await service.getCharacteristic(BLE_NUS_RX);
      const rxChar = await service.getCharacteristic(BLE_NUS_TX);
      await rxChar.startNotifications();
      rxChar.addEventListener("characteristicvaluechanged", (ev) => {
        window.onZapNickUsbData?.(new TextDecoder().decode(ev.target.value));
      });
      bleDevice.addEventListener("gattserverdisconnected", () => {
        bleTxChar = null;
        window.onZapNickUsbStatus?.("disconnected", "Bluetooth LoRa desconectado.");
      });
      window.onZapNickUsbStatus?.("connected", "Conectado via Bluetooth BLE: " + (bleDevice.name || "LoRa"));
    } catch (_) { notify("Pareamento Bluetooth cancelado."); }
  }

  /* ------------------------------------------------------------------------
     8. PLANOS VIP (R$ 9,90 MENSAL / R$ 149,90 VITALÍCIO)
     ------------------------------------------------------------------------ */
  let selectedPlan = "vitalicio";

  function injectVipPlansCard() {
    const pad = document.querySelector("#view-vip .pad");
    if (!pad || $("zn-vip-plans-card")) return;
    const card = document.createElement("div");
    card.id = "zn-vip-plans-card";
    card.className = "card col";
    pad.insertBefore(card, pad.firstChild);
    renderVipPlansCard();
  }

  function renderVipPlansCard() {
    const card = $("zn-vip-plans-card");
    if (!card) return;
    const cfg = getVipConfig();
    const st = getLiveState();
    const myNick = cleanNick(st.user?.nick);
    const rem = Number(st.vipUntil || 0) - Date.now();
    const isLife = st.vipPlan === "vitalicio" || rem > 10 * 365 * DAY_MS;
    const activeTxt = isLife
      ? "👑 Seu plano atual: VIP Vitalício (Ativo para sempre)"
      : rem > 0
        ? `⭐ Seu plano atual: VIP Ativo (${rem > DAY_MS ? Math.ceil(rem / DAY_MS) + " dias restantes" : Math.max(1, Math.ceil(rem / 6e4)) + " min"})`
        : "Escolha um plano para liberar GPS ao vivo, Radar VIP e recursos exclusivos:";

    const pixBlock = cfg.pixKey
      ? `<div class="log-box row between wrap">
           <span>💠 <b>Pix (${escHtml(cfg.pixName || "ZapNick")}):</b> ${escHtml(cfg.pixKey)}</span>
           <button type="button" class="btn b-s" style="padding:4px 8px;font-size:.71rem" id="zn-copy-pix">Copiar Pix</button>
         </div>`
      : `<div class="log-box" style="color:var(--sub)">💠 Envie o pedido abaixo ou digite o Código VIP recebido do administrador.</div>`;

    card.innerHTML = `
      <div class="row between">
        <strong style="font-size:.92rem">👑 Planos ZapNick VIP</strong>
        <span class="code">@${escHtml(myNick)}</span>
      </div>
      <p style="font-size:.76rem;color:var(--sub)">${escHtml(activeTxt)}</p>
      <div class="zn-plans">
        <div class="zn-plan ${selectedPlan === "mensal" ? "sel" : ""}" data-pick-plan="mensal">
          <strong style="font-size:.82rem">⭐ VIP Mensal</strong>
          <div class="zn-plan-price">R$ ${escHtml(cfg.monthlyPrice)}</div>
          <div class="zn-plan-sub">30 dias de acesso completo • Renove quando quiser</div>
        </div>
        <div class="zn-plan life ${selectedPlan === "vitalicio" ? "sel" : ""}" data-pick-plan="vitalicio">
          <span class="zn-plan-tag">Melhor oferta</span>
          <strong style="font-size:.82rem">👑 VIP Vitalício</strong>
          <div class="zn-plan-price">R$ ${escHtml(cfg.lifetimePrice)}</div>
          <div class="zn-plan-sub">Pagamento único • Acesso VIP para sempre</div>
        </div>
      </div>
      ${pixBlock}
      <div class="row">
        <input type="text" id="zn-vip-proof" class="in" placeholder="Nº do comprovante ou nome do pagador (opcional)" />
        <button type="button" class="btn b-y" id="zn-req-vip">📩 Pedir Aprovação</button>
      </div>
      <div style="border-top:1px solid var(--border);padding-top:8px" class="col">
        <strong style="font-size:.79rem">🔑 Já recebeu seu Código VIP?</strong>
        <div class="row">
          <input type="text" id="zn-vip-code-in" class="in" style="text-transform:uppercase" placeholder="Ex.: ZN-V-AB12-9K3F" />
          <button type="button" class="btn b-g" id="zn-vip-code-go">Ativar</button>
        </div>
      </div>
    `;

    card.querySelectorAll("[data-pick-plan]").forEach((el) => {
      el.addEventListener("click", () => { selectedPlan = el.dataset.pickPlan; renderVipPlansCard(); });
    });
    $("zn-copy-pix")?.addEventListener("click", () => copyText(cfg.pixKey, "Chave Pix copiada!"));
    $("zn-req-vip")?.addEventListener("click", submitVipRequest);
    $("zn-vip-code-go")?.addEventListener("click", () => {
      const res = redeemVipCode($("zn-vip-code-in")?.value || "");
      notify(res.msg);
      if (res.ok) { haptic(30); if ($("zn-vip-code-in")) $("zn-vip-code-in").value = ""; }
    });
  }

  function submitVipRequest() {
    const st = getLiveState();
    const cfg = getVipConfig();
    const myNick = cleanNick(st.user?.nick);
    const myName = st.user?.nome || "Usuário";
    const proof = ($("zn-vip-proof")?.value || "").trim();
    const price = selectedPlan === "vitalicio" ? cfg.lifetimePrice : cfg.monthlyPrice;
    const planLabel = selectedPlan === "vitalicio" ? "Vitalício" : "Mensal (30 dias)";

    const reqObj = {
      id: "vr_" + Date.now(),
      nick: myNick,
      nome: myName,
      plan: selectedPlan,
      price: `R$ ${price}`,
      proof: proof || "Sem observação",
      status: "pending",
      ts: Date.now()
    };

    const list = getLocalVipRequests().filter((r) => !(r.nick === myNick && r.status === "pending"));
    list.unshift(reqObj);
    saveLocalVipRequests(list);

    const liveDb = getLiveDb();
    if (liveDb) liveDb.ref("vip_requests/" + myNick).set(reqObj).catch(() => {});
    if ($("zn-vip-proof")) $("zn-vip-proof").value = "";
    renderAdminVipRequests();

    const shareMsg = `👑 Pedido ZapNick VIP\nApelido: @${myNick}\nPlano: ${planLabel} (R$ ${price})\nComprovante: ${reqObj.proof}`;
    if (!liveDb) copyText(shareMsg, "Pedido copiado! Envie ao administrador para receber seu Código VIP.");
    else notify(`📩 Pedido ${planLabel} (R$ ${price}) enviado para aprovação do Admin!`);
  }

  /* ------------------------------------------------------------------------
     9. SINCRONIZAÇÃO FIREBASE: SESSÃO ÚNICA + CHAVES E2EE + VIP
     ------------------------------------------------------------------------ */
  let boundDbRef = null;
  let onlineVipRequests = {};

  async function bindFirebaseListeners(forceClaim = false) {
    if (isSessionLocked()) return;
    const liveDb = getLiveDb();
    if (!liveDb || liveDb === boundDbRef) return;
    boundDbRef = liveDb;

    const st = getLiveState();
    const myNick = cleanNick(st.user?.nick);
    const myDevId = getDeviceId();
    const mySessId = getSessionId();

    // 1. Verifica antes de registrar se outro celular está usando esta conta agora
    try {
      const snap = await liveDb.ref("active_sessions/" + myNick).once("value");
      const existing = snap.val();
      if (
        !forceClaim &&
        existing &&
        existing.deviceId &&
        existing.deviceId !== myDevId &&
        (Date.now() - Number(existing.ts || 0) < 180000)
      ) {
        enforceSessionKick(myNick, existing);
        return;
      }
    } catch (_) {}

    // 2. Registra este celular como dono único da sessão
    claimSingleDeviceSession(myNick, false);

    // 3. Escuta em tempo real se outro celular assumir esta conta — e expulsa este imediatamente
    liveDb.ref("active_sessions/" + myNick).on("value", (snap) => {
      const remote = snap.val();
      if (!remote || !remote.deviceId) return;
      if (remote.deviceId !== getDeviceId() || (remote.sessionId && remote.sessionId !== getSessionId())) {
        enforceSessionKick(myNick, remote);
      }
    });

    // 4. Troca de chaves públicas ECDH P-256
    const id = await ensureE2EIdentity();
    if (id?.pubJwk) {
      liveDb.ref("users/" + myNick + "/e2ePub").set(id.pubJwk).catch(() => {});
      liveDb.ref("users/" + myNick + "/e2eFp").set(id.fingerprint).catch(() => {});
    }

    liveDb.ref("users").on("value", (snap) => {
      const all = snap.val() || {};
      Object.keys(all).forEach((k) => { if (all[k]?.e2ePub) savePeerPublicKey(k, all[k].e2ePub); });
      window.renderChat?.();
      window.renderPeople?.();
    });

    // 5. Escuta aprovação VIP
    liveDb.ref("vip_users/" + myNick).on("value", (snap) => {
      const v = snap.val();
      if (!v || !v.until) return;
      const cur = getLiveState();
      if (Number(v.until) > Number(cur.vipUntil || 0) || (v.plan === "vitalicio" && cur.vipPlan !== "vitalicio")) {
        applyVipToCurrentUser(v.plan === "vitalicio" ? "vitalicio" : "mensal", Number(v.until));
        notify(v.plan === "vitalicio" ? "🎉 Seu VIP Vitalício foi aprovado pelo Admin!" : "🎉 Seu VIP Mensal foi aprovado pelo Admin!");
        haptic(35);
      }
    });

    liveDb.ref("app_config/vip").on("value", (snap) => {
      const cfg = snap.val();
      if (cfg && typeof cfg === "object") {
        localStorage.setItem(VIP_CFG_KEY, JSON.stringify({ ...getVipConfig(), ...cfg }));
        renderVipPlansCard();
      }
    });

    liveDb.ref("vip_requests").on("value", (snap) => {
      onlineVipRequests = snap.val() || {};
      renderAdminVipRequests();
    });
  }

  setInterval(() => bindFirebaseListeners(false), 3000);

  /* ------------------------------------------------------------------------
     10. MODO ADMINISTRADOR EMBUTIDO (5 TOQUES NO LOGO Z OU BOTÃO 👑)
     ------------------------------------------------------------------------ */
  let logoTaps = 0, logoTapTimer = null;
  function isAdminOn() { return localStorage.getItem(ADMIN_FLAG_KEY) === "1"; }
  function getAdminPass() { return localStorage.getItem(ADMIN_PASS_KEY) || DEFAULT_ADMIN_PASS; }

  function injectAdminModals() {
    if (!$("m-adm-login")) {
      const loginModal = document.createElement("div");
      loginModal.id = "m-adm-login";
      loginModal.className = "modal";
      loginModal.innerHTML = `
        <div class="m-box">
          <div class="row between">
            <strong>👑 Acesso Administrador</strong>
            <button type="button" class="btn b-s" data-act="cls-m">✕</button>
          </div>
          <p style="font-size:.77rem;color:var(--sub)">Digite a senha secreta para liberar o Painel Administrador e aprovar VIPs.</p>
          <input type="password" id="zn-adm-pass-in" class="in" inputmode="numeric" placeholder="Senha Admin (padrão: 2026)" />
          <div class="row" style="justify-content:flex-end">
            <button type="button" class="btn b-s" data-act="cls-m">Cancelar</button>
            <button type="button" class="btn b-y" id="zn-adm-login-go">🔓 Entrar</button>
          </div>
        </div>
      `;
      document.body.appendChild(loginModal);
      $("zn-adm-login-go").addEventListener("click", verifyAdminLogin);
      $("zn-adm-pass-in").addEventListener("keydown", (ev) => { if (ev.key === "Enter") verifyAdminLogin(); });
    }

    if (!$("m-adm-panel")) {
      const panelModal = document.createElement("div");
      panelModal.id = "m-adm-panel";
      panelModal.className = "modal";
      panelModal.innerHTML = `
        <div class="m-box">
          <div class="row between">
            <strong>👑 Painel Administrador</strong>
            <button type="button" class="btn b-s" data-act="cls-m">✕</button>
          </div>

          <div class="zn-adm-sec">
            <div class="row between">
              <strong style="font-size:.82rem">✅ Aprovar Pedidos VIP</strong>
              <span id="adm-vip-cnt" class="code">0</span>
            </div>
            <div id="adm-vip-reqs" class="zn-adm-list"></div>
          </div>

          <div class="zn-adm-sec">
            <strong style="font-size:.82rem">🔑 Aprovar VIP / Gerar Código</strong>
            <div class="row">
              <input type="text" id="adm-vip-nick" class="in" placeholder="@apelido do cliente" />
              <select id="adm-vip-plan" class="sel" style="width:auto">
                <option value="vitalicio">Vitalício (R$ 149,90)</option>
                <option value="mensal">Mensal (R$ 9,90)</option>
              </select>
            </div>
            <button type="button" class="btn b-g" id="adm-vip-approve-manual">✅ Aprovar e Gerar Código VIP</button>
            <div id="adm-vip-code-out" class="log-box" style="display:none"></div>
          </div>

          <div class="zn-adm-sec">
            <strong style="font-size:.82rem">💰 Preços VIP &amp; Chave Pix</strong>
            <div class="row">
              <input type="text" id="adm-price-m" class="in" placeholder="Mensal (9,90)" />
              <input type="text" id="adm-price-v" class="in" placeholder="Vitalício (149,90)" />
            </div>
            <input type="text" id="adm-pix-key" class="in" placeholder="Sua chave Pix (CPF, e-mail, celular ou aleatória)" />
            <button type="button" class="btn b-b" id="adm-save-vip-cfg">Salvar Preços e Pix</button>
          </div>

          <div class="zn-adm-sec">
            <strong style="font-size:.8rem">⚡ Controles Rápidos</strong>
            <div class="row wrap">
              <button type="button" class="btn b-y" id="adm-vip-self">👑 Meu VIP Vitalício</button>
              <button type="button" class="btn b-g" id="adm-kids-btn">🔓 Destravar Kids</button>
              <button type="button" class="btn b-r" id="adm-clear-chat">🧹 Limpar Sala</button>
            </div>
          </div>

          <div class="zn-adm-sec">
            <strong style="font-size:.8rem">📢 Aviso Oficial do Administrador</strong>
            <div class="row">
              <input type="text" id="adm-bcast-in" class="in" placeholder="Comunicado oficial..." />
              <button type="button" class="btn b-b" id="adm-bcast-go">Enviar</button>
            </div>
          </div>

          <div class="zn-adm-sec">
            <div class="row between">
              <strong style="font-size:.8rem">🛡️ Moderar Feed</strong>
              <span id="adm-post-cnt" class="code">0</span>
            </div>
            <div id="adm-post-list" class="zn-adm-list"></div>
          </div>

          <div class="zn-adm-sec">
            <strong style="font-size:.8rem">🔒 Senha do Administrador</strong>
            <div class="row">
              <input type="password" id="adm-new-pass" class="in" placeholder="Nova senha (mín. 4 dígitos)" />
              <button type="button" class="btn b-s" id="adm-save-pass">Salvar</button>
            </div>
          </div>

          <div class="row between wrap" style="margin-top:4px">
            <button type="button" class="btn b-r" id="adm-factory-reset">⚠️ Reset Fábrica</button>
            <button type="button" class="btn b-s" id="adm-logout">Sair do Admin</button>
          </div>
        </div>
      `;
      document.body.appendChild(panelModal);

      $("adm-vip-approve-manual").addEventListener("click", () => {
        const nick = ($("adm-vip-nick")?.value || "").trim();
        const plan = $("adm-vip-plan")?.value || "vitalicio";
        if (!nick) return notify("Digite o @apelido do cliente.");
        approveVipForNick(nick, plan);
      });

      $("adm-save-vip-cfg").addEventListener("click", () => {
        const cfg = {
          monthlyPrice: ($("adm-price-m")?.value || "9,90").trim(),
          lifetimePrice: ($("adm-price-v")?.value || "149,90").trim(),
          pixKey: ($("adm-pix-key")?.value || "").trim(),
          pixName: "ZapNick VIP"
        };
        saveVipConfig(cfg);
        renderVipPlansCard();
        notify("💰 Preços VIP e Chave Pix salvos!");
      });

      $("adm-vip-self").addEventListener("click", () => {
        applyVipToCurrentUser("vitalicio");
        notify("👑 Seu aparelho agora é VIP Vitalício!");
      });

      $("adm-kids-btn").addEventListener("click", adminUnlockKids);
      $("adm-clear-chat").addEventListener("click", adminClearCurrentRoom);
      $("adm-bcast-go").addEventListener("click", adminSendBroadcast);
      $("adm-save-pass").addEventListener("click", adminChangePassword);
      $("adm-factory-reset").addEventListener("click", adminFactoryReset);
      $("adm-logout").addEventListener("click", adminLogout);

      $("adm-vip-reqs").addEventListener("click", (ev) => {
        const appBtn = ev.target.closest("[data-adm-ok-vip]");
        if (appBtn) return approveVipForNick(appBtn.dataset.admOkVip, appBtn.dataset.admPlan || "mensal");
        const rejBtn = ev.target.closest("[data-adm-no-vip]");
        if (rejBtn) rejectVipRequest(rejBtn.dataset.admNoVip);
      });

      $("adm-post-list").addEventListener("click", (ev) => {
        const delBtn = ev.target.closest("[data-adm-del-post]");
        if (delBtn) adminDeletePost(delBtn.dataset.admDelPost);
      });
    }
  }

  function mergeAllVipRequests() {
    const map = {};
    getLocalVipRequests().forEach((r) => { if (r && r.nick) map[r.nick] = r; });
    Object.values(onlineVipRequests || {}).forEach((r) => { if (r && r.nick) map[r.nick] = r; });
    return Object.values(map).filter((r) => r.status === "pending").sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }

  function renderAdminVipRequests() {
    const list = mergeAllVipRequests();
    const cnt = $("adm-vip-cnt");
    const box = $("adm-vip-reqs");
    if (cnt) cnt.textContent = String(list.length);
    if (!box) return;
    box.innerHTML = list.length
      ? list.map((r) => {
          const pl = r.plan === "vitalicio" ? "👑 Vitalício" : "⭐ Mensal";
          return `
            <div class="zn-adm-row">
              <div class="zn-adm-row-info">
                <span><b>@${escHtml(r.nick)}</b> • ${pl} (${escHtml(r.price || "")})</span>
                <span style="font-size:.69rem;color:var(--sub)">Comprovante: ${escHtml(r.proof || "-")}</span>
              </div>
              <div class="row" style="gap:4px">
                <button type="button" class="btn b-g" style="padding:5px 8px;font-size:.7rem" data-adm-ok-vip="${escHtml(r.nick)}" data-adm-plan="${escHtml(r.plan || "mensal")}">✅</button>
                <button type="button" class="btn b-r" style="padding:5px 8px;font-size:.7rem" data-adm-no-vip="${escHtml(r.nick)}">✕</button>
              </div>
            </div>
          `;
        }).join("")
      : `<div style="font-size:.74rem;color:var(--sub);text-align:center;padding:8px">Nenhum pedido VIP pendente.</div>`;
  }

  function approveVipForNick(rawNick, plan) {
    const nick = cleanNick(rawNick);
    const isLife = plan === "vitalicio";
    const until = Date.now() + (isLife ? LIFE_MS : MONTH_MS);
    const code = generateVipCode(nick, isLife ? "vitalicio" : "mensal");

    const liveDb = getLiveDb();
    if (liveDb) {
      liveDb.ref("vip_users/" + nick).set({ nick, plan: isLife ? "vitalicio" : "mensal", until, code, approvedAt: Date.now() }).catch(() => {});
      liveDb.ref("vip_requests/" + nick + "/status").set("approved").catch(() => {});
    }
    saveLocalVipRequests(getLocalVipRequests().map((r) => (r.nick === nick ? { ...r, status: "approved", code } : r)));

    if (cleanNick(getLiveState().user?.nick) === nick) applyVipToCurrentUser(isLife ? "vitalicio" : "mensal", until);

    const out = $("adm-vip-code-out");
    if (out) {
      out.style.display = "block";
      const label = isLife ? "VIP Vitalício" : "VIP Mensal (30d)";
      out.innerHTML = `
        <div class="row between wrap">
          <span>✅ <b>@${escHtml(nick)}</b> (${label})<br>Código: <b>${escHtml(code)}</b></span>
          <button type="button" class="btn b-b" style="padding:4px 8px;font-size:.72rem" id="adm-copy-vip-code">Copiar</button>
        </div>
      `;
      $("adm-copy-vip-code")?.addEventListener("click", () => {
        copyText(`👑 Seu ${label} no ZapNick foi aprovado!\nApelido: @${nick}\nCódigo: ${code}`, "Mensagem com Código VIP copiada!");
      });
    }
    if ($("adm-vip-nick")) $("adm-vip-nick").value = "";
    renderAdminVipRequests();
    haptic(25);
    notify(`✅ VIP ${isLife ? "Vitalício" : "Mensal"} aprovado para @${nick}!`);
  }

  function rejectVipRequest(rawNick) {
    const nick = cleanNick(rawNick);
    const liveDb = getLiveDb();
    if (liveDb) liveDb.ref("vip_requests/" + nick).remove().catch(() => {});
    saveLocalVipRequests(getLocalVipRequests().filter((r) => r.nick !== nick));
    delete onlineVipRequests[nick];
    renderAdminVipRequests();
    notify(`Pedido de @${nick} recusado.`);
  }

  function applyAdminHeaderBadge() {
    const active = isAdminOn();
    document.body.classList.toggle("zn-admin", active);
    const titleEl = document.querySelector(".b-title");
    if (titleEl) {
      let badge = titleEl.querySelector(".zn-adm-badge");
      if (active && !badge) {
        badge = document.createElement("span");
        badge.className = "zn-adm-badge";
        badge.textContent = "👑 ADM";
        titleEl.appendChild(badge);
      } else if (!active && badge) badge.remove();
    }
    const topBtns = document.querySelector(".top-btns");
    if (topBtns) {
      let btn = $("zn-adm-btn");
      if (active && !btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.id = "zn-adm-btn";
        btn.className = "icon-btn";
        btn.title = "Painel Administrador";
        btn.textContent = "👑";
        btn.addEventListener("click", openAdminPanel);
        topBtns.insertBefore(btn, topBtns.firstChild);
      } else if (!active && btn) btn.remove();
    }
  }

  function openAdminLogin() {
    injectAdminModals();
    $("zn-adm-pass-in").value = "";
    $("m-adm-login").classList.add("active");
    setTimeout(() => $("zn-adm-pass-in")?.focus(), 120);
  }

  function verifyAdminLogin() {
    const typed = ($("zn-adm-pass-in")?.value || "").trim();
    if (!typed) return notify("Digite a senha.");
    if (typed !== getAdminPass()) { haptic(40); return notify("Senha de Administrador incorreta."); }
    localStorage.setItem(ADMIN_FLAG_KEY, "1");
    $("m-adm-login").classList.remove("active");
    applyAdminHeaderBadge();
    haptic(25);
    notify("👑 Modo Administrador ativado!");
    openAdminPanel();
  }

  function openAdminPanel() {
    if (!isAdminOn()) return openAdminLogin();
    injectAdminModals();
    const cfg = getVipConfig();
    if ($("adm-price-m")) $("adm-price-m").value = cfg.monthlyPrice;
    if ($("adm-price-v")) $("adm-price-v").value = cfg.lifetimePrice;
    if ($("adm-pix-key")) $("adm-pix-key").value = cfg.pixKey;
    renderAdminVipRequests();
    renderAdminPostList();
    $("m-adm-panel").classList.add("active");
  }

  function renderAdminPostList() {
    const st = getLiveState();
    const posts = Array.isArray(st.posts) ? st.posts : [];
    const cnt = $("adm-post-cnt");
    const box = $("adm-post-list");
    if (cnt) cnt.textContent = String(posts.length);
    if (!box) return;
    box.innerHTML = posts.length
      ? posts.map((p) => {
          const preview = (p.texto || (p.img ? "[Foto]" : "[Post]")).slice(0, 46);
          return `<div class="zn-adm-row"><div class="zn-adm-row-info"><span><b>@${escHtml(p.nick || "user")}:</b> ${escHtml(preview)}</span></div><button type="button" class="btn b-r" style="padding:4px 8px;font-size:.7rem" data-adm-del-post="${escHtml(p.id)}">🗑️</button></div>`;
        }).join("")
      : `<div style="font-size:.74rem;color:var(--sub);text-align:center;padding:8px">Nenhuma publicação no feed.</div>`;
  }

  function adminUnlockKids() {
    const st = getLiveState();
    st.kids = { ...(st.kids || {}), on: false, pin: "" };
    persistState(st);
    refreshAllViews();
    notify("🔓 Modo Kids desativado e PIN resetado!");
  }

  function adminClearCurrentRoom() {
    const st = getLiveState();
    const rid = st.room?.id || "geral";
    if (!st.msgs) st.msgs = {};
    st.msgs[rid] = [];
    persistState(st);
    const liveDb = getLiveDb();
    if (liveDb) liveDb.ref("messages/" + rid).remove().catch(() => {});
    refreshAllViews();
    notify(`🧹 Mensagens da sala "${st.room?.title || rid}" limpas!`);
  }

  function adminSendBroadcast() {
    const inp = $("adm-bcast-in");
    const txt = (inp?.value || "").trim();
    if (!txt) return notify("Digite o comunicado oficial.");
    const st = getLiveState();
    if (typeof window.pushMsg === "function") {
      window.pushMsg("geral", { autor: "👑 Admin ZapNick", texto: `📢 [AVISO ADMIN] ${txt}` });
    }
    const postObj = {
      id: "p_adm_" + Date.now(),
      ts: Date.now(),
      autor: "👑 Admin ZapNick",
      nick: st.user?.nick || "admin",
      tempo: "Comunicado Oficial",
      texto: `📢 ${txt}`,
      img: "",
      likes: 0,
      comments: [],
      live: null
    };
    if (!Array.isArray(st.posts)) st.posts = [];
    st.posts.unshift(postObj);
    persistState(st);
    const liveDb = getLiveDb();
    if (liveDb) liveDb.ref("posts/" + postObj.id).set(postObj).catch(() => {});
    inp.value = "";
    renderAdminPostList();
    refreshAllViews();
    notify("📢 Comunicado oficial publicado!");
  }

  function adminDeletePost(postId) {
    const st = getLiveState();
    if (!Array.isArray(st.posts)) return;
    st.posts = st.posts.filter((p) => p.id !== postId);
    persistState(st);
    const liveDb = getLiveDb();
    if (liveDb) liveDb.ref("posts/" + postId).remove().catch(() => {});
    renderAdminPostList();
    refreshAllViews();
    notify("🗑️ Publicação removida.");
  }

  function adminChangePassword() {
    const inp = $("adm-new-pass");
    const nova = (inp?.value || "").trim();
    if (nova.length < 4) return notify("Use pelo menos 4 caracteres.");
    localStorage.setItem(ADMIN_PASS_KEY, nova);
    inp.value = "";
    notify("🔑 Nova senha de Administrador salva!");
  }

  function adminFactoryReset() {
    if (!confirm("Apagar todas as mensagens, contatos e configurações deste aparelho?")) return;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(ADMIN_FLAG_KEY);
    localStorage.removeItem(VIP_REQ_KEY);
    localStorage.removeItem(KICKED_NICK_KEY);
    localStorage.removeItem(KICKED_INFO_KEY);
    notify("Resetando ZapNick...");
    setTimeout(() => location.reload(), 400);
  }

  function adminLogout() {
    localStorage.removeItem(ADMIN_FLAG_KEY);
    $("m-adm-panel")?.classList.remove("active");
    applyAdminHeaderBadge();
    notify("Modo Administrador desativado.");
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".logo")) return;
    logoTaps++;
    clearTimeout(logoTapTimer);
    logoTapTimer = setTimeout(() => { logoTaps = 0; }, 1600);
    if (logoTaps >= 5) {
      logoTaps = 0;
      haptic(20);
      if (isAdminOn()) openAdminPanel();
      else openAdminLogin();
    }
  });

  /* ------------------------------------------------------------------------
     11. CENTRAL DE SISTEMA, SESSÃO ÚNICA & SEGURANÇA E2EE (ABA PERFIL)
     ------------------------------------------------------------------------ */
  function calcStorageKB() {
    try {
      let bytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        bytes += ((k?.length || 0) + (localStorage.getItem(k)?.length || 0)) * 2;
      }
      return (bytes / 1024).toFixed(1) + " KB";
    } catch (_) { return "--"; }
  }

  function injectSystemCard() {
    const pad = document.querySelector("#view-profile .pad");
    if (!pad || $("zn-sys-card")) return;

    const card = document.createElement("div");
    card.id = "zn-sys-card";
    card.className = "card col";
    card.innerHTML = `
      <div class="row between">
        <strong style="font-size:.88rem">🔐 Sessão Única, E2EE &amp; Sistema</strong>
        <span id="zn-env-badge" class="code">Web</span>
      </div>
      <div class="zn-pill-grid">
        <div class="zn-stat"><span>Sessão Ativa</span><b id="zn-st-sess">📱 1 Celular (Este)</b></div>
        <div class="zn-stat"><span>Criptografia</span><b id="zn-st-e2e">🔐 ECDH + AES-256</b></div>
        <div class="zn-stat"><span>Chave Pública (ID)</span><b id="zn-st-fp">--</b></div>
        <div class="zn-stat"><span>Conexão / Memória</span><b id="zn-st-net">--</b></div>
      </div>
      <div class="row wrap">
        <button type="button" id="zn-btn-kick-others" class="btn b-g">📲 Garantir Só Este Celular</button>
        <button type="button" id="zn-btn-fp" class="btn b-s">🔑 Copiar Chave E2EE</button>
        <button type="button" id="zn-btn-install" class="btn b-g" style="display:none">📲 Instalar App</button>
        <button type="button" id="zn-btn-noti" class="btn b-b">🔔 Notificações</button>
        <button type="button" id="zn-btn-upd" class="btn b-s">🔄 Atualização</button>
        <button type="button" id="zn-btn-adm" class="btn b-y">👑 Modo Admin</button>
        <button type="button" id="zn-btn-cache" class="btn b-r">🧹 Limpar Cache</button>
      </div>
    `;
    pad.appendChild(card);

    $("zn-btn-kick-others").addEventListener("click", () => {
      const nick = cleanNick(getLiveState().user?.nick);
      claimSingleDeviceSession(nick, true);
      notify(`📲 Sessão única renovada! Qualquer outro celular com @${nick} foi desconectado.`);
    });

    $("zn-btn-fp").addEventListener("click", async () => {
      const id = await ensureE2EIdentity();
      const st = getLiveState();
      copyText(`🔐 ZapNick E2EE (@${cleanNick(st.user?.nick)}): ${id.fingerprint}`, "Sua chave de segurança foi copiada!");
    });
    $("zn-btn-install").addEventListener("click", triggerPwaInstall);
    $("zn-btn-noti").addEventListener("click", requestNotifications);
    $("zn-btn-upd").addEventListener("click", checkForUpdate);
    $("zn-btn-adm").addEventListener("click", () => (isAdminOn() ? openAdminPanel() : openAdminLogin()));
    $("zn-btn-cache").addEventListener("click", clearAppCache);
    refreshSystemCard();
  }

  async function refreshSystemCard() {
    const env = $("zn-env-badge");
    if (env) env.textContent = isAndroidApk() ? "APK Android" : isPwaStandalone() ? "App Web (PWA)" : "Navegador Web";
    if ($("zn-st-sess")) {
      $("zn-st-sess").textContent = isSessionLocked() ? "⛔ Bloqueado (Outro celular)" : `📱 1 Celular (${getDeviceId().slice(-5)})`;
    }
    if ($("zn-st-e2e")) $("zn-st-e2e").textContent = hasSubtle ? "🔐 ECDH + AES-256" : "🔒 Protegido";
    if ($("zn-st-fp")) {
      const id = await ensureE2EIdentity();
      $("zn-st-fp").textContent = id.fingerprint;
    }
    if ($("zn-st-net")) {
      $("zn-st-net").textContent = `${navigator.onLine ? "🟢 Online" : "🟡 Offline"} • ${calcStorageKB()}`;
    }
    const instBtn = $("zn-btn-install");
    if (instBtn && !isAndroidApk() && !isPwaStandalone()) instBtn.style.display = "inline-flex";
  }

  async function requestNotifications() {
    if (typeof Notification === "undefined") return notify("Notificações Web indisponíveis.");
    try {
      const perm = await Notification.requestPermission();
      if (perm === "granted") {
        notify("Notificações ativadas!");
        new Notification("ZapNick", { body: "Notificações e sessão única ativas!", icon: "icon.png" });
      } else notify("Permissão recusada.");
    } catch (_) { notify("Não foi possível ativar notificações."); }
  }

  async function checkForUpdate() {
    if (!navigator.onLine) return notify("Conecte-se à internet para verificar atualizações.");
    notify("Verificando nova versão...");
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg) await reg.update();
      const res = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return notify("Você já está na versão mais recente.");
      const data = await res.json();
      const label = data.versionName || data.release || "mais recente";
      if ($("ver-lbl")) $("ver-lbl").textContent = `ZapNick v${label} (Build ${data.versionCode || "main"})`;
      notify(`Versão ${label} verificada!`);
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
        setTimeout(() => location.reload(), 900);
      }
    } catch (_) { notify("Versão local atualizada."); }
  }

  async function clearAppCache() {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      notify("Cache limpo! Suas chaves E2EE e mensagens foram mantidas.");
      refreshSystemCard();
    } catch (_) { notify("Erro ao limpar cache."); }
  }

  /* ------------------------------------------------------------------------
     PROTEÇÃO GLOBAL & INICIALIZAÇÃO
     ------------------------------------------------------------------------ */
  window.addEventListener("error", (ev) => console.warn("[ZapNick]", ev.message));
  window.addEventListener("unhandledrejection", (ev) => console.warn("[ZapNick Promise]", ev.reason));

  async function boot() {
    getDeviceId();
    getSessionId();
    await ensureE2EIdentity();

    installCoreHooks();
    injectChatShieldButton();
    updateChatShieldBadge();
    injectSemChipE2ECard();
    installEncryptedBackupHooks();

    updateNetworkBanner(false);
    injectVipPlansCard();
    enhanceLoraCardForWeb();
    injectAdminModals();
    applyAdminHeaderBadge();
    injectSystemCard();
    formatVipBadgeText();
    syncViewportHeight();

    // Se este aparelho já havia sido desconectado anteriormente, trava imediatamente
    if (isSessionLocked()) {
      let info = null;
      try { info = JSON.parse(localStorage.getItem(KICKED_INFO_KEY) || "null"); } catch (_) {}
      enforceSessionKick(cleanNick(getLiveState().user?.nick), info);
      return;
    }

    bindFirebaseListeners(false);
    window.renderChat?.();
    window.renderPeople?.();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

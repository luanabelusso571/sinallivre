/* ==========================================================================
   ZapNick Engine (app.js) — Web PWA + Android Nativo + Modo Admin + VIP
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "zapnick_v8";
  const ADMIN_FLAG_KEY = "zapnick_admin_on";
  const ADMIN_PASS_KEY = "zapnick_admin_pass";
  const VIP_CFG_KEY = "zapnick_vip_cfg";
  const VIP_REQ_KEY = "zapnick_vip_reqs";
  const VIP_USED_KEY = "zapnick_vip_used_codes";
  const DEFAULT_ADMIN_PASS = "2026";
  const VIP_SALT = "ZN_VIP_2026_BR";

  const DAY_MS = 864e5;
  const MONTH_MS = 30 * DAY_MS;
  const LIFE_MS = 36500 * DAY_MS; // ~100 anos (vitalício)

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

  /* ------------------------------------------------------------------------
     CONFIGURAÇÃO E ASSINATURA DE CÓDIGOS VIP (R$ 9,90 MENSAL / R$ 149,90 VITALÍCIO)
     ------------------------------------------------------------------------ */
  function getVipConfig() {
    const def = {
      monthlyPrice: "9,90",
      lifetimePrice: "149,90",
      pixKey: "",
      pixName: "ZapNick VIP"
    };
    try {
      const saved = JSON.parse(localStorage.getItem(VIP_CFG_KEY) || "{}");
      return { ...def, ...saved };
    } catch (_) {
      return def;
    }
  }

  function saveVipConfig(cfg) {
    localStorage.setItem(VIP_CFG_KEY, JSON.stringify(cfg));
    const liveDb = getLiveDb();
    if (liveDb) {
      liveDb.ref("app_config/vip").set(cfg).catch(() => {});
    }
  }

  function getLocalVipRequests() {
    try {
      const arr = JSON.parse(localStorage.getItem(VIP_REQ_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveLocalVipRequests(list) {
    localStorage.setItem(VIP_REQ_KEY, JSON.stringify(list.slice(0, 50)));
  }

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
    const sig = vipSig(nick, pCode, nonce);
    return `ZN-${pCode}-${nonce}-${sig}`;
  }

  function redeemVipCode(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    const match = code.match(/^ZN-([MV])-([A-Z0-9]{4})-([A-Z0-9]{4})$/);
    if (!match) return { ok: false, msg: "Formato de código inválido (ex.: ZN-V-XXXX-XXXX)." };

    const [, pCode, nonce, sig] = match;
    const st = getLiveState();
    const myNick = cleanNick(st.user?.nick);

    if (vipSig(myNick, pCode, nonce) !== sig) {
      return { ok: false, msg: `Código inválido para o apelido @${myNick}.` };
    }

    let used = [];
    try { used = JSON.parse(localStorage.getItem(VIP_USED_KEY) || "[]"); } catch (_) {}
    if (used.includes(code)) {
      return { ok: false, msg: "Este código VIP já foi utilizado neste aparelho." };
    }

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

    return {
      ok: true,
      msg: isLife ? "👑 VIP Vitalício ativado para sempre!" : "⭐ VIP Mensal (30 dias) ativado!"
    };
  }

  function applyVipToCurrentUser(plan, customUntil) {
    const st = getLiveState();
    const now = Date.now();
    if (plan === "vitalicio") {
      st.vipPlan = "vitalicio";
      st.vipUntil = customUntil || (now + LIFE_MS);
    } else {
      st.vipPlan = "mensal";
      const baseTime = Math.max(now, Number(st.vipUntil || 0));
      st.vipUntil = customUntil || (baseTime + MONTH_MS);
    }
    persistState(st);
    refreshAllViews();
  }

  function formatVipBadgeText() {
    const badge = $("v-badge");
    if (!badge) return;
    const st = getLiveState();
    const blk = st.kids?.on && st.kids?.gps;
    const until = Number(st.vipUntil || 0);
    const rem = until - Date.now();
    if (blk || rem <= 0) return;

    if (st.vipPlan === "vitalicio" || rem > 10 * 365 * DAY_MS) {
      badge.textContent = "👑 VIP Vitalício";
      badge.style.background = "rgba(245,158,11,.22)";
      badge.style.color = "#b45309";
    } else if (rem > DAY_MS) {
      const days = Math.ceil(rem / DAY_MS);
      badge.textContent = `⭐ VIP (${days}d)`;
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
  }

  /* ------------------------------------------------------------------------
     1. ESTILOS EXTRAS (Rede, Planos VIP, Central do Sistema e Painel Admin)
     ------------------------------------------------------------------------ */
  const style = document.createElement("style");
  style.textContent = `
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

    /* Planos VIP */
    .zn-plans{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .zn-plan{
      background:var(--soft);border:2px solid var(--border);border-radius:14px;
      padding:10px;cursor:pointer;display:flex;flex-direction:column;gap:4px;position:relative;
      transition:border-color .2s,transform .15s;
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

    /* Admin */
    body.zn-admin header{box-shadow:0 2px 14px rgba(245,158,11,.35)}
    .zn-adm-badge{
      display:inline-flex;align-items:center;gap:3px;background:#f59e0b;color:#111827;
      font-size:.6rem;font-weight:900;padding:1px 6px;border-radius:99px;margin-left:5px;
      vertical-align:middle;
    }
    #zn-adm-btn{background:#f59e0b!important;color:#111827!important;border-color:#fde68a!important;font-weight:900}
    .zn-adm-list{display:flex;flex-direction:column;gap:6px;max-height:185px;overflow-y:auto}
    .zn-adm-row{
      display:flex;align-items:center;justify-content:space-between;gap:8px;
      background:var(--card);border:1px solid var(--border);border-radius:10px;
      padding:7px 9px;font-size:.76rem;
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
     2. BARRA DE STATUS DE REDE (ONLINE / OFFLINE)
     ------------------------------------------------------------------------ */
  const netBar = document.createElement("div");
  netBar.id = "zn-net-bar";
  const headerEl = document.querySelector("header");
  if (headerEl && headerEl.parentNode) {
    headerEl.parentNode.insertBefore(netBar, headerEl.nextSibling);
  }

  function updateNetworkBanner(showOnlineToast) {
    if (!navigator.onLine) {
      netBar.className = "offline";
      netBar.textContent = "📵 Sem internet — Modo Offline e recursos Sem Chip ativos";
    } else if (showOnlineToast) {
      netBar.className = "online";
      netBar.textContent = "🌐 Conexão restaurada! Sincronizando...";
      setTimeout(() => { if (navigator.onLine) netBar.className = ""; }, 2600);
    } else {
      netBar.className = "";
    }
    refreshSystemCard();
  }

  window.addEventListener("offline", () => { updateNetworkBanner(false); haptic(25); });
  window.addEventListener("online", () => { updateNetworkBanner(true); haptic(18); });

  /* ------------------------------------------------------------------------
     3. TECLADO VIRTUAL E VIEWPORT REAL (ANDROID & WEB)
     ------------------------------------------------------------------------ */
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
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) {
      setTimeout(syncViewportHeight, 220);
    }
  });
  document.addEventListener("focusout", () => {
    setTimeout(() => { document.body.style.height = ""; }, 180);
  });

  /* ------------------------------------------------------------------------
     4. BOTÃO VOLTAR NATIVO DO ANDROID E NAVEGAÇÃO SEGURA
     ------------------------------------------------------------------------ */
  let lastBackAttempt = 0;

  function activeTabName() {
    const active = document.querySelector(".view.active");
    return active ? active.id.replace("view-", "") : "feed";
  }

  function handleBackAction() {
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

  try {
    history.replaceState({ zn: 1 }, "");
    history.pushState({ zn: 2 }, "");
  } catch (_) {}

  window.addEventListener("popstate", () => {
    if (handleBackAction()) {
      try { history.pushState({ zn: 2 }, ""); } catch (_) {}
    }
  });

  if (window.Capacitor?.Plugins?.App?.addListener) {
    window.Capacitor.Plugins.App.addListener("backButton", () => {
      if (!handleBackAction()) window.Capacitor.Plugins.App.exitApp?.();
    });
  }

  /* ------------------------------------------------------------------------
     5. GESTOS DE DESLIZAR (SWIPE) ENTRE AS 5 ABAS + FEEDBACK TÁTIL
     ------------------------------------------------------------------------ */
  const TAB_ORDER = ["feed", "people", "off", "vip", "profile"];
  let touchX = 0, touchY = 0, swipeAllowed = false;

  const mainEl = document.querySelector("main");
  if (mainEl) {
    mainEl.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1 || document.body.classList.contains("in-chat")) { swipeAllowed = false; return; }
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

  /* ------------------------------------------------------------------------
     6. WAKE LOCK (TELA ACESA EM LIVES, CHAMADAS E MODOS SEM CHIP)
     ------------------------------------------------------------------------ */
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

  /* ------------------------------------------------------------------------
     7. INSTALADOR PWA (BOTÃO INSTALAR NA WEB)
     ------------------------------------------------------------------------ */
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

  /* ------------------------------------------------------------------------
     8. SUPORTE WEB PARA RÁDIO LORA (WEB SERIAL + BLUETOOTH BLE)
     ------------------------------------------------------------------------ */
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
        if (nat()?.enviarUsbOtg) return;
        const inp = $("usb-in");
        const txt = inp?.value.trim();
        if (!txt) return;
        if (webSerialWriter || bleTxChar) {
          ev.stopImmediatePropagation();
          try {
            const bytes = new TextEncoder().encode(`${txt}\n`);
            if (webSerialWriter) await webSerialWriter.write(bytes);
            if (bleTxChar) await bleTxChar.writeValue(bytes);
            inp.value = "";
            if ($("usb-log")) $("usb-log").textContent = "📤 Enviado via Web LoRa: " + txt;
            notify("Mensagem enviada para a placa!");
          } catch (err) {
            notify("Falha ao enviar para a placa: " + (err?.message || "erro"));
          }
        }
      }, true);
    }
  }

  async function connectWebSerial() {
    if (!("serial" in navigator)) return notify("Web Serial disponível no Chrome/Edge (PC). No celular use APK USB-C OTG ou BLE.");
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
    } catch (_) {
      notify("USB Web cancelado.");
    }
  }

  async function connectWebBle() {
    if (!navigator.bluetooth) return notify("Bluetooth Web não suportado neste navegador.");
    try {
      bleDevice = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [BLE_NUS_SERVICE]
      });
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
    } catch (_) {
      notify("Pareamento Bluetooth cancelado.");
    }
  }

  /* ------------------------------------------------------------------------
     9. CARTÃO DE PLANOS VIP & ATIVAÇÃO NA ABA VIP (MENSAL R$ 9,90 | VITALÍCIO R$ 149,90)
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
      el.addEventListener("click", () => {
        selectedPlan = el.dataset.pickPlan;
        renderVipPlansCard();
      });
    });

    $("zn-copy-pix")?.addEventListener("click", () => copyText(cfg.pixKey, "Chave Pix copiada!"));
    $("zn-req-vip")?.addEventListener("click", submitVipRequest);
    $("zn-vip-code-go")?.addEventListener("click", () => {
      const code = $("zn-vip-code-in")?.value || "";
      const res = redeemVipCode(code);
      notify(res.msg);
      if (res.ok) {
        haptic(30);
        if ($("zn-vip-code-in")) $("zn-vip-code-in").value = "";
      }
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
    if (liveDb) {
      liveDb.ref("vip_requests/" + myNick).set(reqObj).catch(() => {});
    }

    if ($("zn-vip-proof")) $("zn-vip-proof").value = "";
    renderAdminVipRequests();

    const shareMsg = `👑 Pedido ZapNick VIP\nApelido: @${myNick}\nPlano: ${planLabel} (R$ ${price})\nComprovante: ${reqObj.proof}`;
    if (!liveDb) {
      copyText(shareMsg, "Pedido copiado! Envie ao administrador para receber seu Código VIP.");
    } else {
      notify(`📩 Pedido ${planLabel} (R$ ${price}) enviado para aprovação do Admin!`);
    }
  }

  /* ------------------------------------------------------------------------
     10. SINCRONIZAÇÃO DE APROVAÇÕES VIP NO FIREBASE (ONLINE EM TEMPO REAL)
     ------------------------------------------------------------------------ */
  let boundDbRef = null;
  let onlineVipRequests = {};

  function bindFirebaseVipListeners() {
    const liveDb = getLiveDb();
    if (!liveDb || liveDb === boundDbRef) return;
    boundDbRef = liveDb;

    const st = getLiveState();
    const myNick = cleanNick(st.user?.nick);

    // 1. Escuta aprovação do próprio usuário em tempo real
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

    // 2. Escuta preços e chave Pix oficiais configurados pelo Admin
    liveDb.ref("app_config/vip").on("value", (snap) => {
      const cfg = snap.val();
      if (cfg && typeof cfg === "object") {
        localStorage.setItem(VIP_CFG_KEY, JSON.stringify({ ...getVipConfig(), ...cfg }));
        renderVipPlansCard();
      }
    });

    // 3. Escuta fila de pedidos VIP para o Admin aprovar
    liveDb.ref("vip_requests").on("value", (snap) => {
      onlineVipRequests = snap.val() || {};
      renderAdminVipRequests();
    });
  }

  setInterval(bindFirebaseVipListeners, 3000);

  /* ------------------------------------------------------------------------
     11. MODO ADMINISTRADOR EMBUTIDO (5 TOQUES NO LOGO Z OU BOTÃO 👑)
     ------------------------------------------------------------------------ */
  let logoTaps = 0, logoTapTimer = null;

  function isAdminOn() {
    return localStorage.getItem(ADMIN_FLAG_KEY) === "1";
  }

  function getAdminPass() {
    return localStorage.getItem(ADMIN_PASS_KEY) || DEFAULT_ADMIN_PASS;
  }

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

          <!-- APROVAR PEDIDOS VIP PENDENTES -->
          <div class="zn-adm-sec">
            <div class="row between">
              <strong style="font-size:.82rem">✅ Aprovar Pedidos VIP</strong>
              <span id="adm-vip-cnt" class="code">0</span>
            </div>
            <div id="adm-vip-reqs" class="zn-adm-list"></div>
          </div>

          <!-- APROVAR POR @APELIDO E GERAR CÓDIGO VIP -->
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

          <!-- CONFIGURAR PREÇOS E CHAVE PIX -->
          <div class="zn-adm-sec">
            <strong style="font-size:.82rem">💰 Preços VIP &amp; Chave Pix</strong>
            <div class="row">
              <input type="text" id="adm-price-m" class="in" placeholder="Mensal (9,90)" />
              <input type="text" id="adm-price-v" class="in" placeholder="Vitalício (149,90)" />
            </div>
            <input type="text" id="adm-pix-key" class="in" placeholder="Sua chave Pix (CPF, e-mail, celular ou aleatória)" />
            <button type="button" class="btn b-b" id="adm-save-vip-cfg">Salvar Preços e Pix</button>
          </div>

          <!-- CONTROLES RÁPIDOS -->
          <div class="zn-adm-sec">
            <strong style="font-size:.8rem">⚡ Controles Rápidos</strong>
            <div class="row wrap">
              <button type="button" class="btn b-y" id="adm-vip-self">👑 Meu VIP Vitalício</button>
              <button type="button" class="btn b-g" id="adm-kids-btn">🔓 Destravar Kids</button>
              <button type="button" class="btn b-r" id="adm-clear-chat">🧹 Limpar Sala</button>
            </div>
          </div>

          <!-- AVISO OFICIAL -->
          <div class="zn-adm-sec">
            <strong style="font-size:.8rem">📢 Aviso Oficial do Administrador</strong>
            <div class="row">
              <input type="text" id="adm-bcast-in" class="in" placeholder="Comunicado oficial..." />
              <button type="button" class="btn b-b" id="adm-bcast-go">Enviar</button>
            </div>
          </div>

          <!-- MODERAR FEED -->
          <div class="zn-adm-sec">
            <div class="row between">
              <strong style="font-size:.8rem">🛡️ Moderar Feed</strong>
              <span id="adm-post-cnt" class="code">0</span>
            </div>
            <div id="adm-post-list" class="zn-adm-list"></div>
          </div>

          <!-- TROCAR SENHA -->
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
        if (appBtn) {
          approveVipForNick(appBtn.dataset.admOkVip, appBtn.dataset.admPlan || "mensal");
          return;
        }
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
    return Object.values(map)
      .filter((r) => r.status === "pending")
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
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

    // 1. Aprova direto no Firebase (libera no celular do cliente automaticamente)
    const liveDb = getLiveDb();
    if (liveDb) {
      liveDb.ref("vip_users/" + nick).set({
        nick,
        plan: isLife ? "vitalicio" : "mensal",
        until,
        code,
        approvedAt: Date.now()
      }).catch(() => {});
      liveDb.ref("vip_requests/" + nick + "/status").set("approved").catch(() => {});
    }

    // 2. Atualiza fila local
    const localReqs = getLocalVipRequests().map((r) =>
      r.nick === nick ? { ...r, status: "approved", code } : r
    );
    saveLocalVipRequests(localReqs);

    // 3. Se for o próprio usuário deste aparelho, ativa imediatamente
    const st = getLiveState();
    if (cleanNick(st.user?.nick) === nick) {
      applyVipToCurrentUser(isLife ? "vitalicio" : "mensal", until);
    }

    // 4. Mostra o código assinado para copiar/enviar ao cliente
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
        copyText(
          `👑 Seu ${label} no ZapNick foi aprovado!\nApelido: @${nick}\nCódigo de ativação: ${code}`,
          "Mensagem com Código VIP copiada!"
        );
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
      } else if (!active && badge) {
        badge.remove();
      }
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
      } else if (!active && btn) {
        btn.remove();
      }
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
    if (typed !== getAdminPass()) {
      haptic(40);
      return notify("Senha de Administrador incorreta.");
    }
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
          return `
            <div class="zn-adm-row">
              <div class="zn-adm-row-info"><span><b>@${escHtml(p.nick || "user")}:</b> ${escHtml(preview)}</span></div>
              <button type="button" class="btn b-r" style="padding:4px 8px;font-size:.7rem" data-adm-del-post="${escHtml(p.id)}">🗑️</button>
            </div>
          `;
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
    notify("Resetando ZapNick...");
    setTimeout(() => location.reload(), 400);
  }

  function adminLogout() {
    localStorage.removeItem(ADMIN_FLAG_KEY);
    $("m-adm-panel")?.classList.remove("active");
    applyAdminHeaderBadge();
    notify("Modo Administrador desativado.");
  }

  // Gatilho secreto: 5 toques rápidos no logo Z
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
     12. CENTRAL DE SISTEMA, NOTIFICAÇÕES, CACHE E ATUALIZAÇÃO (ABA PERFIL)
     ------------------------------------------------------------------------ */
  function calcStorageKB() {
    try {
      let bytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        bytes += ((k?.length || 0) + (localStorage.getItem(k)?.length || 0)) * 2;
      }
      return (bytes / 1024).toFixed(1) + " KB";
    } catch (_) {
      return "--";
    }
  }

  function injectSystemCard() {
    const pad = document.querySelector("#view-profile .pad");
    if (!pad || $("zn-sys-card")) return;

    const card = document.createElement("div");
    card.id = "zn-sys-card";
    card.className = "card col";
    card.innerHTML = `
      <div class="row between">
        <strong style="font-size:.88rem">⚙️ Central Web &amp; Android</strong>
        <span id="zn-env-badge" class="code">Web</span>
      </div>
      <div class="zn-pill-grid">
        <div class="zn-stat"><span>Conexão</span><b id="zn-st-net">Online</b></div>
        <div class="zn-stat"><span>Armazenamento</span><b id="zn-st-mem">--</b></div>
        <div class="zn-stat"><span>Modo Admin</span><b id="zn-st-adm">Desativado</b></div>
        <div class="zn-stat"><span>Notificações</span><b id="zn-st-not">--</b></div>
      </div>
      <div class="row wrap">
        <button type="button" id="zn-btn-install" class="btn b-g" style="display:none">📲 Instalar App</button>
        <button type="button" id="zn-btn-noti" class="btn b-b">🔔 Notificações</button>
        <button type="button" id="zn-btn-upd" class="btn b-s">🔄 Atualização</button>
        <button type="button" id="zn-btn-adm" class="btn b-y">👑 Modo Admin</button>
        <button type="button" id="zn-btn-cache" class="btn b-r">🧹 Limpar Cache</button>
      </div>
    `;
    pad.appendChild(card);

    $("zn-btn-install").addEventListener("click", triggerPwaInstall);
    $("zn-btn-noti").addEventListener("click", requestNotifications);
    $("zn-btn-upd").addEventListener("click", checkForUpdate);
    $("zn-btn-adm").addEventListener("click", () => (isAdminOn() ? openAdminPanel() : openAdminLogin()));
    $("zn-btn-cache").addEventListener("click", clearAppCache);
    refreshSystemCard();
  }

  function refreshSystemCard() {
    const env = $("zn-env-badge");
    if (env) env.textContent = isAndroidApk() ? "APK Android" : isPwaStandalone() ? "App Web (PWA)" : "Navegador Web";
    if ($("zn-st-net")) $("zn-st-net").textContent = navigator.onLine ? "🟢 Online" : "🟡 Offline";
    if ($("zn-st-mem")) $("zn-st-mem").textContent = calcStorageKB();
    if ($("zn-st-adm")) $("zn-st-adm").textContent = isAdminOn() ? "👑 Ativo" : "Desativado";
    if ($("zn-st-not")) {
      const perm = typeof Notification !== "undefined" ? Notification.permission : "unsupported";
      $("zn-st-not").textContent = perm === "granted" ? "Ativadas" : perm === "denied" ? "Bloqueadas" : perm === "default" ? "Pendente" : "N/D";
    }
    const instBtn = $("zn-btn-install");
    if (instBtn && !isAndroidApk() && !isPwaStandalone()) instBtn.style.display = "inline-flex";
  }

  async function requestNotifications() {
    if (typeof Notification === "undefined") return notify("Notificações Web indisponíveis neste aparelho.");
    try {
      const perm = await Notification.requestPermission();
      refreshSystemCard();
      if (perm === "granted") {
        notify("Notificações ativadas!");
        new Notification("ZapNick", { body: "Notificações ativadas com sucesso!", icon: "icon.png" });
      } else {
        notify("Permissão de notificação recusada.");
      }
    } catch (_) {
      notify("Não foi possível ativar notificações.");
    }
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
      if ($("ver-lbl")) $("ver-lbl").textContent = `ZapNick v${label} (Build ${data.versionCode || "web"})`;
      notify(`Versão ${label} verificada!`);
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
        setTimeout(() => location.reload(), 900);
      }
    } catch (_) {
      notify("Versão local atualizada.");
    }
  }

  async function clearAppCache() {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      notify("Cache limpo! Seus contatos e mensagens foram mantidos.");
      refreshSystemCard();
    } catch (_) {
      notify("Erro ao limpar cache.");
    }
  }

  /* ------------------------------------------------------------------------
     13. PROTEÇÃO GLOBAL & INICIALIZAÇÃO
     ------------------------------------------------------------------------ */
  window.addEventListener("error", (ev) => console.warn("[ZapNick]", ev.message));
  window.addEventListener("unhandledrejection", (ev) => console.warn("[ZapNick Promise]", ev.reason));

  function boot() {
    updateNetworkBanner(false);
    injectVipPlansCard();
    enhanceLoraCardForWeb();
    injectAdminModals();
    applyAdminHeaderBadge();
    injectSystemCard();
    formatVipBadgeText();
    bindFirebaseVipListeners();
    syncViewportHeight();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
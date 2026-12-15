/* ==========================================================================
   ZapNick Engine (app.js) — Camada Web PWA + Android Nativo (Capacitor)
   ========================================================================== */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const nat = () => window.ZapNickNative || null;
  const isAndroidApk = () => !!(nat() || window.Capacitor?.isNativePlatform?.());
  const isPwaStandalone = () =>
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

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
    notify._t = setTimeout(() => el.classList.remove("show"), 2700);
  }

  function haptic(ms = 14) {
    try {
      if (nat()?.vibrar) nat().vibrar(ms);
      else if (navigator.vibrate) navigator.vibrate(ms);
    } catch (_) {}
  }

  /* ------------------------------------------------------------------------
     1. ESTILOS EXTRAS (Barra Offline, Cartão Sistema e Ajustes de Teclado)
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
      netBar.textContent = "🌐 Conexão restaurada! Sincronizando mensagens...";
      setTimeout(() => {
        if (navigator.onLine) netBar.className = "";
      }, 2600);
    } else {
      netBar.className = "";
    }
    refreshSystemCard();
  }

  window.addEventListener("offline", () => {
    updateNetworkBanner(false);
    haptic(25);
  });
  window.addEventListener("online", () => {
    updateNetworkBanner(true);
    haptic(18);
  });

  /* ------------------------------------------------------------------------
     3. TECLADO VIRTUAL E VIEWPORT REAL (ANDROID & WEB)
     ------------------------------------------------------------------------ */
  function syncViewportHeight() {
    const vv = window.visualViewport;
    if (!vv) return;
    document.body.style.height = vv.height + "px";
    if (document.body.classList.contains("in-chat")) {
      const msgs = $("chat-msgs");
      if (msgs) {
        requestAnimationFrame(() => {
          msgs.scrollTop = msgs.scrollHeight;
        });
      }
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
    setTimeout(() => {
      document.body.style.height = "";
    }, 180);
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
    // 1. Fecha camuflagem calculadora se estiver aberta
    if ($("calc-mask")?.classList.contains("active")) {
      return true;
    }
    // 2. Fecha qualquer modal aberto
    const openModal = document.querySelector(".modal.active");
    if (openModal) {
      openModal.classList.remove("active");
      return true;
    }
    // 3. Fecha visualizador de status
    if ($("sv")?.classList.contains("active")) {
      $("sv").classList.remove("active");
      return true;
    }
    // 4. Encerra chamada ou live ao voltar
    if ($("call-stage")?.classList.contains("active")) {
      document.querySelector('[data-act="call-end"]')?.click();
      return true;
    }
    if ($("stage")?.classList.contains("active")) {
      document.querySelector('[data-act="end-live"]')?.click();
      return true;
    }
    // 5. Sai da conversa para a lista de conversas
    const cur = activeTabName();
    if (cur === "chat" && typeof window.tab === "function") {
      window.tab("people");
      return true;
    }
    // 6. Volta de qualquer outra aba para o Início
    if (cur !== "feed" && typeof window.tab === "function") {
      window.tab("feed");
      return true;
    }
    // 7. No Início: exige dois toques para sair
    const now = Date.now();
    if (now - lastBackAttempt < 2200) {
      return false;
    }
    lastBackAttempt = now;
    notify("Toque em Voltar novamente para sair do ZapNick.");
    return true;
  }

  try {
    history.replaceState({ zn: 1 }, "");
    history.pushState({ zn: 2 }, "");
  } catch (_) {}

  window.addEventListener("popstate", () => {
    const handled = handleBackAction();
    if (handled) {
      try {
        history.pushState({ zn: 2 }, "");
      } catch (_) {}
    }
  });

  // Integração direta com o plugin App do Capacitor (quando disponível no APK)
  if (window.Capacitor?.Plugins?.App?.addListener) {
    window.Capacitor.Plugins.App.addListener("backButton", () => {
      const handled = handleBackAction();
      if (!handled) {
        window.Capacitor.Plugins.App.exitApp?.();
      }
    });
  }

  /* ------------------------------------------------------------------------
     5. GESTOS DE DESLIZAR (SWIPE) ENTRE AS 5 ABAS + FEEDBACK TÁTIL
     ------------------------------------------------------------------------ */
  const TAB_ORDER = ["feed", "people", "off", "vip", "profile"];
  let touchX = 0;
  let touchY = 0;
  let swipeAllowed = false;

  const mainEl = document.querySelector("main");
  if (mainEl) {
    mainEl.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1 || document.body.classList.contains("in-chat")) {
          swipeAllowed = false;
          return;
        }
        const target = e.target;
        if (target.closest(".stories, .seg, input, textarea, select, canvas")) {
          swipeAllowed = false;
          return;
        }
        swipeAllowed = true;
        touchX = e.touches[0].clientX;
        touchY = e.touches[0].clientY;
      },
      { passive: true }
    );

    mainEl.addEventListener(
      "touchend",
      (e) => {
        if (!swipeAllowed || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchX;
        const dy = e.changedTouches[0].clientY - touchY;
        swipeAllowed = false;

        if (Math.abs(dx) < 68 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
        const cur = activeTabName();
        const idx = TAB_ORDER.indexOf(cur);
        if (idx < 0 || typeof window.tab !== "function") return;

        const nextIdx = dx < 0 ? idx + 1 : idx - 1;
        if (nextIdx >= 0 && nextIdx < TAB_ORDER.length) {
          window.tab(TAB_ORDER[nextIdx]);
          haptic(10);
        }
      },
      { passive: true }
    );
  }

  // Vibração tátil discreta ao trocar de aba ou clicar em ações principais
  document.addEventListener("click", (e) => {
    if (e.target.closest(".btab, .seg button, [data-act='pub-p'], [data-act='pub-st']")) {
      haptic(10);
    }
  });

  /* ------------------------------------------------------------------------
     6. WAKE LOCK (IMPEDE A TELA DE APAGAR EM LIVES, CHAMADAS E RÁDIO)
     ------------------------------------------------------------------------ */
  let wakeLock = null;

  async function keepScreenAwake(enable) {
    if (!("wakeLock" in navigator)) return;
    try {
      if (enable && !wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {
          wakeLock = null;
        });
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
  }

  setInterval(checkWakeNeed, 2500);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkWakeNeed();
  });

  /* ------------------------------------------------------------------------
     7. INSTALADOR PWA (BOTÃO INSTALAR NO NAVEGADOR WEB)
     ------------------------------------------------------------------------ */
  let deferredInstallPrompt = null;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = $("zn-btn-install");
    if (btn) btn.style.display = "inline-flex";
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    const btn = $("zn-btn-install");
    if (btn) btn.style.display = "none";
    notify("🎉 ZapNick instalado na tela inicial!");
    refreshSystemCard();
  });

  async function triggerPwaInstall() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice?.outcome === "accepted") {
        notify("Instalando ZapNick...");
      }
      return;
    }
    if (isAndroidApk()) {
      notify("Você já está usando o aplicativo Android instalado!");
    } else if (isPwaStandalone()) {
      notify("O ZapNick já está instalado neste aparelho.");
    } else {
      notify("No menu do navegador (⋮), toque em 'Adicionar à tela inicial'.");
    }
  }

  /* ------------------------------------------------------------------------
     8. SUPORTE WEB PARA RÁDIO LORA (WEB SERIAL + BLUETOOTH BLE)
     ------------------------------------------------------------------------ */
  let webSerialPort = null;
  let webSerialWriter = null;
  let bleDevice = null;
  let bleTxChar = null;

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
    if (firstRow && firstRow.parentNode) {
      firstRow.parentNode.insertBefore(btnRow, firstRow.nextSibling);
    }

    $("zn-btn-serial").addEventListener("click", connectWebSerial);
    $("zn-btn-ble").addEventListener("click", connectWebBle);

    // Intercepta envio do campo LoRa quando conectado via Web Serial ou BLE
    const txBtn = card.querySelector('[data-act="usb-tx"]');
    if (txBtn) {
      txBtn.addEventListener(
        "click",
        async (ev) => {
          if (nat()?.enviarUsbOtg) return; // No APK usa a ponte nativa Android
          const inp = $("usb-in");
          const txt = inp?.value.trim();
          if (!txt) return;

          if (webSerialWriter || bleTxChar) {
            ev.stopImmediatePropagation();
            const payload = `${txt}\n`;
            try {
              const bytes = new TextEncoder().encode(payload);
              if (webSerialWriter) await webSerialWriter.write(bytes);
              if (bleTxChar) await bleTxChar.writeValue(bytes);
              inp.value = "";
              if ($("usb-log")) $("usb-log").textContent = "📤 Enviado via Web LoRa: " + txt;
              notify("Mensagem enviada para a placa!");
            } catch (err) {
              notify("Falha ao enviar para a placa: " + (err?.message || "erro"));
            }
          }
        },
        true
      );
    }
  }

  async function connectWebSerial() {
    if (!("serial" in navigator)) {
      return notify("Web Serial disponível no Chrome/Edge (computador). No celular use o APK USB-C OTG ou Bluetooth BLE.");
    }
    try {
      webSerialPort = await navigator.serial.requestPort();
      await webSerialPort.open({ baudRate: 115200 });
      webSerialWriter = webSerialPort.writable.getWriter();
      window.onZapNickUsbStatus?.("connected", "Conectado via USB Web Serial (115200 baud)");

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
    } catch (err) {
      notify("USB Web cancelado ou indisponível.");
    }
  }

  async function connectWebBle() {
    if (!navigator.bluetooth) {
      return notify("Bluetooth Web não suportado neste navegador.");
    }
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
        const chunk = new TextDecoder().decode(ev.target.value);
        window.onZapNickUsbData?.(chunk);
      });
      bleDevice.addEventListener("gattserverdisconnected", () => {
        bleTxChar = null;
        window.onZapNickUsbStatus?.("disconnected", "Bluetooth LoRa desconectado.");
      });
      window.onZapNickUsbStatus?.("connected", "Conectado via Bluetooth BLE: " + (bleDevice.name || "LoRa"));
    } catch (_) {
      notify("Pareamento Bluetooth BLE cancelado.");
    }
  }

  /* ------------------------------------------------------------------------
     9. CENTRAL DE SISTEMA, NOTIFICAÇÕES, CACHE E ATUALIZAÇÃO (ABA PERFIL)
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
        <div class="zn-stat"><span>Armazenamento Local</span><b id="zn-st-mem">--</b></div>
        <div class="zn-stat"><span>Tela Ativa</span><b id="zn-st-wl">Automático</b></div>
        <div class="zn-stat"><span>Notificações</span><b id="zn-st-not">--</b></div>
      </div>
      <div class="row wrap">
        <button type="button" id="zn-btn-install" class="btn b-g" style="display:none">📲 Instalar App</button>
        <button type="button" id="zn-btn-noti" class="btn b-b">🔔 Ativar Notificações</button>
        <button type="button" id="zn-btn-upd" class="btn b-s">🔄 Buscar Atualização</button>
        <button type="button" id="zn-btn-cache" class="btn b-r">🧹 Limpar Cache</button>
      </div>
    `;
    pad.appendChild(card);

    $("zn-btn-install").addEventListener("click", triggerPwaInstall);
    $("zn-btn-noti").addEventListener("click", requestNotifications);
    $("zn-btn-upd").addEventListener("click", checkForUpdate);
    $("zn-btn-cache").addEventListener("click", clearAppCache);
    refreshSystemCard();
  }

  function refreshSystemCard() {
    const env = $("zn-env-badge");
    if (env) {
      env.textContent = isAndroidApk() ? "APK Android" : isPwaStandalone() ? "App Web (PWA)" : "Navegador Web";
    }
    if ($("zn-st-net")) $("zn-st-net").textContent = navigator.onLine ? "🟢 Online" : "🟡 Offline";
    if ($("zn-st-mem")) $("zn-st-mem").textContent = calcStorageKB();
    if ($("zn-st-wl")) $("zn-st-wl").textContent = "wakeLock" in navigator ? "Suportado" : "Padrão";
    if ($("zn-st-not")) {
      const perm = typeof Notification !== "undefined" ? Notification.permission : "unsupported";
      $("zn-st-not").textContent =
        perm === "granted" ? "Ativadas" : perm === "denied" ? "Bloqueadas" : perm === "default" ? "Pendente" : "N/D";
    }
    const instBtn = $("zn-btn-install");
    if (instBtn && !isAndroidApk() && !isPwaStandalone()) {
      instBtn.style.display = deferredInstallPrompt ? "inline-flex" : "inline-flex";
    }
  }

  async function requestNotifications() {
    if (typeof Notification === "undefined") {
      return notify("Notificações Web indisponíveis neste aparelho.");
    }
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
      notify(`Versão ${label} verificada! Recarregando recursos...`);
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
     10. PROTEÇÃO GLOBAL CONTRA ERROS SILENCIOSOS
     ------------------------------------------------------------------------ */
  window.addEventListener("error", (ev) => {
    console.warn("[ZapNick]", ev.message);
  });
  window.addEventListener("unhandledrejection", (ev) => {
    console.warn("[ZapNick Promise]", ev.reason);
  });

  /* ------------------------------------------------------------------------
     INICIALIZAÇÃO
     ------------------------------------------------------------------------ */
  function boot() {
    updateNetworkBanner(false);
    enhanceLoraCardForWeb();
    injectSystemCard();
    syncViewportHeight();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

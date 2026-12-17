/* ZapNick Admin Sync v7.1 — Conecta o app principal ao Painel Master ADM */
(function () {
  "use strict";
  const CTRL_KEY = "zapnick_admin_control_v1";
  const isAdmin = () => localStorage.getItem("zapnick_admin_on") === "1";
  const myNick = () => String(window.state?.user?.nick || "").toLowerCase().replace(/^@/, "");

  function applyControl(ctrl) {
    if (!ctrl || typeof ctrl !== "object") return;
    localStorage.setItem(CTRL_KEY, JSON.stringify(ctrl));

    // 1. Aviso Global (faixa dourada no topo)
    let bar = document.getElementById("zn-global-bc");
    if (ctrl.broadcast) {
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "zn-global-bc";
        bar.style.cssText = "background:#f59e0b;color:#111827;padding:7px 12px;font-size:.76rem;font-weight:800;text-align:center;flex-shrink:0";
        document.querySelector("header")?.insertAdjacentElement("afterend", bar);
      }
      bar.textContent = "📢 " + ctrl.broadcast;
    } else if (bar) bar.remove();

    // 2. Modo Manutenção ou Banimento (Admin nunca é bloqueado)
    let lock = document.getElementById("zn-adm-lock");
    const banned = !isAdmin() && ctrl.banned && ctrl.banned[myNick()];
    const maint = !isAdmin() && ctrl.maintenance;
    if (banned || maint) {
      if (!lock) {
        lock = document.createElement("div");
        lock.id = "zn-adm-lock";
        lock.style.cssText = "position:fixed;inset:0;z-index:99990;background:rgba(9,13,20,.96);color:#fff;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center";
        document.body.appendChild(lock);
      }
      lock.innerHTML = `<div style="max-width:340px;background:#111827;border:2px solid #f59e0b;border-radius:18px;padding:20px"><div style="font-size:2.4rem">${banned ? "🚫" : "🛠️"}</div><h2 style="margin:8px 0;font-size:1.1rem">${banned ? "Conta suspensa pelo Admin" : "ZapNick em Manutenção"}</h2><p style="font-size:.82rem;color:#94a3b8">${banned ? "Seu @apelido foi bloqueado pela administração." : (ctrl.maintenanceMsg || "Voltamos em breve!")}</p></div>`;
    } else if (lock) lock.remove();

    // 3. Usuário Silenciado
    const muted = !isAdmin() && ctrl.muted && ctrl.muted[myNick()];
    const cIn = document.getElementById("c-in");
    if (cIn && muted) {
      cIn.disabled = true;
      cIn.placeholder = "🔇 Você foi silenciado pelo Administrador";
    }
  }

  function watchFirebase() {
    if (window.db && !window._znAdminSyncBound) {
      window._znAdminSyncBound = true;
      window.db.ref("admin_control").on("value", (s) => { if (s.val()) applyControl(s.val()); });
    }
  }

  try { applyControl(JSON.parse(localStorage.getItem(CTRL_KEY) || "{}")); } catch (_) {}
  setInterval(watchFirebase, 2000);
})();
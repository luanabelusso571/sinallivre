/* ZapNick Admin Sync v8.1.0 — Controle total em tempo real a partir do admin.html */
(function () {
  "use strict";
  const CTRL_KEY = "zapnick_admin_control_v1";
  const isAdmin = () => localStorage.getItem("zapnick_admin_on") === "1";
  const myNick = () => String(window.state?.user?.nick || "").toLowerCase().replace(/^@/, "");

  function applyControl(ctrl) {
    if (!ctrl || typeof ctrl !== "object") return;
    localStorage.setItem(CTRL_KEY, JSON.stringify(ctrl));

    let bar = document.getElementById("zn-global-bc");
    if (ctrl.broadcast) {
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "zn-global-bc";
        bar.style.cssText =
          "background:#f59e0b;color:#111827;padding:7px 12px;font-size:.76rem;font-weight:800;text-align:center;flex-shrink:0";
        document.querySelector("header")?.insertAdjacentElement("afterend", bar);
      }
      bar.textContent = "📢 " + ctrl.broadcast;
    } else if (bar) {
      bar.remove();
    }

    let lock = document.getElementById("zn-adm-lock");
    const banned = !isAdmin() && ctrl.banned && ctrl.banned[myNick()];
    const maint = !isAdmin() && ctrl.maintenance;
    if (banned || maint) {
      if (!lock) {
        lock = document.createElement("div");
        lock.id = "zn-adm-lock";
        lock.style.cssText =
          "position:fixed;inset:0;z-index:99990;background:rgba(9,13,20,.96);color:#fff;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center";
        document.body.appendChild(lock);
      }
      lock.innerHTML = `<div style="max-width:340px;background:#111827;border:2px solid #f59e0b;border-radius:18px;padding:20px"><div style="font-size:2.4rem">${banned ? "🚫" : "🛠️"}</div><h2 style="margin:8px 0;font-size:1.1rem">${banned ? "Conta suspensa pelo Admin" : "ZapNick em Manutenção"}</h2><p style="font-size:.82rem;color:#94a3b8">${banned ? "Seu @apelido foi bloqueado pela administração." : ctrl.maintenanceMsg || "Voltamos em breve!"}</p></div>`;
    } else if (lock) {
      lock.remove();
    }

    const muted = !isAdmin() && ctrl.muted && ctrl.muted[myNick()];
    const cIn = document.getElementById("c-in");
    if (cIn && muted) {
      cIn.disabled = true;
      cIn.placeholder = "🔇 Você foi silenciado pelo Administrador";
    }
  }

  function injectPostModButtons() {
    if (!isAdmin()) return;
    document.querySelectorAll("#feed-list article").forEach((art) => {
      if (art.querySelector(".zn-adm-del-post")) return;
      const likeBtn = art.querySelector('[data-act="lk-p"]');
      const pid = likeBtn?.dataset?.id;
      const actions = art.querySelector(".post-actions");
      if (!pid || !actions) return;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "post-act-btn zn-adm-del-post";
      delBtn.style.color = "#ef4444";
      delBtn.textContent = "🗑️ Apagar";
      delBtn.onclick = () => {
        if (!window.state || !Array.isArray(window.state.posts)) return;
        window.state.posts = window.state.posts.filter((p) => p.id !== pid);
        window.save?.();
        if (window.db) window.db.ref("posts/" + pid).remove().catch(() => {});
        window.renderFeed?.();
        window.toast?.("🗑️ Post removido pelo Admin!");
      };
      actions.appendChild(delBtn);
    });
  }

  function watchFirebase() {
    if (window.db && !window._znAdminSyncBound) {
      window._znAdminSyncBound = true;
      window.db.ref("admin_control").on("value", (s) => {
        if (s.val()) applyControl(s.val());
      });
    }
    injectPostModButtons();
  }

  try {
    applyControl(JSON.parse(localStorage.getItem(CTRL_KEY) || "{}"));
  } catch (_) {}

  new MutationObserver(injectPostModButtons).observe(document.body, {
    childList: true,
    subtree: true
  });
  setInterval(watchFirebase, 2000);
})();
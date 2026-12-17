/* ==========================================================================
   ZapNick Nickname Creator v8.1 — Criação e Validação de @Nickname
   ========================================================================== */
(function () {
  "use strict";

  const CREATED_KEY = "zapnick_nick_created_v1";
  const DEVICE_ID_KEY = "zapnick_device_id_v1";
  const SESSION_ID_KEY = "zapnick_session_id_v1";

  const $ = (id) => document.getElementById(id);

  function formatNick(raw) {
    return String(raw || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .replace(/^@+/, "")
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-z0-9_]/g, "")
      .replace(/_+/g, "_")
      .slice(0, 20);
  }

  function cleanPhone(raw) {
    return String(raw || "").replace(/[^\d+\-() ]/g, "").trim().slice(0, 20);
  }

  function injectStyles() {
    if ($("zn-nick-style")) return;
    const style = document.createElement("style");
    style.id = "zn-nick-style";
    style.textContent = `
      #m-nick-creator{position:fixed;inset:0;background:rgba(2,6,23,.86);z-index:220;display:none;align-items:center;justify-content:center;padding:14px}
      #m-nick-creator.active{display:flex}
      .zn-nk-box{background:var(--card,#101419);color:var(--text,#e7e9ea);border:1px solid var(--border,#232b35);border-radius:20px;width:100%;max-width:400px;padding:18px;display:flex;flex-direction:column;gap:10px;box-shadow:0 16px 40px rgba(0,0,0,.45)}
      .zn-nk-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .zn-nk-badge{width:44px;height:44px;border-radius:14px;background:linear-gradient(45deg,#f09433,#dc2743,#2aabee);color:#fff;font-size:1.35rem;font-weight:900;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .zn-nk-input-wrap{display:flex;align-items:center;background:var(--soft,#161b22);border:1.5px solid var(--border,#232b35);border-radius:14px;padding:0 12px}
      .zn-nk-input-wrap:focus-within{border-color:var(--tg,#2aabee)}
      .zn-nk-at{font-weight:900;font-size:1rem;color:var(--tg,#2aabee);margin-right:4px}
      .zn-nk-input-wrap input{border:0;background:transparent;color:var(--text,#e7e9ea);padding:10px 4px;width:100%;font-size:.92rem;font-weight:700;outline:none}
      .zn-nk-status{font-size:.76rem;font-weight:700;min-height:18px}
      .zn-nk-status.ok{color:#22c55e}
      .zn-nk-status.err{color:#ef4444}
      .zn-nk-status.wait{color:var(--sub,#8b98a5)}
      .zn-nk-chips{display:flex;flex-wrap:wrap;gap:6px}
      .zn-nk-chip{background:var(--soft,#161b22);border:1px solid var(--border,#232b35);color:var(--text,#e7e9ea);border-radius:99px;padding:5px 10px;font-size:.73rem;font-weight:700;cursor:pointer}
      .zn-nk-chip:hover{border-color:var(--tg,#2aabee)}
    `;
    document.head.appendChild(style);
  }

  let checkTimer = null;
  let nickAvailable = true;

  function setStatus(msg, cls) {
    const el = $("zn-nk-status");
    if (!el) return;
    el.textContent = msg;
    el.className = "zn-nk-status " + (cls || "wait");
  }

  function renderSuggestions(baseName) {
    const box = $("zn-nk-chips");
    if (!box) return;
    const base = formatNick(baseName || "zap").replace(/^_+|_+$/g, "") || "user";
    const r1 = Math.floor(10 + Math.random() * 89);
    const r2 = Math.floor(100 + Math.random() * 899);
    const list = [
      base.slice(0, 14) + "_" + r1,
      base.slice(0, 12) + "_oficial",
      base.slice(0, 15) + "_" + r2
    ];
    box.innerHTML = list
      .map((s) => `<button type="button" class="zn-nk-chip" data-pick-nick="${s}">@${s}</button>`)
      .join("");
  }

  function validateNickLive() {
    const input = $("zn-nk-nick");
    if (!input) return;
    const formatted = formatNick(input.value);
    if (input.value !== formatted) input.value = formatted;

    if (!formatted) {
      nickAvailable = false;
      return setStatus("Digite seu @nickname (3 a 20 caracteres).", "wait");
    }
    if (formatted.length < 3) {
      nickAvailable = false;
      return setStatus("Use pelo menos 3 caracteres.", "err");
    }

    const currentNick = formatNick(window.state?.user?.nick || "");
    if (!window.db || !navigator.onLine || formatted === currentNick) {
      nickAvailable = true;
      return setStatus(`🟢 @${formatted} pronto para usar!`, "ok");
    }

    nickAvailable = false;
    setStatus("⏳ Verificando disponibilidade...", "wait");
    clearTimeout(checkTimer);
    checkTimer = setTimeout(async () => {
      try {
        const snap = await window.db.ref("users/" + formatted).once("value");
        const exists = snap.exists();
        if (exists && formatted !== currentNick) {
          nickAvailable = false;
          setStatus(`🔴 @${formatted} já está em uso. Escolha outro.`, "err");
        } else {
          nickAvailable = true;
          setStatus(`🟢 @${formatted} está disponível!`, "ok");
        }
      } catch (_) {
        nickAvailable = true;
        setStatus(`🟢 @${formatted} válido (modo local).`, "ok");
      }
    }, 350);
  }

  function syncUiAfterSave() {
    const u = window.state?.user;
    if (!u) return;
    const ver = window.ZAPNICK_VERSION || "8.1.0";
    const telTxt = u.telefone ? ` • 📱 ${u.telefone}` : "";
    const initial = (u.nome || "U")[0].toUpperCase();

    if ($("st-sub")) $("st-sub").textContent = `v${ver} • @${u.nick}`;
    if ($("pr-name")) $("pr-name").textContent = u.nome;
    if ($("pr-nick")) $("pr-nick").textContent = "@" + u.nick + telTxt;
    if ($("c-av")) $("c-av").textContent = initial;
    if ($("pr-av")) $("pr-av").textContent = initial;
    if ($("i-name")) $("i-name").value = u.nome;
    if ($("i-nick")) $("i-nick").value = u.nick;
    if ($("i-phone")) $("i-phone").value = u.telefone || "";
    if ($("i-show-phone")) $("i-show-phone").checked = !!u.mostrarTel;

    window.renderVip?.();
    window.renderPeople?.();
    window.renderFeed?.();
  }

  function saveNickname() {
    if (!window.state?.user) return;
    const nome = ($("zn-nk-name")?.value || "").trim() || "Usuário";
    const newNick = formatNick($("zn-nk-nick")?.value || "");
    const phone = cleanPhone($("zn-nk-phone")?.value || "");
    const showPhone = !!$("zn-nk-show-phone")?.checked;

    if (newNick.length < 3) {
      return window.toast?.("O nickname precisa ter pelo menos 3 caracteres.");
    }
    if (!nickAvailable) {
      return window.toast?.("Esse @nickname já está em uso. Escolha outro.");
    }

    const oldNick = formatNick(window.state.user.nick);
    window.state.user.nome = nome;
    window.state.user.nick = newNick;
    window.state.user.telefone = phone;
    window.state.user.mostrarTel = showPhone;
    window.save?.();
    localStorage.setItem(CREATED_KEY, "1");

    if (window.db) {
      if (oldNick && oldNick !== newNick) {
        window.db.ref("active_sessions/" + oldNick).remove().catch(() => {});
        const devId = localStorage.getItem(DEVICE_ID_KEY) || "dev_web";
        const sessId = sessionStorage.getItem(SESSION_ID_KEY) || localStorage.getItem(SESSION_ID_KEY) || "sess_web";
        window.db.ref("active_sessions/" + newNick).set({
          deviceId: devId,
          sessionId: sessId,
          deviceName: "Web v" + (window.ZAPNICK_VERSION || "8.1.0"),
          ts: Date.now()
        }).catch(() => {});
      }
      window.db.ref("users/" + newNick).update({
        nick: newNick,
        nome: nome,
        telefone: showPhone ? phone : ""
      }).catch(() => {});
    }

    syncUiAfterSave();
    closeModal();
    window.toast?.(`✅ Nickname @${newNick} salvo com sucesso!`);
  }

  function buildModal() {
    if ($("m-nick-creator")) return;
    injectStyles();

    const modal = document.createElement("div");
    modal.id = "m-nick-creator";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.innerHTML = `
      <div class="zn-nk-box">
        <div class="zn-nk-head">
          <div class="row">
            <div class="zn-nk-badge">@</div>
            <div>
              <strong style="font-size:1.02rem;display:block">Criar seu Nickname</strong>
              <span style="font-size:.73rem;color:var(--sub)">Escolha seu @apelido único no ZapNick</span>
            </div>
          </div>
          <button type="button" class="btn b-s btn-xs" id="zn-nk-close" title="Fechar">✕</button>
        </div>

        <input type="text" id="zn-nk-name" class="in" maxlength="32" placeholder="Seu nome de exibição" />

        <div class="zn-nk-input-wrap">
          <span class="zn-nk-at">@</span>
          <input type="text" id="zn-nk-nick" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="crie_seu_nickname" />
          <button type="button" class="btn b-s btn-xs" id="zn-nk-dice" title="Gerar sugestão">🎲</button>
        </div>

        <div id="zn-nk-status" class="zn-nk-status wait">Use letras, números ou _ (3 a 20 caracteres).</div>
        <div id="zn-nk-chips" class="zn-nk-chips"></div>

        <input type="tel" id="zn-nk-phone" class="in" inputmode="tel" maxlength="20" placeholder="📱 Número de telefone (opcional)" />
        <label class="chk">
          <span>Mostrar número no perfil (opcional)</span>
          <input type="checkbox" id="zn-nk-show-phone" />
        </label>

        <button type="button" class="btn b-tg" id="zn-nk-save" style="width:100%;padding:11px">✅ Salvar meu @Nickname</button>
      </div>
    `;
    document.body.appendChild(modal);

    $("zn-nk-close").onclick = closeModal;
    $("zn-nk-save").onclick = saveNickname;
    $("zn-nk-name").oninput = () => renderSuggestions($("zn-nk-name").value);
    $("zn-nk-nick").oninput = validateNickLive;
    $("zn-nk-dice").onclick = () => {
      renderSuggestions($("zn-nk-name").value || "zapnick");
      const first = $("zn-nk-chips")?.querySelector("[data-pick-nick]");
      if (first) {
        $("zn-nk-nick").value = first.dataset.pickNick;
        validateNickLive();
      }
    };
    $("zn-nk-chips").onclick = (e) => {
      const btn = e.target.closest("[data-pick-nick]");
      if (!btn) return;
      $("zn-nk-nick").value = btn.dataset.pickNick;
      validateNickLive();
    };
  }

  function openModal() {
    buildModal();
    const u = window.state?.user || {};
    $("zn-nk-name").value = u.nome && u.nome !== "Usuário" ? u.nome : "";
    $("zn-nk-nick").value = /^usuario_\d+$/.test(u.nick || "") ? "" : formatNick(u.nick || "");
    $("zn-nk-phone").value = u.telefone || "";
    $("zn-nk-show-phone").checked = !!u.mostrarTel;
    renderSuggestions($("zn-nk-name").value || "zapnick");
    validateNickLive();
    $("m-nick-creator").classList.add("active");
    setTimeout(() => $("zn-nk-nick")?.focus(), 120);
  }

  function closeModal() {
    $("m-nick-creator")?.classList.remove("active");
  }

  function mountShortcuts() {
    // 1. Tocar no @apelido no topo do app abre a tela de Criar/Trocar Nickname
    const sub = $("st-sub");
    if (sub && !sub._nkBound) {
      sub._nkBound = true;
      sub.style.cursor = "pointer";
      sub.title = "Toque para criar ou alterar seu @nickname";
      sub.addEventListener("click", openModal);
    }

    // 2. Botão dedicado dentro da aba Perfil
    const prCard = document.querySelector("#view-profile .card");
    if (prCard && !$("btn-open-nick-creator")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-open-nick-creator";
      btn.className = "btn b-x";
      btn.textContent = "✨ Criar / Trocar @Nickname";
      btn.onclick = openModal;
      const saveBtn = prCard.querySelector('[data-act="save-pr"]');
      if (saveBtn) prCard.insertBefore(btn, saveBtn);
      else prCard.appendChild(btn);
    }
  }

  function boot() {
    mountShortcuts();
    window.abrirCriarNickname = openModal;

    const nickAtual = String(window.state?.user?.nick || "");
    const jaCriou = localStorage.getItem(CREATED_KEY) === "1";
    if (!jaCriou && /^usuario_\d+$/.test(nickAtual)) {
      setTimeout(openModal, 1100);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
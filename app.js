// ============================================================
// CONFIGURAÇÃO DO FIREBASE (COLE AS CHAVES DO SEU PROJETO AQUI)
// ============================================================
const firebaseConfig = {
  apiKey: "COLE_SUA_API_KEY_AQUI",
  authDomain: "zapnick.firebaseapp.com",
  databaseURL: "https://zapnick-default-rtdb.firebaseio.com",
  projectId: "zapnick",
  storageBucket: "zapnick.appspot.com",
  messagingSenderId: "COLE_SEU_SENDER_ID",
  appId: "COLE_SEU_APP_ID"
};

// ============================================================
// DADOS DA ADMINISTRADORA MESTRE (LOGIN AUTOMÁTICO)
// ============================================================
const USUARIO_ADM = {
  nomeCompleto: "Luana Belusso",
  apelido: "lulu",
  senha: "21211920a",
  admin: true,
  isAdmin: true,
  vip: true,
  cargo: "adm"
};

window.zapDb = null;

// Inicialização segura do Firebase (nunca trava o app se falhar)
function inicializarFirebase() {
  try {
    if (typeof firebase !== "undefined" && firebaseConfig.apiKey !== "COLE_SUA_API_KEY_AQUI") {
      if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }
      window.zapDb = firebase.database();
      document.getElementById("status-conexao").textContent = "Online (Firebase)";
    } else {
      document.getElementById("status-conexao").textContent = "Modo Local";
    }
  } catch (erro) {
    console.error("Erro ao conectar Firebase:", erro);
    document.getElementById("status-conexao").textContent = "Modo Offline";
  }
}

// Entra automaticamente como Luana Belusso (ADM)
function entrarComoAdmAutomatico() {
  localStorage.setItem("zapnick_nome", USUARIO_ADM.nomeCompleto);
  localStorage.setItem("zapnick_apelido", USUARIO_ADM.apelido);
  localStorage.setItem("zapnick_senha", USUARIO_ADM.senha);
  localStorage.setItem("zapnick_admin", "true");

  const badge = document.getElementById("user-badge");
  if (badge) {
    badge.textContent = `👑 ${USUARIO_ADM.nomeCompleto} (@${USUARIO_ADM.apelido}) • ADM`;
  }

  // Garante permissão no Realtime Database
  if (window.zapDb) {
    window.zapDb.ref("config_admin/codigo_adm").set(USUARIO_ADM.senha).catch(() => {});
    window.zapDb.ref("usuarios/" + USUARIO_ADM.apelido).update({
      nome: USUARIO_ADM.nomeCompleto,
      apelido: USUARIO_ADM.apelido,
      senha: USUARIO_ADM.senha,
      admin: true,
      isAdmin: true,
      vip: true,
      cargo: "adm",
      ultimoAcesso: Date.now()
    }).catch(() => {});
  }
}

// Troca de abas limpa e sem travamentos
function trocarAba(nomeAba) {
  document.querySelectorAll(".tab-content").forEach((secao) => {
    secao.classList.remove("active");
  });
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.remove("active");
  });

  const alvo = document.getElementById("tab-" + nomeAba);
  const botao = document.querySelector(`.nav-btn[data-tab="${nomeAba}"]`);
  if (alvo) alvo.classList.add("active");
  if (botao) botao.classList.add("active");
}

function mostrarToast(texto) {
  const toast = document.getElementById("toast-aviso");
  if (!toast) return;
  toast.textContent = texto;
  toast.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

function escaparHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ============================================================
// CHAT GERAL (mensagens / digitando)
// ============================================================
function carregarMensagens() {
  const box = document.getElementById("lista-mensagens");
  if (!window.zapDb) {
    box.innerHTML = `<div class="msg-item msg-adm">
      <div class="msg-meta"><span>👑 Luana Belusso (@lulu) • ADM</span><span>Agora</span></div>
      <div class="msg-text">Bem-vinda ao ZapNick! Cole suas chaves do Firebase em app.js para sincronizar em tempo real.</div>
    </div>`;
    return;
  }

  window.zapDb.ref("mensagens").limitToLast(40).on(
    "value",
    (snap) => {
      const dados = snap.val();
      if (!dados) {
        box.innerHTML = `<p class="empty-msg">Nenhuma mensagem ainda. Seja a primeira a enviar!</p>`;
        return;
      }
      box.innerHTML = "";
      Object.values(dados).forEach((m) => {
        const hora = m.timestamp ? new Date(m.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
        const div = document.createElement("div");
        div.className = "msg-item" + (m.admin ? " msg-adm" : "");
        div.innerHTML = `
          <div class="msg-meta">
            <span>${m.admin ? "👑 " : ""}${escaparHtml(m.nome || m.apelido)} (@${escaparHtml(m.apelido || "user")})</span>
            <span>${hora}</span>
          </div>
          <div class="msg-text">${escaparHtml(m.texto)}</div>
        `;
        box.appendChild(div);
      });
      box.scrollTop = box.scrollHeight;
    },
    () => {
      box.innerHTML = `<p class="empty-msg">Não foi possível carregar as mensagens agora.</p>`;
    }
  );
}

function enviarMensagem(e) {
  e.preventDefault();
  const input = document.getElementById("input-mensagem");
  const texto = input.value.trim();
  if (!texto) return;

  const novaMsg = {
    nome: USUARIO_ADM.nomeCompleto,
    apelido: USUARIO_ADM.apelido,
    admin: true,
    texto: texto,
    timestamp: Date.now()
  };

  if (window.zapDb) {
    window.zapDb.ref("mensagens").push(novaMsg);
    window.zapDb.ref("digitando/" + USUARIO_ADM.apelido).remove();
  } else {
    const box = document.getElementById("lista-mensagens");
    const div = document.createElement("div");
    div.className = "msg-item msg-adm";
    div.innerHTML = `
      <div class="msg-meta"><span>👑 ${USUARIO_ADM.nomeCompleto} (@${USUARIO_ADM.apelido})</span><span>Agora</span></div>
      <div class="msg-text">${escaparHtml(texto)}</div>
    `;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  input.value = "";
}

function avisarDigitando() {
  if (!window.zapDb) return;
  window.zapDb.ref("digitando/" + USUARIO_ADM.apelido).set(USUARIO_ADM.nomeCompleto);
  clearTimeout(window._typingTimer);
  window._typingTimer = setTimeout(() => {
    window.zapDb.ref("digitando/" + USUARIO_ADM.apelido).remove();
  }, 2000);
}

// ============================================================
// GRUPOS E LIVES
// ============================================================
function carregarGrupos() {
  const lista = document.getElementById("lista-grupos");
  if (!window.zapDb) return;

  window.zapDb.ref("grupos").on("value", (snap) => {
    const dados = snap.val();
    if (!dados) {
      lista.innerHTML = `<p class="empty-msg">Nenhum grupo criado ainda.</p>`;
      return;
    }
    lista.innerHTML = "";
    Object.entries(dados).forEach(([id, g]) => {
      const item = document.createElement("div");
      item.className = "list-item";
      item.innerHTML = `
        <div class="list-item-info">
          <strong>👥 ${escaparHtml(g.nome)}</strong>
          <span>${escaparHtml(g.descricao || "Grupo da comunidade")} • Criado por @${escaparHtml(g.criador || "lulu")}</span>
        </div>
        <button type="button" class="btn-danger" onclick="excluirItem('grupos', '${id}')">Excluir</button>
      `;
      lista.appendChild(item);
    });
  });
}

function criarGrupo(e) {
  e.preventDefault();
  const nome = document.getElementById("input-nome-grupo").value.trim();
  const descricao = document.getElementById("input-desc-grupo").value.trim();
  if (!nome) return;

  if (window.zapDb) {
    window.zapDb.ref("grupos").push({
      nome,
      descricao,
      criador: USUARIO_ADM.apelido,
      criadoEm: Date.now()
    });
  }
  document.getElementById("input-nome-grupo").value = "";
  document.getElementById("input-desc-grupo").value = "";
  mostrarToast("Grupo criado com sucesso!");
}

function carregarLives() {
  const lista = document.getElementById("lista-lives");
  if (!window.zapDb) return;

  window.zapDb.ref("lives").on("value", (snap) => {
    const dados = snap.val();
    if (!dados) {
      lista.innerHTML = `<p class="empty-msg">Nenhuma live ativa no momento.</p>`;
      return;
    }
    lista.innerHTML = "";
    Object.entries(dados).forEach(([id, l]) => {
      const item = document.createElement("div");
      item.className = "list-item";
      item.innerHTML = `
        <div class="list-item-info">
          <strong>📡 ${escaparHtml(l.titulo)}</strong>
          <span>Por ${escaparHtml(l.autor || "Luana Belusso")}</span>
        </div>
        <div class="list-item-actions">
          <a href="${escaparHtml(l.url)}" target="_blank" rel="noopener noreferrer" class="btn-secondary btn-small" style="text-decoration:none;display:inline-flex;align-items:center;">Assistir</a>
          <button type="button" class="btn-danger" onclick="excluirItem('lives', '${id}')">Encerrar</button>
        </div>
      `;
      lista.appendChild(item);
    });
  });
}

function iniciarLive(e) {
  e.preventDefault();
  const titulo = document.getElementById("input-titulo-live").value.trim();
  const url = document.getElementById("input-url-live").value.trim();
  if (!titulo || !url) return;

  if (window.zapDb) {
    window.zapDb.ref("lives").push({
      titulo,
      url,
      autor: USUARIO_ADM.nomeCompleto,
      criadoEm: Date.now()
    });
  }
  document.getElementById("input-titulo-live").value = "";
  document.getElementById("input-url-live").value = "";
  mostrarToast("Live publicada!");
}

// ============================================================
// FUNÇÕES DO PAINEL ADM (CÓDIGOS VIP E PROMOÇÃO)
// ============================================================
function salvarCodigoMestre() {
  const codigo = document.getElementById("input-codigo-mestre").value.trim();
  if (!codigo) return mostrarToast("Digite um código válido.");
  if (window.zapDb) {
    window.zapDb.ref("config_admin/codigo_adm").set(codigo);
  }
  mostrarToast("Código Mestre ADM atualizado!");
}

function promoverUsuarioAdm() {
  const apelido = document.getElementById("input-promover-apelido").value.trim().replace(/^@/, "");
  const senha = document.getElementById("input-promover-senha").value.trim();
  if (!apelido) return mostrarToast("Informe o @apelido do usuário.");
  if (senha !== USUARIO_ADM.senha) return mostrarToast("Código Mestre incorreto.");

  if (window.zapDb) {
    window.zapDb.ref("usuarios/" + apelido).update({
      apelido: apelido,
      admin: true,
      isAdmin: true,
      cargo: "adm"
    });
  }
  document.getElementById("input-promover-apelido").value = "";
  mostrarToast(`@${apelido} promovido a ADM!`);
}

function gerarCodigoAleatorio() {
  const prefixos = ["VIP", "VITAL", "LULU", "PROMO", "ZAP"];
  const p = prefixos[Math.floor(Math.random() * prefixos.length)];
  const num = Math.floor(10 + Math.random() * 90);
  document.getElementById("input-cupom-codigo").value = `${p}${num}`;
}

function criarCodigoPromocional(e) {
  e.preventDefault();
  const codigo = document.getElementById("input-cupom-codigo").value.trim().toUpperCase();
  const plano = document.getElementById("select-cupom-plano").value;
  const vagas = parseInt(document.getElementById("input-cupom-vagas").value, 10) || 20;
  const dias = parseInt(document.getElementById("input-cupom-dias").value, 10) || 30;
  if (!codigo) return;

  if (window.zapDb) {
    window.zapDb.ref("codigos_ativacao/" + codigo).set({
      codigo,
      plano,
      vagas,
      usados: 0,
      dias,
      criadoPor: USUARIO_ADM.apelido,
      criadoEm: Date.now()
    });
  }
  mostrarToast(`Código ${codigo} criado!`);
}

function carregarCodigosPromocionais() {
  const lista = document.getElementById("lista-codigos-adm");
  if (!window.zapDb) {
    lista.innerHTML = `<p class="empty-msg">Nenhum código cadastrado ainda.</p>`;
    return;
  }

  window.zapDb.ref("codigos_ativacao").on(
    "value",
    (snap) => {
      const dados = snap.val();
      if (!dados) {
        lista.innerHTML = `<p class="empty-msg">Nenhum código cadastrado ainda.</p>`;
        return;
      }
      lista.innerHTML = "";
      Object.entries(dados).forEach(([chave, c]) => {
        const item = document.createElement("div");
        item.className = "list-item";
        item.innerHTML = `
          <div class="list-item-info">
            <strong>🎟️ ${escaparHtml(c.codigo || chave)}</strong>
            <span>${escaparHtml(c.plano || "VIP")} • ${c.usados || 0}/${c.vagas || 20} vagas (${c.dias || 30} dias)</span>
          </div>
          <button type="button" class="btn-danger" onclick="excluirItem('codigos_ativacao', '${chave}')">Excluir</button>
        `;
        lista.appendChild(item);
      });
    },
    () => {
      lista.innerHTML = `<p class="empty-msg">Erro ao ler códigos. Verifique as regras do Firebase.</p>`;
    }
  );
}

function carregarSolicitacoesVip() {
  const lista = document.getElementById("lista-solicitacoes-vip");
  if (!window.zapDb) return;

  window.zapDb.ref("solicitacoes_vip").on("value", (snap) => {
    const dados = snap.val();
    if (!dados) {
      lista.innerHTML = `<p class="empty-msg">Nenhuma solicitação VIP pendente.</p>`;
      return;
    }
    lista.innerHTML = "";
    Object.entries(dados).forEach(([id, s]) => {
      const item = document.createElement("div");
      item.className = "list-item";
      item.innerHTML = `
        <div class="list-item-info">
          <strong>⭐ @${escaparHtml(s.apelido || id)}</strong>
          <span>Plano: ${escaparHtml(s.plano || "VIP")} • Status: ${escaparHtml(s.status || "Pendente")}</span>
        </div>
        <div class="list-item-actions">
          <button type="button" class="btn-primary btn-small" onclick="aprovarVip('${id}', '${escaparHtml(s.apelido || id)}')">Aprovar</button>
          <button type="button" class="btn-danger" onclick="excluirItem('solicitacoes_vip', '${id}')">Recusar</button>
        </div>
      `;
      lista.appendChild(item);
    });
  });
}

function aprovarVip(pedidoId, apelido) {
  if (!window.zapDb) return;
  window.zapDb.ref("usuarios/" + apelido).update({ vip: true });
  window.zapDb.ref("solicitacoes_vip/" + pedidoId).update({ status: "Aprovado" });
  mostrarToast(`VIP aprovado para @${apelido}!`);
}

function excluirItem(no, chave) {
  if (!window.zapDb) return;
  window.zapDb.ref(`${no}/${chave}`).remove();
  mostrarToast("Item removido.");
}

// ============================================================
// INICIALIZAÇÃO GERAL DO APP
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  inicializarFirebase();
  entrarComoAdmAutomatico();
  carregarMensagens();
  carregarGrupos();
  carregarLives();
  carregarCodigosPromocionais();
  carregarSolicitacoesVip();

  if (typeof iniciarGerenciadorAnuncios === "function") {
    iniciarGerenciadorAnuncios();
  }
});

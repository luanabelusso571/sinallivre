// Gerenciador AdMob - Ativo apenas no App Android e somente na versao Gratuita
(function () {
  // ID oficial de TESTE do Google AdMob (troque pelo seu ID real antes de publicar na Play Store)
  const BANNER_AD_ID = "ca-app-pub-3940256099942544/6300978111";

  let bannerAtivo = false;

  // Verifica se o usuario desbloqueou o modo PRO no SinalLivre
  function usuarioEhPro() {
    try {
      const chavesPro = ["sinallivre_pro", "isPro", "pro", "sinal_pro"];
      return chavesPro.some((k) => {
        const val = localStorage.getItem(k);
        return val === "true" || val === "1" || val === "ativo";
      });
    } catch (_) {
      return false;
    }
  }

  async function atualizarAnuncios() {
    const AdMob = window.Capacitor?.Plugins?.AdMob;
    // Se estiver no navegador web/Cloudflare ou sem o plugin nativo, nao faz nada
    if (!AdMob) return;

    // Se o usuario ativou o PRO, remove o banner imediatamente
    if (usuarioEhPro()) {
      if (bannerAtivo) {
        try {
          await AdMob.removeBanner();
          bannerAtivo = false;
          document.body.style.paddingBottom = "0px";
        } catch (_) {}
      }
      return;
    }

    // Se estiver offline, aguarda a conexao voltar sem gerar erro na tela
    if (!navigator.onLine || bannerAtivo) return;

    try {
      await AdMob.initialize({ initializeForTesting: true });

      await AdMob.showBanner({
        adId: BANNER_AD_ID,
        adSize: "ADAPTIVE_BANNER",
        position: "BOTTOM_CENTER",
        margin: 0,
        isTesting: true
      });

      bannerAtivo = true;
      // Cria espaco no rodape para o banner nao cobrir a barra de digitar mensagens
      document.body.style.paddingBottom = "62px";
    } catch (_) {
      // Falha silenciosa se estiver sem sinal ou bloqueado
    }
  }

  // Inicia ao abrir o app Android
  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(atualizarAnuncios, 1500);
  });

  // Tenta carregar o banner quando a internet voltar (se for conta gratuita)
  window.addEventListener("online", atualizarAnuncios);

  // Monitora em tempo real se o usuario ativou o modo PRO durante o uso
  setInterval(atualizarAnuncios, 4000);
})();

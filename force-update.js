/* ZapNick Force Update — Detecta nova versao na main e limpa cache antigo */
(function () {
  "use strict";

  const VER_KEY = "zapnick_live_build_v1";
  const GUARD_KEY = "zapnick_reloaded_once";

  async function limparCacheERecarregar(novaAssinatura) {
    if (novaAssinatura) {
      localStorage.setItem(VER_KEY, novaAssinatura);
    }
    sessionStorage.setItem(GUARD_KEY, "1");

    try {
      if ("caches" in window) {
        const chaves = await caches.keys();
        await Promise.all(chaves.map((k) => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (_) {}

    const url = new URL(location.href);
    url.searchParams.set("_u", Date.now().toString());
    location.replace(url.toString());
  }

  async function checarNovaVersao(forcarAgora) {
    if (!navigator.onLine) return;

    try {
      const resp = await fetch(`./version.json?nocache=${Date.now()}`, {
        cache: "no-store"
      });
      if (!resp.ok) return;

      const info = await resp.json();
      const assinaturaRemota = `${info.versionName || ""}|${info.buildId || info.updatedAt || info.versionCode || ""}`;
      const assinaturaLocal = localStorage.getItem(VER_KEY);

      if (!assinaturaLocal && !forcarAgora) {
        localStorage.setItem(VER_KEY, assinaturaRemota);
        return;
      }

      if (forcarAgora || (assinaturaRemota && assinaturaRemota !== assinaturaLocal)) {
        if (sessionStorage.getItem(GUARD_KEY) === "1" && !forcarAgora) {
          localStorage.setItem(VER_KEY, assinaturaRemota);
          return;
        }
        await limparCacheERecarregar(assinaturaRemota);
      }
    } catch (_) {}
  }

  // Permite forcar manualmente abrindo o link com ?atualizar=1
  const params = new URLSearchParams(location.search);
  if (params.get("atualizar") === "1") {
    params.delete("atualizar");
    history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params : ""));
    limparCacheERecarregar("");
    return;
  }

  // Limpa o parametro temporario _u da barra de endereco
  if (params.has("_u")) {
    params.delete("_u");
    history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params : ""));
  }

  window.forcarAtualizacaoZapNick = () => checarNovaVersao(true);

  checarNovaVersao(false);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      sessionStorage.removeItem(GUARD_KEY);
      checarNovaVersao(false);
    }
  });
})();
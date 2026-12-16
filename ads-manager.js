/* ==========================================================================
   ZapNick v6.5.0 — Gerenciador de Anúncios (AdSense Web + AdMob APK)
   Respeita automaticamente Modo Kids e Planos VIP ativos.
   ========================================================================== */
(() => {
  "use strict";

  const ADSENSE_CLIENT = "ca-pub-6062926380660566";
  const STORAGE_KEY = "zapnick_v6_state";
  let adsLoaded = false;

  function shouldBlockAds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const st = JSON.parse(raw);

      // Bloqueia se Modo Kids estiver ativo
      if (st?.kids?.active && st?.kids?.blockGpsAds) return true;

      // Bloqueia se usuário for VIP Vitalício ou tiver VIP temporário/mensal válido
      if (st?.vip?.plan === "lifetime") return true;
      if (
        (st?.vip?.plan === "monthly" || st?.vip?.plan === "trial") &&
        Number(st?.vip?.expiresAt || 0) > Date.now()
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function initAdSense() {
    if (adsLoaded || shouldBlockAds() || !navigator.onLine) return;
    if (window.Capacitor?.isNativePlatform?.()) return; // No APK usa AdMob nativo

    adsLoaded = true;
    const script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
    document.head.appendChild(script);
  }

  async function initAdMobNative() {
    if (shouldBlockAds()) return;
    const AdMob = window.Capacitor?.Plugins?.AdMob;
    if (!AdMob) return;

    try {
      await AdMob.initialize({ initializeForTesting: false });
    } catch (err) {
      console.warn("AdMob init:", err);
    }
  }

  function syncAdsVisibility() {
    const blocked = shouldBlockAds();
    document.querySelectorAll(".adsbygoogle, .zn-ad-slot").forEach((el) => {
      el.style.display = blocked ? "none" : "";
    });
    if (!blocked) {
      initAdSense();
      initAdMobNative();
    }
  }

  window.ZapNickAds = {
    refresh: syncAdsVisibility,
    isBlocked: shouldBlockAds
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncAdsVisibility);
  } else {
    syncAdsVisibility();
  }

  window.addEventListener("online", syncAdsVisibility);
  setInterval(syncAdsVisibility, 15000);
})();

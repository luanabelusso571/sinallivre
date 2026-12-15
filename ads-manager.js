/* ==========================================================================
   ZapNick Ads Engine (ads-manager.js) — Google AdMob (Android) + AdSense (Web)
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "zapnick_v8";
  const ADS_CFG_KEY = "zapnick_ads_cfg_v1";

  // IDs oficiais de teste do Google AdMob (usados até você salvar seus IDs reais no Painel Admin)
  const TEST_IDS = {
    banner: "ca-app-pub-3940256099942544/6300978111",
    interstitial: "ca-app-pub-3940256099942544/1033173712",
    rewarded: "ca-app-pub-3940256099942544/5224354917"
  };

  const $ = (id) => document.getElementById(id);
  const isNativeAndroid = () => !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.AdMob);

  function getState() {
    try {
      if (typeof state !== "undefined" && state) return state;
    } catch (_) {}
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch (_) {
      return {};
    }
  }

  function saveState(st) {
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

  function notify(msg) {
    if (typeof window.toast === "function") window.toast(msg);
  }

  function isUserVip() {
    const st = getState();
    return Date.now() < Number(st.vipUntil || 0);
  }

  function isKidsMode() {
    return !!getState().kids?.on;
  }

  function isSessionBlocked() {
    return !!(typeof window.__znIsSessionLocked === "function" && window.__znIsSessionLocked());
  }

  function canShowAds() {
    if (isSessionBlocked()) return false;
    if (isUserVip()) return false;
    if (isKidsMode()) return false;
    return true;
  }

  function getAdsConfig() {
    const def = {
      enabled: true,
      testMode: true,
      admobBannerId: "",
      admobInterstitialId: "",
      admobRewardedId: "",
      adsenseClient: "",
      adsenseSlotFeed: "",
      adsenseSlotVip: ""
    };
    try {
      return { ...def, ...JSON.parse(localStorage.getItem(ADS_CFG_KEY) || "{}") };
    } catch (_) {
      return def;
    }
  }

  function saveAdsConfig(cfg) {
    localStorage.setItem(ADS_CFG_KEY, JSON.stringify(cfg));
    const liveDb = getLiveDb();
    if (liveDb) {
      liveDb.ref("app_config/ads").set(cfg).catch(() => {});
    }
  }

  /* ------------------------------------------------------------------------
     1. GOOGLE ADMOB NATIVO (APK ANDROID / PLAY STORE)
     ------------------------------------------------------------------------ */
  let admobInitialized = false;
  let bannerVisible = false;
  let lastInterstitialAt = 0;

  async function initAdMob() {
    if (!isNativeAndroid() || admobInitialized) return;
    const AdMob = window.Capacitor.Plugins.AdMob;
    const cfg = getAdsConfig();
    if (!cfg.enabled) return;

    try {
      await AdMob.initialize({
        initializeForTesting: !!cfg.testMode
      });
      admobInitialized = true;
      await syncAdMobBanner();
    } catch (err) {
      console.warn("[ZapNick AdMob init]", err);
    }
  }

  async function syncAdMobBanner() {
    if (!isNativeAndroid()) return;
    const AdMob = window.Capacitor.Plugins.AdMob;
    const cfg = getAdsConfig();
    const inChat = document.body.classList.contains("in-chat");
    const calcOpen = $("calc-mask")?.classList.contains("active");
    const shouldShow = cfg.enabled && canShowAds() && !inChat && !calcOpen;

    if (!shouldShow) {
      if (bannerVisible) {
        try {
          await AdMob.hideBanner();
          bannerVisible = false;
        } catch (_) {}
      }
      return;
    }

    if (!admobInitialized) {
      await initAdMob();
      return;
    }

    const useTest = !!cfg.testMode || !cfg.admobBannerId;
    const adId = useTest ? TEST_IDS.banner : cfg.admobBannerId.trim();

    try {
      if (bannerVisible) {
        await AdMob.resumeBanner();
      } else {
        await AdMob.showBanner({
          adId,
          adSize: "ADAPTIVE_BANNER",
          position: "BOTTOM_CENTER",
          margin: 58, // Fica logo acima da barra inferior de 5 abas
          isTesting: useTest
        });
        bannerVisible = true;
      }
    } catch (err) {
      console.warn("[ZapNick AdMob banner]", err);
    }
  }

  async function showAdMobInterstitial() {
    if (!isNativeAndroid() || !canShowAds()) return false;
    const cfg = getAdsConfig();
    if (!cfg.enabled) return false;
    if (Date.now() - lastInterstitialAt < 120000) return false; // Máximo 1 a cada 2 minutos

    const AdMob = window.Capacitor.Plugins.AdMob;
    const useTest = !!cfg.testMode || !cfg.admobInterstitialId;
    const adId = useTest ? TEST_IDS.interstitial : cfg.admobInterstitialId.trim();

    try {
      await initAdMob();
      await AdMob.prepareInterstitial({ adId, isTesting: useTest });
      await AdMob.showInterstitial();
      lastInterstitialAt = Date.now();
      return true;
    } catch (_) {
      return false;
    }
  }

  function grant30MinVipTrial() {
    const st = getState();
    st.vipUntil = Math.max(Number(st.vipUntil || 0), Date.now() + 18e5);
    saveState(st);
    try { window.renderVip?.(); } catch (_) {}
    syncAdMobBanner();
    removeWebAdSenseSlots();
    notify("🎉 Vídeo concluído! Teste VIP liberado por 30 minutos!");
  }

  async function showRewardedVipAd() {
    if (isKidsMode()) {
      notify("Bloqueado no Modo Kids.");
      return;
    }
    if (isUserVip()) {
      notify("👑 Seu VIP já está ativo!");
      return;
    }

    const cfg = getAdsConfig();
    if (isNativeAndroid() && cfg.enabled && navigator.onLine) {
      const AdMob = window.Capacitor.Plugins.AdMob;
      const useTest = !!cfg.testMode || !cfg.admobRewardedId;
      const adId = useTest ? TEST_IDS.rewarded : cfg.admobRewardedId.trim();

      const btn = $("b-vad");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "⏳ Carregando vídeo...";
      }

      try {
        await initAdMob();
        let rewarded = false;
        const h1 = await AdMob.addListener("onRewardedVideoAdReward", () => {
          rewarded = true;
        });
        const h2 = await AdMob.addListener("onRewardedVideoAdDismissed", () => {
          h1?.remove?.();
          h2?.remove?.();
          if (btn) {
            btn.disabled = false;
            btn.textContent = "▶ Teste VIP (30m)";
          }
          if (rewarded) grant30MinVipTrial();
          else notify("Assista o vídeo até o final para liberar o VIP.");
        });

        await AdMob.prepareRewardVideoAd({ adId, isTesting: useTest });
        await AdMob.showRewardVideoAd();
        return;
      } catch (err) {
        console.warn("[ZapNick Rewarded fallback]", err);
        if (btn) {
          btn.disabled = false;
          btn.textContent = "▶ Teste VIP (30m)";
        }
      }
    }

    // Fallback para Web / Offline: contagem de 3s
    const btn = $("b-vad");
    if (!btn) return grant30MinVipTrial();
    btn.disabled = true;
    let s = 3;
    const iv = setInterval(() => {
      btn.textContent = `Liberando (${s--}s)...`;
      if (s < 0) {
        clearInterval(iv);
        btn.disabled = false;
        btn.textContent = "▶ Teste VIP (30m)";
        grant30MinVipTrial();
      }
    }, 1000);
  }

  /* ------------------------------------------------------------------------
     2. GOOGLE ADSENSE (VERSÃO WEB / NAVEGADOR / PWA)
     ------------------------------------------------------------------------ */
  let adsenseScriptLoaded = false;

  function loadAdSenseScript(client) {
    if (adsenseScriptLoaded || !client) return;
    adsenseScriptLoaded = true;
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
    s.crossOrigin = "anonymous";
    document.head.appendChild(s);
  }

  function removeWebAdSenseSlots() {
    document.querySelectorAll(".zn-web-ad-box").forEach((el) => el.remove());
  }

  function renderWebAdSenseSlots() {
    if (isNativeAndroid()) return;
    const cfg = getAdsConfig();
    if (!cfg.enabled || !canShowAds() || !cfg.adsenseClient || !navigator.onLine) {
      removeWebAdSenseSlots();
      return;
    }

    const client = cfg.adsenseClient.trim();
    if (!client.startsWith("ca-pub-")) return;
    loadAdSenseScript(client);

    // Slot no Feed (após o 2º post)
    if (cfg.adsenseSlotFeed && $("feed-list") && !$("zn-adsense-feed")) {
      const feedList = $("feed-list");
      const wrap = document.createElement("div");
      wrap.id = "zn-adsense-feed";
      wrap.className = "card zn-web-ad-box";
      wrap.style.cssText = "padding:8px;text-align:center;overflow:hidden";
      wrap.innerHTML = `
        <div style="font-size:.62rem;color:var(--sub);margin-bottom:4px">Publicidade</div>
        <ins class="adsbygoogle"
             style="display:block"
             data-ad-client="${client}"
             data-ad-slot="${cfg.adsenseSlotFeed.trim()}"
             data-ad-format="auto"
             data-full-width-responsive="true"></ins>
      `;
      if (feedList.children.length >= 2) {
        feedList.insertBefore(wrap, feedList.children[2]);
      } else {
        feedList.appendChild(wrap);
      }
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
    }

    // Slot na aba VIP
    if (cfg.adsenseSlotVip && $("view-vip") && !$("zn-adsense-vip")) {
      const vipPad = document.querySelector("#view-vip .pad");
      if (vipPad) {
        const wrap = document.createElement("div");
        wrap.id = "zn-adsense-vip";
        wrap.className = "card zn-web-ad-box";
        wrap.style.cssText = "padding:8px;text-align:center;overflow:hidden";
        wrap.innerHTML = `
          <div style="font-size:.62rem;color:var(--sub);margin-bottom:4px">Publicidade</div>
          <ins class="adsbygoogle"
               style="display:block"
               data-ad-client="${client}"
               data-ad-slot="${cfg.adsenseSlotVip.trim()}"
               data-ad-format="auto"
               data-full-width-responsive="true"></ins>
        `;
        vipPad.appendChild(wrap);
        try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
      }
    }
  }

  /* ------------------------------------------------------------------------
     3. PAINEL DE CONFIGURAÇÃO DE ANÚNCIOS DENTRO DO MODO ADMIN (👑)
     ------------------------------------------------------------------------ */
  function injectAdminAdsSection() {
    const panelBox = document.querySelector("#m-adm-panel .m-box");
    if (!panelBox || $("zn-adm-ads-sec")) return;

    const cfg = getAdsConfig();
    const sec = document.createElement("div");
    sec.id = "zn-adm-ads-sec";
    sec.className = "zn-adm-sec";
    sec.innerHTML = `
      <strong style="font-size:.82rem">📺 Anúncios Reais (AdMob &amp; AdSense)</strong>
      <label class="chk" style="background:var(--card)">
        <span>Ativar anúncios no app</span>
        <input type="checkbox" id="adm-ads-on" ${cfg.enabled ? "checked" : ""} />
      </label>
      <label class="chk" style="background:var(--card)">
        <span>Modo Teste (evita bloqueio antes de publicar)</span>
        <input type="checkbox" id="adm-ads-test" ${cfg.testMode ? "checked" : ""} />
      </label>
      <input type="text" id="adm-admob-ban" class="in" value="${cfg.admobBannerId}" placeholder="AdMob Banner ID (ca-app-pub-.../...)" />
      <input type="text" id="adm-admob-rew" class="in" value="${cfg.admobRewardedId}" placeholder="AdMob Vídeo Premiado ID (ca-app-pub-.../...)" />
      <input type="text" id="adm-admob-int" class="in" value="${cfg.admobInterstitialId}" placeholder="AdMob Intersticial ID (opcional)" />
      <input type="text" id="adm-adsense-pub" class="in" value="${cfg.adsenseClient}" placeholder="AdSense Web ID (ca-pub-...)" />
      <div class="row">
        <input type="text" id="adm-adsense-s1" class="in" value="${cfg.adsenseSlotFeed}" placeholder="Slot Feed (Web)" />
        <input type="text" id="adm-adsense-s2" class="in" value="${cfg.adsenseSlotVip}" placeholder="Slot VIP (Web)" />
      </div>
      <button type="button" class="btn b-b" id="adm-save-ads">Salvar IDs de Anúncios</button>
    `;

    // Insere antes da última linha de botões (Reset / Sair do Admin)
    const lastRow = panelBox.lastElementChild;
    if (lastRow) panelBox.insertBefore(sec, lastRow);
    else panelBox.appendChild(sec);

    $("adm-save-ads").addEventListener("click", () => {
      const nextCfg = {
        enabled: !!$("adm-ads-on")?.checked,
        testMode: !!$("adm-ads-test")?.checked,
        admobBannerId: ($("adm-admob-ban")?.value || "").trim(),
        admobRewardedId: ($("adm-admob-rew")?.value || "").trim(),
        admobInterstitialId: ($("adm-admob-int")?.value || "").trim(),
        adsenseClient: ($("adm-adsense-pub")?.value || "").trim(),
        adsenseSlotFeed: ($("adm-adsense-s1")?.value || "").trim(),
        adsenseSlotVip: ($("adm-adsense-s2")?.value || "").trim()
      };
      saveAdsConfig(nextCfg);
      bannerVisible = false;
      syncAdMobBanner();
      removeWebAdSenseSlots();
      renderWebAdSenseSlots();
      notify("📺 Configurações de anúncios salvas!");
    });
  }

  /* ------------------------------------------------------------------------
     4. INTERCEPTAÇÃO DE EVENTOS & SINCRONIZAÇÃO FIREBASE
     ------------------------------------------------------------------------ */
  document.addEventListener("click", (e) => {
    // Intercepta o botão "Teste VIP (30m)" para tocar o Vídeo Premiado real do AdMob
    if (e.target.closest('[data-act="vip-ad"]')) {
      e.stopImmediatePropagation();
      showRewardedVipAd();
      return;
    }

    // Reavalia banner ao trocar de aba ou abrir/fechar chat
    if (e.target.closest(".btab, [data-tab], [data-act='o-rm'], [data-act='o-dm'], [data-act='o-g'], [data-act='stealth']")) {
      setTimeout(() => {
        syncAdMobBanner();
        renderWebAdSenseSlots();
      }, 250);
    }
  }, true);

  let boundAdsDb = null;
  function bindFirebaseAdsConfig() {
    const liveDb = getLiveDb();
    if (!liveDb || liveDb === boundAdsDb) return;
    boundAdsDb = liveDb;

    liveDb.ref("app_config/ads").on("value", (snap) => {
      const remote = snap.val();
      if (remote && typeof remote === "object") {
        localStorage.setItem(ADS_CFG_KEY, JSON.stringify({ ...getAdsConfig(), ...remote }));
        syncAdMobBanner();
        renderWebAdSenseSlots();
      }
    });
  }

  // Observa abertura do Painel Admin para injetar os campos de IDs de anúncios
  const obs = new MutationObserver(() => {
    injectAdminAdsSection();
  });

  function bootAds() {
    obs.observe(document.body, { childList: true, subtree: true });
    injectAdminAdsSection();
    initAdMob();
    renderWebAdSenseSlots();
    setInterval(() => {
      bindFirebaseAdsConfig();
      syncAdMobBanner();
    }, 4000);
  }

  window.ZapNickAds = {
    isVip: isUserVip,
    showRewardedVip: showRewardedVipAd,
    showInterstitial: showAdMobInterstitial,
    refreshBanner: syncAdMobBanner
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAds);
  } else {
    bootAds();
  }
})();

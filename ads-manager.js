/* ==========================================================================
   ZapNick Ads Engine (ads-manager.js) — AdMob (Android) + AdSense (Web)
   ========================================================================== */
(function () {
  "use strict";

  const ADS_CFG_KEY = "zapnick_ads_cfg_v1";
  const TEST_IDS = {
    banner: "ca-app-pub-3940256099942544/6300978111",
    interstitial: "ca-app-pub-3940256099942544/1033173712",
    rewarded: "ca-app-pub-3940256099942544/5224354917"
  };

  const $ = (id) => document.getElementById(id);
  const isNative = () => !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.AdMob);
  const isVip = () => Date.now() < Number(window.state?.vipUntil || 0);
  const isKids = () => !!window.state?.kids?.on;
  const canShowAds = () => !isVip() && !isKids() && !window.__znIsSessionLocked?.();

  function getCfg() {
    const def = {
      enabled: true,
      testMode: true,
      admobBannerId: "",
      admobRewardedId: "",
      admobInterstitialId: "",
      adsenseClient: "ca-pub-6062926380660566",
      adsenseSlotFeed: "",
      adsenseSlotVip: ""
    };
    try { return { ...def, ...JSON.parse(localStorage.getItem(ADS_CFG_KEY) || "{}") }; } catch (_) { return def; }
  }

  function saveCfg(cfg) {
    localStorage.setItem(ADS_CFG_KEY, JSON.stringify(cfg));
    if (window.db) window.db.ref("app_config/ads").set(cfg).catch(() => {});
  }

  let initialized = false;
  let bannerShown = false;

  async function initAdMob() {
    if (!isNative() || initialized) return;
    const cfg = getCfg();
    if (!cfg.enabled) return;
    try {
      await window.Capacitor.Plugins.AdMob.initialize({ initializeForTesting: !!cfg.testMode });
      initialized = true;
      await syncBanner();
    } catch (_) {}
  }

  async function syncBanner() {
    if (!isNative()) return;
    const AdMob = window.Capacitor.Plugins.AdMob;
    const cfg = getCfg();
    const shouldShow = cfg.enabled && canShowAds() && !document.body.classList.contains("in-chat") && !$("calc-mask")?.classList.contains("active");

    if (!shouldShow) {
      if (bannerShown) { try { await AdMob.hideBanner(); bannerShown = false; } catch (_) {} }
      return;
    }
    if (!initialized) return initAdMob();

    const useTest = !!cfg.testMode || !cfg.admobBannerId;
    const adId = useTest ? TEST_IDS.banner : cfg.admobBannerId.trim().replace(/^Ca-app-pub-/i, "ca-app-pub-");
    try {
      if (bannerShown) await AdMob.resumeBanner();
      else {
        await AdMob.showBanner({ adId, adSize: "ADAPTIVE_BANNER", position: "BOTTOM_CENTER", margin: 58, isTesting: useTest });
        bannerShown = true;
      }
    } catch (_) {}
  }

  function grantTrial() {
    if (!window.state) return;
    window.state.vipUntil = Math.max(Number(window.state.vipUntil || 0), Date.now() + 18e5);
    window.save?.();
    window.renderVip?.();
    syncBanner();
    document.querySelectorAll(".zn-web-ad-box").forEach((el) => el.remove());
    window.toast?.("🎉 Teste VIP liberado por 30 minutos!");
  }

  async function showRewardedVip() {
    if (isKids()) return window.toast?.("Bloqueado no Modo Kids.");
    if (isVip()) return window.toast?.("👑 Seu VIP já está ativo!");

    const cfg = getCfg();
    const btn = $("b-vad");
    if (isNative() && cfg.enabled && navigator.onLine) {
      const AdMob = window.Capacitor.Plugins.AdMob;
      const useTest = !!cfg.testMode || !cfg.admobRewardedId;
      const adId = useTest ? TEST_IDS.rewarded : cfg.admobRewardedId.trim().replace(/^Ca-app-pub-/i, "ca-app-pub-");
      if (btn) { btn.disabled = true; btn.textContent = "⏳ Carregando vídeo..."; }
      try {
        await initAdMob();
        let rewarded = false;
        const h1 = await AdMob.addListener("onRewardedVideoAdReward", () => { rewarded = true; });
        const h2 = await AdMob.addListener("onRewardedVideoAdDismissed", () => {
          h1?.remove?.(); h2?.remove?.();
          if (btn) { btn.disabled = false; btn.textContent = "▶ Teste VIP (30m)"; }
          if (rewarded) grantTrial();
          else window.toast?.("Assista até o final para liberar o VIP.");
        });
        await AdMob.prepareRewardVideoAd({ adId, isTesting: useTest });
        await AdMob.showRewardVideoAd();
        return;
      } catch (_) {
        if (btn) { btn.disabled = false; btn.textContent = "▶ Teste VIP (30m)"; }
      }
    }

    if (!btn) return grantTrial();
    btn.disabled = true;
    let s = 3;
    const iv = setInterval(() => {
      btn.textContent = `Liberando (${s--}s)...`;
      if (s < 0) { clearInterval(iv); btn.disabled = false; btn.textContent = "▶ Teste VIP (30m)"; grantTrial(); }
    }, 1000);
  }

  let adsenseLoaded = false;
  function renderWebAds() {
    if (isNative()) return;
    const cfg = getCfg();
    if (!cfg.enabled || !canShowAds() || !cfg.adsenseClient || !navigator.onLine) {
      document.querySelectorAll(".zn-web-ad-box").forEach((el) => el.remove());
      return;
    }
    if (!adsenseLoaded) {
      adsenseLoaded = true;
      const s = document.createElement("script");
      s.async = true;
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(cfg.adsenseClient)}`;
      s.crossOrigin = "anonymous";
      document.head.appendChild(s);
    }
    if (cfg.adsenseSlotFeed && $("feed-list") && !$("zn-ad-feed")) {
      const d = document.createElement("div");
      d.id = "zn-ad-feed";
      d.className = "card zn-web-ad-box";
      d.innerHTML = `<ins class="adsbygoogle" style="display:block" data-ad-client="${cfg.adsenseClient}" data-ad-slot="${cfg.adsenseSlotFeed}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
      $("feed-list").appendChild(d);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
    }
  }

  function injectAdminAdsBox() {
    const box = document.querySelector("#m-adm-panel .m-box");
    if (!box || $("zn-adm-ads-sec")) return;
    const cfg = getCfg();
    const sec = document.createElement("div");
    sec.id = "zn-adm-ads-sec";
    sec.className = "zn-adm-sec";
    sec.innerHTML = `
      <strong style="font-size:.82rem">📺 Anúncios Reais (AdMob &amp; AdSense)</strong>
      <label class="chk" style="background:var(--card)"><span>Ativar anúncios</span><input type="checkbox" id="adm-ads-on" ${cfg.enabled ? "checked" : ""} /></label>
      <label class="chk" style="background:var(--card)"><span>Modo Teste (antes da Play Store)</span><input type="checkbox" id="adm-ads-test" ${cfg.testMode ? "checked" : ""} /></label>
      <input type="text" id="adm-ban" class="in" value="${cfg.admobBannerId}" placeholder="AdMob Banner ID (ca-app-pub-6062926380660566/...)" />
      <input type="text" id="adm-rew" class="in" value="${cfg.admobRewardedId}" placeholder="AdMob Premiado ID (ca-app-pub-6062926380660566/...)" />
      <input type="text" id="adm-pub" class="in" value="${cfg.adsenseClient}" placeholder="AdSense ID (ca-pub-6062926380660566)" />
      <input type="text" id="adm-s1" class="in" value="${cfg.adsenseSlotFeed}" placeholder="AdSense Slot Feed" />
      <button type="button" class="btn b-b" id="adm-ads-save">Salvar Anúncios</button>
    `;
    box.insertBefore(sec, box.lastElementChild);
    $("adm-ads-save").onclick = () => {
      saveCfg({
        enabled: !!$("adm-ads-on").checked,
        testMode: !!$("adm-ads-test").checked,
        admobBannerId: $("adm-ban").value.trim().replace(/^Ca-app-pub-/i, "ca-app-pub-"),
        admobRewardedId: $("adm-rew").value.trim().replace(/^Ca-app-pub-/i, "ca-app-pub-"),
        admobInterstitialId: "",
        adsenseClient: $("adm-pub").value.trim(),
        adsenseSlotFeed: $("adm-s1").value.trim(),
        adsenseSlotVip: ""
      });
      bannerShown = false;
      syncBanner();
      renderWebAds();
      window.toast?.("📺 IDs de anúncios salvos!");
    };
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="vip-ad"]')) {
      e.stopImmediatePropagation();
      showRewardedVip();
    }
  }, true);

  new MutationObserver(injectAdminAdsBox).observe(document.body, { childList: true, subtree: true });

  window.ZapNickAds = { isVip, showRewardedVip, refreshBanner: syncBanner };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { initAdMob(); renderWebAds(); });
  else { initAdMob(); renderWebAds(); }
})();

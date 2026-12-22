/* ==========================================================================
   ZapNick Ads v12.1.0 — Google AdSense (Web) + AdMob (Android) + Patrocinados
   Bloqueado automaticamente para VIP, Modo Kids e aba Jogos
   ========================================================================== */
(function () {
  "use strict";

  const APP_VERSION = "12.1.0";
  const CFG_KEY = "zapnick_ads_cfg_v1";
  const TEST = {
    banner: "ca-app-pub-3940256099942544/6300978111",
    rewarded: "ca-app-pub-3940256099942544/5224354917"
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fixId = (s) => String(s || "").trim().replace(/^Ca-(app-)?pub-/i, (m) => m.toLowerCase());
  const isNative = () => !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.AdMob);
  const isVip = () => Date.now() < Number(window.state?.vipUntil || 0);
  const isKids = () => !!window.state?.kids?.on;
  const canAd = () => !isVip() && !isKids() && !window.__znIsSessionLocked?.();

  function getCfg() {
    const def = {
      version: APP_VERSION,
      enabled: true,
      testMode: true,
      admobBannerId: "",
      admobRewardedId: "",
      adsenseClient: "ca-pub-6062926380660566",
      adsenseSlotFeed: "",
      adsenseSlotChats: "",
      adsenseSlotVip: "",
      sponsorOn: true,
      sponsorTitle: "👑 Remova os anúncios com o ZapNick VIP",
      sponsorText: "Libere o Radar GPS ao vivo e navegue 100% sem publicidade.",
      sponsorBtn: "Ver Planos VIP",
      sponsorUrl: "#vip"
    };
    try {
      return { ...def, ...JSON.parse(localStorage.getItem(CFG_KEY) || "{}") };
    } catch (_) {
      return def;
    }
  }

  let admobReady = false;
  let bannerOn = false;
  let adsenseLoaded = false;

  async function initAdMob() {
    if (!isNative() || admobReady) return;
    const cfg = getCfg();
    if (!cfg.enabled) return;
    try {
      await window.Capacitor.Plugins.AdMob.initialize({ initializeForTesting: !!cfg.testMode });
      admobReady = true;
      await syncAds();
    } catch (_) {}
  }

  function clearWebAds() {
    document.querySelectorAll(".zn-web-ad-box").forEach((el) => el.remove());
  }

  function mountAdSenseSlot(id, parent, client, slot) {
    if (!parent || !slot || $(id)) return;
    const box = document.createElement("div");
    box.id = id;
    box.className = "card zn-web-ad-box";
    box.style.cssText = "padding:10px;text-align:center;overflow:hidden;border-style:dashed";
    box.innerHTML = `<div style="font-size:.64rem;color:var(--sub);margin-bottom:4px;text-transform:uppercase;letter-spacing:.5px">Publicidade</div>
      <ins class="adsbygoogle" style="display:block" data-ad-client="${esc(client)}" data-ad-slot="${esc(slot)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    parent.appendChild(box);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (_) {}
  }

  function mountSponsorCard(id, parent, cfg) {
    if (!parent || !cfg.sponsorOn || $(id)) return;
    const box = document.createElement("div");
    box.id = id;
    box.className = "card zn-web-ad-box";
    box.style.cssText = "border:1px dashed var(--amber);background:linear-gradient(135deg,rgba(245,158,11,.10),rgba(42,171,238,.08))";
    const isInternalVip = !cfg.sponsorUrl || cfg.sponsorUrl === "#vip";
    box.innerHTML = `
      <div class="row between" style="margin-bottom:4px">
        <span style="font-size:.64rem;font-weight:800;color:var(--amber);text-transform:uppercase">Anúncio Patrocinado</span>
        <span style="font-size:.64rem;color:var(--sub)">ZapNick Ads</span>
      </div>
      <strong style="font-size:.9rem;display:block;margin-bottom:3px">${esc(cfg.sponsorTitle)}</strong>
      <p style="font-size:.78rem;color:var(--sub);margin-bottom:8px">${esc(cfg.sponsorText)}</p>
      <div class="row end">
        ${
          isInternalVip
            ? `<button type="button" class="btn b-y btn-xs" data-tab="vip">${esc(cfg.sponsorBtn || "Saiba mais")}</button>`
            : `<a href="${esc(cfg.sponsorUrl)}" target="_blank" rel="noopener noreferrer" class="btn b-tg btn-xs">${esc(cfg.sponsorBtn || "Abrir")}</a>`
        }
      </div>`;
    parent.appendChild(box);
  }

  function syncWebAds() {
    const cfg = getCfg();
    const client = fixId(cfg.adsenseClient);
    if (!cfg.enabled || !canAd()) return clearWebAds();

    const hasAdSense = navigator.onLine && client.startsWith("ca-pub-");
    if (hasAdSense && !adsenseLoaded && (cfg.adsenseSlotFeed || cfg.adsenseSlotChats || cfg.adsenseSlotVip)) {
      adsenseLoaded = true;
      const s = document.createElement("script");
      s.async = true;
      s.crossOrigin = "anonymous";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      document.head.appendChild(s);
    }

    const targets = [
      { id: "zn-ad-feed", el: $("feed-list"), slot: (cfg.adsenseSlotFeed || "").trim() },
      { id: "zn-ad-chats", el: document.querySelector("#view-people .pad"), slot: (cfg.adsenseSlotChats || "").trim() },
      { id: "zn-ad-vip", el: document.querySelector("#view-vip .pad"), slot: (cfg.adsenseSlotVip || "").trim() }
    ];

    targets.forEach((t) => {
      if (!t.el) return;
      if (hasAdSense && t.slot) mountAdSenseSlot(t.id, t.el, client, t.slot);
      else mountSponsorCard(t.id, t.el, cfg);
    });
  }

  async function syncAds() {
    if (!isNative()) return syncWebAds();
    const AdMob = window.Capacitor.Plugins.AdMob;
    const cfg = getCfg();
    const inGames = $("view-games")?.classList.contains("active");
    const show =
      cfg.enabled &&
      canAd() &&
      !inGames &&
      !document.body.classList.contains("in-chat") &&
      !$("calc-mask")?.classList.contains("active");

    if (!show) {
      if (bannerOn) {
        try {
          await AdMob.hideBanner();
          bannerOn = false;
        } catch (_) {}
      }
      return;
    }
    if (!admobReady) return initAdMob();
    const useTest = !!cfg.testMode || !cfg.admobBannerId;
    const adId = useTest ? TEST.banner : fixId(cfg.admobBannerId);
    try {
      if (bannerOn) await AdMob.resumeBanner();
      else {
        await AdMob.showBanner({ adId, adSize: "ADAPTIVE_BANNER", position: "BOTTOM_CENTER", margin: 58, isTesting: useTest });
        bannerOn = true;
      }
    } catch (_) {}
  }

  function grantTrial() {
    if (!window.state) return;
    window.state.vipUntil = Math.max(Number(window.state.vipUntil || 0), Date.now() + 18e5);
    window.save?.();
    window.renderVip?.();
    clearWebAds();
    syncAds();
    window.toast?.("🎉 Teste VIP (30m) liberado!");
  }

  async function showRewarded() {
    if (isKids()) return window.toast?.("Bloqueado no Modo Kids.");
    if (isVip()) return window.toast?.("👑 VIP já ativo!");
    const cfg = getCfg();
    const btn = $("b-vad");

    if (isNative() && cfg.enabled && navigator.onLine) {
      const AdMob = window.Capacitor.Plugins.AdMob;
      const useTest = !!cfg.testMode || !cfg.admobRewardedId;
      const adId = useTest ? TEST.rewarded : fixId(cfg.admobRewardedId);
      if (btn) { btn.disabled = true; btn.textContent = "⏳ Carregando..."; }
      try {
        await initAdMob();
        let ok = false;
        const h1 = await AdMob.addListener("onRewardedVideoAdReward", () => { ok = true; });
        const h2 = await AdMob.addListener("onRewardedVideoAdDismissed", () => {
          h1?.remove?.(); h2?.remove?.();
          if (btn) { btn.disabled = false; btn.textContent = "▶ Teste VIP (30m)"; }
          ok ? grantTrial() : window.toast?.("Assista até o final.");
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
      if (s < 0) {
        clearInterval(iv);
        btn.disabled = false;
        btn.textContent = "▶ Teste VIP (30m)";
        grantTrial();
      }
    }, 1000);
  }

  // Sincroniza configurações de anúncios salvas no admin.html pelo Firebase
  function watchFirebaseAds() {
    if (window.db && !window._znAdsFbBound) {
      window._znAdsFbBound = true;
      window.db.ref("app_config/ads").on("value", (s) => {
        if (!s.val()) return;
        localStorage.setItem(CFG_KEY, JSON.stringify({ ...getCfg(), ...s.val() }));
        clearWebAds();
        syncAds();
      });
    }
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="vip-ad"]')) {
      e.stopImmediatePropagation();
      showRewarded();
    }
  }, true);

  // Reinsere anúncio caso o Feed seja redesenhado
  new MutationObserver(() => {
    if (!isNative() && canAd() && $("feed-list") && !$("zn-ad-feed")) syncWebAds();
  }).observe(document.body, { childList: true, subtree: true });

  window.ZapNickAds = { version: APP_VERSION, isVip, showRewardedVip: showRewarded, refreshBanner: syncAds };

  const boot = () => {
    initAdMob();
    syncWebAds();
    setInterval(watchFirebaseAds, 2500);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

/* ==========================================================================
   ZapNick Universal Ads Engine (ads-manager.js) — v6.5.0
   AdMob (Android APK/AAB) + AdSense (GitHub Pages PWA)
   ========================================================================== */
(function () {
  "use strict";

  const APP_VERSION = "6.5.0";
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
      adsenseSlotVip: ""
    };
    try { return { ...def, ...JSON.parse(localStorage.getItem(CFG_KEY) || "{}") }; } catch (_) { return def; }
  }

  function saveCfg(cfg) {
    const payload = { ...cfg, version: APP_VERSION };
    localStorage.setItem(CFG_KEY, JSON.stringify(payload));
    if (window.db) window.db.ref("app_config/ads").set(payload).catch(() => {});
  }

  let admobReady = false;
  let bannerOn = false;
  let adsenseOn = false;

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

  function mountSlot(id, parent, client, slot) {
    if (!parent || !slot || $(id)) return;
    const box = document.createElement("div");
    box.id = id;
    box.className = "card zn-web-ad-box";
    box.style.cssText = "padding:8px;text-align:center;overflow:hidden";
    box.innerHTML = `<div style="font-size:.62rem;color:var(--sub);margin-bottom:4px">Publicidade • v${APP_VERSION}</div><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(client)}" data-ad-slot="${esc(slot)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    parent.appendChild(box);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
  }

  function syncWebAds() {
    const cfg = getCfg();
    const client = fixId(cfg.adsenseClient);
    if (!cfg.enabled || !canAd() || !navigator.onLine || !client.startsWith("ca-pub-")) {
      clearWebAds();
      return;
    }
    if (!adsenseOn) {
      adsenseOn = true;
      const s = document.createElement("script");
      s.async = true;
      s.crossOrigin = "anonymous";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      document.head.appendChild(s);
    }
    mountSlot("zn-ad-feed", $("feed-list"), client, cfg.adsenseSlotFeed.trim());
    mountSlot("zn-ad-vip", document.querySelector("#view-vip .pad"), client, cfg.adsenseSlotVip.trim());
  }

  async function syncAds() {
    if (!isNative()) return syncWebAds();
    const AdMob = window.Capacitor.Plugins.AdMob;
    const cfg = getCfg();
    const show = cfg.enabled && canAd() && !document.body.classList.contains("in-chat") && !$("calc-mask")?.classList.contains("active");

    if (!show) {
      if (bannerOn) { try { await AdMob.hideBanner(); bannerOn = false; } catch (_) {} }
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
    window.toast?.("🎉 Teste VIP liberado por 30 minutos!");
  }

  async function showRewarded() {
    if (isKids()) return window.toast?.("Bloqueado no Modo Kids.");
    if (isVip()) return window.toast?.("👑 Seu VIP já está ativo!");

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
          ok ? grantTrial() : window.toast?.("Assista até o final para liberar o VIP.");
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

  function injectAdminBox() {
    const box = document.querySelector("#m-adm-panel .m-box");
    if (!box || $("zn-adm-ads-sec")) return;
    const cfg = getCfg();
    const sec = document.createElement("div");
    sec.id = "zn-adm-ads-sec";
    sec.className = "zn-adm-sec";
    sec.innerHTML = `
      <strong style="font-size:.82rem">📺 Anúncios v${APP_VERSION} (AdMob &amp; AdSense)</strong>
      <label class="chk" style="background:var(--card)"><span>Ativar anúncios</span><input type="checkbox" id="adm-ads-on" ${cfg.enabled ? "checked" : ""} /></label>
      <label class="chk" style="background:var(--card)"><span>Modo Teste (antes da loja)</span><input type="checkbox" id="adm-ads-test" ${cfg.testMode ? "checked" : ""} /></label>
      <input type="text" id="adm-ban" class="in" value="${esc(cfg.admobBannerId)}" placeholder="AdMob Banner (ca-app-pub-.../...)" />
      <input type="text" id="adm-rew" class="in" value="${esc(cfg.admobRewardedId)}" placeholder="AdMob Premiado (ca-app-pub-.../...)" />
      <input type="text" id="adm-pub" class="in" value="${esc(cfg.adsenseClient)}" placeholder="AdSense (ca-pub-6062926380660566)" />
      <div class="row">
        <input type="text" id="adm-s1" class="in" value="${esc(cfg.adsenseSlotFeed)}" placeholder="Slot Feed" />
        <input type="text" id="adm-s2" class="in" value="${esc(cfg.adsenseSlotVip)}" placeholder="Slot VIP" />
      </div>
      <button type="button" class="btn b-b" id="adm-ads-save">Salvar Anúncios</button>
    `;
    box.insertBefore(sec, box.lastElementChild);
    $("adm-ads-save").onclick = () => {
      saveCfg({
        enabled: !!$("adm-ads-on").checked,
        testMode: !!$("adm-ads-test").checked,
        admobBannerId: fixId($("adm-ban").value),
        admobRewardedId: fixId($("adm-rew").value),
        adsenseClient: fixId($("adm-pub").value),
        adsenseSlotFeed: $("adm-s1").value.trim(),
        adsenseSlotVip: $("adm-s2").value.trim()
      });
      bannerOn = false;
      clearWebAds();
      syncAds();
      window.toast?.("📺 Anúncios v6.5.0 atualizados!");
    };
  }

  let boundDb = null;
  setInterval(() => {
    if (!window.db || window.db === boundDb) return;
    boundDb = window.db;
    window.db.ref("app_config/ads").on("value", (snap) => {
      if (snap.val() && typeof snap.val() === "object") {
        localStorage.setItem(CFG_KEY, JSON.stringify({ ...getCfg(), ...snap.val() }));
        bannerOn = false;
        clearWebAds();
        syncAds();
      }
    });
  }, 3000);

  document.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="vip-ad"]')) {
      e.stopImmediatePropagation();
      showRewarded();
    }
  }, true);

  new MutationObserver(injectAdminBox).observe(document.body, { childList: true, subtree: true });

  window.ZapNickAds = { version: APP_VERSION, isVip, showRewardedVip: showRewarded, refreshBanner: syncAds };

  const boot = () => { initAdMob(); syncWebAds(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

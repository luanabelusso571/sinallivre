/* ==========================================================================
   ZapNick Ads Engine (ads-manager.js) — Google AdMob (Android) + AdSense (Web)
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "zapnick_v8";
  const ADS_CFG_KEY = "zapnick_ads_cfg_v1";

  // IDs oficiais de teste do Google AdMob (usados enquanto o Modo Teste estiver ativo)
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
    const def
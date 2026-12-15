/* Gerenciador de Anúncios / Teste VIP do ZapNick (desativa anúncios para quem já é VIP) */
(function () {
  "use strict";

  const STORAGE_KEY = "zapnick_v8";

  function isUserVip() {
    try {
      const st = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return Date.now() < Number(st.vipUntil || 0);
    } catch (_) {
      return false;
    }
  }

  window.ZapNickAds = {
    isVip: isUserVip,
    showRewardedVip: function (onReward) {
      if (isUserVip()) {
        if (typeof onReward === "function") onReward();
        return;
      }
      if (typeof window.toast === "function") {
        window.toast("Liberando acesso VIP temporário...");
      }
      setTimeout(function () {
        if (typeof onReward === "function") onReward();
      }, 2500);
    }
  };
})();
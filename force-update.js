(async function forcarAtualizacaoZapNick() {
  const CHAVE = 'zapnick_build_ativa';
  try {
    const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const info = await res.json();
    const nova = `${info.version || '12.1.0'}-${info.build || 0}`;
    const atual = localStorage.getItem(CHAVE);

    if (!atual) {
      localStorage.setItem(CHAVE, nova);
      return;
    }

    if (atual !== nova) {
      localStorage.setItem(CHAVE, nova);

      if ('caches' in window) {
        const nomes = await caches.keys();
        await Promise.all(nomes.map(n => caches.delete(n)));
      }

      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }

      location.replace(location.pathname + '?v=' + encodeURIComponent(nova));
    }
  } catch (e) {
    // Offline: continua rodando normalmente pela cópia local
  }
})();

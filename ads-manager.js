async function iniciarAdMobAndroid() {
  try {
    // Verifica se está rodando dentro do APK Android (Capacitor)
    const Capacitor = window.Capacitor;
    if (!Capacitor || !Capacitor.isNativePlatform || !Capacitor.isNativePlatform()) {
      return;
    }

    const AdMob = Capacitor.Plugins && Capacitor.Plugins.AdMob;
    if (!AdMob) return;

    await AdMob.initialize({
      initializeForTesting: true // Troque para false somente quando publicar na Play Store
    });

    await AdMob.showBanner({
      adId: "ca-app-pub-6060926380662086/1028740007",
      adSize: "ADAPTIVE_BANNER",
      position: "TOP_CENTER",
      margin: 56, // Espaço para não cobrir o cabeçalho do app
      isTesting: true // Troque para false na versão final da Play Store
    });
  } catch (erro) {
    console.warn("AdMob não disponível neste ambiente:", erro);
  }
}

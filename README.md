# ZapNick v6.4.0

Mensageiro e rede social sem chip para **Android (APK/AAB)** e **Web (PWA)** com criptografia de ponta a ponta, controle de sessão única (1 celular por conta), monetização via Google AdMob/AdSense, aprovação VIP e suporte a rádio LoRa (ESP32).

## Recursos principais
- **Criptografia E2EE:** ECDH P-256 + AES-GCM 256 bits nas conversas, grupos fechados, mídias, backup e rádio LoRa.
- **Sessão Única:** apenas 1 celular permanece ativo por `@apelido` simultaneamente.
- **Planos VIP & Painel Admin:** 5 toques no ícone `Z` (senha padrão `2026`) para aprovar VIP Mensal (R$ 9,90), VIP Vitalício (R$ 149,90) e gerenciar IDs do AdMob/AdSense.
- **Monetização:** Google AdMob (Android) e Google AdSense (Web), desativados automaticamente para assinantes VIP e no Modo Kids.
- **Sem Chip & LoRa:** Sussurro Fantasma pelo alto-falante e ponte USB-C OTG / Web Serial / Bluetooth BLE com ESP32 LoRa (`firmware/zapnick_lora.ino`).

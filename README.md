![SinalLivre Banner](./banner.png)

# 📡 SinalLivre v6 — Comunicação Universal Offline-First

[![Acesse o App](https://img.shields.io/badge/Acessar_App-Cloudflare_Workers-00e5ff?style=for-the-badge&logo=cloudflare&logoColor=white)](https://sinallivre.luanabelusso9.workers.dev/)
[![PWA Offline](https://img.shields.io/badge/PWA-Offline_Ready-14b8a6?style=for-the-badge)](https://sinallivre.luanabelusso9.workers.dev/)
[![Licença MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-blue?style=for-the-badge)](#licen%C3%A7a)

Aplicativo web progressivo (**PWA**) ultra-leve projetado para funcionar em qualquer aparelho com navegador — desde smartphones modernos e PCs até **celulares de botão** (Positivo P26/P51, KaiOS, Nokia, Multilaser) — garantindo comunicação resiliente para escolas, empresas, famílias e emergências **SOS**.

👉 **Abrir agora:** [https://sinallivre.luanabelusso9.workers.dev/](https://sinallivre.luanabelusso9.workers.dev/)

---

## ✨ Recursos Principais

- **📉 Sincronização Delta (Economia de até 95% de dados):** Baixa apenas as mensagens novas a partir da última chave recebida, sem recarregar histórico antigo.
- **📶 Modo Roaming / Economia Extrema:** Compacta imagens automaticamente antes do envio e mantém fotos/vídeos recolhidos com indicação de tamanho em KB até você tocar para abrir.
- **📴 Fila Offline Inteligente (`sw.js`):** Escreva mensagens mesmo sem sinal; o aplicativo armazena localmente e envia automaticamente assim que a conexão retorna.
- **🌐 Idioma Automático + Seletor Manual:** Adapta-se ao idioma do celular (`Português`, `English`, `Español`, `Français`, `Deutsch` e `Italiano`) ou permite troca rápida no topo da tela.
- **🏢 Salas Privadas e Chat Direto:** Crie salas fechadas (`#nome`) com ou sem senha para turmas, setores e família, ou converse 1 a 1 (`@apelido`).
- **🚨 Emergência SOS & SOS Mulher (180):** Envio prioritário de alerta com localização GPS/rede, sinalização luminosa e discagem rápida.
- **🔒 Privacidade e Ferramentas Offline:** Bloqueio rápido de tela com PIN de 4 dígitos, mensagens temporárias autodestrutivas, modo alto contraste (**☀️ Sol**), bloco de notas offline e calculadora rápida.
- **⭐ Recursos PRO:** Chamadas de voz e vídeo ao vivo (WebRTC), rádio falante/intercom (leitura por voz) e pareamento Bluetooth BLE com rádios **LoRa**.

---

## 📱 Como Instalar no Celular (PWA)

1. Acesse **[sinallivre.luanabelusso9.workers.dev](https://sinallivre.luanabelusso9.workers.dev/)** pelo navegador do celular.
2. Toque no banner **📲 Instalar SinalLivre como Aplicativo** no topo da tela (ou abra o menu `⋮` do navegador e toque em **Instalar aplicativo** / **Adicionar à tela de início**).
3. O ícone 3D aparecerá na sua tela inicial e o app abrirá em tela cheia, mesmo sem internet.

---

## 📂 Estrutura do Projeto

```text
├── index.html          # Interface completa, lógica Delta Sync, I18N, SOS e WebRTC
├── sw.js               # Service Worker para cache offline e funcionamento PWA
├── manifest.json       # Configurações de instalação e ícones do aplicativo
├── wrangler.jsonc      # Configuração de deploy estático no Cloudflare Workers
├── _headers            # Regras de cache para atualização imediata do PWA
└── banner.png          # Identidade visual 3D do repositório

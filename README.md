# 📱 ZapNick

Aplicativo social, mensageiro e plataforma de lives multiplataforma (**Web / PWA / Android via Capacitor 6**), construído em arquitetura leve e responsiva com sincronização em tempo real pelo **Firebase Realtime Database**, recursos nativos em **Java** e compilação automatizada de **APK** e **AAB** via **GitHub Actions**.

---

## ✨ Funcionalidades

* **📰 Feed Social & Stories:**
  * Publicação de textos, fotos (com compressão automática) e divulgação de lives.
  * Curtidas sincronizadas, comentários em tempo real, compartilhamento direto no chat ou via menu nativo do aparelho.
  * Atalhos rápidos em formato de Stories para **Fazer Live**, **Radar VIP**, **Sala Lives** e **Sala Geral**.
* **💬 Chat em Tempo Real, Salas Públicas e DMs (`@apelido`):**
  * Criação de salas públicas personalizadas e busca/conversa direta por `@apelido`.
  * Envio de texto, fotos, **mensagens de voz (áudio)**, localização GPS e reações rápidas (`👍`, `❤️`) nas mensagens.
* **🔴 Fazer Live (No App e Links Externos):**
  * **Transmissão no próprio app:** câmera frontal/traseira com alternância ao vivo, compartilhamento de tela ou sala somente chat.
  * **Links de terceiros:** player incorporado para YouTube (vídeos, lives e Shorts) ou abertura direta para Twitch, Kick e outras plataformas.
  * Palco dedicado com chat ao vivo, controles de microfone/câmera e reações flutuantes (`❤️`, `🔥`, `👏`).
* **📍 Radar VIP & Localização em Tempo Real:**
  * Liberação gratuita de 30 minutos de acesso VIP após visualização do anúncio patrocinado.
  * Rastreamento via GPS (`watchPosition`) com cálculo de distância entre membros VIP ativos, link direto para o Google Maps e envio rápido da posição no chat.
* **🧒 Modo Kids (Controle Parental com PIN):**
  * Protegido por PIN numérico de 4 a 6 dígitos para ativar, alterar ou desativar.
  * Bloqueio configurável de GPS/Radar VIP, links e lives externas, câmera ao vivo e filtro de palavras impróprias.
* **🌙 Tema Claro e Escuro + Ponte Nativa Android:**
  * Alternância instantânea entre modo claro e escuro salva localmente.
  * Integração nativa com `MainActivity.java` (`ZapNickNative`) para vibração tátil, compartilhamento do sistema, abertura segura de links e solicitação de permissões.

---

## 🌐 Versão Web & PWA (GitHub Pages)

O ZapNick roda diretamente no navegador e pode ser instalado na tela inicial do celular como aplicativo (**PWA**):

1. No repositório do GitHub, acesse **Settings → Pages**.
2. Em **Build and deployment**, selecione **Deploy from a branch**, escolha o branch **`main`** e a pasta **`/ (root)`**.
3. Clique em **Save** e aguarde 1 a 2 minutos pela geração do endereço **`https://`** (o HTTPS é obrigatório para câmera, microfone e GPS funcionarem nos navegadores móveis).

---

## 📂 Estrutura do Projeto

```text
├── .github/
│   └── workflows/
│       └── playstore.yml                           # Pipeline CI/CD (Capacitor 6 + Java 17)
├── android/
│   └── app/src/main/java/com/zapnick/app/
│       └── MainActivity.java                       # Ponte nativa Android (ZapNickNative)
├── index.html                                      # Aplicação completa (UI, CSS, JS e Firebase)
├── manifest.json                                   # Manifesto PWA para instalação na tela inicial
├── sw.js                                           # Service Worker para suporte offline/PWA
├── icon.svg                                        # Ícone vetorial do app e favicon
└── README.md                                       # Documentação do projeto
```

---

## 🔥 Configuração do Firebase Realtime Database

O aplicativo funciona imediatamente em **Modo Local** (usando `localStorage`). Para sincronizar feed, mensagens e Radar VIP entre vários dispositivos online:

* **Pelo próprio app:** abra a aba **Perfil**, cole a URL do seu banco (ex.: `https://seu-projeto-default-rtdb.firebaseio.com`) e toque em **Conectar**.
* **Como padrão para todos os usuários da versão Web:** edite a propriedade `fbUrl` dentro do objeto `DEFAULTS` no arquivo `index.html`:
  ```javascript
  const DEFAULTS = {
    dark: false, fbUrl: "[https://SEU-PROJETO-default-rtdb.firebaseio.com](https://SEU-PROJETO-default-rtdb.firebaseio.com)", liked: {}, adIdx: 0,
  ```

---

## 💻 Executar Localmente

```bash
git clone [https://github.com/luanabelusso571/sinallivre.git](https://github.com/luanabelusso571/sinallivre.git)
cd sinallivre
npx serve .
```

Acesse o endereço local exibido no terminal (ex.: `http://localhost:3000`).

---

## 🤖 Compilação Android Automática (GitHub Actions)

A cada `push` no branch `main` (ou execução manual em **Actions → Build Android (ZapNick)**), o workflow `.github/workflows/playstore.yml`:

1. Configura **Node.js 22** e **Java 17 (Temurin)** compatíveis com o **Capacitor 6**.
2. Monta um ambiente Android limpo em `_cap_build/`, sincroniza os arquivos web, injeta a `MainActivity.java` nativa e declara as permissões e recursos opcionais (`uses-feature android:required="false"`) no `AndroidManifest.xml`.
3. Compila e publica os pacotes na aba **Actions → Artifacts**:
   * **`ZapNick-debug`**: contém `app-debug.apk` pronto para instalação direta no celular.
   * **`ZapNick-release`**: contém `app-release.aab` para envio ao Google Play Console.

### Secrets para Assinatura da Play Store (Opcionais)

Para assinar automaticamente o arquivo `.aab` antes do upload no Google Play Console, configure em **Settings → Secrets and variables → Actions**:

| Secret | Descrição |
| :--- | :--- |
| `KEYSTORE_BASE64` | Arquivo de chave `.jks` / `.keystore` convertido para Base64 |
| `KEYSTORE_PASSWORD` | Senha do arquivo keystore |
| `KEY_ALIAS` | Alias da chave de assinatura |
| `KEY_PASSWORD` | Senha da chave (*key password*) |

---

## 🔒 Privacidade e Permissões

* **Câmera e Microfone:** solicitados apenas ao iniciar uma live no app ou gravar mensagens de voz no chat.
* **Localização (GPS):** ativada somente mediante consentimento explícito na aba **VIP & GPS** e removida do `radar_vip` assim que o usuário encerra o compartilhamento ou quando o tempo VIP expira.
* **Proteção Infantil:** no **Modo Kids**, o envio de coordenadas, acesso a links externos e uso de câmera ao vivo ficam bloqueados até a digitação do PIN parental.

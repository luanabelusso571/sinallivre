# ⚡ ZapNick v12.1 NEXUS

SuperApp offline-first e PWA com build automatizado para **Web (GitHub Pages)**, **APK** e **Google Play Store (AAB — Android / API 37)**.

## Recursos
- **Modos de uso:** SuperApp Completo, **Launcher Idoso** (botões grandes, Remédios, Pressão e Anti-Golpe) e **Modo Kids**.
- **Dados locais:** mensagens, publicações e gravações ficam neste dispositivo; não são sincronizadas nem enviadas para outras pessoas. A busca de amigos e a garantia de apelidos únicos entre dispositivos estão indisponíveis.
- **Produtividade:** CadernoZ (**TextoPro** + **FolhaCalc** com exportação `.txt`/`.csv`) e Calculadora com atalho de PIN.
- **Temas & VIP:** 5 temas (Escuro, Claro, Ouro, Neon, Aurora), Painel Master ADM e VIP vitalício único (R$ 30,00).

## Links
- Publicação: GitHub Pages pela branch `main`.
- Política de Privacidade: `./privacidade.html`
- Builds Android: aba **Releases** do repositório.

## Instalação e limitações
- Android: use a opção de instalação do navegador ou o APK disponível nas Releases. O APK carrega o site publicado no GitHub Pages.
- iPhone/iPad: no Safari, use Compartilhar → Adicionar à Tela de Início. No Mac, use Safari → Arquivo → Adicionar ao Dock.
- O GitHub Pages hospeda arquivos estáticos e não fornece um banco de dados ou servidor de mensagens. Um serviço próprio com autenticação e armazenamento é necessário para conversas entre aparelhos, amizade e apelidos globalmente únicos. A proteção por chave do chat atual é somente local, não uma comunicação ponta a ponta.
- A função SOS pode abrir o WhatsApp para que o usuário envie uma mensagem; não envia automaticamente um alerta nem substitui serviços de emergência.

## Chamadas, lives e LiveKit
- Chamadas de áudio/vídeo e lives VIP exigem o Supabase e o LiveKit Cloud configurados.
- A URL do LiveKit está em `supabase-client.js`. Nunca coloque `LIVEKIT_API_SECRET` no frontend ou no repositório.
- Configure no Supabase:
  - segredos `LIVEKIT_URL=wss://live-qtyez28n.livekit.cloud`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET`;
  - o Edge Function em `supabase/functions/livekit-token`;
  - a tabela `zapnick_profiles` com `vip_until` e `is_admin`.
- O Edge Function valida a sessão Supabase, cria o token LiveKit por sala e limita publicação a participantes VIP ou administradores.
- A mídia das chamadas é transportada pelo LiveKit. Lives públicas podem permitir entrada somente de usuários autenticados; o controle de permissões final depende das políticas do projeto.

## Contas Supabase
- No painel do projeto, execute `supabase/schema.sql` no SQL Editor e habilite autenticação por e-mail. A URL e a chave publicável do projeto estão em `supabase-client.js`; nunca coloque a chave `secret` ou `service_role` no aplicativo.
- Em **Conta**, crie a conta e confirme o e-mail caso o projeto exija confirmação. Entre e salve o apelido em **Perfil**: a unicidade é garantida pelo banco somente para contas conectadas.
- A sessão é mantida apenas em memória. Ao fechar, recarregar ou expirar, entre novamente. Mensagens, pedidos de amizade e demais dados continuam locais; esta integração ainda não implementa sincronização ou E2EE entre aparelhos.

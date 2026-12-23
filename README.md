# ⚡ ZapNick v12.1 NEXUS

SuperApp offline-first e PWA com build automatizado para **Web (GitHub Pages)**, **APK** e **Google Play Store (AAB — Android / API 37)**.

## Recursos
- **Modos de uso:** SuperApp Completo, **Launcher Idoso** (botões grandes, Remédios, Pressão e Anti-Golpe) e **Modo Kids**.
- **Dados locais:** mensagens, publicações e gravações ficam neste dispositivo; não são sincronizadas nem enviadas para outras pessoas. Contas conectadas podem registrar apelidos únicos e enviar pedidos de amizade após a configuração do Supabase.
- **Produtividade:** CadernoZ (**TextoPro** + **FolhaCalc** com exportação `.txt`/`.csv`) e Calculadora com atalho de PIN.
- **Temas & VIP:** 5 temas (Escuro, Claro, Ouro, Neon, Aurora), Painel Master ADM e VIP vitalício único (R$ 30,00).

## Links
- Publicação: GitHub Pages pela branch `main`.
- Política de Privacidade: `./privacidade.html`
- Builds Android: aba **Releases** do repositório.

## Instalação e limitações
- Android: use a opção de instalação do navegador ou o APK disponível nas Releases. O APK carrega o site publicado no GitHub Pages.
- iPhone/iPad: no Safari, use Compartilhar → Adicionar à Tela de Início. No Mac, use Safari → Arquivo → Adicionar ao Dock.
- O GitHub Pages hospeda arquivos estáticos; o Supabase fornece contas, apelidos e pedidos de amizade. Conversas entre aparelhos ainda não foram implementadas. A proteção por chave do chat atual é somente local, não uma comunicação ponta a ponta.
- A função SOS pode abrir o WhatsApp para que o usuário envie uma mensagem; não envia automaticamente um alerta nem substitui serviços de emergência.

## Chamadas, lives e LiveKit
- Chamadas de áudio/vídeo e lives estão desativadas. A função de tokens retorna erro até que a autorização de salas e a verificação de VIP sejam implementadas no servidor e testadas.
- A URL do LiveKit está em `supabase-client.js`. Nunca coloque `LIVEKIT_API_SECRET` no frontend ou no repositório.
- Configure no Supabase:
  - segredos `LIVEKIT_URL=wss://live-qtyez28n.livekit.cloud`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET`;
  - a função em `supabase/functions/livekit-token` está bloqueada e não emite tokens.
- Execute novamente `supabase/schema.sql` no SQL Editor para restringir a gravação dos perfis aos campos `id` e `nickname`. Isso atualiza as permissões existentes sem apagar os perfis.

## Contas Supabase
- No painel do projeto, execute `supabase/schema.sql` no SQL Editor e habilite autenticação por e-mail. A URL e a chave publicável do projeto estão em `supabase-client.js`; nunca coloque a chave `secret` ou `service_role` no aplicativo.
- Em seguida, execute `supabase/friends.sql` no SQL Editor para habilitar pedidos e amizades. Apenas os participantes podem ver seus pedidos e amizades; apenas quem recebeu o pedido pode aceitá-lo. O modal lista até 100 pedidos e amizades.
- Em **Conta**, crie a conta e confirme o e-mail caso o projeto exija confirmação. Entre e salve o apelido em **Perfil**: a unicidade é garantida pelo banco somente para contas conectadas.
- A sessão é mantida apenas em memória. Ao fechar, recarregar ou expirar, entre novamente. Mensagens e demais dados continuam locais; esta integração ainda não implementa chat ou E2EE entre aparelhos.

## Confirmação manual do VIP
- Execute `supabase/vip.sql` no SQL Editor antes de consultar o VIP de uma conta. A tabela é acessível para leitura somente pelo titular; usuários comuns não podem alterar seus próprios registros.
- Após conferir o pagamento, um administrador do banco pode executar o comando abaixo, substituindo `apelido_aqui` pelo apelido confirmado do titular. Não envie credenciais ou comprovantes pelo aplicativo.
  ```sql
  insert into public.zapnick_vip_memberships (user_id)
  select id from public.zapnick_profiles where nickname = 'apelido_aqui'
  on conflict (user_id) do nothing;
  ```
- Confirme que o comando encontrou uma conta. Para revogar, um administrador pode excluir a linha da tabela. A confirmação de VIP ainda não habilita chamadas ou lives; elas continuam bloqueadas até que a autorização no servidor seja concluída.

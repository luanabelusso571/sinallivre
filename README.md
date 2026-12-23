# ⚡ ZapNick v12.1 NEXUS

SuperApp offline-first e PWA com build automatizado para **Web (GitHub Pages)**, **APK** e **Google Play Store (AAB — Android / API 37)**.

## Recursos
- **Modos de uso:** SuperApp Completo, **Launcher Idoso** (botões grandes, Remédios, Pressão e Anti-Golpe) e **Modo Kids**.
- **Dados:** publicações e gravações ficam no dispositivo. Contas conectadas podem registrar apelidos únicos, enviar pedidos de amizade e conversar após configurar o Supabase.
- **Produtividade:** CadernoZ (**TextoPro** + **FolhaCalc** com exportação `.txt`/`.csv`) e Calculadora com atalho de PIN.
- **Temas & VIP:** 5 temas (Escuro, Claro, Ouro, Neon, Aurora), Painel Master ADM e VIP vitalício único (R$ 30,00).

## Links
- Publicação: GitHub Pages pela branch `main`.
- Política de Privacidade: `./privacidade.html`
- Builds Android: aba **Releases** do repositório.

## Instalação e limitações
- Android: use a opção de instalação do navegador ou o APK disponível nas Releases. O APK carrega o site publicado no GitHub Pages.
- iPhone/iPad: no Safari, use Compartilhar → Adicionar à Tela de Início. No Mac, use Safari → Arquivo → Adicionar ao Dock.
- O GitHub Pages hospeda arquivos estáticos; o Supabase fornece contas, apelidos, pedidos de amizade e mensagens criptografadas. Mensagens entre aparelhos exigem que amigos compartilhem a mesma chave da conversa por um canal externo seguro. Cada participante pode manter uma cópia cifrada com sua própria senha de recuperação. Não há sigilo futuro (forward secrecy).
- A função SOS pode abrir o WhatsApp para que o usuário envie uma mensagem; não envia automaticamente um alerta nem substitui serviços de emergência.

## Chamadas, lives e LiveKit
- A implementação permite chamadas de áudio/vídeo para contas VIP confirmadas no servidor. Qualquer conta autenticada pode iniciar ou assistir lives públicas. O anfitrião compartilha o código aleatório com os convidados; quem receber o código de uma chamada ainda precisa ter VIP.
- O acesso a mídia usa transporte criptografado LiveKit, mas não é criptografia ponta a ponta: o provedor LiveKit pode processar mídia. Não transmita conteúdo que exija sigilo ponta a ponta.
- A função `supabase/functions/livekit-token` valida a sessão no Supabase, confirma VIP para chamadas e concede permissões limitadas por tipo de sala. Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET` como segredos do projeto. Nunca coloque `LIVEKIT_API_SECRET` no frontend, neste repositório ou no chat.
- Depois de executar `supabase/vip.sql`, implante a função com `supabase functions deploy livekit-token`. O ambiente das Edge Functions também precisa ter `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`; o último nunca deve ser exposto ao aplicativo. Se configurar segredos manualmente, use o painel Supabase ou a CLI autenticada.
- O anfitrião de uma live copia e compartilha o código da sala. Para uma chamada, o iniciador compartilha o código exibido e a outra pessoa escolhe **Entrar em chamada**. Use apenas códigos recebidos diretamente; eles funcionam como convites.
- Execute novamente `supabase/schema.sql` no SQL Editor para restringir a gravação dos perfis aos campos `id` e `nickname`. Isso atualiza as permissões existentes sem apagar os perfis.

## Contas Supabase
- Para conversas, execute `supabase/messages.sql` depois de `schema.sql` e `friends.sql`. O banco permite criar uma sala apenas entre amigos aceitos; as mensagens são AES-256-GCM cifradas no aparelho e o servidor armazena somente o texto cifrado e metadados (participantes e horário). O app carrega até 200 mensagens e atualiza a conversa a cada cinco segundos enquanto ela está aberta.
- Cada participante pode cifrar sua cópia da chave de conversa com uma senha de recuperação independente (mínimo 16 caracteres). O Supabase armazena somente o invólucro cifrado; nunca salva a senha. Crie uma senha forte que você consiga guardar. Se esquecer essa senha e perder a chave original, o histórico não poderá ser decifrado.
- No painel do projeto, execute `supabase/schema.sql` no SQL Editor e habilite autenticação por e-mail. A URL e a chave publicável do projeto estão em `supabase-client.js`; nunca coloque a chave `secret` ou `service_role` no aplicativo.
- Em seguida, execute `supabase/friends.sql` no SQL Editor para habilitar pedidos e amizades. Apenas os participantes podem ver seus pedidos e amizades; apenas quem recebeu o pedido pode aceitá-lo. O modal lista até 100 pedidos e amizades.
- Em **Conta**, crie a conta e confirme o e-mail caso o projeto exija confirmação. Entre e salve o apelido em **Perfil**: a unicidade é garantida pelo banco somente para contas conectadas.
- A sessão é mantida apenas em memória. Ao fechar, recarregar ou expirar, entre novamente. Para usar mensagens em outro aparelho, entre com a mesma conta e informe a chave forte compartilhada com o amigo ou restaure sua cópia usando a senha de recuperação criada por você. A chave de conversa é guardada no Supabase somente cifrada com essa senha, que nunca é enviada ao servidor; se perder a chave e a senha, as mensagens não podem ser recuperadas.

## Acesso ao Painel ADM
- O botão ADM fica oculto até entrar na conta Supabase autorizada. A senha ADM local antiga foi removida; não coloque senhas no HTML, JavaScript ou backups do app.
- Depois de criar a conta proprietária no Supabase, execute `supabase/admin.sql` no SQL Editor. Em seguida, execute nesse mesmo editor o `insert` comentado no final do arquivo, substituindo `OWNER_SUPABASE_EMAIL` pelo e-mail da sua conta Auth. Não compartilhe esse e-mail ou credenciais no app/repositório.
- A tabela não permite que usuários do app concedam nem removam acesso; somente uma operação administrativa no banco pode alterar os titulares. Se a conta não tiver a linha de autorização, o botão e o painel permanecem bloqueados.
- O painel edita configurações locais deste dispositivo. O VIP local não substitui a confirmação de VIP na tabela `zapnick_vip_memberships`.

## Confirmação manual do VIP
- Execute `supabase/vip.sql` no SQL Editor antes de consultar o VIP de uma conta. A tabela é acessível para leitura somente pelo titular; usuários comuns não podem alterar seus próprios registros.
- Após conferir o pagamento, um administrador do banco pode executar o comando abaixo, substituindo `apelido_aqui` pelo apelido confirmado do titular. Não envie credenciais ou comprovantes pelo aplicativo.
  ```sql
  insert into public.zapnick_vip_memberships (user_id)
  select id from public.zapnick_profiles where nickname = 'apelido_aqui'
  on conflict (user_id) do nothing;
  ```
- Confirme que o comando encontrou uma conta. Para revogar, um administrador pode excluir a linha da tabela. A autorização LiveKit requer que a migração VIP e a função estejam implantadas.

# ⚡ ZapNick v12.1 NEXUS

SuperApp offline-first e PWA para **Web (GitHub Pages)** e **APK Android**. A publicação na Play Store fica para depois.

## Recursos
- **Modos de uso:** SuperApp Completo, **Launcher Idoso** (botões grandes, Remédios, Pressão e Anti-Golpe) e **Modo Kids**.
- **Dados:** publicações e gravações ficam no dispositivo. Contas conectadas podem registrar apelidos únicos, enviar pedidos de amizade e conversar após configurar o Supabase.
- **Produtividade:** CadernoZ (**TextoPro** + **FolhaCalc** com exportação `.txt`/`.csv`) e Calculadora com atalho de PIN.
- **Acesso:** compra vitalícia única de R$ 29,90 via Pix ou dinheiro, com confirmação manual. SOS, saúde e segurança continuam gratuitos.
- **Comunicação:** lives por convite e chamadas de áudio/videochamadas para contas com acesso confirmado; chamadas e lives ficam bloqueadas no Modo Kids.
- **Empresas:** contas com acesso confirmado podem enviar divulgações sem cobrança adicional. Elas só aparecem depois de aprovadas pelo ADM.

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
- A implementação permite chamadas de áudio/vídeo e lives para contas com acesso vitalício confirmado no servidor. O anfitrião compartilha o código aleatório com os convidados. O Modo Kids bloqueia chamadas e lives.
- O acesso a mídia usa transporte criptografado LiveKit, mas não é criptografia ponta a ponta: o provedor LiveKit pode processar mídia. Não transmita conteúdo que exija sigilo ponta a ponta.
- A função `supabase/functions/livekit-token` valida a sessão e a associação de acesso no Supabase antes de liberar mídia, com permissões limitadas por tipo de sala. Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET` como segredos do projeto. Nunca coloque `LIVEKIT_API_SECRET` no frontend, neste repositório ou no chat.
- Depois de executar `supabase/vip.sql`, implante a função com `supabase functions deploy livekit-token`. O ambiente das Edge Functions também precisa ter `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`; o último nunca deve ser exposto ao aplicativo. Se configurar segredos manualmente, use o painel Supabase ou a CLI autenticada.
- O anfitrião de uma live copia e compartilha o código da sala. Para uma chamada, o iniciador compartilha o código exibido e a outra pessoa escolhe **Entrar em chamada**. Use apenas códigos recebidos diretamente; eles funcionam como convites.
- São necessários internet, acesso ao Supabase e ao servidor LiveKit, além do carregamento do SDK pelo navegador. Para testar, use duas contas diferentes com acesso confirmado em dois aparelhos; permita microfone e, para vídeo, câmera. Se o som não começar, toque em **Ativar som**. As lives não possuem lista pública: os espectadores entram com o código.
- O APK também depende de permissões de câmera e microfone nas configurações do Android. Uma chamada real deve ser testada no navegador e no APK instalado antes de oferecer o recurso; a configuração do servidor e as permissões do aparelho não são verificadas pelos testes locais.
- Execute novamente `supabase/schema.sql` no SQL Editor para restringir a gravação dos perfis aos campos `id` e `nickname`. Isso atualiza as permissões existentes sem apagar os perfis.

## Contas Supabase
- Para conversas, execute `supabase/messages.sql` depois de `schema.sql` e `friends.sql`. O banco permite criar uma sala apenas entre amigos aceitos; as mensagens são AES-256-GCM cifradas no aparelho e o servidor armazena somente o texto cifrado e metadados (participantes e horário). O app carrega até 200 mensagens e atualiza a conversa a cada cinco segundos enquanto ela está aberta.
- Em conversas entre amigos, o botão 📎 envia arquivos, fotos, vídeos e áudios de até **1 MB por arquivo**, depois de configurar a chave compartilhada. O nome e o conteúdo do arquivo são cifrados junto à mensagem. Salas locais não enviam arquivos a outras pessoas; arquivos maiores ainda não são aceitos.
- Cada participante pode cifrar sua cópia da chave de conversa com uma senha de recuperação independente (mínimo 16 caracteres). O Supabase armazena somente o invólucro cifrado; nunca salva a senha. Crie uma senha forte que você consiga guardar. Se esquecer essa senha e perder a chave original, o histórico não poderá ser decifrado.
- No painel do projeto, execute `supabase/schema.sql` no SQL Editor e habilite autenticação por e-mail. A URL e a chave publicável do projeto estão em `supabase-client.js`; nunca coloque a chave `secret` ou `service_role` no aplicativo.
- Em seguida, execute `supabase/friends.sql` no SQL Editor para habilitar pedidos e amizades. Apenas os participantes podem ver seus pedidos e amizades; apenas quem recebeu o pedido pode aceitá-lo. O modal lista até 100 pedidos e amizades.
- Em **Conta**, crie a conta e confirme o e-mail caso o projeto exija confirmação. Entre e salve o apelido em **Perfil**: a unicidade é garantida pelo banco somente para contas conectadas.
- A sessão é mantida apenas em memória. Ao fechar, recarregar ou expirar, entre novamente. Para usar mensagens em outro aparelho, entre com a mesma conta e informe a chave forte compartilhada com o amigo ou restaure sua cópia usando a senha de recuperação criada por você. A chave de conversa é guardada no Supabase somente cifrada com essa senha, que nunca é enviada ao servidor; se perder a chave e a senha, as mensagens não podem ser recuperadas.

## Acesso ao Painel ADM
- O botão ADM fica oculto até entrar na conta Supabase autorizada. A senha ADM local antiga foi removida; não coloque senhas no HTML, JavaScript ou backups do app.
- Depois de criar a conta proprietária no Supabase, execute `supabase/admin.sql` no SQL Editor. Em seguida, execute nesse mesmo editor o `insert` comentado no final do arquivo, substituindo `OWNER_SUPABASE_EMAIL` pelo e-mail da sua conta Auth. Não compartilhe esse e-mail ou credenciais no app/repositório.
- A tabela não permite que usuários do app concedam nem removam acesso; somente uma operação administrativa no banco pode alterar os titulares. Se a conta não tiver a linha de autorização, o botão e o painel permanecem bloqueados.
- O painel permite configurar a chave Pix e as instruções para pagamento em dinheiro para todos os usuários. A chave Pix é pública; não coloque credenciais bancárias ou segredos nesse campo.

## Pagamentos manuais e acesso
- No SQL Editor, execute `supabase/schema.sql`, `supabase/vip.sql`, `supabase/admin.sql` e, por último, `supabase/manual-payments.sql`. Em `admin.sql`, autorize a conta proprietária conforme as instruções do arquivo.
- Entre no app com a conta ADM e configure a chave Pix e as instruções para combinar pagamento em dinheiro. Pessoas usuárias devem criar/entrar em uma conta, escolher Pix ou dinheiro e enviar um contato para confirmação. Para menores de 13 anos, a conta deve ser criada ou acompanhada por um responsável.
- O pedido não libera acesso automaticamente. Confira o recebimento fora do app e confirme o pedido no Painel ADM. A confirmação grava o acesso vitalício na conta; a aplicação limpa o contato do pedido ao revisá-lo.
- A idade exata não é enviada ao servidor: o app guarda localmente apenas a faixa escolhida (até 12, 13–59 ou 60+) para adaptar a interface. O SOS e a área Saúde permanecem gratuitos.
- Este fluxo recebe pagamentos manualmente e não integra faturamento nem publicação na Play Store.

## Divulgação de empresas
- Depois de `schema.sql`, `vip.sql` e `admin.sql`, execute `supabase/business-ads.sql` no SQL Editor. A aba **Empresas** exige conta com acesso vitalício; não há cobrança adicional pela divulgação.
- A pessoa informa nome, descrição, contato comercial público e, opcionalmente, um site HTTPS. O pedido fica pendente até o ADM aprovar no painel. O titular pode acompanhar ou remover sua divulgação. O ADM também pode cadastrar divulgações para empresas e remover publicações, mesmo sem uma compra na sua conta.
- A aprovação é apenas moderação manual, não uma garantia de segurança ou idoneidade. Antes de negociar, os usuários devem verificar a empresa e o link por conta própria.

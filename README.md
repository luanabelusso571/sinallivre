# ⚡ ZapNick v12.1 NEXUS

SuperApp offline-first e PWA para **Web (GitHub Pages)** e **APK Android**. A publicação na Play Store fica para depois.

> **Aviso:** a chave usada nas mensagens é derivada de informação incluída no aplicativo e não fornece sigilo ponta a ponta. Não envie dados sensíveis. As descrições de lives e outras funções abaixo também podem não corresponder à interface atual.

## Recursos
- **Modos de uso:** SuperApp Completo, **Launcher Idoso** (botões grandes, Remédios, Pressão e Anti-Golpe) e **Modo Kids**.
- **Dados:** publicações e gravações ficam no dispositivo. Contas conectadas podem registrar apelidos únicos, enviar pedidos de amizade e conversar após configurar o Supabase.
- **Produtividade:** CadernoZ (**TextoPro** + **FolhaCalc** com exportação `.txt`/`.csv`) e Calculadora com atalho de PIN.
- **Planejamento:** projetos locais para empresas e equipes públicas, com tarefas, prazo, prioridade, despesas estimadas, limite e saldo. Os valores são apenas estimativas: não é um sistema oficial, contábil ou de contratação pública.
- **Acesso:** Grátis inclui mensagens privadas, chamadas de voz privadas e doações voluntárias. Grupos, comunidades interativas, publicações, comentários, videochamadas e lives em chats exigem VIP ativo. VIP Lite remove anúncios, mas não libera recursos VIP. Planos VIP (1/3/6/12/24 meses: R$ 19,90 / 53,90 / 99,90 / 179,90 / 299,90) e vitalício (R$ 399,90) são pagos via Mercado Pago, sem cobrança recorrente; exige `supabase/vip-pacotes.sql`.
- **Anúncios:** Monetag MultiTag é carregado no site para contas grátis; não carrega para VIP, VIP Lite, ADM, nem no ambiente `/test/`. O APK não injeta a tag web da Monetag. Confira no painel Monetag se o domínio e a zona cadastrados correspondem ao script configurado.
- **Lives:** chats privados e grupos VIP podem iniciar lives e videochamadas criptografadas via LiveKit. A página Lives também mantém links públicos de terceiros; esses links não são uma transmissão privada do ZapNick.
- **Perto / LoRa:** conversa direta na mesma rede Wi‑Fi ou ponto de acesso é VIP; LoRa exige placa ESP32 (`firmware/`), Chrome com Web Bluetooth e rádio regularizado.
- **Comunicação:** chats e chamadas dependem do Supabase e do LiveKit. Mensagens de grupos sociais VIP são criptografadas no aparelho; mensagens privadas ainda não têm E2EE real. O código de convite da mídia deve ser compartilhado fora do chat por um canal seguro. O rádio permanece bloqueado.
- **Empresas:** contas com acesso confirmado podem enviar divulgações sem cobrança adicional. Elas só aparecem depois de aprovadas pelo ADM.
- **Mural de lives:** lista pública de links HTTPS para transmissões em outras plataformas; contas conectadas podem publicar e remover suas próprias divulgações.

## Links
- Publicação: GitHub Pages pela branch `main`.
- Política de Privacidade: `./privacidade.html`
- Builds Android: aba **Releases** do repositório.

## Mural de lives externas
- Execute `supabase/live-wall.sql` no SQL Editor do projeto antes de publicar o app. Depois, publique as alterações do site e gere um novo APK. A tabela é independente dos esquemas antigos de conversas.
- Na página **Lives** (VIP), são listadas as 50 divulgações mais recentes. Para publicar ou remover seu próprio link, entre na conta. O título, o link, a data e o identificador da conta são públicos; não inclua informações privadas.
- Os links abrem em plataformas externas. O mural não confirma que a transmissão está ao vivo e não tem aprovação ou moderação automática: verifique os links e mantenha supervisão antes de disponibilizá-lo. O mural não cria transmissões dentro do ZapNick.

## Comunidades, grupos e doações
- Execute `supabase/social.sql` depois de `supabase/schema.sql`, `supabase/admin.sql` e `supabase/vip-pacotes.sql`. O script cria comunidades de Amizade, Mentes Brilhantes, Autismo e Neurodiversidade, Alienígenas e Vida Extraterrestre, Hiperfocos e outras, além dos respectivos grupos interativos. No plano grátis esses recursos ficam bloqueados; VIP ativo pode ler, publicar, comentar e entrar/criar grupos.
- Cada conta tem uma única identidade mestra E2EE, criada automaticamente no primeiro login VIP. O app guarda no Supabase apenas a chave pública e um backup privado cifrado com a senha da conta; não há chaves de grupo para copiar ou administrar. Cada mensagem usa uma chave temporária, distribuída automaticamente aos membros atuais. Quem entra depois não consegue abrir o histórico anterior. A senha da conta é necessária para restaurar a identidade em outro aparelho; redefini-la sem a senha antiga pode tornar o histórico E2EE irrecuperável. Não há verificação de identidade por impressão digital nem sigilo futuro; o servidor ainda vê metadados de grupo. Publicações e comentários das comunidades não são E2EE.
- A comunidade Namoro 18+ só aparece fora do Modo Kids após uma autodeclaração de maioridade. Isso não verifica a idade real e não substitui moderação ou supervisão.
- Para doações Pix, execute `supabase/manual-payments.sql` e configure a chave no painel ADM. A doação é voluntária e não ativa nem altera planos. O app não mostra chave até que ela seja configurada.

## Chat protegido separado
- O botão **Abrir Element** leva ao cliente oficial de terceiros em `https://app.element.io/`, em uma origem separada dos scripts de anúncios. Ele usa contas Matrix, não a conta Supabase. As conversas antigas não são migradas automaticamente.
- Crie uma conta Matrix em um servidor disponível e escolha conversas privadas com criptografia ponta a ponta. Verifique a identidade dos contatos e guarde a chave de recuperação oferecida pelo Element: sem ela ou outro aparelho verificado, a recuperação pode não ser possível. O servidor recebe metadados; sua política e disponibilidade são independentes do ZapNick.
- Para hospedar uma cópia separada, crie um projeto Cloudflare Pages conectado a este repositório, com o comando de build `sh scripts/build-secure-chat.sh` e o diretório de saída `secure-chat-dist`. Adicione `chat.zapnick.com.br` em **Custom domains** no Pages e, na Hostinger, crie o CNAME indicado pelo Cloudflare para o subdomínio `chat`. Aguarde o HTTPS ficar ativo e confirme o funcionamento antes de trocar o link do botão.
- O build obtém o Element Web 1.12.38 oficial e confere seu SHA-256 antes de extrair. A versão deve ser atualizada e seus avisos de segurança revisados periodicamente; não há atualização automática. O código-fonte e a licença estão identificados na página `/source.html` e na tela de entrada do chat.
- Alguns servidores podem exigir CAPTCHA ou outros serviços para criar contas. Se necessário, escolha outro servidor Matrix no Element.

## Instalação e limitações
- Android: use a opção de instalação do navegador ou o APK disponível nas Releases. O APK abre os arquivos incluídos nele, sem depender do domínio do site na inicialização; funções conectadas ainda precisam de internet. Como o armazenamento local do APK usa uma origem diferente da versão que carregava o site, dados salvos somente no aparelho não aparecem automaticamente: se a versão anterior ainda abrir, exporte um backup antes de atualizar e importe-o na nova versão. Atualizações do APK precisam ser instaladas novamente.
- Para gerar uma versão instalável como atualização, configure os segredos `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` e `KEY_ALIAS` no GitHub Actions e mantenha a mesma chave de assinatura das versões anteriores. Se a senha da chave for diferente da senha do arquivo, configure também `KEY_PASSWORD`. O fluxo falha sem esses segredos em vez de gerar uma chave temporária.
- O fluxo Android também prepara um arquivo `.aab` assinado para testes no Google Play. Isso não publica o app nem o torna pronto para aprovação: antes de enviar às lojas é necessário integrar e verificar os pagamentos digitais das respectivas lojas, adequar os recursos e testar os aplicativos. O site continua usando Mercado Pago.
- iPhone/iPad: no Safari, use Compartilhar → Adicionar à Tela de Início. No Mac, use Safari → Arquivo → Adicionar ao Dock.
- Microsoft Store: a versão Windows pode ser empacotada como PWA/MSIX pelo [PWABuilder](https://www.pwabuilder.com/) após reservar o nome no [Partner Center](https://partner.microsoft.com/dashboard/). A conta de desenvolvedor, os identificadores do pacote, a revisão dos requisitos da loja e os testes no Windows ainda são necessários; o pacote não é criado automaticamente.
- O GitHub Pages hospeda arquivos estáticos; contas e conversas online dependem do Supabase. Salas e contatos locais ficam apenas no aparelho e não enviam mensagens a outras pessoas.
- Em **Estúdio → Planejamento**, crie até 20 projetos com até 100 tarefas e 100 despesas em cada um. Esses dados ficam sem criptografia no armazenamento local, não sincronizam e são incluídos nos backups locais. Não registre informações sigilosas; limpar os dados do aplicativo apaga os projetos. O saldo compara o limite com despesas planejadas, não acompanha pagamentos reais.
- A função SOS pode abrir o WhatsApp para que o usuário envie uma mensagem; não envia automaticamente um alerta nem substitui serviços de emergência.

## Chamadas, lives e LiveKit
- O app tem chamadas de voz privadas gratuitas; videochamadas e lives privadas ou em grupo exigem conta VIP ativa. Chamadas de voz em grupos também exigem VIP. No Modo Kids, chamadas e lives permanecem bloqueadas.
- A mídia usa E2EE do SDK LiveKit com chave aleatória que não é enviada ao servidor de tokens. As mensagens atuais não protegem o segredo do convite: não o envie pelo chat, mural ou canal público; compartilhe-o por um canal seguro. Quem possuir o convite completo pode entrar e decifrar a mídia. Não há verificação automática de identidade nem sigilo futuro.
- Antes de ativar chamadas, publique `supabase/functions/livekit-token` no Supabase, deixe **Verify JWT** desligado e configure `LIVEKIT_URL`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET` como segredos no Supabase. A função verifica o VIP no servidor e libera somente áudio para chamadas privadas grátis. Sem essas credenciais, a interface mostrará que o serviço não está configurado.
- Em **Chats → Perto**, há uma opção experimental para dois aparelhos trocarem mensagens e, fora do Modo Kids, áudio diretamente pela mesma rede local ou ponto de acesso, sem servidor de sinalização ou de retransmissão. Ela ainda precisa ser testada entre aparelhos reais. Cada pessoa deve abrir o app previamente carregado em um navegador compatível, conectar-se à mesma rede e trocar convite e resposta por um canal confiável, como pessoalmente ou por um compartilhamento disponível no aparelho. O WebRTC cifra o tráfego, mas não confirma a identidade automaticamente; os textos de conexão podem revelar endereços de rede. Redes com isolamento de clientes, navegadores ou aparelhos incompatíveis podem impedir a conexão. As mensagens dessa sessão não são guardadas.
- Essa opção não implementa transmissão Bluetooth direta nem cria uma rede Wi‑Fi Direct ou ponto de acesso: essas conexões devem ser configuradas pelo sistema do aparelho, e só funcionarão se permitirem comunicação IP entre os participantes. Bluetooth pode aparecer no compartilhamento do sistema para trocar o convite, mas isso depende do aparelho e não garante o transporte da conversa.
- A nova função `supabase/functions/livekit-token` exige o marcador do cliente atualizado; clientes antigos são recusados. Esse marcador não comprova criptografia de um cliente modificado, portanto cada participante deve usar um cliente confiável e atualizado. A função ainda precisa ser implantada no Supabase; versões publicadas anteriormente continuam em vigor até a implantação. Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET` somente como segredos do projeto. Nunca coloque segredos no frontend, no repositório ou no chat.
- O fluxo de publicação prepara o SDK e o worker oficiais LiveKit. Para testar localmente, execute `npm ci --ignore-scripts` e `npm run prepare-livekit` antes de abrir o app por um servidor HTTP local. Ainda são necessários testes com contas e aparelhos reais, inclusive no APK. Sinalização, participantes e horários continuam visíveis aos servidores.
- Execute novamente `supabase/schema.sql` no SQL Editor para restringir a gravação dos perfis aos campos `id` e `nickname`. Isso atualiza as permissões existentes sem apagar os perfis.

## Contas Supabase
- A interface atual usa tabelas como `direct_messages`, `friendships` e `profiles`; os scripts SQL versionados usam nomes diferentes. Não execute esses scripts como uma atualização do banco existente sem antes verificar a compatibilidade. A configuração remota e as permissões ainda precisam ser verificadas.
- Conversas online carregam as 200 mensagens mais recentes e são atualizadas a cada cinco segundos enquanto abertas. Arquivos de até **1 MB** são disponíveis para VIP. Salas e contatos locais não enviam conteúdo a outras pessoas.
- A interface atual não oferece troca de chaves, verificação de identidade ou recuperação de chave de conversa. O uso de AES com uma chave derivada de informações públicas não protege as mensagens contra quem tenha acesso aos dados armazenados.
- Grupos sincronizados dependem da configuração do servidor. Não há processos de moderação, denúncia ou bloqueio suficientes para disponibilizá-los como espaços seguros.
- No painel do projeto, execute `supabase/schema.sql` no SQL Editor e habilite autenticação por e-mail. A URL e a chave publicável do projeto estão em `supabase-client.js`; nunca coloque a chave `secret` ou `service_role` no aplicativo.
- Em seguida, execute `supabase/friends.sql` no SQL Editor para habilitar pedidos e amizades. Apenas os participantes podem ver seus pedidos e amizades; apenas quem recebeu o pedido pode aceitá-lo. O modal lista até 100 pedidos e amizades. A pessoa convidada precisa abrir **Adicionar pessoa** para ver o pedido e aceitá-lo; só então aparece como amizade.
- Em **Chats**, entre na conta, toque em **Adicionar pessoa**, digite o apelido registrado da outra conta e envie o pedido. Depois que ela aceitar, abra a conversa na lista de amizades.
- Em **Conta**, crie a conta e confirme o e-mail caso o projeto exija confirmação. O link mais recente deve ser aberto antes de entrar; confira Spam/Lixo eletrônico e use **Reenviar confirmação** se necessário. No Supabase, configure `https://luanabelusso571.github.io/sinallivre/` como **Site URL** e em **Redirect URLs** (Authentication → URL Configuration). Depois da confirmação, volte ao app, entre e salve o apelido em **Perfil**: a unicidade é garantida pelo banco somente para contas conectadas.
- O apelido é normalizado para letras minúsculas, números e `_` (3 a 20 caracteres) e só fica reservado depois de confirmado pelo servidor na conta. Um nome usado apenas localmente, ou antes da confirmação do e-mail, não é uma reserva global. Se o apelido estiver ocupado, escolha outro. Ao atualizar o esquema, apelidos inválidos ou duplicados, ou um índice de unicidade incompatível, impedem a migração; corrija os conflitos no banco antes de executá-la novamente, sem apagar contas.
- A sessão atual é guardada no armazenamento local do navegador ou aplicativo. Mensagens online dependem da conta e da configuração do servidor; não há recuperação de chaves de conversa na interface atual.

## Acesso ao Painel ADM
- O botão ADM fica oculto até entrar na conta Supabase autorizada. A senha ADM local antiga foi removida; não coloque senhas no HTML, JavaScript ou backups do app.
- Depois de criar a conta proprietária no Supabase, execute `supabase/admin.sql` no SQL Editor. Em **Authentication → Users**, encontre o ID da sua conta e use-o no comando abaixo, substituindo o texto indicado. Confirme que é a sua conta antes de executar.
  ```sql
  insert into public.zapnick_admins (user_id)
  values ('SUBSTITUA-PELO-ID-DA-SUA-CONTA')
  on conflict do nothing;
  ```
- Defina ou altere a senha diretamente no Supabase Auth; não coloque senhas no código, repositório, SQL ou chat. O apelido `@lulu` sozinho não concede acesso.
- A tabela não permite que usuários do app concedam nem removam acesso; somente uma operação administrativa no banco pode alterar os titulares. Se a conta não tiver a linha de autorização, o botão e o painel permanecem bloqueados.

## Pagamentos e acesso
- No SQL Editor, execute `supabase/vip-pacotes.sql`. Publique a função `supabase/functions/mercadopago` com "Verify JWT" desligado e salve o segredo `MP_ACCESS_TOKEN` no Supabase, nunca no cliente.
- Na aplicação do Mercado Pago, configure Webhooks de teste e produção com a URL HTTPS da função `mercadopago` e selecione o evento **Order (Mercado Pago)**. O retorno do checkout não libera acesso: a função consulta a order na API e só libera quando estiver creditada e integralmente paga. Avisos de pagamentos anteriores via Preferences continuam sendo processados.
- Checkout Pro com Orders solicita o e-mail do pagador. Teste o fluxo completo com credenciais e compradores de teste em um projeto Supabase separado, para não liberar planos reais por pagamentos simulados, antes de ativar a produção. O acesso é liberado automaticamente após a aprovação; reembolsos não o revogam sozinhos. Para menores de 13 anos, a conta deve ser criada ou acompanhada por um responsável.
- Quando a configuração pública de teste estiver definida nas variáveis `SUPABASE_TEST_URL` e `SUPABASE_TEST_ANON_KEY` do GitHub, o workflow publica `/test/`, isolado do banco e da sessão de produção e sem anúncios. No projeto Supabase de teste, desative a confirmação de e-mail em Auth, execute `supabase/vip-pacotes.sql`, publique a função com o segredo `MP_ACCESS_TOKEN` de teste e configure o webhook de teste para `/functions/v1/mercadopago`.
- A idade exata não é enviada ao servidor: o app guarda localmente apenas a faixa escolhida (até 12, 13–59 ou 60+) para adaptar a interface. Mensagens privadas, chamadas de voz privadas e doações permanecem disponíveis no plano grátis. As restrições do Modo Kids são apenas na interface e não substituem supervisão.
- Este fluxo não integra publicação na Play Store.

## Divulgação de empresas
- Depois de `schema.sql`, `vip.sql` e `admin.sql`, execute `supabase/business-ads.sql` no SQL Editor. A aba **Empresas** exige conta com acesso vitalício; não há cobrança adicional pela divulgação.
- A pessoa informa nome, descrição, contato comercial público e, opcionalmente, um site HTTPS. O pedido fica pendente até o ADM aprovar no painel. O titular pode acompanhar ou remover sua divulgação. O ADM também pode cadastrar divulgações para empresas e remover publicações, mesmo sem uma compra na sua conta.
- A aprovação é apenas moderação manual, não uma garantia de segurança ou idoneidade. Antes de negociar, os usuários devem verificar a empresa e o link por conta própria.

## Rádio experimental e diário do céu
- A aba **Rádio** permanece bloqueada porque a integração experimental ainda não protege mensagens ponta a ponta. Uma implementação futura requer placas e rádios compatíveis nas duas pontas e Web Bluetooth no navegador ou APK. Isso não transforma o receptor FM do celular em transmissor de mensagens.
- O firmware é um exemplo para ESP32 e rádio SX127x compatível com a biblioteca `LoRa.h`, com pinos e frequência que precisam ser conferidos para a placa. A transmissão vem desativada (`ZAPNICK_RF_AUTHORIZED` igual a `0`): antes de alterá-la, confirme configuração, frequência, potência, licenças e demais regras onde for operar. O valor de exemplo de 915 MHz não autoriza operação em qualquer país. Não há compatibilidade ou alcance garantidos sem testes reais.
- O firmware experimental existente transmite **sem criptografia ponta a ponta** e sem confirmação de entrega; mantenha a transmissão desativada. Ele não protege dados sensíveis e precisa de uma solução de segurança própria testada em placas reais antes de ser habilitado.
- A aba **Céu** é um diário manual salvo apenas neste aparelho, limitado aos 40 registros mais recentes. Ele não detecta objetos, não identifica a origem de observações e não usa tecnologia de detecção da NASA. Apagar os dados locais também apaga o diário.

/* ==========================================================================
   ZapNick v8.2.0 All-in-One Module
   Idioma Automático do Celular (PT/EN/ES/IT/DE/FR) • Master ADM (@lulu)
   Criador de @Nickname • Force Update • Regras de Convivência e Conduta
   ========================================================================== */
(function () {
  "use strict";

  if (window.__ZN_ALL_V82_LOADED) return;
  window.__ZN_ALL_V82_LOADED = true;

  const OWNER_NICK = "lulu";
  const OWNER_NAME = "@luanabelusso";
  const OWNER_ALIASES = ["lulu", "luanabelusso"];

  const ADMIN_KEY = "zapnick_admin_on";
  const CREATED_KEY = "zapnick_nick_created_v1";
  const CONDUCT_KEY = "zapnick_conduct_ok_v1";
  const VER_CODE_KEY = "zapnick_last_ver_code";
  const DEVICE_ID_KEY = "zapnick_device_id_v1";
  const SESSION_ID_KEY = "zapnick_session_id_v1";

  const $ = (id) => document.getElementById(id);

  window.ZAPNICK_MASTER_ADMIN = {
    nick: OWNER_NICK,
    nome: OWNER_NAME,
    aliases: OWNER_ALIASES
  };

  /* ------------------------------------------------------------------------
     1. IDIOMA AUTOMÁTICO CONFORME O CELULAR (i18n)
     ------------------------------------------------------------------------ */
  const DICT = {
    pt: {
      tab_feed: "Feed", tab_chats: "Chats", tab_games: "Jogos", tab_vip: "VIP/LoRa", tab_profile: "Perfil",
      net_off: "📵 Sem internet — Modo Offline, 5 Jogos e Sem Chip ativos",
      upd_txt: "🚀 Nova versão disponível!", upd_btn: "Atualizar",
      kids_txt: "🧒 Modo Kids ativo — anúncios, GPS e grupos adultos bloqueados",
      ph_post: "No que você está pensando? Compartilhe no feed...",
      btn_photo: "📷 Foto", btn_story: "✨ Story", btn_conduct: "⚖️ Conduta", btn_post: "Postar",
      btn_add_story: "+ Seu Story", btn_install: "📲 Instalar",
      ph_search: "🔎 Buscar @apelido online, número ou grupo...",
      ph_name: "Nome", ph_nick: "@apelido", ph_phone: "📱 Número de telefone (opcional)",
      ph_gname: "Nome do grupo fechado...", ph_gcode: "Código (ex.: A7K9P2)",
      ph_chat: "Mensagem criptografada...",
      btn_open: "Abrir", btn_join: "Entrar", btn_new_pub: "+ Criar Público", btn_rules_short: "⚖️ Regras",
      ph_your_name: "Seu nome", ph_your_nick: "@seu_apelido (obrigatório)", ph_bio: "Sua bio...",
      lbl_show_phone: "Mostrar meu número no perfil (se preenchido)",
      btn_save_pr: "Salvar Perfil", btn_connect: "Conectar", btn_offline: "Modo Offline",
      btn_rules_full: "⚖️ Regras e Conduta", btn_privacy: "🔒 Privacidade",
      btn_only_dev: "📲 Só Este Aparelho", btn_backup: "⬇ Backup", btn_restore: "⬆ Restaurar",
      btn_nick_open: "✨ Criar / Trocar @Nickname",
      g_mem: "🧠 Memória", g_velha: "❌⭕ Velha", g_snake: "🐍 Cobrinha", g_quiz: "❓ Quiz", g_draw: "🎨 Lousa",
      nk_title: "Criar seu Nickname", nk_sub: "Escolha seu @apelido único no ZapNick",
      nk_ph_name: "Seu nome de exibição", nk_ph_nick: "crie_seu_nickname",
      nk_hint: "Use letras, números ou _ (3 a 20 caracteres).",
      nk_short: "Use pelo menos 3 caracteres.", nk_check: "⏳ Verificando disponibilidade...",
      nk_ok: "🟢 @{n} está disponível!", nk_ready: "🟢 @{n} pronto para usar!",
      nk_taken: "🔴 @{n} já está em uso. Escolha outro.",
      nk_show_tel: "Mostrar número no perfil (opcional)", nk_save: "✅ Salvar meu @Nickname",
      nk_saved: "✅ Nickname @{n} salvo com sucesso!",
      adm_on: "👑 Master ADM ativada: @luanabelusso (@lulu)",
      cd_title: "⚖️ Regras de Convivência e Conduta",
      cd_intro: "Para manter o ZapNick seguro e acolhedor, todos os usuários concordam em seguir estas diretrizes:",
      cd_r1: "1. Respeito em primeiro lugar: são proibidos insultos, bullying, assédio, ameaças ou discurso de ódio.",
      cd_r2: "2. Privacidade: nunca publique telefone, endereço ou fotos de terceiros sem permissão. O número é opcional.",
      cd_r3: "3. Sem conteúdo ilegal ou golpes: proibidos spam, links maliciosos, fraudes ou material ilícito.",
      cd_r4: "4. Proteção de menores: tolerância zero para abuso. Salas adultas são +18 e bloqueadas no Modo Kids.",
      cd_r5: "5. Identidade: não use apelidos para se passar pela Administração ou enganar usuários.",
      cd_r6: "6. Moderação: a Administração pode remover posts, limpar chats ou banir contas que violem estas regras.",
      cd_accept: "✅ Li e Concordo", cd_accepted: "⚖️ Regras de convivência aceitas!",
      cd_status_ok: "✅ Você concordou com as regras em {d}",
      cd_status_wait: "Ao continuar usando o ZapNick, você concorda com estas regras."
    },
    en: {
      tab_feed: "Feed", tab_chats: "Chats", tab_games: "Games", tab_vip: "VIP/LoRa", tab_profile: "Profile",
      net_off: "📵 Offline — Offline Mode, 5 Games and No-SIM tools active",
      upd_txt: "🚀 New version available!", upd_btn: "Update",
      kids_txt: "🧒 Kids Mode active — ads, GPS and adult groups blocked",
      ph_post: "What's on your mind? Share to the feed...",
      btn_photo: "📷 Photo", btn_story: "✨ Story", btn_conduct: "⚖️ Rules", btn_post: "Post",
      btn_add_story: "+ Your Story", btn_install: "📲 Install",
      ph_search: "🔎 Search online @nickname, number or group...",
      ph_name: "Name", ph_nick: "@nickname", ph_phone: "📱 Phone number (optional)",
      ph_gname: "Private group name...", ph_gcode: "Code (e.g. A7K9P2)",
      ph_chat: "Encrypted message...",
      btn_open: "Open", btn_join: "Join", btn_new_pub: "+ New Public", btn_rules_short: "⚖️ Rules",
      ph_your_name: "Your name", ph_your_nick: "@your_nickname (required)", ph_bio: "Your bio...",
      lbl_show_phone: "Show my phone number on profile (if filled)",
      btn_save_pr: "Save Profile", btn_connect: "Connect", btn_offline: "Offline Mode",
      btn_rules_full: "⚖️ Community Rules", btn_privacy: "🔒 Privacy",
      btn_only_dev: "📲 Only This Device", btn_backup: "⬇ Backup", btn_restore: "⬆ Restore",
      btn_nick_open: "✨ Create / Change @Nickname",
      g_mem: "🧠 Memory", g_velha: "❌⭕ Tic-Tac-Toe", g_snake: "🐍 Snake", g_quiz: "❓ Quiz", g_draw: "🎨 Draw",
      nk_title: "Create your Nickname", nk_sub: "Choose your unique @nickname on ZapNick",
      nk_ph_name: "Display name", nk_ph_nick: "create_your_nickname",
      nk_hint: "Use letters, numbers or _ (3 to 20 chars).",
      nk_short: "Use at least 3 characters.", nk_check: "⏳ Checking availability...",
      nk_ok: "🟢 @{n} is available!", nk_ready: "🟢 @{n} ready to use!",
      nk_taken: "🔴 @{n} is already taken. Try another.",
      nk_show_tel: "Show phone on profile (optional)", nk_save: "✅ Save my @Nickname",
      nk_saved: "✅ Nickname @{n} saved!",
      adm_on: "👑 Master Admin active: @luanabelusso (@lulu)",
      cd_title: "⚖️ Community Guidelines & Conduct",
      cd_intro: "To keep ZapNick safe and welcoming, all users agree to follow these rules:",
      cd_r1: "1. Respect first: insults, bullying, harassment, threats or hate speech are strictly prohibited.",
      cd_r2: "2. Privacy: never share someone else's phone, address or photos without consent. Phone number is optional.",
      cd_r3: "3. No illegal content or scams: spam, phishing links, fraud or illicit material are banned.",
      cd_r4: "4. Child safety: zero tolerance for abuse. Adult rooms are 18+ only and blocked in Kids Mode.",
      cd_r5: "5. Identity: do not impersonate Administrators or other users.",
      cd_r6: "6. Moderation: Admins may remove posts, clear chats or permanently ban accounts violating these rules.",
      cd_accept: "✅ I Read & Agree", cd_accepted: "⚖️ Community rules accepted!",
      cd_status_ok: "✅ You agreed to the rules on {d}",
      cd_status_wait: "By continuing to use ZapNick, you agree to these rules."
    },
    es: {
      tab_feed: "Inicio", tab_chats: "Chats", tab_games: "Juegos", tab_vip: "VIP/LoRa", tab_profile: "Perfil",
      net_off: "📵 Sin internet — Modo Offline, 5 Juegos y Sin Chip activos",
      upd_txt: "🚀 ¡Nueva versión disponible!", upd_btn: "Actualizar",
      kids_txt: "🧒 Modo Kids activo — anuncios, GPS y grupos adultos bloqueados",
      ph_post: "¿Qué estás pensando? Comparte en el feed...",
      btn_photo: "📷 Foto", btn_story: "✨ Historia", btn_conduct: "⚖️ Normas", btn_post: "Publicar",
      btn_add_story: "+ Tu Historia", btn_install: "📲 Instalar",
      ph_search: "🔎 Buscar @apodo online, número o grupo...",
      ph_name: "Nombre", ph_nick: "@apodo", ph_phone: "📱 Número de teléfono (opcional)",
      ph_gname: "Nombre del grupo privado...", ph_gcode: "Código (ej.: A7K9P2)",
      ph_chat: "Mensaje cifrado...",
      btn_open: "Abrir", btn_join: "Entrar", btn_new_pub: "+ Crear Público", btn_rules_short: "⚖️ Normas",
      ph_your_name: "Tu nombre", ph_your_nick: "@tu_apodo (obligatorio)", ph_bio: "Tu biografía...",
      lbl_show_phone: "Mostrar mi número en el perfil (si está lleno)",
      btn_save_pr: "Guardar Perfil", btn_connect: "Conectar", btn_offline: "Modo Offline",
      btn_rules_full: "⚖️ Normas de Convivencia", btn_privacy: "🔒 Privacidad",
      btn_only_dev: "📲 Solo Este Equipo", btn_backup: "⬇ Respaldo", btn_restore: "⬆ Restaurar",
      btn_nick_open: "✨ Crear / Cambiar @Nickname",
      g_mem: "🧠 Memoria", g_velha: "❌⭕ Tres en Raya", g_snake: "🐍 Serpiente", g_quiz: "❓ Quiz", g_draw: "🎨 Pizarra",
      nk_title: "Crear tu Nickname", nk_sub: "Elige tu @apodo único en ZapNick",
      nk_ph_name: "Tu nombre visible", nk_ph_nick: "crea_tu_nickname",
      nk_hint: "Usa letras, números o _ (3 a 20 caracteres).",
      nk_short: "Usa al menos 3 caracteres.", nk_check: "⏳ Verificando disponibilidad...",
      nk_ok: "🟢 ¡@{n} está disponible!", nk_ready: "🟢 ¡@{n} listo para usar!",
      nk_taken: "🔴 @{n} ya está en uso. Elige otro.",
      nk_show_tel: "Mostrar número en el perfil (opcional)", nk_save: "✅ Guardar mi @Nickname",
      nk_saved: "✅ ¡Nickname @{n} guardado!",
      adm_on: "👑 Master ADM activada: @luanabelusso (@lulu)",
      cd_title: "⚖️ Normas de Convivencia y Conducta",
      cd_intro: "Para mantener ZapNick seguro y respetuoso, todos los usuarios aceptan estas normas:",
      cd_r1: "1. Respeto ante todo: prohibidos insultos, acoso, amenazas o discurso de odio.",
      cd_r2: "2. Privacidad: nunca publiques datos o fotos de terceros sin permiso. El teléfono es opcional.",
      cd_r3: "3. Sin contenido ilegal ni estafas: prohibidos spam, enlaces maliciosos o fraudes.",
      cd_r4: "4. Protección infantil: tolerancia cero al abuso. Salas adultas solo +18 y bloqueadas en Modo Kids.",
      cd_r5: "5. Identidad: no suplantes a la Administración ni a otros usuarios.",
      cd_r6: "6. Moderación: la Administración puede borrar mensajes o suspender cuentas que incumplan las normas.",
      cd_accept: "✅ Leí y Acepto", cd_accepted: "⚖️ ¡Normas aceptadas!",
      cd_status_ok: "✅ Aceptaste las normas el {d}",
      cd_status_wait: "Al continuar usando ZapNick, aceptas estas normas."
    },
    it: {
      tab_feed: "Feed", tab_chats: "Chat", tab_games: "Giochi", tab_vip: "VIP/LoRa", tab_profile: "Profilo",
      net_off: "📵 Offline — Modalità Offline, 5 Giochi e Senza SIM attivi",
      upd_txt: "🚀 Nuova versione disponibile!", upd_btn: "Aggiorna",
      kids_txt: "🧒 Modalità Kids attiva — annunci, GPS e gruppi adulti bloccati",
      ph_post: "A cosa stai pensando? Condividi nel feed...",
      btn_photo: "📷 Foto", btn_story: "✨ Storia", btn_conduct: "⚖️ Regole", btn_post: "Pubblica",
      btn_add_story: "+ La tua Storia", btn_install: "📲 Installa",
      ph_search: "🔎 Cerca @nickname online, numero o gruppo...",
      ph_name: "Nome", ph_nick: "@nickname", ph_phone: "📱 Numero di telefono (opzionale)",
      ph_gname: "Nome gruppo privato...", ph_gcode: "Codice (es.: A7K9P2)",
      ph_chat: "Messaggio crittografato...",
      btn_open: "Apri", btn_join: "Entra", btn_new_pub: "+ Crea Pubblico", btn_rules_short: "⚖️ Regole",
      ph_your_name: "Il tuo nome", ph_your_nick: "@tuo_nickname (obbligatorio)", ph_bio: "La tua bio...",
      lbl_show_phone: "Mostra il mio numero sul profilo (se inserito)",
      btn_save_pr: "Salva Profilo", btn_connect: "Connetti", btn_offline: "Modalità Offline",
      btn_rules_full: "⚖️ Regole di Condotta", btn_privacy: "🔒 Privacy",
      btn_only_dev: "📲 Solo Questo Dispositivo", btn_backup: "⬇ Backup", btn_restore: "⬆ Ripristina",
      btn_nick_open: "✨ Crea / Cambia @Nickname",
      g_mem: "🧠 Memoria", g_velha: "❌⭕ Tris", g_snake: "🐍 Snake", g_quiz: "❓ Quiz", g_draw: "🎨 Lavagna",
      nk_title: "Crea il tuo Nickname", nk_sub: "Scegli il tuo @nickname unico su ZapNick",
      nk_ph_name: "Nome visualizzato", nk_ph_nick: "crea_il_tuo_nickname",
      nk_hint: "Usa lettere, numeri o _ (3-20 caratteri).",
      nk_short: "Usa almeno 3 caratteri.", nk_check: "⏳ Controllo disponibilità...",
      nk_ok: "🟢 @{n} è disponibile!", nk_ready: "🟢 @{n} pronto all'uso!",
      nk_taken: "🔴 @{n} è già in uso. Scegline un altro.",
      nk_show_tel: "Mostra numero sul profilo (opzionale)", nk_save: "✅ Salva il mio @Nickname",
      nk_saved: "✅ Nickname @{n} salvato!",
      adm_on: "👑 Master ADM attiva: @luanabelusso (@lulu)",
      cd_title: "⚖️ Regole di Convivenza e Condotta",
      cd_intro: "Per mantenere ZapNick sicuro e accogliente, tutti gli utenti accettano queste regole:",
      cd_r1: "1. Rispetto prima di tutto: vietati insulti, bullismo, molestie, minacce o incitamento all'odio.",
      cd_r2: "2. Privacy: non condividere dati o foto altrui senza consenso. Il numero è opzionale.",
      cd_r3: "3. Niente contenuti illegali o truffe: vietati spam, link dannosi o frodi.",
      cd_r4: "4. Tutela dei minori: tolleranza zero. Le chat adulte sono 18+ e bloccate in Modalità Kids.",
      cd_r5: "5. Identità: non spacciarti per l'Amministrazione o altri utenti.",
      cd_r6: "6. Moderazione: l'Amministrazione può rimuovere contenuti o sospendere account che violano le regole.",
      cd_accept: "✅ Ho Letto e Accetto", cd_accepted: "⚖️ Regole accettate!",
      cd_status_ok: "✅ Hai accettato le regole il {d}",
      cd_status_wait: "Continuando a usare ZapNick, accetti queste regole."
    },
    de: {
      tab_feed: "Feed", tab_chats: "Chats", tab_games: "Spiele", tab_vip: "VIP/LoRa", tab_profile: "Profil",
      net_off: "📵 Offline — Offline-Modus, 5 Spiele und Ohne-SIM aktiv",
      upd_txt: "🚀 Neue Version verfügbar!", upd_btn: "Aktualisieren",
      kids_txt: "🧒 Kids-Modus aktiv — Werbung, GPS und 18+ Gruppen blockiert",
      ph_post: "Was denkst du gerade? Im Feed teilen...",
      btn_photo: "📷 Foto", btn_story: "✨ Story", btn_conduct: "⚖️ Regeln", btn_post: "Posten",
      btn_add_story: "+ Deine Story", btn_install: "📲 Installieren",
      ph_search: "🔎 Online-@Nickname, Nummer oder Gruppe suchen...",
      ph_name: "Name", ph_nick: "@nickname", ph_phone: "📱 Telefonnummer (optional)",
      ph_gname: "Privater Gruppenname...", ph_gcode: "Code (z.B. A7K9P2)",
      ph_chat: "Verschlüsselte Nachricht...",
      btn_open: "Öffnen", btn_join: "Beitreten", btn_new_pub: "+ Öffentlich", btn_rules_short: "⚖️ Regeln",
      ph_your_name: "Dein Name", ph_your_nick: "@dein_nickname (Pflicht)", ph_bio: "Deine Bio...",
      lbl_show_phone: "Meine Nummer im Profil anzeigen (falls ausgefüllt)",
      btn_save_pr: "Profil speichern", btn_connect: "Verbinden", btn_offline: "Offline-Modus",
      btn_rules_full: "⚖️ Verhaltensregeln", btn_privacy: "🔒 Datenschutz",
      btn_only_dev: "📲 Nur dieses Gerät", btn_backup: "⬇ Backup", btn_restore: "⬆ Wiederherstellen",
      btn_nick_open: "✨ @Nickname erstellen / ändern",
      g_mem: "🧠 Memory", g_velha: "❌⭕ Tic-Tac-Toe", g_snake: "🐍 Snake", g_quiz: "❓ Quiz", g_draw: "🎨 Zeichnen",
      nk_title: "Nickname erstellen", nk_sub: "Wähle deinen eindeutigen @Nickname",
      nk_ph_name: "Anzeigename", nk_ph_nick: "dein_nickname",
      nk_hint: "Buchstaben, Zahlen oder _ (3 bis 20 Zeichen).",
      nk_short: "Mindestens 3 Zeichen erforderlich.", nk_check: "⏳ Verfügbarkeit wird geprüft...",
      nk_ok: "🟢 @{n} ist verfügbar!", nk_ready: "🟢 @{n} bereit!",
      nk_taken: "🔴 @{n} ist bereits vergeben.",
      nk_show_tel: "Nummer im Profil anzeigen (optional)", nk_save: "✅ @Nickname speichern",
      nk_saved: "✅ Nickname @{n} gespeichert!",
      adm_on: "👑 Master-Admin aktiv: @luanabelusso (@lulu)",
      cd_title: "⚖️ Gemeinschafts- & Verhaltensregeln",
      cd_intro: "Um ZapNick sicher und freundlich zu halten, stimmen alle Nutzer diesen Regeln zu:",
      cd_r1: "1. Respekt zuerst: Beleidigungen, Mobbing, Belästigung, Drohungen und Hassrede sind verboten.",
      cd_r2: "2. Datenschutz: Teile niemals fremde Daten oder Fotos ohne Erlaubnis. Telefonnummer ist optional.",
      cd_r3: "3. Keine illegalen Inhalte oder Betrug: Spam, schädliche Links und Betrug sind verboten.",
      cd_r4: "4. Jugendschutz: Null Toleranz bei Missbrauch. 18+ Räume sind im Kids-Modus gesperrt.",
      cd_r5: "5. Identität: Gib dich nicht als Administration oder andere Nutzer aus.",
      cd_r6: "6. Moderation: Admins können Inhalte löschen oder Konten bei Regelverstößen sperren.",
      cd_accept: "✅ Gelesen & Akzeptiert", cd_accepted: "⚖️ Regeln akzeptiert!",
      cd_status_ok: "✅ Regeln akzeptiert am {d}",
      cd_status_wait: "Mit der Nutzung von ZapNick stimmst du diesen Regeln zu."
    },
    fr: {
      tab_feed: "Fil", tab_chats: "Chats", tab_games: "Jeux", tab_vip: "VIP/LoRa", tab_profile: "Profil",
      net_off: "📵 Hors ligne — Mode Hors ligne, 5 Jeux et Sans SIM actifs",
      upd_txt: "🚀 Nouvelle version disponible !", upd_btn: "Mettre à jour",
      kids_txt: "🧒 Mode Kids actif — pubs, GPS et groupes adultes bloqués",
      ph_post: "Quoi de neuf ? Partagez dans le fil...",
      btn_photo: "📷 Photo", btn_story: "✨ Story", btn_conduct: "⚖️ Règles", btn_post: "Publier",
      btn_add_story: "+ Votre Story", btn_install: "📲 Installer",
      ph_search: "🔎 Chercher @pseudo en ligne, numéro ou groupe...",
      ph_name: "Nom", ph_nick: "@pseudo", ph_phone: "📱 Numéro de téléphone (optionnel)",
      ph_gname: "Nom du groupe privé...", ph_gcode: "Code (ex.: A7K9P2)",
      ph_chat: "Message chiffré...",
      btn_open: "Ouvrir", btn_join: "Rejoindre", btn_new_pub: "+ Créer Public", btn_rules_short: "⚖️ Règles",
      ph_your_name: "Votre nom", ph_your_nick: "@votre_pseudo (requis)", ph_bio: "Votre bio...",
      lbl_show_phone: "Afficher mon numéro sur le profil (si rempli)",
      btn_save_pr: "Enregistrer", btn_connect: "Connecter", btn_offline: "Mode Hors ligne",
      btn_rules_full: "⚖️ Règles de Conduite", btn_privacy: "🔒 Confidentialité",
      btn_only_dev: "📲 Cet Appareil Uniquement", btn_backup: "⬇ Sauvegarde", btn_restore: "⬆ Restaurer",
      btn_nick_open: "✨ Créer / Changer @Nickname",
      g_mem: "🧠 Mémoire", g_velha: "❌⭕ Morpion", g_snake: "🐍 Serpent", g_quiz: "❓ Quiz", g_draw: "🎨 Dessin",
      nk_title: "Créer votre Nickname", nk_sub: "Choisissez votre @pseudo unique sur ZapNick",
      nk_ph_name: "Nom affiché", nk_ph_nick: "creez_votre_pseudo",
      nk_hint: "Lettres, chiffres ou _ (3 à 20 caractères).",
      nk_short: "Utilisez au moins 3 caractères.", nk_check: "⏳ Vérification en cours...",
      nk_ok: "🟢 @{n} est disponible !", nk_ready: "🟢 @{n} prêt !",
      nk_taken: "🔴 @{n} est déjà pris. Essayez un autre.",
      nk_show_tel: "Afficher le numéro sur le profil (optionnel)", nk_save: "✅ Enregistrer @Nickname",
      nk_saved: "✅ Nickname @{n} enregistré !",
      adm_on: "👑 Master Admin activée : @luanabelusso (@lulu)",
      cd_title: "⚖️ Règles de Convivialité et Conduite",
      cd_intro: "Pour garder ZapNick sûr et respectueux, tous les utilisateurs acceptent ces règles :",
      cd_r1: "1. Respect avant tout : insultes, harcèlement, menaces ou discours haineux interdits.",
      cd_r2: "2. Vie privée : ne publiez pas de données ou photos d'autrui sans accord. Numéro optionnel.",
      cd_r3: "3. Aucun contenu illégal ni arnaque : spam, liens malveillants ou fraudes interdits.",
      cd_r4: "4. Protection des mineurs : tolérance zéro. Salons adultes 18+ bloqués en Mode Kids.",
      cd_r5: "5. Identité : n'usurpez pas l'Administration ou d'autres utilisateurs.",
      cd_r6: "6. Modération : l'Administration peut supprimer des contenus ou bannir les comptes en infraction.",
      cd_accept: "✅ Lu et Accepté", cd_accepted: "⚖️ Règles acceptées !",
      cd_status_ok: "✅ Vous avez accepté les règles le {d}",
      cd_status_wait: "En continuant à utiliser ZapNick, vous acceptez ces règles."
    }
  };

  function detectPhoneLang() {
    const raw = (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || "pt-BR";
    const base = String(raw).toLowerCase().split("-")[0];
    return DICT[base] ? base : "en";
  }

  const LANG = detectPhoneLang();
  window.ZAPNICK_LANG = LANG;
  document.documentElement.lang = navigator.language || LANG;

  function t(key, vars) {
    let str = (DICT[LANG] && DICT[LANG][key]) || DICT.pt[key] || key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        str = str.replace("{" + k + "}", vars[k]);
      });
    }
    return str;
  }
  window.znT = t;

  function setText(sel, key) {
    const el = document.querySelector(sel);
    if (el) el.textContent = t(key);
  }
  function setPh(id, key) {
    const el = $(id);
    if (el) el.placeholder = t(key);
  }

  function applyPhoneLanguage() {
    setText('.btab[data-tab="feed"] span:nth-child(2)', "tab_feed");
    setText('.btab[data-tab="people"] span:nth-child(2)', "tab_chats");
    setText('.btab[data-tab="games"] span:nth-child(2)', "tab_games");
    setText('.btab[data-tab="vip"] span:nth-child(2)', "tab_vip");
    setText('.btab[data-tab="profile"] span:nth-child(2)', "tab_profile");

    setText("#zn-net-bar", "net_off");
    setText("#upd-txt", "upd_txt");
    setText('[data-act="apply-upd"]', "upd_btn");
    setText("#kids-bar span", "kids_txt");

    setPh("p-in", "ph_post");
    setText('[data-act="pick-p"]', "btn_photo");
    setText('#view-feed .fb-actions [data-act="add-story"]', "btn_story");
    setText('#view-feed .fb-actions [data-open-conduct]', "btn_conduct");
    setText('[data-act="pub-p"]', "btn_post");
    setText('#view-feed .card [data-act="add-story"]', "btn_add_story");
    setText("#zn-web-inst-top", "btn_install");

    setPh("n-search", "ph_search");
    setPh("a-name", "ph_name");
    setPh("a-nick", "ph_nick");
    setPh("a-phone", "ph_phone");
    setPh("g-name", "ph_gname");
    setPh("g-code", "ph_gcode");
    setPh("c-in", "ph_chat");
    setText('[data-act="add-c"]', "btn_open");
    setText('[data-act="join-g"]', "btn_join");
    setText('[data-act="new-pub-g"]', "btn_new_pub");
    setText('#view-people [data-open-conduct]', "btn_rules_short");

    setText('[data-game="mem"]', "g_mem");
    setText('[data-game="velha"]', "g_velha");
    setText('[data-game="snake"]', "g_snake");
    setText('[data-game="quiz"]', "g_quiz");
    setText('[data-game="draw"]', "g_draw");

    setPh("i-name", "ph_your_name");
    setPh("i-nick", "ph_your_nick");
    setPh("i-phone", "ph_phone");
    setPh("i-bio", "ph_bio");
    const showPhoneSpan = document.querySelector("#i-show-phone")?.closest("label")?.querySelector("span");
    if (showPhoneSpan) showPhoneSpan.textContent = t("lbl_show_phone");

    setText('[data-act="save-pr"]', "btn_save_pr");
    setText('[data-act="save-fb"]', "btn_connect");
    setText('[data-act="clr-fb"]', "btn_offline");
    setText('#view-profile [data-open-conduct]', "btn_rules_full");
    setText('[data-act="kick-others"]', "btn_only_dev");
    setText('[data-act="bk-exp"]', "btn_backup");
    setText('[data-act="bk-imp"]', "btn_restore");
    setText("#btn-open-nick-creator", "btn_nick_open");
    document.querySelectorAll('a[href="./privacidade.html"]').forEach((a) => {
      a.textContent = t("btn_privacy");
    });

    // Traduz Modal de Regras de Convivência e Conduta
    const mCond = $("m-conduct");
    if (mCond) {
      const strong = mCond.querySelector(".m-box > .row > strong");
      if (strong) strong.textContent = t("cd_title");
      const intro = mCond.querySelector(".m-box > p.hint");
      if (intro) intro.textContent = t("cd_intro");
      const ruleDivs = mCond.querySelectorAll(".log-box > div");
      ["cd_r1", "cd_r2", "cd_r3", "cd_r4", "cd_r5", "cd_r6"].forEach((k, idx) => {
        if (ruleDivs[idx]) ruleDivs[idx].textContent = t(k);
      });
      const accBtn = $("btn-accept-conduct");
      if (accBtn) accBtn.textContent = t("cd_accept");
      updateConductStatus();
    }
  }

  function updateConductStatus() {
    const el = $("conduct-status");
    if (!el) return;
    const dt = localStorage.getItem(CONDUCT_KEY);
    el.textContent = dt ? t("cd_status_ok", { d: dt }) : t("cd_status_wait");
  }

  /* ------------------------------------------------------------------------
     2. MASTER ADMIN EMBUTIDA (apelido: lulu | nome: @luanabelusso)
     ------------------------------------------------------------------------ */
  function formatNick(raw) {
    return String(raw || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .replace(/^@+/, "")
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-z0-9_]/g, "")
      .replace(/_+/g, "_")
      .slice(0, 20);
  }

  function cleanPhone(raw) {
    return String(raw || "").replace(/[^\d+\-() ]/g, "").trim().slice(0, 20);
  }

  function isOwnerNick(n) {
    return OWNER_ALIASES.indexOf(formatNick(n)) !== -1;
  }

  function applyMasterAdmin(force) {
    const st = window.state;
    if (!st || !st.user) return;

    const params = new URLSearchParams(window.location.search);
    const admParam = formatNick(params.get("adm") || "");
    const wantForce = !!force || isOwnerNick(admParam) || window.location.hash === "#adm-lulu";

    if (wantForce) {
      st.user.nick = OWNER_NICK;
      st.user.nome = OWNER_NAME;
      localStorage.setItem(ADMIN_KEY, "1");
      localStorage.setItem(CREATED_KEY, "1");
      window.save?.();
      if (params.has("adm")) {
        params.delete("adm");
        const cleanUrl = window.location.pathname + (params.toString() ? "?" + params.toString() : "");
        try { window.history.replaceState({}, "", cleanUrl); } catch (_) {}
      }
    }

    if (isOwnerNick(st.user.nick) || localStorage.getItem(ADMIN_KEY) === "1") {
      if (isOwnerNick(st.user.nick)) {
        st.user.nick = OWNER_NICK;
        if (!st.user.nome || st.user.nome === "Usuário" || st.user.nome === "Usuario") {
          st.user.nome = OWNER_NAME;
        }
        localStorage.setItem(ADMIN_KEY, "1");
        localStorage.setItem(CREATED_KEY, "1");
        window.save?.();
      }

      document.body.classList.add("zn-admin");
      const title = $("b-title");
      if (title && !title.querySelector(".zn-adm-badge")) {
        const b = document.createElement("span");
        b.className = "zn-adm-badge";
        b.textContent = "👑 ADM";
        title.appendChild(b);
      }

      syncProfileDom();

      if (window.db) {
        window.db.ref("admins/" + OWNER_NICK).set({
          nick: OWNER_NICK,
          nome: OWNER_NAME,
          role: "master",
          active: true,
          updatedAt: Date.now()
        }).catch(() => {});
        window.db.ref("users/" + OWNER_NICK).update({
          nick: OWNER_NICK,
          nome: st.user.nome,
          isAdmin: true
        }).catch(() => {});
      }

      if (wantForce) window.toast?.(t("adm_on"));
    }
  }

  function syncProfileDom() {
    const u = window.state?.user;
    if (!u) return;
    const ver = window.ZAPNICK_VERSION || "8.2.0";
    const telTxt = u.telefone ? ` • 📱 ${u.telefone}` : "";
    if ($("st-sub")) $("st-sub").textContent = `v${ver} • @${u.nick}`;
    if ($("pr-name")) $("pr-name").textContent = u.nome;
    if ($("pr-nick")) $("pr-nick").textContent = "@" + u.nick + telTxt;
    if ($("i-name")) $("i-name").value = u.nome;
    if ($("i-nick")) $("i-nick").value = u.nick;
    if ($("i-phone")) $("i-phone").value = u.telefone || "";
    if ($("i-show-phone")) $("i-show-phone").checked = !!u.mostrarTel;
  }

  /* ------------------------------------------------------------------------
     3. CRIADOR DE @NICKNAME (no idioma do celular)
     ------------------------------------------------------------------------ */
  let checkTimer = null;
  let nickAvailable = true;

  function injectNickStyles() {
    if ($("zn-nick-style")) return;
    const style = document.createElement("style");
    style.id = "zn-nick-style";
    style.textContent = `
      #m-nick-creator{position:fixed;inset:0;background:rgba(2,6,23,.86);z-index:220;display:none;align-items:center;justify-content:center;padding:14px}
      #m-nick-creator.active{display:flex}
      .zn-nk-box{background:var(--card,#101419);color:var(--text,#e7e9ea);border:1px solid var(--border,#232b35);border-radius:20px;width:100%;max-width:400px;padding:18px;display:flex;flex-direction:column;gap:10px;box-shadow:0 16px 40px rgba(0,0,0,.45)}
      .zn-nk-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .zn-nk-badge{width:44px;height:44px;border-radius:14px;background:linear-gradient(45deg,#f09433,#dc2743,#2aabee);color:#fff;font-size:1.35rem;font-weight:900;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .zn-nk-input-wrap{display:flex;align-items:center;background:var(--soft,#161b22);border:1.5px solid var(--border,#232b35);border-radius:14px;padding:0 12px}
      .zn-nk-input-wrap:focus-within{border-color:var(--tg,#2aabee)}
      .zn-nk-at{font-weight:900;font-size:1rem;color:var(--tg,#2aabee);margin-right:4px}
      .zn-nk-input-wrap input{border:0;background:transparent;color:var(--text,#e7e9ea);padding:10px 4px;width:100%;font-size:.92rem;font-weight:700;outline:none}
      .zn-nk-status{font-size:.76rem;font-weight:700;min-height:18px}
      .zn-nk-status.ok{color:#22c55e}
      .zn-nk-status.err{color:#ef4444}
      .zn-nk-status.wait{color:var(--sub,#8b98a5)}
      .zn-nk-chips{display:flex;flex-wrap:wrap;gap:6px}
      .zn-nk-chip{background:var(--soft,#161b22);border:1px solid var(--border,#232b35);color:var(--text,#e7e9ea);border-radius:99px;padding:5px 10px;font-size:.73rem;font-weight:700;cursor:pointer}
    `;
    document.head.appendChild(style);
  }

  function setNickStatus(msg, cls) {
    const el = $("zn-nk-status");
    if (!el) return;
    el.textContent = msg;
    el.className = "zn-nk-status " + (cls || "wait");
  }

  function renderSuggestions(baseName) {
    const box = $("zn-nk-chips");
    if (!box) return;
    const base = formatNick(baseName || "zap").replace(/^_+|_+$/g, "") || "user";
    const r1 = Math.floor(10 + Math.random() * 89);
    const r2 = Math.floor(100 + Math.random() * 899);
    const list = [base.slice(0, 14) + "_" + r1, base.slice(0, 12) + "_vip", base.slice(0, 15) + "_" + r2];
    box.innerHTML = list.map((s) => `<button type="button" class="zn-nk-chip" data-pick-nick="${s}">@${s}</button>`).join("");
  }

  function validateNickLive() {
    const input = $("zn-nk-nick");
    if (!input) return;
    const formatted = formatNick(input.value);
    if (input.value !== formatted) input.value = formatted;

    if (!formatted) { nickAvailable = false; return setNickStatus(t("nk_hint"), "wait"); }
    if (formatted.length < 3) { nickAvailable = false; return setNickStatus(t("nk_short"), "err"); }

    const currentNick = formatNick(window.state?.user?.nick || "");
    if (!window.db || !navigator.onLine || formatted === currentNick) {
      nickAvailable = true;
      return setNickStatus(t("nk_ready", { n: formatted }), "ok");
    }

    nickAvailable = false;
    setNickStatus(t("nk_check"), "wait");
    clearTimeout(checkTimer);
    checkTimer = setTimeout(async () => {
      try {
        const snap = await window.db.ref("users/" + formatted).once("value");
        if (snap.exists() && formatted !== currentNick) {
          nickAvailable = false;
          setNickStatus(t("nk_taken", { n: formatted }), "err");
        } else {
          nickAvailable = true;
          setNickStatus(t("nk_ok", { n: formatted }), "ok");
        }
      } catch (_) {
        nickAvailable = true;
        setNickStatus(t("nk_ready", { n: formatted }), "ok");
      }
    }, 350);
  }

  function saveNickname() {
    if (!window.state?.user) return;
    const nome = ($("zn-nk-name")?.value || "").trim() || "Usuário";
    const newNick = formatNick($("zn-nk-nick")?.value || "");
    const phone = cleanPhone($("zn-nk-phone")?.value || "");
    const showPhone = !!$("zn-nk-show-phone")?.checked;

    if (newNick.length < 3) return window.toast?.(t("nk_short"));
    if (!nickAvailable) return window.toast?.(t("nk_taken", { n: newNick }));

    const oldNick = formatNick(window.state.user.nick);
    window.state.user.nome = isOwnerNick(newNick) && nome === "Usuário" ? OWNER_NAME : nome;
    window.state.user.nick = isOwnerNick(newNick) ? OWNER_NICK : newNick;
    window.state.user.telefone = phone;
    window.state.user.mostrarTel = showPhone;
    window.save?.();
    localStorage.setItem(CREATED_KEY, "1");

    if (window.db) {
      if (oldNick && oldNick !== window.state.user.nick) {
        window.db.ref("active_sessions/" + oldNick).remove().catch(() => {});
        const devId = localStorage.getItem(DEVICE_ID_KEY) || "dev_web";
        const sessId = sessionStorage.getItem(SESSION_ID_KEY) || localStorage.getItem(SESSION_ID_KEY) || "sess_web";
        window.db.ref("active_sessions/" + window.state.user.nick).set({
          deviceId: devId, sessionId: sessId, deviceName: "Web v" + (window.ZAPNICK_VERSION || "8.2.0"), ts: Date.now()
        }).catch(() => {});
      }
      window.db.ref("users/" + window.state.user.nick).update({
        nick: window.state.user.nick,
        nome: window.state.user.nome,
        foto: window.state.user.foto || "",
        telefone: showPhone ? phone : ""
      }).catch(() => {});
    }

    applyMasterAdmin(false);
    syncProfileDom();
    window.renderVip?.();
    window.renderPeople?.();
    window.renderFeed?.();
    $("m-nick-creator")?.classList.remove("active");
    window.toast?.(t("nk_saved", { n: window.state.user.nick }));
  }

  function openNickModal() {
    if (!$("m-nick-creator")) {
      injectNickStyles();
      const modal = document.createElement("div");
      modal.id = "m-nick-creator";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.innerHTML = `
        <div class="zn-nk-box">
          <div class="zn-nk-head">
            <div class="row">
              <div class="zn-nk-badge">@</div>
              <div>
                <strong style="font-size:1.02rem;display:block">${t("nk_title")}</strong>
                <span style="font-size:.73rem;color:var(--sub)">${t("nk_sub")}</span>
              </div>
            </div>
            <button type="button" class="btn b-s btn-xs" id="zn-nk-close">✕</button>
          </div>
          <input type="text" id="zn-nk-name" class="in" maxlength="32" placeholder="${t("nk_ph_name")}" />
          <div class="zn-nk-input-wrap">
            <span class="zn-nk-at">@</span>
            <input type="text" id="zn-nk-nick" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${t("nk_ph_nick")}" />
            <button type="button" class="btn b-s btn-xs" id="zn-nk-dice">🎲</button>
          </div>
          <div id="zn-nk-status" class="zn-nk-status wait">${t("nk_hint")}</div>
          <div id="zn-nk-chips" class="zn-nk-chips"></div>
          <input type="tel" id="zn-nk-phone" class="in" inputmode="tel" maxlength="20" placeholder="${t("ph_phone")}" />
          <label class="chk"><span>${t("nk_show_tel")}</span><input type="checkbox" id="zn-nk-show-phone" /></label>
          <button type="button" class="btn b-tg" id="zn-nk-save" style="width:100%;padding:11px">${t("nk_save")}</button>
        </div>
      `;
      document.body.appendChild(modal);

      $("zn-nk-close").onclick = () => modal.classList.remove("active");
      $("zn-nk-save").onclick = saveNickname;
      $("zn-nk-name").oninput = () => renderSuggestions($("zn-nk-name").value);
      $("zn-nk-nick").oninput = validateNickLive;
      $("zn-nk-dice").onclick = () => {
        renderSuggestions($("zn-nk-name").value || "zapnick");
        const first = $("zn-nk-chips")?.querySelector("[data-pick-nick]");
        if (first) { $("zn-nk-nick").value = first.dataset.pickNick; validateNickLive(); }
      };
      $("zn-nk-chips").onclick = (e) => {
        const btn = e.target.closest("[data-pick-nick]");
        if (!btn) return;
        $("zn-nk-nick").value = btn.dataset.pickNick;
        validateNickLive();
      };
    }

    const u = window.state?.user || {};
    $("zn-nk-name").value = u.nome && u.nome !== "Usuário" ? u.nome : "";
    $("zn-nk-nick").value = /^usuario_\d+$/.test(u.nick || "") ? "" : formatNick(u.nick || "");
    $("zn-nk-phone").value = u.telefone || "";
    $("zn-nk-show-phone").checked = !!u.mostrarTel;
    renderSuggestions($("zn-nk-name").value || "zapnick");
    validateNickLive();
    $("m-nick-creator").classList.add("active");
  }

  function mountNickShortcuts() {
    const sub = $("st-sub");
    if (sub && !sub._nkBound) {
      sub._nkBound = true;
      sub.style.cursor = "pointer";
      sub.addEventListener("click", openNickModal);
    }
    const prCard = document.querySelector("#view-profile .card");
    if (prCard && !$("btn-open-nick-creator")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-open-nick-creator";
      btn.className = "btn b-x";
      btn.textContent = t("btn_nick_open");
      btn.onclick = openNickModal;
      const saveBtn = prCard.querySelector('[data-act="save-pr"]');
      if (saveBtn) prCard.insertBefore(btn, saveBtn);
      else prCard.appendChild(btn);
    }
  }

  /* ------------------------------------------------------------------------
     4. FORCE UPDATE (Limpeza de cache e atualização automática via version.json)
     ------------------------------------------------------------------------ */
  async function hardReload() {
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (_) {}
    const url = new URL(location.href);
    url.searchParams.delete("atualizar");
    url.searchParams.set("v", String(Date.now()));
    location.replace(url.toString());
  }

  async function checkVersionUpdate() {
    if (!navigator.onLine) return;
    try {
      const res = await fetch("./version.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const remoteCode = Number(data.versionCode || 0);
      const localCode = Number(localStorage.getItem(VER_CODE_KEY) || 0);
      if (remoteCode > 0 && localCode > 0 && remoteCode > localCode) {
        localStorage.setItem(VER_CODE_KEY, String(remoteCode));
        const bar = $("upd-bar");
        if (bar) {
          bar.style.display = "flex";
          if ($("upd-txt")) $("upd-txt").textContent = `${t("upd_txt")} (v${data.versionName || "8.2"})`;
        }
      } else if (remoteCode > 0 && !localCode) {
        localStorage.setItem(VER_CODE_KEY, String(remoteCode));
      }
    } catch (_) {}
  }

  /* ------------------------------------------------------------------------
     5. INICIALIZAÇÃO
     ------------------------------------------------------------------------ */
  function boot() {
    if (new URLSearchParams(location.search).get("atualizar") === "1") {
      hardReload();
      return;
    }

    mountNickShortcuts();
    applyPhoneLanguage();
    applyMasterAdmin(false);
    setTimeout(() => { applyPhoneLanguage(); applyMasterAdmin(false); }, 1000);

    window.abrirCriarNickname = openNickModal;
    window.forcarAtualizacaoZapNick = hardReload;

    document.addEventListener("click", (e) => {
      if (e.target.closest('[data-act="apply-upd"]')) hardReload();
      if (e.target.closest('[data-act="save-pr"]')) setTimeout(() => applyMasterAdmin(false), 200);
      if (e.target.closest("[data-open-conduct]")) setTimeout(updateConductStatus, 20);
      if (e.target.closest("#btn-accept-conduct")) {
        const dt = new Date().toLocaleDateString(navigator.language || "pt-BR");
        localStorage.setItem(CONDUCT_KEY, dt);
        updateConductStatus();
        $("m-conduct")?.classList.remove("active");
        window.toast?.(t("cd_accepted"));
      }
    });

    const nickAtual = String(window.state?.user?.nick || "");
    const jaCriou = localStorage.getItem(CREATED_KEY) === "1";
    const jaAdm = localStorage.getItem(ADMIN_KEY) === "1";
    if (!jaCriou && !jaAdm && /^usuario_\d+$/.test(nickAtual)) {
      setTimeout(openNickModal, 1100);
    }

    checkVersionUpdate();
    setInterval(checkVersionUpdate, 180000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

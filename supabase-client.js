'use strict';

const ZapNickCloud = (() => {
  const url = 'https://ommibdidkjftxudogzbw.supabase.co';
  const publishableKey = 'sb_publishable_ht7mJ2hEtCOaTGeFmqcBZA_XyWtYgYi';
  const liveKitUrl = 'wss://live-qtyez28n.livekit.cloud';
  let session = null;
  let expired = false;

  function getSession() {
    if (session && session.expiresAt <= Date.now()) {
      session = null;
      expired = true;
    }
    return session;
  }

  async function request(path, options = {}) {
    const active = getSession();
    const headers = {
      apikey: publishableKey,
      'Content-Type': 'application/json',
      ...options.headers
    };
    if (active) headers.Authorization = `Bearer ${active.accessToken}`;
    let response;
    try {
      response = await fetch(url + path, { ...options, headers, cache: 'no-store' });
    } catch {
      throw new Error('Não foi possível conectar ao Supabase. Confira sua internet.');
    }
    const body = await response.text();
    let data = null;
    if (body) {
      try { data = JSON.parse(body); }
      catch { throw new Error('Resposta inválida do servidor.'); }
    }
    if (!response.ok) {
      if (response.status === 401 && active && session === active) {
        session = null;
        expired = true;
      }
      const error = new Error(data?.msg || data?.message || data?.error_description || data?.error || 'Não foi possível concluir a operação no servidor.');
      error.code = data?.code;
      throw error;
    }
    return data;
  }

  function setSession(data) {
    if (!data?.access_token || !data?.user?.id || !Number.isFinite(Number(data.expires_in)) || Number(data.expires_in) <= 0) {
      throw new Error('O servidor não retornou uma sessão válida.');
    }
    session = {
      accessToken: data.access_token,
      userId: data.user.id,
      expiresAt: Date.now() + Number(data.expires_in) * 1000
    };
    expired = false;
  }

  async function signIn(email, password) {
    session = null;
    const data = await request('/auth/v1/token?grant_type=password', {
      method: 'POST', body: JSON.stringify({ email, password })
    });
    setSession(data);
  }

  async function signUp(email, password) {
    session = null;
    const redirect = encodeURIComponent('https://luanabelusso571.github.io/sinallivre/');
    const data = await request(`/auth/v1/signup?redirect_to=${redirect}`, {
      method: 'POST', body: JSON.stringify({ email, password })
    });
    if (data?.access_token) setSession(data);
    return !!getSession();
  }

  async function resendSignupConfirmation(email) {
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Informe um endereço de e-mail válido para reenviar a confirmação.');
    }
    const redirect = encodeURIComponent('https://luanabelusso571.github.io/sinallivre/');
    await request(`/auth/v1/resend?redirect_to=${redirect}`, {
      method: 'POST',
      body: JSON.stringify({ type: 'signup', email: cleanEmail })
    });
  }

  async function signOut() {
    if (!getSession()) { expired = false; return; }
    try { await request('/auth/v1/logout', { method: 'POST' }); }
    finally { session = null; expired = false; }
  }

  async function getProfile() {
    const active = getSession();
    if (!active) throw new Error('Entre na sua conta novamente.');
    const data = await request(`/rest/v1/zapnick_profiles?id=eq.${encodeURIComponent(active.userId)}&select=nickname`);
    ensureSameSession(active);
    return data?.[0] || null;
  }

  async function saveProfile(nickname) {
    const active = getSession();
    if (!active) throw new Error('Entre na sua conta novamente.');
    try {
      const profiles = await request('/rest/v1/zapnick_profiles?on_conflict=id&select=id,nickname', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({ id: active.userId, nickname })
      });
      ensureSameSession(active);
      if (!Array.isArray(profiles) || profiles.length !== 1 ||
          profiles[0]?.id !== active.userId || profiles[0]?.nickname !== nickname) {
        throw new Error('Não foi possível confirmar o registro do apelido. Confira o perfil e tente novamente.');
      }
    } catch (error) {
      ensureSameSession(active);
      if (error.code === '23505') throw new Error('Este apelido já está em uso.');
      throw error;
    }
  }

  function requireSession() {
    const active = getSession();
    if (!active) throw new Error('Entre na sua conta para continuar.');
    return active;
  }

  function ensureSameSession(active) {
    if (getSession() !== active) throw new Error('A conta mudou ou a sessão expirou. Entre novamente.');
  }

  async function getVipStatus() {
    const active = getSession();
    if (!active) throw new Error('Entre na sua conta para verificar o VIP.');
    const memberships = await request('/rest/v1/zapnick_vip_memberships?select=user_id&limit=1');
    ensureSameSession(active);
    if (!Array.isArray(memberships) || memberships.length > 1 ||
        (memberships.length && memberships[0]?.user_id !== active.userId)) {
      throw new Error('Resposta inválida ao verificar o VIP.');
    }
    return memberships.length === 1;
  }

  async function getPaymentSettings() {
    const active = requireSession();
    const settings = await request(
      '/rest/v1/zapnick_payment_settings?select=pix_key,cash_instructions&limit=1'
    );
    ensureSameSession(active);
    if (!Array.isArray(settings) || settings.length !== 1 ||
        typeof settings[0]?.pix_key !== 'string' ||
        typeof settings[0]?.cash_instructions !== 'string') {
      throw new Error('As opções de pagamento ainda não foram configuradas.');
    }
    return { pixKey: settings[0].pix_key, cashInstructions: settings[0].cash_instructions };
  }

  async function savePaymentSettings(pixKey, cashInstructions) {
    const active = requireSession();
    if (typeof pixKey !== 'string' || pixKey.length > 200 ||
        typeof cashInstructions !== 'string' || !cashInstructions.trim() ||
        cashInstructions.length > 500) {
      throw new Error('Configure uma chave Pix e instruções de pagamento em dinheiro válidas.');
    }
    await request('/rest/v1/rpc/zapnick_save_payment_settings', {
      method: 'POST',
      body: JSON.stringify({ p_pix_key: pixKey.trim(), p_cash_instructions: cashInstructions.trim() })
    });
    ensureSameSession(active);
  }

  async function createPaymentRequest(method, contactReference) {
    const active = requireSession();
    const reference = typeof contactReference === 'string' ? contactReference.trim() : '';
    if (!['pix', 'cash'].includes(method) || reference.length < 3 || reference.length > 160) {
      throw new Error('Escolha a forma de pagamento e informe um contato para confirmação.');
    }
    const id = await request('/rest/v1/rpc/zapnick_request_payment', {
      method: 'POST',
      body: JSON.stringify({ p_method: method, p_contact_reference: reference })
    });
    ensureSameSession(active);
    if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
      throw new Error('O servidor não retornou um pedido de pagamento válido.');
    }
    return id;
  }

  async function getPaymentRequests() {
    const active = requireSession();
    const requests = await request(
      '/rest/v1/zapnick_payment_requests?select=id,user_id,method,amount_cents,contact_reference,status,created_at&status=eq.pending&order=created_at.asc&limit=100'
    );
    ensureSameSession(active);
    if (!Array.isArray(requests) || requests.length > 100 ||
        requests.some(item => !item || typeof item.id !== 'string' ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(item.id) ||
          typeof item.user_id !== 'string' ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(item.user_id) ||
          !['pix', 'cash'].includes(item.method) || item.amount_cents !== 2990 ||
          item.status !== 'pending' || typeof item.contact_reference !== 'string' ||
          typeof item.created_at !== 'string')) {
      throw new Error('Resposta inválida ao carregar pedidos de pagamento.');
    }
    const userIds = [...new Set(requests.map(item => item.user_id))];
    const profiles = userIds.length
      ? await request(`/rest/v1/zapnick_profiles?id=in.(${userIds.map(encodeURIComponent).join(',')})&select=id,nickname`)
      : [];
    ensureSameSession(active);
    if (!Array.isArray(profiles)) throw new Error('Resposta inválida ao carregar os titulares dos pedidos.');
    const names = new Map(profiles.map(profile => [profile.id, profile.nickname]));
    return requests.map(item => ({ ...item, nickname: names.get(item.user_id) || 'Sem apelido' }));
  }

  async function getMyPaymentRequests() {
    const active = requireSession();
    const requests = await request(
      `/rest/v1/zapnick_payment_requests?user_id=eq.${encodeURIComponent(active.userId)}&select=id,method,amount_cents,contact_reference,status,created_at&order=created_at.desc&limit=10`
    );
    ensureSameSession(active);
    if (!Array.isArray(requests) || requests.length > 10 ||
        requests.some(item => !item || typeof item.id !== 'string' ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(item.id) ||
          !['pix', 'cash'].includes(item.method) || item.amount_cents !== 2990 ||
          !['pending', 'approved', 'rejected'].includes(item.status) ||
          typeof item.contact_reference !== 'string' || typeof item.created_at !== 'string')) {
      throw new Error('Resposta inválida ao carregar seu pedido de pagamento.');
    }
    return requests;
  }

  async function reviewPaymentRequest(requestId, approve) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId) ||
        typeof approve !== 'boolean') {
      throw new Error('Pedido de pagamento inválido.');
    }
    await request(`/rest/v1/rpc/${approve ? 'zapnick_approve_payment_request' : 'zapnick_reject_payment_request'}`, {
      method: 'POST',
      body: JSON.stringify({ p_request_id: requestId })
    });
    ensureSameSession(active);
  }

  function isBusinessAdId(id) {
    return typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
  }

  async function getBusinessAds(filter, offset = 0) {
    const active = requireSession();
    if (!['approved', 'pending', 'mine'].includes(filter) ||
        !Number.isSafeInteger(offset) || offset < 0 || offset > 10000000) {
      throw new Error('Filtro de divulgações inválido.');
    }
    const scope = filter === 'mine'
      ? `owner_id=eq.${encodeURIComponent(active.userId)}`
      : `status=eq.${filter}`;
    const order = filter === 'pending' ? 'created_at.asc,id.asc' : 'created_at.desc,id.desc';
    const ads = await request(
      `/rest/v1/zapnick_business_ads?${scope}&select=id,owner_id,business_name,description,contact,website,status,created_at&order=${order}&limit=100&offset=${offset}`
    );
    ensureSameSession(active);
    if (!Array.isArray(ads) || ads.length > 100 || ads.some(ad =>
      !ad || !isBusinessAdId(ad.id) || !isBusinessAdId(ad.owner_id) ||
      typeof ad.business_name !== 'string' || typeof ad.description !== 'string' ||
      typeof ad.contact !== 'string' || typeof ad.website !== 'string' ||
      !['pending', 'approved', 'rejected'].includes(ad.status) ||
      (filter !== 'mine' && ad.status !== filter) ||
      (filter === 'mine' && ad.owner_id !== active.userId) ||
      typeof ad.created_at !== 'string'
    )) throw new Error('Resposta inválida ao carregar divulgações.');
    return ads;
  }

  async function submitBusinessAd(businessName, description, contact, website) {
    const active = requireSession();
    if ([businessName, description, contact, website].some(value => typeof value !== 'string')) {
      throw new Error('Preencha os dados da divulgação.');
    }
    const name = businessName.trim(), details = description.trim(), publicContact = contact.trim(), link = website.trim();
    if (name.length < 2 || name.length > 80 || details.length < 10 || details.length > 500 ||
        publicContact.length < 3 || publicContact.length > 120 || link.length > 500) {
      throw new Error('Confira o nome, a descrição e o contato da empresa.');
    }
    if (link) {
      let parsed;
      try { parsed = new URL(link); } catch { throw new Error('Informe um site válido iniciado por https://.'); }
      if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) {
        throw new Error('Informe um site válido iniciado por https://, sem usuário ou senha.');
      }
    }
    await request('/rest/v1/zapnick_business_ads', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ owner_id: active.userId, business_name: name, description: details, contact: publicContact, website: link })
    });
    ensureSameSession(active);
  }

  async function reviewBusinessAd(id, approve) {
    const active = requireSession();
    if (!isBusinessAdId(id) || typeof approve !== 'boolean') throw new Error('Divulgação inválida.');
    await request('/rest/v1/rpc/zapnick_review_business_ad', {
      method: 'POST',
      body: JSON.stringify({ p_ad_id: id, p_approve: approve })
    });
    ensureSameSession(active);
  }

  async function removeBusinessAd(id) {
    const active = requireSession();
    if (!isBusinessAdId(id)) throw new Error('Divulgação inválida.');
    const removed = await request(`/rest/v1/zapnick_business_ads?id=eq.${encodeURIComponent(id)}&select=id`, {
      method: 'DELETE', headers: { Prefer: 'return=representation' }
    });
    ensureSameSession(active);
    if (!Array.isArray(removed) || removed.length !== 1 || removed[0]?.id !== id) {
      throw new Error('Divulgação não encontrada ou remoção não autorizada.');
    }
  }

  async function isAdmin() {
    const active = requireSession();
    const admins = await request(
      `/rest/v1/zapnick_admins?user_id=eq.${encodeURIComponent(active.userId)}&select=user_id&limit=1`
    );
    ensureSameSession(active);
    if (!Array.isArray(admins) || admins.length > 1 ||
        (admins.length && admins[0]?.user_id !== active.userId)) {
      throw new Error('Resposta inválida ao verificar o acesso administrativo.');
    }
    return admins.length === 1;
  }

  async function getOrCreateFriendRoom(friendId) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(friendId)) {
      throw new Error('Amigo inválido.');
    }
    const room = await request('/rest/v1/rpc/zapnick_get_or_create_friend_room', {
      method: 'POST',
      body: JSON.stringify({ friend: friendId })
    });
    ensureSameSession(active);
    if (typeof room !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(room)) {
      throw new Error('O servidor não retornou uma conversa válida.');
    }
    return room;
  }

  async function listGroups() {
    const active = requireSession();
    const groups = await request('/rest/v1/rpc/zapnick_list_groups', { method:'POST', body:'{}' });
    ensureSameSession(active);
    if (!Array.isArray(groups) || groups.length > 200 || groups.some(group =>
      !group || !isBusinessAdId(group.id) || typeof group.name !== 'string' ||
      typeof group.is_public !== 'boolean' || typeof group.is_member !== 'boolean' ||
      typeof group.invited !== 'boolean' || (group.owner_id !== null && !isBusinessAdId(group.owner_id))
    )) throw new Error('Resposta inválida ao carregar grupos.');
    return groups;
  }

  async function createPrivateGroup(name) {
    const active = requireSession();
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      throw new Error('Informe um nome com 2 a 80 caracteres.');
    }
    const id = await request('/rest/v1/rpc/zapnick_create_private_group', {
      method:'POST', body:JSON.stringify({ p_name:name.trim() })
    });
    ensureSameSession(active);
    if (!isBusinessAdId(id)) throw new Error('O servidor não retornou um grupo válido.');
    return id;
  }

  async function joinGroup(id) {
    const active = requireSession();
    if (!isBusinessAdId(id)) throw new Error('Grupo inválido.');
    await request('/rest/v1/rpc/zapnick_join_group', {
      method:'POST', body:JSON.stringify({ p_group_id:id })
    });
    ensureSameSession(active);
  }

  async function leaveGroup(id) {
    const active = requireSession();
    if (!isBusinessAdId(id)) throw new Error('Grupo inválido.');
    await request('/rest/v1/rpc/zapnick_leave_group', {
      method:'POST', body:JSON.stringify({ p_group_id:id })
    });
    ensureSameSession(active);
  }

  async function inviteGroupMember(id, nickname) {
    const active = requireSession();
    const name = typeof nickname === 'string' ? nickname.trim().replace(/^@/, '').toLowerCase() : '';
    if (!isBusinessAdId(id) || !/^[a-z0-9_]{3,20}$/.test(name)) throw new Error('Informe um apelido válido.');
    await request('/rest/v1/rpc/zapnick_invite_group_member', {
      method:'POST', body:JSON.stringify({ p_group_id:id, p_nickname:name })
    });
    ensureSameSession(active);
  }

  async function getGroupMessages(id) {
    const active = requireSession();
    if (!isBusinessAdId(id)) throw new Error('Grupo inválido.');
    const messages = await request(
      `/rest/v1/zapnick_group_messages?group_id=eq.${encodeURIComponent(id)}&select=id,sender_id,ciphertext,created_at&order=created_at.desc&limit=200`
    );
    ensureSameSession(active);
    if (!Array.isArray(messages) || messages.length > 200 || messages.some(message =>
      !message || !isBusinessAdId(message.id) || !isBusinessAdId(message.sender_id) ||
      typeof message.created_at !== 'string' || !message.ciphertext || typeof message.ciphertext !== 'object'
    )) throw new Error('Resposta inválida ao carregar mensagens.');
    const ids = [...new Set(messages.map(message => message.sender_id))];
    const names = new Map();
    for (let offset = 0; offset < ids.length; offset += 100) {
      const batch = ids.slice(offset, offset + 100);
      const profiles = await request(`/rest/v1/zapnick_profiles?id=in.(${batch.map(encodeURIComponent).join(',')})&select=id,nickname`);
      ensureSameSession(active);
      if (!Array.isArray(profiles) || profiles.some(profile =>
        !profile || !batch.includes(profile.id) || typeof profile.nickname !== 'string'
      )) throw new Error('Resposta inválida ao carregar participantes.');
      profiles.forEach(profile => names.set(profile.id, profile.nickname));
    }
    return messages.reverse().map(message => ({ ...message, sender_nickname:names.get(message.sender_id) || '' }));
  }

  async function sendGroupMessage(id, ciphertext) {
    const active = requireSession();
    if (!isBusinessAdId(id) || !ciphertext || typeof ciphertext !== 'object' ||
        JSON.stringify(ciphertext).length > 2 * 1024 * 1024) throw new Error('Mensagem ou grupo inválido.');
    await request('/rest/v1/zapnick_group_messages', {
      method:'POST', headers:{ Prefer:'return=minimal' },
      body:JSON.stringify({ group_id:id, sender_id:active.userId, ciphertext })
    });
    ensureSameSession(active);
  }

  async function getDirectMessages(roomId) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(roomId)) {
      throw new Error('Conversa inválida.');
    }
    const messages = await request(
      `/rest/v1/zapnick_messages?room_id=eq.${encodeURIComponent(roomId)}&select=id,sender_id,ciphertext,created_at&order=created_at.desc&limit=200`
    );
    ensureSameSession(active);
    if (!Array.isArray(messages)) throw new Error('Resposta inválida ao carregar mensagens.');
    return messages.reverse();
  }

  async function sendDirectMessage(roomId, ciphertext) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(roomId) ||
        !ciphertext || typeof ciphertext !== 'object' ||
        JSON.stringify(ciphertext).length > 2 * 1024 * 1024) {
      throw new Error('Mensagem ou conversa inválida.');
    }
    await request('/rest/v1/zapnick_messages', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ room_id: roomId, sender_id: active.userId, ciphertext })
    });
    ensureSameSession(active);
  }

  async function getConversationKeyBackup(roomId) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(roomId)) {
      throw new Error('Conversa inválida.');
    }
    const backups = await request(
      `/rest/v1/zapnick_conversation_key_backups?room_id=eq.${encodeURIComponent(roomId)}&user_id=eq.${encodeURIComponent(active.userId)}&select=wrapped_key&limit=1`
    );
    ensureSameSession(active);
    if (!Array.isArray(backups) || backups.length > 1) {
      throw new Error('Resposta inválida ao carregar a recuperação da chave.');
    }
    return backups[0]?.wrapped_key || null;
  }

  async function saveConversationKeyBackup(roomId, wrappedKey) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(roomId) ||
        !wrappedKey || typeof wrappedKey !== 'object' ||
        JSON.stringify(wrappedKey).length > 4096) {
      throw new Error('Recuperação da chave inválida.');
    }
    await request('/rest/v1/zapnick_conversation_key_backups?on_conflict=room_id,user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ room_id: roomId, user_id: active.userId, wrapped_key: wrappedKey })
    });
    ensureSameSession(active);
  }

  async function deleteConversationKeyBackup(roomId) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(roomId)) {
      throw new Error('Conversa inválida.');
    }
    await request(
      `/rest/v1/zapnick_conversation_key_backups?room_id=eq.${encodeURIComponent(roomId)}&user_id=eq.${encodeURIComponent(active.userId)}`,
      { method: 'DELETE' }
    );
    ensureSameSession(active);
  }

  function explainFriendBackendError(error) {
    if (['42P01', 'PGRST202', 'PGRST205', '42501'].includes(error?.code)) {
      return new Error('O recurso de amizades não está habilitado no Supabase. Execute supabase/friends.sql depois de supabase/schema.sql no SQL Editor e tente novamente.');
    }
    return error;
  }

  async function sendFriendRequest(nickname) {
    const active = requireSession();
    if (!/^[a-z0-9_]{3,20}$/.test(nickname)) throw new Error('Digite um apelido válido com pelo menos 3 caracteres.');
    let matches;
    try {
      matches = await request(`/rest/v1/zapnick_profiles?nickname=eq.${encodeURIComponent(nickname)}&select=id&limit=1`);
    } catch (error) {
      throw explainFriendBackendError(error);
    }
    ensureSameSession(active);
    if (!Array.isArray(matches) || !matches[0]?.id) throw new Error('Nenhuma conta encontrada com este apelido.');
    if (matches[0].id === active.userId) throw new Error('Você não pode adicionar a si mesmo.');
    try {
      await request('/rest/v1/zapnick_friend_requests', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ sender_id: active.userId, recipient_id: matches[0].id })
      });
    } catch (error) {
      if (error.code === '23505') throw new Error('Já existe um pedido pendente entre vocês.');
      throw explainFriendBackendError(error);
    }
    ensureSameSession(active);
  }

  async function getFriendData() {
    const active = requireSession();
    let requests, sentRequests, friendships;
    try {
      [requests, sentRequests, friendships] = await Promise.all([
        request(`/rest/v1/zapnick_friend_requests?recipient_id=eq.${encodeURIComponent(active.userId)}&select=sender_id&limit=100`),
        request(`/rest/v1/zapnick_friend_requests?sender_id=eq.${encodeURIComponent(active.userId)}&select=recipient_id&limit=100`),
        request('/rest/v1/zapnick_friendships?select=user_low,user_high&limit=100')
      ]);
    } catch (error) {
      throw explainFriendBackendError(error);
    }
    ensureSameSession(active);
    if (!Array.isArray(requests) || !Array.isArray(sentRequests) || !Array.isArray(friendships)) {
      throw new Error('Resposta inválida ao carregar amizades.');
    }
    const ids = [...new Set([
      ...requests.map(item => item.sender_id),
      ...sentRequests.map(item => item.recipient_id),
      ...friendships.map(item => item.user_low === active.userId ? item.user_high : item.user_low)
    ])];
    if (ids.some(id => typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))) {
      throw new Error('Resposta inválida ao carregar amizades.');
    }
    let profiles;
    try {
      profiles = ids.length
        ? await request(`/rest/v1/zapnick_profiles?id=in.(${ids.map(encodeURIComponent).join(',')})&select=id,nickname`)
        : [];
    } catch (error) {
      throw explainFriendBackendError(error);
    }
    ensureSameSession(active);
    if (!Array.isArray(profiles)) throw new Error('Resposta inválida ao carregar apelidos.');
    const names = new Map(profiles.map(profile => [profile.id, profile.nickname]));
    return {
      requests: requests.map(item => ({ id: item.sender_id, nickname: names.get(item.sender_id) || 'Conta indisponível' })),
      sentRequests: sentRequests.map(item => ({ id: item.recipient_id, nickname: names.get(item.recipient_id) || 'Conta indisponível' })),
      friends: friendships.map(item => {
        const id = item.user_low === active.userId ? item.user_high : item.user_low;
        return { id, nickname: names.get(id) || 'Conta indisponível' };
      })
    };
  }

  async function acceptFriendRequest(requester) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requester)) throw new Error('Pedido inválido.');
    try {
      await request('/rest/v1/rpc/zapnick_accept_friend_request', {
        method: 'POST',
        body: JSON.stringify({ requester })
      });
    } catch (error) {
      throw explainFriendBackendError(error);
    }
    ensureSameSession(active);
  }

  async function createLiveToken(roomName, role = 'audience') {
    const active = getSession();
    if (!active) throw new Error('Entre na sua conta para usar chamadas ou lives.');
    const cleanRoom = typeof roomName === 'string' ? roomName.trim() : '';
    if (!/^(?:live|call_audio|call_video)_[a-f0-9]{16}$/.test(cleanRoom)) throw new Error('Código de sala inválido.');
    if (!(cleanRoom.startsWith('live_') ? ['host', 'audience'] : ['participant']).includes(role)) throw new Error('Tipo de participação inválido.');
    const result = await request('/functions/v1/livekit-token', {
      method: 'POST',
      body: JSON.stringify({ room: cleanRoom, role, e2ee:1 })
    });
    ensureSameSession(active);
    return result;
  }

  return { signIn, signUp, resendSignupConfirmation, signOut, getSession, isExpired: () => { getSession(); return expired; }, getProfile, saveProfile, getVipStatus, getPaymentSettings, savePaymentSettings, createPaymentRequest, getPaymentRequests, getMyPaymentRequests, reviewPaymentRequest, getBusinessAds, submitBusinessAd, reviewBusinessAd, removeBusinessAd, isAdmin, getOrCreateFriendRoom, getDirectMessages, sendDirectMessage, listGroups, createPrivateGroup, joinGroup, leaveGroup, inviteGroupMember, getGroupMessages, sendGroupMessage, getConversationKeyBackup, saveConversationKeyBackup, deleteConversationKeyBackup, sendFriendRequest, getFriendData, acceptFriendRequest, createLiveToken, liveKitUrl };
})();

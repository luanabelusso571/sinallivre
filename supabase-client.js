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
      const error = new Error(data?.msg || data?.message || data?.error_description || 'Não foi possível concluir a operação no servidor.');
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
    const data = await request('/auth/v1/signup', {
      method: 'POST', body: JSON.stringify({ email, password })
    });
    if (data?.access_token) setSession(data);
    return !!getSession();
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
    return data?.[0] || null;
  }

  async function saveProfile(nickname) {
    const active = getSession();
    if (!active) throw new Error('Entre na sua conta novamente.');
    try {
      await request('/rest/v1/zapnick_profiles?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ id: active.userId, nickname })
      });
    } catch (error) {
      if (error.code === '23505') throw new Error('Este apelido já está em uso.');
      throw error;
    }
  }

  function requireSession() {
    const active = getSession();
    if (!active) throw new Error('Entre na sua conta para usar amizades.');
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

  async function sendFriendRequest(nickname) {
    const active = requireSession();
    if (!/^[a-z0-9_]{3,20}$/.test(nickname)) throw new Error('Digite um apelido válido com pelo menos 3 caracteres.');
    const matches = await request(`/rest/v1/zapnick_profiles?nickname=eq.${encodeURIComponent(nickname)}&select=id&limit=1`);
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
      throw error;
    }
    ensureSameSession(active);
  }

  async function getFriendData() {
    const active = requireSession();
    const [requests, friendships] = await Promise.all([
      request(`/rest/v1/zapnick_friend_requests?recipient_id=eq.${encodeURIComponent(active.userId)}&select=sender_id&limit=100`),
      request('/rest/v1/zapnick_friendships?select=user_low,user_high&limit=100')
    ]);
    ensureSameSession(active);
    if (!Array.isArray(requests) || !Array.isArray(friendships)) throw new Error('Resposta inválida ao carregar amizades.');
    const ids = [...new Set([
      ...requests.map(item => item.sender_id),
      ...friendships.map(item => item.user_low === active.userId ? item.user_high : item.user_low)
    ])];
    if (ids.some(id => typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))) {
      throw new Error('Resposta inválida ao carregar amizades.');
    }
    const profiles = ids.length
      ? await request(`/rest/v1/zapnick_profiles?id=in.(${ids.map(encodeURIComponent).join(',')})&select=id,nickname`)
      : [];
    ensureSameSession(active);
    if (!Array.isArray(profiles)) throw new Error('Resposta inválida ao carregar apelidos.');
    const names = new Map(profiles.map(profile => [profile.id, profile.nickname]));
    return {
      requests: requests.map(item => ({ id: item.sender_id, nickname: names.get(item.sender_id) || 'Conta indisponível' })),
      friends: friendships.map(item => {
        const id = item.user_low === active.userId ? item.user_high : item.user_low;
        return { id, nickname: names.get(id) || 'Conta indisponível' };
      })
    };
  }

  async function acceptFriendRequest(requester) {
    const active = requireSession();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requester)) throw new Error('Pedido inválido.');
    await request('/rest/v1/rpc/zapnick_accept_friend_request', {
      method: 'POST',
      body: JSON.stringify({ requester })
    });
    ensureSameSession(active);
  }

  async function createLiveToken(roomName, role = 'audience') {
    const active = getSession();
    if (!active) throw new Error('Entre na sua conta para usar chamadas ou lives.');
    const cleanRoom = String(roomName || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (cleanRoom.length < 3) throw new Error('Informe um nome de sala válido.');
    if (!['host', 'audience', 'participant'].includes(role)) throw new Error('Tipo de participação inválido.');
    return request('/functions/v1/livekit-token', {
      method: 'POST',
      body: JSON.stringify({ room: cleanRoom, role })
    });
  }

  return { signIn, signUp, signOut, getSession, isExpired: () => { getSession(); return expired; }, getProfile, saveProfile, getVipStatus, getPaymentSettings, savePaymentSettings, createPaymentRequest, getPaymentRequests, getMyPaymentRequests, reviewPaymentRequest, isAdmin, getOrCreateFriendRoom, getDirectMessages, sendDirectMessage, getConversationKeyBackup, saveConversationKeyBackup, deleteConversationKeyBackup, sendFriendRequest, getFriendData, acceptFriendRequest, createLiveToken, liveKitUrl };
})();

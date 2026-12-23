'use strict';

const ZapNickCloud = (() => {
  const url = 'https://ommibdidkjftxudogzbw.supabase.com';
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
      if (response.status === 401 && active) {
        session = null;
        expired = true;
      }
      if (data?.code === '23505') throw new Error('Este apelido já está em uso.');
      throw new Error(data?.msg || data?.message || data?.error_description || 'Não foi possível concluir a operação no servidor.');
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
    await request('/rest/v1/zapnick_profiles?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ id: active.userId, nickname })
    });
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

  return { signIn, signUp, signOut, getSession, isExpired: () => { getSession(); return expired; }, getProfile, saveProfile, createLiveToken, liveKitUrl };
})();

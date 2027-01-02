const SUPABASE_URL = 'https://ommibdidkjftxudogzbw.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ht7mJ2hEtCOaTGeFmqcBZA_XyWtYgYi';

(function () {
  const BASE_URL = SUPABASE_URL.trim().replace(/\/+$/, '');
  const browser = typeof window === 'undefined' ? globalThis : window;
  const SESS_KEY = browser.__ZN_TEST_MODE ? 'zn_supabase_test_session_v1' : 'zn_supabase_session_v1';
  let sessionMemory = null;

  function readSession() {
    try {
      if (typeof localStorage === 'undefined') return sessionMemory;
      const raw = localStorage.getItem(SESS_KEY);
      if (!raw) return sessionMemory;
      const s = JSON.parse(raw);
      return s && s.accessToken && s.userId ? s : null;
    } catch {
      return sessionMemory;
    }
  }

  function writeSession(data) {
    if (!data || !data.access_token || !data.user?.id) return null;
    const expiresIn = Number(data.expires_in) || 3600;
    const refreshSkew = Math.min(60, Math.max(0, Math.floor(expiresIn * 0.1)));
    const sess = {
      userId: data.user.id,
      email: data.user.email || '',
      accessToken: data.access_token,
      refreshToken: data.refresh_token || '',
      expiresAt: Date.now() + (expiresIn - refreshSkew) * 1000
    };
    sessionMemory = sess;
    try { localStorage.setItem(SESS_KEY, JSON.stringify(sess)); } catch {}
    return sess;
  }

  function clearSession() {
    sessionMemory = null;
    try { localStorage.removeItem(SESS_KEY); } catch {}
  }

  async function refreshIfNeeded() {
    const sess = readSession();
    if (!sess) return null;
    if (!sess.expiresAt || Date.now() < sess.expiresAt) return sess;
    if (!sess.refreshToken) return sess;
    try {
      const res = await fetch(`${BASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: sess.refreshToken })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) {
        clearSession();
        return null;
      }
      return writeSession(data);
    } catch {
      return sess;
    }
  }

  async function rest(path, { method = 'GET', body, headers = {}, auth = true, expectedUserId } = {}) {
    const reqHeaders = {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      ...headers
    };
    if (auth) {
      const sess = await refreshIfNeeded();
      if (!sess?.accessToken) throw new Error('Sessão expirada. Entre novamente com seu @nickname.');
      if (expectedUserId && sess.userId !== expectedUserId) throw new Error('A conta mudou durante a operação. Tente novamente.');
      reqHeaders.Authorization = `Bearer ${sess.accessToken}`;
    }
    let res;
    try {
      res = await fetch(`${BASE_URL}${path}`, {
        method,
        headers: reqHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        cache: 'no-store'
      });
    } catch (error) {
      if (path === '/functions/v1/mercadopago') {
        throw new Error('Não foi possível conectar ao Supabase. Confira sua conexão e tente novamente.', { cause: error });
      }
      throw error;
    }
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    if (!res.ok) {
      if (path === '/functions/v1/mercadopago') {
        const upstreamStatus = Number.isInteger(json?.upstream_status) &&
          json.upstream_status >= 400 && json.upstream_status <= 599
          ? ` (código Mercado Pago: ${json.upstream_status})` : '';
        const messages = {
          400: 'Confira o plano e o e-mail de pagamento.',
          401: 'A sessão expirou ou a função recusou o acesso. Entre novamente e confira Verify JWT.',
          404: 'A função mercadopago não foi encontrada no Supabase.',
          502: `O Mercado Pago recusou ou não conseguiu processar o pedido${upstreamStatus}.`,
          503: 'A função de pagamento está sem configuração no Supabase.'
        };
        throw new Error(messages[res.status] || `Erro ao abrir o pagamento (HTTP ${res.status}).`);
      }
      if (path === '/functions/v1/livekit-token') {
        throw new Error(json?.error || `Erro ao conectar à chamada (HTTP ${res.status}).`);
      }
      const msg = json?.msg || json?.error_description || json?.message || json?.hint || `Erro HTTP ${res.status}`;
      throw new Error(msg);
    }
    return json;
  }

  browser.ZapNickCloud = {
    getSession() {
      return readSession();
    },

    async getE2EEIdentity(expectedUserId) {
      return rest('/rest/v1/rpc/zn_get_my_e2ee_identity', {
        method: 'POST', body: {}, expectedUserId
      });
    },

    async saveE2EEIdentity(publicKey, backup, expectedUserId) {
      await rest('/rest/v1/rpc/zn_save_e2ee_identity', {
        method: 'POST', body: { p_public_key: publicKey, p_backup: backup }, expectedUserId
      });
    },

    async signIn(email, password) {
      const data = await rest('/auth/v1/token?grant_type=password', {
        method: 'POST',
        auth: false,
        body: { email, password }
      });
      const sess = writeSession(data);
      if (!sess) throw new Error('Falha ao iniciar sessão.');
      return sess;
    },

    async signUp(email, password) {
      const data = await rest('/auth/v1/signup', {
        method: 'POST',
        auth: false,
        body: { email, password }
      });
      if (data?.access_token && data?.user?.id) {
        writeSession(data);
        return true;
      }
      return false;
    },

    async signOut() {
      const sess = readSession();
      if (sess?.accessToken) {
        await fetch(`${BASE_URL}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${sess.accessToken}`
          }
        }).catch(() => {});
      }
      clearSession();
    },

    async getProfile() {
      const sess = await refreshIfNeeded();
      if (!sess) return null;
      const rows = await rest(`/rest/v1/profiles?id=eq.${encodeURIComponent(sess.userId)}&select=*`);
      return Array.isArray(rows) ? rows[0] || null : null;
    },

    async saveProfile(nickname) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      const clean = String(nickname || '').trim().toLowerCase().replace(/^@/, '');
      const rows = await rest('/rest/v1/profiles?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: { id: sess.userId, nickname: clean }
      });
      return Array.isArray(rows) ? rows[0] : rows;
    },

    async isAdmin() {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta para verificar o acesso administrativo.');
      const rows = await rest(`/rest/v1/zapnick_admins?user_id=eq.${encodeURIComponent(sess.userId)}&select=user_id&limit=1`);
      const current = readSession();
      if (current?.userId !== sess.userId || current?.accessToken !== sess.accessToken) {
        throw new Error('A sessão mudou durante a verificação administrativa.');
      }
      if (!Array.isArray(rows) || rows.some(row => row?.user_id !== sess.userId)) {
        throw new Error('Resposta inválida ao verificar o acesso administrativo.');
      }
      return rows.length === 1;
    },

    async getVipStatus() {
      const prof = await this.getProfile();
      return Boolean(prof?.is_vip) || Date.parse(prof?.vip_until) > Date.now();
    },

    async getSemiStatus() {
      const prof = await this.getProfile();
      return Date.parse(prof?.semi_until) > Date.now();
    },

    async createMercadoPagoCheckout(plan, email) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      const returnUrl = window.__ZN_TEST_MODE ? 'https://zapnick.com.br/test/' : 'https://zapnick.com.br/';
      const data = await rest('/functions/v1/mercadopago', { method: 'POST', body: { plan, email, return_url: returnUrl } });
      if (!/^https:\/\/(www\.)?mercadopago\.com(\.br)?\//.test(data?.url)) throw new Error('Resposta inválida do Mercado Pago.');
      return data.url;
    },

    async createLiveToken(room, role, context = 'private') {
      const cleanRoom = String(room || '').trim();
      let sess = readSession();
      if (!sess || (sess.expiresAt && Date.now() >= sess.expiresAt)) sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      if (!/^(?:live|call_video)_[a-f0-9]{16}$|^call_audio_(?:private|group)_[a-f0-9]{16}$/.test(cleanRoom)) {
        throw new Error('Código de sala inválido.');
      }
      const isLive = cleanRoom.startsWith('live_');
      if ((role === 'host' && !isLive) || (role === 'audience' && !isLive) ||
          (role === 'participant' && isLive) ||
          !['host', 'audience', 'participant'].includes(role)) {
        throw new Error('Tipo de participação inválido para esta sala.');
      }
      if (!['private', 'group'].includes(context)) throw new Error('Tipo de conversa inválido.');
      const data = await rest('/functions/v1/livekit-token', {
        method: 'POST',
        auth: false,
        headers: { Authorization: `Bearer ${sess.accessToken}` },
        body: { room: cleanRoom, role, context, e2ee: 1 }
      });
      const current = readSession();
      if (current?.userId !== sess.userId || current?.accessToken !== sess.accessToken) {
        throw new Error('A conta mudou ou a sessão expirou durante a conexão.');
      }
      if (typeof data?.token !== 'string' || !/^wss:\/\//.test(data?.url || '')) {
        throw new Error('Resposta inválida do serviço de chamadas.');
      }
      return { token: data.token, url: data.url };
    },

    async getPaymentSettings() {
      const rows = await rest('/rest/v1/zapnick_payment_settings?id=eq.1&select=pix_key,cash_instructions');
      if (!Array.isArray(rows)) throw new Error('Resposta inválida das informações de doação.');
      const row = rows[0] || {};
      return { pixKey: row.pix_key || '', cashInstructions: row.cash_instructions || '' };
    },

    async savePaymentSettings(pixKey, cashInstructions) {
      await rest('/rest/v1/rpc/zapnick_save_payment_settings', {
        method: 'POST',
        body: {
          p_pix_key: String(pixKey || '').trim(),
          p_cash_instructions: String(cashInstructions || '').trim()
        }
      });
    },

    async listCommunities(showAdult = false) {
      const rows = await rest('/rest/v1/rpc/zn_list_communities', {
        method: 'POST', body: { p_show_adult: Boolean(showAdult) }
      });
      if (!Array.isArray(rows)) throw new Error('Resposta inválida ao carregar comunidades.');
      return rows;
    },

    async getCommunityFeed(communityId, showAdult = false) {
      const rows = await rest('/rest/v1/rpc/zn_community_feed', {
        method: 'POST',
        body: { p_community_id: communityId, p_show_adult: Boolean(showAdult) }
      });
      if (!Array.isArray(rows)) throw new Error('Resposta inválida ao carregar publicações.');
      return rows;
    },

    async getCommunityComments(postId, showAdult = false) {
      const rows = await rest('/rest/v1/rpc/zn_community_comments', {
        method: 'POST',
        body: { p_post_id: postId, p_show_adult: Boolean(showAdult) }
      });
      if (!Array.isArray(rows)) throw new Error('Resposta inválida ao carregar comentários.');
      return rows;
    },

    async confirmAdult() {
      await rest('/rest/v1/rpc/zn_confirm_adult', { method: 'POST', body: {} });
    },

    async createCommunityPost(communityId, title, body) {
      return rest('/rest/v1/rpc/zn_create_community_post', {
        method: 'POST', body: { p_community_id: communityId, p_title: title, p_body: body }
      });
    },

    async commentCommunityPost(postId, body, showAdult = false) {
      return rest('/rest/v1/rpc/zn_comment_community_post', {
        method: 'POST', body: { p_post_id: postId, p_body: body, p_show_adult: Boolean(showAdult) }
      });
    },

    async toggleCommunityLike(postId, showAdult = false) {
      return rest('/rest/v1/rpc/zn_toggle_community_like', {
        method: 'POST', body: { p_post_id: postId, p_show_adult: Boolean(showAdult) }
      });
    },

    async listSocialGroups(showAdult = false) {
      const rows = await rest('/rest/v1/rpc/zn_list_chat_groups', {
        method: 'POST', body: { p_show_adult: Boolean(showAdult) }
      });
      if (!Array.isArray(rows)) throw new Error('Resposta inválida ao carregar grupos.');
      return rows;
    },

    async createSocialGroup(name, category, isPublic = true, isAdult = false) {
      return rest('/rest/v1/rpc/zn_create_chat_group', {
        method: 'POST',
        body: { p_name: name, p_category: category, p_is_public: Boolean(isPublic), p_is_adult: Boolean(isAdult) }
      });
    },

    async joinSocialGroup(groupId, showAdult = false) {
      await rest('/rest/v1/rpc/zn_join_chat_group', {
        method: 'POST', body: { p_group_id: groupId, p_show_adult: Boolean(showAdult) }
      });
    },

    async listSocialGroupE2EEKeys(groupId, expectedUserId) {
      const rows = await rest('/rest/v1/rpc/zn_list_chat_group_e2ee_keys', {
        method: 'POST', body: { p_group_id: groupId }, expectedUserId
      });
      if (!Array.isArray(rows)) throw new Error('Resposta inválida das chaves do grupo.');
      return rows;
    },

    async inviteSocialGroupMember(groupId, nickname) {
      await rest('/rest/v1/rpc/zn_invite_chat_group_member', {
        method: 'POST',
        body: { p_group_id: groupId, p_nickname: String(nickname || '').trim().replace(/^@/, '').toLowerCase() }
      });
    },

    async getSocialGroupMessages(groupId) {
      const rows = await rest(`/rest/v1/zn_chat_group_messages?group_id=eq.${encodeURIComponent(groupId)}&select=id,group_id,sender_id,ciphertext,created_at&order=created_at.desc,id.desc&limit=200`);
      const messages = Array.isArray(rows) ? rows.reverse() : [];
      const ids = [...new Set(messages.map(row => row.sender_id).filter(Boolean))];
      if (!ids.length) return messages;
      const profiles = await rest(`/rest/v1/profiles?id=in.(${ids.map(encodeURIComponent).join(',')})&select=id,nickname`);
      const names = new Map((Array.isArray(profiles) ? profiles : []).map(profile => [profile.id, profile.nickname]));
      return messages.map(row => ({ ...row, sender_nickname: names.get(row.sender_id) || 'membro' }));
    },

    async sendSocialGroupMessage(groupId, ciphertext, expectedUserId) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      if (expectedUserId && sess.userId !== expectedUserId) throw new Error('A conta mudou durante o envio. Tente novamente.');
      await rest('/rest/v1/zn_chat_group_messages', {
        method: 'POST',
        body: { group_id: groupId, sender_id: sess.userId, ciphertext },
        expectedUserId: expectedUserId || sess.userId
      });
    },

    // === AMIGOS E CONVITES (NOTIFICAÇÃO E DM EM TEMPO REAL) ===
    async sendFriendRequest(nickname) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      const nick = String(nickname || '').trim().toLowerCase().replace(/^@/, '');
      const found = await rest(`/rest/v1/profiles?nickname=eq.${encodeURIComponent(nick)}&select=id,nickname`);
      const target = Array.isArray(found) ? found[0] : null;
      if (!target) throw new Error(`Usuário @${nick} não encontrado. Ele precisa criar a conta no ZapNick primeiro.`);
      if (target.id === sess.userId) throw new Error('Você não pode adicionar a si mesmo.');

      const existing = await rest(
        `/rest/v1/friendships?or=(and(requester_id.eq.${sess.userId},addressee_id.eq.${target.id}),and(requester_id.eq.${target.id},addressee_id.eq.${sess.userId}))&select=*`
      );
      if (Array.isArray(existing) && existing.length) {
        const row = existing[0];
        if (row.status === 'accepted') return row;
        if (row.addressee_id === sess.userId) {
          await this.acceptFriendRequest(row.id);
          return row;
        }
        throw new Error(`Você já enviou um convite para @${nick}. Aguarde aceitar.`);
      }

      await rest('/rest/v1/friendships', {
        method: 'POST',
        body: { requester_id: sess.userId, addressee_id: target.id, status: 'pending' }
      });
    },

    async getFriendData() {
      const sess = await refreshIfNeeded();
      if (!sess) return { requests: [], friends: [] };
      const uid = sess.userId;
      const rows = await rest(`/rest/v1/friendships?or=(requester_id.eq.${uid},addressee_id.eq.${uid})&select=*`);
      if (!Array.isArray(rows) || !rows.length) return { requests: [], friends: [] };

      const otherIds = [...new Set(rows.map(r => (r.requester_id === uid ? r.addressee_id : r.requester_id)))];
      const profs = await rest(`/rest/v1/profiles?id=in.(${otherIds.join(',')})&select=id,nickname`);
      const nickMap = new Map((Array.isArray(profs) ? profs : []).map(p => [p.id, p.nickname]));

      const requests = rows
        .filter(r => r.addressee_id === uid && r.status === 'pending')
        .map(r => ({ id: r.id, nickname: nickMap.get(r.requester_id) || 'usuario' }));

      const friends = rows
        .filter(r => r.status === 'accepted')
        .map(r => {
          const fid = r.requester_id === uid ? r.addressee_id : r.requester_id;
          return { id: fid, nickname: nickMap.get(fid) || 'amigo' };
        });

      return { requests, friends };
    },

    async acceptFriendRequest(requestId) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      await rest(`/rest/v1/friendships?id=eq.${encodeURIComponent(requestId)}&addressee_id=eq.${encodeURIComponent(sess.userId)}`, {
        method: 'PATCH',
        body: { status: 'accepted' }
      });
    },

    async getOrCreateFriendRoom(friendId) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      return [sess.userId, String(friendId)].sort().join('_');
    },

    async getDirectMessages(roomId) {
      const rows = await rest(`/rest/v1/direct_messages?room_id=eq.${encodeURIComponent(roomId)}&order=created_at.desc,id.desc&limit=200`);
      return Array.isArray(rows) ? rows.reverse() : [];
    },

    async sendDirectMessage(roomId, ciphertext) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      await rest('/rest/v1/direct_messages', {
        method: 'POST',
        body: { room_id: roomId, sender_id: sess.userId, ciphertext }
      });
    },

    // === GRUPOS PRIVADOS NA NUVEM (VIP / ADM) ===
    async listGroups() {
      const sess = await refreshIfNeeded();
      if (!sess) return [];
      const [groups, mems] = await Promise.all([
        rest('/rest/v1/groups?select=*&order=created_at.desc'),
        rest(`/rest/v1/group_members?user_id=eq.${encodeURIComponent(sess.userId)}&select=group_id`)
      ]);
      const joined = new Set((Array.isArray(mems) ? mems : []).map(m => m.group_id));
      return (Array.isArray(groups) ? groups : []).map(g => ({ ...g, is_member: joined.has(g.id) }));
    },

    async createPrivateGroup(name) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      const rows = await rest('/rest/v1/groups', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: { name, created_by: sess.userId }
      });
      const grp = Array.isArray(rows) ? rows[0] : rows;
      await this.joinGroup(grp.id);
      return grp.id;
    },

    async joinGroup(groupId) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      await rest('/rest/v1/group_members?on_conflict=group_id,user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates' },
        body: { group_id: groupId, user_id: sess.userId }
      });
    },

    async getGroupMessages(groupId) {
      const rows = await rest(`/rest/v1/group_messages?group_id=eq.${encodeURIComponent(groupId)}&order=created_at.desc,id.desc&limit=200`);
      return Array.isArray(rows) ? rows.reverse() : [];
    },

    async sendGroupMessage(groupId, ciphertext) {
      const sess = await refreshIfNeeded();
      if (!sess) throw new Error('Entre na conta primeiro.');
      const prof = await this.getProfile();
      await rest('/rest/v1/group_messages', {
        method: 'POST',
        body: {
          group_id: groupId,
          sender_id: sess.userId,
          sender_nickname: prof?.nickname || 'membro',
          ciphertext
        }
      });
    },

    normalizeLiveWallUrl(value) {
      let url;
      try { url = new URL(String(value || '').trim()); } catch { throw new Error('Informe um link HTTPS válido.'); }
      if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.href.length > 2048) {
        throw new Error('Informe um link HTTPS válido, sem usuário ou senha.');
      }
      return url.href;
    },

    async getLiveWall() {
      const rows = await rest('/rest/v1/zapnick_live_wall?select=id,author_id,title,url,created_at&order=created_at.desc,id.desc&limit=50', { auth: false });
      if (!Array.isArray(rows)) throw new Error('Resposta inválida ao carregar o mural.');
      return rows;
    },

    async addLiveWallEntry(title, link) {
      const cleanTitle = String(title || '').trim();
      if (cleanTitle.length < 3 || cleanTitle.length > 120) throw new Error('O título deve ter entre 3 e 120 caracteres.');
      const url = this.normalizeLiveWallUrl(link);
      await rest('/rest/v1/zapnick_live_wall', {
        method: 'POST',
        body: { title: cleanTitle, url }
      });
    },

    async removeLiveWallEntry(id) {
      const rows = await rest(`/rest/v1/zapnick_live_wall?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=representation' }
      });
      if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Não foi possível remover a divulgação. Atualize o mural.');
    },

    // === EXCLUIR PRÓPRIA CONTA ===
    async deleteAccount() {
      await rest('/rest/v1/rpc/delete_my_account', {
        method: 'POST',
        body: {}
      });
    }
  };
})();

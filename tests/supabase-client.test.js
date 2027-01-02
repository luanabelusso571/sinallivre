'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function createClient(replies) {
  const calls = [];
  let now = 100000;
  class Clock extends Date {
    static now() { return now; }
  }
  const context = vm.createContext({
    Date: Clock,
    URL,
    fetch: async (url, options) => {
      calls.push({ url, options });
      const reply = await replies.shift();
      if (reply instanceof Error) throw reply;
      assert.ok(reply, 'unexpected network request');
      return { ok: reply.status < 400, status: reply.status, text: async () => reply.body ? JSON.stringify(reply.body) : '' };
    }
  });
  vm.runInContext(fs.readFileSync('supabase-client.js', 'utf8') + '\nglobalThis.client = ZapNickCloud;', context);
  return { client: context.client, calls, advance: ms => { now += ms; } };
}

test('group discovery, membership and invitations use the authenticated server APIs', async () => {
  const id = 'e44ff4cb-24ab-4bdf-b390-65f34ba00001';
  const user = '11111111-1111-4111-8111-111111111111';
  const { client, calls } = createClient([
    { status:200, body:{ access_token:'token', expires_in:60, user:{ id:user } } },
    { status:200, body:[{ id, name:'Universo', is_public:true, owner_id:null, is_member:false, invited:false }] },
    { status:200 }, { status:200 }, { status:200, body:id }
  ]);
  await assert.rejects(client.listGroups(), /Entre na sua conta/);
  await client.signIn('alice@example.test', 'password');
  assert.equal((await client.listGroups())[0].id, id);
  await client.joinGroup(id);
  await client.inviteGroupMember(id, '@BRUNO');
  assert.equal(await client.createPrivateGroup(' Amigos '), id);
  assert.deepEqual(JSON.parse(calls[3].options.body), { p_group_id:id, p_nickname:'bruno' });
  assert.deepEqual(JSON.parse(calls[4].options.body), { p_name:'Amigos' });
  await assert.rejects(client.joinGroup('not-a-uuid'), /Grupo inválido/);
});

test('group message requests resolve senders and only send the provided envelope', async () => {
  const id = 'e44ff4cb-24ab-4bdf-b390-65f34ba00001';
  const sender = '11111111-1111-4111-8111-111111111111';
  const messageId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const envelope = { version:1, iv:'abc', ciphertext:'encrypted' };
  const { client, calls } = createClient([
    { status:200, body:{ access_token:'token', expires_in:60, user:{ id:sender } } },
    { status:200, body:[{ id:messageId, sender_id:sender, ciphertext:envelope, created_at:'2026-01-01' }] },
    { status:200, body:[{ id:sender, nickname:'alice' }] },
    { status:201 }
  ]);
  await client.signIn('alice@example.test', 'password');
  assert.equal((await client.getGroupMessages(id))[0].sender_nickname, 'alice');
  await client.sendGroupMessage(id, envelope);
  assert.deepEqual(JSON.parse(calls[3].options.body), { group_id:id, sender_id:sender, ciphertext:envelope });
});

test('sign-in and profile requests use an in-memory authenticated session', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [{ nickname: 'alice' }] },
    { status: 201, body: [{ id:'user-id', nickname:'alice' }] }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  assert.equal(new URL(calls[0].url).origin, 'https://ommibdidkjftxudogzbw.supabase.co');
  assert.equal((await client.getProfile()).nickname, 'alice');
  await client.saveProfile('alice');
  assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
  assert.equal(calls[2].options.headers.Prefer, 'resolution=merge-duplicates,return=representation');
  assert.equal(JSON.parse(calls[2].options.body).id, 'user-id');
});

test('a profile write must be confirmed for the current account and nickname', async () => {
  for (const body of [undefined, [], [{ id:'another-user', nickname:'alice' }], [{ id:'user-id', nickname:'bob' }]]) {
    const { client } = createClient([
      { status:200, body:{ access_token:'token', expires_in:60, user:{ id:'user-id' } } },
      { status:201, body },
    ]);
    await client.signIn('alice@example.test', 'password');
    await assert.rejects(client.saveProfile('alice'), /confirmar o registro/);
  }
});

test('duplicate nicknames are rejected and do not clear a valid session', async () => {
  const { client } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 409, body: { code: '23505', message: 'duplicate' } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(client.saveProfile('taken'), /apelido já está em uso/);
  assert.ok(client.getSession());
});

test('profile reads and writes cannot complete for a different signed-in account', async () => {
  for (const action of ['getProfile', 'saveProfile']) {
    let finish;
    const pendingReply = new Promise(resolve => { finish = resolve; });
    const { client } = createClient([
      { status:200, body:{ access_token:'old-token', expires_in:60, user:{ id:'old-user' } } },
      pendingReply,
      { status:200, body:{ access_token:'new-token', expires_in:60, user:{ id:'new-user' } } },
    ]);
    await client.signIn('old@example.test', 'password');
    const pending = action === 'getProfile' ? client.getProfile() : client.saveProfile('alice');
    await client.signIn('new@example.test', 'password');
    finish(action === 'getProfile' ? { status:200, body:[{ nickname:'alice' }] } : { status:201 });
    await assert.rejects(pending, /conta mudou/);
    assert.equal(client.getSession().userId, 'new-user');
  }
});

test('confirmation-required signup does not create a session', async () => {
  const { client, calls } = createClient([{ status: 200, body: { user: { id: 'user-id' } } }]);
  assert.equal(await client.signUp('alice@example.test', 'test-password'), false);
  assert.equal(client.getSession(), null);
  const signupUrl = new URL(calls[0].url);
  assert.equal(signupUrl.pathname, '/auth/v1/signup');
  assert.equal(signupUrl.searchParams.get('redirect_to'), 'https://luanabelusso571.github.io/sinallivre/');
});

test('resend confirmation validates email and requests a signup link for the app', async () => {
  const { client, calls } = createClient([{ status: 200 }]);
  await assert.rejects(client.resendSignupConfirmation('invalid-email'), /e-mail válido/);
  assert.equal(calls.length, 0);
  await client.resendSignupConfirmation(' alice@example.test ');
  const resendUrl = new URL(calls[0].url);
  assert.equal(resendUrl.pathname, '/auth/v1/resend');
  assert.equal(resendUrl.searchParams.get('redirect_to'), 'https://luanabelusso571.github.io/sinallivre/');
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    type: 'signup',
    email: 'alice@example.test'
  });
});

test('expired sessions cannot update profiles and explicit sign-out clears expiration', async () => {
  const { client, calls, advance } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 1, user: { id: 'user-id' } } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  advance(1000);
  assert.equal(client.isExpired(), true);
  await assert.rejects(client.saveProfile('alice'), /Entre na sua conta novamente/);
  assert.equal(calls.length, 1);
  await client.signOut();
  assert.equal(client.isExpired(), false);
});

test('network errors during logout still remove the local session', async () => {
  const { client } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    new Error('offline')
  ]);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(client.signOut(), /conectar ao Supabase/);
  assert.equal(client.getSession(), null);
});

test('VIP status requires a session and uses the server membership', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [] },
    { status: 200, body: [{ user_id: 'user-id' }] },
    { status: 200, body: [{ user_id: 'another-user' }] }
  ]);
  await assert.rejects(client.getVipStatus(), /Entre na sua conta/);
  await client.signIn('alice@example.test', 'test-password');
  assert.equal(await client.getVipStatus(), false);
  assert.equal(await client.getVipStatus(), true);
  await assert.rejects(client.getVipStatus(), /Resposta inválida/);
  assert.match(calls[1].url, /zapnick_vip_memberships/);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
});

test('admin access is read from the server and scoped to the signed-in user', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [{ user_id: 'user-id' }] },
    { status: 200, body: [] },
    { status: 200, body: [{ user_id: 'another-user' }] }
  ]);
  await assert.rejects(client.isAdmin(), /Entre na sua conta/);
  await client.signIn('alice@example.test', 'test-password');
  assert.equal(await client.isAdmin(), true);
  assert.equal(await client.isAdmin(), false);
  await assert.rejects(client.isAdmin(), /Resposta inválida ao verificar o acesso administrativo/);
  assert.match(calls[1].url, /zapnick_admins\?user_id=eq\.user-id/);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
});

test('admin lookup cannot grant access after the authenticated account changes', async () => {
  let finishAdminLookup;
  const pendingAdminLookup = new Promise(resolve => { finishAdminLookup = resolve; });
  const { client } = createClient([
    { status: 200, body: { access_token: 'first-token', expires_in: 60, user: { id: 'first-user' } } },
    pendingAdminLookup,
    { status: 200, body: { access_token: 'second-token', expires_in: 60, user: { id: 'second-user' } } }
  ]);
  await client.signIn('first@example.test', 'test-password');
  const lookup = client.isAdmin();
  await client.signIn('second@example.test', 'test-password');
  finishAdminLookup({ status: 200, body: [{ user_id: 'first-user' }] });
  await assert.rejects(lookup, /A conta mudou ou a sessão expirou/);
});

test('VIP status is not returned when the signed-in account changes', async () => {
  let resolveStatus;
  const status = new Promise(resolve => { resolveStatus = resolve; });
  const { client } = createClient([
    { status: 200, body: { access_token: 'old-token', expires_in: 60, user: { id: 'old-user' } } },
    status,
    { status: 200, body: { access_token: 'new-token', expires_in: 60, user: { id: 'new-user' } } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  const pending = client.getVipStatus();
  await client.signIn('carol@example.test', 'test-password');
  resolveStatus({ status: 200, body: [{ user_id: 'old-user' }] });
  await assert.rejects(pending, /conta mudou/);
});

test('direct message rooms can only be requested while signed in and validate server IDs', async () => {
  const room = '33333333-3333-4333-8333-333333333333';
  const friend = '22222222-2222-4222-8222-222222222222';
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: room },
    { status: 200, body: 'invalid' }
  ]);
  await assert.rejects(client.getOrCreateFriendRoom(friend), /Entre na sua conta/);
  await client.signIn('alice@example.test', 'test-password');
  assert.equal(await client.getOrCreateFriendRoom(friend), room);
  assert.equal(calls[1].url.endsWith('/rpc/zapnick_get_or_create_friend_room'), true);
  assert.deepEqual(JSON.parse(calls[1].options.body), { friend });
  await assert.rejects(client.getOrCreateFriendRoom(friend), /conversa válida/);
});

test('direct messages load chronologically and send only encrypted payloads as the current user', async () => {
  const room = '33333333-3333-4333-8333-333333333333';
  const first = { id: 'message-1', sender_id: 'friend-id', ciphertext: { version: 1 }, created_at: '2026-01-01T00:00:00Z' };
  const second = { id: 'message-2', sender_id: 'user-id', ciphertext: { version: 1 }, created_at: '2026-01-01T00:00:01Z' };
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [second, first] },
    { status: 201 }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  assert.deepEqual(JSON.parse(JSON.stringify(await client.getDirectMessages(room))), [first, second]);
  const ciphertext = { version: 1, iv: 'private-iv', ciphertext: 'encrypted-only' };
  await client.sendDirectMessage(room, ciphertext);
  assert.match(calls[1].url, /order=created_at.desc&limit=200/);
  assert.deepEqual(JSON.parse(calls[2].options.body), {
    room_id: room, sender_id: 'user-id', ciphertext
  });
  assert.equal(calls[2].options.headers.Authorization, 'Bearer test-token');
  await assert.rejects(client.getDirectMessages('not-a-room'), /Conversa inválida/);
  await assert.rejects(client.sendDirectMessage(room, 'plaintext'), /Mensagem ou conversa inválida/);
});

test('conversation key backups are encrypted records scoped to the signed-in user', async () => {
  const room = '33333333-3333-4333-8333-333333333333';
  const wrappedKey = { version: 1, salt: 'salt', iv: 'iv', ciphertext: 'encrypted-key' };
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 201 },
    { status: 200, body: [{ wrapped_key: wrappedKey }] },
    { status: 204 }
  ]);
  await assert.rejects(client.getConversationKeyBackup(room), /Entre na sua conta/);
  await client.signIn('alice@example.test', 'test-password');
  await client.saveConversationKeyBackup(room, wrappedKey);
  assert.deepEqual(JSON.parse(JSON.stringify(await client.getConversationKeyBackup(room))), wrappedKey);
  await client.deleteConversationKeyBackup(room);
  assert.equal(calls[1].url.includes('on_conflict=room_id,user_id'), true);
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    room_id: room, user_id: 'user-id', wrapped_key: wrappedKey
  });
  assert.match(calls[2].url, new RegExp(`user_id=eq\\.user-id`));
  assert.equal(calls[3].options.method, 'DELETE');
  await assert.rejects(client.saveConversationKeyBackup('invalid', wrappedKey), /Recuperação da chave inválida/);
});

test('LiveKit token requests validate the exact room and role and use the authenticated session', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: { token: 'livekit-jwt', url: 'wss://livekit.example.test' } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(client.createLiveToken('live_0123456789abcdef!', 'host'), /Código de sala inválido/);
  await assert.rejects(client.createLiveToken('call_audio_private_0123456789abcdef', 'host'), /Tipo de participação inválido/);
  const result = await client.createLiveToken(' live_0123456789abcdef ', 'host');
  assert.equal(result.token, 'livekit-jwt');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
  assert.equal(JSON.parse(calls[1].options.body).room, 'live_0123456789abcdef');
  assert.equal(JSON.parse(calls[1].options.body).role, 'host');
  assert.equal(JSON.parse(calls[1].options.body).context, 'private');
  assert.equal(JSON.parse(calls[1].options.body).e2ee, 1);
});

test('LiveKit errors are shown and a token cannot outlive its account', async () => {
  let finishToken;
  const pendingToken = new Promise(resolve => { finishToken = resolve; });
  const { client } = createClient([
    { status: 200, body: { access_token: 'first-token', expires_in: 60, user: { id: 'first-user' } } },
    { status: 503, body: { error: 'O serviço de chamadas não está configurado.' } },
    pendingToken,
    { status: 200, body: { access_token: 'second-token', expires_in: 60, user: { id: 'second-user' } } }
  ]);
  await client.signIn('first@example.test', 'test-password');
  await assert.rejects(client.createLiveToken('live_0123456789abcdef', 'host'), /serviço de chamadas não está configurado/);
  const pending = client.createLiveToken('live_0123456789abcdef', 'host');
  await client.signIn('second@example.test', 'test-password');
  finishToken({ status: 200, body: { token: 'old-token', url: 'wss://livekit.example.test' } });
  await assert.rejects(pending, /conta mudou ou a sessão expirou/);
});

test('community, group chat, and donation requests use authenticated server APIs', async () => {
  const groupId = 'e44ff4cb-24ab-4bdf-b390-65f34ba00001';
  const { client, calls } = createClient([
    { status:200, body:{ access_token:'token', expires_in:3600, user:{ id:'user-id' } } },
    { status:200, body:[] },
    { status:200, body:[] },
    { status:200, body:[{ id:groupId, is_member:true }] },
    { status:200, body:groupId },
    { status:204 },
    { status:200, body:[{ pix_key:'pix-key', cash_instructions:'instructions' }] },
    { status:204 }
  ]);
  await client.signIn('alice@example.test', 'password');
  await client.listCommunities(false);
  await client.getCommunityFeed('community-id');
  await client.listSocialGroups();
  await client.createSocialGroup('Autismo', 'Neurodiversidade');
  await client.joinSocialGroup(groupId);
  const paymentSettings = await client.getPaymentSettings();
  await client.savePaymentSettings(' pix-key ', ' instructions ');

  assert.match(calls[1].url, /rpc\/zn_list_communities$/);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer token');
  assert.deepEqual(JSON.parse(calls[1].options.body), { p_show_adult:false });
  assert.match(calls[2].url, /rpc\/zn_community_feed$/);
  assert.deepEqual(JSON.parse(calls[2].options.body), { p_community_id:'community-id', p_show_adult:false });
  assert.match(calls[3].url, /rpc\/zn_list_chat_groups$/);
  assert.match(calls[4].url, /rpc\/zn_create_chat_group$/);
  assert.deepEqual(JSON.parse(calls[4].options.body), {
    p_name:'Autismo', p_category:'Neurodiversidade', p_is_public:true, p_is_adult:false
  });
  assert.match(calls[5].url, /rpc\/zn_join_chat_group$/);
  assert.equal(paymentSettings.pixKey, 'pix-key');
  assert.equal(paymentSettings.cashInstructions, 'instructions');
  assert.match(calls[6].url, /zapnick_payment_settings\?id=eq\.1/);
  assert.match(calls[7].url, /rpc\/zapnick_save_payment_settings$/);
  assert.deepEqual(JSON.parse(calls[7].options.body), {
    p_pix_key:'pix-key', p_cash_instructions:'instructions'
  });
});

test('E2EE identity backup and group recipient keys stay behind authenticated RPCs', async () => {
  const publicKey = { kty:'EC', crv:'P-256', x:'x-value', y:'y-value' };
  const backup = { v:1, salt:'salt', iv:'iv', ciphertext:'encrypted' };
  const { client, calls } = createClient([
    { status:200, body:{ access_token:'token', expires_in:3600, user:{ id:'user-id' } } },
    { status:200, body:{ public_key:publicKey, backup } },
    { status:204 },
    { status:200, body:[{ user_id:'user-id', public_key:publicKey }] }
  ]);
  await client.signIn('alice@example.test', 'password');
  assert.equal(JSON.stringify(await client.getE2EEIdentity('user-id')), JSON.stringify({ public_key:publicKey, backup }));
  await client.saveE2EEIdentity(publicKey, backup, 'user-id');
  assert.equal(JSON.stringify(await client.listSocialGroupE2EEKeys('group-id', 'user-id')), JSON.stringify([{ user_id:'user-id', public_key:publicKey }]));

  assert.match(calls[1].url, /rpc\/zn_get_my_e2ee_identity$/);
  assert.deepEqual(JSON.parse(calls[1].options.body), {});
  assert.match(calls[2].url, /rpc\/zn_save_e2ee_identity$/);
  assert.deepEqual(JSON.parse(calls[2].options.body), { p_public_key:publicKey, p_backup:backup });
  assert.match(calls[3].url, /rpc\/zn_list_chat_group_e2ee_keys$/);
  assert.deepEqual(JSON.parse(calls[3].options.body), { p_group_id:'group-id' });
  await assert.rejects(client.getE2EEIdentity('different-user'), /conta mudou/);
});

test('friend request looks up a nickname and sends the authenticated user ID', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [{ id: 'friend-id' }] },
    { status: 201 }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  await client.sendFriendRequest('bob');
  assert.match(calls[1].url, /nickname=eq\.bob/);
  assert.deepEqual(JSON.parse(calls[2].options.body), { sender_id: 'user-id', recipient_id: 'friend-id' });
  assert.equal(calls[2].options.headers.Authorization, 'Bearer test-token');
});

test('friend requests reject self and duplicate pending requests', async () => {
  const { client } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [{ id: 'user-id' }] },
    { status: 200, body: [{ id: 'friend-id' }] },
    { status: 409, body: { code: '23505', message: 'duplicate' } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(client.sendFriendRequest('alice'), /adicionar a si mesmo/);
  await assert.rejects(client.sendFriendRequest('bob'), /pedido pendente/);
});

test('friend request reports when the Supabase friendship schema is missing', async () => {
  const { client } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [{ id: 'friend-id' }] },
    { status: 404, body: { code: 'PGRST205', message: 'table missing' } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(
    client.sendFriendRequest('bob'),
    /Execute supabase\/friends\.sql depois de supabase\/schema\.sql/
  );
});

test('friendship results map request and friendship IDs to nicknames', async () => {
  const me = '11111111-1111-4111-8111-111111111111';
  const sender = '22222222-2222-4222-8222-222222222222';
  const friend = '33333333-3333-4333-8333-333333333333';
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: me } } },
    { status: 200, body: [{ sender_id: sender }] },
    { status: 200, body: [{ recipient_id: friend }] },
    { status: 200, body: [{ user_low: me, user_high: friend }] },
    { status: 200, body: [{ id: sender, nickname: 'bob' }, { id: friend, nickname: 'carol' }] }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  const data = await client.getFriendData();
  assert.equal(data.requests[0].nickname, 'bob');
  assert.equal(data.sentRequests[0].nickname, 'carol');
  assert.equal(data.friends[0].nickname, 'carol');
  assert.match(calls[1].url, new RegExp(`recipient_id=eq\\.${me}`));
  assert.match(calls[2].url, new RegExp(`sender_id=eq\\.${me}`));
  assert.match(calls[4].url, /zapnick_profiles\?id=in\./);
});

test('accepting a request requires an authenticated, valid requester ID', async () => {
  const sender = '22222222-2222-4222-8222-222222222222';
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 204 }
  ]);
  await assert.rejects(client.acceptFriendRequest(sender), /Entre na sua conta/);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(client.acceptFriendRequest('not-an-id'), /Pedido inválido/);
  await client.acceptFriendRequest(sender);
  assert.equal(JSON.parse(calls[1].options.body).requester, sender);
  assert.match(calls[1].url, /rpc\/zapnick_accept_friend_request$/);
});

test('a late unauthorized response cannot clear a newer session', async () => {
  let resolveOldRequest;
  const oldResponse = new Promise(resolve => { resolveOldRequest = resolve; });
  const { client } = createClient([
    { status: 200, body: { access_token: 'old-token', expires_in: 60, user: { id: 'old-user' } } },
    oldResponse,
    { status: 200, body: { access_token: 'new-token', expires_in: 60, user: { id: 'new-user' } } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  const oldRequest = client.sendFriendRequest('bob');
  await client.signIn('carol@example.test', 'test-password');
  resolveOldRequest({ status: 401, body: { message: 'expired' } });
  await assert.rejects(oldRequest, /expired/);
  assert.equal(client.getSession().userId, 'new-user');
});

test('friend request does not continue after the account changes during lookup', async () => {
  let resolveLookup;
  const lookup = new Promise(resolve => { resolveLookup = resolve; });
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'old-token', expires_in: 60, user: { id: 'old-user' } } },
    lookup,
    { status: 200, body: { access_token: 'new-token', expires_in: 60, user: { id: 'new-user' } } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  const pending = client.sendFriendRequest('bob');
  await client.signIn('carol@example.test', 'test-password');
  resolveLookup({ status: 200, body: [{ id: 'friend-id' }] });
  await assert.rejects(pending, /conta mudou/);
  assert.equal(calls.length, 3);
});

test('payment settings are fetched for the signed-in user and saved through the admin RPC', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [{ pix_key: 'owner@example.test', cash_instructions: 'Combine por e-mail.' }] },
    { status: 204 }
  ]);
  await assert.rejects(client.getPaymentSettings(), /Entre na sua conta/);
  await client.signIn('owner@example.test', 'test-password');
  assert.deepEqual(
    JSON.parse(JSON.stringify(await client.getPaymentSettings())),
    { pixKey: 'owner@example.test', cashInstructions: 'Combine por e-mail.' }
  );
  await client.savePaymentSettings(' owner@example.test ', ' Combine por e-mail. ');
  assert.match(calls[1].url, /zapnick_payment_settings/);
  assert.deepEqual(JSON.parse(calls[2].options.body), {
    p_pix_key: 'owner@example.test',
    p_cash_instructions: 'Combine por e-mail.'
  });
  assert.match(calls[2].url, /rpc\/zapnick_save_payment_settings$/);
});

test('payment requests validate user input and submit a fixed-method request to the server', async () => {
  const requestId = '44444444-4444-4444-8444-444444444444';
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: requestId }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(client.createPaymentRequest('cash', 'x'), /contato para confirmação/);
  assert.equal(await client.createPaymentRequest('pix', 'alice@example.test'), requestId);
  assert.match(calls[1].url, /rpc\/zapnick_request_payment$/);
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    p_method: 'pix',
    p_contact_reference: 'alice@example.test'
  });
});

test('admin payment queue validates pending rows and resolves account nicknames', async () => {
  const requestId = '44444444-4444-4444-8444-444444444444';
  const userId = '55555555-5555-4555-8555-555555555555';
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'admin-id' } } },
    { status: 200, body: [{
      id: requestId, user_id: userId, method: 'cash', amount_cents: 2990,
      contact_reference: '555-0100', status: 'pending', created_at: '2026-12-23T00:00:00Z'
    }] },
    { status: 200, body: [{ id: userId, nickname: 'alice' }] },
    { status: 204 }
  ]);
  await client.signIn('admin@example.test', 'test-password');
  const requests = await client.getPaymentRequests();
  assert.equal(requests[0].nickname, 'alice');
  assert.match(calls[1].url, /status=eq\.pending/);
  assert.match(calls[2].url, /zapnick_profiles\?id=in\./);
  await client.reviewPaymentRequest(requestId, true);
  assert.match(calls[3].url, /rpc\/zapnick_approve_payment_request$/);
  assert.deepEqual(JSON.parse(calls[3].options.body), { p_request_id: requestId });
});

test('payment request review rejects invalid IDs and decisions', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(client.reviewPaymentRequest('invalid', true), /Pedido de pagamento inválido/);
  await assert.rejects(client.reviewPaymentRequest('44444444-4444-4444-8444-444444444444', 'yes'), /Pedido de pagamento inválido/);
  assert.equal(calls.length, 1);
});

test('paid users submit their business details for moderation', async () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: userId } } },
    { status: 201 }
  ]);
  await assert.rejects(client.submitBusinessAd('Empresa', 'Descrição comercial', 'contato', ''), /Entre na sua conta/);
  await client.signIn('alice@example.test', 'test-password');
  await assert.rejects(client.submitBusinessAd('Empresa', 'Descrição comercial', 'contato', 'javascript:alert(1)'), /https/);
  await assert.rejects(client.submitBusinessAd('Empresa', 'Descrição comercial', 'contato', 'https://user:pass@example.test'), /sem usuário ou senha/);
  await client.submitBusinessAd(' Empresa ', ' Descrição comercial ', ' contato ', ' https://example.test/ ');
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    owner_id: userId,
    business_name: 'Empresa',
    description: 'Descrição comercial',
    contact: 'contato',
    website: 'https://example.test/'
  });
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
});

test('business lists reject invalid or cross-account records and cannot outlive a session change', async () => {
  const id = '22222222-2222-4222-8222-222222222222';
  const owner = '11111111-1111-4111-8111-111111111111';
  const ad = { id, owner_id: owner, business_name: 'Empresa', description: 'Descrição comercial',
    contact: 'Contato', website: '', status: 'pending', created_at: '2026-12-24T00:00:00Z' };
  let finish;
  const delayed = new Promise(resolve => { finish = resolve; });
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: owner } } },
    { status: 200, body: [ad] },
    { status: 200, body: [{ ...ad, owner_id: '33333333-3333-4333-8333-333333333333' }] },
    delayed,
    { status: 200, body: { access_token: 'other-token', expires_in: 60, user: { id: 'other-user' } } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  assert.equal((await client.getBusinessAds('mine'))[0].business_name, 'Empresa');
  assert.match(calls[1].url, /owner_id=eq\.11111111/);
  await assert.rejects(client.getBusinessAds('mine'), /Resposta inválida/);
  const pending = client.getBusinessAds('pending');
  await client.signIn('other@example.test', 'test-password');
  finish({ status: 200, body: [ad] });
  await assert.rejects(pending, /conta mudou/);
});

test('business moderation calls a server RPC and removal checks the affected row', async () => {
  const id = '22222222-2222-4222-8222-222222222222';
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'admin-id' } } },
    { status: 204 },
    { status: 200, body: [{ id }] },
    { status: 200, body: [] }
  ]);
  await client.signIn('admin@example.test', 'test-password');
  await client.reviewBusinessAd(id, true);
  assert.match(calls[1].url, /rpc\/zapnick_review_business_ad$/);
  assert.deepEqual(JSON.parse(calls[1].options.body), { p_ad_id: id, p_approve: true });
  await client.removeBusinessAd(id);
  assert.match(calls[2].url, /zapnick_business_ads\?id=eq\./);
  assert.equal(calls[2].options.method, 'DELETE');
  await assert.rejects(client.removeBusinessAd(id), /não encontrada ou remoção não autorizada/);
  await assert.rejects(client.reviewBusinessAd('bad-id', true), /Divulgação inválida/);
});

test('business lists paginate safely and process the oldest pending submissions first', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'admin-id' } } },
    { status: 200, body: [] }
  ]);
  await client.signIn('admin@example.test', 'test-password');
  await client.getBusinessAds('pending', 100);
  assert.match(calls[1].url, /order=created_at\.asc,id\.asc&limit=100&offset=100/);
  await assert.rejects(client.getBusinessAds('pending', -1), /Filtro de divulgações inválido/);
  assert.equal(calls.length, 2);
});

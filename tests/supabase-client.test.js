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
    fetch: async (url, options) => {
      calls.push({ url, options });
      const reply = replies.shift();
      if (reply instanceof Error) throw reply;
      assert.ok(reply, 'unexpected network request');
      return { ok: reply.status < 400, status: reply.status, text: async () => reply.body ? JSON.stringify(reply.body) : '' };
    }
  });
  vm.runInContext(fs.readFileSync('supabase-client.js', 'utf8') + '\nglobalThis.client = ZapNickCloud;', context);
  return { client: context.client, calls, advance: ms => { now += ms; } };
}

test('sign-in and profile requests use an in-memory authenticated session', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: [{ nickname: 'alice' }] },
    { status: 201 }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  assert.equal(new URL(calls[0].url).origin, 'https://ommibdidkjftxudogzbw.supabase.co');
  assert.equal((await client.getProfile()).nickname, 'alice');
  await client.saveProfile('alice');
  assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
  assert.equal(calls[2].options.headers.Prefer, 'resolution=merge-duplicates,return=minimal');
  assert.equal(JSON.parse(calls[2].options.body).id, 'user-id');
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

test('confirmation-required signup does not create a session', async () => {
  const { client } = createClient([{ status: 200, body: { user: { id: 'user-id' } } }]);
  assert.equal(await client.signUp('alice@example.test', 'test-password'), false);
  assert.equal(client.getSession(), null);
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

test('LiveKit token requests are authenticated and sanitize room names', async () => {
  const { client, calls } = createClient([
    { status: 200, body: { access_token: 'test-token', expires_in: 60, user: { id: 'user-id' } } },
    { status: 200, body: { token: 'livekit-jwt', url: 'wss://livekit.example.test' } }
  ]);
  await client.signIn('alice@example.test', 'test-password');
  const result = await client.createLiveToken(' live-room-123!@# ', 'host');
  assert.equal(result.token, 'livekit-jwt');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
  assert.equal(JSON.parse(calls[1].options.body).room, 'live-room-123');
  assert.equal(JSON.parse(calls[1].options.body).role, 'host');
});

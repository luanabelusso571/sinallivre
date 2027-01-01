'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function clientSetup(fetch) {
  const storage = new Map();
  const setSession = (userId, accessToken = 'token') => storage.set('zn_supabase_session_v1', JSON.stringify({
    userId, accessToken, expiresAt: Date.now() + 60000
  }));
  const context = vm.createContext({
    window: {}, URL, fetch,
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    }
  });
  vm.runInContext(fs.readFileSync('supabase-client.js', 'utf8'), context);
  return { client: context.window.ZapNickCloud, setSession };
}

test('administrator access comes from the authenticated server membership', async () => {
  const calls = [], responses = [[{ user_id: 'owner' }], [], [{ user_id: 'other' }]];
  const { client, setSession } = clientSetup(async (url, options) => {
    calls.push({ url, options });
    return { ok: true, text: async () => JSON.stringify(responses.shift()) };
  });
  await assert.rejects(client.isAdmin(), /Entre na conta/);
  setSession('owner');
  assert.equal(await client.isAdmin(), true);
  assert.equal(await client.isAdmin(), false);
  await assert.rejects(client.isAdmin(), /Resposta inválida/);
  assert.match(calls[0].url, /zapnick_admins\?user_id=eq\.owner/);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer token');
});

test('an administrator response cannot authorize a different signed-in account', async () => {
  let finish;
  const response = new Promise(resolve => { finish = resolve; });
  const { client, setSession } = clientSetup(async () => response);
  setSession('owner');
  const pending = client.isAdmin();
  await new Promise(resolve => setImmediate(resolve));
  setSession('other');
  finish({ ok: true, text: async () => JSON.stringify([{ user_id: 'owner' }]) });
  await assert.rejects(pending, /sessão mudou/);
});

test('a replaced session for the same account cannot reuse an old authorization response', async () => {
  let finish;
  const response = new Promise(resolve => { finish = resolve; });
  const { client, setSession } = clientSetup(async () => response);
  setSession('owner', 'old');
  const pending = client.isAdmin();
  await new Promise(resolve => setImmediate(resolve));
  setSession('owner', 'new');
  finish({ ok: true, text: async () => JSON.stringify([{ user_id: 'owner' }]) });
  await assert.rejects(pending, /sessão mudou/);
});

function uiSetup() {
  const html = fs.readFileSync('index.html', 'utf8');
  let session = null, reply = async () => false;
  const cloud = { getSession: () => session, isAdmin: () => reply() };
  const context = vm.createContext({ window: { ZapNickCloud: cloud }, ZapNickCloud: cloud, DB: { nick: 'lulu' } });
  vm.runInContext(
    'let adminAccess = false, adminUserId = null, adminAccessToken = null, paidAccess = false, admPreviewFree = false;\n' +
    'const CONFIG = { adminNick: "lulu" };\n' +
    'const normNick = s => String(s || "").toLowerCase();\n' +
    html.slice(html.indexOf('const hasCloud ='), html.indexOf('const save =')) +
    html.slice(html.indexOf('async function refreshAdminAccess()'), html.indexOf('async function syncAfterLogin(')) +
    '\nglobalThis.admin = { isRealAdmin, refreshAdminAccess };', context
  );
  return {
    ...context.admin,
    setSession: value => { session = value; },
    setReply: fn => { reply = fn; }
  };
}

test('the nickname alone never grants administration, and authorization follows the account', async () => {
  const app = uiSetup();
  assert.equal(app.isRealAdmin(), false);
  app.setSession({ userId: 'owner', accessToken: 'token', expiresAt: Date.now() + 60000 });
  app.setReply(async () => true);
  await app.refreshAdminAccess();
  assert.equal(app.isRealAdmin(), true);
  app.setSession({ userId: 'owner', accessToken: 'replacement', expiresAt: Date.now() + 60000 });
  assert.equal(app.isRealAdmin(), false);
  await app.refreshAdminAccess();
  assert.equal(app.isRealAdmin(), true);
  app.setSession({ userId: 'other', accessToken: 'other-token', expiresAt: Date.now() + 60000 });
  assert.equal(app.isRealAdmin(), false);
  app.setReply(async () => false);
  await app.refreshAdminAccess();
  assert.equal(app.isRealAdmin(), false);
});

test('failed authorization checks remove cached administrative access', async () => {
  const app = uiSetup();
  app.setSession({ userId: 'owner', accessToken: 'token', expiresAt: Date.now() + 60000 });
  app.setReply(async () => true);
  await app.refreshAdminAccess();
  app.setReply(async () => { throw new Error('offline'); });
  await assert.rejects(app.refreshAdminAccess(), /offline/);
  assert.equal(app.isRealAdmin(), false);
});

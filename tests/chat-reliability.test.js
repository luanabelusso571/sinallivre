'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

test('direct and group histories return the most recent messages in chronological order', async () => {
  const calls = [];
  const storage = new Map();
  const session = { accessToken: 'token', userId: 'user', expiresAt: Date.now() + 60000 };
  storage.set('zn_supabase_session_v1', JSON.stringify(session));
  const context = vm.createContext({
    window: {},
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    },
    fetch: async url => {
      calls.push(url);
      return { ok: true, text: async () => JSON.stringify([{ id: 'new' }, { id: 'old' }]) };
    }
  });
  vm.runInContext(fs.readFileSync('supabase-client.js', 'utf8'), context);
  for (const method of ['getDirectMessages', 'getGroupMessages']) {
    const messages = await context.window.ZapNickCloud[method]('room');
    assert.deepEqual(Array.from(messages, message => message.id), ['old', 'new']);
  }
  for (const url of calls) {
    assert.match(url, /order=created_at\.desc,id\.desc&limit=200/);
  }
});

test('a successful refresh replaces a previous loading error even when messages have not changed', async () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const box = { innerHTML: '', textContent: '', scrollHeight: 0 };
  let fails = true;
  const context = vm.createContext({
    DB: { activeRoom: 'dm_room', groups: [], nick: 'alice' },
    snapshots: new Map([['dm_room', 'message']]),
    $: () => box,
    isFreeRoom: () => true,
    isCloudRoom: () => true,
    hasCloud: () => true,
    ZapNickCloud: {
      getSession: () => ({ userId: 'alice' }),
      getDirectMessages: async () => {
        if (fails) throw new Error('offline');
        return [{ id: 'message', sender_id: 'alice', created_at: '2026-01-01', ciphertext: {} }];
      }
    },
    decryptRoomPayload: async () => ({ text: 'Olá' }),
    esc: value => String(value ?? ''),
    safeMedia: () => '',
    normNick: value => value,
    CONFIG: { adminNick: 'admin' }
  });
  vm.runInContext('let renderGen = 0;\n' +
    html.slice(html.indexOf('async function renderMsgs()'), html.indexOf('async function pushMsg(')) +
    '\nglobalThis.render = renderMsgs;', context);
  await context.render();
  assert.match(box.textContent, /offline/);
  fails = false;
  await context.render();
  assert.match(box.innerHTML, /Olá/);
  assert.doesNotMatch(box.innerHTML, /🔒/);
});

test('accepting a request never opens an unrelated friend', async () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const notices = [], opened = [];
  const context = vm.createContext({
    DB: { knownFriendIds: [] },
    ZapNickCloud: {
      acceptFriendRequest: async () => {},
      getFriendData: async () => ({ requests: [], friends: [{ id: 'other', nickname: 'outra' }] })
    },
    alertedReqIds: new Set(),
    hideInviteBanner() {}, updateReqBadges() {}, renderFriends() {}, save() {},
    normNick: value => value.toLowerCase(),
    ensureFriendChatRoom: async (...args) => opened.push(args),
    toast: message => notices.push(message)
  });
  vm.runInContext('let lastFriendData;\n' +
    html.slice(html.indexOf('async function acceptFr('), html.indexOf('async function openFr(')) +
    '\nglobalThis.accept = acceptFr;', context);
  await context.accept('request', 'alice');
  assert.equal(opened.length, 0);
  assert.match(notices[0], /Atualize a lista/);
});

test('adding a local contact does not imply an online invitation was sent', async () => {
  const html = fs.readFileSync('index.html', 'utf8');
  let banner;
  const input = { value: 'amigo' };
  const context = vm.createContext({
    DB: { nick: 'alice', localFriends: [] },
    $: () => input,
    normNick: value => value.toLowerCase(),
    hasCloud: () => false,
    save() {}, renderFriends() {}, esc: value => value,
    showInviteBanner: value => { banner = value; }
  });
  vm.runInContext(
    html.slice(html.indexOf('async function addFriend('), html.indexOf('async function acceptFr(')) +
    '\nglobalThis.add = addFriend;', context
  );
  await context.add();
  assert.match(banner.htmlText, /Nenhum convite foi enviado/);
  assert.match(banner.htmlText, /Entre na conta/);
});

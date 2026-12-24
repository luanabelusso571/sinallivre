'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup() {
  const classes = new Set();
  const modal = { classList: {
    add: value => classes.add(value),
    remove: value => classes.delete(value),
    contains: value => classes.has(value)
  }};
  const elements = new Map([
    ['m-friend', modal],
    ['friendNick', { value: '', focus() {} }],
    ['friendRequests', { textContent: '' }]
  ]);
  const intervals = new Map(), cleared = [], notices = [], rendered = [];
  let nextInterval = 0, session = { userId: 'alice' };
  let data = { requests: [], sentRequests: [], friends: [] };
  let fetchCount = 0;
  const context = vm.createContext({
    $: id => elements.get(id),
    openM: id => elements.get(id).classList.add('on'),
    renderFriendRequests: async value => { rendered.push(value); },
    ZapNickCloud: {
      getSession: () => session,
      getFriendData: async () => { fetchCount++; return data; }
    },
    toast: message => notices.push(message),
    setTimeout: () => {},
    setInterval: callback => {
      const id = ++nextInterval;
      intervals.set(id, callback);
      return id;
    },
    clearInterval: id => { cleared.push(id); intervals.delete(id); }
  });
  const html = fs.readFileSync('index.html', 'utf8');
  const closeCode = html.slice(html.indexOf('function closeM('), html.indexOf('function toggleEl('));
  const friendCode = html.slice(html.indexOf('function openFriendModal('), html.indexOf('async function openFriendChat('));
  vm.runInContext(
    'let friendRenderGeneration = 0, friendRefreshTimer = null;\n' +
    'let friendRequestSnapshotAccount = null, friendRequestSnapshot = new Set(), friendPollingError = "";\n' +
    closeCode + friendCode +
    '\nglobalThis.friendUI = { openFriendModal, closeM, startFriendRequestPolling, checkIncomingFriendRequests };',
    context
  );
  return {
    ...context.friendUI,
    intervals, cleared, notices, rendered, modal,
    get fetchCount() { return fetchCount; },
    setSession: value => { session = value; },
    setData: value => { data = value; }
  };
}

test('signed-in app detects new requests and refreshes an open list', async () => {
  const app = setup();
  app.setData({ requests: [{ id: 'bob-id', nickname: 'bob' }], sentRequests: [], friends: [] });
  app.startFriendRequestPolling();
  await app.checkIncomingFriendRequests();
  assert.equal(app.intervals.size, 1);
  assert.ok(app.notices.some(message => message.includes('@bob')));

  app.openFriendModal();
  app.setData({ requests: [{ id: 'bob-id', nickname: 'bob' }, { id: 'carol-id', nickname: 'carol' }], sentRequests: [], friends: [] });
  await [...app.intervals.values()][0]();
  assert.equal(app.fetchCount, 3);
  assert.ok(app.notices.some(message => message.includes('@carol')));
  assert.equal(app.rendered.at(-1).requests.length, 2);

  app.closeM('m-friend');
  assert.equal(app.intervals.size, 1);
});

test('polling stops when the account session expires', async () => {
  const app = setup();
  app.startFriendRequestPolling();
  app.setSession(null);
  await [...app.intervals.values()][0]();
  assert.equal(app.intervals.size, 0);
  assert.deepEqual(app.cleared, [1]);
});

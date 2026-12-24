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
    ['friendNick', { value: '', focus() {} }]
  ]);
  const intervals = new Map();
  const cleared = [];
  let nextInterval = 0, refreshes = 0, session = { userId: 'alice' };
  const context = vm.createContext({
    $: id => elements.get(id),
    openM: id => elements.get(id).classList.add('on'),
    renderFriendRequests: () => { refreshes++; },
    ZapNickCloud: { getSession: () => session },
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
    closeCode + friendCode +
    '\nglobalThis.friendUI = { openFriendModal, closeM, get generation() { return friendRenderGeneration; } };',
    context
  );
  return {
    ...context.friendUI,
    intervals, cleared, modal,
    get refreshes() { return refreshes; },
    setSession: value => { session = value; }
  };
}

test('friend requests refresh automatically while the request modal is open', () => {
  const app = setup();
  app.openFriendModal();
  assert.equal(app.refreshes, 1);
  assert.equal(app.intervals.size, 1);
  app.openFriendModal();
  assert.equal(app.intervals.size, 1);
  [...app.intervals.values()][0]();
  assert.equal(app.refreshes, 3);
  app.closeM('m-friend');
  assert.equal(app.intervals.size, 0);
  assert.deepEqual(app.cleared, [1]);
  assert.equal(app.modal.classList.contains('on'), false);
});

test('friend request polling stops when the session expires', () => {
  const app = setup();
  app.openFriendModal();
  app.setSession(null);
  [...app.intervals.values()][0]();
  assert.equal(app.intervals.size, 0);
  assert.deepEqual(app.cleared, [1]);
  assert.equal(app.refreshes, 1);
});

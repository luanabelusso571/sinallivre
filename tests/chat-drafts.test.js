'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup(pushMsg) {
  const html = fs.readFileSync('index.html', 'utf8');
  const input = { value: 'Olá' };
  const snapshots = new Map([['dm_alice', 'old'], ['dm_bob', 'same']]);
  const context = vm.createContext({
    DB: { activeRoom: 'dm_alice' }, snapshots,
    $: id => id === 'msgIn' ? input : { classList: { add() {} } },
    isFreeRoom: () => true, requireVip: () => true,
    save() {}, renderRooms() {}, renderMsgs() {}, trackAdAction() {}, pushMsg
  });
  vm.runInContext(
    html.slice(html.indexOf('function openChat('), html.indexOf('function allRooms(')) +
    html.slice(html.indexOf('let sendingChatMessage ='), html.indexOf('function pickChatFile(')) +
    '\nglobalThis.handlers = { openChat, sendMsg };', context
  );
  return { ...context.handlers, input, context, snapshots };
}

test('a failed send preserves the draft for retry', async () => {
  const app = setup(async () => false);
  await app.sendMsg();
  assert.equal(app.input.value, 'Olá');
});

test('a successful send clears only the unchanged draft in the same room', async () => {
  let finish;
  const app = setup(() => new Promise(resolve => { finish = resolve; }));
  const sending = app.sendMsg();
  app.input.value = 'Outra mensagem';
  finish(true);
  await sending;
  assert.equal(app.input.value, 'Outra mensagem');

  const next = app.sendMsg();
  app.context.DB.activeRoom = 'dm_bob';
  finish(true);
  await next;
  assert.equal(app.input.value, 'Outra mensagem');
});

test('a pending send cannot be sent twice', async () => {
  let finish, calls = 0;
  const app = setup(() => { calls++; return new Promise(resolve => { finish = resolve; }); });
  const first = app.sendMsg();
  await app.sendMsg();
  assert.equal(calls, 1);
  finish(true);
  await first;
  assert.equal(app.input.value, '');
});

test('opening a conversation invalidates its cached display', () => {
  const app = setup(async () => true);
  app.openChat('dm_bob');
  assert.equal(app.snapshots.has('dm_bob'), false);
  assert.equal(app.snapshots.has('dm_alice'), true);
});

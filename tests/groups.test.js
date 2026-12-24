'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto').webcrypto;
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const html = fs.readFileSync('index.html', 'utf8');
const extract = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
const groupId = 'e44ff4cb-24ab-4bdf-b390-65f34ba00001';
const room = 'grp_' + groupId;

async function setup() {
  const key = await crypto.subtle.generateKey({ name:'AES-GCM', length:256 }, false, ['encrypt', 'decrypt']);
  const messages = [], notices = [];
  let session = { userId:'alice' };
  const context = vm.createContext({
    crypto, Uint8Array, TextEncoder, TextDecoder,
    roomEnc:new TextEncoder(), roomCryptoKeys:new Map([[room, key]]),
    bytesToBase64: bytes => Buffer.from(bytes).toString('base64'),
    base64ToBytes: text => Uint8Array.from(Buffer.from(text, 'base64')),
    DB:{ activeRoom:room, msgs:{}, nick:'Alice' },
    isCloudRoom: id => typeof id === 'string' && (id.startsWith('grp_') || id.startsWith('dm_')),
    ZapNickCloud:{
      getSession:() => session,
      sendGroupMessage:async (id, payload) => messages.push({ id, payload })
    },
    toast:notice => notices.push(notice),
    renderMsgs:() => {}, renderRooms:() => {}, save:() => {},
    ephemeralMode:false
  });
  vm.runInContext(
    extract('async function encryptRoomPayload(', 'function openE2EEModal()') +
    extract('async function pushMsg(', 'async function sendMsg()') +
    '\nglobalThis.handlers = { pushMsg, decryptRoomPayload };', context
  );
  return { ...context.handlers, context, messages, notices, setSession:value => { session = value; } };
}

test('group messages are encrypted before sending and decrypt with the group key', async () => {
  const app = await setup();
  assert.equal(await app.pushMsg({ text:'Olá, universo!' }), true);
  assert.equal(app.messages.length, 1);
  assert.equal(app.messages[0].id, groupId);
  assert.doesNotMatch(JSON.stringify(app.messages[0].payload), /Olá, universo/);
  const content = await app.decryptRoomPayload(room, app.messages[0].payload);
  assert.equal(content.text, 'Olá, universo!');
});

test('group sends fail closed without a key or account', async () => {
  const app = await setup();
  const key = app.context.roomCryptoKeys.get(room);
  app.context.roomCryptoKeys.clear();
  assert.equal(await app.pushMsg({ text:'segredo' }), false);
  assert.match(app.notices.at(-1), /chave compartilhada/);
  app.context.roomCryptoKeys.set(room, key);
  app.setSession(null);
  assert.equal(await app.pushMsg({ text:'segredo' }), false);
  assert.equal(app.messages.length, 0);
});

test('a session change while encryption is pending prevents a group send', async () => {
  const app = await setup();
  let finish;
  app.context.encryptRoomPayload = () => new Promise(resolve => { finish = resolve; });
  const pending = app.pushMsg({ text:'segredo' });
  app.setSession({ userId:'other' });
  finish({ version:1, ciphertext:'encrypted' });
  assert.equal(await pending, false);
  assert.equal(app.messages.length, 0);
  assert.match(app.notices.at(-1), /conta ou conversa mudou/);
});

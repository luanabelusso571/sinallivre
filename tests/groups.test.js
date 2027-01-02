'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const html = fs.readFileSync('index.html', 'utf8');
const source = html.slice(html.indexOf('async function pushMsg('), html.indexOf('let sendingChatMessage = false;'));

function setup() {
  const groupId = 'e44ff4cb-24ab-4bdf-b390-65f34ba00001';
  const room = `soc_${groupId}`;
  const messages = [], notices = [], encryptedPayloads = [];
  let session = { userId:'alice' };
  const envelope = { v:2, ciphertext:'encrypted' };
  const context = vm.createContext({
    DB:{ activeRoom:room, msgs:{}, nick:'Alice' },
    isFreeRoom:() => false,
    requireVip:() => true,
    isCloudRoom:id => typeof id === 'string' && (id.startsWith('dm_') || id.startsWith('soc_')),
    hasCloud:() => true,
    encryptSocialGroupMessage:async (id, payload) => {
      assert.equal(id, groupId);
      encryptedPayloads.push(payload);
      return envelope;
    },
    encryptRoomPayload:async () => { throw new Error('Unexpected direct-message encryption'); },
    ZapNickCloud:{
      getSession:() => session,
      sendSocialGroupMessage:async (id, payload, expectedUserId) => messages.push({ id, payload, expectedUserId }),
      sendDirectMessage:async () => { throw new Error('Unexpected direct-message send'); }
    },
    snapshots:new Map(),
    renderMsgs:() => {},
    renderRooms:() => {},
    save:() => {},
    toast:notice => { notices.push(notice); return false; },
    ephMode:false
  });
  vm.runInContext(`${source}\nglobalThis.pushGroupMessage = pushMsg;`, context);
  return {
    context, messages, notices, envelope, groupId,
    encryptedPayloads,
    pushMsg:context.pushGroupMessage,
    setSession:value => { session = value; },
    useEncryption:encrypt => { context.encryptSocialGroupMessage = encrypt; }
  };
}

test('social group messages are encrypted before being sent to the cloud', async () => {
  const app = setup();
  assert.equal(await app.pushMsg({ text:'Olá, universo!' }), true);
  assert.equal(app.messages.length, 1);
  assert.equal(app.messages[0].id, app.groupId);
  assert.equal(app.messages[0].expectedUserId, 'alice');
  assert.equal(app.encryptedPayloads[0].text, 'Olá, universo!');
  assert.deepEqual(app.messages[0].payload, app.envelope);
  assert.doesNotMatch(JSON.stringify(app.messages[0].payload), /Olá, universo/);
});

test('group sends fail closed without the account or encryption key', async () => {
  const app = setup();
  app.setSession(null);
  assert.equal(await app.pushMsg({ text:'segredo' }), false);
  assert.equal(app.messages.length, 0);

  app.setSession({ userId:'alice' });
  app.useEncryption(async () => { throw new Error('Chave do participante indisponível.'); });
  assert.equal(await app.pushMsg({ text:'segredo' }), false);
  assert.match(app.notices.at(-1), /Chave do participante/);
  assert.equal(app.messages.length, 0);
});

test('a session change while encryption is pending prevents a group send', async () => {
  const app = setup();
  let finish;
  app.useEncryption(() => new Promise(resolve => { finish = resolve; }));
  const pending = app.pushMsg({ text:'Olá, universo!' });
  app.setSession({ userId:'other' });
  finish(app.envelope);
  assert.equal(await pending, false);
  assert.equal(app.messages.length, 0);
  assert.match(app.notices.at(-1), /conta mudou durante o envio/);
});

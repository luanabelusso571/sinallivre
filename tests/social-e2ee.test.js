'use strict';

const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const { test } = require('node:test');
const { ensureIdentity, encryptGroupMessage, decryptGroupMessage } = require('../social-e2ee.js');

function cloudFor(userId, identities) {
  return {
    async getE2EEIdentity() {
      return identities.get(userId) || { public_key: null, backup: null };
    },
    async saveE2EEIdentity(publicKey, backup) {
      identities.set(userId, { public_key: publicKey, backup });
    }
  };
}

test('account identity uses one hidden key pair and an encrypted cloud backup', async () => {
  const identities = new Map();
  const first = await ensureIdentity('alice', 'correct horse', cloudFor('alice', identities), webcrypto);
  const saved = identities.get('alice');

  assert.equal(saved.public_key.d, undefined);
  assert.deepEqual(Object.keys(saved.backup).sort(), ['ciphertext', 'iv', 'salt', 'v']);
  assert.equal(JSON.stringify(saved.backup).includes('correct horse'), false);

  const restored = await ensureIdentity('alice', 'correct horse', cloudFor('alice', identities), webcrypto);
  assert.deepEqual(restored.publicKeyJwk, first.publicKeyJwk);
  await assert.rejects(
    ensureIdentity('alice', 'wrong password', cloudFor('alice', identities), webcrypto)
  );
});

test('group envelopes decrypt for members only and reject tampering', async () => {
  const identities = new Map();
  const alice = await ensureIdentity('alice', 'alice-password', cloudFor('alice', identities), webcrypto);
  const bob = await ensureIdentity('bob', 'bob-password', cloudFor('bob', identities), webcrypto);
  const stranger = await ensureIdentity('stranger', 'stranger-password', cloudFor('stranger', identities), webcrypto);
  const members = [
    { user_id: 'alice', public_key: alice.publicKeyJwk },
    { user_id: 'bob', public_key: bob.publicKeyJwk }
  ];
  const envelope = await encryptGroupMessage('group-1', { text: 'mensagem privada' }, alice, members, webcrypto);

  assert.equal(envelope.v, 2);
  assert.equal(envelope.keys.length, 2);
  assert.deepEqual(await decryptGroupMessage('group-1', envelope, bob, 'alice', webcrypto), { text: 'mensagem privada' });
  await assert.rejects(decryptGroupMessage('group-1', envelope, stranger, 'alice', webcrypto), /não foi cifrada/);

  const tampered = { ...envelope, ciphertext: envelope.ciphertext.slice(0, -4) + 'AAAA' };
  await assert.rejects(decryptGroupMessage('group-1', tampered, bob, 'alice', webcrypto));
});

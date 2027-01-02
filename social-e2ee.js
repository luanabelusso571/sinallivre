(function (root) {
  'use strict';

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const toBase64 = bytes => {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  };
  const fromBase64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const aad = (purpose, groupId, senderId, recipientId = '') =>
    encoder.encode(`ZapNick|${purpose}|v2|${groupId}|${senderId}|${recipientId}`);

  async function deriveBackupKey(password, salt, cryptoApi) {
    const material = await cryptoApi.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    return cryptoApi.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function createBackup(privateJwk, password, userId, cryptoApi) {
    const salt = cryptoApi.getRandomValues(new Uint8Array(16));
    const iv = cryptoApi.getRandomValues(new Uint8Array(12));
    const key = await deriveBackupKey(password, salt, cryptoApi);
    const ciphertext = await cryptoApi.subtle.encrypt({
      name: 'AES-GCM',
      iv,
      additionalData: encoder.encode(`ZapNick|account-key-backup|v1|${userId}`)
    }, key, encoder.encode(JSON.stringify(privateJwk)));
    return { v: 1, salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
  }

  async function openBackup(backup, password, userId, cryptoApi) {
    if (backup?.v !== 1 || !backup.salt || !backup.iv || !backup.ciphertext) {
      throw new Error('Backup da chave E2EE inválido.');
    }
    const key = await deriveBackupKey(password, fromBase64(backup.salt), cryptoApi);
    const plaintext = await cryptoApi.subtle.decrypt({
      name: 'AES-GCM',
      iv: fromBase64(backup.iv),
      additionalData: encoder.encode(`ZapNick|account-key-backup|v1|${userId}`)
    }, key, fromBase64(backup.ciphertext));
    return JSON.parse(decoder.decode(plaintext));
  }

  async function ensureIdentity(userId, password, cloud, cryptoApi = root.crypto) {
    if (!userId || !cloud || !cryptoApi?.subtle) throw new Error('Criptografia segura indisponível.');
    const saved = await cloud.getE2EEIdentity(userId);
    let publicKeyJwk = saved?.public_key;
    let privateKeyJwk;
    if (publicKeyJwk && saved?.backup) {
      if (!password) throw new Error('Informe sua senha para desbloquear a chave E2EE neste aparelho.');
      try {
        privateKeyJwk = await openBackup(saved.backup, password, userId, cryptoApi);
      } catch {
        throw new Error('Senha incorreta ou backup indisponível. A senha antiga é necessária para recuperar esta identidade.');
      }
    } else {
      if (publicKeyJwk || saved?.backup) throw new Error('Identidade E2EE incompleta. Fale com o suporte.');
      if (!password) throw new Error('Informe sua senha para criar a chave E2EE.');
      const pair = await cryptoApi.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveBits']
      );
      publicKeyJwk = await cryptoApi.subtle.exportKey('jwk', pair.publicKey);
      privateKeyJwk = await cryptoApi.subtle.exportKey('jwk', pair.privateKey);
      const backup = await createBackup(privateKeyJwk, password, userId, cryptoApi);
      await cloud.saveE2EEIdentity(publicKeyJwk, backup, userId);
    }
    const privateKey = await cryptoApi.subtle.importKey(
      'jwk', privateKeyJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']
    );
    const publicKey = await cryptoApi.subtle.importKey(
      'jwk', publicKeyJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []
    );
    return { userId, publicKeyJwk, privateKey, publicKey };
  }

  async function deriveWrapKey(privateKey, peerPublicJwk, groupId, senderId, recipientId, cryptoApi) {
    const peerPublicKey = await cryptoApi.subtle.importKey(
      'jwk', peerPublicJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []
    );
    const sharedSecret = await cryptoApi.subtle.deriveBits(
      { name: 'ECDH', public: peerPublicKey }, privateKey, 256
    );
    const material = await cryptoApi.subtle.importKey('raw', sharedSecret, 'HKDF', false, ['deriveKey']);
    return cryptoApi.subtle.deriveKey({
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encoder.encode(`ZapNick|group-wrap|v2|${groupId}|${senderId}|${recipientId}`),
      info: encoder.encode('ZapNick E2EE message key')
    }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function encryptGroupMessage(groupId, payload, identity, recipients, cryptoApi = root.crypto) {
    if (!identity?.privateKey || !Array.isArray(recipients) || !recipients.length) {
      throw new Error('Não foi possível obter as chaves dos participantes do grupo.');
    }
    const members = new Map();
    for (const member of recipients) {
      const id = member?.user_id || member?.id;
      const publicKey = member?.public_key || member?.e2ee_public_key;
      if (!id || !publicKey || members.has(id)) throw new Error('Chave de participante inválida.');
      members.set(id, publicKey);
    }
    if (!members.has(identity.userId)) throw new Error('Sua conta não está na lista de participantes do grupo.');

    const rawMessageKey = cryptoApi.getRandomValues(new Uint8Array(32));
    const messageKey = await cryptoApi.subtle.importKey('raw', rawMessageKey, 'AES-GCM', false, ['encrypt']);
    const iv = cryptoApi.getRandomValues(new Uint8Array(12));
    const ciphertext = await cryptoApi.subtle.encrypt({
      name: 'AES-GCM',
      iv,
      additionalData: aad('group-message', groupId, identity.userId)
    }, messageKey, encoder.encode(JSON.stringify(payload)));

    const keys = [];
    for (const [recipientId, publicKey] of members) {
      const wrapKey = await deriveWrapKey(identity.privateKey, publicKey, groupId, identity.userId, recipientId, cryptoApi);
      const wrapIv = cryptoApi.getRandomValues(new Uint8Array(12));
      const wrapped = await cryptoApi.subtle.encrypt({
        name: 'AES-GCM',
        iv: wrapIv,
        additionalData: aad('group-key', groupId, identity.userId, recipientId)
      }, wrapKey, rawMessageKey);
      keys.push({ user_id: recipientId, iv: toBase64(wrapIv), ciphertext: toBase64(new Uint8Array(wrapped)) });
    }
    const envelope = {
      v: 2,
      sender: identity.userId,
      sender_public_key: identity.publicKeyJwk,
      iv: toBase64(iv),
      ciphertext: toBase64(new Uint8Array(ciphertext)),
      keys
    };
    if (encoder.encode(JSON.stringify(envelope)).length > 2097152) throw new Error('A mensagem excede o limite permitido.');
    return envelope;
  }

  async function decryptGroupMessage(groupId, envelope, identity, expectedSenderId, cryptoApi = root.crypto) {
    if (envelope?.v !== 2 || envelope.sender !== expectedSenderId || !Array.isArray(envelope.keys)) {
      throw new Error('Mensagem E2EE incompatível.');
    }
    const wrap = envelope.keys.find(item => item.user_id === identity?.userId);
    if (!wrap || !identity?.privateKey) throw new Error('Esta mensagem não foi cifrada para sua conta.');
    const wrapKey = await deriveWrapKey(
      identity.privateKey,
      envelope.sender_public_key,
      groupId,
      envelope.sender,
      identity.userId,
      cryptoApi
    );
    const rawMessageKey = await cryptoApi.subtle.decrypt({
      name: 'AES-GCM',
      iv: fromBase64(wrap.iv),
      additionalData: aad('group-key', groupId, envelope.sender, identity.userId)
    }, wrapKey, fromBase64(wrap.ciphertext));
    const messageKey = await cryptoApi.subtle.importKey('raw', rawMessageKey, 'AES-GCM', false, ['decrypt']);
    const plaintext = await cryptoApi.subtle.decrypt({
      name: 'AES-GCM',
      iv: fromBase64(envelope.iv),
      additionalData: aad('group-message', groupId, envelope.sender)
    }, messageKey, fromBase64(envelope.ciphertext));
    return JSON.parse(decoder.decode(plaintext));
  }

  const api = { ensureIdentity, encryptGroupMessage, decryptGroupMessage };
  root.ZapNickE2EE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);

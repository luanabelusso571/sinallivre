'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup({ dataUrl = 'data:image/png;base64,YQ==', deferRead = false } = {}) {
  const html = fs.readFileSync('index.html', 'utf8');
  const extract = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
  const messages = [], notices = [];
  let reader;
  const account = { userId: 'owner' };
  class FileReader {
    readAsDataURL() {
      reader = this;
      if (!deferRead) this.finish();
    }
    finish() { this.result = dataUrl; this.onload(); }
  }
  const context = vm.createContext({
    FileReader, DB: { activeRoom: 'dm_room' },
    roomCryptoKeys: new Map([['dm_room', true]]),
    ZapNickCloud: { getSession: () => account },
    isCloudRoom: id => typeof id === 'string' && (id.startsWith('dm_') || id.startsWith('grp_')),
    toast: message => notices.push(message),
    pushMsg: async payload => { messages.push(payload); return true; },
    CHAT_ATTACHMENT_LIMIT: 1024 * 1024,
    esc: value => String(value ?? '').replace(/[&<>"']/g, c =>
      ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]),
  });
  vm.runInContext(
    extract('function renderChatAttachment(', 'async function renderMsgs()') +
    extract('async function sendChatFile(', 'function openGroupModal()') +
    '\nglobalThis.handlers = { renderChatAttachment, sendChatFile };', context
  );
  const input = (file = { name:'foto.png', size:1, type:'image/png' }) =>
    ({ files:[file], value:'selected', disabled:false });
  return { ...context.handlers, input, context, notices, messages, finishRead: () => reader.finish() };
}

test('a direct conversation sends an encrypted-message payload for an attached file', async () => {
  const app = setup();
  const input = app.input();
  await app.sendChatFile(input);
  assert.equal(app.messages.length, 1);
  assert.equal(app.messages[0].file.name, 'foto.png');
  assert.equal(app.messages[0].file.data, 'YQ==');
  assert.equal(input.value, '');
  assert.equal(input.disabled, false);
  assert.match(app.notices.at(-1), /Arquivo enviado/);
});

test('files over the size limit and local-only rooms are not sent', async () => {
  const app = setup();
  await app.sendChatFile(app.input({ name:'grande.mp4', size:1024 * 1024 + 1, type:'video/mp4' }));
  assert.match(app.notices.at(-1), /até 1 MB/);
  app.context.DB.activeRoom = 'amizade';
  await app.sendChatFile(app.input());
  assert.match(app.notices.at(-1), /amigo conectado/);
  assert.equal(app.messages.length, 0);
});

test('a file read cannot send to a conversation changed while reading', async () => {
  const app = setup({ deferRead:true });
  const input = app.input();
  const sending = app.sendChatFile(input);
  app.context.DB.activeRoom = 'dm_other';
  app.finishRead();
  await sending;
  assert.equal(app.messages.length, 0);
  assert.equal(input.disabled, false);
  assert.match(app.notices.at(-1), /Arquivo não enviado/);
});

test('attachment rendering escapes names and does not embed active file types', () => {
  const { renderChatAttachment } = setup();
  const html = renderChatAttachment({ name:'"><script>alert(1)</script>.svg', type:'image/svg+xml', data:'YQ==' });
  assert.doesNotMatch(html, /<script>|<img/);
  assert.match(html, /&quot;&gt;&lt;script&gt;/);
  assert.match(html, /data:application\/octet-stream;base64,YQ==/);
  assert.match(renderChatAttachment({ name:'x', type:'image/png', data:'"><script>' }), /inválido/);
  assert.match(renderChatAttachment({ name:'video.mp4', type:'video/mp4', data:'YQ==' }), /<video controls/);
});

test('the largest permitted attachment fits the existing encrypted-message limit', async () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const source = html.slice(html.indexOf('async function encryptRoomPayload('), html.indexOf('async function decryptRoomPayload('));
  const key = await crypto.webcrypto.subtle.generateKey({ name:'AES-GCM', length:256 }, false, ['encrypt']);
  const context = vm.createContext({
    roomCryptoKeys: new Map([['dm_room', key]]),
    crypto: crypto.webcrypto,
    Uint8Array,
    roomEnc: new TextEncoder(),
    bytesToBase64: bytes => Buffer.from(bytes).toString('base64'),
  });
  vm.runInContext(source + '\nglobalThis.encrypt = encryptRoomPayload;', context);
  const payload = {
    file: { name:'x'.repeat(160), type:'x'.repeat(100), data:Buffer.alloc(1024 * 1024).toString('base64') }
  };
  const result = await context.encrypt('dm_room', payload);
  assert.ok(JSON.stringify(result).length <= 2 * 1024 * 1024);
});

test('recorded webm audio is sent as a playable attachment and stops its microphone', async () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const source = html.slice(html.indexOf('function cancelChatRecording()'), html.indexOf('function sendGuardian()'));
  const messages = [], notices = [];
  let stopped = 0;
  const account = { userId:'owner' };
  class MediaRecorder {
    static isTypeSupported(type) { return type === 'audio/webm;codecs=opus'; }
    constructor(_stream, options) { this.mimeType = options.mimeType; this.state = 'inactive'; }
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      this.ondataavailable({ data:new Blob(['a'], { type:this.mimeType }) });
      this.onstop();
    }
  }
  class FileReader {
    readAsDataURL() { this.result = 'data:audio/webm;codecs=opus;base64,YQ=='; this.onload(); }
  }
  const button = { disabled:false, textContent:'' };
  const context = vm.createContext({
    MediaRecorder, FileReader, Blob,
    DB: { activeRoom:'dm_room' },
    roomCryptoKeys: new Map([['dm_room', true]]),
    ZapNickCloud: { getSession: () => account },
    isCloudRoom: id => typeof id === 'string' && (id.startsWith('dm_') || id.startsWith('grp_')),
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => { stopped++; } }] }) } },
    $: () => button,
    toast: message => notices.push(message),
    pushMsg: payload => messages.push(payload),
    CHAT_ATTACHMENT_LIMIT: 1024 * 1024,
  });
  vm.runInContext('let recorder = null, chatRecordingGeneration = 0;\n' + source +
    '\nglobalThis.toggle = toggleRec;', context);
  await context.toggle();
  await context.toggle();
  assert.equal(stopped, 1);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].file.type, 'audio/webm');
  assert.equal(messages[0].file.data, 'YQ==');
  assert.equal(button.textContent, '🎙️');
});

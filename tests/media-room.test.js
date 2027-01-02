'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const invite = room => room + '.' + 'A'.repeat(43);

function setup(configureRoom = () => {}, enabled = true, paid = true) {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        textContent: '', disabled: false, children: [],
        classList: {
          add: name => classes.add(name),
          remove: name => classes.delete(name),
          toggle: (name, force) => force ? classes.add(name) : classes.delete(name),
          contains: name => classes.has(name),
        },
        appendChild(child) { this.children.push(child); },
        replaceChildren() { this.children = []; },
      });
    }
    return elements.get(id);
  }
  const events = Object.fromEntries([
    'TrackSubscribed', 'TrackUnsubscribed', 'LocalTrackPublished', 'LocalTrackUnpublished',
    'AudioPlaybackStatusChanged', 'Reconnecting', 'Reconnected', 'Disconnected',
    'EncryptionError', 'ParticipantEncryptionStatusChanged',
  ].map(event => [event, event]));
  const rooms = [];
  class Room {
    constructor(options) {
      this.options = options;
      this.encrypted = false;
      this.handlers = {};
      this.canPlaybackAudio = true;
      this.calls = [];
      this.localParticipant = {
        trackPublications: new Map(),
        setMicrophoneEnabled: async enabled => { this.calls.push(['microphone', enabled]); },
        setCameraEnabled: async enabled => { this.calls.push(['camera', enabled]); },
      };
      configureRoom(this);
      rooms.push(this);
    }
    on(event, handler) { this.handlers[event] = handler; }
    async setE2EEEnabled(enabled) { this.encrypted = enabled; }
    async connect() {}
    async disconnect() { this.disconnected = true; }
    async startAudio() { this.canPlaybackAudio = true; }
  }
  const notices = [];
  const account = { userId: 'user' };
  class ExternalE2EEKeyProvider {
    async setKey(key) { this.key = key; }
  }
  class Worker {
    constructor(url, options) { this.url = url; this.options = options; this.terminated = false; this.handlers = {}; }
    addEventListener(event, handler) { this.handlers[event] = handler; }
    terminate() { this.terminated = true; }
  }
  const tokenRooms = [];
  const context = vm.createContext({
    $, crypto: require('node:crypto').webcrypto, Uint8Array, Worker,
    bytesToBase64: bytes => Buffer.from(bytes).toString('base64'),
    base64ToBytes: text => Uint8Array.from(Buffer.from(text, 'base64')),
    DB: { mode: 'superapp' }, paidAccess: paid, MEDIA_E2EE_READY:enabled,
    ZapNickCloud: {
      getSession: () => account,
      createLiveToken: async room => { tokenRooms.push(room); return { token: 'test-token', url: 'wss://example.test' }; },
    },
    requireVip: () => {
      if (paid) return true;
      notices.push('Este recurso exige acesso vitalício.');
      return false;
    },
    toast: message => notices.push(message),
    openM: () => {}, closeM: () => {}, copyText: () => {},
  });
  function $(id) { return element(id); }
  const html = fs.readFileSync('index.html', 'utf8');
  const source = html.slice(html.indexOf('async function loadLiveKit()'), html.indexOf('async function startChatMedia(kind)'));
  vm.runInContext(`
    let liveKitModule = null, liveRoom = null, liveRoomName = '', mediaJoining = false;
    const mediaWorkers = new WeakMap();
    let mediaGeneration = 0, mediaMicrophoneEnabled = false, mediaCameraEnabled = false;
    let mediaRequiresPaidAccess = false, mediaAudioOnly = false;
    ${source}
    loadLiveKit = async () => ({ Room, RoomEvent: events, ExternalE2EEKeyProvider });
    globalThis.media = { joinMediaRoom, closeMediaRoom, toggleMediaCamera, toggleMediaMicrophone, createMediaInvite, parseMediaInvite };
  `, Object.assign(context, { Room, events, ExternalE2EEKeyProvider }));
  return { media: context.media, rooms, element, notices, tokenRooms };
}

test('media cannot connect while end-to-end encryption is unavailable', async () => {
  const { media, rooms, notices } = setup(() => {}, false);
  await media.joinMediaRoom(invite('live_0123456789abcdef'), 'host', 'Live', true);
  assert.equal(rooms.length, 0);
  assert.match(notices.at(-1), /bloqueadas.*criptografia ponta a ponta/);
});

test('media configures encryption before publishing and never sends the invite key to the token service', async () => {
  const { media, rooms, tokenRooms } = setup();
  const fullInvite = media.createMediaInvite('call_video_0123456789abcdef');
  await media.joinMediaRoom(fullInvite, 'participant', 'Vídeo', true);
  assert.equal(rooms[0].encrypted, true);
  assert.equal(rooms[0].options.e2ee.keyProvider.key.byteLength, 32);
  assert.deepEqual(tokenRooms, ['call_video_0123456789abcdef']);
  const worker = rooms[0].options.e2ee.worker;
  await media.closeMediaRoom(false);
  assert.equal(worker.terminated, true);
});

test('an unencrypted remote track closes the room without attaching it', async () => {
  const { media, rooms, notices } = setup();
  await media.joinMediaRoom(invite('live_0123456789abcdef'), 'audience', 'Live', false);
  let attached = false;
  rooms[0].handlers.TrackSubscribed({ attach() { attached = true; } }, { isEncrypted:false }, {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(attached, false);
  assert.equal(rooms[0].disconnected, true);
  assert.match(notices.at(-1), /não foi possível garantir a criptografia/i);
});

test('a worker error immediately closes the room', async () => {
  const { media, rooms, notices } = setup();
  await media.joinMediaRoom(invite('live_0123456789abcdef'), 'audience', 'Live', false);
  const worker = rooms[0].options.e2ee.worker;
  worker.handlers.error();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(rooms[0].disconnected, true);
  assert.equal(worker.terminated, true);
  assert.match(notices.at(-1), /não foi possível garantir a criptografia/i);
});

test('an invite without a valid key never requests a token', async () => {
  const { media, tokenRooms, notices } = setup();
  await media.joinMediaRoom('live_0123456789abcdef', 'audience', 'Live', false);
  assert.equal(tokenRooms.length, 0);
  assert.match(notices.at(-1), /Convite inválido/);
});

test('audience subscribes without enabling devices; host enables devices', async () => {
  const { media, rooms, element } = setup();
  await media.joinMediaRoom(invite('live_0123456789abcdef'), 'audience', 'Live', false);
  assert.deepEqual(rooms[0].calls, []);
  assert.equal(element('mediaMuteBtn').disabled, true);
  assert.match(element('mediaRoomCode').value, /\.([A-Za-z0-9_-]{43})$/);
  await media.closeMediaRoom(false);
  await media.joinMediaRoom(invite('live_fedcba9876543210'), 'host', 'Live', true);
  assert.deepEqual(rooms[1].calls, [['microphone', true], ['camera', true]]);
  assert.equal(element('mediaCameraBtn').disabled, false);
});

test('free private audio calls work without paid access and cannot enable the camera', async () => {
  const { media, rooms, element, tokenRooms } = setup(() => {}, true, false);
  await media.joinMediaRoom(invite('call_audio_private_0123456789abcdef'), 'participant', 'Áudio', false);
  assert.equal(rooms.length, 1);
  assert.deepEqual(tokenRooms, ['call_audio_private_0123456789abcdef']);
  assert.equal(element('mediaCameraBtn').disabled, true);
  await media.toggleMediaCamera();
  assert.deepEqual(rooms[0].calls, [['microphone', true]]);
});

test('video calls and lives remain unavailable without paid access', async () => {
  const { media, rooms, tokenRooms, notices } = setup(() => {}, true, false);
  await media.joinMediaRoom(invite('call_video_0123456789abcdef'), 'participant', 'Vídeo', true);
  await media.joinMediaRoom(invite('live_0123456789abcdef'), 'audience', 'Live', false);
  assert.equal(rooms.length, 0);
  assert.equal(tokenRooms.length, 0);
  assert.match(notices.at(-1), /acesso vitalício/);
});

test('failed camera changes leave the control state correct for retry', async () => {
  const { media, rooms, element } = setup();
  await media.joinMediaRoom(invite('call_video_0123456789abcdef'), 'participant', 'Vídeo', false);
  const attempts = [];
  rooms[0].localParticipant.setCameraEnabled = async enabled => {
    attempts.push(enabled);
    if (attempts.length === 1) throw new Error('permission');
  };
  await media.toggleMediaCamera();
  assert.equal(element('mediaCameraBtn').textContent, '📷 Câmera On');
  await media.toggleMediaCamera();
  assert.deepEqual(attempts, [true, true]);
  assert.equal(element('mediaCameraBtn').textContent, '📷 Câmera Off');
});

test('closing while the microphone permission is pending stops any late track', async () => {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  let stopped = 0;
  const { media, element } = setup(room => {
    room.localParticipant.setMicrophoneEnabled = async () => {
      await wait;
      room.localParticipant.trackPublications.set('mic', { track: { stop: () => { stopped++; } } });
    };
  });
  const pending = media.joinMediaRoom(invite('call_audio_private_fedcba9876543210'), 'participant', 'Áudio', false);
  await new Promise(resolve => setImmediate(resolve));
  await media.closeMediaRoom(false);
  release();
  await pending;
  assert.equal(stopped, 1);
  assert.equal(element('mediaRoomCode').textContent, '');
});

test('playback and reconnection problems are visible to the user', async () => {
  const { media, rooms, element } = setup();
  await media.joinMediaRoom(invite('live_0123456789abcdef'), 'audience', 'Live', false);
  const room = rooms[0];
  room.canPlaybackAudio = false;
  room.handlers.AudioPlaybackStatusChanged();
  assert.equal(element('mediaAudioBtn').classList.contains('hide'), false);
  room.handlers.Reconnecting();
  assert.match(element('mediaRoomStatus').textContent, /reconectar/);
  room.handlers.Reconnected();
  assert.match(element('mediaRoomStatus').textContent, /restabelecida/);
  room.handlers.Disconnected();
  assert.match(element('mediaRoomStatus').textContent, /conexão terminou/i);
  assert.equal(element('mediaMuteBtn').disabled, true);
});

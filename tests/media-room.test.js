'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup(configureRoom = () => {}) {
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
  ].map(event => [event, event]));
  const rooms = [];
  class Room {
    constructor() {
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
    async connect() {}
    async disconnect() { this.disconnected = true; }
    async startAudio() { this.canPlaybackAudio = true; }
  }
  const notices = [];
  const account = { userId: 'user' };
  const context = vm.createContext({
    $, crypto: require('node:crypto').webcrypto, Uint8Array,
    DB: { mode: 'superapp' }, paidAccess: true,
    ZapNickCloud: {
      getSession: () => account,
      createLiveToken: async () => ({ token: 'test-token', url: 'wss://example.test' }),
    },
    toast: message => notices.push(message),
    openM: () => {}, closeM: () => {}, copyText: () => {},
  });
  function $(id) { return element(id); }
  const html = fs.readFileSync('index.html', 'utf8');
  const source = html.slice(html.indexOf('async function loadLiveKit()'), html.indexOf('async function setMode(m)'));
  vm.runInContext(`
    let liveKitModule = null, liveRoom = null, liveRoomName = '', mediaJoining = false;
    let mediaGeneration = 0, mediaMicrophoneEnabled = false, mediaCameraEnabled = false;
    ${source}
    loadLiveKit = async () => ({ Room, RoomEvent: events });
    globalThis.media = { joinMediaRoom, closeMediaRoom, toggleMediaCamera, toggleMediaMicrophone };
  `, Object.assign(context, { Room, events }));
  return { media: context.media, rooms, element, notices };
}

test('audience subscribes without enabling devices; host enables devices', async () => {
  const { media, rooms, element } = setup();
  await media.joinMediaRoom('live_0123456789abcdef', 'audience', 'Live', false);
  assert.deepEqual(rooms[0].calls, []);
  assert.equal(element('mediaMuteBtn').disabled, true);
  assert.match(element('mediaRoomCode').textContent, /live_0123456789abcdef/);
  await media.closeMediaRoom(false);
  await media.joinMediaRoom('live_fedcba9876543210', 'host', 'Live', true);
  assert.deepEqual(rooms[1].calls, [['microphone', true], ['camera', true]]);
  assert.equal(element('mediaCameraBtn').disabled, false);
});

test('failed camera changes leave the control state correct for retry', async () => {
  const { media, rooms, element } = setup();
  await media.joinMediaRoom('call_audio_0123456789abcdef', 'participant', 'Áudio', false);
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
  const pending = media.joinMediaRoom('call_audio_fedcba9876543210', 'participant', 'Áudio', false);
  await new Promise(resolve => setImmediate(resolve));
  await media.closeMediaRoom(false);
  release();
  await pending;
  assert.equal(stopped, 1);
  assert.equal(element('mediaRoomCode').textContent, '');
});

test('playback and reconnection problems are visible to the user', async () => {
  const { media, rooms, element } = setup();
  await media.joinMediaRoom('live_0123456789abcdef', 'audience', 'Live', false);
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

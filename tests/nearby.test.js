'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup({ mode = 'superapp', voice = false, candidates = true, getUserMedia } = {}) {
  const elements = new Map(), peers = [], notices = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      value:'', checked:id === 'nearbyVoice' && voice, textContent:'', children:[],
      appendChild(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
    });
    return elements.get(id);
  };
  class Peer {
    constructor(options) {
      this.options = options;
      this.iceGatheringState = 'complete';
      this.signalingState = 'stable';
      this.transceivers = [];
      peers.push(this);
    }
    createDataChannel(label) {
      this.channel = { label, readyState:'open', sent:[], send(value) { this.sent.push(value); }, close() {} };
      return this.channel;
    }
    addTransceiver(kind, options) {
      this.transceivers.push({ direction:options.direction, receiver:{ track:{ kind } } });
    }
    getTransceivers() { return this.transceivers; }
    addTrack() {}
    async createOffer() { return { type:'offer', sdp:candidates ? 'v=0\r\na=candidate:1 1 udp 1 host.local 123 typ host\r\n' : 'v=0\r\n' }; }
    async createAnswer() { return { type:'answer', sdp:'v=0\r\na=candidate:1 1 udp 1 host.local 123 typ host\r\n' }; }
    async setLocalDescription(value) {
      this.localDescription = value;
      this.signalingState = value.type === 'offer' ? 'have-local-offer' : 'stable';
    }
    async setRemoteDescription(value) { this.remoteDescription = value; }
    close() { this.closed = true; }
  }
  const document = { createElement:() => ({ textContent:'' }) };
  const context = vm.createContext({
    $, document, DB:{ mode }, TextEncoder, RTCPeerConnection:Peer,
    window:{ isSecureContext:true, RTCPeerConnection:Peer },
    navigator:{ mediaDevices:{ getUserMedia:getUserMedia || (() => { throw new Error('unexpected microphone'); }) } },
    toast:message => notices.push(message), closeM:() => {},
    setTimeout, clearTimeout,
  });
  function $(id) { return element(id); }
  const html = fs.readFileSync('index.html', 'utf8');
  const source = html.slice(html.indexOf('function stopNearby('), html.indexOf('async function setMode('));
  vm.runInContext(`
    let nearbyPeer=null, nearbyChannel=null, nearbyStream=null, nearbyGeneration=0, nearbyBusy=false;
    ${source}
    globalThis.app={ createNearbyOffer, answerNearbyOffer, finishNearbyAnswer, sendNearbyMessage, closeNearby };
  `, context);
  return { ...context.app, element, peers, notices };
}

test('local messages use a direct peer channel and render received text without HTML', async () => {
  const app = setup();
  await app.createNearbyOffer();
  assert.equal(app.peers.length, 1);
  assert.equal(app.peers[0].options.iceServers.length, 0);
  assert.equal(JSON.parse(app.element('nearbyLocal').value).type, 'offer');
  app.element('nearbyInput').value = 'Olá';
  app.sendNearbyMessage();
  assert.equal(JSON.parse(app.peers[0].channel.sent[0]).text, 'Olá');
  app.peers[0].channel.onmessage({ data:JSON.stringify({ type:'message', text:'<img onerror=alert(1)>' }) });
  assert.equal(app.element('nearbyMessages').children.at(-1).textContent, 'Outra pessoa: <img onerror=alert(1)>');
  app.closeNearby();
  assert.equal(app.peers[0].closed, true);
  assert.equal(app.element('nearbyMessages').children.length, 0);
});

test('cancelling while microphone permission is pending stops a late stream', async () => {
  let release, stopped = 0;
  const pending = new Promise(resolve => { release = resolve; });
  const app = setup({ voice:true, getUserMedia:() => pending });
  const offer = app.createNearbyOffer();
  app.closeNearby();
  release({ getTracks:() => [{ stop() { stopped++; } }] });
  await offer;
  assert.equal(stopped, 1);
  assert.equal(app.element('nearbyLocal').value, '');
  assert.equal(app.peers[0].closed, true);
});

test('kids mode refuses microphone access and invalid invites do not create a peer', async () => {
  const kids = setup({ mode:'kids', voice:true });
  await kids.createNearbyOffer();
  assert.match(kids.notices.at(-1), /Modo Kids/);
  assert.equal(kids.peers[0].closed, true);
  const other = setup();
  other.element('nearbyRemote').value = JSON.stringify({ version:1, type:'answer', sdp:'not an offer' });
  await other.answerNearbyOffer();
  assert.equal(other.peers.length, 0);
  assert.match(other.notices.at(-1), /inválido/i);
});

test('an invite is not offered when the browser finds no local addresses', async () => {
  const app = setup({ candidates:false });
  await app.createNearbyOffer();
  assert.equal(app.element('nearbyLocal').value, '');
  assert.equal(app.peers[0].closed, true);
  assert.match(app.notices.at(-1), /Nenhum endereço local/);
});

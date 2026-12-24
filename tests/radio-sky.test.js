'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const html = fs.readFileSync('index.html', 'utf8');
const extract = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));

function radioSetup(requestDevice, enabled = true) {
  const notices = [], elements = {};
  const element = id => elements[id] ||= {
    disabled:false, checked:false, value:'', textContent:'', children:[],
    appendChild(child) { this.children.push(child); },
    get firstElementChild() { return { remove:() => this.children.shift() }; }
  };
  const session = { userId:'test' };
  element('radioSend').disabled = true;
  element('radioDisconnect').disabled = true;
  const context = vm.createContext({
    TextEncoder, TextDecoder, navigator:{ bluetooth:{ requestDevice } },
    document:{ createElement:() => ({ textContent:'' }) }, $:element,
    ZapNickCloud:{ getSession:() => session }, paidAccess:true, RADIO_E2EE_READY:enabled,
    toast:message => notices.push(message)
  });
  vm.runInContext(
    "let radioDevice=null, radioWriter=null, radioReceiver=null, radioBuffer='', radioDecoder=null, radioConnecting=false, radioGeneration=0;\n" +
    extract('function appendRadioLog(', 'function persistSkyObservations(') +
    '\nglobalThis.handlers = { connectRadio, disconnectRadio, sendRadio, receiveRadio };', context
  );
  return { ...context.handlers, element, notices };
}

test('radio cannot connect while end-to-end encryption is unavailable', async () => {
  let requested = false;
  const app = radioSetup(async () => { requested = true; }, false);
  await app.connectRadio();
  await app.sendRadio();
  assert.equal(requested, false);
  assert.match(app.notices.at(-1), /bloqueado.*criptografia ponta a ponta/);
});

function mockDevice() {
  const written = [], listeners = {};
  const writer = { writeValueWithResponse:async bytes => written.push(Buffer.from(bytes)) };
  const receiver = {
    addEventListener:(_name, listener) => { listeners.receive = listener; },
    removeEventListener:() => { delete listeners.receive; },
    startNotifications:async () => {}
  };
  const device = {
    addEventListener:(_name, listener) => { listeners.disconnect = listener; },
    gatt:{
      connected:false,
      connect:async function () {
        this.connected = true;
        return { getPrimaryService:async () => ({
          getCharacteristic:async id => id.includes('0002-') ? writer : receiver
        }) };
      },
      disconnect() { this.connected = false; listeners.disconnect?.(); }
    }
  };
  return { device, written, receiver, listeners };
}

test('radio requires local confirmation and enforces the 20-byte UTF-8 limit', async () => {
  const mock = mockDevice(), app = radioSetup(async () => mock.device);
  await app.connectRadio();
  app.element('radioText').value = 'Olá';
  await app.sendRadio();
  assert.match(app.notices.at(-1), /regras locais/);
  app.element('radioCompliance').checked = true;
  app.element('radioText').value = 'á'.repeat(11);
  await app.sendRadio();
  assert.match(app.notices.at(-1), /20 bytes/);
  app.element('radioText').value = 'Olá';
  await app.sendRadio();
  assert.equal(mock.written.length, 1);
  assert.equal(mock.written[0].toString(), 'Olá');
  assert.match(app.element('radioLog').children.at(-1).textContent, /entrega não confirmada/);
  app.disconnectRadio();
  assert.equal(app.element('radioSend').disabled, true);
});

test('cancelling device selection prevents a late connection', async () => {
  const mock = mockDevice();
  let resolve;
  const app = radioSetup(() => new Promise(done => { resolve = done; }));
  const connecting = app.connectRadio();
  app.disconnectRadio();
  resolve(mock.device);
  await connecting;
  assert.equal(mock.device.gatt.connected, false);
  assert.equal(app.element('radioSend').disabled, true);
});

test('sky diary does not report success or erase inputs if local storage fails', () => {
  const elements = {
    skyDescription:{ value:'Luz distante' }, skyConditions:{ value:'Nublado' }
  };
  const notices = [], context = vm.createContext({
    DB:{ skyObservations:[] }, KEY:'test',
    localStorage:{ setItem() { throw new Error('full'); } },
    $:id => elements[id], toast:message => notices.push(message)
  });
  vm.runInContext(extract('function persistSkyObservations(', 'function saveNote()') +
    '\nglobalThis.saveSkyObservation = saveSkyObservation;', context);
  context.saveSkyObservation();
  assert.equal(context.DB.skyObservations.length, 0);
  assert.equal(elements.skyDescription.value, 'Luz distante');
  assert.match(notices.at(-1), /Não foi possível salvar/);
});

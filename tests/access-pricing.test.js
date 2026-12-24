'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup() {
  const nodes = new Map(), notices = [];
  let closed = 0, groupLoads = 0, donationLoads = 0;
  const node = id => {
    if (!nodes.has(id)) {
      const classes = new Set(id === 'v-access' ? ['on'] : []);
      nodes.set(id, {
        id, textContent:'', reset() {},
        classList:{
          add: name => classes.add(name),
          remove: name => classes.delete(name),
          toggle: (name, force) => force ? classes.add(name) : classes.delete(name),
          contains: name => classes.has(name),
        },
      });
    }
    return nodes.get(id);
  };
  const views = ['v-access', 'v-chat', 'v-senior', 'v-feed', 'v-donations'].map(node);
  const context = vm.createContext({
    $:node,
    document:{
      querySelectorAll: selector => selector === '.view' ? views : [],
      querySelector: selector => selector === '.view.on' ? views.find(view => view.classList.contains('on')) : null,
    },
    DB:{ mode:'superapp' }, ZapNickCloud:{ getSession:() => ({ userId:'test' }) },
    toast: message => notices.push(message),
    loadCloudGroups: () => { groupLoads++; },
    loadBusinessAds: () => {},
    loadDonationInfo: () => { donationLoads++; },
    closeMediaRoom: () => { closed++; },
    disconnectRadio: () => {},
    renderAll: () => {},
    updatePaymentInstructions: () => {},
    businessAdPages:{ approved:0, mine:0 },
    roomCryptoKeys:new Map(), directMessageSnapshots:new Map(),
    cloudGroups:[], cloudGroupsSession:null, groupLoadGeneration:0,
    radioDevice:null, radioConnecting:false,
  });
  const html = fs.readFileSync('index.html', 'utf8');
  const extract = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
  vm.runInContext(`
    let paidAccess=false, liveRoom=null, mediaJoining=false, mediaRequiresPaidAccess=false;
    ${extract('function go(viewId)', 'function detectDevice()')}
    ${extract('function setPaidAccess(allowed)', 'function setAdminAccess(allowed)')}
    globalThis.app={go,setPaidAccess,startRoom:paid=>{liveRoom={};mediaRequiresPaidAccess=paid;}};
  `, context);
  return { ...context.app, node, notices, getClosed:() => closed, getGroupLoads:() => groupLoads, getDonationLoads:() => donationLoads };
}

test('unpaid users can open chat, health and donations, but not paid views', () => {
  const app = setup();
  app.go('v-chat');
  assert.equal(app.node('v-chat').classList.contains('on'), true);
  assert.equal(app.getGroupLoads(), 0);
  app.go('v-senior');
  assert.equal(app.node('v-senior').classList.contains('on'), true);
  app.go('v-donations');
  assert.equal(app.node('v-donations').classList.contains('on'), true);
  assert.equal(app.getDonationLoads(), 1);
  app.setPaidAccess(false);
  assert.equal(app.node('v-donations').classList.contains('on'), true);
  app.go('v-feed');
  assert.equal(app.node('v-access').classList.contains('on'), true);
  assert.match(app.notices.at(-1), /mensagens individuais/i);
});

test('adding a person is available from the conversation list', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const list = html.match(/<aside class="chat-list-pane">([\s\S]*?)<\/aside>/);
  assert.ok(list, 'conversation list not found');
  assert.match(list[1], /<button\b[^>]*onclick="openFriendModal\(\)"[^>]*>[^<]*Adicionar pessoa<\/button>/);
});

test('loss of paid access keeps a free call and chat open, but closes a paid room', () => {
  const app = setup();
  app.go('v-chat');
  app.startRoom(false);
  app.setPaidAccess(false);
  assert.equal(app.getClosed(), 0);
  assert.equal(app.node('v-chat').classList.contains('on'), true);
  app.startRoom(true);
  app.setPaidAccess(false);
  assert.equal(app.getClosed(), 1);
});

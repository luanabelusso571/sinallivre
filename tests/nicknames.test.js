'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

test('the application inline script parses as a whole', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(script, 'application script not found');
  assert.doesNotThrow(() => new vm.Script(script[1]));
});

function setup({ account = null, saveProfile = async () => {} } = {}) {
  const elements = new Map([
    ['nickIn', { value:'José_123' }],
  ]);
  const notices = [], saved = [];
  let current = account;
  const context = vm.createContext({
    $:id => elements.get(id),
    DB:{ nick:'anterior', mode:'superapp', activeRoom:'amizade' },
    document:{ body:{ dataset:{} } },
    ZapNickCloud:{ getSession:() => current, isExpired:() => false, saveProfile },
    toast:message => notices.push(message), save:() => saved.push(true),
    closeM:() => {}, renderAll:() => {}, go:() => {}, updateCloudStatus:() => {},
    liveRoom:null, mediaJoining:false, nearbyPeer:null,
  });
  const html = fs.readFileSync('index.html', 'utf8');
  const extract = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
  vm.runInContext(
    extract('function normalizeNick(', 'function fallbackCopy(') +
    extract('async function setMode(', 'async function continueOnboarding(') +
    '\nglobalThis.app = { setMode, validateNickname };', context
  );
  return { ...context.app, context, notices, saved, setSession:value => { current = value; } };
}

test('an offline nickname is explicitly local rather than globally reserved', async () => {
  const app = setup();
  assert.equal(await app.setMode('superapp'), true);
  assert.equal(app.context.DB.nick, 'jose_123');
  assert.match(app.notices.at(-1), /local.*não reservado/);
  assert.equal(app.validateNickname('admin').ok, false);
});

test('onboarding does not request a phone number', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const onboarding = html.slice(html.indexOf('<div id="m-age"'), html.indexOf('<div id="m-vip"'));
  assert.doesNotMatch(onboarding, /type="tel"|phoneIn/i);
});

test('a nickname conflict leaves the previous profile unchanged', async () => {
  const app = setup({ account:{ userId:'alice' }, saveProfile:async () => { throw new Error('Este apelido já está em uso.'); } });
  assert.equal(await app.setMode('superapp'), false);
  assert.equal(app.context.DB.nick, 'anterior');
  assert.match(app.notices.at(-1), /já está em uso/);
  assert.equal(app.saved.length, 0);
});

test('an account change while saving does not apply the old nickname to the new account', async () => {
  let finish;
  const request = new Promise(resolve => { finish = resolve; });
  const app = setup({ account:{ userId:'alice' }, saveProfile:() => request });
  const pending = app.setMode('superapp');
  app.setSession({ userId:'bob' });
  finish();
  assert.equal(await pending, false);
  assert.equal(app.context.DB.nick, 'anterior');
  assert.match(app.notices.at(-1), /conta mudou/);
});

test('signing into an account without a profile does not claim a previous local nickname', async () => {
  const account = { userId:'bob' };
  const elements = new Map([
    ['accountEmail', { value:'bob@example.test' }],
    ['accountPassword', { value:'password' }],
    ['accountStatus', { textContent:'' }],
  ]);
  let claims = 0;
  const context = vm.createContext({
    $:id => elements.get(id),
    DB:{ nick:'anterior' },
    ZapNickCloud:{
      signIn:async () => {}, getSession:() => account,
      getProfile:async () => null, saveProfile:async () => { claims++; },
    },
    cancelChatRecording:() => {}, setAdminAccess:() => {}, setPaidAccess:() => {},
    clearRoomKeys:() => {}, renderMsgs:() => {}, updateCloudStatus:() => {},
    startFriendRequestPolling:() => {},
    refreshAdminAccess:async () => {}, refreshPaidAccess:async () => {}, loadPurchasePanel:async () => {},
    toast:() => {}, liveRoom:null, mediaJoining:false,
  });
  const html = fs.readFileSync('index.html', 'utf8');
  vm.runInContext(html.slice(html.indexOf('async function cloudSignIn('), html.indexOf('async function cloudSignUp(')) +
    '\nglobalThis.signIn = cloudSignIn;', context);
  await context.signIn();
  assert.equal(claims, 0);
  assert.match(elements.get('accountStatus').textContent, /nome local não está registrado/);
});

test('signup requiring email confirmation does not claim the nickname', async () => {
  const notices = [];
  const elements = new Map([
    ['accountEmail', { value:'bob@example.test' }],
    ['accountPassword', { value:'password' }],
    ['accountStatus', { textContent:'' }],
  ]);
  let claims = 0;
  const context = vm.createContext({
    $:id => elements.get(id), DB:{ nick:'bob', ageGroup:'adult' },
    ZapNickCloud:{ signUp:async () => false, saveProfile:async () => { claims++; } },
    cancelChatRecording:() => {}, setAdminAccess:() => {}, setPaidAccess:() => {},
    clearRoomKeys:() => {}, renderMsgs:() => {}, updateCloudStatus:() => {},
    startFriendRequestPolling:() => {},
    toast:message => notices.push(message), liveRoom:null, mediaJoining:false,
  });
  const html = fs.readFileSync('index.html', 'utf8');
  vm.runInContext(html.slice(html.indexOf('async function cloudSignUp('), html.indexOf('async function cloudSignOut(')) +
    '\nglobalThis.signUp = cloudSignUp;', context);
  await context.signUp();
  assert.equal(claims, 0);
  assert.match(elements.get('accountStatus').textContent, /link mais recente enviado por e-mail/);
  assert.match(notices.at(-1), /confirmação/);
});

test('signup reports whether the connected account registered its nickname', async () => {
  for (const fail of [false, true]) {
    const account = { userId:'bob' };
    const notices = [];
    const elements = new Map([
      ['accountEmail', { value:'bob@example.test' }],
      ['accountPassword', { value:'password' }],
      ['accountStatus', { textContent:'' }],
    ]);
    const context = vm.createContext({
      $:id => elements.get(id), DB:{ nick:'bob', ageGroup:'adult' },
      ZapNickCloud:{
        signUp:async () => true, getSession:() => account,
        saveProfile:async () => { if (fail) throw new Error('Este apelido já está em uso.'); },
      },
      normalizeNick:value => value,
      cancelChatRecording:() => {}, setAdminAccess:() => {}, setPaidAccess:() => {},
      clearRoomKeys:() => {}, renderMsgs:() => {}, updateCloudStatus:() => {},
      startFriendRequestPolling:() => {},
      refreshAdminAccess:async () => {}, refreshPaidAccess:async () => {}, loadPurchasePanel:async () => {},
      toast:message => notices.push(message), liveRoom:null, mediaJoining:false,
    });
    const html = fs.readFileSync('index.html', 'utf8');
    vm.runInContext(html.slice(html.indexOf('async function cloudSignUp('), html.indexOf('async function cloudSignOut(')) +
      '\nglobalThis.signUp = cloudSignUp;', context);
    await context.signUp();
    assert.match(elements.get('accountStatus').textContent, fail ? /não foi possível registrar.*já está em uso/ : /Conectado como @bob/);
    assert.match(notices.at(-1), fail ? /apelido não foi registrado/ : /apelido registrado/);
  }
});

test('resending email confirmation reports the outcome without exposing account existence', async () => {
  for (const fail of [false, true]) {
    const elements = new Map([
      ['accountEmail', { value:' alice@example.test ' }],
      ['accountStatus', { textContent:'' }],
    ]);
    let requestedEmail = null;
    const context = vm.createContext({
      $:id => elements.get(id),
      ZapNickCloud:{
        resendSignupConfirmation:async email => {
          requestedEmail = email;
          if (fail) throw new Error('Serviço temporariamente indisponível.');
        },
      },
      toast:() => {},
    });
    const html = fs.readFileSync('index.html', 'utf8');
    vm.runInContext(html.slice(html.indexOf('async function cloudResendConfirmation('), html.indexOf('async function cloudSignOut(')) +
      '\nglobalThis.resend = cloudResendConfirmation;', context);
    await context.resend();
    assert.equal(requestedEmail, 'alice@example.test');
    assert.match(elements.get('accountStatus').textContent, fail ? /temporariamente indisponível/ : /Se houver uma conta aguardando confirmação/);
  }
});

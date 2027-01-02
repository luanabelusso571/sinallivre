'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup({ account = null, getPaymentSettings = async () => ({ pixKey: '' }) } = {}) {
  const elements = new Map(
    ['donationPix', 'donationPixLabel', 'donationCopyBtn', 'donationLoginBtn', 'donationStatus']
      .map(id => [id, {
        value: '', textContent: '', disabled: false,
        classList: {
          values: new Set(),
          add(name) { this.values.add(name); },
          remove(name) { this.values.delete(name); },
          toggle(name, force) { if (force) this.add(name); else this.remove(name); }
        }
      }])
  );
  const copied = [], notices = [];
  let session = account;
  const context = vm.createContext({
    $: id => elements.get(id),
    ZapNickCloud: { getSession: () => session, getPaymentSettings },
    copyText: (...args) => copied.push(args),
    toast: message => notices.push(message)
  });
  const html = fs.readFileSync('index.html', 'utf8');
  const start = html.indexOf('async function loadDonationInfo(');
  const code = html.slice(start, html.indexOf('function toAuthIdentity(', start));
  vm.runInContext(
    "let donationPixKey = '', donationSession = null, donationLoadGeneration = 0;\n" +
    code + '\nglobalThis.donations = { loadDonationInfo, copyDonationPix };', context
  );
  return { ...context.donations, elements, copied, notices, setSession: value => { session = value; } };
}

test('donations require login and do not display a key when unconfigured', async () => {
  const app = setup();
  await app.loadDonationInfo();
  assert.match(app.elements.get('donationStatus').textContent, /Entre na sua conta/);
  assert.equal(app.elements.get('donationCopyBtn').disabled, true);
  app.setSession({ userId: 'alice' });
  await app.loadDonationInfo();
  assert.match(app.elements.get('donationStatus').textContent, /não foi configurada/);
  assert.equal(app.elements.get('donationCopyBtn').disabled, true);
});

test('donations display and copy the configured Pix key', async () => {
  const account = { userId: 'alice' };
  const app = setup({ account, getPaymentSettings: async () => ({ pixKey: ' pix-key ' }) });
  await app.loadDonationInfo();
  assert.equal(app.elements.get('donationPix').value, 'pix-key');
  assert.equal(app.elements.get('donationCopyBtn').disabled, false);
  app.copyDonationPix();
  assert.equal(app.copied[0][0], 'pix-key');
  app.setSession(null);
  app.copyDonationPix();
  assert.equal(app.copied.length, 1);
  assert.equal(app.elements.get('donationCopyBtn').disabled, true);
});

test('failed or outdated requests do not show a stale Pix key', async () => {
  let resolveFirst;
  let calls = 0;
  const app = setup({
    account: { userId: 'alice' },
    getPaymentSettings: () => ++calls === 1
      ? new Promise(resolve => { resolveFirst = resolve; })
      : Promise.reject(new Error('Sem conexão'))
  });
  const first = app.loadDonationInfo();
  await app.loadDonationInfo();
  resolveFirst({ pixKey: 'old-key' });
  await first;
  assert.match(app.elements.get('donationStatus').textContent, /Sem conexão/);
  assert.equal(app.elements.get('donationPix').value, '');
  assert.equal(app.elements.get('donationCopyBtn').disabled, true);
});

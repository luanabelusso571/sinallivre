'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function clientSetup(responses) {
  const calls = [];
  const session = JSON.stringify({ userId: 'owner', accessToken: 'token', expiresAt: Date.now() + 60000 });
  const context = vm.createContext({
    window: {}, URL,
    localStorage: { getItem: () => session, setItem() {}, removeItem() {} },
    fetch: async (url, options) => {
      calls.push({ url, options });
      const response = responses.shift();
      assert.ok(response);
      return { ok: response.status < 400, status: response.status, text: async () => JSON.stringify(response.body) };
    }
  });
  vm.runInContext(fs.readFileSync('supabase-client.js', 'utf8'), context);
  return { client: context.window.ZapNickCloud, calls };
}

test('public listings and authenticated publishing and removal use the expected API', async () => {
  const { client, calls } = clientSetup([
    { status: 200, body: [{ id: 'one' }] },
    { status: 201, body: null },
    { status: 200, body: [{ id: 'one' }] }
  ]);
  assert.equal((await client.getLiveWall())[0].id, 'one');
  await client.addLiveWallEntry('  Minha live  ', 'https://example.com/live');
  await client.removeLiveWallEntry('one');
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer token');
  assert.deepEqual(JSON.parse(calls[1].options.body), { title: 'Minha live', url: 'https://example.com/live' });
  assert.equal(calls[2].options.method, 'DELETE');
  assert.equal(calls[2].options.headers.Prefer, 'return=representation');
});

test('invalid links and unauthorized deletions fail visibly', async () => {
  const { client, calls } = clientSetup([{ status: 200, body: [] }]);
  for (const link of ['javascript:alert(1)', 'http://example.com', 'https://user:pass@example.com']) {
    await assert.rejects(client.addLiveWallEntry('Live', link), /HTTPS/);
  }
  assert.equal(calls.length, 0);
  await assert.rejects(client.removeLiveWallEntry('not-owned'), /Não foi possível remover/);
});

function node(tag) {
  return {
    tag, children: [], textContent: '', disabled: false,
    appendChild(child) { this.children.push(child); },
    replaceChildren(...children) { this.children = children; },
    addEventListener(type, fn) { this[type] = fn; }
  };
}

function uiSetup(cloud) {
  const html = fs.readFileSync('index.html', 'utf8');
  const elements = {
    liveWallStatus: node('status'), liveWallList: node('list'),
    liveWallTitle: { value: 'Minha live' }, liveWallUrl: { value: 'https://example.com/' },
    liveWallSubmit: { disabled: false }
  };
  const notices = [];
  let accountOpened = false;
  const context = vm.createContext({
    document: { createElement: node },
    $: id => elements[id],
    hasCloud: () => true,
    ZapNickCloud: cloud,
    toast: message => notices.push(message),
    openAccountModal: () => { accountOpened = true; },
    confirm: () => true
  });
  vm.runInContext(
    html.slice(html.indexOf('let liveWallGeneration ='), html.indexOf('// === CHATS (AMIGOS')) +
    '\nglobalThis.handlers = { loadLiveWall, submitLiveWall, removeLiveWallEntry };', context
  );
  return { ...context.handlers, elements, notices, get accountOpened() { return accountOpened; } };
}

test('the wall displays titles as text, rejects unsafe links and only offers removal to the author', async () => {
  const app = uiSetup({
    getSession: () => ({ userId: 'owner' }),
    getLiveWall: async () => [
      { id: 'one', author_id: 'owner', title: '<script>bad</script>', url: 'https://example.com/' },
      { id: 'two', author_id: 'other', title: 'Outra', url: 'javascript:bad' }
    ],
    normalizeLiveWallUrl: link => {
      const url = new URL(link);
      if (url.protocol !== 'https:') throw new Error('inseguro');
      return url.href;
    }
  });
  await app.loadLiveWall();
  const [own, other] = app.elements.liveWallList.children;
  assert.equal(own.children[0].textContent, '<script>bad</script>');
  assert.equal(own.children[1].rel, 'noopener noreferrer');
  assert.equal(own.children[2].textContent, 'Remover');
  assert.equal(other.children[1].textContent, 'Link inválido.');
  assert.equal(other.children.length, 2);
});

test('a signed-out user keeps the draft and is prompted to sign in', async () => {
  const app = uiSetup({ getSession: () => null });
  await app.submitLiveWall({ preventDefault() {} });
  assert.equal(app.accountOpened, true);
  assert.equal(app.elements.liveWallTitle.value, 'Minha live');
  assert.match(app.notices[0], /Entre na conta/);
});

test('a failed publication preserves the draft and re-enables the button', async () => {
  const app = uiSetup({
    getSession: () => ({ userId: 'owner' }),
    addLiveWallEntry: async () => { throw new Error('Sem conexão'); }
  });
  await app.submitLiveWall({ preventDefault() {} });
  assert.equal(app.elements.liveWallTitle.value, 'Minha live');
  assert.equal(app.elements.liveWallSubmit.disabled, false);
  assert.equal(app.notices[0], 'Sem conexão');
});

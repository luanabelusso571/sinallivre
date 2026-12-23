'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

test('service worker never intercepts external or no-store requests', () => {
  const listeners = {};
  const context = vm.createContext({
    URL,
    self: {
      location: { origin: 'https://example.test' },
      addEventListener: (event, callback) => { listeners[event] = callback; }
    }
  });
  vm.runInContext(fs.readFileSync('sw.js', 'utf8'), context);
  for (const request of [
    { method: 'GET', url: 'https://project.supabase.co/rest/v1/profiles', cache: 'default' },
    { method: 'GET', url: 'https://example.test/version.json', cache: 'no-store' },
    { method: 'POST', url: 'https://example.test/', cache: 'default' }
  ]) {
    listeners.fetch({ request, respondWith: () => assert.fail('request must bypass the service worker cache') });
  }
});

test('offline fallback serves the app only for navigation', async () => {
  const listeners = {};
  const offline = new Error('offline');
  const context = vm.createContext({
    URL,
    self: {
      location: { origin: 'https://example.test' },
      addEventListener: (event, callback) => { listeners[event] = callback; }
    },
    caches: { match: async request => request === './index.html' ? 'offline app' : undefined },
    fetch: async () => { throw offline; }
  });
  vm.runInContext(fs.readFileSync('sw.js', 'utf8'), context);
  let response;
  const request = { method: 'GET', url: 'https://example.test/page', cache: 'default' };
  listeners.fetch({ request: { ...request, mode: 'navigate' }, respondWith: value => { response = value; } });
  assert.equal(await response, 'offline app');
  listeners.fetch({ request: { ...request, mode: 'no-cors' }, respondWith: value => { response = value; } });
  await assert.rejects(response, error => error === offline);
});

test('activation removes only obsolete ZapNick caches', async () => {
  const listeners = {};
  const removed = [];
  let claimed = false;
  const context = vm.createContext({
    URL,
    self: {
      location: { origin: 'https://example.test' },
      addEventListener: (event, callback) => { listeners[event] = callback; },
      clients: { claim: async () => { claimed = true; } }
    },
    caches: {
      keys: async () => ['other-app-cache', 'zapnick-old', 'zapnick-v12.1-nexus-cache-v9', 'zapnick-v12.1-nexus-cache-v10'],
      delete: async key => { removed.push(key); }
    }
  });
  vm.runInContext(fs.readFileSync('sw.js', 'utf8'), context);
  let activation;
  listeners.activate({ waitUntil: value => { activation = value; } });
  await activation;
  assert.deepEqual(removed, ['zapnick-old', 'zapnick-v12.1-nexus-cache-v9', 'zapnick-v12.1-nexus-cache-v10']);
  assert.equal(claimed, true);
});

test('cache write failure does not prevent returning a successful network response', async () => {
  const listeners = {};
  const response = { ok: true, clone: () => ({}) };
  const warnings = [];
  const context = vm.createContext({
    URL,
    console: { warn: (...args) => { warnings.push(args); } },
    self: {
      location: { origin: 'https://example.test' },
      addEventListener: (event, callback) => { listeners[event] = callback; }
    },
    caches: {
      match: async () => undefined,
      open: async () => ({ put: async () => { throw new Error('quota'); } })
    },
    fetch: async () => response
  });
  vm.runInContext(fs.readFileSync('sw.js', 'utf8'), context);
  let result;
  listeners.fetch({
    request: { method: 'GET', url: 'https://example.test/image.png', cache: 'default' },
    respondWith: value => { result = value; }
  });
  assert.equal(await result, response);
  assert.equal(warnings.length, 1);
});

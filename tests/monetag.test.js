'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup({ free = true, native = false, testMode = false } = {}) {
  const scripts = [];
  let existing = false;
  const html = fs.readFileSync('index.html', 'utf8');
  const start = html.indexOf('function loadMonetagWebAds()');
  const end = html.indexOf('function triggerNativeApkAd()', start);
  assert.ok(start !== -1 && end !== -1);
  const context = vm.createContext({
    window:{ __ZN_TEST_MODE:testMode, __ZN_IS_APP:native },
    document:{
      head:{ appendChild(script) { scripts.push(script); existing = true; } },
      documentElement:{ appendChild(script) { scripts.push(script); existing = true; } },
      createElement:() => ({
        dataset:{}, attributes:{}, removed:false,
        setAttribute(name, value) { this.attributes[name] = value; },
        remove() { this.removed = true; existing = false; },
      }),
      querySelector:() => existing ? scripts.at(-1) : null,
    },
    DB:{ ads:{ monetagMultiTagSrc:'https://quge5.com/88/tag.min.js', monetagMultiTagZoneId:'329610' } },
    DEFAULT_ADS:{ monetagMultiTagSrc:'https://quge5.com/88/tag.min.js', monetagMultiTagZoneId:'329610' },
    adWebLoaded:false,
    shouldServeAds:() => free,
    syncMonetagServiceWorker:() => {},
    console:{ warn() {} },
  });
  vm.runInContext(`${html.slice(start, end)}; globalThis.load = loadMonetagWebAds;`, context);
  return { context, scripts };
}

test('Monetag MultiTag loads once for free web users with the configured zone', () => {
  const { context, scripts } = setup();
  context.load();
  context.load();
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://quge5.com/88/tag.min.js');
  assert.equal(scripts[0].attributes['data-zone'], '329610');
  assert.equal(scripts[0].async, true);
});

test('Monetag is not injected for paid users, native APK, or the isolated test site', () => {
  for (const options of [{ free:false }, { native:true }, { testMode:true }]) {
    const { context, scripts } = setup(options);
    context.load();
    assert.equal(scripts.length, 0);
  }
});

test('Monetag loading can retry after a network error', () => {
  const { context, scripts } = setup();
  context.load();
  scripts[0].onerror();
  context.load();
  assert.equal(scripts.length, 2);
  assert.equal(scripts[0].removed, true);
});

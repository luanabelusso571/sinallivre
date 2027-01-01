'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const context = vm.createContext({ URL, TextEncoder, TextDecoder, crypto:globalThis.crypto, btoa, atob, Uint8Array });
vm.runInContext(fs.readFileSync('extras.js', 'utf8'), context);

test('only known live platforms are embedded', () => {
  const embed = context.liveEmbedUrl;
  assert.equal(embed('https://youtu.be/abcdefghijk'), 'https://www.youtube-nocookie.com/embed/abcdefghijk');
  assert.equal(embed('https://www.youtube.com/live/abcdefghijk?si=1'), 'https://www.youtube-nocookie.com/embed/abcdefghijk');
  assert.match(embed('https://www.twitch.tv/canal', 'zapnick.com.br'), /channel=canal&parent=zapnick\.com\.br$/);
  assert.equal(embed('https://youtube.com.evil.example/watch?v=abcdefghijk'), null);
  assert.equal(embed('https://vdo.ninja/?push=abcdefgh&password=abcdefgh'), null);
  assert.equal(embed('javascript:alert(1)'), null);
});

test('radio messages open only with the same code and fit the board limit', async () => {
  const key = await context.deriveLoraKey('codigo-secreto');
  const packet = await context.sealLora(key, 'á'.repeat(50));
  assert.ok(packet.length <= 180);
  assert.equal(await context.openLora(key, packet), 'á'.repeat(50));
  await assert.rejects(context.openLora(await context.deriveLoraKey('outro-codigo'), packet));
  await assert.rejects(context.sealLora(key, 'a'.repeat(101)), /longa/);
});

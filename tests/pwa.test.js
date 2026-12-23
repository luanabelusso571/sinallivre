'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

test('Android installation icons exist, have the declared dimensions and are cached', () => {
  const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
  const context = vm.createContext({ self: { addEventListener: () => {} } });
  vm.runInContext(fs.readFileSync('sw.js', 'utf8') + '\nglobalThis.assets = ASSETS;', context);
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(item => item.sizes === `${size}x${size}` && item.type === 'image/png');
    assert.ok(icon, `missing ${size}x${size} PNG icon`);
    const file = fs.readFileSync(icon.src);
    assert.equal(file.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(file.readUInt32BE(16), size);
    assert.equal(file.readUInt32BE(20), size);
    assert.ok(context.assets.includes(icon.src), `${icon.src} must be available offline`);
  }
});

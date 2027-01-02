'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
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

test('Android starts from bundled assets rather than a remote site', () => {
  const config = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
  assert.equal(config.webDir, 'www');
  assert.equal(config.server.url, undefined);
  assert.equal(config.server.androidScheme, 'https');
  const workflow = fs.readFileSync('.github/workflows/main.yml', 'utf8');
  const bundles = [...workflow.matchAll(/for f in ([^\n]+); do/g)];
  const androidFiles = bundles[1][1].split(/\s+/);
  for (const file of ['index.html', 'supabase-client.js', 'livekit-e2ee-worker.js']) {
    assert.ok(androidFiles.includes(file), `${file} must be bundled in Android`);
  }
});

test('PWA manifest has a stable same-origin identity for store packaging', () => {
  const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
  const manifestUrl = new URL('https://zapnick.com.br/manifest.json');
  assert.equal(new URL(manifest.id, manifestUrl).href, 'https://zapnick.com.br/index.html');
  assert.equal(new URL(manifest.start_url, manifestUrl).origin, manifestUrl.origin);
  assert.equal(new URL(manifest.scope, manifestUrl).origin, manifestUrl.origin);
  assert.ok(manifest.categories.includes('social'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.type === 'image/png'));
});

test('the official media SDK and worker can be prepared for local use', () => {
  const context = vm.createContext({ self:{ addEventListener:() => {} } });
  vm.runInContext(fs.readFileSync('sw.js', 'utf8') + '\nglobalThis.assets = ASSETS;', context);
  assert.ok(fs.existsSync('livekit-e2ee-worker.js'));
  assert.ok(context.assets.includes('./livekit-e2ee-worker.js'));
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'zapnick-livekit-'));
  try {
    execFileSync(process.execPath, ['scripts/prepare-livekit.js', output]);
    for (const file of ['livekit-client.esm.mjs', 'livekit-client.e2ee.worker.mjs']) {
      assert.ok(context.assets.includes('./vendor/' + file));
      assert.deepEqual(fs.readFileSync(path.join(output, file)), fs.readFileSync(path.join('node_modules/livekit-client/dist', file)));
    }
    assert.ok(fs.existsSync(path.join(output, 'livekit-LICENSE')));
  } finally {
    fs.rmSync(output, { recursive:true, force:true });
  }
  const workflow = fs.readFileSync('.github/workflows/main.yml', 'utf8');
  const bundles = [...workflow.matchAll(/for f in ([^\n]+); do/g)];
  assert.equal(bundles.length, 2);
  assert.equal(fs.readFileSync('CNAME', 'utf8').trim(), 'zapnick.com.br');
  assert.ok(bundles[0][1].split(/\s+/).includes('CNAME'));
  assert.ok(bundles.every(match => match[1].split(/\s+/).includes('livekit-e2ee-worker.js')));
  assert.equal((workflow.match(/node scripts\/prepare-livekit\.js www\/vendor/g) || []).length, 2);
});

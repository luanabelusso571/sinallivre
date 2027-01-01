const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('the chat links to the separate official client and explains the account boundary', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /href="https:\/\/app\.element\.io\/" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /use uma conta Matrix/);
  assert.match(html, /O histórico antigo não é transferido/);
});

test('secure chat build rejects a damaged download without creating output', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zapnick-chat-test-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const bin = path.join(tmp, 'bin');
  const output = path.join(tmp, 'output');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/sh
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--output" ]; then
    shift
    printf 'invalid archive' > "$1"
    exit 0
  fi
  shift
done
exit 1
`, { mode: 0o755 });

  const result = spawnSync('sh', ['scripts/build-secure-chat.sh', output], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` },
    encoding: 'utf8',
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /integridade/);
  assert.equal(fs.existsSync(output), false);
});

test('secure chat build does not overwrite existing output', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zapnick-chat-test-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const marker = path.join(tmp, 'keep');
  fs.writeFileSync(marker, 'keep');
  const result = spawnSync('sh', ['scripts/build-secure-chat.sh', tmp], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /já existe/);
  assert.equal(fs.readFileSync(marker, 'utf8'), 'keep');
});

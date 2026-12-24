'use strict';

const fs = require('node:fs');
const path = require('node:path');

const dist = path.dirname(require.resolve('livekit-client'));
const output = process.argv[2] || path.join(__dirname, '..', 'vendor');
fs.mkdirSync(output, { recursive: true });
for (const file of ['livekit-client.esm.mjs', 'livekit-client.e2ee.worker.mjs']) {
  fs.copyFileSync(path.join(dist, file), path.join(output, file));
}
fs.copyFileSync(path.join(dist, '..', 'LICENSE'), path.join(output, 'livekit-LICENSE'));

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

test('LiveKit token endpoint fails closed regardless of the requested role', async () => {
  let handler;
  const context = vm.createContext({
    Deno: { serve: callback => { handler = callback; } },
    Response
  });
  const source = fs.readFileSync('supabase/functions/livekit-token/index.ts', 'utf8');
  vm.runInContext(source.replace('request: Request', 'request'), context);
  for (const role of ['host', 'participant', 'audience']) {
    const response = await handler({
      method: 'POST',
      json: async () => ({ room: 'call_private', role })
    });
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.token, undefined);
  }
  assert.equal((await handler({ method: 'OPTIONS' })).status, 204);
});

'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const userId = '11111111-1111-4111-8111-111111111111';
const liveKitSecret = 'test-livekit-secret-with-enough-entropy';

function createHandler({ authenticated = true, vip = false, vipUntil = null, configured = true, disabledFixture = false } = {}) {
  let handler;
  const calls = [];
  const env = {
    SUPABASE_URL: 'https://supabase.example.test',
    SUPABASE_ANON_KEY: 'test-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    LIVEKIT_URL: 'wss://livekit.example.test',
    LIVEKIT_API_KEY: 'test-livekit-api-key',
    LIVEKIT_API_SECRET: liveKitSecret,
  };
  if (!configured) delete env.LIVEKIT_API_SECRET;
  const context = vm.createContext({
    Deno: {
      serve: callback => { handler = callback; },
      env: { get: key => env[key] },
    },
    TextEncoder,
    Response,
    crypto: crypto.webcrypto,
    btoa,
    fetch: async (url, options) => {
      calls.push({ url: String(url), options });
      if (String(url).includes('/auth/v1/user')) {
        return new Response(JSON.stringify(authenticated ? { id: userId } : { message: 'invalid' }), {
          status: authenticated ? 200 : 401,
        });
      }
      if (String(url).includes('/rest/v1/profiles?')) {
        return new Response(JSON.stringify([{ id: userId, is_vip: vip, vip_until: vipUntil }]), { status: 200 });
      }
      if (String(url).includes('/rest/v1/zapnick_admins?')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      throw new Error('Unexpected request: ' + url);
    },
  });
  let source = fs.readFileSync('supabase/functions/livekit-token/index.ts', 'utf8')
    .replace(/: unknown/g, '')
    .replace(/: number/g, '')
    .replace(/: string/g, '')
    .replace(/: Uint8Array/g, '')
    .replace(/: Response/g, '')
    .replace(/: Record<string, unknown>/g, '')
    .replace('request: Request', 'request')
    .replace(/body as \{[\s\S]*?\}/, 'body');
  if (disabledFixture) source = source.replace('const MEDIA_E2EE_READY = true;', 'const MEDIA_E2EE_READY = false;');
  vm.runInContext(source, context);
  return {
    calls,
    handler,
    request: (body, options = {}) => handler({
      method: options.method || 'POST',
      headers: new Headers({
        ...(options.auth ? { Authorization: 'Bearer user-access-token' } : {}),
        ...(options.origin ? { Origin: options.origin } : {}),
      }),
      text: async () => JSON.stringify(body),
    }),
  };
}

test('the function refuses media tokens if media protection is disabled', async () => {
  const { handler, calls } = createHandler({ vip:true, disabledFixture:true });
  const response = await handler({
    method:'POST', headers:new Headers({ Authorization:'Bearer user-access-token' }),
    text:async () => JSON.stringify({ room:'live_0123456789abcdef', role:'host' })
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /criptografia ponta a ponta/);
  assert.equal(calls.length, 0);
});

test('legacy clients without the encryption capability marker are refused', async () => {
  const { handler, calls } = createHandler({ vip:true });
  const response = await handler({
    method:'POST', headers:new Headers({ Authorization:'Bearer user-access-token' }),
    text:async () => JSON.stringify({ room:'live_0123456789abcdef', role:'host' })
  });
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0);
});

async function decodeToken(response) {
  const { token } = await response.json();
  const [headerPart, claimsPart, signature] = token.split('.');
  const unsigned = `${headerPart}.${claimsPart}`;
  const expected = crypto.createHmac('sha256', liveKitSecret).update(unsigned).digest('base64url');
  assert.equal(signature, expected);
  return {
    header: JSON.parse(Buffer.from(headerPart, 'base64url').toString()),
    claims: JSON.parse(Buffer.from(claimsPart, 'base64url').toString()),
  };
}

test('paid public live viewers receive a signed subscribe-only token', async () => {
  const { handler, calls } = createHandler({ vip: true });
  const response = await handler({
    method: 'POST',
    headers: new Headers({ Authorization: 'Bearer user-access-token' }),
    text: async () => JSON.stringify({ room: 'live_0123456789abcdef', role: 'audience', context:'group', e2ee:1 }),
  });
  assert.equal(response.status, 200);
  const { header, claims } = await decodeToken(response);
  assert.deepEqual(header, { alg: 'HS256', typ: 'JWT' });
  assert.equal(claims.iss, 'test-livekit-api-key');
  assert.equal(claims.sub, userId);
  assert.equal(claims.video.room, 'live_0123456789abcdef');
  assert.equal(claims.video.roomJoin, true);
  assert.equal(claims.video.canSubscribe, true);
  assert.equal(claims.video.canPublish, false);
  assert.equal(claims.video.canPublishData, false);
  assert.equal(calls[0].options.headers.apikey, 'test-anon-key');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer user-access-token');
  assert.equal(calls.some(call => call.url.includes('/profiles?')), true);
});

test('paid users can host public lives and publish only there', async () => {
  const { handler } = createHandler({ vip: true });
  const response = await handler({
    method: 'POST',
    headers: new Headers({ Authorization: 'Bearer user-access-token' }),
    text: async () => JSON.stringify({ room: 'live_fedcba9876543210', role: 'host', context:'group', e2ee:1 }),
  });
  assert.equal(response.status, 200);
  const { claims } = await decodeToken(response);
  assert.equal(claims.video.room, 'live_fedcba9876543210');
  assert.equal(claims.video.canPublish, true);
});

test('lives and video calls require server-confirmed paid access', async () => {
  for (const [room, role] of [
    ['live_0123456789abcdef', 'audience'],
    ['live_0123456789abcdef', 'host'],
    ['call_video_0123456789abcdef', 'participant'],
  ]) {
    const denied = createHandler({ vip: false });
    const deniedResponse = await denied.handler({
      method: 'POST',
      headers: new Headers({ Authorization: 'Bearer user-access-token' }),
      text: async () => JSON.stringify({ room, role, context:'group', e2ee:1 }),
    });
    assert.equal(deniedResponse.status, 403);
    assert.equal((await deniedResponse.json()).token, undefined);
    assert.equal(denied.calls.some(call => call.url.includes('/profiles?')), true);
    assert.equal(denied.calls[1].options.headers.apikey, 'test-service-role-key');
    assert.equal(denied.calls[1].options.headers.Authorization, 'Bearer test-service-role-key');

    const allowed = createHandler({ vip: true });
    const allowedResponse = await allowed.handler({
      method: 'POST',
      headers: new Headers({ Authorization: 'Bearer user-access-token' }),
      text: async () => JSON.stringify({ room, role, context:'group', e2ee:1 }),
    });
    assert.equal(allowedResponse.status, 200);
    const { claims } = await decodeToken(allowedResponse);
    assert.equal(claims.video.room, room);
    assert.equal(claims.video.canPublish, role !== 'audience');
    assert.equal(claims.exp - claims.nbf, 605);
  }
});

test('authenticated unpaid users receive a private audio-only token without a VIP lookup', async () => {
  const { request, calls } = createHandler({ vip:false });
  const response = await request(
    { room:'call_audio_private_0123456789abcdef', role:'participant', context:'private', e2ee:1 },
    { auth:true },
  );
  assert.equal(response.status, 200);
  const { claims } = await decodeToken(response);
  assert.equal(claims.video.canPublish, true);
  assert.equal(claims.video.canPublishData, false);
  assert.deepEqual(claims.video.canPublishSources, ['microphone']);
  assert.equal(calls.some(call => call.url.includes('/profiles?')), false);
});

test('group audio calls require VIP even though private voice calls are free', async () => {
  const { request, calls } = createHandler({ vip:false });
  const response = await request(
    { room:'call_audio_group_0123456789abcdef', role:'participant', context:'group', e2ee:1 },
    { auth:true },
  );
  assert.equal(response.status, 403);
  assert.equal(calls.some(call => call.url.includes('/profiles?')), true);
});

test('an active VIP subscription can request video even without lifetime access', async () => {
  const { request } = createHandler({ vipUntil:'2099-01-01T00:00:00.000Z' });
  const response = await request(
    { room:'call_video_0123456789abcdef', role:'participant', context:'private', e2ee:1 },
    { auth:true },
  );
  assert.equal(response.status, 200);
});

test('invalid room roles and room names are rejected before token minting', async () => {
  const { handler, calls } = createHandler({ vip: true });
  for (const body of [
    { room: 'call_audio_private_0123456789abcdef', role: 'host' },
    { room: 'live_0123456789abcdef', role: 'participant' },
    { room: 'public-room', role: 'audience' },
    { room: 'live_0123456789abcdef', role: 'admin' },
  ]) {
    assert.equal((await handler({
      method: 'POST',
      headers: new Headers({ Authorization: 'Bearer user-access-token' }),
      text: async () => JSON.stringify({ ...body, e2ee:1 }),
    })).status, 400);
  }
  assert.equal(calls.length, 0);
});

test('invalid or missing authentication fails closed', async () => {
  const missing = createHandler();
  assert.equal((await missing.handler({
    method: 'POST',
    headers: new Headers(),
    text: async () => JSON.stringify({ room: 'live_0123456789abcdef', role: 'audience', context:'group', e2ee:1 }),
  })).status, 401);

  const invalid = createHandler({ authenticated: false });
  assert.equal((await invalid.handler({
    method: 'POST',
    headers: new Headers({ Authorization: 'Bearer invalid-token' }),
    text: async () => JSON.stringify({ room: 'live_0123456789abcdef', role: 'audience', context:'group', e2ee:1 }),
  })).status, 401);
});

test('missing server secrets and unsupported HTTP methods fail closed', async () => {
  const { handler } = createHandler({ configured: false });
  const response = await handler({
    method: 'POST',
    headers: new Headers({ Authorization: 'Bearer user-access-token' }),
    text: async () => JSON.stringify({ room: 'live_0123456789abcdef', role: 'audience', context:'group', e2ee:1 }),
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).token, undefined);
  assert.equal((await handler({ method: 'GET', headers: new Headers() })).status, 405);
  assert.equal((await handler({ method: 'OPTIONS', headers: new Headers() })).status, 204);
});

test('only the app and local development origins can request media tokens', async () => {
  for (const origin of ['https://zapnick.com.br', 'https://www.zapnick.com.br']) {
    const app = createHandler({ vip: true });
    const response = await app.request(
      { room: 'live_0123456789abcdef', role: 'audience', context:'group', e2ee:1 },
      { auth: true, origin },
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  }
  const local = createHandler({ vip: true });
  const localResponse = await local.request(
    { room: 'live_0123456789abcdef', role: 'audience', context:'group', e2ee:1 },
    { auth: true, origin: 'http://127.0.0.1:8767' },
  );
  assert.equal(localResponse.status, 200);
  assert.equal(localResponse.headers.get('Access-Control-Allow-Origin'), 'http://127.0.0.1:8767');

  const external = createHandler();
  const externalResponse = await external.request(
    { room: 'live_0123456789abcdef', role: 'audience' },
    { auth: true, origin: 'https://attacker.example.test' },
  );
  assert.equal(externalResponse.status, 403);
  assert.equal(external.calls.length, 0);
});

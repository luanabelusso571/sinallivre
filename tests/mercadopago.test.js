'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const env = name => ({ MP_ACCESS_TOKEN:'t', SUPABASE_URL:'https://db.test', SUPABASE_SERVICE_ROLE_KEY:'s' })[name];

async function run(payment, request) {
  const { handle } = await import('../supabase/functions/mercadopago/index.ts');
  const calls = [], original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, body:init.body && JSON.parse(init.body) });
    if (url.includes('/v1/payments/')) return Response.json(payment);
    if (url.endsWith('/auth/v1/user')) return Response.json({ id:'u1' });
    if (url.endsWith('/checkout/preferences')) return Response.json({ init_point:'https://www.mercadopago.com.br/checkout' });
    return new Response(null, { status:204 });
  };
  try { return { response:await handle(request, env), calls }; }
  finally { globalThis.fetch = original; }
}
const notice = () => new Request('https://fn.test/?data.id=123&type=payment', { method:'POST', body:'{}' });
const paid = { status:'approved', currency_id:'BRL', external_reference:'u1:vip-3', transaction_amount:53.9 };

test('a plan is released only for an approved payment of the full price', async () => {
  const ok = await run(paid, notice());
  assert.deepEqual(ok.calls.at(-1).body, { p_payment_id:'123', p_user:'u1', p_plan:'vip-3' });
  for (const bad of [{ status:'pending' }, { transaction_amount:1 }, { currency_id:'ARS' }, { external_reference:'u1:x' }]) {
    const result = await run({ ...paid, ...bad }, notice());
    assert.equal(result.calls.length, 1);
  }
});

test('the checkout price comes from the server, not from the app', async () => {
  const { response, calls } = await run(null, new Request('https://fn.test/', {
    method:'POST', headers:{ Authorization:'Bearer user' }, body:JSON.stringify({ plan:'semi-1', price:0.01 }),
  }));
  assert.equal(response.status, 200);
  assert.equal(calls.at(-1).body.items[0].unit_price, 4.9);
  assert.equal(calls.at(-1).body.external_reference, 'u1:semi-1');
});

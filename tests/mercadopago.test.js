'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const env = name => ({ MP_ACCESS_TOKEN:'t', SUPABASE_URL:'https://db.test', SUPABASE_SERVICE_ROLE_KEY:'s' })[name];
const userId = '00000000-0000-4000-8000-000000000001';
const orderId = 'ORD01JYH1Z1YJN4HZ8J3Q0RB3YP6D';
const paid = {
  id: orderId, status: 'processed', status_detail: 'accredited', currency: 'BRL',
  external_reference: `${userId}_vip-3`, total_paid_amount: '53.90',
};

async function run(resource, request, overrides = {}) {
  const { handle } = await import('../supabase/functions/mercadopago/index.ts');
  const calls = [], original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, init, body:init.body && JSON.parse(init.body) });
    if (url.includes('/v1/payments/') || url.includes('/v1/orders/')) {
      return overrides.lookup || Response.json(resource);
    }
    if (url.endsWith('/auth/v1/user')) return Response.json({ id:userId });
    if (url.endsWith('/v1/orders')) return overrides.create || Response.json({ checkout_url:'https://www.mercadopago.com.br/checkout' });
    return overrides.apply || new Response(null, { status:204 });
  };
  try { return { response:await handle(request, env), calls }; }
  finally { globalThis.fetch = original; }
}
const notice = () => new Request('https://fn.test/', {
  method:'POST', body:JSON.stringify({ type:'order', data:{ id:orderId } }),
});
const checkout = (data) => new Request('https://fn.test/', {
  method:'POST', headers:{ Authorization:'Bearer user' }, body:JSON.stringify(data),
});

test('checkout creates an order with a server-set price, payer email, and test return URL', async () => {
  const { response, calls } = await run(null, checkout({
    plan:'semi-1', email:'buyer@example.com', price:0.01, return_url:'https://zapnick.com.br/test/',
  }));
  assert.equal(response.status, 200);
  const request = calls.at(-1);
  assert.equal(request.url, 'https://api.mercadopago.com/v1/orders');
  assert.equal(request.body.total_amount, '4.90');
  assert.equal(request.body.items[0].unit_price, '4.90');
  assert.deepEqual(request.body.payer, { email:'buyer@example.com' });
  assert.equal(request.body.external_reference, `${userId}_semi-1`);
  assert.equal(request.body.config.online.success_url, 'https://zapnick.com.br/test/');
  assert.equal(request.body.config.online.pending_url, 'https://zapnick.com.br/test/');
  assert.ok(request.init.headers['X-Idempotency-Key']);
  assert.deepEqual(await response.json(), { url:'https://www.mercadopago.com.br/checkout' });
});

test('checkout rejects invalid payer email, plan, or external return URL without calling Mercado Pago', async () => {
  for (const data of [
    { plan:'semi-1' },
    { plan:'semi-1', email:'bad' },
    { plan:'invalid', email:'a@b.test' },
    { plan:'semi-1', email:'a@b.test', return_url:'https://example.com/steal' },
  ]) {
    const result = await run(null, checkout(data));
    assert.equal(result.response.status, 400);
    assert.equal(result.calls.length, 1);
  }
});

test('order notification releases only an accredited order paid in full', async () => {
  const ok = await run(paid, notice());
  assert.deepEqual(ok.calls.at(-1).body, { p_payment_id:orderId, p_user:userId, p_plan:'vip-3' });
  for (const bad of [
    { status:'pending' }, { status_detail:'refunded' }, { total_paid_amount:'1' },
    { currency:'ARS' }, { external_reference:`${userId}_bad` }, { id:'ORDOTHER' },
  ]) {
    const result = await run({ ...paid, ...bad }, notice());
    assert.equal(result.calls.length, 1);
  }
});

test('lookup and database failures are returned for webhook retry', async () => {
  const lookup = await run(null, notice(), { lookup:new Response(null, { status:503 }) });
  assert.equal(lookup.response.status, 502);
  const apply = await run(paid, notice(), { apply:new Response(null, { status:500 }) });
  assert.equal(apply.response.status, 500);
});

test('checkout reports only the upstream HTTP status when Mercado Pago rejects an order', async () => {
  const result = await run(null, checkout({ plan:'semi-1', email:'a@example.com' }), {
    create:Response.json({ secret:'do not expose' }, { status:403 }),
  });
  assert.equal(result.response.status, 502);
  assert.deepEqual(await result.response.json(), {
    error:'O Mercado Pago recusou o pedido.', upstream_status:403,
  });
});

test('legacy payment notifications continue to be processed', async () => {
  const request = new Request('https://fn.test/?data.id=123&type=payment', { method:'POST', body:'{}' });
  const result = await run({ status:'approved', currency_id:'BRL', external_reference:`${userId}:vip-3`, transaction_amount:53.9 }, request);
  assert.deepEqual(result.calls.at(-1).body, { p_payment_id:'123', p_user:userId, p_plan:'vip-3' });
});

function checkoutClient({ testMode = false, response, networkError = false }) {
  const sessionKey = testMode ? 'zn_supabase_test_session_v1' : 'zn_supabase_session_v1';
  const session = JSON.stringify({ userId, accessToken:'session', expiresAt:Date.now() + 60000 });
  const calls = [];
  const context = vm.createContext({
    window:{ __ZN_TEST_MODE:testMode },
    localStorage:{ getItem: key => key === sessionKey ? session : null },
    fetch: async (url, init) => {
      calls.push({ url, init });
      if (networkError) throw new TypeError('Failed to fetch');
      return response;
    },
    location:{ origin:'https://localhost' },
    URL,
  });
  vm.runInContext(fs.readFileSync('supabase-client.js', 'utf8'), context);
  return { client:context.window.ZapNickCloud, calls };
}

test('checkout surfaces actionable payment errors without exposing backend details', async () => {
  for (const [status, message] of [
    [401, /sessão expirou/i], [404, /não foi encontrada/i],
    [502, /Mercado Pago recusou/i], [503, /sem configuração/i],
    [500, /HTTP 500/],
  ]) {
    const app = checkoutClient({ response:Response.json({ error:'informação privada' }, { status }) });
    await assert.rejects(app.client.createMercadoPagoCheckout('semi-1', 'a@example.com'), message);
  }
  const offline = checkoutClient({ networkError:true });
  await assert.rejects(offline.client.createMercadoPagoCheckout('semi-1', 'a@example.com'), /conectar ao Supabase/);
  const upstream = checkoutClient({ response:Response.json({ upstream_status:403 }, { status:502 }) });
  await assert.rejects(upstream.client.createMercadoPagoCheckout('semi-1', 'a@example.com'), /código Mercado Pago: 403/);
});

test('checkout uses the correct return URL in the APK and test environment', async () => {
  for (const [testMode, expected] of [[false, 'https://zapnick.com.br/'], [true, 'https://zapnick.com.br/test/']]) {
    const app = checkoutClient({ testMode, response:Response.json({ url:'https://www.mercadopago.com.br/checkout' }) });
    await app.client.createMercadoPagoCheckout('semi-1', 'a@example.com');
    assert.equal(JSON.parse(app.calls[0].init.body).return_url, expected);
  }
});

test('checkout screen requires a payer email and sends it with the chosen plan', async () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const start = html.indexOf('async function payMercadoPago()');
  const end = html.indexOf('// === VALIDAÇÃO', start);
  assert.ok(start !== -1 && end !== -1);
  const elements = {
    mpBtn: { disabled:false },
    vipPayerEmail: { value:'', checkValidity() { return this.value.includes('@'); } },
    vipPlan: { value:'semi-1' },
  };
  const sent = [], notices = [], location = { href:'' };
  const context = vm.createContext({
    $: id => elements[id], hasCloud: () => true, location,
    ZapNickCloud: {
      getSession: () => ({ userId }),
      createMercadoPagoCheckout: async (...args) => { sent.push(args); return 'https://www.mercadopago.com.br/checkout'; },
    },
    toast: msg => notices.push(msg),
  });

  test('first-open account screen offers free nickname signup and paid plans', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    const account = html.slice(html.indexOf('<div id="m-account"'), html.indexOf('<div id="m-nearby"'));
    assert.match(account, /Criar conta/);
    assert.match(account, /Ver planos e preços/);
    assert.match(account, /continuar no plano grátis/i);
    assert.match(html, /if \(!DB\.nick\)[\s\S]{0,120}openAccountModal\(\)/);
  });
  vm.runInContext(`${html.slice(start, end)}; globalThis.pay = payMercadoPago;`, context);
  await context.pay();
  assert.equal(sent.length, 0);
  assert.match(notices[0], /e-mail/i);
  elements.vipPayerEmail.value = ' buyer@example.com ';
  await context.pay();
  assert.deepEqual(sent[0], ['semi-1', 'buyer@example.com']);
  assert.equal(location.href, 'https://www.mercadopago.com.br/checkout');
  assert.equal(elements.mpBtn.disabled, false);
});

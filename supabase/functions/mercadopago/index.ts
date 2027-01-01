// Pagamento Mercado Pago: cria o checkout e recebe o aviso de pagamento.
// Segredo necessário no Supabase: MP_ACCESS_TOKEN. Desative "Verify JWT" nesta função
// (o aviso do Mercado Pago não tem login; o login do comprador é conferido aqui).

const PRICES: Record<string, number> = {
  "vip-1": 19.9, "vip-3": 53.9, "vip-6": 99.9, "vip-12": 179.9, "vip-24": 299.9,
  "semi-1": 4.9, "semi-3": 12.9, "semi-6": 22.9, "semi-12": 39.9, "semi-24": 69.9,
  "lifetime": 399.9,
};
const SITE = "https://zapnick.com.br/";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export async function handle(request: Request, env: (name: string) => string | undefined): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return reply({ error: "Método não permitido." }, 405);
  const token = env("MP_ACCESS_TOKEN"), base = env("SUPABASE_URL"), service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!token || !base || !service) return reply({ error: "Mercado Pago ainda não foi configurado." }, 503);
  const mp = (path: string, init: RequestInit = {}) =>
    fetch(`https://api.mercadopago.com${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers },
    });

  const query = new URL(request.url).searchParams;
  const body = await request.json().catch(() => ({}));

  const topic = query.get("type") || query.get("topic") || body?.type;
  if (topic === "order") {
    const id = String(query.get("data.id") || body?.data?.id || "");
    if (!/^ORD[A-Za-z0-9]{1,120}$/.test(id)) return reply({ ignored: true });
    const found = await mp(`/v1/orders/${encodeURIComponent(id)}`);
    if (!found.ok) return reply({ error: "Falha ao consultar o pagamento." }, 502);
    const order = await found.json();
    const [user, plan, extra] = String(order.external_reference || "").split("_");
    const paid = Number(order.total_paid_amount);
    if (order.id !== id || order.status !== "processed" || order.status_detail !== "accredited" ||
        order.currency !== "BRL" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user) ||
        extra !== undefined || !Object.hasOwn(PRICES, plan) ||
        !Number.isFinite(paid) || paid < PRICES[plan]) {
      return reply({ ignored: true });
    }
    const applied = await fetch(`${base}/rest/v1/rpc/zapnick_apply_mp_payment`, {
      method: "POST",
      headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_payment_id: id, p_user: user, p_plan: plan }),
    });
    return applied.ok ? reply({ ok: true }) : reply({ error: "Falha ao liberar o plano." }, 500);
  }
  // Processa avisos de pagamentos iniciados antes da migração.
  if (topic) {
    const id = String(query.get("data.id") || query.get("id") || body?.data?.id || "");
    if (topic !== "payment" || !/^\d+$/.test(id)) return reply({ ignored: true });
    // O aviso não é confiável: o pagamento é sempre consultado direto no Mercado Pago.
    const found = await mp(`/v1/payments/${id}`);
    if (found.status === 404) return reply({ ignored: true });
    if (!found.ok) return reply({ error: "Falha ao consultar o pagamento." }, 502);
    const payment = await found.json();
    const [user, plan] = String(payment.external_reference || "").split(":");
    if (payment.status !== "approved" || payment.currency_id !== "BRL" || !user ||
        !Object.hasOwn(PRICES, plan) || !(payment.transaction_amount >= PRICES[plan])) {
      return reply({ ignored: true });
    }
    const applied = await fetch(`${base}/rest/v1/rpc/zapnick_apply_mp_payment`, {
      method: "POST",
      headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_payment_id: id, p_user: user, p_plan: plan }),
    });
    return applied.ok ? reply({ ok: true }) : reply({ error: "Falha ao liberar o plano." }, 500);
  }

  const auth = request.headers.get("Authorization") || "";
  const session = await fetch(`${base}/auth/v1/user`, { headers: { apikey: service, Authorization: auth } });
  const user = session.ok ? await session.json() : null;
  if (!user?.id) return reply({ error: "Entre na sua conta para pagar." }, 401);
  const plan = String(body?.plan || "");
  if (!Object.hasOwn(PRICES, plan)) return reply({ error: "Plano inválido." }, 400);
  const email = String(body?.email || "").trim();
  if (email.length > 128 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reply({ error: "Informe um e-mail válido para o pagamento." }, 400);
  }
  const amount = PRICES[plan].toFixed(2);
  let returnUrl = SITE;
  try {
    const requested = new URL(String(body?.return_url || SITE));
    if (requested.origin !== new URL(SITE).origin) return reply({ error: "URL de retorno inválida." }, 400);
    returnUrl = requested.toString();
  } catch {
    return reply({ error: "URL de retorno inválida." }, 400);
  }

  const created = await mp("/v1/orders", {
    method: "POST",
    headers: { "X-Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({
      type: "online",
      processing_mode: "manual",
      total_amount: amount,
      items: [{ title: `ZapNick ${plan}`, quantity: 1, unit_price: amount }],
      payer: { email },
      external_reference: `${user.id}_${plan}`,
      config: { online: { success_url: returnUrl, pending_url: returnUrl, failure_url: returnUrl, auto_return: "approved" } },
    }),
  });
  if (!created.ok) {
    console.error("Mercado Pago: falha ao criar order, HTTP", created.status);
    return reply({ error: "O Mercado Pago recusou o pedido.", upstream_status: created.status }, 502);
  }
  const order = await created.json();
  if (!order?.checkout_url) {
    console.error("Mercado Pago: order criada sem checkout_url.");
    return reply({ error: "O Mercado Pago não retornou o link de pagamento." }, 502);
  }
  return reply({ url: order.checkout_url });
}

const deno = (globalThis as { Deno?: { env: { get(n: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void } }).Deno;
deno?.serve((request) => handle(request, (name) => deno.env.get(name)));

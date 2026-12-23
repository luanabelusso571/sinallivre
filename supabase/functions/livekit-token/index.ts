import { AccessToken } from "npm:livekit-server-sdk@2.13.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método não permitido." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Autenticação necessária." }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: { room?: string; role?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Requisição inválida." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const room = String(body.room || "").trim();
  const role = String(body.role || "audience");
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(room)) {
    return new Response(JSON.stringify({ error: "Nome de sala inválido." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!["host", "audience", "participant"].includes(role)) {
    return new Response(JSON.stringify({ error: "Tipo de participação inválido." }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const apiKey = Deno.env.get("LIVEKIT_API_KEY");
  const apiSecret = Deno.env.get("LIVEKIT_API_SECRET");
  const liveKitUrl = Deno.env.get("LIVEKIT_URL");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!apiKey || !apiSecret || !liveKitUrl || !supabaseUrl || !supabaseAnonKey) {
    return new Response(JSON.stringify({ error: "Servidor de chamadas não configurado." }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: supabaseAnonKey,
      Authorization: authorization,
    },
  });
  if (!userResponse.ok) {
    return new Response(JSON.stringify({ error: "Sessão inválida ou expirada." }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const user = await userResponse.json();
  const identity = String(user.id || "");
  const name = String(user.user_metadata?.nickname || user.email || identity).slice(0, 80);
  if (!identity) {
    return new Response(JSON.stringify({ error: "Usuário inválido." }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (role !== "audience") {
    const profileResponse = await fetch(
      `${supabaseUrl}/rest/v1/zapnick_profiles?id=eq.${encodeURIComponent(identity)}&select=vip_until,is_admin`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: authorization,
        },
      },
    );
    if (!profileResponse.ok) {
      return new Response(JSON.stringify({ error: "Não foi possível verificar o acesso VIP." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const profiles = await profileResponse.json();
    const profile = profiles?.[0];
    const vipValid = !!profile?.vip_until && new Date(profile.vip_until).getTime() > Date.now();
    if (!vipValid && !profile?.is_admin) {
      return new Response(JSON.stringify({ error: "Chamadas e lives exigem o plano VIP." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  const isHost = role === "host";
  const token = new AccessToken(apiKey, apiSecret, {
    identity,
    name,
    ttl: "30m",
  });
  token.addGrant({
    room,
    roomJoin: true,
    roomCreate: isHost,
    canPublish: role !== "audience",
    canSubscribe: true,
  });

  return new Response(JSON.stringify({
    token: await token.toJwt(),
    url: liveKitUrl,
  }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

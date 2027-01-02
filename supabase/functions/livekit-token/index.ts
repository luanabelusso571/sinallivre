const encoder = new TextEncoder();
const ROOM_PATTERN = /^(?:live|call_video)_[a-f0-9]{16}$|^call_audio_(?:private|group)_[a-f0-9]{16}$/;
const TOKEN_LIFETIME_SECONDS = 10 * 60;
const MEDIA_E2EE_READY = true;
const DEFAULT_ORIGIN = "https://luanabelusso571.github.io";
const ALLOWED_ORIGINS = new Set([
  DEFAULT_ORIGIN,
  "https://zapnick.com.br",
  "https://www.zapnick.com.br",
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
  "http://127.0.0.1",
]);
const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;

function isAllowedOrigin(origin: string) {
  return ALLOWED_ORIGINS.has(origin) || LOCAL_ORIGIN_PATTERN.test(origin);
}

function jsonResponse(body: unknown, status: number, origin: string) {
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
  return new Response(JSON.stringify(body), {
    status,
    headers,
  });
}

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function signLiveKitToken(apiKey: string, apiSecret: string, claims: Record<string, unknown>) {
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = base64Url(encoder.encode(JSON.stringify(claims)));
  const unsigned = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(unsigned)));
  return `${unsigned}.${base64Url(signature)}`;
}

Deno.serve(async (request: Request) => {
  const requestedOrigin = request.headers.get("origin");
  const origin = requestedOrigin && isAllowedOrigin(requestedOrigin)
    ? requestedOrigin
    : DEFAULT_ORIGIN;
  if (requestedOrigin && !isAllowedOrigin(requestedOrigin)) {
    return jsonResponse({ error: "Origem não autorizada." }, 403, origin);
  }
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Cache-Control": "no-store",
        "Vary": "Origin",
      },
    });
  }
  if (request.method !== "POST") return jsonResponse({ error: "Método não permitido." }, 405, origin);
  if (!MEDIA_E2EE_READY) {
    return jsonResponse({ error: "Chamadas e lives estão bloqueadas até terem criptografia ponta a ponta." }, 503, origin);
  }

  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!accessToken) return jsonResponse({ error: "Entre na sua conta para continuar." }, 401, origin);

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 2048) return jsonResponse({ error: "Solicitação muito grande." }, 413, origin);
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "Solicitação inválida." }, 400, origin);
  }
  if (!body || typeof body !== "object") return jsonResponse({ error: "Solicitação inválida." }, 400, origin);
  const { room, role, context, e2ee } = body as {
    room?: unknown; role?: unknown; context?: unknown; e2ee?: unknown;
  };
  if (e2ee !== 1) {
    return jsonResponse({ error: "Atualize o aplicativo para usar mídia protegida." }, 400, origin);
  }
  if (typeof room !== "string" || !ROOM_PATTERN.test(room)) {
    return jsonResponse({ error: "Código de sala inválido." }, 400, origin);
  }
  const isLive = room.startsWith("live_");
  const isAudioCall = room.startsWith("call_audio_");
  const isGroupAudioCall = room.startsWith("call_audio_group_");
  if (!["private", "group"].includes(String(context))) {
    return jsonResponse({ error: "Tipo de conversa inválido." }, 400, origin);
  }
  if (isAudioCall && ((isGroupAudioCall && context !== "group") ||
      (!isGroupAudioCall && context !== "private"))) {
    return jsonResponse({ error: "Tipo de conversa não corresponde à sala." }, 400, origin);
  }
  if ((role === "host" && !isLive) ||
      (role === "audience" && !isLive) ||
      (role === "participant" && isLive) ||
      !["host", "audience", "participant"].includes(String(role))) {
    return jsonResponse({ error: "Tipo de participação inválido para esta sala." }, 400, origin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const liveKitUrl = Deno.env.get("LIVEKIT_URL");
  const liveKitApiKey = Deno.env.get("LIVEKIT_API_KEY");
  const liveKitApiSecret = Deno.env.get("LIVEKIT_API_SECRET");
  if (!supabaseUrl || !supabaseAnonKey ||
      !liveKitUrl || !liveKitApiKey || !liveKitApiSecret ||
      !/^https:\/\//.test(supabaseUrl) || !/^wss:\/\//.test(liveKitUrl)) {
    return jsonResponse({ error: "O serviço de chamadas não está configurado." }, 503, origin);
  }

  let userResponse: Response;
  try {
    userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
  } catch {
    return jsonResponse({ error: "Não foi possível verificar sua conta." }, 503, origin);
  }
  if (!userResponse.ok) return jsonResponse({ error: "Sua sessão expirou. Entre novamente." }, 401, origin);
  const user = await userResponse.json().catch(() => null);
  if (!user || typeof user.id !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(user.id)) {
    return jsonResponse({ error: "Não foi possível verificar sua conta." }, 401, origin);
  }

  const freePrivateAudioCall = isAudioCall && !isGroupAudioCall && context === "private";
  if (!freePrivateAudioCall) {
    if (!serviceRoleKey) {
      return jsonResponse({ error: "A verificação do acesso VIP não está configurada." }, 503, origin);
    }
    let profileResponse: Response;
    try {
      profileResponse = await fetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=id,is_vip,vip_until&limit=1`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
          cache: "no-store",
        },
      );
    } catch {
      return jsonResponse({ error: "Não foi possível verificar o acesso VIP." }, 503, origin);
    }
    if (!profileResponse.ok) {
      return jsonResponse({ error: "A verificação do acesso VIP não está configurada." }, 503, origin);
    }
    const profiles = await profileResponse.json().catch(() => null);
    if (!Array.isArray(profiles)) {
      return jsonResponse({ error: "Não foi possível verificar o acesso VIP." }, 503, origin);
    }
    const profile = profiles.find((candidate) => candidate?.id === user.id);
    let activeVip = profile?.is_vip === true ||
      (typeof profile?.vip_until === "string" && Date.parse(profile.vip_until) > Date.now());
    if (!activeVip) {
      let adminResponse: Response;
      try {
        adminResponse = await fetch(
          `${supabaseUrl}/rest/v1/zapnick_admins?user_id=eq.${encodeURIComponent(user.id)}&select=user_id&limit=1`,
          {
            headers: {
              apikey: serviceRoleKey,
              Authorization: `Bearer ${serviceRoleKey}`,
            },
            cache: "no-store",
          },
        );
      } catch {
        return jsonResponse({ error: "Não foi possível verificar o acesso administrativo." }, 503, origin);
      }
      if (!adminResponse.ok) {
        return jsonResponse({ error: "A verificação do acesso administrativo não está configurada." }, 503, origin);
      }
      const admins = await adminResponse.json().catch(() => null);
      if (!Array.isArray(admins)) {
        return jsonResponse({ error: "Não foi possível verificar o acesso administrativo." }, 503, origin);
      }
      activeVip = admins.some((admin) => admin?.user_id === user.id);
    }
    if (!activeVip) {
      return jsonResponse({ error: "Este recurso exige um plano VIP ativo ou vitalício." }, 403, origin);
    }
  }

  const now = Math.floor(Date.now() / 1000);
  const canPublish = role !== "audience";
  try {
    const token = await signLiveKitToken(liveKitApiKey, liveKitApiSecret, {
      iss: liveKitApiKey,
      sub: user.id,
      nbf: now - 5,
      exp: now + TOKEN_LIFETIME_SECONDS,
      video: {
        roomJoin: true,
        room,
        canPublish,
        canSubscribe: true,
        canPublishData: canPublish && !isAudioCall,
        ...(isAudioCall ? { canPublishSources: ["microphone"] } : {}),
      },
    });
    return jsonResponse({ token, url: liveKitUrl }, 200, origin);
  } catch {
    return jsonResponse({ error: "Não foi possível gerar acesso à sala." }, 503, origin);
  }
});

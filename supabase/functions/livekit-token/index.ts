// Calls remain unavailable until server-side room authorization and VIP access are implemented.
Deno.serve((request: Request) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  return new Response(JSON.stringify({
    error: "Chamadas e lives estão indisponíveis até a configuração segura ser concluída.",
  }), { status: 503, headers });
});

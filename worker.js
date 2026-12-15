export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ app: "ZapNick", status: "ok" }), {
        headers: { "content-type": "application/json; charset=utf-8" }
      });
    }
    if (env.ASSETS) {
      const res = await env.ASSETS.fetch(request);
      if (res.status !== 404) return res;
      return env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
    }
    return new Response("ZapNick Web ativo", { status: 200 });
  }
};
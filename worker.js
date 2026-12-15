export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ app: "ZapNick", status: "ok" }), {
        headers: { "content-type": "application/json; charset=utf-8" }
      });
    }

    if (!env.ASSETS) {
      return new Response("ZapNick Web ativo", { status: 200 });
    }

    let response = await env.ASSETS.fetch(request);

    if (response.status === 404 && request.method === "GET") {
      const indexUrl = new URL("/index.html", url.origin);
      response = await env.ASSETS.fetch(
        new Request(indexUrl.toString(), {
          method: "GET",
          headers: request.headers
        })
      );
    }

    const headers = new Headers(response.headers);
    if (
      url.pathname === "/" ||
      url.pathname.endsWith("/index.html") ||
      url.pathname.endsWith("/sw.js") ||
      url.pathname.endsWith("/version.json")
    ) {
      headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
};
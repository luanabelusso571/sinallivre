export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ app: "ZapNick", version: "12.1.0", status: "ok" }), {
        headers: { "content-type": "application/json; charset=utf-8" }
      });
    }

    if (url.pathname === "/app-ads.txt") {
      return new Response("google.com, pub-6062926380660566, DIRECT, f08c47fec0942fa0\n", {
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=3600"
        }
      });
    }

    let response = await env.ASSETS.fetch(request);
    if (response.status === 404 && request.method === "GET") {
      response = await env.ASSETS.fetch(new Request(new URL("/index.html", url.origin), {
        method: "GET",
        headers: request.headers
      }));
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

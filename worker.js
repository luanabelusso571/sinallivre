export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Busca o arquivo exato solicitado (index.html, manifest.json, sw.js, imagens)
    let response = await env.ASSETS.fetch(request);

    // Se qualquer rota retornar 404 (inclusive a raiz /), força o carregamento do index.html
    if (response.status === 404) {
      const indexUrl = new URL("/index.html", url.origin);
      response = await env.ASSETS.fetch(new Request(indexUrl, {
        method: "GET",
        headers: request.headers
      }));
    }

    // Impede que o navegador retenha erro 404 antigo no cache
    const headers = new Headers(response.headers);
    if (url.pathname === "/" || url.pathname === "/index.html" || url.pathname === "/sw.js") {
      headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
};

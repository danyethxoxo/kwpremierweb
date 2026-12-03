// KWEB publica los mismos modulos sin duplicar la base de datos.
const PUBLIC_SITE = 'https://www.kwpremieroficial.com';
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol !== 'https:' || url.hostname === 'www.kweb.com.mx') {
      url.protocol = 'https:'; url.hostname = 'kweb.com.mx';
      return Response.redirect(url.href, 308);
    }
    if (url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/index') {
      url.pathname = '/portal';
      return Response.redirect(url.href, 302);
    }
    if (/\.html$/.test(url.pathname)) {
      url.pathname = url.pathname.replace(/\.html$/, '');
      return Response.redirect(url.href, 308);
    }
    if (['/market-center.html', '/staff.html', '/resena.html'].includes(url.pathname + '.html')) {
      return Response.redirect(PUBLIC_SITE + url.pathname + url.search + url.hash, 302);
    }
    // Canonical detail routes preserve functional parameters.
    if (['/propiedad', '/micrositio'].includes(url.pathname) && /^[a-zA-Z0-9_-]+$/.test(url.searchParams.get('id') || '')) {
      const id = url.searchParams.get('id');
      url.pathname = (url.pathname === '/micrositio' ? '/asesor/' : '/propiedad/') + id;
      url.searchParams.delete('id');
      return Response.redirect(url.href, 308);
    }
    // Resolve clean page URLs internally; assets retain their exact paths.
    const assetUrl = new URL(url);
    if (/^\/propiedad\/[a-zA-Z0-9_-]+$/.test(assetUrl.pathname)) assetUrl.pathname = '/propiedad.html';
    else if (/^\/asesor\/[a-zA-Z0-9_-]+$/.test(assetUrl.pathname)) assetUrl.pathname = '/micrositio.html';
    else if (assetUrl.pathname.endsWith('/')) assetUrl.pathname += 'index.html';
    else if (!assetUrl.pathname.split('/').pop().includes('.')) assetUrl.pathname += '.html';
    const upstream = await env.ASSETS.fetch(new Request(assetUrl, request));
    const response = new Response(upstream.body, upstream);
    response.headers.set('Strict-Transport-Security', 'max-age=31536000');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.headers.set('X-Frame-Options', 'SAMEORIGIN');
    response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
    response.headers.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    response.headers.set('Content-Security-Policy', "object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'; upgrade-insecure-requests");
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    if ((response.headers.get('content-type') || '').includes('text/html')) response.headers.set('Cache-Control', 'no-store');
    return response;
  }
};

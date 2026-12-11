/**
 * Cloudflare Worker Proxy untuk API Sarpras (Gratis — cocok dengan Firebase Spark).
 *
 * Cara deploy cepat (Cloudflare Dashboard -> Workers & Pages -> Create Worker):
 * 1. Tempel seluruh isi file ini ke editor Worker lalu klik Deploy.
 * 2. Di Settings -> Variables and Secrets, tambahkan:
 *    - SARPRAS_URL (Text): https://sarpras.mahardika.ac.id/api/v1
 *    - SARPRAS_API_KEY (Secret): sarpras_xxxxxxxx...
 *    - ALLOWED_ORIGIN (Text, opsional): https://nama-app-anda.web.app (kosongkan untuk '*')
 * 3. Masukkan URL Worker (misal https://sarpras-proxy.subdomain.workers.dev) ke
 *    VITE_SARPRAS_PROXY_URL di file .env sebelum menjalankan `npm run build`.
 */

const ALLOWED_PREFIXES = ['/ping', '/units', '/categories', '/locations', '/products', '/stocks'];

function corsHeaders(allowedOrigin) {
  return {
    'Access-Control-Allow-Origin': allowedOrigin || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

export default {
  async fetch(request, env) {
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';
    const headers = corsHeaders(allowedOrigin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ message: 'API Sarpras hanya mendukung metode GET.' }), {
        status: 405,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (!env.SARPRAS_API_KEY) {
      return new Response(
        JSON.stringify({ message: 'SARPRAS_API_KEY belum dikonfigurasi di Worker Secret.' }),
        {
          status: 503,
          headers: { ...headers, 'Content-Type': 'application/json' },
        }
      );
    }

    const incomingUrl = new URL(request.url);
    const pathname = incomingUrl.pathname.replace(/^\/api\/sarpras/, '') || '/';
    const isAllowed = ALLOWED_PREFIXES.some(
      prefix => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );

    if (!isAllowed) {
      return new Response(JSON.stringify({ message: 'Endpoint tidak dikenali.' }), {
        status: 404,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    const baseUrl = (env.SARPRAS_URL || 'https://sarpras.mahardika.ac.id/api/v1').replace(/\/+$/, '');
    const upstreamUrl = `${baseUrl}${pathname}${incomingUrl.search}`;

    const upstreamRes = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${env.SARPRAS_API_KEY}`,
        Accept: 'application/json',
      },
    });

    const resHeaders = new Headers(headers);
    resHeaders.set('Content-Type', upstreamRes.headers.get('content-type') || 'application/json');
    const retryAfter = upstreamRes.headers.get('retry-after');
    if (retryAfter) {
      resHeaders.set('Retry-After', retryAfter);
    }

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      headers: resHeaders,
    });
  },
};

/**
 * Cloudflare Worker Proxy untuk API Sarpras (Gratis — cocok dengan Firebase Spark).
 *
 * Cara deploy cepat (Cloudflare Dashboard -> Workers & Pages -> Create Worker):
 * 1. Tempel seluruh isi file ini ke editor Worker lalu klik Deploy.
 * 2. Di Settings -> Variables and Secrets, tambahkan:
 *    - SARPRAS_URL (Text): https://sarpras.mahardika.ac.id/api/v1
 *    - SARPRAS_API_KEY (Secret): sarpras_xxxxxxxx...
 *    - ALLOWED_ORIGIN (Text, disarankan): https://emcy-23f44.web.app,https://emcy-23f44.firebaseapp.com
 *    - FIREBASE_API_KEY (Secret, disarankan): API Key proyek Firebase Anda untuk memverifikasi
 *      bahwa pemanggil proxy benar-benar pengguna EMCY yang sudah login (bukan publik/browser luar).
 * 3. Masukkan URL Worker (misal https://sarpras-proxy.subdomain.workers.dev) ke
 *    VITE_SARPRAS_PROXY_URL di file .env sebelum menjalankan `npm run build`.
 */

const ALLOWED_PREFIXES = ['/ping', '/units', '/categories', '/locations', '/products', '/stocks'];

function parseAllowedOrigins(raw) {
  if (!raw || raw.trim() === '*') return [];
  return raw
    .split(',')
    .map(origin => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function corsHeaders(originValue) {
  return {
    'Access-Control-Allow-Origin': originValue || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Content-Type, Authorization, X-Firebase-Token',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

async function verifyFirebaseIdToken(idToken, firebaseApiKey) {
  if (!idToken || !firebaseApiKey) return false;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return false;
    const data = await res.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    return Boolean(user && user.localId && user.disabled !== true);
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGIN);
    const requestOrigin = (request.headers.get('Origin') || '').replace(/\/+$/, '');

    let corsOrigin = '*';
    if (allowedOrigins.length > 0) {
      if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
        corsOrigin = requestOrigin;
      } else {
        corsOrigin = allowedOrigins[0];
      }
    }
    const headers = corsHeaders(corsOrigin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    // Jika ALLOWED_ORIGIN diset, tolak akses dari origin lain atau akses langsung dari address bar
    if (allowedOrigins.length > 0 && (!requestOrigin || !allowedOrigins.includes(requestOrigin))) {
      return new Response(
        JSON.stringify({ message: 'Akses ditolak: origin tidak diizinkan.' }),
        {
          status: 403,
          headers: { ...headers, 'Content-Type': 'application/json' },
        }
      );
    }

    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ message: 'API Sarpras hanya mendukung metode GET.' }), {
        status: 405,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    // Jika FIREBASE_API_KEY diset, wajibkan token Firebase ID yang sah dari pengguna EMCY
    if (env.FIREBASE_API_KEY) {
      const authHeader = request.headers.get('Authorization') || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const idToken = (request.headers.get('X-Firebase-Token') || bearerToken).trim();

      const valid = await verifyFirebaseIdToken(idToken, env.FIREBASE_API_KEY);
      if (!valid) {
        return new Response(
          JSON.stringify({ message: 'Akses ditolak: autentikasi petugas kampus diperlukan.' }),
          {
            status: 401,
            headers: { ...headers, 'Content-Type': 'application/json' },
          }
        );
      }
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

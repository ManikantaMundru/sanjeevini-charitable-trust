import { createRemoteJWKSet, jwtVerify } from 'jose';
import { handle, isEditor } from '../backend.mjs';

let issuer;
let keys;

async function authenticate(request, env) {
  const team = env.ACCESS_TEAM;
  const audience = env.ACCESS_AUD;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !audience || !team || !/^[a-z0-9-]+$/.test(team)) return null;

  const expected = 'https://' + team + '.cloudflareaccess.com';
  if (issuer !== expected) {
    keys = createRemoteJWKSet(new URL(expected + '/cdn-cgi/access/certs'));
    issuer = expected;
  }
  const { payload } = await jwtVerify(token, keys, {
    issuer: expected,
    audience,
    algorithms: ['RS256'],
    requiredClaims: ['exp', 'sub', 'email']
  });
  if (typeof payload.email !== 'string' || typeof payload.sub !== 'string' ||
      !payload.email.trim() || !payload.sub) return null;
  return { userId: 'access:' + payload.sub, email: payload.email };
}

function closed(status) {
  return new Response('Private preview. Sign in through Cloudflare Access.', {
    status, headers: { 'Cache-Control': 'private, no-store' }
  });
}

export default {
  async fetch(request, env) {
    if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return closed(503);
    const user = await authenticate(request, env).catch(() => null);
    if (!user) return closed(403);

    const url = new URL(request.url);
    const path = url.pathname;
    if (path.startsWith('/api/')) return handle(request, env, user);

    if (path === '/admin' || path === '/admin/' || path === '/editor.html') {
      if (!isEditor(user, env)) return closed(403);
      url.pathname = '/editor.html';
    }
    if (path === '/') url.pathname = '/homepage.html';
    const asset = await env.ASSETS.fetch(new Request(url, request));
    const response = new Response(asset.body, asset);
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'");
    return response;
  }
};

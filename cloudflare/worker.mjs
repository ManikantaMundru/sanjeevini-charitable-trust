import { createRemoteJWKSet, jwtVerify } from 'jose';
import { handle, isEditor } from '../backend.mjs';

let issuer;
let keys;

function closed(status, code, message) {
  return new Response('Private preview [' + code + ']\n' + message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function verificationError(error) {
  if (error.code === 'ERR_JWT_EXPIRED' || error.claim === 'nbf') {
    return closed(403, 'SESSION', 'Open the site in a private window and sign in again.');
  }
  if (error.claim === 'aud') {
    return closed(403, 'AUD', 'Check ACCESS_AUD against the application protecting this Worker.');
  }
  if (error.claim === 'iss' || error.code === 'ERR_JWKS_NO_MATCHING_KEY') {
    return closed(403, 'TEAM', 'Check ACCESS_TEAM against your Zero Trust team name.');
  }
  if (error.claim === 'sub' || error.claim === 'email') {
    return closed(403, 'IDENTITY', 'Sign in with a personal Cloudflare Access identity that includes an email.');
  }
  if (error instanceof TypeError || ['ERR_JOSE_GENERIC', 'ERR_JWKS_TIMEOUT', 'ERR_JWKS_INVALID'].includes(error.code)) {
    return closed(503, 'KEYS', 'Could not retrieve verification keys. Check ACCESS_TEAM and retry.');
  }
  return closed(403, 'TOKEN', 'Cloudflare Access verification failed. Sign in again in a private window.');
}

async function authenticate(request, env) {
  const team = (env.ACCESS_TEAM || '').trim().toLowerCase()
    .replace(/^https:\/\//, '').replace(/\.cloudflareaccess\.com\/?$/, '');
  const audience = (env.ACCESS_AUD || '').trim();
  if (!/^[a-z0-9-]+$/.test(team)) {
    return closed(503, 'CONFIG-TEAM', 'Set ACCESS_TEAM in Worker Settings → Variables and Secrets.');
  }
  if (!audience) {
    return closed(503, 'CONFIG-AUD', 'Set ACCESS_AUD in Worker Settings → Variables and Secrets.');
  }
  // Prefer the edge assertion. A browser cookie must pass the exact same verification.
  const token = request.headers.get('Cf-Access-Jwt-Assertion') ||
    request.headers.get('cookie')?.match(/(?:^|;\s*)CF_Authorization=([^;]+)/)?.[1];
  if (!token) {
    return closed(403, 'NO-SESSION', 'Check that Access protects all traffic for this Worker, then sign in again.');
  }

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
      !payload.email.trim() || !payload.sub.trim()) {
    return closed(403, 'IDENTITY', 'Sign in with a Cloudflare Access user account.');
  }
  return { userId: 'access:' + payload.sub, email: payload.email };
}

export default {
  async fetch(request, env) {
    const user = await authenticate(request, env).catch(verificationError);
    if (user instanceof Response) return user;

    const url = new URL(request.url);
    const path = url.pathname;
    // Cloudflare still gates the entire preview. When Firebase is configured,
    // visiting it must not silently sign the tester into a member account.
    const memberRoute = path === '/api/member' || path === '/api/requests';
    if (memberRoute && env.FIREBASE_PROJECT_ID && env.FIREBASE_APP_ID && env.FIREBASE_API_KEY) {
      return handle(request, env, null);
    }
    if (path === '/api/transfers' && request.method === 'POST') return handle(request, { ...env, STAGING: true }, user);
    if (path.startsWith('/api/')) return handle(request, env, user);

    if (path === '/admin' || path === '/admin/' || path === '/editor.html') {
      if (!env.TRUST_EDITOR_EMAIL?.trim()) {
        return closed(503, 'CONFIG-EDITOR', 'Set TRUST_EDITOR_EMAIL in Worker Settings → Variables and Secrets.');
      }
      if (!isEditor(user, env)) return closed(403, 'EDITOR', 'Sign in with the account listed in TRUST_EDITOR_EMAIL.');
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

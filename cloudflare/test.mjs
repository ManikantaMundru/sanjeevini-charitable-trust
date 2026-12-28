import assert from 'node:assert/strict';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import worker from './worker.mjs';

// No external requests or production credentials.
const { publicKey, privateKey } = await generateKeyPair('RS256');
const jwk = await exportJWK(publicKey);
const issuer = 'https://test-team.cloudflareaccess.com';
const env = {
  ACCESS_TEAM: 'test-team', ACCESS_AUD: 'test-audience',
  TRUST_EDITOR_EMAIL: 'owner@example.invalid',
  ASSETS: { fetch: async request => new Response(new URL(request.url).pathname) },
  BUCKET: { get: async () => null }
};
globalThis.fetch = async url => {
  assert.equal(String(url), issuer + '/cdn-cgi/access/certs');
  return Response.json({ keys: [{ ...jwk, kid: 'test' }] });
};
function sign(email, audience = env.ACCESS_AUD, expiry = '5m') {
  return new SignJWT({ email }).setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer(issuer).setAudience(audience).setSubject('test-user')
    .setExpirationTime(expiry).sign(privateKey);
}
const request = (path, token, bindings = env) => worker.fetch(new Request('https://test.invalid' + path, {
  headers: {
    'Cf-Access-Authenticated-User-Email': env.TRUST_EDITOR_EMAIL,
    'Cf-Access-Jwt-Assertion': token || ''
  }
}), bindings);
const owner = await sign(env.TRUST_EDITOR_EMAIL);
const member = await sign('tester@example.invalid');
assert.equal((await request('/', owner, {})).status, 503);
for (const path of ['/', '/tree.svg', '/admin', '/api/draft']) {
  assert.equal((await request(path)).status, 403);
  assert.equal((await request(path, 'invalid')).status, 403);
}
assert.equal((await request('/admin', await sign(env.TRUST_EDITOR_EMAIL, 'other'))).status, 403);
assert.equal((await request('/admin', await sign(env.TRUST_EDITOR_EMAIL, env.ACCESS_AUD, 1))).status, 403);
assert.equal(await (await request('/', member)).text(), '/homepage.html');
assert.equal((await request('/admin', member)).status, 403);
assert.equal((await request('/api/draft', member)).status, 403);
assert.equal(await (await request('/admin', owner)).text(), '/editor.html');
assert.equal((await request('/api/draft', owner)).status, 200);
assert.equal((await request('/api/content', member)).status, 200);
console.log('Private preview, signed identities, roles, assets and API checks passed.');

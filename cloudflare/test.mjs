import assert from 'node:assert/strict';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import worker from './worker.mjs';
import production from './production.mjs';
import {productionSettings} from './settings.mjs';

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
async function checkCode(result, status, code) {
  const response = await result;
  assert.equal(response.status, status);
  const body = await response.text();
  assert.ok(body.startsWith('Private preview [' + code + ']'), body);
  assert.ok(!body.includes(owner) && !body.includes(env.TRUST_EDITOR_EMAIL));
}
await checkCode(request('/', owner, {}), 503, 'CONFIG-TEAM');
await checkCode(request('/', owner, { ...env, ACCESS_AUD: ' ' }), 503, 'CONFIG-AUD');
await checkCode(request('/'), 403, 'NO-SESSION');
await checkCode(request('/admin', member), 403, 'EDITOR');
await checkCode(request('/admin', owner, { ...env, TRUST_EDITOR_EMAIL: '' }), 503, 'CONFIG-EDITOR');
await checkCode(request('/', owner, { ...env, ACCESS_AUD: 'different' }), 403, 'AUD');
await checkCode(request('/', await sign(env.TRUST_EDITOR_EMAIL, env.ACCESS_AUD, 1)), 403, 'SESSION');
const pasted = { ...env, ACCESS_TEAM: ' ' + issuer + '/ ', ACCESS_AUD: env.ACCESS_AUD + '\n' };
assert.equal((await request('/admin', owner, pasted)).status, 200);
const browser = (cookie, assertion = '') => worker.fetch(new Request('https://test.invalid/admin', {
  headers: { cookie: 'a=1; CF_Authorization=' + cookie, 'Cf-Access-Jwt-Assertion': assertion }
}), env);
assert.equal((await browser(owner)).status, 200);
await checkCode(browser(member), 403, 'EDITOR');
await checkCode(browser(owner, 'bad-assertion'), 403, 'TOKEN');
await checkCode(browser(await sign(env.TRUST_EDITOR_EMAIL, 'different')), 403, 'AUD');
await checkCode(browser('invalid'), 403, 'TOKEN');
const live={...env,PUBLIC_ENABLED:'yes',BUCKET:{...env.BUCKET,head:async()=>({})}};
const visit=(host,path,token='',bindings=live)=>production.fetch(new Request(
  'https://'+host+'.sanjeevinicharitabletrust.in'+path,{headers:{'Cf-Access-Jwt-Assertion':token}}),bindings);
assert.equal((await visit('www','/')).status,200);
assert.equal((await visit('www','/','',{...live,PUBLIC_ENABLED:''})).status,503);
assert.equal((await visit('www','/','',{...live,BUCKET:{head:async()=>null}})).status,503);
assert.equal((await visit('www','/admin')).status,302);
assert.equal((await visit('www','/api/office/statistics',owner)).status,403);
assert.equal((await visit('www','/api/draft',owner)).status,403);
assert.equal((await visit('admin','/admin')).status,403);
assert.equal((await visit('admin','/admin',member)).status,403);
assert.equal((await visit('admin','/admin',owner)).status,200);
assert.equal((await visit('unknown','/')).status,404);
const canonical='https://www.sanjeevinicharitabletrust.in/';
for(const method of ['GET','HEAD']){
  const redirect=await production.fetch(new Request('https://sanjeevinicharitabletrust.in/?ref=home',{method}),live);
  assert.equal(redirect.status,301);
  assert.equal(redirect.headers.get('location'),canonical+'?ref=home');
}
assert.equal((await visit('www','/homepage.html?ref=home')).headers.get('location'),canonical+'?ref=home');
assert.equal((await visit('www','/optimized/meadow.webp')).headers.get('cache-control'),'public, max-age=86400');
assert.equal((await visit('www','/')).headers.get('x-robots-tag'),null);
for(const page of [await visit('admin','/optimized/meadow.webp',owner),await visit('www','/?preview=1'),await visit('www','/?account=1')]){
  assert.match(page.headers.get('cache-control'),/no-store/);
  assert.match(page.headers.get('x-robots-tag'),/noindex/);
}
assert.equal((await visit('www','/api/office/email-check',owner)).status,403);
assert.equal((await request('/api/office/email-check',member)).status,403);
// Only the staging owner can open setup. Never accept an unapproved audience.
const setup='/admin/setup/'+ 'a'.repeat(64);
assert.equal((await request(setup)).status,403);
assert.equal((await request(setup,member)).status,403);
assert.equal((await request(setup,owner)).status,400);
assert.equal((await visit('admin',setup,owner)).status,404);
assert.equal((await visit('www',setup)).status,404);
const config={ACCESS_TEAM:env.ACCESS_TEAM,ACCESS_AUD:env.ACCESS_AUD,TRUST_EDITOR_EMAIL:env.TRUST_EDITOR_EMAIL,
  PUBLIC_ENABLED:'yes',RESEND_API_KEY:'ignore',RAZORPAY_KEY_SECRET:'ignore',BUCKET:'ignore',STAGING:true};
const bundled={ASSETS:env.ASSETS,BUCKET:env.BUCKET,TRUST_CONFIG:JSON.stringify(config)};
assert.equal((await visit('admin','/admin',owner,bundled)).status,200);
assert.equal((await visit('admin','/admin',member,bundled)).status,403);
assert.equal((await visit('www','/',owner,bundled)).status,503);
assert.equal((await visit('admin','/admin',owner,{...bundled,ACCESS_AUD:'override'})).status,403);
assert.equal((await visit('admin','/admin',owner,{...bundled,TRUST_CONFIG:'broken'})).status,503);
const expanded=productionSettings(bundled);
assert.equal(expanded.BUCKET,env.BUCKET);
for(const key of ['STAGING','RESEND_API_KEY','RAZORPAY_KEY_SECRET','PUBLIC_ENABLED'])assert.equal(expanded[key],undefined);
// Firebase and Access have separate identities, even with the same email.
const withFirebase = {
  ...env,
  FIREBASE_PROJECT_ID: 'demo', FIREBASE_APP_ID: 'test', FIREBASE_API_KEY: 'fake',
  DB: { prepare() {
    return { bind() { return this; }, run: async () => ({meta:{changes:0}}), first: async () => null, all: async () => ({ results: [] }) };
  } }
};
const memberInfo = async settings => (await request('/api/member', owner, settings)).json();
assert.equal((await memberInfo({ ...env, DB: withFirebase.DB })).identity.role, 'Owner');
assert.equal((await memberInfo(withFirebase)).identity, null);
assert.equal((await request('/api/draft', owner, withFirebase)).status, 200);
assert.equal((await request('/api/draft', member, withFirebase)).status, 403);
assert.equal((await request('/api/member', null, withFirebase)).status, 403);
globalThis.fetch = async (url, options) => {
  assert.equal(String(url), 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=fake');
  return JSON.parse(options.body).idToken === 'member-test'
    ? Response.json({ users: [{ localId: 'test-id', email: env.TRUST_EDITOR_EMAIL, emailVerified: true }] })
    : new Response(null, { status: 400 });
};
function signedIn(path, access, token) {
  return worker.fetch(new Request('https://test.invalid' + path, {
    headers: { 'Cf-Access-Jwt-Assertion': access, 'X-Member-Token': token }
  }), withFirebase);
}
const result = await signedIn('/api/member', owner, 'member-test');
assert.equal((await result.json()).identity.role, 'Member');
assert.equal((await signedIn('/api/member', owner, 'bad')).status, 401);
assert.equal((await signedIn('/api/draft', member, 'member-test')).status, 403);
console.log('Member sign-in isolation checks passed.');
console.log('Private preview, signed identities, roles, assets and API checks passed.');

// Include the private transfer workflow in the existing Workers build command.
await import('./transfers.test.mjs');
await import('./payments.test.mjs');
await import('./import.test.mjs');

await import('./public.test.mjs');
await import('./examples.test.mjs');
await import('./drive.test.mjs');

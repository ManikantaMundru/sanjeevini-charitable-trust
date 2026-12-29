import {setupPage} from './settings.mjs';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { handle, isEditor } from '../backend.mjs';

import {deliverMail,mailEnabled} from '../ledger.mjs';
import {recoverPayments} from '../payments.mjs';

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

export async function serve(request,bindings,ctx,production=false) {
    const env={...bindings,STAGING:!production};
    const url=new URL(request.url);
    const path=url.pathname;
    const admin=production&&url.hostname==='admin.sanjeevinicharitabletrust.in';
    const publicSite=production&&!admin;
    let user=null;
    if(publicSite){
      if(!['sanjeevinicharitabletrust.in','www.sanjeevinicharitabletrust.in'].includes(url.hostname))return new Response('Unknown host',{status:404});
      if (request.method === 'GET' || request.method === 'HEAD') {
        if (url.hostname === 'sanjeevinicharitabletrust.in' || path === '/homepage.html') {
          url.hostname = 'www.sanjeevinicharitabletrust.in';
          if (path === '/homepage.html') url.pathname = '/';
          return Response.redirect(url.href, 301);
        }
      }
      if(['/admin','/admin/','/editor.html'].includes(path))return Response.redirect('https://admin.sanjeevinicharitabletrust.in/admin',302);
      if(env.PUBLIC_ENABLED!=='yes'&&path!=='/api/razorpay/webhook')return closed(503,'NOT-OPEN','The site is being prepared.');
      if((path==='/'||path==='/homepage.html')&&!await env.BUCKET.head('site/published.json'))
        return closed(503,'CONTENT','Please check back soon.');
    }else{
      user=await authenticate(request,env).catch(verificationError);
      if(user instanceof Response)return user;
      if(admin&&!isEditor(user,env))return closed(403,'EDITOR','Trust office access required.');
    }
    if (path.startsWith('/admin/setup/')) {
      if (production || request.method !== 'GET') return new Response('Not found', {status:404});
      if (!isEditor(user,env)) return closed(403,'EDITOR','Trust office access required.');
      return setupPage(env, path.slice('/admin/setup/'.length));
    }
    const memberRoute=['/api/member','/api/requests','/api/giving/orders'].includes(path)||
      (path==='/api/transfers'&&request.method==='POST');
    if(path.startsWith('/api/')){
      const separate=memberRoute&&(production||(env.FIREBASE_PROJECT_ID&&env.FIREBASE_APP_ID&&env.FIREBASE_API_KEY));
      const response=await handle(request,env,separate?null:user);
      if(ctx&&mailEnabled(env)&&request.method!=='GET'&&response.ok){
        ctx.waitUntil(deliverMail(env).catch(()=>console.warn('Mail queued for scheduled retry.')));
      }
      return response;
    }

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
    // Cache only bundled public artwork and fonts. Never cache private office
    // pages, editable data, proof uploads, or authenticated responses here.
    const staticFile = /^\/(?:optimized\/[\w-]+\.(?:webp|jpg)|fonts\/[\w-]+\.ttf|(?:flourish|tree)\.svg)$/.test(path);
    const cacheable = publicSite && staticFile && !url.search && asset.status === 200;
    response.headers.set('Cache-Control', cacheable ? 'public, max-age=86400' : 'private, no-store');
    if (!publicSite || path.startsWith('/records/') || url.searchParams.has('preview') || url.searchParams.has('account')) {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'");
    return response;
}

export async function scheduledTasks(env){
  await Promise.all([deliverMail(env),recoverPayments(env)]);
}
export default {
  fetch:(request,env,ctx)=>serve(request,env,ctx,false),
  scheduled:(_event,env)=>scheduledTasks({...env,STAGING:true})
};

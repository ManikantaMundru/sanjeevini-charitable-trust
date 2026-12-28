// Explicit allowlist of owner-managed identity settings and browser configuration.
// Never include server credentials, resource bindings or the public launch switch.
const fields = [
  'ACCESS_TEAM', 'ACCESS_AUD', 'TRUST_EDITOR_EMAIL', 'EMAIL_FROM',
  'FIREBASE_PROJECT_ID', 'FIREBASE_APP_ID', 'FIREBASE_API_KEY',
  'GOOGLE_CLIENT_ID', 'PICKER_APP_ID', 'PICKER_KEY'
];

export function productionSettings(env) {
  if (!env.TRUST_CONFIG) return env;
  let data;
  try {
    data = typeof env.TRUST_CONFIG === 'string' ? JSON.parse(env.TRUST_CONFIG) : env.TRUST_CONFIG;
  } catch {
    return null;
  }
  if (!data || Array.isArray(data) || typeof data !== 'object') return null;
  const result = {...env};
  for (const key of fields) {
    if (typeof data[key] === 'string' && result[key] === undefined) result[key] = data[key].trim();
  }
  return result;
}

// The production Access audience is supplied via the owner link. Check it against
// the approved app so an arbitrary URL cannot select a different audience.
export async function setupPage(env, audience) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(audience));
  const fingerprint = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  if (fingerprint !== '11652230d290218cb296184332e0a99b505e6ce0b4c8170c61d05c262ad941a8' ||
      audience === env.ACCESS_AUD?.trim()) {
    return new Response('Use the setup link for the approved production admin application.', {status:400});
  }
  const data = {ACCESS_AUD:audience};
  for (const key of fields) {
    if (key !== 'ACCESS_AUD' && typeof env[key] === 'string' && env[key].trim()) data[key] = env[key].trim();
  }
  const missing = fields.filter(key => !data[key]);
  const escaped = JSON.stringify(data).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const nonce = crypto.randomUUID();
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sanjeevini · Production setup</title>
<style nonce="${nonce}">
body{background:#f4f7ef;color:#123e30;font:1.05rem/1.6 system-ui;margin:0;padding:6vh 1rem}
main{max-width:35rem;margin:auto;background:white;border:1px solid #cddbcf;border-radius:1.5rem;padding:clamp(1.2rem,5vw,2.8rem)}
h1{font:600 2.2rem/1.15 Georgia;margin:.6rem 0}small{font-weight:700;letter-spacing:.1em;color:#45684f}
button{font:inherit;font-weight:600;border:0;border-radius:2rem;padding:.8rem 1.4rem;background:#125438;color:white;cursor:pointer}
button:focus-visible{outline:3px solid #b87516;outline-offset:3px}
textarea{width:100%;box-sizing:border-box}code{overflow-wrap:anywhere}p[role]{font-weight:600}
</style>
<main><small>SANJEEVINI · TRUST OFFICE</small><h1>Production setup</h1>
<p>Copy ${Object.keys(data).length} settings for the production Worker. Only paste them into the trust’s Cloudflare account.</p>
${missing.length ? '<p>Missing on staging: '+missing.join(', ')+'. Add these separately when needed.</p>' : ''}
<button id="copy">Copy production settings</button>
<p role="status" id="message"></p><textarea id="settings" hidden readonly rows="7" aria-label="Production settings">${escaped}</textarea>
<p>In <code>sanjeevini-production</code>, add one runtime <strong>Secret</strong> named <code>TRUST_CONFIG</code>. Paste the copied value and deploy.</p>
<p>Resend and Razorpay secrets are separate. This step leaves the public website unchanged.</p></main>
<script nonce="${nonce}">
const box=document.getElementById('settings');
document.getElementById('copy').onclick=async()=>{
  const message=document.getElementById('message');
  try{await navigator.clipboard.writeText(box.value);message.textContent='Copied. Paste into TRUST_CONFIG.';}
  catch{box.hidden=false;box.focus();box.select();message.textContent='Copy the selected text manually.';}
};
</script></html>`;
  return new Response(html, {headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
    'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'"
  }});
}

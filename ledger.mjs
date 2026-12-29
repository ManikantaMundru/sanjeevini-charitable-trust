// Incremental schema for existing D1 installations. No changes to existing tables.
const initialized = new WeakSet();
const schema = [
  `CREATE TABLE IF NOT EXISTS donations (
    id TEXT PRIMARY KEY, account TEXT, name TEXT NOT NULL, email TEXT NOT NULL,
    method TEXT NOT NULL, paise INTEGER NOT NULL CHECK(paise>0), status TEXT NOT NULL,
    reference TEXT UNIQUE, receipt TEXT UNIQUE, created INTEGER NOT NULL, verified INTEGER,
    test INTEGER NOT NULL, refunded INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 0
  )`,
  'CREATE INDEX IF NOT EXISTS donations_by_account ON donations(account, created)',
  'CREATE INDEX IF NOT EXISTS donations_by_date ON donations(created)',
  `CREATE TABLE IF NOT EXISTS mail_queue (
    id TEXT PRIMARY KEY, payload TEXT, created INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0, retry INTEGER NOT NULL DEFAULT 0, delivered INTEGER
  )`
];
export function sql(env,statement,...args){
  const query=env.DB.prepare(statement);
  return args.length||!query.run?query.bind(...args):query;
}
export async function ready(env){
  if(initialized.has(env.DB))return;
  if(env.DB.batch)await env.DB.batch(schema.map(s=>sql(env,s)));
  else for(const statement of schema)await sql(env,statement).run();
  initialized.add(env.DB);
}
export const money=paise=>'₹'+(paise/100).toLocaleString('en-IN',{minimumFractionDigits:2});
export const dateText=ms=>new Date(ms).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'long',year:'numeric'});
export function donorView(d){
  const {method,name,paise,created,verified,receipt,status,test,refunded}=d;
  return {method,name,paise,created,verified,status,test,refunded,receipt:status==='Verified'?receipt:null};
}
export async function history(env,account){
  await ready(env);
  const rows=await sql(env,`SELECT * FROM donations WHERE account=? AND status NOT IN ('Started','Removed')
    ORDER BY created DESC`,account).all();
  return rows.results.map(donorView);
}
export function mailEnabled(env){
  return !!(env.RESEND_API_KEY&&env.EMAIL_FROM&&env.TRUST_EDITOR_EMAIL);
}
function escape(text){
  return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
function receiptHTML(d){
  const rows=[['Receipt',d.receipt],['Verified on',dateText(d.verified)],['Donor',d.name],['Method',d.method],['Amount',money(d.paise)]];
  return '<div style="max-width:540px;padding:24px;border:2px solid #175439;color:#123f2c;font-family:Arial,sans-serif">'+
    '<h2>Sanjeevini Charitable Trust</h2><h3>'+(d.test?'TEST · ':'')+'Donation receipt</h3><table style="width:100%">'+
    rows.map(([k,v])=>'<tr><td style="padding:8px">'+k+'</td><td><strong>'+escape(v)+'</strong></td></tr>').join('')+
    '</table><p>Thank you for supporting our work.</p><small>Payment acknowledgement only. This is not a tax certificate.</small></div>';
}
export async function enqueue(env,id,to,subject,text,html){
  if(!mailEnabled(env)||!to)return;
  await ready(env);
  const message={
    from:env.EMAIL_FROM, to:[env.STAGING?env.TRUST_EDITOR_EMAIL:to],
    reply_to:env.TRUST_EDITOR_EMAIL,
    subject:(env.STAGING?'[TEST] ':'')+subject,
    text, ...(html?{html}:{})
  };
  return sql(env,'INSERT OR IGNORE INTO mail_queue(id,payload,created) VALUES (?,?,?)',
    id,JSON.stringify(message),Date.now()).run();
}
// Fixed recipient and contents. Repeated clicks in a five-minute window
// share one queue entry and one Resend idempotency key.
export async function queueOfficeCheck(env, now = Date.now()) {
  const id = 'office-check-' + Math.floor(now / 300000);
  const result = await enqueue(env, id, env.TRUST_EDITOR_EMAIL, 'Sanjeevini · Email delivery check',
    'This is a delivery check requested from the Sanjeevini trust office. No donation or application was created.');
  return Boolean(result?.meta?.changes);
}

export async function notifyRequest(env,item,created){
  if(!mailEnabled(env))return;
  const ref=item.id.slice(0,8);
  const key='request-'+item.id+'-'+item.updated;
  if(created)await enqueue(env,key+'-office',env.TRUST_EDITOR_EMAIL,'New application · '+ref,
    'An application is ready for review in Trust office → Applications. Reference '+ref+'.');
  // No assistance notes, medical details or private correspondence in notifications.
  if(!created&&item.account){
    const settings=await sql(env,'SELECT updates FROM accounts WHERE id=?',item.account).first();
    if(settings?.updates===0)return;
  }
  await enqueue(env,key,item.email,'Sanjeevini · Application '+ref+' · '+item.status,
    'Sanjeevini Charitable Trust\n\nApplication '+ref+'\nStatus: '+item.status+
    (item.account?'\nSign in to your dashboard to see updates and documents.':'\nReply to this email for further details.'));
}
export async function notifyDonation(env,d){
  if(!mailEnabled(env))return;
  const amount=money(d.paise);
  const ref=d.receipt||d.id.slice(14,22);
  const key='gift-'+d.id+'-'+d.status.replaceAll(' ','-')+'-'+d.refunded;
  const status=d.status==='Verified'?'Verified donation':d.status;
  await enqueue(env,key+'-office',env.TRUST_EDITOR_EMAIL,status+' · '+amount,
    'Sanjeevini Charitable Trust\n'+d.method+' · '+amount+' · '+status+'\nReference '+ref+'\nReview in the trust office.');
  if(d.status==='Verified'){
    await enqueue(env,key,d.email,'Sanjeevini · Donation receipt '+d.receipt,
      'Sanjeevini Charitable Trust\nDonation receipt '+d.receipt+'\n'+dateText(d.verified)+'\n'+d.name+'\n'+amount+' · '+d.method+
      '\nThank you. Payment acknowledgement only. This is not a tax certificate.',receiptHTML(d));
  }else{
    const message=d.refunded?'Refund recorded: '+money(d.refunded)+'. Please disregard the original receipt.':
      'Transfer reference '+ref+' · '+amount+' · '+d.status+'. Payment is subject to manual verification.';
    await enqueue(env,key,d.email,'Sanjeevini · Donation update',message+'\nReply to this email for assistance.');
  }
}
export async function deliverMail(env){
  if(!mailEnabled(env))return;
  await ready(env);
  const now=Date.now();
  const {results}=await sql(env,`SELECT * FROM mail_queue WHERE delivered IS NULL AND attempts<8
    AND retry<=? ORDER BY created LIMIT 8`,now).all();
  for(const item of results){
    const claim=await sql(env,`UPDATE mail_queue SET attempts=attempts+1,retry=?
      WHERE id=? AND delivered IS NULL AND retry<=? AND attempts=?`,now+Math.max(120000,60000*2**item.attempts),item.id,now,item.attempts).run();
    if(!claim.meta.changes)continue;
    try{
      const response=await fetch('https://api.resend.com/emails',{
        method:'POST',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':item.id},
        body:item.payload
      });
      if(response.ok&&(await response.json()).id){
        await sql(env,'UPDATE mail_queue SET delivered=?,payload=NULL WHERE id=?',Date.now(),item.id).run();
      }else if(response.status===429)break;
    }catch{/* Retry the same message and idempotency key on the next scheduled run. */}
  }
}

import {sql,ready,donorView,notifyDonation,mailEnabled} from './ledger.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(error,status=400)=>json({error},status);
const validId=(id,prefix)=>typeof id==='string'&&id.startsWith(prefix)&&/^[A-Za-z0-9]{5,60}$/.test(id.slice(prefix.length));
export function checkoutEnabled(env){
  const prefix=env.STAGING?'rzp_test_':'rzp_live_';
  return !!(env.RAZORPAY_KEY_ID?.startsWith(prefix)&&env.RAZORPAY_KEY_SECRET);
}
function receiptNumber(test){
  return (test?'TEST-':'')+'SCT-'+new Date().getUTCFullYear()+'-'+crypto.randomUUID().replaceAll('-','').slice(0,16).toUpperCase();
}
async function signature(secret,body,hex){
  if(!secret||typeof hex!=='string'||!/^[a-f0-9]{64}$/i.test(hex))return false;
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  return crypto.subtle.verify('HMAC',key,Uint8Array.from(hex.match(/../g),s=>parseInt(s,16)),body);
}
async function gateway(env,path,body){
  const response=await fetch('https://api.razorpay.com/v1/'+path,{
    method:body?'POST':'GET',signal:AbortSignal.timeout(9000),
    headers:{Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  });
  if(!response.ok)throw Error('Payment provider unavailable');
  return response.json();
}
export async function startOrder(request,env,member){
  if(!checkoutEnabled(env))return fail('Checkout is not configured.',503);
  const {name,email,amount}=await request.json();
  const contact=member?.email||email;
  if(typeof name!=='string'||!name.trim()||name.length>80||typeof contact!=='string'||contact.length>180||
     !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)||!Number.isSafeInteger(amount*100)||!Number.isInteger(amount)||amount<1)
    return fail('Enter your name, email and a whole rupee amount.');
  await ready(env);
  const paise=amount*100;
  const order=await gateway(env,'orders',{amount:paise,currency:'INR',receipt:'SCT-'+crypto.randomUUID(),notes:{source:'sanjeevini-web'}});
  if(!validId(order.id,'order_')||order.amount!==paise||order.currency!=='INR')return fail('Could not create this order.',502);
  await sql(env,`INSERT INTO donations(id,account,name,email,method,paise,status,created,test)
    VALUES(?,?,?,?,'Razorpay',?,'Started',?,?)`,order.id,member?.id||null,name.trim(),contact,paise,Date.now(),+!!env.STAGING).run();
  return json({order:order.id,key:env.RAZORPAY_KEY_ID,amount:paise,email:contact,test:!!env.STAGING},201);
}
const find=(env,id)=>sql(env,'SELECT * FROM donations WHERE id=?',id).first();

// The same payment may arrive via the browser, webhook and scheduled reconciliation.
async function reconcile(env,order,paymentId){
  const payment=await gateway(env,'payments/'+paymentId);
  if(payment.id!==paymentId||payment.order_id!==order.id||payment.currency!=='INR'||payment.amount!==order.paise||
     !payment.captured||!['captured','refunded'].includes(payment.status))return null;
  const refunded=payment.amount_refunded??0;
  if(!Number.isSafeInteger(refunded)||refunded<0||refunded>order.paise)return null;
  const state=refunded?(refunded===order.paise?'Refunded':'Partially refunded'):'Verified';
  await sql(env,`UPDATE donations SET reference=?,verified=COALESCE(verified,?),receipt=COALESCE(receipt,?),
    status=?,refunded=? WHERE id=? AND (reference IS NULL OR reference=?) AND refunded<=?`,
    paymentId,Date.now(),receiptNumber(order.test),state,refunded,order.id,paymentId,refunded).run();
  const saved=await find(env,order.id);
  if(saved.reference!==paymentId)return null;
  await notifyDonation(env,saved);
  return saved;
}
export async function verifyOrder(request,env){
  if(!checkoutEnabled(env))return fail('Checkout is not configured.',503);
  const {razorpay_order_id:id,razorpay_payment_id:paymentId,razorpay_signature:proof}=await request.json();
  if(!validId(id,'order_')||!validId(paymentId,'pay_'))return fail('Invalid checkout details.');
  await ready(env);
  const order=await find(env,id);
  if(!order||order.method!=='Razorpay'||order.test!==+!!env.STAGING||
    !await signature(env.RAZORPAY_KEY_SECRET,new TextEncoder().encode(order.id+'|'+paymentId),proof))
    return fail('Could not authenticate checkout.',403);
  const record=await reconcile(env,order,paymentId);
  if(!record)return json({pending:true},202);
  return json({donation:donorView(record)});
}
export async function webhook(request,env){
  if(!checkoutEnabled(env)||!env.RAZORPAY_WEBHOOK_SECRET||request.method!=='POST')return fail('Unavailable.',404);
  if(Number(request.headers.get('content-length'))>262144)return fail('Too large.',413);
  const raw=await request.arrayBuffer();
  if(raw.byteLength>262144||!await signature(env.RAZORPAY_WEBHOOK_SECRET,raw,request.headers.get('x-razorpay-signature')))
    return fail('Invalid signature.',403);
  let event;
  try{event=JSON.parse(new TextDecoder().decode(raw));}catch{return fail('Invalid payload.');}
  if(!['order.paid','payment.captured','refund.processed','payment.refunded'].includes(event?.event))return json({ignored:true});
  const payment=event.payload?.payment?.entity;
  const paymentId=payment?.id||event.payload?.refund?.entity?.payment_id;
  if(!validId(paymentId,'pay_'))return fail('Invalid payment.');
  await ready(env);
  const order=payment?.order_id?await find(env,payment.order_id):
    await sql(env,'SELECT * FROM donations WHERE reference=?',paymentId).first();
  // Never classify unrelated merchant activity as a donation.
  if(!order||order.method!=='Razorpay'||order.test!==+!!env.STAGING)return json({ignored:true});
  return await reconcile(env,order,paymentId)?json({ok:true}):fail('Retry later.',503);
}
export async function recoverPayments(env){
  if(!checkoutEnabled(env))return;
  await ready(env);
  const now=Date.now();
  const {results}=await sql(env,`SELECT * FROM donations WHERE method='Razorpay' AND status='Started'
    AND test=? AND created>? AND checked<? ORDER BY checked,created LIMIT 4`,
    +!!env.STAGING,now-86400000,now-900000).all();
  for(const order of results){
    await sql(env,'UPDATE donations SET checked=? WHERE id=?',now,order.id).run();
    try{
      const list=await gateway(env,'orders/'+order.id+'/payments');
      const payment=list.items?.find(p=>p.captured&&validId(p.id,'pay_'));
      if(payment)await reconcile(env,order,payment.id);
    }catch{console.warn('Razorpay reconciliation will retry.');}
  }
}

export async function recordTransfer(env,item,account){
  await ready(env);
  await sql(env,`INSERT OR IGNORE INTO donations(id,account,name,email,method,paise,status,created,test)
    VALUES (?,?,?,?,?,?,?,?,?)`,item.id,account||null,item.name,item.email,item.method,item.amount*100,
    'Pending review',Date.parse(item.created),+!!item.test).run();
  return find(env,item.id);
}
export async function reviewTransfer(env,item,status,transaction){
  const existing=await recordTransfer(env,item,null);
  if(existing.status==='Verified'){
    if(status!=='Verified')return {error:'A verified receipt is already on file.'};
    await notifyDonation(env,existing);
    return {record:existing};
  }
  if(status==='Verified'){
    const ref=String(transaction||'').replace(/\s/g,'').toUpperCase();
    if(!/^[A-Z0-9][A-Z0-9._\/-]{2,79}$/.test(ref))return {error:'Enter the matching bank reference before issuing a receipt.'};
    const result=await sql(env,`UPDATE OR IGNORE donations SET status='Verified',reference=?,verified=?,receipt=?
      WHERE id=? AND verified IS NULL`,'transfer:'+ref,Date.now(),receiptNumber(item.test),item.id).run();
    if(!result.meta.changes)return {error:'This bank reference or report has already been verified.'};
  }else{
    await sql(env,'UPDATE donations SET status=? WHERE id=? AND verified IS NULL',status,item.id).run();
  }
  const record=await find(env,item.id);
  if(record.status!==status)return {error:'Status changed. Reload the list.'};
  if(existing.status!==status)await notifyDonation(env,record);
  return {record};
}
export async function statistics(env){
  await ready(env);
  const all=async(s,...args)=>(await sql(env,s,...args).all()).results;
  const totals=await all(`SELECT test,method,status,count(*) AS count,
    sum(CASE WHEN verified IS NOT NULL THEN paise-refunded ELSE 0 END) AS total
    FROM donations WHERE status NOT IN ('Started','Removed') GROUP BY test,method,status`);
  const requests=await all('SELECT kind,status,count(*) AS count FROM requests GROUP BY kind,status');
  const mail=await sql(env,`SELECT COUNT(*) AS queued,COALESCE(SUM(CASE WHEN attempts>=8 THEN 1 ELSE 0 END),0) AS failed
    FROM mail_queue WHERE delivered IS NULL`).first();
  return json({totals,requests,mail,settings:{email:mailEnabled(env),razorpay:checkoutEnabled(env),
    canImport:env.STAGING===false&&!!env.STAGING_SOURCE&&env.PUBLIC_ENABLED!=='yes',
    webhook:!!env.RAZORPAY_WEBHOOK_SECRET,staging:!!env.STAGING}});
}
export async function register(request,env){
  await ready(env);
  const offset=Number(new URL(request.url).searchParams.get('offset')||0);
  if(!Number.isSafeInteger(offset)||offset<0)return fail('Invalid page.');
  const {results}=await sql(env,`SELECT * FROM donations WHERE status NOT IN ('Started','Removed')
    ORDER BY created DESC,id LIMIT 31 OFFSET ?`,offset).all();
  return json({more:results.length>30,items:results.slice(0,30).map(d=>({...donorView(d),email:d.email,reference:d.reference}))});
}
